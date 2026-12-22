/**
 * 宣传展示 · 作品轮播类风格 20–24（和第二种「作品轮播墙」fx-eb6-reel 同一套机制，换五种画面）：
 * - fx-eb6-tunnel 穿梭隧道：作品挂在一条往里延伸的隧道四壁上，镜头一直往前飞；主角从隧道深处飞出来放大
 * - fx-eb6-feed   刷屏信息流：一台手机里竖着刷作品（上滑换下一条、双击冒爱心、右边点赞评论分享），背后一面压暗的作品墙
 * - fx-eb6-deck   卡片翻叠：一叠白边相片卡，最上面那张是主角，换下一个时它被甩出去、后面的升上来；收尾摊成一把扇子
 * - fx-eb6-bento  便当拼格：几格大小不一的拼格同时在播，轮到谁它就换进最大那格、别的格子挪位置让开
 * - fx-eb6-tvwall 电视墙：一面老电视墙每台都在播，轮到的那台一跳台（雪花一闪）放大到正中，左上角 CH 台号
 *
 * 机制（和 fx-eb6-reel 一样，适用于第 20–24 种排列）：作品 1 = 这一层自己（主画面轨上的那段），
 * 作品 2–9 = 素材位 img…img8（放在它上面的轨）；heroes 是每个作品当主角的时间（有配乐就踩小节头），labels 每个作品「名字/说明」；
 * 收尾 endSec 秒压一个大标题 endTitle + 副标题 endSub。
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { C, I, R, T, clamp, clamp01, frameOf, pictOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'
import { icon as tabler } from './motionLib/kit'

const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

export type Look = { id: string; style: number; name: string; desc: string; accent: string; title: string }
export const REELS2: Look[] = [
  { id: 'tunnel', style: 20, name: '穿梭隧道', desc: '作品挂在一条往里延伸的隧道四壁上，镜头一直往前飞；轮到谁它就从隧道深处飞出来放大，旁边编号 + 名字 + 说明', accent: '#3ee0ff', title: 'SHOWREEL' },
  { id: 'feed', style: 21, name: '刷屏信息流', desc: '一台手机里竖着刷作品：上滑换下一条、双击冒爱心，右边点赞 / 评论 / 分享，底下 @名字 + 说明，背后一面压暗的作品墙', accent: '#fe2c55', title: '' },
  { id: 'deck', style: 22, name: '卡片翻叠', desc: '米色纸面上一叠白边相片卡，最上面那张是主角；换下一个时它被甩出去、后面的升上来；收尾所有卡摊成一把扇子 + 大标题', accent: '#ff5a36', title: 'PORTFOLIO' },
  { id: 'bento', style: 23, name: '便当拼格', desc: '深色底上几格大小不一的拼格同时在播，轮到谁它就换进最大那格、别的格子挪位置让开，大格里压编号 + 名字 + 说明', accent: '#c6ff3d', title: 'SHOWCASE' },
  { id: 'tvwall', style: 24, name: '电视墙', desc: '一面老电视墙每台都在播（扫描线、偶尔雪花），轮到的那台跳台一闪、放大到正中，左上角 CH 台号，下面名字 + 说明', accent: '#ffcc33', title: 'ON AIR' }
]
const LOOK_BY_ID = new Map(REELS2.map((l) => [`fx-eb6-${l.id}`, l]))
export const REELS2_IDS: ReadonlySet<string> = new Set(LOOK_BY_ID.keys())

export const REELS2_ASSETS: Eb3EffectDef[] = REELS2.map((L) => ({
  id: `fx-eb6-${L.id}`,
  name: `宣传展示·${L.name}（作品轮播，整片：${L.desc}。作品 1 = 这一层自己，作品 2–9 = 素材位 img…img8）`,
  category: 'eb3' as const,
  durationFrames: 300,
  params: [
    T('title', '顶上的小标题（空 = 不要）', L.title),
    T('labels', '每个作品的标签（按作品顺序用 | 分隔，一项写「名字/说明」；作品 1 是这一层自己）', ''),
    T('heroes', '主角出场时间（秒，逗号分隔，第 N 个 = 第 N 个作品；空 = 开场后每 heroSec 秒一个）', ''),
    sec(R('introSec', '开场用时（之后才开始轮主角）', 'anim', 0, 6, 0.01, 1.4)),
    sec(R('heroSec', '自动排时：每个作品当主角多久', 'anim', 0.6, 8, 0.01, 1.8)),
    T('endTitle', '收尾大标题（/ 换行；空 = 不要收尾）', 'MADE WITH AI'),
    T('endSub', '收尾副标题', '一个人，剪出一整个团队'),
    sec(R('endSec', '收尾停多久（从片尾往前算）', 'anim', 0, 6, 0.01, 2)),
    C('accent', '强调色', L.accent),
    ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `作品 ${i + 2}`))
  ]
}))

// ── 共用：作品、时间表、画法小工具 ──────────────────────────────────

export type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
export type Src = { img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number }
export type St = {
  ctx: Ctx
  W: number
  H: number
  S: number
  land: boolean
  t: number
  dur: number
  n: number
  accent: string
  src: (k: number) => Src | null
  lab: (k: number) => { name: string; sub: string }
  heroes: number[]
  /** 当前主角（-1 = 还在开场） */
  hi: number
  /** 当前主角出场了几秒、这一段多长 */
  hl: number
  hlen: number
  kIn: number
  kOut: number
  heroK: number
  ending: boolean
  kEnd: number
  endAt: number
  introSec: number
  title: string
  endTitle: string
  endSub: string
}

export const easeOut = (u: number): number => 1 - (1 - clamp01(u)) ** 3
export const easeInOut = (u: number): number => {
  const x = clamp01(u)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
export const easeBack = (u: number): number => {
  const k = clamp01(u) - 1
  return 1 + 2.2 * k * k * k + 1.2 * k * k
}
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k
export const lerpBox = (a: Box, b: Box, k: number): Box => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k) })
export const hash = (x: number): number => {
  const s = Math.sin(x * 127.1 + 311.7) * 43758.5453
  return s - Math.floor(s)
}
export const nn = (k: number): string => String(Math.max(0, Math.round(k))).padStart(2, '0')
export const isCjk = (s: string): boolean => /[\u3400-\u9fff]/.test(s)
export const arOf = (s: Src | null, def = 16 / 9): number => (s ? s.sw / Math.max(1, s.sh) : def)
export function fitIn(area: Box, ar: number): Box {
  let w = area.w
  let h = w / ar
  if (h > area.h) {
    h = area.h
    w = h * ar
  }
  return { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }
}
export const scaleAt = (b: Box, s: number, cx = b.x + b.w / 2, cy = b.y + b.h / 2): Box => ({ x: cx + (b.x - cx) * s, y: cy + (b.y - cy) * s, w: b.w * s, h: b.h * s })

export function rrPath(g: Ctx, b: Box, r: number): void {
  const k = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  g.beginPath()
  g.moveTo(b.x + k, b.y)
  g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, k)
  g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, k)
  g.arcTo(b.x, b.y + b.h, b.x, b.y, k)
  g.arcTo(b.x, b.y, b.x + b.w, b.y, k)
  g.closePath()
}
export function fillRR(g: Ctx, b: Box, r: number, c: string): void {
  rrPath(g, b, r)
  g.fillStyle = c
  g.fill()
}
/** 画面 cover 进圆角框（没画面就是一块底色） */
export function drawSrc(g: Ctx, src: Src | null, b: Box, r: number, fill = '#22242b', zoom = 1): void {
  if (b.w < 1 || b.h < 1) return
  g.save()
  rrPath(g, b, r)
  g.fillStyle = fill
  g.fill()
  g.clip()
  if (src) {
    const s = Math.max(b.w / src.sw, b.h / src.sh) * zoom
    const dw = src.sw * s
    const dh = src.sh * s
    g.drawImage(src.img, src.sx, src.sy, src.sw, src.sh, b.x + (b.w - dw) / 2, b.y + (b.h - dh) / 2, dw, dh)
  }
  g.restore()
}
export function fitFont(g: Ctx, text: string, font: string, w: number, h: number): number {
  g.font = effectFont(font, 100)
  const m = g.measureText(text)
  const tw = Math.max(1, m.width)
  const th = Math.max(1, (m.actualBoundingBoxAscent || 72) + (m.actualBoundingBoxDescent || 0))
  return Math.max(4, Math.min((100 * w) / tw, (100 * h) / th))
}

/** 编号「03 / 06」+ 名字 + 一行说明；align left 时左边一道强调色竖条 */
export function labelBlock(st: St, k: number, lz: Box, a: number, ink: string, sub: string, align: 'left' | 'center' = 'left'): void {
  if (a <= 0.01) return
  const { ctx, S } = st
  const lab = st.lab(k)
  const num = `${nn(k + 1)} / ${nn(Math.max(st.heroes.length, st.n))}`
  ctx.save()
  ctx.globalAlpha *= a
  ctx.translate(align === 'left' ? (1 - a) * S * 0.05 : 0, align === 'center' ? (1 - a) * S * 0.03 : 0)
  let tx = lz.x
  let tw = lz.w
  if (align === 'left') {
    ctx.fillStyle = st.accent
    ctx.fillRect(lz.x, lz.y, Math.max(3, S * 0.008), lz.h * 0.92)
    tx = lz.x + S * 0.03
    tw = lz.w - S * 0.03
  }
  const x = align === 'center' ? lz.x + lz.w / 2 : tx
  ctx.textAlign = align
  ctx.textBaseline = 'top'
  const fsNum = Math.min(fitFont(ctx, num, 'unbounded', tw * 0.5, lz.h * 0.2), S * 0.03)
  ctx.font = effectFont('unbounded', fsNum)
  ctx.fillStyle = st.accent
  ctx.fillText(num, x, lz.y)
  const nameFont = isCjk(lab.name) ? 'heavy' : 'anton'
  const fsName = Math.min(fitFont(ctx, lab.name, nameFont, tw, lz.h * 0.42), S * 0.1)
  ctx.font = effectFont(nameFont, fsName)
  ctx.fillStyle = ink
  ctx.fillText(lab.name, x, lz.y + fsNum * 1.5)
  if (lab.sub) {
    const fsSub = Math.min(fitFont(ctx, lab.sub, 'heavy', tw, lz.h * 0.2), S * 0.038)
    ctx.font = effectFont('heavy', fsSub)
    ctx.fillStyle = sub
    ctx.fillText(lab.sub, x, lz.y + fsNum * 1.5 + fsName * 1.15)
  }
  ctx.restore()
}

/** 顶上小标题（胶囊底） */
export function topTitle(st: St, y: number, pill: string, color: string): void {
  if (!st.title || st.ending) return
  const { ctx, W, H, land } = st
  const k = easeOut(clamp01(st.t / 0.6))
  const fs = fitFont(ctx, st.title, 'unbounded', W * 0.5, H * (land ? 0.045 : 0.026))
  ctx.save()
  ctx.globalAlpha = k
  ctx.font = effectFont('unbounded', fs)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const tw = ctx.measureText(st.title).width
  fillRR(ctx, { x: W / 2 - tw / 2 - fs * 0.8, y: y - fs * 0.85, w: tw + fs * 1.6, h: fs * 1.7 }, fs * 0.85, pill)
  ctx.fillStyle = color
  ctx.fillText(st.title, W / 2, y)
  ctx.restore()
}

/** 底部进度点 */
export function dots(st: St, y: number, off: string): void {
  if (st.heroes.length < 2 || st.ending) return
  const { ctx, W, S } = st
  const r = Math.max(2, S * 0.007)
  for (let k = 0; k < st.heroes.length; k += 1) {
    const on = k === st.hi
    const x = W / 2 + (k - (st.heroes.length - 1) / 2) * r * 4
    if (on) fillRR(ctx, { x: x - r * 2, y: y - r, w: r * 4, h: r * 2 }, r, st.accent)
    else {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = off
      ctx.fill()
    }
  }
}

/** 收尾：压一层底 + 大标题（/ 换行）+ 强调色胶囊里的副标题 */
export function endBlock(st: St, scrim: string, ink: string): void {
  if (!st.ending) return
  const { ctx, W, H, S, land } = st
  ctx.save()
  ctx.globalAlpha = st.kEnd
  ctx.fillStyle = scrim
  ctx.fillRect(0, 0, W, H)
  ctx.restore()
  const k = easeOut(clamp01((st.t - st.endAt - 0.15) / 0.5))
  const lines = st.endTitle.split('/').map((s) => s.trim()).filter(Boolean).slice(0, 3)
  if (!lines.length) return
  const zh = H * (land ? 0.34 : 0.2)
  const lh = zh / lines.length
  const fs = Math.min(...lines.map((ln) => fitFont(ctx, isCjk(ln) ? ln : ln.toUpperCase(), isCjk(ln) ? 'heavy' : 'anton', W * 0.86, lh * 0.82)))
  const y0 = H / 2 - zh / 2 - H * 0.03
  ctx.save()
  ctx.globalAlpha = k
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  lines.forEach((ln, i) => {
    const txt = isCjk(ln) ? ln : ln.toUpperCase()
    ctx.font = effectFont(isCjk(ln) ? 'heavy' : 'anton', fs)
    ctx.fillStyle = ink
    ctx.fillText(txt, W / 2, y0 + lh * (i + 0.5) + (1 - k) * lh * 0.4)
  })
  if (st.endSub) {
    const fsS = Math.min(fitFont(ctx, st.endSub, 'heavy', W * 0.7, H * 0.035), S * 0.05)
    ctx.font = effectFont('heavy', fsS)
    const sw = ctx.measureText(st.endSub).width
    const sy = y0 + zh + fsS * 1.2
    fillRR(ctx, { x: W / 2 - sw / 2 - fsS * 0.8, y: sy - fsS * 0.85, w: sw + fsS * 1.6, h: fsS * 1.7 }, fsS * 0.85, st.accent)
    ctx.fillStyle = onColor(st.accent)
    ctx.fillText(st.endSub, W / 2, sy)
  }
  ctx.restore()
}
export function onColor(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return '#ffffff'
  const v = parseInt(m[1] as string, 16)
  const lum = (0.299 * ((v >> 16) & 255) + 0.587 * ((v >> 8) & 255) + 0.114 * (v & 255)) / 255
  return lum > 0.62 ? '#111111' : '#ffffff'
}

/** 作品 / 时间表：和 fx-eb6-reel 同一套口径 */
export function stateOf(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools, L: Pick<Look, 'id' | 'accent' | 'title'>): St {
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 10)
  const snap = tools.snapshot(`eb6-${L.id}`, work)
  let host: Src | null = null
  if (snap && box.w > 2 && box.h > 2) {
    const sx = Math.max(0, box.x)
    const sy = Math.max(0, box.y)
    host = { img: snap, sx, sy, sw: Math.min(box.w, W - sx), sh: Math.min(box.h, H - sy) }
  }
  const all: Array<Src | null> = [host]
  for (let k = 0; k < SLOTS; k += 1) {
    const token = wstr(v, slotKey(k), '')
    if (!token) continue
    const p = pictOf(tools.image(token) ?? null)
    all.push(p ? { img: p.img, sx: 0, sy: 0, sw: p.iw, sh: p.ih } : null)
  }
  const n = Math.max(1, all.length)
  const labels = wstr(v, 'labels', '').split('|').map((s) => s.trim())
  const introSec = clamp(wnum(v, 'introSec', 1.4), 0, 10)
  const heroSec = clamp(wnum(v, 'heroSec', 1.8), 0.4, 20)
  const endTitle = wstr(v, 'endTitle', 'MADE WITH AI').trim()
  const endSec = endTitle ? clamp(wnum(v, 'endSec', 2), 0, Math.max(0, dur - 0.5)) : 0
  const endAt = dur - endSec
  let heroes = wstr(v, 'heroes', '')
    .split(/[,，\s]+/)
    .map((s) => parseFloat(s))
    .filter((x) => Number.isFinite(x) && x >= 0)
  if (!heroes.length) heroes = Array.from({ length: n }, (_, k) => introSec + k * heroSec)
  heroes = heroes.slice(0, n).filter((x) => x < endAt)
  let hi = -1
  heroes.forEach((x, k) => {
    if (x <= t + 1e-6) hi = k
  })
  const ending = endSec > 0 && t >= endAt
  const hs = hi >= 0 ? (heroes[hi] as number) : 0
  const he = hi >= 0 ? Math.min(hi + 1 < heroes.length ? (heroes[hi + 1] as number) : endAt, endAt) : 0
  const hl = hi >= 0 ? t - hs : t
  const hlen = hi >= 0 ? Math.max(0.3, he - hs) : Math.max(0.3, heroes[0] ?? introSec)
  const kIn = hi >= 0 && !ending ? clamp01(hl / Math.min(0.45, hlen * 0.45)) : 0
  const kOut = hi >= 0 && !ending ? easeInOut(clamp01((hl - (hlen - 0.28)) / 0.28)) : 0
  const heroK = Math.max(0, Math.min(easeBack(kIn), 1 - kOut * 0.999))
  const kEnd = ending ? easeInOut(clamp01((t - endAt) / Math.min(0.8, endSec * 0.6))) : 0
  return {
    ctx,
    W,
    H,
    S,
    land,
    t,
    dur,
    n,
    accent: wstr(v, 'accent', L.accent) || L.accent,
    src: (k) => all[((k % n) + n) % n] ?? null,
    lab: (k) => {
      const [name, ...rest] = (labels[k] ?? '').split('/')
      return { name: (name ?? '').trim() || `作品 ${nn(k + 1)}`, sub: rest.join('/').trim() }
    },
    heroes,
    hi,
    hl,
    hlen,
    kIn,
    kOut,
    heroK,
    ending,
    kEnd,
    endAt,
    introSec,
    title: wstr(v, 'title', L.title).trim(),
    endTitle,
    endSub: wstr(v, 'endSub', '').trim()
  }
}

// ── 20 穿梭隧道 ─────────────────────────────────────────────────────

function paintTunnel(st: St): void {
  const { ctx, W, H, S, t, n, land } = st
  const vx = W / 2
  const vy = H / 2
  const bg = ctx.createRadialGradient(vx, vy, 0, vx, vy, Math.hypot(W, H) * 0.6)
  bg.addColorStop(0, '#10243a')
  bg.addColorStop(1, '#03060b')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  // 镜头一直往前飞（主角在场时慢一点，收尾停下）
  // 镜头一直往前飞，收尾慢慢停下
  const speed = 0.7
  const camPos = speed * (st.ending ? st.endAt + (t - st.endAt) * (1 - st.kEnd) * 0.5 : t)
  // 隧道的一圈圈框线
  const RING = 0.6
  const NR = 16
  ctx.lineWidth = Math.max(1, S * 0.0018)
  for (let i = 0; i < NR; i += 1) {
    const z = ((((i * RING - camPos) % (NR * RING)) + NR * RING) % (NR * RING)) + 0.3
    const a = clamp01(1.4 / z) * 0.5 * clamp01((z - 0.3) / 0.4)
    ctx.strokeStyle = `rgba(62,224,255,${(a * 0.45).toFixed(3)})`
    const hw = (W * 0.62) / z
    const hh = (H * 0.62) / z
    ctx.strokeRect(vx - hw, vy - hh, hw * 2, hh * 2)
  }
  // 四壁上的作品
  const D = 0.42
  const base = Math.floor(camPos / D)
  const items: Array<{ z: number; b: Box; src: Src | null; a: number }> = []
  for (let j = base - 2; j < base + 24; j += 1) {
    const z = j * D - camPos + 0.6
    if (z < 0.22 || z > 9.5) continue
    const side = ((j % 4) + 4) % 4
    const wk = (((j * 5 + 3) % n) + n) % n
    const src = st.src(wk)
    const ar = clamp(arOf(src), 0.56, 1.8)
    const fw = W * (land ? 0.3 : 0.42)
    let fh = fw / ar
    let fw2 = fw
    if (fh > H * 0.36) {
      fh = H * 0.36
      fw2 = fh * ar
    }
    const jit = hash(j * 1.31) - 0.5
    const X = side === 0 ? -W * 0.42 : side === 2 ? W * 0.42 : jit * W * 0.36
    const Y = side === 1 ? -H * 0.4 : side === 3 ? H * 0.4 : jit * H * 0.3
    const a = clamp01((9.5 - z) / 3) * clamp01((z - 0.22) / 0.3)
    items.push({ z, src, a, b: { x: vx + (X - fw2 / 2) / z, y: vy + (Y - fh / 2) / z, w: fw2 / z, h: fh / z } })
  }
  items.sort((p, q) => q.z - p.z)
  for (const it of items) {
    ctx.save()
    ctx.globalAlpha = it.a
    drawSrc(ctx, it.src, it.b, Math.min(it.b.w, it.b.h) * 0.06, '#0d1826')
    ctx.strokeStyle = 'rgba(62,224,255,0.35)'
    ctx.lineWidth = Math.max(1, S * 0.002)
    rrPath(ctx, it.b, Math.min(it.b.w, it.b.h) * 0.06)
    ctx.stroke()
    // 远处的压暗、像雾
    const fog = clamp01((it.z - 1.2) / 7) * 0.75
    if (fog > 0.01) fillRR(ctx, it.b, Math.min(it.b.w, it.b.h) * 0.06, `rgba(3,8,14,${fog.toFixed(3)})`)
    ctx.restore()
  }
  // 深处一点亮光
  const glow = ctx.createRadialGradient(vx, vy, 0, vx, vy, S * 0.25)
  glow.addColorStop(0, 'rgba(160,240,255,0.35)')
  glow.addColorStop(1, 'rgba(160,240,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(vx - S * 0.25, vy - S * 0.25, S * 0.5, S * 0.5)
  const dim = Math.max(st.heroK * 0.62, st.kEnd * 0.7)
  if (dim > 0.01) {
    ctx.fillStyle = `rgba(2,5,10,${dim.toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
  }
  topTitle(st, H * (land ? 0.07 : 0.05), 'rgba(0,0,0,0.45)', '#ffffff')
  // 主角：从隧道深处（消失点）飞出来，退场时继续往镜头飞、淡掉
  if (st.hi >= 0 && !st.ending && st.heroK > 0.001) {
    const src = st.src(st.hi)
    const zone = land ? { x: W * 0.05, y: H * 0.13, w: W * 0.58, h: H * 0.74 } : { x: W * 0.06, y: H * 0.15, w: W * 0.88, h: H * 0.5 }
    const hb = fitIn(zone, clamp(arOf(src), 0.5, 2.2))
    const kk = easeOut(st.kIn)
    const s = lerp(0.04, 1, kk) * (1 + st.kOut * 0.35)
    const cx = lerp(vx, hb.x + hb.w / 2, kk)
    const cy = lerp(vy, hb.y + hb.h / 2, kk)
    const b = { x: cx - (hb.w * s) / 2, y: cy - (hb.h * s) / 2, w: hb.w * s, h: hb.h * s }
    ctx.save()
    ctx.globalAlpha = clamp01(kk * 2) * (1 - st.kOut)
    ctx.shadowColor = rgbaOf(st.accent, 0.6)
    ctx.shadowBlur = S * 0.06
    fillRR(ctx, b, Math.min(b.w, b.h) * 0.04, '#000')
    ctx.shadowColor = 'transparent'
    drawSrc(ctx, src, b, Math.min(b.w, b.h) * 0.04)
    ctx.strokeStyle = st.accent
    ctx.lineWidth = Math.max(2, S * 0.003)
    rrPath(ctx, b, Math.min(b.w, b.h) * 0.04)
    ctx.stroke()
    ctx.restore()
    const la = easeOut(clamp01((st.hl - 0.2) / 0.35)) * (1 - st.kOut)
    const lz = land ? { x: W * 0.67, y: H * 0.36, w: W * 0.29, h: H * 0.3 } : { x: W * 0.08, y: hb.y + hb.h + H * 0.035, w: W * 0.84, h: H * 0.13 }
    labelBlock(st, st.hi, lz, la, '#ffffff', 'rgba(255,255,255,0.68)')
  }
  dots(st, H * (land ? 0.94 : 0.955), 'rgba(255,255,255,0.35)')
  endBlock(st, 'rgba(2,5,10,0.25)', '#ffffff')
}
export function rgbaOf(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return `rgba(255,255,255,${a})`
  const v = parseInt(m[1] as string, 16)
  return `rgba(${(v >> 16) & 255},${(v >> 8) & 255},${v & 255},${a})`
}

// ── 21 刷屏信息流 ───────────────────────────────────────────────────

function paintFeed(st: St): void {
  const { ctx, W, H, S, t, n, land } = st
  ctx.fillStyle = '#0b0b0f'
  ctx.fillRect(0, 0, W, H)
  // 背后一面压暗的作品墙（三 / 五列慢慢往上滚）
  const cols = land ? 6 : 3
  const g = S * 0.02
  const cw = (W - g * (cols + 1)) / cols
  const chh = cw * 1.5
  for (let c = 0; c < cols; c += 1) {
    const off = (t * S * 0.05 * (c % 2 ? 1 : 0.7) + c * chh * 0.4) % (chh + g)
    for (let y = -off - chh; y < H + chh; y += chh + g) {
      const j = Math.round((y + off) / (chh + g)) + c * 3
      ctx.save()
      ctx.globalAlpha = 0.5
      drawSrc(ctx, st.src(((j % n) + n) % n), { x: g + c * (cw + g), y, w: cw, h: chh }, S * 0.016)
      ctx.restore()
    }
  }
  ctx.fillStyle = 'rgba(8,8,12,0.72)'
  ctx.fillRect(0, 0, W, H)
  // 手机
  const ph = land ? H * 0.88 : Math.min(H * 0.82, (W * 0.8) / 0.5)
  const pw = ph * 0.5
  const px = (land ? W * 0.33 : W / 2) - pw / 2
  const enter = easeOut(clamp01(t / Math.max(0.4, st.introSec * 0.8)))
  const py = (land ? (H - ph) / 2 : H * 0.07) + (1 - enter) * H * 0.9 + st.kEnd * H * 0.08
  ctx.save()
  ctx.globalAlpha = 1 - st.kEnd * 0.75
  const body = { x: px, y: py, w: pw, h: ph }
  ctx.shadowColor = rgbaOf(st.accent, 0.35)
  ctx.shadowBlur = S * 0.08
  fillRR(ctx, body, pw * 0.13, '#16171b')
  ctx.shadowColor = 'transparent'
  ctx.strokeStyle = 'rgba(255,255,255,0.18)'
  ctx.lineWidth = Math.max(1.5, S * 0.002)
  rrPath(ctx, body, pw * 0.13)
  ctx.stroke()
  const scr = { x: px + pw * 0.035, y: py + pw * 0.035, w: pw * 0.93, h: ph - pw * 0.07 }
  const sr = pw * 0.1
  // 屏幕里：上滑换下一条
  const cur = Math.max(0, st.hi)
  const p = st.hi > 0 ? easeInOut(clamp01(st.hl / 0.42)) : 1
  ctx.save()
  rrPath(ctx, scr, sr)
  ctx.clip()
  ctx.fillStyle = '#000'
  ctx.fillRect(scr.x, scr.y, scr.w, scr.h)
  if (p < 1) drawSrc(ctx, st.src(cur - 1), { ...scr, y: scr.y - p * scr.h }, 0, '#000')
  drawSrc(ctx, st.src(cur), { ...scr, y: scr.y + (1 - p) * scr.h }, 0, '#000')
  // 上下压暗一点，字才看得清
  const gt = ctx.createLinearGradient(0, scr.y, 0, scr.y + scr.h)
  gt.addColorStop(0, 'rgba(0,0,0,0.35)')
  gt.addColorStop(0.18, 'rgba(0,0,0,0)')
  gt.addColorStop(0.62, 'rgba(0,0,0,0)')
  gt.addColorStop(1, 'rgba(0,0,0,0.62)')
  ctx.fillStyle = gt
  ctx.fillRect(scr.x, scr.y, scr.w, scr.h)
  const u = pw * 0.045
  // 顶上两个标签
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.font = effectFont('heavy', u * 0.95)
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.fillText('关注', scr.x + scr.w * 0.4, scr.y + u * 2.4)
  ctx.fillStyle = '#ffffff'
  ctx.fillText('推荐', scr.x + scr.w * 0.6, scr.y + u * 2.4)
  ctx.fillRect(scr.x + scr.w * 0.6 - u * 0.7, scr.y + u * 3.3, u * 1.4, Math.max(2, u * 0.12))
  // 右边一列：头像、点赞、评论、分享
  const rx = scr.x + scr.w - u * 1.9
  const liked = st.hi >= 0 && st.hl > 0.55
  const counts = [`${(12.4 + cur * 3.7).toFixed(1)}w`, `${(2.1 + cur * 0.9).toFixed(1)}w`, `${(860 + cur * 137) | 0}`]
  const ys = [0.5, 0.6, 0.7, 0.8].map((k) => scr.y + scr.h * k)
  ctx.save()
  ctx.beginPath()
  ctx.arc(rx, ys[0] as number, u * 1.15, 0, Math.PI * 2)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()
  drawSrc(ctx, st.src(cur), { x: rx - u * 1.0, y: (ys[0] as number) - u * 1.0, w: u * 2, h: u * 2 }, u)
    ; (['heart', 'message-circle', 'share'] as const).forEach((ic, i) => {
      const y = ys[i + 1] as number
      const pop = ic === 'heart' && liked ? 1 + 0.25 * Math.sin(clamp01((st.hl - 0.55) / 0.25) * Math.PI) : 1
      tabler(ctx, ic, rx, y - u * 0.4, u * 2.2 * pop, ic === 'heart' && liked ? st.accent : '#ffffff', { lw: 2, fill: ic === 'heart' && liked })
      ctx.font = effectFont('heavy', u * 0.75)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.fillText(counts[i] as string, rx, y + u * 1.25)
    })
  // 底下：@名字 + 说明 + 原声
  const lab = st.lab(cur)
  const la = st.hi < 0 ? enter : easeOut(clamp01((st.hl - 0.25) / 0.3))
  ctx.save()
  ctx.globalAlpha *= la
  ctx.textAlign = 'left'
  const bx = scr.x + u * 1.2
  const bw = scr.w - u * 5
  const fsN = Math.min(fitFont(ctx, `@${lab.name}`, 'heavy', bw, u * 1.6), u * 1.5)
  ctx.font = effectFont('heavy', fsN)
  ctx.fillStyle = '#ffffff'
  ctx.fillText(`@${lab.name}`, bx, scr.y + scr.h - u * 5.4)
  if (lab.sub) {
    const fsS = Math.min(fitFont(ctx, lab.sub, 'heavy', bw, u * 1.1), u * 1.05)
    ctx.font = effectFont('heavy', fsS)
    ctx.fillStyle = 'rgba(255,255,255,0.86)'
    ctx.fillText(lab.sub, bx, scr.y + scr.h - u * 3.6)
  }
  tabler(ctx, 'music', bx + u * 0.5, scr.y + scr.h - u * 2.1, u * 1.1, '#ffffff', { lw: 2 })
  ctx.font = effectFont('heavy', u * 0.8)
  ctx.fillStyle = 'rgba(255,255,255,0.8)'
  ctx.fillText(`原声 · ${nn(cur + 1)} / ${nn(Math.max(st.heroes.length, n))}`, bx + u * 1.3, scr.y + scr.h - u * 2.1)
  ctx.restore()
  // 播放进度条
  ctx.fillStyle = 'rgba(255,255,255,0.25)'
  ctx.fillRect(scr.x, scr.y + scr.h - u * 0.5, scr.w, Math.max(2, u * 0.12))
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(scr.x, scr.y + scr.h - u * 0.5, scr.w * clamp01(st.hl / st.hlen), Math.max(2, u * 0.12))
  // 双击爱心
  if (st.hi >= 0) {
    const q = clamp01((st.hl - 0.45) / 0.6)
    if (q > 0 && q < 1) {
      ctx.save()
      ctx.globalAlpha = 1 - q * q
      const cxh = scr.x + scr.w * 0.5
      const cyh = scr.y + scr.h * 0.42
      tabler(ctx, 'heart', cxh, cyh - q * u * 3, u * (5 + 5 * easeOut(q * 2)), st.accent, { fill: true, lw: 2 })
      ctx.restore()
    }
  }
  ctx.restore()
  // 灵动岛
  fillRR(ctx, { x: px + pw * 0.38, y: scr.y + pw * 0.025, w: pw * 0.24, h: pw * 0.06 }, pw * 0.03, '#000')
  ctx.restore()
  // 屏幕外：横屏右边一块大标签；竖屏手机下面编号 + 进度点
  if (land && st.hi >= 0 && !st.ending) labelBlock(st, st.hi, { x: W * 0.62, y: H * 0.36, w: W * 0.33, h: H * 0.3 }, easeOut(clamp01((st.hl - 0.2) / 0.35)) * (1 - st.kOut), '#ffffff', 'rgba(255,255,255,0.62)')
  topTitle(st, H * (land ? 0.07 : 0.05), 'rgba(255,255,255,0.12)', '#ffffff')
  dots(st, land ? H * 0.94 : py + ph + (H - py - ph) / 2, 'rgba(255,255,255,0.3)')
  endBlock(st, 'rgba(8,8,12,0.55)', '#ffffff')
}

// ── 22 卡片翻叠 ─────────────────────────────────────────────────────

export function polaroid(st: St, k: number, b: Box, rot: number, a: number, shadow = 0.25): void {
  const { ctx, S } = st
  if (a <= 0.01) return
  ctx.save()
  ctx.globalAlpha *= a
  ctx.translate(b.x + b.w / 2, b.y + b.h / 2)
  ctx.rotate(rot)
  const bb = { x: -b.w / 2, y: -b.h / 2, w: b.w, h: b.h }
  ctx.shadowColor = `rgba(60,40,20,${shadow})`
  ctx.shadowBlur = S * 0.04
  ctx.shadowOffsetY = S * 0.012
  fillRR(ctx, bb, S * 0.012, '#fffdf8')
  ctx.shadowColor = 'transparent'
  const pad = Math.min(b.w, b.h) * 0.04
  drawSrc(ctx, st.src(k), { x: bb.x + pad, y: bb.y + pad, w: bb.w - pad * 2, h: bb.h - pad * 2 }, S * 0.006, '#e9e2d6')
  ctx.restore()
}
function paintDeck(st: St): void {
  const { ctx, W, H, S, t, n, land } = st
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#f3ece2')
  bg.addColorStop(1, '#e6dccd')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(90,70,50,0.10)'
  const d = S * 0.05
  for (let y = d / 2; y < H; y += d) for (let x = d / 2; x < W; x += d) ctx.fillRect(x, y, 2, 2)
  const zone = land ? { x: W * 0.08, y: H * 0.14, w: W * 0.52, h: H * 0.7 } : { x: W * 0.07, y: H * 0.17, w: W * 0.86, h: H * 0.5 }
  const cardOf = (k: number): Box => {
    // 竖屏卡片接近 4:5 ~ 5:4（宽视频裁一点），不然卡片太扁、下半屏空
    const ar = land ? clamp(arOf(st.src(k)), 0.62, 1.8) : clamp(arOf(st.src(k)), 0.8, 1.2)
    return fitIn(zone, ar)
  }
  const cur = Math.max(0, st.hi)
  const tp = st.hi > 0 ? easeInOut(clamp01(st.hl / 0.5)) : 1
  if (!st.ending) {
    // 后面的卡（从深到浅画）
    for (let dd = 3; dd >= 0; dd -= 1) {
      const k = cur + dd
      if (k >= n) continue
      const lvl = dd + (1 - tp)
      const drop = st.hi < 0 ? easeOut(clamp01((t - (3 - dd) * 0.16) / 0.5)) : 1
      const b0 = cardOf(k)
      const s = 1 - lvl * 0.055
      const b = scaleAt(b0, s, b0.x + b0.w / 2, b0.y + b0.h / 2)
      const bb = { ...b, y: b.y + lvl * S * 0.04 - (1 - drop) * H * 0.7 }
      polaroid(st, k, bb, (k % 2 ? 1 : -1) * lvl * 0.025, Math.min(1, drop * 1.5) * (1 - lvl * 0.12), 0.22)
    }
    // 上一张被甩出去
    if (st.hi > 0 && tp < 1) {
      const k = cur - 1
      const b0 = cardOf(k)
      const dir = k % 2 ? 1 : -1
      const bb = { ...b0, x: b0.x + dir * tp * W * 0.95, y: b0.y - tp * H * 0.06 }
      polaroid(st, k, bb, dir * tp * 0.4, 1 - tp * tp, 0.3)
    }
    // 标签
    if (st.hi >= 0) {
      const b0 = cardOf(cur)
      const la = easeOut(clamp01((st.hl - 0.35) / 0.35)) * (1 - st.kOut * 0.0)
      const lz = land ? { x: W * 0.66, y: H * 0.36, w: W * 0.3, h: H * 0.3 } : { x: W * 0.08, y: b0.y + b0.h + S * 0.07, w: W * 0.84, h: H * 0.13 }
      labelBlock(st, cur, lz, la, '#2b2621', 'rgba(43,38,33,0.62)')
    }
  } else {
    // 收尾：所有卡摊成一把扇子
    const k = st.kEnd
    // 扇子摊在大标题下面（扇心在画面外下方），不压字
    const piv = { x: W / 2, y: H * (land ? 1.55 : 1.32) }
    const fanY = H * (land ? 0.8 : 0.74)
    for (let i = 0; i < n; i += 1) {
      const a = (n > 1 ? lerp(-0.42, 0.42, i / (n - 1)) : 0) * k
      const b0 = cardOf(i)
      const s = lerp(1, land ? 0.4 : 0.38, k)
      const w = b0.w * s
      const h = b0.h * s
      const R0 = (piv.y - fanY) * k
      const cx = lerp(b0.x + b0.w / 2, piv.x + Math.sin(a) * R0, k)
      const cy = lerp(b0.y + b0.h / 2, piv.y - Math.cos(a) * R0, k)
      polaroid(st, i, { x: cx - w / 2, y: cy - h / 2, w, h }, a, 1, 0.2)
    }
  }
  topTitle(st, H * (land ? 0.07 : 0.06), '#2b2621', '#f3ece2')
  dots(st, H * (land ? 0.94 : 0.955), 'rgba(43,38,33,0.25)')
  endBlock(st, 'rgba(243,236,226,0.55)', '#2b2621')
}

// ── 23 便当拼格 ─────────────────────────────────────────────────────

function gridCells(area: Box, n: number, cols: number, gap: number): Box[] {
  const rows = Math.max(1, Math.ceil(n / cols))
  const w = (area.w - gap * (cols - 1)) / cols
  const h = (area.h - gap * (rows - 1)) / rows
  return Array.from({ length: n }, (_, i) => {
    const r = Math.floor(i / cols)
    // 最后一行不满时居中
    const inRow = r === rows - 1 ? n - r * cols : cols
    const x0 = area.x + (area.w - (inRow * w + (inRow - 1) * gap)) / 2
    return { x: x0 + (i % cols) * (w + gap), y: area.y + r * (h + gap), w, h }
  })
}
function paintBento(st: St): void {
  const { ctx, W, H, S, t, n, land } = st
  ctx.fillStyle = '#0f1012'
  ctx.fillRect(0, 0, W, H)
  const m = S * 0.03
  const g = S * 0.016
  const top = st.title ? H * (land ? 0.11 : 0.075) : m
  const area = { x: m, y: top, w: W - m * 2, h: H - top - m }
  const equal = gridCells(area, n, land ? Math.min(n, n <= 4 ? n : Math.ceil(n / 2)) : n <= 2 ? 1 : 2, g)
  const heroLayout = (h: number): Box[] => {
    const big = land ? { x: area.x, y: area.y, w: area.w * 0.62, h: area.h } : { x: area.x, y: area.y, w: area.w, h: area.h * 0.56 }
    const rest = land ? { x: big.x + big.w + g, y: area.y, w: area.w - big.w - g, h: area.h } : { x: area.x, y: big.y + big.h + g, w: area.w, h: area.h - big.h - g }
    const m1 = n - 1
    const cols = land ? (m1 <= 3 ? 1 : 2) : m1 <= 3 ? Math.max(1, m1) : m1 <= 6 ? 3 : 4
    const cells = gridCells(rest, Math.max(1, m1), cols, g)
    const out: Box[] = []
    let j = 0
    for (let k = 0; k < n; k += 1) {
      if (k === h) out.push(big)
      else out.push(cells[j++] as Box)
    }
    return out
  }
  let boxes: Box[]
  let p = 1
  if (st.hi < 0) boxes = equal
  else if (st.ending) boxes = heroLayout(st.heroes.length - 1).map((b, k) => lerpBox(b, equal[k] as Box, st.kEnd))
  else {
    p = easeInOut(clamp01(st.hl / 0.55))
    const from = st.hi === 0 ? equal : heroLayout(st.hi - 1)
    const to = heroLayout(st.hi)
    boxes = to.map((b, k) => lerpBox(from[k] as Box, b, p))
  }
  const r = S * 0.02
  boxes.forEach((b, k) => {
    const pop = st.hi < 0 ? easeOut(clamp01((t - 0.1 - k * 0.1) / 0.45)) : 1
    if (pop <= 0) return
    const bb = scaleAt(b, lerp(0.8, 1, pop))
    const hero = k === st.hi && !st.ending
    ctx.save()
    ctx.globalAlpha = Math.min(1, pop * 1.5)
    drawSrc(ctx, st.src(k), bb, r, '#1b1d21', hero ? 1.02 : 1.06)
    if (!hero) fillRR(ctx, bb, r, `rgba(10,10,12,${(st.hi >= 0 ? 0.3 : 0.08).toFixed(2)})`)
    ctx.strokeStyle = hero ? st.accent : 'rgba(255,255,255,0.1)'
    ctx.lineWidth = hero ? Math.max(2.5, S * 0.004) : Math.max(1, S * 0.0015)
    rrPath(ctx, bb, r)
    ctx.stroke()
    // 角上编号
    const cs = S * 0.022
    if (bb.w > cs * 3) {
      fillRR(ctx, { x: bb.x + cs * 0.6, y: bb.y + cs * 0.6, w: cs * 2.6, h: cs * 1.7 }, cs * 0.85, hero ? st.accent : 'rgba(0,0,0,0.55)')
      ctx.font = effectFont('unbounded', cs * 0.85)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillStyle = hero ? onColor(st.accent) : '#ffffff'
      ctx.fillText(nn(k + 1), bb.x + cs * 1.9, bb.y + cs * 1.45)
    }
    ctx.restore()
    // 大格里压标签
    if (hero && p > 0.6) {
      const la = easeOut(clamp01((st.hl - 0.45) / 0.35)) * (1 - st.kOut)
      const gh = bb.h * (land ? 0.36 : 0.42)
      ctx.save()
      ctx.globalAlpha = la
      rrPath(ctx, bb, r)
      ctx.clip()
      const gr = ctx.createLinearGradient(0, bb.y + bb.h - gh, 0, bb.y + bb.h)
      gr.addColorStop(0, 'rgba(0,0,0,0)')
      gr.addColorStop(1, 'rgba(0,0,0,0.72)')
      ctx.fillStyle = gr
      ctx.fillRect(bb.x, bb.y + bb.h - gh, bb.w, gh)
      ctx.restore()
      labelBlock(st, k, { x: bb.x + S * 0.04, y: bb.y + bb.h - gh * 0.8, w: bb.w * 0.8, h: gh * 0.62 }, la, '#ffffff', 'rgba(255,255,255,0.75)')
    }
  })
  topTitle(st, top / 2 + m * 0.2, 'rgba(255,255,255,0.08)', '#ffffff')
  endBlock(st, 'rgba(10,10,12,0.62)', '#ffffff')
}

// ── 24 电视墙 ───────────────────────────────────────────────────────

let noiseCv: HTMLCanvasElement[] = []
export function noise(k: number): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  if (!noiseCv.length) {
    noiseCv = Array.from({ length: 4 }, (_, q) => {
      const cv = document.createElement('canvas')
      cv.width = 160
      cv.height = 120
      const c = cv.getContext('2d')
      if (c) {
        const img = c.createImageData(160, 120)
        for (let i = 0; i < img.data.length; i += 4) {
          const v = hash(i * 0.37 + q * 91.7) * 255
          img.data[i] = v
          img.data[i + 1] = v
          img.data[i + 2] = v
          img.data[i + 3] = 255
        }
        c.putImageData(img, 0, 0)
      }
      return cv
    })
  }
  return noiseCv[((k % 4) + 4) % 4] ?? null
}
/** 一台电视：机壳 + 屏幕（画面 + 扫描线 + 暗角）+ 右边旋钮；返回屏幕框 */
function tv(st: St, b: Box, k: number, o: { snow?: boolean; osd?: string; glow?: number } = {}): Box {
  const { ctx, S, t } = st
  const r = Math.min(b.w, b.h) * 0.08
  fillRR(ctx, b, r, '#2a2a30')
  ctx.strokeStyle = 'rgba(255,255,255,0.08)'
  ctx.lineWidth = Math.max(1, S * 0.0015)
  rrPath(ctx, b, r)
  ctx.stroke()
  const scr = { x: b.x + b.w * 0.06, y: b.y + b.h * 0.09, w: b.w * 0.72, h: b.h * 0.82 }
  const sr = Math.min(scr.w, scr.h) * 0.14
  if (o.snow) {
    const nz = noise(Math.floor(t * 24) + k)
    ctx.save()
    rrPath(ctx, scr, sr)
    ctx.clip()
    if (nz) ctx.drawImage(nz, scr.x, scr.y, scr.w, scr.h)
    ctx.restore()
  } else drawSrc(ctx, st.src(k), scr, sr, '#111', 1.04)
  ctx.save()
  rrPath(ctx, scr, sr)
  ctx.clip()
  ctx.fillStyle = 'rgba(0,0,0,0.16)'
  const step = Math.max(2, scr.h / 90)
  for (let y = scr.y; y < scr.y + scr.h; y += step * 2) ctx.fillRect(scr.x, y, scr.w, step)
  const vg = ctx.createRadialGradient(scr.x + scr.w / 2, scr.y + scr.h / 2, Math.min(scr.w, scr.h) * 0.3, scr.x + scr.w / 2, scr.y + scr.h / 2, Math.hypot(scr.w, scr.h) * 0.6)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(0,0,0,0.5)')
  ctx.fillStyle = vg
  ctx.fillRect(scr.x, scr.y, scr.w, scr.h)
  if (o.osd) {
    const fs = Math.max(8, scr.h * 0.07)
    ctx.font = effectFont('unbounded', fs)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = '#7cff7c'
    ctx.shadowColor = 'rgba(124,255,124,0.8)'
    ctx.shadowBlur = fs * 0.4
    ctx.fillText(o.osd, scr.x + fs * 0.8, scr.y + fs * 0.7)
    ctx.textAlign = 'right'
    ctx.fillText('▶ PLAY', scr.x + scr.w - fs * 0.8, scr.y + fs * 0.7)
  }
  ctx.restore()
  // 旋钮 + 喇叭孔
  const kx = b.x + b.w * 0.89
  for (let i = 0; i < 2; i += 1) {
    ctx.beginPath()
    ctx.arc(kx, b.y + b.h * (0.24 + i * 0.22), Math.min(b.w * 0.05, b.h * 0.08), 0, Math.PI * 2)
    ctx.fillStyle = '#16161a'
    ctx.fill()
    ctx.fillStyle = st.accent
    ctx.fillRect(kx - 1, b.y + b.h * (0.24 + i * 0.22) - Math.min(b.w * 0.05, b.h * 0.08), 2, Math.min(b.w * 0.05, b.h * 0.08))
  }
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  for (let i = 0; i < 4; i += 1) ctx.fillRect(b.x + b.w * 0.83, b.y + b.h * (0.68 + i * 0.055), b.w * 0.12, Math.max(1, b.h * 0.018))
  if (o.glow) {
    ctx.save()
    ctx.strokeStyle = rgbaOf(st.accent, o.glow)
    ctx.lineWidth = Math.max(2, S * 0.004)
    rrPath(ctx, b, r)
    ctx.stroke()
    ctx.restore()
  }
  return scr
}
function paintTvwall(st: St): void {
  const { ctx, W, H, S, t, n, land } = st
  const bg = ctx.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#121216')
  bg.addColorStop(1, '#1d1712')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  const cols = land ? 5 : 3
  const rows = land ? 3 : 5
  const m = S * 0.03
  const top = st.title ? H * (land ? 0.11 : 0.07) : m
  const g = S * 0.014
  const tw = (W - m * 2 - g * (cols - 1)) / cols
  const th = Math.min((H - top - m - g * (rows - 1)) / rows, tw * 0.8)
  const gy = top + (H - top - m - (th * rows + g * (rows - 1))) / 2
  const sets = Array.from({ length: cols * rows }, (_, j) => ({ b: { x: m + (j % cols) * (tw + g), y: gy + Math.floor(j / cols) * (th + g), w: tw, h: th }, k: (j * 5 + Math.floor(j / cols) + 2) % n }))
  // 每个作品的「主角那台」：离画面中心最近的那台
  const heroSet = (k: number): (typeof sets)[number] => {
    let best = sets[0] as (typeof sets)[number]
    let bd = Infinity
    for (const s of sets) {
      if (s.k !== k) continue
      const d = Math.hypot(s.b.x + s.b.w / 2 - W / 2, s.b.y + s.b.h / 2 - H / 2)
      if (d < bd) {
        bd = d
        best = s
      }
    }
    return best
  }
  const hs = st.hi >= 0 && !st.ending ? heroSet(st.hi) : null
  sets.forEach((s, j) => {
    if (s === hs && st.heroK > 0.02) return
    const on = easeOut(clamp01((t - 0.08 * j * (12 / sets.length)) / 0.35))
    ctx.save()
    ctx.globalAlpha = 0.3 + 0.7 * on
    tv(st, s.b, s.k, { snow: on < 0.6 || hash(Math.floor(t * 5) + j * 13.7) > 0.95 })
    ctx.restore()
  })
  const dim = Math.max(st.heroK * 0.66, st.kEnd * 0.68)
  if (dim > 0.01) {
    ctx.fillStyle = `rgba(6,6,8,${dim.toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
  }
  topTitle(st, top / 2 + m * 0.2, st.accent, onColor(st.accent))
  if (hs && st.heroK > 0.001) {
    const zone = land ? { x: W * 0.05, y: H * 0.12, w: W * 0.6, h: H * 0.76 } : { x: W * 0.05, y: H * 0.16, w: W * 0.9, h: H * 0.48 }
    const big = fitIn(zone, hs.b.w / hs.b.h)
    const b = lerpBox(hs.b, big, clamp01(st.heroK))
    ctx.save()
    ctx.shadowColor = rgbaOf(st.accent, 0.35)
    ctx.shadowBlur = S * 0.06
    fillRR(ctx, b, Math.min(b.w, b.h) * 0.08, '#2a2a30')
    ctx.restore()
    tv(st, b, st.hi, { snow: st.hl < 0.18, osd: `CH ${nn(st.hi + 1)}`, glow: 0.8 })
    const la = easeOut(clamp01((st.hl - 0.3) / 0.35)) * (1 - st.kOut)
    const lz = land ? { x: W * 0.69, y: H * 0.36, w: W * 0.27, h: H * 0.3 } : { x: W * 0.08, y: big.y + big.h + H * 0.035, w: W * 0.84, h: H * 0.13 }
    labelBlock(st, st.hi, lz, la, '#ffffff', 'rgba(255,255,255,0.65)')
  }
  dots(st, H * (land ? 0.955 : 0.965), 'rgba(255,255,255,0.3)')
  endBlock(st, 'rgba(6,6,8,0.3)', '#ffffff')
}

// ── 出口 ────────────────────────────────────────────────────────────

const DRAW: Record<string, (st: St) => void> = { tunnel: paintTunnel, feed: paintFeed, deck: paintDeck, bento: paintBento, tvwall: paintTvwall }

function painterFor(L: Look): Eb3Painter {
  return ((work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools) => {
    if (typeof document === 'undefined') return
    const st = stateOf(work, ctx, box, item, v, tools, L)
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.clearRect(0, 0, st.W, st.H)
    DRAW[L.id]?.(st)
    ctx.restore()
  }) as Eb3Painter
}

export const REELS2_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(REELS2.map((L) => [`fx-eb6-${L.id}`, painterFor(L)]))

/** 效果面板缩略图 */
export function paintReels2Thumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  const L = LOOK_BY_ID.get(id)
  if (!L) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  const dark = L.id !== 'deck'
  ctx.fillStyle = dark ? '#111216' : '#efe7dc'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = L.accent
  ctx.strokeStyle = L.accent
  ctx.lineWidth = Math.max(1.5, S * 0.02)
  if (L.id === 'tunnel') {
    for (let i = 1; i <= 4; i += 1) ctx.strokeRect(W / 2 - (W * 0.45) / i, H / 2 - (H * 0.4) / i, (W * 0.9) / i, (H * 0.8) / i)
  } else if (L.id === 'feed') {
    fillRR(ctx, { x: W * 0.38, y: H * 0.08, w: W * 0.24, h: H * 0.84 }, S * 0.05, '#2a2a30')
    tabler(ctx, 'heart', W * 0.56, H * 0.5, S * 0.12, L.accent, { fill: true })
  } else if (L.id === 'deck') {
    for (let i = 2; i >= 0; i -= 1) {
      ctx.save()
      ctx.translate(W / 2, H / 2)
      ctx.rotate((i - 1) * 0.12)
      fillRR(ctx, { x: -W * 0.22, y: -H * 0.32, w: W * 0.44, h: H * 0.64 }, S * 0.02, i ? '#ffffff' : L.accent)
      ctx.restore()
    }
  } else if (L.id === 'bento') {
    fillRR(ctx, { x: W * 0.08, y: H * 0.12, w: W * 0.5, h: H * 0.76 }, S * 0.03, L.accent)
    fillRR(ctx, { x: W * 0.62, y: H * 0.12, w: W * 0.3, h: H * 0.36 }, S * 0.03, '#3a3c42')
    fillRR(ctx, { x: W * 0.62, y: H * 0.52, w: W * 0.3, h: H * 0.36 }, S * 0.03, '#3a3c42')
  } else {
    for (let j = 0; j < 6; j += 1) fillRR(ctx, { x: W * (0.08 + (j % 3) * 0.29), y: H * (0.14 + Math.floor(j / 3) * 0.38), w: W * 0.26, h: H * 0.32 }, S * 0.02, j === 1 ? L.accent : '#3a3a40')
  }
  ctx.fillStyle = dark ? '#ffffff' : '#2b2621'
  ctx.font = effectFont('heavy', S * 0.13)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(L.name, W / 2, H * 0.9)
  ctx.restore()
  return true
}
