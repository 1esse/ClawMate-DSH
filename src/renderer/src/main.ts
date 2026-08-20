import iconUrl from '../assets/icon.png'

interface DshStatus {
  installed: boolean
  alive: boolean
  nodeReady: boolean
  nodeSource: 'system' | 'portable' | null
  installSource: 'app' | 'system' | 'none'
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T

const statusIcon = $('status-icon')
const spinner = statusIcon.querySelector<HTMLSpanElement>('.spinner')!
const iconBolt = $('icon-bolt')
const iconCheck = $('icon-check')
const iconError = $('icon-error')
const statusTitle = $('status-title')
const statusDesc = $('status-desc')
const factsBox = $('facts')
const factNode = $('fact-node')
const factDsh = $('fact-dsh')
const btnPrimary = $<HTMLButtonElement>('btn-primary')
const btnUninstall = $<HTMLButtonElement>('btn-uninstall')
const btnVersion = $<HTMLButtonElement>('btn-version')
const appVersion = $('app-version')
const logPanel = $('log-panel')
const logContent = $<HTMLPreElement>('log-content')
const btnCopyLog = $('btn-copy-log')
const btnClearLog = $('btn-clear-log')

// 版本号跟随打包版本（动态读取，不写死）
void window.dshAPI.getVersion().then((v) => {
  appVersion.textContent = `v${v}`
})

let busy = false

/* ---------------- UI 辅助 ---------------- */

function setIcons(mode: 'loading' | 'ok' | 'err' | 'idle'): void {
  const show = (el: HTMLElement, on: boolean) => {
    el.style.display = on ? 'block' : 'none'
  }
  show(spinner, mode === 'loading')
  show(iconBolt, mode === 'idle')
  show(iconCheck, mode === 'ok')
  show(iconError, mode === 'err')
  statusIcon.className = `status-icon ${mode === 'ok' ? 'ok' : mode === 'err' ? 'err' : ''}`
  // 图标切换时重新触发弹入动画
  const svg = statusIcon.querySelector('svg')
  if (svg) {
    svg.style.animation = 'none'
    void svg.getBoundingClientRect()
    svg.style.animation = ''
  }
}

function setStatus(title: string, desc: string, mode: 'loading' | 'ok' | 'err' | 'idle'): void {
  statusTitle.textContent = title
  statusDesc.textContent = desc
  setIcons(mode)
}

interface PrimaryAction {
  label: string
  onClick: () => void
}

/** 唯一主按钮：按状态动态设置文案与动作；null 隐藏（busy 时） */
function setPrimary(action: PrimaryAction | null): void {
  if (!action) {
    btnPrimary.hidden = true
    return
  }
  btnPrimary.hidden = false
  btnPrimary.textContent = action.label
  btnPrimary.disabled = false
  btnPrimary.onclick = action.onClick
}

/** 卸载按钮（footer 小链接）：仅已安装/运行中显示 */
function setUninstallVisible(visible: boolean): void {
  btnUninstall.hidden = !visible
}

function appendLog(line: string): void {
  // 日志出现 → 整体布局切换为紧凑模式（内容上移压缩）
  document.getElementById('app')?.classList.add('has-log')
  logPanel.hidden = false
  const t = document.createTextNode(line)
  const div = document.createElement('div')
  div.appendChild(t)
  logContent.appendChild(div)
  logContent.scrollTop = logContent.scrollHeight
}

function clearLog(): void {
  logContent.replaceChildren()
  logPanel.hidden = true
  document.getElementById('app')?.classList.remove('has-log')
}

function copyLog(): void {
  const text = logContent.textContent ?? ''
  if (!text.trim()) return
  window.dshAPI.copyText(text)
  const prev = btnCopyLog.textContent
  btnCopyLog.textContent = '已复制 ✓'
  setTimeout(() => {
    btnCopyLog.textContent = prev
  }, 1500)
}

function renderFacts(s: DshStatus): void {
  factsBox.hidden = false
  factNode.textContent =
    s.nodeSource === 'portable'
      ? 'Node 内置 ✓'
      : s.nodeSource === 'system'
        ? 'Node 系统 ✓'
        : 'Node 自动下载'
  factDsh.textContent = s.alive
    ? 'DeepSeek Harness 运行中'
    : s.installSource === 'app'
      ? 'DeepSeek Harness 已安装'
      : s.installSource === 'system'
        ? 'DeepSeek Harness 已安装（系统）'
        : 'DeepSeek Harness 未安装'
}

/* ---------------- dsh 版本显示 + 检查更新 / 升级 ---------------- */

const factDshVersion = $('fact-dsh-version')
const updateBox = $('update-box')
const updateInfo = $('update-info')
const btnCheckUpdate = $<HTMLButtonElement>('btn-check-update')
const btnUpdate = $<HTMLButtonElement>('btn-update')

/** 刷新 dsh 版本显示（未安装则隐藏） */
async function refreshDshVersion(): Promise<void> {
  const v = await window.dshAPI.dshVersion()
  factDshVersion.textContent = v ? `dsh v${v}` : ''
  factDshVersion.hidden = !v
  if (v) {
    updateInfo.textContent = `DeepSeek Harness v${v}`
    btnCheckUpdate.hidden = false
    btnUpdate.hidden = true
    btnUpdate.disabled = false
    updateBox.hidden = false
  } else {
    updateBox.hidden = true
  }
}

btnCheckUpdate.addEventListener('click', async () => {
  updateInfo.textContent = '正在检查更新...'
  btnCheckUpdate.hidden = true
  btnUpdate.hidden = true
  const r = await window.dshAPI.dshCheckUpdate()
  if ('error' in r) {
    updateInfo.textContent = r.error
    btnCheckUpdate.hidden = false
    return
  }
  if (r.hasUpdate) {
    // 有新版时必须显示具体版本号（hero fact 区只显示当前已装版本，新版本号不重复）
    updateInfo.textContent = `发现 dsh 新版本 v${r.latest}`
    btnUpdate.hidden = false
  } else {
    // 无新版：当前版本号已在 hero fact 区显示（"dsh v..."），此处省略避免重复；未装时显示最新版本号
    updateInfo.textContent = r.current ? 'dsh 已是最新版本' : `dsh 最新版本 v${r.latest}`
    btnCheckUpdate.hidden = false
  }
})

btnUpdate.addEventListener('click', async () => {
  btnUpdate.disabled = true
  // 升级状态：禁用主按钮 + 展开日志面板显示实时进度（避免"静止"）
  const prevPrimaryText = btnPrimary.textContent
  btnPrimary.disabled = true
  btnPrimary.textContent = '正在升级 dsh，请稍候...'
  clearLog()
  document.getElementById('app')?.classList.add('has-log')
  logPanel.hidden = false
  updateInfo.textContent = '正在升级 dsh（约 200-450MB，请稍候）...'
  try {
    const r = await window.dshAPI.dshUpdate()
    if (r.ok) {
      updateInfo.textContent = '✅ 升级完成，可重新启动'
      btnUpdate.hidden = true
      await refreshDshVersion()
      await refresh()
    } else {
      updateInfo.textContent = r.error || '升级失败'
      btnUpdate.disabled = false
    }
  } finally {
    btnPrimary.disabled = false
    btnPrimary.textContent = prevPrimaryText
  }
})

/* ---------------- ClawMate 插件管理（footer 入口 → 弹窗开关） ---------------- */

const btnPlugins = $<HTMLButtonElement>('btn-plugins')
const pluginsModal = $('plugins-modal')
const pluginsClose = $<HTMLButtonElement>('plugins-close')
const pluginsList = $('plugins-list')

async function openPluginsModal(): Promise<void> {
  // 拉取插件列表 + 当前开关状态
  const [plugins, cfg] = await Promise.all([window.dshAPI.listClawmatePlugins(), window.dshAPI.getClawmateConfig()])
  pluginsList.replaceChildren()
  if (plugins.length === 0) {
    const empty = document.createElement('p')
    empty.className = 'muted'
    empty.style.fontSize = '0.72rem'
    empty.textContent = '暂无已安装的 ClawMate 插件（运行 dsh-plugins/install.mjs 安装）'
    pluginsList.appendChild(empty)
  }
  for (const p of plugins) {
    const row = document.createElement('div')
    row.className = 'plugin-row'

    const info = document.createElement('div')
    info.className = 'plugin-info'
    const name = document.createElement('div')
    name.className = 'plugin-name'
    name.textContent = p.name
    const desc = document.createElement('div')
    desc.className = 'plugin-desc'
    desc.textContent = p.description || ''
    info.append(name, desc)

    const enabled = cfg.plugins[p.name] !== false // 默认开启
    const toggle = document.createElement('button')
    toggle.className = 'plugin-toggle' + (enabled ? ' on' : '')
    toggle.textContent = enabled ? '已开启 ✓' : '已关闭'
    let toggling = false
    toggle.addEventListener('click', async () => {
      if (toggling) return // 防止 IPC 进行中重复点击触发竞态
      // 关键：从按钮当前实际状态派生 next，不能复用闭包里的初始 enabled，
      // 否则第二次点击会重复算出同一个 next，导致开关卡死（必须关窗重开才恢复）
      const next = !toggle.classList.contains('on')
      toggling = true
      try {
        const r = await window.dshAPI.setClawmatePlugin(p.name, next)
        if (r.ok) {
          toggle.classList.toggle('on', next)
          toggle.textContent = next ? '已开启 ✓' : '已关闭'
        }
      } finally {
        toggling = false
      }
    })

    row.append(info, toggle)
    pluginsList.appendChild(row)
  }
  pluginsModal.hidden = false
}

function closePluginsModal(): void {
  pluginsModal.hidden = true
}

btnPlugins.addEventListener('click', () => void openPluginsModal())
pluginsClose.addEventListener('click', closePluginsModal)
pluginsModal.addEventListener('click', (e) => {
  if (e.target === pluginsModal) closePluginsModal() // 点击遮罩关闭
})

/* ---------------- 状态机（控制台页永不自动跳转，自动进入由主进程负责） ---------------- */

async function refresh(): Promise<void> {
  const s = await window.dshAPI.status()
  renderFacts(s)
  void refreshDshVersion()
  if (busy) return

  if (s.alive) {
    setStatus('DeepSeek Harness 运行中', '服务已在运行', 'ok')
    setPrimary({ label: '进入 DeepSeek Harness', onClick: () => window.dshAPI.openUI() })
    setUninstallVisible(true)
    return
  }
  if (s.installSource === 'app' || s.installSource === 'system') {
    setStatus(
      s.installSource === 'app' ? '已安装 DeepSeek Harness' : '检测到系统已装 DeepSeek Harness',
      s.installSource === 'app'
        ? '准备就绪，可启动服务'
        : '可直接启动使用（首次会从镜像源拉取官方包）',
      'idle'
    )
    setPrimary({ label: '启动 DeepSeek Harness', onClick: autoStart })
    setUninstallVisible(true)
    return
  }
  setStatus('尚未安装 DeepSeek Harness', '一键安装 DeepSeek Harness，完成后自动进入', 'idle')
  setPrimary({ label: '一键安装 DeepSeek Harness', onClick: doInstall })
  setUninstallVisible(false)
}

async function autoStart(): Promise<void> {
  setStatus('正在启动 DeepSeek Harness', '启动本地服务中...', 'loading')
  setPrimary(null)
  const r = await window.dshAPI.start()
  if (r.ok) {
    setStatus('启动成功', '正在进入界面...', 'ok')
    setPrimary(null)
    await window.dshAPI.openUI()
  } else {
    setStatus('启动失败', '服务未能启动，请查看日志后重试', 'err')
    setPrimary({ label: '重试启动', onClick: autoStart })
  }
}

/** 进入官方 UI：服务未运行时先启动（安装完成后服务尚未启动，直接 loadURL 会白屏） */
async function enterHarness(): Promise<void> {
  const s = await window.dshAPI.status()
  if (!s.alive) {
    await autoStart() // 启动成功后会自动进入
    return
  }
  await window.dshAPI.openUI()
}

async function doInstall(): Promise<void> {
  if (busy) return
  busy = true
  clearLog()
  setStatus('正在安装 DeepSeek Harness', '首次安装需下载依赖，可能需要几分钟', 'loading')
  setPrimary(null)
  const r = await window.dshAPI.install()
  busy = false
  if (r.ok) {
    // 安装完成：停在控制台页，不自动进入（让用户看到返回快捷键提示）
    const s = await window.dshAPI.status()
    renderFacts(s)
    setStatus('安装成功', 'DeepSeek Harness 已就绪，点击下方按钮进入界面', 'ok')
    setPrimary({ label: '进入 DeepSeek Harness', onClick: enterHarness })
    setUninstallVisible(true)
  } else {
    setStatus('安装失败', '请查看下方日志，可点复制反馈', 'err')
    setPrimary({ label: '一键安装 DeepSeek Harness', onClick: doInstall })
    setUninstallVisible(false)
  }
}

async function doUninstall(): Promise<void> {
  if (busy) return
  const { confirmed, removeSystemState } = await window.dshAPI.confirmUninstall()
  if (!confirmed) return

  busy = true
  clearLog()
  setStatus('正在卸载 DeepSeek Harness', removeSystemState ? '清理应用安装与系统状态...' : '清理应用安装...', 'loading')
  setPrimary(null)
  const r = await window.dshAPI.uninstall(removeSystemState)
  busy = false
  const s2 = await window.dshAPI.status()
  renderFacts(s2)
  if (r.ok) {
    if (s2.installSource === 'none') {
      setStatus('已卸载 DeepSeek Harness', '可以随时重新一键安装', 'ok')
      setPrimary({ label: '一键安装 DeepSeek Harness', onClick: doInstall })
      setUninstallVisible(false)
    } else {
      setStatus('已卸载应用部分', '系统 Harness 数据（~/.dsh）仍保留，可再次卸载并勾选彻底清理', 'ok')
      setPrimary({ label: '启动 DeepSeek Harness', onClick: autoStart })
      setUninstallVisible(true)
    }
  } else {
    setStatus('卸载失败', '请查看日志后重试', 'err')
    setPrimary({ label: '重试启动', onClick: autoStart })
    setUninstallVisible(true)
  }
}

/* ---------------- 事件绑定 ---------------- */

btnUninstall.addEventListener('click', doUninstall)
btnVersion.addEventListener('click', () => window.dshAPI.showAbout())

// 快捷键提示与顶部菜单一致，按平台区分：
// - macOS：系统符号键帽 ⇧⌘H（与菜单显示一致）
// - Windows/Linux：文字键帽 Ctrl+Shift+H（Windows 系统菜单的加速器显示惯例就是纯文本；
//   Windows 的 ⊞ 键图标只在快捷键含 Win 键时才用，我们的快捷键不涉及）
const keysBack = document.getElementById('keys-back')
if (keysBack) {
  const ua = navigator.userAgent
  const isMac = ua.includes('Macintosh') || ua.includes('iPhone') || ua.includes('iPad')
  const keys = isMac ? ['⇧', '⌘', 'H'] : ['Ctrl', 'Shift', 'H']
  keysBack.innerHTML = keys.map((k) => `<kbd>${k}</kbd>`).join('')
}
btnCopyLog.addEventListener('click', copyLog)
btnClearLog.addEventListener('click', clearLog)

window.dshAPI.onLog((line) => appendLog(line))
window.dshAPI.onDshExited(async (code) => {
  const s = await window.dshAPI.status()
  renderFacts(s)
  if (s.alive) return
  setStatus('DeepSeek Harness 进程已退出', code != null ? `退出码 ${code}` : '进程意外退出', 'err')
  setPrimary({ label: '重试启动', onClick: autoStart })
  setUninstallVisible(true)
})

/* ---------------- 鼠标交互背景（粒子水波，无光晕） ---------------- */

let mouseX = -9999
let mouseY = -9999

window.addEventListener('mousemove', (e) => {
  mouseX = e.clientX
  mouseY = e.clientY
})

/* ---------------- 粒子涟漪系统（canvas：水波涟漪带动粒子，空闲聚成螃蟹） ---------------- */

const particleCanvas = document.getElementById('particles') as HTMLCanvasElement
const pctx = particleCanvas.getContext('2d')!

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  alpha: number
  twinkle: number
  orange: boolean // 形状粒子用螃蟹橙
  violet: boolean // 散点粒子：蓝/紫二选一
  isShape: boolean
  sx: number // 归一化目标（形状内 0..1 / 散点屏幕比例）
  sy: number
  tx: number // 当前目标像素位置
  ty: number
}

let pW = 0
let pH = 0
let particles: Particle[] = []
/** 螃蟹图标采样点（归一化 0..1） */
let shapePoints: { x: number; y: number }[] = []
let shapeReady = false
/** 螃蟹形状包围盒（归一化 0..1）：用于把形状中心对齐到显示中心，避免偏上/偏下 */
let shapeBounds = { minX: 0, minY: 0, maxX: 1, maxY: 1 }
/** 螃蟹显示中心与尺寸 */
let cx = 0
let cy = 0
let csize = 0

const SHAPE_N = 400 // 螃蟹形状粒子数（只采橙色蟹身，400 粒保证轮廓清晰）
const AMBIENT_N = 48 // 背景杂散粒子数

/* ---------------- 水面网格（water ripple：波沿轨迹扩散，非固定圆形） ---------------- */

const GW = 170 // 网格列数
let GH = 0
let hA: Float32Array // 当前高度场
let hB: Float32Array // 上一帧（传播用）
let cellW = 0
let cellH = 0
const WAVE_DAMP = 0.975 // 阻尼：波持久（传播慢、消散慢，波纹清晰可见）

function initWater(): void {
  GH = Math.max(60, Math.min(130, Math.round((GW * pH) / pW)))
  hA = new Float32Array(GW * GH)
  hB = new Float32Array(GW * GH)
  cellW = pW / GW
  cellH = pH / GH
  initWaveCanvas()
}

/* 波高可视化：低分辨率 → 双线性放大 2x → 拉伸上屏（波纹细腻清晰） */
let waveLow: HTMLCanvasElement
let waveCtxLow: CanvasRenderingContext2D
let waveImg: ImageData
let waveHigh: HTMLCanvasElement
let waveCtxHigh: CanvasRenderingContext2D

function initWaveCanvas(): void {
  waveLow = document.createElement('canvas')
  waveLow.width = GW
  waveLow.height = GH
  waveCtxLow = waveLow.getContext('2d')!
  waveImg = waveCtxLow.createImageData(GW, GH)
  waveHigh = document.createElement('canvas')
  waveHigh.width = GW * 2
  waveHigh.height = GH * 2
  waveCtxHigh = waveHigh.getContext('2d')!
}

/** 把波高场渲染为水波（仅显示强波峰/波谷，弱波不画 → 背景干净不染色） */
function renderWaves(): void {
  const data = waveImg.data
  const n = GW * GH
  for (let i = 0; i < n; i++) {
    const v = hA[i]
    if (v > 0.04) {
      // 波峰：亮高光（主题感知配色）
      const a = Math.min(84, v * 12)
      data[i * 4] = wPeak[0]
      data[i * 4 + 1] = wPeak[1]
      data[i * 4 + 2] = wPeak[2]
      data[i * 4 + 3] = a
    } else if (v < -0.04) {
      // 波谷：暗蓝阴影
      const a = Math.min(64, -v * 9)
      data[i * 4] = wTrough[0]
      data[i * 4 + 1] = wTrough[1]
      data[i * 4 + 2] = wTrough[2]
      data[i * 4 + 3] = a
    } else {
      data[i * 4 + 3] = 0
    }
  }
  waveCtxLow.putImageData(waveImg, 0, 0)
  // 关键：先清空再叠加（否则历史波纹累积在 waveHigh 上，永不褪色）
  waveCtxHigh.clearRect(0, 0, GW * 2, GH * 2)
  waveCtxHigh.drawImage(waveLow, 0, 0, GW * 2, GH * 2) // 双线性放大，减少拉伸模糊
  pctx.drawImage(waveHigh, 0, 0, pW, pH)
}

/** 在屏幕坐标 (x, y) 注入水波扰动 */
function disturb(x: number, y: number, amount: number): void {
  const gx = Math.floor(x / cellW)
  const gy = Math.floor(y / cellH)
  if (gx < 1 || gy < 1 || gx >= GW - 1 || gy >= GH - 1) return
  hA[gy * GW + gx] += amount
}

/** 波场传播一帧（经典 water ripple 双缓冲；边界吸收 → 波到边缘即消散，不反射残留） */
function propagateWater(): void {
  for (let y = 1; y < GH - 1; y++) {
    const row = y * GW
    for (let x = 1; x < GW - 1; x++) {
      const i = row + x
      const avg = (hA[i - 1] + hA[i + 1] + hA[i - GW] + hA[i + GW]) * 0.25
      hB[i] = avg * 2 - hB[i]
      hB[i] *= WAVE_DAMP
    }
  }
  // 边界吸收：四边清零，防止反射导致波纹残留
  const last = GW * GH
  for (let x = 0; x < GW; x++) {
    hB[x] = 0
    hB[last - GW + x] = 0
  }
  for (let y = 0; y < GH; y++) {
    hB[y * GW] = 0
    hB[y * GW + GW - 1] = 0
  }
  const tmp = hA
  hA = hB
  hB = tmp
}

/* 主题感知：粒子/涟漪颜色跟随系统明暗（CSS 变量），缓存 + change 监听 */
const cssVar = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim()
let pOrange = '255, 158, 70'
let pBlue = '140, 170, 255'
let pViolet = '168, 150, 255'
/** 波纹配色（主题感知：深色下波峰亮白，浅色下波峰深蓝才可见） */
let wPeak: [number, number, number] = [210, 230, 255]
let wTrough: [number, number, number] = [45, 78, 165]
const refreshThemeColors = (): void => {
  pOrange = cssVar('--particle-orange') || pOrange
  pBlue = cssVar('--particle-blue') || pBlue
  pViolet = cssVar('--particle-violet') || pViolet
  const light = window.matchMedia('(prefers-color-scheme: light)').matches
  if (light) {
    wPeak = [66, 118, 235] // 浅色背景：波峰用深蓝
    wTrough = [28, 56, 138]
  } else {
    wPeak = [210, 230, 255] // 深色背景：波峰用亮白
    wTrough = [45, 78, 165]
  }
}
refreshThemeColors()
window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', refreshThemeColors)

/** 当前根字号（窗口缩放适配粒子大小） */
const rootFs = (): number => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

/** 离屏采样 ClawMate 螃蟹 logo：只采橙色蟹身像素（排除蓝色背景/白色冲浪板/白色 dsh 字），聚合后是清晰螃蟹 */
function sampleShape(): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      try {
        const S = 110
        const off = document.createElement('canvas')
        off.width = S
        off.height = S
        const octx = off.getContext('2d', { willReadFrequently: true })!
        octx.drawImage(img, 0, 0, S, S)
        const data = octx.getImageData(0, 0, S, S).data
        const pts: { x: number; y: number }[] = []
        let minX = 1
        let minY = 1
        let maxX = 0
        let maxY = 0
        for (let y = 0; y < S; y++) {
          for (let x = 0; x < S; x++) {
            const i = (y * S + x) * 4
            const r = data[i]
            const g = data[i + 1]
            const b = data[i + 2]
            // 橙色螃蟹：R 显著高于 G/B（排除蓝色海浪背景 + 白色冲浪板/dsh 字）
            if (r > 120 && r > g + 25 && r > b + 40) {
              const nx = x / S
              const ny = y / S
              pts.push({ x: nx, y: ny })
              if (nx < minX) minX = nx
              if (ny < minY) minY = ny
              if (nx > maxX) maxX = nx
              if (ny > maxY) maxY = ny
            }
          }
        }
        if (pts.length > 0) {
          shapePoints = pts
          shapeBounds = { minX, minY, maxX, maxY }
          shapeReady = true
        }
      } catch {
        /* 采样失败则退回纯散点 */
      }
      resolve()
    }
    img.onerror = () => resolve()
    img.src = iconUrl
  })
}

/** 形状采样点 → 显示目标位置（包围盒中心对齐 cx,cy，最大边撑满 csize） */
function shapeTarget(sx: number, sy: number): { tx: number; ty: number } {
  const b = shapeBounds
  const bw = Math.max(0.001, b.maxX - b.minX)
  const bh = Math.max(0.001, b.maxY - b.minY)
  const scale = csize / Math.max(bw, bh)
  return {
    tx: cx + (sx - (b.minX + b.maxX) / 2) * scale,
    ty: cy + (sy - (b.minY + b.maxY) / 2) * scale
  }
}

function resizeParticles(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  pW = window.innerWidth
  pH = window.innerHeight
  particleCanvas.width = pW * dpr
  particleCanvas.height = pH * dpr
  particleCanvas.style.width = `${pW}px`
  particleCanvas.style.height = `${pH}px`
  pctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  // 螃蟹：随视口比例缩放（窗口变大 → 螃蟹变大），视口顶部居中
  cx = pW / 2
  cy = pH * 0.22
  csize = Math.min(pW * 0.32, pH * 0.26)
  initWater()
  if (particles.length === 0) {
    buildParticles()
    return
  }
  // 窗口变化：只更新粒子目标位置（平滑 spring 迁移），不重置位置/重聚合
  for (const p of particles) {
    if (p.isShape) {
      const t = shapeTarget(p.sx, p.sy)
      p.tx = t.tx
      p.ty = t.ty
    } else {
      p.tx = p.sx * pW
      p.ty = p.sy * pH
    }
  }
}

function buildParticles(): void {
  const fs = rootFs() / 16 // 粒子大小随窗口缩放
  const list: Particle[] = []
  // 形状粒子（目标 = 螃蟹采样点映射到显示区域，包围盒中心对齐）；初始随机散布，打开后动画聚合
  if (shapeReady && shapePoints.length > 0) {
    const step = shapePoints.length / SHAPE_N
    for (let i = 0; i < SHAPE_N; i++) {
      const sp = shapePoints[Math.floor(i * step)]
      const t = shapeTarget(sp.x, sp.y)
      list.push({
        x: Math.random() * pW,
        y: Math.random() * pH,
        vx: 0,
        vy: 0,
        r: (1.0 + Math.random() * 1.4) * fs,
        alpha: 0.45 + Math.random() * 0.4,
        twinkle: Math.random() * Math.PI * 2,
        orange: true,
        violet: false,
        isShape: true,
        sx: sp.x,
        sy: sp.y,
        tx: t.tx,
        ty: t.ty
      })
    }
  }
  // 杂散粒子（目标 = 随机散点，无交互时分布全屏；颜色更深更浓郁）
  for (let i = 0; i < AMBIENT_N; i++) {
    const tx = Math.random() * pW
    const ty = Math.random() * pH
    list.push({
      x: tx + (Math.random() - 0.5) * 60,
      y: ty + (Math.random() - 0.5) * 60,
      vx: 0,
      vy: 0,
      r: (0.8 + Math.random() * 1.2) * fs,
      alpha: 0.32 + Math.random() * 0.3,
      twinkle: Math.random() * Math.PI * 2,
      orange: false,
      violet: Math.random() < 0.35,
      isShape: false,
      sx: tx / pW,
      sy: ty / pH,
      tx,
      ty
    })
  }
  particles = list
}

/** 鼠标轨迹尾迹：仅在移动时注入扰动（静止无持续圆形波源） */
let lastMX = -1
let lastMY = -1
let mouseMoved = false
let waveFrame = 0

function tickParticles(t: number): void {
  // 波场传播：每 3 帧一次 → 波速慢（0.33 单元/帧），扩散从容可看清
  waveFrame++
  if (waveFrame % 3 === 0) {
    propagateWater()
  } else {
    const n = GW * GH
    for (let i = 0; i < n; i++) {
      hA[i] *= 0.985
      hB[i] *= 0.985
    }
  }
  // 鼠标移动中 → 在鼠标位置注入扰动（轨迹拖出水波尾迹，移动越快波越强）
  if (mouseX !== lastMX || mouseY !== lastMY) {
    const moved = Math.hypot(mouseX - lastMX, mouseY - lastMY)
    if (moved > 2) {
      mouseMoved = true
      disturb(mouseX, mouseY, Math.min(2.6, 0.7 + moved * 0.08))
    }
    lastMX = mouseX
    lastMY = mouseY
  }

  pctx.clearRect(0, 0, pW, pH)
  // 渲染波纹（先画波，粒子在波上层）
  renderWaves()
  for (const p of particles) {
    // 粒子被水波场梯度带动：速度积累 + 直接位移（即时跟随，明显可见）
    const gx = Math.max(1, Math.min(GW - 2, Math.floor(p.x / cellW)))
    const gy = Math.max(1, Math.min(GH - 2, Math.floor(p.y / cellH)))
    const gi = gy * GW + gx
    const gdx = hA[gi + 1] - hA[gi - 1]
    const gdy = hA[gi + GW] - hA[gi - GW]
    p.vx += gdx * 0.55
    p.vy += gdy * 0.55
    p.x += gdx * 0.35 // 直接位移：波推多少粒子走多少，无滞后
    p.y += gdy * 0.35
    // spring 回聚目标：很弱（波过之后才缓缓归位，不被"拉回聚合"打断跟随）
    p.vx += (p.tx - p.x) * 0.0035
    p.vy += (p.ty - p.y) * 0.0035
    p.vx *= 0.94
    p.vy *= 0.94
    // 限制最大速度，避免波过强时粒子飞散
    const sp = Math.hypot(p.vx, p.vy)
    const MAX_SPEED = 7
    if (sp > MAX_SPEED) {
      p.vx = (p.vx / sp) * MAX_SPEED
      p.vy = (p.vy / sp) * MAX_SPEED
    }
    p.x += p.vx
    p.y += p.vy
    // 呼吸透明度
    const a = p.alpha * (0.7 + 0.3 * Math.sin(t * 0.0016 + p.twinkle))
    const color = p.orange ? pOrange : p.violet ? pViolet : pBlue
    pctx.beginPath()
    pctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    pctx.fillStyle = `rgba(${color}, ${a.toFixed(3)})`
    pctx.fill()
  }
  requestAnimationFrame(tickParticles)
}

window.addEventListener('resize', resizeParticles)
window.addEventListener('mousedown', (e) => {
  disturb(e.clientX, e.clientY, 4) // 点击激起涟漪
})

void sampleShape().then(() => {
  resizeParticles()
  requestAnimationFrame(tickParticles)
})

/* ---------------- 打赏弹窗 ---------------- */

import QRCode from 'qrcode'

const donateModal = $('donate-modal')
const donateClose = $<HTMLButtonElement>('donate-close')
const donateError = $<HTMLElement>('donate-error')
const donateAmounts = $('donate-amounts')
const donateStepAmount = $('donate-step-amount')
const donateStepWechat = $('donate-step-wechat')
const donateStepAlipay = $('donate-step-alipay')
const donateStepSuccess = $('donate-step-success')
const donateQr = $<HTMLCanvasElement>('donate-qr')
const btnDonate = $<HTMLButtonElement>('btn-donate')
const btnDonateBack1 = $<HTMLButtonElement>('donate-back-1')
const btnDonateBack2 = $<HTMLButtonElement>('donate-back-2')
const donateAlipayAmount = $('donate-alipay-amount')
const donateSuccessAmount = $('donate-success-amount')

let donateAmount = 0
let donateOrderNo = ''
let donateTimer: number | null = null

function showDonateStep(el: HTMLElement): void {
  for (const s of [donateStepAmount, donateStepWechat, donateStepAlipay, donateStepSuccess]) {
    s.hidden = s !== el
  }
  donateError.hidden = true
}

function stopDonatePoll(): void {
  if (donateTimer !== null) {
    clearInterval(donateTimer)
    donateTimer = null
  }
}

function openDonate(): void {
  donateAmount = 0
  donateOrderNo = ''
  stopDonatePoll()
  showDonateStep(donateStepAmount)
  donateModal.hidden = false
  // 默认选中 5 元
  for (const b of donateAmounts.querySelectorAll<HTMLButtonElement>('.amount-btn')) {
    b.classList.toggle('active', b.dataset.amount === '5')
  }
  donateAmount = 5
}

function closeDonate(): void {
  stopDonatePoll()
  donateModal.hidden = true
}

function setDonateError(msg: string): void {
  donateError.textContent = msg
  donateError.hidden = false
}

/** 支付按钮加载态：点击后禁用 + 转圈 + "正在下单…"，请求结束恢复（失败时） */
function setMethodLoading(on: boolean, activeMethod?: 'alipay' | 'wechat'): void {
  donateModal.querySelectorAll<HTMLButtonElement>('.method-btn').forEach((b) => {
    if (on) {
      if (b.dataset.method === activeMethod) {
        b.dataset.orig = b.textContent ?? ''
        b.textContent = '正在下单…'
        b.classList.add('loading')
      }
      b.disabled = true
    } else {
      if (b.dataset.orig !== undefined) {
        b.textContent = b.dataset.orig
        delete b.dataset.orig
      }
      b.classList.remove('loading')
      // alipay 保持永久禁用（维护中）；wechat 恢复可点
      b.disabled = b.dataset.method === 'alipay'
    }
  })
}

async function payDonate(method: 'alipay' | 'wechat'): Promise<void> {
  if (!donateAmount) {
    setDonateError('请先选择金额')
    return
  }
  stopDonatePoll()
  donateError.hidden = true
  setMethodLoading(true, method)
  try {
    const r = await window.dshAPI.donateCreateOrder(donateAmount, method)
    console.log('[donate] create-order result:', JSON.stringify(r))
    // 注意：订单信息在 r.data 里（IPC 返回 { ok, data: { orderNo, paymentUrl, qrCode, amount } }）
    if (!r.ok) {
      setDonateError(r.error || '下单失败，请检查网络后重试')
      return
    }
    const d = r.data
    if (!d.orderNo) {
      setDonateError('下单失败：响应缺少订单号')
      return
    }
    donateOrderNo = d.orderNo

    if (method === 'wechat') {
      if (!d.qrCode) {
        setDonateError('未获取到二维码，请稍后重试')
        return
      }
      await QRCode.toCanvas(donateQr, d.qrCode, { width: 220, margin: 1, errorCorrectionLevel: 'M' })
      showDonateStep(donateStepWechat)
    } else {
      if (!d.paymentUrl) {
        setDonateError('未获取到支付链接，请稍后重试')
        return
      }
      donateAlipayAmount.textContent = `支付金额：¥${d.amount ?? donateAmount}`
      showDonateStep(donateStepAlipay)
      await window.dshAPI.openExternal(d.paymentUrl) // 浏览器打开支付宝
    }
    startDonatePoll()
  } finally {
    // 失败时恢复按钮；成功已切换步骤（隐藏），无视觉影响
    setMethodLoading(false)
  }
}

function startDonatePoll(): void {
  donateTimer = window.setInterval(async () => {
    if (!donateOrderNo) return
    const r = await window.dshAPI.donateCheckOrder(donateOrderNo)
    if (r.paid) {
      stopDonatePoll()
      donateSuccessAmount.textContent = `¥${donateAmount}，感谢你的支持！`
      showDonateStep(donateStepSuccess)
    }
  }, 2500)
}

btnDonate.addEventListener('click', openDonate)
donateClose.addEventListener('click', closeDonate)
donateModal.addEventListener('click', (e) => {
  if (e.target === donateModal) closeDonate() // 点击遮罩关闭
})
donateAmounts.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.amount-btn')
  if (!btn) return
  for (const b of donateAmounts.querySelectorAll<HTMLButtonElement>('.amount-btn')) {
    b.classList.toggle('active', b === btn)
  }
  donateAmount = Number(btn.dataset.amount) || 0
})
donateModal.querySelectorAll<HTMLButtonElement>('.method-btn').forEach((btn) => {
  btn.addEventListener('click', () => void payDonate(btn.dataset.method as 'alipay' | 'wechat'))
})
btnDonateBack1.addEventListener('click', () => {
  stopDonatePoll()
  showDonateStep(donateStepAmount)
})
btnDonateBack2.addEventListener('click', () => {
  stopDonatePoll()
  showDonateStep(donateStepAmount)
})

/* ---------------- 启动 ---------------- */

// 演示模式：?demo=<phase> 跳过检测直接渲染某个状态（仅用于截图/演示）
const demoPhase = new URLSearchParams(location.search).get('demo')
const demoStatus = (phase: string): DshStatus | null => {
  if (phase === 'not-installed')
    return { installed: false, alive: false, nodeReady: true, nodeSource: 'system', installSource: 'none' }
  if (phase === 'installed-app')
    return { installed: true, alive: false, nodeReady: true, nodeSource: 'system', installSource: 'app' }
  if (phase === 'installed-system')
    return { installed: true, alive: false, nodeReady: true, nodeSource: 'system', installSource: 'system' }
  if (phase === 'running')
    return { installed: true, alive: true, nodeReady: true, nodeSource: 'system', installSource: 'system' }
  return null
}

const ds = demoPhase ? demoStatus(demoPhase) : null
if (ds) {
  renderFacts(ds)
  if (demoPhase === 'not-installed') {
    setStatus('尚未安装 DeepSeek Harness', '一键安装 DeepSeek Harness，完成后自动进入', 'idle')
    setPrimary({ label: '一键安装 DeepSeek Harness', onClick: doInstall })
    setUninstallVisible(false)
  } else if (demoPhase === 'installed-app' || demoPhase === 'installed-system') {
    setStatus(
      demoPhase === 'installed-app' ? '已安装 DeepSeek Harness' : '检测到系统已装 DeepSeek Harness',
      demoPhase === 'installed-app' ? '准备就绪，可启动服务' : '可直接启动使用（首次会从镜像源拉取官方包）',
      'idle'
    )
    setPrimary({ label: '启动 DeepSeek Harness', onClick: autoStart })
    setUninstallVisible(true)
  } else if (demoPhase === 'running') {
    setStatus('DeepSeek Harness 运行中', '服务已在运行', 'ok')
    setPrimary({ label: '进入 DeepSeek Harness', onClick: () => window.dshAPI.openUI() })
    setUninstallVisible(true)
  }
} else {
  setStatus('正在检测环境', '正在检查 DeepSeek Harness 安装状态', 'loading')
  setPrimary(null)
  refresh()
}
