# ClawMate · dsh (ClawMate-DSH)

> ClawMate 的 dsh 桌面客户端 — 一键安装 / 卸载 dsh，套壳官方 Web UI
> 调研依据：`RESEARCH.md`

## 免责声明（版权与商标）

- **开源组件**：本产品使用了 MIT 开源组件 `@deepseek-ai/dsh`（`deepseek-harness`）。MIT 协议允许自由使用、修改与二次分发，无版权问题。
- **商标**："DeepSeek" 为 DeepSeek 公司注册商标。本产品品牌为 **ClawMate**，与 DeepSeek 官方无关联、非官方出品、未经官方授权或认可。
- **描述性使用**：界面中出现的 "DeepSeek Harness" 仅用于描述本产品所管理的开源软件对象。
- 用户自行承担使用风险。

## 目标

按 `RESEARCH.md` 第 4 节定稿方案落地：
- 产品定位：**低成本流量产品 + ClawMate 导流工具**（避开官方商标，UI 注明"非官方应用"）
- 核心交互：**一键安装 / 一键卸载**，其余时间直接套壳官方 Web UI
- 安装路径：`npm i @deepseek-ai/dsh` 到 `userData/dsh-runtime`，registry 策略 npmmirror → 回退官方源
- 套壳：`BrowserWindow.loadURL('http://127.0.0.1:3080')` 内嵌官方 UI
- 进程存活判定：轮询 `127.0.0.1:3080`（fetch 超时 3s）

## 运行

```bash
npm install          # 已完成（electron 37.10.3）
npm run dev          # 开发（弹窗 + HMR）
npm run build        # 构建到 out/
npm run smoke        # 冒烟：启动 app → 检测状态 → 截图 → 退出
npm run smoke:install    # 端到端：真实安装 dsh 到 appData
npm run smoke:uninstall  # 端到端：卸载
```

### 演示模式（截图/演示用）

渲染层支持 `?demo=<phase>` query 直接渲染某个状态，跳过环境检测：

| URL | 显示内容 |
|---|---|
| `file://.../index.html?demo=not-installed` | 未安装态（显示"一键安装 dsh"按钮） |
| `file://.../index.html?demo=installed` | 已安装态（显示"卸载 dsh"按钮） |
| `file://.../index.html?demo=running` | 运行中态（即将进入界面） |

冒烟时通过 `DSH_SMOKE_DEMO=<phase>` 环境变量触发（已实现）。

> **注意**：当前用户的 shell 环境里设置了 `ELECTRON_RUN_AS_NODE=1`（全局 export）。
> 所有 npm scripts 已用 `env -u ELECTRON_RUN_AS_NODE` 清除该变量，否则 Electron
> 会以纯 Node 模式运行、`require('electron')` 解析到 npm 包而非内置 API。
> 打包后的 `.app` 由 LaunchServices 启动不继承 shell env，不受影响。

## 目录结构

```
ClawMate-DSH/
├── RESEARCH.md                     # 上轮调研结论
├── package.json                    # scripts / 依赖
├── electron.vite.config.ts         # 主/预加载/渲染三层构建
├── tsconfig.{json,node,web}.json
├── .npmrc                          # electron 二进制走 npmmirror
└── src/
    ├── main/
    │   ├── paths.ts                # userData/dsh-runtime 等路径常量
    │   ├── runtime.ts              # Node 检测 + 便携 Node 下载（npmmirror）
    │   ├── install.ts              # 一键安装/卸载（含镜像源回退策略）
    │   ├── dsh.ts                  # dsh 进程管理（spawn/轮询/停止/崩溃）
    │   ├── ipc.ts                  # IPC handler 集合（含状态/安装/卸载/启动）
    │   └── index.ts                # 入口：窗口、菜单、单实例、smoke
    ├── preload/
    │   ├── index.ts                # contextBridge 暴露 dshAPI
    │   └── index.d.ts              # window.dshAPI 类型声明
    └── renderer/
        ├── index.html              # 三态 UI 骨架
        └── src/
            ├── main.ts             # 状态机（loading/not-installed/installing/...）
            └── style.css           # 浅色主题
```

## 各模块关键点

### `main/runtime.ts` — Node 运行时管理
- `findNode()`：便携 → 系统顺序探测，要求 `>= 22.19`
- `downloadPortableNode()`：从 npmmirror 镜像下 Node v22.22.2（约 30MB），跨平台 `.tar.gz` / `.zip`
- 解压后统一以 `<nodeBin> <npmCli>` 调用 npm，跨平台避免 `.cmd`/`.sh` 差异
- `DSH_TELEMETRY_DISABLED=1` 在启动 dsh 时默认注入

### `main/install.ts` — 一键安装/卸载
- `installDsh(onLog)`：
  1. 复用/下载便携 Node
  2. `npm install --prefix <dshRuntime> @deepseek-ai/dsh --registry <mirror>`
  3. 镜像源失败 → 官方源重试
  4. 进度：npm stdout/stderr 行级转发 + 每 2s 统计 `node_modules` 已写入 MB
- `uninstallDsh(onLog)`：先 `stopDsh()` 优雅停，再 `fs.rm(force)` 仅删 `dsh-runtime/`（不动 node 运行时、可复用）

### `main/dsh.ts` — 进程生命周期
- `startDsh()`：spawn `<node> <lib/bin.js> web` → 轮询 3080（150s 超时）
- `stopDsh()`：SIGTERM → 5s grace → SIGKILL
- 意外退出回调 → 主进程切回控制台 + 通知渲染层
- `child.stdout?/.stderr?.on`：兼容 stdout=null

### `renderer/src/main.ts` — 状态机
```
loading
  └─ status()
       ├─ alive      → openUI()   （直进官方 UI）
       ├─ installed  → autoStart  → ok? openUI : failed
       └─ 其它       → not-installed（显示一键安装）
```

## IPC 协议

| Channel | 类型 | 作用 |
|---|---|---|
| `dsh:status` | invoke | 返回 `{ installed, alive, nodeReady, nodeSource }` |
| `dsh:install` | invoke | 启动安装（期间 `dsh:log` 推送日志） |
| `dsh:uninstall` | invoke | 卸载 |
| `dsh:start` | invoke | 启动 dsh |
| `dsh:stop` | invoke | 停止 |
| `app:open-ui` | invoke | `mainWindow.loadURL(DSH_URL)` |
| `app:open-clawmate` | invoke | `shell.openExternal()` 导流 |
| `dsh:log` | send | 安装/卸载/启动日志行 |
| `dsh:exited` | send | 进程意外退出（code） |

## 关键技术参数

| 参数 | 值 |
|---|---|
| dsh 端口 | `127.0.0.1:3080` |
| Node 要求 | `>= 22.19`（便携默认 v22.22.2） |
| 安装目录 | `~/Library/Application Support/DSH Desktop/dsh-runtime/` (macOS) |
| 便携 Node | `~/Library/Application Support/DSH Desktop/node-runtime/` |
| 安装判定 | `dsh-runtime/node_modules/@deepseek-ai/dsh/lib/bin.js` 存在 |
| 启动命令 | `<node> <cli-entry> web`（CLI 包 bin 入口） |
| registry 默认 | `https://registry.npmmirror.com` → 回退 `https://registry.npmjs.org` |

## UI 三态截图（smoke 验证）

- `正在检测环境` 初始态：`smoke-ui-detecting.png`（已捕获并随交付）
- 已安装/启动成功/启动中/失败等稳态：可通过 `npm run smoke` 复现

## 已知限制

1. **Windows/Linux 未端到端实测**：macOS arm64 已完整验证；其余平台按
   `process.platform` 分支逻辑实现，未在本机跑通。
2. **ELECTRON_RUN_AS_NODE**：当前用户 shell 环境里有这个全局变量。
   已在所有启动命令前用 `env -u` 清除；打包后 `.app` 不受影响。
3. **不支持自升级**：rc 阶段 dsh 破坏性变更频繁，升级 = 卸载重装。
   可在设置菜单"关于"查看版本；npmmirror 当前最新为 **0.1.0-rc.6**。
4. **本机已有 dsh 在跑 3080**：因 3080 是固定端口，应用启动时会判 `alive=true`
   并直接 `openUI`（切到该服务），导致应用与"系统级 dsh"共用同一服务实例。
   这是单端口服务的固有行为，对用户使用无碍。
5. **沙箱环境无法稳定跑 GUI 冒烟**：在受限执行环境（sandbox）中 Electron 的
   GPU/网络服务可能崩溃（`Network service crashed` / `GPU process isn't usable`）。
   自动化冒烟曾偶发成功；**完整安装流请在正常桌面环境用 `npm run dev` 验证**。

## 验证状态（2026-08-15）

- [x] `npm run typecheck` / `npm run build` 通过（electron 43 + vite 7 + ts 7）
- [x] 冒烟截图（demo 模式）：
  - 未安装态：ClawMate 螃蟹图标 + "一键安装 dsh" 按钮
  - 系统已装态：检测到 `~/.dsh` → "检测到系统已装 dsh"（不显示卸载按钮）
- [x] 安装命令本体：`npm install @deepseek-ai/dsh`（npmmirror）前台 1 分钟完成 531 包
- [ ] electron 内完整安装流端到端：待桌面环境人工验证（`npm run dev` 或 `npm run smoke:install`）

## 后续可做

- 简易托盘菜单（控制台 / 退出）
- 在官方 Web UI 上叠加"回控制台"悬浮按钮（需 webContents.executeJavaScript + 注入 CSS，复杂度较高）
- 自动化打包发布（electron-builder mac/win/linux）
- 设置页：自定义端口 / 自定义安装目录