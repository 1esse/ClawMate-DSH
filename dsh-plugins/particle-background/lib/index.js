/**
 * ClawMate dsh-particle-background — 服务端插件（cordis，ESM）
 *
 * 注入 window.__CLAWMATE_PARTICLE_ENABLED__（读 ~/.dsh/clawmate.json 的
 * plugins["@clawmate/dsh-particle-background"]，客户端插件管理开关控制）。
 * 参考 @clawmate/dsh-version-badge：cordis apply(ctx) → webServer.tapIndex 注入。
 */

import { homedir } from 'node:os'
import { join } from 'node:path'
import { existsSync, readFileSync } from 'node:fs'

/** ClawMate 客户端配置（插件管理写入），与客户端共享 */
function configPath() {
  return join(homedir(), '.dsh', 'clawmate.json')
}

/** 本插件是否启用（plugins 映射；默认开启） */
function isEnabled() {
  try {
    const p = configPath()
    if (!existsSync(p)) return true
    const cfg = JSON.parse(readFileSync(p, 'utf-8'))
    if (cfg.plugins && typeof cfg.plugins['@clawmate/dsh-particle-background'] === 'boolean') {
      return cfg.plugins['@clawmate/dsh-particle-background']
    }
    return true
  } catch {
    return true
  }
}

/** 注入：body 后插入启用标记（webServer.tapIndex 是官方 index HTML 变换钩子） */
function injectScripts(html) {
  const enabled = isEnabled()
  const script = `<script>window.__CLAWMATE_PARTICLE_ENABLED__=${enabled}<\/script>`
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
      'clawmate: particle background bootstrap'
    )
  })
}
