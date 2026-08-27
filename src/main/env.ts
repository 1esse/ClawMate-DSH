/**
 * 环境修复：让 Electron 主进程拿到「用户终端一样的完整 PATH」。
 *
 * 背景（Electron macOS 的经典坑，2026-08-27 定论）：
 *   Electron 从 Finder/Launchpad 双击启动时，主进程 process.env.PATH 是 launchd 默认值
 *   （/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin），不含 ~/.nvm、/opt/homebrew——而
 *   pnpm / node / dsh 恰恰装在这些目录里。终端能用是因为 shell 加载 .zshrc 注入了完整
 *   PATH，app 不继承终端 shell。所以「裸 spawnSync('pnpm')」在 GUI 启动下看似"找不到"，
 *   其实是 PATH 稀疏，而非真的没装。
 *
 *   用户此前 App「命令结果和终端一模一样」的真相：命令（git/ls）装在 /usr/bin（PATH 里）；
 *   而 pnpm 装在 ~/.nvm，GUI 启动就抓瞎——除非主动从用户 shell 读 PATH。
 *
 * 正解（行业标准）：用 shell-path 从用户默认 shell（读 .zshrc/.bashrc）拿到完整 $PATH，
 *   注入 process.env.PATH（mac/linux）。这样主进程后续所有 spawnSync('pnpm') 结果 = 用户终端
 *   一模一样，也就不需要任何"目录扫描兜底"。Windows GUI 继承系统/用户环境变量，无需处理。
 *
 * 调用时机：必须在 app.whenReady() 之后、任何 spawn 子进程之前调用（main.ts 顶层优先）。
 */
import { shellPathSync } from 'shell-path'
import { delimiter } from 'node:path'

/**
 * 用用户默认 shell 的真实 PATH 修复 process.env.PATH（幂等，可重复调用）。
 * macOS/Linux：从 shell 读；Windows：系统已继承完整 PATH，无需处理。
 * 读不到（异常 shell、极老系统）时静默保留原 PATH，不阻塞启动。
 * @returns 是否应用了修复
 */
export function ensureFullPath(): boolean {
  // Windows 由系统环境变量继承，GUI 启动即有完整 PATH，无需修复。
  if (process.platform === 'win32') return false

  try {
    const shellPath = shellPathSync()
    if (!shellPath) return false
    const current = process.env.PATH || ''
    // 合并：shell 的真实 PATH 优先，再补回当前 PATH 里独有的条目（去重），防止丢关键路径。
    const merged = mergePath(shellPath, current)
    if (merged !== current) {
      process.env.PATH = merged
      return true
    }
    return false
  } catch {
    // 用户 shell 异常（如 /bin/sh 无 rc）、无法读取 → 保持现状，不阻塞。
    return false
  }
}

/** 合并两段 PATH：shellPath 优先，后追加 current 中未出现的条目，去重且去空 */
function mergePath(shellPath: string, current: string): string {
  const seen = new Set<string>()
  const parts: string[] = []
  for (const p of `${shellPath}${delimiter}${current}`.split(delimiter)) {
    if (!p) continue
    if (seen.has(p)) continue
    seen.add(p)
    parts.push(p)
  }
  return parts.join(delimiter)
}
