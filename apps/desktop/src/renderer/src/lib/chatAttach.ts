/**
 * 往 AI 对话输入框里放东西：时间线合成帧、磁盘上的图片 / 视频 / 文档、剪贴板截图和长文本。
 *
 * 入口分散在各处（时间线右键、对话框粘贴 / 拖入、封面窗口…），规则只写这一份：
 * - 图片一律缩到最长边 1600 以内再编码 —— 原图 4K PNG 的 base64 有十几 MB，
 *   模型那边也会先缩，白白拖慢上传；
 * - 视频只附路径，由 AI 调工具按间隔抽帧去看（整段 base64 塞进上下文不现实）；
 * - 附完就把对话窗口打开，让用户看得见东西放进去了。
 *
 * ## 附件落点（sink）
 *
 * 读文件、缩图、读文档这套规则不止剪辑对话用：动效设计窗口也要附图、附文档。
 * 两边的差别只在「附到哪个输入框」和几条落点自己的规矩上，所以落点做成可注入的 `ChatAttachSink`，
 * **不传就是剪辑对话**（useAgent），剪辑对话的行为和以前逐字一致。动效设计的落点见
 * `store/motionDesignStore.ts` 的 `motionAttachSink`，它和这里的差别：
 * - 没有抽帧工具：视频在附件阶段就均匀抽几帧当图附上（不给 `attachVideoPath`）；
 * - 附图要能直接用进动效：图片存一份到工程缓存，把可引用的路径一起交给模型（`keepImageFiles`）；
 * - 附件就是在那个窗口里附的，不用再去打开剪辑对话窗口（不给 `reveal`）。
 */

import { useEditor } from '../store'
import { MAX_DRAFT_IMAGES, MAX_DRAFT_TEXTS, useAgent, type AgentDraftFile, type AgentDraftImage, type AgentDraftText } from '../store/agentStore'
import { captureCompositeFrame, compositeFrameLabel, loadImageBlob, loadImageFile } from './compositeFrame'
import { grantMedia } from './mediaGrant'
import { uiAction, uiWarn } from './uiLog'
import { openWindow } from './windowOpeners'

/** 附图的最长边。和 capture_preview 的 720 不同：这是用户主动给的图，细节更重要。 */
const ATTACH_MAX_SIDE = 1600
/** 合成帧给 AI 看，1280 足够看清字幕和包装细节 */
const FRAME_MAX_SIDE = 1280

const VIDEO_EXT = /\.(mp4|mov|m4v|mkv|webm|avi|flv|wmv|mts|m2ts|ts|3gp|mpg|mpeg)$/i
const IMAGE_EXT = /\.(png|jpe?g|webp|bmp|gif|tiff?|avif)$/i
/** 音频：只附路径，由 AI 调工具去处理（克隆音色 clone_voice、导入素材…） */
const AUDIO_EXT = /\.(wav|mp3|m4a|aac|flac|ogg|opus|wma|aif|aiff)$/i

export function fileKindOf(path: string): 'video' | 'image' | 'audio' | null {
  if (VIDEO_EXT.test(path)) return 'video'
  if (AUDIO_EXT.test(path)) return 'audio'
  if (IMAGE_EXT.test(path)) return 'image'
  return null
}

function baseName(path: string): string {
  return path.split(/[\\/]/).pop() || path
}

function reveal(): void {
  // 窗口已经开着时 openWindow 只是把它提到前面，不会重建
  openWindow('chat')
}

export type ChatAttachResult = { ok: boolean; message: string }

/** 附进输入框的一张图。`sourcePath` = 能在动效里直接引用的文件路径（只有 keepImageFiles 的落点会给） */
export type ChatAttachImage = Omit<AgentDraftImage, 'id'> & { sourcePath?: string }

/** 附件落在哪个输入框、按什么规矩附。见文件头「附件落点」。 */
export type ChatAttachSink = {
  /** 状态栏提示里怎么称呼这个输入框：「对话输入框」「动效设计输入框」 */
  where: string
  maxImages: number
  maxTexts: number
  imageCount: () => number
  textCount: () => number
  attachImage: (image: ChatAttachImage) => ChatAttachResult
  attachText: (text: Omit<AgentDraftText, 'id'>) => ChatAttachResult
  /**
   * 视频只附路径（剪辑对话：AI 有抽帧工具，按需去看）。
   * 不给 = 这个落点没有抽帧工具，附件阶段就均匀抽几帧当图附上（见 attachVideoFrames）。
   */
  attachVideoPath?: (file: Omit<AgentDraftFile, 'id'>) => ChatAttachResult
  /** GIF 要不要按视频附（学习复刻要逐帧看动画，只附第一帧什么都学不到） */
  gifAsVideo?: () => boolean
  /**
   * 附图要不要带上可引用的文件路径：动效设计要把用户给的 logo / 产品图直接放进 image 图层。
   * 粘贴的截图没有文件，先存一份；磁盘上的图也存一份到工程缓存，理由见 keepImageFile。
   */
  keepImageFiles?: boolean
  /** 附完之后做什么（剪辑对话：把对话窗口打开） */
  reveal?: () => void
}

/** 剪辑对话（AI 对话窗口）的落点：不传 sink 时一律用它，行为和抽成落点之前完全一样。 */
export function agentAttachmentSink(id = useAgent.getState().activeChatId): ChatAttachSink {
  const epoch = useEditor.getState().projectEpoch
  const current = (): boolean => epoch === useEditor.getState().projectEpoch
  const stale = { ok: false, message: '原工程已关闭，已取消添加附件' }
  return {
    where: '对话输入框', maxImages: MAX_DRAFT_IMAGES, maxTexts: MAX_DRAFT_TEXTS,
    imageCount: () => useAgent.getState().draftFor(id)?.draftImages.length ?? 0,
    textCount: () => useAgent.getState().draftFor(id)?.draftTexts.length ?? 0,
    attachImage: ({ sourcePath: _sourcePath, ...image }) => current() ? useAgent.getState().attachDraftImage(image, id) : stale,
    attachText: (text) => current() ? useAgent.getState().attachDraftText(text, id) : stale,
    attachVideoPath: (file) => current() ? useAgent.getState().attachDraftFile(file, id) : stale,
    gifAsVideo: () => useAgent.getState().chats.find((chat) => chat.id === id)?.mode === 'learn',
    reveal: () => { if (current() && id === useAgent.getState().activeChatId) reveal() }
  }
}

/**
 * 渲染时间线某一帧的合成画面并放进对话输入框。
 *
 * @returns 给状态栏的一句话
 */
export async function sendCompositeFrameToChat(options: { timelineId?: string; frame?: number } = {}): Promise<string> {
  const sink = agentAttachmentSink()
  if (sink.imageCount() >= MAX_DRAFT_IMAGES) {
    return `对话输入框里已经有 ${MAX_DRAFT_IMAGES} 张图了，先删掉几张再加`
  }
  uiAction('chatAttach', '提取合成帧到对话输入框', { frame: options.frame ?? '(播放头)' })
  const shot = await captureCompositeFrame({
    timelineId: options.timelineId,
    frame: options.frame,
    maxSide: FRAME_MAX_SIDE,
    mime: 'image/jpeg',
    quality: 0.86
  })
  if (!shot.ok) {
    uiWarn('chatAttach', '合成帧没取到', { message: shot.message })
    return shot.message
  }
  const fps = Math.max(1, useEditor.getState().project.fps)
  const label = `${compositeFrameLabel(shot, fps)}的合成画面`
  const attached = sink.attachImage({
    mime: shot.mime,
    data: shot.data,
    label,
    width: shot.width,
    height: shot.height
  })
  if (!attached.ok) return attached.message
  sink.reveal?.()
  return `已把 ${label} 放进对话输入框${shot.notes.length ? `（${shot.notes.join('；')}）` : ''}`
}

/**
 * 磁盘上的一个文件 → 对话输入框。
 *
 * - 图片：直接附图；
 * - 视频：附路径（素材库里的带上 assetId），由 AI 调工具抽帧去看；落点没有抽帧工具时现在就抽几帧附上；
 * - 其它（文档、表格、PDF、代码、字幕、纯文本…）：读出文字附上（见 attachDocumentToChat）。
 *   `.ts` 两头都可能：先按文本读，读出来是二进制再当视频。
 */
export async function attachPathToChat(
  path: string,
  options: { reveal?: boolean; assetId?: string; name?: string; sink?: ChatAttachSink } = {}
): Promise<string> {
  const sink = options.sink ?? agentAttachmentSink()
  const name = options.name || baseName(path)
  const kind = fileKindOf(path)
  if (kind === 'video' && /\.ts$/i.test(path)) {
    const asText = await attachDocumentToChat(path, { ...options, sink, name, quietBinary: true })
    if (asText !== null) return asText
  }
  if (!kind) {
    const asText = await attachDocumentToChat(path, { ...options, sink, name })
    return asText ?? `「${name}」读不出文字，没有附上`
  }
  // 用户亲手拖进来 / 挑的文件：先放行给 kb-media，否则不在白名单目录里的图读不出来
  await grantMedia([path])
  if (kind === 'audio') {
    // 和视频一样只附路径；没有路径落点的输入框（动效设计）不收音频
    if (!sink.attachVideoPath) return `${sink.where}不收音频：克隆音色、处理音频请在 AI 对话窗口里附`
    const result = sink.attachVideoPath({ path, name, kind: 'audio', ...(options.assetId ? { assetId: options.assetId } : {}) })
    if (result.ok && options.reveal !== false) sink.reveal?.()
    return result.message
  }
  // 学习复刻里的 GIF 按「视频」附路径：要逐帧看它的动画，只附第一帧就什么都学不到
  const gifAsVideo = Boolean(sink.gifAsVideo?.()) && /\.gif$/i.test(path)
  if (kind === 'video' || gifAsVideo) {
    if (!sink.attachVideoPath) return attachVideoFrames(path, { name, assetId: options.assetId, sink })
    const result = sink.attachVideoPath({ path, name, kind: 'video', ...(options.assetId ? { assetId: options.assetId } : {}) })
    if (result.ok && options.reveal !== false) sink.reveal?.()
    return result.message
  }
  // 一律转 JPEG：给模型看不需要透明通道，PNG 截图的体积是 JPEG 的好几倍
  const image = await loadImageFile(path, { maxSide: ATTACH_MAX_SIDE, mime: 'image/jpeg', quality: 0.88 })
  if (!image) {
    uiWarn('chatAttach', '图片读不出来', { path })
    return `「${name}」读不出来（文件可能已移动或损坏）`
  }
  // 先看配额再存文件：附不上的图不该在工程缓存里留一份
  if (sink.keepImageFiles && sink.imageCount() >= sink.maxImages) {
    return `一条消息最多附 ${sink.maxImages} 张图，先删掉几张再加`
  }
  const sourcePath = sink.keepImageFiles ? await keepImageFile(path, name) : undefined
  const result = sink.attachImage({ ...image, label: `图片「${name}」`, ...(sourcePath ? { sourcePath } : {}) })
  if (result.ok && options.reveal !== false) sink.reveal?.()
  return result.message
}

/** 剪贴板里的截图 → 对话输入框。 */
export async function attachBlobToChat(blob: Blob, label = '粘贴的图片', sink: ChatAttachSink = agentAttachmentSink()): Promise<string> {
  const image = await loadImageBlob(blob, { maxSide: ATTACH_MAX_SIDE, mime: 'image/jpeg', quality: 0.88 })
  if (!image) return '这张图读不出来'
  if (!sink.keepImageFiles) return sink.attachImage({ ...image, label }).message
  if (sink.imageCount() >= sink.maxImages) return `一条消息最多附 ${sink.maxImages} 张图，先删掉几张再加`
  const sourcePath = await keepPastedImage(blob, label)
  return sink.attachImage({ ...image, label, ...(sourcePath ? { sourcePath } : {}) }).message
}

/**
 * 文档 / 文本文件 → 读出文字 → 对话输入框。
 *
 * 读的活在主进程（doc:read：纯文本自动识别编码，docx / xlsx 解 ZIP，PDF 解内容流）。
 * 文档不需要 kb-media 放行 —— 它不在画面里显示，只把文字交给 AI。
 *
 * @param quietBinary 读出来是二进制时返回 null（不报错），让调用方改按视频处理
 * @returns 给状态栏的一句话；quietBinary 且是二进制时返回 null
 */
export async function attachDocumentToChat(
  path: string,
  options: { reveal?: boolean; name?: string; quietBinary?: boolean; sink?: ChatAttachSink } = {}
): Promise<string | null> {
  const sink = options.sink ?? agentAttachmentSink()
  const name = options.name || baseName(path)
  if (sink.textCount() >= sink.maxTexts) {
    return `${sink.where}里已经有 ${sink.maxTexts} 份文档了，先删掉几份再加`
  }
  uiAction('chatAttach', '读文档附进对话', { name })
  // 用户亲手附的文件走 readDocumentAttachment：不认识的扩展名也按内容嗅探（AI 工具那一路更严）
  const read = await window.desktop.readDocumentAttachment(path)
  if (!read.ok) {
    // 二进制、或者大到不可能是文本（例如几百 MB 的 .ts 录像）：交给调用方按视频处理
    if (options.quietBinary && /二进制|上限/.test(read.message)) return null
    uiWarn('chatAttach', '文档读不出来', { name, message: read.message })
    return `「${name}」没附上：${read.message}`
  }
  const note = read.kind === 'pdf' && read.pages ? `PDF ${read.pages} 页` : read.kind === 'xlsx' && read.sheets?.length ? `${read.sheets.length} 个工作表` : ''
  const result = sink.attachText({
    name: note ? `${name}（${note}）` : name,
    source: 'file',
    path,
    kind: read.kind,
    content: read.content,
    chars: read.chars,
    truncated: read.truncated
  })
  if (result.ok && options.reveal !== false) sink.reveal?.()
  return result.message
}

/**
 * 粘贴的长文本 → 对话输入框（当附件，不塞进输入框里撑满屏幕）。
 * 附不上（附件额度满了）时 ok=false，调用方应把文字照常放进输入框，不能吞掉。
 */
export function attachTextToChat(text: string, label = '粘贴的文本', sink: ChatAttachSink = agentAttachmentSink()): ChatAttachResult {
  const content = text.replace(/\r\n/g, '\n')
  return sink.attachText({
    name: `${label}（${content.length} 字）`,
    source: 'paste',
    kind: 'paste',
    content,
    chars: content.length,
    truncated: false
  })
}

// ── 没有抽帧工具的落点：视频在附件阶段抽帧 ─────────────────────────────

/** 一段视频抽几帧。够看出构图、配色和大致的动作走向；再多就把一条消息的附图额度吃光了 */
const VIDEO_SAMPLE_FRAMES = 4
/** 抽出来的帧宽（像素）。比主进程默认的 720 大一点：用户给的是风格参考，字和细节要看得清 */
const VIDEO_SAMPLE_WIDTH = 960
/** 读不出时长时退而求其次的取点（秒）。主进程会把超出末尾的点夹回末尾，重复的帧下面会去掉 */
const VIDEO_FALLBACK_SECONDS = [0.5, 2, 4, 8]

/** 用 `<video>` 读时长（只读元数据，不解码）。读不出（编码浏览器不认、超时）返回 0 */
function videoDurationSec(path: string): Promise<number> {
  return new Promise((resolve) => {
    const video = document.createElement('video')
    let settled = false
    const done = (value: number): void => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      video.removeAttribute('src')
      video.load()
      resolve(Number.isFinite(value) && value > 0 ? value : 0)
    }
    const timer = window.setTimeout(() => done(0), 6000)
    video.preload = 'metadata'
    video.muted = true
    video.onloadedmetadata = () => done(video.duration)
    video.onerror = () => done(0)
    video.src = window.desktop.toMediaUrl(path)
  })
}

/** 一张 base64 图的像素尺寸（附件条的悬停提示要用） */
function imageSizeOf(mime: string, data: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => resolve({ width: 0, height: 0 })
    image.src = `data:${mime};base64,${data}`
  })
}

/** 12.3 → 「0:12.3」 */
function clockOf(sec: number): string {
  const minutes = Math.floor(sec / 60)
  const rest = sec - minutes * 60
  return `${minutes}:${rest < 10 ? '0' : ''}${rest.toFixed(1)}`
}

/**
 * 视频 → 均匀抽几帧 → 当图附上（每帧的说明里写清来自哪段视频、第几秒）。
 *
 * 为什么在附件阶段抽，而不是给那个场景加一个「按路径抽帧」的工具：
 * - 用户发送前就能在附件条里看到抽了哪几帧、删掉不要的，发出去的就是他看到的；
 * - 不依赖模型记得去调工具、也不多一份每轮都要发的工具 schema；
 * - 路径来自用户亲手拖进来的文件。做成工具的话路径由模型给，放行范围就管不住了。
 */
async function attachVideoFrames(
  path: string,
  options: { name: string; assetId?: string; sink: ChatAttachSink }
): Promise<string> {
  const { name, sink } = options
  const room = sink.maxImages - sink.imageCount()
  if (room <= 0) return `${sink.where}里已经有 ${sink.maxImages} 张图了，视频要抽帧当图附，先删掉几张再加`
  const count = Math.min(VIDEO_SAMPLE_FRAMES, room)
  const asset = useEditor
    .getState()
    .project.assets.find((item) => (options.assetId ? item.id === options.assetId : item.path === path))
  const duration = asset?.durationSec && asset.durationSec > 0 ? asset.durationSec : await videoDurationSec(path)
  // 均匀取在每一段的中点：首帧常是黑场 / 渐入，末帧常是渐出，两头都不代表这段视频
  const timestampsSec =
    duration > 0
      ? Array.from({ length: count }, (_, index) => Number((((index + 0.5) / count) * duration).toFixed(2)))
      : VIDEO_FALLBACK_SECONDS.slice(0, count)
  uiAction('chatAttach', '视频抽帧附进对话', { name, 帧数: timestampsSec.length, 时长: duration ? Number(duration.toFixed(2)) : '(读不出)' })
  const extracted = await window.desktop
    .extractFrames({
      // 只用来给主进程的临时目录起名：同时抽两段视频不能写进同一个目录
      assetId: `chat-attach-${Date.now().toString(36)}`,
      filePath: path,
      timestampsSec,
      ratios: duration > 0 ? timestampsSec.map((sec) => Number((sec / duration).toFixed(3))) : undefined,
      width: VIDEO_SAMPLE_WIDTH
    })
    .catch((error: unknown) => ({ ok: false, message: error instanceof Error ? error.message : String(error), assetId: '', frames: [] }))
  if (!extracted.frames.length) {
    uiWarn('chatAttach', '视频抽帧失败', { name, message: extracted.message })
    return `「${name}」抽不出画面：${extracted.message || '抽帧失败'}`
  }
  // 读不出时长时取点可能越过末尾、被夹成同一帧：同一秒只留一张
  const seen = new Set<string>()
  const frames = extracted.frames.filter((frame) => {
    const key = frame.timestampSec.toFixed(2)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  let attached = 0
  let lastFail = ''
  for (const frame of frames) {
    const size = await imageSizeOf(frame.mime, frame.base64)
    const result = sink.attachImage({
      mime: frame.mime,
      data: frame.base64,
      label: `视频「${name}」${clockOf(frame.timestampSec)} 的画面`,
      width: size.width,
      height: size.height
    })
    if (result.ok) attached += 1
    else lastFail = result.message
  }
  if (!attached) return lastFail || `「${name}」的画面没附上`
  return `已从视频「${name}」均匀抽了 ${attached} 帧附上${duration > 0 ? `（全长 ${clockOf(duration)}）` : ''}`
}

// ── 要把附图当素材用的落点：给每张图一个可引用、重启后还读得到的文件 ─────────

/** 原图超过这么大就不复制了（几十 MB 的照片走 IPC 太慢），直接引用原路径 */
const KEEP_MAX_BYTES = 30 * 1024 * 1024

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error ?? new Error('读不出图片数据'))
    reader.readAsDataURL(blob)
  })
}

function stamp(): string {
  const now = new Date()
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

/** 写进工程缓存的「动效」目录（和动效设计存的文档同一处，清这个分类时一起清）。失败返回空串 */
async function writeKeptImage(name: string, dataBase64: string): Promise<string> {
  try {
    const written = await window.desktop.storageWriteFile({ category: 'motion', name, dataBase64 })
    if (written.ok && written.path) {
      await grantMedia([written.path])
      return written.path
    }
    uiWarn('chatAttach', '附图存进工程缓存失败', { name, message: written.message })
  } catch (error) {
    uiWarn('chatAttach', '附图存进工程缓存失败', { name, message: error instanceof Error ? error.message : String(error) })
  }
  return ''
}

/**
 * 磁盘上的一张图 → 能写进动效 image 图层 src 的路径。
 *
 * 为什么不直接引用原路径：kb-media 只放行白名单目录里的文件。拖进来的单个文件靠 grantMedia 放行，
 * 那份放行**只在这次运行里有效**（主进程内存里的名单）—— 今天做好的动效，明天重开工程，
 * 图片那一块就成了占位块。所以不在白名单目录里的图复制一份到工程缓存（工程目录打开时会登记）；
 * 已经在工程缓存 / 资产目录里的、素材库里的素材（所在目录打开工程时就登记了）照用原路径。
 * 复制失败退回原路径：这次运行里照样能用，总比附不上强。
 */
async function keepImageFile(path: string, name: string): Promise<string> {
  const inLibrary = useEditor.getState().project.assets.some((asset) => asset.path === path)
  if (inLibrary) return path
  try {
    const [place] = await window.desktop.storageClassify([path])
    if (place === 'asset' || place === 'cache') return path
  } catch {
    // 问不到就按「其它位置」处理，复制一份最稳
  }
  try {
    const response = await fetch(window.desktop.toMediaUrl(path))
    if (!response.ok) return path
    const blob = await response.blob()
    if (blob.size > KEEP_MAX_BYTES) return path
    // 主进程把文件名截到 80 字：长文件名会连扩展名一起截掉，这里先把主干截短
    // 扩展名按原文件取（显示名可能不带扩展名），kb-media 和图片解码都靠它认格式
    const ext = /\.[a-z0-9]{2,5}$/i.exec(path)?.[0] ?? ''
    const stem = name.replace(/\.[a-z0-9]{2,5}$/i, '').slice(0, 50)
    const kept = await writeKeptImage(`附图-${stem}${ext}`, await blobToBase64(blob))
    return kept || path
  } catch (error) {
    uiWarn('chatAttach', '附图复制失败，改用原路径', { path, message: error instanceof Error ? error.message : String(error) })
    return path
  }
}

/** 粘贴的截图没有文件：存一份到工程缓存再交路径。PNG / JPEG / WebP 原样存（保住透明），别的转成 PNG */
async function keepPastedImage(blob: Blob, label: string): Promise<string> {
  try {
    const ext = blob.type === 'image/png' ? '.png' : blob.type === 'image/jpeg' ? '.jpg' : blob.type === 'image/webp' ? '.webp' : ''
    let data = ''
    if (ext && blob.size <= KEEP_MAX_BYTES) data = await blobToBase64(blob)
    else {
      const encoded = await loadImageBlob(blob, { maxSide: 4096, mime: 'image/png' })
      data = encoded?.data ?? ''
    }
    if (!data) return ''
    return await writeKeptImage(`附图-${label}-${stamp()}${ext || '.png'}`, data)
  } catch (error) {
    uiWarn('chatAttach', '粘贴的截图没存下来', { message: error instanceof Error ? error.message : String(error) })
    return ''
  }
}
