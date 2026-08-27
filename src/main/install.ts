import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, copyFileSync, rmSync } from 'node:fs'
import { rm, readdir, stat } from 'node:fs/promises'
import { join, dirname, delimiter } from 'node:path'
import { homedir } from 'node:os'
import { app } from 'electron'
import semver from 'semver'
import { getPaths, DSH_STATE_DIR } from './paths'
import { findNode, downloadPortableNode, type LogFn, type NodeRuntime } from './runtime'
import { stopDsh, isDshAlive, detectDshInstallationCached } from './dsh'

const REGISTRIES = ['https://registry.npmmirror.com', 'https://registry.npmjs.org']

/**
 * 语义化版本比较：判断 latest 是否严格大于 current（有更新）。
 * 用 semver.gt 而非字符串比较——避免 "0.1.9" > "0.1.10" 这类按字符串比会误判的坑。
 * 任一方无法解析（预发布/非法版本）时安全降级为字符串比较兜底。
 */
function isNewerVersion(latest: string, current: string): boolean {
  if (semver.valid(latest) && semver.valid(current)) {
    return semver.gt(latest, current)
  }
  // semver 解析不了（如 rc 后缀带特殊格式）：字符串比较兜底，与原逻辑一致
  return latest !== current
}

/**
 * dsh 专用 lockfile 源路径：
 * 打包态用 extraResources（resources/dsh-plugins/dsh-lockfile/package-lock.json），开发态用项目目录。
 * 作用：npm install 时带上它可复用已锁定的完整依赖树，跳过每次现场解析（实测 8m52s → 5s，提速数百倍）。
 * 与 plugin-bootstrap.ts 的插件源路径同构（打包/开发双路径）。
 */
function dshLockfileSource(): string | null {
  const res = join(process.resourcesPath, 'dsh-plugins', 'dsh-lockfile', 'package-lock.json')
  if (process.resourcesPath && existsSync(res)) return res
  const dev = join(app.getAppPath(), 'dsh-plugins', 'dsh-lockfile', 'package-lock.json')
  return existsSync(dev) ? dev : null
}

/** 复制 lockfile 到安装目录，让 npm 复用锁定树（无源文件则跳过，走全量解析兜底） */
function copyDshLockfile(dshRuntimeDir: string, onLog: LogFn): void {
  const src = dshLockfileSource()
  if (!src) {
    onLog('未找到 dsh 依赖锁文件，将走全量解析（较慢）')
    return
  }
  try {
    mkdirSync(dshRuntimeDir, { recursive: true })
    copyFileSync(src, join(dshRuntimeDir, 'package-lock.json'))
    onLog('已载入 dsh 依赖锁（复用锁定依赖树，跳过解析，显著加速）')
  } catch {
    onLog('载入依赖锁失败，将走全量解析（较慢）')
  }
}

/**
 * 升级成功后把最新 lockfile 回写到源目录（让下次全新安装直接复用升级后的依赖树）。
 * 目标优先级：打包态 resourcesPath（extraResources 真实可写）> 开发态项目目录。
 * 注意：升级走 targetVersion 时携带的 spec 是显式版本，npm 生成的 lock 会锁到该版本，
 * 回写后首次安装也能无缝复用新版本依赖树，避免首次安装永远卡在旧 lock。
 * 回写失败不阻塞升级结果（仅告警，旧 lock 仍在，下次安装会重新解析）。
 */
function syncDshLockfileBack(dshRuntimeDir: string, onLog: LogFn): void {
  const src = join(dshRuntimeDir, 'package-lock.json')
  if (!existsSync(src)) return
  const targets = [
    join(process.resourcesPath, 'dsh-plugins', 'dsh-lockfile'),
    join(app.getAppPath(), 'dsh-plugins', 'dsh-lockfile')
  ]
  for (const dir of targets) {
    try {
      mkdirSync(dir, { recursive: true })
      copyFileSync(src, join(dir, 'package-lock.json'))
      onLog('已同步最新依赖锁（升级后 lockfile 已更新）')
      return
    } catch {
      /* 尝试下一个目标 */
    }
  }
}

/** dsh 来源：'app' = 应用管理安装到 userData；'system' = 系统已有（~/.dsh 存在）；'none' = 都没 */
export type DshInstallSource = 'app' | 'system' | 'none'

/**
 * 综合判定：找得到可用的 dsh CLI 即算"已安装"。
 * 与 UI 复用同一套分层检测（detectDshInstallationCached），保证主进程启动逻辑与界面判定一致：
 * 不论 dsh 是不是 ClawMate 装的（app 托管 / 系统全局 / npm prefix / 便携旁加载），找得到就能无缝用。
 * ~/.dsh 目录残留不算"已安装"——只代表用过，找不到 CLI 一律视为未安装。
 */
export async function isDshInstalled(): Promise<boolean> {
  return detectDshInstallationCached().path !== null
}

/** 获取当前安装来源（与 UI 一致：app 托管 / system 任意外部安装 / none 未装） */
export async function getInstallSource(): Promise<DshInstallSource> {
  const det = detectDshInstallationCached()
  if (det.kind === 'app') return 'app'
  if (det.path) return 'system'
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

/** npm tarball 内容缓存目录（下载实际写入处；_cacache 顶层 mtime 会被元数据索引 touch，不能用来判断"下载中"） */
const npmCacheDir = join(homedir(), '.npm', '_cacache', 'content-v2')

/** 目录 mtime（毫秒），不存在返回 0 */
async function dirMTime(dir: string): Promise<number> {
  try {
    return (await stat(dir)).mtimeMs
  } catch {
    return 0
  }
}

/**
 * 创建安装/升级进度监控（两阶段感知）：
 * npm 下载分两步 —— ① tarball 持续写入 ~/.npm 缓存（此时目标目录大小不变，
 * 只统计目标目录会误报"卡住"）；② 下载完成后才开始写目标目录。
 * 同时监听两者：缓存 mtime 变化 → "下载中"；目标目录增长 → "安装中"。
 */
/**
 * 返回 { stop } 而非裸 Timeout：回调体是 async，clearInterval 只阻止下一次调度，
 * **无法中断已启动的那一次回调**（它可能正在 await dirSizeMB/dirMTime）。
 * 用 stopped 标志让回调体在每次 await 后自检，提前 return，杜绝安装完成后
 * 残留回调继续跑（读缓存 mtime → 误报"正在下载依赖到 npm 缓存"）的尾部脏日志。
 */
function createProgressTimer(dshRuntimeDir: string, onLog: LogFn): { stop: () => void } {
  let lastSize = -1
  let lastCacheM = 0
  let resolvingNotified = false
  let downloadTick = 0
  let initialized = false
  let stopped = false
  const timer = setInterval(async () => {
    if (stopped) return
    const mb = await dirSizeMB(dshRuntimeDir)
    if (stopped) return
    // 首个 tick 只记录当前大小（升级场景旧版已有体积，避免误报"已写入 X MB"）
    if (!initialized) {
      lastSize = mb
      initialized = true
      return
    }
    const cacheM = await dirMTime(npmCacheDir)
    if (stopped) return
    if (mb > 0 && mb !== lastSize) {
      // 安装阶段：目标目录在增长
      lastSize = mb
      resolvingNotified = false
      onLog(`依赖安装中... 已写入约 ${mb} MB`)
    } else if (cacheM > 0 && cacheM !== lastCacheM) {
      // 下载阶段：npm 缓存目录 mtime 在变（tarball 持续写入缓存）
      lastCacheM = cacheM
      resolvingNotified = false
      if (++downloadTick % 5 === 1) onLog('正在下载依赖到 npm 缓存（约 200-450MB，下载完成后自动安装）...')
    } else if (!resolvingNotified) {
      // 解析元数据阶段：两边都没动静（npm 无输出）
      resolvingNotified = true
      onLog('正在解析依赖并拉取元数据（此阶段 npm 无输出，请稍候）...')
    }
  }, 2000)
  return {
    stop: () => {
      stopped = true
      clearInterval(timer)
    }
  }
}

interface InstallResult {
  ok: boolean
  error?: string
}

/**
 * 执行一次 npm install（指定 registry）
 * 关键：node 目录注入子进程 PATH —— npm 安装原生依赖（koffi 等）时
 * 会执行 `sh -c node xxx.cjs`，生产环境 PATH 精简找不到 node 会 exit 127
 * @param targetVersion 升级时显式指定版本（如 '0.1.0-rc.9'），绕过 package.json range
 *        的"已满足"判断——否则 npm 对 lock/已装版本满足 range 时报 up to date 不升级
 */
function runInstallOnce(onLog: LogFn, rt: NodeRuntime, registry: string, targetVersion?: string): Promise<boolean> {
  const { dshRuntimeDir } = getPaths()
  return new Promise<boolean>((resolve) => {
    const nodeDir = dirname(rt.nodeBin)
    const spec = targetVersion ? `@deepseek-ai/dsh@${targetVersion}` : '@deepseek-ai/dsh'
    // 带上 dsh 专用 lockfile 复用锁定依赖树（跳过现场解析，显著加速首次安装）。
    // 仅首次/无 targetVersion 时用；升级显式指定版本时不带 lock（否则 lock 已满足 range 会报 up to date）。
    if (!targetVersion) {
      copyDshLockfile(dshRuntimeDir, onLog)
    }
    // 关键：显式指定 cwd（不继承主进程）。runInstallOnce 运行在项目目录（开发态）时主进程 cwd
    // 可能落在 ~/Documents（macOS 受保护 TCC 目录），npm 子进程一旦触碰就会触发「文稿」授权弹窗。
    // 固定到 dshRuntimeDir（app 专属 userData 路径，mac/win 均安全，绝不落受保护目录）；且该目录
    // 已由前置流程创建、可写。
    const child = spawn(
      rt.nodeBin,
      [
        rt.npmCli,
        'install',
        '--prefix',
        dshRuntimeDir,
        spec,
        '--registry',
        registry,
        '--no-audit',
        '--no-fund',
        '--loglevel=notice'
      ],
      {
        cwd: dshRuntimeDir, // 固定到 app 专属目录，详见上方注释（避免继承主进程 cwd 落文稿触发 TCC）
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
    child.on('exit', (code) => {
      // 失败时清掉残留 lockfile，便于下一轮（回退官方源）重新全量解析
      if (code !== 0) {
        try {
          rmSync(join(dshRuntimeDir, 'package-lock.json'), { force: true })
          onLog('安装失败，已清除依赖锁，将回退源重新解析...')
        } catch {
          /* ignore */
        }
      }
      resolve(code === 0)
    })
  })
}

/** 带镜像回退的安装：npmmirror 默认，失败自动回退官方源 */
async function runInstallWithRetry(onLog: LogFn, rt: NodeRuntime, targetVersion?: string): Promise<boolean> {
  for (const registry of REGISTRIES) {
    onLog(`使用镜像源：${registry}`)
    onLog('开始下载依赖（约 200-450MB；npm 解析阶段可能短暂静默）...')
    const ok = await runInstallOnce(onLog, rt, registry, targetVersion)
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

  const sizeTimer = createProgressTimer(dshRuntimeDir, onLog)

  try {
    const ok = await runInstallWithRetry(onLog, rt)
    if (!ok) return { ok: false, error: '安装失败：npm 安装未成功，请检查网络' }

    if (!existsSync(dshCliEntry)) {
      return { ok: false, error: '安装后未找到 dsh 主程序，请重试或检查网络' }
    }
    onLog('✅ dsh 安装成功')
    // 安装成功：若 npm 已把 lockfile 更新到更新版本（范围内），回写源目录供下次复用
    syncDshLockfileBack(dshRuntimeDir, onLog)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  } finally {
    // 用 stop() 而非 clearInterval：既清定时器，也置位 stopped 拦截已在飞行的 async 回调
    sizeTimer.stop()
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
  return { latest, current, hasUpdate: isNewerVersion(latest, current) }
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
    // 升级必须显式指定目标版本：npm install 不带版本会按 package.json 的 semver range
    // 解析，已装版本满足 range 时直接 up to date（不升级）——8/24 实测踩坑
    const latest = await queryLatestDshVersion(onLog)
    if (!latest) return { ok: false, error: '升级失败：查询最新版本失败，请检查网络' }
    onLog(`开始升级 dsh 到最新版（目标 v${latest}）...`)

    const sizeTimer = createProgressTimer(dshRuntimeDir, onLog)

    let ok: boolean
    try {
      ok = await runInstallWithRetry(onLog, rt, latest)
    } finally {
      // 用 stop() 而非 clearInterval：拦截已在飞行的 async 回调，避免升级完成后残留脏日志
      sizeTimer.stop()
    }
    if (!ok) return { ok: false, error: '升级失败：npm 安装未成功，请检查网络' }
    if (!existsSync(dshCliEntry)) {
      return { ok: false, error: '升级后未找到 dsh 主程序' }
    }
    // 升级后立即校验实际版本，未达到目标直接告警（防止 npm 静默未生效）
    const after = await getInstalledDshVersion()
    if (after && after === latest) {
      onLog(`✅ dsh 升级成功（当前 v${after}）`)
      // 升级成功：把 npm 生成的最新 lockfile 回写，供下次全新安装复用
      syncDshLockfileBack(dshRuntimeDir, onLog)
    } else {
      onLog(`⚠️ 升级完成，但当前版本仍为 ${after || '未知'}（目标 v${latest}），可能未生效，请重试或检查网络`)
    }
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * 一键卸载：先停本进程管理的 dsh 子进程，再删除应用管理的运行时（userData/dsh-runtime）
 * @param removeSystemState 为 true 时同时删除 ~/.dsh 系统状态（会话/配置/凭据），需用户明确确认
 */
export async function uninstallDsh(onLog: LogFn, removeSystemState = false): Promise<boolean> {
  const { dshRuntimeDir } = getPaths()
  try {
    if (await isDshAlive()) {
      onLog('正在停止 dsh 服务...')
      await stopDsh()
    }
    // 注意：不再无差别 killByPort(3080)。端口上的 dsh 可能是用户系统自装的独立实例，
    // 卸载 ClawMate 不应顺手杀掉它；本进程 spawn 的子进程已由 stopDsh 整树终止。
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
