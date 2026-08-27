/**
 * pnpm 探测与安装（ClawMate 插件管理基础设施）
 *
 * 背景：dsh 的插件安装走 `dsh plugin add`，其内部 spawnSync("pnpm", ...) 只认 PATH 里名为
 * `pnpm` 的可执行文件。ClawMate 用 npm 装 dsh，用户电脑不一定有 pnpm——检测不到时，
 * 我们引导用户一键 `npm i -g pnpm`（走 findNode，用我们支配的 node/npm，确保装出来能被
 * dsh 子进程命中，不依赖用户系统 PATH 是否全局 npm）。
 *
 * 探测方式（2026-08-27 定论，实测验证）：
 *   只做裸 `spawnSync('pnpm', ['--version'])`。关键前提是 src/main/env.ts 的 ensureFullPath()
 *   已在 app 启动时把「用户默认 shell 的真实 PATH」（~/.nvm、/opt/homebrew 等）注入
 *   process.env.PATH。这样无论 app 从终端还是 Finder/Launchpad 启动，主进程 PATH 都 = 用户终端，
 *   裸 `pnpm --version` 必然命中用户 PATH 里那一个 pnpm（= dsh 会用到的），无任何目录扫描兜底。
 *
 *   为什么不需要兜底：Electron macOS 从 Finder 启动时 PATH 稀疏（无 nvm/homebrew），只要用
 *   shell-path 补上完整 PATH 即可；一旦 PATH 完整，"findNode 目录扫描找 pnpm"就纯属画蛇添足
 *   （还会扫出第二个 pnpm 版本，导致 app 显示 ≠ 终端，历史上就是这样误导的）。
 *
 * 所以：
 *   - 探测：只裸 `pnpm --version`（PATH 已由 ensureFullPath 补全，结果 = 终端 = dsh 实际能用）。
 *   - 安装：始终用一个可用的 node+npm 执行 `npm i -g pnpm`（带镜像回退），保证 shim 落在
 *     node 的 prefix/bin，与 dsh 启动时注入的 PATH 相覆盖。
 */

import { spawnSync, spawn } from 'node:child_process'
import { dirname, delimiter } from 'node:path'
import { homedir } from 'node:os'
import { findNode, type LogFn, type NodeRuntime } from './runtime'

const REGISTRIES = ['https://registry.npmmirror.com', 'https://registry.npmjs.org']

export interface PnpmInfo {
  /** 是否检测到 pnpm */
  found: boolean
  /** pnpm 版本（未检测到为 null） */
  version: string | null
  /** 命中来源：'path' = PATH 上的 pnpm（与 dsh 一致）；null = 未命中 */
  source: 'path' | null
  /** 命中路径（未检测到为 null） */
  path: string | null
}

/** 解析候选为绝对路径（mac/linux 用 which，win 用 where），失败返回入参 */
function resolveAbsolute(cmd: string): string {
  try {
    const loc = spawnSync(process.platform === 'win32' ? 'where' : 'which', [cmd], {
      encoding: 'utf8',
      timeout: 8000,
      shell: false
    })
    if (loc.status === 0 && loc.stdout) {
      const first = loc.stdout.trim().split(/\r?\n/)[0]
      if (first) return first
    }
  } catch {
    /* return input */
  }
  return cmd
}

/**
 * 探测当前系统是否已安装 pnpm，返回版本与来源。
 *
 * 只裸 `pnpm --version`：PATH 已由 ensureFullPath() 补全为「用户终端真实 PATH」（含 ~/.nvm、
 * /opt/homebrew），所以这里命中的 pnpm = 用户终端 PATH 里那个 = dsh spawnSync("pnpm") 会用到的，
 * 三者天然强一致。不做任何目录扫描兜底——那会扫出第二个 pnpm（如 ~/.nvm 下别的版本），
 * 反而造成 app 显示 ≠ 终端的误导。
 *
 * 跨平台（对齐 dsh 官方消费端 runPlugin）：Windows 的 pnpm 是 pnpm.cmd，
 * 不开 shell 找不到 → dsh 官方在 win32 用 shell:true，这里必须一致。
 */
export function detectPnpm(): PnpmInfo {
  const isWin = process.platform === 'win32'
  const probe = spawnSync('pnpm', ['--version'], {
    encoding: 'utf8',
    timeout: 8000,
    shell: isWin // win: pnpm.cmd 需 shell 解析；mac/linux: 直接 exec
  })
  if (probe.status === 0 && probe.stdout) {
    const v = probe.stdout.trim()
    if (v) {
      return { found: true, version: v, source: 'path', path: resolveAbsolute('pnpm') }
    }
  }
  return { found: false, version: null, source: null, path: null }
}

/** 确认 dsh 需要的 node 可用（复用 findNode，避免重复） */
async function ensureNode(onLog: LogFn): Promise<NodeRuntime> {
  const found = findNode()
  if (found) {
    onLog(`使用 Node ${found.version}（${found.source === 'portable' ? '内置运行时' : '系统 Node'}）`)
    return found
  }
  // 无可用 node 时回退到系统 PATH 的 npm（极少发生：装 dsh 必然已有 node）
  onLog('未找到便携/系统 Node，尝试使用系统 npm 全局安装 pnpm...')
  return { nodeBin: 'node', npmCli: 'npm', source: 'system', version: 'system' }
}

/** 用 npm 全局安装 pnpm（带镜像回退，进度走 onLog） */
function runPnpmInstallOnce(
  onLog: LogFn,
  rt: NodeRuntime,
  registry: string
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const nodeDir = rt.nodeBin !== 'node' ? dirname(rt.nodeBin) : ''
    const child = spawn(
      rt.nodeBin,
      [rt.npmCli, 'install', '-g', 'pnpm', '--registry', registry, '--no-audit', '--no-fund', '--loglevel=notice'],
      {
        cwd: homedir(), // 安全 cwd（绝不落受保护目录；全局安装不依赖 cwd）
        env: { ...process.env, PATH: nodeDir ? `${nodeDir}${delimiter}${process.env.PATH || ''}` : process.env.PATH },
        stdio: ['ignore', 'pipe', 'pipe']
      }
    )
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

/**
 * 一键全局安装 pnpm（npm i -g pnpm，走 findNode 支配的 node/npm，镜像回退）。
 * @returns 安装后重新探测的结果
 */
export async function installPnpm(onLog: LogFn): Promise<{ ok: boolean; error?: string }> {
  const rt = await ensureNode(onLog)
  for (const registry of REGISTRIES) {
    onLog(`使用镜像源：${registry}`)
    const ok = await runPnpmInstallOnce(onLog, rt, registry)
    if (ok) {
      onLog('✅ pnpm 安装成功')
      // 安装后重新探测（shim 应落在注入 PATH 的 node 的 prefix/bin，裸探测应能命中）
      const after = detectPnpm()
      if (after.found) {
        onLog(`已检测到 pnpm v${after.version}（PATH）`)
        return { ok: true }
      }
      onLog('⚠️ pnpm 已安装，但未能在 PATH 探测到（可能需要重启 dsh 后生效）')
      return { ok: true }
    }
    onLog('当前源安装失败，回退官方源重试...')
  }
  return { ok: false, error: 'pnpm 安装失败，请检查网络' }
}
