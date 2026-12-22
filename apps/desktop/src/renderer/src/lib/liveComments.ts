/**
 * 直播评论识别（基础版）：定时截直播伴侣（或任何窗口）里框出来的评论区 → Windows 自带文字识别 → 拆成一条条消息。
 *
 * 1. 截图：getUserMedia 拿到那个窗口的画面流（和教程录屏同一套），每隔 intervalMs 取一帧，
 *    按框选的区域（占窗口的比例，窗口大小变了也对得上）裁出来、放大 2 倍（小字放大后认得准）；
 * 2. 没变化就不识别（和上一张比缩略图的像素差）；
 * 3. 识别：主进程的 Windows 文字识别（main/liveOcr.ts），回来逐行文字 + 位置；
 * 4. 拆消息：一行一条，「昵称：内容」是评论；「xx 来了」进场、「xx 送出 xx ×1」礼物、点赞、关注、分享按关键词认；
 *    认不出格式的行接到上一条评论后面（长评论折行）；
 * 5. 去重：评论区往上滚，同一条会在好几张截图里出现 —— 把这张和上一张的行对齐（允许个别字认错），
 *    只取底下新冒出来的；再拿最近 2 分钟出现过的消息兜一道。
 */
import { create } from 'zustand'
import type { LiveOcrEngine, LiveOcrLine, LiveOcrSource } from '../../../shared/liveOcr'

export type LiveMsgKind = 'comment' | 'enter' | 'gift' | 'like' | 'follow' | 'share' | 'other'
export const LIVE_MSG_LABEL: Record<LiveMsgKind, string> = { comment: '评论', enter: '进场', gift: '礼物', like: '点赞', follow: '关注', share: '分享', other: '其他' }

export type LiveMsg = {
  id: string
  kind: LiveMsgKind
  /** 昵称（认不出来是空） */
  user: string
  /** 评论内容 / 礼物名 */
  text: string
  /** 礼物个数 */
  count?: number
  /** 识别到的原文 */
  raw: string
  at: number
}

export type LiveOcrRegion = { x: number; y: number; w: number; h: number }

type Settings = { sourceName: string; region: LiveOcrRegion | null; intervalMs: number; scale: number; engine: LiveOcrEngine }
const SETTINGS_KEY = 'kb.liveComments.v1'
function readSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>
    return { sourceName: '', region: null, intervalMs: 1000, scale: 1, engine: 'paddle', ...raw }
  } catch {
    return { sourceName: '', region: null, intervalMs: 1000, scale: 1, engine: 'paddle' }
  }
}

type State = Settings & {
  sourceId: string
  running: boolean
  message: string
  /** 最近识别到的消息（新的在后，最多 300 条） */
  msgs: LiveMsg[]
  /** 上一张的原始识别结果（调试看） */
  lastLines: string[]
  lastMs: number
  frames: number
}

export const useLiveComments = create<State>(() => ({
  ...readSettings(),
  sourceId: '',
  running: false,
  message: '',
  msgs: [],
  lastLines: [],
  lastMs: 0,
  frames: 0
}))

export function setLiveCommentSettings(patch: Partial<Settings>): void {
  useLiveComments.setState(patch)
  const s = useLiveComments.getState()
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sourceName: s.sourceName, region: s.region, intervalMs: s.intervalMs, scale: s.scale, engine: s.engine }))
  } catch {
    // 存不下就算了
  }
}

const listeners = new Set<(m: LiveMsg) => void>()
/** 有新消息时回调（以后 AI 互动从这里接） */
export function onLiveMessage(fn: (m: LiveMsg) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

// ── 拆消息 ───────────────────────────────────────────────────────────

const NAME = '(.{1,24}?)'
const RULES: Array<{ kind: LiveMsgKind; re: RegExp; pick: (m: RegExpMatchArray) => Pick<LiveMsg, 'user' | 'text' | 'count'> }> = [
  { kind: 'gift', re: new RegExp(`^${NAME}\\s*(?:送出了?|送了|赠送了?|送给主播)\\s*(.+?)\\s*(?:[x×X*✕]\\s*(\\d+))?$`), pick: (m) => ({ user: m[1], text: m[2], count: m[3] ? Number(m[3]) : 1 }) },
  { kind: 'enter', re: new RegExp(`^${NAME}\\s*(?:来了|进入了?直播间|加入了?直播间|来到了?直播间)$`), pick: (m) => ({ user: m[1], text: '' }) },
  { kind: 'like', re: new RegExp(`^${NAME}\\s*(?:为主播)?点赞了?(?:\\s*[x×X*]?\\s*\\d+)?$`), pick: (m) => ({ user: m[1], text: '' }) },
  { kind: 'follow', re: new RegExp(`^${NAME}\\s*关注了(?:主播)?$`), pick: (m) => ({ user: m[1], text: '' }) },
  { kind: 'share', re: new RegExp(`^${NAME}\\s*分享了(?:直播间|直播)?$`), pick: (m) => ({ user: m[1], text: '' }) },
  { kind: 'comment', re: /^(.{1,24}?)\s*[：:]\s*(.+)$/, pick: (m) => ({ user: m[1], text: m[2] }) }
]

/** 识别出来的一行 → 规整（全角冒号统一、去掉首尾的等级图标残渣） */
function clean(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .replace(/[∶﹕]/g, '：')
    .replace(/^[\s|丨•·。.,，、囗口■□\-_~]+/, '')
    .trim()
}

/** 一张截图的行 → 消息（不去重） */
export function parseLines(lines: LiveOcrLine[]): Array<Omit<LiveMsg, 'id' | 'at'>> {
  const sorted = [...lines].sort((a, b) => a.y - b.y || a.x - b.x)
  const out: Array<Omit<LiveMsg, 'id' | 'at'>> = []
  let lastBottom = -1
  let lastX = 0
  for (const line of sorted) {
    const raw = clean(line.text)
    if (!raw || raw.replace(/[^\p{L}\p{N}]/gu, '').length < 1) continue
    let hit: Omit<LiveMsg, 'id' | 'at'> | null = null
    for (const r of RULES) {
      const m = raw.match(r.re)
      if (m) {
        hit = { kind: r.kind, raw, ...r.pick(m) }
        hit.user = hit.user.trim()
        hit.text = hit.text.trim()
        break
      }
    }
    const prev = out[out.length - 1]
    // 折行：认不出格式、紧挨着上一行（行距小于一行高）、上一条是评论 → 接上去
    const close = lastBottom >= 0 && line.y - lastBottom < line.h * 0.9 && line.x >= lastX - line.h
    if (!hit && prev && prev.kind === 'comment' && close) {
      prev.text += raw
      prev.raw += raw
    } else out.push(hit ?? { kind: 'other', user: '', text: raw, raw })
    lastBottom = line.y + line.h
    lastX = line.x
  }
  return out
}

// ── 去重 ─────────────────────────────────────────────────────────────

const norm = (s: string): string => s.replace(/[^\p{L}\p{N}]/gu, '').toLowerCase()

/** 编辑距离相似度（0..1），短串用 */
function similar(a: string, b: string): number {
  if (a === b) return 1
  if (!a.length || !b.length) return 0
  const m = a.length
  const n = b.length
  if (Math.abs(m - n) > Math.max(m, n) * 0.5) return 0
  let prev = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= m; i += 1) {
    const cur = [i]
    for (let j = 1; j <= n; j += 1) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return 1 - prev[n] / Math.max(m, n)
}
const same = (a: string, b: string): boolean => similar(a, b) >= (Math.min(a.length, b.length) <= 4 ? 0.99 : 0.75)

/**
 * 这张比上一张多出来的消息：找一个滚动量 s，让「上一张从第 s 条往后」和「这张的开头」对得上（大部分行相似），
 * 这张里对齐部分之后的就是新的。对不上（滚得太快 / 第一张）：全当新的，再交给最近出现过的名单过滤。
 */
export function newSince(prev: string[], cur: string[]): number {
  if (!prev.length) return 0
  for (let s = 0; s < prev.length; s += 1) {
    const overlap = Math.min(prev.length - s, cur.length)
    if (overlap <= 0) break
    let ok = 0
    for (let k = 0; k < overlap; k += 1) if (same(prev[s + k], cur[k])) ok += 1
    if (ok >= Math.max(1, Math.ceil(overlap * 0.7))) return overlap
  }
  return 0
}

let prevKeys: string[] = []
const recent: Array<{ key: string; at: number }> = []

function accept(items: Array<Omit<LiveMsg, 'id' | 'at'>>): LiveMsg[] {
  const keys = items.map((m) => norm(`${m.kind}|${m.user}|${m.text}`))
  const from = newSince(prevKeys, keys)
  const hadPrev = prevKeys.length > 0
  prevKeys = keys
  const now = Date.now()
  while (recent.length && now - recent[0].at > 120_000) recent.shift()
  const fresh: LiveMsg[] = []
  for (let i = from; i < items.length; i += 1) {
    const key = keys[i]
    // 对不上的那种情况下，最近 2 分钟出现过的不算新（点赞、进场这类刷屏的也靠它压住）
    if (from === 0 && hadPrev && recent.some((r) => same(r.key, key))) continue
    recent.push({ key, at: now })
    fresh.push({ ...items[i], id: `m${now}-${i}`, at: now })
  }
  return fresh
}

/** 重新开始一场：清空去重状态和消息列表 */
export function resetLiveComments(): void {
  prevKeys = []
  recent.length = 0
  useLiveComments.setState({ msgs: [], lastLines: [], frames: 0 })
}

/**
 * 识别前的处理：转灰度；深色底（直播伴侣是黑底）就反相成白底黑字（系统识别对白底黑字最准）；
 * 再按 2% / 98% 分位拉满对比度（灰色的昵称也变成清楚的黑字），四周留一圈白边。
 */
/** 识别前处理：Windows 识别要白底黑字（反相）；PP-OCR 原图就行。自检可以强制换 */
let prepOverride: 'raw' | 'invert' | 'stretch' | null = null
const prepModeOf = (): 'raw' | 'invert' | 'stretch' => prepOverride ?? (useLiveComments.getState().engine === 'windows' ? 'invert' : 'raw')
function prepareForOcr(src: CanvasImageSource, w: number, h: number): Promise<Uint8Array> {
  const prepMode = prepModeOf()
  if (prepMode === 'raw') {
    // 原图（PP-OCR 用）：不留白边（深色底四周一圈白反而像个框）
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d') as CanvasRenderingContext2D
    g.drawImage(src, 0, 0, w, h)
    return new Promise((resolve) => c.toBlob((b) => (b ? void b.arrayBuffer().then((ab) => resolve(new Uint8Array(ab))) : resolve(new Uint8Array(0))), 'image/png'))
  }
  const pad = 12
  const c = document.createElement('canvas')
  c.width = w + pad * 2
  c.height = h + pad * 2
  const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  g.imageSmoothingQuality = 'high'
  g.drawImage(src, pad, pad, w, h)
  const img = g.getImageData(pad, pad, w, h)
  const d = img.data
  const lum = new Uint8ClampedArray(w * h)
  let sum = 0
  for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    lum[p] = l
    sum += l
  }
  const invert = sum / lum.length < 128
  const hist = new Uint32Array(256)
  for (let p = 0; p < lum.length; p += 1) {
    if (invert) lum[p] = 255 - lum[p]
    hist[lum[p]] += 1
  }
  const pct = (q: number): number => {
    let acc = 0
    for (let v = 0; v < 256; v += 1) {
      acc += hist[v]
      if (acc >= lum.length * q) return v
    }
    return 255
  }
  const lo = prepMode === 'stretch' ? pct(0.02) : 0
  const hi = prepMode === 'stretch' ? Math.max(lo + 16, pct(0.98)) : 255
  for (let i = 0, p = 0; i < d.length; i += 4, p += 1) {
    const v = Math.max(0, Math.min(255, ((lum[p] - lo) * 255) / (hi - lo)))
    d[i] = d[i + 1] = d[i + 2] = v
    d[i + 3] = 255
  }
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.putImageData(img, pad, pad)
  return new Promise((resolve) => c.toBlob((b) => (b ? void b.arrayBuffer().then((ab) => resolve(new Uint8Array(ab))) : resolve(new Uint8Array(0))), 'image/png'))
}

/** 识别一张图（整张）并入列表：「识别一张图片」测试用（先做同样的识别前处理） */
export async function recognizeImage(png: Uint8Array): Promise<{ ok: boolean; message: string; added: LiveMsg[] }> {
  const bmp = await createImageBitmap(new Blob([png as BlobPart]))
  const ready = await prepareForOcr(bmp, bmp.width, bmp.height)
  bmp.close()
  return recognizePrepared(ready)
}

async function recognizePrepared(png: Uint8Array): Promise<{ ok: boolean; message: string; added: LiveMsg[] }> {
  const r = await window.desktop.liveOcrRecognize(png, useLiveComments.getState().engine)
  if (!r.ok) {
    useLiveComments.setState({ message: r.message ?? '识别失败' })
    return { ok: false, message: r.message ?? '识别失败', added: [] }
  }
  const lines = r.lines ?? []
  const added = accept(parseLines(lines))
  const s = useLiveComments.getState()
  useLiveComments.setState({ msgs: [...s.msgs, ...added].slice(-300), lastLines: lines.map((l) => l.text), lastMs: r.ms ?? 0, frames: s.frames + 1 })
  for (const m of added) for (const fn of listeners) fn(m)
  return { ok: true, message: `识别 ${lines.length} 行，新消息 ${added.length} 条（${r.ms ?? 0} 毫秒）`, added }
}

// ── 截图 + 主循环 ─────────────────────────────────────────────────────

let stream: MediaStream | null = null
let video: HTMLVideoElement | null = null
let timer = 0
let busy = false
let lastThumb: Uint8ClampedArray | null = null

export async function listSources(): Promise<LiveOcrSource[]> {
  return window.desktop.liveOcrSources()
}

async function openStream(sourceId: string): Promise<HTMLVideoElement> {
  closeStream()
  stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId, maxFrameRate: 5, maxWidth: 3840, maxHeight: 2160 } }
  } as unknown as MediaStreamConstraints)
  const v = document.createElement('video')
  v.muted = true
  v.srcObject = stream
  await v.play()
  // 等第一帧
  for (let i = 0; i < 40 && !v.videoWidth; i += 1) await new Promise((r) => window.setTimeout(r, 50))
  video = v
  return v
}

function closeStream(): void {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  video = null
}

/** 选窗口：记下 id 和名字（下次按名字重新找） */
export function chooseSource(src: LiveOcrSource): void {
  closeStream()
  useLiveComments.setState({ sourceId: src.id })
  setLiveCommentSettings({ sourceName: src.name })
}

/** 按名字找回上次选的窗口（窗口 id 每次启动都会变） */
async function resolveSource(): Promise<string> {
  const s = useLiveComments.getState()
  if (s.sourceId) return s.sourceId
  if (!s.sourceName) return ''
  const hit = (await listSources()).find((x) => x.name === s.sourceName)
  if (hit) useLiveComments.setState({ sourceId: hit.id })
  return hit?.id ?? ''
}

/** 整个窗口的一帧（框选区域用） */
export async function grabWindowFrame(): Promise<{ dataUrl: string; w: number; h: number } | null> {
  const id = await resolveSource()
  if (!id) return null
  const v = video ?? (await openStream(id))
  const c = document.createElement('canvas')
  c.width = v.videoWidth
  c.height = v.videoHeight
    ; (c.getContext('2d') as CanvasRenderingContext2D).drawImage(v, 0, 0)
  const out = { dataUrl: c.toDataURL('image/jpeg', 0.9), w: c.width, h: c.height }
  if (!useLiveComments.getState().running) closeStream()
  return out
}

/** 裁出评论区（放大 scale 倍），没变化返回 null */
function cropFrame(v: HTMLVideoElement): Promise<Uint8Array | null> {
  const s = useLiveComments.getState()
  const r = s.region ?? { x: 0, y: 0, w: 1, h: 1 }
  const sx = Math.round(r.x * v.videoWidth)
  const sy = Math.round(r.y * v.videoHeight)
  const sw = Math.max(8, Math.round(r.w * v.videoWidth))
  const sh = Math.max(8, Math.round(r.h * v.videoHeight))
  // 变化检测：64 宽的缩略图，像素差很小就当没变
  const t = document.createElement('canvas')
  t.width = 64
  t.height = Math.max(8, Math.round((64 * sh) / sw))
  const tg = t.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D
  tg.drawImage(v, sx, sy, sw, sh, 0, 0, t.width, t.height)
  const px = tg.getImageData(0, 0, t.width, t.height).data
  if (lastThumb && lastThumb.length === px.length) {
    let diff = 0
    for (let i = 0; i < px.length; i += 4) diff += Math.abs(px[i] - lastThumb[i]) + Math.abs(px[i + 1] - lastThumb[i + 1])
    if (diff / (px.length / 4) < 1.5) return Promise.resolve(null)
  }
  lastThumb = px
  const k = Math.max(1, Math.min(3, s.scale))
  const c = document.createElement('canvas')
  c.width = Math.min(4000, Math.round(sw * k))
  c.height = Math.min(4000, Math.round(sh * k))
  const g = c.getContext('2d') as CanvasRenderingContext2D
  g.imageSmoothingQuality = 'high'
  g.drawImage(v, sx, sy, sw, sh, 0, 0, c.width, c.height)
  return prepareForOcr(c, c.width, c.height)
}

async function tick(): Promise<void> {
  if (busy || !video) return
  busy = true
  try {
    const png = await cropFrame(video)
    if (png) {
      const r = await recognizePrepared(png)
      if (r.ok) useLiveComments.setState({ message: r.message })
    }
  } catch (error) {
    useLiveComments.setState({ message: `识别出错：${error instanceof Error ? error.message : String(error)}` })
  } finally {
    busy = false
  }
}

export async function startLiveComments(): Promise<{ ok: boolean; message: string }> {
  const st = await window.desktop.liveOcrStatus(useLiveComments.getState().engine)
  if (!st.ok) {
    useLiveComments.setState({ message: st.message })
    return { ok: false, message: st.message }
  }
  const id = await resolveSource()
  if (!id) return { ok: false, message: '先选要识别的窗口（直播伴侣）' }
  try {
    await openStream(id)
  } catch (error) {
    // 窗口关了 / id 过期：按名字再找一次
    useLiveComments.setState({ sourceId: '' })
    const again = await resolveSource()
    if (!again) return { ok: false, message: `截不到这个窗口（关了？）：${error instanceof Error ? error.message : String(error)}` }
    await openStream(again)
  }
  lastThumb = null
  window.clearInterval(timer)
  timer = window.setInterval(() => void tick(), Math.max(300, useLiveComments.getState().intervalMs))
  useLiveComments.setState({ running: true, message: `开始识别（${st.message}）` })
  void tick()
  return { ok: true, message: '开始识别' }
}

// 自检用（只在 --enable-automation 下挂）
if (typeof navigator !== 'undefined' && navigator.webdriver) {
  ; (window as unknown as Record<string, unknown>).__kbLiveComments = {
    recognizeImage,
    resetLiveComments,
    parseLines,
    listSources,
    chooseSource,
    startLiveComments,
    stopLiveComments,
    setLiveCommentSettings,
    setPrep: (m: typeof prepOverride) => (prepOverride = m),
    state: () => useLiveComments.getState()
  }
}

export function stopLiveComments(): void {
  window.clearInterval(timer)
  timer = 0
  closeStream()
  useLiveComments.setState({ running: false, message: '已停止识别' })
}
