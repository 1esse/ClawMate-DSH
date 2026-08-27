/**
 * ClawMate dsh 插件自动补装 —— 回归 dsh 官方方法（dsh plugin 命令）
 *
 * 背景：dsh 升级会重建 profiles 目录并清掉丢失的 @clawmate 实体；且打包后用户电脑没有
 * dsh-plugins/ 源目录，无法手动重跑 install.mjs。需要应用每次启动 dsh 前自动确保插件在。
 *
 * 官方方法（2026-08-27 起用，替代旧"手动写文件"方案）：
 *   `node <dshCli> plugin --profile web add "file:<插件绝对路径>"`
 *   —— dsh 的 plugin 子命令内部把剩余参数原样转发给 pnpm（cwd=profile 目录），pnpm 注册
 *      依赖并写 lockfile；随后 dsh 自动 reconcilePlugins：凡声明了 `dsh.bundle.patch` 的依赖
 *      会被追加进 web profile 的 dsh.profile.bundles（bundle 层栈）。
 *   —— pnpm 用 nodeLinker: hoisted，把插件实体落到 <profile>/node_modules/@clawmate/*。
 *   —— 关键前提：主进程 PATH 必须能命中 pnpm（src/main/env.ts 的 ensureFullPath 已在 app
 *      启动时把用户 shell 的真实 PATH 注入 process.env.PATH）。
 *
 * 为什么不用"直接手写文件"注入（旧方案，已废弃）：
 *   - dsh 的真正加载契约是 web profile 的 package.json（dependencies + dsh.profile.bundles）
 *     以及 pnpm 托管/实体；绕过 plugin 命令手改文件极易写错位置、漏掉 pnpm 锁定的依赖图。
 *   - 且 dsh 启动时的 healProfilesModuleFallback 每次重建 profiles/node_modules，把实体复制进去
 *     会被清空。用户明确要求"用 dsh 官方方法，不要文件注入"。
 *
 * 幂等：dsh plugin add 对已安装的包显示 unchanged，不会重复添加。
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { app } from 'electron'
import { getPaths } from './paths'
import { findNode, type LogFn, type NodeRuntime } from './runtime'

const PROFILE = 'web'

/** 插件源目录：打包用 extraResources（resources/dsh-plugins），开发用项目目录 */
function pluginSourceRoot(): string | null {
  const res = join(process.resourcesPath, 'dsh-plugins')
  if (existsSync(res)) return res
  const dev = join(app.getAppPath(), 'dsh-plugins')
  return existsSync(dev) ? dev : null
}

/** 定位应用托管的 dsh CLI 入口（官方 bin.js） */
function dshCliEntry(): string | null {
  const p = getPaths().dshCliEntry
  return existsSync(p) ? p : null
}

/** 探测 pnpm 是否在 PATH（ensureFullPath 已补全），可用返回版本号，否则 null。
 *  跨平台对齐 dsh 消费端：Windows 的 pnpm 是 .cmd 需 shell 解析（dsh 官方 runPlugin 在 win32 用 shell:true） */
function findPnpmVersion(): string | null {
  const probe = spawnSync('pnpm', ['--version'], {
    encoding: 'utf8',
    timeout: 8000,
    shell: process.platform === 'win32'
  })
  if (probe.status === 0 && probe.stdout) return probe.stdout.trim()
  return null
}

/** 读插件 package.json 拿注册名 */
function resolvePluginName(dir: string): string | null {
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8')) as { name?: string }
    return pkg.name ?? null
  } catch {
    return null
  }
}

/**
 * 启动前用官方 `dsh plugin add` 保障 ClawMate 插件存在。
 * 前置：dsh CLI（应用托管）与 pnpm（PATH）都可用；任一缺失返回 ok=false，不阻塞启动。
 * @returns { ok, restored } restored=true 表示本次执行了补装命令
 */
export async function ensureClawmatePlugins(onLog: LogFn): Promise<{ ok: boolean; restored: boolean }> {
  const root = pluginSourceRoot()
  if (!root) return { ok: false, restored: false }

  const cli = dshCliEntry()
  if (!cli) {
    onLog('[ClawMate 插件] 未找到应用托管 dsh CLI，跳过插件补装')
    return { ok: false, restored: false }
  }
  const pnpmVer = findPnpmVersion()
  if (!pnpmVer) {
    onLog('[ClawMate 插件] 未检测到 pnpm，无法用官方命令补装插件（请先一键安装 pnpm）')
    return { ok: false, restored: false }
  }

  // node 执行 dsh CLI（与 startDsh 一致：dsh bin.js 是 ESM，用 node 跑）
  const rt = findNode()
  if (!rt) {
    onLog('[ClawMate 插件] 未找到可用 Node，跳过插件补装')
    return { ok: false, restored: false }
  }

  // 扫描插件目录（动态，新增自动覆盖）
  const dirs = readdirSync(root).filter((d) => existsSync(join(root, d, 'package.json')))
  const plugins = dirs.map((d) => ({ abs: join(root, d), name: resolvePluginName(join(root, d)) }))
    .filter((x): x is { abs: string; name: string } => x.name !== null)
  if (plugins.length === 0) return { ok: false, restored: false }

  let anyRan = false
  for (const { name, abs } of plugins) {
    onLog(`[ClawMate 插件] 使用 dsh 官方命令注册 ${name} ...`)
    const r = spawnSync(rt.nodeBin, [cli, 'plugin', '--profile', PROFILE, 'add', `file:${abs}`], {
      encoding: 'utf8',
      timeout: 60_000,
      shell: false,
      env: process.env
    })
    if (r.status !== 0) {
      onLog(`[ClawMate 插件] ${name} 官方注册失败（exit ${r.status}）: ${(r.stderr || r.stdout || '').trim()}`)
      continue
    }
    onLog(`[ClawMate 插件] ${name} 已由官方命令注册（${(r.stdout || '').trim().split(/\r?\n/).pop() || 'ok'}）`)
    anyRan = true
  }

  return { ok: anyRan, restored: anyRan }
}
