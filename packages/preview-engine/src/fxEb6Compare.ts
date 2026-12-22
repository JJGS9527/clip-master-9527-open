/**
 * 视频效果「宣传展示」第一种剪辑风格「剪辑前后对比」（fx-eb6-compare）—— 给这个软件做宣传片用的对比版式。
 *
 * 照参考图（米色方格纸上：顶上一行压印的灰色英文小标题 + 一道细线；左边一张小卡片是「剪辑前」的原始口播，
 * 右边一张大卡片是「剪辑后」包装过的成片，卡片上方各一个黑色粗体小标签；最下面一整条深色圆角卡片里是剪辑软件的时间线录屏）：
 * - 加在**剪辑前的原片**上（主画面轨），它自己就是左边那张卡片里的画面；
 * - 素材位 img = 剪辑后的成片（导出的视频 / 复合片段），img2 = 时间线录屏（record_timeline 录的），
 *   都放在原片上面的轨上，效果把它们收进各自的卡片（不再单独画）；
 * - 卡片按素材自己的比例放进各自那一块，开场一张张飞进来（左边从左、右边弹出、时间线从下面升上来），平时轻轻浮动；
 * - 没素材的卡片画成虚线占位框（写着缺什么），预览里一眼看出还差哪样。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照本文件写，改元件时一起改。
 */

import { boolParam, numParam as wnum, strParam as wstr, type MotionValues } from './motionParams'
import { effectFont } from './effectFonts'
import type { Eb3EffectDef, Eb3Painter } from './fxEb3'
import { B, C, I, R, Sel, T, clamp, clamp01, frameOf, hash, pictOf, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

const THEMES: Record<string, { paper: string; grid: string; ink: string; emboss: string; card: string; dark: string }> = {
  paper: { paper: '#e8e1d6', grid: 'rgba(120,104,84,0.10)', ink: '#2f2a25', emboss: '#b6ada1', card: '#f4f1ec', dark: '#2a2b2f' },
  stone: { paper: '#d9d9d6', grid: 'rgba(60,60,60,0.10)', ink: '#1f1f22', emboss: '#a8a8a6', card: '#efefed', dark: '#232428' },
  night: { paper: '#17181c', grid: 'rgba(255,255,255,0.06)', ink: '#f2efe9', emboss: '#3a3b42', card: '#26272d', dark: '#0e0f12' }
}

export const EB6COMPARE_EFFECT_ASSETS: Eb3EffectDef[] = [
  {
    id: 'fx-eb6-compare',
    name: '剪辑前后对比（整片，加在剪辑前的原片上：米色方格纸上左边小卡片是剪辑前的原片、右边大卡片是剪辑后的成片，最下面一整条深色卡片是时间线录屏；顶上压印小标题。素材位 img = 剪辑后成片，img2 = 时间线录屏）',
    category: 'eb3',
    durationFrames: 300,
    params: [
      T('title', '顶上的压印小标题（| 换行，英文自动大写；空 = 不要）', 'AI EDITING|BEFORE AND AFTER'),
      T('before', '左边卡片的标签', '剪辑前'),
      T('after', '右边卡片的标签', '剪辑后'),
      Sel('theme', '纸色', 'look', 'paper', [
        ['paper', '米色方格纸'],
        ['stone', '灰色方格纸'],
        ['night', '深色']
      ]),
      Sel('layout', '版式', 'look', 'auto', [
        ['auto', '按画幅（竖屏 = 左小右大、下面时间线；横屏 = 左右两张、下面时间线）'],
        ['portrait', '竖屏版'],
        ['landscape', '横屏版']
      ]),
      B('timeline', '下面那条时间线卡片', 'look', true),
      R('round', '卡片圆角', 'look', 0, 0.1, 0.001, 0.035),
      R('shadow', '卡片投影', 'look', 0, 1, 0.01, 0.6),
      R('grain', '纸纹', 'look', 0, 1, 0.01, 0.5),
      R('float', '卡片浮动幅度', 'anim', 0, 1, 0.01, 0.3),
      C('accent', '强调色（标签下的短线、占位框）', '#e8572a'),
      I('img', '剪辑后的成片（导出的视频 / 复合片段）'),
      I('img2', '时间线录屏'),
      sec(R('inSec', '开场：卡片一张张飞进来用时', 'anim', 0, 3, 0.01, 0.9))
    ]
  }
]

export const EB6COMPARE_IDS: ReadonlySet<string> = new Set(EB6COMPARE_EFFECT_ASSETS.map((item) => item.id))

type Tools = { values: (i: FxItem) => MotionValues; snapshot: (s: string, w: HTMLCanvasElement) => HTMLCanvasElement | null; image: (p: string) => CanvasImageSource | null }
type Src = { img: CanvasImageSource; sx: number; sy: number; sw: number; sh: number }

const easeOut = (u: number): number => 1 - (1 - clamp01(u)) ** 3
const easeBack = (u: number): number => {
  const k = clamp01(u) - 1
  return 1 + 2.4 * k * k * k + 1.4 * k * k
}

function rrPath(g: Ctx, b: Box, r: number): void {
  const k = Math.min(r, b.w / 2, b.h / 2)
  g.beginPath()
  g.moveTo(b.x + k, b.y)
  g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, k)
  g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, k)
  g.arcTo(b.x, b.y + b.h, b.x, b.y, k)
  g.arcTo(b.x, b.y, b.x + b.w, b.y, k)
  g.closePath()
}

/** 在 zone 里按 aspect（宽 / 高）放一张最大的卡片；ax / ay = 贴哪边（0 左 / 上，0.5 中，1 右 / 下） */
function fitIn(zone: Box, aspect: number, ax = 0.5, ay = 0.5): Box {
  let w = zone.w
  let h = w / Math.max(0.05, aspect)
  if (h > zone.h) {
    h = zone.h
    w = h * aspect
  }
  return { x: zone.x + (zone.w - w) * ax, y: zone.y + (zone.h - h) * ay, w, h }
}

let grainCv: HTMLCanvasElement | null = null
function grainTile(): HTMLCanvasElement | null {
  if (grainCv) return grainCv
  if (typeof document === 'undefined') return null
  const N = 200
  const c = document.createElement('canvas')
  c.width = N
  c.height = N
  const g = c.getContext('2d')
  if (!g) return null
  const img = g.createImageData(N, N)
  for (let i = 0; i < N * N; i += 1) {
    const v = 128 + (hash(i * 2.71 + 0.3) - 0.5) * 90 + (hash(Math.floor(i / 7) * 1.3) - 0.5) * 30
    img.data[i * 4] = v
    img.data[i * 4 + 1] = v
    img.data[i * 4 + 2] = v
    img.data[i * 4 + 3] = 255
  }
  g.putImageData(img, 0, 0)
  grainCv = c
  return c
}

/** 方格纸：底色 + 细格线 + 每 4 格一道稍深的线 + 四周压暗 + 纸纹 */
function paperBg(g: Ctx, W: number, H: number, S: number, th: (typeof THEMES)[string], grain: number): void {
  g.fillStyle = th.paper
  g.fillRect(0, 0, W, H)
  const step = S * 0.034
  g.lineWidth = Math.max(1, S * 0.0012)
  for (let i = 0, x = 0; x <= W; i += 1, x += step) {
    g.strokeStyle = i % 4 === 0 ? th.grid.replace(/0\.\d+\)$/, (m) => `${Math.min(1, parseFloat(m) * 1.8)})`) : th.grid
    g.beginPath()
    g.moveTo(Math.round(x) + 0.5, 0)
    g.lineTo(Math.round(x) + 0.5, H)
    g.stroke()
  }
  for (let j = 0, y = 0; y <= H; j += 1, y += step) {
    g.strokeStyle = j % 4 === 0 ? th.grid.replace(/0\.\d+\)$/, (m) => `${Math.min(1, parseFloat(m) * 1.8)})`) : th.grid
    g.beginPath()
    g.moveTo(0, Math.round(y) + 0.5)
    g.lineTo(W, Math.round(y) + 0.5)
    g.stroke()
  }
  const vg = g.createRadialGradient(W / 2, H * 0.45, S * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.8)
  vg.addColorStop(0, 'rgba(0,0,0,0)')
  vg.addColorStop(1, 'rgba(0,0,0,0.16)')
  g.fillStyle = vg
  g.fillRect(0, 0, W, H)
  const tile = grain > 0.01 ? grainTile() : null
  if (tile) {
    const pat = g.createPattern(tile, 'repeat')
    if (pat) {
      g.save()
      g.globalCompositeOperation = 'overlay'
      g.globalAlpha = grain * 0.5
      g.fillStyle = pat
      g.fillRect(0, 0, W, H)
      g.restore()
    }
  }
}

/** 压印字：亮边在下、暗边在上，中间是比纸稍深的灰 */
function embossLine(g: Ctx, text: string, cx: number, cy: number, fs: number, th: (typeof THEMES)[string], night: boolean): void {
  g.font = effectFont('unbounded', fs)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  const d = Math.max(1, fs * 0.05)
  g.fillStyle = night ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.75)'
  g.fillText(text, cx, cy + d)
  g.fillStyle = night ? 'rgba(255,255,255,0.12)' : 'rgba(70,60,50,0.35)'
  g.fillText(text, cx, cy - d * 0.7)
  g.fillStyle = th.emboss
  g.fillText(text, cx, cy)
}

function fitFont(g: Ctx, text: string, font: string, w: number, h: number): number {
  g.font = effectFont(font, 100)
  const m = g.measureText(text)
  const tw = Math.max(1, m.width)
  const th = Math.max(1, (m.actualBoundingBoxAscent || 72) + (m.actualBoundingBoxDescent || 0))
  return Math.max(4, Math.min((100 * w) / tw, (100 * h) / th))
}

/** 一张卡片：投影 → 浅色边框 → 画面 cover 进去（圆角裁）→ 内描边；src 为空画虚线占位框 */
function card(g: Ctx, b: Box, src: Src | null, o: { r: number; S: number; shadow: number; frame: string; dark?: string; accent: string; missing: string; contain?: boolean }): void {
  const bw = Math.max(2, o.S * 0.006)
  g.save()
  if (o.shadow > 0) {
    g.shadowColor = `rgba(20,14,8,${(0.42 * o.shadow).toFixed(3)})`
    g.shadowBlur = o.S * 0.04 * o.shadow
    g.shadowOffsetY = o.S * 0.012 * o.shadow
  }
  rrPath(g, { x: b.x - bw, y: b.y - bw, w: b.w + bw * 2, h: b.h + bw * 2 }, o.r + bw)
  g.fillStyle = o.frame
  g.fill()
  g.restore()
  g.save()
  rrPath(g, b, o.r)
  g.clip()
  g.fillStyle = o.dark ?? '#1d1d20'
  g.fillRect(b.x, b.y, b.w, b.h)
  if (src) {
    const s = o.contain ? Math.min(1, b.w / src.sw, b.h / src.sh) : Math.max(b.w / src.sw, b.h / src.sh)
    const dw = src.sw * s
    const dh = src.sh * s
    g.drawImage(src.img, src.sx, src.sy, src.sw, src.sh, b.x + (b.w - dw) / 2, b.y + (b.h - dh) / 2, dw, dh)
  } else {
    g.setLineDash([o.S * 0.016, o.S * 0.012])
    g.strokeStyle = o.accent
    g.lineWidth = Math.max(1.5, o.S * 0.004)
    rrPath(g, { x: b.x + o.S * 0.02, y: b.y + o.S * 0.02, w: b.w - o.S * 0.04, h: b.h - o.S * 0.04 }, o.r * 0.7)
    g.stroke()
    g.setLineDash([])
    const fs = fitFont(g, o.missing, 'heavy', b.w * 0.7, Math.min(b.h * 0.12, o.S * 0.045))
    g.font = effectFont('heavy', fs)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = o.accent
    g.fillText(o.missing, b.x + b.w / 2, b.y + b.h / 2)
  }
  g.restore()
  // 内描边：一道很细的亮线，卡片像压在纸上
  g.save()
  rrPath(g, b, o.r)
  g.strokeStyle = 'rgba(255,255,255,0.35)'
  g.lineWidth = Math.max(1, o.S * 0.0015)
  g.stroke()
  g.restore()
}

/** 卡片上方的黑色粗体标签 + 一道强调色短线 */
function label(g: Ctx, text: string, cx: number, by: number, fs: number, ink: string, accent: string, k: number): void {
  if (!text.trim() || k <= 0.01) return
  g.save()
  g.globalAlpha = clamp01(k * 1.6)
  const s = 0.85 + 0.15 * easeBack(k)
  g.translate(cx, by)
  g.scale(s, s)
  g.font = effectFont('heavy', fs)
  g.textAlign = 'center'
  g.textBaseline = 'alphabetic'
  g.fillStyle = ink
  g.fillText(text, 0, 0)
  const tw = g.measureText(text).width
  g.fillStyle = accent
  g.fillRect(-tw * 0.18, fs * 0.2, tw * 0.36 * easeOut(k), Math.max(2, fs * 0.09))
  g.restore()
}

function paintCompare(work: HTMLCanvasElement, ctx: Ctx, box: Box, item: FxItem, v: MotionValues, tools: Tools): void {
  if (typeof document === 'undefined') return
  const { W, H, S, land: wide } = frameOf(work)
  const t = timeOf(item)
  const snap = tools.snapshot('eb6-compare', work)
  const th = THEMES[wstr(v, 'theme', 'paper')] ?? THEMES.paper
  const night = wstr(v, 'theme', 'paper') === 'night'
  const lay = wstr(v, 'layout', 'auto')
  const land = lay === 'landscape' ? true : lay === 'portrait' ? false : wide
  const r = clamp(wnum(v, 'round', 0.035), 0, 0.2) * S
  const shadow = clamp01(wnum(v, 'shadow', 0.6))
  const inSec = clamp(wnum(v, 'inSec', 0.9), 0, 5)
  const floatAmp = clamp01(wnum(v, 'float', 0.3)) * S * 0.006
  const accent = wstr(v, 'accent', '#e8572a')
  const withTl = boolParam(v, 'timeline', true)

  // 三样画面：原片（这一层自己画在 box 里的那块）/ 成片 / 时间线录屏
  const before: Src | null = snap && box.w > 2 && box.h > 2 ? { img: snap, sx: Math.max(0, box.x), sy: Math.max(0, box.y), sw: Math.min(box.w, W - Math.max(0, box.x)), sh: Math.min(box.h, H - Math.max(0, box.y)) } : null
  const pa = pictOf(tools.image(wstr(v, 'img', '')) ?? null)
  const pt = pictOf(tools.image(wstr(v, 'img2', '')) ?? null)
  const after: Src | null = pa ? { img: pa.img, sx: 0, sy: 0, sw: pa.iw, sh: pa.ih } : null
  const tl: Src | null = pt ? { img: pt.img, sx: 0, sy: 0, sw: pt.iw, sh: pt.ih } : null
  const aspect = (s: Src | null, def: number): number => (s ? s.sw / Math.max(1, s.sh) : def)

  // ── 版面 ──
  const titleLines = wstr(v, 'title', '')
    .split('|')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
    .slice(0, 3)
  const hasTitle = titleLines.length > 0
  let titleZ: Box
  let beforeZ: Box
  let afterZ: Box
  let tlZ: Box
  if (!land) {
    titleZ = { x: W * 0.15, y: H * 0.018, w: W * 0.7, h: H * 0.05 }
    const top = hasTitle ? H * 0.105 : H * 0.05
    const bottom = withTl ? H * 0.745 : H * 0.95
    afterZ = { x: W * 0.415, y: top + H * 0.035, w: W * 0.57, h: bottom - top - H * 0.035 }
    beforeZ = { x: W * 0.015, y: top + H * 0.14, w: W * 0.37, h: (bottom - top) * 0.62 }
    tlZ = { x: W * 0.012, y: H * 0.77, w: W * 0.976, h: H * 0.215 }
  } else {
    titleZ = { x: W * 0.3, y: H * 0.02, w: W * 0.4, h: H * 0.07 }
    const top = hasTitle ? H * 0.17 : H * 0.08
    const bottom = withTl ? H * 0.68 : H * 0.95
    beforeZ = { x: W * 0.03, y: top, w: W * 0.43, h: bottom - top }
    afterZ = { x: W * 0.54, y: top, w: W * 0.43, h: bottom - top }
    tlZ = { x: W * 0.03, y: H * 0.72, w: W * 0.94, h: H * 0.26 }
  }
  let bCard = fitIn(beforeZ, aspect(before, 9 / 16), 0.5, 0.35)
  let aCard = fitIn(afterZ, aspect(after, 9 / 16), 0.5, 0)
  if (land) {
    // 横屏：两张一起排——成片那张高一些（剪辑后是主角），按各自比例算宽，一起放不下就一起缩，整组水平居中
    const zone: Box = { x: W * 0.03, y: beforeZ.y + S * 0.04, w: W * 0.94, h: beforeZ.h - S * 0.04 }
    const gap = W * 0.05
    const ab = aspect(before, 9 / 16)
    const aa = aspect(after, 9 / 16)
    let ha = zone.h
    let hb = zone.h * 0.78
    const k = Math.min(1, (zone.w - gap) / (hb * ab + ha * aa))
    ha *= k
    hb *= k
    const wb = hb * ab
    const wa = ha * aa
    const x0 = zone.x + (zone.w - gap - wb - wa) / 2
    const cy = zone.y + zone.h / 2
    bCard = { x: x0, y: cy - hb / 2 + S * 0.03, w: wb, h: hb }
    aCard = { x: x0 + wb + gap, y: cy - ha / 2, w: wa, h: ha }
  }
  const tCard = fitIn(tlZ, aspect(tl, tlZ.w / tlZ.h), 0.5, 0.5)

  // ── 开场：一张张飞进来；平时轻轻浮动 ──
  const kIn = (delay: number): number => (inSec <= 0 ? 1 : clamp01((t - delay * inSec) / (inSec * 0.55)))
  const kb = kIn(0.05)
  const ka = kIn(0.25)
  const kt = kIn(0.45)
  const kTitle = kIn(0)
  const bob = (ph: number): number => Math.sin(t * 1.3 + ph) * floatAmp

  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  ctx.filter = 'none'
  // 先把原片那一层清掉（它已经在 snap 里了）
  ctx.clearRect(0, 0, W, H)
  paperBg(ctx, W, H, S, th, clamp01(wnum(v, 'grain', 0.5)))

  // 顶上压印小标题 + 细线
  if (hasTitle) {
    ctx.save()
    ctx.globalAlpha = easeOut(kTitle)
    const lh = titleZ.h / titleLines.length
    const fs = Math.min(...titleLines.map((ln) => fitFont(ctx, ln, 'unbounded', titleZ.w, lh * 0.8)))
    titleLines.forEach((ln, i) => embossLine(ctx, ln, W / 2, titleZ.y + lh * (i + 0.5), fs, th, night))
    const ly = titleZ.y + titleZ.h + S * 0.012
    const lw = titleZ.w * 1.1 * easeOut(kTitle)
    ctx.fillStyle = night ? 'rgba(255,255,255,0.35)' : 'rgba(47,42,37,0.55)'
    ctx.fillRect(W / 2 - lw / 2, ly, lw, Math.max(1, S * 0.0022))
    ctx.restore()
  }

  const labFs = S * (land ? 0.042 : 0.042)
  const frame = night ? '#3a3b42' : th.card
  // 左：剪辑前（从左边滑进来）
  if (kb > 0) {
    const dx = -(1 - easeOut(kb)) * (bCard.x + bCard.w + S * 0.05)
    const b: Box = { ...bCard, x: bCard.x + dx, y: bCard.y + bob(0.4) }
    card(ctx, b, before, { r, S, shadow, frame, accent, missing: '缺剪辑前的原片' })
    label(ctx, wstr(v, 'before', '剪辑前'), b.x + b.w / 2, b.y - S * 0.03, labFs, th.ink, accent, kb)
  }
  // 右：剪辑后（弹出来）
  if (ka > 0) {
    const s = 0.82 + 0.18 * easeBack(ka)
    const cx = aCard.x + aCard.w / 2
    const cy = aCard.y + aCard.h / 2 + bob(1.7)
    const b: Box = { x: cx - (aCard.w * s) / 2, y: cy - (aCard.h * s) / 2, w: aCard.w * s, h: aCard.h * s }
    ctx.save()
    ctx.globalAlpha = clamp01(ka * 2)
    card(ctx, b, after, { r: r * 1.2, S, shadow, frame, accent, missing: '缺剪辑后的成片（img）' })
    ctx.restore()
    label(ctx, wstr(v, 'after', '剪辑后'), cx, b.y - S * 0.03, labFs, th.ink, accent, ka)
  }
  // 下：时间线（从下面升上来）
  if (withTl && kt > 0) {
    const dy = (1 - easeOut(kt)) * (H - tlZ.y + S * 0.05)
    const b: Box = { ...tCard, y: tCard.y + dy + bob(3.1) * 0.5 }
    card(ctx, b, tl, { r: r * 0.8, S, shadow, frame: night ? '#3a3b42' : '#cfc8bd', dark: th.dark, accent, missing: '缺时间线录屏（img2）', contain: true })
  }
  ctx.restore()
}

export const EB6COMPARE_PAINTERS: Record<string, Eb3Painter> = {
  'fx-eb6-compare': paintCompare
}

/** 效果面板缩略图：方格纸上左小右大两张卡片 + 下面一条深色时间线 */
export function paintEb6CompareThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!EB6COMPARE_IDS.has(id)) return false
  const W = width
  const H = height
  const S = Math.min(W, H)
  const th = THEMES.paper
  ctx.save()
  paperBg(ctx, W, H, S, th, 0.3)
  const c = (b: Box, fill: string): void => {
    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,0.3)'
    ctx.shadowBlur = S * 0.05
    rrPath(ctx, b, S * 0.04)
    ctx.fillStyle = fill
    ctx.fill()
    ctx.restore()
  }
  c({ x: W * 0.14, y: H * 0.18, w: W * 0.22, h: H * 0.42 }, '#8a7d70')
  c({ x: W * 0.42, y: H * 0.08, w: W * 0.36, h: H * 0.6 }, '#c8462c')
  c({ x: W * 0.06, y: H * 0.74, w: W * 0.88, h: H * 0.2 }, th.dark)
  ctx.fillStyle = '#4fa3ff'
  for (let i = 0; i < 6; i += 1) ctx.fillRect(W * (0.1 + i * 0.13), H * (0.8 + (i % 3) * 0.035), W * 0.1, H * 0.022)
  ctx.restore()
  return true
}
