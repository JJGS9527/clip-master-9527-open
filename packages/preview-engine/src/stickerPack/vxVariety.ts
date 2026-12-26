/**
 * 综艺贴纸第二批（「排版参考1/排版-开发2/Vlog综艺贴纸素材拼贴海报.png」的 04 / 05 / 06 / 10 / 11 / 12 / 14 组）：
 * 综艺标题字、花字、转场字、分组对比、特写情绪标签、话题总结条、综艺道具。
 *
 * 统一调性：干净的扁平插画 + 一点手绘感——马克笔 / 干笔刷底（两头毛边、斜着放）、白字粗彩边花字、
 * 黑色细线图标、小撇小星点缀。颜色都是从参考图取的。坐标与时间约定见 kit.ts。
 */

import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { PI, TAU, c01, cut, drop, ease, fill, lg, noShadow, pColor, pRange, pSelect, pText, pToggle, pack, rgba, rr, rrc, seg, shade, shadow, stroke, text, type PackSpec, type Paint, type Pt, type S } from './kit'
import { icn, popIn, smiley as smileyLine, tornRect, widthOf } from './vxKit'

export const VX_VARIETY_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  VX_VARIETY_STICKERS.push(pack({ ...spec, cat: 'variety' }))
}

// ── 字体（随包字体 + 兜底） ─────────────────────────────────────────

/** 抖音美好体：圆粗，综艺花字 / 标签大字 */
const DY = '"Douyin Sans","KB Douyin","Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif'
/** 霞鹜漫黑：马克笔手写 */
const MK = '"LXGW Marker Gothic","KB Marker","Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif'
/** 卡通粗英文（NEXT / VS） */
const LUCK = '"KB Luckiest","Arial Black","Segoe UI Black",sans-serif'
/** 圆粗英文（COMING UP / ACTION） */
const POP = '"KB Poppins","Arial Black","Segoe UI Black",sans-serif'

// ── 颜色（参考图取色） ─────────────────────────────────────────────

const INK = '#111318'
const NAVY = '#0A1446'
const TITLE_PINK = '#E2468E'
const TITLE_PURPLE = '#9A48E0'
const CROWN = '#FEB806'
const BLUE = '#3696FA'
const YEL = '#FEE772'
const FLAG_YEL = '#FEE87E'
const ICON_BLUE = '#ACDCF5'
const GUEST_BLUE = '#D3ECF6'
const FW_BLUE = '#1238BF'
const FW_PINK = '#FD3771'
const FW_GREEN = '#06702F'
const SKY = '#B8DDF9'
const STREAK_YEL = '#FEE85A'
const BRUSH_PINK = '#FED3E0'
const BRUSH_CYAN = '#A1E0F8'
const BLACK_BRUSH = '#07111C'
const TEAM_A = '#3898FA'
const TEAM_B = '#FD7492'
const MINT_BRUSH = '#D2F2F7'
const MINT_LINE = '#5AD3F4'
const ICE_BRUSH = '#E1F1FD'
const ICE_LINE = '#378BEA'
const ROSE_BRUSH = '#FDD6D9'
const RED_LINE = '#E0262E'
const GOLD = '#F0B83A'
const CARPET = '#E2282D'
const WOOD = '#D99A48'

// ── 共用画法 ───────────────────────────────────────────────────────

const dist = (a: Pt, b: Pt): number => Math.hypot(b[0] - a[0], b[1] - a[1])

/** 折线的前 u 部分（点集，末点插值） */
function cutPts(pts: Pt[], u: number): Pt[] {
  if (u >= 1 || pts.length < 2) return pts
  let left = K.polyLen(pts) * c01(u)
  const out: Pt[] = [pts[0]]
  for (let i = 1; i < pts.length; i += 1) {
    const l = dist(pts[i - 1], pts[i])
    if (l <= left) {
      out.push(pts[i])
      left -= l
    } else {
      const f = l > 0 ? left / l : 0
      out.push([K.lerp(pts[i - 1][0], pts[i][0], f), K.lerp(pts[i - 1][1], pts[i][1], f)])
      break
    }
  }
  return out
}

/** 粗细渐变的手绘线（两头圆）：w0 起笔宽 → w1 收笔宽 */
function taper(c: CanvasRenderingContext2D, pts: Pt[], w0: number, w1: number, col: Paint): void {
  const n = pts.length
  if (n < 2) return
  const total = K.polyLen(pts)
  if (total <= 0.01) return
  const lft: Pt[] = []
  const rgt: Pt[] = []
  let acc = 0
  for (let i = 0; i < n; i += 1) {
    if (i > 0) acc += dist(pts[i - 1], pts[i])
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(n - 1, i + 1)]
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
    const hw = K.lerp(w0, w1, acc / total) / 2
    lft.push([pts[i][0] + Math.cos(ang - PI / 2) * hw, pts[i][1] + Math.sin(ang - PI / 2) * hw])
    rgt.push([pts[i][0] + Math.cos(ang + PI / 2) * hw, pts[i][1] + Math.sin(ang + PI / 2) * hw])
  }
  const sa = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0])
  const ea = Math.atan2(pts[n - 1][1] - pts[n - 2][1], pts[n - 1][0] - pts[n - 2][0])
  c.beginPath()
  c.moveTo(lft[0][0], lft[0][1])
  for (let i = 1; i < n; i += 1) c.lineTo(lft[i][0], lft[i][1])
  c.arc(pts[n - 1][0], pts[n - 1][1], w1 / 2, ea - PI / 2, ea + PI / 2)
  for (let i = n - 1; i >= 0; i -= 1) c.lineTo(rgt[i][0], rgt[i][1])
  c.arc(pts[0][0], pts[0][1], w0 / 2, sa + PI / 2, sa + PI * 1.5)
  c.closePath()
  fill(c, col)
}

/** 描到 u 的手绘线（宽度跟着收） */
function taperU(c: CanvasRenderingContext2D, pts: Pt[], u: number, w0: number, w1: number, col: Paint): void {
  if (u <= 0.001) return
  taper(c, cutPts(pts, u), w0, K.lerp(w0, w1, c01(u)), col)
}

/** 普通圆头折线 */
function line(c: CanvasRenderingContext2D, pts: Pt[], w: number, col: Paint): void {
  if (pts.length < 2) return
  c.beginPath()
  c.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i += 1) c.lineTo(pts[i][0], pts[i][1])
  stroke(c, col, w)
}

/** 小撇（起笔粗、收笔细的一短划）：从 (x, y) 朝 ang 方向画 len，u = 画到哪 */
function flick(c: CanvasRenderingContext2D, x: number, y: number, len: number, ang: number, w: number, col: Paint, u = 1): void {
  taperU(c, [[x, y], [x + Math.cos(ang) * len * 0.5, y + Math.sin(ang) * len * 0.5 + len * 0.04], [x + Math.cos(ang) * len, y + Math.sin(ang) * len]], u, w, w * 0.4, col)
}

/** 一组放射小撇（「\ | /」强调线）：围着 (x, y)，从 a0 到 a1 共 n 条 */
function burstFlicks(s: S, x: number, y: number, r0: number, len: number, a0: number, a1: number, n: number, w: number, col: string, u: number, pulse = 0): void {
  const c = s.c
  for (let i = 0; i < n; i += 1) {
    const a = n === 1 ? a0 : K.lerp(a0, a1, i / (n - 1))
    const uu = c01(u * n - i * 0.6)
    if (uu <= 0) continue
    const rr0 = r0 + pulse * 3
    flick(c, x + Math.cos(a) * rr0, y + Math.sin(a) * rr0, len * (1 - pulse * 0.15), a, w, col, uu)
  }
}

type BrushOpt = {
  /** 毛边程度（0 = 平头） */
  dry?: number
  /** 往收笔那头变细多少 */
  taper?: number
  /** 笔痕道数 */
  streak?: number
  /** 边缘轻微晕开（水彩感） */
  soft?: boolean
  /** 两头笔丝条数 */
  hairs?: number
}

/**
 * 马克笔 / 干笔刷底：中心 (x, y)、长 w、粗 h、转 ang（弧度）。k = 从左往右刷开（0..1），刷头的毛刺跟着走。
 * 主体是上下沿微抖、两头毛刺的色块，两头拖出几缕长短不一的笔丝，里面有几道浅色笔痕。
 */
function brush(s: S, x: number, y: number, w: number, h: number, ang: number, col: string, k = 1, seed = 1, o: BrushOpt = {}): void {
  if (k <= 0.001 || w <= 0 || h <= 0) return
  const c = s.c
  const dry = o.dry ?? 1
  const tp = o.taper ?? 0.14
  const kk = c01(k)
  const L = -w / 2
  const Rk = L + w * kk
  const n = Math.max(4, Math.round((w * kk) / 8))
  const mid = (u: number): number => K.noise(u * 2.6, seed + 5) * h * 0.07
  const hh = (u: number): number => (h / 2) * (1 - tp * u)
  const top: Pt[] = []
  const bot: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const u = (kk * i) / n
    const px = L + u * w
    top.push([px, mid(u) - hh(u) + K.noise(u * 11, seed) * h * 0.04])
    bot.push([px, mid(u) + hh(u) + K.noise(u * 11 + 30, seed) * h * 0.04])
  }
  const m = 7
  const body = (): void => {
    c.beginPath()
    c.moveTo(top[0][0], top[0][1])
    for (let i = 1; i <= n; i += 1) c.lineTo(top[i][0], top[i][1])
    const tr = top[n]
    const br = bot[n]
    for (let j = 1; j < m; j += 1) {
      const deep = j % 2 === 1 ? 1 : 0.3
      c.lineTo(Math.max(L, Rk - h * (0.04 + K.rnd(j, seed + 3) * 0.34 * dry) * deep), K.lerp(tr[1], br[1], j / m))
    }
    c.lineTo(br[0], br[1])
    for (let i = n - 1; i >= 0; i -= 1) c.lineTo(bot[i][0], bot[i][1])
    const tl = top[0]
    const bl = bot[0]
    for (let j = 1; j < m; j += 1) {
      const deep = j % 2 === 1 ? 1 : 0.35
      c.lineTo(Math.min(Rk, L + h * (0.05 + K.rnd(j, seed + 7) * 0.28 * dry) * deep), K.lerp(bl[1], tl[1], j / m))
    }
    c.closePath()
  }
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  c.lineCap = 'round'
  if (o.soft) shadow(s, rgba(col, 0.55), 3)
  body()
  fill(c, lg(c, L, 0, L + w, 0, shade(col, 0.08), [0.5, col], shade(col, -0.03)))
  noShadow(c)
  // 两头的笔丝
  const nh = o.hairs ?? 7
  if (dry > 0) {
    c.strokeStyle = col
    for (let j = 0; j < nh; j += 1) {
      const f = (j + 0.2 + K.rnd(j, seed + 11) * 0.6) / nh
      const yy = K.lerp(-h * 0.44, h * 0.44, f)
      c.lineWidth = h * (0.035 + K.rnd(j, seed + 13) * 0.07)
      const lenR = h * (0.1 + K.rnd(j, seed + 12) * 0.8) * dry
      const yr = mid(kk) + yy * (1 - tp * kk)
      c.beginPath()
      c.moveTo(Math.max(L, Rk - h * 0.35), yr)
      c.lineTo(Rk + lenR * Math.min(1, kk * 4), yr + (K.rnd(j, seed + 14) - 0.5) * h * 0.08)
      c.stroke()
      const lenL = h * (0.06 + K.rnd(j, seed + 15) * 0.55) * dry
      c.beginPath()
      c.moveTo(Math.min(Rk, L + h * 0.35), mid(0) + yy)
      c.lineTo(L - lenL, mid(0) + yy + (K.rnd(j, seed + 16) - 0.5) * h * 0.08)
      c.stroke()
    }
  }
  // 笔痕
  const ns = o.streak ?? 5
  if (ns > 0) {
    c.save()
    body()
    c.clip()
    for (let j = 0; j < ns; j += 1) {
      const yy = (K.rnd(j, seed + 21) - 0.5) * h * 0.8
      const x0 = L + K.rnd(j, seed + 22) * w * 0.4
      const x1 = Math.min(Rk, L + (0.45 + K.rnd(j, seed + 23) * 0.55) * w)
      if (x1 <= x0) continue
      c.strokeStyle = j % 3 === 2 ? rgba(shade(col, -0.3), 0.18) : rgba('#FFFFFF', 0.22)
      c.lineWidth = h * (0.02 + K.rnd(j, seed + 24) * 0.05)
      c.beginPath()
      c.moveTo(x0, mid(0.3) + yy)
      c.lineTo(x1, mid(0.6) + yy + (K.rnd(j, seed + 25) - 0.5) * h * 0.1)
      c.stroke()
    }
    c.restore()
  }
  c.restore()
}

/**
 * 综艺花字：白字 + 外深内亮的彩色粗描边 + 一圈白外边 + 落影（参考 05 组）。fx 是逐字动画（K.chars）。
 */
function flower(s: S, str: string, x: number, y: number, size: number, lineCol: string, fx: (i: number, n: number) => K.CharFx | null, maxW = 210, family = DY): void {
  const c = s.c
  K.chars(
    s,
    str,
    x,
    y,
    {
      size,
      font: family,
      weight: 700,
      fill: lg(c, 0, -size * 0.45, 0, size * 0.5, '#FFFFFF', [0.55, '#FFFFFF'], shade(lineCol, 0.82)),
      st: [
        ['#FFFFFF', size * 0.46],
        [lineCol, size * 0.32],
        [shade(lineCol, 0.25), size * 0.13]
      ],
      sh: ['rgba(0,0,0,0.26)', 6, 3],
      maxW
    },
    fx
  )
}

/** 逐字弹入（错拍）+ 弹完之后的循环小动作，给 chars 用 */
function popFx(s: S, t0: number, step: number, o: { dur?: number; over?: number; bob?: number; period?: number; tilt?: number; fromY?: number; shakeEvery?: number } = {}): (i: number, n: number) => K.CharFx | null {
  const dur = o.dur ?? 0.3
  return (i, n) => {
    if (s.still) return { r: (o.tilt ?? 0) * (i % 2 ? 1 : -1) }
    const a = t0 + i * step
    const u = seg(s.t, a, a + dur)
    if (u <= 0) return null
    const sc = K.popScale(u, 0.15, o.over ?? 2.6)
    const fy = o.fromY ? (1 - ease.out3(u)) * o.fromY : 0
    const loopT = s.t - (t0 + n * step + dur)
    let wave = 0
    let rot = (o.tilt ?? 0) * (i % 2 ? 1 : -1)
    if (loopT > 0 && o.bob) wave = Math.sin((loopT / (o.period ?? 1.6) - i / n) * TAU) * o.bob
    if (loopT > 0 && o.shakeEvery) {
      const ph = (loopT % o.shakeEvery) / o.shakeEvery
      if (ph < 0.14) rot += Math.sin(ph / 0.14 * TAU * 2) * 0.12 * (1 - ph / 0.14)
    }
    return { sc, y: fy + wave, r: rot, a: c01(u * 3) }
  }
}

/** 黑色细线图标的统一笔：深色描边 + 圆头 */
function ink(c: CanvasRenderingContext2D, w = 3.2, col = INK): void {
  c.lineWidth = w
  c.strokeStyle = col
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.stroke()
}

/** 名字条（04 组「嘉宾 / 游戏环节」）：白色圆角条 + 左侧淡蓝阴影 + 右端黑色「)」括号，k = 从左往右拉开 */
function nameBar(s: S, x0: number, y: number, w: number, h: number, k: number, label: string, size: number): void {
  if (k <= 0) return
  const c = s.c
  const ww = w * ease.out3(k)
  c.save()
  c.beginPath()
  c.rect(x0 - 6, y - h, ww + 20, h * 2)
  c.clip()
  const bar = (): void => rr(c, x0, y - h / 2, w, h, h / 2)
  c.save()
  drop(s, 0.16, 8, 3)
  bar()
  fill(c, '#FFFFFF')
  c.restore()
  c.save()
  bar()
  c.clip()
  c.fillStyle = lg(c, x0, 0, x0 + w * 0.45, 0, rgba('#CFE3EC', 0.95), rgba('#E7F1F5', 0.6), 'rgba(255,255,255,0)')
  c.fillRect(x0, y - h / 2, w * 0.45, h)
  c.restore()
  c.beginPath()
  c.arc(x0 + w - h * 0.62, y, h * 0.6, -PI * 0.36, PI * 0.36)
  ink(c, 2.4)
  text(s, label, x0 + w / 2 - 2, y + 0.5, { size, font: DY, weight: 700, fill: INK, maxW: w - h * 0.9 })
  c.restore()
}

// ═══════════════════════════════════════════════════════════════════
// 04 综艺节目常用
// ═══════════════════════════════════════════════════════════════════

/** 皇冠线稿（三尖 + 尖上圆点），中心 (x, y)、宽约 2r */
function crown(s: S, x: number, y: number, r: number, col: string, rot = 0, filled = false): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  const pts: Pt[] = [
    [-r * 0.82, r * 0.55],
    [-r * 0.98, -r * 0.42],
    [-r * 0.42, r * 0.02],
    [0, -r * 0.7],
    [r * 0.42, r * 0.02],
    [r * 0.98, -r * 0.42],
    [r * 0.82, r * 0.55]
  ]
  K.roundPoly(c, pts, r * 0.08)
  if (filled) fill(c, rgba(col, 0.18))
  K.roundPoly(c, pts, r * 0.08)
  ink(c, r * 0.36, '#FFFFFF')
  K.roundPoly(c, pts, r * 0.08)
  ink(c, r * 0.2, col)
  for (const [px, py] of [pts[1], pts[3], pts[5]]) {
    K.circ(c, px, py - r * 0.16, r * 0.17)
    fill(c, col)
  }
  c.restore()
}

add({
  id: 'pk-variety-vx-live-title',
  name: '综艺现场',
  box: [270, 160],
  at: [0.5, 0.2],
  kw: '综艺 综艺现场 标题 立体字 花字 节目 片头 现场 皇冠',
  note: '立体粗描边大字：白字 + 深藏青粗描边 + 粉紫渐变厚边，四个字依次「嘣」地弹出、之后轻轻颠；皇冠从上面掉下来晃两下，上下的小撇一笔划出。节目开场、栏目标题用',
  params: [pText('text', '标题', '综艺现场'), pColor('accent', '厚边粉', TITLE_PINK), pColor('accent2', '厚边紫', TITLE_PURPLE), pColor('accent3', '描边色', NAVY), pColor('accent4', '皇冠色', CROWN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const pink = s.col('accent', TITLE_PINK)
    const purple = s.col('accent2', TITLE_PURPLE)
    const navy = s.col('accent3', NAVY)
    const gold = s.col('accent4', CROWN)
    const str = s.str('text', '综艺现场')
    const size = 58
    c.save()
    c.rotate(-0.06)
    // 上下的小撇
    const du = s.still ? 1 : ease.out2(seg(t, 0.55, 0.95))
    const dashes: Array<[number, number, number, number]> = [
      [-92, -50, 34, 3.2],
      [-48, -52, 40, 3.2],
      [-2, -53, 10, 3],
      [-74, 54, 26, 3.4],
      [-40, 53, 70, 3.4],
      [38, 51, 22, 3]
    ]
    dashes.forEach(([x, y, len, w], i) => flick(c, x, y, len, -0.06, w, navy, c01(du * 1.6 - i * 0.12)))
    const fx = popFx(s, 0.1, 0.09, { over: 2.8, bob: 2.2, period: 1.8 })
    const side = lg(c, -size * 0.5, 0, size * 0.5, 0, purple, pink)
    K.chars(s, str, 5, 7, { size, font: DY, weight: 700, fill: side, st: [[side, size * 0.42]], sh: ['rgba(0,0,0,0.25)', 8, 3], maxW: 236 }, fx)
    K.chars(s, str, 0, 0, { size, font: DY, weight: 700, fill: lg(c, 0, -size * 0.45, 0, size * 0.48, '#FFFFFF', [0.5, '#FDF4FF'], '#ECC9F4'), st: [[navy, size * 0.3]], maxW: 236 }, fx)
    c.restore()
    // 皇冠：掉下来，落地后轻轻晃
    const cu = s.still ? 1 : seg(t, 0.55, 0.95)
    if (cu > 0) {
      const drop0 = s.still ? 0 : (1 - ease.bounce(cu)) * -40
      crown(s, 108, -66 + drop0, 17, gold, 0.22 + s.osc(1.7) * 0.08)
    }
    // 两个墨点
    const pu = s.still ? 1 : ease.back(seg(t, 0.75, 1.0), 2)
    if (pu > 0) {
      for (const [x, y, r] of [[30, -62, 3.4], [50, -68, 2.6]] as Array<[number, number, number]>) {
        K.ell(c, x, y, r * 1.3 * pu, r * pu, -0.5)
        fill(c, navy)
      }
    }
  }
})

add({
  id: 'pk-variety-vx-highlight',
  name: '精彩看点',
  box: [270, 100],
  at: [0.5, 0.2],
  kw: '综艺 精彩看点 看点 高能 横幅 蓝条 标题条 精彩',
  note: '蓝色笔刷横幅从左往右刷开，白字逐个弹出，左边白括号、右上白角、右下黑角滑进来，每隔一会儿横幅上扫过一道光。看点预告、精彩片段开头用',
  params: [pText('text', '文字', '精彩看点'), pColor('accent', '横幅色', BLUE), pColor('accent2', '角标色', INK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', BLUE)
    const cornerCol = s.col('accent2', INK)
    const k = s.still ? 1 : ease.out3(seg(t, 0, 0.45))
    c.save()
    c.rotate(-0.045)
    brush(s, 2, 0, 214, 60, 0, col, k, 4, { dry: 0.3, taper: 0.04, streak: 6, hairs: 5 })
    // 扫光
    if (!s.still) {
      const gu = ((t - 0.9) % 2.6) / 0.7
      if (t > 0.9 && gu < 1) K.glint(s, () => rrc(c, 2, 0, 214, 58, 4), gu, 120, 12, 0.35, 0.5)
    }
    const bu = s.still ? 1 : ease.out3(seg(t, 0.3, 0.6))
    if (bu > 0) {
      c.save()
      c.globalAlpha *= bu
      const off = (1 - bu) * 16
      line(c, [[-104 - off, -24], [-112 - off, -24], [-112 - off, 26], [-104 - off, 26]], 4.2, '#FFFFFF')
      line(c, [[84 + off, -36], [110 + off, -37], [110 + off, -30]], 3.6, '#FFFFFF')
      line(c, [[54 + off, 33], [108 + off, 31], [108 + off, 16]], 4.2, cornerCol)
      c.restore()
    }
    K.chars(s, s.str('text', '精彩看点'), 0, 1, { size: 40, font: DY, weight: 700, fill: '#FFFFFF', sh: [rgba(shade(col, -0.6), 0.45), 4, 2], maxW: 186, sp: 1 }, popFx(s, 0.25, 0.08, { over: 2.4 }))
    c.restore()
    // 右边的小点缀（黄笔触 + 黑短线）
    const du = s.still ? 1 : ease.out2(seg(t, 0.55, 0.85))
    if (du > 0) {
      brush(s, 124, 4, 18, 9, -0.2, '#FFD34A', du, 9, { dry: 0.6, streak: 0, hairs: 3 })
      flick(c, 116, -16, 16, -0.05, 3.4, INK, du)
      flick(c, 118, 18, 12, -0.3, 3, INK, du)
    }
  }
})

add({
  id: 'pk-variety-vx-next-ep',
  name: '下期预告',
  box: [270, 110],
  at: [0.5, 0.82],
  kw: '综艺 下期预告 预告 下集 下一期 旗子 播放 片尾',
  note: '黄边白旗条从左边旗杆上「唰」地展开，黑字跟着出来，右边黄方块里的播放三角一下一下地跳；旗面轻轻飘。片尾预告下一期用',
  params: [pText('text', '文字', '下期预告'), pColor('accent', '黄边色', FLAG_YEL)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', FLAG_YEL)
    // 旗杆
    const pu = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    c.save()
    c.translate(-118, 0)
    line(c, [[0, -30], [0, -30 + 74 * pu]], 3.4, INK)
    K.circ(c, 0, -34, 4.6)
    ink(c, 2.8)
    flick(c, -3, -38, 9, -2.3, 2.6, INK, pu)
    flick(c, 3, -38, 9, -0.8, 2.6, INK, pu)
    c.restore()
    // 旗面：从旗杆展开
    const k = s.still ? 1 : ease.out3(seg(t, 0.15, 0.6))
    if (k > 0) {
      c.save()
      const wave = s.osc(2.2) * 0.012
      c.translate(-114, 0)
      c.transform(1, wave, 0, 1, 0, 0)
      c.scale(Math.max(0.001, k), 1)
      c.translate(114, 0)
      brush(s, -12, -1, 238, 62, -0.035, col, 1, 6, { dry: 0.5, taper: 0, streak: 3, hairs: 5 })
      c.save()
      drop(s, 0.1, 4, 1)
      rr(c, -110, -22, 190, 44, 2)
      fill(c, '#FFFFFF')
      c.restore()
      // 右边黄方块 + 播放三角
      rr(c, 80, -24, 34, 48, 3)
      fill(c, col)
      const beat = s.still ? 1 : 1 + 0.16 * Math.max(0, Math.sin(((t - 0.6) / 0.9) * TAU))
      c.save()
      K.scaleAt(c, 97, 0, beat)
      K.poly(c, [91, -9, 106, 0, 91, 9])
      fill(c, '#2A0E12')
      c.restore()
      c.restore()
    }
    K.chars(s, s.str('text', '下期预告'), -16, 1, { size: 34, font: DY, weight: 700, fill: INK, maxW: 170, sp: 1 }, popFx(s, 0.4, 0.07, { over: 2 }))
  }
})

/** 人像图标（头 + 肩，淡蓝填充） */
function personIcon(s: S, x: number, y: number, r: number, col: string, nod = 0): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.beginPath()
  c.moveTo(-r * 1.25, r * 1.3)
  c.bezierCurveTo(-r * 1.25, r * 0.2, -r * 0.6, -r * 0.05, 0, -r * 0.05)
  c.bezierCurveTo(r * 0.6, -r * 0.05, r * 1.25, r * 0.2, r * 1.25, r * 1.3)
  c.closePath()
  fill(c, col)
  ink(c, r * 0.22)
  c.translate(0, -r * 0.62 + nod)
  K.circ(c, 0, 0, r * 0.52)
  fill(c, '#FFFFFF')
  ink(c, r * 0.22)
  c.restore()
}

add({
  id: 'pk-variety-vx-guest',
  name: '嘉宾名条',
  box: [220, 90],
  at: [0.3, 0.62],
  kw: '综艺 嘉宾 名条 人名 介绍 出场 字幕条 人物 互动',
  note: '人像小图标弹出来，白色名字条从图标旁边拉开、右端带个黑括号，图标之后轻轻点头。嘉宾出场介绍用，名字可以改',
  params: [pText('text', '名字', '嘉宾'), pColor('accent', '图标色', GUEST_BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', GUEST_BLUE)
    const e = s.still ? 1 : K.popScale(seg(t, 0, 0.35), 0.2, 2.4)
    c.save()
    K.scaleAt(c, -78, 0, Math.max(0.001, e))
    personIcon(s, -78, 2, 22, col, s.still ? 0 : Math.max(0, s.osc(1.6)) * 1.6)
    c.restore()
    nameBar(s, -46, 2, 140, 44, s.still ? 1 : seg(t, 0.2, 0.6), s.str('text', '嘉宾'), 28)
  }
})

/** 游戏手柄图标 */
function padIcon(s: S, x: number, y: number, r: number, col: string, blink: number): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  const body = (): void => {
    c.beginPath()
    c.moveTo(-r * 0.55, -r * 0.55)
    c.lineTo(r * 0.55, -r * 0.55)
    c.bezierCurveTo(r * 1.15, -r * 0.55, r * 1.35, r * 0.1, r * 1.32, r * 0.55)
    c.bezierCurveTo(r * 1.3, r * 0.95, r * 0.9, r * 1.05, r * 0.62, r * 0.6)
    c.lineTo(r * 0.42, r * 0.32)
    c.lineTo(-r * 0.42, r * 0.32)
    c.lineTo(-r * 0.62, r * 0.6)
    c.bezierCurveTo(-r * 0.9, r * 1.05, -r * 1.3, r * 0.95, -r * 1.32, r * 0.55)
    c.bezierCurveTo(-r * 1.35, r * 0.1, -r * 1.15, -r * 0.55, -r * 0.55, -r * 0.55)
    c.closePath()
  }
  body()
  fill(c, col)
  body()
  ink(c, r * 0.16)
  // 十字键
  line(c, [[-r * 0.85, -r * 0.05], [-r * 0.35, -r * 0.05]], r * 0.16, INK)
  line(c, [[-r * 0.6, -r * 0.3], [-r * 0.6, r * 0.2]], r * 0.16, INK)
  // 两个按键（轮流亮）
  const b: Array<[number, number]> = [[r * 0.45, -r * 0.15], [r * 0.78, r * 0.08]]
  b.forEach(([bx, by], i) => {
    K.circ(c, bx, by, r * 0.13)
    fill(c, (i === 0 ? blink > 0.5 : blink <= 0.5) ? '#FFFFFF' : INK)
    K.circ(c, bx, by, r * 0.13)
    ink(c, r * 0.1)
  })
  c.restore()
}

add({
  id: 'pk-variety-vx-game',
  name: '游戏环节',
  box: [250, 90],
  at: [0.5, 0.62],
  kw: '综艺 游戏环节 游戏 手柄 小游戏 环节 互动 名条',
  note: '淡蓝游戏手柄弹出来左右晃、两个按键轮流闪，白色名字条从手柄旁边拉开。进入游戏 / 挑战环节时用',
  params: [pText('text', '文字', '游戏环节'), pColor('accent', '手柄色', ICON_BLUE)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', ICON_BLUE)
    const e = s.still ? 1 : K.popScale(seg(t, 0, 0.35), 0.2, 2.4)
    c.save()
    K.scaleAt(c, -88, 2, Math.max(0.001, e))
    K.rotAt(c, -88, 2, s.osc(1.2) * 0.08)
    padIcon(s, -88, -2, 22, col, s.still ? 1 : s.ph(0.6))
    c.restore()
    nameBar(s, -52, 2, 168, 44, s.still ? 1 : seg(t, 0.2, 0.6), s.str('text', '游戏环节'), 28)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 综艺字幕 / 花字
// ═══════════════════════════════════════════════════════════════════

add({
  id: 'pk-variety-vx-awesome',
  name: '太棒了花字',
  box: [250, 130],
  at: [0.5, 0.3],
  kw: '花字 综艺 太棒了 好棒 厉害 夸奖 字幕 蓝字 笔刷',
  note: '淡蓝、明黄两道笔刷先斜着擦出来，白字蓝边的「太棒了！」一个字一个字弹上来，之后每隔两秒「抖」一下。夸人、高光时刻用',
  params: [pText('text', '文字', '太棒了！'), pColor('accent', '描边色', FW_BLUE), pColor('accent2', '笔刷色', STREAK_YEL), pColor('accent3', '笔刷色 2', SKY)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const lineCol = s.col('accent', FW_BLUE)
    c.save()
    c.rotate(-0.13)
    brush(s, 10, -4, 210, 30, 0.02, s.col('accent3', SKY), s.still ? 1 : ease.out3(seg(t, 0, 0.32)), 3, { dry: 1, streak: 4 })
    brush(s, -6, 28, 236, 12, 0.03, s.col('accent2', STREAK_YEL), s.still ? 1 : ease.out3(seg(t, 0.12, 0.42)), 8, { dry: 1.4, streak: 2, hairs: 4 })
    flower(s, s.str('text', '太棒了！'), 0, 0, 54, lineCol, popFx(s, 0.25, 0.09, { over: 3, shakeEvery: 2, tilt: 0.03 }), 220)
    c.restore()
  }
})

add({
  id: 'pk-variety-vx-exciting',
  name: '好精彩花字',
  box: [250, 130],
  at: [0.5, 0.3],
  kw: '花字 综艺 好精彩 精彩 太好看了 字幕 粉字 皇冠',
  note: '粉色笔刷擦出来，白字粉边的「好精彩」一个个从上面掉下来弹两下，右上角的小皇冠「叮」地冒出来左右晃。精彩片段、名场面用',
  params: [pText('text', '文字', '好精彩'), pColor('accent', '描边色', FW_PINK), pColor('accent2', '笔刷色', BRUSH_PINK), pColor('accent3', '皇冠色', '#FED12A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    c.save()
    c.rotate(-0.08)
    brush(s, -4, 14, 228, 40, -0.04, s.col('accent2', BRUSH_PINK), s.still ? 1 : ease.out3(seg(t, 0, 0.35)), 5, { dry: 1.1, streak: 4 })
    flower(s, s.str('text', '好精彩'), 0, 0, 56, s.col('accent', FW_PINK), popFx(s, 0.2, 0.1, { over: 1.4, fromY: -40, bob: 2, period: 1.4, tilt: 0.04 }), 200)
    c.restore()
    const cu = s.still ? 1 : seg(t, 0.65, 0.95)
    if (cu > 0) {
      const sc = s.still ? 1 : K.popScale(cu, 0.1, 3)
      c.save()
      K.scaleAt(c, 96, -50, Math.max(0.001, sc))
      crown(s, 96, -50, 15, s.col('accent3', '#FED12A'), 0.2 + s.osc(1.3) * 0.12)
      c.restore()
    }
  }
})

/** 手绘爱心线稿（不闭合，带两笔小撇） */
function heartDoodle(s: S, x: number, y: number, r: number, u: number, beat: number, col = INK): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(-0.2)
  c.scale(beat, beat)
  const pts: Pt[] = []
  for (let i = 0; i <= 44; i += 1) {
    const a = PI * 0.08 + (i / 44) * TAU * 0.96
    const hx = 16 * Math.pow(Math.sin(a), 3)
    const hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))
    pts.push([(hx / 16) * r, (hy / 16) * r])
  }
  taperU(c, K.wobble(pts, r * 0.03, 5), u, r * 0.2, r * 0.13, col)
  c.restore()
  flick(c, x + r * 1.15, y - r * 1.05, r * 0.6, -1.1, r * 0.16, col, c01(u * 2 - 1))
  flick(c, x + r * 1.55, y - r * 0.55, r * 0.5, -0.55, r * 0.16, col, c01(u * 2 - 1.2))
}

add({
  id: 'pk-variety-vx-lol',
  name: '笑疯了花字',
  box: [250, 130],
  at: [0.5, 0.3],
  kw: '花字 综艺 笑疯了 笑死 哈哈 爆笑 好笑 字幕 绿字 爱心',
  note: '浅蓝笔刷擦出来，白字绿边的「笑疯了」弹出后笑得一颤一颤（每个字错拍上下抖），右边手绘小爱心一笔画出、跟着跳。搞笑名场面用',
  params: [pText('text', '文字', '笑疯了'), pColor('accent', '描边色', FW_GREEN), pColor('accent2', '笔刷色', BRUSH_CYAN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const lineCol = s.col('accent', FW_GREEN)
    c.save()
    c.rotate(-0.04)
    brush(s, -12, 30, 212, 18, -0.12, s.col('accent2', BRUSH_CYAN), s.still ? 1 : ease.out3(seg(t, 0, 0.35)), 7, { dry: 1.3, streak: 3, hairs: 5 })
    const base = popFx(s, 0.2, 0.09, { over: 2.6 })
    flower(s, s.str('text', '笑疯了'), -20, 0, 56, lineCol, (i, n) => {
      const f = base(i, n)
      if (!f || s.still) return f
      const lt = t - 0.8
      if (lt > 0) {
        const burst = (lt % 1.6) < 0.6 ? 1 - (lt % 1.6) / 0.6 : 0
        f.y = (f.y ?? 0) + Math.sin(lt * 34 + i * 2) * 2.6 * burst
        f.r = (f.r ?? 0) + Math.sin(lt * 30 + i) * 0.05 * burst
      }
      return f
    }, 180)
    c.restore()
    const hu = s.still ? 1 : ease.io2(seg(t, 0.5, 0.95))
    const beat = s.still ? 1 : 1 + 0.12 * Math.pow(Math.max(0, Math.sin(((t - 1) / 0.8) * TAU)), 6)
    heartDoodle(s, 96, -10, 15, hu, beat)
  }
})

add({
  id: 'pk-variety-vx-fun',
  name: '真有趣花字',
  box: [250, 120],
  at: [0.5, 0.3],
  kw: '花字 综艺 真有趣 有意思 好玩 字幕 黑字 黄笔刷 箭头',
  note: '明黄马克笔刷从左往右刷开，带白边的黑色手写感「真有趣」一个字一个字盖章似的按上去，右边手绘箭头一笔划出、之后往右上一戳一戳。点评、吐槽时用',
  params: [
    pText('text', '文字', '真有趣'),
    pColor('accent', '笔刷色', YEL),
    pColor('accent2', '字色', INK),
    pRange('rimWidth', '字和箭头的描边粗细', 5, 0, 10, 0.5),
    { ...pColor('rim', '描边色', '#FFFFFF'), when: [{ key: 'rimWidth', not: [0] }] }
  ],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const inkCol = s.col('accent2', INK)
    const rw = s.num('rimWidth', 5)
    const rim = s.col('rim', '#FFFFFF')
    c.save()
    c.rotate(-0.07)
    brush(s, -14, 4, 204, 62, -0.06, s.col('accent', YEL), s.still ? 1 : ease.out3(seg(t, 0, 0.4)), 11, { dry: 1.1, streak: 6 })
    const st: Array<[string, number]> = rw > 0 ? [[rim, 1.6 + rw * 2], [inkCol, 1.6]] : [[inkCol, 1.6]]
    K.chars(s, s.str('text', '真有趣'), -18, 2, { size: 50, font: MK, weight: 400, fill: inkCol, st, maxW: 170, sp: 2 }, (i, n) => {
      if (s.still) return { r: (i % 2 ? 0.05 : -0.04), y: i === 1 ? -2 : 1 }
      const u = seg(t, 0.3 + i * 0.12, 0.42 + i * 0.12)
      if (u <= 0) return null
      return { sc: K.lerp(1.6, 1, ease.out3(u)), a: u, r: (i % 2 ? 0.05 : -0.04), y: (i === 1 ? -2 : 1) + Math.sin((t * 1.4 - i / n) * TAU) * 1.2 }
    })
    c.restore()
    // 箭头
    const au = s.still ? 1 : ease.io2(seg(t, 0.7, 1.05))
    const poke = s.still ? 0 : Math.max(0, Math.sin(((t - 1.1) / 0.7) * TAU)) * 4 * (t > 1.1 ? 1 : 0)
    c.save()
    c.translate(poke, -poke * 0.6)
    const shaft: Pt[] = [[76, 22], [90, 14], [106, 2], [122, -12]]
    const arrow = (col: string, grow: number): void => {
      taperU(c, shaft, au, 3.6 + grow, 2.8 + grow, col)
      if (au >= 0.98) line(c, [[106, -14], [124, -14], [118, 2]], 3.4 + grow, col)
      K.circ(c, 74, 24, (2.6 + grow / 2) * au)
      fill(c, col)
    }
    if (rw > 0 && au > 0) arrow(rim, rw * 1.6)
    arrow(inkCol, 0)
    c.restore()
  }
})

// ═══ 06 片段切换（转场字） ══════════════════════════════════════════
/** 以 (x, y) 为中心缩放 / 旋转后画 */
function around(c: CanvasRenderingContext2D, x: number, y: number, sc: number, rot: number, fn: () => void): void {
  if (sc <= 0.001) return
  c.save()
  c.translate(x, y)
  if (rot) c.rotate(rot)
  if (sc !== 1) c.scale(sc, sc)
  c.translate(-x, -y)
  fn()
  c.restore()
}

add({
  id: 'pk-variety-vx-next',
  name: 'NEXT 箭头',
  box: [230, 100],
  at: [0.5, 0.3],
  kw: '转场 片段切换 next 下一个 下一段 箭头 英文 接下来',
  note: '粗斜体「NEXT」从左边冲进来，后面的粗箭头「嗖」地射出去，底下拖一道手绘下划线；停住时箭头一下一下往右戳。段落转场用',
  params: [pText('text', '文字', 'NEXT'), pColor('accent', '颜色', INK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', INK)
    const k = s.still ? 1 : ease.out3(seg(t, 0, 0.35))
    c.save()
    c.translate((1 - k) * -60, 0)
    c.globalAlpha *= c01(k * 2)
    c.transform(1, 0, -0.18, 1, 0, 0)
    text(s, s.str('text', 'NEXT'), -26, -4, { size: 54, font: POP, weight: 900, fill: col, st: [['#FFFFFF', 9]], maxW: 150, sp: 1 })
    c.restore()
    const au = s.still ? 1 : ease.out3(seg(t, 0.3, 0.55))
    const poke = s.still ? 0 : Math.max(0, Math.sin(((t - 0.6) / 0.8) * TAU)) * 5 * (t > 0.6 ? 1 : 0)
    if (au > 0) {
      c.save()
      c.translate(poke + (1 - au) * -30, 0)
      c.globalAlpha *= au
      const ax = 78
      K.poly(c, [ax - 22, -12, ax, -12, ax, -24, ax + 26, -4, ax, 16, ax, 4, ax - 22, 4])
      stroke(c, '#FFFFFF', 7)
      fill(c, col)
      c.restore()
    }
    const lu = s.still ? 1 : ease.io2(seg(t, 0.4, 0.75))
    c.save()
    c.translate(0, 0)
    const ul: Pt[] = [[-100, 34], [-40, 28], [20, 22], [62, 18]]
    taperU(c, ul, lu, 9, 3, '#FFFFFF')
    taperU(c, ul, lu, 5, 1.6, col)
    c.restore()
  }
})

/** 笔刷底 + 一行字（转场字）：白描边可选 */
function brushWord(slug: string, name: string, def: string, bg: string, fg: string, o: { font?: string; weight?: number; size?: number; kw: string; note: string; at: [number, number]; seed: number; ang: number; w?: number }): void {
  add({
    id: 'pk-variety-vx-' + slug,
    name,
    box: [(o.w ?? 210) + 40, 96],
    at: o.at,
    kw: `${o.kw} 转场 片段切换 笔刷 过渡`,
    note: o.note,
    params: [pText('text', '文字', def), pColor('accent', '笔刷色', bg), pColor('accent2', '字色', fg)],
    draw: (s) => {
      const c = s.c
      const t = s.t
      const str = s.str('text', def)
      const size = o.size ?? 40
      const family = o.font ?? DY
      const weight = o.weight ?? 700
      const tw = Math.min(widthOf(s, str, size, family, weight), (o.w ?? 210) - 30)
      const bw = tw + 60
      c.save()
      c.rotate(o.ang)
      brush(s, 0, 2, bw, size * 1.5, 0, s.col('accent', bg), s.still ? 1 : ease.out3(seg(t, 0, 0.4)), o.seed, { dry: 1.2, streak: 6, hairs: 9 })
      K.chars(s, str, 0, 2, { size, font: family, weight, fill: s.col('accent2', fg), maxW: (o.w ?? 210) - 30, sp: 2 }, (i, n) => {
        if (s.still) return {}
        const u = seg(t, 0.2 + i * 0.06, 0.45 + i * 0.06)
        if (u <= 0) return null
        const loopT = t - (0.45 + n * 0.06)
        return { x: (1 - ease.out3(u)) * -18, a: c01(u * 2), y: loopT > 0 ? Math.sin((loopT / 1.6 - i / n) * TAU) * 1 : 0 }
      })
      c.restore()
    }
  })
}
brushWord('coming-up', 'COMING UP 黄笔刷', 'COMING UP', YEL, INK, { font: POP, weight: 900, size: 30, kw: 'coming up 即将到来 马上 英文 预告', note: '黄色马克笔从左往右刷过去，「COMING UP」跟着笔刷一个字母一个字母滑出来。段落预告 / 转场', at: [0.5, 0.3], seed: 21, ang: -0.08, w: 240 })
brushWord('up-next', '接下来 黑笔刷', '接下来', BLACK_BRUSH, '#FFFFFF', { kw: '接下来 然后 下一段 黑色 白字', note: '黑色干笔刷从左往右刷开，白字「接下来」跟着滑出来。段落转场', at: [0.5, 0.3], seed: 22, ang: -0.06 })
brushWord('continue', '精彩继续 蓝笔刷', '精彩继续', BLUE, '#FFFFFF', { kw: '精彩继续 继续 不要走开 马上回来 蓝色 白字', note: '蓝色干笔刷从左往右刷开，白字「精彩继续」跟着滑出来。广告回来 / 段落衔接', at: [0.5, 0.3], seed: 23, ang: -0.07, w: 240 })

add({
  id: 'pk-variety-vx-chevrons',
  name: '流动箭头 >>>>',
  box: [120, 56],
  at: [0.75, 0.62],
  kw: '箭头 流动 >>>> 往右 转场 下一个 继续 指引',
  note: '四个空心尖箭头排成一排，亮度从左往右一波一波流过去，像在催「往下走」',
  params: [pColor('accent', '颜色', INK), pSelect('dir', '方向', 'r', [['r', '往右'], ['l', '往左']])],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', INK)
    if (s.str('dir', 'r') === 'l') c.scale(-1, 1)
    for (let i = 0; i < 4; i += 1) {
      const u = s.still ? 1 : ease.out3(seg(s.t, i * 0.08, 0.3 + i * 0.08))
      if (u <= 0) continue
      const wave = s.still ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin((s.t * 1.4 - i * 0.22) * TAU))
      const x = -36 + i * 22 + (1 - u) * -10
      c.save()
      c.globalAlpha *= u * wave
      K.poly(c, [x - 8, -14, x + 8, 0, x - 8, 14, x - 2, 14, x + 14, 0, x - 2, -14])
      stroke(c, '#FFFFFF', 5)
      fill(c, col)
      c.restore()
    }
  }
})

// ═══ 10 综艺分组 / 对比 ═════════════════════════════════════════════
/** VS 徽章：黄色毛边圆 + 黑色粗斜「VS」 */
function vsBadge(s: S, x: number, y: number, r: number, k: number, shake: number, col: string): void {
  const c = s.c
  if (k <= 0) return
  around(c, x, y, k, shake, () => {
    drop(s, 0.28, 8, 3)
    K.blob(c, x, y, r, 5, 14, 0.05)
    fill(c, col)
    noShadow(c)
    K.blob(c, x, y, r, 5, 14, 0.05)
    stroke(c, rgba('#FFFFFF', 0.9), 3)
    c.save()
    c.translate(x, y + 2)
    c.transform(1, 0, -0.16, 1, 0, 0)
    text(s, 'VS', 0, 0, { size: r * 1.05, font: LUCK, weight: 400, fill: INK, st: [[INK, r * 0.06]] })
    c.restore()
  })
}

add({
  id: 'pk-variety-vx-vs',
  name: 'VS 徽章',
  box: [130, 120],
  at: [0.5, 0.42],
  kw: 'vs 对比 对决 PK 分组 比赛 对阵 battle',
  note: '黄色圆章「VS」从大往小砸下来、震两下，左上右下各冒一组小撇；对比 / 分组 / PK 时放在两边中间',
  params: [pColor('accent', '圆章色', '#FEDF4A')],
  draw: (s) => {
    const t = s.t
    const u = s.still ? 1 : seg(t, 0, 0.32)
    const k = s.still ? 1 : u < 1 ? K.lerp(2.2, 1, ease.in2(u)) : 1
    const shake = s.still ? 0 : Math.sin(seg(t, 0.32, 0.62) * TAU * 3) * 0.12 * (1 - seg(t, 0.32, 0.62))
    s.c.globalAlpha *= c01(u * 3)
    vsBadge(s, 0, 0, 40, k, shake, s.col('accent', '#FEDF4A'))
    const fu = s.still ? 1 : seg(t, 0.35, 0.65)
    const pulse = s.still ? 0 : Math.max(0, Math.sin(t * 3))
    burstFlicks(s, -30, -30, 18, 14, -PI * 0.85, -PI * 0.55, 3, 3, INK, fu, pulse)
    burstFlicks(s, 30, 32, 18, 14, PI * 0.15, PI * 0.45, 3, 3, INK, fu, pulse)
  }
})

/** 队名标签：斜放的彩色块（一边毛刷边）+ 白色粗字 */
function teamTag(s: S, x: number, y: number, w: number, h: number, ang: number, col: string, label: string, k: number): void {
  if (k <= 0) return
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  c.globalAlpha *= c01(k * 2)
  K.scaleAt(c, 0, 0, K.popScale(c01(k), 0.4, 2))
  drop(s, 0.25, 8, 3)
  rrc(c, 0, 0, w, h, 4)
  fill(c, col)
  noShadow(c)
  brush(s, 0, h / 2 - 4, w * 1.02, 8, 0, shade(col, -0.08), 1, 7, { dry: 0.8, streak: 0, hairs: 4 })
  text(s, label, 0, 1, { size: h * 0.62, font: DY, weight: 700, fill: '#FFFFFF', maxW: w - 16, sh: ['rgba(0,0,0,0.18)', 3, 1] })
  c.restore()
}

for (const [slug, name, def, col, atPos, ang] of [
  ['team-a', 'A队 蓝标签', 'A队', TEAM_A, [0.28, 0.72], -0.04],
  ['team-b', 'B队 粉标签', 'B队', TEAM_B, [0.72, 0.72], 0.03]
] as Array<[string, string, string, string, [number, number], number]>) {
  add({
    id: 'pk-variety-vx-' + slug,
    name,
    box: [160, 70],
    at: atPos,
    kw: `分组 对比 队伍 ${def} 队名 PK 对决 标签`,
    note: `${name.split(' ')[1]}「${def}」弹出来，停住时轻轻上下浮；分组对比时贴在画面下面`,
    params: [pText('text', '队名', def), pColor('accent', '颜色', col)],
    draw: (s) => {
      s.c.translate(0, s.osc(2.2) * 1.2)
      teamTag(s, 0, 0, 140, 50, ang, s.col('accent', col), s.str('text', def), popIn(s, 0.4, 0, 1))
    }
  })
}

add({
  id: 'pk-variety-vx-vs-split',
  name: 'VS 分组对比',
  box: [280, 220],
  at: [0.5, 0.5],
  scale: 0.85,
  kw: 'vs 分组 对比 A队 B队 PK 对决 斜线 分屏 比赛',
  note: '一道斜线从上往下划开画面，中间 VS 圆章砸下来，左下「A队」右下「B队」两块标签弹出，四角冒小撇；两边各放一个人 / 一样东西对比时整套盖上去',
  params: [pText('text', '左边队名', 'A队'), pText('text2', '右边队名', 'B队'), pColor('accent', '左边颜色', TEAM_A), pColor('accent2', '右边颜色', TEAM_B), pColor('vs', 'VS 圆章色', '#FEDF4A')],
  sec: 4,
  draw: (s) => {
    const c = s.c
    const t = s.t
    const lu = s.still ? 1 : ease.io2(seg(t, 0, 0.4))
    taperU(c, [[16, -104], [6, -40], [-4, 30], [-14, 104]], lu, 4.6, 2.4, '#FFFFFF')
    taperU(c, [[16, -104], [6, -40], [-4, 30], [-14, 104]], lu, 2.6, 1.2, INK)
    const vu = s.still ? 1 : seg(t, 0.35, 0.62)
    if (vu > 0) {
      const k = s.still ? 1 : K.lerp(2, 1, ease.in2(vu))
      c.save()
      c.globalAlpha *= c01(vu * 3)
      vsBadge(s, 2, -12, 34, k, s.still ? 0 : Math.sin(seg(t, 0.62, 0.9) * TAU * 3) * 0.1 * (1 - seg(t, 0.62, 0.9)), s.col('vs', '#FEDF4A'))
      c.restore()
    }
    teamTag(s, -70, 64, 118, 44, -0.04, s.col('accent', TEAM_A), s.str('text', 'A队'), s.still ? 1 : seg(t, 0.6, 0.95))
    teamTag(s, 74, 58, 118, 44, 0.03, s.col('accent2', TEAM_B), s.str('text2', 'B队'), s.still ? 1 : seg(t, 0.72, 1.07))
    const fu = s.still ? 1 : seg(t, 0.9, 1.2)
    const pulse = s.still ? 0 : Math.max(0, Math.sin(t * 3))
    burstFlicks(s, -96, -86, 10, 12, -PI * 0.75, -PI * 0.45, 3, 2.6, INK, fu, pulse)
    burstFlicks(s, 96, -90, 10, 12, -PI * 0.55, -PI * 0.25, 3, 2.6, INK, fu, pulse)
    burstFlicks(s, -98, 98, 10, 12, PI * 0.55, PI * 0.85, 3, 2.6, INK, fu, pulse)
    burstFlicks(s, 98, 96, 10, 12, PI * 0.15, PI * 0.45, 3, 2.6, INK, fu, pulse)
  }
})

// ═══ 11 人物特写 / 表情标签 ═════════════════════════════════════════
function faceTag(slug: string, name: string, def: string, bg: string, fg: string, deco: 'spark' | 'blush' | 'shock' | 'heart', kw: string, atPos: [number, number]): void {
  add({
    id: 'pk-variety-vx-face-' + slug,
    name,
    box: [140, 90],
    at: atPos,
    kw: `${kw} 特写 表情 情绪 人物 标签 脸 心理活动`,
    note: `白边小纸签「${def}」一下贴到人物脸边（斜一点），${deco === 'spark' ? '旁边闪出一个小亮光' : deco === 'blush' ? '旁边冒两道红晕' : deco === 'shock' ? '旁边炸出三道惊叹撇' : '旁边飘出小爱心'}；人物特写时点出情绪`,
    params: [pText('text', '文字', def), pColor('accent', '底色', bg), pColor('accent2', '字色', fg), pSelect('side', '点缀在', 'r', [['r', '右边'], ['l', '左边']])],
    draw: (s) => {
      const c = s.c
      const t = s.t
      const str = s.str('text', def)
      const size = 26
      const tw = Math.min(widthOf(s, str, size, MK, 400), 110)
      const w = tw + 28
      const h = 42
      const k = s.still ? 1 : seg(t, 0, 0.3)
      const sc = s.still ? 1 : K.lerp(1.5, 1, ease.out3(k))
      const side = s.str('side', 'r') === 'l' ? -1 : 1
      c.save()
      c.globalAlpha *= c01(k * 3)
      c.rotate(-0.05 * side + s.osc(2.6) * 0.02)
      K.scaleAt(c, 0, 0, sc)
      cut(s, () => tornRect(c, -w / 2, -h / 2, w, h, slug.length, 2.4), { w: 2, a: 0.28, blur: 8, oy: 3 })
      tornRect(c, -w / 2, -h / 2, w, h, slug.length, 2.4)
      fill(c, s.col('accent', bg))
      text(s, str, 0, 1, { size, font: MK, weight: 400, fill: s.col('accent2', fg), st: [[s.col('accent2', fg), 1.2]], maxW: 110 })
      c.restore()
      const du = s.still ? 1 : seg(t, 0.3, 0.6)
      if (du <= 0) return
      const dx = side * (w / 2 + 18)
      if (deco === 'spark') {
        const tw2 = s.still ? 1 : 0.7 + 0.3 * Math.abs(Math.sin(t * 3))
        c.save()
        c.globalAlpha *= du
        K.spark(c, dx, -16, 13 * tw2, 0.18, 0.2)
        fill(c, '#F7D36A')
        K.spark(c, dx + side * 10, 8, 6 * tw2, 0.2)
        fill(c, '#FFFFFF')
        stroke(c, rgba(INK, 0.4), 1)
        c.restore()
      } else if (deco === 'blush') {
        for (let i = 0; i < 3; i += 1) flick(c, dx - side * 6 + side * i * 7, -6 + i * 2, 12, side > 0 ? -PI * 0.38 : -PI * 0.62, 3, '#F27B97', c01(du * 3 - i * 0.6))
      } else if (deco === 'shock') {
        burstFlicks(s, dx - side * 10, -10, 8, 14, side > 0 ? -PI * 0.55 : -PI * 1.05, side > 0 ? -PI * 0.05 : -PI * 0.45, 3, 3, INK, du, s.still ? 0 : Math.max(0, Math.sin(t * 4)))
      } else {
        const fl = s.still ? 0 : (t * 0.6) % 1
        c.save()
        c.globalAlpha *= du * (s.still ? 1 : 1 - fl)
        K.heart(c, dx, -8 - fl * 14, 8)
        fill(c, '#FF6F91')
        c.restore()
      }
    }
  })
}
faceTag('curious', '好奇 表情签', '好奇', '#FFFFFF', INK, 'spark', '好奇 疑惑 想知道 发现', [0.72, 0.28])
faceTag('shy', '害羞 表情签', '害羞', '#FFFFFF', INK, 'blush', '害羞 不好意思 脸红 羞涩', [0.28, 0.4])
faceTag('shock', '震惊 表情签', '震惊', '#FFFFFF', INK, 'shock', '震惊 惊讶 吃惊 不敢相信', [0.72, 0.28])
faceTag('happy', '开心 表情签', '开心', '#FEE772', INK, 'heart', '开心 高兴 快乐 喜欢 心动', [0.72, 0.28])

// ═══ 12 综艺话题 / 总结 ═════════════════════════════════════════════
/** 图标 + 笔刷条 + 字：icon(s, 图标中心 x, k) */
function topicBar(slug: string, name: string, def: string, bg: string, icon: (s: S, x: number, k: number) => void, o: { kw: string; note: string; at: [number, number]; under?: string; torn?: boolean; seed: number }): void {
  add({
    id: 'pk-variety-vx-' + slug,
    name,
    box: [260, 90],
    at: o.at,
    kw: `${o.kw} 话题 总结 综艺 栏目 标签 手写`,
    note: o.note,
    params: [pText('text', '文字', def), pColor('accent', '底色', bg), pColor('accent2', '字色', INK)],
    draw: (s) => {
      const c = s.c
      const t = s.t
      const str = s.str('text', def)
      const size = 32
      const tw = Math.min(widthOf(s, str, size, MK, 400), 170)
      const iw = 50
      const x0 = -(iw + 12 + tw) / 2
      const tx = x0 + iw + 12 + tw / 2
      const bu = s.still ? 1 : ease.out3(seg(t, 0.1, 0.5))
      c.save()
      c.rotate(-0.03)
      if (o.torn) {
        if (bu > 0) {
          c.save()
          c.beginPath()
          c.rect(tx - tw / 2 - 30, -40, (tw + 60) * bu, 80)
          c.clip()
          cut(s, () => tornRect(c, tx - tw / 2 - 18, -24, tw + 36, 48, o.seed, 3), { w: 1.5, a: 0.2, blur: 6, oy: 2 })
          tornRect(c, tx - tw / 2 - 18, -24, tw + 36, 48, o.seed, 3)
          fill(c, s.col('accent', bg))
          c.restore()
        }
      } else brush(s, tx - 4, 2, tw + 46, 46, -0.02, s.col('accent', bg), bu, o.seed, { dry: 0.9, streak: 5, soft: true })
      if (o.under) taperU(c, [[tx - tw / 2 - 10, 22], [tx, 20], [tx + tw / 2 + 16, 16]], s.still ? 1 : ease.io2(seg(t, 0.9, 1.25)), 3, 1.4, o.under)
      const col = s.col('accent2', INK)
      K.chars(s, str, tx, 0, { size, font: MK, weight: 400, fill: col, st: [[col, 1.2]], maxW: 170, sp: 1 }, (i) => {
        if (s.still) return {}
        const u = seg(t, 0.3 + i * 0.07, 0.5 + i * 0.07)
        return u <= 0 ? null : { a: c01(u * 2), y: (1 - ease.out3(u)) * 6 }
      })
      c.restore()
      icon(s, x0 + iw / 2, s.still ? 1 : seg(t, 0, 0.4))
    }
  })
}

topicBar(
  'topic',
  '本期话题 铅笔',
  '本期话题',
  '#FFFFFF',
  (s, x, k) => {
    if (k <= 0) return
    const c = s.c
    around(c, x, 0, K.popScale(k, 0, 2), -0.1 + (s.still ? 0 : Math.sin(s.t * 6) * 0.04 * (s.t < 1.4 ? 1 : 0)), () => {
      icn(c, 'pencil', x, 0, 46, '#FFFFFF', 4.2)
      K.poly(c, [x - 15, 15, x - 8, 9, x - 12, 6])
      fill(c, '#F49CB0')
      icn(c, 'pencil', x, 0, 46, INK, 1.7)
    })
  },
  { kw: '本期话题 今天聊 主题 讨论', note: '铅笔弹出来晃两下，白色撕边纸条从左往右展开，「本期话题」一个字一个字写上去', at: [0.5, 0.2], torn: true, seed: 31 }
)

topicBar(
  'opinions',
  '大家的看法 气泡',
  '大家的看法',
  MINT_BRUSH,
  (s, x, k) => {
    if (k <= 0) return
    const c = s.c
    around(c, x, 0, K.popScale(k, 0, 2), 0, () => {
      icn(c, 'message-dots', x, 0, 48, '#FFFFFF', 4.2)
      icn(c, 'message-dots', x, 0, 48, INK, 1.7)
    })
  },
  { kw: '大家的看法 评论 观点 弹幕 网友', note: '聊天气泡图标弹出来，淡青笔刷刷开，「大家的看法」写上去，下面一道青色线', at: [0.5, 0.36], under: MINT_LINE, seed: 32 }
)

topicBar(
  'summary',
  '总结一下 写字板',
  '总结一下',
  ICE_BRUSH,
  (s, x, k) => {
    if (k <= 0) return
    const c = s.c
    around(c, x, 0, K.popScale(k, 0, 2), 0, () => {
      icn(c, 'clipboard-list', x, 0, 48, '#FFFFFF', 4.2)
      icn(c, 'clipboard-list', x, 0, 48, INK, 1.7)
    })
    const fu = s.still ? 1 : seg(s.t, 1.0, 1.3)
    burstFlicks(s, 112, -4, 14, 12, -PI * 0.2, PI * 0.2, 3, 2.6, INK, fu, s.still ? 0 : Math.max(0, Math.sin(s.t * 3)))
  },
  { kw: '总结一下 总结 小结 划重点 回顾', note: '写字板图标弹出来，淡蓝笔刷刷开，「总结一下」写上去，下面一道蓝线，右边冒三道小撇', at: [0.5, 0.5], under: ICE_LINE, seed: 33 }
)

add({
  id: 'pk-variety-vx-happy-today',
  name: '今天也很开心',
  box: [270, 90],
  at: [0.5, 0.78],
  kw: '今天也很开心 开心 快乐 总结 结尾 心情 笑脸 粉色',
  note: '粉色笔刷刷开，「今天也很开心」手写写上去，下面一道红色下划线，右边笑脸弹出来点头；一期结尾总结心情',
  params: [pText('text', '文字', '今天也很开心'), pColor('accent', '笔刷色', ROSE_BRUSH), pColor('accent2', '字色', INK), pToggle('face', '笑脸', true)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const str = s.str('text', '今天也很开心')
    const size = 32
    const tw = Math.min(widthOf(s, str, size, MK, 400), 200)
    const tx = -16
    const col = s.col('accent2', INK)
    c.save()
    c.rotate(-0.06)
    brush(s, tx, 2, tw + 46, 50, 0, s.col('accent', ROSE_BRUSH), s.still ? 1 : ease.out3(seg(t, 0, 0.45)), 34, { dry: 0.9, streak: 5, soft: true })
    taperU(c, [[tx - tw / 2 - 4, 24], [tx, 22], [tx + tw / 2 + 8, 18]], s.still ? 1 : ease.io2(seg(t, 1.1, 1.4)), 3.4, 1.6, RED_LINE)
    K.chars(s, str, tx, 0, { size, font: MK, weight: 400, fill: col, st: [[col, 1.2]], maxW: 200, sp: 1 }, (i) => {
      if (s.still) return {}
      const u = seg(t, 0.25 + i * 0.07, 0.45 + i * 0.07)
      return u <= 0 ? null : { a: c01(u * 2), y: (1 - ease.out3(u)) * 6 }
    })
    c.restore()
    if (s.on('face', true)) {
      const fx = tx + tw / 2 + 34
      c.save()
      c.translate(fx, -10)
      c.rotate(s.osc(1.8) * 0.12)
      const fu = s.still ? 1 : seg(t, 1.0, 1.4)
      smileyLine(c, 0, 0, 16, INK, 2.6, fu, !s.still && s.ph(3.1) > 0.94 ? 1 : 0)
      c.restore()
    }
  }
})

// ═══ 14 综艺道具 / 场景 ═════════════════════════════════════════════
add({
  id: 'pk-variety-vx-mic',
  name: '麦克风',
  box: [100, 120],
  at: [0.8, 0.32],
  kw: '麦克风 话筒 采访 唱歌 主持 综艺 道具 发言',
  note: '斜拿着的手持麦克风：黑色网罩、金色圈、黑色手柄，弹出来后轻轻摆，网罩旁边一圈圈冒声波',
  params: [pColor('accent', '金圈色', GOLD)],
  draw: (s) => {
    const c = s.c
    const k = popIn(s, 0.45, 0, 2)
    around(c, 0, 0, k, -0.6 + s.osc(2.4) * 0.06, () => {
      // 手柄
      K.poly(c, [-9, 2, 9, 2, 6, 58, -6, 58])
      drop(s, 0.25, 6, 2)
      fill(c, lg(c, -9, 0, 9, 0, '#1C2230', '#3A4458', '#151A24'))
      noShadow(c)
      ink(c, 2.6)
      rrc(c, 0, 26, 4, 6, 1.5)
      fill(c, '#FFC94A')
      // 金圈
      rrc(c, 0, 0, 26, 9, 3)
      fill(c, lg(c, -13, 0, 13, 0, shade(s.col('accent', GOLD), -0.25), shade(s.col('accent', GOLD), 0.35), shade(s.col('accent', GOLD), -0.2)))
      ink(c, 2.4)
      // 网罩
      K.circ(c, 0, -20, 20)
      fill(c, K.rg(c, -6, -26, 2, 22, '#5A6475', '#262C38'))
      c.save()
      K.circ(c, 0, -20, 20)
      c.clip()
      c.strokeStyle = 'rgba(255,255,255,0.28)'
      c.lineWidth = 1.2
      for (let i = -24; i <= 24; i += 5) {
        c.beginPath()
        c.moveTo(i, -44)
        c.lineTo(i + 24, 4)
        c.moveTo(i, 4)
        c.lineTo(i + 24, -44)
        c.stroke()
      }
      c.restore()
      K.circ(c, 0, -20, 20)
      ink(c, 2.8)
    })
    if (!s.still && s.t > 0.5) {
      for (let i = 0; i < 2; i += 1) {
        const p = (s.t * 0.8 + i * 0.5) % 1
        c.save()
        c.globalAlpha *= (1 - p) * 0.8
        c.beginPath()
        c.arc(-14, -24, 30 + p * 18, -PI * 0.95, -PI * 0.6)
        stroke(c, INK, 2.4)
        c.restore()
      }
    }
  }
})

add({
  id: 'pk-variety-vx-clapper',
  name: '场记板 ACTION',
  box: [130, 120],
  at: [0.5, 0.3],
  kw: '场记板 打板 action 开拍 拍摄 电影 综艺 道具 开始',
  note: '黑色场记板弹出来，上面那根黑白条「啪」地合上（震一下、冒小撇），之后隔一会儿再打一次；板上的字可改',
  params: [pText('text', '板上字', 'ACTION'), pColor('accent', '板色', '#1C2230')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const board = s.col('accent', '#1C2230')
    const k = popIn(s, 0.4, 0, 2)
    const cyc = s.still ? 1 : t < 0.9 ? seg(t, 0.4, 0.9) : seg(((t - 0.9) % 2.4) / 2.4, 0.7, 0.9) + (((t - 0.9) % 2.4) / 2.4 < 0.7 ? 1 : 0)
    // 打开角度：0.9s 前从张开到合上；之后每 2.4s 张开再合上
    let open: number
    if (s.still) open = 0
    else if (t < 0.9) open = (1 - ease.in2(seg(t, 0.45, 0.62))) * 0.55
    else {
      const ph = ((t - 0.9) % 2.4) / 2.4
      open = ph < 0.7 ? 0 : ph < 0.85 ? seg(ph, 0.7, 0.85) * 0.5 : (1 - ease.in2(seg(ph, 0.85, 0.92))) * 0.5
    }
    void cyc
    const hit = s.still ? 0 : t < 0.9 ? seg(t, 0.62, 0.7) * (1 - seg(t, 0.7, 0.85)) : (() => {
      const ph = ((t - 0.9) % 2.4) / 2.4
      return seg(ph, 0.92, 0.94) * (1 - seg(ph, 0.94, 0.99))
    })()
    around(c, 0, 0, k * (1 + hit * 0.04), -0.08 + hit * 0.03, () => {
      // 板身
      drop(s, 0.3, 8, 3)
      rr(c, -52, -18, 104, 62, 5)
      fill(c, board)
      noShadow(c)
      ink(c, 2.6)
      rr(c, -52, -18, 104, 14, 2)
      c.save()
      rr(c, -52, -18, 104, 14, 2)
      c.clip()
      c.fillStyle = '#FFFFFF'
      for (let i = -60; i < 70; i += 22) {
        c.beginPath()
        c.moveTo(i, -4)
        c.lineTo(i + 11, -4)
        c.lineTo(i + 22, -18)
        c.lineTo(i + 11, -18)
        c.closePath()
        c.fill()
      }
      c.restore()
      rr(c, -40, 6, 80, 26, 3)
      stroke(c, 'rgba(255,255,255,0.85)', 1.8)
      text(s, s.str('text', 'ACTION'), 0, 19.5, { size: 16, font: POP, weight: 900, fill: '#FFFFFF', maxW: 72, sp: 1 })
      // 上板（绕左端转）
      c.save()
      c.translate(-52, -20)
      c.rotate(-open)
      rr(c, 0, -14, 104, 14, 2)
      fill(c, board)
      ink(c, 2.6)
      c.save()
      rr(c, 0, -14, 104, 14, 2)
      c.clip()
      c.fillStyle = '#FFFFFF'
      for (let i = -10; i < 120; i += 22) {
        c.beginPath()
        c.moveTo(i, 0)
        c.lineTo(i + 11, 0)
        c.lineTo(i + 22, -14)
        c.lineTo(i + 11, -14)
        c.closePath()
        c.fill()
      }
      c.restore()
      c.restore()
    })
    if (hit > 0.05) burstFlicks(s, 56, -30, 10, 14, -PI * 0.45, -PI * 0.05, 3, 3, INK, 1, hit)
  }
})

add({
  id: 'pk-variety-vx-rec-sign',
  name: '录制中 吊牌',
  box: [160, 100],
  at: [0.8, 0.12],
  kw: '录制中 正在录制 录制 吊牌 牌子 拍摄中 直播中 综艺',
  note: '白底黑框的「录制中」小吊牌挂上来晃两下，左边小红点一闪一闪；放在画面角落表示正在录',
  params: [pText('text', '文字', '录制中'), pColor('accent', '红点色', '#F0283A'), pToggle('dot', '红点', true)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const str = s.str('text', '录制中')
    const size = 28
    const tw = Math.min(widthOf(s, str, size, DY, 700), 130)
    const dot = s.on('dot', true)
    const w = tw + (dot ? 50 : 32)
    const h = 48
    const swing = s.still ? -0.05 : -0.05 + Math.sin(t * 4) * 0.12 * Math.exp(-t * 1.6) + s.osc(3) * 0.01
    const k = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    c.save()
    c.translate(w / 2 - 8, -h / 2 - 14 - (1 - k) * 20)
    c.rotate(swing)
    c.translate(-(w / 2 - 8), h / 2 + 14)
    c.globalAlpha *= c01(k * 2)
    // 挂绳 + 图钉
    c.beginPath()
    c.moveTo(w / 2 - 22, -h / 2 + 2)
    c.lineTo(w / 2 - 8, -h / 2 - 14)
    c.lineTo(w / 2 + 4, -h / 2 + 4)
    stroke(c, INK, 1.8)
    K.circ(c, w / 2 - 8, -h / 2 - 14, 3.4)
    fill(c, INK)
    drop(s, 0.28, 8, 3)
    rrc(c, 0, 0, w, h, 6)
    fill(c, '#FFFFFF')
    noShadow(c)
    rrc(c, 0, 0, w, h, 6)
    ink(c, 3)
    rrc(c, 0, 0, w - 8, h - 8, 4)
    stroke(c, rgba(INK, 0.35), 1.2)
    const tx = dot ? 10 : 0
    if (dot) {
      const on = s.still || (s.rt % 1.2) < 0.7
      K.circ(c, -w / 2 + 18, 0, 6)
      fill(c, on ? s.col('accent', '#F0283A') : rgba(s.col('accent', '#F0283A'), 0.25))
    }
    text(s, str, tx, 1, { size, font: DY, weight: 700, fill: INK, maxW: 130, sp: 1 })
    c.restore()
  }
})

add({
  id: 'pk-variety-vx-director-chair',
  name: '导演椅',
  box: [120, 130],
  at: [0.2, 0.72],
  kw: '导演椅 导演 椅子 片场 拍摄 综艺 道具 director',
  note: '木框黑布的导演椅落下来轻轻一弹，椅背上印着 DIRECTOR（可改）',
  params: [pText('text', '椅背字', 'DIRECTOR'), pColor('accent', '木色', WOOD), pColor('accent2', '布色', '#1C2230')],
  draw: (s) => {
    const c = s.c
    const wood = s.col('accent', WOOD)
    const cloth = s.col('accent2', '#1C2230')
    const k = s.still ? 1 : ease.bounce(seg(s.t, 0, 0.6))
    c.translate(0, (1 - k) * -40)
    c.globalAlpha *= c01(s.still ? 1 : seg(s.t, 0, 0.15) * 3)
    const legs = (): void => {
      c.lineCap = 'round'
      for (const [a, b] of [[[-34, 10], [30, 56]], [[34, 10], [-30, 56]], [[-34, 10], [-34, 58]], [[34, 10], [34, 58]]] as Array<[Pt, Pt]>) {
        c.beginPath()
        c.moveTo(a[0], a[1])
        c.lineTo(b[0], b[1])
        stroke(c, INK, 7.4)
        stroke(c, wood, 4.6)
      }
    }
    legs()
    // 椅背立柱 + 扶手
    for (const x of [-38, 38]) {
      c.beginPath()
      c.moveTo(x, -52)
      c.lineTo(x, 12)
      stroke(c, INK, 7.4)
      stroke(c, wood, 4.6)
    }
    for (const d of [-1, 1]) {
      c.beginPath()
      c.moveTo(d * 38, -12)
      c.lineTo(d * 52, -12)
      c.lineTo(d * 52, 12)
      stroke(c, INK, 7.4)
      stroke(c, wood, 4.6)
    }
    // 椅背布
    rr(c, -40, -52, 80, 26, 3)
    fill(c, cloth)
    ink(c, 2.4)
    text(s, s.str('text', 'DIRECTOR'), 0, -38.5, { size: 13, font: POP, weight: 900, fill: '#FFFFFF', maxW: 70, sp: 0.5 })
    // 坐垫
    rr(c, -42, 4, 84, 10, 3)
    fill(c, cloth)
    ink(c, 2.4)
  }
})

add({
  id: 'pk-variety-vx-spotlight',
  name: '舞台聚光灯',
  box: [140, 130],
  at: [0.2, 0.3],
  kw: '聚光灯 灯光 舞台 打光 综艺 道具 主角 登场',
  note: '三脚架上的舞台灯，黄色灯头亮起来、射出一道暖光，光束一明一暗地闪；配主角登场 / 重点人物出场',
  params: [pColor('accent', '光色', '#FFD54A'), pToggle('beam', '光束', true)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const lit = s.still ? 1 : ease.out3(seg(t, 0.3, 0.6))
    const flick = s.still ? 1 : 0.85 + 0.15 * Math.sin(t * 9) * Math.sin(t * 3.1)
    const light = s.col('accent', '#FFD54A')
    const k = popIn(s, 0.4, 0, 2)
    around(c, 0, 0, k, 0, () => {
      // 光束（往右上）
      if (s.on('beam', true) && lit > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.globalAlpha *= 0.42 * lit * flick
        c.beginPath()
        c.moveTo(4, -40)
        c.lineTo(72, -78)
        c.lineTo(80, -20)
        c.lineTo(12, -24)
        c.closePath()
        fill(c, lg(c, 8, -32, 80, -50, rgba(light, 0.9), rgba(light, 0)))
        c.restore()
      }
      // 三脚架
      c.lineCap = 'round'
      for (const [x1, y1] of [[-26, 56], [26, 56], [0, 60]] as Pt[]) {
        c.beginPath()
        c.moveTo(-6, 8)
        c.lineTo(x1 - 6, y1)
        stroke(c, INK, 4)
      }
      c.beginPath()
      c.moveTo(-6, -10)
      c.lineTo(-6, 10)
      stroke(c, INK, 5)
      // U 形支架
      c.beginPath()
      c.moveTo(-30, -36)
      c.lineTo(-30, -12)
      c.lineTo(18, -12)
      c.lineTo(18, -36)
      stroke(c, INK, 4)
      // 灯筒
      c.save()
      c.translate(-6, -36)
      c.rotate(-0.4)
      drop(s, 0.3, 8, 3)
      rr(c, -26, -22, 40, 44, 8)
      fill(c, lg(c, 0, -22, 0, 22, '#4A5263', '#1C2230'))
      noShadow(c)
      ink(c, 2.6)
      K.ell(c, 16, 0, 9, 22)
      fill(c, '#1C2230')
      ink(c, 2.4)
      K.ell(c, 17, 0, 7, 17)
      fill(c, K.rg(c, 17, 0, 1, 16, '#FFFFFF', light, shade(light, -0.25)))
      if (lit > 0) {
        c.save()
        c.globalAlpha *= lit * flick
        glowLens(s, 17, 0, light)
        c.restore()
      }
      // 散热片
      for (let i = 0; i < 3; i += 1) {
        c.beginPath()
        c.moveTo(-18 + i * 9, -22)
        c.lineTo(-18 + i * 9, -28)
        stroke(c, INK, 2.4)
      }
      c.restore()
    })
  }
})

function glowLens(s: S, x: number, y: number, col: string): void {
  const c = s.c
  shadow(s, rgba(col, 0.9), 14)
  K.ell(c, x, y, 5, 13)
  fill(c, rgba('#FFFFFF', 0.7))
  noShadow(c)
}

add({
  id: 'pk-variety-vx-megaphone',
  name: '喇叭',
  box: [130, 110],
  at: [0.8, 0.5],
  kw: '喇叭 扩音器 大声 宣布 通知 喊话 综艺 道具 号外',
  note: '带白边的黑色扩音喇叭弹出来，一下一下「喊」：喇叭往前一顶，喇叭口冒出三道声波撇',
  params: [
    pColor('accent', '喇叭色', '#1C2230'),
    pRange('rimWidth', '外圈白边宽', 4.5, 0, 9, 0.5),
    { ...pColor('rim', '外圈白边色', '#FFFFFF'), when: [{ key: 'rimWidth', not: [0] }] }
  ],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const body = s.col('accent', '#1C2230')
    const rw = s.num('rimWidth', 4.5)
    const rim = s.col('rim', '#FFFFFF')
    const k = popIn(s, 0.4, 0, 2)
    const shout = s.still ? 1 : Math.max(0, Math.sin(((t - 0.4) / 1.1) * TAU)) * (t > 0.4 ? 1 : 0)
    around(c, 0, 0, k, -0.2, () => {
      c.save()
      c.translate(shout * 3, 0)
      // 整只喇叭的刀模白边（深色画面上也看得清）
      if (rw > 0) {
        cut(s, () => {
          c.beginPath()
          K.rrSub(c, -26, 8, 12, 26, 4)
          c.moveTo(-44, -10)
          c.lineTo(-10, -14)
          c.lineTo(34, -38)
          c.lineTo(34, 30)
          c.lineTo(-10, 10)
          c.lineTo(-44, 8)
          c.closePath()
          K.rrSub(c, -52, -12, 12, 22, 4)
          c.moveTo(43, -4)
          c.ellipse(34, -4, 9, 34, 0, 0, TAU)
        }, { w: rw, edge: rim, blur: 8, oy: 3 })
      }
      // 手柄
      rr(c, -26, 8, 12, 26, 4)
      fill(c, body)
      ink(c, 2.4)
      // 喇叭筒
      K.poly(c, [-44, -10, -10, -14, 34, -38, 34, 30, -10, 10, -44, 8])
      drop(s, 0.3, 8, 3)
      fill(c, lg(c, 0, -38, 0, 30, '#4A5263', body, '#0E1218'))
      noShadow(c)
      ink(c, 2.6)
      rr(c, -52, -12, 12, 22, 4)
      fill(c, body)
      ink(c, 2.4)
      // 喇叭口
      K.ell(c, 34, -4, 9, 34)
      fill(c, '#E8ECF2')
      ink(c, 2.6)
      K.ell(c, 35, -4, 5, 20)
      fill(c, '#AEB6C2')
      c.restore()
      const fu = s.still ? 1 : shout
      for (let i = 0; i < 3; i += 1) {
        const a = -0.55 + i * 0.55
        const x = 54 + Math.cos(a) * 4
        const y = -4 + Math.sin(a) * 26
        const u = c01(fu * 1.6 - i * 0.2)
        if (rw > 0) flick(c, x, y, 14 + fu * 4, a, 3 + rw * 1.3, rim, u)
        flick(c, x, y, 14 + fu * 4, a, 3, INK, u)
      }
    })
  }
})

add({
  id: 'pk-variety-vx-red-carpet',
  name: '红毯',
  box: [250, 140],
  at: [0.5, 0.8],
  kw: '红毯 走红毯 颁奖 典礼 金色围栏 明星 登场 综艺 场景',
  note: '红毯从后往前铺开，两边金色立柱弹出来、红绳一荡一荡；盛装登场 / 颁奖 / 走红毯时放在画面下方',
  params: [pColor('accent', '红毯色', CARPET), pColor('accent2', '立柱色', GOLD)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const red = s.col('accent', CARPET)
    const gold = s.col('accent2', GOLD)
    const ru = s.still ? 1 : ease.out3(seg(t, 0, 0.6))
    // 红毯（透视梯形，从远处往近处铺）
    const yFar = -18
    const yNear = 60
    const yEnd = K.lerp(yFar, yNear, ru)
    const wAt = (y: number): number => K.lerp(64, 118, (y - yFar) / (yNear - yFar))
    if (ru > 0) {
      c.beginPath()
      c.moveTo(-wAt(yFar) / 2, yFar)
      c.lineTo(wAt(yFar) / 2, yFar)
      c.lineTo(wAt(yEnd) / 2 + (yEnd - yFar) * 0.95, yEnd)
      c.lineTo(-wAt(yEnd) / 2 - (yEnd - yFar) * 0.95, yEnd)
      c.closePath()
      drop(s, 0.25, 8, 3)
      fill(c, lg(c, 0, yFar, 0, yNear, shade(red, -0.15), red, shade(red, 0.05)))
      noShadow(c)
      c.beginPath()
      c.moveTo(-wAt(yFar) / 2 + 4, yFar + 2)
      c.lineTo(-wAt(yEnd) / 2 - (yEnd - yFar) * 0.95 + 8, yEnd - 2)
      c.moveTo(wAt(yFar) / 2 - 4, yFar + 2)
      c.lineTo(wAt(yEnd) / 2 + (yEnd - yFar) * 0.95 - 8, yEnd - 2)
      stroke(c, rgba(shade(red, -0.35), 0.5), 1.4)
    }
    // 立柱 + 红绳
    const post = (x: number, y: number, h: number, k: number): void => {
      if (k <= 0) return
      c.save()
      K.scaleAt(c, x, y, Math.max(0.001, K.popScale(k, 0, 2)))
      rr(c, x - 2.6, y - h, 5.2, h, 2)
      fill(c, lg(c, x - 3, 0, x + 3, 0, shade(gold, -0.25), shade(gold, 0.4), shade(gold, -0.2)))
      stroke(c, shade(gold, -0.45), 1.2)
      K.ell(c, x, y, 10, 3.4)
      fill(c, shade(gold, -0.1))
      stroke(c, shade(gold, -0.45), 1.2)
      K.circ(c, x, y - h - 3, 4.4)
      fill(c, shade(gold, 0.2))
      stroke(c, shade(gold, -0.45), 1.2)
      c.restore()
    }
    const rope = (x0: number, y0: number, x1: number, y1: number, k: number): void => {
      if (k <= 0) return
      const sag = 12 + (s.still ? 0 : Math.sin(t * 2.4) * 2)
      c.beginPath()
      c.moveTo(x0, y0)
      c.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + sag, K.lerp(x0, x1, k), K.lerp(y0, y1, k))
      stroke(c, '#7A0F17', 4.6)
      stroke(c, '#C42430', 3)
    }
    const pk = (d: number): number => (s.still ? 1 : seg(t, 0.4 + d, 0.7 + d))
    for (const side of [-1, 1]) {
      const xs = [side * 56, side * 104]
      const ys = [-4, 52]
      const hs = [40, 52]
      post(xs[0], ys[0], hs[0], pk(0))
      post(xs[1], ys[1], hs[1], pk(0.12))
      rope(xs[0], ys[0] - hs[0] + 2, xs[1], ys[1] - hs[1] + 2, pk(0.3))
    }
  }
})
