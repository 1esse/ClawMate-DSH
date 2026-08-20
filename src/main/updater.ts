import { app, dialog, type BrowserWindow } from 'electron'
import { autoUpdater, type UpdateInfo } from 'electron-updater'
import { markQuitting } from './quit-flag'

/**
 * 无感升级（复用 ClawMate 方案：electron-updater + 阿里云 OSS generic 发布）
 * 发布目录：mac 产物 → OSS .../releases-dsh/mac/，win 产物 → .../releases-dsh/win/
 * （注意：OSS 上是 releases-dsh 连字符目录，不是 releases/dsh 斜杠；mac/win 分目录 latest.yml 互不冲突）
 *
 * 更新策略：静默后台下载 → 下载完成弹提示「立即重启 / 稍后（退出时自动安装）」
 */

const OSS_BASE = 'https://claw-mate.oss-cn-qingdao.aliyuncs.com/releases-dsh'

let updaterStarted = false
let manualBusy = false
let updateReadyDialogShown = false

/** 启动自动更新（应用 ready 后延迟调用，避免抢占启动资源） */
export function setupAutoUpdater(getWindow: () => BrowserWindow | null): void {
  if (updaterStarted || !app.isPackaged) return // 开发模式不更新
  updaterStarted = true

  const feedUrl = `${OSS_BASE}/${process.platform === 'darwin' ? 'mac' : 'win'}`
  autoUpdater.setFeedURL({ provider: 'generic', url: feedUrl })
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true // 用户选"稍后"或直接退出时自动安装
  autoUpdater.logger = console

  // 下载完成 → 提示「立即重启 / 稍后」（自动检查与手动检查共用；一次更新只提示一次）
  autoUpdater.on('update-downloaded', (event: { version: string }) => {
    if (updateReadyDialogShown) return
    updateReadyDialogShown = true
    const win = getWindow()
    if (!win || win.isDestroyed()) return
    dialog
      .showMessageBox(win, {
        type: 'info',
        title: '更新就绪',
        message: `新版本 v${event.version} 已下载完成`,
        detail: '重启应用即可完成更新（或稍后退出时自动安装）。',
        buttons: ['稍后', '立即重启'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      })
      .then(({ response }) => {
        if (response === 1) {
          // 先标记"即将退出"，否则 macOS 的 close 拦截会把窗口 hide 而不是关闭，
          // 应用退不出 → 更新安装流程不会执行（表现为"点了没反应"）
          markQuitting()
          autoUpdater.quitAndInstall(false, true)
        }
      })
  })

  // 启动 10s 后检查，避免与 dsh 启动抢占资源
  setTimeout(() => {
    autoUpdater
      .checkForUpdatesAndNotify()
      .catch(() => {
        /* 检查失败静默（离线/网络问题），下次启动再试 */
      })
  }, 10_000)
}

/** 菜单「检查更新」：手动触发，结果通过对话框提示 */
export function checkForUpdatesManually(win: BrowserWindow | null): void {
  const show = (opts: Electron.MessageBoxOptions) => {
    if (win && !win.isDestroyed()) dialog.showMessageBox(win, opts)
  }

  if (!app.isPackaged) {
    show({ type: 'info', title: '检查更新', message: '当前为开发模式，不检查更新' })
    return
  }
  if (manualBusy) return
  manualBusy = true

  const onAvailable = (info: UpdateInfo): void => {
    show({
      type: 'info',
      title: '检查更新',
      message: `发现新版本 v${info.version}`,
      detail: '正在后台下载，下载完成后将提示安装。'
    })
    cleanup()
  }
  const onNotAvailable = (): void => {
    show({ type: 'info', title: '检查更新', message: '已是最新版本' })
    cleanup()
  }
  const cleanup = (): void => {
    autoUpdater.removeListener('update-available', onAvailable)
    autoUpdater.removeListener('update-not-available', onNotAvailable)
    manualBusy = false
  }

  autoUpdater.on('update-available', onAvailable)
  autoUpdater.on('update-not-available', onNotAvailable)
  autoUpdater
    .checkForUpdates()
    .catch(() => {
      show({
        type: 'error',
        title: '检查更新',
        message: '检查更新失败',
        detail: '请检查网络连接后重试。'
      })
      cleanup()
    })
}
