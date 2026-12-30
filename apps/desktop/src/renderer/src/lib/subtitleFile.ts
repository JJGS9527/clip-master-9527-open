/**
 * 字幕文件（.srt / .vtt / .ass / .ssa）：素材库里的字幕素材 → 时间线上的一条条字幕。
 *
 * 字幕文件导进素材库后是一个 `kind: 'subtitle'` 的素材，`path` 是磁盘路径；
 * 时间线上的每条字幕则各自是一个 `kb-caption:` 素材（文字就是素材名，见 store 的 addSubtitleClip）。
 * 所以字幕文件不能像视频那样「放一个片段」上去 —— 那样画面上显示的是文件名。
 * 放到时间线时在这里读文件、按时间码拆成一条条字幕，交给 store 的 addSubtitleClips 一次落下。
 */
import type { Asset } from '@kb/project-schema'
import { useEditor } from '../store'
import { uiFail } from './uiLog'

export type SubtitleCue = { startMs: number; endMs: number; text: string }

/** 素材库里的字幕文件（磁盘上的 .srt / .ass…），而不是时间线上那种一条字幕一个的内置字幕素材 */
export function isSubtitleFileAsset(asset: Pick<Asset, 'kind' | 'path'> | undefined | null): boolean {
  return Boolean(asset && asset.kind === 'subtitle' && asset.path && !asset.path.startsWith('kb-'))
}

/**
 * 字节 → 文本：带 BOM 的 UTF-16 / UTF-8 按 BOM 来；没有 BOM 先按 UTF-8 严格解，
 * 解不通就当 GB18030（国内字幕站下的 SRT 很多是 GBK 编码，按 UTF-8 读出来是一片乱码）。
 */
export function decodeSubtitleBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('gb18030').decode(bytes)
  }
}

/** 「01:02:03,456」「02:03.456」「0:00:01.50」（ASS 是百分秒）→ 毫秒 */
function parseClock(raw: string): number | null {
  const match = raw.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{1,2})(?:[.,](\d+))?$/)
  if (!match) return null
  const [, h, m, s, frac] = match
  const ms = frac ? Math.round(Number(`0.${frac}`) * 1000) : 0
  return ((Number(h ?? 0) * 60 + Number(m)) * 60 + Number(s)) * 1000 + ms
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&quot;': '"', '&#39;': "'" }

/** SRT / VTT 一条的文字：去掉 <i> <font> <c.xx> 这类标签和 {\an8} 这类 ASS 风格的定位码，行内换行保留 */
function cleanCueText(lines: string[]): string {
  return lines
    .map((line) =>
      line
        .replace(/<[^>]*>/g, '')
        .replace(/\{\\[^}]*\}/g, '')
        .replace(/&(amp|lt|gt|nbsp|quot|#39);/g, (hit) => ENTITIES[hit] ?? hit)
        .trim()
    )
    .filter(Boolean)
    .join('\n')
}

/** SRT 和 WebVTT：空行分块，块里带「-->」那一行是时间，下面几行是文字（时间行前面的序号 / 标识不要） */
function parseSrtOrVtt(text: string): SubtitleCue[] {
  const cues: SubtitleCue[] = []
  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split('\n')
    const at = lines.findIndex((line) => line.includes('-->'))
    if (at < 0) continue
    const [left, right = ''] = lines[at].split('-->')
    // 右边可能跟着 VTT 的 align:start position:10% 或 SRT 的 X1:… 坐标，只取第一段
    const startMs = parseClock(left)
    const endMs = parseClock(right.trim().split(/\s+/)[0] ?? '')
    if (startMs === null || endMs === null) continue
    const body = cleanCueText(lines.slice(at + 1))
    if (body) cues.push({ startMs, endMs, text: body })
  }
  return cues
}

/** ASS / SSA：[Events] 段里的 Dialogue 行，字段顺序按 Format 行；Text 是最后一个字段（里面可以有逗号） */
function parseAss(text: string): SubtitleCue[] {
  const cues: SubtitleCue[] = []
  let format = ['layer', 'start', 'end', 'style', 'name', 'marginl', 'marginr', 'marginv', 'effect', 'text']
  let inEvents = false
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (/^\[.*\]$/.test(line)) {
      inEvents = /^\[events\]$/i.test(line)
      continue
    }
    if (!inEvents) continue
    const formatHit = line.match(/^format\s*:(.*)$/i)
    if (formatHit) {
      format = formatHit[1].split(',').map((item) => item.trim().toLowerCase())
      continue
    }
    const dialogue = line.match(/^dialogue\s*:(.*)$/i)
    if (!dialogue) continue
    const fields = dialogue[1].split(',')
    const textIndex = format.indexOf('text')
    if (textIndex < 0 || fields.length < format.length) continue
    const values = [...fields.slice(0, textIndex), fields.slice(textIndex).join(',')]
    const startMs = parseClock(values[format.indexOf('start')] ?? '')
    const endMs = parseClock(values[format.indexOf('end')] ?? '')
    if (startMs === null || endMs === null) continue
    const body = (values[textIndex] ?? '')
      .replace(/\{[^}]*\}/g, '')
      .replace(/\\[Nn]/g, '\n')
      .replace(/\\h/g, ' ')
      .split('\n')
      .map((item) => item.trim())
      .filter(Boolean)
      .join('\n')
    if (body) cues.push({ startMs, endMs, text: body })
  }
  return cues
}

/** 解析字幕文件的文本。按内容判断格式（扩展名会骗人：有的 .srt 里面是 ASS），结果按开始时间排好 */
export function parseSubtitleText(raw: string): SubtitleCue[] {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const cues = /^\s*\[script info\]/im.test(text) || /^dialogue\s*:/im.test(text) ? parseAss(text) : parseSrtOrVtt(text)
  return cues.filter((cue) => cue.endMs > cue.startMs).sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
}

/**
 * 秒 → 帧，并把同一条字幕轨上放不下的情况先理顺：
 * - 同一帧开始的几条（双语字幕常这么写）合成一条，上下两行；
 * - 和下一条有重叠的，收短到下一条开始 —— 不然落轨时会触发避让，后面整串往后错位。
 */
export function cuesToFrames(
  cues: SubtitleCue[],
  fps: number,
  baseFrame: number
): Array<{ text: string; startFrame: number; durationFrames: number }> {
  const rate = Math.max(1, fps)
  const framed = cues.map((cue) => ({
    text: cue.text,
    startFrame: baseFrame + Math.round((cue.startMs / 1000) * rate),
    endFrame: baseFrame + Math.round((cue.endMs / 1000) * rate)
  }))
  const merged: typeof framed = []
  for (const cue of framed) {
    const last = merged[merged.length - 1]
    if (last && last.startFrame === cue.startFrame) {
      last.text = `${last.text}\n${cue.text}`
      last.endFrame = Math.max(last.endFrame, cue.endFrame)
    } else merged.push({ ...cue })
  }
  return merged.map((cue, index) => {
    const next = merged[index + 1]
    const end = next ? Math.min(cue.endFrame, next.startFrame) : cue.endFrame
    return { text: cue.text, startFrame: cue.startFrame, durationFrames: Math.max(1, end - cue.startFrame) }
  })
}

/**
 * 把素材库里的一个字幕文件展开到时间线：每条字幕按文件里的时间码，整体从 `startFrame` 开始。
 *
 * - `trackId` 是一条字幕轨时就放它上面，否则放第一条字幕轨（没有就建一条）；
 * - 那条字幕轨在这段时间里已经有字幕，就另建一条字幕轨放，不和原有字幕挤在一起；
 * - 全部字幕一步撤销。结果写在状态栏里。
 */
export async function placeSubtitleFile(
  assetId: string,
  at: { startFrame: number; trackId?: string; timelineId?: string }
): Promise<{ ok: boolean; message: string; count: number }> {
  const state = useEditor.getState()
  const asset = state.project.assets.find((item) => item.id === assetId)
  const done = (ok: boolean, message: string, count = 0): { ok: boolean; message: string; count: number } => {
    useEditor.getState().setStatus(message)
    return { ok, message, count }
  }
  const timelineId = at.timelineId ?? state.project.activeTimelineId
  const initial = state.project.timelines.find(t => t.id === timelineId)
  const track = initial?.tracks.find(t => t.id === at.trackId)
  if (!initial || (at.trackId && !track)) return done(false, '找不到字幕目标时间线或轨道')
  if (!asset || !isSubtitleFileAsset(asset)) return done(false, '这不是字幕文件')
  let text: string
  try {
    const response = await fetch(window.desktop.toMediaUrl(asset.path))
    if (!response.ok) return done(false, `读不到字幕文件「${asset.name}」（可能被移走或删掉了）`)
    text = decodeSubtitleBytes(await response.arrayBuffer())
  } catch (error) {
    return done(false, uiFail('timeline', `读取字幕文件「${asset.name}」失败`, error, { path: asset.path }))
  }
  const cues = parseSubtitleText(text)
  if (!cues.length) return done(false, `「${asset.name}」里没有读到字幕（支持 SRT / VTT / ASS / SSA）`)
  const editor = useEditor.getState()
  if (state.projectEpoch !== editor.projectEpoch || !editor.project.assets.some(a => a.id === assetId && a.path === asset.path)) {
    return done(false, '工程或字幕文件已更换，未插入字幕')
  }
  const timeline = editor.project.timelines.find(t => t.id === timelineId)
  if (!timeline || (track && !timeline.tracks.some(t => t.id === track.id && t.kind === track.kind))) {
    return done(false, '目标时间线或轨道已删除，未插入字幕')
  }
  const target = track
  const result = editor.addSubtitleClips(cuesToFrames(cues, editor.project.fps, Math.max(0, Math.round(at.startFrame))), {
    timelineId,
    ...(target?.kind === 'subtitle' ? { trackId: target.id } : {}),
    newTrackIfBusy: true,
    label: `导入字幕「${asset.name}」`
  })
  if (!result.ok) return done(false, `导入字幕「${asset.name}」失败：${result.message}`)
  return done(true, `已从「${asset.name}」导入 ${result.clipIds.length} 条字幕${result.newTrack ? '（原字幕轨这段时间已有字幕，放在了新建的字幕轨上）' : ''}`, result.clipIds.length)
}
