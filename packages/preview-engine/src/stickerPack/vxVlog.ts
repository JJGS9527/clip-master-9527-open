/**
 * vlog 贴纸第二批（「排版参考1/排版-开发2/Vlog综艺贴纸素材拼贴海报.png」里的 vlog 组）：
 * 片头标题 / 录制 UI / 出镜互动气泡 / 旅行标签 / 生活小图标 / 拍立得框 / 装饰小件 / 文字排版 / 片尾。
 *
 * 画风照参考：干净扁平 + 手绘感——马克笔笔刷底（毛边、斜放、干笔丝）、马克笔手写中文、花体英文、
 * 细黑线描图标 + 彩色淡填充、小撇小星点缀。透明底叠在视频上，黑字黑线外面都带一圈淡白晕，深色画面上也读得清。
 * 坐标与时间约定见 kit.ts。
 */
import type { StickerAssetDef } from '../stickers'
import * as K from './kit'
import { F, PI, TAU, c01, chars, ease, fill, lerp, lg, noShadow, pColor, pRange, pSelect, pText, pToggle, pack, rgba, rr, rrc, seg, shade, stroke, text, type C, type PackSpec, type Pt, type S, type TextOpt } from './kit'
import { arrowHead, at, dab, heartPts, icn, pen, popIn, qpts, reveal, starPts, wash, washi, widthOf } from './vxKit'

export const VX_VLOG_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  VX_VLOG_STICKERS.push(pack({ ...spec, cat: 'vlog' }))
}

// ── 字体（随包字体在前，后面是系统兜底） ─────────────────────────────
const MARK = `"LXGW Marker Gothic","Long Cang",${F.kai}`
const DY = `"Douyin Sans",${F.hei}`
const NOTO = `"Noto Sans SC",${F.hei}`
const SCRIPT = `"Mr Dafoe",${F.script}`
const POP = `"KB Poppins",${F.black}`

// ── 参考图取色 ──────────────────────────────────────────────────────
const INK = '#0E1016'
const HALO = 'rgba(255,255,255,0.86)'
const YEL = '#FEDF54'
const SKY = '#ACD7F9'
const SUN = '#F4D03B'
const RED = '#FC1012'

// ── 本地画法 ────────────────────────────────────────────────────────

/** 手写字的白晕描边（细一点，浅底上几乎看不见，深底上托住黑字） */
function halo(size: number, k = 0.16): Array<[string, number]> {
  return [[HALO, size * k]]
}

/**
 * 逐字写出：每个字按顺序淡入 + 轻弹，带固定的一点歪斜和基线起伏（手写感，静态也保留）。
 * t0 第一个字开始的秒数，per 字间隔。
 */
function handChars(s: S, str: string, x: number, y: number, o: TextOpt, t0 = 0.2, per = 0.11, seed = 1, tilt = 0.09): number {
  return chars(s, str, x, y, o, (i) => {
    const u = s.still ? 1 : seg(s.t, t0 + i * per, t0 + i * per + 0.26)
    if (u <= 0) return null
    const e = ease.back(u, 2.2)
    return {
      a: c01(u * 2.4),
      sc: 0.5 + 0.5 * e,
      y: (K.rnd(i, seed) - 0.5) * o.size * 0.12 + (1 - ease.out3(u)) * 5,
      r: (K.rnd(i, seed + 7) - 0.5) * tilt
    }
  })
}

/** 沿折线的变宽色带（w0 → w1），只建前 u 段的路径 */
function ribbon(c: C, pts: Pt[], w0: number, w1: number, u = 1, n = 22): void {
  const top: Pt[] = []
  const bot: Pt[] = []
  for (let i = 0; i <= n; i += 1) {
    const f = (i / n) * c01(u)
    const p = K.along(pts, f)
    const w = lerp(w0, w1, f) / 2
    const nx = -Math.sin(p.a)
    const ny = Math.cos(p.a)
    top.push([p.x + nx * w, p.y + ny * w])
    bot.push([p.x - nx * w, p.y - ny * w])
  }
  c.beginPath()
  c.moveTo(top[0][0], top[0][1])
  for (const p of top) c.lineTo(p[0], p[1])
  for (let i = bot.length - 1; i >= 0; i -= 1) c.lineTo(bot[i][0], bot[i][1])
  c.closePath()
}

/** 马克笔一扫（起笔粗、收笔细，带两三道干笔丝） */
function swoosh(s: S, pts: Pt[], w0: number, w1: number, col: string, u = 1, alpha = 0.92): void {
  if (u <= 0) return
  const c = s.c
  ribbon(c, pts, w0, w1, u)
  fill(c, rgba(col, alpha))
  const off = (d: number): Pt[] => pts.map((p, i) => [p[0] + K.rnd(i, 4) * 2, p[1] + d] as Pt)
  ribbon(c, off(-w0 * 0.55), w0 * 0.22, 0.4, u * 0.92)
  fill(c, rgba(col, alpha * 0.55))
  ribbon(c, off(w0 * 0.5), w0 * 0.18, 0.4, u * 0.8)
  fill(c, rgba(col, alpha * 0.45))
  ribbon(c, off(-w0 * 0.08), w0 * 0.12, 0.3, u * 0.7)
  fill(c, rgba('#FFFFFF', 0.28))
}

/**
 * 马克笔笔刷底（中心定位、斜放 ang）：上下边毛糙，两头是参差的笔毛，中间几道干笔丝，
 * 透明度左浓右淡。u < 1 时从左往右刷出来。soft = 水彩感（外面再晕一圈淡色）。
 */
function brushBlock(s: S, x: number, y: number, w: number, h: number, ang: number, col: string, u = 1, seed = 1, alpha = 0.95, soft = false): void {
  if (u <= 0) return
  const c = s.c
  c.save()
  c.translate(x, y)
  c.rotate(ang)
  if (u < 1) {
    c.beginPath()
    c.rect(-w / 2 - h, -h * 1.5, (w + h * 2) * u, h * 3)
    c.clip()
  }
  const body = (grow: number, sd: number): void => {
    const hw = w / 2 + grow
    const hh = h / 2 + grow
    const n = Math.max(8, Math.round(w / 14))
    const m = 7
    c.beginPath()
    for (let i = 0; i <= n; i += 1) {
      const px = -hw + (2 * hw * i) / n
      const py = -hh + (K.rnd(i, sd) - 0.5) * h * 0.1 + Math.sin((i / n) * PI) * -h * 0.03
      if (i === 0) c.moveTo(px, py)
      else c.lineTo(px, py)
    }
    for (let j = 1; j < m; j += 1) {
      const py = -hh + (2 * hh * j) / m
      c.lineTo(hw + (j % 2 ? K.rnd(j, sd + 2) * h * 0.32 : -K.rnd(j, sd + 3) * h * 0.12), py)
    }
    for (let i = n; i >= 0; i -= 1) {
      const px = -hw + (2 * hw * i) / n
      c.lineTo(px, hh + (K.rnd(i, sd + 1) - 0.5) * h * 0.1)
    }
    for (let j = m - 1; j >= 1; j -= 1) {
      const py = -hh + (2 * hh * j) / m
      c.lineTo(-hw - (j % 2 ? K.rnd(j, sd + 4) * h * 0.28 : -K.rnd(j, sd + 5) * h * 0.1), py)
    }
    c.closePath()
  }
  if (soft) {
    body(h * 0.08, seed + 11)
    fill(c, rgba(col, alpha * 0.38))
  }
  body(0, seed)
  fill(c, lg(c, -w / 2, 0, w / 2, 0, rgba(col, alpha * 0.86), [0.35, rgba(col, alpha)], rgba(col, alpha * 0.8)))
  // 干笔丝：浅色细缝 + 深一点的笔痕
  for (let k = 0; k < 6; k += 1) {
    const yy = -h / 2 + h * (0.12 + 0.76 * K.rnd(k, seed + 5))
    const x0 = -w / 2 + w * 0.25 * K.rnd(k, seed + 6)
    const len = w * (0.3 + 0.55 * K.rnd(k, seed + 7))
    rr(c, x0, yy, len, Math.max(0.8, h * 0.035), h * 0.02)
    fill(c, k % 2 ? 'rgba(255,255,255,0.32)' : rgba(shade(col, -0.12), 0.35))
  }
  // 两头飞出去的笔毛
  c.lineCap = 'round'
  for (let k = 0; k < 4; k += 1) {
    const yy = -h / 2 + h * (0.15 + 0.7 * K.rnd(k, seed + 8))
    const side = k % 2 ? 1 : -1
    const x0 = side * w * 0.42
    const x1 = side * (w / 2 + h * (0.25 + 0.4 * K.rnd(k, seed + 9)))
    c.beginPath()
    c.moveTo(x0, yy)
    c.lineTo(x1, yy + (K.rnd(k, seed + 10) - 0.5) * h * 0.1)
    stroke(c, rgba(col, alpha * 0.7), Math.max(0.8, h * 0.05))
  }
  c.restore()
}

/** 小撇：从 (x, y) 往 ang 方向放射的几根短线（参考里气泡角、笑脸上的那种） */
function ticks(s: S, x: number, y: number, ang: number, len: number, col = INK, u = 1, n = 3, spread = 1.0, w = 2.6): void {
  if (u <= 0) return
  const c = s.c
  for (let i = 0; i < n; i += 1) {
    const a = ang + (n > 1 ? (i / (n - 1) - 0.5) * spread : 0)
    const l = len * (i === Math.floor(n / 2) ? 1 : 0.78)
    const r0 = len * 0.35
    const r1 = r0 + l * c01(u)
    c.beginPath()
    c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0)
    c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1)
    stroke(c, HALO, w + 2.4)
    stroke(c, col, w)
  }
}

/** 先描白晕再描黑线（线稿图标统一用） */
function inkLine(c: C, col: string, w: number): void {
  stroke(c, HALO, w + 2.6)
  stroke(c, col, w)
}

/** 笑脸线稿（圆 + 两点眼 + 弧形嘴），blink 0..1 眨眼 */
function smiley(s: S, x: number, y: number, r: number, col = INK, w = 2.6, blink = 0): void {
  const c = s.c
  K.circ(c, x, y, r)
  inkLine(c, col, w)
  for (const d of [-1, 1]) {
    const ex = x + d * r * 0.36
    const ey = y - r * 0.22
    // 眼睛和嘴也带白晕，深色画面上才看得见
    if (blink > 0.5) {
      c.beginPath()
      c.moveTo(ex - r * 0.1, ey)
      c.lineTo(ex + r * 0.1, ey)
      inkLine(c, col, w * 0.9)
    } else {
      K.ell(c, ex, ey, r * 0.075, r * 0.11)
      stroke(c, HALO, 2.6)
      fill(c, col)
    }
  }
  c.beginPath()
  c.arc(x, y + r * 0.02, r * 0.5, 0.18 * PI, 0.82 * PI)
  inkLine(c, col, w)
}

/** 手绘描边心（线稿） */
function heartLine(s: S, x: number, y: number, r: number, col = INK, w = 2.6, fillCol = ''): void {
  const c = s.c
  K.heart(c, x, y, r)
  if (fillCol) fill(c, fillCol)
  inkLine(c, col, w)
}

/** 太阳涂鸦：圆环 + 中间小心 + 一圈长短不一的光线 */
function sunDoodle(s: S, x: number, y: number, r: number, col: string, u = 1, spin = 0): void {
  if (u <= 0) return
  const c = s.c
  c.save()
  c.translate(x, y)
  K.scaleAt(c, 0, 0, Math.max(0.001, K.popScale(u, 0, 2)))
  for (let i = 0; i < 8; i += 1) {
    const a = spin + (i / 8) * TAU - PI / 2
    const r0 = r * (1.45 + K.rnd(i, 3) * 0.1)
    const r1 = r0 + r * (i % 2 ? 0.55 : 0.85)
    c.beginPath()
    c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
    c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1)
    stroke(c, col, r * 0.26)
  }
  K.circ(c, 0, 0, r)
  stroke(c, col, r * 0.28)
  K.heart(c, 0, r * 0.05, r * 0.36)
  fill(c, col)
  c.restore()
}

// ═══ 01 VLOG 片头 / 标题 ═══════════════════════════════════════════

add({
  id: 'pk-vlog-vx-title-vlog',
  name: 'VLOG 斜体标题',
  box: [264, 130],
  at: [0.5, 0.14],
  kw: '片头 标题 vlog 开场 粗体 斜体 黄色笔刷 太阳 日常 记录',
  note: '粗斜体「VLOG」四个字母依次落下，黄色马克笔从下面一扫而过，右上角的小太阳弹出来、光线慢慢转；片头标题用',
  params: [pText('text', '标题', 'VLOG'), pColor('ink', '字色', INK), pColor('accent', '笔刷色', YEL), pColor('sun', '太阳色', SUN)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const inkCol = s.col('ink', INK)
    swoosh(s, [[-118, 44], [-60, 30], [0, 18], [52, 9]], 13, 3, s.col('accent', YEL), s.still ? 1 : ease.io2(seg(t, 0.55, 0.95)))
    c.save()
    c.translate(-26, -6)
    c.transform(1, 0, -0.2, 1, 0, 0)
    chars(s, s.str('text', 'VLOG'), 0, 0, { size: 54, font: POP, weight: 900, fill: inkCol, st: halo(54, 0.12), sp: 1, maxW: 180 }, (i) => {
      const u = s.still ? 1 : seg(t, 0.05 + i * 0.09, 0.35 + i * 0.09)
      if (u <= 0) return null
      return { a: c01(u * 3), y: -(1 - ease.back(u, 2.4)) * 26 + s.osc(2.4, i * 0.18) * 1.6, sc: 1 }
    })
    c.restore()
    sunDoodle(s, 94, -30, 13, s.col('sun', SUN), s.still ? 1 : seg(t, 0.75, 1.15), s.still ? 0 : t * 0.4)
  }
})

add({
  id: 'pk-vlog-vx-record-life',
  name: '记录生活手写',
  box: [220, 90],
  at: [0.5, 0.2],
  kw: '片头 标题 记录生活 手写 马克笔 日常 生活记录 vlog',
  note: '马克笔手写「记录生活」略往上斜，一个字一个字写出来，左下角的小撇跟着弹一下；片头副标题或段落开头用',
  params: [pText('text', '文字', '记录生活'), pColor('ink', '字色', INK)],
  draw: (s) => {
    const c = s.c
    const inkCol = s.col('ink', INK)
    c.save()
    c.rotate(K.rad(-7))
    handChars(s, s.str('text', '记录生活'), 8, 0, { size: 46, font: MARK, weight: 400, fill: inkCol, st: halo(46), sp: 3, maxW: 180 }, 0.1, 0.13, 3)
    c.restore()
    const tu = s.still ? 1 : ease.out3(seg(s.t, 0.65, 0.95))
    ticks(s, -86, 22, PI * 0.82, 14, inkCol, tu, 2, 0.9, 2.6)
  }
})

add({
  id: 'pk-vlog-vx-daily-vlog',
  name: 'Daily Vlog 花体',
  box: [250, 110],
  at: [0.5, 0.15],
  kw: '片头 标题 daily vlog 花体 手写 英文 日常 下划线 蓝色笔刷',
  note: '花体手写「Daily Vlog」从左往右写出来，蓝色马克笔在下面划一道下划线；片头标题、日常记录开场',
  params: [pText('text', '文字', 'Daily Vlog'), pColor('ink', '字色', INK), pColor('accent', '下划线色', SKY)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    swoosh(s, [[-92, 34], [-30, 24], [30, 14], [96, 4]], 9, 4, s.col('accent', SKY), s.still ? 1 : ease.io2(seg(t, 0.95, 1.35)), 0.95)
    const wu = s.still ? 1 : ease.io2(seg(t, 0.05, 1.0))
    if (wu <= 0) return
    c.save()
    c.beginPath()
    c.rect(-130, -70, 260 * wu, 130)
    c.clip()
    c.rotate(K.rad(-5))
    text(s, s.str('text', 'Daily Vlog'), 0, -4, { size: 54, font: SCRIPT, weight: 400, fill: s.col('ink', INK), st: halo(54, 0.08), maxW: 200 })
    c.restore()
  }
})

add({
  id: 'pk-vlog-vx-camera-line',
  name: '相机线稿',
  box: [130, 110],
  at: [0.8, 0.2],
  kw: '片头 相机 线稿 图标 拍照 摄影 记录 照相机 简笔画',
  note: '黑色细线描的小相机，隔一会儿「咔嚓」一下：机身轻轻一缩、闪光灯处冒出小撇；放在标题旁或画面角落',
  params: [pColor('ink', '线色', INK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const e = s.still ? 1 : K.popScale(seg(s.t, 0, 0.4), 0, 2)
    const ph = s.ph(2.2, 0.3)
    const click = s.still ? 0 : seg(ph, 0.55, 0.62) * (1 - seg(ph, 0.62, 0.8))
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e * (1 - click * 0.06)))
    c.beginPath()
    c.moveTo(-48, -22)
    c.lineTo(-22, -22)
    c.lineTo(-16, -34)
    c.lineTo(14, -34)
    c.lineTo(20, -22)
    c.lineTo(42, -22)
    c.quadraticCurveTo(52, -22, 52, -12)
    c.lineTo(52, 30)
    c.quadraticCurveTo(52, 40, 42, 40)
    c.lineTo(-44, 40)
    c.quadraticCurveTo(-54, 40, -54, 30)
    c.lineTo(-54, -12)
    c.quadraticCurveTo(-54, -22, -48, -22)
    c.closePath()
    inkLine(c, col, 4)
    K.circ(c, -1, 9, 21)
    inkLine(c, col, 4)
    K.circ(c, -1, 9, 10)
    inkLine(c, col, 3.6)
    K.circ(c, 38, -10, 3.2)
    fill(c, col)
    c.restore()
    if (click > 0.05) ticks(s, 44, -30, -PI * 0.3, 16, col, click * 1.4, 3, 1.1, 2.6)
  }
})

add({
  id: 'pk-vlog-vx-my-daily',
  name: '我的日常笔刷',
  box: [260, 110],
  at: [0.5, 0.75],
  kw: '片头 标题 我的日常 黄色笔刷 马克笔 底色 笑脸 日常 生活',
  note: '黄色马克笔斜着刷出一块底，「我的日常」粗字一个个弹上去，右边小笑脸点头、眨眼；片头标题、章节名',
  params: [pText('text', '文字', '我的日常'), pColor('accent', '笔刷色', '#F6E16F'), pColor('ink', '字色', INK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const inkCol = s.col('ink', INK)
    brushBlock(s, -22, 4, 190, 60, K.rad(-8), s.col('accent', '#F6E16F'), s.still ? 1 : ease.io2(seg(t, 0, 0.5)), 3)
    c.save()
    c.translate(-22, 6)
    c.rotate(K.rad(-8))
    handChars(s, s.str('text', '我的日常'), 0, 0, { size: 40, font: DY, weight: 700, fill: inkCol, sp: 2, maxW: 170 }, 0.35, 0.1, 5, 0.06)
    c.restore()
    const fu = s.still ? 1 : seg(t, 0.85, 1.2)
    if (fu > 0) {
      c.save()
      c.translate(102, -22)
      c.rotate(s.osc(1.8) * 0.12)
      K.scaleAt(c, 0, 0, Math.max(0.001, K.popScale(fu, 0, 2)))
      const blink = !s.still && s.ph(3.1) > 0.94 ? 1 : 0
      smiley(s, 0, 0, 17, inkCol, 2.6, blink)
      ticks(s, 2, -18, -PI / 2, 8, inkCol, 1, 2, 0.9, 2.2)
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-vx-life',
  name: 'Life 花体爱心',
  box: [200, 100],
  at: [0.7, 0.8],
  kw: '片头 标题 life 生活 花体 英文 手写 爱心 心',
  note: '花体「Life-」从左往右写出，后面的线稿小爱心跳一跳；日常片头、片尾签名、配图点缀',
  params: [pText('text', '文字', 'Life-'), pColor('ink', '字色', INK)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const inkCol = s.col('ink', INK)
    const wu = s.still ? 1 : ease.io2(seg(t, 0.05, 0.85))
    if (wu > 0) {
      c.save()
      c.beginPath()
      c.rect(-110, -60, 150 * wu + 10, 120)
      c.clip()
      c.rotate(K.rad(-6))
      text(s, s.str('text', 'Life-'), -22, 4, { size: 58, font: SCRIPT, weight: 400, fill: inkCol, st: halo(58, 0.07), maxW: 130 })
      c.restore()
    }
    const hu = s.still ? 1 : seg(t, 0.8, 1.15)
    if (hu > 0) {
      const beat = s.still ? 1 : 1 + 0.1 * Math.max(0, Math.sin(s.ph(1.1) * TAU * 2)) * (s.ph(1.1) < 0.5 ? 1 : 0)
      c.save()
      c.translate(72, -12)
      c.rotate(0.12)
      K.scaleAt(c, 0, 0, Math.max(0.001, K.popScale(hu, 0, 2) * beat))
      heartLine(s, 0, 0, 16, inkCol, 3)
      c.restore()
    }
  }
})

void noShadow
void pSelect
void rrc
void NOTO
void RED

// ═══ 02 录制相关 ═══════════════════════════════════════════════════

/** 等宽排数字（时间码不跳动）：每个数字占 adv，冒号占 adv·0.55 */
function monoText(s: S, str: string, x: number, y: number, size: number, col: string, family = NOTO, weight = 500): void {
  const list = [...str]
  const adv = size * 0.6
  const ws = list.map((ch) => (ch === ':' || ch === '.' ? adv * 0.55 : adv))
  const total = ws.reduce((a, b) => a + b, 0)
  let cur = x - total / 2
  list.forEach((ch, i) => {
    text(s, ch, cur + ws[i] / 2, y, { size, font: family, weight, fill: col, st: halo(size, 0.16) })
    cur += ws[i]
  })
}

/** 「00:12:36」往后走 sec 秒（解析不了就原样返回） */
function tick(str: string, sec: number): string {
  const m = str.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})$/)
  if (!m) return str
  const total = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Math.max(0, Math.floor(sec))
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${p(Math.floor(total / 3600) % 100)}:${p(Math.floor(total / 60) % 60)}:${p(total % 60)}`
}

/** 电池线稿（中心定位，lv 0..1 电量） */
function battery(c: C, x: number, y: number, w: number, h: number, lv: number, col: string): void {
  rrc(c, x - 2, y, w, h, h * 0.22)
  inkLine(c, col, 2.4)
  rr(c, x + w / 2 - 1, y - h * 0.2, 3.4, h * 0.4, 1)
  fill(c, col)
  const iw = (w - 7) * c01(lv)
  if (iw > 0.5) {
    rr(c, x - 2 - w / 2 + 3.5, y - h / 2 + 3.5, iw, h - 7, 1)
    fill(c, col)
  }
}

add({
  id: 'pk-vlog-vx-rec-frame',
  name: 'REC 取景框',
  box: [250, 140],
  at: [0.5, 0.42],
  kw: '录制 rec 取景框 录像 摄像 录制中 时间码 电池 相机界面 拍摄',
  note: '相机录制界面：四角取景框从外往里收拢，红点「REC」一闪一闪，右上电池，下面时间码从 00:12:36 起一秒一秒往上走；盖在画面上做「正在录」的感觉',
  params: [pText('text', '录制字', 'REC'), pText('text2', '起始时间码', '00:12:36'), pColor('ink', '线色', INK), pColor('accent', '红点色', RED)],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('ink', INK)
    const e = s.still ? 1 : ease.out3(seg(t, 0, 0.45))
    const k = 1 + (1 - e) * 0.18
    c.save()
    c.globalAlpha *= c01(e * 1.6)
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as Array<[number, number]>) {
      const x = sx * 118 * k
      const y = sy * 64 * k
      c.beginPath()
      c.moveTo(x, y - sy * 26)
      c.lineTo(x, y)
      c.lineTo(x - sx * 30, y)
      inkLine(c, col, 3)
    }
    c.restore()
    const u = s.still ? 1 : seg(t, 0.3, 0.6)
    if (u <= 0) return
    c.save()
    c.globalAlpha *= u
    const blink = s.still ? 1 : 0.15 + 0.85 * (s.ph(1.1) < 0.6 ? 1 : 0)
    K.circ(c, -94, -40, 8)
    fill(c, rgba(s.col('accent', RED), blink))
    text(s, s.str('text', 'REC'), -80, -39, { size: 24, font: POP, weight: 900, fill: col, align: 'left', st: halo(24, 0.16), maxW: 90 })
    battery(c, 90, -40, 34, 17, s.still ? 0.75 : 0.75 - 0.25 * seg(t, 0, 30), col)
    monoText(s, tick(s.str('text2', '00:12:36'), s.still ? 0 : s.rt), 0, 38, 22, col)
    c.restore()
  }
})

add({
  id: 'pk-vlog-vx-rec-button',
  name: '录制按钮',
  box: [100, 100],
  at: [0.5, 0.82],
  kw: '录制 录像按钮 rec 红点 快门 开始录制 拍摄 相机按钮',
  note: '相机 App 的录制键：黑色外圈 + 红色圆点，红点像在录一样一呼一吸，外面一圈淡红波纹扩散；放在画面下方表示「开录」',
  params: [pColor('ink', '外圈色', INK), pColor('accent', '红点色', '#FB1111')],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const red = s.col('accent', '#FB1111')
    const e = s.still ? 1 : K.popScale(seg(s.t, 0, 0.4), 0, 2)
    c.save()
    K.scaleAt(c, 0, 0, Math.max(0.001, e))
    if (!s.still) {
      const p = s.ph(1.6)
      K.circ(c, 0, 0, 36 + p * 12)
      stroke(c, rgba(red, 0.4 * (1 - p)), 3)
    }
    K.circ(c, 0, 0, 36)
    inkLine(c, col, 3.6)
    K.circ(c, 0, 0, 22 * (1 - 0.08 * (0.5 + 0.5 * s.osc(1.6))))
    fill(c, red)
    c.restore()
  }
})

/** 相机图标（参考 02 组左一）：机身 + 左侧顶凸 + 镜头圈 + 右上小点 */
function cameraIcon(c: C, col: string, w = 3.4): void {
  c.beginPath()
  c.moveTo(-34, -18)
  c.lineTo(-24, -18)
  c.lineTo(-19, -27)
  c.lineTo(1, -27)
  c.lineTo(6, -18)
  c.lineTo(28, -18)
  c.quadraticCurveTo(36, -18, 36, -10)
  c.lineTo(36, 22)
  c.quadraticCurveTo(36, 30, 28, 30)
  c.lineTo(-30, 30)
  c.quadraticCurveTo(-38, 30, -38, 22)
  c.lineTo(-38, -10)
  c.quadraticCurveTo(-38, -18, -34, -18)
  c.closePath()
  inkLine(c, col, w)
  K.circ(c, -2, 6, 13)
  inkLine(c, col, w)
  K.circ(c, 26, -8, 2.2)
  fill(c, col)
}

add({
  id: 'pk-vlog-vx-rec-icons',
  name: '录制图标',
  still: true,
  box: [100, 90],
  at: [0.82, 0.82],
  kw: '录制 图标 相机 拍照 暂停 相册 照片 按钮 界面 icon',
  note: '相机界面的黑色线稿图标，下拉切换：相机 / 暂停 / 相册；放在录制框边上或说到拍照、暂停时点一下',
  params: [
    pSelect('kind', '图标', 'camera', [
      ['camera', '相机'],
      ['pause', '暂停'],
      ['album', '相册']
    ]),
    pColor('ink', '线色', INK)
  ],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const kind = s.str('kind', 'camera')
    if (kind === 'pause') {
      K.circ(c, 0, 0, 34)
      inkLine(c, col, 3.6)
      for (const d of [-1, 1]) {
        rrc(c, d * 8, 0, 7.5, 26, 2.5)
        fill(c, col)
      }
    } else if (kind === 'album') {
      rrc(c, 0, 0, 64, 56, 4)
      inkLine(c, col, 3.6)
      K.circ(c, 14, -11, 5)
      inkLine(c, col, 3)
      c.beginPath()
      c.moveTo(-24, 20)
      c.lineTo(-10, 2)
      c.lineTo(2, 14)
      c.lineTo(10, 6)
      c.lineTo(24, 20)
      inkLine(c, col, 3.2)
    } else cameraIcon(c, col)
  }
})

add({
  id: 'pk-vlog-vx-quality',
  name: '画质标签',
  box: [120, 60],
  at: [0.84, 0.08],
  kw: '录制 画质 4k hd fhd 1080p 高清 分辨率 标签 超清 蓝光',
  note: '黑底白字的画质小标签（4K / HD / FHD / 1080P 下拉切换，也能自己填字），弹出来后隔一会儿扫过一道光；放在画面右上角',
  params: [
    pSelect('kind', '画质', '4K', [
      ['4K', '4K'],
      ['HD', 'HD'],
      ['FHD', 'FHD'],
      ['1080P', '1080P']
    ]),
    pText('text', '自定义文字（留空用上面的）', ''),
    pColor('accent', '底色', '#0D1015'),
    pColor('ink', '字色', '#FFFFFF')
  ],
  draw: (s) => {
    const c = s.c
    const str = s.str('text', '').trim() || s.str('kind', '4K')
    const size = 30
    const tw = Math.min(150, K.measure(s, str, size, POP, 900) + 26)
    const e = s.still ? 1 : K.popScale(seg(s.t, 0, 0.35), 0.2, 2)
    c.save()
    K.scaleAt(c, 0, 0, e)
    const pill = (): void => rrc(c, 0, 0, tw, 44, 9)
    K.cut(s, pill, { w: 2.4, a: 0.25, blur: 6, oy: 2 })
    pill()
    fill(c, s.col('accent', '#0D1015'))
    text(s, str, 0, 1.5, { size, font: POP, weight: 900, fill: s.col('ink', '#FFFFFF'), maxW: tw - 16 })
    if (!s.still) K.glint(s, pill, seg(s.ph(2.6), 0.2, 0.55), tw * 0.6, 10, 0.45)
    c.restore()
  }
})

add({
  id: 'pk-vlog-vx-progress',
  name: '播放进度条',
  box: [260, 40],
  at: [0.5, 0.86],
  kw: '录制 进度条 滑条 播放进度 时间轴 进度 拖动 视频进度',
  note: '视频播放器的进度条：左边实线、右边渐隐的细线，圆形滑块一路往右走（走完从头再来）；放在画面下方',
  params: [pColor('ink', '颜色', INK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const w = 240
    const x0 = -w / 2
    const u = s.still ? 0.68 : lerp(0.15, 1, s.ph(6, 0.1))
    const ein = s.still ? 1 : ease.out3(seg(s.t, 0, 0.4))
    c.save()
    c.beginPath()
    c.rect(x0 - 10, -20, (w + 20) * ein, 40)
    c.clip()
    // 剩下那段轨道：浅色底 + 半透明线色，深浅画面上都看得见
    c.beginPath()
    c.moveTo(x0, 0)
    c.lineTo(x0 + w, 0)
    stroke(c, lg(c, x0, 0, x0 + w, 0, 'rgba(255,255,255,0.7)', 'rgba(255,255,255,0.45)'), 4.6)
    c.beginPath()
    c.moveTo(x0, 0)
    c.lineTo(x0 + w, 0)
    stroke(c, rgba(col, 0.3), 2)
    c.beginPath()
    c.moveTo(x0, 0)
    c.lineTo(x0 + w * u, 0)
    inkLine(c, col, 3.2)
    K.circ(c, x0 + w * u, 0, 7.5)
    fill(c, HALO)
    K.circ(c, x0 + w * u, 0, 6)
    fill(c, col)
    c.restore()
  }
})

add({
  id: 'pk-vlog-vx-soundwave',
  name: '声波',
  box: [140, 70],
  at: [0.5, 0.86],
  kw: '录制 声波 音频 声音 波形 录音 说话 音量 语音',
  note: '一排粗细一样、高低不一的竖线声波，跟着说话一样上下跳动，两头接一小段横线；放在人说话时、配音、录音场景',
  params: [pColor('ink', '颜色', INK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const base = [0.25, 0.55, 0.4, 0.9, 0.5, 1, 0.6, 0.35, 0.8, 0.45, 0.2]
    const n = base.length
    const gap = 9
    const ein = s.still ? 1 : ease.out3(seg(s.t, 0, 0.4))
    c.beginPath()
    c.moveTo(-((n - 1) / 2) * gap - 22, 0)
    c.lineTo(-((n - 1) / 2) * gap - 8, 0)
    c.moveTo(((n - 1) / 2) * gap + 8, 0)
    c.lineTo(((n - 1) / 2) * gap + 22, 0)
    inkLine(c, col, 3)
    for (let i = 0; i < n; i += 1) {
      const live = s.still ? 1 : 0.45 + 0.55 * Math.abs(K.noise(s.t * 5 + i * 1.7, i + 3))
      const h = Math.max(4, base[i] * 30 * live * ein)
      const x = (i - (n - 1) / 2) * gap
      c.beginPath()
      c.moveTo(x, -h)
      c.lineTo(x, h)
      inkLine(c, col, 3.4)
    }
  }
})

// ── 续写用的小工具（白晕 + 黑线，和上面 inkLine 一个规矩） ─────────────
/** 手绘线：先描白晕再描线，按 u 画出前一段 */
function line2(s: S, pts: Pt[], col: string, w: number, u: number, seed = 2, jitter = 0.4): Pt | null {
  pen(s.c, pts, HALO, w + 2.6, u, jitter, seed)
  return pen(s.c, pts, col, w, u, jitter, seed)
}
/** tabler 线稿图标 + 白晕（lw 是 24 格里的线宽） */
function ico2(s: S, name: string, x: number, y: number, size: number, col: string, lw = 2, k?: number): void {
  icn(s.c, name, x, y, size, HALO, lw + (2.6 * 24) / size, k)
  icn(s.c, name, x, y, size, col, lw, k)
}
/** 循环里的「按一下」：每 period 秒在相位 atPh 处按下（0..1..0） */
function press(s: S, period: number, atPh: number, len = 0.14): number {
  if (s.still) return 0
  return Math.sin(seg(s.ph(period), atPh, atPh + len) * PI)
}
/** 以 (x, y) 为中心缩放 / 旋转后画 */
function around(c: C, x: number, y: number, sc: number, rot: number, fn: () => void): void {
  if (sc <= 0.001) return
  c.save()
  c.translate(x, y)
  if (rot) c.rotate(rot)
  if (sc !== 1) c.scale(sc, sc)
  c.translate(-x, -y)
  fn()
  c.restore()
}

// ═══ 03 人物出镜 / 互动 ═════════════════════════════════════════════
function talkBubble(
  slug: string,
  name: string,
  def: string,
  fillCol: string,
  txt: string,
  o: { outline?: boolean; tail: 'l' | 'r'; ticks?: boolean; at: [number, number]; kw: string; note: string }
): void {
  add({
    id: 'pk-vlog-vx-' + slug,
    name,
    box: [220, 100],
    at: o.at,
    kw: `${o.kw} 气泡 对话框 打招呼 出镜 互动 开场`,
    note: o.note,
    params: [pText('text', '文字', def), pColor('fill', '气泡色', fillCol), pColor('ink', '字色', txt), ...(o.ticks || o.outline ? [pColor('line', '线色', INK)] : [])],
    draw: (s) => {
      const c = s.c
      const str = s.str('text', def)
      const size = 30
      const tw = Math.min(widthOf(s, str, size, DY, 700), 170)
      const w = tw + 46
      const h = 58
      const x = -w / 2
      const y = -h / 2 - 6
      const tx = o.tail === 'l' ? x + 16 : x + w - 14
      const ty = y + h + 15
      const k = popIn(s, 0.42, 0, 2.2)
      const lineCol = s.col('line', INK)
      c.save()
      c.translate(0, s.osc(2.2) * 1.4)
      c.rotate(s.osc(3.1) * 0.02)
      around(c, tx, ty, k, (1 - Math.min(1, k)) * (o.tail === 'l' ? -0.35 : 0.35), () => {
        const fc = s.col('fill', fillCol)
        const path = (): void => K.bubble(c, x, y, w, h, h / 2, tx, ty, 16)
        K.drop(s, 0.22, 8, 3)
        path()
        fill(c, fc)
        noShadow(c)
        path()
        if (o.outline) inkLine(c, lineCol, 2.8)
        else stroke(c, shade(fc, -0.16), 1.4)
        chars(s, str, 0, y + h / 2 + 1, { size, font: DY, weight: 700, fill: s.col('ink', txt), maxW: 170 }, (i) => {
          const u = popIn(s, 0.28, 0.22 + i * 0.05, 2)
          return u <= 0 ? null : { sc: u, y: s.still ? 0 : Math.sin(s.t * 4 - i * 0.7) * 0.8 }
        })
        if (o.ticks) {
          const fl = s.still ? 1 : 0.8 + 0.2 * Math.abs(s.osc(1.4))
          ticks(s, x + w - 2, y - 4, -PI / 3, 16, lineCol, at(s, 0.55, 0.3) * fl, 3, 1.0, 2.6)
        }
      })
      c.restore()
    }
  })
}
talkBubble('hello', 'Hello~ 黑气泡', 'Hello~', '#1D2230', '#FFFFFF', { tail: 'l', at: [0.32, 0.3], kw: 'hello 你好 哈喽 英文', note: '黑色圆气泡「Hello~」从尾巴那头弹出来，字一个个跳上来，停住时轻轻浮动' })
talkBubble('hi', '哈喽~ 黄气泡', '哈喽~', '#FBDB6A', INK, { tail: 'l', ticks: true, at: [0.7, 0.28], kw: '哈喽 你好 hello 黄色', note: '黄色气泡「哈喽~」弹出来，右上角冒三道小撇，停住时轻轻浮动' })
talkBubble('hi-all', '大家好 描边气泡', '大家好', '#FFFFFF', INK, { tail: 'r', outline: true, at: [0.32, 0.3], kw: '大家好 你好 白色 描边 线框', note: '白底黑线的手绘气泡「大家好」弹出来，停住时轻轻浮动' })
talkBubble('long-time', '好久不见 绿气泡', '好久不见', '#A9E3B6', INK, { tail: 'l', ticks: true, at: [0.68, 0.3], kw: '好久不见 想你了 回来了 绿色', note: '薄荷绿气泡「好久不见」弹出来，右上角冒三道小撇，停住时轻轻浮动' })

add({
  id: 'pk-vlog-vx-swap-arrow',
  name: '手绘双头箭头',
  box: [130, 80],
  at: [0.35, 0.6],
  kw: '箭头 双向 手绘 涂鸦 指引 互动 来回 互相',
  note: '一道弯弯的手绘线画出来，两头冒出箭头，左上角三道小撇；指两样东西「互相」时用',
  params: [pColor('ink', '颜色', INK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const pts = qpts([-50, 26], [2, -4], [52, -16], 24)
    line2(s, pts, col, 2.8, at(s, 0, 0.7, ease.io2), 3, 0.3)
    const hu = at(s, 0.6, 0.25)
    if (hu > 0) {
      const a1 = Math.atan2(pts[24][1] - pts[21][1], pts[24][0] - pts[21][0])
      const a0 = Math.atan2(pts[0][1] - pts[3][1], pts[0][0] - pts[3][0])
      for (const [w, cc] of [[5.4, HALO], [2.8, col]] as Array<[number, string]>) {
        arrowHead(c, pts[24], a1, 13, cc, w, 0.55, hu)
        arrowHead(c, pts[0], a0, 16, cc, w, 0.6, hu)
      }
    }
    ticks(s, -46, -8, -PI * 0.78, 14, col, at(s, 0.8, 0.3), 3, 1.0, 2.4)
  }
})

add({
  id: 'pk-vlog-vx-smile',
  name: '线稿笑脸',
  box: [80, 80],
  at: [0.78, 0.6],
  kw: '笑脸 微笑 开心 表情 线稿 手绘 好心情',
  note: '线稿笑脸弹出来，停住时轻轻摇头、偶尔眨一下眼',
  params: [pColor('ink', '颜色', INK)],
  draw: (s) => {
    const c = s.c
    c.rotate(s.osc(2.6) * 0.08)
    around(c, 0, 0, popIn(s, 0.45, 0, 2), 0, () => smiley(s, 0, 0, 30, s.col('ink', INK), 3, !s.still && s.ph(3) > 0.93 ? 1 : 0))
  }
})

add({
  id: 'pk-vlog-vx-like',
  name: '点赞按钮',
  box: [180, 70],
  at: [0.3, 0.86],
  kw: '点赞 赞 大拇指 按钮 互动 求赞 一键三连',
  note: '蓝框白底的「点赞」按钮弹出来，大拇指每隔一会儿用力点一下、蹦出几道小光',
  params: [pText('text', '文字', '点赞'), pColor('accent', '主色', '#2F7BEA')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#2F7BEA')
    const k = popIn(s, 0.45, 0, 2.2)
    const p = press(s, 2.4, 0.4, 0.16)
    around(c, 0, 0, k * (1 - p * 0.05), 0, () => {
      const w = 166
      const h = 56
      K.drop(s, 0.2, 8, 3)
      rrc(c, 0, 0, w, h, 14)
      fill(c, '#FFFFFF')
      noShadow(c)
      rrc(c, 0, 0, w, h, 14)
      stroke(c, col, 3.6)
      rrc(c, 1.2, 0.8, w - 7, h - 6, 12)
      stroke(c, rgba(col, 0.35), 1.4)
      around(c, -46, 4, 1 + p * 0.22, -p * 0.3, () => icn(c, 'thumb-up', -46, 0, 38, col, 2, undefined, true))
      text(s, s.str('text', '点赞'), 18, 1, { size: 28, font: DY, weight: 700, fill: col, maxW: 92 })
    })
    if (p > 0.05) {
      c.save()
      c.globalAlpha *= p
      for (let i = 0; i < 5; i += 1) {
        const a = -PI * 0.95 + i * 0.32
        c.beginPath()
        c.moveTo(-46 + Math.cos(a) * 24, -6 + Math.sin(a) * 24)
        c.lineTo(-46 + Math.cos(a) * (30 + p * 6), -6 + Math.sin(a) * (30 + p * 6))
        stroke(c, i % 2 ? '#FFC93C' : col, 2.6)
      }
      c.restore()
    }
  }
})

add({
  id: 'pk-vlog-vx-follow',
  name: '+关注 按钮',
  box: [180, 70],
  at: [0.7, 0.86],
  kw: '关注 加关注 按钮 互动 订阅 求关注 红色',
  note: '红色「+ 关注」按钮弹出来，过一秒被「点」一下：加号转成对勾、字变成「已关注」（可关掉），冒一圈环',
  params: [pText('text', '文字', '关注'), pText('text2', '点了以后', '已关注'), pToggle('flip', '点一下变成已关注', true), pColor('accent', '按钮色', '#F2405A')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#F2405A')
    const k = popIn(s, 0.45, 0, 2.2)
    const flip = s.on('flip', true)
    const tp = 1.1
    const pd = s.still ? 0 : Math.sin(seg(s.t, tp, tp + 0.18) * PI)
    const done = flip && !s.still && s.t >= tp + 0.09
    around(c, 0, 0, k * (1 - pd * 0.07), 0, () => {
      const w = 166
      const h = 56
      K.drop(s, 0.25, 8, 3)
      rrc(c, 0, 0, w, h, 14)
      fill(c, done ? shade(col, -0.08) : col)
      noShadow(c)
      K.gloss(s, () => rrc(c, 0, 0, w, h, 14), -h / 2, 0, 0.18)
      K.circ(c, -50, 0, 16)
      fill(c, '#FFFFFF')
      const rot = done ? ease.back(seg(s.t, tp + 0.09, tp + 0.4), 2) * (PI / 2) : 0
      c.save()
      c.translate(-50, 0)
      c.rotate(rot)
      c.beginPath()
      if (done && rot > PI / 4) {
        c.rotate(-PI / 2)
        const pts = K.checkPts(0, 0, 16)
        c.moveTo(pts[0][0], pts[0][1])
        c.lineTo(pts[1][0], pts[1][1])
        c.lineTo(pts[2][0], pts[2][1])
      } else {
        c.moveTo(-7, 0)
        c.lineTo(7, 0)
        c.moveTo(0, -7)
        c.lineTo(0, 7)
      }
      stroke(c, INK, 3.4)
      c.restore()
      text(s, done ? s.str('text2', '已关注') : s.str('text', '关注'), 18, 1, { size: 28, font: DY, weight: 700, fill: '#FFFFFF', maxW: 96 })
    })
    if (flip) K.ring(s, 0, 0, tp + 0.09, 40, 96, rgba(col, 0.6), 3, 0.5)
  }
})

// ═══ 07 旅行 / 户外 ═════════════════════════════════════════════════
/** 图标 + 水彩底 + 手写字 的旅行标签：icon(s, 图标中心 x, 入场 k) */
function travelTag(
  slug: string,
  name: string,
  def: string,
  washCol: string,
  icon: (s: S, x: number, k: number) => void,
  o: { kw: string; note: string; at: [number, number]; iw?: number }
): void {
  add({
    id: 'pk-vlog-vx-' + slug,
    name,
    box: [220, 84],
    at: o.at,
    kw: `${o.kw} 旅行 户外 出游 vlog 标签 手写`,
    note: o.note,
    params: [pText('text', '文字', def), pColor('accent', '晕染色', washCol), pColor('ink', '字色', INK)],
    draw: (s) => {
      const c = s.c
      const col = s.col('ink', INK)
      const str = s.str('text', def)
      const size = 34
      const tw = Math.min(widthOf(s, str, size, MARK, 400), 150)
      const iw = o.iw ?? 46
      const x0 = -(iw + 10 + tw) / 2
      const tx = x0 + iw + 10 + tw / 2
      wash(c, tx - 4, 2, tw + 52, 50, s.col('accent', washCol), at(s, 0.1, 0.5, ease.out2), { ang: -0.03, seed: slug.length + 3 })
      icon(s, x0 + iw / 2, popIn(s, 0.45, 0, 2))
      reveal(c, tx - tw / 2, tw, at(s, 0.35, 0.7, ease.lin), () => text(s, str, tx, 1, { size, font: MARK, weight: 400, fill: col, st: [...halo(size), [col, size * 0.04]], maxW: 150 }))
    }
  })
}

/** 定位针（fillCol 空 = 白）+ 深色描边，圆心 (x, y)，尖在 (x, y + r·1.55) */
function pinMark(s: S, x: number, y: number, r: number, fillCol: string, col: string): void {
  const c = s.c
  K.pin(c, x, y, r)
  fill(c, fillCol || '#FFFFFF')
  inkLine(c, col, 2.6)
  K.circ(c, x, y, r * 0.38)
  fill(c, '#FFFFFF')
  stroke(c, col, 2.2)
}

travelTag(
  'depart',
  '出发 定位标签',
  '出发',
  '#A9D3F5',
  (s, x, k) => {
    if (k <= 0) return
    pinMark(s, x, -8 - (1 - Math.min(1, k)) * 26, 15, '#4C9CEB', s.col('ink', INK))
  },
  { kw: '出发 定位 地点 启程 出门', note: '蓝色定位针从上面落下来弹一下，淡蓝水彩晕开，「出发」手写写出来', at: [0.32, 0.2] }
)

travelTag(
  'check-in',
  '打卡 定位标签',
  '打卡',
  '#FBE4A2',
  (s, x, k) => {
    if (k <= 0) return
    const col = s.col('ink', INK)
    pinMark(s, x, -8 - (1 - Math.min(1, k)) * 22, 15, '', col)
    line2(s, qpts([x - 16, 18], [x, 24], [x + 16, 18]), col, 2.2, at(s, 0.35, 0.3), 3, 0.2)
  },
  { kw: '打卡 定位 地点 到此一游 景点', note: '线稿定位针落下来、脚下画一道弧，奶黄水彩晕开，「打卡」手写写出来', at: [0.3, 0.6] }
)

travelTag(
  'photo',
  '拍照 相机标签',
  '拍照',
  '#BDE8C9',
  (s, x, k) => {
    if (k <= 0) return
    const c = s.c
    around(c, x, 0, k, 0, () => {
      rrc(c, x, 3, 38, 27, 6)
      fill(c, '#BDE8C9')
      ico2(s, 'camera', x, 1, 46, s.col('ink', INK), 1.9)
    })
    const p = press(s, 2.6, 0.6, 0.12)
    if (p > 0.02) {
      c.save()
      c.globalAlpha *= p
      K.spark(c, x + 20, -20, 9, 0.2)
      fill(c, SUN)
      c.restore()
    }
  },
  { kw: '拍照 相机 照片 记录 拍一张', note: '相机弹出来、隔一会儿闪一下光，淡绿水彩晕开，「拍照」手写写出来', at: [0.7, 0.6] }
)

travelTag(
  'diary',
  '旅行日记 行李箱',
  '旅行日记',
  '#C7DFF7',
  (s, x, k) => {
    if (k <= 0) return
    const c = s.c
    const col = s.col('ink', INK)
    around(c, x, 0, k, s.osc(2.8) * 0.05, () => {
      rr(c, x - 8, -19, 16, 8, 3)
      inkLine(c, col, 2.4)
      rr(c, x - 20, -12, 40, 30, 6)
      fill(c, '#8DBDF0')
      inkLine(c, col, 2.4)
      c.beginPath()
      c.moveTo(x - 11, -12)
      c.lineTo(x - 11, 18)
      c.moveTo(x + 11, -12)
      c.lineTo(x + 11, 18)
      stroke(c, col, 2)
      K.poly(c, [x, -4, x + 6, 3, x, 10, x - 6, 3])
      fill(c, '#FFFFFF')
      stroke(c, col, 1.8)
    })
  },
  { kw: '旅行日记 行李箱 旅程 出行 游记', note: '蓝色行李箱弹出来轻轻晃，淡蓝水彩晕开，「旅行日记」手写写出来', at: [0.5, 0.78], iw: 48 }
)

add({
  id: 'pk-vlog-vx-plane-route',
  name: '飞机航线',
  box: [200, 110],
  at: [0.5, 0.3],
  kw: '飞机 航线 虚线 旅行 出发 飞行 路线 出游',
  note: '飞机沿着一条带小圈的虚线飞过去，身后的虚线一路留下来；讲「出发去哪」「飞到哪」时用',
  params: [pColor('accent', '飞机色', '#5FB7C9'), pColor('ink', '线色', INK)],
  sec: 4,
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const a = K.bez([-90, 42], [-62, -8], [-24, 40], [14, 10], 18)
    const loop = K.arcPts(14, -2, 12, 12, PI / 2, PI / 2 - TAU, 22).slice(1)
    const b = K.bez([14, 10], [36, 16], [54, -14], [80, -34], 16).slice(1)
    const pts = [...a, ...loop, ...b]
    const u = s.still ? 1 : ease.io2(seg(s.t, 0.1, 2.0))
    c.save()
    c.setLineDash([5, 6])
    pen(c, pts, HALO, 5, u, 0, 1)
    pen(c, pts, col, 2.4, u, 0, 1)
    c.restore()
    const p = K.along(pts, Math.max(0.001, u))
    c.save()
    c.translate(p.x, p.y)
    c.rotate(p.a)
    c.translate(6, 0)
    const sc = 1 + (s.still ? 0 : s.osc(1.2) * 0.03)
    c.scale(sc, sc)
    icn(c, 'plane', 0, 0, 36, HALO, 4.5)
    icn(c, 'plane', 0, 0, 36, s.col('accent', '#5FB7C9'), 2, undefined, true)
    icn(c, 'plane', 0, 0, 36, col, 1.4)
    c.restore()
  }
})

add({
  id: 'pk-vlog-vx-on-road',
  name: '在路上 山形',
  box: [230, 90],
  at: [0.5, 0.78],
  kw: '在路上 山 爬山 旅行 户外 徒步 出游 自驾 风景',
  note: '线稿大山一笔一笔画出来，淡蓝水彩晕开，「在路上」手写写出来，山脚冒两点小绿草',
  params: [pText('text', '文字', '在路上'), pColor('accent', '晕染色', '#B9DDF5'), pColor('ink', '颜色', INK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const str = s.str('text', '在路上')
    const size = 34
    const tw = Math.min(widthOf(s, str, size, MARK, 400), 140)
    wash(c, 6, 6, 210, 54, s.col('accent', '#B9DDF5'), at(s, 0, 0.5, ease.out2), { ang: -0.02, seed: 21 })
    const mx = -72
    const u = at(s, 0.1, 0.8, ease.io2)
    line2(s, [[mx - 34, 22], [mx - 14, -16], [mx - 6, -4], [mx + 6, -26], [mx + 34, 22]], col, 2.6, u, 2, 0.3)
    line2(s, [[mx - 14, -16], [mx - 18, -2], [mx - 10, 2]], col, 2.2, c01(u * 2 - 1), 3, 0.2)
    line2(s, [[mx + 6, -26], [mx + 2, -8], [mx + 12, -4]], col, 2.2, c01(u * 2 - 1), 4, 0.2)
    const g = at(s, 0.8, 0.3)
    dab(c, mx + 30, 24, 7, '#8FD49A', g, 0.8)
    dab(c, 94, 26, 6, '#8FD49A', g, 0.7)
    const tx = 26
    reveal(c, tx - tw / 2, tw, at(s, 0.5, 0.7, ease.lin), () => text(s, str, tx, 2, { size, font: MARK, weight: 400, fill: col, st: [...halo(size), [col, size * 0.04]], maxW: 140 }))
  }
})

// ═══ 08 生活记录小元素 ══════════════════════════════════════════════
type Loop = 'wiggle' | 'steam' | 'sway' | 'bob' | 'note' | 'spin' | 'beat' | 'twinkle'
const LOOP_WORD: Record<Loop, string> = { wiggle: '轻轻晃', steam: '冒热气', sway: '轻轻摆', bob: '上下浮', note: '冒音符', spin: '慢慢转', beat: '怦怦跳', twinkle: '闪一下' }
function lifeIcon(slug: string, name: string, iconName: string, label: string, blobs: [string, string], loop: Loop, kw: string, atPos: [number, number]): void {
  add({
    id: 'pk-vlog-vx-life-' + slug,
    name,
    box: [96, 112],
    at: atPos,
    kw: `${kw} 生活 日常 图标 小元素 记录 vlog`,
    note: `线稿${label}图标弹出来，后面晕开一团 pastel 色，下面的「${label}」跟着冒上来；停住时图标${LOOP_WORD[loop]}`,
    params: [pText('text', '文字', label), pColor('accent', '晕染色', blobs[0]), pColor('ink', '线色', INK), pToggle('label', '显示文字', true)],
    draw: (s) => {
      const c = s.c
      const col = s.col('ink', INK)
      const iy = -12
      dab(c, -4, iy + 2, 26, s.col('accent', blobs[0]), at(s, 0, 0.6), 0.8)
      dab(c, 10, iy + 6, 18, blobs[1], at(s, 0.1, 0.6), 0.6)
      const k = popIn(s, 0.45, 0.05, 2.2)
      let rot = 0
      let dy = 0
      let sc = 1
      if (!s.still) {
        if (loop === 'wiggle' || loop === 'sway') rot = s.osc(loop === 'wiggle' ? 1.6 : 2.6) * 0.08
        else if (loop === 'bob' || loop === 'note') dy = s.osc(1.8) * 1.6
        else if (loop === 'beat') sc = 1 + 0.1 * Math.pow(Math.max(0, Math.sin(s.t * 5)), 6)
        else if (loop === 'spin') rot = s.t * 0.4
      }
      around(c, 0, iy + dy, k * sc, rot, () => ico2(s, iconName, 0, iy + dy, 50, col, 1.6))
      if (loop === 'steam') ticks(s, 0, iy - 22, -PI / 2, 10, col, at(s, 0.5, 0.3) * (s.still ? 1 : 0.6 + 0.4 * Math.abs(s.osc(1.4))), 3, 0.9, 2)
      if (loop === 'twinkle' && !s.still) {
        const f = Math.pow(Math.max(0, Math.sin(s.t * 2.2)), 4)
        if (f > 0.02) {
          c.save()
          c.globalAlpha *= f
          K.spark(c, 22, iy - 20, 6, 0.2)
          fill(c, SUN)
          c.restore()
        }
      }
      if (loop === 'note' && !s.still) {
        const f = s.ph(1.8)
        c.save()
        c.globalAlpha *= Math.sin(f * PI) * 0.9
        icn(c, 'music', 24, iy - 18 - f * 12, 16, col, 2)
        c.restore()
      }
      if (s.on('label', true)) {
        const lu = at(s, 0.3, 0.4)
        if (lu > 0) text(s, s.str('text', label), 0, 40 + (1 - lu) * 8, { size: 20, font: NOTO, weight: 700, fill: col, alpha: lu, maxW: 90, st: halo(20, 0.22) })
      }
    }
  })
}
lifeIcon('food', '美食 图标', 'tools-kitchen-2', '美食', ['#A9D3F5', '#F6B9C3'], 'wiggle', '美食 吃饭 餐厅 刀叉 好吃', [0.2, 0.7])
lifeIcon('coffee', '咖啡 图标', 'coffee', '咖啡', ['#FBE4A2', '#FDF0C8'], 'steam', '咖啡 下午茶 拿铁 饮品', [0.4, 0.7])
lifeIcon('shop', '购物 图标', 'shopping-bag', '购物', ['#FBE4A2', '#FFE9B8'], 'sway', '购物 买买买 逛街 购物袋 好物', [0.6, 0.7])
lifeIcon('study', '学习 图标', 'book', '学习', ['#F6C9B0', '#FDE3D3'], 'bob', '学习 读书 看书 书本 打卡', [0.8, 0.7])
lifeIcon('music', '音乐 图标', 'music', '音乐', ['#E2C6F2', '#F6B9C3'], 'note', '音乐 听歌 歌单 BGM 音符', [0.2, 0.85])
lifeIcon('weather', '天气 图标', 'sun', '天气', ['#FBE4A2', '#FFF1C2'], 'spin', '天气 晴天 太阳 阳光', [0.4, 0.85])
lifeIcon('mood', '心情 图标', 'heart', '心情', ['#A9D3F5', '#E9C6F0'], 'beat', '心情 爱心 喜欢 情绪', [0.6, 0.85])
lifeIcon('pick', '推荐 图标', 'star', '推荐', ['#F6B9C3', '#FBE4A2'], 'twinkle', '推荐 星星 收藏 好物 种草', [0.8, 0.85])

// ═══ 09 画面框架 / 16 片尾：拍立得框（中间是空的，盖在画面上用） ═══════
/** 白框：外框 (x, y, w, h)、窗口 (wx, wy, ww, wh)，窗口挖空 */
function frameWithHole(s: S, x: number, y: number, w: number, h: number, wx: number, wy: number, ww: number, wh: number): void {
  const c = s.c
  c.beginPath()
  K.rrSub(c, x, y, w, h, 3)
  c.rect(wx + ww, wy, -ww, wh)
  K.drop(s, 0.28, 12, 5)
  c.fillStyle = '#FFFFFF'
  c.fill('evenodd')
  noShadow(c)
  c.beginPath()
  c.rect(wx, wy, ww, wh)
  stroke(c, 'rgba(0,0,0,0.12)', 1)
}

add({
  id: 'pk-vlog-vx-polaroid',
  name: '拍立得相框 Daily Vlog',
  box: [200, 240],
  at: [0.5, 0.45],
  scale: 0.95,
  kw: '拍立得 相框 边框 画框 照片框 胶带 daily vlog 手写 去看更大的世界 框架',
  note: '白色拍立得框（中间是空的，露出下面的画面）斜着落下来，右上角贴一条黄胶带，左上写着 Daily Vlog，底边手写「去看更大的世界 ♡」。盖在画面上当相框用',
  params: [pText('text', '底边手写', '去看更大的世界'), pText('text2', '左上花体', 'Daily Vlog'), pColor('accent', '胶带色', '#F8DA7A'), pColor('ink', '字色', INK), pToggle('heart', '爱心', true)],
  sec: 4,
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const k = s.still ? 1 : ease.spring(seg(s.t, 0, 0.8), 1.6, 5)
    c.translate(0, (1 - k) * -40)
    c.rotate(K.rad(-3) + (1 - k) * 0.25)
    const fw = 184
    const fh = 228
    const x = -fw / 2
    const y = -fh / 2
    frameWithHole(s, x, y, fw, fh, x + 9, y + 9, fw - 18, fh - 62)
    const sc = at(s, 0.5, 0.4)
    if (sc > 0) text(s, s.str('text2', 'Daily Vlog'), x + 18, y + 36, { size: 30, font: SCRIPT, weight: 400, fill: '#FFFFFF', align: 'left', alpha: sc, maxW: 140, sh: ['rgba(0,0,0,0.35)', 6, 1] })
    const tu = at(s, 0.6, 0.3)
    if (tu > 0) {
      c.save()
      c.globalAlpha *= tu
      washi(c, x + fw - 14, y + 2, 58 * (0.7 + 0.3 * tu), 18, K.rad(24), s.col('accent', '#F8DA7A'), 'plain', 0.8)
      c.restore()
    }
    const str = s.str('text', '去看更大的世界')
    const size = 19
    const tw = Math.min(widthOf(s, str, size, MARK, 400), 140)
    const cx = s.on('heart', true) ? -10 : 0
    reveal(c, cx - tw / 2, tw, at(s, 0.8, 0.9, ease.lin), () => text(s, str, cx, y + fh - 26, { size, font: MARK, weight: 400, fill: col, st: [[col, size * 0.04]], maxW: 140 }))
    if (s.on('heart', true)) pen(c, heartPts(cx + tw / 2 + 14, y + fh - 28, 8), col, 2, at(s, 1.6, 0.4), 0.3, 6)
  }
})

add({
  id: 'pk-vlog-vx-thanks-frame',
  name: '感谢观看 拍立得',
  box: [230, 220],
  at: [0.5, 0.45],
  scale: 0.9,
  kw: '感谢观看 谢谢观看 片尾 结尾 拍立得 相框 手写 爱心 thanks',
  note: '片尾用：横版拍立得框（上面是空的，露出画面）连着后面一张淡蓝衬纸落下来，底边手写「感谢观看 ♡」写出来，下面一道下划线',
  params: [pText('text', '手写字', '感谢观看'), pColor('accent', '衬纸色', '#BBD9F5'), pColor('ink', '字色', INK), pToggle('heart', '爱心', true)],
  sec: 4,
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const k = s.still ? 1 : ease.spring(seg(s.t, 0, 0.8), 1.4, 5)
    c.translate(0, (1 - k) * -36)
    c.rotate((1 - k) * -0.2)
    const fw = 212
    const fh = 200
    const x = -fw / 2
    const y = -fh / 2
    // 衬纸只露在相框外面（相框窗口是透明的，不能透出衬纸）
    c.save()
    c.beginPath()
    c.rect(-400, -400, 800, 800)
    c.rect(x + fw, y, -fw, fh)
    c.clip('evenodd')
    c.rotate(K.rad(3))
    K.drop(s, 0.15, 8, 3)
    rr(c, x + 6, y - 6, fw, fh * 0.66, 3)
    fill(c, s.col('accent', '#BBD9F5'))
    noShadow(c)
    c.restore()
    frameWithHole(s, x, y, fw, fh, x + 9, y + 9, fw - 18, 118)
    const str = s.str('text', '感谢观看')
    const size = 30
    const tw = Math.min(widthOf(s, str, size, MARK, 400), 150)
    const cx = s.on('heart', true) ? -12 : 0
    const ty = y + 158
    reveal(c, cx - tw / 2, tw, at(s, 0.6, 0.9, ease.lin), () => text(s, str, cx, ty, { size, font: MARK, weight: 400, fill: col, st: [[col, size * 0.04]], maxW: 150 }))
    if (s.on('heart', true)) pen(c, heartPts(cx + tw / 2 + 16, ty - 2, 11), col, 2.4, at(s, 1.4, 0.4), 0.3, 6)
    pen(c, qpts([cx - tw / 2 - 4, ty + 24], [cx, ty + 20], [cx + tw / 2 + 24, ty + 18]), col, 2.4, at(s, 1.5, 0.4, ease.io2), 0.3, 8)
  }
})

add({
  id: 'pk-vlog-vx-see-you',
  name: '下期见 播放',
  box: [210, 90],
  at: [0.5, 0.82],
  kw: '下期见 下次见 拜拜 片尾 结尾 播放 再见',
  note: '片尾用：手绘圆圈画出来、里面的播放三角弹一下，「下期见」手写写出来，下面一道下划线，右上三道小撇；停住时播放键轻轻呼吸',
  params: [pText('text', '手写字', '下期见'), pColor('ink', '颜色', INK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const str = s.str('text', '下期见')
    const size = 36
    const tw = Math.min(widthOf(s, str, size, MARK, 400), 130)
    const px = -tw / 2 - 18
    const tx = 24
    const pulse = s.still ? 1 : 1 + s.osc(1.6) * 0.04
    around(c, px, 0, pulse, 0, () => {
      line2(s, K.scribbleRing(px, 0, 22, 21, 5, 1.08, 48), col, 2.6, at(s, 0, 0.6, ease.io2), 3, 0.2)
      const pk = popIn(s, 0.3, 0.5, 2.2)
      around(c, px, 0, pk, 0, () => {
        K.poly(c, [px - 6, -9, px + 10, 0, px - 6, 9])
        stroke(c, HALO, 6)
        fill(c, col)
        stroke(c, col, 2)
      })
    })
    reveal(c, tx - tw / 2, tw, at(s, 0.5, 0.7, ease.lin), () => text(s, str, tx, -2, { size, font: MARK, weight: 400, fill: col, st: [...halo(size), [col, size * 0.04]], maxW: 130 }))
    line2(s, qpts([tx - tw / 2 - 2, 26], [tx, 23], [tx + tw / 2 + 6, 20]), col, 2.6, at(s, 1.1, 0.35, ease.io2), 5, 0.3)
    ticks(s, tx + tw / 2 + 10, -22, -PI / 5, 14, col, at(s, 1.3, 0.3), 3, 1.0, 2.4)
  }
})

// ═══ 13 画面装饰元素 ════════════════════════════════════════════════
add({
  id: 'pk-vlog-vx-corner',
  name: '手绘角标',
  still: true,
  box: [70, 70],
  at: [0.12, 0.12],
  kw: '角标 边角 框角 取景 装饰 手绘 线条',
  note: '一个手绘的直角框角，放在画面四角当取景装饰（朝向可选）',
  params: [pSelect('dir', '朝向', 'tl', [['tl', '左上'], ['tr', '右上'], ['bl', '左下'], ['br', '右下']]), pColor('ink', '颜色', INK)],
  draw: (s) => {
    const dir = s.str('dir', 'tl')
    s.c.scale(dir.endsWith('r') ? -1 : 1, dir.startsWith('b') ? -1 : 1)
    line2(s, [[-24, 26], [-25, -24], [24, -25]], s.col('ink', INK), 3.4, 1, 2, 0.5)
  }
})

add({
  id: 'pk-vlog-vx-arrow',
  name: '手绘箭头',
  box: [100, 90],
  at: [0.7, 0.55],
  kw: '箭头 手绘 指向 指引 涂鸦 看这里',
  note: '一道手绘箭头从右上往左下画出来、尖端冒出箭头，停住时整支轻轻往前戳（朝向可调）',
  params: [pColor('ink', '颜色', INK), pRange('angle', '朝向', 0, -180, 180, 1, 'look', '°')],
  draw: (s) => {
    const c = s.c
    c.rotate(K.rad(s.num('angle', 0)))
    const poke = s.still ? 0 : Math.max(0, s.osc(1.2)) * 3
    c.translate(-poke * 0.7, poke * 0.7)
    const col = s.col('ink', INK)
    const pts = qpts([36, -28], [-4, -18], [-28, 26], 22)
    line2(s, pts, col, 3, at(s, 0, 0.6, ease.io2), 3, 0.4)
    const n = pts.length
    const a = Math.atan2(pts[n - 1][1] - pts[n - 4][1], pts[n - 1][0] - pts[n - 4][0])
    const hu = at(s, 0.5, 0.2)
    arrowHead(c, pts[n - 1], a, 16, HALO, 5.6, 0.6, hu)
    arrowHead(c, pts[n - 1], a, 16, col, 3, 0.6, hu)
  }
})

add({
  id: 'pk-vlog-vx-spiral',
  name: '小圈涂鸦',
  box: [90, 90],
  at: [0.8, 0.2],
  kw: '圈 螺旋 涂鸦 手绘 装饰 强调 小撇',
  note: '一个小螺旋圈一笔画出来，右上冒三道小撇，停住时圈慢慢转',
  params: [pColor('ink', '颜色', INK)],
  draw: (s) => {
    const c = s.c
    const col = s.col('ink', INK)
    const pts: Pt[] = []
    for (let i = 0; i <= 60; i += 1) {
      const u = i / 60
      const a = PI * 0.9 + u * TAU * 1.55
      const r = 4 + u * 20
      pts.push([Math.cos(a) * r, Math.sin(a) * r])
    }
    c.save()
    c.rotate(s.still ? 0 : s.t * 0.5)
    line2(s, pts, col, 2.8, at(s, 0, 0.7, ease.io2), 3, 0.2)
    c.restore()
    ticks(s, 18, -20, -PI / 3, 14, col, at(s, 0.6, 0.3), 3, 1.0, 2.4)
  }
})

add({
  id: 'pk-vlog-vx-marker',
  name: '黄色马克笔',
  box: [170, 40],
  at: [0.5, 0.65],
  kw: '马克笔 笔刷 荧光笔 划重点 黄色 下划线 色块 装饰',
  note: '一道黄色马克笔从左往右刷出来（带干笔丝），垫在字下面划重点用',
  params: [pColor('accent', '颜色', YEL), pRange('len', '长度', 1, 0.4, 2, 0.05)],
  draw: (s) => brushBlock(s, 0, 0, 150 * s.num('len', 1), 22, -0.06, s.col('accent', YEL), at(s, 0, 0.5, ease.io2), 31)
})

add({
  id: 'pk-vlog-vx-star',
  name: '线稿星星',
  box: [70, 70],
  at: [0.75, 0.25],
  kw: '星星 线稿 手绘 闪 装饰 推荐 收藏',
  note: '一颗线稿星星画出来，中间点一小团黄色，停住时一闪一闪地缩放',
  params: [pColor('ink', '线色', INK), pColor('accent', '点色', '#F2C14E')],
  draw: (s) => {
    const c = s.c
    const tw = s.still ? 1 : 1 + 0.08 * Math.sin(s.t * 3.4)
    c.scale(tw, tw)
    c.rotate(s.osc(3.6) * 0.06)
    // 底色按星形铺、往右下错开一点（手账套色没对齐的味道）
    const fu = at(s, 0.5, 0.3)
    if (fu > 0) {
      const pts = starPts(3, 5, 26, 12)
      c.save()
      c.globalAlpha *= 0.92 * fu
      c.beginPath()
      pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.closePath()
      fill(c, s.col('accent', '#F2C14E'))
      c.restore()
    }
    line2(s, starPts(0, 2, 26, 12), s.col('ink', INK), 2.8, at(s, 0, 0.7, ease.io2), 4, 0.3)
  }
})

add({
  id: 'pk-vlog-vx-heart',
  name: '线稿爱心',
  box: [70, 70],
  at: [0.25, 0.25],
  kw: '爱心 线稿 手绘 喜欢 心动 装饰',
  note: '一颗线稿爱心画出来，里面点一抹粉棕色，停住时怦怦跳',
  params: [pColor('ink', '线色', INK), pColor('accent', '点色', '#C98B7A')],
  draw: (s) => {
    const c = s.c
    const beat = s.still ? 1 : 1 + 0.12 * Math.pow(Math.max(0, Math.sin(s.t * 5)), 6)
    c.scale(beat, beat)
    c.rotate(-0.06)
    const u = at(s, 0.5, 0.3)
    if (u > 0) {
      // 底色按心形铺、往右下错开一点，左上留一道高光
      c.save()
      c.globalAlpha *= 0.92 * u
      c.beginPath()
      heartPts(3, 3, 26).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
      c.closePath()
      fill(c, s.col('accent', '#C98B7A'))
      c.beginPath()
      c.arc(-9, -6, 9, Math.PI * 1.05, Math.PI * 1.45)
      stroke(c, rgba('#FFFFFF', 0.85), 3.2)
      c.restore()
    }
    line2(s, heartPts(0, 0, 26), s.col('ink', INK), 2.8, at(s, 0, 0.7, ease.io2), 5, 0.3)
  }
})

add({
  id: 'pk-vlog-vx-tape',
  name: '素色胶带',
  still: true,
  box: [160, 50],
  at: [0.5, 0.2],
  kw: '胶带 纸胶带 和纸胶带 手账 贴 装饰 白色',
  note: '一段半透明的素色纸胶带（颜色、角度可调），贴在照片角上',
  params: [pColor('accent', '颜色', '#E3E4E6'), pRange('ang', '角度', -3, -45, 45, 1, 'look', '°')],
  draw: (s) => washi(s.c, 0, 0, 150, 38, K.rad(s.num('ang', -3)), s.col('accent', '#E3E4E6'), 'plain', 0.9)
})

add({
  id: 'pk-vlog-vx-tape-check',
  name: '格子胶带',
  still: true,
  box: [160, 50],
  at: [0.5, 0.2],
  kw: '胶带 格子 纸胶带 和纸胶带 手账 蓝格子 装饰',
  note: '一段蓝白格子纸胶带（颜色、角度可调），贴在照片角上',
  params: [pColor('accent', '格子色', '#5C9BE6'), pRange('ang', '角度', -4, -45, 45, 1, 'look', '°')],
  draw: (s) => washi(s.c, 0, 0, 150, 38, K.rad(s.num('ang', -4)), s.col('accent', '#5C9BE6'), 'gingham', 0.92)
})

add({
  id: 'pk-vlog-vx-scribble',
  name: '涂鸦折线',
  box: [170, 60],
  at: [0.5, 0.7],
  kw: '涂鸦 折线 手绘 线条 划掉 强调 装饰',
  note: '一笔来回的手绘折线画出来（像随手划的一道），垫在字下面或者划掉什么',
  params: [pColor('ink', '颜色', INK)],
  draw: (s) => {
    const pts = [...qpts([-78, 12], [-20, -6], [62, -16], 10), ...qpts([62, -16], [10, 4], [-40, 22], 10).slice(1), ...qpts([-40, 22], [20, 8], [78, 6], 10).slice(1)]
    line2(s, pts, s.col('ink', INK), 3, at(s, 0, 0.7, ease.io2), 6, 0.6)
  }
})

add({
  id: 'pk-vlog-vx-swipe',
  name: '手绘细线',
  box: [170, 30],
  at: [0.5, 0.72],
  kw: '线条 下划线 手绘 细线 分隔 装饰',
  note: '一道手绘细线从左往右划出来，当下划线或分隔线',
  params: [pColor('ink', '颜色', INK), pRange('len', '长度', 1, 0.4, 2, 0.05)],
  draw: (s) => {
    const l = 74 * s.num('len', 1)
    line2(s, qpts([-l, 4], [0, -3], [l, -6], 16), s.col('ink', INK), 2.6, at(s, 0, 0.5, ease.io2), 7, 0.3)
  }
})

// ═══ 15 文字排版模板：手写句子 + pastel 笔刷底 ══════════════════════
function sayLine(slug: string, name: string, def: string, col: string | null, kw: string, seed: number, ang: number, under: 'none' | 'hook' | 'double', atPos: [number, number]): void {
  add({
    id: 'pk-vlog-vx-say-' + slug,
    name,
    box: [260, 84],
    at: atPos,
    kw: `${kw} 文字 排版 手写 开场白 过渡 字幕 口播 句子`,
    note: `${col ? 'pastel 笔刷先刷出一块底，' : ''}「${def}」手写一个字一个字写出来${under === 'double' ? '，下面划两道线' : under === 'hook' ? '，开头底下勾一道线' : ''}。口播转场 / 开场的一句话`,
    params: [pText('text', '文字', def), ...(col ? [pColor('accent', '笔刷色', col)] : []), pColor('ink', '字色', INK)],
    draw: (s) => {
      const c = s.c
      const inkCol = s.col('ink', INK)
      const str = s.str('text', def)
      const size = 32
      const tw = Math.min(widthOf(s, str, size, MARK, 400), 216)
      if (col) brushBlock(s, 2, 2, tw + 40, 46, ang, s.col('accent', col), at(s, 0, 0.45, ease.io2), seed, 0.9, true)
      c.save()
      c.rotate(ang * 0.7)
      handChars(s, str, 0, 0, { size, font: MARK, weight: 400, fill: inkCol, st: [...halo(size), [inkCol, size * 0.04]], maxW: 216 }, 0.25, 0.08, seed, 0.06)
      if (under === 'hook') line2(s, qpts([-tw / 2 - 6, 20], [-tw / 2 + 16, 25], [-tw / 2 + 40, 19], 12), '#2D5DA6', 2.8, at(s, 1.1, 0.3), 3, 0.2)
      if (under === 'double') {
        line2(s, qpts([-tw / 2 + 4, 22], [0, 19], [tw / 2 + 6, 14], 18), inkCol, 2.8, at(s, 1.1, 0.4, ease.io2), 4, 0.3)
        line2(s, [[-tw / 2 - 2, 28], [-tw / 2 + 14, 27]], inkCol, 2.6, at(s, 1.4, 0.15), 5, 0.1)
        line2(s, [[-tw / 2 - 2, 34], [-tw / 2 + 8, 33]], inkCol, 2.6, at(s, 1.5, 0.15), 6, 0.1)
      }
      c.restore()
      if (col) {
        const f = at(s, 0.5, 0.3)
        dab(c, tw / 2 + 20, -12, 3, shade(col, -0.3), f, 0.9)
        dab(c, tw / 2 + 12, 14, 2.4, shade(col, -0.3), f, 0.8)
      }
    }
  })
}
sayLine('topic', '今天的主题是… 蓝笔刷', '今天的主题是…', '#A7D0F3', '今天的主题 主题 开场 开头 今天', 41, -0.06, 'hook', [0.5, 0.72])
sayLine('chat', '我们来聊聊… 黄笔刷', '我们来聊聊…', '#F8E08A', '聊聊 我们来聊聊 话题 开场 分享', 42, -0.04, 'none', [0.5, 0.72])
sayLine('next', '接下来… 粉笔刷', '接下来…', '#F6B9C3', '接下来 然后 下面 过渡 转场', 43, -0.05, 'none', [0.5, 0.72])
sayLine('last', '最后说一下… 下划线', '最后说一下…', null, '最后 最后说一下 总结 结尾 收尾', 44, -0.04, 'double', [0.5, 0.72])
