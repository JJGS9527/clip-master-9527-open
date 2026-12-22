/**
 * 视频效果「宣传展示」第二种剪辑风格「作品轮播墙」（fx-eb6-reel）—— 一次展示多个视频 / 多个产品的宣传片。
 *
 * 画面：
 * - 深色舞台（或米色方格纸）上一面微微倾斜的「作品墙」：几列手机比例的卡片，相邻两列一上一下慢慢滚，每张卡片里都在播；
 * - 开场：卡片一列列从上面落下来铺满，顶上一行小标题；
 * - 主角轮播（heroes 每个时间点换一个）：一张作品从墙里飞到正中放大（按它自己的比例），墙压暗；
 *   主角下面一块标签：编号「01 / 06」+ 名字 + 一行说明，左边一道强调色竖条；底部一排进度点；
 * - 收尾：墙停下、卡片整齐排成网格并压暗，中间一个大标题 + 一行副标题（软件名 / 号召语）。
 * 作品 1 是这一层自己（主画面轨上的那段），作品 2–9 是素材位 img…img8（放在它上面的轨，效果收进卡片里不再单独画）。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { C, I, R, Sel, T, clamp, clamp01, frameOf, pictOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

const SLOTS = 8
const slotKey = (k: number): string => (k ? `img${k + 1}` : 'img')

const THEMES: Record<string, { bg0: string; bg1: string; grid: string; ink: string; sub: string; card: string; dim: number }> = {
  stage: { bg0: '#0d0e12', bg1: '#1d1f27', grid: 'rgba(255,255,255,0.05)', ink: '#f5f2ec', sub: 'rgba(245,242,236,0.62)', card: '#2a2c34', dim: 0.62 },
  paper: { bg0: '#ebe4d9', bg1: '#d9d0c2', grid: 'rgba(110,94,74,0.10)', ink: '#2b2621', sub: 'rgba(43,38,33,0.6)', card: '#f6f2ec', dim: 0.5 },
  neon: { bg0: '#0a0618', bg1: '#24104a', grid: 'rgba(170,120,255,0.10)', ink: '#ffffff', sub: 'rgba(255,255,255,0.65)', card: '#1c1238', dim: 0.66 }
}

export const EB6REEL_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb6-reel',
    name: '作品轮播墙（整片，展示多个视频 / 产品：深色舞台上一面倾斜的作品墙，几列卡片一上一下滚着播；每个时间点一个作品飞到正中放大、下面编号 + 名字 + 说明标签；收尾排成网格 + 大标题。作品 1 = 这一层自己，作品 2–9 = 素材位 img…img8）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上的小标题（空 = 不要）', 'SHOWREEL'),
      T('labels', '每个作品的标签（按作品顺序用 | 分隔，一项写「名字/说明」；作品 1 是这一层自己）', ''),
      T('heroes', '主角出场时间（秒，逗号分隔，第 N 个 = 第 N 个作品；空 = 开场后每 heroSec 秒一个）', ''),
      sec(R('introSec', '开场：墙铺满用时（之后才开始轮主角）', 'anim', 0, 6, 0.01, 1.4)),
      sec(R('heroSec', '自动排时：每个作品当主角多久', 'anim', 0.6, 8, 0.01, 1.8)),
      T('endTitle', '收尾大标题（/ 换行；空 = 不要收尾）', 'MADE WITH AI'),
      T('endSub', '收尾副标题', '一个人，剪出一整个团队'),
      sec(R('endSec', '收尾停多久（从片尾往前算）', 'anim', 0, 6, 0.01, 2)),
      Sel('theme', '舞台', 'look', 'stage', [
        ['stage', '深色舞台'],
        ['paper', '米色方格纸'],
        ['neon', '紫色霓虹']
      ]),
      R('cols', '画面里看得到几列（0 = 按画幅：竖屏 3.3、横屏 5）', 'look', 0, 8, 1, 0),
      R('tilt', '墙倾斜角度（度）', 'look', -20, 20, 0.5, -8),
      R('speed', '墙滚动速度', 'anim', 0, 2, 0.01, 0.6),
      R('heroScale', '主角多大（占画面）', 'look', 0.4, 0.95, 0.01, 0.72),
      C('accent', '强调色（标签竖条、进度点）', '#ff5a36'),
      ...Array.from({ length: SLOTS }, (_, i) => I(slotKey(i), `作品 ${i + 2}`))
    ]
  }
]

export const EB6REEL_IDS: ReadonlySet<string> = new Set(EB6REEL_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Src = { img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number }

const easeOut = (u: number): number => 1 - (1 - clamp01(u)) ** 3
const easeInOut = (u: number): number => {
  const x = clamp01(u)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}
const easeBack = (u: number): number => {
  const k = clamp01(u) - 1
  return 1 + 2.2 * k * k * k + 1.2 * k * k
}
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k

function rrPath(g: Ctx, b: Box, r: number): void {
  const k = Math.max(0, Math.min(r, b.w / 2, b.h / 2))
  g.beginPath()
  g.moveTo(b.x + k, b.y)
  g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, k)
  g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, k)
  g.arcTo(b.x, b.y + b.h, b.x, b.y, k)
  g.arcTo(b.x, b.y, b.x + b.w, b.y, k)
  g.closePath()
}

/** 一张卡片：画面 cover（或 contain）进圆角框，外面一圈细边 */
function card(g: Ctx, b: Box, src: Src | null, r: number, fill: string, edge: string, contain = false): void {
  g.save()
  rrPath(g, b, r)
  g.fillStyle = fill
  g.fill()
  g.clip()
  if (src) {
    const s = contain ? Math.min(b.w / src.sw, b.h / src.sh) : Math.max(b.w / src.sw, b.h / src.sh)
    const dw = src.sw * s
    const dh = src.sh * s
    g.drawImage(src.img, src.sx, src.sy, src.sw, src.sh, b.x + (b.w - dw) / 2, b.y + (b.h - dh) / 2, dw, dh)
  }
  g.restore()
  g.save()
  rrPath(g, b, r)
  g.strokeStyle = edge
  g.lineWidth = Math.max(1, Math.min(b.w, b.h) * 0.012)
  g.stroke()
  g.restore()
}

function fitFont(g: Ctx, text: string, font: string, w: number, h: number): number {
  g.font = effectFont(font, 100)
  const m = g.measureText(text)
  const tw = Math.max(1, m.width)
  const th = Math.max(1, (m.actualBoundingBoxAscent || 72) + (m.actualBoundingBoxDescent || 0))
  return Math.max(4, Math.min((100 * w) / tw, (100 * h) / th))
}

const isCjk = (s: string): boolean => /[\u3400-\u9fff]/.test(s)

function paintReel(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  if (typeof document === 'undefined') return
  const { W, H, S, land } = frameOf(work)
  const t = timeOf(item)
  const dur = Math.max(1, item.duration ?? 10)
  const th = THEMES[wstr(v, 'theme', 'stage')] ?? THEMES.stage
  const accent = wstr(v, 'accent', '#ff5a36')
  const snap = tools.snapshot('eb6-reel', work)

  // ── 作品：1 = 这一层自己，2–9 = 素材位 ──
  const srcs: Src[] = []
  if (snap && box.w > 2 && box.h > 2) {
    const sx = Math.max(0, box.x)
    const sy = Math.max(0, box.y)
    srcs.push({ img: snap, sx, sy, sw: Math.min(box.w, W - sx), sh: Math.min(box.h, H - sy) })
  }
  // 作品个数按「分到了素材的位」数（某一帧暂时没画面的位照样算一个，编号 / 标签 / 主角时间表才不会跳）
  const slotSrcs: Array<Src | null> = []
  for (let k = 0; k < SLOTS; k += 1) {
    const token = wstr(v, slotKey(k), '')
    if (!token) continue
    const p = pictOf(tools.image(token) ?? null)
    slotSrcs.push(p ? { img: p.img, sx: 0, sy: 0, sw: p.iw, sh: p.ih } : null)
  }
  const all: Array<Src | null> = [srcs[0] ?? null, ...slotSrcs]
  srcs.length = 0
  const n = Math.max(1, all.length)
  const srcAt = (k: number): Src | null => all[k] ?? null
  const labels = wstr(v, 'labels', '')
    .split('|')
    .map((s) => s.trim())
  const labelOf = (k: number): { name: string; sub: string } => {
    const [name, ...rest] = (labels[k] ?? '').split('/')
    return { name: (name ?? '').trim() || `作品 ${String(k + 1).padStart(2, '0')}`, sub: rest.join('/').trim() }
  }

  // ── 时间表 ──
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
  const heroStart = hi >= 0 ? heroes[hi] : 0
  const heroEnd = hi >= 0 ? Math.min(hi + 1 < heroes.length ? heroes[hi + 1] : endAt, endAt) : 0
  const hl = t - heroStart
  const hlen = Math.max(0.3, heroEnd - heroStart)
  // 主角进出：前 0.35 秒飞进来，最后 0.25 秒缩回去（下一个紧接着来）
  const kIn = hi >= 0 && !ending ? easeBack(clamp01(hl / Math.min(0.42, hlen * 0.45))) : 0
  const kOut = hi >= 0 && !ending ? easeInOut(clamp01((hl - (hlen - 0.26)) / 0.26)) : 0
  const heroK = Math.max(0, Math.min(kIn, 1 - kOut * 0.999))
  const kEnd = ending ? easeInOut(clamp01((t - endAt) / Math.min(0.8, endSec * 0.6))) : 0

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  ctx.clearRect(0, 0, W, H)
  // 舞台
  const bg = ctx.createLinearGradient(0, 0, W * 0.3, H)
  bg.addColorStop(0, th.bg0)
  bg.addColorStop(1, th.bg1)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = th.grid
  ctx.lineWidth = Math.max(1, S * 0.0012)
  const step = S * 0.06
  for (let x = (t * S * 0.01) % step; x < W; x += step) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, H)
    ctx.stroke()
  }
  for (let y = 0; y < H; y += step) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }

  // ── 作品墙 ──
  // 列宽按「画面里看得到几列」定（竖屏 3.3 列、横屏 5 列），再补够列数盖住倾斜后的整块画面
  const colsArg = Math.round(wnum(v, 'cols', 0))
  const visible = colsArg > 0 ? colsArg : land ? 5 : 3.3
  const tilt = (clamp(wnum(v, 'tilt', -8), -30, 30) * Math.PI) / 180
  const speed = clamp(wnum(v, 'speed', 0.6), 0, 3)
  const gap = S * 0.025
  const cw = (W - gap * (visible + 1)) / visible
  const ch = cw * (16 / 9) * (land ? 0.62 : 1)
  const span = Math.hypot(W, H) * 1.08
  const cols = Math.ceil(span / (cw + gap)) + 1
  const pitch = ch + gap
  const rows = Math.ceil(span / pitch) + 2
  // 收尾：滚动停下、墙摆正
  const roll = (1 - kEnd) * t * speed * S * 0.12
  const wallTilt = tilt * (1 - kEnd)
  const wallDim = Math.max(heroK * th.dim, kEnd * th.dim * 1.1)
  ctx.save()
  ctx.translate(W / 2, H / 2)
  ctx.rotate(wallTilt)
  ctx.scale(1 + 0.06 * heroK - 0.08 * kEnd, 1 + 0.06 * heroK - 0.08 * kEnd)
  const r = cw * 0.08
  for (let c = 0; c < cols; c += 1) {
    const x = -(cols * (cw + gap)) / 2 + c * (cw + gap)
    const dir = c % 2 ? 1 : -1
    const off = ((dir * roll + c * pitch * 0.37) % pitch + pitch) % pitch
    // 开场：一列列从上面落下来
    const drop = introSec > 0 ? 1 - easeOut(clamp01((t - c * 0.09) / (introSec * 0.7))) : 0
    for (let j = -1; j < rows; j += 1) {
      const y = -span / 2 + j * pitch + off - pitch - drop * span
      const idx = ((c * 7 + j * 3 + 1000 * n) % n + n) % n
      const b: Box = { x, y, w: cw, h: ch }
      card(ctx, b, srcAt(idx), r, th.card, 'rgba(255,255,255,0.14)')
    }
  }
  ctx.restore()
  if (wallDim > 0.01) {
    ctx.fillStyle = `rgba(6,6,10,${wallDim.toFixed(3)})`
    ctx.fillRect(0, 0, W, H)
  }
  // 四周压暗
  const vg = ctx.createRadialGradient(W / 2, H / 2, S * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(0,0,0,0.45)')
  ctx.fillStyle = vg
  ctx.fillRect(0, 0, W, H)

  // ── 顶上小标题 ──
  const title = wstr(v, 'title', 'SHOWREEL').trim()
  if (title && !ending) {
    const k = easeOut(clamp01(t / 0.6))
    const fs = fitFont(ctx, title, 'unbounded', W * 0.5, H * (land ? 0.05 : 0.028))
    ctx.save()
    ctx.globalAlpha = k
    ctx.font = effectFont('unbounded', fs)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    const ty = H * (land ? 0.07 : 0.05)
    const tw = ctx.measureText(title).width
    ctx.beginPath()
    ctx.roundRect(W / 2 - tw / 2 - fs * 0.8, ty - fs * 0.85, tw + fs * 1.6, fs * 1.7, fs * 0.85)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillText(title, W / 2, ty)
    ctx.restore()
  }

  // ── 主角 ──
  if (hi >= 0 && heroK > 0.001 && !ending) {
    const src = srcAt(hi % n)
    const asp = src ? src.sw / Math.max(1, src.sh) : 9 / 16
    const hs = clamp(wnum(v, 'heroScale', 0.72), 0.3, 0.98)
    const zone: Box = land ? { x: W * 0.06, y: H * 0.14, w: W * 0.56, h: H * 0.74 * hs / 0.72 } : { x: W * 0.06, y: H * 0.1, w: W * 0.88, h: H * hs * 0.86 }
    let w = zone.w
    let h = w / asp
    if (h > zone.h) {
      h = zone.h
      w = h * asp
    }
    const cx = land ? zone.x + zone.w / 2 : W / 2
    const cy = zone.y + Math.min(zone.h, h) / 2 + (land ? (zone.h - h) / 2 : 0)
    // 从下面一点、小一圈的地方弹上来；出场缩回去、往上飘走
    const s = lerp(0.42, 1, heroK)
    const dy = (1 - kIn) * S * 0.18 - kOut * S * 0.08
    const rot = (1 - heroK) * (hi % 2 ? 0.08 : -0.08)
    ctx.save()
    ctx.globalAlpha = clamp01(heroK * 1.6)
    ctx.translate(cx, cy + dy)
    ctx.rotate(rot)
    ctx.scale(s, s)
    ctx.shadowColor = 'rgba(0,0,0,0.55)'
    ctx.shadowBlur = S * 0.06
    ctx.shadowOffsetY = S * 0.02
    const hb: Box = { x: -w / 2, y: -h / 2, w, h }
    rrPath(ctx, hb, Math.min(w, h) * 0.05)
    ctx.fillStyle = '#000'
    ctx.fill()
    ctx.shadowColor = 'transparent'
    card(ctx, hb, src, Math.min(w, h) * 0.05, '#000', 'rgba(255,255,255,0.5)')
    ctx.restore()

    // 标签：编号 + 名字 + 说明（竖屏在主角下面，横屏在右边）
    const lab = labelOf(hi % n)
    const lk = easeOut(clamp01((hl - 0.12) / 0.35)) * (1 - kOut)
    if (lk > 0.01) {
      const lz: Box = land ? { x: W * 0.66, y: H * 0.36, w: W * 0.3, h: H * 0.3 } : { x: W * 0.08, y: cy + h / 2 + H * 0.03, w: W * 0.84, h: H * 0.13 }
      const num = `${String(hi + 1).padStart(2, '0')} / ${String(Math.max(heroes.length, 1)).padStart(2, '0')}`
      ctx.save()
      ctx.globalAlpha = lk
      ctx.translate((1 - lk) * S * 0.06, 0)
      ctx.fillStyle = accent
      ctx.fillRect(lz.x, lz.y, Math.max(3, S * 0.008), lz.h * 0.92)
      const tx = lz.x + S * 0.03
      const tw = lz.w - S * 0.03
      const fsNum = Math.min(fitFont(ctx, num, 'unbounded', tw * 0.5, lz.h * 0.2), S * 0.03)
      ctx.font = effectFont('unbounded', fsNum)
      ctx.textAlign = 'left'
      ctx.textBaseline = 'top'
      ctx.fillStyle = accent
      ctx.fillText(num, tx, lz.y)
      const nameFont = isCjk(lab.name) ? 'heavy' : 'anton'
      const fsName = Math.min(fitFont(ctx, lab.name, nameFont, tw, lz.h * 0.42), S * 0.1)
      ctx.font = effectFont(nameFont, fsName)
      ctx.fillStyle = th.ink
      ctx.fillText(lab.name, tx, lz.y + fsNum * 1.5)
      if (lab.sub) {
        const fsSub = Math.min(fitFont(ctx, lab.sub, 'heavy', tw, lz.h * 0.2), S * 0.038)
        ctx.font = effectFont('heavy', fsSub)
        ctx.fillStyle = th.sub
        ctx.fillText(lab.sub, tx, lz.y + fsNum * 1.5 + fsName * 1.15)
      }
      ctx.restore()
    }
  }

  // ── 进度点 ──
  if (heroes.length > 1 && !ending) {
    const dotR = Math.max(2, S * 0.007)
    const y = H * (land ? 0.94 : 0.955)
    for (let k = 0; k < heroes.length; k += 1) {
      const on = k === hi
      const x = W / 2 + (k - (heroes.length - 1) / 2) * dotR * 4
      ctx.beginPath()
      if (on) ctx.roundRect(x - dotR * 2, y - dotR, dotR * 4, dotR * 2, dotR)
      else ctx.arc(x, y, dotR, 0, Math.PI * 2)
      ctx.fillStyle = on ? accent : th.sub
      ctx.fill()
    }
  }

  // ── 收尾：大标题 + 副标题 ──
  if (ending) {
    const k = easeOut(clamp01((t - endAt - 0.15) / 0.5))
    const lines = endTitle.split('/').map((s) => s.trim()).filter(Boolean).slice(0, 3)
    const zh = H * (land ? 0.36 : 0.22)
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
      ctx.fillStyle = th.ink === '#2b2621' ? th.ink : '#ffffff'
      ctx.fillText(txt, W / 2, y0 + lh * (i + 0.5) + (1 - k) * lh * 0.4)
    })
    const sub = wstr(v, 'endSub', '').trim()
    if (sub) {
      const fsS = Math.min(fitFont(ctx, sub, 'heavy', W * 0.7, H * 0.035), S * 0.05)
      ctx.font = effectFont('heavy', fsS)
      const sw = ctx.measureText(sub).width
      const sy = y0 + zh + fsS * 1.2
      ctx.fillStyle = accent
      ctx.beginPath()
      ctx.roundRect(W / 2 - sw / 2 - fsS * 0.8, sy - fsS * 0.85, sw + fsS * 1.6, fsS * 1.7, fsS * 0.85)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.fillText(sub, W / 2, sy)
    }
    ctx.restore()
  }
  ctx.restore()
}

export const EB6REEL_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb6-reel': paintReel
}

/** 效果面板缩略图：深色舞台上三列倾斜卡片 + 中间一张放大的 */
export function paintEb6ReelThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB6REEL_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  ctx.save()
  ctx.fillStyle = '#121318'
  ctx.fillRect(0, 0, W, H)
  ctx.translate(W / 2, H / 2)
  ctx.rotate(-0.14)
  const cols = ['#c8462c', '#4c8dd6', '#6cb36a', '#d6c04c', '#9a6bd6']
  for (let c = 0; c < 5; c += 1) {
    for (let j = 0; j < 3; j += 1) {
      ctx.fillStyle = cols[(c + j) % cols.length]
      ctx.globalAlpha = 0.45
      ctx.beginPath()
      ctx.roundRect(-W * 0.55 + c * W * 0.23, -H * 0.75 + j * H * 0.55 + (c % 2) * H * 0.2, W * 0.2, H * 0.48, S * 0.03)
      ctx.fill()
    }
  }
  ctx.restore()
  ctx.save()
  ctx.globalAlpha = 1
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = S * 0.08
  ctx.fillStyle = '#ff5a36'
  ctx.beginPath()
  ctx.roundRect(W * 0.38, H * 0.12, W * 0.24, H * 0.76, S * 0.04)
  ctx.fill()
  ctx.restore()
  return true
}
