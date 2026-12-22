import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, join, relative, resolve } from 'node:path'
import { nativeImage, shell } from 'electron'
import {
  MCP_APP_MIME,
  MCP_EXPORT_SCHEME,
  MCP_POSTER_SCHEME,
  MCP_UI_EXPORT_URI,
  MCP_UI_STYLES_URI,
  type McpCallToolResult,
  type McpResourceInfo
} from '../../shared/mcp'
import { exportDirInfo, openExportDir } from '../exportDir'
import { extractJpegFrame, runFfprobeJson } from '../ffmpeg'
import { mainLog } from '../fileLog'
import { listSkillPreviews } from '../skillPreview'
import type { McpInternalResult } from './mcpProtocol'
import { EXPORT_VIEW_HTML, STYLES_VIEW_HTML } from './mcpAppsViews'

/**
 * MCP Apps（工具结果里的交互卡片，规范 io.modelcontextprotocol/ui，2026-01-26 版）。
 *
 * 豆包电脑版、Claude、ChatGPT、VS Code 这类宿主看到工具上的 `_meta.ui.resourceUri`，就用 resources/read
 * 取这里的 HTML（mimeType text/html;profile=mcp-app），放进沙箱 iframe，把这次工具调用的结果推给它。
 * 不认这套的客户端照旧只看文字结果，什么都不变。
 *
 * - ui://kb-clip-open/styles：list_styles 的结果画成风格卡片（封面图 + 名字 + 说明），点一张就往对话里发「用这个风格剪」；
 *   不传 skill 时列技能，点进去在卡片里接着列这个技能的风格（宿主支持卡片调工具时）。
 * - ui://kb-clip-open/export：export_video 的结果画成成片卡片（缩略帧、时长、分辨率、大小、响度），带「打开所在文件夹」。
 * - 图不塞进工具结果（那样会进模型上下文、白花 token）：卡片自己用 resources/read 取
 *   kb-poster://<技能>[/<风格>]（封面缩到 320 宽）、kb-export://frames?path=<成片>（6 张 320 宽的缩略帧 + 时长分辨率）。
 *   宿主不给卡片读资源时只显示文字。
 */

export function mcpAppResources(): McpResourceInfo[] {
  return [
    {
      uri: MCP_UI_STYLES_URI,
      name: 'styles-view',
      title: '剪辑风格卡片',
      description: 'list_styles 的结果画成可点选的风格卡片（MCP Apps 视图）',
      mimeType: MCP_APP_MIME
    },
    {
      uri: MCP_UI_EXPORT_URI,
      name: 'export-view',
      title: '成片卡片',
      description: 'export_video 的结果画成成片卡片：缩略帧、时长、响度、打开所在文件夹（MCP Apps 视图）',
      mimeType: MCP_APP_MIME
    }
  ]
}

function textResult(data: Record<string, unknown>, isError = false): McpCallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(data) }], ...(isError ? { isError: true } : {}) }
}

// ── 风格封面 ───────────────────────────────────────────────────────────────

const POSTER_RE = new RegExp(`^${MCP_POSTER_SCHEME}://([a-z0-9][a-z0-9-]{1,63})(?:/([a-z0-9]+(?:-[a-z0-9]+)*))?$`)
const posterCache = new Map<string, string>()

/** 技能 / 风格的封面图（技能预览目录里的 .jpg）缩成小图，base64。找不到返回 null */
function posterBase64(slug: string, styleId: string | undefined): string | null {
  const key = `${slug}/${styleId ?? ''}`
  const hit = posterCache.get(key)
  if (hit) return hit
  const item = listSkillPreviews().items.find((entry) => entry.slug === slug)
  const file = styleId ? item?.styles.find((style) => style.id === styleId)?.poster : item?.poster ?? item?.styles.find((style) => style.poster)?.poster
  if (!file) return null
  let data: Buffer
  try {
    data = readFileSync(file)
  } catch {
    return null
  }
  let out = data.toString('base64')
  try {
    const image = nativeImage.createFromBuffer(data)
    if (!image.isEmpty()) {
      const { width } = image.getSize()
      out = (width > 320 ? image.resize({ width: 320, quality: 'good' }) : image).toJPEG(76).toString('base64')
    }
  } catch {
    // 缩不了就用原图（技能预览的封面本来就只有 480 宽）
  }
  if (posterCache.size > 400) posterCache.clear()
  posterCache.set(key, out)
  return out
}

// ── 成片：记下导出的文件、缩略帧、打开所在文件夹 ─────────────────────────────

const VIDEO_EXT = /\.(mp4|mov|webm|mkv|m4v)$/i
/** 这次运行里经 MCP 导出的成片（卡片要缩略帧、打开所在文件夹只认它们和导出目录里的视频） */
const exported = new Set<string>()
const keyOf = (path: string): string => resolve(path).toLowerCase()

/** export_video（直接调或经 call_tool）返回后，从结果里记下成片路径（中途取消时已写完的那几条也记） */
export function rememberExports(result: McpCallToolResult): void {
  const first = result.content.find((block) => block.type === 'text')
  if (!first || first.type !== 'text') return
  let data: { outputs?: unknown; outputPath?: unknown }
  try {
    data = JSON.parse(first.text) as typeof data
  } catch {
    return
  }
  const list = Array.isArray(data.outputs) ? data.outputs : typeof data.outputPath === 'string' ? [data.outputPath] : []
  for (const item of list) {
    if (typeof item === 'string' && isAbsolute(item) && VIDEO_EXT.test(item) && existsSync(item)) exported.add(keyOf(item))
  }
  while (exported.size > 300) exported.delete(exported.values().next().value as string)
}

function isUnder(path: string, dir: string): boolean {
  const rel = relative(dir, path)
  return Boolean(rel) && !rel.startsWith('..') && !isAbsolute(rel)
}

/** 这个文件能不能给卡片看、能不能在文件夹里打开：这次经 MCP 导出的，或者就在导出目录里的视频 */
function allowedExport(path: string): boolean {
  if (!path || !isAbsolute(path) || !VIDEO_EXT.test(path) || !existsSync(path)) return false
  if (exported.has(keyOf(path))) return true
  try {
    return isUnder(resolve(path), resolve(exportDirInfo().dir))
  } catch {
    return false
  }
}

/** open_in_folder：主进程直接开资源管理器（不经界面，界面在忙也能开） */
export async function openInFolder(args: Record<string, unknown>): Promise<McpCallToolResult> {
  const path = typeof args.path === 'string' ? args.path.trim() : ''
  if (!path) {
    const opened = await openExportDir()
    if (!opened.ok) return textResult({ ok: false, message: `打不开导出目录（${opened.dir}）：${opened.message}` }, true)
    mainLog('mcp', 'info', '外部 Agent 打开导出目录', { dir: opened.dir })
    return textResult({ ok: true, message: `已在资源管理器里打开导出目录：${opened.dir}` })
  }
  if (!allowedExport(path)) {
    return textResult({ ok: false, message: '只能打开这次导出的成片或导出目录里的视频：path 用 export_video 返回的 outputs 里的路径；不传 path 打开导出目录' }, true)
  }
  shell.showItemInFolder(path)
  mainLog('mcp', 'info', '外部 Agent 在资源管理器里打开成片', { path })
  return textResult({ ok: true, message: `已在资源管理器里打开并选中：${path}` })
}

const FRAMES_PREFIX = `${MCP_EXPORT_SCHEME}://frames?path=`
const FRAME_COUNT = 6
const FRAME_WIDTH = 320

type Frames = { stamp: string; info: Record<string, unknown>; blobs: string[] }
const framesCache = new Map<string, Frames>()
/** 同一条成片同时来了两次读（卡片重画）：共用一次抽帧 */
const framesRunning = new Map<string, Promise<Frames>>()

/**
 * 时长 / 分辨率 + 均匀取的 6 张缩略帧（每段中间那一帧）。
 *
 * 每张单独起一次 ffmpeg、输入级 seek 过去只解一帧：和片长无关，十几分钟的成片也是一两秒。
 * 不用 extractJpegSequence：它按帧号挑帧，要把整条片子从头解到尾。
 */
async function grabFrames(path: string, stamp: string, bytes: number): Promise<Frames> {
  const probe = (await runFfprobeJson(path)) as {
    format?: { duration?: string | number }
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>
  }
  const seconds = Number(probe.format?.duration) || 0
  const video = (probe.streams ?? []).find((stream) => stream.codec_type === 'video')
  const times = video ? (seconds > 0 ? Array.from({ length: FRAME_COUNT }, (_, index) => (seconds * (index + 0.5)) / FRAME_COUNT) : [0]) : []
  const dir = mkdtempSync(join(tmpdir(), 'kb-mcp-frames-'))
  try {
    const settled = await Promise.allSettled(
      times.map(async (at, index) => {
        const out = join(dir, `f${index}.jpg`)
        await extractJpegFrame(path, at, out, FRAME_WIDTH)
        return { at, blob: readFileSync(out).toString('base64') }
      })
    )
    const got = settled.flatMap((item) => (item.status === 'fulfilled' ? [item.value] : []))
    if (got.length < times.length) mainLog('mcp', 'warn', '成片卡片有缩略帧没抽出来', { path, 要: times.length, 得: got.length })
    return {
      stamp,
      info: {
        path,
        name: basename(path),
        seconds: Number(seconds.toFixed(3)),
        width: video?.width ?? null,
        height: video?.height ?? null,
        bytes,
        frames: got.map((frame) => Number(frame.at.toFixed(2)))
      },
      blobs: got.map((frame) => frame.blob)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** kb-export://frames?path=…：第一段是时长 / 分辨率 / 大小（JSON），后面是缩略帧（image/jpeg，320 宽） */
async function exportFrames(uri: string): Promise<McpInternalResult> {
  let path = ''
  try {
    path = decodeURIComponent(uri.slice(FRAMES_PREFIX.length))
  } catch {
    path = ''
  }
  if (!allowedExport(path)) return { ok: false, message: `不是这次导出的成片：${uri}`, notFound: true }
  const key = keyOf(path)
  const stat = statSync(path)
  const stamp = `${stat.size}|${stat.mtimeMs}`
  let frames = framesCache.get(key)
  if (!frames || frames.stamp !== stamp) {
    let running = framesRunning.get(key)
    if (!running) {
      running = grabFrames(path, stamp, stat.size).finally(() => framesRunning.delete(key))
      framesRunning.set(key, running)
    }
    try {
      frames = await running
    } catch (error) {
      mainLog('mcp', 'warn', '成片卡片取不到时长和缩略帧', { path, error: error instanceof Error ? error.message : String(error) })
      return { ok: false, message: `取不到缩略帧：${error instanceof Error ? error.message : String(error)}` }
    }
    // 一张都没抽出来不记缓存：下次卡片再读时重试
    if (frames.blobs.length) {
      if (framesCache.size > 40) framesCache.clear()
      framesCache.set(key, frames)
    }
  }
  return {
    ok: true,
    data: {
      contents: [
        { uri, mimeType: 'application/json', text: JSON.stringify(frames.info) },
        ...frames.blobs.map((blob, index) => ({ uri: `${uri}#${index + 1}`, mimeType: 'image/jpeg', blob }))
      ]
    }
  }
}

// ── resources/read 入口 ──────────────────────────────────────────────────

const VIEWS: Record<string, string> = { [MCP_UI_STYLES_URI]: STYLES_VIEW_HTML, [MCP_UI_EXPORT_URI]: EXPORT_VIEW_HTML }

/** 这个 uri 是卡片、封面图或成片缩略帧就在主进程直接回；不是返回 null，交给界面那边（技能工作流、风格配方） */
export async function readMcpAppResource(uri: string): Promise<McpInternalResult | null> {
  const view = VIEWS[uri]
  if (view) {
    return {
      ok: true,
      data: {
        contents: [
          {
            uri,
            mimeType: MCP_APP_MIME,
            text: view,
            // 卡片不联网（图走 resources/read），CSP 用宿主的默认（不放行任何外部来源）
            _meta: { ui: { prefersBorder: true } }
          }
        ]
      }
    }
  }
  if (uri.startsWith(`${MCP_POSTER_SCHEME}://`)) {
    const match = POSTER_RE.exec(uri)
    const blob = match ? posterBase64(match[1], match[2]) : null
    if (!blob) return { ok: false, message: `没有这张封面：${uri}`, notFound: true }
    return { ok: true, data: { contents: [{ uri, mimeType: 'image/jpeg', blob }] } }
  }
  if (uri.startsWith(FRAMES_PREFIX)) return exportFrames(uri)
  if (uri.startsWith(`${MCP_EXPORT_SCHEME}://`)) return { ok: false, message: `没有这个资源：${uri}`, notFound: true }
  return null
}
