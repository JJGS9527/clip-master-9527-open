/**
 * 微信聊天剪辑（make_wechat_chat）：不露脸口播的整段剪辑做成一屏微信聊天。
 *
 * 画面是预览引擎的内置动效 chat-wechat（packages/preview-engine/src/motionLib/chat/）：整屏不透明，预览和导出同一条管线；
 * 图片 / 视频消息的画面由引擎按动效报的「哪个素材的哪一秒」解好（MotionAssetDef.media），视频就在消息框里播。
 * 这个工具管时间线上的那一半：
 *
 * 1. 收消息：字幕一句一条，变成左边对方发来的消息（出现时刻 = 字幕开始）；插进来的图片 / 视频（画面轨上的片段，口播人像除外）
 *    变成右边我发出的图片 / 视频消息 —— 比原来的位置早 lead 秒出现、开播（镜头还没到它就已经在播），素材和原来对得一帧不差；
 * 2. 聊天片段放在最上面一条新的画面轨，从第一条消息前一点铺到最后；收进聊天的字幕和画面片段打上隐藏（还在时间线上，
 *    以后改了字幕 / 换了素材再调一次就重新收一遍）。带声音的画面不隐藏（声音照常放，画面被聊天盖住）；
 * 3. 每条消息一声提示音（收到 / 发出），按同一份时刻合成挂在聊天片段上（clip.sound，跟着片段走）。
 *
 * 再调一次 = 修改同一个聊天片段（只传要改的）；mode:"remove" = 撤掉聊天、把收进去的片段放回来。
 */
import {
  clipEndFrame,
  createId,
  getTimeline,
  insertTrackOfKind,
  isPassthroughAsset,
  mapTimeline,
  syncTimelineTracks,
  type Asset,
  type Clip,
  type Project,
  type Timeline
} from '@kb/project-schema'
import {
  CHAT_DEFAULTS,
  CHAT_ID,
  CHAT_LAYOUTS,
  CHAT_THEMES,
  chatPushWindows,
  compactMotionParams,
  mergeMotionParams,
  motionAssetById,
  motionPath,
  parseChatMsgs,
  previewLog,
  stringifyChatMsgs,
  type ChatMsg,
  type MotionValues
} from '@kb/preview-engine'
import type { MgSoundCue } from '../../../shared/mgScene'
import { toolEditor as useEditor } from '../store'
import type { AgentToolResult } from './agentTools'
import { completeAssets } from './completeAsset'
import { renderSceneSound } from './mgSound'
import { SFX_ENGINE_VERSION } from './sfx/engine'
import { hashString } from './sfx/rng'

type Raw = Record<string, unknown>
type ClipSound = NonNullable<Clip['sound']>

export const CHAT_TOOL_NAMES: ReadonlySet<string> = new Set(['make_wechat_chat'])

/** 工具挂上去的提示音的 key 前缀（motionSound 的自动配音只认它自己的 ms 前缀，不会把这段摘掉） */
export const CHAT_SOUND_PREFIX = 'wxchat-'

const json = (value: unknown): AgentToolResult => ({ content: JSON.stringify(value) })
const fail = (message: string, extra?: Raw): AgentToolResult => json({ ok: false, message, ...(extra ?? {}) })
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : '')
const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : undefined
const r2 = (v: number): number => Math.round(v * 100) / 100
const chars = (s: string): string[] => Array.from(s)

const assetOf = (project: Project, clip: Clip): Asset | undefined => project.assets.find((a) => a.id === clip.assetId)
const isChat = (clip: Clip): boolean => clip.motion?.id === CHAT_ID

/** id / 中文名 / 别名 → 选项 id；认不出 = null */
function pickId(raw: string, options: ReadonlyArray<readonly [string, string]>, aliases: Record<string, string> = {}): string | null {
  const text = raw.trim()
  if (!text) return null
  const low = text.toLowerCase()
  for (const [id, label] of options) if (id.toLowerCase() === low || label === text) return id
  for (const [alias, id] of Object.entries(aliases).sort((a, b) => b[0].length - a[0].length)) if (low.includes(alias.toLowerCase())) return id
  return null
}

const THEME_ALIASES: Record<string, string> = { 浅: 'light', 白: 'light', 亮: 'light', 默认: 'light', 深: 'dark', 暗: 'dark', 黑: 'dark', 夜间: 'dark' }
const LAYOUT_ALIASES: Record<string, string> = { 自动: 'auto', 手机: 'phone', 竖: 'phone', 电脑: 'desktop', pc: 'desktop', 桌面: 'desktop', 窗口: 'desktop', 横: 'desktop' }

// ── 收消息 ──────────────────────────────────────────────────────────

/** 一段画面（视频 / 图片，不是效果、动效、贴纸、字幕、纯音频） */
function isPicture(project: Project, clip: Clip): boolean {
  const asset = assetOf(project, clip)
  return Boolean(asset && clip.hasVideo && !isPassthroughAsset(asset) && (asset.kind === 'video' || asset.kind === 'image'))
}

/** 口播人像（带转写的那段画面）：它是「说话的人」，不算插进来的素材 */
function isNarration(project: Project, clip: Clip): boolean {
  return Boolean(assetOf(project, clip)?.transcript?.words.length)
}

const audible = (clip: Clip): boolean => clip.hasAudio && (clip.volume ?? 1) > 0.01

type Source = { clip: Clip; kind: 'text' | 'picture' | 'other'; text?: string; asset?: Asset }

/**
 * 时间线上哪些片段收进聊天：字幕轨上的字幕（变成左边的文字消息）、画面轨上的视频 / 图片（变成右边的图片 / 视频消息）。
 * 已经被这个工具隐藏的（owned）照样收；用户自己隐藏的不收。字幕轨上的其它东西（图片字幕之类）也收走藏起来：
 * 字幕轨画在所有画面轨上面，不藏会压在聊天上。
 */
function collectSources(project: Project, timeline: Timeline, owned: ReadonlySet<string>): Source[] {
  const out: Source[] = []
  for (const clip of timeline.clips) {
    if (isChat(clip)) continue
    if (clip.hidden && !owned.has(clip.id)) continue
    const track = timeline.tracks.find((t) => t.id === clip.trackId)
    if (!track || track.kind === 'audio') continue
    const asset = assetOf(project, clip)
    if (!asset) continue
    if (track.kind === 'subtitle') {
      if (asset.kind === 'subtitle') {
        const text = asset.name.replace(/\s+/g, ' ').trim()
        out.push(text ? { clip, kind: 'text', text, asset } : { clip, kind: 'other', asset })
      } else if (clip.hasVideo) out.push({ clip, kind: 'other', asset })
      continue
    }
    if (isPicture(project, clip) && !isNarration(project, clip)) out.push({ clip, kind: 'picture', asset })
  }
  return out.sort((a, b) => a.clip.startFrame - b.clip.startFrame)
}

const SENTENCE_END = /[。！？!?…；;]$/

/** 挨得很近的几条短字幕并成一条消息（merge:true）：间隔 ≤ 0.3 秒、合起来不超过 22 个字、前一条不是句末 */
function mergeCues(cues: Array<{ at: number; end: number; text: string }>): Array<{ at: number; end: number; text: string }> {
  const out: Array<{ at: number; end: number; text: string }> = []
  for (const cue of cues) {
    const prev = out[out.length - 1]
    if (prev && cue.at - prev.end <= 0.3 && chars(prev.text + cue.text).length <= 22 && !SENTENCE_END.test(prev.text)) {
      const joint = /[A-Za-z0-9]$/.test(prev.text) && /^[A-Za-z0-9]/.test(cue.text) ? ' ' : '，'
      prev.text = `${prev.text}${joint}${cue.text}`
      prev.end = cue.end
    } else out.push({ ...cue })
  }
  return out
}

// ── 头像 ────────────────────────────────────────────────────────────

const IMAGE_EXT = /\.(png|jpe?g|webp|gif|bmp)$/i

/** AI 写的 SVG 头像 → 512×512 PNG（img 里解 SVG 不会跑脚本），写进工程缓存 → 导入成图片素材 */
async function svgAvatar(svg: string, side: 'l' | 'r', fps: number): Promise<{ path?: string; error?: string }> {
  let markup = svg.trim()
  if (!/^<svg[\s>]/i.test(markup)) return { error: 'SVG 要以 <svg 开头' }
  if (markup.length > 200_000) return { error: 'SVG 太大（超过 200KB）' }
  if (!/xmlns\s*=/.test(markup)) markup = markup.replace(/^<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"')
  const img = new Image()
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`
  try {
    await img.decode()
  } catch {
    return { error: 'SVG 解析不了（检查标签有没有闭合、有没有 viewBox）' }
  }
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return { error: '画布不可用' }
  const w = img.naturalWidth || size
  const h = img.naturalHeight || size
  const s = Math.max(size / w, size / h)
  ctx.drawImage(img, (size - w * s) / 2, (size - h * s) / 2, w * s, h * s)
  const dataBase64 = canvas.toDataURL('image/png').split(',')[1] ?? ''
  const stem = `微信头像-${side === 'l' ? '左' : '右'}-${hashString(markup).toString(36)}`
  // 同一个 SVG 已经转过、在素材库里了：直接用（不然每调一次就多一张一模一样的图）
  const have = useEditor.getState().project.assets.find((a) => a.kind === 'image' && a.path.replace(/\\/g, '/').split('/').pop()?.startsWith(stem))
  if (have) return { path: have.path }
  const name = `${stem}.png`
  const written = await window.desktop.storageWriteFile({ category: 'aiImage', name, dataBase64 })
  if (!written.ok || !written.path) return { error: `头像落盘失败：${written.message}` }
  return importImage(written.path, fps)
}

/** 本地图片文件 → 图片素材（已经在素材库里的直接用） */
async function importImage(path: string, fps: number): Promise<{ path?: string; error?: string }> {
  const have = useEditor.getState().project.assets.find((a) => a.kind === 'image' && a.path === path)
  if (have) return { path: have.path }
  const raw = await window.desktop.importMediaPaths([path], fps)
  const assets = await completeAssets(raw.assets, fps)
  const image = assets.find((a) => a.kind === 'image')
  if (!image) return { error: `导入不了这张图：${raw.errors[0] ?? path}` }
  useEditor.getState().addAssets([image])
  return { path: image.path }
}

/** avatarLeft / avatarRight：素材 id / 本地图片路径 / "none"；avatarLeftSvg / avatarRightSvg：AI 写的 SVG */
async function resolveAvatar(raw: unknown, svg: unknown, side: 'l' | 'r', fps: number): Promise<{ path?: string; clear?: boolean; error?: string } | null> {
  const svgText = typeof svg === 'string' ? svg.trim() : ''
  if (svgText) return svgAvatar(svgText, side, fps)
  const text = str(raw)
  if (!text) return null
  if (/^(none|无|不要|默认|清除)$/i.test(text)) return { clear: true }
  const project = useEditor.getState().project
  const byId = project.assets.find((a) => a.id === text)
  if (byId) return byId.kind === 'image' ? { path: byId.path } : { error: `素材 ${text} 不是图片` }
  if (!IMAGE_EXT.test(text)) return { error: `「${text}」不是图片文件（png / jpg / webp），也不是素材 id` }
  return importImage(text, fps)
}

// ── 提示音（挂在聊天片段上）────────────────────────────────────────

/** 每条消息一声：左边（收到）轻一点的「嘟」，右边（发出）带一点上扬的「嗖」 */
function soundCues(msgs: ChatMsg[], gainDb: number): MgSoundCue[] {
  return msgs.slice(0, 230).map((m, i) =>
    m.side === 'l'
      ? { id: 'message-in', at: Math.round(m.at * 1000) / 1000, gain: gainDb, align: 'start', variation: 0.15, seed: 31 + i, timed: true }
      : { id: 'message-out', at: Math.round(m.at * 1000) / 1000, gain: gainDb - 1, align: 'start', variation: 0.15, seed: 57 + i, timed: true }
  )
}

async function renderChatSound(cues: MgSoundCue[], D: number): Promise<{ sound: ClipSound | null; message?: string; report?: string }> {
  if (!cues.length) return { sound: null, message: '没有消息' }
  const durationSec = r2(D)
  const { wav, report } = await renderSceneSound({ cues, music: null }, durationSec)
  if (!wav) return { sound: null, message: report.问题?.join('；') || '没有能响的音效' }
  const key = `${CHAT_SOUND_PREFIX}${hashString(JSON.stringify({ v: SFX_ENGINE_VERSION, cues, durationSec })).toString(36)}`
  const written = await window.desktop.writeGeneratedAudio(key, wav, 'sfxRender')
  if (!written.ok || !written.path) return { sound: null, message: `声音落盘失败：${written.message}` }
  return { sound: { path: written.path, durationSec, key }, report: `${report.音效点.length} 声，响度 ${report.响度LUFS} LUFS` }
}

// ── 主流程 ──────────────────────────────────────────────────────────

const NUM_KEYS: Array<[string, string]> = [
  ['zoom', 'zoom'],
  ['move', 'move'],
  ['fontScale', 'fontScale']
]
const TEXT_KEYS: Array<[string, string, number]> = [
  ['title', 'title', 16],
  ['nameLeft', 'nameL', 12],
  ['nameRight', 'nameR', 12],
  ['clock', 'clock', 8],
  ['stamp', 'stamp', 16],
  ['unread', 'unread', 4]
]

async function makeWechatChat(args: Raw): Promise<AgentToolResult> {
  const def = motionAssetById(CHAT_ID)
  if (!def) return fail('预览引擎里没有微信聊天剪辑（chat-wechat）：程序版本不对，重装一下')
  const state = useEditor.getState()
  const project = state.project
  const fps = Math.max(1, project.fps)
  const idArg = str(args.clipId)
  const timeline = idArg ? project.timelines.find((tl) => tl.clips.some((c) => c.id === idArg)) ?? getTimeline(project) : getTimeline(project)
  const existing = (idArg ? timeline.clips.find((c) => c.id === idArg && isChat(c)) : undefined) ?? timeline.clips.filter(isChat).sort((a, b) => a.startFrame - b.startFrame)[0]
  if (idArg && !timeline.clips.some((c) => c.id === idArg)) return fail(`找不到片段 ${idArg}（read_timeline 看一下现在的片段 id）`)
  const values: MotionValues = mergeMotionParams(def, existing?.motion?.params)
  const owned = new Set(String(values.owned || '').split(',').filter(Boolean))
  const dryRun = args.dryRun === true
  const notes: string[] = []

  // 撤掉聊天：收进去的片段放回来
  if (str(args.mode) === 'remove') {
    if (!existing) return fail('时间线上没有微信聊天片段')
    const clips = timeline.clips.filter((c) => c.id !== existing.id).map((c) => (owned.has(c.id) ? { ...c, hidden: false } : c))
    useEditor.setState({ project: mapTimeline(project, timeline.id, (item) => syncTimelineTracks({ ...item, clips })) })
    return json({ ok: true, message: `微信聊天撤掉了，${owned.size} 段字幕 / 画面放回原来的样子` })
  }

  // ① 收消息
  const sources = collectSources(project, timeline, owned)
  const texts = sources.filter((s) => s.kind === 'text')
  if (!texts.length) {
    return fail('时间线上没有字幕：聊天的左边消息就是一句句字幕。先配好字幕（add_subtitles_from_transcript，或 generate_voiceover 自动带字幕）再做')
  }
  const lead = Math.min(1, Math.max(0, num(args.lead) ?? (typeof values.lead === 'number' ? values.lead : CHAT_DEFAULTS.lead)))
  values.lead = lead
  const pictures = sources.filter((s) => s.kind === 'picture')
  const allClips = sources.map((s) => s.clip)
  const startF = Math.max(0, Math.min(...allClips.map((c) => c.startFrame)) - Math.round(0.4 * fps))
  // 收尾：最后一条字幕 / 画面 / 配音结束（配音比字幕长一点时跟着配音走）
  let endF = Math.max(...allClips.map(clipEndFrame))
  for (const clip of timeline.clips) {
    const track = timeline.tracks.find((t) => t.id === clip.trackId)
    const asset = assetOf(project, clip)
    if (track?.kind !== 'audio' || !asset) continue
    const voice = track.role === 'voice' || asset.synthesized === 'tts' || Boolean(asset.transcript?.words.length)
    if (voice && clip.startFrame < endF) endF = Math.max(endF, clipEndFrame(clip))
  }
  endF += Math.round(0.4 * fps)
  const S = startF / fps
  const D = (endF - startF) / fps
  const rel = (frame: number): number => frame / fps - S

  let cues = texts.map((s) => ({ at: rel(s.clip.startFrame), end: rel(clipEndFrame(s.clip)), text: s.text ?? '' }))
  const merge = typeof args.merge === 'boolean' ? args.merge : values.merge === true
  values.merge = merge
  if (merge) cues = mergeCues(cues)
  const msgs: ChatMsg[] = cues.map((cue) => ({ side: 'l', at: Math.max(0, cue.at), text: chars(cue.text).slice(0, 200).join('') }))
  const audibleKept: string[] = []
  let videos = 0
  let images = 0
  for (const src of pictures) {
    const clip = src.clip
    const asset = src.asset as Asset
    const start = rel(clip.startFrame)
    const end = rel(clipEndFrame(clip))
    const post = Math.max(0, start - lead)
    if (asset.kind === 'video') {
      // 素材和原来对得一帧不差：第 t 秒画素材里的 入点 + (t − 原起点)；提前出现的那一小段素材不够就先停在第一帧
      const inSec = clip.inFrame / fps
      const play = Math.max(post, start - inSec)
      msgs.push({ side: 'r', at: post, asset: asset.id, media: 'video', w: asset.width, h: asset.height, play, from: inSec + (play - start), dur: Math.max(0.1, end - play) })
      videos += 1
    } else {
      msgs.push({ side: 'r', at: post, asset: asset.id, media: 'image', w: asset.width, h: asset.height })
      images += 1
    }
    if (audible(clip)) audibleKept.push(asset.name)
  }
  msgs.sort((a, b) => a.at - b.at)
  values.msgs = stringifyChatMsgs(msgs)
  const parsed = parseChatMsgs(values.msgs)
  if (audibleKept.length) notes.push(`有 ${audibleKept.length} 段画面带声音（${[...new Set(audibleKept)].slice(0, 4).join('、')}）：没隐藏，声音照常放、画面被聊天盖住；在聊天里是静音的视频消息`)
  if (!pictures.length) notes.push('时间线上没有插入的图片 / 视频：聊天里只有左边的文字消息。要右边的画面消息，先把素材放上画面轨再调一次')

  // ② 外观参数
  for (const [arg, key, max] of TEXT_KEYS) {
    if (arg in args && args[arg] !== undefined && args[arg] !== null) values[key] = chars(str(args[arg])).slice(0, max).join('')
  }
  const themeRaw = str(args.theme)
  if (themeRaw) {
    const id = pickId(themeRaw, CHAT_THEMES, THEME_ALIASES)
    if (!id) return fail(`theme="${themeRaw}" 不认识：light 浅色 / dark 深色`)
    values.theme = id
  }
  const layoutRaw = str(args.layout)
  if (layoutRaw) {
    const id = pickId(layoutRaw, CHAT_LAYOUTS, LAYOUT_ALIASES)
    if (!id) return fail(`layout="${layoutRaw}" 不认识：auto 按画幅 / phone 手机 / desktop 电脑版`)
    values.layout = id
  }
  for (const [arg, key] of NUM_KEYS) {
    const v = num(args[arg])
    if (v === undefined) continue
    const spec = def.ownParams?.find((p) => p.key === key)
    const out = Math.min(spec?.max ?? Number.POSITIVE_INFINITY, Math.max(spec?.min ?? Number.NEGATIVE_INFINITY, v))
    if (out !== v) notes.push(`${arg}=${v} 超出范围，按 ${out}`)
    values[key] = out
  }
  if (typeof args.pop === 'boolean') values.pop = args.pop
  for (const [arg, svgArg, key, side] of [
    ['avatarLeft', 'avatarLeftSvg', 'avatarL', 'l'],
    ['avatarRight', 'avatarRightSvg', 'avatarR', 'r']
  ] as const) {
    if (dryRun) continue
    const got = await resolveAvatar(args[arg], args[svgArg], side, fps)
    if (!got) continue
    if (got.error) return fail(`${side === 'l' ? '左边' : '右边'}头像：${got.error}`)
    values[key] = got.clear ? '' : got.path ?? ''
  }
  values.x = 0
  values.y = 0
  values.scale = 1

  const aspect = project.width / Math.max(1, project.height)
  const layoutId = String(values.layout || 'auto')
  const ui = layoutId === 'phone' || (layoutId === 'auto' && aspect < 1.2) ? '手机微信' : '电脑版微信窗口'
  const hideIds = sources.filter((s) => !(s.kind === 'picture' && audible(s.clip))).map((s) => s.clip.id)
  const firstMedia = parsed.findIndex((m) => m.asset)
  const abs = (t: number): number => r2(S + t)
  // 和动效画的时候同一份：只有左右换边的那几段推近
  const pushes = chatPushWindows(parsed, D, { move: num(values.move) ?? CHAT_DEFAULTS.move })
  const zoomTo = num(values.zoom) ?? CHAT_DEFAULTS.zoom
  const camera =
    zoomTo <= 1.0001
      ? `每条消息移过去 ${r2(Number(values.move))} 秒，不推近（zoom=1）`
      : `每条消息移过去 ${r2(Number(values.move))} 秒；只有左右换边时推近到 ${r2(zoomTo)} 倍再退回正常，共 ${pushes.length} 处` +
      `（${pushes.slice(0, 6).map((w) => `${abs(w.s)}s`).join('、')}${pushes.length > 6 ? '…' : ''}）；同一边接着说只移不推`
  const plan = {
    位置: `${r2(S)}–${r2(S + D)}s（${r2(D)} 秒），最上面一条画面轨`,
    界面: `${ui}（${String(values.theme) === 'dark' ? '深色' : '浅色'}）`,
    消息: `左边文字 ${parsed.filter((m) => !m.asset).length} 条（字幕${merge ? '，挨得近的短句并成一条' : '一句一条'}）、右边视频 ${videos} 条 / 图片 ${images} 条（比原来早 ${r2(lead)} 秒出现、开播）`,
    收进聊天: `${hideIds.length} 段字幕 / 画面打上隐藏（还在时间线上，再调一次会重新收）`,
    镜头: camera,
    开头几条: parsed.slice(0, 5).map((m) => `${abs(m.at)}s ${m.side === 'l' ? '左' : '右'} ${m.text ?? (m.media === 'video' ? '[视频]' : '[图片]')}`)
  }
  if (dryRun) return json({ ok: true, dryRun: true, message: '只是方案，工程没动：确认后去掉 dryRun 再调一次', ...plan, ...(notes.length ? { 提醒: notes } : {}) })

  // ③ 改时间线：聊天片段（新建在最上面一条画面轨 / 改原来那个）+ 收进去的片段打隐藏
  const before = useEditor.getState().project
  const tlNow = getTimeline(before, timeline.id)
  let tracks = tlNow.tracks
  let assets = before.assets
  const N = Math.max(1, endF - startF)
  const hide = new Set(hideIds)
  values.owned = hideIds.join(',')
  const params = compactMotionParams(def, values)
  let chatId = existing?.id ?? ''
  let clips = tlNow.clips.map((c) => {
    if (hide.has(c.id)) return c.hidden ? c : { ...c, hidden: true }
    // 上次收进去、这次不收了（删了 / 换成带声音的）：放回来
    if (owned.has(c.id) && c.hidden) return { ...c, hidden: false }
    return c
  })
  if (existing) {
    clips = clips.map((c) => (c.id === existing.id ? { ...c, startFrame: startF, inFrame: 0, outFrame: N, motion: { id: CHAT_ID, durationFrames: N, params } } : c))
  } else {
    const path = motionPath(CHAT_ID)
    let asset = assets.find((a) => a.path === path)
    if (!asset) {
      asset = { id: createId('asset'), path, name: def.name, kind: 'motion', durationSec: def.durationFrames / fps, durationFrames: def.durationFrames, hasAudio: false }
      assets = [...assets, asset]
    }
    const made = insertTrackOfKind(tracks, 'video')
    tracks = made.tracks
    const clip: Clip = {
      id: createId('clip'),
      assetId: asset.id,
      trackId: made.track.id,
      startFrame: startF,
      inFrame: 0,
      outFrame: N,
      volume: 1,
      opacity: 1,
      hasVideo: true,
      hasAudio: false,
      motion: { id: CHAT_ID, durationFrames: N, params }
    }
    clips = [...clips, clip]
    chatId = clip.id
  }
  useEditor.setState({ project: { ...mapTimeline(before, timeline.id, (item) => syncTimelineTracks({ ...item, tracks, clips })), assets } })

  // ④ 提示音
  let soundNote = '关（sfx:false）'
  if (args.sfx === false) useEditor.getState().patchClip(chatId, { sound: undefined }, timeline.id)
  else {
    const gain = Math.min(6, Math.max(-30, num(args.sfxGain) ?? -12))
    const rendered = await renderChatSound(soundCues(parsed, gain), D)
    if (rendered.sound) {
      useEditor.getState().patchClip(chatId, { sound: rendered.sound }, timeline.id)
      soundNote = `每条消息一声（左边收到、右边发出），挂在聊天片段上：${rendered.report ?? ''}`
    } else soundNote = `没配上：${rendered.message ?? '未知原因'}`
  }

  useEditor.getState().selectClip(chatId)
  const finalTl = getTimeline(useEditor.getState().project, timeline.id)
  const placed = finalTl.clips.find((c) => c.id === chatId)
  const laneName = placed ? finalTl.tracks.find((t) => t.id === placed.trackId)?.name : undefined
  const pick = (i: number): number | null => (i >= 0 && i < parsed.length ? abs(Math.min(D - 0.05, parsed[i].at + 0.9)) : null)
  // 第一处推近推到位的那一刻（看推近后字读不读得清）
  const pushPeak = zoomTo > 1.0001 && pushes.length ? abs(Math.min(D - 0.05, pushes[0].s + Math.min(0.6, (pushes[0].e - pushes[0].s) / 2))) : null
  const captureTimes = [pick(0), pick(firstMedia), pushPeak, pick(Math.floor(parsed.length / 2)), pick(parsed.length - 1)]
    .filter((v): v is number => v !== null)
    // 挨得太近（不到 0.3 秒）的只留一个：第一条视频消息往往就是第一处推近
    .filter((v, i, all) => all.findIndex((u) => Math.abs(u - v) < 0.3) === i)
  previewLog.info('agent', '微信聊天剪辑落地', { chatId, messages: parsed.length, videos, images, frames: N, firstRun: !existing })
  return json({
    ok: true,
    message: existing
      ? '微信聊天改好了（同一个片段，消息按现在的字幕和画面重新收了一遍）'
      : `微信聊天做好了：${parsed.length} 条消息，镜头一条条跟过去，左右换边的 ${zoomTo > 1.0001 ? pushes.length : 0} 处推近一下再退回`,
    clipId: chatId,
    ...(laneName ? { 轨道: laneName } : {}),
    ...plan,
    提示音: soundNote,
    抓帧: { timesSec: [...new Set(captureTimes)], 看什么: '消息出现的位置和推近后读不读得清、视频消息在不在播（不是灰块）、头像、标题栏的名字' },
    ...(notes.length ? { 提醒: notes } : {})
  })
}

/** agentTools 分派进来：不是这组工具返回 null */
export async function runChatTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (name !== 'make_wechat_chat') return null
  try {
    return await makeWechatChat(args)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    previewLog.warn('agent', '微信聊天剪辑失败', { message })
    return fail(`微信聊天没做成：${message}`)
  }
}
