import { app } from 'electron'
import { join } from 'node:path'
import { homedir } from 'node:os'

/**
 * 路径常量（惰性求值：app.getPath 需在 ready 后才稳定）
 * dsh 安装目录 / Node 便携运行时目录都放在 userData 下，
 * 卸载 = 删除对应目录，不触碰系统其他位置。
 */

export const getPaths = () => {
  const userData = app.getPath('userData')
  const dshRuntimeDir = join(userData, 'dsh-runtime')
  const nodeRuntimeDir = join(userData, 'node-runtime')

  const dshPkgDir = join(dshRuntimeDir, 'node_modules', '@deepseek-ai', 'dsh')
  // 官方 CLI 包 bin 入口：apps/cli 的 package.json 中 bin.dsh -> lib/bin.js
  const dshCliEntry = join(dshPkgDir, 'lib', 'bin.js')

  return { userData, dshRuntimeDir, nodeRuntimeDir, dshPkgDir, dshCliEntry }
}

/** dsh 服务默认端口（官方固定） */
export const DSH_PORT = 3080
export const DSH_URL = `http://127.0.0.1:${DSH_PORT}`

/** dsh 的状态目录（profiles/sessions/settings.yaml...），存在视为系统已装/用过 dsh */
export const DSH_STATE_DIR = join(homedir(), '.dsh')

