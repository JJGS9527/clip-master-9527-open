/**
 * 讲解板整片效果的版式：各版式下卡片、人物、字幕、栏目标签放在哪（竖屏照 1080×1920 的设计稿，横屏另排），
 * 人物小窗（干货风左下圆角方窗 / 白板风右下相框）和字幕（重点词换色）。
 */
import { fillRR, hostInto, lerpBox, type Box } from './fxCleanKit'
import { eInOut, lerp, setFace, STUDIO_INK, type C, type Studio, type White } from './fxBoardTheme'
import { binderClip, inkPath, tape } from './fxBoardHand'
import { boardMark } from './fxBoardKit'
import { drawSegs, segsOf, textWidth, type TStyle } from './fxBoardText'

export type Geo = {
  W: number
  H: number
  /** 设计像素 → 画布像素 */
  s: number
  land: boolean
  /** A：叠在人物上（卡片区）、身份条、提示条 */
  aBox: Box
  nameBox: Box
  warnBox: Box
  /** B：干货风上卡下人的卡片区、底色高度、人物下移 */
  bCard: Box
  panel: Box
  shift: [number, number]
  /** C：全屏讲解的卡片区和左下圆窗 */
  cBox: Box
  cCircle: Box
  /** 白板风：整页（卡片按 1080×1190 画进来）、右下竖版人物相框、顶部横幅 */
  page: Box
  wCircle: Box
  wTop: Box
  /** 字幕中线（画布 y）和横向范围 */
  sub: Record<'A' | 'B' | 'C' | 'W', { y: number; x: number; w: number }>
  tag: { x: number; y: number }
}
export function geoOf(W: number, H: number): Geo {
  const land = W > H
  if (!land) {
    const s = W / 1080
    const b = (x: number, y: number, w: number, h: number): Box => ({ x: x * s, y: y * s, w: w * s, h: h * s })
    // 竖屏比 9:16 更扁 / 更长时，下半部分（人物、字幕）跟着画布底边走
    const dy = H - 1920 * s
    return {
      W,
      H,
      s,
      land,
      aBox: b(72, 230, 936, 410),
      nameBox: { ...b(72, 1080, 640, 150), y: (1080 + 0) * s + dy * 0.6 },
      warnBox: { ...b(72, 1170, 936, 76), y: 1170 * s + dy * 0.6 },
      bCard: b(84, 250, 912, 650),
      panel: b(0, 0, 1080, 960),
      shift: [0, 230 * s],
      cBox: b(72, 230, 888, 1010),
      cCircle: { ...b(72, 1290, 240, 240), y: 1290 * s + dy * 0.6 },
      page: b(0, 0, 1080, 1190),
      wCircle: { ...b(650, 1290, 300, 370), y: 1290 * s + dy * 0.6 },
      wTop: b(72, 230, 936, 400),
      sub: {
        A: { y: 1325 * s + dy * 0.6, x: 40 * s, w: 1000 * s },
        B: { y: 1478 * s + dy * 0.6, x: 40 * s, w: 1000 * s },
        C: { y: 1330 * s + dy * 0.6, x: 340 * s, w: 680 * s },
        W: { y: 1245 * s + dy * 0.4, x: 40 * s, w: 1000 * s }
      },
      tag: { x: 72 * s, y: 232 * s }
    }
  }
  // 横屏：卡片在左边，人物往右让 / 缩进右下
  const s = H / 1080
  const u = H
  return {
    W,
    H,
    s,
    land,
    aBox: { x: W * 0.05, y: u * 0.1, w: W * 0.5, h: u * 0.36 },
    nameBox: { x: W * 0.05, y: u * 0.66, w: W * 0.34, h: u * 0.14 },
    warnBox: { x: W * 0.05, y: u * 0.72, w: W * 0.5, h: u * 0.07 },
    bCard: { x: W * 0.045, y: u * 0.13, w: W * 0.5, h: u * 0.74 },
    panel: { x: 0, y: 0, w: W * 0.6, h: u },
    shift: [W * 0.22, 0],
    cBox: { x: W * 0.06, y: u * 0.07, w: W * 0.62, h: u * 0.86 },
    cCircle: { x: W - u * 0.32, y: u * 0.62, w: u * 0.28, h: u * 0.28 },
    page: { x: W * 0.04, y: u * 0.03, w: W * 0.66, h: u * 0.94 },
    wCircle: { x: W - u * 0.34, y: u * 0.5, w: u * 0.28, h: u * 0.42 },
    wTop: { x: W * 0.05, y: u * 0.08, w: W * 0.5, h: u * 0.34 },
    sub: {
      A: { y: u * 0.9, x: W * 0.06, w: W * 0.88 },
      B: { y: u * 0.9, x: W * 0.6, w: W * 0.38 },
      C: { y: u * 0.95, x: W * 0.06, w: W * 0.6 },
      W: { y: u * 0.95, x: W * 0.06, w: W * 0.6 }
    },
    tag: { x: W * 0.045, y: u * 0.075 }
  }
}

/**
 * 人物小窗：k 0 = 整屏、1 = 缩进小窗。frame：squircle 圆角方窗（干货风）/ round 圆窗 /
 * 白板风竖版圆角相框 tape（左上右下两条斜胶带）、clip（顶边长尾夹）、photo（厚白边 + 底部白条）、drawn（手绘双线框 + 小星）、plain（墨色细线）。
 */
const WHITE_FRAMES = new Set(['tape', 'clip', 'photo', 'drawn', 'plain'])
export function presenterWindow(c: C, host: CanvasImageSource, W: number, H: number, face: Box, to: Box, k: number, frame: string, ink: string, ring: string, zoom = 1): void {
  const q = eInOut(k)
  const b = lerpBox({ x: 0, y: 0, w: W, h: H }, to, q)
  const white = WHITE_FRAMES.has(frame)
  const squircle = frame === 'squircle'
  const r = white ? lerp(0, to.w * 0.06, q) : squircle ? lerp(0, to.w * 0.22, q) : lerp(0, to.w / 2, q)
  // 相框白边：photo 厚边、底部多留 18% 的白条；plain 不垫白边
  const pad = frame === 'photo' ? to.w * 0.06 : to.w * 0.03
  const foot = frame === 'photo' ? to.h * 0.18 : 0
  c.save()
  if (q > 0.6) {
    const a = (q - 0.6) / 0.4
    c.globalAlpha *= a
    c.shadowColor = 'rgba(30,25,20,0.35)'
    c.shadowBlur = to.w * 0.08
    c.shadowOffsetY = to.w * 0.03
    if (squircle) fillRR(c, b, r, ring)
    else if (white) {
      if (frame !== 'plain') fillRR(c, { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 + foot }, r + pad * 0.5, '#FFFFFF')
    } else {
      c.beginPath()
      c.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 + to.w * 0.035, 0, Math.PI * 2)
      c.fillStyle = '#FFFFFF'
      c.fill()
    }
    c.restore()
    c.save()
  }
  hostInto(c, host, W, H, face, b, { r, faceFrac: 0.5, zoom })
  c.restore()
  if (q <= 0.9) return
  const a = (q - 0.9) / 0.1
  c.save()
  c.globalAlpha *= a
  const cx = b.x + b.w / 2,
    cy = b.y + b.h / 2
  if (squircle) {
    // 外圈 6px（设计稿 240 宽的窗）强调色描边 + 右下角 30px 小方块
    const lw = to.w * 0.025
    c.beginPath()
    c.roundRect(b.x - lw / 2, b.y - lw / 2, b.w + lw, b.h + lw, r + lw / 2)
    c.strokeStyle = ring
    c.lineWidth = lw
    c.stroke()
    const sq = to.w * 0.125
    c.fillStyle = ring
    c.fillRect(b.x + b.w - sq * 0.55, b.y + b.h - sq * 0.55, sq, sq)
  } else if (frame === 'round') {
    c.beginPath()
    c.arc(cx, cy, b.w / 2 + to.w * 0.02, 0, Math.PI * 2)
    c.strokeStyle = ring
    c.lineWidth = Math.max(1.5, to.w * 0.012)
    c.stroke()
  } else if (frame === 'tape') {
    const len = b.w * 0.42
    tape(c, b.x + b.w * 0.04, b.y + b.h * 0.03, len, -0.75, 'rgba(214,226,240,0.88)')
    tape(c, b.x + b.w * 0.96, b.y + b.h * 0.97, len, -0.75, 'rgba(214,226,240,0.88)')
  } else if (frame === 'clip') binderClip(c, cx, b.y - pad * 0.3, b.w * 0.34)
  else if (frame === 'drawn') {
    // 一圈双线手绘矩形 + 右上角一颗小星
    const lw = Math.max(1.5, to.w * 0.012)
    const o1 = to.w * 0.05,
      o2 = to.w * 0.085
    const box = (o: number, j: number): Array<[number, number]> => [
      [b.x - o - j, b.y - o + j],
      [b.x + b.w + o, b.y - o - j],
      [b.x + b.w + o - j, b.y + b.h + o],
      [b.x - o + j, b.y + b.h + o + j],
      [b.x - o, b.y - o - to.w * 0.03]
    ]
    inkPath(c, box(o1, to.w * 0.01), 1, ring, lw * 1.4)
    inkPath(c, box(o2, -to.w * 0.012), 1, ring, lw)
    boardMark(c, 'star', b.x + b.w + o2, b.y - o2, b.w * 0.2, 1, ring)
  } else if (frame === 'plain') {
    c.beginPath()
    c.roundRect(b.x - to.w * 0.02, b.y - to.w * 0.02, b.w + to.w * 0.04, b.h + to.w * 0.04, r + to.w * 0.02)
    c.strokeStyle = ink
    c.lineWidth = Math.max(1, to.w * 0.007)
    c.stroke()
  }
  c.restore()
}

/** 没标 ** 时自动挑数字（带单位）当重点 */
export function autoHot(raw: string): string {
  if (raw.includes('**')) return raw
  return raw.replace(/[0-9０-９][0-9０-９.,，%]*\s*(?:%|倍|年|个月|月|天|分钟|小时|秒|万|亿|元|块|个|步|点|岁|次|条|分)?/, (m) => `**${m}**`)
}
/** 字幕：干货风 shadow / bar / outline / lowkey（重点词强调色，银灰反白）；白板风深色字 + 白描边（纸上）或白字投影（人物上） */
export function paintSubtitle(
  c: C,
  raw: string,
  g: Geo,
  zone: 'A' | 'B' | 'C' | 'W',
  family: 'studio' | 'board',
  th: { studio: Studio; white: White },
  onPaper: boolean
): void {
  const text = autoHot(raw.trim())
  if (!text) return
  const z = g.sub[zone]
  const st0 = th.studio
  const look = family === 'board' ? (onPaper ? 'paper' : 'shadow') : st0.sub
  const size = (look === 'lowkey' ? 54 : family === 'board' ? 52 : 62) * g.s * (g.land ? 0.9 : 1)
  const hot = family === 'board' ? th.white.red : st0.accent
  const color = look === 'paper' ? th.white.ink : '#FFFFFF'
  const st: TStyle = { family: 'sans', size, weight: look === 'lowkey' ? 600 : 800, color, hot }
  let sz = size
  while (sz > size * 0.6 && textWidth(c, text, { ...st, size: sz }) > z.w) sz *= 0.94
  const s2 = { ...st, size: sz }
  const tw = textWidth(c, text, s2)
  const cx = z.x + z.w / 2
  c.save()
  if (look === 'bar') fillRR(c, { x: cx - tw / 2 - sz * 0.45, y: z.y - sz * 0.72, w: tw + sz * 0.9, h: sz * 1.44 }, sz * 0.22, 'rgba(18,22,28,0.62)')
  if (look === 'outline' || look === 'paper') {
    setFace(c, 'sans', sz, st.weight)
    c.lineJoin = 'round'
    c.lineWidth = sz * (look === 'paper' ? 0.2 : 0.12)
    c.strokeStyle = look === 'paper' ? 'rgba(255,255,255,0.95)' : 'rgba(12,14,18,0.92)'
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    let x = cx - tw / 2
    for (const seg of segsOf(text)) {
      c.strokeText(seg.s, x, z.y)
      x += textWidth(c, seg.s, s2)
    }
  }
  if (look === 'shadow' || look === 'lowkey') {
    c.shadowColor = 'rgba(0,0,0,0.6)'
    c.shadowBlur = sz * (look === 'lowkey' ? 0.14 : 0.22)
    c.shadowOffsetY = sz * 0.04
  }
  const mono = family === 'studio' && st0.mono
  drawSegs(c, segsOf(text), cx, z.y, s2, 'center', mono ? { fx: 'chip', p: 1, band: st0.accent, blockInk: STUDIO_INK } : {})
  c.restore()
}
/** 栏目标签（左上）：bar 方点 + 字 / chip 强调色描边胶囊 / line 字上方一条强调色线 */
export function paintTag(c: C, th: Studio, g: Geo, onBase: boolean, alpha = 1): void {
  if (th.tag === 'none' || !th.column || alpha <= 0) return
  const s = g.s
  const size = 30 * s
  const light = onBase && !th.dark
  c.save()
  c.globalAlpha *= alpha
  setFace(c, 'sans', size, 700)
  c.textBaseline = 'middle'
  c.textAlign = 'left'
  const { x, y } = g.tag
  const w = c.measureText(th.column).width
  const ink = light ? th.baseText : 'rgba(255,255,255,0.94)'
  if (!light && !onBase) {
    c.shadowColor = 'rgba(0,0,0,0.45)'
    c.shadowBlur = 10 * s
  }
  if (th.tag === 'chip') {
    c.fillStyle = ink
    c.fillText(th.column, x + size * 0.7, y)
    c.shadowColor = 'transparent'
    c.beginPath()
    c.roundRect(x, y - size * 0.75, w + size * 1.4, size * 1.5, size * 0.75)
    c.strokeStyle = th.accent
    c.lineWidth = 2 * s
    c.stroke()
  } else {
    const tx = th.tag === 'bar' ? x + 26 * s : x
    c.fillStyle = ink
    c.fillText(th.column, tx, y + (th.tag === 'line' ? 6 * s : 0))
    c.shadowColor = 'transparent'
    c.fillStyle = th.accent
    if (th.tag === 'bar') c.fillRect(x, y - 7 * s, 14 * s, 14 * s)
    else c.fillRect(x, y - size * 0.62, w, 4 * s)
  }
  c.restore()
}
