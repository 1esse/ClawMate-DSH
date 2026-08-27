import { ipcMain, dialog, shell, app, type BrowserWindow } from 'electron'
import {
  installDsh,
  uninstallDsh,
  getInstalledDshVersion,
  checkDshUpdate,
  updateDsh
} from './install'
import {
  startDsh,
  stopDsh,
  isDshAlive,
  onDshExited,
  detectDshInstallationCached,
  invalidateDshDetection,
  setCustomDshPath,
  getCustomDshPath
} from './dsh'
import type { DshDetection } from './dsh'
import { ensureClawmatePlugins } from './plugin-bootstrap'
import { detectPnpm, installPnpm, type PnpmInfo } from './pnpm'
import { findNode } from './runtime'
import { DSH_URL, DSH_STATE_DIR } from './paths'
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { createDonateOrder, checkDonateOrder, DONATE_AMOUNTS, type DonateMethod } from './donate'

export type { PnpmInfo } from './pnpm'

export interface DshStatus {
  installed: boolean
  alive: boolean
  nodeReady: boolean
  nodeSource: 'system' | 'portable' | null
  /** 'app' = 应用管理的安装到 userData；'system' = 系统已有（~/.dsh 目录残留不算，须找得到 CLI）；'none' = 都没 */
  installSource: 'app' | 'system' | 'none'
  /** dsh 检测细节：命中来源 + 命中路径 + 扫描过的全部候选路径（未找到时用于界面/日志展示） */
  detection?: DshDetection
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
    // 防护：主窗口/渲染进程已被销毁时（应用退出流程中常见），webContents.send 会抛
    // TypeError: Object has been destroyed 并冒出错误框；跳过即可
    if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return
    win.webContents.send(channel, ...args)
  }

  ipcMain.handle('dsh:status', async (): Promise<DshStatus> => {
    const win = getWindow()
    const rt = findNode()
    // 检测时把扫描路径打进日志框（需求：检测范围对用户可见）；
    // detectDshInstallation 内部会 onLog 输出"命中 / 未找到（已尝试: 路径1 ; 路径2）"
    const det = detectDshInstallationCached((line) => send(win, 'dsh:log', line))
    return {
      installed: det.path !== null,
      alive: await isDshAlive(),
      nodeReady: rt !== null,
      nodeSource: rt?.source ?? null,
      installSource: det.kind === 'app' ? 'app' : det.path ? 'system' : 'none',
      detection: { kind: det.kind, path: det.path, shell: det.shell, candidates: det.candidates }
    }
  })

  // 强制重新检测（失效 60s 缓存 + 重新扫描）："未检测到 → 重新扫描"按钮用
  ipcMain.handle('dsh:rescan', async (): Promise<DshStatus> => {
    invalidateDshDetection()
    const win = getWindow()
    const rt = findNode()
    const det = detectDshInstallationCached((line) => send(win, 'dsh:log', line))
    return {
      installed: det.path !== null,
      alive: await isDshAlive(),
      nodeReady: rt !== null,
      nodeSource: rt?.source ?? null,
      installSource: det.kind === 'app' ? 'app' : det.path ? 'system' : 'none',
      detection: { kind: det.kind, path: det.path, shell: det.shell, candidates: det.candidates }
    }
  })

  // 文件选择器：让用户手动指定 dsh 主程序（"已装但没检测到 → 指定位置直接复用"入口）
  // 后缀覆盖常见入口：mac 的 bin.js（npm 全局默认入口）、cli.js；win 的 .cmd/.exe/.bat
  ipcMain.handle('dsh:choose-dsh-file', async (): Promise<{ ok: boolean; path?: string }> => {
    const win = getWindow()
    if (!win) return { ok: false }
    const r = await dialog.showOpenDialog(win, {
      title: '指定 dsh 主程序（CLI 入口）',
      properties: ['openFile'],
      filters:
        process.platform === 'win32'
          ? [
              { name: 'dsh 命令', extensions: ['cmd', 'exe', 'bat'] },
              { name: '所有文件', extensions: ['*'] }
            ]
          : [
              { name: 'dsh 脚本', extensions: ['js', 'mjs', 'cjs', 'dsh'] },
              { name: '所有文件', extensions: ['*'] }
            ]
    })
    if (r.canceled || r.filePaths.length === 0) return { ok: false }
    return { ok: true, path: r.filePaths[0] }
  })

  // 保存用户手动指定的 dsh 路径（校验存在 + 写设置 + 失效检测缓存，下次检测优先用）
  ipcMain.handle('dsh:set-custom-path', async (_e, p: unknown): Promise<{ ok: boolean; error?: string }> => {
    if (typeof p !== 'string' || !p) return { ok: false, error: '路径无效' }
    if (!existsSync(p)) return { ok: false, error: '该路径不存在' }
    const ok = setCustomDshPath(p)
    return ok ? { ok: true } : { ok: false, error: '无法保存该路径' }
  })

  ipcMain.handle('dsh:get-custom-path', async (): Promise<{ path: string | null }> => ({ path: getCustomDshPath() }))

  ipcMain.handle('dsh:install', async (event): Promise<{ ok: boolean; error?: string }> => {
    const win = getWindow()
    const log = (line: string) => send(win, 'dsh:log', line)
    const r = await installDsh(log)
    invalidateDshDetection()
    // 安装完成即注入 ClawMate 插件（dsh 重建共享层会清掉实体，重装后必须补）
    if (r.ok) {
      try {
        await ensureClawmatePlugins(log)
      } catch {
        /* 注入失败不阻塞安装结果 */
      }
    }
    return r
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
    invalidateDshDetection()
    return ok ? { ok } : { ok, error: '卸载失败' }
  })

  ipcMain.handle('dsh:start', async (event): Promise<{ ok: boolean; pid?: number }> => {
    const win = getWindow()
    const log = (line: string) => send(win, 'dsh:log', line)
    return startDsh(log)
  })

  // 本地已装 dsh 版本（未安装返回 null）
  ipcMain.handle('dsh:version', async (): Promise<string | null> => {
    return getInstalledDshVersion()
  })

  // 检查 dsh 是否有新版本
  ipcMain.handle(
    'dsh:check-update',
    async (): Promise<{ latest: string; current: string | null; hasUpdate: boolean } | { error: string }> => {
      const win = getWindow()
      const log = (line: string) => send(win, 'dsh:log', line)
      return checkDshUpdate(log)
    }
  )

  // 升级 dsh 到最新版（复用安装流程）；升级也会重建共享层 → 完成后重新注入 ClawMate 插件
  ipcMain.handle('dsh:update', async (event): Promise<{ ok: boolean; error?: string }> => {
    const win = getWindow()
    const log = (line: string) => send(win, 'dsh:log', line)
    const r = await updateDsh(log)
    invalidateDshDetection()
    if (r.ok) {
      try {
        await ensureClawmatePlugins(log)
      } catch {
        /* 注入失败不阻塞升级结果 */
      }
    }
    return r.ok ? { ok: true } : { ok: false, error: r.error || '升级失败' }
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

  // ---- ClawMate 插件管理（与 dsh 插件共享 ~/.dsh/clawmate.json）----
  const clawmateConfigPath = join(homedir(), '.dsh', 'clawmate.json')
  type ClawmatePluginMap = Record<string, boolean>
  const readClawmateConfig = (): { plugins: ClawmatePluginMap } => {
    try {
      if (!existsSync(clawmateConfigPath)) return { plugins: {} }
      const cfg = JSON.parse(readFileSync(clawmateConfigPath, 'utf-8')) as {
        plugins?: Record<string, unknown>
      }
      const plugins: ClawmatePluginMap = {}
      if (cfg.plugins && typeof cfg.plugins === 'object') {
        for (const [k, v] of Object.entries(cfg.plugins)) plugins[k] = v !== false
      }
      return { plugins }
    } catch {
      return { plugins: {} }
    }
  }
  const writeClawmateConfig = (cfg: { plugins: ClawmatePluginMap }): void => {
    mkdirSync(join(homedir(), '.dsh'), { recursive: true })
    writeFileSync(clawmateConfigPath, JSON.stringify(cfg, null, 2), 'utf-8')
  }

  // 扫描 @clawmate 插件实体，返回名称+描述。
  // 官方 `dsh plugin add`（nodeLinker: hoisted）落地到 <profile>/node_modules/@clawmate；
  // 兼容旧手写方案的 profiles/node_modules/@clawmate。两处都扫，按 name 去重。
  const listClawmatePlugins = (): Array<{ name: string; description: string }> => {
    const roots = [
      join(homedir(), '.dsh', 'profiles', 'web', 'node_modules', '@clawmate'), // 官方方法（web profile workspace）
      join(homedir(), '.dsh', 'profiles', 'node_modules', '@clawmate') // 旧 flat fallback 残留
    ]
    const seen = new Set<string>()
    const out: Array<{ name: string; description: string }> = []
    for (const base of roots) {
      try {
        if (!existsSync(base)) continue
        for (const dir of readdirSync(base)) {
          const pkgPath = join(base, dir, 'package.json')
          if (!existsSync(pkgPath)) continue
          try {
            const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8')) as { name?: string; description?: string }
            if (pkg.name && !seen.has(pkg.name)) {
              seen.add(pkg.name)
              out.push({ name: pkg.name, description: pkg.description || '' })
            }
          } catch {
            /* skip */
          }
        }
      } catch {
        /* skip */
      }
    }
    return out
  }

  ipcMain.handle('clawmate:list-plugins', async (): Promise<Array<{ name: string; description: string }>> => {
    // 注意：此处不再每次打开弹窗都跑 ensureClawmatePlugins()——那是同步 spawnSync pnpm
    // （dsh plugin add），每次 0.5~0.7s，会让弹窗"卡一下"才显示。补装职责已由
    // startDsh（dsh.ts 启动前）和 dsh:install（安装完成后）承担，这里只读列表，纯 IO。
    return listClawmatePlugins()
  })
  ipcMain.handle('clawmate:get-config', async (): Promise<{ plugins: ClawmatePluginMap }> => {
    return readClawmateConfig()
  })
  ipcMain.handle(
    'clawmate:set-plugin',
    async (_e, name: unknown, enabled: unknown): Promise<{ ok: boolean }> => {
      try {
        if (typeof name !== 'string' || !name) return { ok: false }
        const cfg = readClawmateConfig()
        cfg.plugins[name] = enabled !== false
        writeClawmateConfig(cfg)
        return { ok: true }
      } catch {
        return { ok: false }
      }
    }
  )

  // ---- ClawMate 插件管理：pnpm 探测（安装第三方插件的基础设施）----
  ipcMain.handle('clawmate:check-pnpm', async (): Promise<PnpmInfo> => {
    return detectPnpm()
  })
  ipcMain.handle('clawmate:install-pnpm', async (event): Promise<{ ok: boolean; error?: string }> => {
    const win = getWindow()
    const log = (line: string) => send(win, 'dsh:log', line)
    return installPnpm(log)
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

  // dsh 主题变化 → 同步窗口 webContents 背景色（修复浅色半透明 + 固定 webContents 底色混合成灰蒙）
  ipcMain.on('app:theme-changed', (_e, isDark: unknown) => {
    const win = getWindow()
    if (!win) return
    win.setBackgroundColor(isDark ? '#070b14' : '#f4f6fb')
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
