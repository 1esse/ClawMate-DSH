import { ipcMain, dialog, shell, app, type BrowserWindow } from 'electron'
import { installDsh, uninstallDsh, isDshInstalled, getInstallSource } from './install'
import { startDsh, stopDsh, isDshAlive, onDshExited } from './dsh'
import { findNode } from './runtime'
import { DSH_URL, DSH_STATE_DIR } from './paths'
import { existsSync } from 'node:fs'
import { createDonateOrder, checkDonateOrder, DONATE_AMOUNTS, type DonateMethod } from './donate'

export interface DshStatus {
  installed: boolean
  alive: boolean
  nodeReady: boolean
  nodeSource: 'system' | 'portable' | null
  /** 'app' = 应用管理的安装到 userData；'system' = 系统已有（~/.dsh）；'none' = 都没 */
  installSource: 'app' | 'system' | 'none'
}

export interface IpcCallbacks {
  /** dsh 意外退出且窗口正停留在官方 UI 时回调（用于自动切回控制台） */
  onUnexpectedExit?: () => void
  /** footer「关于」入口点击时回调（弹关于对话框，含免责声明） */
  onShowAbout?: () => void
}

export function registerIpc(getWindow: () => BrowserWindow | null, callbacks: IpcCallbacks = {}): void {
  const { onUnexpectedExit, onShowAbout } = callbacks
  const send = (win: BrowserWindow | null, channel: string, ...args: unknown[]) => {
    win?.webContents.send(channel, ...args)
  }

  ipcMain.handle('dsh:status', async (): Promise<DshStatus> => {
    const rt = findNode()
    return {
      installed: await isDshInstalled(),
      alive: await isDshAlive(),
      nodeReady: rt !== null,
      nodeSource: rt?.source ?? null,
      installSource: await getInstallSource()
    }
  })

  ipcMain.handle('dsh:install', async (event): Promise<{ ok: boolean; error?: string }> => {
    const win = getWindow()
    const log = (line: string) => send(win, 'dsh:log', line)
    return installDsh(log)
  })

  // 卸载确认：原生对话框 + 可选"连 ~/.dsh 一起删"勾选框（不勾则只卸载服务/应用安装）
  ipcMain.handle('dsh:confirm-uninstall', async (): Promise<{ confirmed: boolean; removeSystemState: boolean }> => {
    const win = getWindow()
    if (!win) return { confirmed: false, removeSystemState: false }
    const hasSystemState = existsSync(DSH_STATE_DIR)
    const { response, checkboxChecked } = await dialog.showMessageBox(win, {
      type: 'warning',
      title: '卸载 dsh',
      message: '确定要卸载 dsh 吗？',
      detail: hasSystemState
        ? '将停止 dsh 服务并删除应用安装的数据。\n\n如勾选下方选项，将一并删除 ~/.dsh 中的全部数据（会话记录 / 模型配置 / 凭据），此操作不可恢复。'
        : '将停止 dsh 服务并删除应用安装的数据。',
      buttons: ['取消', '卸载'],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
      ...(hasSystemState
        ? { checkboxLabel: '同时删除 ~/.dsh 中的全部数据（会话记录 / 模型配置 / 凭据）', checkboxChecked: false }
        : {})
    })
    return { confirmed: response === 1, removeSystemState: Boolean(checkboxChecked) }
  })

  ipcMain.handle('dsh:uninstall', async (event, removeSystemState = false): Promise<{ ok: boolean; error?: string }> => {
    const win = getWindow()
    const log = (line: string) => send(win, 'dsh:log', line)
    const ok = await uninstallDsh(log, Boolean(removeSystemState))
    return ok ? { ok } : { ok, error: '卸载失败' }
  })

  ipcMain.handle('dsh:start', async (event): Promise<{ ok: boolean; pid?: number }> => {
    const win = getWindow()
    const log = (line: string) => send(win, 'dsh:log', line)
    return startDsh(log)
  })

  ipcMain.handle('dsh:stop', async (): Promise<{ ok: boolean }> => {
    await stopDsh()
    return { ok: true }
  })

  // 窗口切换：加载官方 Web UI
  ipcMain.handle('app:open-ui', async (): Promise<{ ok: boolean }> => {
    const win = getWindow()
    if (!win) return { ok: false }
    win.loadURL(DSH_URL)
    return { ok: true }
  })

  // 回到本地控制台页（footer 关于入口）
  ipcMain.handle('app:show-about', async (): Promise<void> => {
    onShowAbout?.()
  })

  // 应用版本号（footer 显示用，跟随打包版本而不是写死）
  ipcMain.handle('app:get-version', async (): Promise<string> => {
    return app.getVersion()
  })

  // 打赏：创建订单（微信扫码 / 支付宝跳转）
  ipcMain.handle(
    'donate:create-order',
    async (event, amount: unknown, method: unknown): Promise<unknown> => {
      const amt = Number(amount)
      const m = String(method) as DonateMethod
      if (!Number.isFinite(amt) || !DONATE_AMOUNTS.includes(amt as (typeof DONATE_AMOUNTS)[number])) {
        return { ok: false, error: `金额仅支持 ${DONATE_AMOUNTS.join('/')} 元` }
      }
      if (m !== 'alipay' && m !== 'wechat') return { ok: false, error: '不支持的支付方式' }
      return createDonateOrder(amt, m)
    }
  )

  // 打赏：轮询查单
  ipcMain.handle('donate:check-order', async (event, orderNo: unknown): Promise<unknown> => {
    if (typeof orderNo !== 'string' || !orderNo) return { paid: false, error: '缺少订单号' }
    return checkDonateOrder(orderNo)
  })

  // 打开外部链接（仅 http/https，支付宝支付跳转用）
  ipcMain.handle('app:open-external', async (event, url: unknown): Promise<{ ok: boolean }> => {
    if (typeof url !== 'string' || !/^https?:\/\//.test(url)) return { ok: false }
    await shell.openExternal(url)
    return { ok: true }
  })

  // dsh 进程意外退出 → 通知渲染层；若正停留在官方 UI，自动切回控制台
  onDshExited((code) => {
    const win = getWindow()
    if (win) {
      const current = win.webContents.getURL()
      if (current.startsWith(DSH_URL)) {
        onUnexpectedExit?.()
        return // 控制台页会自动收到 exited 通知并刷新状态
      }
      send(win, 'dsh:exited', code)
    }
  })
}
