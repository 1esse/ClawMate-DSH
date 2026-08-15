import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { DSH_PORT, DSH_URL, getPaths } from './paths'
import { findNode, type LogFn } from './runtime'

let child: ChildProcess | null = null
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

/**
 * 选择启动方式：优先应用管理的 cli 入口，否则用 npx @deepseek-ai/dsh web
 * （系统已装但本应用未托管时，npx 会拉官方预构建产物到 npm 缓存启动）
 */
function pickLaunch(): { cmd: string; args: string[]; label: string } | null {
  const { dshCliEntry } = getPaths()
  if (existsSync(dshCliEntry)) {
    const rt = findNode()
    if (!rt) return null
    return { cmd: rt.nodeBin, args: [dshCliEntry, 'web'], label: `node ${rt.version}` }
  }
  return {
    cmd: 'npx',
    args: [
      '--yes',
      '--registry',
      'https://registry.npmmirror.com',
      '@deepseek-ai/dsh',
      'web'
    ],
    label: 'npx（系统缓存）'
  }
}

/**
 * 启动 dsh：spawn `node <cli> web`（应用管理）或 `npx @deepseek-ai/dsh web`（系统已装）
 * 幂等：已在运行则直接返回 true
 */
export async function startDsh(onLog: LogFn): Promise<{ ok: boolean; pid?: number }> {
  if (await isDshAlive()) {
    onLog('dsh 已在运行')
    return { ok: true }
  }

  const launch = pickLaunch()
  if (!launch) {
    onLog('未找到可用的 Node 运行时，请先安装 dsh')
    return { ok: false }
  }

  onLog(`启动 dsh（${launch.label}）...`)
  child = spawn(launch.cmd, launch.args, {
    env: { ...process.env, DSH_TELEMETRY_DISABLED: '1' },
    stdio: ['ignore', 'pipe', 'pipe']
  })
  child.stdout?.on('data', (d) => onLog(d.toString().trimEnd()))
  child.stderr?.on('data', (d) => onLog(d.toString().trimEnd()))
  child.on('exit', (code) => {
    onLog(`dsh 进程已退出（code=${code}）`)
    if (onExited && code !== 0 && !childWasStopped) {
      onExited(code)
    }
    child = null
  })

  const ok = await waitForPort()
  return ok ? { ok: true, pid: child?.pid } : { ok: false }
}

/** 记录是否为主动停止，避免主动停止触发"意外退出"通知 */
let childWasStopped = false

/**
 * 停止 dsh：SIGTERM → 5s 宽限 → SIGKILL
 */
export async function stopDsh(): Promise<void> {
  if (!child) return
  childWasStopped = true
  const pid = child.pid
  try {
    child.kill('SIGTERM')
    await Promise.race([
      new Promise<void>((r) => child!.once('exit', () => r())),
      new Promise<void>((r) => setTimeout(r, 5000))
    ])
    if (child && child.exitCode === null) {
      child.kill('SIGKILL')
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

/** 应用退出时清理子进程 */
export async function cleanupDsh(): Promise<void> {
  childWasStopped = true
  if (child) {
    try {
      child.kill('SIGTERM')
    } catch {
      /* noop */
    }
  }
}
