/**
 * MG 场景渲染进程（独立的 Electron 实例，由主进程 main/mgScene.ts 用 process.execPath 拉起）。
 *
 * 为什么单独一个进程：
 * - 截图要求设备像素比 = 1（1920 就是 1920 像素）。这只能用命令行开关 force-device-scale-factor=1 做到，
 *   而这个开关是进程级的——放在主程序里会把整个界面在高分屏上缩小。
 * - 场景是 AI 写的任意代码：放在隔离进程 + 隔离会话里，崩了、卡死了、吃满显存了都不影响剪辑界面。
 *
 * 实测结论（tmp-audit/mgcap，显示缩放 125% 的机器）：离屏窗口 + CDP 设备尺寸模拟 + Page.captureScreenshot
 * 尺寸精确（含竖屏、4K）、0 滞后帧、PNG 带透明；1080p 约 60–70ms/帧。隐藏普通窗口的 CDP 截图会一直等不到帧。
 *
 * 通信：Node IPC 通道（spawn 时 stdio 带 'ipc'，见下面 send 的说明）。
 *   主进程 → { type: 'frames' | 'render' | 'cancel' | 'quit', id, ... }
 *   本进程 → { type: 'ready' } / { type: 'progress', id, done, total } / { type: 'result', id, ok, ... } / { type: 'log', ... }
 *   frames / render 的 result 里带 sound = 场景用 MG.sfx / MG.music 声明的声音（页面不发声；
 *   视频照旧无声编码，主进程再把渲染层合成好的 wav 合进去，见 main/mgScene.ts 的 attachMgSceneAudio）。
 *
 * 安全：场景页面跑在内存会话 mg-scene 里——只放行 kb-mg:（运行时 / 库 / 场景文件 / 字体）和
 * kb-media:（主进程登记过的素材目录，只读），其余一切网络请求（http/https/ws/file…）直接取消；
 * 不给任何权限、不许弹窗、不许跳转、没有 preload、没有 Node。
 */
'use strict'
const { app, BrowserWindow, nativeImage, net, protocol, session } = require('electron')
const { spawn } = require('node:child_process')
const { createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } = require('node:fs')
const { dirname, extname, join, normalize, resolve, sep } = require('node:path')
const { Readable } = require('node:stream')

// ── 进程级设置（必须在 ready 之前） ─────────────────────────────────────
// 场景页面的 CSP 必须带 unsafe-eval（部分库要用），Electron 会为此每页打一条安全警告——对这里没有意义，关掉
process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true'
const argUserData = process.argv.find((a) => a.startsWith('--mg-user-data='))
app.setPath('userData', argUserData ? argUserData.slice('--mg-user-data='.length) : join(require('node:os').tmpdir(), 'kb-mg-worker'))
app.commandLine.appendSwitch('force-device-scale-factor', '1')
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.on('window-all-closed', () => { })
protocol.registerSchemesAsPrivileged([
  { scheme: 'kb-mg', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: 'kb-media', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
])

// ── 输出 ────────────────────────────────────────────────────────────
/**
 * 用 Node IPC 通道（spawn 时 stdio 带 'ipc'）。
 * 不用 stdin：Windows 上 Electron 主进程的 stdin 一启动就是 end 状态（tmp-audit/mgcap 实测），收不到任何输入。
 */
function send(msg) {
  try {
    if (typeof process.send === 'function' && process.connected) process.send(msg)
    else process.stdout.write(JSON.stringify(msg) + '\n')
  } catch {
    // 主进程已经不在了
  }
}
const log = (level, message, data) => send({ type: 'log', level, message, data })

// ── 路由表（每个任务由主进程传进来） ─────────────────────────────────────
/** 场景 id → 场景目录 */
const scenes = new Map()
/** 库名 → 目录（gsap / three / d3 …，以及 runtime 所在的 mg 资源目录） */
let libs = {}
/** kb-media 可读的根目录（主进程 mediaReadableRoots 的快照） */
let mediaRoots = []
/** 已安装的地图数据包：包 id → 目录（kb-mg://data 路由） */
let dataRoots = {}
/** 按需补瓦片的包：包 id → { root, layers: [{ id, crs, template, ext, tileSize, maxZoom }] }（见 fetchTile） */
let dataRemote = {}
/** 已安装字体：[{ family, weight, file }] */
let fonts = []
/** 配乐风格的速度表：[{ id, aliases, bpm }]（shared/mgMusicStyles.ts），场景里 MG.beat / MG.bar 按它算拍子 */
let musicStyles = []

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.topojson': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttc': 'font/collection',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8'
}

const CSP = [
  "default-src 'none'",
  "script-src kb-mg: 'unsafe-inline' 'unsafe-eval' blob: data:",
  "style-src kb-mg: 'unsafe-inline' data:",
  'img-src kb-mg: kb-media: data: blob:',
  'media-src kb-mg: kb-media: data: blob:',
  'font-src kb-mg: kb-media: data:',
  'connect-src kb-mg: kb-media: data: blob:',
  'worker-src kb-mg: blob:',
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'"
].join('; ')

/** root 下的相对路径 → 绝对路径；越界（../）返回 null */
function inside(root, rel) {
  const base = resolve(root)
  const target = resolve(base, rel)
  if (target !== base && !target.startsWith(base.endsWith(sep) ? base : base + sep)) return null
  return target
}

// ── 按需补瓦片（earth-hd）──────────────────────────────────────────────
/**
 * 场景请求 kb-mg://data/<包>/<图层>/<z>/<y>/<x>.<ext>、本地还没有时，由这个进程去下：
 * 地址只能是主进程给的模板（dataRemote，来自 shared/mgData.ts 的固定表），路径格式严格校验，
 * 场景代码没法借这条路访问别的主机。用 Electron 的 net.fetch（走系统代理），6 路并发，单块 20 秒超时、失败重试一次。
 */
const tileJobs = new Map()
const tileWaiters = []
let tileActive = 0
const tileStats = { ok: 0, fail: 0, logged: 0 }
const tileSlot = () =>
  new Promise((res) => {
    if (tileActive < 6) {
      tileActive += 1
      res()
    } else tileWaiters.push(res)
  })
const tileRelease = () => {
  const next = tileWaiters.shift()
  if (next) next()
  else tileActive -= 1
}
function remoteTileUrl(remote, rel) {
  const m = /^([a-z0-9-]{1,24})\/(\d{1,2})\/(\d{1,6})\/(\d{1,6})\.(jpg|png)$/.exec(rel)
  if (!m || !remote || !Array.isArray(remote.layers)) return null
  const layer = remote.layers.find((l) => l && l.id === m[1])
  if (!layer || layer.ext !== m[5] || typeof layer.template !== 'string' || !/^https:\/\//.test(layer.template)) return null
  const z = Number(m[2])
  const y = Number(m[3])
  const x = Number(m[4])
  if (z > Number(layer.maxZoom)) return null
  let cols = 2 ** z
  let rows = 2 ** z
  if (layer.crs === '4326') {
    const span = 288 / 2 ** z
    cols = Math.ceil(360 / span - 1e-9)
    rows = Math.ceil(180 / span - 1e-9)
  }
  if (x >= cols || y >= rows) return null
  return layer.template.replace('{z}', String(z)).replace('{y}', String(y)).replace('{x}', String(x))
}
function fetchTile(remote, rel, file) {
  if (tileJobs.has(file)) return tileJobs.get(file)
  const url = remoteTileUrl(remote, rel)
  if (!url) return Promise.resolve(false)
  const job = (async () => {
    await tileSlot()
    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const res = await Promise.race([
            net.fetch(url),
            new Promise((_, reject) => setTimeout(() => reject(new Error('超时 20 秒')), 20000))
          ])
          if (!res.ok) {
            // 400 / 404 = 这块不存在（越界、没有数据），不用重试
            if (res.status === 400 || res.status === 404) return false
            throw new Error(`HTTP ${res.status}`)
          }
          const buf = Buffer.from(await res.arrayBuffer())
          const jpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
          const png = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e
          if (!(jpg || png) || buf.length < 200) return false
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(`${file}.part`, buf)
          renameSync(`${file}.part`, file)
          tileStats.ok += 1
          if (tileStats.ok % 100 === 1) log('info', '按需补瓦片', { 已下: tileStats.ok, 失败: tileStats.fail, 例: rel })
          return true
        } catch (e) {
          if (attempt === 1) {
            tileStats.fail += 1
            if (tileStats.logged < 5) {
              tileStats.logged += 1
              log('warn', '瓦片下载失败（这块退回用自带的低清图）', { rel, detail: String((e && e.message) || e).slice(0, 160) })
            }
          }
        }
      }
      return false
    } finally {
      tileRelease()
      tileJobs.delete(file)
    }
  })()
  tileJobs.set(file, job)
  return job
}

function underMediaRoots(file) {
  const f = normalize(file).toLowerCase()
  return mediaRoots.some((root) => {
    const r = normalize(root).toLowerCase()
    return f === r || f.startsWith(r.endsWith(sep) ? r : r + sep)
  })
}

/** 文件响应：支持 Range（<video> 拖动要用） */
function fileResponse(request, file, extraHeaders) {
  if (!file || !existsSync(file)) return new Response('Not found', { status: 404 })
  let info
  try {
    info = statSync(file)
  } catch {
    return new Response('Not found', { status: 404 })
  }
  if (!info.isFile()) return new Response('Not found', { status: 404 })
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream'
  const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', ...(extraHeaders || {}) }
  const range = request.headers.get('range')
  const m = range && /bytes=(\d*)-(\d*)/.exec(range)
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : Math.max(0, info.size - Number(m[2]))
    let end = m[1] && m[2] ? Number(m[2]) : info.size - 1
    end = Math.min(end, info.size - 1)
    if (start > end || start >= info.size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${info.size}` } })
    headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`
    headers['Content-Length'] = String(end - start + 1)
    return new Response(Readable.toWeb(createReadStream(file, { start, end })), { status: 206, headers })
  }
  headers['Content-Length'] = String(info.size)
  return new Response(Readable.toWeb(createReadStream(file)), { status: 200, headers })
}

const JS_HEADERS = { 'Content-Type': 'text/javascript; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' }

function scriptResponse(file) {
  if (!file || !existsSync(file)) return new Response('Not found', { status: 404 })
  let buf
  try {
    buf = readFileSync(file)
  } catch {
    return new Response('Not found', { status: 404 })
  }
  return new Response(buf, { status: 200, headers: JS_HEADERS })
}

// ── 组装场景页面 ─────────────────────────────────────────────────────

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

function fontFaceCss() {
  return fonts
    .map((f, i) => `@font-face{font-family:"${String(f.family).replace(/"/g, '')}";src:url(kb-mg://font/${i}${extname(f.file)});font-weight:${Number(f.weight) || 400};font-display:block}`)
    .join('\n')
}

/**
 * 作者写的 HTML（完整文档或片段都行）+ 运行时 + 配置 + 基础样式 + 字体 + three 的 import map。
 * 运行时必须是页面里第一个脚本：它要在任何作者代码之前接管时间。
 */
function composePage(meta, html) {
  if (meta.designSize) meta = { ...meta, ...meta.designSize }
  // 内联模块脚本末尾各补一句「跑完了」：带顶层 await 的模块（await import / await fetch）在 load 事件之后才跑完，
  // 运行时的 ready() 要等它们都报到，否则第一帧开始时场景还没搭好（实测：前几秒全是空白）
  let modules = 0
  const src0 = String(html || '').replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (whole, attrs, body) => {
    if (!/\btype\s*=\s*["']?module\b/i.test(attrs) || /\bsrc\s*=/i.test(attrs)) return whole
    const i = modules++
    return `<script${attrs}>${body}\n;window.__mg&&window.__mg.moduleDone(${i});\n</script>`
  })
  const cfg = {
    width: meta.width,
    height: meta.height,
    fps: meta.fps,
    duration: meta.duration,
    seed: meta.seed,
    transparent: Boolean(meta.transparent),
    params: meta.params || {},
    modules,
    // 这台机器装了哪些地图数据包（MG.config.data），kit 据此决定能不能画中国标准地图
    data: Object.keys(dataRoots),
    // 配乐风格 → 速度（MG.music({ style }) 没写 bpm 时用）
    music: musicStyles
  }
  const importMap = {
    imports: {
      three: 'kb-mg://lib/three/build/three.module.js',
      'three/addons/': 'kb-mg://lib/three/examples/jsm/',
      'three/examples/jsm/': 'kb-mg://lib/three/examples/jsm/'
    }
  }
  const head = [
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${esc(CSP)}">`,
    `<script>window.__MG_CONFIG__=${JSON.stringify(cfg).replace(/</g, '\\u003c')}</script>`,
    '<script src="kb-mg://lib/mg/runtime.js"></script>',
    `<script type="importmap">${JSON.stringify(importMap)}</script>`,
    `<style>html,body{margin:0;padding:0;width:${meta.width}px;height:${meta.height}px;overflow:hidden;${meta.transparent ? 'background:transparent;' : ''}}\n${fontFaceCss()}</style>`
  ].join('\n')
  const src = src0
  const headOpen = /<head[^>]*>/i.exec(src)
  if (headOpen) return src.slice(0, headOpen.index + headOpen[0].length) + '\n' + head + '\n' + src.slice(headOpen.index + headOpen[0].length)
  const htmlOpen = /<html[^>]*>/i.exec(src)
  if (htmlOpen) return src.slice(0, htmlOpen.index + htmlOpen[0].length) + '\n<head>\n' + head + '\n</head>\n' + src.slice(htmlOpen.index + htmlOpen[0].length)
  return `<!doctype html>\n<html lang="zh-CN">\n<head>\n${head}\n</head>\n<body>\n${src}\n</body>\n</html>`
}

function readSceneMeta(dir) {
  const meta = JSON.parse(readFileSync(join(dir, 'scene.json'), 'utf8'))
  const width = Math.max(16, Math.round(Number(meta.width) || 1920))
  const height = Math.max(16, Math.round(Number(meta.height) || 1080))
  const design = meta.designSize
  // Treat saved metadata as untrusted. Keep template coordinates only when both
  // dimensions shrink by the same factor and the viewport is bounded.
  const designSize = design && Number.isInteger(design.width) && Number.isInteger(design.height) &&
    design.width > width && design.height > height && design.width <= 4096 && design.height <= 4096 &&
    design.width * height === design.height * width
    ? { width: design.width, height: design.height } : undefined
  return {
    id: String(meta.id),
    version: Number(meta.version),
    width, height, designSize,
    fps: Math.max(1, Math.min(120, Number(meta.fps) || 30)),
    duration: Math.max(0.1, Math.min(600, Number(meta.duration) || 5)),
    seed: Number.isFinite(Number(meta.seed)) ? Number(meta.seed) : 20260927,
    transparent: Boolean(meta.transparent),
    params: meta.params && typeof meta.params === 'object' ? meta.params : {}
  }
}

async function handleMg(request) {
  const url = new URL(request.url)
  const path = decodeURIComponent(url.pathname).replace(/^\/+/, '')
  if (url.host === 'scene') {
    const slash = path.indexOf('/')
    const id = slash >= 0 ? path.slice(0, slash) : path
    const rest = slash >= 0 ? path.slice(slash + 1) : ''
    const dir = scenes.get(id)
    if (!dir) return new Response('Unknown scene', { status: 404 })
    if (rest === '' || rest === 'index.html') {
      const meta = readSceneMeta(dir)
      const html = readFileSync(join(dir, 'index.html'), 'utf8')
      return new Response(composePage(meta, html), {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': CSP, 'Cache-Control': 'no-store' }
      })
    }
    return fileResponse(request, inside(dir, rest))
  }
  if (url.host === 'lib') {
    const slash = path.indexOf('/')
    const name = slash >= 0 ? path.slice(0, slash) : path
    const root = libs[name]
    if (!root) return new Response('Unknown library: ' + name, { status: 404 })
    const rel = slash >= 0 ? path.slice(slash + 1) : ''
    const file = inside(root, rel)
    if (name === 'mg' && rel === 'runtime.js') return scriptResponse(file)
    if (name === 'mg' && rel.startsWith('kit/') && rel.endsWith('.js')) return scriptResponse(file)
    return fileResponse(request, file)
  }
  if (url.host === 'font') {
    const i = Number.parseInt(path, 10)
    const f = fonts[i]
    return fileResponse(request, f ? f.file : null)
  }
  // 用户下载的地图数据包（中国行政区划、历史疆域…）：kb-mg://data/<包>/<包内路径>
  if (url.host === 'data') {
    const slash = path.indexOf('/')
    const name = slash >= 0 ? path.slice(0, slash) : path
    const root = dataRoots[name]
    if (!root) return new Response(`数据包「${name}」没有安装（mg_data 下载）`, { status: 404 })
    const rel = slash >= 0 ? path.slice(slash + 1) : ''
    const file = inside(root, rel)
    // 瓦片包（earth-hd）缺的瓦片：按主进程给的地址模板代下，存进包目录再返回
    if (file && !existsSync(file) && dataRemote[name]) await fetchTile(dataRemote[name], rel, file)
    return fileResponse(request, file)
  }
  return new Response('Not found', { status: 404 })
}

/** 和主程序 kb-media 同一种写法：kb-media://local/media?p=<绝对路径>（或 ?path=、或 base64url 路径段） */
function mediaPathOf(requestUrl) {
  const url = new URL(requestUrl)
  const q = url.searchParams.get('path') || url.searchParams.get('p')
  if (q) return q
  if (url.hostname === 'local' && url.pathname.length > 1) return Buffer.from(decodeURIComponent(url.pathname.slice(1)), 'base64url').toString('utf8')
  return null
}

async function handleMedia(request) {
  const raw = mediaPathOf(request.url)
  if (!raw) return new Response('Not found', { status: 404 })
  const file = normalize(raw)
  if (!underMediaRoots(file)) {
    log('warn', '场景读素材被拒（不在登记过的素材目录里）', { path: file })
    return new Response('Forbidden', { status: 403 })
  }
  return fileResponse(request, file)
}

let mgSession = null
function sceneSession() {
  if (mgSession) return mgSession
  const ses = session.fromPartition('mg-scene', { cache: false })
  ses.protocol.handle('kb-mg', (req) => handleMg(req).catch((e) => new Response(String(e && e.message), { status: 500 })))
  ses.protocol.handle('kb-media', (req) => handleMedia(req).catch((e) => new Response(String(e && e.message), { status: 500 })))
  // 场景里不许联网：场景是 AI 写的代码，唯一的数据来源只能是本地库、场景目录和登记过的素材
  ses.webRequest.onBeforeRequest((details, callback) => {
    const u = details.url
    const ok = u.startsWith('kb-mg:') || u.startsWith('kb-media:') || u.startsWith('data:') || u.startsWith('blob:') || u.startsWith('about:') || u.startsWith('devtools:')
    if (!ok) log('warn', '场景请求被拦截（场景里不许联网）', { url: u.slice(0, 200) })
    callback({ cancel: !ok })
  })
  ses.setPermissionRequestHandler((_wc, _perm, cb) => cb(false))
  ses.setPermissionCheckHandler(() => false)
  mgSession = ses
  return ses
}

// ── 场景窗口 ─────────────────────────────────────────────────────────

const withTimeout = (p, ms, what) =>
  Promise.race([p, new Promise((_, reject) => setTimeout(() => reject(new Error(`${what} 超时（${Math.round(ms / 1000)} 秒）`)), ms))])

/**
 * 打开一个场景页面：离屏窗口 + 精确尺寸 + 等资源就绪。返回 { win, dbg, meta, info }
 * opts.preview：给 AI 看的预览图。透明场景垫一层中性灰（JPEG 没有透明通道，不垫的话透明处是纯黑，
 * 深色文字、阴影全看不见）；成片渲染不垫，保留真透明。
 */
async function openScene(sceneId, opts = {}) {
  const dir = scenes.get(sceneId)
  if (!dir) throw new Error('场景没有登记：' + sceneId)
  const meta = readSceneMeta(dir)
  const viewport = meta.designSize || meta
  const win = new BrowserWindow({
    show: false,
    width: viewport.width,
    height: viewport.height,
    useContentSize: true,
    frame: false,
    transparent: meta.transparent,
    backgroundColor: meta.transparent ? '#00000000' : '#FFFFFFFF',
    paintWhenInitiallyHidden: true,
    webPreferences: {
      offscreen: true,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false,
      session: sceneSession(),
      autoplayPolicy: 'no-user-gesture-required'
    }
  })
  const wc = win.webContents
  wc.setFrameRate(240)
  wc.setAudioMuted(true)
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  const pageUrl = `kb-mg://scene/${encodeURIComponent(sceneId)}/index.html`
  wc.on('will-navigate', (event, url) => {
    if (url !== pageUrl) event.preventDefault()
  })
  const consoleLines = []
  wc.on('console-message', (event) => {
    const e = event && typeof event === 'object' && 'message' in event ? event : null
    if (!e || consoleLines.length >= 30) return
    if (String(e.message).includes('Electron Security Warning')) return
    // three.js 把 D3D 着色器编译器的精度提示（warning X4122 / X3557 这类）当 Program Info Log 打出来：着色器照常能用，不是问题
    if (/THREE\.WebGLProgram: Program Info Log/.test(String(e.message)) && !/error/i.test(String(e.message).replace(/warning X\d+/g, ''))) return
    if (e.level === 'error' || e.level === 'warning' || e.level === 2 || e.level === 3) consoleLines.push(`[${e.level}] ${String(e.message).slice(0, 300)}`)
  })
  let crashed = null
  wc.on('render-process-gone', (_e, details) => {
    crashed = details && details.reason ? details.reason : 'gone'
  })
  const dbg = wc.debugger
  // 窗口建好之后任何一步失败（加载超时、就绪超时、页面崩了）都要把它销毁，否则离屏窗口一直留在进程里
  try {
    // 尺寸模拟要在页面脚本跑之前生效：先停在空白页挂好调试器，再进场景
    await wc.loadURL('about:blank')
    dbg.attach('1.3')
    await dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
      width: viewport.width,
      height: viewport.height,
      deviceScaleFactor: 1,
      mobile: false,
      screenWidth: viewport.width,
      screenHeight: viewport.height
    })
    if (meta.transparent) await dbg.sendCommand('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } })
    await withTimeout(wc.loadURL(pageUrl), 30000, '加载场景页面')
    // 预览垫灰只能在页面里做：离屏透明窗口不认默认背景色覆盖（实测截出来仍是黑底）
    if (meta.transparent && opts.preview) await wc.insertCSS('html{background:#6e6e6e !important}')
    let info
    try {
      info = await withTimeout(wc.executeJavaScript('window.__mg ? window.__mg.ready() : Promise.reject(new Error("运行时没有加载"))', false), 90000, '等场景就绪（字体 / 图片 / 视频 / MG.delay）')
    } catch (error) {
      // 超时的时候把「卡在哪一步」和已经收集到的脚本错误一起带回去，不然只有一句超时，改不了
      let detail = ''
      try {
        const st = await withTimeout(wc.executeJavaScript('window.__mg ? { phase: window.__mg.phase, errors: window.__mg.errors.slice(0, 5), warnings: window.__mg.warnings.slice(0, 5) } : null', false), 3000, '读卡住的原因')
        if (st) detail = `；卡在：${st.phase}${st.errors.length ? `；脚本报错：${st.errors.map((e) => e.message).join(' / ')}` : ''}${st.warnings.length ? `；提醒：${st.warnings.join(' / ')}` : ''}`
      } catch { }
      if (consoleLines.length) detail += `；控制台：${consoleLines.slice(-3).join(' / ')}`
      throw new Error(`${error && error.message ? error.message : String(error)}${detail}`)
    }
    info.viewport = await wc.executeJavaScript('[innerWidth, innerHeight, devicePixelRatio]', false)
    // 加载完先读一次动画事件：全局时间线上的补间播完会被 GSAP 回收，推进之前不记下来就没了
    await wc.executeJavaScript('window.__mg && typeof window.__mg.events === "function" ? (window.__mg.events(), true) : false', false).catch(() => false)
    return { win, wc, dbg, meta, info, consoleLines, get crashed() { return crashed } }
  } catch (error) {
    closeScene({ win, dbg })
    throw error
  }
}

function closeScene(scene) {
  if (!scene) return
  try {
    if (scene.dbg.isAttached()) scene.dbg.detach()
  } catch { }
  try {
    scene.win.destroy()
  } catch { }
}

async function seekTo(scene, frame) {
  if (scene.crashed) throw new Error('场景页面崩溃了：' + scene.crashed)
  const ok = await withTimeout(scene.wc.executeJavaScript(`window.__mg.seek(${frame})`, false), 30000, `推进到第 ${frame} 帧`)
  if (ok === false) throw new Error('场景不支持往回跳（内部错误：帧号必须递增）')
}

async function capture(scene, options) {
  const params = { format: options.format || 'png', fromSurface: true, optimizeForSpeed: true, captureBeyondViewport: false }
  if (params.format !== 'png') params.quality = options.quality || 88
  const viewport = scene.meta.designSize || scene.meta
  const scale = (options.scale || 1) * scene.meta.width / viewport.width
  // CDP's fractional clip scale can rasterise text with different subpixel
  // coverage on a fresh page. Composite at the design size first and perform
  // one deterministic resample of the complete RGBA frame.
  const downsample = scale < 1
  const optionsForCapture = downsample ? { ...params, format: 'png', quality: undefined } : params
  const shot = await withTimeout(scene.dbg.sendCommand('Page.captureScreenshot', optionsForCapture), 30000, '截图')
  const bytes = Buffer.from(shot.data, 'base64')
  if (!downsample) return bytes
  const resized = nativeImage.createFromBuffer(bytes).resize({
    width: Math.max(1, Math.round(viewport.width * scale)),
    height: Math.max(1, Math.round(viewport.height * scale)), quality: 'best'
  })
  return params.format === 'jpeg' ? resized.toJPEG(params.quality) : resized.toPNG()
}

/** 当前帧的 DOM 自检（运行时 __mg.audit()：文字出框 / 太小 / 重叠、SVG NaN / 空白、坏图），读不到返回 null */
async function readAudit(scene) {
  try {
    return await withTimeout(scene.wc.executeJavaScript('window.__mg && typeof window.__mg.audit === "function" ? window.__mg.audit() : null', false), 10000, '画面自检')
  } catch {
    return null
  }
}

const hex2 = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')

/**
 * 截图的画面统计：缩到 64 像素宽（toBitmap 是 BGRA），算主色（4 位量化直方图的众数格子的平均色）和「跟主色差不多」的像素占比、
 * 平均亮度、亮度标准差、边缘占比（相邻像素明暗差 > 10 的比例：纯色 / 平滑渐变 ≈ 0），以及和上一张的平均差。
 * 用来发现整张空白（地图 / SVG / canvas 没画出来）、两个时间点一模一样（动画没跑）。
 * 透明场景的 JPEG 预览垫了 #6e6e6e：那里「空白」= 什么都没画；PNG 的全透明像素记作 transparent。
 */
function pixelStats(buf, prev) {
  let img = nativeImage.createFromBuffer(buf)
  if (img.isEmpty()) return null
  if (img.getSize().width > 64) img = img.resize({ width: 64, quality: 'good' })
  const { width: w, height: h } = img.getSize()
  const px = img.toBitmap()
  const n = w * h
  if (!n || px.length < n * 4) return null
  const TRANSPARENT = 4096
  const bins = new Uint16Array(n)
  const hist = new Uint32Array(4097)
  const lum = new Float32Array(n)
  let opaque = 0
  let sumL = 0
  let sumL2 = 0
  for (let i = 0, p = 0; i < n; i += 1, p += 4) {
    const b = px[p]
    const g = px[p + 1]
    const r = px[p + 2]
    if (px[p + 3] < 8) {
      bins[i] = TRANSPARENT
      hist[TRANSPARENT] += 1
      continue
    }
    const k = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    bins[i] = k
    hist[k] += 1
    const L = 0.2126 * r + 0.7152 * g + 0.0722 * b
    lum[i] = L
    sumL += L
    sumL2 += L * L
    opaque += 1
  }
  let best = 0
  for (let k = 1; k <= TRANSPARENT; k += 1) if (hist[k] > hist[best]) best = k
  let dominant = 'transparent'
  let coverage = hist[TRANSPARENT] / n
  if (best !== TRANSPARENT) {
    let sr = 0
    let sg = 0
    let sb = 0
    let c = 0
    for (let i = 0, p = 0; i < n; i += 1, p += 4) {
      if (bins[i] !== best) continue
      sb += px[p]
      sg += px[p + 1]
      sr += px[p + 2]
      c += 1
    }
    const mr = sr / c
    const mg = sg / c
    const mb = sb / c
    let near = 0
    for (let i = 0, p = 0; i < n; i += 1, p += 4) {
      if (bins[i] === TRANSPARENT) continue
      if (Math.abs(px[p + 2] - mr) <= 14 && Math.abs(px[p + 1] - mg) <= 14 && Math.abs(px[p] - mb) <= 14) near += 1
    }
    coverage = near / n
    dominant = '#' + hex2(mr) + hex2(mg) + hex2(mb)
  }
  const meanL = opaque ? sumL / opaque : 0
  const stdL = opaque ? Math.sqrt(Math.max(0, sumL2 / opaque - meanL * meanL)) : 0
  let edgy = 0
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x
      if ((x + 1 < w && Math.abs(lum[i + 1] - lum[i]) > 10) || (y + 1 < h && Math.abs(lum[i + w] - lum[i]) > 10)) edgy += 1
    }
  }
  const edges = edgy / n
  let diffPrev = null
  if (prev && prev.w === w && prev.h === h) {
    let sum = 0
    for (let p = 0; p < n * 4; p += 4) sum += Math.abs(px[p] - prev.px[p]) + Math.abs(px[p + 1] - prev.px[p + 1]) + Math.abs(px[p + 2] - prev.px[p + 2])
    diffPrev = Math.round((sum / (n * 3)) * 100) / 100
  }
  return {
    stat: {
      dominant,
      coverage: Math.round(coverage * 1000) / 1000,
      meanL: Math.round(meanL * 10) / 10,
      stdL: Math.round(stdL * 10) / 10,
      edges: Math.round(edges * 10000) / 10000,
      diffPrev,
      blank: coverage >= 0.985,
      nearBlank: coverage >= 0.95,
      flat: stdL < 4
    },
    bitmap: { px, w, h }
  }
}

/** 跑一帧后的诊断（错误清单增量） */
async function runtimeErrors(scene) {
  try {
    return await scene.wc.executeJavaScript('window.__mg ? { errors: window.__mg.errors.slice(), warnings: window.__mg.warnings.slice() } : null', false)
  } catch {
    return null
  }
}

// ── 任务 ────────────────────────────────────────────────────────────

class Cancelled extends Error {
  constructor() {
    super('已停止')
    this.cancelled = true
  }
}

/** 按任务里带来的配置更新路由表 */
function applySetup(job) {
  if (job.sceneId && job.sceneDir) scenes.set(String(job.sceneId), String(job.sceneDir))
  if (job.libs && typeof job.libs === 'object') libs = job.libs
  if (Array.isArray(job.mediaRoots)) mediaRoots = job.mediaRoots.map(String)
  if (job.dataRoots && typeof job.dataRoots === 'object') dataRoots = job.dataRoots
  if (job.dataRemote && typeof job.dataRemote === 'object') dataRemote = job.dataRemote
  if (Array.isArray(job.fonts)) fonts = job.fonts.filter((f) => f && f.file && f.family)
  if (Array.isArray(job.musicStyles)) {
    musicStyles = job.musicStyles
      .filter((s) => s && typeof s.id === 'string' && Number(s.bpm) > 0)
      .map((s) => ({ id: s.id, aliases: Array.isArray(s.aliases) ? s.aliases.map(String) : [], bpm: Number(s.bpm) }))
  }
}

/** 场景声明的声音（MG.sfx / MG.music），读不到返回 null */
async function readSound(scene) {
  try {
    return await scene.wc.executeJavaScript('window.__mg && typeof window.__mg.sound === "function" ? window.__mg.sound() : null', false)
  } catch {
    return null
  }
}

/** 场景里的动画事件（GSAP 补间 / CSS 动画，加载时和推进过程里累积下来的），读不到返回 null */
async function readEvents(scene) {
  try {
    return await scene.wc.executeJavaScript('window.__mg && typeof window.__mg.events === "function" ? window.__mg.events() : null', false)
  } catch {
    return null
  }
}

/**
 * 抽帧：按时间点（秒）截若干张。times 为空 = 只加载 + 推到第 0 帧，用来查报错。
 * 带 autoTimes 且场景自己挑了时间点时按场景的来（每张图带着自己的 t）。
 * 返回的图片顺序和请求顺序一致。
 */
async function framesJob(job, ctl) {
  // PNG 抽帧保留真透明（给程序用），JPEG 预览垫灰（给人 / AI 看）
  const scene = await openScene(String(job.sceneId), { preview: job.format !== 'png' })
  ctl.scenes.push(scene)
  try {
    const { meta } = scene
    const total = Math.max(1, Math.round(meta.duration * meta.fps))
    // autoTimes：场景自己挑了抽帧点（window.__mgExtra.sampleTimes，例如 Vox2 图文片每镜「停稳」的那一刻）就按它截，没挑才用 times
    const own =
      job.autoTimes && scene.info && scene.info.extra && Array.isArray(scene.info.extra.sampleTimes)
        ? scene.info.extra.sampleTimes.filter((t) => Number.isFinite(Number(t)) && Number(t) >= 0)
        : []
    const wanted = own.length ? own : Array.isArray(job.times) ? job.times : []
    // 最多 24 张：Vox2 图文片每镜抽 3 张（进场 / 运动中 / 停稳）、最多 8 镜
    const req = wanted.slice(0, 24).map((t, i) => ({
      i,
      t: Number(t) || 0,
      frame: Math.max(0, Math.min(total - 1, Math.round((Number(t) || 0) * meta.fps)))
    }))
    const order = [...req].sort((a, b) => a.frame - b.frame)
    const maxSide = Math.max(64, Math.min(4096, Number(job.maxSide) || 640))
    const scale = Math.min(1, maxSide / Math.max(meta.width, meta.height))
    const images = new Array(req.length)
    // 每张图的画面统计 + 那一帧的 DOM 自检（和 images 同顺序）；diffPrev 比的是时间上的前一张
    const stats = new Array(req.length).fill(null)
    const audits = new Array(req.length).fill(null)
    let prevBitmap = null
    await seekTo(scene, 0)
    for (const r of order) {
      if (ctl.cancelled) throw new Cancelled()
      await seekTo(scene, r.frame)
      const audit = await readAudit(scene)
      const buf = await capture(scene, { format: job.format === 'png' ? 'png' : 'jpeg', quality: 86, scale })
      images[r.i] = { t: r.t, frame: r.frame, mime: job.format === 'png' ? 'image/png' : 'image/jpeg', data: buf.toString('base64') }
      let st = null
      try {
        st = pixelStats(buf, prevBitmap)
      } catch (e) {
        log('warn', '画面统计失败', { message: String((e && e.message) || e) })
      }
      if (st) {
        prevBitmap = st.bitmap
        stats[r.i] = { t: r.t, ...st.stat }
      }
      audits[r.i] = {
        t: r.t,
        texts: audit ? Number(audit.texts) || 0 : 0,
        findings: audit && Array.isArray(audit.findings) ? audit.findings : [],
        ok: audit && Array.isArray(audit.ok) ? audit.ok : [],
        ms: audit ? audit.ms : undefined
      }
    }
    const diag = await runtimeErrors(scene)
    const sound = await readSound(scene)
    const events = await readEvents(scene)
    return { ok: true, info: scene.info, errors: diag ? diag.errors : scene.info.errors, warnings: diag ? diag.warnings : [], console: scene.consoleLines, images, totalFrames: total, sound, events, stats, audits }
  } finally {
    closeScene(scene)
    ctl.scenes = ctl.scenes.filter((s) => s !== scene)
  }
}

function runFfmpegPipe(ffmpegPath, args, ctl) {
  const child = spawn(ffmpegPath, args, { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
  ctl.children.push(child)
  let stderr = ''
  child.stderr.on('data', (d) => {
    stderr = (stderr + d.toString()).slice(-4000)
  })
  const closed = new Promise((resolveClose) => {
    child.on('close', (code) => resolveClose({ code, stderr }))
    child.on('error', (e) => resolveClose({ code: -1, stderr: stderr + '\n' + String(e && e.message) }))
  })
  let broken = null
  child.stdin.on('error', (e) => {
    broken = e
  })
  return {
    async write(buf) {
      if (broken) throw new Error('ffmpeg 已退出：' + stderr.split('\n').filter(Boolean).slice(-2).join(' | '))
      if (!child.stdin.write(buf)) {
        await new Promise((r) => {
          const done = () => {
            child.stdin.off('drain', done)
            child.off('close', done)
            r()
          }
          child.stdin.once('drain', done)
          child.once('close', done)
        })
      }
    },
    async finish() {
      try {
        child.stdin.end()
      } catch { }
      const r = await closed
      ctl.children = ctl.children.filter((c) => c !== child)
      if (ctl.cancelled) throw new Cancelled()
      if (r.code !== 0) throw new Error('ffmpeg 编码失败（退出码 ' + r.code + '）：' + r.stderr.split('\n').filter(Boolean).slice(-3).join(' | '))
    }
  }
}

async function renderChunk(job, ctl, chunk, output, onFrame) {
  const scene = await openScene(String(job.sceneId))
  ctl.scenes.push(scene)
  const enc = job.encoder
  /**
   * 不透明场景用 JPEG 截帧（质量 95）：1080p 一帧 PNG 要在页面里压缩、转 base64、再让 ffmpeg 解 PNG，
   * 是整段渲染里最慢的一环；JPEG 编解码快得多，数据量也只有几分之一。之后还要编成 H.264（cq 19），
   * 95 的 JPEG 这一步的损失在成片里看不出来。透明场景必须保 alpha，照旧 PNG。
   */
  const jpeg = job.captureFormat === 'jpeg' && !scene.meta.transparent
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(scene.meta.fps), '-c:v', jpeg ? 'mjpeg' : 'png', '-i', '-',
    '-c:v', enc.codec, ...(enc.args || []), '-pix_fmt', enc.pixFmt || 'yuv420p', '-r', String(scene.meta.fps), '-an', output
  ]
  const ff = runFfmpegPipe(job.ffmpeg, args, ctl)
  try {
    await seekTo(scene, 0)
    for (let f = chunk.start; f < chunk.end; f += 1) {
      if (ctl.cancelled) throw new Cancelled()
      await seekTo(scene, f)
      const png = await capture(scene, jpeg ? { format: 'jpeg', quality: Number(job.captureQuality) || 95 } : { format: 'png' })
      await ff.write(png)
      onFrame()
    }
    await ff.finish()
    const diag = await runtimeErrors(scene)
    // 每一段都是从第 0 帧推过来的：最后一段的页面走过了整个场景，它记下的声音和动画事件是全的
    const last = chunk.end >= Math.round(scene.meta.duration * scene.meta.fps)
    const sound = last ? await readSound(scene) : null
    const events = last ? await readEvents(scene) : null
    return { info: scene.info, errors: diag ? diag.errors : [], warnings: diag ? diag.warnings : [], sound, events }
  } catch (e) {
    try {
      ff.finish().catch(() => { })
    } catch { }
    throw e
  } finally {
    closeScene(scene)
    ctl.scenes = ctl.scenes.filter((s) => s !== scene)
  }
}

async function concatSegments(ffmpegPath, parts, output, ctl) {
  const list = output + '.concat.txt'
  writeFileSync(list, parts.map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'), 'utf8')
  const ff = runFfmpegPipe(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', output], ctl)
  try {
    await ff.finish()
  } finally {
    try {
      rmSync(list, { force: true })
    } catch { }
  }
}

/** 整段渲染：分 1–3 段并行截图，各自编码，最后无损拼接 */
async function renderJob(job, ctl) {
  const dir = scenes.get(String(job.sceneId))
  const meta = readSceneMeta(dir)
  const total = Math.max(1, Math.round(meta.duration * meta.fps))
  const output = String(job.output)
  mkdirSync(dirname(output), { recursive: true })
  const workers = Math.max(1, Math.min(3, Math.round(Number(job.workers) || 1), Math.floor(total / 45) || 1))
  const per = Math.ceil(total / workers)
  const chunks = []
  for (let k = 0; k < workers; k += 1) {
    const start = k * per
    const end = Math.min(total, start + per)
    if (end > start) chunks.push({ start, end })
  }
  const ext = extname(output) || '.mp4'
  const parts = chunks.length === 1 ? [output] : chunks.map((_, k) => output.slice(0, output.length - ext.length) + `.part${k}${ext}`)
  let done = 0
  let lastSent = 0
  const t0 = Date.now()
  const onFrame = () => {
    done += 1
    const now = Date.now()
    if (now - lastSent > 400 || done === total) {
      lastSent = now
      send({ type: 'progress', id: job.id, done, total, ms: now - t0 })
    }
  }
  try {
    const results = await Promise.all(chunks.map((c, k) => renderChunk(job, ctl, c, parts[k], onFrame)))
    if (parts.length > 1) await concatSegments(job.ffmpeg, parts, output, ctl)
    const errors = results.flatMap((r) => r.errors || [])
    const sound = results.map((r) => r.sound).filter(Boolean).pop() || null
    const events = results.map((r) => r.events).filter(Boolean).pop() || null
    return { ok: true, output, frames: total, fps: meta.fps, width: meta.width, height: meta.height, duration: total / meta.fps, ms: Date.now() - t0, workers: chunks.length, info: results[0] && results[0].info, errors: errors.slice(0, 20), warnings: results.flatMap((r) => r.warnings || []).slice(0, 10), sound, events }
  } catch (e) {
    try {
      if (existsSync(output)) rmSync(output, { force: true })
    } catch { }
    throw e
  } finally {
    if (parts.length > 1) {
      for (const p of parts) {
        try {
          if (existsSync(p)) rmSync(p, { force: true })
        } catch { }
      }
    }
  }
}

// A live scene belongs to one timeline instance. Inspectors never share their
// animation clock with edits, static exports, or another copy of the clip.
const objectPools = new Map()
function closeObjects(key) {
  const pool = objectPools.get(key)
  if (!pool) return
  objectPools.delete(key)
  clearTimeout(pool.timer)
  pool.closed = true
  for (const page of pool.pages.values()) closeScene(page)
  pool.pages.clear()
}
async function openObjectPage(job, ctl) {
  const page = await openScene(job.sceneId)
  ctl.scenes.push(page)
  if (ctl.cancelled) throw new Cancelled()
  if (page.meta.version !== job.version) throw Error('MG 场景版本已更改')
  await withTimeout(page.wc.executeJavaScript(
    'import("kb-mg://lib/mg/sceneObjects.js").then(m=>m.install())', false
  ), 15000, '加载场景对象')
  page.at = -1
  return page
}
async function inspectObjects(job, ctl) {
  const page = await openObjectPage(job, ctl)
  const n = Math.max(1, Math.round(page.meta.duration * page.meta.fps))
  const steps = Math.min(n, 36, Math.max(8, Math.ceil(page.meta.duration * 2)))
  const frames = new Set([0, n - 1])
  for (let i = 0; i < steps; i++) frames.add(Math.floor((i + .5) * n / steps))
  // Keep the map in the page. A WebGL model with many children can have a long list.
  for (const frame of [...frames].sort((a,b)=>a-b)) {
    if (ctl.cancelled) throw new Cancelled()
    await page.wc.executeJavaScript('window.__mgObjects.before(null)', false)
    await seekTo(page, frame)
    await page.wc.executeJavaScript('window.__mgObjects.after()', false)
  }
  const result = await page.wc.executeJavaScript('window.__mgObjects.list()', false)
  if (!Array.isArray(result?.nodes) || result.nodes.length > 20000) throw Error('场景对象表不合法')
  return {ok:true, nodes:result.nodes, truncated:!!result.truncated}
}
async function objectFrames(job, ctl) {
  if (job.action === 'inspect') return inspectObjects(job, ctl)
  const state = JSON.parse(job.state)
  if (!state || !Array.isArray(state.keys) || !Array.isArray(state.items) ||
    state.keys.length > 20000 || state.items.length > 40000) throw Error('场景对象数据不完整')
  const token = job.sceneId + ':' + job.session
  let pool = objectPools.get(token)
  if (pool && pool.version !== job.version) { closeObjects(token); pool = null }
  if (!pool) {
    pool = {version:job.version, pages:new Map(), chain:Promise.resolve(), busy:0}
    objectPools.set(token,pool)
  }
  pool.busy++
  clearTimeout(pool.timer)
  const task = async () => {
    if (ctl.cancelled || pool.closed) throw new Cancelled()
    const meta = readSceneMeta(scenes.get(job.sceneId))
    if (meta.version !== job.version) throw Error('MG 场景版本已更改')
    const frameOf = t => Math.max(0, Math.min(Math.round(meta.duration * meta.fps) - 1, Math.round(t * meta.fps)))
    const frame = frameOf(job.seconds)
    const clocks = new Map([[frame, []]])
    for (const entry of state.items) {
      if (!entry || typeof entry.key !== 'string' || !Number.isFinite(entry.time)) throw Error('对象时钟无效')
      const at = frameOf(entry.time)
      if (!clocks.has(at)) clocks.set(at,[])
      clocks.get(at).push(entry)
    }
    const images = []
    const used = new Set()
    for (const [at,items] of clocks) {
      if (ctl.cancelled || pool.closed) throw new Cancelled()
      const slot = at - frame
      let page = pool.pages.get(slot)
      if (page && (page.at >= at || page.win.isDestroyed() || page.crashed)) {
        closeScene(page)
        pool.pages.delete(slot)
        page = null
      }
      if (!page) {
        page = await openObjectPage(job, ctl)
        if (pool.closed || ctl.cancelled) throw new Cancelled()
        pool.pages.set(slot,page)
      } else ctl.scenes.push(page)
      used.add(slot)
      const controls = JSON.stringify({keys:state.keys,items,reordered:!!state.reordered,isolated:slot!==0})
      await withTimeout(page.wc.executeJavaScript('window.__mgObjects.before(' + controls + ')',false),10000,'准备场景对象')
      await seekTo(page,at)
      page.at=at
      await withTimeout(page.wc.executeJavaScript('window.__mgObjects.after()',false),10000,'应用对象属性')
      if (slot !== 0) {
        await page.dbg.sendCommand('Emulation.setDefaultBackgroundColorOverride',{color:{r:0,g:0,b:0,a:0}})
      }
      const scale=Math.min(1, job.maxSide/Math.max(meta.width,meta.height))
      const png=await capture(page,{format:'png',scale})
      images.push(png.toString('base64'))
      // At most four active clocks cached per project. Additional clocks are
      // rendered once and released, never discarded from the composition.
      if (used.size>4) { closeScene(page); pool.pages.delete(slot) }
      ctl.scenes.splice(ctl.scenes.indexOf(page),1)
    }
    for (const [key,page] of pool.pages) if (!used.has(key)) {
      closeScene(page)
      pool.pages.delete(key)
    }
    return {ok:true,images}
  }
  const result=pool.chain.then(task)
  pool.chain=result.then(()=>{},()=>{})
  try { return await result }
  catch (err) { if(objectPools.get(token)===pool) closeObjects(token); throw err }
  finally {
    if (--pool.busy===0 && !pool.closed) {
      pool.timer=setTimeout(()=>closeObjects(token),30000)
      const idle=[...objectPools].filter(([,p])=>!p.busy)
      while(idle.length>3)closeObjects(idle.shift()[0])
    }
  }
}

// ── 调度 ────────────────────────────────────────────────────────────

const running = new Map()

async function runJob(job) {
  const ctl = { cancelled: false, scenes: [], children: [] }
  running.set(job.id, ctl)
  try {
    applySetup(job)
    const result = job.type === 'objects' ? await objectFrames(job, ctl) : job.type === 'render' ? await renderJob(job, ctl) : await framesJob(job, ctl)
    send({ type: 'result', id: job.id, ...result })
  } catch (e) {
    send({ type: 'result', id: job.id, ok: false, cancelled: Boolean(e && e.cancelled), message: String((e && e.message) || e).slice(0, 1200) })
  } finally {
    for (const s of ctl.scenes) closeScene(s)
    for (const c of ctl.children) {
      try {
        c.kill()
      } catch { }
    }
    running.delete(job.id)
  }
}

function cancelJob(id) {
  const ctl = running.get(id)
  if (!ctl) return
  ctl.cancelled = true
  for (const c of ctl.children) {
    try {
      c.kill()
    } catch { }
  }
  for (const s of ctl.scenes) closeScene(s)
}

function onJob(job) {
  if (!job || typeof job !== 'object') return
  if (job.type === 'quit') {
    app.exit(0)
    return
  }
  if (job.type === 'cancel') {
    cancelJob(job.id)
    return
  }
  if (job.type === 'releaseObjects') {
    closeObjects(job.sceneId + ':' + job.session)
    return
  }
  if (job.type === 'frames' || job.type === 'render' || job.type === 'objects') void runJob(job)
}

app.whenReady().then(() => {
  sceneSession()
  if (typeof process.send !== 'function') {
    process.stderr.write('mg worker 必须由主程序用 IPC 通道启动（stdio 里带 "ipc"）\n')
    app.exit(2)
    return
  }
  process.on('message', onJob)
  // 主进程没了（IPC 断开）就跟着退出，不留孤儿进程
  process.on('disconnect', () => app.exit(0))
  send({ type: 'ready', electron: process.versions.electron, chrome: process.versions.chrome })
})
