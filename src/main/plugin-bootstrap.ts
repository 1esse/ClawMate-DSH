/**
 * ClawMate dsh 插件自动补装（根治"dsh 升级清掉共享层 @clawmate 实体"问题）
 *
 * 背景：插件实体是 install.mjs 手动复制到 ~/.dsh/profiles/node_modules/@clawmate 的，
 * dsh 升级会重建 profiles/node_modules 并清掉非依赖实体；且打包后用户电脑没有
 * dsh-plugins/ 源目录，无法手动重跑 install.mjs。
 *
 * 方案：dsh-plugins 打进应用资源（electron-builder extraResources），每次启动 dsh 前
 * 检测共享层插件是否缺失，缺失则自动补装（dsh plugin add + 复制实体）。
 *
 * 关键：源目录名（如 particle-background）与目标包目录名（@clawmate/dsh-particle-background）
 * 不一致，必须从各插件 package.json 的 name 字段动态推导，绝不能硬编码——硬编码会导致
 * 源路径不存在而被静默跳过（历史踩坑）。逻辑与 dsh-plugins/install.mjs 对齐。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, cpSync, rmSync, readdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { app } from 'electron'
import { findNode, type LogFn } from './runtime'

const PROFILE = 'web'
const DSH_HOME = join(homedir(), '.dsh', 'profiles')

/** 共享层 @clawmate 根目录（cordis include loader 加载链；官方 bundle 同层） */
const sharedBase = (): string => join(DSH_HOME, 'node_modules', '@clawmate')

/** 插件源目录：打包用 extraResources（resources/dsh-plugins），开发用项目目录 */
function pluginSourceRoot(): string | null {
  const res = join(process.resourcesPath, 'dsh-plugins')
  if (existsSync(res)) return res
  const dev = join(app.getAppPath(), 'dsh-plugins')
  return existsSync(dev) ? dev : null
}

/** 定位 dsh CLI（userData 托管优先，其次共享层） */
function findDshCli(): string | null {
  const candidates = [
    join(app.getPath('userData'), 'dsh-runtime', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'),
    join(DSH_HOME, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
  ]
  return candidates.find((p) => existsSync(p)) || null
}

/**
 * 读取插件目录的 package.json，推导注册名与共享层目标路径。
 * 与 install.mjs 完全对齐：name="@clawmate/dsh-particle-background"
 *   → scopeDir="@clawmate" → pkgDir="@clawmate/dsh-particle-background"
 *   → 目标 ~/.dsh/profiles/node_modules/@clawmate/dsh-particle-background
 */
function resolvePlugin(dir: string): { name: string; target: string } | null {
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8')) as { name?: string }
    const name = pkg.name
    if (typeof name !== 'string' || !name) return null
    const scopeDir = name.startsWith('@') ? name.split('/')[0] : null
    const pkgDir = scopeDir ? join(scopeDir, name.split('/')[1]) : name
    return { name, target: join(DSH_HOME, 'node_modules', pkgDir) }
  } catch {
    return null
  }
}

/**
 * 启动前保障 ClawMate 插件存在：共享层缺失时自动补装。
 * @returns { ok, restored } restored=true 表示本次补装了
 */
export async function ensureClawmatePlugins(onLog: LogFn): Promise<{ ok: boolean; restored: boolean }> {
  const root = pluginSourceRoot()
  if (!root) {
    // 无插件源（异常打包），不阻塞启动
    return { ok: false, restored: false }
  }

  // 扫描源目录下所有含 package.json 的插件（动态，新增插件自动覆盖，不硬编码目录名）
  const dirs = readdirSync(root).filter((d) => existsSync(join(root, d, 'package.json')))
  if (dirs.length === 0) return { ok: false, restored: false }

  const plugins = dirs
    .map((d) => ({ dir: d, meta: resolvePlugin(join(root, d)) }))
    .filter((x): x is { dir: string; meta: { name: string; target: string } } => x.meta !== null)

  const missing = plugins.filter((p) => !existsSync(p.meta.target))
  if (missing.length === 0) return { ok: true, restored: false }

  onLog(`检测到 ClawMate 插件缺失（${missing.map((m) => m.meta.name).join(', ')}），正在自动补装...`)
  const dshCli = findDshCli()
  const rt = findNode()

  for (const { dir, meta } of missing) {
    const src = join(root, dir)
    // 1) 注册到 web workspace（服务端 bundle patch 需要进 bundles 层栈；file: 协议，实体写入 web workspace）
    if (dshCli && rt) {
      try {
        const r = spawnSync(rt.nodeBin, [dshCli, 'plugin', '--profile', PROFILE, 'add', `file:${src}`], {
          encoding: 'utf8',
          timeout: 60000
        })
        onLog(`[补装] ${meta.name}: ${r.status === 0 ? '注册成功' : '注册失败，复制实体兜底'}`)
      } catch {
        onLog(`[补装] ${meta.name}: 注册异常，复制实体兜底`)
      }
    }
    // 2) 复制实体到共享层（cordis include loader 加载链；先清后复制保证干净）
    try {
      mkdirSync(dirname(meta.target), { recursive: true })
      rmSync(meta.target, { recursive: true, force: true })
      cpSync(src, meta.target, { recursive: true })
      onLog(`[补装] ${meta.name}: 实体已同步到 ${meta.target}`)
    } catch (e) {
      onLog(`[补装] ${meta.name}: 复制实体失败 ${e instanceof Error ? e.message : e}`)
    }
  }
  onLog('✅ ClawMate 插件补装完成（重启 dsh 生效）')
  return { ok: true, restored: true }
}
