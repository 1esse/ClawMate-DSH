import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { rm, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { getPaths, DSH_STATE_DIR } from './paths'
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
 * 一键安装 dsh：npm install 到 userData/dsh-runtime
 * registry 策略：npmmirror 默认，失败自动回退官方源重试
 */
export async function installDsh(onLog: LogFn): Promise<InstallResult> {
  const rt = await ensureNode(onLog)
  const { dshRuntimeDir, dshCliEntry } = getPaths()

  const runInstall = (registry: string) =>
    new Promise<boolean>((resolve) => {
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
        { stdio: ['ignore', 'pipe', 'pipe'] }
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
    for (const registry of REGISTRIES) {
      onLog(`使用镜像源：${registry}`)
      onLog('开始下载依赖（约 200-450MB；npm 解析阶段可能短暂静默）...')
      const ok = await runInstall(registry)
      if (ok) break
      onLog(`镜像源安装失败，回退官方源重试...`)
    }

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

/**
 * 一键卸载：先停进程，再删除应用管理的运行时（userData/dsh-runtime）
 * @param removeSystemState 为 true 时同时删除 ~/.dsh 系统状态（会话/配置/凭据），需用户明确确认
 */
export async function uninstallDsh(onLog: LogFn, removeSystemState = false): Promise<boolean> {
  const { dshRuntimeDir } = getPaths()
  try {
    if (await isDshAlive()) {
      onLog('正在停止 dsh 服务...')
      await stopDsh()
    }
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
