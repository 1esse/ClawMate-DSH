# ClawMate-DSH 项目长期记忆

## Git 约定
- **不主动 git push / commit**：代码改完留在工作区，用户自己选择合适的时机推送。除非用户明确要求。
- 打赏功能后端接口（donate/create-order）由 ClawMate-Server 后端智能体负责实现，本客户端只负责联调对接。

## 代码约定
- **始终默认跨平台**（mac/win/linux），写完自查平台差异（命令/路径/spawn/图标/环境变量），不依赖用户提醒
- 生产环境 PATH 精简 → node 探测必须扫描常见安装目录（mac: nvm/brew；win: Program Files/APPDATA nvm）+ 子进程 PATH 注入 node 目录
- **GUI 启动 Electron 主进程 PATH 是 launchd 默认（/usr/bin:/bin:/usr/sbin:/sbin），不含 ~/.nvm、/opt/homebrew**——终端能用 ≠ app 能用（终端 shell 注入 nvm PATH，app 不继承）。**正解 = 用 shell-path 从用户默认 shell 读完整真实 PATH 注入主进程（src/main/env.ts `ensureFullPath()`，app.whenReady 第一行调用，win32 无需处理），此后所有裸 `spawnSync('<cmd>')` 结果 ≡ 用户终端 ≡ 下游实际使用。** 这是 2026-08-27 终极定论。
  - 切忌用「目录扫描兜底」找第二个可执行文件（findNode 兜底扫出 `~/.nvm/v25` 的 pnpm 10.32.1，而终端 PATH 用 `v24` 的 11.21.0 → app 显示 ≠ 终端，纯误导）。目录扫描找到的 pnpm/node 根本不在下游（dsh `spawnSync('pnpm')`）的子进程 PATH 里。
  - 只有「便携运行时/自托管 node」这类主进程 PATH 与 shell 都无法覆盖的才需要 findNode 扫目录；PATH 里的常规工具一律裸探测。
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
- **「插件失效」根因 + 回归官方方法（2026-08-27 定论，覆盖旧"手写文件注入"方案）**：插件被 cordis 加载的契约 = web profile 的 `package.json`（`dependencies` 含 `@clawmate/*` + `dsh.profile.bundles` 含插件名）+ pnpm 落地的实体。**正解是官方 `dsh plugin --profile web add file:<绝对路径>`**，由 dsh 内部 `spawnSync('pnpm', args)`（cwd=profile 目录）注册依赖 + 自动 `reconcilePlugins` 写 `dsh.profile.bundles`；`nodeLinker: hoisted` 把实体落到 `<profile>/node_modules/@clawmate/*`。
  - **为什么旧"手写文件注入"是错的（用户明确批评）**：绕过 plugin 命令手改 package.json + 复制实体到 `profiles/node_modules`，极易写错位置，且 dsh 启动的 `healProfilesModuleFallback` 每次重建 `profiles/node_modules` 会清空复制的实体。用户明确要求"用 dsh 官方方法，不要文件注入"。
  - **前置条件**：node 执行 dsh CLI + **pnpm 必须能命中**（`src/main/env.ts` 的 `ensureFullPath` 已把用户 shell 真实 PATH 注入主进程；`detectPnpm`/`installPnpm` 见 pnpm.ts）。两者齐备则官方链路必通。
  - **幂等**：已装的包 `dsh plugin add` 显示 `Already up to date`，不重复添加。
  - **验证插件被加载**：`node <dshCli> --profile web --dump-config | grep clawmate`，出现 `# == @clawmate/xxx` + `- id: clawmate-xxx` 即进 bundle 层。dump-config 需带 `--profile web`。
  - dsh CLI 入口 = `userData/dsh-runtime/node_modules/@deepseek-ai/dsh/lib/bin.js`（`getPaths().dshCliEntry`）；macOS userData = `~/Library/Application Support/<productName>`，productName="ClawMate dsh"。

## dsh 主题机制（粒子插件适配踩坑，2026-08-20）
- 初始主题：服务端 bootThemeScript（dsh-client-ui-theme/lib/index.js）用 `matchMedia` 判定（跟随系统时），只设 `body[data-ds-dark-theme]` + html color-scheme，**不设 tokens**
- 切换主题：ThemePresenter（dsh-client-ui-layout client.js）`body.setAttribute/removeAttribute('data-ds-dark-theme')` + `document.documentElement.style.colorScheme` + `body.style.setProperty('--dsw-*', ...)`（仅登记 appliedTokens，初始不经它应用的 tokens 切换时可能残留 → 插件侧在主题切换后清理 body.style 残留 --dsw-*）
- **Electron 窗口 `webContents.backgroundColor` 创建时固定、不跟随 dsh 主题** → 粒子浅色半透明 + 固定深色 webContents = 灰蒙。修复：preload 暴露 `notifyThemeChange` → ipcMain 'app:theme-changed' → `win.setBackgroundColor`（dsh 页面插件可访问 window.dshAPI）
- **Electron 渲染进程 matchMedia 与 nativeTheme 可能不一致**（headless 实测），主题判定不要只信 matchMedia；粒子插件 isDarkNow 顺序：body 属性 → html color-scheme → 界面实际渲染背景亮度探测 → matchMedia 兜底
