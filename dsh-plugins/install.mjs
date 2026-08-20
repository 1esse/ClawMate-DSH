#!/usr/bin/env node
/**
 * ClawMate dsh 插件安装/更新脚本（跨平台：mac/win/linux）
 *
 * 用法：
 *   node dsh-plugins/install.mjs                        # 安装 dsh-plugins/ 下所有插件
 *   node dsh-plugins/install.mjs version-badge          # 只装指定插件
 *
 * 原理（踩坑后固化的稳定链路）：
 *   1. `dsh plugin --profile web add "file:<路径>"` 注册依赖 + bundles 层栈（file: 协议，实体写入 web workspace）
 *   2. 复制插件实体到共享层 ~/.dsh/profiles/node_modules/@<scope>/
 *      —— cordis include loader 从共享层 import 插件（官方 bundle 同层）；
 *      —— 只装 web 层会解析断裂（nodeLinker: hoisted），symlink 不可靠，实体最稳
 *
 * 插件包要求：
 *   - package.json 声明 "dsh": { "bundle": { "patch": "./cordis.patch.yml" }, "client": { "platform": "web", "immediately": true } }
 *   - package.json 有 "type": "module"、main=lib/index.js、exports["./client"]
 *   - lib/index.js 导出 apply(ctx)（服务端，ESM）
 *   - lib/client.js 为浏览器端 cordis 插件（factory 返回 { apply }）
 */

import { spawnSync } from 'node:child_process'
import { existsSync, cpSync, mkdirSync, rmSync, readdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'

const PROFILE = 'web'
const DSH_HOME = join(homedir(), '.dsh', 'profiles')
const PLUGINS_DIR = join(dirname(new URL(import.meta.url).pathname))

/** 定位 dsh CLI（userData 应用管理优先，其次共享层/系统） */
function findDshCli() {
  const candidates = [
    join(homedir(), 'Library', 'Application Support', 'ClawMate dsh', 'dsh-runtime', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js'),
    join(DSH_HOME, 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
  ]
  for (const c of candidates) if (existsSync(c)) return c
  return null
}

/** 定位可用 node（系统 PATH 或常见安装目录） */
function findNode() {
  const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', ['node'], { encoding: 'utf8' })
  if (probe.status === 0 && probe.stdout) return probe.stdout.trim().split(/\r?\n/)[0]
  return 'node'
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts })
  if (r.status !== 0) {
    throw new Error(`命令失败: ${cmd} ${args.join(' ')}\n${r.stderr || r.stdout || ''}`)
  }
  return r.stdout || ''
}

/** 安装单个插件目录 */
function installPlugin(dir) {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8'))
  const name = pkg.name
  const scopeDir = name.startsWith('@') ? name.split('/')[0] : null
  const pkgDir = scopeDir ? join(scopeDir, name.split('/')[1]) : name
  console.log(`\n=== 安装插件 ${name} ===`)

  const dshCli = findDshCli()
  if (!dshCli) throw new Error('未找到 dsh CLI（请先安装 dsh）')
  const nodeBin = findNode()

  // 1) 注册依赖 + bundles 层栈（file: 协议）
  console.log(`[1/2] dsh plugin add file:${dir} ...`)
  run(nodeBin, [dshCli, 'plugin', '--profile', PROFILE, 'add', `file:${dir}`])

  // 2) 复制实体到共享层（cordis 加载链）
  const target = join(DSH_HOME, 'node_modules', pkgDir)
  console.log(`[2/2] 同步实体到共享层 ${target} ...`)
  if (scopeDir) mkdirSync(join(DSH_HOME, 'node_modules', scopeDir), { recursive: true })
  rmSync(target, { recursive: true, force: true })
  cpSync(dir, target, { recursive: true })

  console.log(`✅ ${name} 安装完成（重启 dsh 生效）`)
}

// ---- 主流程 ----
const requested = process.argv.slice(2)
const candidates = requested.length > 0 ? requested : readdirSync(PLUGINS_DIR).filter((d) => existsSync(join(PLUGINS_DIR, d, 'package.json')))

for (const c of candidates) {
  const dir = join(PLUGINS_DIR, c)
  if (!existsSync(join(dir, 'package.json'))) {
    console.error(`✗ 跳过：${c} 不是插件目录（无 package.json）`)
    continue
  }
  try {
    installPlugin(dir)
  } catch (e) {
    console.error(`✗ ${c} 安装失败：`, e.message)
    process.exitCode = 1
  }
}

console.log('\n提示：插件代码更新后重跑本脚本即可（会重新复制共享层实体）。')
