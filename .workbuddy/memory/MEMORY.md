# ClawMate-DSH 项目长期记忆

## Git 约定
- **不主动 git push / commit**：代码改完留在工作区，用户自己选择合适的时机推送。除非用户明确要求。
- 打赏功能后端接口（donate/create-order）由 ClawMate-Server 后端智能体负责实现，本客户端只负责联调对接。

## 代码约定
- **始终默认跨平台**（mac/win/linux），写完自查平台差异（命令/路径/spawn/图标/环境变量），不依赖用户提醒
- 生产环境 PATH 精简 → node 探测必须扫描常见安装目录（mac: nvm/brew；win: Program Files/APPDATA nvm）+ 子进程 PATH 注入 node 目录
- 图标按平台：dev png / mac icns / win ico
- npm scripts 用 cross-env（Windows 不认 `env -u`）

## 关键架构
- Electron 43 + electron-vite + TypeScript；主进程 src/main/，渲染层 src/renderer/（粒子聚合螃蟹 + 水波涟漪背景）
- dsh 管理：一键安装/卸载（npm 镜像源 + 回退官方源）、自动启动套壳官方 Web UI（127.0.0.1:3080）
- 发布：electron-updater 无感升级（OSS generic，releases-dsh 连字符目录，mac/win 分目录）
- 支付：复用 ClawMate-Server 后端（https://api.clawmate.site / dev localhost:3000），客户端 src/main/donate.ts；微信可用，支付宝商户额度被风控置灰「维护中」
- 本地生产预览：`npm run electron:preview:mac`（--dir + identity=null 跳过签名，4.7s 出包）

## dsh 插件机制（dsh-plugins/，2026-08-20 沉淀）
- 插件 = ESM npm 包：package.json 声明 `dsh.bundle.patch`（服务端 cordis.patch.yml）+ `dsh.client`（前端模块，exports["./client"]，factory 返回 { apply }）；安装链：`dsh plugin --profile web add file:<路径>` + 复制实体到共享层 `~/.dsh/profiles/node_modules/@clawmate/*`（symlink 不可靠，实体最稳；web 层与源目录为硬链接，改源即同步）
- **client.js 代码 dsh 启动时扫描进内存、经 __DSH_BOOT__ 注入 HTML；但实测 dsh 对 client 模块是动态读盘的**（改 client.js 后刷新页面即生效，必要时重启 dsh）
- **改 client.js 后必须重启 dsh 才能让插件代码生效的场景**：服务端端收集的 bundle（index.js）；浏览器端 client 模块动态读盘
- 定位官方 UI 元素：**优先 `data-slot` 属性**（如 `[data-slot="conversation.composer.dock"]`，官方 slot 契约、跨版本稳定）而非全文文本搜索或哈希类名
- 插件注释块内**禁止出现 `*/` 序列**（会提前终止块注释 → SyntaxError）
- 浏览器端 cordis 把每个 client 插件当插件加载：**factory 必须返回 { apply }**，否则 "invalid plugin received undefined"

## dsh 主题机制（粒子插件适配踩坑，2026-08-20）
- 初始主题：服务端 bootThemeScript（dsh-client-ui-theme/lib/index.js）用 `matchMedia` 判定（跟随系统时），只设 `body[data-ds-dark-theme]` + html color-scheme，**不设 tokens**
- 切换主题：ThemePresenter（dsh-client-ui-layout client.js）`body.setAttribute/removeAttribute('data-ds-dark-theme')` + `document.documentElement.style.colorScheme` + `body.style.setProperty('--dsw-*', ...)`（仅登记 appliedTokens，初始不经它应用的 tokens 切换时可能残留 → 插件侧在主题切换后清理 body.style 残留 --dsw-*）
- **Electron 窗口 `webContents.backgroundColor` 创建时固定、不跟随 dsh 主题** → 粒子浅色半透明 + 固定深色 webContents = 灰蒙。修复：preload 暴露 `notifyThemeChange` → ipcMain 'app:theme-changed' → `win.setBackgroundColor`（dsh 页面插件可访问 window.dshAPI）
- **Electron 渲染进程 matchMedia 与 nativeTheme 可能不一致**（headless 实测），主题判定不要只信 matchMedia；粒子插件 isDarkNow 顺序：body 属性 → html color-scheme → 界面实际渲染背景亮度探测 → matchMedia 兜底
