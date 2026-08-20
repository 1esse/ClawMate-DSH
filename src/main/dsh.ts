import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname } from 'node:path'
import { delimiter } from 'node:path'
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
 * 选择启动方式：优先应用管理的 cli 入口，否则用 npm exec（npx 等价）拉官方包
 * （系统已装但本应用未托管时，会拉官方预构建产物到 npm 缓存启动）
 * 注意：一律走 findNode() 的绝对路径（node + npm-cli.js），
 * 打包后的应用 PATH 精简（不含 node/npx 安装目录），裸 spawn 'npx' 会 ENOENT。
 */
function pickLaunch(): { cmd: string; args: string[]; label: string; shell?: boolean } | null {
  const { dshCliEntry } = getPaths()
  const rt = findNode()
  if (!rt) return null
  // --no-open：dsh rc.7 起 web 后会自动用系统默认浏览器打开 UI（官方提示 pass --no-open to disable）
  // 本应用是套壳窗口，不允许它再弹系统浏览器
  if (existsSync(dshCliEntry)) {
    return { cmd: rt.nodeBin, args: [dshCliEntry, 'web', '--no-open'], label: `node ${rt.version}` }
  }
  // npm-cli.js 解析成功 → node 执行 npm exec（等价 npx，规避 PATH 问题）
  if (rt.npmCli !== 'npm') {
    return {
      cmd: rt.nodeBin,
      args: [
        rt.npmCli,
        'exec',
        '--yes',
        '--registry=https://registry.npmmirror.com',
        '--',
        '@deepseek-ai/dsh',
        'web',
        '--no-open'
      ],
      label: 'npm exec（系统缓存）'
    }
  }
  // 极端兜底：npm-cli.js 解析失败才退回裸 npx；Windows 上是 npx.cmd，需要 shell 执行
  return {
    cmd: 'npx',
    args: [
      '--yes',
      '--registry',
      'https://registry.npmmirror.com',
      '@deepseek-ai/dsh',
      'web',
      '--no-open'
    ],
    label: 'npx（系统缓存）',
    shell: process.platform === 'win32'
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
  // 关键：把 node 所在目录注入子进程 PATH —— npm exec 派生的 dsh bin 脚本
  // 依赖 #!/usr/bin/env node，生产环境 PATH 精简找不到 node 会 exit 127
  const nodeDir = launch.cmd !== 'npx' ? dirname(launch.cmd) : ''
  child = spawn(launch.cmd, launch.args, {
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
  if (!child) return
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
