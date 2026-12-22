/**
 * 文字遮罩 · 东方标题（fx-film-mask-*）：照「文字-贴纸 / 十六格东方电影风标题海报拼贴」的标题样式，
 * 拿毛笔 / 宋体大标题当遮罩 —— 画面只从字里透出来，字外是宣纸 / 墨黑 / 虚化压暗的画面 / 透出下层，
 * 英文、「— 副标题 —」、朱红印章照常叠在上面。
 * - 字中见景：标题一笔一笔写出来，字里就是画面；结尾停着 / 淡出露出整幅画面 / 推进穿过字铺满画面。
 * - 穿字入画：同一套画法，默认墨黑底 + 结尾推进穿过字（片头常用：先看到字，再从字里钻进画面）。
 *
 * 在 work 阶段整层改写：work 里此刻是片段这一帧，先按标题蒙版 destination-in 留下字里的画面，
 * 再 destination-over 垫字外的底（和字边一圈描影），最后 source-over 画英文 / 副标 / 印章。
 * 标题字形和贴纸「电影标题」是同一份画法（filmTitle.ts），预览和导出走同一条管线，尺寸都按短边归一化。
 *
 * id / 参数名 / 选项值会存进工程，发布后不能改。
 */
import { filmSpec, paintFilmExtras, paintFilmGlyphs, planFilm, type FilmFace, type FilmLay, type FilmPlan, type FilmSpec } from './filmTitle'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { B, C, R, Sel, T, sec, timeOf, type Box, type Ctx, type FxItem } from './fxWgKit'

export type FilmMaskEffectDef = { id: string; name: string; category: 'textmask'; durationFrames: number; params: MotionParamDef[] }

type Defaults = { title: string; en: string; sub: string; seal: string; face: FilmFace; bg: string; outro: string; size: number; inkAuto: string }

function maskParams(d: Defaults): MotionParamDef[] {
  return [
    T('title', '标题（换行 = 换行；竖排时换列）', d.title),
    T('en', '英文（留空不显示）', d.en),
    T('sub', '副标题（*星号* 内换强调色；留空不显示）', d.sub),
    T('seal', '印章字（1–4 字，「/」分隔两枚；留空不盖）', d.seal),
    Sel('face', '标题字体', 'look', d.face, [
      ['brush', '毛笔书法（一笔一笔写）'],
      ['song', '粗宋体'],
      ['kai', '楷体']
    ]),
    Sel('layout', '排法', 'look', 'row', [
      ['row', '横排'],
      ['two', '两行错落'],
      ['col', '竖排'],
      ['stair', '竖排阶梯']
    ]),
    Sel('bg', '字外', 'look', d.bg, [
      ['paper', '宣纸'],
      ['ink', '墨黑'],
      ['blur', '虚化压暗的画面'],
      ['clear', '透出下层（不垫底）']
    ]),
    R('weight', '笔画粗细（越粗，字里透出的画面越多）', 'look', 0.6, 2.6, 0.05, 1.75),
    // 飞白只在毛笔字的笔画写法里用（filmTitle.ts brushGlyph）
    { ...R('dry', '飞白', 'look', 0, 1, 0.01, 0.12), when: [{ key: 'face', is: ['brush'] }] },
    R('edge', '字边描影', 'look', 0, 1, 0.01, 0.55),
    B('autoInk', '英文 / 副标颜色跟着字外底色自动选', 'look', true),
    { ...C('ink', '英文 / 副标颜色（关掉自动时用）', d.inkAuto), when: [{ key: 'autoInk', is: [false] }] },
    C('sealColor', '印章颜色', '#C8241E'),
    R('size', '标题字号（画面短边比例）', 'transform', 0.08, 0.6, 0.005, d.size),
    R('x', '水平位置', 'transform', 0, 1, 0.01, 0.5),
    R('y', '垂直位置', 'transform', 0, 1, 0.01, 0.46),
    sec(R('inSec', '书写时长（0 = 按笔画数）', 'anim', 0, 8, 0.05, 0)),
    Sel('outro', '结尾', 'anim', d.outro, [
      ['stay', '一直显示标题'],
      ['fade', '标题淡出，露出整幅画面'],
      ['zoom', '穿字入画（推进穿过字，铺满画面）']
    ]),
    sec(R('outSec', '结尾时长', 'anim', 0.2, 6, 0.05, 1.3))
  ]
}

export const FILM_MASK_ASSETS: FilmMaskEffectDef[] = [
  {
    id: 'fx-film-mask',
    name: '东方标题·字中见景',
    category: 'textmask',
    durationFrames: 150,
    params: maskParams({ title: '山水之间', en: 'BETWEEN MOUNTAINS AND RIVERS', sub: '与自然　共生长', seal: '山水', face: 'brush', bg: 'paper', outro: 'fade', size: 0.27, inkAuto: '#2B2420' })
  },
  {
    id: 'fx-film-mask-zoom',
    name: '东方标题·穿字入画',
    category: 'textmask',
    durationFrames: 120,
    params: maskParams({ title: '大美中国', en: 'THE BEAUTIFUL CHINA', sub: '山河壮丽　人间值得', seal: '中国', face: 'brush', bg: 'ink', outro: 'zoom', size: 0.25, inkAuto: '#F1E6CF' })
  }
]

export const FILM_MASK_IDS: ReadonlySet<string> = new Set(FILM_MASK_ASSETS.map((item) => item.id))

export interface FilmMaskTools {
  values: (item: FxItem) => MotionValues
  snapshot: (slot: string, work: HTMLCanvasElement) => HTMLCanvasElement | null
  scratch: (slot: string, w: number, h: number) => { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (a: number, b: number, v: number): number => {
  const x = clamp01((v - a) / Math.max(1e-6, b - a))
  return x * x * (3 - 2 * x)
}
const easeInOut = (v: number): number => {
  const x = clamp01(v)
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2
}

const FACES: FilmFace[] = ['brush', 'song', 'kai']
const LAYS: FilmLay[] = ['row', 'two', 'col', 'stair']

/** 写完以后的标题蒙版（一张 W×H 白字图）留着复用：结尾推进时只放大这张图，不再逐帧按笔画重画 */
let glyphCache: { key: string; canvas: HTMLCanvasElement } | null = null

/** 宣纸纤维纹（128² 平铺，种子固定，每次一样） */
let paperTile: HTMLCanvasElement | null = null
function paperPattern(ctx: Ctx): CanvasPattern | null {
  if (typeof document === 'undefined') return null
  if (!paperTile) {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 128
    const g = c.getContext('2d')
    if (!g) return null
    let s = 9
    const rnd = (): number => {
      s = (s * 16807) % 2147483647
      return s / 2147483647
    }
    for (let i = 0; i < 900; i += 1) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(120,96,60,0.07)' : 'rgba(255,255,255,0.09)'
      g.fillRect(rnd() * 128, rnd() * 128, 1 + rnd() * 1.5, 1 + rnd() * 1.5)
    }
    g.lineCap = 'round'
    for (let i = 0; i < 40; i += 1) {
      const x = rnd() * 128
      const y = rnd() * 128
      const a = rnd() * Math.PI * 2
      const l = 6 + rnd() * 18
      g.strokeStyle = `rgba(130,105,70,${(0.05 + rnd() * 0.06).toFixed(3)})`
      g.lineWidth = 0.5 + rnd() * 0.6
      g.beginPath()
      g.moveTo(x, y)
      g.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.5, y + Math.sin(a + 0.6) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l)
      g.stroke()
    }
    paperTile = c
  }
  return ctx.createPattern(paperTile, 'repeat')
}

/** 宣纸 / 墨黑底整张画好留着（一个画幅一张）：逐帧只 drawImage 一次，不再逐帧铺渐变 + 纹理 */
let bgCache: { key: string; canvas: HTMLCanvasElement } | null = null
function bgCanvas(W: number, H: number, bg: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const key = `${W}x${H}:${bg}`
  if (bgCache && bgCache.key === key) return bgCache.canvas
  const canvas = bgCache?.canvas ?? document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const g = canvas.getContext('2d')
  if (!g) return null
  const S = Math.min(W, H)
  if (bg === 'paper') {
    g.fillStyle = '#EFE7D6'
    g.fillRect(0, 0, W, H)
    const pat = paperPattern(g)
    if (pat) {
      const k = Math.max(1, S / 540)
      pat.setTransform(new DOMMatrix([k, 0, 0, k, 0, 0]))
      g.fillStyle = pat
      g.fillRect(0, 0, W, H)
    }
    const vg = g.createRadialGradient(W / 2, H / 2, S * 0.2, W / 2, H / 2, Math.hypot(W, H) * 0.62)
    vg.addColorStop(0, 'rgba(90,64,30,0)')
    vg.addColorStop(1, 'rgba(90,64,30,0.2)')
    g.fillStyle = vg
    g.fillRect(0, 0, W, H)
  } else {
    g.fillStyle = '#0B0B0D'
    g.fillRect(0, 0, W, H)
    const vg = g.createRadialGradient(W / 2, H * 0.46, S * 0.1, W / 2, H / 2, Math.hypot(W, H) * 0.6)
    vg.addColorStop(0, 'rgba(48,38,28,0.55)')
    vg.addColorStop(1, 'rgba(0,0,0,0)')
    g.fillStyle = vg
    g.fillRect(0, 0, W, H)
  }
  bgCache = { key, canvas }
  return canvas
}

/** 字外的底：都用 destination-over 垫在已经留下的字（和字边描影）下面，先画的在上 */
function paintOutside(ctx: Ctx, W: number, H: number, bg: string, snap: HTMLCanvasElement | null, tools: FilmMaskTools): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-over'
  if (bg === 'paper' || bg === 'ink') {
    const c = bgCanvas(W, H, bg)
    if (c) ctx.drawImage(c, 0, 0)
  } else if (bg === 'blur' && snap) {
    ctx.fillStyle = 'rgba(0,0,0,0.42)'
    ctx.fillRect(0, 0, W, H)
    // 缩小再放大 = 便宜的大半径模糊（不用 filter: blur，逐帧重建很贵）
    const sw = Math.max(2, Math.round(W / 16))
    const sh = Math.max(2, Math.round(H / 16))
    const small = tools.scratch('film-blur', sw, sh)
    if (small) {
      small.ctx.imageSmoothingEnabled = true
      small.ctx.imageSmoothingQuality = 'high'
      small.ctx.drawImage(snap, 0, 0, sw, sh)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(small.canvas, 0, 0, W, H)
    }
  }
  ctx.restore()
}

/** 画面坐标：标题块中心在 (cx, cy)，1 本地单位 = u 像素，再绕 (px, py) 放大 Z 倍（穿字入画） */
type Place = { cx: number; cy: number; u: number; Z: number; px: number; py: number }
function placeOn(c: Ctx, p: Place, plan: FilmPlan): void {
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.translate(p.px, p.py)
  c.scale(p.Z, p.Z)
  c.translate(-p.px, -p.py)
  c.translate(p.cx, p.cy)
  c.scale(p.u, p.u)
  c.translate(plan.off.x, plan.off.y)
}

export function applyFilmMaskWork(work: HTMLCanvasElement, ctx: Ctx, box: Box, effects: FxItem[], tools: FilmMaskTools): void {
  let item: FxItem | undefined
  for (const e of effects) if (FILM_MASK_IDS.has(e.id)) item = e
  if (!item) return
  const W = work.width
  const H = work.height
  if (W < 2 || H < 2) return
  const v = tools.values(item)
  const title = strParam(v, 'title', '')
  if (!title.trim()) return
  const t = timeOf(item)
  const dur = item.duration && item.duration > 0 ? item.duration : 5
  const S = Math.min(W, H)
  const u0 = S / 100
  const bg = strParam(v, 'bg', 'paper')
  const face = FACES.find((f) => f === strParam(v, 'face', 'brush')) ?? 'brush'
  const lay = LAYS.find((l) => l === strParam(v, 'layout', 'row')) ?? 'row'
  const dark = bg !== 'paper'
  const extrasInk = boolParam(v, 'autoInk', true) ? (dark ? '#F1E6CF' : '#2B2420') : strParam(v, 'ink', '#2B2420')
  const spec: FilmSpec = filmSpec({
    text: title,
    face,
    lay,
    size: Math.max(2, numParam(v, 'size', 0.26) * 100),
    ink: '#FFFFFF',
    dry: numParam(v, 'dry', 0.12),
    weight: numParam(v, 'weight', 1.75),
    fontWeight: 900,
    en: strParam(v, 'en', ''),
    enInk: extrasInk,
    sub: strParam(v, 'sub', ''),
    subInk: extrasInk,
    subAccent: '#C8241E',
    seal: strParam(v, 'seal', ''),
    sealAt: lay === 'col' ? ['below'] : ['end'],
    sealColor: strParam(v, 'sealColor', '#C8241E'),
    shadow: dark ? 0.5 : 0,
    shadowColor: '#000000',
    seed: 3
  })
  const plan = planFilm(ctx, spec)
  if (!plan.gl.length) return
  // 整块（连英文 / 副标 / 印章）放不进画面就整体缩小：竖屏里四个大字 + 印章会超出画宽
  const fit = Math.min(1, (W * 0.92) / Math.max(1, (plan.all.x1 - plan.all.x0) * u0), (H * 0.86) / Math.max(1, (plan.all.y1 - plan.all.y0) * u0))
  const u = u0 * fit
  // 书写时长：0 = 按笔画数；给了就把整段书写（连英文 / 副标 / 印章的出场）按比例压缩 / 拉长
  const outro = strParam(v, 'outro', 'stay')
  // 效果条短的时候结尾和书写都按比例压缩（结尾最多占四成五），写完至少停 0.3 秒再进结尾
  const outSec = Math.min(Math.max(0.2, numParam(v, 'outSec', 1.3)), dur * 0.45)
  const inSec = Math.max(0, numParam(v, 'inSec', 0))
  let pace = inSec > 0.05 && plan.writeEnd > 0.1 ? plan.writeEnd / inSec : 1
  if (outro !== 'stay') {
    const room = Math.max(0.4, dur - outSec - 0.3)
    pace = Math.max(pace, (plan.writeEnd + 0.45) / room)
  }
  const tt = t * pace
  const o = outro === 'stay' ? 0 : easeInOut((t - (dur - outSec)) / outSec)
  // 穿字入画：绕主标题中心一路放大到 18 倍，后半段蒙版补满，效果条走完正好是整幅画面
  const Z = outro === 'zoom' ? Math.exp(o * Math.log(18)) : 1
  const cx = numParam(v, 'x', 0.5) * W
  const cy = numParam(v, 'y', 0.46) * H
  const bx = (plan.box.x0 + plan.box.x1) / 2 + plan.off.x
  const by = (plan.box.y0 + plan.box.y1) / 2 + plan.off.y
  const place: Place = { cx, cy, u, Z, px: cx + bx * u, py: cy + by * u }
  const fill = outro === 'zoom' ? smooth(0.35, 0.92, o) : outro === 'fade' ? o : 0

  // 1) 主标题白字（写完以后缓存一张，推进时只放大这张）
  const written = tt >= plan.writeEnd + 0.45
  const key = written ? JSON.stringify([W, H, cx, cy, u, spec]) : ''
  let glyphs: HTMLCanvasElement | null = null
  if (written && glyphCache && glyphCache.key === key) glyphs = glyphCache.canvas
  else {
    let target: HTMLCanvasElement | null = null
    let g: Ctx | null = null
    if (written && typeof document !== 'undefined') {
      target = glyphCache?.canvas ?? document.createElement('canvas')
      if (target.width !== W || target.height !== H) {
        target.width = W
        target.height = H
      }
      g = target.getContext('2d')
      if (g) {
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.globalAlpha = 1
        g.globalCompositeOperation = 'source-over'
        g.clearRect(0, 0, W, H)
      }
    } else {
      const s = tools.scratch('film-glyphs', W, H)
      target = s?.canvas ?? null
      g = s?.ctx ?? null
    }
    if (!target || !g) return
    placeOn(g, { ...place, Z: 1 }, plan)
    paintFilmGlyphs(g, spec, plan, { t: written ? 1e6 : tt, time: t, still: written }, u)
    g.setTransform(1, 0, 0, 1, 0, 0)
    if (written) glyphCache = { key, canvas: target }
    glyphs = target
  }

  // 2) 蒙版 = 主标题（按推进倍数放大）+ 结尾补满；没推进、没补满时直接用白字图
  let mask: HTMLCanvasElement = glyphs
  if (Z !== 1 || fill > 0) {
    const m = tools.scratch('film-mask', W, H)
    if (!m) return
    const mc = m.ctx
    mc.setTransform(1, 0, 0, 1, 0, 0)
    if (Z !== 1) {
      mc.translate(place.px, place.py)
      mc.scale(Z, Z)
      mc.translate(-place.px, -place.py)
    }
    mc.imageSmoothingEnabled = true
    mc.drawImage(glyphs, 0, 0)
    mc.setTransform(1, 0, 0, 1, 0, 0)
    if (fill > 0) {
      mc.globalAlpha = fill
      mc.fillStyle = '#FFFFFF'
      mc.fillRect(0, 0, W, H)
      mc.globalAlpha = 1
    }
    mask = m.canvas
  }

  // 3) 字里留画面
  const snap = bg === 'blur' ? tools.snapshot('film-snap', work) : null
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.drawImage(mask, 0, 0)
  ctx.restore()

  // 4) 字外：先垫字边描影（只落在字外），再垫底；结尾补满的那部分自然盖过去
  const outsideA = 1 - fill
  if (bg !== 'clear' && outsideA > 0.002) {
    const edge = clamp01(numParam(v, 'edge', 0.55)) * outsideA
    // 描影是一圈虚边：在 1/4 尺寸上模糊再放大回来（全尺寸 shadowBlur 一帧要几十毫秒），只落在字外
    const q = 4
    const hw = Math.max(2, Math.ceil(W / q))
    const hh = Math.max(2, Math.ceil(H / q))
    const halo = edge > 0.01 ? tools.scratch('film-halo', hw, hh) : null
    if (halo) {
      const hc = halo.ctx
      const off = hw * 3
      hc.shadowOffsetX = off
      hc.shadowOffsetY = bg === 'paper' ? (0.25 * u * Z) / q : 0
      if (bg === 'paper') {
        hc.shadowColor = `rgba(52,34,16,${(0.5 * edge).toFixed(3)})`
        hc.shadowBlur = (0.9 * u * Z) / q
      } else if (bg === 'ink') {
        hc.shadowColor = `rgba(255,214,160,${(0.42 * edge).toFixed(3)})`
        hc.shadowBlur = (1.8 * u * Z) / q
      } else {
        hc.shadowColor = `rgba(0,0,0,${(0.7 * edge).toFixed(3)})`
        hc.shadowBlur = (1.3 * u * Z) / q
      }
      hc.imageSmoothingEnabled = true
      hc.drawImage(mask, -off, 0, hw, hh)
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.globalCompositeOperation = 'destination-over'
      ctx.imageSmoothingEnabled = true
      ctx.drawImage(halo.canvas, 0, 0, W, H)
      ctx.restore()
    }
    ctx.save()
    ctx.globalAlpha = outsideA
    paintOutside(ctx, W, H, bg, snap, tools)
    ctx.restore()
  }

  // 5) 英文 / 副标 / 印章正常叠在上面（推进时跟着放大、很快淡掉）
  const extrasA = outro === 'zoom' ? 1 - smooth(0, 0.3, o) : 1 - o
  if (extrasA > 0.002) {
    ctx.save()
    placeOn(ctx, place, plan)
    paintFilmExtras(ctx, spec, plan, { t: tt, time: t, still: false }, u * Z, extrasA)
    ctx.restore()
  }
  void box
}

/** 面板静态图标（真缩略图走 paintEffectFrame 渲染真实画面）：宣纸底上一个透出风景的大字 */
export function paintFilmMaskThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!FILM_MASK_IDS.has(id)) return false
  const zoom = id === 'fx-film-mask-zoom'
  ctx.save()
  ctx.fillStyle = zoom ? '#0B0B0D' : '#EFE7D6'
  ctx.fillRect(0, 0, width, height)
  const s = Math.min(width, height)
  const g = ctx.createLinearGradient(0, height * 0.2, 0, height * 0.8)
  g.addColorStop(0, '#8EC5F0')
  g.addColorStop(0.55, '#F2C98A')
  g.addColorStop(1, '#3E6B4A')
  ctx.fillStyle = g
  ctx.font = `700 ${Math.round(s * 0.5)}px "Ma Shan Zheng","LXGW WenKai","KaiTi",serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(zoom ? '入画' : '见景', width / 2, height * 0.48)
  ctx.fillStyle = '#C8241E'
  ctx.fillRect(width * 0.78, height * 0.6, s * 0.08, s * 0.12)
  ctx.restore()
  return true
}
