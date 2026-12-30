/**
 * 对话 agent 的联网素材工具：search_web_media / fetch_web_media / screenshot_webpage / web_media_setup。
 *
 * 网络全在主进程（main/webMedia.ts：独立 session、跟随系统代理、直连 / 代理两条路互相兜底）。这里负责：
 * - 候选缩略图拼成**带编号的联系表**喂给模型挑 —— 看图挑比看标题挑靠谱得多（标题党、水印、无关配图一眼就能排掉）；
 * - 下载好的文件导入素材库，按口播原话（和 anchor_quote 同一套词级对齐）落到时间线：
 *   新闻配图卡 kb-news-photo / 网页截图卡 kb-web-shot / 全屏 B-roll（图片、视频片段）；
 * - 版权：每条都带 rights。有版权 / 要署名的 B-roll 自动挂「图源」角标，卡片自带来源。
 *
 * 放轨与加包装复用 agentTools.ts 里的函数（deps 传进来，不反向 import，和 mgSceneTools 同一个做法）。
 */
import { clipDurationFrames, clipEndFrame, findAssetFolder, getTimeline, pictureEndFrame, type Asset, type Clip } from '@kb/project-schema'
import type { AgentImagePart } from '../../../shared/agentChat'
import {
  WEB_MEDIA_SOURCES,
  WEB_MEDIA_SOURCE_LABEL,
  planWebVideoSection,
  webVideoTailGuardSec,
  webVideoTailKind,
  type WebMediaCandidate,
  type WebMediaFetchMode,
  type WebMediaFetchRequest,
  type WebMediaFetchResult,
  type WebMediaInspectResult,
  type WebMediaRights,
  type WebMediaSettings,
  type WebMediaSource,
  type WebMediaSourceNote,
  type WebChannelResult
} from '../../../shared/webMedia'
import type { ApiProviderId } from '../../../shared/apiSettings'
import { toolEditor as useEditor } from '../store'
import { useSettings } from '../store/settingsStore'
import { completeAssets } from './completeAsset'
import { anchorContext, anchorQuotes, type Anchor } from './agentPlanTools'
import { currentAgentModel } from './agentModelRef'
import type { AgentToolResult, AutoFillOutcome } from './agentTools'
import { beginHistoryGroup, endHistoryGroup } from './history'
import { toolSignal, waitWithin } from './toolSignal'
import { badgeTextOf, creditLineBudget, creditLines, sourceInfoFromNote, sourceInfoOf, type WebSourceInfo } from './webCredits'
import { findFootageTool } from './footageFinder'
import { reelMediaPolicy, reelVideoRefusal } from './reelSession'
import { fetchModeOf, fetchesVideo } from './webFetchKind'
import { toolSession } from './toolSession'
import { getProfile } from './creatorProfile'
import { genreDisclaimer } from './genrePresets'

export const WEB_MEDIA_TOOL_NAMES = new Set([
  'find_footage',
  'search_web_media',
  'browse_web_channel',
  'inspect_web_video',
  'fetch_web_media',
  'screenshot_webpage',
  'web_media_setup',
  'add_source_credits',
  'audit_web_footage'
])

/** 来源怎么标：badge = 每段有版权 / 要署名的素材右上角一行「来源：…」；endcard = 只在片尾出处卡里列；none = 不标 */
type CreditMode = 'badge' | 'endcard' | 'none'

/** 来源角标的固定位置（kb-source-credit 的默认值）：显式传进去，免得「避让人物」把它挪走、每条位置不一 */
const CREDIT_POS = { x: 0.735, y: 0.118 }

export type WebMediaToolDeps = {
  placeAssetOnTrack: (
    assetId: string,
    trackId: string,
    startFrame: number,
    timelineId: string
  ) => { ok: true; clipId: string; startFrame: number; durationFrames: number } | { ok: false; message: string }
  resolveTargetTrack: (timelineId: string, asset: Asset, opts: { trackId?: string; trackIndex?: number }) => { trackId: string; created: boolean } | { error: string }
  autoFillClip: (clipId: string, timelineId: string, options?: { maxCropPercent?: number }) => AutoFillOutcome
  /** 调别的工具（add_motion / add_sticker），沿用它们的校验、避让人物、音效合成 */
  runTool: (name: string, rawArgs: string) => Promise<AgentToolResult>
  /** 收拢画面轨（片段往下沉到空着的轨、删空轨），见 agentTools.compactTracks */
  compactTracks: (timelineId?: string) => { moved: number; removed: number; trimmed: number }
}

type Raw = Record<string, unknown>
type Present = 'card' | 'shot' | 'broll' | 'none'

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))
const round2 = (v: number): number => Math.round(v * 100) / 100
const cut = (text: string, max: number): string => (text.length > max ? `${text.slice(0, max - 1)}…` : text)
/** 数组或「逗号 / 顿号 / 分号」分隔的字符串 → 去空白、去重的字符串数组（保留大小写） */
export function textList(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,，、;；\n]+/) : []
  return [...new Set(raw.map((item) => String(item ?? '').trim()).filter(Boolean))]
}
/** 按「视觉宽度」截断：中日韩字算 1，字母数字算 0.55（英文标题按字数截会截得太短） */
function cutVisual(text: string, maxUnits: number): string {
  let units = 0
  let out = ''
  for (const ch of text) {
    units += /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 1 : 0.55
    if (units > maxUnits) return `${out.trimEnd()}…`
    out += ch
  }
  return out
}

function hostOf(url: string | undefined): string {
  if (!url) return ''
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const RIGHTS_LABEL: Record<WebMediaRights, string> = {
  free: '免费可商用',
  attribution: '需署名',
  restricted: '有版权·仅评论引用'
}

// ── 候选记忆：fetch 时要知道它是新闻页还是图片、媒体名和发布时间（主进程也记了一份，这里只留摘要） ──

const candidateMemo = new Map<string, WebMediaCandidate>()

function rememberCandidates(list: WebMediaCandidate[]): void {
  for (const item of list) {
    const { thumbData: _data, thumbMime: _mime, ...rest } = item
    candidateMemo.delete(item.id)
    candidateMemo.set(item.id, rest)
  }
  while (candidateMemo.size > 400) {
    const oldest = candidateMemo.keys().next().value
    if (oldest === undefined) break
    candidateMemo.delete(oldest)
  }
}

// ── 联系表：编号 + 缩略图 + 来源 / 尺寸 / 授权色点 ─────────────────────────

const SHEET_MAX = 16
const TILE_W = 260
const TILE_IMG_H = 190
const TILE_CAP_H = 52
const GAP = 6
const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
const RIGHTS_COLOR: Record<WebMediaRights, string> = { free: '#22c55e', attribution: '#f59e0b', restricted: '#ef4444' }

async function decodeThumb(item: WebMediaCandidate): Promise<ImageBitmap | null> {
  if (!item.thumbData) return null
  try {
    const binary = atob(item.thumbData)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return await createImageBitmap(new Blob([bytes], { type: item.thumbMime || 'image/jpeg' }))
  } catch {
    return null
  }
}

/** 按像素宽度折行（中文逐字量），最多 maxLines 行，超出加省略号 */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const ch of text.replace(/\s+/g, ' ')) {
    if (ctx.measureText(line + ch).width > maxWidth && line) {
      lines.push(line)
      line = ch.trim() ? ch : ''
      if (lines.length === maxLines) break
    } else {
      line += ch
    }
  }
  if (lines.length < maxLines && line) lines.push(line)
  else if (lines.length === maxLines && line) {
    let last = lines[maxLines - 1] ?? ''
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    lines[maxLines - 1] = `${last}…`
  }
  return lines
}

async function decodeJpeg(data: string): Promise<ImageBitmap | null> {
  try {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }))
  } catch {
    return null
  }
}

/** 一条候选在建议区间里的预览帧（最多 3 张：第一段两张 + 第二段一张） */
function sectionFrames(item: WebMediaCandidate): Array<{ t: number; data: string }> {
  return (item.sections ?? []).flatMap((section, index) => (section.frames ?? []).slice(0, index === 0 ? 2 : 1)).slice(0, 3)
}

/** 把一张图等比缩放后居中画进矩形 */
function drawFit(ctx: CanvasRenderingContext2D, bitmap: ImageBitmap, x: number, y: number, w: number, h: number): void {
  const scale = Math.min(w / bitmap.width, h / bitmap.height)
  const dw = bitmap.width * scale
  const dh = bitmap.height * scale
  ctx.drawImage(bitmap, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

async function contactSheet(list: WebMediaCandidate[]): Promise<AgentImagePart | null> {
  const items = list.slice(0, SHEET_MAX)
  if (!items.length) return null
  const bitmaps = await Promise.all(items.map((item) => decodeThumb(item)))
  const frameBitmaps = await Promise.all(items.map((item) => Promise.all(sectionFrames(item).map(async (frame) => ({ t: frame.t, bitmap: await decodeJpeg(frame.data) })))))
  // 一张缩略图都没有（纯新闻 RSS）：联系表只剩文字，没必要发图
  if (!bitmaps.some(Boolean)) return null
  const cols = Math.min(4, items.length)
  const rows = Math.ceil(items.length / cols)
  const canvas = document.createElement('canvas')
  canvas.width = cols * TILE_W + (cols + 1) * GAP
  canvas.height = rows * (TILE_IMG_H + TILE_CAP_H) + (rows + 1) * GAP
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#0d0f14'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  items.forEach((item, index) => {
    const x = GAP + (index % cols) * (TILE_W + GAP)
    const y = GAP + Math.floor(index / cols) * (TILE_IMG_H + TILE_CAP_H + GAP)
    ctx.fillStyle = '#1b1f27'
    ctx.fillRect(x, y, TILE_W, TILE_IMG_H + TILE_CAP_H)
    const bitmap = bitmaps[index]
    const frames = (frameBitmaps[index] ?? []).filter((frame): frame is { t: number; bitmap: ImageBitmap } => Boolean(frame.bitmap))
    if (frames.length) {
      /**
       * 有建议区间的视频：2×2 宫格 —— 左上是封面，其余三格是建议区间里的画面（黄字是视频里的时刻）。
       * 要下的就是那几秒：封面常是标题卡，看它挑会挑错。
       */
      const cellW = (TILE_W - GAP) / 2
      const cellH = (TILE_IMG_H - GAP) / 2
      const cells = [bitmap ? { t: -1, bitmap } : null, ...frames].slice(0, 4)
      cells.forEach((cell, cellIndex) => {
        if (!cell) return
        const cx = x + (cellIndex % 2) * (cellW + GAP)
        const cy = y + Math.floor(cellIndex / 2) * (cellH + GAP)
        ctx.fillStyle = '#000000'
        ctx.fillRect(cx, cy, cellW, cellH)
        drawFit(ctx, cell.bitmap, cx, cy, cellW, cellH)
        if (cell.t >= 0) {
          const label = `${Math.floor(cell.t / 60)}:${String(Math.floor(cell.t % 60)).padStart(2, '0')}`
          ctx.font = `700 12px ${FONT}`
          const lw = ctx.measureText(label).width + 8
          ctx.fillStyle = 'rgba(0,0,0,0.75)'
          ctx.fillRect(cx, cy + cellH - 18, lw, 18)
          ctx.fillStyle = '#facc15'
          ctx.textBaseline = 'middle'
          ctx.fillText(label, cx + 4, cy + cellH - 9)
        }
      })
      bitmap?.close()
      for (const frame of frames) frame.bitmap.close()
    } else if (bitmap) {
      const scale = Math.min(TILE_W / bitmap.width, TILE_IMG_H / bitmap.height)
      const w = bitmap.width * scale
      const h = bitmap.height * scale
      ctx.drawImage(bitmap, x + (TILE_W - w) / 2, y + (TILE_IMG_H - h) / 2, w, h)
      bitmap.close()
    } else {
      // 没缩略图（新闻）：标题当画面
      ctx.fillStyle = '#e5e7eb'
      ctx.font = `600 17px ${FONT}`
      ctx.textBaseline = 'top'
      wrapLines(ctx, item.title, TILE_W - 28, 6).forEach((line, i) => ctx.fillText(line, x + 14, y + 44 + i * 24))
    }
    // 编号：大一点、左上角，模型按它回指
    const label = `${index + 1}`
    ctx.font = `800 22px ${FONT}`
    const bw = ctx.measureText(label).width + 18
    ctx.fillStyle = 'rgba(0,0,0,0.78)'
    ctx.fillRect(x, y, bw, 32)
    ctx.fillStyle = '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, x + 9, y + 17)
    // 视频时长
    if (item.durationSec) {
      const dur = `${Math.floor(item.durationSec / 60)}:${String(Math.round(item.durationSec % 60)).padStart(2, '0')}`
      ctx.font = `700 14px ${FONT}`
      const dw = ctx.measureText(dur).width + 12
      ctx.fillStyle = 'rgba(0,0,0,0.78)'
      ctx.fillRect(x + TILE_W - dw, y + TILE_IMG_H - 24, dw, 24)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(dur, x + TILE_W - dw + 6, y + TILE_IMG_H - 12)
    }
    // 说明条：标题一行 + 来源 · 尺寸 · 授权色点
    const capY = y + TILE_IMG_H
    ctx.textBaseline = 'top'
    ctx.font = `600 14px ${FONT}`
    ctx.fillStyle = '#f3f4f6'
    ctx.fillText(wrapLines(ctx, item.title || '(无标题)', TILE_W - 16, 1)[0] ?? '', x + 8, capY + 7)
    ctx.fillStyle = RIGHTS_COLOR[item.rights]
    ctx.beginPath()
    ctx.arc(x + 13, capY + 37, 5, 0, Math.PI * 2)
    ctx.fill()
    const size = item.width && item.height ? ` · ${item.width}×${item.height}` : ''
    const best = item.sections?.[0]
    const section = best ? ` · 建议 ${clock(best.fromSec)}–${clock(best.toSec)}` : ''
    ctx.font = `500 12px ${FONT}`
    ctx.fillStyle = '#9ca3af'
    ctx.fillText(wrapLines(ctx, `${item.author || item.outlet || WEB_MEDIA_SOURCE_LABEL[item.source]}${size}${section}`, TILE_W - 32, 1)[0] ?? '', x + 24, capY + 30)
  })
  const url = canvas.toDataURL('image/jpeg', 0.8)
  const comma = url.indexOf(',')
  return comma > 0 ? { mime: 'image/jpeg', data: url.slice(comma + 1) } : null
}

// ── search_web_media ─────────────────────────────────────────────────────

function sourceList(value: unknown): WebMediaSource[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,，、;\s]+/) : []
  return raw.map((item) => String(item).trim()).filter((item): item is WebMediaSource => (WEB_MEDIA_SOURCES as readonly string[]).includes(item))
}

/**
 * 当前对话模型能不能看图。明确标了 vision:false 的（比如 mimo-v2.5-pro）消息里带图会被厂商整条拒掉
 * （404 No endpoints found that support image input）—— 这时只给文字清单。拿不准的按能看处理。
 */
async function agentSeesImages(): Promise<boolean> {
  const ref = currentAgentModel()
  if (!ref?.modelId) return true
  try {
    const settings = await window.desktop.getApiSettings()
    const model = settings?.providers?.[ref.providerId as ApiProviderId]?.models?.find((item) => item.id === ref.modelId)
    return model?.vision !== false
  } catch {
    return true
  }
}

/** 候选清单的一行（search_web_media 和 browse_web_channel 共用一个格式，模型按编号 / id 回指） */
function candidateRow(item: WebMediaCandidate, index: number): Raw {
  const platformVideo = item.source === 'youtube' || item.source === 'bilibili'
  return {
    编号: index + 1,
    id: item.id,
    类型: item.kind === 'page' ? '新闻页' : item.kind === 'video' ? '视频' : '图片',
    标题: cut(item.title, 48),
    来源: item.outlet ? `${WEB_MEDIA_SOURCE_LABEL[item.source]} · ${cut(item.outlet, 20)}` : WEB_MEDIA_SOURCE_LABEL[item.source],
    // 频道 / UP 主：出了好素材的频道可以 browse_web_channel({ candidateId }) 进去接着翻
    ...(platformVideo && item.author ? { 频道: cut(item.author, 28) } : {}),
    ...(item.width && item.height ? { 尺寸: `${item.width}×${item.height}` } : {}),
    ...(item.durationSec ? { 时长秒: Math.round(item.durationSec) } : {}),
    // 主进程读过字幕 / 章节 / 回看热度算出来的区间：直接拿去 fetch，不用盲猜 fromSec（联系表上那几格就是这一段）
    ...(item.sections?.length
      ? {
        建议区间: item.sections
          .slice(0, 2)
          .map((section) => `${section.fromSec}–${section.toSec}s（${section.reasons.slice(0, 2).join('；')}${section.quote ? `｜字幕：${cut(section.quote, 40)}` : ''}）`)
      }
      : {}),
    ...(item.probe
      ? {
        视频信息: [
          item.probe.captions ? '有字幕' : '没读到字幕',
          item.probe.chapters ? `${item.probe.chapters} 个章节` : '',
          item.probe.category ?? '',
          item.probe.published ? `发布 ${item.probe.published}` : '',
          item.probe.views ? `${item.probe.views >= 10000 ? `${Math.round(item.probe.views / 10000)} 万` : item.probe.views} 次播放` : ''
        ]
          .filter(Boolean)
          .join(' · '),
        ...(item.probe.description ? { 简介: cut(item.probe.description, 90) } : {})
      }
      : {}),
    ...(item.matchedQueries && item.matchedQueries.length > 1 ? { 命中检索词: `${item.matchedQueries.length} 个（${item.matchedQueries.slice(0, 3).map((q) => cut(q, 24)).join(' / ')}）` } : {}),
    ...(item.moments?.length ? { 匹配片段: item.moments.slice(0, 4).map((moment) => `${clock(moment.startSec)}（${moment.startSec}s）${cut(moment.title, 28)}`) } : {}),
    ...(item.watermark ? { 水印: '底部有片商水印（落轨会自动裁掉底部，画面更紧）' } : {}),
    ...(item.published ? { 发布: item.published.slice(0, 10) } : {}),
    // 关键词重合度（候选已按它排序）：低的多半是搜索接口塞进来的「相关视频」，和这件事没关系
    ...(item.relevance && item.relevance.score < 1
      ? {
        相关度: `${Math.round(item.relevance.score * 100)}%${item.relevance.miss.length ? `（没命中：${item.relevance.miss.slice(0, 5).join('、')}）` : ''}`
      }
      : {}),
    // 主进程按出处和标题打的选材分（已按它排序）：负分的多半不是真实史料，别拿来当正片画面
    ...(item.quality && (item.quality.notes.length || item.quality.score)
      ? { 选材: `${item.quality.score > 0 ? '+' : ''}${item.quality.score}${item.quality.notes.length ? `｜${item.quality.notes.join('；')}` : ''}` }
      : {}),
    授权: RIGHTS_LABEL[item.rights],
    网站: hostOf(item.pageUrl) || undefined
  }
}

/** 视频候选的「下一步」：挑段落 → 取段落；以及出了好素材的频道怎么接着翻 */
const VIDEO_NEXT_STEP =
  'inspect_web_video({ candidateId }) 看章节和带时间的画面，挑出 3–8 秒 → ' +
  'fetch_web_media({ items:[{ candidateId, fromSec, toSec, quote:"这句旁白的原话" }] })。长片不看时间轴直接下，只能默认取 20% 处 8 秒，多半不对题。' +
  '带「匹配片段」的是 YouTube 认出来和关键词对得上的时间点，可以直接从那里看起。YouTube 的段落先用 yt-dlp 只下那一段（几秒钟），不行才用 Chrome 实时录屏：挑准了再取，3–8 秒就够；' +
  '取段落会自动躲开片尾区（片尾画面 / 推荐卡片），inspect 返回里的「可用区间」就是能挑的范围。'

const CHANNEL_HINT =
  '**某个频道出了对题的好素材**（档案馆、通讯社、新闻片公司、官方机构、专做这个题材的博主），就 browse_web_channel({ candidateId, query:"英文关键词" }) 进它的频道里接着找 —— ' +
  '搜索只给第一页，同一个频道里往往还有几十上百条同类影像，比换关键词全站重搜准得多。'

async function searchTool(args: Raw): Promise<AgentToolResult> {
  const query = str(args.query)
  if (!query) return fail('缺少 query（搜索关键词）')
  /**
   * **默认 video**（以前默认 image）。用户的反馈是「总喜欢获取图像，图像素材是不理想的」：
   * 有动态影像的题材就该配影像，图片只在显式要 kind=image 时搜（没有影像的题材，或者用户点名要图）。
   *
   * 例外是 **Vox2 图文片的会话**（reelSession.ts）：那套风格以图片为主（物件要透明 PNG），不传 kind 就按图片搜；
   * 第五版起视频放开了，显式传 kind:"video" 照搜（videoAllowed 恒为 true，下面的拦截只是留着兜底）。
   */
  const policy = reelMediaPolicy()
  const askedKind = args.kind === 'image' || args.kind === 'news' || args.kind === 'video' ? args.kind : undefined
  const kind = askedKind ?? (policy.reel ? 'image' : 'video')
  if (policy.reel && kind === 'video' && !policy.videoAllowed) {
    return json({ ok: false, ...reelVideoRefusal('search_web_media 没搜视频') })
  }
  const count = Math.round(clamp(num(args.count) ?? (kind === 'news' ? 8 : 12), 1, SHEET_MAX))
  const sources = sourceList(args.sources)
  const orientation = args.orientation === 'portrait' || args.orientation === 'landscape' ? args.orientation : 'any'
  const textOnly = args.sheet !== false && !(await agentSeesImages())
  const wantSheet = args.sheet !== false && !textOnly
  // 视频搜索先匿名读 YouTube 结果页，读不到才在用户的 Chrome 里搜（开窗口、点搜索框、打字）：先告诉用户可能要别碰键鼠
  const chromeLikely = kind === 'video' && (!sources.length || sources.includes('youtube'))
  if (chromeLikely) useEditor.getState().setStatus('正在搜 YouTube（匿名读不到时会改用你的 Chrome 搜约 10 秒，那时请别动鼠标键盘）')
  /**
   * 多检索词 + 联想 + 探查（见 shared/footageLexicon.ts、main/youtubeProbe.ts）：
   * queries 是同一个画面需求的其它角度（人物 / 事件 / 地点 / 年代各一条），expand 默认开（「金融」→ 交易所大厅、华尔街…），
   * 视频默认给前 5 条 YouTube 候选读字幕 / 章节 / 回看热度、算建议区间。
   */
  const queries = textList(args.queries).filter((item) => item.toLowerCase() !== query.toLowerCase()).slice(0, 5)
  const probe = kind === 'video' ? Math.round(clamp(num(args.probe) ?? 5, 0, 8)) : 0
  const result = await window.desktop
    .webMediaSearch({
      query,
      kind,
      count,
      sources: sources.length ? sources : undefined,
      orientation,
      lang: args.lang === 'en' ? 'en' : 'zh',
      withThumbs: wantSheet,
      ...(queries.length ? { queries } : {}),
      expand: args.expand !== false,
      probe,
      ...(textList(args.keywords).length ? { keywords: textList(args.keywords) } : {}),
      ...(textList(args.strongKeywords).length ? { strongKeywords: textList(args.strongKeywords) } : {})
    })
    .finally(() => {
      if (chromeLikely) useEditor.getState().setStatus('')
    })
  rememberCandidates(result.candidates)
  const sheet = wantSheet && result.candidates.length ? await contactSheet(result.candidates) : null
  const failed = result.sources.filter((item) => !item.ok)
  const sectioned = result.candidates.filter((item) => item.sections?.length).length
  const content = {
    ok: result.ok,
    message: result.message,
    ...(policy.reel
      ? {
        素材规矩:
          kind === 'video'
            ? '图文片：这次按视频搜（会动的东西、实拍空镜、屏幕录像用；当底 / 照片卡贴纸 / 设备屏幕都能放）；其余物件和材质底照旧以图片为主'
            : `图文片：这次按图片搜${askedKind ? '' : '（没传 kind，按图片优先）'}`
      }
      : {}),
    ...(result.queries?.length ? { 检索词: result.queries } : {}),
    ...(result.expansion?.length ? { 联想: result.expansion } : {}),
    候选: result.candidates.map(candidateRow),
    ...(failed.length ? { 不可用的源: failed.map((item) => `${WEB_MEDIA_SOURCE_LABEL[item.source]}：${cut(item.message ?? '失败', 80)}`) } : {}),
    ...(textOnly ? { 说明: '当前对话模型不能看图，没发缩略图联系表：按标题、尺寸、来源挑（标题里带 logo / 壁纸 / 表情包的多半不对题）' } : {}),
    下一步: result.candidates.length
      ? kind === 'video'
        ? (sectioned
          ? `${sectioned} 条候选带「建议区间」（按字幕 / 章节 / 回看热度对出来的，联系表上那条的小图就是这一段的画面）：` +
          '对题的直接 fetch_web_media({ items:[{ candidateId, fromSec, toSec, quote:"这句旁白的原话" }] })，不用再 inspect；' +
          '理由里写着「猜的」的、没有建议区间的，先 inspect_web_video 再取。'
          : '') +
        `${sheet ? '看联系表（左上角是编号）' : '看标题和时长'}挑 1–2 条 → ${VIDEO_NEXT_STEP}` +
        '「相关度」是标题 / 频道命中了几个关键词（候选已按它排序）：低于 50% 的基本是搜索接口塞进来的相关视频，别用。' +
        '「选材」是按出处和标题打的分：优先可信档案出处的原始影像；负分的（影视剧、游戏、动画、AI 修复、reaction、带水印的图库预览）别当真实史料用。' +
        CHANNEL_HINT
        : policy.reel
          ? `${sheet ? '看联系表（左上角是编号）' : '看标题'}挑合适的 → fetch_web_media({ items:[{ candidateId, present:"none" }] }) 只导入素材库，` +
          '再在 make_reel_scene 的 assets 里按名字引用（或 plan_reel_style 的 assetId）。' +
          '底挑真实材质 / 场景照片（天空、绒布、桌面、街景），物件挑主体干净、背景简单的 —— 要贴纸感先找现成的透明图（检索词加 png / transparent，透明 PNG 入库会自动认成透明叠加层）。' +
          '对题的都被水印大面积挡住、或背景乱到没法用，换过词也没有，才 generate_asset({ prompt, transparent:true, searchedQuery:"这次的检索词", whyNotReal:"watermark" 或 "unusable" }) 出透明 PNG。' +
          '授权优先免费可商用。'
          : `${sheet ? '看联系表（左上角是编号）' : '看标题'}挑 1–3 条最贴合那句话的 → fetch_web_media({ items:[{ candidateId, quote:"口播原话" }] }) 一次下载并落轨。` +
          '优先挑：主体清楚、没有大水印 / 无关文字、比例接近画面的；授权优先免费可商用。' +
          '对题的都被水印 / 字幕大面积挡住、换过词也一样，才 generate_asset（searchedQuery 写这次的检索词，whyNotReal="watermark"）。' +
          '（这是图片搜索 —— 有动态影像的题材应该先用 kind=video 找视频，静态图只在没有影像或用户点名要图时用。）'
      : kind === 'video'
        ? '一条视频都没搜到：① 换**英文**关键词再搜一次（国外的人物 / 事件 / 产品在 YouTube 上几乎都是英文标题，中文词搜不到）；' +
        '② 去掉修饰词只留核心主体；③ sources 换成 ["archive","wikimedia"]（公有领域的历史影像）或 ["bilibili"]；' +
        '④ browse_web_channel({ query:"题材词" }) 找专做这个题材的频道（档案馆、通讯社、博主），再进频道里搜。' +
        '**视频三轮都搜不到**，再用 kind=image 找静态图，并在汇报里说明这一段只能用静态图；静态图也搜不到才 generate_asset（searchedQuery 写那次的检索词，whyNotReal="not_found"）。'
        : policy.reel
          ? '换关键词再搜一次（英文、去掉修饰词；物件加 png / transparent 找现成的透明图），或换 sources；' +
          '换过还是没有：会动的东西（车、人群、工厂、屏幕录像）可改用 kind:"video" 找视频；静物搜不到才 generate_asset 出图（searchedQuery 写这次的检索词、whyNotReal="not_found"；物件传 transparent:true 出透明 PNG）。'
          : '换关键词再搜一次（国外的东西用英文、去掉修饰词），或换 kind / sources；换过还是没有才 generate_asset（searchedQuery 写这次的检索词，whyNotReal="not_found"）。'
  }
  return {
    content: JSON.stringify(content),
    ...(sheet
      ? {
        images: [sheet],
        visionPrompt:
          '这是联网搜到的候选联系表（每格左上角是编号，底部色点：绿 = 免费可商用、黄 = 需署名、红 = 有版权）。' +
          '按画面内容挑出最贴合那句口播的 1–3 张：主体清楚、没有大水印和无关文字、比例接近成片画幅。' +
          '视频四角的台标、贴边的网址 / 字幕下载时会自动去掉，不用因为它们放弃一条好素材；画面中间压着水印的（图库预览、CriticalPast）别选。' +
          '说清选了哪几号、为什么，然后用候选清单里对应的 id 调 fetch_web_media（带 quote）。都不合适就换关键词再搜（换过还是都不对题 / 被水印挡住，才考虑 AI 生成）。'
      }
      : {})
  }
}

// ── browse_web_channel：进频道 / UP 主空间里找（搜索只给第一页） ────────────────

const PLATFORM_LABEL = { youtube: 'YouTube', bilibili: 'B 站' } as const

async function channelTool(args: Raw): Promise<AgentToolResult> {
  // 频道里翻出来的全是视频。第五版起 Vox2 也支持视频；下面的策略门只给未来的显式禁用设置留着。
  const policy = reelMediaPolicy()
  if (policy.reel && !policy.videoAllowed) return json({ ok: false, visualEdit: false, ...reelVideoRefusal('browse_web_channel 没翻频道（频道里全是视频）') })
  const candidateId = str(args.candidateId)
  const memo = candidateId ? candidateMemo.get(candidateId) : undefined
  if (candidateId && !memo) return fail(`没有候选 ${candidateId}：candidateId 只认这次对话里 search_web_media / browse_web_channel 返回过的 id，或者直接给 channel`)
  const platformVideo = memo?.source === 'youtube' || memo?.source === 'bilibili'
  if (memo && !platformVideo && !str(args.channel)) return fail(`候选 ${candidateId} 不是 YouTube / B 站视频，没有频道可翻：直接给 channel`)
  // 候选优先用它的频道主页；老候选没记频道就给视频页地址，主进程从视频页认出频道
  const channel = str(args.channel) || (platformVideo ? memo?.channelUrl || memo?.pageUrl || '' : '')
  const query = str(args.query)
  if (!channel && !query) return fail('要给 channel / candidateId（进哪个频道）或 query（找什么题材的频道）')
  const platform =
    args.platform === 'bilibili' || args.platform === 'youtube'
      ? args.platform
      : memo?.source === 'bilibili' || memo?.source === 'youtube'
        ? memo.source
        : undefined
  const sort = args.sort === 'popular' ? 'popular' : 'newest'
  const count = Math.round(clamp(num(args.count) ?? 12, 1, SHEET_MAX))
  const textOnly = args.sheet !== false && !(await agentSeesImages())
  const wantSheet = args.sheet !== false && !textOnly
  useEditor
    .getState()
    .setStatus(channel ? `正在翻频道 ${cut(memo?.author || channel, 40)}${query ? ` 里的「${cut(query, 24)}」` : ''}` : `正在找「${cut(query, 24)}」题材的频道`)
  const result = await window.desktop
    .webMediaBrowseChannel({ channel: channel || undefined, query: query || undefined, platform, sort, count, withThumbs: wantSheet })
    .catch((error: unknown): WebChannelResult => ({ ok: false, message: error instanceof Error ? error.message : String(error), mode: channel ? 'videos' : 'channels', candidates: [] }))
    .finally(() => useEditor.getState().setStatus(''))
  if (result.mode === 'channels') {
    const channels = result.channels ?? []
    return json({
      ok: result.ok,
      message: result.message,
      visualEdit: false,
      频道: channels.map((item, index) => ({
        编号: index + 1,
        名称: item.name,
        平台: PLATFORM_LABEL[item.platform],
        channel: item.url,
        ...(item.followers ? { 规模: item.followers } : {}),
        ...(item.videos ? { 投稿: item.videos } : {}),
        ...(item.description ? { 简介: cut(item.description, 100) } : {})
      })),
      下一步: channels.length
        ? '挑可信的（档案馆、通讯社、新闻片公司、官方机构、专做这个题材的博主；营销号、搬运号、AI 解说号别用）→ ' +
        'browse_web_channel({ channel:"上面的 channel 地址", query:"关键词" }) 进频道里搜（YouTube 频道多是英文标题，用英文关键词）'
        : '换英文 / 更短的题材词再找；或者先 search_web_media 搜视频，从结果里挑出好来源再翻它的频道'
    })
  }
  rememberCandidates(result.candidates)
  const sheet = wantSheet && result.candidates.length ? await contactSheet(result.candidates) : null
  const info = result.channel
  const content = {
    ok: result.ok,
    message: result.message,
    visualEdit: false,
    ...(info
      ? {
        频道: {
          名称: info.name,
          平台: PLATFORM_LABEL[info.platform],
          channel: info.url,
          ...(info.followers ? { 规模: info.followers } : {}),
          ...(info.description ? { 简介: cut(info.description, 120) } : {})
        }
      }
      : {}),
    候选: result.candidates.map(candidateRow),
    ...(textOnly ? { 说明: '当前对话模型不能看图，没发缩略图联系表：按标题和时长挑' } : {}),
    下一步: result.candidates.length
      ? `${sheet ? '看联系表（左上角是编号）' : '看标题和时长'}挑 1–2 条 → ${VIDEO_NEXT_STEP}` +
      '同一个频道的片子画风、水印位置、片头片尾一致：一条好用的话，同频道的其它条多半也能用。' +
      (query ? '' : '想在这个频道里找某件事，带 query 再调一次（频道内搜索比列投稿准）。')
      : query
        ? '换英文 / 更短的关键词再在这个频道里搜，或者不给 query 先看看它都发了什么（sort:"popular" 看最热的）'
        : '这个频道没列出视频：换一个频道，或者回到 search_web_media'
  }
  return {
    content: JSON.stringify(content),
    ...(sheet
      ? {
        images: [sheet],
        visionPrompt:
          `这是频道「${info?.name ?? ''}」里的视频联系表（每格左上角是编号，右下角是时长）。` +
          '挑出画面最贴合那句口播的 1–2 条：真实影像、主体清楚、画面中间没有水印（四角的台标下载时会自动去掉）。' +
          '说清选了哪几号、为什么，然后对它调 inspect_web_video 挑段落。都不合适就换关键词或换频道。'
      }
      : {})
  }
}

// ── fetch_web_media ──────────────────────────────────────────────────────

type FetchItem = {
  candidateId: string
  url: string
  mode: WebMediaFetchMode
  quote: string
  occurrence?: number
  afterSec?: number
  atSec?: number
  present: Present | 'auto'
  durationSec?: number
  fromSec?: number
  toSec?: number
  title: string
  source: string
  date: string
  keepAudio: boolean
  /** 画面底部压着水印 / 台标 / 烧进去的字幕：放大上移，把底部裁掉（片商水印的候选会自动开） */
  cropBottom: boolean
}

const FETCH_MODES: readonly WebMediaFetchMode[] = ['auto', 'file', 'video', 'screenshot', 'ogimage']

function parseItem(raw: unknown): FetchItem | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Raw
  const candidateId = str(item.candidateId ?? item.id)
  const url = str(item.url)
  if (!candidateId && !url) return null
  const present = str(item.present)
  return {
    candidateId,
    url,
    mode: FETCH_MODES.includes(item.mode as WebMediaFetchMode) ? (item.mode as WebMediaFetchMode) : 'auto',
    quote: str(item.quote),
    occurrence: num(item.occurrence),
    afterSec: num(item.afterSec),
    atSec: num(item.atSec),
    present: present === 'card' || present === 'shot' || present === 'broll' || present === 'none' ? present : 'auto',
    durationSec: num(item.durationSec),
    fromSec: num(item.fromSec),
    toSec: num(item.toSec),
    title: str(item.title),
    source: str(item.source),
    date: str(item.date),
    keepAudio: item.keepAudio === true,
    cropBottom: item.cropBottom === true
  }
}

/** 填满画面要裁掉的比例（%）：16:9 进 9:16 是 68%，3:4 进 9:16 是 25% */
function fillCropPercent(w: number | undefined, h: number | undefined, W: number, H: number): number {
  if (!w || !h || !W || !H) return 100
  const a = w / h
  const b = W / H
  return Math.round((1 - Math.min(a / b, b / a)) * 100)
}

/** B-roll 填满时允许裁掉的上限：再多就改用配图卡（横图进竖屏） */
const BROLL_MAX_CROP = 32

/**
 * fx-transform 的单个缩放参数上限是 3，而 16:9 进 9:16 要放大 3.16 倍 —— 只写 scale 会在上下各留一条细缝，
 * 露出底下的口播画面。scale 和 scaleX / scaleY 是相乘的，差的那一点用它们补齐。
 */
export async function topUpFill(deps: WebMediaToolDeps, fill: AutoFillOutcome, asset: Asset, W: number, H: number): Promise<void> {
  if (!fill.filled || !asset.width || !asset.height || !W || !H) return
  const need = Math.max(W / asset.width, H / asset.height) / Math.min(W / asset.width, H / asset.height)
  if (need <= fill.scale + 0.005) return
  const extra = Math.ceil((need / Math.max(0.01, fill.scale)) * 1000) / 1000
  await deps.runTool('set_packaging_params', JSON.stringify({ clipId: fill.overlayId, params: { scaleX: extra, scaleY: extra } }))
}

/** 底部有水印时裁掉素材画面最下面这一截（PeriscopeFilm 的片号 + 时间码在 83%–91% 高度） */
const WATERMARK_CROP = 0.2

/**
 * 把素材底部 crop 这一截推出画面：在填满的基础上再放大、顶边对齐画面顶边。
 *
 * 引擎先把素材「装进」画面（contain，得到 box），变换绕 box 中心缩放，y 是画面高度的比例（向下为正）。
 * 放大后素材高 Hs ≥ H / (1 - crop)、顶边对齐 0：素材的 (1 - crop) 处正好落在画面底边，下面那截看不见。
 * 横片进竖屏时 Hs 本来等于 H，相当于在填满倍数上再乘 1.25、下移 0.125。
 */
async function cropBottomBand(deps: WebMediaToolDeps, fill: AutoFillOutcome, asset: Asset, W: number, H: number, crop: number): Promise<boolean> {
  if (!fill.filled || !asset.width || !asset.height || !W || !H || crop <= 0) return false
  const a = asset.width / asset.height
  const boxW = a > W / H ? W : H * a
  const boxH = a > W / H ? W / a : H
  const fillScale = Math.max(W / boxW, H / boxH)
  const total = Math.max(fillScale, H / (1 - crop) / boxH)
  const scale = Math.min(3, total)
  const extra = Math.ceil((total / scale) * 1000) / 1000
  const y = Math.round(((total * boxH) / H - 1) * 500) / 1000
  const out = await deps.runTool('set_packaging_params', JSON.stringify({ clipId: fill.overlayId, params: { scale, scaleX: extra, scaleY: extra, y } }))
  return parseResult(out).ok !== false
}

/**
 * 把一张图 / 一段视频铺成整幅画面：放到 B-roll 叠加轨、改成要的长度（图片可以拉长，视频最长到素材末尾）、放大填满。
 * fillAll=false 时裁切超过 BROLL_MAX_CROP 就不填（留黑边，由调用方决定怎么处理）。
 * cropBottom > 0：素材底部压着水印 / 烧进去的字，再放大上移把那一截裁掉（见 cropBottomBand）。
 */
async function placeFullFrame(
  deps: WebMediaToolDeps,
  timelineId: string,
  asset: Asset,
  startFrame: number,
  frames: number,
  size: { W: number; H: number },
  fillAll: boolean,
  cropBottom = 0
): Promise<
  { ok: true; clipId: string; startFrame: number; frames: number; fill: AutoFillOutcome; croppedBottom: boolean } | { ok: false; message: string }
> {
  /**
   * 找轨要按素材**整条放下去**的长度找，不是按最后要留的长度：store 先把整条素材（视频全长 / 图片默认 5 秒）放上去再由这里收短，
   * 整条放不下时它会把片段挪到这条轨后面第一个放得下的空档 —— 实测一段 6 秒的录屏要落在 80.4 秒（后面 82.3 秒有别的画面），
   * 结果被挪到了片尾 98 秒。按整条长度找轨，放下去的位置才是要的位置；收短之后重力整理会把它沉回去。
   */
  const fps = useEditor.getState().project.fps
  const natural = asset.kind === 'video' ? Math.max(1, asset.durationFrames) : Math.round(5 * fps)
  const span = Math.max(frames, natural)
  let lane = brollTrack(deps, timelineId, asset, startFrame, startFrame + span)
  if ('error' in lane) return { ok: false, message: lane.error }
  let placed = deps.placeAssetOnTrack(asset.id, lane.trackId, startFrame, timelineId)
  if (!placed.ok) return { ok: false, message: placed.message }
  if (Math.abs(placed.startFrame - startFrame) > 1) {
    // 还是被挪走了（轨道情况和预想的不一样）：撤掉，放到一条新轨上
    useEditor.getState().deleteClip(placed.clipId)
    const fresh = deps.resolveTargetTrack(timelineId, asset, { trackId: 'new' })
    if ('error' in fresh) return { ok: false, message: fresh.error }
    lane = fresh
    placed = deps.placeAssetOnTrack(asset.id, lane.trackId, startFrame, timelineId)
    if (!placed.ok) return { ok: false, message: placed.message }
    if (Math.abs(placed.startFrame - startFrame) > 1) {
      useEditor.getState().deleteClip(placed.clipId)
      return { ok: false, message: `放不到 ${round2(startFrame / fps)} 秒（那里的轨道都被占着）` }
    }
  }
  // 图片默认按 5 秒静帧落：长了短了都改到要的长度；视频只能变短
  if (placed.durationFrames !== frames && (asset.kind === 'image' || placed.durationFrames > frames)) {
    useEditor.getState().trimClip(placed.clipId, 'out', placed.startFrame + frames, timelineId)
  }
  const clip = getTimeline(useEditor.getState().project, timelineId).clips.find((item) => item.id === placed.clipId)
  // 底部要裁时比例一样也得有一层变换（autoFillClip 在比例一致时不加）
  let fill = deps.autoFillClip(placed.clipId, timelineId, { maxCropPercent: fillAll || cropBottom > 0 ? 100 : BROLL_MAX_CROP })
  if (!fill.filled && cropBottom > 0 && fill.verdict === 'already-matches') {
    const added = parseResult(
      await deps.runTool(
        'add_effect',
        JSON.stringify({
          effectId: 'fx-transform',
          clipId: placed.clipId,
          startOffsetSeconds: 0,
          durationSeconds: round2((clip ? clipDurationFrames(clip) : frames) / useEditor.getState().project.fps),
          params: { scale: 1 }
        })
      )
    )
    const overlayId = typeof added.overlayId === 'string' ? added.overlayId : ''
    if (overlayId) fill = { filled: true, overlayId, barPixels: 0, barAxis: 'none', scale: 1, cropPercent: 0 }
  }
  await topUpFill(deps, fill, asset, size.W, size.H)
  const croppedBottom = cropBottom > 0 ? await cropBottomBand(deps, fill, asset, size.W, size.H, cropBottom) : false
  return {
    ok: true,
    clipId: placed.clipId,
    startFrame: placed.startFrame,
    frames: clip ? clipDurationFrames(clip) : Math.min(frames, placed.durationFrames),
    fill,
    croppedBottom
  }
}

/** 图库 / 档案馆：候选的「标题」是文件名或图说，来源要写库名 */
const LIBRARY_SOURCES: ReadonlySet<WebMediaSource> = new Set<WebMediaSource>(['wikimedia', 'openverse', 'pexels', 'pixabay', 'archive', 'bing-images'])

/** 「Unknown (uncredited)」「Anonymous」这类作者栏当作没有 */
function knownAuthor(author: string | undefined): string {
  const text = (author ?? '').trim()
  if (!text || /unknown|uncredited|anonym|unbekannt|佚名|未知/i.test(text)) return ''
  return cutVisual(text, 14)
}

/** 像文件名：带扩展名、档案号、一长串数字下划线 */
function looksLikeFileName(text: string): boolean {
  return /\.(jpe?g|png|tiff?|gif|webm|ogv|mp4)$/i.test(text) || /Bundesarchiv|Bild \d|_\d{3,}|\d{4,}-\d{3,}|^[A-Z]?\d{3,}[-_]/i.test(text)
}

/** 新闻标题去掉「_新浪科技_新浪网」「| 某某网」这类站名尾巴 */
function cleanTitle(title: string): string {
  const parts = title.split(/\s*[_|｜]\s*/)
  const head = parts[0]?.trim() ?? ''
  return parts.length > 1 && head.length >= 8 ? head : title.trim()
}

/** 片段是不是一层「画面」（视频 / 图片，在画面轨上；包装、字幕、音频都不算） */
function isPictureClip(clip: Clip): boolean {
  if (!clip.hasVideo || clip.motion || clip.effect || clip.sticker || clip.subtitle || clip.transition) return false
  const state = useEditor.getState()
  const kind = state.project.assets.find((asset) => asset.id === clip.assetId)?.kind
  if (kind !== 'video' && kind !== 'image') return false
  const track = getTimeline(state.project).tracks.find((item) => item.id === clip.trackId)
  return Boolean(track && track.kind !== 'audio' && track.kind !== 'subtitle')
}

/** 某一帧下面的画面片段（口播视频、已经铺上的 B-roll 图都算；多条重叠取最下面那条主画面） */
function hostClipAt(frame: number): Clip | undefined {
  const timeline = getTimeline(useEditor.getState().project)
  const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
  return timeline.clips
    .filter((clip) => clip.startFrame <= frame && frame < clip.startFrame + clipDurationFrames(clip) && isPictureClip(clip))
    .sort((a, b) => (order.get(b.trackId) ?? 0) - (order.get(a.trackId) ?? 0))[0]
}

/** 这段画面是不是联网素材（下载 / 录屏的文件都在 web-media 目录里） */
function isWebMediaClip(clip: Clip): boolean {
  const path = useEditor.getState().project.assets.find((asset) => asset.id === clip.assetId)?.path ?? ''
  return /[\\/]web-media[\\/]/i.test(path)
}

/** 某一帧底下有没有不是联网素材的画面（口播主画面、用户自己的素材） */
function talkingHeadAt(frame: number): boolean {
  return getTimeline(useEditor.getState().project).clips.some(
    (clip) => clip.startFrame <= frame && frame < clip.startFrame + clipDurationFrames(clip) && isPictureClip(clip) && !isWebMediaClip(clip)
  )
}

/** 「没有口播画面」时一条素材最长停多久（秒）：配音旁白类片子里，图要一直接到下一张出现，别留黑场 */
const BARE_MAX_SEC = 10

/** 时间线上 frame 之后最早开始的画面片段的起点；没有就是 Infinity */
function nextPictureAfter(frame: number): number {
  return getTimeline(useEditor.getState().project)
    .clips.filter((clip) => clip.startFrame > frame && isPictureClip(clip))
    .reduce((min, clip) => Math.min(min, clip.startFrame), Infinity)
}

/**
 * 纯旁白片子里还没有画面的旁白（底下是黑场）：按词扫，连续没画面超过 1.5 秒的并成一段报出来。
 */
function uncoveredSpeech(tokens: Array<{ text: string; start: number; end: number }>, fps: number): string[] {
  const pictures = getTimeline(useEditor.getState().project)
    .clips.filter(isPictureClip)
    .map((clip) => [clip.startFrame, clip.startFrame + clipDurationFrames(clip)] as const)
  const covered = (frame: number): boolean => pictures.some(([from, to]) => from <= frame && frame < to)
  const out: string[] = []
  let runStart = -1
  let runEnd = -1
  let text = ''
  const flush = (): void => {
    if (runStart >= 0 && runEnd - runStart >= fps * 1.5) out.push(`${(runStart / fps).toFixed(1)}–${(runEnd / fps).toFixed(1)}s「${cut(text, 24)}」`)
    runStart = -1
    text = ''
  }
  for (const token of tokens) {
    if (covered(Math.round((token.start + token.end) / 2))) {
      flush()
      continue
    }
    if (runStart < 0) runStart = token.start
    runEnd = token.end
    text += token.text
  }
  flush()
  return out
}

/**
 * B-roll 放哪条轨：从下往上找第一条「这段时间整条空着」的画面轨，都不行才新建（不往口播主画面那条轨上放，
 * 也不让 place 的避让把它推到别的时间去）。
 *
 * 以前只记着「这次会话建过的那一条」，它在这段时间被占了就新建一条 —— 98 秒的旁白片铺了 30 多段素材，
 * 堆出 V1–V26 二十多条轨（每段素材上面还各自顶着变换 / 缓推 / 角标层）。从下往上复用，
 * 素材都落在同一两条轨上，它们的包装也顺着叠在上面那几条轨里，轨道数基本固定。
 *
 * 一条轨能用要同时满足：
 * - 这段时间轨上没有任何片段；
 * - 往上一直到下一层画面 / 动效之前，这段时间没有效果片段 —— 效果只向下找最近的画面层，
 *   素材放进来就成了它的新目标（别的素材的变换、推镜会被套到这段上）；
 * - 上面这段时间没有别的画面（放进去会被盖住，等于没放）。
 * 有口播主画面时只在它上面找：盖在口播画面上才是 B-roll。
 */
export function brollTrack(
  deps: WebMediaToolDeps,
  timelineId: string,
  asset: Asset,
  from: number,
  to: number
): { trackId: string; created: boolean } | { error: string } {
  const state = useEditor.getState()
  const timeline = getTimeline(state.project, timelineId)
  const kindOf = new Map(state.project.assets.map((item) => [item.id, item.kind]))
  const overlaps = (clip: Clip): boolean => clip.startFrame < to && from < clip.startFrame + clipDurationFrames(clip)
  const picture = (clip: Clip): boolean =>
    clip.hasVideo &&
    !clip.effect &&
    !clip.motion &&
    !clip.sticker &&
    !clip.subtitle &&
    !clip.transition &&
    (kindOf.get(clip.assetId) === 'video' || kindOf.get(clip.assetId) === 'image')
  const visual = (index: number): boolean => {
    const track = timeline.tracks[index]
    return Boolean(track && (track.kind === 'video' || track.kind === 'mixed'))
  }
  const clipsOn = (index: number): Clip[] => {
    const id = timeline.tracks[index]?.id
    return id ? timeline.clips.filter((clip) => clip.trackId === id && overlaps(clip)) : []
  }
  // 口播主画面（这段时间最下面那层画面）在哪条轨：只在它上面找
  let floor = timeline.tracks.length
  for (let index = timeline.tracks.length - 1; index >= 0; index -= 1) {
    if (visual(index) && clipsOn(index).some(picture)) {
      floor = index
      break
    }
  }
  const usable = (index: number): boolean => {
    const track = timeline.tracks[index]
    if (!track || track.locked || !visual(index) || clipsOn(index).length) return false
    for (let up = index - 1; up >= 0; up -= 1) {
      if (!visual(up)) continue
      const above = clipsOn(up)
      if (above.some(picture) || above.some((clip) => clip.effect)) return false
      // 标题动效盖在素材上是正常的；再往上的效果作用在动效上，和这段素材无关
      if (above.some((clip) => clip.motion)) return true
    }
    return true
  }
  /**
   * 这段时间里已经有标题动效 / 贴纸（片名、标签、角标）时，新画面必须落在它们下面：
   * 落在上面就把它们整个盖住了 —— 实测删掉开头的图换成钩子视频，视频落到了片名、标签、AI 标识的上面，三样全看不见。
   */
  let overlayLow = -1
  for (let index = 0; index < floor; index += 1) {
    if (visual(index) && clipsOn(index).some((clip) => clip.motion || clip.sticker)) overlayLow = index
  }
  for (let index = floor - 1; index > overlayLow; index -= 1) {
    if (usable(index)) return { trackId: timeline.tracks[index]!.id, created: false }
  }
  if (overlayLow >= 0) {
    // 包装下面没有空轨：紧贴着最下面那层包装的下方插一条
    const before = new Set(timeline.tracks.map((track) => track.id))
    useEditor.getState().insertTrackBeside(timeline.tracks[overlayLow]!.id, 'below', timelineId)
    const created = getTimeline(useEditor.getState().project, timelineId).tracks.find((track) => !before.has(track.id))
    if (created) return { trackId: created.id, created: true }
  }
  return deps.resolveTargetTrack(timelineId, asset, { trackId: 'new' })
}

async function importOne(path: string, folderName: string, webSource?: WebSourceInfo): Promise<{ asset: Asset } | { error: string }> {
  const fps = useEditor.getState().project.fps
  const imported = await window.desktop.importMediaPaths([path], fps)
  const assets = await completeAssets(imported.assets, fps)
  const first = assets[0]
  if (!first) return { error: `导入素材库失败：${imported.errors[0] ?? '文件格式不支持'}` }
  // 出处跟着素材存进工程：来源角标、片尾出处卡、以后查版权都靠它
  const asset: Asset = webSource ? { ...first, webSource } : first
  assets[0] = asset
  useEditor.getState().addAssets(assets)
  if (folderName) {
    // 名字或「A/B」路径：已有就放进去（先按完整路径、再按名字找），没有就逐级建
    const state = useEditor.getState()
    const found = findAssetFolder(state.project.folders, folderName)
    const segments = folderName.split(/[\\/]+/).map((part) => part.trim()).filter(Boolean)
    const folderId = found ? found.id : (state.ensureAssetFolderPath(segments, null) ?? state.addAssetFolder(folderName))
    useEditor.getState().assignAssetsToFolder([asset.id], folderId)
  }
  return { asset }
}

function parseResult(result: AgentToolResult): Raw {
  try {
    return JSON.parse(result.content) as Raw
  } catch {
    return { ok: false, message: result.content.slice(0, 200) }
  }
}

type Placement = {
  呈现: string
  startSec: number
  durationSec: number
  clipId?: string
  原话?: string
  避让人物?: unknown
  画面?: string
  署名角标?: string
}

/**
 * 一条素材最多等多久。主进程里 yt-dlp 限 150 秒、录屏有自己的超时，正常最坏四五分钟（yt-dlp 超时 + 排队录屏 + 等广告）；
 * 这里再兜一层：任何一条卡住（子进程收不了尾、页面一直不回…）都不能让整批、整个 AI 剪辑跟着停。
 * 2026-10-13 罗斯福那条片子：一批四条里一条卡了 12 分钟，另外三条早就下好了也放不上去。
 * 超时的那条记成失败照常往下走（主进程那边可能还在跑，跑完也不会再放上时间线）。
 */
const FETCH_ITEM_DEADLINE_MS = 6 * 60_000

/**
 * 一批下载的排队：最多同时 limit 条；同一条视频的几段一段一段下。
 * 罗斯福第二次运行里同一条视频的几段并行下，yt-dlp 写同一个临时文件撞了三次文件锁（WinError 32）；
 * 十条 yt-dlp 同时走代理也更容易被 YouTube 限速（403）。
 */
export function downloadQueue<T>(limit: number): (key: string, work: () => Promise<T>) => Promise<T> {
  let active = 0
  const waiting: Array<() => void> = []
  const chains = new Map<string, Promise<unknown>>()
  const acquire = (): Promise<void> => {
    if (active < limit) {
      active += 1
      return Promise.resolve()
    }
    return new Promise<void>((resolve) => {
      waiting.push(() => {
        active += 1
        resolve()
      })
    })
  }
  const release = (): void => {
    active -= 1
    waiting.shift()?.()
  }
  return (key, work) => {
    const previous = chains.get(key) ?? Promise.resolve()
    const run = previous
      .catch(() => undefined)
      .then(async () => {
        await acquire()
        try {
          return await work()
        } finally {
          release()
        }
      })
    chains.set(key, run)
    return run
  }
}

/** 等主进程下一条素材：超过 FETCH_ITEM_DEADLINE_MS、或者用户点了停止，就不等了 */
function fetchWithin(request: WebMediaFetchRequest, signal: AbortSignal | undefined): Promise<WebMediaFetchResult> {
  const stopped = (): WebMediaFetchResult => ({ ok: false, message: '已停止' })
  if (signal?.aborted) return Promise.resolve(stopped())
  return waitWithin(window.desktop.webMediaFetch(request), FETCH_ITEM_DEADLINE_MS, signal, {
    timeout: () => ({ ok: false, message: `等了 ${FETCH_ITEM_DEADLINE_MS / 60_000} 分钟还没下回来，先跳过这条：换一条，或者换个时间点` }),
    stopped,
    error: (error) => ({ ok: false, message: `下载出错：${error instanceof Error ? error.message : String(error)}` })
  })
}

/** 拦下的那一条在结果里怎么写（怎么办只在整批结果里写一次）；哪条算视频见 webFetchKind.ts */
const REEL_VIDEO_SKIPPED = '这条是视频，没下：当前会话的视频素材策略没有放行'

async function fetchItems(items: FetchItem[], options: { folderName: string; credit: CreditMode }, deps: WebMediaToolDeps): Promise<AgentToolResult> {
  // 停止按钮：下载等到一半也要能停下来，停了就什么都不放上时间线
  const signal = toolSignal()
  // 预留的策略门：第五版起 Vox2 的 videoAllowed 恒为 true；将来若有显式「只用图片」会话设置，才在这里跳过视频。
  const policy = reelMediaPolicy()
  const blockVideo = policy.reel && !policy.videoAllowed
  const skipped = new Set<FetchItem>(blockVideo ? items.filter((item) => fetchesVideo(item, item.candidateId ? candidateMemo.get(item.candidateId) : undefined)) : [])
  // YouTube 的段落是在用户的 Chrome 里全屏录的（主进程里一段一段排队录）：录之前告诉用户别碰键鼠
  const recordings = items.filter((item) => {
    if (skipped.has(item)) return false
    const candidate = item.candidateId ? candidateMemo.get(item.candidateId) : undefined
    return candidate ? candidate.source === 'youtube' && candidate.kind === 'video' : /youtube\.com\/(watch|shorts|live)|youtu\.be\//i.test(item.url)
  }).length
  if (recordings) {
    useEditor.getState().setStatus(`正在用你的 Chrome 全屏录 YouTube 画面（${recordings} 段，约 ${recordings * 20} 秒）：录屏期间请别动鼠标和键盘`)
  }
  // ① 下载并行（截图、录屏在主进程里本来就排队，下载 / yt-dlp 可以同时跑）：最多同时 4 条，同一条视频的几段排队
  const queue = downloadQueue<WebMediaFetchResult>(4)
  const fetched = await Promise.all(
    items.map(async (item) => {
      const candidate = item.candidateId ? candidateMemo.get(item.candidateId) : undefined
      if (skipped.has(item)) {
        return { item, candidate, result: { ok: false, message: REEL_VIDEO_SKIPPED } as WebMediaFetchResult, fallback: '', shotFallback: false }
      }
      const mode = fetchModeOf(item, candidate)
      // 平台长视频没给区间：整条下要好几分钟，B-roll 也用不了那么长 —— 默认取 20% 处的 8 秒（避开片头）
      let fromSec = item.fromSec
      let toSec = item.toSec
      let section = ''
      const suggested = candidate?.sections?.[0]
      if (candidate?.kind === 'video' && fromSec === undefined && toSec === undefined && suggested) {
        // 搜索时按字幕 / 章节 / 回看热度算好的建议区间
        fromSec = suggested.fromSec
        toSec = suggested.toSec
        section = `没给 fromSec / toSec，用了建议区间 ${fromSec}–${toSec} 秒（${suggested.reasons.slice(0, 2).join('；')}）`
      } else if (candidate?.kind === 'video' && fromSec === undefined && toSec === undefined && (candidate.durationSec ?? 0) > 20) {
        // YouTube 认出来的「匹配片段」比盲取 20% 处靠谱：从那个时间点往后 3 秒取（躲开章节开头的标题卡）
        const moment = candidate.moments?.[0]
        fromSec = moment ? Math.round(moment.startSec + 3) : Math.round((candidate.durationSec ?? 0) * 0.2)
        toSec = fromSec + 8
        section = moment
          ? `没给 fromSec / toSec，按 YouTube 的匹配片段「${cut(moment.title, 20)}」取了 ${fromSec}–${toSec} 秒`
          : `没给 fromSec / toSec，默认只下了 ${fromSec}–${toSec} 秒（下次先 inspect_web_video 看时间轴，挑准了再下）`
      }
      /**
       * 区间夹在片尾区之前（片尾画面 / 推荐卡片 / UP 主的片尾）。录屏和下载那边还会再按实际片长夹一次；
       * 这里先夹，返回里写清楚改成了哪一段 —— 模型挑的时刻、匹配片段、默认的 20% 处都可能落在片尾里。
       */
      const total = candidate?.kind === 'video' ? candidate.durationSec ?? 0 : 0
      if (total > 0 && (fromSec !== undefined || toSec !== undefined)) {
        const from = fromSec ?? Math.max(0, (toSec ?? 8) - 8)
        const guard = webVideoTailGuardSec(total, webVideoTailKind(candidate?.source, candidate?.pageUrl))
        const planned = planWebVideoSection(total, from, toSec ?? from + 8, guard)
        if (!planned) {
          return {
            item,
            candidate,
            result: { ok: false, message: `这条视频只有 ${Math.round(total)} 秒，躲开最后 ${Math.round(guard)} 秒的片尾区之后没有能用的画面：换一条长一点的` } as WebMediaFetchResult,
            fallback: '',
            shotFallback: false
          }
        }
        if (planned.notes.length) {
          fromSec = planned.fromSec
          toSec = planned.toSec
          section = [section, ...planned.notes].filter(Boolean).join('；')
        }
      }
      const request: WebMediaFetchRequest = {
        ...(item.candidateId ? { candidateId: item.candidateId } : { url: item.url }),
        mode,
        startSec: fromSec,
        endSec: toSec,
        device: 'mobile'
      }
      const key = candidate?.source === 'youtube' ? candidate.id : candidate?.url || item.url || item.candidateId || String(Math.random())
      let result: WebMediaFetchResult = await queue(key, () => fetchWithin(request, signal))
      // 事先认不出是视频的地址（档案馆条目页这类）：下回来是视频也不入库
      if (blockVideo && result.ok && result.kind === 'video') {
        skipped.add(item)
        result = { ok: false, message: REEL_VIDEO_SKIPPED }
      }
      // 配图卡要的头图没有：退回网页截图（呈现跟着改成截图卡）
      let fallback = section
      if (!result.ok && mode === 'ogimage' && !signal?.aborted) {
        const shot = await fetchWithin({ ...request, mode: 'screenshot' }, signal)
        if (shot.ok) {
          fallback = '页面没有头图，改用网页截图卡'
          result = shot
        }
      }
      return { item, candidate, result, fallback, shotFallback: fallback !== section }
    })
  ).finally(() => {
    if (recordings) useEditor.getState().setStatus('')
  })
  if (signal?.aborted) {
    return json({ ok: false, message: '已停止：下载到一半被停下，这一批没有放上时间线', visualEdit: false })
  }

  // ② 先把每条的落点（原话 → 时间线帧）都算出来：同一批里后一条开始前，前一条要收掉（一屏一个焦点）
  const project = useEditor.getState().project
  const fps = project.fps
  const timelineId = getTimeline(project).id
  const anchorCtx = items.some((item) => item.quote) ? anchorContext(project) : null
  const spots = fetched.map(({ item, result }): { anchor: Anchor | null; startFrame: number | null; note: string } => {
    if (!result.ok || item.present === 'none') return { anchor: null, startFrame: null, note: '' }
    if (item.quote && anchorCtx) {
      const found = anchorQuotes(anchorCtx, [item.quote], { occurrence: item.occurrence, afterSec: item.afterSec })[0]
      if (found && !('error' in found)) return { anchor: found, startFrame: found.startFrame, note: '' }
      return { anchor: null, startFrame: null, note: found && 'error' in found ? found.error : '找不到这句话' }
    }
    if (item.atSec !== undefined) return { anchor: null, startFrame: Math.max(0, Math.round(item.atSec * fps)), note: '' }
    return { anchor: null, startFrame: null, note: '' }
  })
  /** 同一批里下一条从哪一帧开始；没有下一条就是 Infinity */
  const nextStartOf = (index: number): number => {
    const own = spots[index]?.startFrame
    if (own === null || own === undefined) return Infinity
    const later = spots
      .map((spot) => spot.startFrame)
      .filter((frame): frame is number => frame !== null && frame > own)
    return later.length ? Math.min(...later) : Infinity
  }
  const minFrames = Math.round(fps * 1.5)
  // 旁白的词流：算「最后一条铺到哪」和「哪些旁白还没画面」
  const speech = anchorCtx ?? anchorContext(project)
  const speechEnd = speech.stream.tokens.reduce((max, token) => Math.max(max, token.end), 0)
  const size = { W: project.width, H: project.height }
  const findClip = (id: string): Clip | undefined => useEditor.getState().project.timelines.flatMap((tl) => tl.clips).find((clip) => clip.id === id)
  let bareCount = 0

  // ③ 导入 + 落轨按顺序做（改工程的操作不能并发）
  const reports: Raw[] = []
  let placedCount = 0
  let trimmedForNext = 0
  for (const [index, { item, candidate, result, fallback, shotFallback }] of fetched.entries()) {
    const n = index + 1
    if (!result.ok || !result.path) {
      reports.push({ n, ok: false, message: result.message })
      continue
    }
    const rights: WebMediaRights = result.rights ?? 'restricted'
    const sourceInfo = sourceInfoOf({
      source: candidate?.source,
      author: candidate?.author,
      outlet: result.outlet || result.page?.siteName,
      site: hostOf(result.pageUrl) || result.source,
      license: result.license,
      rights,
      url: result.pageUrl
    })
    const imported = await importOne(result.path, options.folderName, sourceInfo)
    if ('error' in imported) {
      reports.push({ n, ok: false, message: imported.error, path: result.path })
      continue
    }
    const asset = imported.asset
    /**
     * 来源文字：新闻写媒体名；图库 / 档案馆写库名（+ 有名有姓的作者）。
     * 维基上大量老照片的作者栏是「Unknown (uncredited)」，直接印在卡片上就是一行「Unknown」。
     */
    const library = candidate && LIBRARY_SOURCES.has(candidate.source)
    const author = knownAuthor(candidate?.author)
    const site =
      item.source ||
      (library
        ? `${WEB_MEDIA_SOURCE_LABEL[candidate.source].replace(/（.*）$/, '')}${author ? ` · ${author}` : ''}`
        : result.outlet || result.page?.siteName || hostOf(result.pageUrl) || result.source || '')
    const base: Raw = {
      n,
      ok: true,
      assetId: asset.id,
      kind: asset.kind,
      path: asset.path,
      ...(asset.width && asset.height ? { 尺寸: `${asset.width}×${asset.height}` } : {}),
      ...(asset.kind === 'video' ? { 时长秒: round2(asset.durationSec) } : {}),
      获取方式: result.mode,
      // 录屏 / 下载的体检结果（裁掉了片尾推荐、黑场、空白画面，关了字幕…）：模型要知道拿到的是哪一段
      ...(asset.kind === 'video' && result.message ? { 获取: cut(result.message, 260) } : {}),
      // 下载时自动做的：四角台标抹掉、贴边网址 / 烧进去的字幕放大推出画面、边框裁掉（中间的水印只报告）
      ...(result.overlay?.notes.length ? { 水印处理: result.overlay.notes.join('；') } : {}),
      授权: `${RIGHTS_LABEL[rights]}${result.license ? `（${cut(result.license, 40)}）` : ''}`,
      出处: result.pageUrl,
      ...(fallback ? { 说明: fallback } : {})
    }

    // 落点：原话优先，其次 atSec；都没有就只入库
    const { anchor, startFrame, note: anchorNote } = spots[index] ?? { anchor: null, startFrame: null, note: '' }
    if (item.present === 'none' || startFrame === null) {
      reports.push({
        ...base,
        未落轨: item.present === 'none' ? '按要求只导入' : anchorNote ? `原话没对上：${anchorNote}` : '没给 quote / atSec，只导入了素材库',
        用法:
          '要上时间线：place_asset（全屏 B-roll）；要装进卡片就 add_motion 用 kb-news-photo / kb-web-shot，' +
          '再把这张图 place_asset 到口播画面上方、和卡片同起同止（卡片会把它收进图片位，不再铺满），或者把 path 直接填进 params.img'
      })
      continue
    }

    // 呈现方式
    let present: Present =
      item.present !== 'auto'
        ? item.present
        : asset.kind === 'video'
          ? 'broll'
          : result.mode === 'screenshot'
            ? 'shot'
            : result.mode === 'ogimage' || candidate?.kind === 'page'
              ? 'card'
              : fillCropPercent(asset.width, asset.height, project.width, project.height) <= BROLL_MAX_CROP
                ? 'broll'
                : 'card'
    if (shotFallback && present === 'card') present = 'shot'
    if (asset.kind === 'video' && present !== 'broll') present = 'broll'
    const spanSec = anchor ? (anchor.endFrame - anchor.startFrame) / fps : 0
    /**
     * 纯旁白片子里，落点底下那层是之前铺的联网素材（为了不留黑场一直接到「下一条」为止）：新的全屏素材来了，
     * 旧的就该在这里收掉。不收的话新素材只能叠到它上面的轨（轨道越堆越多），被盖住的那一截还白白占着时间线。
     * 走 trim_clip：旧素材上面的变换 / 缓推 / 角标 / 配图卡跟着一起收。底下是口播主画面时不动它。
     */
    if (present === 'broll') {
      const under = hostClipAt(startFrame)
      if (under && isWebMediaClip(under) && !talkingHeadAt(startFrame) && startFrame - under.startFrame >= minFrames) {
        await deps.runTool('trim_clip', JSON.stringify({ clipId: under.id, edge: 'out', frame: startFrame }))
      }
    }
    /**
     * 「光秃秃」的落点：底下没有任何画面（纯配音旁白的人物传记 / 纪录片）。
     * 这时素材本身就是画面：要接到下一条出现为止（中间留缝就是黑场），卡片也要自己垫一层背景当宿主。
     * 有口播画面时照旧：素材只短暂切出，下一条出来前 0.2 秒收掉。
     */
    const bare = !hostClipAt(startFrame)
    if (bare) bareCount += 1
    // 光秃秃时也不能盖住时间线上后面已经铺好的画面（之前几批放的）
    const nextStart = bare ? Math.min(nextStartOf(index), nextPictureAfter(startFrame)) : nextStartOf(index)
    const cap = bare ? nextStart : nextStart - Math.round(fps * 0.2)
    /** 光秃秃时的默认长度：接到下一条（最多 BARE_MAX_SEC 秒）；最后一条接到旁白结束 */
    const bareFrames = (fallbackSec: number): number => {
      const until = Number.isFinite(nextStart) ? nextStart : speechEnd > startFrame ? speechEnd : startFrame + Math.round(fallbackSec * fps)
      return Math.max(minFrames, Math.min(Math.round(BARE_MAX_SEC * fps), until - startFrame))
    }

    if (present === 'card' || present === 'shot') {
      const hostId = anchor?.hostClipId
      let host = (hostId ? findClip(hostId) : undefined)
      if (host && !isPictureClip(host)) host = undefined
      host = host ?? hostClipAt(startFrame)
      // 比开口早 0.15 秒入场（不早于宿主片段起点）；光秃秃时直接从这句开始（背景是新垫的）
      let start = host ? Math.max(host.startFrame, startFrame - Math.round(fps * 0.15)) : startFrame
      /**
       * 卡片标题：模型给的 > 新闻标题 > 这句旁白。
       * 图库 / 档案馆的「标题」其实是文件名（「Bundesarchiv Bild 119-1426, Hitler-Putsch…」），不能印上去。
       */
      const headline = library || looksLikeFileName(result.title ?? '') ? '' : result.page?.title || result.title || ''
      const title = cutVisual(cleanTitle(item.title || headline || anchor?.matched || ''), 30)
      const dateText = item.date || (result.published ?? result.page?.published ?? '').slice(0, 10)
      let durationSec =
        item.durationSec ??
        (bare ? round2(bareFrames(5) / fps) : present === 'card' ? round2(clamp(2.5 + [...title].length * 0.12, 3.5, 6)) : 4.5)
      // 同一批的下一条要出来了：这张先收（模型显式给了 durationSec 就听它的）
      if (item.durationSec === undefined && start + durationSec * fps > cap) {
        durationSec = round2(Math.max(minFrames, cap - start) / fps)
        trimmedForNext += 1
      }
      let backdrop = ''
      if (!host) {
        // 垫背景：同一张图铺满整幅、高斯模糊，卡片压在上面（纪录片常见的「虚化底 + 清晰卡」）
        const bg = await placeFullFrame(deps, timelineId, asset, startFrame, Math.round(durationSec * fps), size, true)
        if (!bg.ok) {
          reports.push({ ...base, 未落轨: `垫背景失败：${bg.message}` })
          continue
        }
        await deps.runTool('add_effect', JSON.stringify({ effectId: 'fx-blur', clipId: bg.clipId, startOffsetSeconds: 0, durationSeconds: round2(bg.frames / fps), params: { amount: 16 } }))
        host = findClip(bg.clipId)
        start = bg.startFrame
        backdrop = '底下没有画面，垫了一层同图的虚化背景'
        if (!host) {
          reports.push({ ...base, 未落轨: '背景垫上了但读不回来' })
          continue
        }
      }
      const params =
        present === 'card'
          ? { img: asset.path, text: title || site, text2: cut(site || '网络', 16), time: dateText }
          : { img: asset.path, text2: cut(`来源：${site || '网络'}`, 18) }
      const out = parseResult(
        await deps.runTool(
          'add_motion',
          JSON.stringify({
            motionId: present === 'card' ? 'kb-news-photo' : 'kb-web-shot',
            clipId: host.id,
            startOffsetSeconds: round2((start - host.startFrame) / fps),
            durationSeconds: durationSec,
            params
          })
        )
      )
      if (out.ok === false) {
        reports.push({ ...base, 未落轨: `加卡片失败：${String(out.message ?? '')}` })
        continue
      }
      placedCount += 1
      const placement: Placement = {
        呈现: present === 'card' ? '新闻配图卡 kb-news-photo' : '网页截图卡 kb-web-shot',
        startSec: round2(start / fps),
        durationSec,
        clipId: typeof out.overlayId === 'string' ? out.overlayId : undefined,
        ...(anchor ? { 原话: anchor.matched } : {}),
        ...(backdrop ? { 画面: backdrop } : {}),
        ...(out.避让人物 ? { 避让人物: out.避让人物 } : {})
      }
      reports.push({ ...base, 落点: placement })
      continue
    }

    // 全屏 B-roll：图片 / 视频片段放到叠加轨上，盖住口播画面（声音照常）；光秃秃时它就是画面本身
    const wantSec =
      item.durationSec ??
      (bare
        ? bareFrames(asset.kind === 'video' ? Math.min(8, asset.durationSec || 8) : 5) / fps
        : asset.kind === 'video'
          ? clamp(Math.max(spanSec + 0.6, 3), 2, Math.min(8, asset.durationSec || 8))
          : clamp(spanSec ? spanSec + 0.6 : 3.5, 2.5, 5))
    let frames = Math.max(1, Math.round(wantSec * fps))
    if (item.durationSec === undefined && startFrame + frames > cap) {
      frames = Math.max(minFrames, cap - startFrame)
      trimmedForNext += 1
    }
    /**
     * 视频、模型明确要 broll 的图、光秃秃的落点：比例差多少都放大填满 —— 不填的话是一条窄带浮在画面上
     * （或者四周黑场），比裁掉两边难看得多。自动模式下有口播画面时，图片的裁切本来就不超过 BROLL_MAX_CROP（再多会改用配图卡）。
     */
    const fillAll = asset.kind === 'video' || item.present === 'broll' || bare
    // 片商水印（片号 / 时间码 / 网址）在素材底部，竖屏放大后正好压字幕：自动裁掉；模型看到别的底部字也可以要求裁。
    // 下载时已经认出底部的字、在文件里裁过了，就不再裁第二遍
    const cropBottom = !result.overlay?.bottomCut && (item.cropBottom || result.watermark === 'bottom') ? WATERMARK_CROP : 0
    const placed = await placeFullFrame(deps, timelineId, asset, startFrame, frames, size, fillAll, cropBottom)
    if (!placed.ok) {
      reports.push({ ...base, 未落轨: placed.message })
      continue
    }
    const fill = placed.fill
    if (asset.kind === 'video' && !item.keepAudio) useEditor.getState().setClipVolume(placed.clipId, 0, timelineId)
    const lengthSec = round2(placed.frames / fps)
    // 静态照片停 3 秒以上就加缓推（纪录片的 Ken Burns），一动不动的图像死帧
    let motionNote = ''
    if (asset.kind === 'image' && lengthSec >= 3) {
      const kb = parseResult(
        await deps.runTool(
          'add_effect',
          JSON.stringify({
            effectId: 'fx-kenburns',
            clipId: placed.clipId,
            startOffsetSeconds: 0,
            durationSeconds: lengthSec,
            params: { amount: round2(clamp(0.03 + lengthSec * 0.006, 0.04, 0.08)), speed: 0.35, inSec: 0.05, outSec: 0, holdSec: lengthSec }
          })
        )
      )
      motionNote = kb.ok === false ? '' : '已加缓推（fx-kenburns）'
    }
    let creditText = ''
    if (options.credit === 'badge' && rights !== 'free') {
      /**
       * 统一的来源角标：右上角固定位置、一行「来源：频道 / 档案馆 / 作者」。位置显式传，
       * 不让「避让人物」把某几条挪走（同一部片子里角标东一个西一个就是业余）。
       */
      creditText = badgeTextOf(sourceInfo)
      const badge = parseResult(
        await deps.runTool(
          'add_sticker',
          JSON.stringify({
            stickerId: 'kb-source-credit',
            clipId: placed.clipId,
            startOffsetSeconds: 0,
            durationSeconds: Math.max(1.2, lengthSec),
            params: { text: creditText, ...CREDIT_POS }
          })
        )
      )
      if (badge.ok === false) creditText = `（角标没加上：${String(badge.message ?? '')}）`
    }
    placedCount += 1
    const placement: Placement = {
      呈现: asset.kind === 'video' ? '视频 B-roll（叠加轨，原声已静音）' : '图片 B-roll（叠加轨）',
      startSec: round2(placed.startFrame / fps),
      durationSec: lengthSec,
      clipId: placed.clipId,
      ...(anchor ? { 原话: anchor.matched } : {}),
      ...(fill.filled
        ? {
          画面:
            fill.cropPercent > BROLL_MAX_CROP
              ? `比例和成片差得多，已放大 ${fill.scale} 裁中间填满（裁掉 ${fill.cropPercent}%）：capture_preview 看主体在不在画面里，` +
              `偏了就 set_packaging_params 改这段上方 fx-transform 的 x；想保留全画面就删掉它改用分屏（fx-split-2v）/ 画中画（fx-split-pip）`
              : `已放大 ${fill.scale} 填满（裁掉 ${fill.cropPercent}%）`
        }
        : fill.verdict === 'needs-reframe'
          ? { 画面: `比例差太多留了黑边：${fill.reason}` }
          : {}),
      ...(motionNote ? { 运动: motionNote } : {}),
      ...(creditText ? { 署名角标: creditText } : {}),
      ...(placed.croppedBottom
        ? { 底部裁切: `素材底部的水印 / 字（片号、时间码、网址）已裁掉：画面放大并上移，原片最下面 ${Math.round(WATERMARK_CROP * 100)}% 看不见` }
        : cropBottom
          ? { 底部裁切: '要裁底部但没裁成（变换层没加上）：capture_preview 看一眼水印是不是压着字幕，压着就换一条' }
          : {})
    }
    if (asset.kind === 'video' && item.keepAudio) placement.呈现 = '视频 B-roll（叠加轨，保留原声）'
    reports.push({ ...base, 落点: placement })
  }

  // 落完一批收拢一次轨道：腾出来的空档让片段往下沉，空轨删掉
  const tidy = placedCount ? deps.compactTracks(timelineId) : { moved: 0, removed: 0, trimmed: 0 }
  const okCount = reports.filter((item) => item.ok).length
  const restricted = fetched.filter(({ result }) => result.ok && (result.rights ?? 'restricted') === 'restricted').length
  const blackSpeech = bareCount ? uncoveredSpeech(speech.stream.tokens, fps) : []
  return json({
    ok: okCount > 0,
    message: `${okCount}/${items.length} 条已取回入库${placedCount ? `，${placedCount} 条已按原话落到时间线` : ''}`,
    // 什么都没放上时间线就不触发「改完必须抓帧」
    ...(placedCount ? {} : { visualEdit: false }),
    结果: reports,
    ...(skipped.size
      ? { 视频没下: `${skipped.size} 条是视频，按图文片的素材规矩没下`, 怎么办: reelVideoRefusal('fetch_web_media 没下视频').怎么办 }
      : {}),
    ...(trimmedForNext ? { 时长调整: `${trimmedForNext} 条在下一条出现前提前收掉了（同一时刻只留一个素材）` } : {}),
    ...(tidy.moved || tidy.removed || tidy.trimmed
      ? {
        轨道整理:
          `${tidy.trimmed ? `${tidy.trimmed} 段被后一段盖住的尾巴收掉了，` : ''}` +
          `${tidy.moved} 个片段往下挪到空着的轨，删了 ${tidy.removed} 条空轨（画面不变）`
      }
      : {}),
    ...(bareCount ? { 纯旁白: `${bareCount} 条落点底下没有口播画面：素材就是画面本身，已接到下一条出现为止（最长 ${BARE_MAX_SEC} 秒）` } : {}),
    ...(blackSpeech.length
      ? {
        还没画面的旁白: blackSpeech.slice(0, 10),
        补画面: '这些句子底下是黑场：一句配一张，再 search_web_media → fetch_web_media（quote 用这些句子里的原话）'
      }
      : {}),
    ...(restricted
      ? { 版权提醒: `${restricted} 条是有版权的网络素材（新闻图 / 网页 / 平台视频）：只适合评论、报道性质的短引用并标明来源，不要做封面主图或整段搬运；汇报时告诉用户。` }
      : {}),
    ...(placedCount
      ? { 出处: '素材全部落完后调一次 add_source_credits：同一来源的相邻镜头角标合并成一条，片尾加一屏「资料来源」卡（重跑会更新，不会重复）' }
      : {}),
    ...(placedCount ? { 下一步: 'capture_preview 抓这几个时间点看一眼：卡片有没有挡脸 / 压字幕、截图里的字看不看得清、B-roll 画面对不对题。' } : {})
  })
}

async function fetchTool(args: Raw, deps: WebMediaToolDeps): Promise<AgentToolResult> {
  const raw = Array.isArray(args.items) ? args.items : [args]
  const items = raw.map(parseItem).filter((item): item is FetchItem => Boolean(item)).slice(0, 10)
  if (!items.length) return fail('items 里每条要有 candidateId（search_web_media 返回的 id）或 url')
  const folderName = str(args.folderName) || '联网素材'
  return fetchItems(items, { folderName, credit: creditModeOf(args.credit) }, deps)
}

/**
 * 来源怎么标。
 *
 * **默认跟着「设置 → AI 剪辑 → 联网素材出处」走，默认是不挂角标**（用户反馈角标压画面、成片里不需要）。
 * 出处不会因此丢掉：素材旁边的 .source.json、工程里的 asset.webSource、片尾资料来源卡、AI 的汇报里都有。
 * 调用方显式传 credit 时听它的（比如用户这一条明确要标来源）。
 */
function creditModeOf(value: unknown): CreditMode {
  if (value === false || value === 'none' || value === 'off') return 'none'
  if (value === 'endcard' || value === 'end') return 'endcard'
  if (value === 'badge' || value === true) return 'badge'
  return useSettings.getState().ai.webCreditBadge ? 'badge' : 'endcard'
}

async function screenshotTool(args: Raw, deps: WebMediaToolDeps): Promise<AgentToolResult> {
  const url = str(args.url)
  if (!/^https?:\/\//i.test(url)) return fail('要给 http(s) 开头的网址')
  const hasSpot = Boolean(str(args.quote)) || num(args.atSec) !== undefined
  // 截图参数（device / fullPage）这条路径单独发：fetchItems 的通用参数里没有它们
  if (args.device === 'desktop' || args.fullPage === true) {
    const result = await window.desktop.webMediaFetch({ url, mode: 'screenshot', device: args.device === 'desktop' ? 'desktop' : 'mobile', fullPage: args.fullPage === true })
    if (!result.ok || !result.path) return fail(result.message)
    const imported = await importOne(result.path, str(args.folderName) || '联网素材')
    if ('error' in imported) return fail(imported.error, { path: result.path })
    return json({
      ok: true,
      message: `已截图并入库（${result.width ?? '?'}×${result.height ?? '?'}）`,
      visualEdit: false,
      assetId: imported.asset.id,
      path: imported.asset.path,
      页面: result.page,
      授权: RIGHTS_LABEL[result.rights ?? 'restricted'],
      用法:
        '桌面版 / 整页截图不自动落轨：add_motion 用 kb-web-shot，截图 place_asset 到口播画面上方、和卡片同起同止就进图片位' +
        '（或 params.img 直接填 path）；全屏展示就只 place_asset'
    })
  }
  const item = parseItem({ ...args, url, mode: 'screenshot', present: hasSpot ? 'shot' : 'none' })
  if (!item) return fail('参数不完整')
  return fetchItems([item], { folderName: str(args.folderName) || '联网素材', credit: creditModeOf(args.credit) }, deps)
}

// ── web_media_setup ──────────────────────────────────────────────────────

const COOKIE_LABEL: Record<string, string> = { file: 'cookies.txt 文件', missing: '填的 cookies 文件不存在' }

async function statusView(): Promise<Raw> {
  const status = await window.desktop.webMediaStatus()
  return {
    YouTube: status.youtubeReachable
      ? status.chrome
        ? '连得上：视频以 YouTube 为主。搜索先匿名读结果页、取段落先用 yt-dlp 只下那一段；这两步不行才用用户登录着的 Chrome 搜索、全屏录屏（会占用屏幕和键鼠，录屏没有声音）'
        : '连得上，但没找到 Chrome：搜索读匿名结果页，取段落只能靠 yt-dlp（被判成机器人时要用户配登录 cookies）'
      : '当前网络连不上：视频默认改搜 B 站 + 档案馆',
    ...(status.chromeBusy ? { Chrome: `正在${status.chromeBusy}` } : {}),
    'yt-dlp': status.ytDlp.found ? `已就绪 ${status.ytDlp.version ?? ''}`.trim() : '没装（B 站下载、没有 Chrome 时的 YouTube 要它：action=install_ytdlp）',
    代理: status.proxy || '直连（没检测到系统代理；连不上谷歌 / YouTube 就填代理）',
    'Pexels key': status.keys.pexels ? '已填' : '没填（免费申请：pexels.com/api）',
    'Pixabay key': status.keys.pixabay ? '已填' : '没填（免费申请：pixabay.com/api/docs）',
    'yt-dlp 登录 cookies': status.cookies ? (COOKIE_LABEL[status.cookies] ?? `从 ${status.cookies} 读取`) : '没配（只有用户能在设置里配）',
    ...(status.youtubeBlocked ? { 'yt-dlp 下 YouTube': status.youtubeBlocked } : {}),
    不用配置就能用的源: '必应图片、Openverse、维基共享资源、必应新闻、谷歌新闻（谷歌要能访问外网）'
  }
}

/** AI 只能把代理设成本机地址（Clash / V2Ray 这类本地代理）：网页里的文字能影响模型，不能让它把流量改道到外部机器 */
function localProxy(value: string): boolean {
  const hit = /^(https?|socks5h?|socks4|socks):\/\/(?:[^@/\s]+@)?(\[[^\]]+\]|[^:/\s]+)(?::(\d{1,5}))?\/?$/i.exec(value)
  if (!hit) return false
  const host = (hit[2] ?? '').replace(/^\[|\]$/g, '').toLowerCase()
  return host === '127.0.0.1' || host === 'localhost' || host === '::1'
}

async function setupTool(args: Raw): Promise<AgentToolResult> {
  const action = str(args.action) || 'status'
  if (action === 'install_ytdlp') {
    const out = await window.desktop.webMediaInstallYtDlp()
    return json({ ok: out.ok, message: out.message, visualEdit: false, ...(out.ok ? { 状态: await statusView() } : {}) })
  }
  if (action === 'set') {
    /**
     * 只开放这三项。yt-dlp 路径（决定执行哪个程序）和登录 cookies（借用浏览器登录状态）只能用户自己在设置里改。
     */
    const patch: Partial<WebMediaSettings> = {}
    for (const key of ['proxy', 'pexelsKey', 'pixabayKey'] as const) {
      if (typeof args[key] === 'string') patch[key] = String(args[key]).trim()
    }
    if (!Object.keys(patch).length) {
      return fail(
        'set 要给 proxy / pexelsKey / pixabayKey 里至少一项' +
        (typeof args.ytDlpPath === 'string' || typeof args.ytDlpCookies === 'string' ? '（yt-dlp 路径和登录 cookies 只能用户在「设置 → AI 剪辑 → 联网素材」里改）' : '')
      )
    }
    if (patch.proxy && !localProxy(patch.proxy)) {
      return fail('AI 只能设本机代理（http://127.0.0.1:7890、socks5://127.0.0.1:7890 这样）；远程代理请用户在「设置 → AI 剪辑 → 联网素材」里填')
    }
    await window.desktop.webMediaSetSettings(patch)
    // 不回显 key 本身
    return json({ ok: true, message: `已保存：${Object.keys(patch).join('、')}`, visualEdit: false, 状态: await statusView() })
  }
  return json({ ok: true, message: '联网素材环境', visualEdit: false, 状态: await statusView() })
}

// ── inspect_web_video：视频的时间轴（章节 + 带时间的预览帧），挑 fromSec / toSec ─────────────

function clock(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (v: number): string => String(v).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

async function bitmapOf(data: string, mime = 'image/jpeg'): Promise<ImageBitmap | null> {
  try {
    const binary = atob(data)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return await createImageBitmap(new Blob([bytes], { type: mime }))
  } catch {
    return null
  }
}

/** 时间轴联系表：每格左上角是视频里的时刻，格子下面是这一刻所在的章节 */
async function timelineSheet(result: WebMediaInspectResult): Promise<AgentImagePart | null> {
  const frames = result.frames.slice(0, 24)
  if (!frames.length) return null
  const bitmaps = await Promise.all(frames.map((frame) => bitmapOf(frame.data)))
  const cols = 4
  const tileW = 240
  const tileH = 135
  const capH = 24
  const gap = 6
  const headH = 34
  const rows = Math.ceil(frames.length / cols)
  const canvas = document.createElement('canvas')
  canvas.width = cols * tileW + (cols + 1) * gap
  canvas.height = headH + rows * (tileH + capH + gap) + gap
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#0d0f14'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#f3f4f6'
  ctx.font = `700 16px ${FONT}`
  ctx.textBaseline = 'middle'
  const head = `${result.title ?? ''}${result.durationSec ? `（${clock(result.durationSec)}）` : ''}`
  ctx.fillText(wrapLines(ctx, head || '视频时间轴', canvas.width - 2 * gap, 1)[0] ?? '', gap, headH / 2)
  const chapterAt = (t: number): string =>
    [...result.chapters].reverse().find((item) => item.startSec <= t + 0.01 && (item.endSec === undefined || t < item.endSec))?.title ?? ''
  frames.forEach((frame, index) => {
    const x = gap + (index % cols) * (tileW + gap)
    const y = headH + Math.floor(index / cols) * (tileH + capH + gap)
    ctx.fillStyle = '#1b1f27'
    ctx.fillRect(x, y, tileW, tileH + capH)
    const bitmap = bitmaps[index]
    if (bitmap) {
      const scale = Math.min(tileW / bitmap.width, tileH / bitmap.height)
      const w = bitmap.width * scale
      const h = bitmap.height * scale
      ctx.drawImage(bitmap, x + (tileW - w) / 2, y + (tileH - h) / 2, w, h)
      bitmap.close()
    }
    const label = clock(frame.t)
    ctx.font = `800 18px ${FONT}`
    const bw = ctx.measureText(label).width + 14
    ctx.fillStyle = 'rgba(0,0,0,0.78)'
    ctx.fillRect(x, y, bw, 26)
    ctx.fillStyle = '#ffd23a'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, x + 7, y + 14)
    const chapter = chapterAt(frame.t)
    if (chapter) {
      ctx.font = `500 13px ${FONT}`
      ctx.fillStyle = '#cbd5e1'
      ctx.fillText(wrapLines(ctx, chapter, tileW - 12, 1)[0] ?? '', x + 6, y + tileH + capH / 2)
    }
  })
  const url = canvas.toDataURL('image/jpeg', 0.8)
  const comma = url.indexOf(',')
  return comma > 0 ? { mime: 'image/jpeg', data: url.slice(comma + 1) } : null
}

function keywordList(value: unknown): string[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,，、;；]+/) : []
  return raw.map((item) => String(item).trim().toLowerCase()).filter(Boolean)
}

async function inspectTool(args: Raw): Promise<AgentToolResult> {
  const candidateId = str(args.candidateId ?? args.id)
  const url = str(args.url)
  if (!candidateId && !url) return fail('要给 candidateId（search_web_media 返回的视频候选）或视频地址 url')
  const candidate = candidateId ? candidateMemo.get(candidateId) : undefined
  const viaChrome = candidate ? candidate.source === 'youtube' : /youtube\.com|youtu\.be/i.test(url)
  if (viaChrome) useEditor.getState().setStatus('正在用你的 Chrome 读 YouTube 视频信息（可能会开一个窗口几秒钟）')
  const keywords = keywordList(args.keywords)
  const strongKeywords = keywordList(args.strongKeywords)
  const result = await window.desktop
    .webMediaInspect({
      candidateId: candidateId || undefined,
      url: candidateId ? undefined : url,
      frames: num(args.frames),
      fromSec: num(args.fromSec),
      toSec: num(args.toSec),
      // 给了关键词：主进程同时读字幕，按字幕 / 章节 / 回看热度给出建议区间
      ...(keywords.length ? { keywords } : {}),
      ...(strongKeywords.length ? { strongKeywords } : {})
    })
    .finally(() => {
      if (viaChrome) useEditor.getState().setStatus('')
    })
  const hits = keywords.length ? result.chapters.filter((item) => keywords.some((word) => item.title.toLowerCase().includes(word))) : []
  // 建议区间里的预览帧也放进时间轴联系表（按时刻排进去）
  const extraFrames = (result.sections ?? []).flatMap((item) => item.frames ?? [])
  const sheetFrames = [...result.frames, ...extraFrames.filter((frame) => !result.frames.some((other) => Math.abs(other.t - frame.t) < 0.5))].sort((a, b) => a.t - b.t)
  const sheet = sheetFrames.length && (await agentSeesImages()) ? await timelineSheet({ ...result, frames: sheetFrames }) : null
  const span = (item: { startSec: number; endSec?: number; title: string }): string =>
    `${clock(item.startSec)}${item.endSec ? `–${clock(item.endSec)}` : ''} ${item.title}`
  const content = {
    ok: result.ok,
    message: result.message,
    visualEdit: false,
    ...(result.title ? { 标题: result.title } : {}),
    ...(result.durationSec ? { 时长: clock(result.durationSec), 时长秒: Math.round(result.durationSec) } : {}),
    ...(() => {
      // 和取段落时夹区间用的是同一份档位（shared/webMedia.webVideoTailGuardSec）：这里说多少秒，取的时候就躲多少秒
      const total = result.durationSec ?? 0
      if (!total) return {}
      const guard = webVideoTailGuardSec(total, webVideoTailKind(candidate?.source, result.pageUrl || url))
      if (total < 25) return { 片尾: `这条很短：最后 ${guard} 秒之后放完就是推荐卡片 / 下一个视频，尽量换一条长一点的`, 可用区间: `0–${clock(total - guard)}` }
      return {
        片尾: `最后 ${Math.round(guard)} 秒（${clock(total - guard)} 之后）是片尾区（片尾画面 / 推荐卡片 / 片尾字幕），取段落时会自动躲开，别从那里挑`,
        可用区间: `0–${clock(total - guard)}（0–${Math.floor(total - guard)} 秒）`
      }
    })(),
    ...(result.source ? { 来源: result.source } : {}),
    ...(result.pageUrl ? { 出处: result.pageUrl } : {}),
    ...(result.chapters.length ? { 章节: result.chapters.map(span) } : {}),
    ...(hits.length ? { 关键词命中的章节: hits.map((item) => ({ 章节: span(item), fromSec: item.startSec, toSec: item.endSec })) } : {}),
    ...(result.sections?.length
      ? {
        建议区间: result.sections.map((item) => ({
          fromSec: item.fromSec,
          toSec: item.toSec,
          理由: item.reasons.join('；'),
          ...(item.quote ? { 字幕: item.quote } : {})
        }))
      }
      : {}),
    ...(result.captionHits?.length ? { 字幕命中: result.captionHits.map((item) => `${clock(item.t)}（${item.t}s）${item.text}`) } : {}),
    ...(result.heatPeaks?.length ? { 回看热度峰: result.heatPeaks.map((t) => `${clock(t)}（${t}s）`) } : {}),
    ...(sheetFrames.length ? { 预览帧时刻: sheetFrames.map((frame) => `${clock(frame.t)}（${frame.t}s）`) } : {}),
    ...(result.notes.length ? { 说明: result.notes } : {}),
    下一步: result.ok
      ? '挑一段 3–8 秒（主体清楚、没有台标 / 字幕条 / 片头片尾，最好是动态镜头）→ ' +
      'fetch_web_media({ items:[{ candidateId 或 url, fromSec, toSec, quote:"配的那句旁白" }] })。' +
      '长片想看清某一段就带 fromSec / toSec 再 inspect 一次（只看这一段，帧更密）。'
      : '换一条候选；或者直接按章节时间下一小段回来看'
  }
  return {
    content: JSON.stringify(content),
    ...(sheet
      ? {
        images: [sheet],
        visionPrompt:
          '这是这条视频的时间轴缩略图（每格左上角黄字是视频里的时刻，格子下面是所在章节）。' +
          '挑出最贴合那句旁白的一段（3–8 秒）：画面主体清楚、没有台标和字幕条、不是片头片尾。' +
          '说清选了几分几秒到几分几秒、为什么，然后用 fetch_web_media 带 fromSec / toSec 和 quote 下载落轨；都不合适就换下一条候选。'
      }
      : {})
  }
}

// ── add_source_credits：统一来源角标 + 片尾资料来源卡 ─────────────────────

/** 老版本落的出处角标：借用合规角标，文字以「视频：/ 图源：/ 图：」开头（真正的免责 / 广告角标不动） */
const LEGACY_CREDIT = /^(视频|图源|图|来源)[:：]/

function isCreditSticker(clip: Clip): boolean {
  const id = clip.sticker?.id
  if (id === 'kb-source-credit') return true
  return id === 'kb-compliance-badge' && LEGACY_CREDIT.test(String(clip.sticker?.params?.text ?? ''))
}

const CARD_MOTIONS = new Set(['kb-news-photo', 'kb-web-shot'])
const round3 = (v: number): number => Math.round(v * 1000) / 1000

/**
 * 收尾时统一处理出处（一部片子调一次，重跑会更新）：
 * - 角标：删掉散落的出处角标（含老版本借用合规角标的那种），按「每一刻最上面那层画面」重新算 ——
 *   同一来源的相邻镜头合并成一条，只在来源换了的时候换字；免费图库、自带来源的配图卡不挂；
 * - 片尾：画面 / 旁白结束后接一屏「资料来源」卡，清单去重、一行一个。
 */
async function sourceCreditsTool(args: Raw, deps: WebMediaToolDeps): Promise<AgentToolResult> {
  const ai = useSettings.getState().ai
  /**
   * 角标和片尾卡的默认值都跟着设置走（默认：画面上不挂角标、片尾有资料来源卡）。
   * 用户把角标关了的时候这里要 remove —— 否则之前落轨时挂上的、或者老工程里的角标会被「unify」重建一遍。
   */
  const badgeMode =
    args.badges === 'remove' || args.badges === 'keep' || args.badges === 'unify' ? args.badges : ai.webCreditBadge ? 'unify' : 'remove'
  const wantCard = typeof args.endCard === 'boolean' ? args.endCard : ai.webCreditEndCard
  const project = useEditor.getState().project
  const fps = project.fps
  const timeline = getTimeline(project)
  const timelineId = timeline.id
  const assetById = new Map(project.assets.map((asset) => [asset.id, asset]))
  const assetByPath = new Map(project.assets.map((asset) => [asset.path, asset]))
  const isWeb = (asset: Asset | undefined): asset is Asset => Boolean(asset && (asset.webSource || /[\\/]web-media[\\/]/i.test(asset.path)))
  const pictures = timeline.clips.filter((clip) => isPictureClip(clip) && !clip.hidden).sort((a, b) => a.startFrame - b.startFrame)
  const cards = timeline.clips.filter((clip) => clip.motion && CARD_MOTIONS.has(clip.motion.id))
  const cardAssets = cards.map((clip) => assetByPath.get(String(clip.motion?.params?.img ?? ''))).filter(isWeb)

  /**
   * MG / Vox2 场景渲出来的片段：场景里用到的素材（保存场景时记在 params.__assetIds）也算来源。
   * 以前只认时间线上直接放的素材 —— Vox2 整片都是场景，联网找来的图全在场景里，片尾卡就成了「没有可列的来源」。
   */
  const sceneIds = [
    ...new Set(pictures.map((clip) => assetById.get(clip.assetId)?.mgScene?.id).filter((id): id is string => Boolean(id)))
  ]
  const sceneAssets: Asset[] = []
  for (const id of sceneIds) {
    const read = await window.desktop.mgSceneRead(id).catch(() => null)
    const ids = read && read.ok ? read.meta.params?.__assetIds : null
    if (!ids || typeof ids !== 'object') continue
    for (const value of Object.values(ids as Record<string, unknown>)) {
      const asset = typeof value === 'string' ? assetById.get(value) : undefined
      if (isWeb(asset)) sceneAssets.push(asset)
    }
  }
  // 出处：工程里记着的优先；老素材（出处没进工程）读文件旁的 .source.json
  const webAssets = [...new Set([...pictures.map((clip) => assetById.get(clip.assetId)).filter(isWeb), ...cardAssets, ...sceneAssets])]
  /**
   * 片尾卡脚注（版权说明 + 题材免责声明）跟着「设置 → AI 剪辑 → 角标与片尾 → 片尾卡脚注」走，默认不加。
   * 模型显式传了 note / disclaimer（用户在对话里要了）就照传的来。
   */
  const wantNote = ai.endCardNote
  /**
   * 免责声明放这张卡上（不进正片画面）：开了脚注、又没传时按会话题材带（财经「不构成投资建议」、法律「仅为普法」），传 "" 不要。
   * 用户的原话：「这个怎么可以出现在正片当中，就算要出现也是出现在资料来源的片段当中」。
   */
  const disclaimer =
    typeof args.disclaimer === 'string'
      ? args.disclaimer.trim()
      : wantNote
        ? genreDisclaimer(toolSession()?.genreId ?? getProfile().genre ?? null)
        : ''
  const lacking = webAssets.filter((asset) => !asset.webSource).map((asset) => asset.path)
  const notes: Record<string, WebMediaSourceNote> = lacking.length ? await window.desktop.webMediaSources(lacking).catch(() => ({})) : {}
  const infoOf = (asset: Asset | undefined): WebSourceInfo | null => {
    if (!isWeb(asset)) return null
    if (asset.webSource) return asset.webSource
    const note = notes[asset.path]
    return note ? sourceInfoFromNote(note) : null
  }
  const unknown = webAssets.filter((asset) => !infoOf(asset)).length

  const removed = { badges: 0, cards: 0 }
  const runs: Array<{ start: number; end: number; text: string; host: Clip }> = []
  let added = 0
  let cardInfo: Raw | null = null
  beginHistoryGroup('整理素材出处')
  try {
    // ① 角标
    if (badgeMode !== 'keep') {
      for (const clip of timeline.clips.filter(isCreditSticker)) {
        useEditor.getState().deleteClip(clip.id)
        removed.badges += 1
      }
    }
    if (badgeMode === 'unify') {
      const order = new Map(timeline.tracks.map((track, index) => [track.id, index]))
      // 配图卡自己印着来源：被卡片盖住一半以上的那段（它的虚化底图）不再挂角标
      const underCard = (clip: Clip): boolean =>
        cards.some((card) => Math.min(clipEndFrame(card), clipEndFrame(clip)) - Math.max(card.startFrame, clip.startFrame) >= clipDurationFrames(clip) * 0.5)
      const textOf = (clip: Clip): string => {
        const info = infoOf(assetById.get(clip.assetId))
        if (!info || (info.rights ?? 'restricted') === 'free' || underCard(clip)) return ''
        return badgeTextOf(info)
      }
      const bounds = [...new Set(pictures.flatMap((clip) => [clip.startFrame, clipEndFrame(clip)]))].sort((a, b) => a - b)
      for (let index = 0; index + 1 < bounds.length; index += 1) {
        const start = bounds[index]!
        const end = bounds[index + 1]!
        // 这一段最上面那层画面（轨道序号小的在上）：只给看得见的那层标来源
        const top = pictures
          .filter((clip) => clip.startFrame <= start && clipEndFrame(clip) >= end)
          .sort((a, b) => (order.get(a.trackId) ?? 0) - (order.get(b.trackId) ?? 0))[0]
        if (!top) continue
        const text = textOf(top)
        const last = runs[runs.length - 1]
        if (last && last.text === text && last.end === start) last.end = end
        else runs.push({ start, end, text, host: top })
      }
      for (const run of runs) {
        if (!run.text || run.end - run.start < fps * 0.5) continue
        const out = parseResult(
          await deps.runTool(
            'add_sticker',
            JSON.stringify({
              stickerId: 'kb-source-credit',
              clipId: run.host.id,
              startOffsetSeconds: round2((run.start - run.host.startFrame) / fps),
              durationSeconds: round2((run.end - run.start) / fps),
              params: { text: run.text, ...CREDIT_POS }
            })
          )
        )
        if (out.ok !== false) added += 1
      }
    }

    // ② 片尾资料来源卡
    for (const clip of getTimeline(useEditor.getState().project).clips.filter((item) => item.motion?.id === 'kb-source-list')) {
      useEditor.getState().deleteClip(clip.id)
      removed.cards += 1
    }
    const lines = creditLines(
      webAssets.map(infoOf).filter((info): info is WebSourceInfo => Boolean(info)),
      creditLineBudget(project.width, project.height)
    )
    // 没有可列的来源但有免责声明：照样出一张卡，只放声明（免责声明不能因此跑回正片里去）
    if (wantCard && (lines.length || disclaimer)) {
      const hasList = lines.length > 0
      const noteText = typeof args.note === 'string' ? args.note.trim() : wantNote ? '画面版权归原作者所有' : ''
      const now = useEditor.getState().project
      const tl = getTimeline(now)
      const pictureEnd = pictureEndFrame(tl, now.assets)
      const voiceEnd = tl.clips
        .filter((clip) => clip.hasAudio && (tl.tracks.find((track) => track.id === clip.trackId)?.role === 'voice' || assetById.get(clip.assetId)?.synthesized === 'tts'))
        .reduce((end, clip) => Math.max(end, clipEndFrame(clip)), 0)
      const start = Math.max(pictureEnd, voiceEnd)
      const host = [...tl.clips].filter(isPictureClip).sort((a, b) => clipEndFrame(b) - clipEndFrame(a))[0]
      if (host) {
        const durationSec = round2(clamp(num(args.durationSeconds) ?? 3.5 + lines.length * 0.25, 3, 8))
        // 标题 / 脚注贴住清单上下沿（清单行高 = 0.034 × 短边 × 1.65，按画面高折算）
        const lineH = ((0.034 * Math.min(now.width, now.height)) / Math.max(1, now.height)) * 1.65
        const listH = Math.min(0.34, lines.length * lineH)
        const out = parseResult(
          await deps.runTool(
            'add_motion',
            JSON.stringify({
              motionId: 'kb-source-list',
              clipId: host.id,
              startOffsetSeconds: round2((start - host.startFrame) / fps),
              durationSeconds: durationSec,
              params: {
                text: cutVisual(str(args.title) || (hasList ? '资料来源' : '声明'), 12),
                text2: hasList ? lines.join('\n') : cutVisual(disclaimer, 60),
                // 脚注最多两行：版权说明一行、免责声明一行
                text3: hasList ? [cutVisual(noteText, 40), cutVisual(disclaimer, 40)].filter(Boolean).join('\n') : '',
                titleY: round3(-clamp(listH / 2 + 0.07, 0.1, 0.45)),
                noteY: round3(clamp(listH / 2 + 0.06, 0.08, 0.45))
              }
            })
          )
        )
        cardInfo =
          out.ok === false
            ? { 片尾卡: `没加上：${String(out.message ?? '')}` }
            : { 片尾卡: `${round2(start / fps)} 秒起 ${durationSec} 秒（接在画面 / 旁白结束之后，导出会一起带上）`, overlayId: out.overlayId }
      }
    }
    deps.compactTracks(timelineId)
    return json({
      ok: true,
      message:
        `出处已整理：${badgeMode === 'unify' ? `来源角标 ${added} 条（${runs.filter((run) => run.text).length} 段，同一来源的相邻镜头已合并）` : badgeMode === 'remove' ? '角标全部去掉' : '角标没动'}` +
        `${wantCard ? (lines.length ? `，片尾资料来源卡 ${lines.length} 行` : disclaimer ? '，没有可列的来源，片尾卡只放免责声明' : '，没有可列的来源（时间线上没有联网素材）') : ''}`,
      ...(disclaimer && wantCard ? { 免责声明: `${disclaimer}（在片尾卡上；正片画面里不要再放）` } : {}),
      ...(wantCard && !wantNote && typeof args.note !== 'string' && typeof args.disclaimer !== 'string'
        ? { 脚注: '没加（设置里「片尾卡脚注」是关的，默认不加；用户在对话里明确要了再传 note / disclaimer）' }
        : {}),
      ...(sceneAssets.length ? { 场景里的联网素材: `${new Set(sceneAssets).size} 张（MG / 图文片场景里用到的，已列进片尾卡）` } : {}),
      ...(removed.badges ? { 删掉的旧角标: removed.badges } : {}),
      ...(removed.cards ? { 换掉的旧片尾卡: removed.cards } : {}),
      ...(lines.length ? { 片尾清单: lines } : {}),
      ...(cardInfo ?? {}),
      ...(unknown ? { 出处不明: `${unknown} 段联网素材找不到出处记录（文件旁的 .source.json 没了），清单里没列它们` } : {}),
      下一步: 'capture_preview 抓一帧有角标的镜头和片尾卡看一眼（字清不清楚、有没有压字幕）'
    })
  } finally {
    endHistoryGroup()
  }
}

// ── audit_web_footage：时间线上的联网视频逐段体检 ───────────────────────────

/**
 * 时间线上每段联网视频，用到的那一截里有没有不该出现的画面：YouTube 片尾推荐 / 自动播放的下一条视频、
 * 黑场、纯色空白（色板 / 片号卡）、录进去的 YouTube 字幕。
 *
 * 新取回来的素材在下载 / 录屏时就体检过；这个工具查的是老工程（体检加上之前取的素材）和被拉长、滑移过的片段。
 * 另外查台标 / 频道水印 / 贴边网址 / 烧进去的字幕（老素材下载时没处理过）：fix 时换成处理过的副本（见下面）。
 * fix（默认 true）：
 * - 干净的部分比片段长 → 滑移（时间线上的位置和长度不变，只换露出素材的哪一截）；
 * - 干净的部分只够一截（≥ 1 秒）→ 收到那一截，空出来的时间在「要补画面」里列出来；
 * - 不够 1 秒 → 列进「要换素材」（附那段的旁白），用 search_web_media → fetch_web_media 换。
 */
async function auditFootageTool(args: Raw, deps: WebMediaToolDeps): Promise<AgentToolResult> {
  const fix = args.fix !== false
  const project = useEditor.getState().project
  const fps = project.fps
  const timeline = getTimeline(project)
  const assetById = new Map(project.assets.map((asset) => [asset.id, asset]))
  const clips = timeline.clips
    .filter((clip) => {
      const asset = assetById.get(clip.assetId)
      return isPictureClip(clip) && !clip.hidden && asset?.kind === 'video' && Boolean(asset.webSource || /[\\/]web-media[\\/]/i.test(asset.path))
    })
    .sort((a, b) => a.startFrame - b.startFrame)
  if (!clips.length) return json({ ok: true, message: '时间线上没有联网视频素材', visualEdit: false })
  const checks = new Map<string, Awaited<ReturnType<typeof window.desktop.webMediaCheckFootage>>>()
  for (const path of [...new Set(clips.map((clip) => assetById.get(clip.assetId)?.path ?? ''))].filter(Boolean)) {
    useEditor.getState().setStatus(`正在体检联网视频素材 ${checks.size + 1}/${new Set(clips.map((clip) => clip.assetId)).size}`)
    checks.set(path, await window.desktop.webMediaCheckFootage(path).catch((error: unknown) => ({ error: String(error) })))
  }
  useEditor.getState().setStatus('')
  const speech = anchorContext(project)
  const wordsIn = (from: number, to: number): string =>
    cut(
      speech.stream.tokens
        .filter((token) => token.start < to && from < token.end)
        .map((token) => token.text)
        .join(''),
      40
    )
  const fixed: string[] = []
  const gaps: string[] = []
  const replace: Raw[] = []
  const captions: string[] = []
  let changed = 0
  for (const clip of clips) {
    const asset = assetById.get(clip.assetId)
    const check = asset ? checks.get(asset.path) : undefined
    if (!asset || !check || 'error' in check) continue
    const at = `${round2(clip.startFrame / fps)}–${round2(clipEndFrame(clip) / fps)}s`
    if ((check.captionShare ?? 0) >= 0.3) captions.push(`${at}「${wordsIn(clip.startFrame, clipEndFrame(clip))}」`)
    const useFrom = clip.inFrame / fps
    const useTo = clip.outFrame / fps
    const keep = check.keep
    if (keep && keep.fromSec <= useFrom + 0.1 && keep.toSec >= useTo - 0.1) continue
    // 体检说明是按「取素材时自动裁」写的；这里是查已经上了时间线的片段，去掉「已裁掉」那半句
    const why = check.notes.map((note) => note.replace(/[，,]\s*(这之后全部裁掉|已裁掉)$/, '')).join('；') || '画面有问题'
    const lengthSec = useTo - useFrom
    const clean = keep ? keep.toSec - keep.fromSec : 0
    if (!fix) {
      replace.push({ 时间: at, 原话: wordsIn(clip.startFrame, clipEndFrame(clip)), 问题: why })
      continue
    }
    if (keep && clean >= lengthSec) {
      // 滑移：位置和长度不动，换成干净那一截（尽量靠近原来用的位置）
      const newIn = Math.min(Math.max(useFrom, keep.fromSec), keep.toSec - lengthSec)
      const out = useEditor.getState().slipClip(clip.id, Math.round((newIn - useFrom) * fps), timeline.id)
      if (out.ok) {
        changed += 1
        fixed.push(`${at}：素材里有坏画面（${why}），已滑到素材的 ${round2(newIn)}–${round2(newIn + lengthSec)} 秒`)
        continue
      }
    }
    const lo = Math.max(useFrom, keep?.fromSec ?? Infinity)
    const hi = Math.min(useTo, keep?.toSec ?? -Infinity)
    if (keep && hi - lo >= 1) {
      // 只够一截：收到那一截（挂着的包装跟着收），空出来的地方要补画面
      const startShift = Math.round((lo - useFrom) * fps)
      const endFrame = clip.startFrame + Math.round((hi - useFrom) * fps)
      if (endFrame < clipEndFrame(clip)) await deps.runTool('trim_clip', JSON.stringify({ clipId: clip.id, edge: 'out', frame: endFrame }))
      if (startShift > 0) await deps.runTool('trim_clip', JSON.stringify({ clipId: clip.id, edge: 'in', frame: clip.startFrame + startShift }))
      changed += 1
      fixed.push(`${at}：${why}；已收到素材的 ${round2(lo)}–${round2(hi)} 秒`)
      if (startShift > 0) gaps.push(`${round2(clip.startFrame / fps)}–${round2((clip.startFrame + startShift) / fps)}s「${wordsIn(clip.startFrame, clip.startFrame + startShift)}」`)
      if (endFrame < clipEndFrame(clip)) gaps.push(`${round2(endFrame / fps)}–${round2(clipEndFrame(clip) / fps)}s「${wordsIn(endFrame, clipEndFrame(clip))}」`)
      continue
    }
    replace.push({ 时间: at, 原话: wordsIn(clip.startFrame, clipEndFrame(clip)), 问题: why, clipId: clip.id })
  }
  if (changed) deps.compactTracks(timeline.id)

  /**
   * 台标 / 频道水印 / 贴边网址 / 烧进去的字幕：新取的素材下载时就处理了，老工程里的没有。
   * fix 时主进程把素材处理成副本（写在原文件旁边，分辨率不变、不裁边框 —— 这段在时间线上的缩放和位置不用动），
   * 素材换到副本上（可撤销：原文件还在）；代理清掉，预览重新按副本出。fix:false 只报告。
   */
  const used = [...new Set(clips.map((clip) => clip.assetId))].map((id) => assetById.get(id)).filter((asset): asset is Asset => Boolean(asset))
  const cleaned: string[] = []
  const centerMarks: string[] = []
  const swaps = new Map<string, string>()
  for (const [index, asset] of used.entries()) {
    useEditor.getState().setStatus(`正在查联网视频的台标 / 水印 ${index + 1}/${used.length}`)
    const out = await window.desktop.webMediaCleanFootage({ path: asset.path, channel: asset.webSource?.author, dryRun: !fix }).catch(() => null)
    if (!out?.ok || !out.overlay) continue
    const own = clips.filter((clip) => clip.assetId === asset.id)
    const where = own
      .map((clip) => `${round2(clip.startFrame / fps)}s`)
      .slice(0, 4)
      .join('、')
    if (out.path) swaps.set(asset.id, out.path)
    if (out.overlay.erased || out.overlay.bottomCut || out.overlay.topCut) cleaned.push(`${where}：${cut(out.message, 90)}${fix && !out.path ? '（没处理成）' : ''}`)
    const first = own[0]
    if (out.overlay.centerMark && first) centerMarks.push(`${where}「${wordsIn(first.startFrame, clipEndFrame(first))}」`)
  }
  useEditor.getState().setStatus('')
  if (swaps.size) {
    beginHistoryGroup('去掉联网素材的台标 / 水印')
    try {
      useEditor.setState((state) => ({
        project: {
          ...state.project,
          assets: state.project.assets.map((asset) => {
            const next = swaps.get(asset.id)
            return next ? { ...asset, path: next, proxyPath: undefined } : asset
          })
        }
      }))
    } finally {
      endHistoryGroup()
    }
    changed += swaps.size
  }

  const problems = fixed.length + replace.length + captions.length + cleaned.length + centerMarks.length
  return json({
    ok: true,
    message: problems
      ? `体检了 ${clips.length} 段联网视频：${fixed.length} 段已修，${replace.length} 段要换素材${captions.length ? `，${captions.length} 段录进了字幕` : ''}` +
      `${cleaned.length ? `，${swaps.size || (fix ? 0 : cleaned.length)} 条素材${fix ? '去掉了' : '有'}台标 / 水印` : ''}${centerMarks.length ? `，${centerMarks.length} 条画面中间压着水印` : ''}`
      : `体检了 ${clips.length} 段联网视频，没发现片尾推荐 / 黑场 / 空白画面 / 字幕 / 台标水印`,
    ...(changed ? {} : { visualEdit: false }),
    ...(cleaned.length ? { [fix ? '去掉了台标水印' : '有台标水印']: cleaned } : {}),
    ...(centerMarks.length
      ? { 中间有水印: centerMarks, 中间水印怎么办: '画面中间的水印没法自动去（抹掉就毁了画面）：用同一句原话 search_web_media / browse_web_channel 换一段干净的' }
      : {}),
    ...(fixed.length ? { 已修: fixed } : {}),
    ...(gaps.length ? { 要补画面: gaps, 补法: '这些时间现在没有画面（黑场）：search_web_media → fetch_web_media，quote 用里面的原话' } : {}),
    ...(replace.length
      ? { 要换素材: replace, 换法: '这几段能用的画面不到 1 秒：先 delete_clip 删掉（clipId 在上面），再按原话 search_web_media → fetch_web_media 换一段' }
      : {}),
    ...(captions.length ? { 录进了字幕: captions, 字幕怎么办: '画面里有 YouTube 字幕（白字黑底）：用同一条视频重新 fetch 一次（录屏会关掉字幕），或者换一段' } : {})
  })
}

export async function runWebMediaTool(name: string, args: Raw, deps: WebMediaToolDeps): Promise<AgentToolResult | null> {
  if (name === 'audit_web_footage') return auditFootageTool(args, deps)
  if (name === 'find_footage') {
    // Vox2 图文片的会话：需求不写 kind 就找图片；写了 video 得是用户点名要过视频（见 reelSession.ts）
    const policy = reelMediaPolicy()
    return findFootageTool(args, {
      search: (req) => window.desktop.webMediaSearch(req),
      remember: rememberCandidates,
      seesImages: agentSeesImages,
      setStatus: (text) => useEditor.getState().setStatus(text),
      signal: toolSignal(),
      fetch: (fetchArgs) => fetchTool(fetchArgs, deps),
      ...(policy.reel
        ? {
          defaultKind: 'image' as const,
          ...(policy.videoAllowed ? {} : { blockVideo: reelVideoRefusal('find_footage 没找视频') })
        }
        : {})
    })
  }
  if (name === 'search_web_media') return searchTool(args)
  if (name === 'browse_web_channel') return channelTool(args)
  if (name === 'inspect_web_video') return inspectTool(args)
  if (name === 'fetch_web_media') return fetchTool(args, deps)
  if (name === 'screenshot_webpage') return screenshotTool(args, deps)
  if (name === 'web_media_setup') return setupTool(args)
  if (name === 'add_source_credits') return sourceCreditsTool(args, deps)
  return null
}
