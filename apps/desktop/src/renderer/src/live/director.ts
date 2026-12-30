// 直播坐标统一使用 1080 × 1920。控制台和输出共用一份构图。
export type Box = { x: number; y: number; w: number; h: number }
export type Shot = 'edit' | 'talk' | 'follow' | 'review'
export type Mode = 'auto' | Shot
export type Source = 'none' | 'internal' | 'window'
export type LiveSettings = {
  mode: Mode
  follow: boolean
  sound: boolean
  replay: boolean
  duration: number
  wait: number
  source: Source
  privacy: boolean
  zoom: number
  speed: number
  bottom: number
  top: number
  background: 'lake' | 'dark' | 'custom'
  title: string
  caption: string
  tint: string
}
export const defaults: LiveSettings = {
  mode: 'auto',
  follow: true,
  sound: true,
  replay: true,
  duration: 4,
  wait: 4,
  source: 'none',
  privacy: false,
  zoom: 1,
  speed: 420,
  bottom: 1203,
  top: 215,
  background: 'lake',
  title: '剪辑高手',
  caption: 'AI 剪辑直播',
  tint: '#54ecc5'
}
export const labels: Record<Shot, string> = { edit: '全景', talk: '对话', follow: '落片', review: '回看' }
export type Feed = {
  kind: 'feed'
  width: number
  height: number
  lanes?: Box
  clip?: Box
  chat?: Box
  track: string
  start: number
  time: number
  serial: number
  epoch: number
  playing: boolean
  reviewing: boolean
  error: string
  image?: ImageBitmap
}
export type LiveAudio = { kind: 'pcm'; bytes: Uint8Array; rate: number; at: number }
export type Command =
  | { kind: 'pipeAudio'; enabled: boolean }
  | { kind: 'settings'; value: LiveSettings }
  | { kind: 'review' | 'stopReview' | 'ack' }
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x))
export function intersect(a: Box, b: Box): Box | undefined {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y)
  const w = Math.min(a.x + a.w, b.x + b.w) - x,
    h = Math.min(a.y + a.h, b.y + b.h) - y
  return w > 1 && h > 1 ? { x, y, w, h } : undefined
}
export function fit(src: Box, to: Box): Box {
  const s = Math.min(to.w / src.w, to.h / src.h)
  return { x: to.x + (to.w - src.w * s) / 2, y: to.y + (to.h - src.h * s) / 2, w: src.w * s, h: src.h * s }
}
export function lens(lane: Box, target: Box | undefined, zoom: number, aspect: number): Box {
  const t = target ?? { x: lane.x + lane.w * 0.5, y: lane.y + lane.h * 0.5, w: 1, h: 1 }
  const width = Math.min(lane.w, lane.h * aspect, Math.max(225, t.w * 1.22, t.h * aspect * 1.65) / zoom)
  const h = width / aspect
  return {
    x: clamp(t.x + t.w / 2 - width / 2, lane.x, lane.x + lane.w - width),
    y: clamp(t.y + t.h / 2 - h / 2, lane.y, lane.y + lane.h - h),
    w: width,
    h
  }
}
export function blend(a: Box, b: Box, k: number): Box {
  const mix = (x: number, y: number) => x + (y - x) * k
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), w: mix(a.w, b.w), h: mix(a.h, b.h) }
}
export function layout(shot: Shot, s: LiveSettings) {
  const talk = shot === 'talk',
    follow = shot === 'follow'
  const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h })
  const preview = talk ? box(109, 267, 302, 537) : box(109, 267, 365, 649)
  const editor = box(495, 346, 476, talk ? 166 : 288)
  const chat = talk ? box(432, 573, 539, 630) : box(495, 705, 476, 498)
  const lane = talk ? box(109, 866, 302, 337) : box(109, 978, 365, 225)
  if (follow) {
    // 缩短预览并放大落片区，给移动中的目标留出上下文。
    preview.h = 560
    lane.y = 889
    lane.h = 314
  }
  const k = Math.min(1, (s.bottom - s.top) / 988, (s.bottom - 346) / 857)
  const origin = s.bottom - 988 * k
  const adapt = (r: Box): Box => ({ x: 540 + (r.x - 540) * k, y: origin + (r.y - 215) * k, w: r.w * k, h: r.h * k })
  return {
    preview: adapt(preview),
    editor: adapt(editor),
    chat: adapt(chat),
    lane: adapt(lane),
    review: adapt(box(300, 346, 480, (480 * 16) / 9)),
    k
  }
}

// 对话与实际落片的优先次序、自动回看的一次性触发，统一用单调时钟，避免重新渲染重置定时器。
export class Director {
  private drop = -Infinity
  private talk = -Infinity
  private pending = false
  private serial = 0
  private epoch = -1
  private requested = -Infinity
  change(now: number) {
    this.talk = now
  }
  cancel() {
    this.pending = false
  }
  tick(now: number, feed: Feed, s: LiveSettings, hasChat: boolean, replay: () => void): Shot {
    if (feed.epoch !== this.epoch) {
      this.pending = false
      this.epoch = feed.epoch
      this.serial = 0
      this.drop = this.talk = -Infinity
    }
    if (feed.serial !== this.serial) {
      this.serial = feed.serial
      this.drop = now
      this.pending = feed.serial > 0
    }
    if (s.mode !== 'auto' || s.privacy || !s.replay || feed.playing || feed.reviewing) this.pending = false
    if (s.mode !== 'auto') return s.mode
    if (feed.playing || feed.reviewing) return 'review'
    if (now - this.drop < 2450) return 'follow'
    if (hasChat && now - this.talk < 2100) return 'talk'
    if (this.pending && now - Math.max(this.drop, this.talk) >= s.wait * 1000 && now - this.requested > 1500) {
      this.requested = now
      this.pending = false
      replay()
    }
    return 'edit'
  }
}
