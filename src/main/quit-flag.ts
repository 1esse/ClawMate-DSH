/**
 * 退出标记（独立模块，避免 index.ts ↔ updater.ts 循环依赖）：
 * macOS 的"关闭=隐藏"逻辑需要区分"用户点关闭"（隐藏）与"真正退出"
 * （Cmd+Q / 菜单退出 / 自动更新立即重启）—— 后者必须先 markQuitting()，
 * 否则 close 拦截会把窗口 hide 而不是关闭，导致应用退不出、更新装不上。
 */
export let isQuitting = false

export function markQuitting(): void {
  isQuitting = true
}
