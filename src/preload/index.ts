import { contextBridge, ipcRenderer, clipboard } from 'electron'
import type { DshStatus } from '../main/ipc'

const api = {
  /** 获取安装/运行状态 */
  status: (): Promise<DshStatus> => ipcRenderer.invoke('dsh:status'),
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
  /** 停止 dsh */
  stop: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('dsh:stop'),
  /** 切换到官方 Web UI */
  openUI: (): Promise<{ ok: boolean }> => ipcRenderer.invoke('app:open-ui'),
  /** 弹关于对话框（含免责声明） */
  showAbout: (): Promise<void> => ipcRenderer.invoke('app:show-about'),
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
  }
}

contextBridge.exposeInMainWorld('dshAPI', api)

export type DshApi = typeof api
