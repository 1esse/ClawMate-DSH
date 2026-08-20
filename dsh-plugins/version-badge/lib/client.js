/**
 * ClawMate dsh-version-badge — 前端模块（client.js）
 *
 * 浏览器端 cordis 会把每个 client 插件当 cordis 插件加载，模块必须导出 apply(ctx)。
 * 渲染：把 dsh 版本以文字形式集成到聊天输入框下方的 meta 信息行
 *      （找到 composer 卡片内的输入框，在其下方的行追加版本文字）。
 * 开关：window.__CLAWMATE_UI_ENHANCED__ === false 时不渲染（客户端控制台可关闭）。
 */

window.__ModuleLoader__.load({
  id: '@clawmate/dsh-version-badge',
  factory: (require) => {
    var module = { exports: {} }

    /** 找到"X 轮 · Y 步"页脚行，追加纯版本号 */
    function findTurnStepRow() {
      const all = document.querySelectorAll('*')
      for (const el of all) {
        if (el.children.length !== 0) continue // 只看叶子元素
        const t = (el.textContent || '').trim()
        if (/^\d+\s*轮\s*·\s*\d+\s*步$/.test(t)) return el
      }
      return null
    }

    function mount() {
      // 与服务端 index.js 注入的变量配套（plugins schema / uiEnhancement 兼容）
      if (window.__CLAWMATE_PLUGIN_ENABLED__ === false) return
      const version = window.__DSH_VERSION__
      if (!version) return

      const row = findTurnStepRow()
      if (!row) return

      // 已经追加过且父容器没变 → 无需重复
      let existing = document.getElementById('clawmate-dsh-version-meta')
      if (existing && existing.parentElement === row) return

      // 父容器被 React 重绘替换后，旧 span 会游离/丢失，清理后重新追加
      if (existing && existing.parentElement !== row) {
        existing.remove()
      }

      const meta = document.createElement('span')
      meta.id = 'clawmate-dsh-version-meta'
      meta.textContent = ' · ' + version
      // 不设颜色/字号/字重 → 完全继承官方"X 轮 · Y 步"行样式，分隔符观感一致
      Object.assign(meta.style, {
        userSelect: 'none',
        pointerEvents: 'none'
      })
      row.appendChild(meta)
    }

    function apply() {
      // 首次挂载：等 React 渲染稳定
      setTimeout(mount, 600)

      // SPA 中发消息会重绘底部 meta 行 → 用 MutationObserver 持续兜底
      const observer = new MutationObserver(() => {
        requestAnimationFrame(() => {
          if (!document.getElementById('clawmate-dsh-version-meta')) {
            mount()
          }
        })
      })
      // body 子树变化即可捕获 meta 行重建
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true })
      } else {
        document.addEventListener('DOMContentLoaded', () => {
          observer.observe(document.body, { childList: true, subtree: true })
        })
      }

      // 安全兜底：每 2 秒检查一次，防止某些动态加载场景 observer 漏掉
      setInterval(() => {
        if (window.__CLAWMATE_PLUGIN_ENABLED__ === false) return
        if (!document.getElementById('clawmate-dsh-version-meta')) {
          mount()
        }
      }, 2000)
    }

    module.exports = { apply }
    return module.exports
  }
})
