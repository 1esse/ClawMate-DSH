import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, delimiter } from 'node:path'
import { homedir } from 'node:os'
import { DSH_PORT, DSH_URL, getPaths } from './paths'
import { findNode, type LogFn, type NodeRuntime } from './runtime'
import { ensureClawmatePlugins } from './plugin-bootstrap'

let child: ChildProcess | null = null
/** 当前"运行中"的 dsh 是否由本进程外启动（系统/用户已有或上次残留）：true 时 stopDsh 不应强杀 */
let externalDsh = false
/** 进程意外退出回调（渲染层刷新 UI 用） */
let onExited: ((code: number | null) => void) | null = null

/** 端口探活：fetch 超时 3s，成功返回 true */
export async function isDshAlive(): Promise<boolean> {
  try {
    const res = await fetch(DSH_URL, { signal: AbortSignal.timeout(3000) })
    return res.status < 500 // 4xx/2xx 都视为服务已在响应
  } catch {
    return false
  }
}

/** 轮询端口直到可达或超时（timeoutMs 默认 150s） */
async function waitForPort(timeoutMs = 150_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (child === null || child.exitCode !== null) return false // 进程已退出
    if (await isDshAlive()) return true
    await new Promise((r) => setTimeout(r, 1000))
  }
  return false
}

/* ---------------- dsh 安装位置检测（结构化分层，避免打补丁） ---------------- */

/** 用户手动指定 dsh 路径的持久化（userData/clawmate-settings.json） */
function settingsFile(): string {
  return join(getPaths().userData, 'clawmate-settings.json')
}
function readSettings(): { customDshPath?: string } {
  try {
    return JSON.parse(readFileSync(settingsFile(), 'utf-8')) as { customDshPath?: string }
  } catch {
    return {}
  }
}
function writeSettings(patch: { customDshPath?: string | null }): void {
  try {
    const cur = readSettings()
    // patch 里值为 null 表示删除该键（如用户指定路径已失效时清除），否则合并更新
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) delete (cur as Record<string, unknown>)[k]
      else (cur as Record<string, unknown>)[k] = v
    }
    writeFileSync(settingsFile(), JSON.stringify(cur, null, 2), 'utf-8')
  } catch {
    /* noop */
  }
}

/** 单个扫描位置：来源标签 + 路径 + 是否真实存在（渲染层检测动画逐项点亮用） */
export interface DshScanStep {
  label: string
  path: string
  exists: boolean
}

/** 检测结果：命中来源 + 路径 + 全部候选（找不到时用户/日志可见扫描范围） */
export interface DshDetection {
  /** custom=用户手动指定 | app=应用托管 | path=PATH/npm-prefix/portable/dsh 自管 | null=未找到（视为未安装） */
  kind: 'custom' | 'app' | 'path' | null
  path: string | null
  shell: boolean
  /** 全部扫描位置（含来源标签 + 存在性），供检测动画逐项点亮 */
  candidates: DshScanStep[]
}

/**
 * 结构化分层检测 dsh 安装位置（按优先级）：
 *   1) 应用托管（userData/dsh-runtime/lib/bin.js）
 *   2) PATH 全局命令（which/where dsh）
 *   3) npm 全局 prefix（npm prefix -g，覆盖自定义 prefix / nvm）
 *   4) dsh 自管 CLI（~/.dsh/profiles/node_modules/@deepseek-ai/dsh）
 * 所有候选都会被收集到 candidates，找不到时日志可见完整扫描范围。
 * 找不到 = 未安装（~/.dsh 目录残留不算"已安装"，只代表用过）。
 */
export function detectDshInstallation(onLog?: LogFn): DshDetection {
  const candidates: DshScanStep[] = []
  const { dshCliEntry } = getPaths()
  // 追加扫描步骤（统一带 label + 存在性）
  const add = (label: string, path: string) => {
    if (!path) return
    candidates.push({ label, path, exists: existsSync(path) })
  }

  // 0) 用户手动指定（持久化配置，最高优先：解决"系统已装但自动检测漏扫"的场景）
  const custom = readSettings().customDshPath
  if (custom) {
    add('用户指定', custom)
    if (existsSync(custom)) {
      onLog?.(`[dsh 探测] 使用用户指定路径: ${custom}`)
      return { kind: 'custom', path: custom, shell: process.platform === 'win32', candidates }
    }
    // 路径不存在：同步清除已保存的 customDshPath，避免每次探测都重复记录这条失效路径。
    // 用户可能已删掉测试目录/迁移文件，app 再一直记着只会造成日志污染 + 反复提示。
    writeSettings({ customDshPath: null })
    invalidateDshDetection() // 让缓存立即失效，下次探测读到的是已清除的状态
    onLog?.(`[dsh 探测] 用户指定的路径不存在: ${custom}（已清除记录，继续自动检测）`)
  }

  // 1) 应用托管（本应用 npm install --prefix userData 的 cli 入口）
  add('应用托管', dshCliEntry)
  if (existsSync(dshCliEntry)) {
    return { kind: 'app', path: dshCliEntry, shell: false, candidates }
  }

  // 2) PATH 全局命令
  try {
    if (process.platform === 'win32') {
      const sysRoot = process.env.SystemRoot || 'C:\\Windows'
      const whereExe = join(sysRoot, 'System32', 'where.exe')
      const r = spawnSync(existsSync(whereExe) ? whereExe : 'where', ['dsh'], { encoding: 'utf8' })
      if (r.status === 0 && r.stdout) {
        for (const s of r.stdout.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
          add('PATH 全局', s)
        }
      }
    } else {
      const r = spawnSync('/usr/bin/which', ['dsh'], { encoding: 'utf8' })
      if (r.status === 0 && r.stdout) {
        for (const s of r.stdout.trim().split(/\r?\n/).map((s) => s.trim()).filter(Boolean)) {
          add('PATH 全局', s)
        }
      }
    }
  } catch {
    /* noop */
  }

  // 3) npm 全局 prefix（npm prefix -g 最准确，覆盖自定义 prefix / nvm 非标准目录）
  try {
    const rt = findNode()
    if (rt && rt.npmCli !== 'npm') {
      const r = spawnSync(rt.nodeBin, [rt.npmCli, 'prefix', '-g'], { encoding: 'utf8', timeout: 10000 })
      if (r.status === 0 && r.stdout) {
        const gp = r.stdout.trim().split(/\r?\n/)[0]
        if (gp) add('npm 全局', process.platform === 'win32' ? join(gp, 'dsh.cmd') : join(gp, 'bin', 'dsh'))
      }
    }
  } catch {
    /* noop */
  }

  // 4) dsh 自管 CLI（~/.dsh 内部：dsh 自身升级/自装时把 CLI 放在 profiles/node_modules/@deepseek-ai/dsh）
  //    这是最常见的"系统已装"位置，之前漏扫会导致已装用户被误判为"未安装" → 诱导误装副本。
  const dshHome = join(homedir(), '.dsh')
  add('~/.dsh 自管', join(dshHome, 'profiles', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'))
  if (process.platform === 'win32') {
    add('~/.dsh 自管', join(dshHome, 'profiles', 'node_modules', '@deepseek-ai', 'dsh', 'dsh.cmd'))
  }

  // 按存在性 + 平台可执行性挑选：win 优先 .cmd/.exe/.bat；路径按候选顺序（PATH 命令优先于目录扫描）
  for (const c of candidates) {
    if (!c.exists) continue
    if (process.platform === 'win32') {
      if (/\.(cmd|exe|bat)$/i.test(c.path)) {
        return { kind: 'path', path: c.path, shell: true, candidates }
      }
    } else {
      return { kind: 'path', path: c.path, shell: false, candidates }
    }
  }
  // win 无 .cmd/.exe 时回退到任意存在的候选
  const first = candidates.find((c) => c.exists)
  if (first) return { kind: 'path', path: first.path, shell: true, candidates }

  onLog?.(`[dsh 探测] 未找到 dsh（已尝试: ${candidates.map((c) => c.path).filter(Boolean).join(' ; ') || '无候选'}）`)
  return { kind: null, path: null, shell: false, candidates }
}

/** 检测结果缓存（detectDshInstallation 含 spawnSync，status 每次都跑会拖慢页面） */
let detectionCache: { at: number; det: DshDetection } | null = null
/** 带缓存的检测（60s TTL；安装/卸载/升级后调 invalidateDshDetection 立即失效） */
export function detectDshInstallationCached(onLog?: LogFn): DshDetection {
  if (detectionCache && Date.now() - detectionCache.at < 60_000) return detectionCache.det
  const det = detectDshInstallation(onLog)
  detectionCache = { at: Date.now(), det }
  return det
}
/** 使检测缓存失效（安装/卸载/升级 dsh 后调用） */
export function invalidateDshDetection(): void {
  detectionCache = null
}

/** 保存用户手动指定的 dsh 路径（渲染层"已装但没检测到 → 指定位置"调用）；写成功且文件存在返回 true */
export function setCustomDshPath(p: string): boolean {
  if (!p || !existsSync(p)) return false
  writeSettings({ customDshPath: p })
  invalidateDshDetection() // 让下次检测立即生效（优先用指定路径）
  return true
}

/** 读取当前用户指定的 dsh 路径（无则返回 null） */
export function getCustomDshPath(): string | null {
  return readSettings().customDshPath ?? null
}

/**
 * 选择启动方式（按优先级）：
 *   1) 应用托管 → 2) PATH 全局 → 3) npm prefix → 4) dsh 自管
 *   → 5) npm exec 拉官方包到缓存（兜底） → 6) 裸 npx（极端兜底，Windows 需 shell）
 * @param rt 已解析的 Node 运行时（startDsh 传入复用，避免重复探测）
 */
function pickLaunch(
  onLog: LogFn | undefined,
  rt: NodeRuntime
): { cmd: string; args: string[]; label: string; shell?: boolean } | null {
  const noOpen = ['web', '--no-open']
  const det = detectDshInstallation(onLog)
  if (det.path) {
    // 自定义路径若是 JS 脚本（mac 常见 bin.js/cli.js）：用 node 执行，避免直接 spawn
    // 依赖 shebang(#!/usr/bin/env node) 和可执行权限——自定义安装往往两者都不满足
    if (det.kind === 'custom' && /\.(js|mjs|cjs)$/i.test(det.path)) {
      onLog?.(`[dsh 探测] 使用 dsh: ${det.path}（用户指定，node 执行）`)
      return { cmd: rt.nodeBin, args: [det.path, ...noOpen], label: 'dsh（用户指定）', shell: false }
    }
    onLog?.(`[dsh 探测] 使用 dsh: ${det.path}（来源: ${det.kind}）`)
    return { cmd: det.path, args: noOpen, label: `dsh（${det.kind}）`, shell: det.shell }
  }
  // npm exec 拉官方包到缓存（找不到任何 dsh 时）
  if (rt.npmCli !== 'npm') {
    return {
      cmd: rt.nodeBin,
      args: [rt.npmCli, 'exec', '--yes', '--registry=https://registry.npmmirror.com', '--', '@deepseek-ai/dsh', ...noOpen],
      label: 'npm exec（系统缓存）'
    }
  }
  // 裸 npx 极端兜底
  return {
    cmd: 'npx',
    args: ['--yes', '--registry', 'https://registry.npmmirror.com', '@deepseek-ai/dsh', ...noOpen],
    label: 'npx（系统缓存）',
    shell: process.platform === 'win32'
  }
}

/**
 * 启动 dsh：spawn `node <cli> web`（应用管理）或 `npx @deepseek-ai/dsh web`（系统已装）
 * 幂等：已在运行则直接返回 true
 */
export async function startDsh(onLog: LogFn): Promise<{ ok: boolean; pid?: number }> {
  // 端口复用优先：3080 上已有 dsh 在响应（可能是系统/用户已有的 dsh，也可能是上次残留），
  // 直接复用，不再 spawn 第二个 → 从根上避免多 dsh 抢端口冲突。
  // 注意 isDshAlive 只探端口、不判别归属；这里统一"能用就共用"，符合需求2的无缝使用。
  if (await isDshAlive()) {
    onLog(`检测到 dsh 已在 ${DSH_PORT} 端口运行，直接复用（不重复启动，避免端口冲突）`)
    // 共享层注入 ClawMate 插件：复用的若是系统/外部 dsh 同样受益（~/.dsh 被所有 dsh 共享）
    try {
      await ensureClawmatePlugins(onLog)
    } catch {
      /* 补装失败不阻塞 */
    }
    externalDsh = true
    return { ok: true }
  }

  // 启动前保障 ClawMate 插件存在（dsh 升级会清掉共享层 @clawmate 实体，这里自动补装）
  try {
    await ensureClawmatePlugins(onLog)
  } catch {
    /* 补装失败不阻塞启动 */
  }

  const rt = findNode()
  if (!rt) {
    onLog('未找到可用的 Node 运行时，请先安装 dsh')
    return { ok: false }
  }
  const launch = pickLaunch(onLog, rt)
  if (!launch) {
    onLog('未找到可用的启动方式')
    return { ok: false }
  }
  externalDsh = false

  onLog(`启动 dsh（${launch.label}）...`)
  const usingNpmExec = launch.label.includes('npm exec') || launch.label.includes('npx')
  if (usingNpmExec) {
    onLog('未找到系统 dsh，将用 npm 拉取官方包到缓存（首次约 200-450MB，请耐心等待；此过程静默无输出）...')
  }
  // 关键：把 node 运行时目录注入子进程 PATH —— dsh bin 脚本依赖 #!/usr/bin/env node（或 .cmd 内 node），
  // 生产环境 PATH 精简找不到 node 会 exit 127。统一注入 node 目录（对系统 dsh 分支尤其重要：
  // dsh 脚本在 npm 全局 bin，node.exe 在另一处）
  const nodeDir = rt ? dirname(rt.nodeBin) : ''
  // 安全 cwd：固定到 app 专属 userData，不继承主进程（避免 cwd 落 ~/Documents 等 macOS 受保护 TCC 目录，
  // 导致子进程触发「文稿」授权弹窗；Windows 无此机制但同样避免野路径）
  const safeCwd = getPaths().userData
  child = spawn(launch.cmd, launch.args, {
    cwd: safeCwd,
    env: {
      ...process.env,
      DSH_TELEMETRY_DISABLED: '1',
      ...(nodeDir ? { PATH: `${nodeDir}${delimiter}${process.env.PATH || ''}` } : {})
    },
    // 非 Windows：detached 使子进程成为进程组 leader → 停止时能整组杀（npm exec 派生的 dsh 是孙进程）
    ...(process.platform !== 'win32' ? { detached: true } : {}),
    ...(launch.shell ? { shell: true } : {}),
    stdio: ['ignore', 'pipe', 'pipe']
  })
  // 暴露 spawn 失败原因（ENOENT/EACCES 等），否则日志只有"启动 dsh..." 然后无下文
  child.on('error', (e) => {
    try { onLog(`启动 dsh 失败：${e.message}`) } catch { /* 主窗口销毁时 onLog 可能抛；吞掉 */ }
  })
  child.stdout?.on('data', (d) => {
    try { onLog(d.toString().trimEnd()) } catch { /* 同上 */ }
  })
  child.stderr?.on('data', (d) => {
    try { onLog(d.toString().trimEnd()) } catch { /* 同上 */ }
  })
  child.on('exit', (code) => {
    try { onLog(`dsh 进程已退出（code=${code}）`) } catch { /* 同上 */ }
    if (onExited && code !== 0 && !childWasStopped) {
      try { onExited(code) } catch { /* 同上 */ }
    }
    child = null
  })

  // npm exec / npx 分支首次要拉 200-450MB 依赖，给足超时（10 分钟）；本地启动 150s 足够
  const ok = await waitForPort(usingNpmExec ? 600_000 : 150_000)
  return ok ? { ok: true, pid: child?.pid } : { ok: false }
}

/** 记录是否为主动停止，避免主动停止触发"意外退出"通知 */
let childWasStopped = false

/**
 * 停止 dsh：整棵进程树终止（npm exec 启动的 dsh 是孙进程，只杀 child 会残留）
 * mac/linux：进程组 SIGTERM → 5s 宽限 → SIGKILL；Windows：taskkill /T /F
 */
function killProcessTree(pid: number, signal: 'SIGTERM' | 'SIGKILL'): void {
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
    } else {
      // detached 启动 → pid 即进程组 id，负号整组发送
      try {
        process.kill(-pid, signal)
      } catch {
        process.kill(pid, signal)
      }
    }
  } catch {
    /* 进程可能已退出 */
  }
}

export async function stopDsh(): Promise<void> {
  if (!child) {
    // 没有本进程 spawn 的子进程：3080 上的 dsh 可能属于系统/用户，ClawMate 不强行终止
    return
  }
  childWasStopped = true
  const pid = child.pid
  if (!pid) return
  try {
    killProcessTree(pid, 'SIGTERM')
    await Promise.race([
      new Promise<void>((r) => child!.once('exit', () => r())),
      new Promise<void>((r) => setTimeout(r, 5000))
    ])
    if (child && child.exitCode === null) {
      killProcessTree(pid, 'SIGKILL')
    }
  } catch {
    /* 进程可能已退出 */
  }
  if (pid) await new Promise((r) => setTimeout(r, 300))
}

/** 注册意外退出回调（渲染层监听刷新状态） */
export function onDshExited(cb: (code: number | null) => void): void {
  onExited = cb
}

/** 应用退出时清理子进程（整棵进程树） */
export async function cleanupDsh(): Promise<void> {
  childWasStopped = true
  if (child && child.pid) {
    try {
      killProcessTree(child.pid, 'SIGTERM')
    } catch {
      /* noop */
    }
  }
}
