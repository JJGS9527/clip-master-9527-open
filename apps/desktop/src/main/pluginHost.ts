/**
 * 脚本插件的主进程一侧（方案见 方案/插件系统方案.md 第 5、9 节；渲染进程那一半是 renderer/src/lib/pluginHost.ts）。
 *
 * 插件的 JS 从不在主窗口里执行：每个插件跑在一个 `sandbox="allow-scripts"` 的 iframe 里，
 * 页面由这里的 `kb-plugin://<插件 id>/` 协议下发。这一层负责：
 * - 协议：只给正在生效的插件、只给插件目录里的文件；每个响应都带 CSP（只许加载本插件的脚本，禁内联脚本和 eval，
 *   不许连外网、不许嵌别的页面）；HTML 页面最前面注入 kb 运行时；
 * - 兜底：插件页面不许跳到别的地方（will-frame-navigate），从插件页面发出的 http(s) / ws 请求一律取消（webRequest），
 *   插件页面申请摄像头 / 麦克风这类权限一律拒绝；
 * - 插件的主进程服务：私有存储、加密存储（safeStorage）、联网（只许声明过的 https 域名，重定向也查）、系统文件对话框；
 *   权限按主进程自己读到的清单查，不信任渲染进程传来的权限；
 * - updateUrl：每天最多查一次新版本，只提示，不下载；
 * - 插件命令开放给 MCP 的工具清单（渲染进程生成好推过来）。
 */

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { lstat, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { basename, extname, join, resolve } from 'node:path'
import { BrowserWindow, app, dialog, protocol, safeStorage, session, shell, type Session, type WebContents } from 'electron'
import { PLUGIN_LIMITS, isPluginToolName, isSafeRelPath, pluginShortCode, sanitizeText, type PluginManifest } from '@kb/plugin-sdk'
import { setMcpExtraTools, type McpToolDescriptor } from '../shared/mcp'
import {
  PLUGIN_HOST_PAGE,
  PLUGIN_SCHEME,
  type PluginActionResult,
  type PluginEntry,
  type PluginFileFilter,
  type PluginNetRequest,
  type PluginNetResult,
  type PluginOpenFileResult,
  type PluginUpdateInfo
} from '../shared/plugins'
import { mainCount, mainError, mainLog } from './fileLog'
import { handleLogged } from './ipcLog'
import { userDataRoot } from './paths'
import {
  PLUGIN_INSTALL_META,
  activePluginEntry,
  broadcastChanged,
  inside,
  listPlugins,
  listedPlugins,
  setPluginUpdateSource
} from './pluginFiles'
import runtimeSource from './pluginRuntime/runtime.js?raw'

const CAT = 'plugins'
const SCHEME_PREFIX = `${PLUGIN_SCHEME}://`

/** 给 index.ts 里唯一那次 registerSchemesAsPrivileged 用（只能调一次，所以不在这里注册） */
export const PLUGIN_SCHEME_PRIVILEGES: Electron.CustomScheme = {
  scheme: PLUGIN_SCHEME,
  privileges: {
    // standard：有正常的 host / 相对路径解析；secure：算安全上下文；supportFetchAPI + corsEnabled：插件能 fetch 自己目录里的文件、加载 ES 模块。
    // 刻意不给 bypassCSP：这个协议的页面必须受 CSP 管。
    standard: true,
    secure: true,
    supportFetchAPI: true,
    corsEnabled: true
  }
}

// ---------------------------------------------------------------------------
// 协议
// ---------------------------------------------------------------------------

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
  '.glsl': 'text/plain; charset=utf-8',
  '.frag': 'text/plain; charset=utf-8',
  '.cube': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
}

/**
 * 插件页面的 CSP。要点：
 * - 脚本只能来自本插件（kb-plugin://<id>），没有 'unsafe-inline' / 'unsafe-eval'（内联脚本、onclick=、eval、new Function 都不行）；
 * - connect-src 只有本插件：fetch 自己目录里的文件可以，连外网不行（联网走 kb.net.fetch）；
 * - 不许嵌 iframe / worker / object，表单不许提交，<base> 不许改。
 * 样式允许内联：面板里写 style="" 太常见，样式本身拿不到数据也发不出请求（url() 受 img-src / font-src 管）。
 */
function cspFor(id: string): string {
  const self = `${SCHEME_PREFIX}${id}`
  return [
    "default-src 'none'",
    `script-src ${self}`,
    `style-src ${self} 'unsafe-inline'`,
    `img-src ${self} data: blob:`,
    `media-src ${self} data: blob:`,
    `font-src ${self} data:`,
    `connect-src ${self} data: blob:`,
    "worker-src 'none'",
    "frame-src 'none'",
    "child-src 'none'",
    "object-src 'none'",
    "manifest-src 'none'",
    "base-uri 'none'",
    "form-action 'none'"
  ].join('; ')
}

function headersFor(id: string, type: string): Record<string, string> {
  return {
    'Content-Type': type,
    'Content-Security-Policy': cspFor(id),
    'X-Content-Type-Options': 'nosniff',
    // 开发目录改了文件要立刻生效
    'Cache-Control': 'no-store',
    // 沙箱页面是不透明源，加载 ES 模块 / fetch 自己的文件都走 CORS
    'Access-Control-Allow-Origin': '*',
    // DNS 预取不受 CSP 管：<link rel=dns-prefetch href="//数据.攻击者域名"> 能把数据编码进域名查询带出去
    'X-DNS-Prefetch-Control': 'off'
  }
}

function plain(status: number, message: string): Response {
  return new Response(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } })
}

/** 面板页面统一的底色和字体（插件自己的样式写在后面，能覆盖） */
const THEME_CSS = `:root {
  color-scheme: dark;
  --kb-bg: #17171a;
  --kb-panel: #1f1f23;
  --kb-border: #2e2e34;
  --kb-text: #e6e6ea;
  --kb-muted: #9a9aa3;
  --kb-accent: #4f8cff;
  --kb-danger: #ff5d5d;
}
html, body { margin: 0; background: var(--kb-bg); color: var(--kb-text); font: 13px/1.5 "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif; }
button { font: inherit; color: var(--kb-text); background: var(--kb-panel); border: 1px solid var(--kb-border); border-radius: 4px; padding: 3px 10px; cursor: pointer; }
button:hover { border-color: var(--kb-accent); }
input, select, textarea { font: inherit; color: var(--kb-text); background: var(--kb-panel); border: 1px solid var(--kb-border); border-radius: 4px; padding: 3px 6px; }
a { color: var(--kb-accent); }
`

const INJECT = '<link rel="stylesheet" href="/__kb/theme.css"><script src="/__kb/runtime.js"></script>'

/** 把运行时插到页面最前面（要比插件自己的脚本先跑） */
function injectRuntime(html: string): string {
  for (const re of [/<head\b[^>]*>/i, /<html\b[^>]*>/i, /^\s*<!doctype[^>]*>/i]) {
    const hit = re.exec(html)
    if (hit) return html.slice(0, hit.index + hit[0].length) + INJECT + html.slice(hit.index + hit[0].length)
  }
  return INJECT + html
}

function encodePath(rel: string): string {
  return `/${rel.split('/').map(encodeURIComponent).join('/')}`
}

function runtimeFor(manifest: PluginManifest): string {
  const panels: Record<string, string> = {}
  for (const panel of manifest.contributes.panels) panels[encodePath(panel.page)] = panel.id
  const boot = {
    id: manifest.id,
    version: manifest.version,
    apiVersion: manifest.apiVersion,
    panels,
    commands: manifest.contributes.commands.map((command) => command.id),
    // kb.docs.id 用：插件文档在软件里的 id 前缀（同 SDK pluginDocId / renderer plugins.ts docPrefix）
    docPrefix: `p${pluginShortCode(manifest.id)}`
  }
  return `${runtimeSource.trim()}(${JSON.stringify(boot)});\n`
}

function hostPage(manifest: PluginManifest): string {
  const main = manifest.main ?? ''
  const type = main.toLowerCase().endsWith('.mjs') ? ' type="module"' : ''
  return (
    '<!doctype html><html><head><meta charset="utf-8"><title>plugin</title>' +
    `<script src="/__kb/runtime.js"></script><script src="${encodePath(main)}"${type}></script>` +
    '</head><body></body></html>'
  )
}

async function serve(request: Request): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') return plain(405, '只支持 GET')
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return plain(400, '地址不对')
  }
  const id = url.hostname
  const entry = activePluginEntry(id)
  const manifest = entry?.manifest
  if (!entry || !manifest) return plain(404, `插件 ${id} 没有启用或不存在`)
  let rel = ''
  try {
    rel = decodeURIComponent(url.pathname).replace(/^\/+/, '')
  } catch {
    return plain(400, '地址不对')
  }
  if (rel === '__kb/runtime.js') return new Response(runtimeFor(manifest), { headers: headersFor(id, MIME['.js']) })
  if (rel === '__kb/theme.css') return new Response(THEME_CSS, { headers: headersFor(id, MIME['.css']) })
  if (rel === PLUGIN_HOST_PAGE) {
    if (!manifest.main) return plain(404, '这个插件没有 main 脚本')
    return new Response(hostPage(manifest), { headers: headersFor(id, MIME['.html']) })
  }
  // 比较不分大小写：NTFS 上 /.KB-INSTALL.JSON 也能打开同一个文件
  if (!rel || rel.startsWith('__kb/') || !isSafeRelPath(rel) || basename(rel).toLowerCase() === PLUGIN_INSTALL_META.toLowerCase()) return plain(404, '找不到')
  const full = resolve(entry.dir, ...rel.split('/'))
  if (!inside(entry.dir, full)) return plain(404, '找不到')
  try {
    const info = await lstat(full)
    if (info.isSymbolicLink() || !info.isFile()) return plain(404, '找不到')
    if (info.size > PLUGIN_LIMITS.fileBytes) return plain(413, '文件太大')
    const ext = extname(rel).toLowerCase()
    const type = MIME[ext] ?? 'application/octet-stream'
    if (ext === '.html' || ext === '.htm') {
      return new Response(injectRuntime(await readFile(full, 'utf8')), { headers: headersFor(id, type) })
    }
    return new Response(new Uint8Array(await readFile(full)), { headers: headersFor(id, type) })
  } catch {
    return plain(404, '找不到')
  }
}

function pluginIdOfUrl(url: string): string | null {
  if (!url.startsWith(SCHEME_PREFIX)) return null
  try {
    return new URL(url).hostname || null
  } catch {
    return null
  }
}

function frameUrl(frame: Electron.WebFrameMain | null | undefined): string {
  try {
    return frame?.url ?? ''
  } catch {
    // 帧已经销毁
    return ''
  }
}

let blockedLogs = 0

function logBlocked(kind: string, data: Record<string, unknown>): void {
  mainCount(`plugins.blocked.${kind}`)
  // 恶意插件可能狂发请求：日志只记前 50 条，计数照记
  if (blockedLogs >= 50) return
  blockedLogs += 1
  mainLog(CAT, 'warn', '拦下了插件页面的越界行为', { 类型: kind, ...data })
}

/** 插件页面只能在自己的 kb-plugin://<id>/ 里跳转 */
function guardFrames(contents: WebContents): void {
  contents.on('will-frame-navigate', (details) => {
    if (details.isMainFrame) return
    const from = pluginIdOfUrl(frameUrl(details.frame))
    if (!from) return
    if (pluginIdOfUrl(details.url) === from) return
    details.preventDefault()
    logBlocked('navigate', { 插件: from, 目标: details.url.slice(0, 200) })
  })
}

/**
 * 默认会话的请求兜底：从插件页面发出的 http(s) / ws 请求一律取消（CSP 之外的第二道）。
 * 注意：一个会话的 onBeforeRequest 只能挂一个监听，以后别处要用请合并到这里。
 */
function installRequestFilter(): void {
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, callback) => {
      const from = pluginIdOfUrl(frameUrl(details.frame)) ?? pluginIdOfUrl(details.referrer ?? '')
      if (!from) {
        callback({})
        return
      }
      logBlocked('request', { 插件: from, 目标: details.url.slice(0, 200), 类型: details.resourceType })
      callback({ cancel: true })
    }
  )
  // 摄像头、麦克风、通知、剪贴板这类权限：插件页面一律拒绝，其余保持 Electron 的默认（允许）
  session.defaultSession.setPermissionRequestHandler((_contents, permission, callback, details) => {
    const from = pluginIdOfUrl(details.requestingUrl ?? '')
    if (from) {
      logBlocked('permission', { 插件: from, 权限: permission })
      callback(false)
      return
    }
    callback(true)
  })
}

export function installPluginProtocol(): void {
  protocol.handle(PLUGIN_SCHEME, (request) =>
    serve(request).catch((error: unknown) => {
      mainError(CAT, 'kb-plugin 协议出错', error, { url: request.url.slice(0, 200) })
      return plain(500, '读取失败')
    })
  )
  installRequestFilter()
  app.on('web-contents-created', (_event, contents) => guardFrames(contents))
  for (const window of BrowserWindow.getAllWindows()) guardFrames(window.webContents)
}

// ---------------------------------------------------------------------------
// 插件的主进程服务：私有存储 / 加密存储 / 联网 / 文件对话框
// ---------------------------------------------------------------------------

const STORAGE_MAX_BYTES = 1024 * 1024
const SECRETS_MAX = 50
const KEY_MAX = 200
const NET_BODY_MAX = 10 * 1024 * 1024
const NET_RESPONSE_MAX = 20 * 1024 * 1024
const NET_TIMEOUT_MS = 30_000
const OPEN_FILE_MAX = 100 * 1024 * 1024
const NET_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'])
/** 插件不能自己设的请求头（由网络栈决定，或会冒充软件自己） */
const NET_DROP_HEADERS = new Set(['host', 'content-length', 'connection', 'origin', 'referer', 'cookie2', 'transfer-encoding', 'upgrade', 'te', 'keep-alive'])

type Granted = { entry: PluginEntry; manifest: PluginManifest }

function granted(id: unknown, permission?: string): Granted | string {
  const entry = activePluginEntry(id)
  if (!entry?.manifest) return '插件没有启用或不存在'
  if (permission && !entry.manifest.permissions.includes(permission)) return `插件没有声明 ${permission} 权限`
  return { entry, manifest: entry.manifest }
}

function dataDir(id: string): string {
  return join(userDataRoot(), 'plugin-data', id)
}

/** 每个插件一条写盘队列：并发 set 不会互相覆盖 */
const writeChains = new Map<string, Promise<unknown>>()

function serialized<T>(key: string, run: () => Promise<T>): Promise<T> {
  const next = (writeChains.get(key) ?? Promise.resolve()).then(run, run)
  writeChains.set(
    key,
    next.catch(() => undefined)
  )
  return next
}

async function readJson(path: string): Promise<Record<string, unknown>> {
  try {
    const raw = JSON.parse(await readFile(path, 'utf8')) as unknown
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** 先写临时文件再改名：写到一半断电不会把整份存储写坏 */
async function writeJson(path: string, value: Record<string, unknown>): Promise<void> {
  await mkdir(resolve(path, '..'), { recursive: true })
  const tmp = `${path}.tmp`
  await writeFile(tmp, JSON.stringify(value), 'utf8')
  await rename(tmp, path)
}

function validKey(key: unknown): key is string {
  return typeof key === 'string' && key.length > 0 && key.length <= KEY_MAX
}

async function storageGet(id: unknown, key: unknown): Promise<{ ok: boolean; message: string; value?: unknown }> {
  const grant = granted(id)
  if (typeof grant === 'string') return { ok: false, message: grant }
  if (!validKey(key)) return { ok: false, message: `key 要是 1–${KEY_MAX} 个字符的字符串` }
  const data = await readJson(join(dataDir(grant.manifest.id), 'storage.json'))
  return { ok: true, message: '', value: data[key] }
}

async function storageSet(id: unknown, key: unknown, value: unknown): Promise<PluginActionResult> {
  const grant = granted(id)
  if (typeof grant === 'string') return { ok: false, message: grant }
  if (!validKey(key)) return { ok: false, message: `key 要是 1–${KEY_MAX} 个字符的字符串` }
  const pluginId = grant.manifest.id
  return serialized(`storage:${pluginId}`, async () => {
    const path = join(dataDir(pluginId), 'storage.json')
    const data = await readJson(path)
    if (value === undefined || value === null) delete data[key]
    else data[key] = value
    const text = JSON.stringify(data)
    if (Buffer.byteLength(text, 'utf8') > STORAGE_MAX_BYTES) return { ok: false, message: '插件存储超过 1 MB 上限' }
    await writeJson(path, data)
    return { ok: true, message: '' }
  })
}

async function secretGet(id: unknown, key: unknown): Promise<{ ok: boolean; message: string; value?: string | null }> {
  const grant = granted(id)
  if (typeof grant === 'string') return { ok: false, message: grant }
  if (!validKey(key)) return { ok: false, message: `key 要是 1–${KEY_MAX} 个字符的字符串` }
  const data = await readJson(join(dataDir(grant.manifest.id), 'secrets.json'))
  const stored = data[key]
  if (typeof stored !== 'string') return { ok: true, message: '', value: null }
  try {
    return { ok: true, message: '', value: safeStorage.decryptString(Buffer.from(stored, 'base64')) }
  } catch (error) {
    mainError(CAT, '插件加密存储解不开（可能换了 Windows 账户）', error, { 插件: grant.manifest.id })
    return { ok: true, message: '解不开（可能换了系统账户），按没有处理', value: null }
  }
}

async function secretSet(id: unknown, key: unknown, value: unknown): Promise<PluginActionResult> {
  const grant = granted(id)
  if (typeof grant === 'string') return { ok: false, message: grant }
  if (!validKey(key)) return { ok: false, message: `key 要是 1–${KEY_MAX} 个字符的字符串` }
  if (value !== null && (typeof value !== 'string' || value.length > 16 * 1024)) return { ok: false, message: '值要是不超过 16 KB 的字符串（null = 删除）' }
  if (value !== null && !safeStorage.isEncryptionAvailable()) return { ok: false, message: '这台电脑上用不了系统加密（safeStorage），不能存密钥' }
  const pluginId = grant.manifest.id
  return serialized(`secrets:${pluginId}`, async () => {
    const path = join(dataDir(pluginId), 'secrets.json')
    const data = await readJson(path)
    if (value === null) delete data[key]
    else {
      if (!(key in data) && Object.keys(data).length >= SECRETS_MAX) return { ok: false, message: `加密存储最多 ${SECRETS_MAX} 项` }
      data[key] = safeStorage.encryptString(value as string).toString('base64')
    }
    await writeJson(path, data)
    return { ok: true, message: '' }
  })
}

// ── 联网 ──

function netDomains(manifest: PluginManifest): string[] {
  return manifest.permissions.filter((item) => item.startsWith('net:')).map((item) => item.slice(4).toLowerCase())
}

/** net:example.com 只认这个域名；net:*.example.com 认它和它的所有子域名 */
function domainAllowed(host: string, domains: readonly string[]): boolean {
  const h = host.toLowerCase().replace(/\.$/, '')
  return domains.some((domain) => (domain.startsWith('*.') ? h === domain.slice(2) || h.endsWith(domain.slice(1)) : h === domain))
}

function privateV4(a: number, b: number, c: number): boolean {
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && c === 0) ||
    // 198.18.0.0/15：基准测试网段，常被代理软件（Clash 的 fake-ip）占用 —— 解析到它等于连本机代理
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  )
}

/** IPv6 里嵌着的 IPv4（::ffff:a.b.c.d、::ffff:7f00:1、64:ff9b::a.b.c.d、6to4 的 2002:AABB:CCDD::） */
function embeddedV4(ip: string): [number, number, number] | null {
  const dotted = /^(?:::ffff:|64:ff9b::|::)(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip)
  if (dotted) return [Number(dotted[1]), Number(dotted[2]), Number(dotted[3])]
  const hex = /^(?:::ffff:|64:ff9b::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(ip)
  const sixToFour = /^2002:([0-9a-f]{1,4}):([0-9a-f]{1,4})(?::|$)/.exec(ip)
  const pair = hex ?? sixToFour
  if (!pair) return null
  const hi = parseInt(pair[1] as string, 16)
  const lo = parseInt(pair[2] as string, 16)
  return [hi >> 8, hi & 0xff, lo >> 8]
}

/**
 * 内网 / 本机地址：插件声明的域名解析到这些地址就拒绝（防借插件去扫局域网、连本机服务）。
 * IPv6 里嵌着 IPv4 的几种写法按里面的 IPv4 判（原来只认 `::ffff:` 后面跟点分十进制，`::ffff:7f00:1` 就漏了）。
 */
function privateAddress(address: string): boolean {
  let ip = address.toLowerCase().trim()
  if (ip.startsWith('[') && ip.endsWith(']')) ip = ip.slice(1, -1)
  const zone = ip.indexOf('%')
  if (zone >= 0) ip = ip.slice(0, zone)
  const v4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip)
  if (v4) return privateV4(Number(v4[1]), Number(v4[2]), Number(v4[3]))
  const inner = embeddedV4(ip)
  if (inner) return privateV4(inner[0], inner[1], inner[2])
  return ip === '::' || ip === '::1' || /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip) || ip.startsWith('ff')
}

/**
 * 这个主机名现在解析到的地址里有没有内网 / 本机地址（重定向的每一跳、更新检查都要查，不只是第一跳）。
 * 解析失败返回 null（交给请求本身去报错）。
 */
async function resolvesPrivate(ses: Session, hostname: string): Promise<string | null> {
  try {
    const resolved = await ses.resolveHost(hostname)
    return resolved.endpoints.find((endpoint) => privateAddress(endpoint.address))?.address ?? null
  } catch {
    return null
  }
}

const netSessions = new Map<string, Session>()

/**
 * 每个插件一个独立的内存会话：cookie 只在这个插件自己的请求里，和软件、和别的插件都不通；
 * 跟随系统代理（Chromium 网络栈）。重定向的每一跳也过一遍白名单（onBeforeRequest 对重定向后的地址同样触发）。
 */
function netSession(manifest: PluginManifest): Session {
  const existing = netSessions.get(manifest.id)
  if (existing) return existing
  const hash = createHash('sha256').update(manifest.id).digest('hex').slice(0, 12)
  const ses = session.fromPartition(`kb-plugin-net-${hash}`, { cache: false })
  const pluginId = manifest.id
  ses.webRequest.onBeforeRequest((details, callback) => {
    const current = activePluginEntry(pluginId)?.manifest
    let url: URL | null = null
    let ok = false
    try {
      url = new URL(details.url)
      ok = Boolean(current) && url.protocol === 'https:' && domainAllowed(url.hostname, current ? netDomains(current) : [])
    } catch {
      ok = false
    }
    if (!ok || !url) {
      logBlocked('net', { 插件: pluginId, 目标: details.url.slice(0, 200) })
      callback({ cancel: true })
      return
    }
    /**
     * 每一跳（含重定向后的）都重新查一次解析结果：原来只在发请求前查第一跳的地址，
     * 声明过的域名 302 到一个解析到内网的子域名（net:*.example.com）就绕过去了。
     */
    const host = url.hostname
    void resolvesPrivate(ses, host).then((bad) => {
      if (bad) logBlocked('netPrivate', { 插件: pluginId, 域名: host, 地址: bad })
      callback(bad ? { cancel: true } : {})
    })
  })
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  netSessions.set(manifest.id, ses)
  return ses
}

async function readLimited(response: Response, max: number): Promise<Uint8Array | null> {
  const declared = Number(response.headers.get('content-length') ?? '')
  if (Number.isFinite(declared) && declared > max) return null
  if (!response.body) return new Uint8Array(0)
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  for (; ;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > max) {
      await reader.cancel().catch(() => undefined)
      return null
    }
    chunks.push(value)
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

async function netFetch(id: unknown, request: PluginNetRequest): Promise<PluginNetResult> {
  const grant = granted(id)
  if (typeof grant === 'string') return { ok: false, message: grant }
  const domains = netDomains(grant.manifest)
  if (!domains.length) return { ok: false, message: '插件没有声明任何 net:<域名> 权限，不能联网' }
  let url: URL
  try {
    url = new URL(String(request?.url ?? ''))
  } catch {
    return { ok: false, message: '网址不对' }
  }
  if (url.protocol !== 'https:') return { ok: false, message: '只能访问 https 网址' }
  if (!domainAllowed(url.hostname, domains)) return { ok: false, message: `插件没有声明 net:${url.hostname} 权限（声明了：${domains.join('、')}）` }
  const method = String(request.method ?? 'GET').toUpperCase()
  if (!NET_METHODS.has(method)) return { ok: false, message: `不支持的请求方法：${method}` }
  const headers: Record<string, string> = {}
  for (const [key, value] of Object.entries(request.headers ?? {})) {
    const name = key.toLowerCase()
    if (NET_DROP_HEADERS.has(name) || name.startsWith('sec-') || name.startsWith('proxy-')) continue
    headers[key] = String(value).slice(0, 8192)
  }
  let body: string | Uint8Array | undefined
  if (typeof request.body === 'string') body = request.body
  else if (request.body instanceof ArrayBuffer) body = new Uint8Array(request.body)
  else if (request.body instanceof Uint8Array) body = request.body
  const bodyBytes = typeof body === 'string' ? Buffer.byteLength(body, 'utf8') : (body?.byteLength ?? 0)
  if (bodyBytes > NET_BODY_MAX) return { ok: false, message: '请求体超过 10 MB' }
  if (body !== undefined && (method === 'GET' || method === 'HEAD')) return { ok: false, message: `${method} 请求不能带 body` }
  const ses = netSession(grant.manifest)
  // 域名解析到内网 / 本机就拒绝（DNS 重绑定这类绕法挡不全，但挡住了最直接的）
  try {
    const resolved = await ses.resolveHost(url.hostname)
    const bad = resolved.endpoints.find((endpoint) => privateAddress(endpoint.address))
    if (bad) {
      logBlocked('netPrivate', { 插件: grant.manifest.id, 域名: url.hostname, 地址: bad.address })
      return { ok: false, message: `${url.hostname} 解析到了内网 / 本机地址，插件不能访问` }
    }
  } catch (error) {
    return { ok: false, message: `解析不了域名 ${url.hostname}：${error instanceof Error ? error.message : String(error)}` }
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), NET_TIMEOUT_MS)
  const started = Date.now()
  try {
    const init: RequestInit = { method, headers, signal: controller.signal, redirect: 'follow' }
    if (body !== undefined) init.body = body
    const response = await ses.fetch(url.toString(), init)
    const data = await readLimited(response, NET_RESPONSE_MAX)
    if (!data) return { ok: false, message: '响应超过 20 MB' }
    mainCount('plugins.net')
    mainLog(CAT, 'debug', '插件联网', { 插件: grant.manifest.id, method, host: url.hostname, status: response.status, 字节: data.byteLength, ms: Date.now() - started })
    // url 给最终地址（跟过重定向之后的），插件据此判断内容来自哪里
    return { ok: true, message: '', status: response.status, statusText: response.statusText, headers: [...response.headers.entries()], body: data, url: response.url || url.toString() }
  } catch (error) {
    const aborted = controller.signal.aborted
    mainCount('plugins.netFailed')
    return { ok: false, message: aborted ? '请求超时（30 秒）' : `请求失败：${error instanceof Error ? error.message : String(error)}` }
  } finally {
    clearTimeout(timer)
  }
}

// ── 文件对话框 ──

function cleanFilters(raw: unknown): Electron.FileFilter[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const out: Electron.FileFilter[] = []
  for (const item of raw.slice(0, 10) as PluginFileFilter[]) {
    if (!item || typeof item.name !== 'string' || !Array.isArray(item.extensions)) continue
    const extensions = item.extensions.filter((ext): ext is string => typeof ext === 'string' && /^[A-Za-z0-9*]{1,10}$/.test(ext)).slice(0, 20)
    if (extensions.length) out.push({ name: sanitizeText(item.name, 40).text || '文件', extensions })
  }
  return out.length ? out : undefined
}

function dialogTitle(manifest: PluginManifest, action: string, raw: unknown): string {
  const extra = typeof raw === 'string' ? sanitizeText(raw, 40).text : ''
  return `插件「${manifest.name}」${action}${extra ? `：${extra}` : ''}`
}

async function openFile(window: BrowserWindow | null, id: unknown, options: unknown): Promise<PluginOpenFileResult> {
  const grant = granted(id, 'files.dialog')
  if (typeof grant === 'string') return { ok: false, message: grant }
  const opts = options && typeof options === 'object' ? (options as Record<string, unknown>) : {}
  const dialogOptions: Electron.OpenDialogOptions = {
    title: dialogTitle(grant.manifest, '要读取一个文件', opts.title),
    properties: ['openFile'],
    filters: cleanFilters(opts.filters)
  }
  const result = window ? await dialog.showOpenDialog(window, dialogOptions) : await dialog.showOpenDialog(dialogOptions)
  const path = result.filePaths[0]
  if (result.canceled || !path) return { ok: true, message: '已取消', canceled: true }
  const info = await stat(path)
  if (!info.isFile()) return { ok: false, message: '选的不是文件' }
  if (info.size > OPEN_FILE_MAX) return { ok: false, message: '文件超过 100 MB' }
  mainLog(CAT, 'info', '插件读取了用户选的文件', { 插件: grant.manifest.id, 文件: path, 字节: info.size })
  return { ok: true, message: '', name: basename(path), data: new Uint8Array(await readFile(path)) }
}

async function saveFile(window: BrowserWindow | null, id: unknown, data: unknown, options: unknown): Promise<PluginActionResult & { canceled?: boolean }> {
  const grant = granted(id, 'files.dialog')
  if (typeof grant === 'string') return { ok: false, message: grant }
  const opts = options && typeof options === 'object' ? (options as Record<string, unknown>) : {}
  const bytes =
    typeof data === 'string' ? Buffer.from(data, 'utf8') : data instanceof Uint8Array ? Buffer.from(data) : data instanceof ArrayBuffer ? Buffer.from(new Uint8Array(data)) : null
  if (!bytes) return { ok: false, message: '要保存的内容只能是字符串、ArrayBuffer 或 Uint8Array' }
  if (bytes.byteLength > OPEN_FILE_MAX) return { ok: false, message: '内容超过 100 MB' }
  const name = (typeof opts.defaultName === 'string' ? opts.defaultName : '').replace(/[\\/:*?"<>|\u0000-\u001F]+/g, '_').slice(0, 120) || 'untitled'
  const dialogOptions: Electron.SaveDialogOptions = {
    title: dialogTitle(grant.manifest, '要保存一个文件', opts.title),
    defaultPath: join(app.getPath('documents'), name),
    filters: cleanFilters(opts.filters)
  }
  const result = window ? await dialog.showSaveDialog(window, dialogOptions) : await dialog.showSaveDialog(dialogOptions)
  if (result.canceled || !result.filePath) return { ok: true, message: '已取消', canceled: true }
  await writeFile(result.filePath, bytes)
  mainLog(CAT, 'info', '插件保存了文件（用户选的位置）', { 插件: grant.manifest.id, 文件: result.filePath, 字节: bytes.byteLength })
  return { ok: true, message: result.filePath }
}

// ---------------------------------------------------------------------------
// updateUrl：每天最多查一次，只提示
// ---------------------------------------------------------------------------

const UPDATE_INTERVAL_MS = 24 * 60 * 60 * 1000
const UPDATE_MAX_BYTES = 64 * 1024
const UPDATE_TIMEOUT_MS = 10_000
const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/

type UpdateRecord = { checkedAt: number; version?: string; url?: string; notes?: string; error?: string }

let updates: Record<string, UpdateRecord> = {}
let updatesLoaded = false

function updatesFile(): string {
  return join(userDataRoot(), 'plugin-updates.json')
}

function compareSemver(a: string, b: string): number {
  const pa = SEMVER_RE.exec(a)
  const pb = SEMVER_RE.exec(b)
  if (!pa || !pb) return 0
  for (let i = 1; i <= 3; i += 1) {
    const diff = Number(pa[i]) - Number(pb[i])
    if (diff) return diff
  }
  return 0
}

async function loadUpdates(): Promise<void> {
  if (updatesLoaded) return
  updatesLoaded = true
  const raw = await readJson(updatesFile())
  for (const [id, value] of Object.entries(raw)) {
    if (value && typeof value === 'object') updates[id] = value as UpdateRecord
  }
}

function updateFor(id: string, version: string): PluginUpdateInfo | undefined {
  const record = updates[id]
  if (!record?.version || !record.url || compareSemver(record.version, version) <= 0) return undefined
  return { version: record.version, url: record.url, ...(record.notes ? { notes: record.notes } : {}), checkedAt: new Date(record.checkedAt).toISOString() }
}

let updateSession: Session | null = null

/**
 * 更新检查用的会话：每一跳只许 https、解析结果不能是内网 / 本机。
 * 原来这个会话没有任何过滤：updateUrl 302 到 http://192.168.x.x/ 或 http://127.0.0.1:<端口>/，
 * 软件启动 30 秒后就会自动替插件去敲一下局域网 / 本机服务（停用的插件也会）。
 */
function pluginUpdateSession(): Session {
  if (updateSession) return updateSession
  const ses = session.fromPartition('kb-plugin-update', { cache: false })
  ses.webRequest.onBeforeRequest((details, callback) => {
    let url: URL
    try {
      url = new URL(details.url)
    } catch {
      callback({ cancel: true })
      return
    }
    if (url.protocol !== 'https:') {
      logBlocked('updateScheme', { 目标: details.url.slice(0, 200) })
      callback({ cancel: true })
      return
    }
    const host = url.hostname
    void resolvesPrivate(ses, host).then((bad) => {
      if (bad) logBlocked('updatePrivate', { 域名: host, 地址: bad })
      callback(bad ? { cancel: true } : {})
    })
  })
  ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  updateSession = ses
  return ses
}

async function fetchUpdate(manifest: PluginManifest): Promise<UpdateRecord> {
  const checkedAt = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPDATE_TIMEOUT_MS)
  try {
    const ses = pluginUpdateSession()
    const response = await ses.fetch(manifest.updateUrl as string, { signal: controller.signal, headers: { Accept: 'application/json' } })
    if (!response.ok) return { checkedAt, error: `HTTP ${response.status}` }
    const data = await readLimited(response, UPDATE_MAX_BYTES)
    if (!data) return { checkedAt, error: '响应超过 64 KB' }
    const json = JSON.parse(new TextDecoder().decode(data)) as Record<string, unknown>
    const version = typeof json.version === 'string' && SEMVER_RE.test(json.version) ? json.version : ''
    const link = [json.url, json.downloadUrl, json.download].find((value): value is string => typeof value === 'string') ?? ''
    if (!version) return { checkedAt, error: '返回的 JSON 里没有合法的 version' }
    if (!/^https:\/\//i.test(link) || link.length > 300) return { checkedAt, error: '返回的 JSON 里没有 https 的 url' }
    const notes = typeof json.notes === 'string' ? sanitizeText(json.notes, 200).text : ''
    return { checkedAt, version, url: link, ...(notes ? { notes } : {}) }
  } catch (error) {
    return { checkedAt, error: controller.signal.aborted ? '超时' : error instanceof Error ? error.message : String(error) }
  } finally {
    clearTimeout(timer)
  }
}

let checking: Promise<{ found: number; checked: number }> | null = null

export function checkPluginUpdates(force: boolean): Promise<{ found: number; checked: number }> {
  if (checking) return checking
  checking = (async () => {
    await loadUpdates()
    if (!listedPlugins().length) await listPlugins()
    let found = 0
    let checked = 0
    for (const entry of listedPlugins()) {
      const manifest = entry.manifest
      // 停用的插件不替它联网（用户停用它，多半就是不想让它再有任何动作）
      if (entry.source !== 'installed' || !entry.enabled || !manifest?.updateUrl) continue
      const last = updates[manifest.id]
      if (!force && last && Date.now() - last.checkedAt < UPDATE_INTERVAL_MS) continue
      checked += 1
      const record = await fetchUpdate(manifest)
      updates[manifest.id] = record
      if (record.error) mainLog(CAT, 'info', '插件更新检查失败（不影响使用）', { 插件: manifest.id, 原因: record.error })
      else if (updateFor(manifest.id, manifest.version)) found += 1
    }
    if (checked) {
      await writeJson(updatesFile(), updates as Record<string, unknown>).catch((error: unknown) => mainError(CAT, '插件更新记录写盘失败', error))
      mainLog(CAT, 'info', '插件更新检查完成', { 查了: checked, 有新版本: found })
      // 有没有新版本都通知一次：界面上的「检查时间」要刷新
      broadcastChanged('updates')
    }
    return { found, checked }
  })().finally(() => {
    checking = null
  })
  return checking
}

async function openUpdatePage(id: unknown): Promise<PluginActionResult> {
  if (typeof id !== 'string') return { ok: false, message: '参数不对' }
  const url = updates[id]?.url
  if (!url || !/^https:\/\//i.test(url)) return { ok: false, message: '没有查到这个插件的下载地址' }
  await shell.openExternal(url)
  return { ok: true, message: url }
}

// ---------------------------------------------------------------------------
// MCP：插件命令的工具清单（渲染进程生成，见 renderer/src/lib/pluginTools.ts）
// ---------------------------------------------------------------------------

function setAiTools(raw: unknown): PluginActionResult {
  if (!Array.isArray(raw)) return { ok: false, message: '参数不对' }
  const list: McpToolDescriptor[] = []
  for (const item of raw.slice(0, 500) as McpToolDescriptor[]) {
    if (!item || typeof item.name !== 'string' || !isPluginToolName(item.name)) continue
    if (typeof item.description !== 'string' || !item.inputSchema || typeof item.inputSchema !== 'object') continue
    list.push({
      name: item.name,
      description: item.description.slice(0, 400),
      inputSchema: item.inputSchema,
      annotations: item.annotations && typeof item.annotations === 'object' ? item.annotations : {}
    })
  }
  setMcpExtraTools(list)
  mainLog(CAT, 'debug', '插件工具清单已更新（MCP）', { 数量: list.length })
  return { ok: true, message: '' }
}

export function registerPluginHostIpc(): void {
  setPluginUpdateSource(updateFor)
  void loadUpdates()
  // 启动 30 秒后查一次更新（每个插件每天最多一次），不拖慢启动
  setTimeout(() => void checkPluginUpdates(false), 30_000)
  handleLogged('plugins:storageGet', (_event, id: unknown, key: unknown) => storageGet(id, key))
  handleLogged('plugins:storageSet', (_event, id: unknown, key: unknown, value: unknown) => storageSet(id, key, value))
  handleLogged('plugins:secretGet', (_event, id: unknown, key: unknown) => secretGet(id, key))
  handleLogged('plugins:secretSet', (_event, id: unknown, key: unknown, value: unknown) => secretSet(id, key, value))
  handleLogged('plugins:netFetch', (_event, id: unknown, request: unknown) =>
    netFetch(id, request && typeof request === 'object' ? (request as PluginNetRequest) : { url: '' })
  )
  handleLogged('plugins:openFile', (event, id: unknown, options: unknown) => openFile(BrowserWindow.fromWebContents(event.sender), id, options))
  handleLogged('plugins:saveFile', (event, id: unknown, data: unknown, options: unknown) =>
    saveFile(BrowserWindow.fromWebContents(event.sender), id, data, options)
  )
  handleLogged('plugins:setAiTools', (_event, list: unknown) => setAiTools(list))
  handleLogged('plugins:checkUpdates', async () => {
    const result = await checkPluginUpdates(true)
    return { ok: true, message: result.checked ? `查了 ${result.checked} 个插件，${result.found} 个有新版本` : '没有可以检查更新的插件（要有 updateUrl）' }
  })
  handleLogged('plugins:openUpdate', (_event, id: unknown) => openUpdatePage(id))
  if (!existsSync(join(userDataRoot(), 'plugin-data'))) {
    void mkdir(join(userDataRoot(), 'plugin-data'), { recursive: true }).catch((error: unknown) => {
      mainError('plugins', '插件数据目录建不出来，插件的存储 / 密钥读写会失败', error, { dir: join(userDataRoot(), 'plugin-data') })
    })
  }
}
