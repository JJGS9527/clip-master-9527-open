import { createReadStream, existsSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { Readable } from 'node:stream'
import { protocol } from 'electron'
import { resolveMovPlayback } from './movPlayback'
import {
  mainCount,
  mainError,
  mainLog,
  mainLogThrottled,
  registerDiagnosticsSection
} from './fileLog'
import { isMediaReadable, mediaReadableRoots } from './paths'

const MIME: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  // 字体：随包字体（resources/mg/styles/_shared/fonts）、下载的字体都经 kb-media 给 FontFace 读
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.ttc': 'font/collection',
  '.srt': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.ass': 'text/plain; charset=utf-8',
  '.ssa': 'text/plain; charset=utf-8',
  // 智能抠像的逐帧遮罩（rotoCodec 格式），引擎 fetch 进来自己解
  '.kbroto': 'application/octet-stream',
  // 美颜 / 人脸变形的逐帧五官点（faceMeshCodec 格式），同上
  '.kbface': 'application/octet-stream',
  // 3D合成的模型文件（glTF 和它旁边的 .bin、贴图，FBX、OBJ / MTL），three.js 的加载器 fetch 进来自己解
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.fbx': 'application/octet-stream',
  '.obj': 'text/plain; charset=utf-8',
  '.mtl': 'text/plain; charset=utf-8',
  '.ktx2': 'image/ktx2',
  '.avif': 'image/avif',
  '.hdr': 'image/vnd.radiance'
}

/**
 * 协议层的运行统计。预览「黑屏 / 没声音 / 拖不动」十有八九是这里 404 或流被掐了，
 * 但原来这个 handler 一条日志都没有 —— 渲染进程只知道 video 元素报了个 error。
 */
const stats = {
  requests: 0,
  ok: 0,
  partial: 0,
  head: 0,
  options: 0,
  notFound: 0,
  notFile: 0,
  badUrl: 0,
  /** 被白名单挡住的请求数。>0 且用户在抱怨黑屏时，第一件事就是看下面的「被拒绝的路径」 */
  denied: 0,
  empty: 0,
  aborted: 0,
  streamErrors: 0,
  statErrors: 0,
  unknownMime: 0,
  bytesServed: 0
}
/** 最近取不到的文件，按次数排序 —— 「哪个素材丢了」一眼可见。 */
const missing = new Map<string, { count: number; lastAt: number }>()
/** 最近被白名单挡住的路径。正常素材出现在这里就是登记漏了，属于 bug。 */
const denied = new Map<string, { count: number; lastAt: number }>()

function noteDenied(path: string): void {
  const found = denied.get(path)
  if (found) {
    found.count += 1
    found.lastAt = Date.now()
    return
  }
  denied.set(path, { count: 1, lastAt: Date.now() })
  if (denied.size > 40) {
    const oldest = denied.keys().next().value
    if (oldest !== undefined) denied.delete(oldest)
  }
}

function noteMissing(path: string): void {
  const found = missing.get(path)
  if (found) {
    found.count += 1
    found.lastAt = Date.now()
    return
  }
  missing.set(path, { count: 1, lastAt: Date.now() })
  if (missing.size > 60) {
    const oldest = missing.keys().next().value
    if (oldest !== undefined) missing.delete(oldest)
  }
}

function filePathFromRequest(requestUrl: string): string | null {
  try {
    const url = new URL(requestUrl)
    const fromQuery = url.searchParams.get('path') ?? url.searchParams.get('p')
    if (fromQuery) return fromQuery
    if (url.hostname === 'local' && url.pathname.length > 1) {
      return Buffer.from(decodeURIComponent(url.pathname.slice(1)), 'base64url').toString('utf8')
    }
  } catch (error) {
    // URL 解析失败说明渲染进程拼错了地址，属于代码问题，必须报出来
    mainError('media:protocol', '请求 URL 无法解析', error, {
      url: requestUrl.slice(0, 300)
    })
    return null
  }
  return null
}

function headers(extra: Record<string, string> = {}): Headers {
  return new Headers({
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Expose-Headers': 'Accept-Ranges, Content-Range, Content-Length, Content-Type',
    'Accept-Ranges': 'bytes',
    ...extra
  })
}

/**
 * 这个错误是不是「请求被取消」，而不是真的读盘失败。
 *
 * `Readable.toWeb()` 的适配层在 web 流被 cancel 时，会用一个 AbortError 去
 * destroy 底层的 fs 流，于是 `stream.on('error')` 照样会触发。播放器每次 seek
 * 都会取消上一条范围请求，所以这条路径在拖动时**每秒都会走好几次**——
 * 把它记成 error 会让日志里满屏假警报，真正的读盘失败反而被埋掉。
 */
function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const record = error as { name?: unknown; code?: unknown; message?: unknown }
  if (record.name === 'AbortError') return true
  const code = typeof record.code === 'string' ? record.code : ''
  if (code === 'ABORT_ERR' || code === 'ERR_STREAM_PREMATURE_CLOSE' || code === 'ECANCELED') return true
  return typeof record.message === 'string' && record.message.includes('operation was aborted')
}

function asWebStream(
  stream: ReturnType<typeof createReadStream>,
  filePath: string,
  signal?: AbortSignal | null
): ReadableStream<Uint8Array> {
  // 自己发起的取消与真正的读盘失败必须分开：前者是 seek 的正常代价，
  // 后者（磁盘掉了 / 文件被占用 / 权限变了）会让预览突然黑掉，是要报出来的那一类。
  let aborting = false
  const noteAbort = (source: string): void => {
    if (aborting) return
    aborting = true
    stats.aborted += 1
    mainCount('media.protocol.aborted')
    mainLogThrottled(
      `media-abort:${filePath}`,
      4000,
      'media:protocol',
      'debug',
      '请求被取消（拖动 / 切换素材 / 播放器改取范围时都正常）',
      { file: basename(filePath), 来源: source }
    )
  }
  signal?.addEventListener(
    'abort',
    () => {
      noteAbort('AbortSignal')
      stream.destroy()
    },
    { once: true }
  )
  stream.on('error', (error) => {
    // 取消引起的 error 走 debug；没有 AbortSignal 的环境下只能靠错误本身判断
    if (aborting || isAbortError(error)) {
      noteAbort('流被取消时销毁')
      return
    }
    // 读盘中途失败 → 预览会突然黑掉，这是真正需要看见的一类
    stats.streamErrors += 1
    mainCount('media.protocol.streamError')
    mainError('media:protocol', '读取媒体流失败，预览会中断', error, {
      file: filePath,
      说明: '这一条不是 seek 取消（那类已降级为 debug），是真的读不下去了：磁盘掉线 / 文件被占用 / 权限变化'
    })
  })
  return Readable.toWeb(stream) as ReadableStream<Uint8Array>
}

export function registerMediaProtocol(): void {
  mainLog('media:protocol', 'info', '注册 kb-media 协议')
  protocol.handle('kb-media', async (request) => {
    stats.requests += 1
    if (request.method === 'OPTIONS') {
      stats.options += 1
      return new Response(null, { status: 204, headers: headers() })
    }
    let filePath = filePathFromRequest(request.url)
    if (!filePath) {
      stats.badUrl += 1
      mainCount('media.protocol.badUrl')
      mainError('media:protocol', 'URL 里取不出文件路径，返回 404', undefined, {
        url: request.url.slice(0, 300)
      })
      return new Response('Not found', { status: 404, headers: headers() })
    }
    /**
     * 范围检查必须在 existsSync 之前。
     *
     * 否则「文件存在但不该读」和「文件不存在」会走同一条 404，日志里分不开；
     * 更要紧的是响应时间会泄露「这个路径存在不存在」，那本身就是信息。
     */
    if (!isMediaReadable(filePath)) {
      stats.denied += 1
      noteDenied(filePath)
      mainCount('media.protocol.denied')
      mainLogThrottled(
        `media-deny:${filePath}`,
        3000,
        'media:protocol',
        'error',
        '路径不在允许读取的范围内，已拒绝',
        {
          path: filePath,
          说明:
            'kb-media 只允许读「程序自己的产物目录」和「用户导入过素材的目录」。' +
            '如果这是一个正常素材却被拒了，说明它所在的目录没被登记 —— 那是 bug，请把这条日志一起报上来',
          允许的目录数: mediaReadableRoots().length
        }
      )
      return new Response('Forbidden', { status: 403, headers: headers() })
    }
    if (!existsSync(filePath)) {
      // 素材被移动/删除/盘没挂上 —— 预览黑屏的头号原因，必须点名到具体文件
      stats.notFound += 1
      noteMissing(filePath)
      mainCount('media.protocol.notFound')
      mainLogThrottled(
        `media-404:${filePath}`,
        3000,
        'media:protocol',
        'error',
        '媒体文件不存在，预览会黑屏/静音',
        { path: filePath, method: request.method }
      )
      return new Response('Not found', { status: 404, headers: headers() })
    }
    let info: Awaited<ReturnType<typeof stat>>
    try {
      info = await stat(filePath)
    } catch (error) {
      stats.statErrors += 1
      mainCount('media.protocol.statFailed')
      mainError('media:protocol', '读取文件属性失败（权限或占用）', error, { path: filePath })
      return new Response('Not found', { status: 404, headers: headers() })
    }
    if (!info.isFile()) {
      stats.notFile += 1
      mainError('media:protocol', '路径不是文件', undefined, { path: filePath })
      return new Response('Not found', { status: 404, headers: headers() })
    }
    if (/\.mov$/i.test(filePath)) {
      try {
        const playable = await resolveMovPlayback(filePath)
        if (playable !== filePath) {
          info = await stat(playable)
          filePath = playable
        }
      } catch (error) {
        mainError('media:protocol', 'MOV 播放文件准备失败', error, { file: basename(filePath) })
        return new Response('Media unavailable', { status: 500, headers: headers() })
      }
    }
    const ext = extname(filePath).toLowerCase()
    const mime = MIME[ext] || 'application/octet-stream'
    if (!MIME[ext]) {
      // 未知 MIME 会让 <video> 直接拒播，但表现只是「不显示」
      stats.unknownMime += 1
      mainLogThrottled(
        `media-mime:${ext}`,
        60_000,
        'media:protocol',
        'warn',
        '未知扩展名，按 octet-stream 返回，播放器可能拒播',
        { ext, path: filePath }
      )
    }
    const size = info.size
    if (size <= 0) {
      stats.empty += 1
      mainCount('media.protocol.emptyFile')
      mainLogThrottled(
        `media-empty:${filePath}`,
        5000,
        'media:protocol',
        'error',
        '文件大小为 0，返回空响应',
        { path: filePath }
      )
      return new Response(new Uint8Array(), {
        status: 200,
        headers: headers({
          'Content-Type': mime,
          'Content-Length': '0'
        })
      })
    }
    if (request.method === 'HEAD') {
      stats.head += 1
      mainLogThrottled(`media-head:${filePath}`, 5000, 'media:protocol', 'debug', 'HEAD', {
        file: basename(filePath),
        size,
        mime
      })
      return new Response(null, {
        status: 200,
        headers: headers({
          'Content-Type': mime,
          'Content-Length': String(size)
        })
      })
    }
    const range = request.headers.get('range')
    // 只处理单段 bytes。无法解析的范围（含多段请求）可忽略并返回完整文件。
    const match = range?.trim().match(/^bytes=(\d*)-(\d*)$/i)
    if (match && (match[1] || match[2])) {
      const suffix = !match[1]
      const start = suffix ? Math.max(0, size - Number(match[2])) : Number(match[1])
      const end = suffix || !match[2] ? size - 1 : Math.min(Number(match[2]), size - 1)
      if (start >= size || start > end) {
        mainCount('media.protocol.unsatisfiable')
        return new Response(null, {
          status: 416,
          headers: headers({ 'Content-Range': 'bytes */' + size, 'Content-Length': '0' })
        })
      }
      const chunk = end - start + 1
      stats.partial += 1
      stats.bytesServed += chunk
      mainLogThrottled(
        `media-range:${filePath}`,
        4000,
        'media:protocol',
        'debug',
        '分段返回 206',
        { file: basename(filePath), start, end, chunk, size, mime }
      )
      return new Response(
        asWebStream(createReadStream(filePath, { start, end }), filePath, request.signal),
        {
          status: 206,
          headers: headers({
            'Content-Type': mime,
            'Content-Length': String(chunk),
            'Content-Range': `bytes ${start}-${end}/${size}`
          })
        }
      )
    }
    stats.ok += 1
    stats.bytesServed += size
    mainLogThrottled(`media-full:${filePath}`, 4000, 'media:protocol', 'debug', '整段返回 200', {
      file: basename(filePath),
      size,
      mime
    })
    return new Response(asWebStream(createReadStream(filePath), filePath, request.signal), {
      status: 200,
      headers: headers({
        'Content-Type': mime,
        'Content-Length': String(size)
      })
    })
  })
}

registerDiagnosticsSection('媒体协议 kb-media', () => {
  const lines: string[] = []
  lines.push(
    `请求 ${stats.requests}  整段200 ${stats.ok}  分段206 ${stats.partial}  HEAD ${stats.head}  OPTIONS ${stats.options}`
  )
  lines.push(
    `404文件不存在 ${stats.notFound}  403超出范围 ${stats.denied}  URL无效 ${stats.badUrl}  非文件 ${stats.notFile}  空文件 ${stats.empty}  属性读取失败 ${stats.statErrors}`
  )
  lines.push(
    `流读取失败 ${stats.streamErrors}  被取消 ${stats.aborted}  未知MIME ${stats.unknownMime}  已发送 ${(stats.bytesServed / 1048576).toFixed(1)}MB`
  )
  // 这两个数字含义完全不同，混在一行里很容易看错，直接把结论写出来
  lines.push(
    `  └ 「被取消」是 seek 的正常代价（每次拖动都会取消上一条范围请求），数字大不代表有问题；`
  )
  lines.push(
    `    「流读取失败」才是真故障（磁盘掉线 / 文件被占用 / 权限变化），>0 就该查${stats.streamErrors > 0 ? ' ← 本次会话有' : ''}`
  )
  if (stats.partial > 0 && stats.aborted > stats.partial * 3) {
    // 取消次数远超范围请求数：说明播放器在反复重开流，通常是素材解码太慢（长 GOP / 高分辨率）
    lines.push(
      `  └ 取消次数（${stats.aborted}）远超分段请求数（${stats.partial}）：播放器在反复重开流，` +
      '一般是素材解码太慢，开启代理素材（设置 → 代理素材）能显著改善'
    )
  }
  if (missing.size) {
    lines.push('取不到的文件（预览黑屏/静音的直接原因）：')
    for (const [path, item] of [...missing.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 20)) {
      lines.push(`  ×${item.count}  ${path}`)
    }
  } else {
    lines.push('（没有取不到的文件）')
  }
  if (denied.size) {
    lines.push('')
    lines.push('被「允许读取范围」挡住的路径：')
    for (const [path, item] of [...denied.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 20)) {
      lines.push(`  ×${item.count}  ${path}`)
    }
    lines.push('  └ 正常素材出现在这里说明它所在目录没被登记，是 bug；')
    lines.push('    非素材路径出现在这里说明拦对了（防止任意文件被读走）。')
  }
  const roots = mediaReadableRoots()
  lines.push('')
  lines.push(`允许读取的目录（${roots.length} 个）：`)
  for (const root of roots.slice(0, 24)) lines.push(`  ${root}`)
  if (roots.length > 24) lines.push(`  …还有 ${roots.length - 24} 个`)
  return lines.join('\n')
})
