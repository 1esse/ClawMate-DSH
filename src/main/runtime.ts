import { spawn, spawnSync } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readdirSync } from 'node:fs'
import * as https from 'node:https'
import type { IncomingMessage } from 'node:http'
import { join, dirname } from 'node:path'
import { getPaths } from './paths'

/** 便携 Node 版本（>=22.19 即可满足 dsh engines；选 24.x LTS 为官方未来提高 engines 留余量，且满足 >=24 分档） */
export const NODE_VERSION = '24.3.0'

export interface NodeRuntime {
  /** node 可执行文件绝对路径 */
  nodeBin: string
  /** npm-cli.js 绝对路径（统一用 node 执行，避免 .cmd/.sh 兼容问题） */
  npmCli: string
  /** 'system' | 'portable' */
  source: 'system' | 'portable'
  version: string
}

export type LogFn = (line: string) => void

const NODE_MIN = { major: 22, minor: 19 }
const NODE_MIN_LOWER = 24 // engines: ^22.19.0 || >=24.0.0

function parseVersion(v: string): { major: number; minor: number } | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(v.trim())
  if (!m) return null
  return { major: Number(m[1]), minor: Number(m[2]) }
}

/** 版本是否满足 dsh engines（^22.19.0 || >=24.0.0） */
export function satisfiesDshNode(v: string): boolean {
  const p = parseVersion(v)
  if (!p) return false
  if (p.major >= NODE_MIN_LOWER) return true
  if (p.major > NODE_MIN.major) return true
  if (p.major === NODE_MIN.major && p.minor >= NODE_MIN.minor) return true
  return false
}

/**
 * 检测系统 node：优先 PATH（dev），PATH 找不到时扫描常见安装目录
 * （打包后的 app PATH 精简，不含 nvm/brew 等目录 —— 生产环境靠这里兜底）
 */
function detectSystemNode(): NodeRuntime | null {
  try {
    let v = ''
    let nodeBin = ''

    // 1) PATH 探测（dev 环境）
    const probe = spawnSync('node', ['-v'], { encoding: 'utf8', timeout: 8000, shell: false })
    if (probe.status === 0 && probe.stdout) {
      const ver = probe.stdout.trim()
      if (satisfiesDshNode(ver)) {
        v = ver
        // 解析绝对路径：mac/linux 用 which，win 用 where
        const whichCmd = process.platform === 'win32' ? 'where' : 'which'
        const loc = spawnSync(whichCmd, ['node'], { encoding: 'utf8', timeout: 8000, shell: false })
        if (loc.status === 0 && loc.stdout) {
          const first = loc.stdout.trim().split(/\r?\n/)[0]
          if (first) nodeBin = first
        }
        if (!nodeBin) nodeBin = 'node'
      }
    }

    // 2) PATH 探测失败 → 扫描常见安装目录（生产环境）
    if (!nodeBin) {
      const found = scanCommonNodePaths()
      if (found) {
        nodeBin = found.bin
        v = found.version
      }
    }

    if (!nodeBin) return null

    const npmCli = resolveNpmCli(nodeBin)
    return { nodeBin, npmCli, source: 'system', version: v }
  } catch {
    return null
  }
}

/** 扫描常见 node 安装目录（nvm 各版本取最新、Homebrew、/usr/local、/usr） */
function scanCommonNodePaths(): { bin: string; version: string } | null {
  const candidates: string[] = []

  if (process.platform === 'win32') {
    // Windows：Program Files / 用户级安装 / nvm-windows
    const pf = process.env.ProgramFiles || 'C:\\Program Files'
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    const appData = process.env.APPDATA || ''
    const localAppData = process.env.LOCALAPPDATA || ''
    candidates.push(
      join(pf, 'nodejs', 'node.exe'),
      join(pf86, 'nodejs', 'node.exe'),
      join(localAppData, 'Programs', 'nodejs', 'node.exe')
    )
    // nvm-windows：%APPDATA%\nvm\vX.Y.Z\node.exe，取最新版本
    if (appData) {
      try {
        const nvmDir = join(appData, 'nvm')
        if (existsSync(nvmDir)) {
          const vers = readdirSync(nvmDir)
            .filter((d) => d.startsWith('v'))
            .sort()
            .reverse()
          for (const ver of vers) {
            const b = join(nvmDir, ver, 'node.exe')
            if (existsSync(b)) candidates.push(b)
          }
        }
      } catch {
        /* ignore */
      }
    }
  } else {
    // macOS / Linux：nvm 各版本从高到低
    try {
      const nvmDir = join(require('node:os').homedir(), '.nvm', 'versions', 'node')
      if (existsSync(nvmDir)) {
        const vers = readdirSync(nvmDir)
          .filter((d) => d.startsWith('v'))
          .sort()
          .reverse()
        for (const ver of vers) {
          const b = join(nvmDir, ver, 'bin', 'node')
          if (existsSync(b)) candidates.push(b)
        }
      }
    } catch {
      /* ignore */
    }
    candidates.push('/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node')
  }

  for (const c of candidates) {
    try {
      const r = spawnSync(c, ['-v'], { encoding: 'utf8', timeout: 8000 })
      if (r.status === 0 && r.stdout && satisfiesDshNode(r.stdout.trim())) {
        return { bin: c, version: r.stdout.trim() }
      }
    } catch {
      /* try next */
    }
  }
  return null
}

/** 定位 npm-cli.js：优先从 node 路径推导 prefix，其次 `npm config get prefix`；失败回退 'npm' 命令名 */
function resolveNpmCli(nodeBin: string): string {
  // 1) 从 node 可执行文件路径推导 npm 前缀
  //    nvm: ~/.nvm/versions/node/v24.x.x/bin/node → prefix = ~/.nvm/versions/node/v24.x.x
  //    brew/local: /opt/homebrew/bin/node → prefix = /opt/homebrew
  if (nodeBin !== 'node' && !nodeBin.includes(' ')) {
    const dir = dirname(nodeBin)
    // prefix 候选：
    //   Windows: C:\Program Files\nodejs\node.exe → prefix = C:\Program Files\nodejs（自带 node_modules\npm）
    //            nvm-windows: ...\nvm\v22.13.0\node.exe → prefix = ...\nvm\v22.13.0
    //   macOS/Linux: /opt/homebrew/bin/node → prefix = /opt/homebrew（npm 在 lib/node_modules）
    //            nvm: ~/.nvm/versions/node/v24.x.x/bin/node → prefix = ~/.nvm/versions/node/v24.x.x
    // 注意不要加更深的 dirname 候选：实测 brew/usr/nvm 布局下 dirname^3 会把 prefix 推到
    // / 或 ~/.nvm/versions，npm 的 node_modules/npm 不在那儿，永远命中不了。dirname(dir) 才对。
    const prefixes =
      process.platform === 'win32'
        ? [dir, dirname(dir)]
        : [dirname(dir), '/usr']
    for (const p of prefixes) {
      try {
        const cli =
          process.platform === 'win32'
            ? join(p, 'node_modules', 'npm', 'bin', 'npm-cli.js')
            : join(p, 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')
        if (existsSync(cli)) return cli
      } catch {
        /* try next */
      }
    }
  }
  // 2) 回退 `npm config get prefix`
  try {
    const r = spawnSync('npm', ['config', 'get', 'prefix'], { encoding: 'utf8', timeout: 8000, shell: false })
    if (r.status === 0 && r.stdout) {
      const prefix = r.stdout.trim()
      if (prefix) {
        const cli =
          process.platform === 'win32'
            ? join(prefix, 'node_modules', 'npm', 'bin', 'npm-cli.js')
            : join(prefix, 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')
        if (existsSync(cli)) return cli
      }
    }
  } catch {
    /* fallthrough */
  }
  return 'npm'
}

/** 检测便携 node 是否已下载完成 */
function detectPortableNode(): NodeRuntime | null {
  const { nodeRuntimeDir } = getPaths()
  const plat = platformDir()
  const base = join(nodeRuntimeDir, `node-v${NODE_VERSION}-${plat}`)
  const isWin = process.platform === 'win32'
  const nodeBin = isWin ? join(base, 'node.exe') : join(base, 'bin', 'node')
  if (!existsSync(nodeBin)) return null
  const npmCli = isWin
    ? join(base, 'node_modules', 'npm', 'bin', 'npm-cli.js')
    : join(base, 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js')
  if (!existsSync(npmCli)) return null
  return { nodeBin, npmCli, source: 'portable', version: `v${NODE_VERSION}` }
}

/** 平台目录名，如 darwin-arm64 / win-x64 */
function platformDir(): string {
  const a = process.arch === 'arm64' ? 'arm64' : process.arch === 'x64' ? 'x64' : process.arch
  switch (process.platform) {
    case 'darwin':
      return `darwin-${a}`
    case 'win32':
      return `win-${a}`
    default:
      return `linux-${a}`
  }
}

/**
 * 查找可用 Node：优先便携运行时（app 自带/已下载），其次系统 Node（需 >=22.19）
 */
export function findNode(): NodeRuntime | null {
  return detectPortableNode() ?? detectSystemNode()
}

/** 便携 Node 是否已存在 */
export function hasPortableNode(): boolean {
  return detectPortableNode() !== null
}

/**
 * 下载便携 Node（npmmirror 镜像）到 userData/node-runtime
 * 25-30MB，走国内镜像加速；失败抛错交由上层回退/提示
 */
export function downloadPortableNode(onLog: LogFn): Promise<NodeRuntime> {
  const { nodeRuntimeDir } = getPaths()
  const plat = platformDir()
  const ext = process.platform === 'win32' ? 'zip' : 'tar.gz'
  const fileName = `node-v${NODE_VERSION}-${plat}.${ext}`
  const url = `https://npmmirror.com/mirrors/node/v${NODE_VERSION}/${fileName}`
  const target = join(nodeRuntimeDir, fileName)

  return new Promise((resolve, reject) => {
    mkdirSync(nodeRuntimeDir, { recursive: true })
    onLog(`下载 Node v${NODE_VERSION}（便携运行时）...`)

    const request = (u: string, redirects: number) => {
      if (redirects > 5) return reject(new Error('下载重定向过多'))
      https
        .get(u, { headers: { 'User-Agent': 'clawmate-dsh-desktop' } }, (res: IncomingMessage) => {
          // 跟随重定向
          if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume()
            request(new URL(res.headers.location, u).toString(), redirects + 1)
            return
          }
          if (res.statusCode !== 200) {
            res.resume()
            return reject(new Error(`下载失败 HTTP ${res.statusCode}: ${u}`))
          }
          const total = Number(res.headers['content-length'] || 0)
          let received = 0
          const file = createWriteStream(target)
          res.on('data', (chunk: Buffer) => {
            received += chunk.length
            if (total > 0) {
              const pct = Math.min(99, Math.floor((received / total) * 100))
              onLog(`下载 Node：${pct}%`)
            }
          })
          res.pipe(file)
          file.on('finish', () => {
            file.close(() => {
              onLog('下载完成，解压中...')
              extract(target, nodeRuntimeDir, onLog)
                .then(() => {
                  const rt = detectPortableNode()
                  if (!rt) return reject(new Error('解压后未找到 node 可执行文件'))
                  resolve(rt)
                })
                .catch(reject)
            })
          })
          file.on('error', reject)
        })
        .on('error', reject)
    }
    request(url, 0)
  })
}

function extract(archive: string, destDir: string, onLog: LogFn): Promise<void> {
  return new Promise((resolve, reject) => {
    const isWin = process.platform === 'win32'
    const cmd = isWin
      ? 'powershell'
      : 'tar'
    const args = isWin
      ? ['-NoProfile', '-Command', `Expand-Archive -Force -Path '${archive}' -DestinationPath '${destDir}'`]
      : ['-xzf', archive, '-C', destDir]

    onLog(isWin ? '解压 Node（Windows）...' : '解压 Node...')
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`解压失败 exit=${code}`))
    })
  })
}
