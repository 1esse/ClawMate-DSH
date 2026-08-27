"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
const electron = require("electron");
const node_path = require("node:path");
const node_fs = require("node:fs");
const node_child_process = require("node:child_process");
const promises = require("node:fs/promises");
const node_os = require("node:os");
const semver = require("semver");
const https = require("node:https");
const electronUpdater = require("electron-updater");
const shellPath = require("shell-path");
function _interopNamespaceDefault(e) {
  const n = Object.create(null, { [Symbol.toStringTag]: { value: "Module" } });
  if (e) {
    for (const k in e) {
      if (k !== "default") {
        const d = Object.getOwnPropertyDescriptor(e, k);
        Object.defineProperty(n, k, d.get ? d : {
          enumerable: true,
          get: () => e[k]
        });
      }
    }
  }
  n.default = e;
  return Object.freeze(n);
}
const https__namespace = /* @__PURE__ */ _interopNamespaceDefault(https);
const getPaths = () => {
  const userData = electron.app.getPath("userData");
  const dshRuntimeDir = node_path.join(userData, "dsh-runtime");
  const nodeRuntimeDir = node_path.join(userData, "node-runtime");
  const dshPkgDir = node_path.join(dshRuntimeDir, "node_modules", "@deepseek-ai", "dsh");
  const dshCliEntry2 = node_path.join(dshPkgDir, "lib", "bin.js");
  return { userData, dshRuntimeDir, nodeRuntimeDir, dshPkgDir, dshCliEntry: dshCliEntry2 };
};
const DSH_PORT = 3080;
const DSH_URL = `http://127.0.0.1:${DSH_PORT}`;
const DSH_STATE_DIR = node_path.join(node_os.homedir(), ".dsh");
const NODE_VERSION = "24.3.0";
const NODE_MIN = { major: 22, minor: 19 };
const NODE_MIN_LOWER = 24;
function parseVersion(v) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(v.trim());
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]) };
}
function satisfiesDshNode(v) {
  const p = parseVersion(v);
  if (!p) return false;
  if (p.major >= NODE_MIN_LOWER) return true;
  if (p.major > NODE_MIN.major) return true;
  if (p.major === NODE_MIN.major && p.minor >= NODE_MIN.minor) return true;
  return false;
}
function detectSystemNode() {
  try {
    let v = "";
    let nodeBin = "";
    const probe = node_child_process.spawnSync("node", ["-v"], { encoding: "utf8", timeout: 8e3, shell: false });
    if (probe.status === 0 && probe.stdout) {
      const ver = probe.stdout.trim();
      if (satisfiesDshNode(ver)) {
        v = ver;
        const whichCmd = process.platform === "win32" ? "where" : "which";
        const loc = node_child_process.spawnSync(whichCmd, ["node"], { encoding: "utf8", timeout: 8e3, shell: false });
        if (loc.status === 0 && loc.stdout) {
          const first = loc.stdout.trim().split(/\r?\n/)[0];
          if (first) nodeBin = first;
        }
        if (!nodeBin) nodeBin = "node";
      }
    }
    if (!nodeBin) {
      const found = scanCommonNodePaths();
      if (found) {
        nodeBin = found.bin;
        v = found.version;
      }
    }
    if (!nodeBin) return null;
    const npmCli = resolveNpmCli(nodeBin);
    return { nodeBin, npmCli, source: "system", version: v };
  } catch {
    return null;
  }
}
function scanCommonNodePaths() {
  const candidates = [];
  if (process.platform === "win32") {
    const pf = process.env.ProgramFiles || "C:\\Program Files";
    const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
    const appData = process.env.APPDATA || "";
    const localAppData = process.env.LOCALAPPDATA || "";
    candidates.push(
      node_path.join(pf, "nodejs", "node.exe"),
      node_path.join(pf86, "nodejs", "node.exe"),
      node_path.join(localAppData, "Programs", "nodejs", "node.exe")
    );
    if (appData) {
      try {
        const nvmDir = node_path.join(appData, "nvm");
        if (node_fs.existsSync(nvmDir)) {
          const vers = node_fs.readdirSync(nvmDir).filter((d) => d.startsWith("v")).sort().reverse();
          for (const ver of vers) {
            const b = node_path.join(nvmDir, ver, "node.exe");
            if (node_fs.existsSync(b)) candidates.push(b);
          }
        }
      } catch {
      }
    }
  } else {
    try {
      const nvmDir = node_path.join(require("node:os").homedir(), ".nvm", "versions", "node");
      if (node_fs.existsSync(nvmDir)) {
        const vers = node_fs.readdirSync(nvmDir).filter((d) => d.startsWith("v")).sort().reverse();
        for (const ver of vers) {
          const b = node_path.join(nvmDir, ver, "bin", "node");
          if (node_fs.existsSync(b)) candidates.push(b);
        }
      }
    } catch {
    }
    candidates.push("/opt/homebrew/bin/node", "/usr/local/bin/node", "/usr/bin/node");
  }
  for (const c of candidates) {
    try {
      const r = node_child_process.spawnSync(c, ["-v"], { encoding: "utf8", timeout: 8e3 });
      if (r.status === 0 && r.stdout && satisfiesDshNode(r.stdout.trim())) {
        return { bin: c, version: r.stdout.trim() };
      }
    } catch {
    }
  }
  return null;
}
function resolveNpmCli(nodeBin) {
  if (nodeBin !== "node" && !nodeBin.includes(" ")) {
    const dir = node_path.dirname(nodeBin);
    const prefixes = process.platform === "win32" ? [dir, node_path.dirname(dir)] : [node_path.dirname(dir), "/usr"];
    for (const p of prefixes) {
      try {
        const cli = process.platform === "win32" ? node_path.join(p, "node_modules", "npm", "bin", "npm-cli.js") : node_path.join(p, "lib", "node_modules", "npm", "bin", "npm-cli.js");
        if (node_fs.existsSync(cli)) return cli;
      } catch {
      }
    }
  }
  try {
    const r = node_child_process.spawnSync("npm", ["config", "get", "prefix"], { encoding: "utf8", timeout: 8e3, shell: false });
    if (r.status === 0 && r.stdout) {
      const prefix = r.stdout.trim();
      if (prefix) {
        const cli = process.platform === "win32" ? node_path.join(prefix, "node_modules", "npm", "bin", "npm-cli.js") : node_path.join(prefix, "lib", "node_modules", "npm", "bin", "npm-cli.js");
        if (node_fs.existsSync(cli)) return cli;
      }
    }
  } catch {
  }
  return "npm";
}
function detectPortableNode() {
  const { nodeRuntimeDir } = getPaths();
  const plat = platformDir();
  const base = node_path.join(nodeRuntimeDir, `node-v${NODE_VERSION}-${plat}`);
  const isWin = process.platform === "win32";
  const nodeBin = isWin ? node_path.join(base, "node.exe") : node_path.join(base, "bin", "node");
  if (!node_fs.existsSync(nodeBin)) return null;
  const npmCli = isWin ? node_path.join(base, "node_modules", "npm", "bin", "npm-cli.js") : node_path.join(base, "lib", "node_modules", "npm", "bin", "npm-cli.js");
  if (!node_fs.existsSync(npmCli)) return null;
  return { nodeBin, npmCli, source: "portable", version: `v${NODE_VERSION}` };
}
function platformDir() {
  const a = process.arch === "arm64" ? "arm64" : process.arch === "x64" ? "x64" : process.arch;
  switch (process.platform) {
    case "darwin":
      return `darwin-${a}`;
    case "win32":
      return `win-${a}`;
    default:
      return `linux-${a}`;
  }
}
function findNode() {
  return detectPortableNode() ?? detectSystemNode();
}
function downloadPortableNode(onLog) {
  const { nodeRuntimeDir } = getPaths();
  const plat = platformDir();
  const ext = process.platform === "win32" ? "zip" : "tar.gz";
  const fileName = `node-v${NODE_VERSION}-${plat}.${ext}`;
  const url = `https://npmmirror.com/mirrors/node/v${NODE_VERSION}/${fileName}`;
  const target = node_path.join(nodeRuntimeDir, fileName);
  return new Promise((resolve, reject) => {
    node_fs.mkdirSync(nodeRuntimeDir, { recursive: true });
    onLog(`下载 Node v${NODE_VERSION}（便携运行时）...`);
    const request = (u, redirects) => {
      if (redirects > 5) return reject(new Error("下载重定向过多"));
      https__namespace.get(u, { headers: { "User-Agent": "clawmate-dsh-desktop" } }, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          request(new URL(res.headers.location, u).toString(), redirects + 1);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`下载失败 HTTP ${res.statusCode}: ${u}`));
        }
        const total = Number(res.headers["content-length"] || 0);
        let received = 0;
        const file = node_fs.createWriteStream(target);
        res.on("data", (chunk) => {
          received += chunk.length;
          if (total > 0) {
            const pct = Math.min(99, Math.floor(received / total * 100));
            onLog(`下载 Node：${pct}%`);
          }
        });
        res.pipe(file);
        file.on("finish", () => {
          file.close(() => {
            onLog("下载完成，解压中...");
            extract(target, nodeRuntimeDir, onLog).then(() => {
              const rt = detectPortableNode();
              if (!rt) return reject(new Error("解压后未找到 node 可执行文件"));
              resolve(rt);
            }).catch(reject);
          });
        });
        file.on("error", reject);
      }).on("error", reject);
    };
    request(url, 0);
  });
}
function extract(archive, destDir, onLog) {
  return new Promise((resolve, reject) => {
    const isWin = process.platform === "win32";
    const cmd = isWin ? "powershell" : "tar";
    const args = isWin ? ["-NoProfile", "-Command", `Expand-Archive -Force -Path '${archive}' -DestinationPath '${destDir}'`] : ["-xzf", archive, "-C", destDir];
    onLog(isWin ? "解压 Node（Windows）..." : "解压 Node...");
    const child2 = node_child_process.spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] });
    child2.on("error", reject);
    child2.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`解压失败 exit=${code}`));
    });
  });
}
const PROFILE = "web";
function pluginSourceRoot() {
  const res = node_path.join(process.resourcesPath, "dsh-plugins");
  if (node_fs.existsSync(res)) return res;
  const dev = node_path.join(electron.app.getAppPath(), "dsh-plugins");
  return node_fs.existsSync(dev) ? dev : null;
}
function dshCliEntry() {
  const p = getPaths().dshCliEntry;
  return node_fs.existsSync(p) ? p : null;
}
function findPnpmVersion() {
  const probe = node_child_process.spawnSync("pnpm", ["--version"], { encoding: "utf8", timeout: 8e3, shell: false });
  if (probe.status === 0 && probe.stdout) return probe.stdout.trim();
  return null;
}
function resolvePluginName(dir) {
  try {
    const pkg = JSON.parse(node_fs.readFileSync(node_path.join(dir, "package.json"), "utf-8"));
    return pkg.name ?? null;
  } catch {
    return null;
  }
}
async function ensureClawmatePlugins(onLog) {
  const root = pluginSourceRoot();
  if (!root) return { ok: false, restored: false };
  const cli = dshCliEntry();
  if (!cli) {
    onLog("[ClawMate 插件] 未找到应用托管 dsh CLI，跳过插件补装");
    return { ok: false, restored: false };
  }
  const pnpmVer = findPnpmVersion();
  if (!pnpmVer) {
    onLog("[ClawMate 插件] 未检测到 pnpm，无法用官方命令补装插件（请先一键安装 pnpm）");
    return { ok: false, restored: false };
  }
  const rt = findNode();
  if (!rt) {
    onLog("[ClawMate 插件] 未找到可用 Node，跳过插件补装");
    return { ok: false, restored: false };
  }
  const dirs = node_fs.readdirSync(root).filter((d) => node_fs.existsSync(node_path.join(root, d, "package.json")));
  const plugins = dirs.map((d) => ({ abs: node_path.join(root, d), name: resolvePluginName(node_path.join(root, d)) })).filter((x) => x.name !== null);
  if (plugins.length === 0) return { ok: false, restored: false };
  let anyRan = false;
  for (const { name, abs } of plugins) {
    onLog(`[ClawMate 插件] 使用 dsh 官方命令注册 ${name} ...`);
    const r = node_child_process.spawnSync(rt.nodeBin, [cli, "plugin", "--profile", PROFILE, "add", `file:${abs}`], {
      encoding: "utf8",
      timeout: 6e4,
      shell: false,
      env: process.env
    });
    if (r.status !== 0) {
      onLog(`[ClawMate 插件] ${name} 官方注册失败（exit ${r.status}）: ${(r.stderr || r.stdout || "").trim()}`);
      continue;
    }
    onLog(`[ClawMate 插件] ${name} 已由官方命令注册（${(r.stdout || "").trim().split(/\r?\n/).pop() || "ok"}）`);
    anyRan = true;
  }
  return { ok: anyRan, restored: anyRan };
}
let child = null;
let onExited = null;
async function isDshAlive() {
  try {
    const res = await fetch(DSH_URL, { signal: AbortSignal.timeout(3e3) });
    return res.status < 500;
  } catch {
    return false;
  }
}
async function waitForPort(timeoutMs = 15e4) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child === null || child.exitCode !== null) return false;
    if (await isDshAlive()) return true;
    await new Promise((r) => setTimeout(r, 1e3));
  }
  return false;
}
function settingsFile() {
  return node_path.join(getPaths().userData, "clawmate-settings.json");
}
function readSettings() {
  try {
    return JSON.parse(node_fs.readFileSync(settingsFile(), "utf-8"));
  } catch {
    return {};
  }
}
function writeSettings(patch) {
  try {
    const cur = readSettings();
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) delete cur[k];
      else cur[k] = v;
    }
    node_fs.writeFileSync(settingsFile(), JSON.stringify(cur, null, 2), "utf-8");
  } catch {
  }
}
function detectDshInstallation(onLog) {
  const candidates = [];
  const { dshCliEntry: dshCliEntry2 } = getPaths();
  const add = (label, path) => {
    if (!path) return;
    candidates.push({ label, path, exists: node_fs.existsSync(path) });
  };
  const custom = readSettings().customDshPath;
  if (custom) {
    add("用户指定", custom);
    if (node_fs.existsSync(custom)) {
      onLog?.(`[dsh 探测] 使用用户指定路径: ${custom}`);
      return { kind: "custom", path: custom, shell: process.platform === "win32", candidates };
    }
    writeSettings({ customDshPath: null });
    invalidateDshDetection();
    onLog?.(`[dsh 探测] 用户指定的路径不存在: ${custom}（已清除记录，继续自动检测）`);
  }
  add("应用托管", dshCliEntry2);
  if (node_fs.existsSync(dshCliEntry2)) {
    return { kind: "app", path: dshCliEntry2, shell: false, candidates };
  }
  try {
    if (process.platform === "win32") {
      const sysRoot = process.env.SystemRoot || "C:\\Windows";
      const whereExe = node_path.join(sysRoot, "System32", "where.exe");
      const r = node_child_process.spawnSync(node_fs.existsSync(whereExe) ? whereExe : "where", ["dsh"], { encoding: "utf8" });
      if (r.status === 0 && r.stdout) {
        for (const s of r.stdout.split(/\r?\n/).map((s2) => s2.trim()).filter(Boolean)) {
          add("PATH 全局", s);
        }
      }
    } else {
      const r = node_child_process.spawnSync("/usr/bin/which", ["dsh"], { encoding: "utf8" });
      if (r.status === 0 && r.stdout) {
        for (const s of r.stdout.trim().split(/\r?\n/).map((s2) => s2.trim()).filter(Boolean)) {
          add("PATH 全局", s);
        }
      }
    }
  } catch {
  }
  try {
    const rt = findNode();
    if (rt && rt.npmCli !== "npm") {
      const r = node_child_process.spawnSync(rt.nodeBin, [rt.npmCli, "prefix", "-g"], { encoding: "utf8", timeout: 1e4 });
      if (r.status === 0 && r.stdout) {
        const gp = r.stdout.trim().split(/\r?\n/)[0];
        if (gp) add("npm 全局", process.platform === "win32" ? node_path.join(gp, "dsh.cmd") : node_path.join(gp, "bin", "dsh"));
      }
    }
  } catch {
  }
  const dshHome = node_path.join(node_os.homedir(), ".dsh");
  add("~/.dsh 自管", node_path.join(dshHome, "profiles", "node_modules", "@deepseek-ai", "dsh", "lib", "bin.js"));
  if (process.platform === "win32") {
    add("~/.dsh 自管", node_path.join(dshHome, "profiles", "node_modules", "@deepseek-ai", "dsh", "dsh.cmd"));
  }
  for (const c of candidates) {
    if (!c.exists) continue;
    if (process.platform === "win32") {
      if (/\.(cmd|exe|bat)$/i.test(c.path)) {
        return { kind: "path", path: c.path, shell: true, candidates };
      }
    } else {
      return { kind: "path", path: c.path, shell: false, candidates };
    }
  }
  const first = candidates.find((c) => c.exists);
  if (first) return { kind: "path", path: first.path, shell: true, candidates };
  onLog?.(`[dsh 探测] 未找到 dsh（已尝试: ${candidates.map((c) => c.path).filter(Boolean).join(" ; ") || "无候选"}）`);
  return { kind: null, path: null, shell: false, candidates };
}
let detectionCache = null;
function detectDshInstallationCached(onLog) {
  if (detectionCache && Date.now() - detectionCache.at < 6e4) return detectionCache.det;
  const det = detectDshInstallation(onLog);
  detectionCache = { at: Date.now(), det };
  return det;
}
function invalidateDshDetection() {
  detectionCache = null;
}
function setCustomDshPath(p) {
  if (!p || !node_fs.existsSync(p)) return false;
  writeSettings({ customDshPath: p });
  invalidateDshDetection();
  return true;
}
function getCustomDshPath() {
  return readSettings().customDshPath ?? null;
}
function pickLaunch(onLog, rt) {
  const noOpen = ["web", "--no-open"];
  const det = detectDshInstallation(onLog);
  if (det.path) {
    if (det.kind === "custom" && /\.(js|mjs|cjs)$/i.test(det.path)) {
      onLog?.(`[dsh 探测] 使用 dsh: ${det.path}（用户指定，node 执行）`);
      return { cmd: rt.nodeBin, args: [det.path, ...noOpen], label: "dsh（用户指定）", shell: false };
    }
    onLog?.(`[dsh 探测] 使用 dsh: ${det.path}（来源: ${det.kind}）`);
    return { cmd: det.path, args: noOpen, label: `dsh（${det.kind}）`, shell: det.shell };
  }
  if (rt.npmCli !== "npm") {
    return {
      cmd: rt.nodeBin,
      args: [rt.npmCli, "exec", "--yes", "--registry=https://registry.npmmirror.com", "--", "@deepseek-ai/dsh", ...noOpen],
      label: "npm exec（系统缓存）"
    };
  }
  return {
    cmd: "npx",
    args: ["--yes", "--registry", "https://registry.npmmirror.com", "@deepseek-ai/dsh", ...noOpen],
    label: "npx（系统缓存）",
    shell: process.platform === "win32"
  };
}
async function startDsh(onLog) {
  if (await isDshAlive()) {
    onLog(`检测到 dsh 已在 ${DSH_PORT} 端口运行，直接复用（不重复启动，避免端口冲突）`);
    try {
      await ensureClawmatePlugins(onLog);
    } catch {
    }
    return { ok: true };
  }
  try {
    await ensureClawmatePlugins(onLog);
  } catch {
  }
  const rt = findNode();
  if (!rt) {
    onLog("未找到可用的 Node 运行时，请先安装 dsh");
    return { ok: false };
  }
  const launch = pickLaunch(onLog, rt);
  if (!launch) {
    onLog("未找到可用的启动方式");
    return { ok: false };
  }
  onLog(`启动 dsh（${launch.label}）...`);
  const usingNpmExec = launch.label.includes("npm exec") || launch.label.includes("npx");
  if (usingNpmExec) {
    onLog("未找到系统 dsh，将用 npm 拉取官方包到缓存（首次约 200-450MB，请耐心等待；此过程静默无输出）...");
  }
  const nodeDir = rt ? node_path.dirname(rt.nodeBin) : "";
  const safeCwd = getPaths().userData;
  child = node_child_process.spawn(launch.cmd, launch.args, {
    cwd: safeCwd,
    env: {
      ...process.env,
      DSH_TELEMETRY_DISABLED: "1",
      ...nodeDir ? { PATH: `${nodeDir}${node_path.delimiter}${process.env.PATH || ""}` } : {}
    },
    // 非 Windows：detached 使子进程成为进程组 leader → 停止时能整组杀（npm exec 派生的 dsh 是孙进程）
    ...process.platform !== "win32" ? { detached: true } : {},
    ...launch.shell ? { shell: true } : {},
    stdio: ["ignore", "pipe", "pipe"]
  });
  child.on("error", (e) => {
    try {
      onLog(`启动 dsh 失败：${e.message}`);
    } catch {
    }
  });
  child.stdout?.on("data", (d) => {
    try {
      onLog(d.toString().trimEnd());
    } catch {
    }
  });
  child.stderr?.on("data", (d) => {
    try {
      onLog(d.toString().trimEnd());
    } catch {
    }
  });
  child.on("exit", (code) => {
    try {
      onLog(`dsh 进程已退出（code=${code}）`);
    } catch {
    }
    if (onExited && code !== 0 && !childWasStopped) {
      try {
        onExited(code);
      } catch {
      }
    }
    child = null;
  });
  const ok = await waitForPort(usingNpmExec ? 6e5 : 15e4);
  return ok ? { ok: true, pid: child?.pid } : { ok: false };
}
let childWasStopped = false;
function killProcessTree(pid, signal) {
  try {
    if (process.platform === "win32") {
      node_child_process.spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      try {
        process.kill(-pid, signal);
      } catch {
        process.kill(pid, signal);
      }
    }
  } catch {
  }
}
async function stopDsh() {
  if (!child) {
    return;
  }
  childWasStopped = true;
  const pid = child.pid;
  if (!pid) return;
  try {
    killProcessTree(pid, "SIGTERM");
    await Promise.race([
      new Promise((r) => child.once("exit", () => r())),
      new Promise((r) => setTimeout(r, 5e3))
    ]);
    if (child && child.exitCode === null) {
      killProcessTree(pid, "SIGKILL");
    }
  } catch {
  }
  if (pid) await new Promise((r) => setTimeout(r, 300));
}
function onDshExited(cb) {
  onExited = cb;
}
async function cleanupDsh() {
  childWasStopped = true;
  if (child && child.pid) {
    try {
      killProcessTree(child.pid, "SIGTERM");
    } catch {
    }
  }
}
const REGISTRIES$1 = ["https://registry.npmmirror.com", "https://registry.npmjs.org"];
function isNewerVersion(latest, current) {
  if (semver.valid(latest) && semver.valid(current)) {
    return semver.gt(latest, current);
  }
  return latest !== current;
}
function dshLockfileSource() {
  const res = node_path.join(process.resourcesPath, "dsh-plugins", "dsh-lockfile", "package-lock.json");
  if (process.resourcesPath && node_fs.existsSync(res)) return res;
  const dev = node_path.join(electron.app.getAppPath(), "dsh-plugins", "dsh-lockfile", "package-lock.json");
  return node_fs.existsSync(dev) ? dev : null;
}
function copyDshLockfile(dshRuntimeDir, onLog) {
  const src = dshLockfileSource();
  if (!src) {
    onLog("未找到 dsh 依赖锁文件，将走全量解析（较慢）");
    return;
  }
  try {
    node_fs.mkdirSync(dshRuntimeDir, { recursive: true });
    node_fs.copyFileSync(src, node_path.join(dshRuntimeDir, "package-lock.json"));
    onLog("已载入 dsh 依赖锁（复用锁定依赖树，跳过解析，显著加速）");
  } catch {
    onLog("载入依赖锁失败，将走全量解析（较慢）");
  }
}
function syncDshLockfileBack(dshRuntimeDir, onLog) {
  const src = node_path.join(dshRuntimeDir, "package-lock.json");
  if (!node_fs.existsSync(src)) return;
  const targets = [
    node_path.join(process.resourcesPath, "dsh-plugins", "dsh-lockfile"),
    node_path.join(electron.app.getAppPath(), "dsh-plugins", "dsh-lockfile")
  ];
  for (const dir of targets) {
    try {
      node_fs.mkdirSync(dir, { recursive: true });
      node_fs.copyFileSync(src, node_path.join(dir, "package-lock.json"));
      onLog("已同步最新依赖锁（升级后 lockfile 已更新）");
      return;
    } catch {
    }
  }
}
async function isDshInstalled() {
  return detectDshInstallationCached().path !== null;
}
async function ensureNode$1(onLog) {
  const found = findNode();
  if (found) {
    onLog(`使用 Node ${found.version}（${found.source === "portable" ? "内置运行时" : "系统 Node"}）`);
    return found;
  }
  return downloadPortableNode(onLog);
}
async function dirSizeMB(dir) {
  let total = 0;
  try {
    const entries = await promises.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const p = node_path.join(dir, e.name);
      if (e.isDirectory()) total += await dirSizeMB(p);
      else if (e.isSymbolicLink()) continue;
      else total += (await promises.stat(p)).size;
    }
  } catch {
  }
  return Math.round(total / 1024 / 1024 * 10) / 10;
}
const npmCacheDir = node_path.join(node_os.homedir(), ".npm", "_cacache", "content-v2");
async function dirMTime(dir) {
  try {
    return (await promises.stat(dir)).mtimeMs;
  } catch {
    return 0;
  }
}
function createProgressTimer(dshRuntimeDir, onLog) {
  let lastSize = -1;
  let lastCacheM = 0;
  let resolvingNotified = false;
  let downloadTick = 0;
  let initialized = false;
  let stopped = false;
  const timer = setInterval(async () => {
    if (stopped) return;
    const mb = await dirSizeMB(dshRuntimeDir);
    if (stopped) return;
    if (!initialized) {
      lastSize = mb;
      initialized = true;
      return;
    }
    const cacheM = await dirMTime(npmCacheDir);
    if (stopped) return;
    if (mb > 0 && mb !== lastSize) {
      lastSize = mb;
      resolvingNotified = false;
      onLog(`依赖安装中... 已写入约 ${mb} MB`);
    } else if (cacheM > 0 && cacheM !== lastCacheM) {
      lastCacheM = cacheM;
      resolvingNotified = false;
      if (++downloadTick % 5 === 1) onLog("正在下载依赖到 npm 缓存（约 200-450MB，下载完成后自动安装）...");
    } else if (!resolvingNotified) {
      resolvingNotified = true;
      onLog("正在解析依赖并拉取元数据（此阶段 npm 无输出，请稍候）...");
    }
  }, 2e3);
  return {
    stop: () => {
      stopped = true;
      clearInterval(timer);
    }
  };
}
function runInstallOnce(onLog, rt, registry, targetVersion) {
  const { dshRuntimeDir } = getPaths();
  return new Promise((resolve) => {
    const nodeDir = node_path.dirname(rt.nodeBin);
    const spec = targetVersion ? `@deepseek-ai/dsh@${targetVersion}` : "@deepseek-ai/dsh";
    if (!targetVersion) {
      copyDshLockfile(dshRuntimeDir, onLog);
    }
    const child2 = node_child_process.spawn(
      rt.nodeBin,
      [
        rt.npmCli,
        "install",
        "--prefix",
        dshRuntimeDir,
        spec,
        "--registry",
        registry,
        "--no-audit",
        "--no-fund",
        "--loglevel=notice"
      ],
      {
        cwd: dshRuntimeDir,
        // 固定到 app 专属目录，详见上方注释（避免继承主进程 cwd 落文稿触发 TCC）
        env: { ...process.env, PATH: `${nodeDir}${node_path.delimiter}${process.env.PATH || ""}` },
        stdio: ["ignore", "pipe", "pipe"]
      }
    );
    const push = (d) => {
      const line = d.toString().trimEnd();
      if (line.includes("Unknown env config")) return;
      onLog(line);
    };
    child2.stdout.on("data", push);
    child2.stderr.on("data", push);
    child2.on("error", (e) => {
      onLog(`错误：${e.message}`);
      resolve(false);
    });
    child2.on("exit", (code) => {
      if (code !== 0) {
        try {
          node_fs.rmSync(node_path.join(dshRuntimeDir, "package-lock.json"), { force: true });
          onLog("安装失败，已清除依赖锁，将回退源重新解析...");
        } catch {
        }
      }
      resolve(code === 0);
    });
  });
}
async function runInstallWithRetry(onLog, rt, targetVersion) {
  for (const registry of REGISTRIES$1) {
    onLog(`使用镜像源：${registry}`);
    onLog("开始下载依赖（约 200-450MB；npm 解析阶段可能短暂静默）...");
    const ok = await runInstallOnce(onLog, rt, registry, targetVersion);
    if (ok) return true;
    onLog(`镜像源安装失败，回退官方源重试...`);
  }
  return false;
}
async function installDsh(onLog) {
  const rt = await ensureNode$1(onLog);
  const { dshRuntimeDir, dshCliEntry: dshCliEntry2 } = getPaths();
  const sizeTimer = createProgressTimer(dshRuntimeDir, onLog);
  try {
    const ok = await runInstallWithRetry(onLog, rt);
    if (!ok) return { ok: false, error: "安装失败：npm 安装未成功，请检查网络" };
    if (!node_fs.existsSync(dshCliEntry2)) {
      return { ok: false, error: "安装后未找到 dsh 主程序，请重试或检查网络" };
    }
    onLog("✅ dsh 安装成功");
    syncDshLockfileBack(dshRuntimeDir, onLog);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  } finally {
    sizeTimer.stop();
  }
}
async function getInstalledDshVersion() {
  const { dshPkgDir } = getPaths();
  try {
    const pkg = JSON.parse(node_fs.readFileSync(node_path.join(dshPkgDir, "package.json"), "utf-8"));
    return pkg.version || null;
  } catch {
    return null;
  }
}
async function queryLatestDshVersion(onLog) {
  const rt = await ensureNode$1(() => {
  });
  const nodeDir = node_path.dirname(rt.nodeBin);
  for (const registry of REGISTRIES$1) {
    try {
      const r = node_child_process.spawnSync(rt.nodeBin, [rt.npmCli, "view", "@deepseek-ai/dsh", "version", "--registry", registry], {
        encoding: "utf8",
        timeout: 2e4,
        env: { ...process.env, PATH: `${nodeDir}${node_path.delimiter}${process.env.PATH || ""}` }
      });
      if (r.status === 0 && r.stdout) {
        const v = r.stdout.trim();
        if (v) return v;
      }
    } catch {
    }
  }
  return null;
}
async function checkDshUpdate(onLog) {
  const current = await getInstalledDshVersion();
  const latest = await queryLatestDshVersion();
  if (!latest) return { error: "查询最新版本失败，请检查网络" };
  if (!current) return { latest, current: null, hasUpdate: false };
  return { latest, current, hasUpdate: isNewerVersion(latest, current) };
}
async function updateDsh(onLog) {
  const { dshRuntimeDir, dshCliEntry: dshCliEntry2 } = getPaths();
  try {
    if (await isDshAlive()) {
      onLog("正在停止 dsh 服务...");
      await stopDsh();
    }
    const rt = await ensureNode$1(onLog);
    const latest = await queryLatestDshVersion(onLog);
    if (!latest) return { ok: false, error: "升级失败：查询最新版本失败，请检查网络" };
    onLog(`开始升级 dsh 到最新版（目标 v${latest}）...`);
    const sizeTimer = createProgressTimer(dshRuntimeDir, onLog);
    let ok;
    try {
      ok = await runInstallWithRetry(onLog, rt, latest);
    } finally {
      sizeTimer.stop();
    }
    if (!ok) return { ok: false, error: "升级失败：npm 安装未成功，请检查网络" };
    if (!node_fs.existsSync(dshCliEntry2)) {
      return { ok: false, error: "升级后未找到 dsh 主程序" };
    }
    const after = await getInstalledDshVersion();
    if (after && after === latest) {
      onLog(`✅ dsh 升级成功（当前 v${after}）`);
      syncDshLockfileBack(dshRuntimeDir, onLog);
    } else {
      onLog(`⚠️ 升级完成，但当前版本仍为 ${after || "未知"}（目标 v${latest}），可能未生效，请重试或检查网络`);
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
async function uninstallDsh(onLog, removeSystemState = false) {
  const { dshRuntimeDir } = getPaths();
  try {
    if (await isDshAlive()) {
      onLog("正在停止 dsh 服务...");
      await stopDsh();
    }
    onLog("正在删除应用管理的 dsh 运行时...");
    await promises.rm(dshRuntimeDir, { recursive: true, force: true });
    if (removeSystemState) {
      onLog("正在删除系统 dsh 状态（~/.dsh）...");
      await promises.rm(DSH_STATE_DIR, { recursive: true, force: true });
    }
    onLog(removeSystemState ? "✅ dsh 已完整卸载" : "✅ 应用管理的 dsh 已卸载（~/.dsh 系统状态保留）");
    return true;
  } catch (e) {
    onLog(`卸载失败：${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}
const REGISTRIES = ["https://registry.npmmirror.com", "https://registry.npmjs.org"];
function resolveAbsolute(cmd) {
  try {
    const loc = node_child_process.spawnSync(process.platform === "win32" ? "where" : "which", [cmd], {
      encoding: "utf8",
      timeout: 8e3,
      shell: false
    });
    if (loc.status === 0 && loc.stdout) {
      const first = loc.stdout.trim().split(/\r?\n/)[0];
      if (first) return first;
    }
  } catch {
  }
  return cmd;
}
function detectPnpm() {
  const probe = node_child_process.spawnSync("pnpm", ["--version"], { encoding: "utf8", timeout: 8e3, shell: false });
  if (probe.status === 0 && probe.stdout) {
    const v = probe.stdout.trim();
    if (v) {
      return { found: true, version: v, source: "path", path: resolveAbsolute("pnpm") };
    }
  }
  return { found: false, version: null, source: null, path: null };
}
async function ensureNode(onLog) {
  const found = findNode();
  if (found) {
    onLog(`使用 Node ${found.version}（${found.source === "portable" ? "内置运行时" : "系统 Node"}）`);
    return found;
  }
  onLog("未找到便携/系统 Node，尝试使用系统 npm 全局安装 pnpm...");
  return { nodeBin: "node", npmCli: "npm", source: "system", version: "system" };
}
function runPnpmInstallOnce(onLog, rt, registry) {
  return new Promise((resolve) => {
    const nodeDir = rt.nodeBin !== "node" ? node_path.dirname(rt.nodeBin) : "";
    const child2 = node_child_process.spawn(
      rt.nodeBin,
      [rt.npmCli, "install", "-g", "pnpm", "--registry", registry, "--no-audit", "--no-fund", "--loglevel=notice"],
      {
        cwd: node_os.homedir(),
        // 安全 cwd（绝不落受保护目录；全局安装不依赖 cwd）
        env: { ...process.env, PATH: nodeDir ? `${nodeDir}${node_path.delimiter}${process.env.PATH || ""}` : process.env.PATH },
        stdio: ["ignore", "pipe", "pipe"]
      }
    );
    const push = (d) => {
      const line = d.toString().trimEnd();
      if (line.includes("Unknown env config")) return;
      onLog(line);
    };
    child2.stdout.on("data", push);
    child2.stderr.on("data", push);
    child2.on("error", (e) => {
      onLog(`错误：${e.message}`);
      resolve(false);
    });
    child2.on("exit", (code) => resolve(code === 0));
  });
}
async function installPnpm(onLog) {
  const rt = await ensureNode(onLog);
  for (const registry of REGISTRIES) {
    onLog(`使用镜像源：${registry}`);
    const ok = await runPnpmInstallOnce(onLog, rt, registry);
    if (ok) {
      onLog("✅ pnpm 安装成功");
      const after = detectPnpm();
      if (after.found) {
        onLog(`已检测到 pnpm v${after.version}（PATH）`);
        return { ok: true };
      }
      onLog("⚠️ pnpm 已安装，但未能在 PATH 探测到（可能需要重启 dsh 后生效）");
      return { ok: true };
    }
    onLog("当前源安装失败，回退官方源重试...");
  }
  return { ok: false, error: "pnpm 安装失败，请检查网络" };
}
const DONATE_AMOUNTS = [1, 2, 5, 10];
function serverUrl() {
  if (process.env.DSH_DONATE_URL) return process.env.DSH_DONATE_URL;
  return electron.app.isPackaged ? "https://api.clawmate.site" : "http://localhost:3000";
}
async function createDonateOrder(amount, paymentMethod) {
  if (!DONATE_AMOUNTS.includes(amount)) {
    return { ok: false, error: `金额仅支持 ${DONATE_AMOUNTS.join("/")} 元` };
  }
  const url = `${serverUrl()}/api/v1/license/donate/create-order`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // 打赏不涉及授权，无需机器码/设备标识：不采集、不上传任何设备信息
      body: JSON.stringify({ amount, paymentMethod }),
      signal: AbortSignal.timeout(15e3)
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      const err = body.error || `HTTP ${res.status}`;
      console.error(`[donate] create-order failed: ${url} → ${res.status} ${err}`);
      return { ok: false, error: err };
    }
    const data = await res.json();
    if (!data.orderNo) {
      console.error(`[donate] create-order missing orderNo: ${url} →`, JSON.stringify(data).slice(0, 200));
      return { ok: false, error: "下单失败：响应缺少订单号" };
    }
    return { ok: true, data };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "网络请求失败";
    console.error(`[donate] create-order fetch error: ${url} →`, msg, e instanceof Error ? e.cause?.message ?? "" : "");
    return { ok: false, error: msg };
  }
}
async function checkDonateOrder(orderNo) {
  try {
    const res = await fetch(`${serverUrl()}/api/v1/license/check-order?orderNo=${encodeURIComponent(orderNo)}`, {
      signal: AbortSignal.timeout(1e4)
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return { paid: false, error: body.error || `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { paid: Boolean(data.paid) };
  } catch (e) {
    return { paid: false, error: e instanceof Error ? e.message : "网络请求失败" };
  }
}
function registerIpc(getWindow, callbacks = {}) {
  const { onUnexpectedExit, onShowAbout } = callbacks;
  const send = (win, channel, ...args) => {
    if (!win || win.isDestroyed() || win.webContents.isDestroyed()) return;
    win.webContents.send(channel, ...args);
  };
  electron.ipcMain.handle("dsh:status", async () => {
    const win = getWindow();
    const rt = findNode();
    const det = detectDshInstallationCached((line) => send(win, "dsh:log", line));
    return {
      installed: det.path !== null,
      alive: await isDshAlive(),
      nodeReady: rt !== null,
      nodeSource: rt?.source ?? null,
      installSource: det.kind === "app" ? "app" : det.path ? "system" : "none",
      detection: { kind: det.kind, path: det.path, shell: det.shell, candidates: det.candidates }
    };
  });
  electron.ipcMain.handle("dsh:rescan", async () => {
    invalidateDshDetection();
    const win = getWindow();
    const rt = findNode();
    const det = detectDshInstallationCached((line) => send(win, "dsh:log", line));
    return {
      installed: det.path !== null,
      alive: await isDshAlive(),
      nodeReady: rt !== null,
      nodeSource: rt?.source ?? null,
      installSource: det.kind === "app" ? "app" : det.path ? "system" : "none",
      detection: { kind: det.kind, path: det.path, shell: det.shell, candidates: det.candidates }
    };
  });
  electron.ipcMain.handle("dsh:choose-dsh-file", async () => {
    const win = getWindow();
    if (!win) return { ok: false };
    const r = await electron.dialog.showOpenDialog(win, {
      title: "指定 dsh 主程序（CLI 入口）",
      properties: ["openFile"],
      filters: process.platform === "win32" ? [
        { name: "dsh 命令", extensions: ["cmd", "exe", "bat"] },
        { name: "所有文件", extensions: ["*"] }
      ] : [
        { name: "dsh 脚本", extensions: ["js", "mjs", "cjs", "dsh"] },
        { name: "所有文件", extensions: ["*"] }
      ]
    });
    if (r.canceled || r.filePaths.length === 0) return { ok: false };
    return { ok: true, path: r.filePaths[0] };
  });
  electron.ipcMain.handle("dsh:set-custom-path", async (_e, p) => {
    if (typeof p !== "string" || !p) return { ok: false, error: "路径无效" };
    if (!node_fs.existsSync(p)) return { ok: false, error: "该路径不存在" };
    const ok = setCustomDshPath(p);
    return ok ? { ok: true } : { ok: false, error: "无法保存该路径" };
  });
  electron.ipcMain.handle("dsh:get-custom-path", async () => ({ path: getCustomDshPath() }));
  electron.ipcMain.handle("dsh:install", async (event) => {
    const win = getWindow();
    const log = (line) => send(win, "dsh:log", line);
    const r = await installDsh(log);
    invalidateDshDetection();
    if (r.ok) {
      try {
        await ensureClawmatePlugins(log);
      } catch {
      }
    }
    return r;
  });
  electron.ipcMain.handle("dsh:confirm-uninstall", async () => {
    const win = getWindow();
    if (!win) return { confirmed: false, removeSystemState: false };
    const hasSystemState = node_fs.existsSync(DSH_STATE_DIR);
    const { response, checkboxChecked } = await electron.dialog.showMessageBox(win, {
      type: "warning",
      title: "卸载 dsh",
      message: "确定要卸载 dsh 吗？",
      detail: hasSystemState ? "将停止 dsh 服务并删除应用安装的数据。\n\n如勾选下方选项，将一并删除 ~/.dsh 中的全部数据（会话记录 / 模型配置 / 凭据），此操作不可恢复。" : "将停止 dsh 服务并删除应用安装的数据。",
      buttons: ["取消", "卸载"],
      defaultId: 1,
      cancelId: 0,
      noLink: true,
      ...hasSystemState ? { checkboxLabel: "同时删除 ~/.dsh 中的全部数据（会话记录 / 模型配置 / 凭据）", checkboxChecked: false } : {}
    });
    return { confirmed: response === 1, removeSystemState: Boolean(checkboxChecked) };
  });
  electron.ipcMain.handle("dsh:uninstall", async (event, removeSystemState = false) => {
    const win = getWindow();
    const log = (line) => send(win, "dsh:log", line);
    const ok = await uninstallDsh(log, Boolean(removeSystemState));
    invalidateDshDetection();
    return ok ? { ok } : { ok, error: "卸载失败" };
  });
  electron.ipcMain.handle("dsh:start", async (event) => {
    const win = getWindow();
    const log = (line) => send(win, "dsh:log", line);
    return startDsh(log);
  });
  electron.ipcMain.handle("dsh:version", async () => {
    return getInstalledDshVersion();
  });
  electron.ipcMain.handle(
    "dsh:check-update",
    async () => {
      return checkDshUpdate();
    }
  );
  electron.ipcMain.handle("dsh:update", async (event) => {
    const win = getWindow();
    const log = (line) => send(win, "dsh:log", line);
    const r = await updateDsh(log);
    invalidateDshDetection();
    if (r.ok) {
      try {
        await ensureClawmatePlugins(log);
      } catch {
      }
    }
    return r.ok ? { ok: true } : { ok: false, error: r.error || "升级失败" };
  });
  electron.ipcMain.handle("dsh:stop", async () => {
    await stopDsh();
    return { ok: true };
  });
  electron.ipcMain.handle("app:open-ui", async () => {
    const win = getWindow();
    if (!win) return { ok: false };
    win.loadURL(DSH_URL);
    return { ok: true };
  });
  electron.ipcMain.handle("app:show-about", async () => {
    onShowAbout?.();
  });
  electron.ipcMain.handle("app:get-version", async () => {
    return electron.app.getVersion();
  });
  const clawmateConfigPath = node_path.join(node_os.homedir(), ".dsh", "clawmate.json");
  const readClawmateConfig = () => {
    try {
      if (!node_fs.existsSync(clawmateConfigPath)) return { plugins: {} };
      const cfg = JSON.parse(node_fs.readFileSync(clawmateConfigPath, "utf-8"));
      const plugins = {};
      if (cfg.plugins && typeof cfg.plugins === "object") {
        for (const [k, v] of Object.entries(cfg.plugins)) plugins[k] = v !== false;
      }
      return { plugins };
    } catch {
      return { plugins: {} };
    }
  };
  const writeClawmateConfig = (cfg) => {
    node_fs.mkdirSync(node_path.join(node_os.homedir(), ".dsh"), { recursive: true });
    node_fs.writeFileSync(clawmateConfigPath, JSON.stringify(cfg, null, 2), "utf-8");
  };
  const listClawmatePlugins = () => {
    const roots = [
      node_path.join(node_os.homedir(), ".dsh", "profiles", "web", "node_modules", "@clawmate"),
      // 官方方法（web profile workspace）
      node_path.join(node_os.homedir(), ".dsh", "profiles", "node_modules", "@clawmate")
      // 旧 flat fallback 残留
    ];
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const base of roots) {
      try {
        if (!node_fs.existsSync(base)) continue;
        for (const dir of node_fs.readdirSync(base)) {
          const pkgPath = node_path.join(base, dir, "package.json");
          if (!node_fs.existsSync(pkgPath)) continue;
          try {
            const pkg = JSON.parse(node_fs.readFileSync(pkgPath, "utf-8"));
            if (pkg.name && !seen.has(pkg.name)) {
              seen.add(pkg.name);
              out.push({ name: pkg.name, description: pkg.description || "" });
            }
          } catch {
          }
        }
      } catch {
      }
    }
    return out;
  };
  electron.ipcMain.handle("clawmate:list-plugins", async () => {
    return listClawmatePlugins();
  });
  electron.ipcMain.handle("clawmate:get-config", async () => {
    return readClawmateConfig();
  });
  electron.ipcMain.handle(
    "clawmate:set-plugin",
    async (_e, name, enabled) => {
      try {
        if (typeof name !== "string" || !name) return { ok: false };
        const cfg = readClawmateConfig();
        cfg.plugins[name] = enabled !== false;
        writeClawmateConfig(cfg);
        return { ok: true };
      } catch {
        return { ok: false };
      }
    }
  );
  electron.ipcMain.handle("clawmate:check-pnpm", async () => {
    return detectPnpm();
  });
  electron.ipcMain.handle("clawmate:install-pnpm", async (event) => {
    const win = getWindow();
    const log = (line) => send(win, "dsh:log", line);
    return installPnpm(log);
  });
  electron.ipcMain.handle(
    "donate:create-order",
    async (event, amount, method) => {
      const amt = Number(amount);
      const m = String(method);
      if (!Number.isFinite(amt) || !DONATE_AMOUNTS.includes(amt)) {
        return { ok: false, error: `金额仅支持 ${DONATE_AMOUNTS.join("/")} 元` };
      }
      if (m !== "alipay" && m !== "wechat") return { ok: false, error: "不支持的支付方式" };
      return createDonateOrder(amt, m);
    }
  );
  electron.ipcMain.handle("donate:check-order", async (event, orderNo) => {
    if (typeof orderNo !== "string" || !orderNo) return { paid: false, error: "缺少订单号" };
    return checkDonateOrder(orderNo);
  });
  electron.ipcMain.handle("app:open-external", async (event, url) => {
    if (typeof url !== "string" || !/^https?:\/\//.test(url)) return { ok: false };
    await electron.shell.openExternal(url);
    return { ok: true };
  });
  electron.ipcMain.on("app:theme-changed", (_e, isDark) => {
    const win = getWindow();
    if (!win) return;
    win.setBackgroundColor(isDark ? "#070b14" : "#f4f6fb");
  });
  onDshExited((code) => {
    const win = getWindow();
    if (win) {
      const current = win.webContents.getURL();
      if (current.startsWith(DSH_URL)) {
        onUnexpectedExit?.();
        return;
      }
      send(win, "dsh:exited", code);
    }
  });
}
let isQuitting = false;
function markQuitting() {
  isQuitting = true;
}
const OSS_BASE = "https://claw-mate.oss-cn-qingdao.aliyuncs.com/releases-dsh";
let updaterStarted = false;
let manualBusy = false;
let updateReadyDialogShown = false;
function setupAutoUpdater(getWindow) {
  if (updaterStarted || !electron.app.isPackaged) return;
  updaterStarted = true;
  const feedUrl = `${OSS_BASE}/${process.platform === "darwin" ? "mac" : "win"}`;
  electronUpdater.autoUpdater.setFeedURL({ provider: "generic", url: feedUrl });
  electronUpdater.autoUpdater.autoDownload = true;
  electronUpdater.autoUpdater.autoInstallOnAppQuit = true;
  electronUpdater.autoUpdater.logger = console;
  electronUpdater.autoUpdater.on("update-downloaded", (event) => {
    if (updateReadyDialogShown) return;
    updateReadyDialogShown = true;
    const win = getWindow();
    if (!win || win.isDestroyed()) return;
    electron.dialog.showMessageBox(win, {
      type: "info",
      title: "更新就绪",
      message: `新版本 v${event.version} 已下载完成`,
      detail: "重启应用即可完成更新（或稍后退出时自动安装）。",
      buttons: ["稍后", "立即重启"],
      defaultId: 0,
      cancelId: 0,
      noLink: true
    }).then(({ response }) => {
      if (response === 1) {
        markQuitting();
        electronUpdater.autoUpdater.quitAndInstall(false, true);
      }
    });
  });
  setTimeout(() => {
    electronUpdater.autoUpdater.checkForUpdatesAndNotify().catch(() => {
    });
  }, 1e4);
}
function checkForUpdatesManually(win) {
  const show = (opts) => {
    if (win && !win.isDestroyed()) electron.dialog.showMessageBox(win, opts);
  };
  if (!electron.app.isPackaged) {
    show({ type: "info", title: "检查更新", message: "当前为开发模式，不检查更新" });
    return;
  }
  if (manualBusy) return;
  manualBusy = true;
  const onAvailable = (info) => {
    show({
      type: "info",
      title: "检查更新",
      message: `发现新版本 v${info.version}`,
      detail: "正在后台下载，下载完成后将提示安装。"
    });
    cleanup();
  };
  const onNotAvailable = () => {
    show({ type: "info", title: "检查更新", message: "已是最新版本" });
    cleanup();
  };
  const cleanup = () => {
    electronUpdater.autoUpdater.removeListener("update-available", onAvailable);
    electronUpdater.autoUpdater.removeListener("update-not-available", onNotAvailable);
    manualBusy = false;
  };
  electronUpdater.autoUpdater.on("update-available", onAvailable);
  electronUpdater.autoUpdater.on("update-not-available", onNotAvailable);
  electronUpdater.autoUpdater.checkForUpdates().catch(() => {
    show({
      type: "error",
      title: "检查更新",
      message: "检查更新失败",
      detail: "请检查网络连接后重试。"
    });
    cleanup();
  });
}
function ensureFullPath() {
  if (process.platform === "win32") return false;
  try {
    const shellPath$1 = shellPath.shellPathSync();
    if (!shellPath$1) return false;
    const current = process.env.PATH || "";
    const merged = mergePath(shellPath$1, current);
    if (merged !== current) {
      process.env.PATH = merged;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
function mergePath(shellPath2, current) {
  const seen = /* @__PURE__ */ new Set();
  const parts = [];
  for (const p of `${shellPath2}${node_path.delimiter}${current}`.split(node_path.delimiter)) {
    if (!p) continue;
    if (seen.has(p)) continue;
    seen.add(p);
    parts.push(p);
  }
  return parts.join(node_path.delimiter);
}
const isDev = !electron.app.isPackaged;
const INDEX_HTML = node_path.join(__dirname, "../renderer/index.html");
function appIconPath() {
  const ext = isDev ? "png" : process.platform === "win32" ? "ico" : "icns";
  const candidates = [
    node_path.join(electron.app.getAppPath(), "build", `icon.${ext}`),
    node_path.join(electron.app.getAppPath(), "build", "icon.png")
  ];
  for (const p of candidates) if (node_fs.existsSync(p)) return p;
  return null;
}
let mainWindow = null;
const appIcon = appIconPath();
function createWindow() {
  const win = new electron.BrowserWindow({
    width: 1180,
    height: 780,
    minWidth: 900,
    minHeight: 620,
    title: "ClawMate · dsh",
    backgroundColor: electron.nativeTheme.shouldUseDarkColors ? "#070b14" : "#f4f6fb",
    autoHideMenuBar: false,
    ...appIcon ? { icon: electron.nativeImage.createFromPath(appIcon) } : {},
    webPreferences: {
      preload: node_path.join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  win.on("close", (e) => {
    if (process.platform === "darwin" && !isQuitting) {
      e.preventDefault();
      win.hide();
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    console.error(`[main] blocked window.open: ${url}`);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith("file:") || url.startsWith(DSH_URL)) return;
    console.error(`[main] blocked navigate: ${url}`);
    e.preventDefault();
  });
  win.webContents.on("render-process-gone", (_e, details) => {
    console.error("[main] renderer process gone, reason:", details.reason);
    if (!win.isDestroyed()) {
      const demo = process.env.DSH_SMOKE_DEMO;
      win.loadFile(INDEX_HTML, demo ? { search: `demo=${demo}` } : void 0);
    }
  });
  win.webContents.on("did-fail-load", (_e, code, desc, url) => {
    if (url.startsWith(DSH_URL) && !win.isDestroyed()) {
      console.error(`[main] load ${url} failed (${code} ${desc}), back to console`);
      const demo = process.env.DSH_SMOKE_DEMO;
      win.loadFile(INDEX_HTML, demo ? { search: `demo=${demo}` } : void 0);
    }
  });
  return win;
}
function loadConsole() {
  if (!mainWindow) return;
  const demo = process.env.DSH_SMOKE_DEMO;
  const base = isDev ? process.env["ELECTRON_RENDERER_URL"] : `file://${INDEX_HTML}`;
  mainWindow.loadURL(demo ? `${base}?demo=${demo}` : base);
}
async function autoEnterUi() {
  await new Promise((r) => setTimeout(r, 800));
  const go = () => {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.loadURL(DSH_URL);
  };
  try {
    if (await isDshAlive()) {
      if (!await isDshInstalled()) return;
      return go();
    }
    if (await isDshInstalled()) {
      await startDsh(() => {
      });
      if (await isDshAlive()) go();
    }
  } catch {
  }
}
function showAboutDialog() {
  electron.dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "关于",
    message: `ClawMate · dsh v${electron.app.getVersion()}`,
    detail: "ClawMate 的 dsh 桌面客户端：一键安装 / 卸载 dsh，自动启动官方 Web UI。\n\n若系统已装 dsh（~/.dsh 存在），可直接启动使用，状态与配置共享。\n\n免责声明：\n本产品基于 MIT 开源组件 @deepseek-ai/dsh 构建，非官方出品，与 DeepSeek 官方无关联。\n\n隐私：本应用不收集、不上传任何使用数据（已关闭 dsh 的遥测上报）。"
  });
}
function buildMenu() {
  const template = [
    ...process.platform === "darwin" ? [{ role: "appMenu" }] : [],
    // 编辑菜单：提供复制/粘贴/全选快捷键（Cmd+C / Cmd+V / Cmd+A），否则文本无法复制
    { role: "editMenu" },
    {
      label: "控制台",
      submenu: [
        { label: "回到控制台", accelerator: "CmdOrCtrl+Shift+H", click: loadConsole },
        { type: "separator" },
        { label: "重新加载", role: "reload" },
        { label: "开发者工具", role: "toggleDevTools" },
        { type: "separator" },
        { role: "quit", label: "退出" }
      ]
    },
    {
      label: "帮助",
      submenu: [
        {
          label: "检查更新",
          click: () => checkForUpdatesManually(mainWindow)
        },
        { type: "separator" },
        {
          label: "访问 ClawMate 官网",
          click: () => electron.shell.openExternal("https://clawmate.site")
        },
        { type: "separator" },
        {
          label: "关于 ClawMate · dsh",
          click: showAboutDialog
        }
      ]
    }
  ];
  electron.Menu.setApplicationMenu(electron.Menu.buildFromTemplate(template));
}
const gotLock = electron.app.requestSingleInstanceLock();
if (!gotLock) {
  electron.app.quit();
} else {
  electron.app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  electron.app.whenReady().then(() => {
    ensureFullPath();
    const iconPath = appIconPath();
    if (process.platform === "darwin" && electron.app.dock && iconPath) {
      electron.app.dock.setIcon(electron.nativeImage.createFromPath(iconPath));
    }
    registerIpc(() => mainWindow, {
      onUnexpectedExit: loadConsole,
      onShowAbout: showAboutDialog
    });
    setupAutoUpdater(() => mainWindow);
    mainWindow = createWindow();
    buildMenu();
    if (isDev && process.env["ELECTRON_RENDERER_URL"]) {
      const demo = process.env.DSH_SMOKE_DEMO;
      const url = demo ? `${process.env["ELECTRON_RENDERER_URL"]}?demo=${demo}` : process.env["ELECTRON_RENDERER_URL"];
      mainWindow.loadURL(url);
    } else {
      const demo = process.env.DSH_SMOKE_DEMO;
      mainWindow.loadFile(INDEX_HTML, demo ? { search: `demo=${demo}` } : void 0);
    }
    mainWindow.on("closed", () => {
      mainWindow = null;
    });
    if (!process.env.DSH_SMOKE_DEMO && !process.env.DSH_SMOKE_TEST) {
      autoEnterUi();
    }
    if (process.env.DSH_SMOKE_TEST) {
      mainWindow.webContents.once("did-finish-load", async () => {
        console.log("[smoke] renderer loaded:", mainWindow?.webContents.getURL());
        const rt = findNode();
        console.log("[smoke] node:", rt ? `${rt.version} (${rt.source})` : "none");
        console.log("[smoke] installed:", await isDshInstalled());
        console.log("[smoke] alive:", await isDshAlive());
        if (process.env.DSH_SMOKE_INSTALL) {
          console.log("[smoke] running installDsh() ...");
          const r = await installDsh((line) => console.log("[install]", line));
          console.log("[smoke] install result:", JSON.stringify(r));
        }
        if (process.env.DSH_SMOKE_UNINSTALL) {
          console.log("[smoke] running uninstallDsh() ...");
          const ok = await uninstallDsh((line) => console.log("[uninstall]", line));
          console.log("[smoke] uninstall ok:", ok);
        }
        setTimeout(async () => {
          try {
            const img = await mainWindow.webContents.capturePage();
            const fs = await import("node:fs");
            const demo = process.env.DSH_SMOKE_DEMO ? `demo-${process.env.DSH_SMOKE_DEMO}` : "smoke";
            const out = node_path.join(electron.app.getPath("temp"), `dsh-desktop-${demo}.png`);
            fs.writeFileSync(out, img.toPNG());
            console.log("[smoke] screenshot saved:", out);
          } catch (e) {
            console.log("[smoke] screenshot failed:", e instanceof Error ? e.message : e);
          }
          setTimeout(() => electron.app.exit(0), 300);
        }, 4e3);
      });
    }
    electron.app.on("activate", () => {
      if (electron.BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow();
        loadConsole();
      } else {
        const win = mainWindow;
        win.show();
        const url = win.webContents.getURL();
        if (url.startsWith(DSH_URL)) {
          void isDshAlive().then((alive) => {
            if (!alive && mainWindow && !mainWindow.isDestroyed()) loadConsole();
          });
        }
      }
    });
  });
  electron.app.on("window-all-closed", () => {
    cleanupDsh();
    if (process.platform !== "darwin") electron.app.quit();
  });
  electron.app.on("before-quit", () => {
    markQuitting();
    cleanupDsh();
  });
}
