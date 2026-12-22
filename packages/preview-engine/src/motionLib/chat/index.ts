/**
 * 微信聊天剪辑（chat-wechat）：不露脸口播的整段剪辑做成一屏微信聊天 ——
 * 字幕一句句变成左边对方发来的消息，插进来的图片 / 视频变成右边我发出的图片 / 视频消息（视频就在消息框里播）。
 * 每来一条新消息：列表往上滚、镜头跟过去；只有左右换边（对方说完我发图 / 视频、我发完对方接着说）才推近一下、再退回正常，
 * 同一边接着说只滚不推（节拍见 schedule.ts 的 chatBeat / chatPushWindows）。
 *
 * 界面全是代码画的（时间、会话列表里的人名都是虚构的），头像可以换成工程里的图片。
 * 图片 / 视频消息的画面由引擎按 media() 报的「哪个素材的哪一秒」解好（导出会等），画的时候按 key 取。
 * 竖屏 / 方屏画手机微信，横屏画电脑版窗口（左边图标栏 + 会话列表 + 聊天区）。
 *
 * 坐标：短边 = 1000 个单位的「页面」，镜头 = 页面上的一个中心点 + 放大倍数。
 */
import type { MotionAssetDef, MotionMediaRequest } from '../../motion'
import type { MotionValues } from '../../motionParams'
import { livePicture, motionPicture, type MotionPicture } from '../../motionImages'
import { E, P, clamp, fam, icon, lerp, motion, rr, wrap, type C, type M } from '../kit'
import {
  CHAT_DEFAULTS,
  CHAT_ID,
  CHAT_LAYOUTS,
  CHAT_THEMES,
  chatBeat,
  chatDurationLabel,
  chatVideoSec,
  parseChatMsgs,
  type ChatBeat,
  type ChatMsg
} from './schedule'

// ── 配色 ────────────────────────────────────────────────────────────

type Pal = {
  bg: string
  head: string
  ink: string
  sub: string
  left: string
  leftInk: string
  right: string
  rightInk: string
  line: string
  input: string
  field: string
  icon: string
  rail: string
  railIcon: string
  list: string
  listSel: string
  listSub: string
  send: string
  sendInk: string
  hold: string
  search: string
}

const PAL: Record<'light' | 'dark', Pal> = {
  light: {
    bg: '#EDEDED',
    head: '#EDEDED',
    ink: '#111111',
    sub: '#9A9A9A',
    left: '#FFFFFF',
    leftInk: '#111111',
    right: '#95EC69',
    rightInk: '#111111',
    line: 'rgba(0,0,0,0.12)',
    input: '#F7F7F7',
    field: '#FFFFFF',
    icon: '#1A1A1A',
    rail: '#2E2E2E',
    railIcon: '#8C8C8C',
    list: '#E9E9E9',
    listSel: '#C9C9C9',
    listSub: '#999999',
    send: '#E6E6E6',
    sendInk: '#07C160',
    hold: '#D4D4D4',
    search: '#DCDCDC'
  },
  dark: {
    bg: '#111111',
    head: '#191919',
    ink: '#E6E6E6',
    sub: '#7C7C7C',
    left: '#2C2C2C',
    leftInk: '#DEDEDE',
    right: '#3EB575',
    rightInk: '#0E0E0E',
    line: 'rgba(255,255,255,0.10)',
    input: '#1C1C1C',
    field: '#2C2C2C',
    icon: '#D0D0D0',
    rail: '#141414',
    railIcon: '#6E6E6E',
    list: '#1E1E1E',
    listSel: '#353535',
    listSub: '#6E6E6E',
    send: '#2C2C2C',
    sendInk: '#3EB575',
    hold: '#2A2A2A',
    search: '#2A2A2A'
  }
}

/** 没给头像图片时：圆角方块 + 名字第一个字 */
const AVATAR_TONES = { l: '#5A8DEE', r: '#07C160' }

// ── 版式 ────────────────────────────────────────────────────────────

type Mode = 'phone' | 'desktop'

type Item = {
  side: 'l' | 'r'
  media: boolean
  /** 消息框（列表还没滚动时的页面坐标） */
  x: number
  y: number
  w: number
  h: number
  /** 头像左上角 */
  ax: number
  ay: number
  lines: string[]
}

type Geo = {
  mode: Mode
  SW: number
  SH: number
  /** 消息区（页面坐标）：上面是标题栏，下面是输入栏 */
  top: number
  bottom: number
  left: number
  right: number
  em: number
  lh: number
  padX: number
  padY: number
  radius: number
  tail: number
  avatar: number
  gap: number
  font: string
  /** 第一条消息上面那一行时间（页面 y，列表还没滚动时）；没有 = null */
  stampY: number | null
  items: Item[]
  /** 第 i 条消息到齐时列表往上滚了多少（页面单位） */
  scroll: number[]
}

/** 常见画幅：画布宽高比离它们不到 1.2% 就按它们算（预览画在缩小的画布上，宽高各自取整，比例差一点点） */
const NICE_ASPECTS = [16 / 9, 9 / 16, 1, 4 / 3, 3 / 4, 4 / 5, 5 / 4, 3 / 2, 2 / 3, 2, 1 / 2, 21 / 9, 9 / 21]

function aspectOf(w: number, h: number): number {
  const a = w / Math.max(1, h)
  for (const n of NICE_ASPECTS) if (Math.abs(a / n - 1) < 0.012) return n
  return Math.round(a * 100) / 100
}

function modeOf(raw: unknown, aspect: number): Mode {
  if (raw === 'phone' || raw === 'desktop') return raw
  return aspect >= 1.2 ? 'desktop' : 'phone'
}

let measurer: C | null = null
function measureCtx(): C | null {
  if (!measurer && typeof document !== 'undefined') measurer = document.createElement('canvas').getContext('2d')
  return measurer
}

function layoutChat(c: C, msgs: ChatMsg[], mode: Mode, SW: number, SH: number, scale: number, stamp: boolean): Geo {
  const phone = mode === 'phone'
  const b = phone
    ? { top: 180, bottom: SH - 170, left: 0, edge: 28, avatar: 100, gap: 20, em: 46, lh: 64, padX: 28, padY: 22, radius: 12, tail: 13, mediaW: 520, mediaH: 600, gapY: 34 }
    : { top: 96, bottom: SH - 220, left: 440, edge: 36, avatar: 76, gap: 18, em: 38, lh: 54, padX: 24, padY: 17, radius: 8, tail: 10, mediaW: 560, mediaH: 500, gapY: 30 }
  const right = SW
  const s = clamp(scale, 0.6, 1.6)
  const em = b.em * s
  const lh = b.lh * s
  const padX = b.padX * s
  const padY = b.padY * s
  const font = `400 ${em.toFixed(2)}px ${fam('sans')}`
  c.font = font
  const width = right - b.left
  const bubbleL = b.left + b.edge + b.avatar + b.gap
  const bubbleR = right - b.edge - b.avatar - b.gap
  const maxW = Math.max(em * 4, width - 2 * (b.edge + b.avatar + b.gap) - (phone ? 76 : width * 0.18))
  const items: Item[] = []
  const scroll: number[] = []
  let y = b.top + 30
  let stampY: number | null = null
  if (stamp) {
    stampY = y + 30
    y += 76
  }
  for (const m of msgs) {
    let w: number
    let h: number
    let lines: string[] = []
    if (m.asset) {
      const ar = m.w && m.h && m.w > 0 && m.h > 0 ? m.w / m.h : 16 / 9
      w = Math.min(b.mediaW, b.mediaH * ar)
      h = w / ar
      if (h < 160) {
        h = 160
        w = Math.min(b.mediaW * 1.2, h * ar)
      }
    } else {
      lines = wrap(c, m.text ?? '', maxW - padX * 2).filter((line, _i, all) => line || all.length === 1)
      const tw = Math.max(em, ...lines.map((line) => c.measureText(line).width))
      w = Math.min(maxW, tw + padX * 2)
      h = lines.length * lh + padY * 2
    }
    const x = m.side === 'l' ? bubbleL : bubbleR - w
    const ax = m.side === 'l' ? b.left + b.edge : right - b.edge - b.avatar
    items.push({ side: m.side, media: Boolean(m.asset), x, y, w, h, ax, ay: y, lines })
    // 新消息贴着输入栏上沿（和真的聊天界面一样）：列表要往上滚多少
    scroll.push(Math.max(0, y + Math.max(h, b.avatar) + 30 - b.bottom))
    y += Math.max(h, b.avatar) + b.gapY
  }
  return {
    mode,
    SW,
    SH,
    top: b.top,
    bottom: b.bottom,
    left: b.left,
    right,
    em,
    lh,
    padX,
    padY,
    radius: b.radius,
    tail: b.tail,
    avatar: b.avatar,
    gap: b.gap,
    font,
    stampY,
    items,
    scroll
  }
}

// ── 缓存 ────────────────────────────────────────────────────────────

type State = { key: string; msgs: ChatMsg[]; geo: Geo }
let state: State | null = null

function stateFor(v: MotionValues, w: number, h: number): State | null {
  const c = measureCtx()
  if (!c) return null
  const aspect = aspectOf(w, h)
  const SW = aspect >= 1 ? 1000 * aspect : 1000
  const SH = aspect >= 1 ? 1000 : 1000 / aspect
  const mode = modeOf(v.layout, aspect)
  const fonts = typeof document !== 'undefined' && document.fonts ? `${document.fonts.status}:${document.fonts.size}` : ''
  const stamp = typeof v.stamp === 'string' && v.stamp.trim() !== ''
  const key = JSON.stringify([v.msgs, v.fontScale, stamp, mode, aspect, fonts])
  if (state && state.key === key) return state
  const msgs = parseChatMsgs(v.msgs)
  const scale = typeof v.fontScale === 'number' ? v.fontScale : 1
  state = { key, msgs, geo: layoutChat(c, msgs, mode, SW, SH, scale, stamp) }
  return state
}

// ── 镜头 ────────────────────────────────────────────────────────────

type Cam = { cx: number; cy: number; z: number; scroll: number; beat: ChatBeat }

const numOf = (v: MotionValues, key: string, fallback: number): number => {
  const x = v[key]
  return typeof x === 'number' && Number.isFinite(x) ? x : fallback
}

/** 镜头对准一条消息时的中心（列表滚到 scroll 时）和最多推到几倍（整条消息连头像要装得下：视频消息大，推得浅一点） */
function focusOf(g: Geo, it: Item, scroll: number, zoom: number): { mx: number; my: number; zMax: number } {
  const wide = it.w + g.avatar + g.gap + 40
  const tall = Math.max(it.h, g.avatar) + 40
  return {
    mx: (Math.min(it.x, it.ax) + Math.max(it.x + it.w, it.ax + g.avatar)) / 2,
    my: it.y - scroll + Math.max(it.h, g.avatar) / 2,
    zMax: clamp(Math.min(zoom, (0.94 * g.SW) / wide, (0.9 * g.SH) / tall), 1, 3)
  }
}

/**
 * 第 t 秒的镜头：列表滚到最新那条；左右换边的那几段按节拍推近它（同一边接着说只滚、不推）。
 * 推近时镜头中心从画面中心挪向这条消息；推着的时候来了新消息，镜头从上一条滑到这一条（不是一下跳过去）。
 * 画面永远落在界面里（不露出手机 / 窗口外面）。
 */
function cameraAt(st: State, t: number, D: number, v: MotionValues): Cam {
  const g = st.geo
  const beat = chatBeat(st.msgs, t, D, { move: numOf(v, 'move', CHAT_DEFAULTS.move) })
  const center = { cx: g.SW / 2, cy: g.SH / 2, z: 1, scroll: 0, beat }
  if (beat.idx < 0) return center
  const prev = beat.idx > 0 ? g.scroll[beat.idx - 1] : 0
  const scroll = lerp(prev, g.scroll[beat.idx], beat.move)
  const zoom = numOf(v, 'zoom', CHAT_DEFAULTS.zoom)
  const cur = focusOf(g, g.items[beat.idx], scroll, zoom)
  const pre = beat.idx > 0 ? focusOf(g, g.items[beat.idx - 1], scroll, zoom) : cur
  const mx = lerp(pre.mx, cur.mx, beat.move)
  const my = lerp(pre.my, cur.my, beat.move)
  const zMax = lerp(pre.zMax, cur.zMax, beat.move)
  const z = 1 + (zMax - 1) * beat.push
  const k = zMax > 1.0001 ? beat.push : 0
  const hw = g.SW / (2 * z)
  const hh = g.SH / (2 * z)
  // 电脑版：推近时镜头进到聊天区里（左边的图标栏和会话列表跟着推出画面），不是推向会话列表
  const left = g.mode === 'desktop' ? Math.min(lerp(0, g.left - 40, k), g.SW - 2 * hw) : 0
  return {
    cx: clamp(lerp(g.SW / 2, mx, k), left + hw, g.SW - hw),
    cy: clamp(lerp(g.SH / 2, my, k), hh, g.SH - hh),
    z,
    scroll,
    beat
  }
}

function viewOf(g: Geo, cam: Cam): { x0: number; y0: number; x1: number; y1: number } {
  const hw = g.SW / (2 * cam.z)
  const hh = g.SH / (2 * cam.z)
  return { x0: cam.cx - hw, y0: cam.cy - hh, x1: cam.cx + hw, y1: cam.cy + hh }
}

const clipSecOf = (v: MotionValues): number => {
  const x = v.__clipSec
  return typeof x === 'number' && x > 0 ? x : 30
}

const mediaKey = (i: number): string => `wxc:${i}`

/**
 * 这一帧要引擎解哪些素材画面：画面里看得见的图片 / 视频消息，外加马上要冒出来的那一条（先把封面解好，弹出来时不闪灰块）。
 * 视频按 chatVideoSec 给素材里的秒：没开播 = 封面，在播 = 跟着走，播完 = 最后一帧。
 */
function chatMedia(p: number, w: number, h: number, v: MotionValues): MotionMediaRequest[] {
  const st = stateFor(v, w, h)
  if (!st || !st.msgs.length) return []
  const D = clipSecOf(v)
  const t = clamp(p) * D
  const cam = cameraAt(st, t, D, v)
  const view = viewOf(st.geo, cam)
  const out: MotionMediaRequest[] = []
  for (let i = 0; i < st.msgs.length; i += 1) {
    const m = st.msgs[i]
    if (m.at > t + 0.6) break
    if (!m.asset) continue
    const it = st.geo.items[i]
    const y = it.y - cam.scroll
    const posted = m.at <= t
    if (posted && (y + it.h < view.y0 - 60 || y > view.y1 + 60)) continue
    if (m.media === 'image') out.push({ key: mediaKey(i), assetId: m.asset, sec: 0, hold: true })
    else {
      const at = chatVideoSec(m, t)
      out.push({ key: mediaKey(i), assetId: m.asset, sec: at.sec, hold: at.hold })
    }
  }
  return out
}

// ── 画 ──────────────────────────────────────────────────────────────

function cover(c: C, pic: MotionPicture, x: number, y: number, w: number, h: number): void {
  const s = Math.max(w / Math.max(1, pic.width), h / Math.max(1, pic.height))
  const dw = pic.width * s
  const dh = pic.height * s
  c.drawImage(pic.image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

function dots3(c: C, x: number, y: number, r: number, color: string): void {
  c.fillStyle = color
  for (let i = -1; i <= 1; i += 1) {
    c.beginPath()
    c.arc(x + i * r * 3.4, y, r, 0, Math.PI * 2)
    c.fill()
  }
}

function hair(c: C, x0: number, y0: number, x1: number, y1: number, color: string, k: number): void {
  c.strokeStyle = color
  c.lineWidth = Math.max(1.2, 1 / Math.max(1e-3, k))
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.stroke()
}

function txt(c: C, s: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'left', weight = 400): void {
  if (!s) return
  c.font = `${weight} ${size.toFixed(2)}px ${fam('sans')}`
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'alphabetic'
  c.fillText(s, x, y)
}

/** 头像：工程里的图片（圆角方块裁切）；没给 / 还没解好就画色块 + 名字第一个字 */
function drawAvatar(c: C, x: number, y: number, s: number, path: string, name: string, tone: string): void {
  c.save()
  rr(c, x, y, s, s, s * 0.12)
  c.clip()
  const pic = path ? motionPicture(path) : null
  if (pic) cover(c, pic, x, y, s, s)
  else {
    c.fillStyle = tone
    c.fillRect(x, y, s, s)
    txt(c, Array.from(name.trim() || '?')[0] ?? '?', x + s / 2, y + s * 0.66, s * 0.46, '#FFFFFF', 'center', 600)
  }
  c.restore()
}

function drawTextBubble(c: C, g: Geo, it: Item, y: number, pal: Pal): void {
  const fill = it.side === 'l' ? pal.left : pal.right
  c.fillStyle = fill
  rr(c, it.x, y, it.w, it.h, g.radius)
  c.fill()
  // 小尾巴：对着头像中间
  const ty = y + Math.min(g.avatar / 2, it.h / 2)
  c.beginPath()
  if (it.side === 'l') {
    c.moveTo(it.x + 1, ty - g.tail)
    c.lineTo(it.x - g.tail, ty)
    c.lineTo(it.x + 1, ty + g.tail)
  } else {
    const xr = it.x + it.w
    c.moveTo(xr - 1, ty - g.tail)
    c.lineTo(xr + g.tail, ty)
    c.lineTo(xr - 1, ty + g.tail)
  }
  c.closePath()
  c.fill()
  c.font = g.font
  c.fillStyle = it.side === 'l' ? pal.leftInk : pal.rightInk
  c.textAlign = 'left'
  c.textBaseline = 'alphabetic'
  it.lines.forEach((line, k) => c.fillText(line, it.x + g.padX, y + g.padY + g.lh * k + g.lh / 2 + g.em * 0.36))
}

/** 图片 / 视频消息：圆角裁切的画面；视频没开播 / 播完时盖一个播放键，播着时底下一条进度；右下角时长 */
function drawMediaMsg(c: C, g: Geo, i: number, m: ChatMsg, it: Item, y: number, t: number, pal: Pal, k: number): void {
  const r = g.radius + 2
  c.save()
  rr(c, it.x, y, it.w, it.h, r)
  c.clip()
  const pic = livePicture(mediaKey(i))
  if (pic) cover(c, pic, it.x, y, it.w, it.h)
  else {
    c.fillStyle = pal.hold
    c.fillRect(it.x, y, it.w, it.h)
    icon(c, m.media === 'video' ? 'video' : 'photo', it.x + it.w / 2, y + it.h / 2, Math.min(it.w, it.h) * 0.24, 'rgba(255,255,255,0.75)')
  }
  if (m.media === 'video') {
    const at = chatVideoSec(m, t)
    const s = Math.min(it.w, it.h)
    if (!at.playing) {
      const cx = it.x + it.w / 2
      const cy = y + it.h / 2
      const rad = Math.max(30, s * 0.13)
      c.fillStyle = 'rgba(0,0,0,0.32)'
      c.beginPath()
      c.arc(cx, cy, rad, 0, Math.PI * 2)
      c.fill()
      c.strokeStyle = 'rgba(255,255,255,0.92)'
      c.lineWidth = Math.max(3, rad * 0.07)
      c.stroke()
      icon(c, 'player-play', cx + rad * 0.06, cy, rad * 1.05, '#FFFFFF', { fill: true })
    } else {
      const dur = Math.max(0.05, m.dur ?? 3)
      const done = clamp((t - (m.play ?? m.at)) / dur)
      c.fillStyle = 'rgba(255,255,255,0.28)'
      c.fillRect(it.x, y + it.h - 6, it.w, 6)
      c.fillStyle = 'rgba(255,255,255,0.92)'
      c.fillRect(it.x, y + it.h - 6, it.w * done, 6)
    }
    const label = chatDurationLabel(m.dur ?? 3)
    const size = Math.max(22, s * 0.075)
    c.save()
    c.shadowColor = 'rgba(0,0,0,0.55)'
    c.shadowBlur = Math.min(24, 6 * k)
    txt(c, label, it.x + it.w - size * 0.7, y + it.h - size * 0.8, size, '#FFFFFF', 'right', 500)
    c.restore()
  }
  c.restore()
}

function drawPhoneChrome(c: C, g: Geo, v: MotionValues, pal: Pal, k: number): void {
  const { SW, SH } = g
  // 状态栏 + 标题栏
  c.fillStyle = pal.head
  c.fillRect(-SW, -SH, SW * 3, SH + g.top)
  const clock = typeof v.clock === 'string' && v.clock.trim() ? v.clock.trim() : '9:41'
  txt(c, clock, 64, 46, 30, pal.ink, 'left', 600)
  icon(c, 'antenna-bars-5', SW - 158, 36, 32, pal.ink)
  icon(c, 'wifi', SW - 112, 36, 32, pal.ink)
  icon(c, 'battery-4', SW - 60, 36, 38, pal.ink)
  icon(c, 'chevron-right', 46, 122, 48, pal.ink, { rot: Math.PI })
  const unread = typeof v.unread === 'string' ? v.unread.trim() : ''
  if (unread) txt(c, unread, 82, 136, 34, pal.ink, 'left', 500)
  const title = typeof v.title === 'string' && v.title.trim() ? v.title.trim() : '聊天'
  txt(c, Array.from(title).slice(0, 14).join(''), SW / 2, 136, 36, pal.ink, 'center', 600)
  dots3(c, SW - 62, 122, 5, pal.ink)
  hair(c, -SW, g.top, SW * 2, g.top, pal.line, k)
  // 输入栏
  const y0 = g.bottom
  c.fillStyle = pal.input
  c.fillRect(-SW, y0, SW * 3, SH * 2)
  hair(c, -SW, y0, SW * 2, y0, pal.line, k)
  const iy = y0 + 66
  const ring = (x: number, name: string, size = 30): void => {
    c.strokeStyle = pal.icon
    c.lineWidth = 3.2
    c.beginPath()
    c.arc(x, iy, 27, 0, Math.PI * 2)
    c.stroke()
    icon(c, name, x, iy, size, pal.icon)
  }
  ring(54, 'microphone', 28)
  c.fillStyle = pal.field
  rr(c, 104, iy - 38, SW - 104 - 170, 76, 12)
  c.fill()
  ring(SW - 128, 'mood-smile', 34)
  ring(SW - 54, 'plus', 30)
  // 手机底部的横条
  c.fillStyle = pal.ink
  c.globalAlpha *= 0.85
  rr(c, SW / 2 - 140, SH - 22, 280, 9, 4.5)
  c.fill()
  c.globalAlpha /= 0.85
}

const LIST_NAMES = ['文件传输助手', '工作群', '妈妈', '设计师Momo', '老王', '读书会', '周末去哪儿', '小鹿']
const LIST_SNIPS = ['[图片]', '收到，晚点看', '好的', '[视频]', '周末一起？', '辛苦啦', '这个可以', '在路上了']
const LIST_TIMES = ['20:12', '昨天', '昨天', '星期二', '星期一', '10/12', '10/09', '10/02']
const LIST_TONES = ['#59B2F2', '#F2994A', '#EB5757', '#BB6BD9', '#27AE60', '#2D9CDB', '#F2C94C', '#9B51E0']

function drawDesktopChrome(c: C, g: Geo, v: MotionValues, pal: Pal, k: number, latest: string): void {
  const { SW, SH } = g
  const title = typeof v.title === 'string' && v.title.trim() ? v.title.trim() : '聊天'
  // 图标栏
  c.fillStyle = pal.rail
  c.fillRect(-SW, -SH, SW + 92, SH * 3)
  drawAvatar(c, 16, 34, 60, typeof v.avatarR === 'string' ? v.avatarR : '', typeof v.nameR === 'string' && v.nameR ? v.nameR : '我', AVATAR_TONES.r)
  icon(c, 'message-circle', 46, 164, 40, '#07C160', { fill: true })
  icon(c, 'user', 46, 244, 38, pal.railIcon)
  icon(c, 'folder', 46, 324, 38, pal.railIcon)
  icon(c, 'settings', 46, SH - 60, 38, pal.railIcon)
  // 会话列表
  c.fillStyle = pal.list
  c.fillRect(92, -SH, 348, SH * 3)
  c.fillStyle = pal.search
  rr(c, 108, 28, 264, 48, 8)
  c.fill()
  icon(c, 'search', 134, 52, 24, pal.listSub)
  txt(c, '搜索', 156, 61, 24, pal.listSub)
  c.fillStyle = pal.search
  rr(c, 384, 28, 44, 48, 8)
  c.fill()
  icon(c, 'plus', 406, 52, 24, pal.listSub)
  const rows = [{ name: title, snip: latest, time: '21:30', tone: AVATAR_TONES.l, path: typeof v.avatarL === 'string' ? v.avatarL : '' }].concat(
    LIST_NAMES.map((name, i) => ({ name, snip: LIST_SNIPS[i], time: LIST_TIMES[i], tone: LIST_TONES[i], path: '' }))
  )
  rows.forEach((row, i) => {
    const y = 100 + i * 112
    if (y > SH) return
    if (i === 0) {
      c.fillStyle = pal.listSel
      c.fillRect(92, y, 348, 112)
    }
    drawAvatar(c, 110, y + 20, 72, row.path, row.name, row.tone)
    txt(c, Array.from(row.name).slice(0, 7).join(''), 198, y + 50, 28, pal.ink)
    txt(c, Array.from(row.snip).slice(0, 10).join(''), 198, y + 88, 23, pal.listSub)
    txt(c, row.time, 424, y + 48, 21, pal.listSub, 'right')
  })
  hair(c, 440, -SH, 440, SH * 2, pal.line, k)
}

function drawDesktopBars(c: C, g: Geo, v: MotionValues, pal: Pal, k: number): void {
  const { SW, SH } = g
  const title = typeof v.title === 'string' && v.title.trim() ? v.title.trim() : '聊天'
  c.fillStyle = pal.head
  c.fillRect(g.left, -SH, SW * 2, SH + g.top)
  txt(c, Array.from(title).slice(0, 24).join(''), g.left + 40, 60, 34, pal.ink, 'left', 500)
  dots3(c, SW - 56, 50, 4.5, pal.ink)
  hair(c, g.left, g.top, SW * 2, g.top, pal.line, k)
  const y0 = g.bottom
  c.fillStyle = pal.head
  c.fillRect(g.left, y0, SW * 2, SH * 2)
  hair(c, g.left, y0, SW * 2, y0, pal.line, k)
  const tools = ['mood-smile', 'folder', 'scan', 'message-dots']
  tools.forEach((name, i) => icon(c, name, g.left + 48 + i * 62, y0 + 44, 34, pal.sub))
  c.fillStyle = pal.send
  rr(c, SW - 196, SH - 78, 156, 54, 6)
  c.fill()
  txt(c, '发送(S)', SW - 118, SH - 41, 26, pal.sendInk, 'center', 500)
}

function drawChat(m: M): void {
  const { c, w, h, t, D, v } = m
  const st = stateFor(v, w, h)
  if (!st) return
  const g = st.geo
  const pal = PAL[v.theme === 'dark' ? 'dark' : 'light']
  const cam = cameraAt(st, t, D, v)
  const k0 = Math.min(w, h) / 1000
  const k = k0 * cam.z
  c.save()
  c.fillStyle = pal.bg
  c.fillRect(0, 0, w, h)
  c.translate(w / 2, h / 2)
  c.scale(k, k)
  c.translate(-cam.cx, -cam.cy)
  const view = viewOf(g, cam)
  const idx = cam.beat.idx
  const latestMsg = idx >= 0 ? st.msgs[idx] : null
  const latest = !latestMsg ? '' : latestMsg.asset ? (latestMsg.media === 'video' ? '[视频]' : '[图片]') : latestMsg.text ?? ''
  if (g.mode === 'desktop') drawDesktopChrome(c, g, v, pal, k, latest)
  const avatarL = typeof v.avatarL === 'string' ? v.avatarL : ''
  const avatarR = typeof v.avatarR === 'string' ? v.avatarR : ''
  const title = typeof v.title === 'string' && v.title.trim() ? v.title.trim() : '聊天'
  const nameL = typeof v.nameL === 'string' && v.nameL.trim() ? v.nameL.trim() : title
  const nameR = typeof v.nameR === 'string' && v.nameR.trim() ? v.nameR.trim() : '我'
  const pop = v.pop !== false
  // 消息区（列表在标题栏和输入栏之间滚动）
  c.save()
  c.beginPath()
  c.rect(g.left, g.top, g.right - g.left, g.bottom - g.top)
  c.clip()
  const stamp = typeof v.stamp === 'string' ? v.stamp.trim() : ''
  if (g.stampY !== null && stamp) txt(c, stamp, (g.left + g.right) / 2, g.stampY - cam.scroll + 10, g.mode === 'phone' ? 30 : 26, pal.sub, 'center')
  for (let i = 0; i <= idx; i += 1) {
    const it = g.items[i]
    const msg = st.msgs[i]
    const y = it.y - cam.scroll
    if (y + Math.max(it.h, g.avatar) < view.y0 - 20 || y > view.y1 + 20) continue
    const age = t - msg.at
    const a = pop ? clamp(age / 0.1) : 1
    if (a <= 0) continue
    c.save()
    c.globalAlpha *= a
    drawAvatar(c, it.ax, y, g.avatar, it.side === 'l' ? avatarL : avatarR, it.side === 'l' ? nameL : nameR, AVATAR_TONES[it.side])
    // 新消息从头像那一侧的上角弹出来
    if (pop && age < CHAT_DEFAULTS.pop) {
      const s = 0.78 + 0.22 * E.outBack(clamp(age / CHAT_DEFAULTS.pop))
      const ox = it.side === 'l' ? it.x : it.x + it.w
      c.translate(ox, y)
      c.scale(s, s)
      c.translate(-ox, -y)
    }
    if (it.media) drawMediaMsg(c, g, i, msg, it, y, t, pal, k)
    else drawTextBubble(c, g, it, y, pal)
    c.restore()
  }
  c.restore()
  if (g.mode === 'phone') drawPhoneChrome(c, g, v, pal, k)
  else drawDesktopBars(c, g, v, pal, k)
  c.restore()
}

const anim = <T extends { group: string }>(def: T): T => ({ ...def, group: 'anim' })

const CHAT_MOTION = motion({
  id: CHAT_ID,
  name: '微信聊天剪辑',
  cat: 'social',
  sec: 30,
  build: 0.3,
  exitMode: 'self',
  note:
    '整段剪辑做成一屏微信聊天（不露脸口播）：字幕一句句变成左边对方发来的消息，插进来的图片 / 视频变成右边我发出的图片 / 视频消息（视频在消息框里播）。' +
    '每来一条新消息，列表往上滚、镜头跟过去；只有左右换边时才推近一下、再退回正常，同一边接着说只移不推。竖屏是手机微信，横屏是电脑版窗口。整屏不透明，铺满整段',
  params: [
    { key: 'msgs', label: '消息表（工具写的）', type: 'text', group: 'text', default: '[]', hidden: true, omitDefault: true },
    { key: 'owned', label: '收进聊天的片段（工具写的）', type: 'text', group: 'text', default: '', hidden: true },
    // 下面两个只给工具记「上次怎么收的消息」，改外观再调一次时照旧
    { key: 'merge', label: '挨得近的短字幕并成一条（工具记的）', type: 'toggle', group: 'text', default: false, hidden: true },
    { key: 'lead', label: '视频比镜头早几秒出现、开播（工具记的）', type: 'range', group: 'anim', default: CHAT_DEFAULTS.lead, min: 0, max: 1, step: 0.01, hidden: true },
    P.text('title', '聊天标题（对方的名字）', '聊天'),
    P.text('nameL', '左边的名字（没头像图时取第一个字）', ''),
    P.text('nameR', '右边的名字', '我'),
    { ...P.image('avatarL', '左边头像（对方）'), material: false },
    { ...P.image('avatarR', '右边头像（我）'), material: false },
    P.pick('theme', '配色', 'light', CHAT_THEMES),
    P.pick('layout', '界面', 'auto', CHAT_LAYOUTS),
    P.num('fontScale', '字号', 1, 0.7, 1.5, 0.01),
    P.text('clock', '状态栏时间', '9:41'),
    P.text('stamp', '第一条消息上面的时间', ''),
    P.text('unread', '返回键旁的未读数', ''),
    P.num('zoom', '左右换边时推近幅度', CHAT_DEFAULTS.zoom, 1, 2, 0.01, '倍', 'anim'),
    P.num('move', '移到下一条用时', CHAT_DEFAULTS.move, 0.1, 1, 0.01, '秒', 'anim'),
    anim(P.flag('pop', '消息弹出动画', true))
  ],
  draw: drawChat
})

export const CHAT_MOTIONS: MotionAssetDef[] = [{ ...CHAT_MOTION, media: chatMedia }]

export { CHAT_ID }
