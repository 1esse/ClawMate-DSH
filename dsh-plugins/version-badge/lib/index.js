/**
 * ClawMate dsh-version-badge — 服务端插件（cordis，ESM）
 *
 * 在 web index HTML 渲染时注入：
 *   - window.__DSH_VERSION__：dsh 版本
 *   - window.__CLAWMATE_UI_ENHANCED__：是否启用 ClawMate UI 增强（客户端控制台开关控制）
 *
 * 参考官方 @deepseek-ai/dsh-client-ui-theme：cordis 插件导出 apply(ctx)，
 * 经 ctx.inject webServer → webServer.tapIndex 注入 index HTML。
 */

import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)

/** ClawMate 客户端配置（控制台插件管理 UI 写入），与客户端共享 */
function configPath() {
  return join(homedir(), '.dsh', 'clawmate.json')
}

/** 读取本插件是否启用（plugins 映射，兼容旧 uiEnhancement 字段；默认开启） */
function isEnabled() {
  try {
    const p = configPath()
    if (!existsSync(p)) return true
    const cfg = JSON.parse(readFileSync(p, 'utf-8'))
    // 新 schema：{ plugins: { "@clawmate/xxx": bool } }
    if (cfg.plugins && typeof cfg.plugins['@clawmate/dsh-version-badge'] === 'boolean') {
      return cfg.plugins['@clawmate/dsh-version-badge']
    }
    // 旧 schema 兼容：{ uiEnhancement: bool }
    if (typeof cfg.uiEnhancement === 'boolean') return cfg.uiEnhancement
    return true
  } catch {
    return true
  }
}

/**
 * 读取已安装 dsh 的版本：
 * 1) 优先当前模块解析（插件装在 profile node_modules 内时可直接解析）
 * 2) 回退扫描 ~/.dsh/profiles 下各 profile 的 node_modules
 *    （本地 link 安装时插件真实路径在仓库里，解析不到 profile 的依赖）
 */
function getDshVersion() {
  try {
    const v = require('@deepseek-ai/dsh/package.json').version
    if (v) return v
  } catch {
    /* fallthrough */
  }
  try {
    const profiles = join(homedir(), '.dsh', 'profiles')
    // pnpm workspace：依赖在 profiles/node_modules（共享 store），也兼容 profile 内嵌 node_modules
    const candidates = [
      join(profiles, 'node_modules'),
      ...readdirSync(profiles).map((n) => join(profiles, n, 'node_modules'))
    ]
    for (const base of candidates) {
      const p = join(base, '@deepseek-ai', 'dsh', 'package.json')
      if (existsSync(p)) {
        const v = JSON.parse(readFileSync(p, 'utf-8')).version
        if (v) return v
      }
    }
  } catch {
    /* ignore */
  }
  return ''
}

/** 注入：body 后插入版本脚本（webServer.tapIndex 是官方 index HTML 变换钩子） */
function injectScripts(html) {
  const version = getDshVersion()
  const enabled = isEnabled()
  const script = `<script>window.__DSH_VERSION__=${JSON.stringify(version)};window.__CLAWMATE_PLUGIN_ENABLED__=${enabled}<\/script>`
  const body = /<body(?:\s[^>]*)?>/i.exec(html)
  if (body === null) return `${html}${script}`
  const at = body.index + body[0].length
  return `${html.slice(0, at)}${script}${html.slice(at)}`
}

/** cordis 插件主函数 */
export function apply(ctx) {
  ctx.inject(['webServer'], (httpCtx) => {
    httpCtx.effect(
      () => httpCtx.webServer.tapIndex((html) => injectScripts(html)),
      'clawmate: dsh version badge bootstrap'
    )
  })
}
