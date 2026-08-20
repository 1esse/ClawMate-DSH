import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { rm, readdir, stat } from 'node:fs/promises'
import { join, dirname, delimiter } from 'node:path'
import { getPaths, DSH_STATE_DIR, DSH_PORT } from './paths'
import { findNode, downloadPortableNode, type LogFn, type NodeRuntime } from './runtime'
import { stopDsh, isDshAlive } from './dsh'

const REGISTRIES = ['https://registry.npmmirror.com', 'https://registry.npmjs.org']

/** dsh 来源：'app' = 应用管理安装到 userData；'system' = 系统已有（~/.dsh 存在）；'none' = 都没 */
export type DshInstallSource = 'app' | 'system' | 'none'

/**
 * 检测系统是否已装/用过 dsh：~/.dsh 状态目录存在（settings.yaml / profiles 等）。
 * 包含 pnpm 源码版运行、npm 全局安装、npx 缓存等所有用过 dsh 的情况。
 */
export async function detectSystemDsh(): Promise<boolean> {
  return existsSync(DSH_STATE_DIR)
}

/** 应用管理的安装判定：官方 CLI 包及其 bin 入口存在 */
export async function isAppInstalled(): Promise<boolean> {
  const { dshCliEntry } = getPaths()
  return existsSync(dshCliEntry)
}

/** 综合判定：app 安装或系统已装都算"已安装" */
export async function isDshInstalled(): Promise<boolean> {
  return (await isAppInstalled()) || (await detectSystemDsh())
}

/** 获取当前安装来源 */
export async function getInstallSource(): Promise<DshInstallSource> {
  if (await isAppInstalled()) return 'app'
  if (await detectSystemDsh()) return 'system'
  return 'none'
}

/** 确保 Node 可用：优先复用便携/系统，缺则下载便携运行时 */
async function ensureNode(onLog: LogFn): Promise<NodeRuntime> {
  const found = findNode()
  if (found) {
    onLog(`使用 Node ${found.version}（${found.source === 'portable' ? '内置运行时' : '系统 Node'}）`)
    return found
  }
  return downloadPortableNode(onLog)
}

/** 递归统计目录大小（MB） */
async function dirSizeMB(dir: string): Promise<number> {
  let total = 0
  try {
    const entries = await readdir(dir, { withFileTypes: true })
    for (const e of entries) {
      const p = join(dir, e.name)
      if (e.isDirectory()) total += await dirSizeMB(p)
      else if (e.isSymbolicLink()) continue
      else total += (await stat(p)).size
    }
  } catch {
    /* 目录可能还在创建中 */
  }
  return Math.round((total / 1024 / 1024) * 10) / 10
}

interface InstallResult {
  ok: boolean
  error?: string
}

/**
 * 执行一次 npm install（指定 registry）
 * 关键：node 目录注入子进程 PATH —— npm 安装原生依赖（koffi 等）时
 * 会执行 `sh -c node xxx.cjs`，生产环境 PATH 精简找不到 node 会 exit 127
 */
function runInstallOnce(onLog: LogFn, rt: NodeRuntime, registry: string): Promise<boolean> {
  const { dshRuntimeDir } = getPaths()
  return new Promise<boolean>((resolve) => {
    const nodeDir = dirname(rt.nodeBin)
    const child = spawn(
      rt.nodeBin,
      [
        rt.npmCli,
        'install',
        '--prefix',
        dshRuntimeDir,
        '@deepseek-ai/dsh',
        '--registry',
        registry,
        '--no-audit',
        '--no-fund',
        '--loglevel=notice'
      ],
      {
        env: { ...process.env, PATH: `${nodeDir}${delimiter}${process.env.PATH || ''}` },
        stdio: ['ignore', 'pipe', 'pipe']
      }
    )
    // 过滤无害的 npm 兼容性警告（如环境变量里的 electron 镜像配置提示）
    const push = (d: Buffer) => {
      const line = d.toString().trimEnd()
      if (line.includes('Unknown env config')) return
      onLog(line)
    }
    child.stdout.on('data', push)
    child.stderr.on('data', push)
    child.on('error', (e) => {
      onLog(`错误：${e.message}`)
      resolve(false)
    })
    child.on('exit', (code) => resolve(code === 0))
  })
}

/** 带镜像回退的安装：npmmirror 默认，失败自动回退官方源 */
async function runInstallWithRetry(onLog: LogFn, rt: NodeRuntime): Promise<boolean> {
  for (const registry of REGISTRIES) {
    onLog(`使用镜像源：${registry}`)
    onLog('开始下载依赖（约 200-450MB；npm 解析阶段可能短暂静默）...')
    const ok = await runInstallOnce(onLog, rt, registry)
    if (ok) return true
    onLog(`镜像源安装失败，回退官方源重试...`)
  }
  return false
}

/**
 * 一键安装 dsh：npm install 到 userData/dsh-runtime
 * registry 策略：npmmirror 默认，失败自动回退官方源重试
 */
export async function installDsh(onLog: LogFn): Promise<InstallResult> {
  const rt = await ensureNode(onLog)
  const { dshRuntimeDir, dshCliEntry } = getPaths()

  let lastSize = -1
  let resolvingNotified = false
  const sizeTimer = setInterval(async () => {
    const mb = await dirSizeMB(dshRuntimeDir)
    if (mb > 0 && mb !== lastSize) {
      lastSize = mb
      resolvingNotified = false
      onLog(`依赖下载中... 已写入约 ${mb} MB`)
    } else if (mb === 0 && !resolvingNotified) {
      // npm 解析阶段目录无写入，明确提示避免"卡住"的错觉
      resolvingNotified = true
      onLog('正在解析依赖并拉取元数据（此阶段 npm 无输出，请稍候）...')
    }
  }, 2000)

  try {
    const ok = await runInstallWithRetry(onLog, rt)
    if (!ok) return { ok: false, error: '安装失败：npm 安装未成功，请检查网络' }

    if (!existsSync(dshCliEntry)) {
      return { ok: false, error: '安装后未找到 dsh 主程序，请重试或检查网络' }
    }
    onLog('✅ dsh 安装成功')
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  } finally {
    clearInterval(sizeTimer)
  }
}

/** 读本地已装 dsh 包版本（userData/dsh-runtime 的 package.json） */
export async function getInstalledDshVersion(): Promise<string | null> {
  const { dshPkgDir } = getPaths()
  try {
    const pkg = JSON.parse(readFileSync(join(dshPkgDir, 'package.json'), 'utf-8')) as { version?: string }
    return pkg.version || null
  } catch {
    return null
  }
}

/** 查 npm 上 dsh 最新版本（镜像优先，失败回退官方源）；无网络返回 null
 *  注意：静默执行（检查更新不应向日志面板输出 Node 探测/下载日志） */
export async function queryLatestDshVersion(onLog: LogFn): Promise<string | null> {
  const rt = await ensureNode(() => {})
  const nodeDir = dirname(rt.nodeBin)
  for (const registry of REGISTRIES) {
    try {
      const r = spawnSync(rt.nodeBin, [rt.npmCli, 'view', '@deepseek-ai/dsh', 'version', '--registry', registry], {
        encoding: 'utf8',
        timeout: 20000,
        env: { ...process.env, PATH: `${nodeDir}${delimiter}${process.env.PATH || ''}` }
      })
      if (r.status === 0 && r.stdout) {
        const v = r.stdout.trim()
        if (v) return v
      }
    } catch {
      /* try next */
    }
  }
  return null
}

/** 检查 dsh 是否有新版本（安装后可调） */
export async function checkDshUpdate(onLog: LogFn): Promise<
  { latest: string; current: string | null; hasUpdate: boolean } | { error: string }
> {
  const current = await getInstalledDshVersion()
  const latest = await queryLatestDshVersion(onLog)
  if (!latest) return { error: '查询最新版本失败，请检查网络' }
  if (!current) return { latest, current: null, hasUpdate: false }
  return { latest, current, hasUpdate: latest !== current }
}

/** 升级 dsh 到最新版（复用安装流程；若运行中先停服务，升级后需重新启动） */
export async function updateDsh(onLog: LogFn): Promise<InstallResult> {
  const { dshRuntimeDir, dshCliEntry } = getPaths()
  try {
    if (await isDshAlive()) {
      onLog('正在停止 dsh 服务...')
      await stopDsh()
    }
    const rt = await ensureNode(onLog)
    onLog('开始升级 dsh 到最新版...')

    // 进度监控（与 installDsh 相同：目录写入量变化 → 提示进度，避免"静止"错觉）
    let lastSize = -1
    let resolvingNotified = false
    const sizeTimer = setInterval(async () => {
      const mb = await dirSizeMB(dshRuntimeDir)
      if (mb > 0 && mb !== lastSize) {
        lastSize = mb
        resolvingNotified = false
        onLog(`依赖下载中... 已写入约 ${mb} MB`)
      } else if (mb === 0 && !resolvingNotified) {
        resolvingNotified = true
        onLog('正在解析依赖并拉取元数据（此阶段 npm 无输出，请稍候）...')
      }
    }, 2000)

    let ok: boolean
    try {
      ok = await runInstallWithRetry(onLog, rt)
    } finally {
      clearInterval(sizeTimer)
    }
    if (!ok) return { ok: false, error: '升级失败：npm 安装未成功，请检查网络' }
    if (!existsSync(dshCliEntry)) {
      return { ok: false, error: '升级后未找到 dsh 主程序' }
    }
    onLog('✅ dsh 升级成功')
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * 按端口强杀进程（跨平台）：兜底清理所有占用 DSH_PORT 的进程。
 * 场景：dsh 可能是历史残留/外部启动（非本应用 spawn 的 child），
 * stopDsh 管不到它 —— 卸载/停止必须保证端口不再被占用，否则会误判"运行中"。
 */
async function killByPort(port: number, onLog: LogFn): Promise<void> {
  const kill = (pids: string[]) => {
    for (const pid of pids) {
      if (!/^\d+$/.test(pid)) continue
      try {
        process.kill(Number(pid), 'SIGTERM')
        onLog(`已停止残留进程 PID ${pid}`)
      } catch {
        /* 可能已退出 */
      }
    }
  }
  if (process.platform === 'win32') {
    const out = spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout || ''
    const pids = new Set<string>()
    for (const line of out.split(/\r?\n/)) {
      if (line.includes(`:${port}`) && /LISTENING/i.test(line)) {
        const pid = line.trim().split(/\s+/).pop() || ''
        if (/^\d+$/.test(pid)) pids.add(pid)
      }
    }
    for (const pid of pids) {
      try {
        spawnSync('taskkill', ['/pid', pid, '/T', '/F'], { stdio: 'ignore' })
        onLog(`已强制终止残留进程 PID ${pid}`)
      } catch {
        /* noop */
      }
    }
  } else {
    const list = () => {
      const out = spawnSync('lsof', ['-ti', `:${port}`], { encoding: 'utf8' }).stdout || ''
      return out.trim().split(/\r?\n/).filter(Boolean)
    }
    kill(list())
    await new Promise((r) => setTimeout(r, 800))
    // SIGTERM 未退出的，SIGKILL 兜底
    for (const pid of list()) {
      try {
        process.kill(Number(pid), 'SIGKILL')
      } catch {
        /* noop */
      }
    }
  }
}

/**
 * 一键卸载：先停进程（含按端口兜底清理残留），再删除应用管理的运行时（userData/dsh-runtime）
 * @param removeSystemState 为 true 时同时删除 ~/.dsh 系统状态（会话/配置/凭据），需用户明确确认
 */
export async function uninstallDsh(onLog: LogFn, removeSystemState = false): Promise<boolean> {
  const { dshRuntimeDir } = getPaths()
  try {
    if (await isDshAlive()) {
      onLog('正在停止 dsh 服务...')
      await stopDsh()
    }
    // 兜底：杀掉所有仍占用 3080 的残留进程（可能是历史/外部启动，stopDsh 管不到）
    await killByPort(DSH_PORT, onLog)
    onLog('正在删除应用管理的 dsh 运行时...')
    await rm(dshRuntimeDir, { recursive: true, force: true })
    if (removeSystemState) {
      onLog('正在删除系统 dsh 状态（~/.dsh）...')
      await rm(DSH_STATE_DIR, { recursive: true, force: true })
    }
    onLog(removeSystemState ? '✅ dsh 已完整卸载' : '✅ 应用管理的 dsh 已卸载（~/.dsh 系统状态保留）')
    return true
  } catch (e) {
    onLog(`卸载失败：${e instanceof Error ? e.message : String(e)}`)
    return false
  }
}
