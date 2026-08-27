import { app, BrowserWindow, Menu, shell, dialog, nativeImage, nativeTheme } from 'electron'
import { join } from 'node:path'
import { existsSync } from 'node:fs'
import { registerIpc } from './ipc'
import { cleanupDsh, isDshAlive, startDsh } from './dsh'
import { setupAutoUpdater, checkForUpdatesManually } from './updater'
import { findNode } from './runtime'
import { ensureFullPath } from './env'
import { DSH_URL } from './paths'
import { installDsh, uninstallDsh, isDshInstalled } from './install'

const isDev = !app.isPackaged
const INDEX_HTML = join(__dirname, '../renderer/index.html')

/** 应用图标：开发时用 build/icon.png；打包后 mac 用 icon.icns、Windows 用 icon.ico（格式必须匹配平台） */
function appIconPath(): string | null {
  const ext = isDev ? 'png' : process.platform === 'win32' ? 'ico' : 'icns'
  const candidates = [
    join(app.getAppPath(), 'build', `icon.${ext}`),
    join(app.getAppPath(), 'build', 'icon.png')
  ]
  for (const p of candidates) if (existsSync(p)) return p
  return null
}

let mainWindow: BrowserWindow | null = null
import { isQuitting, markQuitting } from './quit-flag'

/** 提前计算图标路径（在 ready 前后都安全，existsSync 不依赖 app） */
const appIcon = appIconPath()

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 900,
    minHeight: 620,
    title: 'ClawMate · dsh',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#070b14' : '#f4f6fb',
    autoHideMenuBar: false,
    ...(appIcon ? { icon: nativeImage.createFromPath(appIcon) } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  // macOS 惯例：点红绿灯"关闭"= 隐藏窗口（应用与 dsh 服务继续运行），Dock 点击重新显示；
  // 避免销毁重建导致页面丢失/白屏。真正退出（Cmd+Q/菜单退出）不受影响。
  win.on('close', (e) => {
    if (process.platform === 'darwin' && !isQuitting) {
      e.preventDefault()
      win.hide()
    }
  })

  win.webContents.setWindowOpenHandler(({ url }) => {
    // 一律拒绝新窗口/弹窗（官方 UI 进入时可能自动 window.open 公告等 → 不再弹系统浏览器）。
    console.error(`[main] blocked window.open: ${url}`)
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (e, url) => {
    // 仅允许本地页与 dsh 官方 UI 之间切换；外部导航阻止且不弹浏览器
    if (url.startsWith('file:') || url.startsWith(DSH_URL)) return
    console.error(`[main] blocked navigate: ${url}`)
    e.preventDefault()
  })

  // 白屏自愈：渲染进程崩溃/被杀 → 自动重载控制台页（不再永久白屏）
  win.webContents.on('render-process-gone', (_e, details) => {
    console.error('[main] renderer process gone, reason:', details.reason)
    if (!win.isDestroyed()) {
      const demo = process.env.DSH_SMOKE_DEMO
      win.loadFile(INDEX_HTML, demo ? { search: `demo=${demo}` } : undefined)
    }
  })

  // 页面加载失败：官方 UI 加载失败（dsh 服务未起/被卸载）→ 回控制台页
  win.webContents.on('did-fail-load', (_e, code, desc, url) => {
    if (url.startsWith(DSH_URL) && !win.isDestroyed()) {
      console.error(`[main] load ${url} failed (${code} ${desc}), back to console`)
      const demo = process.env.DSH_SMOKE_DEMO
      win.loadFile(INDEX_HTML, demo ? { search: `demo=${demo}` } : undefined)
    }
  })

  return win
}

/** 回到本地控制台页 */
function loadConsole(): void {
  if (!mainWindow) return
  const demo = process.env.DSH_SMOKE_DEMO
  const base = isDev ? process.env['ELECTRON_RENDERER_URL']! : `file://${INDEX_HTML}`
  mainWindow.loadURL(demo ? `${base}?demo=${demo}` : base)
}

/**
 * 应用启动时的自动进入流程（无感知）：
 * 已运行 → 直接进 UI；已安装 → 启动后进 UI；未安装 → 停留在控制台页。
 * 仅在 app 启动时执行一次，此后回到控制台页完全由用户操作驱动。
 */
async function autoEnterUi(): Promise<void> {
  await new Promise((r) => setTimeout(r, 800)) // 等渲染层首帧渲染完成
  const go = () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(DSH_URL)
  }
  try {
    if (await isDshAlive()) {
      // 端口活着但运行时已被卸载（进程残留）→ 不进入官方 UI，停留在控制台页，避免空白
      if (!(await isDshInstalled())) return
      return go()
    }
    if (await isDshInstalled()) {
      await startDsh(() => {})
      if (await isDshAlive()) go()
    }
  } catch {
    /* 启动失败则停留在控制台页，由用户操作 */
  }
}

/** 关于对话框（菜单 + footer「关于」入口共用） */
function showAboutDialog(): void {
  dialog.showMessageBox(mainWindow!, {
    type: 'info',
    title: '关于',
    message: `ClawMate · dsh v${app.getVersion()}`,
    detail:
      'ClawMate 的 dsh 桌面客户端：一键安装 / 卸载 dsh，自动启动官方 Web UI。\n\n' +
      '若系统已装 dsh（~/.dsh 存在），可直接启动使用，状态与配置共享。\n\n' +
      '免责声明：\n' +
      '本产品基于 MIT 开源组件 @deepseek-ai/dsh 构建，非官方出品，与 DeepSeek 官方无关联。\n\n' +
      '隐私：本应用不收集、不上传任何使用数据（已关闭 dsh 的遥测上报）。'
  })
}

function buildMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    // 编辑菜单：提供复制/粘贴/全选快捷键（Cmd+C / Cmd+V / Cmd+A），否则文本无法复制
    { role: 'editMenu' },
    {
      label: '控制台',
      submenu: [
        { label: '回到控制台', accelerator: 'CmdOrCtrl+Shift+H', click: loadConsole },
        { type: 'separator' },
        { label: '重新加载', role: 'reload' },
        { label: '开发者工具', role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'quit', label: '退出' }
      ]
    },
    {
      label: '帮助',
      submenu: [
        {
          label: '检查更新',
          click: () => checkForUpdatesManually(mainWindow)
        },
        { type: 'separator' },
        {
          label: '访问 ClawMate 官网',
          click: () => shell.openExternal('https://clawmate.site')
        },
        { type: 'separator' },
        {
          label: '关于 ClawMate · dsh',
          click: showAboutDialog
        }
      ]
    }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// 单实例：重复启动聚焦已有窗口
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    // 关键：让主进程拿到用户终端一样的完整 PATH（~/.nvm、/opt/homebrew 等）。
    // Finder/Launchpad 双击启动时 PATH 是 launchd 默认（稀疏），不含 nvm/homebrew → 裸
    // spawnSync('pnpm') 会"找不到"。注入完整 PATH 后，pnpm 探测/安装即与用户终端完全一致。
    ensureFullPath()

    // macOS dock 显示 ClawMate 图标
    const iconPath = appIconPath()
    if (process.platform === 'darwin' && app.dock && iconPath) {
      app.dock.setIcon(nativeImage.createFromPath(iconPath))
    }

    registerIpc(() => mainWindow, {
      onUnexpectedExit: loadConsole,
      onShowAbout: showAboutDialog
    })
    setupAutoUpdater(() => mainWindow)
    mainWindow = createWindow()
    buildMenu()

    if (isDev && process.env['ELECTRON_RENDERER_URL']) {
      const demo = process.env.DSH_SMOKE_DEMO
      const url = demo ? `${process.env['ELECTRON_RENDERER_URL']}?demo=${demo}` : process.env['ELECTRON_RENDERER_URL']
      mainWindow.loadURL(url)
    } else {
      const demo = process.env.DSH_SMOKE_DEMO
      mainWindow.loadFile(INDEX_HTML, demo ? { search: `demo=${demo}` } : undefined)
    }

    mainWindow.on('closed', () => {
      mainWindow = null
    })

    // 应用启动：自动检测并进入官方 UI（只执行一次；demo/smoke 模式跳过）
    if (!process.env.DSH_SMOKE_DEMO && !process.env.DSH_SMOKE_TEST) {
      autoEnterUi()
    }

    // 冒烟测试：DSH_SMOKE_TEST=1 启动后自动检测；DSH_SMOKE_INSTALL=1 真实安装；DSH_SMOKE_UNINSTALL=1 卸载
    if (process.env.DSH_SMOKE_TEST) {
      mainWindow.webContents.once('did-finish-load', async () => {
        console.log('[smoke] renderer loaded:', mainWindow?.webContents.getURL())
        const rt = findNode()
        console.log('[smoke] node:', rt ? `${rt.version} (${rt.source})` : 'none')
        console.log('[smoke] installed:', await isDshInstalled())
        console.log('[smoke] alive:', await isDshAlive())

        if (process.env.DSH_SMOKE_INSTALL) {
          console.log('[smoke] running installDsh() ...')
          const r = await installDsh((line) => console.log('[install]', line))
          console.log('[smoke] install result:', JSON.stringify(r))
        }
        if (process.env.DSH_SMOKE_UNINSTALL) {
          console.log('[smoke] running uninstallDsh() ...')
          const ok = await uninstallDsh((line) => console.log('[uninstall]', line))
          console.log('[smoke] uninstall ok:', ok)
        }
        // 截图后退出
        setTimeout(async () => {
          try {
            const img = await mainWindow!.webContents.capturePage()
            const fs = await import('node:fs')
            const demo = process.env.DSH_SMOKE_DEMO ? `demo-${process.env.DSH_SMOKE_DEMO}` : 'smoke'
            const out = join(app.getPath('temp'), `dsh-desktop-${demo}.png`)
            fs.writeFileSync(out, img.toPNG())
            console.log('[smoke] screenshot saved:', out)
          } catch (e) {
            console.log('[smoke] screenshot failed:', e instanceof Error ? e.message : e)
          }
          setTimeout(() => app.exit(0), 300)
        }, 4000)
      })
    }

    app.on('activate', () => {
      // macOS Dock 点击：窗口被隐藏 → 直接显示（保留原页面，不重建不白屏）；
      // 若窗口确实被销毁（极端情况）→ 重建并加载控制台页
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow()
        loadConsole()
      } else {
        const win = mainWindow!
        win.show()
        // 窗口停留在官方 UI 但 dsh 已停止/被卸载 → 切回控制台，避免空白页
        const url = win.webContents.getURL()
        if (url.startsWith(DSH_URL)) {
          void isDshAlive().then((alive) => {
            if (!alive && mainWindow && !mainWindow.isDestroyed()) loadConsole()
          })
        }
      }
    })
  })

  app.on('window-all-closed', () => {
    cleanupDsh()
    if (process.platform !== 'darwin') app.quit()
  })

  app.on('before-quit', () => {
    markQuitting()
    cleanupDsh()
  })
}
