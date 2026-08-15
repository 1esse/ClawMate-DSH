# ClawMate-DSH 项目长期记忆

## Git 约定
- **不主动 git push / commit**：代码改完留在工作区，用户自己选择合适的时机推送。除非用户明确要求。
- 打赏功能后端接口（donate/create-order）由 ClawMate-Server 后端智能体负责实现，本客户端只负责联调对接。

## 关键架构
- Electron 43 + electron-vite + TypeScript；主进程 src/main/，渲染层 src/renderer/（粒子聚合螃蟹 + 水波涟漪背景）
- dsh 管理：一键安装/卸载（npm 镜像源 + 回退官方源）、自动启动套壳官方 Web UI（127.0.0.1:3080）
- 发布：electron-updater 无感升级（OSS generic，/releases/dsh 独立目录，mac/win 分目录）
- 支付：复用 ClawMate-Server 后端（120.27.19.183:3002 / dev localhost:3002），客户端 src/main/donate.ts
