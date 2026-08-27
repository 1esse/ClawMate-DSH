import { contextBridge, ipcRenderer, clipboard } from 'electron'
import type { DshStatus, PnpmInfo } from '../main/ipc'

const api = {
  /** 获取安装/运行状态 */
  status: (): Promise<DshStatus> => ipcRenderer.invoke('dsh:status'),
  /** 强制重新检测 dsh（失效缓存 + 重新扫描，未检测面板"重新扫描"按钮用） */
  rescan: (): Promise<DshStatus> => ipcRenderer.invoke('dsh:rescan'),
  /** 一键安装 */
  install: (): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('dsh:install'),
  /** 卸载确认弹窗（原生对话框 + 可选删除 ~/.dsh 勾选框） */
  confirmUninstall: (): Promise<{ confirmed: boolean; removeSystemState: boolean }> =>
    ipcRenderer.invoke('dsh:confirm-uninstall'),
  /** 一键卸载（removeSystemState 是否同时删除 ~/.dsh 系统状态） */
  uninstall: (removeSystemState?: boolean): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('dsh:uninstall', removeSystemState),
  /** 启动 dsh */
  start: (): Promise<{ ok: boolean; pid?: number }> => ipcRenderer.invoke('dsh:start'),
  /** 本地已装 dsh 版本（未安装返回 null） */
  dshVersion: (): Promise<string | null> => ipcRenderer.invoke('dsh:version'),
  /** 检查 dsh 是否有新版本 */
  dshCheckUpdate: (): Promise<
    { latest: string; current: string | null; hasUpdate: boolean } | { error: string }
  > => ipcRenderer.invoke('dsh:check-update'),
  /** 升级 dsh 到最新版 */
  dshUpdate: (): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('dsh:update'),
  /** 停止 dsh */
  stop: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('dsh:stop'),
  /** 文件选择器：手动指定 dsh 主程序（"已装但没检测到 → 指定位置"入口） */
  chooseDshFile: (): Promise<{ ok: boolean; path?: string }> => ipcRenderer.invoke('dsh:choose-dsh-file'),
  /** 保存用户手动指定的 dsh 路径（校验存在 + 写设置 + 失效检测缓存） */
  setCustomDshPath: (p: string): Promise<{ ok: boolean; error?: string }> =>
    ipcRenderer.invoke('dsh:set-custom-path', p),
  /** 读取当前用户指定的 dsh 路径（无则返回 null） */
  getCustomDshPath: (): Promise<{ path: string | null }> => ipcRenderer.invoke('dsh:get-custom-path'),
  /** 切换到官方 Web UI */
  openUI: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('app:open-ui'),
  /** 弹关于对话框（含免责声明） */
  showAbout: (): Promise<void> => ipcRenderer.invoke('app:show-about'),
  /** 应用版本号（读 package.json，跟随打包版本） */
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:get-version'),
  /** ClawMate 插件：列表（共享层 @clawmate/*）、配置、开关 */
  listClawmatePlugins: (): Promise<Array<{ name: string; description: string }>> =>
    ipcRenderer.invoke('clawmate:list-plugins'),
  getClawmateConfig: (): Promise<{ plugins: Record<string, boolean> }> =>
    ipcRenderer.invoke('clawmate:get-config'),
  setClawmatePlugin: (name: string, enabled: boolean): Promise<{ ok: boolean }> =>
    ipcRenderer.invoke('clawmate:set-plugin', name, enabled),
  /** pnpm：检测是否已安装（装第三方插件的基础设施） */
  checkPnpm: (): Promise<PnpmInfo> => ipcRenderer.invoke('clawmate:check-pnpm'),
  /** pnpm：一键全局安装（npm i -g pnpm，走托管 node/npm，镜像回退） */
  installPnpm: (): Promise<{ ok: boolean; error?: string }> => ipcRenderer.invoke('clawmate:install-pnpm'),
  /** 打赏：创建订单（amount 元，method: alipay/wechat）→ 返回二维码/支付链接 */
  donateCreateOrder: (
    amount: number,
    method: 'alipay' | 'wechat'
  ): Promise<
    | { ok: true; data: { orderNo: string; paymentUrl: string; qrCode: string; amount: number } }
    | { ok: false; error?: string }
  > => ipcRenderer.invoke('donate:create-order', amount, method),
  /** 打赏：轮询查单 */
  donateCheckOrder: (orderNo: string): Promise<{ paid: boolean; error?: string }> =>
    ipcRenderer.invoke('donate:check-order', orderNo),
  /** 打开外部链接（支付宝支付跳转） */
  openExternal: (url: string): Promise<{ ok: boolean }> => ipcRenderer.invoke('app:open-external', url),
  /** 安装/启动日志推送 */
  onLog: (cb: (line: string) => void): void => {
    ipcRenderer.on('dsh:log', (_e, line: string) => cb(line))
  },
  /** 复制文本到系统剪贴板 */
  copyText: (text: string): boolean => {
    clipboard.writeText(text)
    return true
  },
  /** dsh 进程意外退出通知 */
  onDshExited: (cb: (code: number | null) => void): void => {
    ipcRenderer.on('dsh:exited', (_e, code: number | null) => cb(code))
  },
  /** dsh 主题变化通知（修复 webContents 背景色不跟随：dsh 页面切主题时同步窗口底色，避免浅色半透明 + 固定深色 webContents 混合成灰蒙） */
  notifyThemeChange: (isDark: boolean): void => {
    ipcRenderer.send('app:theme-changed', isDark)
  }
}

contextBridge.exposeInMainWorld('dshAPI', api)

export type DshApi = typeof api
