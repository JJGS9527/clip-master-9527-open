/**
 * 法律：普法 / 律师说法 / 维权类视频的贴纸（法槌、天平、印章、法典、律师函、证据、流程…）。
 *
 * 统一调性：藏青 + 金 + 朱红，标题一律宋体；动作克制、有分量（落、压、合、展），不用综艺式乱跳。
 * 坐标与时间约定见 kit.ts（100 单位 = 画面短边 30%，s.t = 片段内秒数）。
 */

import type { StickerAssetDef } from '../stickers'
import {
  F,
  PI,
  TAU,
  arcText,
  bez,
  blob,
  bubble,
  c01,
  chars,
  checkPts,
  chrome,
  circ,
  countUp,
  cut,
  drop,
  ease,
  ell,
  fill,
  font,
  glint,
  gloss,
  glow,
  gold,
  keys,
  lerp,
  lg,
  noShadow,
  pColor,
  pSelect,
  pText,
  pack,
  poly,
  popScale,
  rad,
  rg,
  rgba,
  rnd,
  rotAt,
  roundPoly,
  rr,
  rrc,
  scaleAt,
  scallop,
  seg,
  shade,
  shadow,
  shield,
  sparks,
  star,
  stroke,
  text,
  trim,
  twinkle,
  vtext,
  wobble,
  type PackSpec,
  type Pt,
  type S
} from './kit'

export const LAW_STICKERS: StickerAssetDef[] = []
const add = (spec: Omit<PackSpec, 'cat'>): void => {
  LAW_STICKERS.push(pack({ ...spec, cat: 'law' }))
}

const NAVY = '#1C3566'
const NAVY_HI = '#2D4F8F'
const NAVY_LO = '#0C1834'
const SEAL = '#C8102E'
const PAPER = '#F8F3E6'
const INK = '#1E2433'

// ── 共用画法 ──────────────────────────────────────────────────────────

/** 藏青面板：落影 + 竖向渐变 + 金色细边 */
function navy(s: S, path: () => void, y0: number, y1: number, edge = true): void {
  const c = s.c
  drop(s, 0.42, 14, 6)
  path()
  fill(c, lg(c, 0, y0, 0, y1, NAVY_HI, NAVY, NAVY_LO))
  noShadow(c)
  if (edge) {
    path()
    stroke(c, gold(c, y0, y1), 1.8)
  }
}

/** 纸面：落影 + 米白渐变 */
function paper(s: S, path: () => void, y0: number, y1: number): void {
  const c = s.c
  drop(s, 0.38, 12, 6)
  path()
  fill(c, lg(c, 0, y0, 0, y1, '#FFFDF6', PAPER, '#ECE2CB'))
  noShadow(c)
}

/** 灰色占位文字行 */
function line(c: CanvasRenderingContext2D, x: number, y: number, w: number, col = 'rgba(30,36,51,0.2)', h = 3.6): void {
  if (w <= 0) return
  rr(c, x, y - h / 2, w, h, h / 2)
  fill(c, col)
}

/** 法槌：槌头竖着、柄朝右。(x, y) = 槌头中心，柄尾在 x + 104·k */
function gavel(s: S, x: number, y: number, k = 1): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  drop(s, 0.35, 8, 4)
  c.beginPath()
  c.moveTo(14, -4)
  c.lineTo(96, -5.6)
  c.quadraticCurveTo(104, -5.6, 104, 0)
  c.quadraticCurveTo(104, 5.6, 96, 5.6)
  c.lineTo(14, 4)
  c.closePath()
  fill(c, lg(c, 0, -5.6, 0, 5.6, '#E2AE74', '#A8642F', '#6B3A17'))
  noShadow(c)
  rr(c, 84, -6.6, 6, 13.2, 2)
  fill(c, gold(c, -6.6, 6.6))
  const head = (): void => rr(c, -15, -27, 30, 54, 6)
  drop(s, 0.4, 10, 5)
  head()
  fill(c, lg(c, -15, 0, 15, 0, '#4A250E', '#A8642F', '#E2AE74', '#8A4A1E', '#3A1C0A'))
  noShadow(c)
  for (const yy of [-29, 23]) {
    rr(c, -16.5, yy, 33, 6, 2.6)
    fill(c, lg(c, -16.5, 0, 16.5, 0, '#3A1C0A', '#9C5A28', '#3A1C0A'))
  }
  for (const yy of [-15, 11]) {
    rr(c, -15.6, yy, 31.2, 4, 1.4)
    fill(c, gold(c, 0, 0, -15.6, 15.6))
  }
  c.restore()
}

/** 金色天平。原点 = 底座中心，整体高约 114（向上为负）。θ = 横梁倾角（正 = 右边低） */
function scales(s: S, x: number, y: number, k: number, theta: number): void {
  const c = s.c
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  const G = gold(c, -114, 4)
  const by = -92
  const L = 64
  const ends: Pt[] = [-1, 1].map((d) => [d * L * Math.cos(theta), by + d * L * Math.sin(theta)] as Pt)
  // 吊链 + 托盘（先画，立柱压在上面）
  for (const [ex, ey] of ends) {
    const py = ey + 50
    c.strokeStyle = 'rgba(246,226,122,0.9)'
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(ex, ey)
    c.lineTo(ex - 24, py)
    c.moveTo(ex, ey)
    c.lineTo(ex + 24, py)
    c.moveTo(ex, ey)
    c.lineTo(ex, py)
    c.stroke()
    drop(s, 0.3, 6, 3)
    c.beginPath()
    c.moveTo(ex - 27, py)
    c.quadraticCurveTo(ex, py + 26, ex + 27, py)
    c.closePath()
    fill(c, gold(c, py - 2, py + 14, ex - 27, ex + 27))
    noShadow(c)
    ell(c, ex, py, 27, 4.5)
    fill(c, lg(c, ex - 27, 0, ex + 27, 0, '#8A6420', '#FFF3B0', '#B8862B'))
  }
  drop(s, 0.38, 8, 4)
  poly(c, [-34, 0, 34, 0, 22, -10, -22, -10])
  fill(c, G)
  noShadow(c)
  rr(c, -38, -2, 76, 6, 3)
  fill(c, gold(c, 0, 0, -38, 38))
  rr(c, -3.5, -96, 7, 88, 3)
  fill(c, gold(c, 0, 0, -3.5, 3.5))
  ell(c, 0, -48, 7, 3.4)
  fill(c, G)
  c.save()
  c.translate(0, by)
  c.rotate(theta)
  rr(c, -L - 3, -3, (L + 3) * 2, 6, 3)
  fill(c, gold(c, -3, 3))
  for (const d of [-1, 1]) {
    circ(c, d * L, 0, 4)
    fill(c, G)
  }
  c.restore()
  circ(c, 0, by, 6)
  fill(c, rg(c, -2, by - 2, 1, 7, '#FFF7C8', '#E2B850', '#8A6420'))
  poly(c, [0, -114, 4, -104, 0, -98, -4, -104])
  fill(c, G)
  c.restore()
}

// ── 动态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-law-gavel',
  name: '落槌定音',
  box: [250, 175],
  at: [0.5, 0.24],
  kw: '法槌 法官 宣判 判决 开庭 肃静 一锤定音 法庭',
  note: '法槌抡起来「咚、咚」敲两下木座，桌面荡开两圈金色波纹；第一下落定时上方大字砸出来',
  params: [pText('text', '大字', '一锤定音'), pColor('accent', '字色', '#F3D27A')],
  draw: (s) => {
    const c = s.c
    const accent = s.col('accent', '#F3D27A')
    const t = s.t
    const e = s.in(0.3)
    const hits = [0.55, 0.95]
    const phi = s.still
      ? 0.16
      : keys(t, [[0, 0.8], [0.55, 0], [0.7, 0.34], [0.95, 0], [1.3, 0.18]], (u, a, b) => (b < a ? ease.in2(u) : ease.out2(u)))
    const bx = 14
    const by = 42
    // 大字（先画，法槌从它前面扫过）
    const tu = s.still ? 1 : seg(t, hits[0], hits[0] + 0.32)
    if (tu > 0) {
      c.save()
      c.globalAlpha *= c01(tu * 3)
      scaleAt(c, 0, -66, lerp(1.7, 1, ease.out3(tu)))
      text(s, s.str('text', '一锤定音'), 0, -66, {
        size: 40,
        font: F.song,
        weight: 900,
        fill: lg(c, 0, -86, 0, -46, '#FFFFFF', accent),
        st: [[NAVY_LO, 9]],
        sh: ['rgba(0,0,0,0.45)', 10, 4],
        sp: 4,
        maxW: 220
      })
      c.restore()
      const lu = s.still ? 1 : ease.out3(seg(t, hits[0] + 0.1, hits[0] + 0.5))
      if (lu > 0) {
        rr(c, -64 * lu, -40, 128 * lu, 2.6, 1.3)
        fill(c, gold(c, 0, 0, -64, 64))
      }
    }
    // 木座的影子
    c.save()
    c.globalAlpha *= 0.4 * c01(e * 2)
    ell(c, bx + 4, by + 22, 62, 9)
    fill(c, rg(c, bx + 4, by + 22, 0, 62, 'rgba(0,0,0,0.85)', 'rgba(0,0,0,0)'))
    c.restore()
    // 波纹：画在桌面那个平面上（扁椭圆）
    for (const h of hits) {
      const u = s.still ? -1 : seg(t, h, h + 0.6)
      if (u <= 0 || u >= 1) continue
      const k = ease.out3(u)
      c.save()
      c.globalAlpha *= (1 - u) * 0.9
      ell(c, bx, by, lerp(50, 124, k), lerp(12, 30, k))
      stroke(c, accent, 3.4 * (1 - u * 0.6))
      c.restore()
    }
    // 木座（圆柱：侧面 + 顶面）
    c.save()
    c.globalAlpha *= c01(e * 2)
    c.translate(0, (1 - ease.out3(e)) * 14)
    c.beginPath()
    c.moveTo(bx - 50, by)
    c.lineTo(bx - 50, by + 14)
    c.ellipse(bx, by + 14, 50, 12, 0, PI, 0, true)
    c.lineTo(bx + 50, by)
    c.ellipse(bx, by, 50, 12, 0, 0, PI, false)
    c.closePath()
    fill(c, lg(c, bx - 50, 0, bx + 50, 0, '#3A1C0A', '#9C5A28', '#C98A4E', '#7A4219', '#3A1C0A'))
    c.beginPath()
    c.ellipse(bx, by + 8, 50, 12, 0, 0.1, PI - 0.1)
    stroke(c, gold(c, 0, 0, bx - 50, bx + 50), 2.2)
    ell(c, bx, by, 50, 12)
    fill(c, rg(c, bx - 14, by - 5, 4, 58, '#E2AE74', '#A8642F', '#6B3A17'))
    ell(c, bx, by, 36, 8)
    stroke(c, 'rgba(60,28,8,0.35)', 1.2)
    c.restore()
    // 落点的冲击线
    for (const h of hits) {
      const u = s.still ? -1 : seg(t, h, h + 0.24)
      if (u <= 0 || u >= 1) continue
      c.save()
      c.globalAlpha *= 1 - u
      c.strokeStyle = accent
      c.lineWidth = 2.8
      c.lineCap = 'round'
      c.beginPath()
      for (const d of [-1, 1]) {
        for (const a of [0.4, 0.8, 1.2]) {
          const ang = -PI / 2 + d * a
          const r0 = 30 + u * 10
          c.moveTo(bx + Math.cos(ang) * r0 * 1.6, by - 6 + Math.sin(ang) * r0 * 0.7)
          c.lineTo(bx + Math.cos(ang) * (r0 + 12) * 1.6, by - 6 + Math.sin(ang) * (r0 + 12) * 0.7)
        }
      }
      c.stroke()
      c.restore()
    }
    // 法槌：绕柄尾转，槌头正好落在木座顶面中心
    c.save()
    c.globalAlpha *= c01(e * 3)
    c.translate(bx + 104, by - 29)
    c.rotate(phi)
    gavel(s, -104, 0)
    c.restore()
  }
})

add({
  id: 'pk-law-scales',
  name: '公平天平',
  box: [210, 205],
  at: [0.5, 0.26],
  kw: '天平 公平 正义 平衡 法治 衡量 公正',
  note: '金色天平落在藏青圆牌上，横梁左右摇几下慢慢停稳；「最终倾向」可以停在平衡、左边重或右边重',
  params: [
    pText('text', '文字', '公平正义'),
    pSelect('lean', '最终倾向', 'even', [
      ['even', '平衡'],
      ['left', '左边重'],
      ['right', '右边重']
    ])
  ],
  draw: (s) => {
    const c = s.c
    const lean = s.str('lean', 'even')
    const target = lean === 'left' ? -0.2 : lean === 'right' ? 0.2 : 0
    const e = s.in(0.4)
    const tt = Math.max(0, s.t - 0.35)
    const theta = s.still ? target : target + (0.4 - target) * Math.exp(-2.4 * tt) * Math.cos(tt * TAU * 0.9)
    const cy = -10
    c.save()
    scaleAt(c, 0, cy, Math.max(0.001, ease.back(e, 1.3)))
    const disc = (): void => circ(c, 0, cy, 84)
    drop(s, 0.45, 16, 7)
    disc()
    fill(c, rg(c, -20, cy - 30, 6, 92, NAVY_HI, NAVY, NAVY_LO))
    noShadow(c)
    disc()
    stroke(c, gold(c, cy - 84, cy + 84), 3.2)
    circ(c, 0, cy, 75)
    stroke(c, 'rgba(243,210,122,0.45)', 1)
    c.strokeStyle = 'rgba(243,210,122,0.3)'
    c.lineWidth = 1
    c.beginPath()
    for (let i = 0; i < 48; i += 1) {
      const a = (i / 48) * TAU
      c.moveTo(Math.cos(a) * 69, cy + Math.sin(a) * 69)
      c.lineTo(Math.cos(a) * 72.5, cy + Math.sin(a) * 72.5)
    }
    c.stroke()
    circ(c, 0, cy - 10, 62)
    fill(c, rg(c, 0, cy - 10, 0, 62, 'rgba(255,226,140,0.24)', 'rgba(255,226,140,0)'))
    c.restore()
    const se = s.still ? 1 : ease.out3(seg(s.t, 0.15, 0.5))
    c.save()
    c.globalAlpha *= c01(se * 2)
    scales(s, 0, cy + 64 - (1 - se) * 16, 0.95, theta)
    c.restore()
    const te = s.still ? 1 : ease.back(seg(s.t, 0.45, 0.8), 1.8)
    if (te > 0) {
      c.save()
      scaleAt(c, 0, 86, Math.max(0.001, te))
      const plate = (): void => rrc(c, 0, 86, 150, 36, 8)
      navy(s, plate, 68, 104)
      text(s, s.str('text', '公平正义'), 0, 86.5, { size: 21, font: F.song, weight: 900, fill: gold(c, 74, 98), sp: 7, maxW: 128 })
      c.restore()
    }
  }
})

/** 方印印面。白文 = 红底留白字，朱文 = 红边红字；字按印章习惯「先右列、再左列」排 */
function sealFace(s: S, cx: number, cy: number, size: number, str: string, whiteText: boolean, col: string, seed = 5): void {
  const c = s.c
  const chs = [...str.replace(/\s+/g, '')].slice(0, 4)
  const h = size / 2
  const paperCol = '#FFF4EC'
  const box = (): void => rr(c, cx - h, cy - h, size, size, size * 0.05)
  if (whiteText) {
    box()
    fill(c, lg(c, cx - h, cy - h, cx + h, cy + h, shade(col, 0.08), col, shade(col, -0.12)))
  } else {
    rr(c, cx - h + size * 0.04, cy - h + size * 0.04, size * 0.92, size * 0.92, size * 0.04)
    stroke(c, col, size * 0.07)
  }
  const ink = whiteText ? paperCol : col
  const pad = size * 0.13
  const inner = size - pad * 2
  const q = inner / 4
  const cells: Array<[number, number, number, number]> = []
  const n = chs.length
  if (n <= 1) cells.push([cx, cy, inner, inner])
  else if (n === 2) cells.push([cx + q, cy, inner / 2, inner], [cx - q, cy, inner / 2, inner])
  else if (n === 3) cells.push([cx + q, cy, inner / 2, inner], [cx - q, cy - q, inner / 2, inner / 2], [cx - q, cy + q, inner / 2, inner / 2])
  else cells.push([cx + q, cy - q, inner / 2, inner / 2], [cx + q, cy + q, inner / 2, inner / 2], [cx - q, cy - q, inner / 2, inner / 2], [cx - q, cy + q, inner / 2, inner / 2])
  chs.forEach((ch, i) => {
    const [x, y, w, hh] = cells[i]
    c.save()
    c.translate(x, y)
    c.scale(1, hh / w)
    text(s, ch, 0, w * 0.05, { size: w * 1.02, font: F.song, weight: 900, fill: ink })
    c.restore()
  })
  // 印泥不匀：白文的红底上撒些浅色斑点、边上崩几个小口
  if (whiteText) {
    c.save()
    box()
    c.clip()
    for (let i = 0; i < 54; i += 1) {
      circ(c, cx - h + rnd(i, seed) * size, cy - h + rnd(i, seed + 1) * size, 0.4 + rnd(i, seed + 2) * size * 0.016)
      fill(c, rgba(paperCol, 0.5))
    }
    for (let i = 0; i < 10; i += 1) {
      const side = i % 4
      const u = rnd(i, seed + 3)
      const x = side === 0 ? cx - h + u * size : side === 1 ? cx + h : side === 2 ? cx - h + u * size : cx - h
      const y = side === 0 ? cy - h : side === 1 ? cy - h + u * size : side === 2 ? cy + h : cy - h + u * size
      circ(c, x, y, size * (0.012 + rnd(i, seed + 4) * 0.02))
      fill(c, rgba(paperCol, 0.9))
    }
    c.restore()
  }
}

/** 俯视的印章（印台方块 + 圆钮）。hgt = 离纸面的高度：越高越大、影子越远越虚 */
function stampTop(s: S, x: number, y: number, size: number, hgt: number): void {
  const c = s.c
  const k = 1 + hgt * 0.9
  c.save()
  c.globalAlpha *= 0.45 * (1 - Math.min(1, hgt) * 0.55)
  shadow(s, 'rgba(0,0,0,0.9)', 6 + hgt * 26, 0, 0)
  rrc(c, x + hgt * 14, y + hgt * 22, size, size, size * 0.12)
  fill(c, 'rgba(0,0,0,0.6)')
  c.restore()
  c.save()
  scaleAt(c, x, y, k)
  const w = size + 8
  drop(s, 0.3, 6, 3)
  rrc(c, x, y, w, w, w * 0.16)
  fill(c, lg(c, x - w / 2, y - w / 2, x + w / 2, y + w / 2, '#B5523A', '#8A3420', '#5B1A12'))
  noShadow(c)
  rrc(c, x, y, w * 0.78, w * 0.78, w * 0.12)
  fill(c, lg(c, x - w / 2, y - w / 2, x + w / 2, y + w / 2, '#C9644A', '#7A2716'))
  circ(c, x, y, w * 0.3)
  stroke(c, gold(c, y - w * 0.3, y + w * 0.3), w * 0.05)
  circ(c, x, y, w * 0.25)
  fill(c, rg(c, x - w * 0.08, y - w * 0.09, 1, w * 0.27, '#E58A6E', '#9C3A27', '#4A140C'))
  ell(c, x - w * 0.08, y - w * 0.1, w * 0.07, w * 0.04, -0.6)
  fill(c, 'rgba(255,255,255,0.5)')
  c.restore()
}

add({
  id: 'pk-law-seal',
  name: '依法盖章',
  box: [150, 150],
  at: [0.76, 0.3],
  kw: '盖章 印章 确认 生效 依法 朱印 方印 落款',
  note: '印章从镜头前压下来、影子越收越实，按住一下再抬走，留下带斑驳印泥的方印；印式可选白文（红底白字）或朱文（红边红字）',
  params: [
    pText('text', '印文（1–4 字，按印章习惯先右列后左列）', '依法办理'),
    pSelect('style', '印式', 'white', [
      ['white', '白文 · 红底白字'],
      ['red', '朱文 · 红边红字']
    ]),
    pColor('accent', '印泥色', '#C8102E')
  ],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#C8102E')
    const white = s.str('style', 'white') !== 'red'
    const t = s.t
    const size = 96
    c.rotate(rad(-6))
    const press = 0.4
    if (s.still || t >= press) {
      const pu = s.still ? 1 : seg(t, press, press + 0.16)
      c.save()
      scaleAt(c, 0, 0, lerp(1.05, 1, ease.out2(pu)))
      sealFace(s, 0, 0, size, s.str('text', '依法办理'), white, col)
      c.restore()
    }
    if (!s.still && t < 0.92) {
      const hgt = t < press ? 1 - ease.in2(seg(t, 0, press)) : t < 0.52 ? 0 : ease.out2(seg(t, 0.52, 0.9)) * 1.3
      const squash = t >= press && t < 0.52 ? Math.sin(seg(t, press, 0.52) * PI) * 0.05 : 0
      c.save()
      c.globalAlpha *= c01(t / 0.08) * (1 - seg(t, 0.6, 0.9))
      stampTop(s, 0, 0, size, hgt - squash)
      c.restore()
    }
  }
})

add({
  id: 'pk-law-book',
  name: '法条速查',
  box: [215, 160],
  at: [0.5, 0.26],
  kw: '法典 民法典 法条 条文 法律书 翻书 查法条 第几条',
  note: '藏青烫金的法典打开，书页哗哗翻过三页停在要讲的那一条：条目号弹出来，重点句被金色荧光划出',
  params: [pText('text', '书名', '民法典'), pText('num', '条目', '第1043条')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    const PW = 82
    const PH = 108
    const ou = s.still ? 1 : ease.io2(seg(t, 0.3, 0.72))
    const spine = -43 * (1 - ou)
    const flips = [0.68, 0.84, 1.0].map((t0) => (s.still ? 1 : ease.io2(seg(t, t0, t0 + 0.32))))
    const title = s.str('text', '民法典')
    c.save()
    c.globalAlpha *= e
    c.translate(0, (1 - e) * 18 + 2)
    if (ou > 0) {
      c.save()
      c.globalAlpha *= ou
      circ(c, 0, -4, 112)
      fill(c, rg(c, 0, -4, 10, 112, 'rgba(255,214,120,0.4)', 'rgba(255,214,120,0.1)', 'rgba(255,214,120,0)'))
      c.restore()
    }
    /** 从书脊伸出去的一张（w < 0 向左）。front 封面 / inside 封里 / text 有字的页 */
    const leaf = (w: number, kind: 'front' | 'inside' | 'text', dim: number): void => {
      const ww = Math.abs(w)
      if (ww < 0.6) return
      const x0 = w < 0 ? spine - ww : spine
      const board = kind !== 'text'
      const hh = board ? PH + 8 : PH
      const r = board ? 5 : 2
      rr(c, x0, -hh / 2, ww, hh, r)
      if (kind === 'front') fill(c, lg(c, 0, -hh / 2, 0, hh / 2, NAVY_HI, NAVY, NAVY_LO))
      else if (kind === 'inside') fill(c, lg(c, x0, 0, x0 + ww, 0, NAVY_LO, NAVY))
      else fill(c, w < 0 ? lg(c, x0, 0, x0 + ww, 0, '#FFFDF6', '#EAE0C8') : lg(c, x0, 0, x0 + ww, 0, '#E6DCC2', '#FFFDF6'))
      if (kind === 'front' && ww > 8) {
        c.save()
        c.translate(spine + w / 2, 0)
        c.scale(ww / (PW + 4), 1)
        rrc(c, 0, 0, PW - 8, PH, 3)
        stroke(c, gold(c, -PH / 2, PH / 2), 1.3)
        rrc(c, 0, 0, PW - 14, PH - 6, 2)
        stroke(c, 'rgba(243,210,122,0.45)', 0.8)
        text(s, title, 0, -6, { size: 20, font: F.song, weight: 900, fill: gold(c, -18, 6), sp: 2, maxW: PW - 22 })
        rr(c, -18, 12, 36, 1.6, 0.8)
        fill(c, gold(c, 0, 0, -18, 18))
        c.restore()
      }
      if (kind === 'text') {
        const pad = 10 * (ww / PW)
        for (let i = 0; i < 7; i += 1) line(c, x0 + pad, -PH / 2 + 16 + i * 12, (ww - pad * 2) * (i === 6 ? 0.5 : 0.94 - rnd(i, 21) * 0.14))
      }
      if (dim > 0) {
        rr(c, x0, -hh / 2, ww, hh, r)
        fill(c, `rgba(0,0,0,${dim})`)
      }
    }
    // 右侧：底板 + 书芯（最底下那页就是要讲的那一条）
    drop(s, 0.42, 14, 6)
    rr(c, spine, -(PH + 8) / 2, PW + 4, PH + 8, 5)
    fill(c, lg(c, 0, -PH / 2, 0, PH / 2, NAVY, NAVY_LO))
    noShadow(c)
    rr(c, spine, -PH / 2, PW, PH, 2)
    fill(c, lg(c, spine, 0, spine + PW, 0, '#E6DCC2', '#FFFDF6'))
    c.fillStyle = 'rgba(150,130,90,0.35)'
    for (let i = 0; i < 4; i += 1) c.fillRect(spine + PW - 1.2 - i * 1.3, -PH / 2 + 2, 0.6, PH - 4)
    const ax = spine + 10
    const pop = s.still ? 1 : ease.back(seg(t, 1.25, 1.5), 2)
    if (pop > 0) {
      c.save()
      scaleAt(c, ax, -PH / 2 + 16, Math.max(0.001, pop))
      text(s, s.str('num', '第1043条'), ax, -PH / 2 + 16, { size: 13, font: F.song, weight: 900, fill: SEAL, align: 'left', maxW: PW - 20 })
      c.restore()
    }
    const hu = s.still ? 1 : ease.out2(seg(t, 1.45, 1.85))
    for (let i = 0; i < 6; i += 1) {
      const y = -PH / 2 + 34 + i * 12
      if (i === 2 && hu > 0) {
        rr(c, ax - 3, y - 5, (PW - 14) * hu, 10, 2)
        fill(c, 'rgba(255,212,60,0.78)')
      }
      line(c, ax, y, (PW - 20) * (i === 5 ? 0.45 : 0.95 - rnd(i, 7) * 0.12), i === 2 ? 'rgba(30,36,51,0.55)' : 'rgba(30,36,51,0.2)')
    }
    if (flips.some((f) => f <= 0)) leaf(PW, 'text', 0)
    for (let i = flips.length - 1; i >= 0; i -= 1) {
      const f = flips[i]
      if (f > 0 && f < 0.5) leaf(PW * Math.cos(f * PI), 'text', f * 0.45)
    }
    // 左侧：封里 + 翻过来的页
    const cw = (PW + 4) * Math.cos(ou * PI)
    if (ou >= 0.5) leaf(cw, 'inside', (1 - ou) * 0.4)
    if (flips[0] >= 1) leaf(-PW, 'text', 0)
    for (let i = 0; i < flips.length; i += 1) {
      const f = flips[i]
      if (f >= 0.5 && f < 1) leaf(PW * Math.cos(f * PI), 'text', (1 - f) * 0.45)
    }
    if (ou < 0.5) leaf(cw, 'front', ou * 0.5)
    if (ou > 0.6) {
      rr(c, spine - 6, -PH / 2, 12, PH, 3)
      fill(c, lg(c, spine - 6, 0, spine + 6, 0, 'rgba(0,0,0,0)', 'rgba(0,0,0,0.24)', 'rgba(0,0,0,0)'))
    }
    c.restore()
  }
})

add({
  id: 'pk-law-letter',
  name: '律师函警告',
  box: [200, 230],
  at: [0.5, 0.28],
  kw: '律师函 警告 侵权 维权 起诉 法律函 发函 停止侵权',
  note: '信封转着飞进来，封口掀开、律师函抽出来盖上红章，旁边弹出「警告」',
  params: [pText('text', '函件标题', '律师函'), pText('text2', '正文首句', '请立即停止侵权行为'), pText('text3', '角标', '警告')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const fe = s.still ? 1 : seg(t, 0, 0.42)
    const fly = ease.out3(fe)
    const flapU = s.still ? 1 : ease.io2(seg(t, 0.42, 0.7))
    const rise = s.still ? 1 : ease.out3(seg(t, 0.66, 1.1))
    const EW = 80
    const top = -6
    const bot = 92
    c.translate(0, 18)
    c.save()
    c.globalAlpha *= c01(fe * 3)
    c.translate((1 - fly) * -170, (1 - fly) * 50)
    rotAt(c, 0, 40, (1 - fly) * rad(-28))
    scaleAt(c, 0, 40, lerp(0.55, 1, fly))
    // 信封背面
    const back = (): void => rr(c, -EW, top, EW * 2, bot - top, 6)
    drop(s, 0.42, 14, 7)
    back()
    fill(c, lg(c, 0, top, 0, bot, '#E6D8BA', '#D2C09A'))
    noShadow(c)
    const k = Math.cos(flapU * PI)
    const flap = (): void => poly(c, [-EW, top, EW, top, 0, top + 58 * k])
    if (k < 0) {
      flap()
      fill(c, lg(c, 0, top + 58 * k, 0, top, '#CDBB96', '#E2D3B4'))
    }
    // 信纸（下沿藏在信封里）
    const LW = 138
    const LH = 132
    const ly = lerp(top + 14, -104, rise)
    c.save()
    c.beginPath()
    c.rect(-EW - 10, -220, EW * 2 + 20, bot - 2 + 220)
    c.clip()
    const sheet = (): void => rr(c, -LW / 2, ly, LW, LH, 4)
    paper(s, sheet, ly, ly + LH)
    text(s, s.str('text', '律师函'), 0, ly + 21, { size: 23, font: F.song, weight: 900, fill: SEAL, sp: 6, maxW: LW - 30 })
    rr(c, -LW / 2 + 12, ly + 37, LW - 24, 2.2, 1)
    fill(c, SEAL)
    rr(c, -LW / 2 + 12, ly + 41.5, LW - 24, 0.9, 0.45)
    fill(c, SEAL)
    text(s, s.str('text2', '请立即停止侵权行为'), -LW / 2 + 14, ly + 57, { size: 11.5, font: F.song, weight: 800, fill: INK, align: 'left', maxW: LW - 28 })
    for (let i = 0; i < 4; i += 1) line(c, -LW / 2 + 14, ly + 73 + i * 11, (LW - 28) * (i === 3 ? 0.5 : 0.96 - rnd(i, 4) * 0.12))
    const su = s.still ? 1 : seg(t, 1.12, 1.3)
    if (su > 0) {
      const sx = LW / 2 - 30
      const sy = ly + LH - 34
      c.save()
      c.globalAlpha *= c01(su * 2) * 0.92
      scaleAt(c, sx, sy, lerp(1.7, 1, ease.out3(su)))
      rotAt(c, sx, sy, rad(-12))
      circ(c, sx, sy, 17)
      stroke(c, SEAL, 2.6)
      star(c, sx, sy, 6.5, 2.6)
      fill(c, SEAL)
      arcText(s, '律师事务所', sx, sy, 11.5, -PI / 2, { size: 5.6, font: F.song, weight: 900, fill: SEAL }, 1.05)
      c.restore()
    }
    c.restore()
    // 信封正面（口袋）
    const pocket = (): void => poly(c, [-EW, top + 2, 0, top + 54, EW, top + 2, EW, bot, -EW, bot])
    pocket()
    fill(c, lg(c, 0, top, 0, bot, '#F5ECD8', '#E4D4B2'))
    c.strokeStyle = 'rgba(120,96,60,0.22)'
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(-EW + 4, bot - 2)
    c.lineTo(-10, top + 50)
    c.moveTo(EW - 4, bot - 2)
    c.lineTo(10, top + 50)
    c.stroke()
    if (k >= 0) {
      flap()
      fill(c, lg(c, 0, top, 0, top + 58, '#F1E6CE', '#D9C7A2'))
      flap()
      stroke(c, 'rgba(120,96,60,0.28)', 1)
      if (k > 0.08) {
        c.save()
        c.translate(0, top + 48 * k)
        c.scale(1, k)
        blob(c, 0, 0, 13, 4, 10, 0.08)
        fill(c, rg(c, -4, -4, 1, 15, '#E8414F', SEAL, '#7A0814'))
        circ(c, 0, 0, 8.5)
        stroke(c, 'rgba(90,0,10,0.45)', 1.4)
        text(s, '法', 0, 0.5, { size: 10, font: F.song, weight: 900, fill: 'rgba(90,0,10,0.75)' })
        c.restore()
      }
    }
    c.restore()
    const wu = s.still ? 1 : ease.back(seg(t, 1.28, 1.55), 2.2)
    if (wu > 0) {
      // 角标挂在信纸左上角外侧，不压标题
      c.save()
      c.translate(-66, -112)
      c.rotate(rad(-12))
      c.scale(Math.max(0.001, wu), Math.max(0.001, wu))
      const tg = (): void => rrc(c, 0, 0, 68, 30, 7)
      cut(s, tg, { w: 3.5, blur: 8, oy: 3 })
      tg()
      fill(c, lg(c, 0, -15, 0, 15, '#F2384A', '#B50E22'))
      text(s, s.str('text3', '警告'), 0, 1, { size: 18, font: F.song, weight: 900, fill: '#FFFFFF', sp: 5, maxW: 56 })
      c.restore()
    }
  }
})

/** 警戒带：沿 x 的长条，带上的字一直在走（shift = 已走的距离） */
function tape(s: S, len: number, h: number, base: string, ink: string, word: string, shift: number): void {
  const c = s.c
  const path = (): void => rr(c, -len / 2, -h / 2, len, h, 2)
  drop(s, 0.42, 9, 4)
  path()
  fill(c, lg(c, 0, -h / 2, 0, h / 2, shade(base, 0.12), base, shade(base, -0.12)))
  noShadow(c)
  c.save()
  path()
  c.clip()
  c.fillStyle = ink
  c.fillRect(-len / 2, -h / 2 + 2.2, len, 1.4)
  c.fillRect(-len / 2, h / 2 - 3.6, len, 1.4)
  c.font = font(h * 0.5, F.hei, 900)
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  const unit = `${word}   ◆   `
  const w = Math.max(10, c.measureText(unit).width)
  const off = ((shift % w) + w) % w
  for (let x = -len / 2 - w + off; x < len / 2; x += w) c.fillText(unit, x, 0.5)
  c.restore()
  gloss(s, path, -h / 2, 0, 0.25)
}

add({
  id: 'pk-law-illegal',
  name: '违法警戒',
  box: [260, 140],
  scale: 0.85,
  at: [0.5, 0.3],
  kw: '违法 警戒线 警示 犯罪 违规 现场 必究',
  note: '两条警戒带从两边交叉拉进来、带上的字一直往前走，中间的牌子弹出「违法行为」',
  params: [pText('text', '牌子', '违法行为'), pText('text2', '警戒带文字', '违法必究'), pColor('accent', '警示红', '#D7192D')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const red = s.col('accent', '#D7192D')
    const word = s.str('text2', '违法必究')
    const ua = s.still ? 1 : ease.out3(seg(t, 0, 0.45))
    const ub = s.still ? 1 : ease.out3(seg(t, 0.12, 0.57))
    const run = s.still ? 0 : t * 26
    c.save()
    c.translate(0, -10)
    c.rotate(rad(-11))
    c.translate((1 - ua) * -340, 0)
    tape(s, 300, 24, red, '#FFFFFF', word, run)
    c.restore()
    c.save()
    c.translate(0, 14)
    c.rotate(rad(9))
    c.translate((1 - ub) * 340, 0)
    tape(s, 300, 24, '#F4F4F2', red, word, -run)
    c.restore()
    const pu = s.still ? 1 : seg(t, 0.45, 0.8)
    if (pu > 0) {
      const shake = s.still ? 0 : (1 - seg(t, 0.62, 0.95)) * Math.sin(t * 70) * 2.2
      c.save()
      c.translate(shake, 2)
      scaleAt(c, 0, 0, popScale(pu, 0.3, 2.2))
      const plate = (): void => rrc(c, 0, 0, 166, 60, 12)
      cut(s, plate, { w: 4 })
      plate()
      fill(c, lg(c, 0, -30, 0, 30, '#26282F', '#111216'))
      rrc(c, 0, 0, 156, 50, 8)
      stroke(c, rgba(red, 0.9), 1.6)
      rrc(c, -54, 0, 36, 36, 7)
      fill(c, lg(c, 0, -18, 0, 18, shade(red, 0.2), shade(red, -0.15)))
      rrc(c, -54, -4, 5.5, 17, 2.75)
      fill(c, '#FFFFFF')
      circ(c, -54, 10, 3.2)
      fill(c, '#FFFFFF')
      text(s, s.str('text', '违法行为'), 18, 1, { size: 26, font: F.song, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 100 })
      c.restore()
    }
  }
})

/** 签名的笔迹（带一个回勾的收尾） */
const SIGN: Pt[] = (() => {
  const out: Pt[] = []
  const n = 96
  for (let i = 0; i <= n; i += 1) {
    const u = i / n
    out.push([-40 + u * 98 + 8 * Math.sin(u * TAU * 3.4), 28 + 8 * Math.sin(u * TAU * 4.2 + 0.8) * (1 - 0.45 * u) - 7 * Math.sin(u * PI)])
  }
  const last = out[out.length - 1]
  for (const p of bez(last, [last[0] - 16, last[1] + 14], [-6, 44], [-44, 40], 18).slice(1)) out.push(p)
  return out
})()

/** 钢笔：笔尖在 (x, y)，笔身朝右上；lift 0..1 抬起 */
function pen(s: S, x: number, y: number, lift: number): void {
  const c = s.c
  c.save()
  c.translate(x + lift * 26, y - lift * 30)
  c.rotate(-0.95)
  drop(s, 0.35, 8, 6)
  poly(c, [0, 0, 15, -5.4, 22, -5.4, 22, 5.4, 15, 5.4])
  fill(c, gold(c, -5.4, 5.4))
  noShadow(c)
  c.beginPath()
  c.moveTo(2.5, 0)
  c.lineTo(15, 0)
  stroke(c, 'rgba(70,46,0,0.7)', 0.9)
  rr(c, 21, -6.4, 17, 12.8, 4)
  fill(c, lg(c, 0, -6.4, 0, 6.4, '#454B55', '#15171B'))
  drop(s, 0.35, 8, 6)
  rr(c, 36, -7.6, 66, 15.2, 7.6)
  fill(c, lg(c, 0, -7.6, 0, 7.6, NAVY_HI, NAVY, NAVY_LO))
  noShadow(c)
  rr(c, 36, -7.6, 3, 15.2, 1)
  fill(c, gold(c, -7.6, 7.6))
  rr(c, 62, -10.6, 36, 3.6, 1.8)
  fill(c, gold(c, -10.6, -7))
  rr(c, 40, -5, 56, 2.2, 1.1)
  fill(c, 'rgba(255,255,255,0.35)')
  c.restore()
}

add({
  id: 'pk-law-sign',
  name: '签字生效',
  box: [220, 175],
  at: [0.5, 0.3],
  kw: '签字 签名 合同 协议 签约 生效 钢笔 落款',
  note: '钢笔在合同签名栏上一笔写出签名，写完收笔抬走，右上角滑出「已生效」',
  params: [pText('text', '文件名', '合作协议'), pText('text2', '标签', '已生效')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.35))
    const pw = 180
    const ph = 126
    const su = s.still ? 1 : ease.sine(seg(t, 0.4, 1.3))
    c.save()
    c.globalAlpha *= e
    c.translate(0, 6 + (1 - e) * 16)
    c.rotate(rad(-3))
    const card = (): void => rr(c, -pw / 2, -ph / 2, pw, ph, 6)
    paper(s, card, -ph / 2, ph / 2)
    text(s, s.str('text', '合作协议'), 0, -ph / 2 + 20, { size: 17, font: F.song, weight: 900, fill: INK, sp: 4, maxW: pw - 50 })
    for (let i = 0; i < 3; i += 1) line(c, -pw / 2 + 16, -ph / 2 + 42 + i * 11, (pw - 32) * (i === 2 ? 0.62 : 0.97 - rnd(i, 9) * 0.06))
    text(s, '签字：', -pw / 2 + 16, 34, { size: 11, font: F.song, weight: 800, fill: INK, align: 'left' })
    rr(c, -pw / 2 + 48, 44, 118, 1.2, 0.6)
    fill(c, 'rgba(30,36,51,0.45)')
    let tip: Pt | null = SIGN[0]
    if (su > 0) {
      tip = trim(c, SIGN, su)
      stroke(c, '#1A2A6C', 2.4)
    }
    const lift = s.still ? 1 : ease.in2(seg(t, 1.3, 1.6))
    if (lift < 1 && tip) {
      c.save()
      c.globalAlpha *= c01(seg(t, 0.15, 0.4) * 2) * (1 - lift)
      pen(s, tip[0], tip[1], lift)
      c.restore()
    }
    c.restore()
    const cu = s.still ? 1 : ease.back(seg(t, 1.35, 1.65), 2)
    if (cu > 0) {
      c.save()
      c.translate(66, -66)
      c.rotate(rad(8))
      c.scale(Math.max(0.001, cu), Math.max(0.001, cu))
      const chip = (): void => rrc(c, 0, 0, 94, 32, 16)
      navy(s, chip, -16, 16)
      circ(c, -30, 0, 9.5)
      fill(c, gold(c, -9.5, 9.5))
      const ck = checkPts(-30, 0.8, 11)
      c.beginPath()
      c.moveTo(...ck[0])
      c.lineTo(...ck[1])
      c.lineTo(...ck[2])
      stroke(c, NAVY_LO, 2.6)
      text(s, s.str('text2', '已生效'), 10, 0.5, { size: 14, font: F.song, weight: 900, fill: gold(c, -8, 8), sp: 2, maxW: 54 })
      c.restore()
    }
  }
})

/** 一只手铐环。open 0..1 = 活动齿张开多少；mirror = -1 左右镜像；swing = 绕锁盒摆动的角度 */
function cuff(s: S, cx: number, cy: number, R: number, open: number, mirror: 1 | -1, swing: number): void {
  const c = s.c
  const lockA = -1.07
  const bxp = Math.cos(lockA) * R
  const byp = Math.sin(lockA) * R
  c.save()
  c.translate(cx, cy)
  c.scale(mirror, 1)
  rotAt(c, bxp, byp, swing * mirror)
  const a0 = PI * 0.56
  const span = PI * 0.7
  const band = (from: number, to: number): void => {
    c.beginPath()
    c.arc(0, 0, R, from, to)
    stroke(c, '#20242B', 11.5, 'butt')
    c.beginPath()
    c.arc(0, 0, R, from, to)
    stroke(c, chrome(c, -R, R), 8, 'butt')
    c.beginPath()
    c.arc(0, 0, R - 2.2, from, to)
    stroke(c, 'rgba(255,255,255,0.5)', 1, 'butt')
  }
  drop(s, 0.35, 8, 4)
  band(a0 + span + 0.02, a0 + TAU - 0.02)
  noShadow(c)
  const hx = Math.cos(a0) * R
  const hy = Math.sin(a0) * R
  c.save()
  rotAt(c, hx, hy, -open * 0.95)
  band(a0, a0 + span)
  c.strokeStyle = 'rgba(30,34,40,0.55)'
  c.lineWidth = 1
  c.beginPath()
  for (let i = 1; i < 7; i += 1) {
    const a = a0 + (span * i) / 7
    c.moveTo(Math.cos(a) * (R - 3.4), Math.sin(a) * (R - 3.4))
    c.lineTo(Math.cos(a) * (R + 3.4), Math.sin(a) * (R + 3.4))
  }
  c.stroke()
  c.restore()
  circ(c, hx, hy, 3.4)
  fill(c, chrome(c, hy - 3.4, hy + 3.4))
  c.beginPath()
  c.arc(0, 0, R + 1.6, PI * 1.12, PI * 1.42)
  stroke(c, 'rgba(255,255,255,0.8)', 1.6)
  c.save()
  c.translate(bxp, byp)
  c.rotate(lockA + PI / 2)
  drop(s, 0.35, 5, 2)
  rr(c, -12, -9, 24, 18, 4)
  fill(c, chrome(c, -9, 9))
  noShadow(c)
  rr(c, -12, -9, 24, 18, 4)
  stroke(c, '#20242B', 1.4)
  circ(c, 0, -1, 2.6)
  fill(c, '#20242B')
  rr(c, -0.9, -1, 1.8, 5.4, 0.9)
  fill(c, '#20242B')
  c.restore()
  c.restore()
}

add({
  id: 'pk-law-cuffs',
  name: '法网难逃',
  box: [200, 175],
  at: [0.5, 0.28],
  kw: '手铐 拘留 逮捕 犯罪 抓获 法网 落网',
  note: '手铐从上面掉下来晃两下，两个环「咔、咔」依次锁上并闪一下火花，下方出现「法网难逃」',
  params: [pText('text', '文字', '法网难逃'), pColor('accent', '下划线色', '#D7192D')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const accent = s.col('accent', '#D7192D')
    const fu = s.still ? 1 : seg(t, 0, 0.6)
    const yy = lerp(-120, 0, ease.bounce(fu))
    const sw = s.still ? 0 : 0.16 * Math.exp(-1.2 * t) * Math.sin(t * TAU * 1.1)
    const shut = (t0: number): number => (s.still ? 0 : Math.max(-0.15, 1 - ease.back(seg(t, t0, t0 + 0.12), 2.4)))
    const R = 26
    c.save()
    c.globalAlpha *= c01(fu * 4)
    c.translate(0, yy - 4)
    // 链子
    c.save()
    c.translate(0, -6)
    c.rotate(sw * 0.4)
    drop(s, 0.3, 5, 2)
    for (const x of [-12, 12]) {
      ell(c, x, 0, 8.6, 5)
      stroke(c, '#20242B', 6)
      ell(c, x, 0, 8.6, 5)
      stroke(c, chrome(c, -5, 5), 3.6)
    }
    noShadow(c)
    rr(c, -7, -2.2, 14, 4.4, 2.2)
    fill(c, chrome(c, -2.2, 2.2))
    rr(c, -7, -2.2, 14, 4.4, 2.2)
    stroke(c, '#20242B', 1)
    c.restore()
    cuff(s, -40, 22, R, shut(0.62), 1, sw)
    cuff(s, 40, 22, R, shut(0.82), -1, sw)
    c.restore()
    if (!s.still) {
      sparks(s, { n: 8, x: -58, y: 3 + yy, t0: 0.72, dur: 0.35, r0: 4, r1: 22, size: 2.4, colors: ['#FFFFFF', '#FFE08A'], kind: 'line', seed: 3 })
      sparks(s, { n: 8, x: 58, y: 3 + yy, t0: 0.92, dur: 0.35, r0: 4, r1: 22, size: 2.4, colors: ['#FFFFFF', '#FFE08A'], kind: 'line', seed: 5 })
    }
    const te = s.still ? 1 : ease.out3(seg(t, 1.0, 1.35))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      c.translate(0, (1 - te) * 12)
      text(s, s.str('text', '法网难逃'), 0, 74, { size: 30, font: F.song, weight: 900, fill: '#FFFFFF', st: [[NAVY_LO, 8]], sh: ['rgba(0,0,0,0.4)', 8, 3], sp: 6, maxW: 190 })
      rr(c, -42 * te, 94, 84 * te, 3.2, 1.6)
      fill(c, accent)
      c.restore()
    }
  }
})

add({
  id: 'pk-law-evidence',
  name: '关键证据',
  box: [190, 205],
  at: [0.5, 0.3],
  kw: '证据 证物 物证 聊天记录 截图 留证 取证',
  note: '透明证物袋晃着落下来（里面是一部聊天记录的手机），「咔嚓」闪光拍照、取景框一闪，下方弹出「关键证据」',
  params: [pText('text', '标签', '关键证据'), pText('num', '编号', '01')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const fu = s.still ? 1 : seg(t, 0, 0.5)
    const yy = lerp(-150, 0, ease.out3(fu))
    const tt = Math.max(0, t - 0.35)
    const rot = s.still ? rad(-4) : rad(-4) + (rad(-26) - rad(-4)) * Math.exp(-3 * tt) * Math.cos(tt * TAU * 1.2)
    const BW = 116
    const BH = 140
    const top = -84
    c.save()
    c.globalAlpha *= c01(fu * 3)
    c.translate(0, yy)
    rotAt(c, 0, top, rot)
    const bag = (): void => rr(c, -BW / 2, top, BW, BH, 6)
    drop(s, 0.3, 12, 6)
    bag()
    fill(c, 'rgba(235,242,250,0.16)')
    noShadow(c)
    // 袋子里的手机：聊天记录
    c.save()
    c.translate(0, top + 78)
    c.rotate(rad(6))
    rr(c, -25, -42, 50, 84, 8)
    fill(c, '#15171C')
    rr(c, -22, -37, 44, 74, 4)
    fill(c, lg(c, 0, -37, 0, 37, '#EEF0F4', '#DCE0E8'))
    const msgs: Array<[number, number, number, boolean]> = [
      [-18, -32, 24, false],
      [-4, -21, 22, true],
      [-18, -10, 30, false],
      [-2, 1, 20, true],
      [-18, 12, 18, false],
      [-8, 23, 26, true]
    ]
    for (const [mx, my, mw, me] of msgs) {
      rr(c, mx, my, mw, 7.5, 3)
      fill(c, me ? '#95EC69' : '#FFFFFF')
    }
    c.restore()
    // 塑料的反光和褶皱
    c.save()
    bag()
    c.clip()
    c.fillStyle = lg(c, -BW / 2, top, BW / 2, top + BH, 'rgba(255,255,255,0.34)', 'rgba(255,255,255,0.04)', [0.62, 'rgba(255,255,255,0.2)'], 'rgba(255,255,255,0.02)')
    c.fillRect(-BW / 2, top, BW, BH)
    c.strokeStyle = 'rgba(255,255,255,0.45)'
    c.lineWidth = 1.4
    c.beginPath()
    c.moveTo(-BW / 2 + 10, top + 40)
    c.quadraticCurveTo(-10, top + 62, -BW / 2 + 16, top + 120)
    c.moveTo(BW / 2 - 14, top + 50)
    c.quadraticCurveTo(BW / 2 - 30, top + 92, BW / 2 - 8, top + 130)
    c.stroke()
    // 红色封条
    c.fillStyle = lg(c, 0, top, 0, top + 24, '#E3283B', '#B10F22')
    c.fillRect(-BW / 2, top, BW, 24)
    c.restore()
    bag()
    stroke(c, 'rgba(255,255,255,0.75)', 1.6)
    text(s, 'EVIDENCE', -BW / 2 + 9, top + 12.5, { size: 12, font: F.cond, weight: 700, fill: '#FFFFFF', sp: 1.6, align: 'left', maxW: 70 })
    rr(c, BW / 2 - 33, top + 5, 25, 15, 3)
    fill(c, 'rgba(255,255,255,0.92)')
    text(s, '证物', BW / 2 - 20.5, top + 12.8, { size: 10, font: F.hei, weight: 900, fill: '#B10F22' })
    c.save()
    c.setLineDash([3, 2])
    c.strokeStyle = 'rgba(255,255,255,0.7)'
    c.lineWidth = 1.2
    c.beginPath()
    c.moveTo(-BW / 2 + 4, top + 29)
    c.lineTo(BW / 2 - 4, top + 29)
    c.moveTo(-BW / 2 + 4, top + 32.5)
    c.lineTo(BW / 2 - 4, top + 32.5)
    c.stroke()
    c.restore()
    rr(c, -BW / 2 + 10, top + BH - 28, BW - 20, 20, 3)
    fill(c, 'rgba(255,255,255,0.93)')
    text(s, `No.${s.str('num', '01')}`, -BW / 2 + 16, top + BH - 18, { size: 11, font: F.mono, weight: 700, fill: INK, align: 'left', maxW: 50 })
    line(c, -BW / 2 + 66, top + BH - 18, 34, 'rgba(30,36,51,0.3)', 2)
    c.restore()
    // 闪光 + 取景框
    const fl = s.still ? 1 : seg(t, 0.95, 1.3)
    if (fl > 0 && fl < 1) {
      c.save()
      c.globalAlpha *= (1 - fl) * 0.9
      circ(c, 0, -12, 140)
      fill(c, rg(c, 0, -12, 0, 140, 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)'))
      c.restore()
    }
    const vf = s.still ? 1 : seg(t, 0.85, 1.35)
    if (vf > 0 && vf < 1) {
      const m = lerp(24, 10, ease.out3(vf))
      const x0 = -BW / 2 - m
      const x1 = BW / 2 + m
      const y0 = top - m
      const y1 = top + BH + m
      c.save()
      c.globalAlpha *= Math.sin(vf * PI)
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = 3
      c.lineCap = 'round'
      c.beginPath()
      for (const [x, y, dx, dy] of [
        [x0, y0, 1, 1],
        [x1, y0, -1, 1],
        [x0, y1, 1, -1],
        [x1, y1, -1, -1]
      ]) {
        c.moveTo(x, y + dy * 16)
        c.lineTo(x, y)
        c.lineTo(x + dx * 16, y)
      }
      c.stroke()
      c.restore()
    }
    const le = s.still ? 1 : ease.back(seg(t, 1.05, 1.35), 2)
    if (le > 0) {
      c.save()
      scaleAt(c, 0, top + BH + 24, Math.max(0.001, le))
      const pill = (): void => rrc(c, 0, top + BH + 24, 120, 34, 17)
      cut(s, pill, { w: 3.5, blur: 8, oy: 3 })
      pill()
      fill(c, lg(c, 0, top + BH + 7, 0, top + BH + 41, '#E3283B', '#A80C1E'))
      text(s, s.str('text', '关键证据'), 0, top + BH + 24.5, { size: 18, font: F.song, weight: 900, fill: '#FFFFFF', sp: 4, maxW: 100 })
      c.restore()
    }
  }
})

add({
  id: 'pk-law-shield',
  name: '依法维权',
  box: [180, 205],
  at: [0.5, 0.28],
  kw: '维权 盾牌 保护 权益 安全 防护 守护 保障',
  note: '金色盾牌轮廓转一圈画出来，藏青从下往上灌满，再一笔勾出对勾；下方飘带写「依法维权」，盾面隔一会儿过一道光',
  params: [pText('text', '飘带文字', '依法维权')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const cy = -18
    const W = 120
    const H = 142
    const sp = (): void => shield(c, 0, cy, W, H)
    const ou = s.still ? 1 : ease.io2(seg(t, 0, 0.6))
    const fu = s.still ? 1 : ease.out2(seg(t, 0.35, 0.85))
    const ku = s.still ? 1 : ease.out3(seg(t, 0.8, 1.1))
    // 玻璃底（透明的盾）
    c.save()
    c.globalAlpha *= c01(ou * 3)
    drop(s, 0.3, 14, 6)
    sp()
    fill(c, 'rgba(12,24,52,0.32)')
    noShadow(c)
    c.restore()
    if (fu > 0) {
      const level = lerp(cy + H / 2, cy - H / 2, fu)
      c.save()
      sp()
      c.clip()
      c.fillStyle = lg(c, 0, cy - H / 2, 0, cy + H / 2, NAVY_HI, NAVY, NAVY_LO)
      c.fillRect(-W, level, W * 2, H * 2)
      c.fillStyle = 'rgba(160,200,255,0.35)'
      c.fillRect(-W, level, W * 2, 2)
      c.restore()
      if (fu >= 1) gloss(s, sp, cy - H / 2, cy, 0.22)
    }
    // 金边：转一圈画出来
    c.save()
    c.beginPath()
    c.moveTo(0, cy)
    c.arc(0, cy, 220, -PI / 2, -PI / 2 + ou * TAU)
    c.closePath()
    c.clip()
    glow(s, 'rgba(255,214,120,0.6)', 8)
    sp()
    stroke(c, gold(c, cy - H / 2, cy + H / 2), 7)
    noShadow(c)
    shield(c, 0, cy + 3, W * 0.82, H * 0.8)
    stroke(c, 'rgba(243,210,122,0.6)', 1.4)
    c.restore()
    if (ku > 0) {
      const ck = checkPts(0, cy + 4, 56)
      c.save()
      glow(s, 'rgba(255,214,120,0.8)', 10)
      trim(c, ck, ku)
      stroke(c, '#FFFFFF', 10)
      c.restore()
    }
    if (s.still || t > 1.2) glint(s, sp, seg(s.ph(2.6, 0.25), 0, 0.45), 90, 16, 0.45)
    const re = s.still ? 1 : ease.back(seg(t, 0.9, 1.2), 1.8)
    if (re > 0) {
      const ry = cy + H / 2 + 8
      c.save()
      scaleAt(c, 0, ry, Math.max(0.001, re))
      for (const d of [-1, 1]) {
        poly(c, [d * 62, ry - 8, d * 92, ry - 8, d * 80, ry + 6, d * 92, ry + 20, d * 62, ry + 20])
        fill(c, lg(c, 0, ry - 8, 0, ry + 20, '#1A2F5C', NAVY_LO))
        poly(c, [d * 62, ry + 12, d * 74, ry + 12, d * 62, ry + 20])
        fill(c, '#060D20')
      }
      const band = (): void => rr(c, -74, ry - 16, 148, 30, 4)
      drop(s, 0.4, 10, 4)
      band()
      fill(c, lg(c, 0, ry - 16, 0, ry + 14, NAVY_HI, NAVY))
      noShadow(c)
      band()
      stroke(c, gold(c, ry - 16, ry + 14), 1.6)
      text(s, s.str('text', '依法维权'), 0, ry - 0.5, { size: 18, font: F.song, weight: 900, fill: gold(c, ry - 10, ry + 8), sp: 6, maxW: 128 })
      c.restore()
    }
  }
})

add({
  id: 'pk-law-scroll',
  name: '普法时间',
  box: [250, 120],
  at: [0.5, 0.2],
  kw: '卷轴 普法 法律知识 古风 书法 讲堂 课堂',
  note: '卷轴从中间向两边展开，米色宣纸上是毛笔大字「普法时间」，末尾落一方小红印',
  params: [pText('text', '大字', '普法时间'), pText('text2', '小印（1 字）', '法')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.25), 1.6)
    const ou = s.still ? 1 : ease.out3(seg(t, 0.22, 0.95))
    const half = lerp(6, 104, ou)
    const PH = 72
    c.save()
    scaleAt(c, 0, 0, Math.max(0.001, e))
    if (half > 7) {
      const sheet = (): void => rr(c, -half, -PH / 2, half * 2, PH, 2)
      drop(s, 0.4, 12, 6)
      sheet()
      fill(c, lg(c, 0, -PH / 2, 0, PH / 2, '#FBF5E4', '#F1E5C6', '#E4D3A8'))
      noShadow(c)
      c.save()
      sheet()
      c.clip()
      c.fillStyle = 'rgba(150,120,60,0.07)'
      for (let i = 0; i < 30; i += 1) c.fillRect(-104 + rnd(i, 3) * 208, -PH / 2, 0.8 + rnd(i, 4) * 1.6, PH)
      rr(c, -96, -PH / 2 + 6, 192, PH - 12, 1)
      stroke(c, 'rgba(176,42,42,0.55)', 1)
      rr(c, -93, -PH / 2 + 9, 186, PH - 18, 1)
      stroke(c, 'rgba(176,42,42,0.3)', 0.6)
      text(s, s.str('text', '普法时间'), -8, 1, { size: 40, font: F.brush, weight: 400, fill: '#1A1A1A', sp: 4, maxW: 150 })
      rr(c, 68, 6, 17, 17, 2)
      fill(c, SEAL)
      text(s, [...s.str('text2', '法')][0] ?? '', 76.5, 15, { size: 12.5, font: F.song, weight: 900, fill: '#FFF4EC' })
      c.restore()
      // 两侧卷着的阴影
      for (const d of [-1, 1]) {
        rr(c, d > 0 ? half - 10 : -half, -PH / 2, 10, PH, 0)
        fill(c, lg(c, d * (half - 10), 0, d * half, 0, 'rgba(0,0,0,0)', 'rgba(90,60,20,0.22)'))
      }
    }
    // 两根轴
    for (const d of [-1, 1]) {
      const x = d * (half + 5)
      drop(s, 0.4, 8, 4)
      rr(c, x - 6.5, -44, 13, 88, 5)
      fill(c, lg(c, x - 6.5, 0, x + 6.5, 0, '#3A1C0A', '#9C5A28', '#C98A4E', '#5A2E12'))
      noShadow(c)
      for (const y of [-52, 44]) {
        rr(c, x - 8.5, y, 17, 8, 3)
        fill(c, gold(c, 0, 0, x - 8.5, x + 8.5))
      }
      for (const y of [-59, 52]) {
        rr(c, x - 4.5, y, 9, 7, 3)
        fill(c, lg(c, x - 4.5, 0, x + 4.5, 0, '#3A1C0A', '#8A4A1E', '#3A1C0A'))
      }
    }
    c.restore()
  }
})

/** 一枝金色月桂。side = 1 左枝（向左上长）/ -1 右枝；u 0..1 = 长到哪 */
function laurel(s: S, cx: number, cy: number, r: number, side: 1 | -1, u: number): void {
  if (u <= 0) return
  const c = s.c
  const span = 2.05
  const a0 = PI / 2 + side * 0.3
  const at = (k: number): number => a0 + side * span * k
  const P = (a: number): Pt => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.86]
  c.beginPath()
  const steps = 24
  for (let i = 0; i <= steps; i += 1) {
    const p = P(at((i / steps) * u))
    if (i === 0) c.moveTo(p[0], p[1])
    else c.lineTo(p[0], p[1])
  }
  stroke(c, gold(c, cy - r, cy + r), 2.2)
  const n = 9
  for (let i = 0; i < n; i += 1) {
    const k = (i + 0.6) / (n + 0.4)
    const g = c01((u - k) / 0.12)
    if (g <= 0) continue
    const a = at(k)
    const [px, py] = P(a)
    const ta = Math.atan2(Math.cos(a) * 0.86 * side, -Math.sin(a) * side)
    const sz = ease.back(g, 2) * (1 - k * 0.32)
    for (const o of [-0.62, 0.62]) {
      const la = ta + o
      c.save()
      c.translate(px + Math.cos(la) * 7 * sz, py + Math.sin(la) * 7 * sz)
      c.rotate(la)
      c.beginPath()
      c.ellipse(0, 0, Math.max(0.01, 9.5 * sz), Math.max(0.01, 3.8 * sz), 0, 0, TAU)
      fill(c, lg(c, -9, -3, 9, 3, '#8A6420', '#F6E27A', '#C99A2E'))
      c.beginPath()
      c.moveTo(-8 * sz, 0)
      c.lineTo(8 * sz, 0)
      stroke(c, 'rgba(110,74,18,0.5)', 0.7)
      c.restore()
    }
  }
  if (u >= 1) {
    const [px, py] = P(at(1))
    c.save()
    c.translate(px, py)
    c.rotate(Math.atan2(Math.cos(at(1)) * 0.86 * side, -Math.sin(at(1)) * side))
    c.beginPath()
    c.ellipse(5, 0, 8, 3.2, 0, 0, TAU)
    fill(c, lg(c, -3, 0, 13, 0, '#C99A2E', '#FFF3B0'))
    c.restore()
  }
}

add({
  id: 'pk-law-verdict',
  name: '判决结果',
  box: [220, 175],
  at: [0.5, 0.24],
  kw: '判决 胜诉 结果 宣判 赢了 维权成功 月桂 荣誉',
  note: '「判决结果」小字先出，结果大字上下两半合拢亮出来，两侧金色月桂枝一片片长满，最后闪一下光',
  params: [pText('text', '结果', '胜诉'), pText('text2', '眉题', '判决结果')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const ke = s.still ? 1 : ease.out3(seg(t, 0, 0.35))
    const ru = s.still ? 1 : ease.out3(seg(t, 0.3, 0.7))
    const lu = s.still ? 1 : ease.out2(seg(t, 0.4, 1.3))
    const cy = 8
    c.save()
    c.globalAlpha *= ru
    circ(c, 0, cy, 104)
    fill(c, rg(c, 0, cy, 6, 104, 'rgba(255,214,120,0.32)', 'rgba(255,214,120,0.08)', 'rgba(255,214,120,0)'))
    c.restore()
    drop(s, 0.35, 6, 3)
    laurel(s, 0, cy, 80, 1, lu)
    laurel(s, 0, cy, 80, -1, lu)
    noShadow(c)
    if (ke > 0) {
      c.save()
      c.globalAlpha *= ke
      text(s, s.str('text2', '判决结果'), 0, -50 + (1 - ke) * 8, { size: 15, font: F.song, weight: 900, fill: gold(c, -58, -42), st: [[NAVY_LO, 5]], sp: 8, maxW: 120 })
      for (const d of [-1, 1]) {
        rr(c, d > 0 ? 54 : -54 - 22 * ke, -51, 22 * ke, 1.6, 0.8)
        fill(c, gold(c, 0, 0, -76, 76))
      }
      c.restore()
    }
    if (ru > 0) {
      const str = s.str('text', '胜诉')
      for (const half of [-1, 1]) {
        c.save()
        c.beginPath()
        c.rect(-130, half < 0 ? cy - 70 : cy, 260, 70)
        c.clip()
        c.translate(0, half * (1 - ru) * 24)
        text(s, str, 0, cy, {
          size: 66,
          font: F.song,
          weight: 900,
          fill: lg(c, 0, cy - 32, 0, cy + 34, '#FFF6D2', '#F3D27A', '#B8862B'),
          st: [[NAVY_LO, 10]],
          sh: ['rgba(0,0,0,0.45)', 12, 5],
          sp: 8,
          maxW: 140
        })
        c.restore()
      }
      const fl = s.still ? 0 : 1 - seg(t, 0.3, 0.8)
      if (fl > 0) {
        c.save()
        c.globalAlpha *= fl
        glow(s, '#FFFFFF', 10)
        rr(c, -96, cy - 1.2, 192, 2.4, 1.2)
        fill(c, '#FFFFFF')
        c.restore()
      }
    }
    if (lu >= 1 || s.still) {
      twinkle(s, 62, -36, 6.5, '#FFF3B0', 1.4, 0.1)
      twinkle(s, -66, -26, 5, '#FFFFFF', 1.7, 0.5)
      twinkle(s, 0, 66, 4.5, '#FFF3B0', 1.2, 0.8)
    }
  }
})

add({
  id: 'pk-law-hourglass',
  name: '诉讼时效',
  box: [240, 155],
  at: [0.5, 0.26],
  kw: '时效 期限 沙漏 时间 截止 诉讼时效 三年 有效期',
  note: '沙漏被翻过来，沙子顺着片段时长一直往下漏（上面越来越少、下面越堆越高），右边是「诉讼时效 3 年」',
  params: [pText('text', '标题', '诉讼时效'), pText('text2', '时长', '3 年')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const q = s.still ? 0.45 : c01((s.rt - 0.35) / Math.max(0.6, s.d - 0.8))
    const flip = s.still ? 1 : ease.out3(seg(t, 0, 0.38))
    const hx = -58
    c.save()
    c.translate(hx, 0)
    c.rotate((1 - flip) * PI)
    const glass = (): void => {
      c.beginPath()
      c.moveTo(-30, -56)
      c.bezierCurveTo(-30, -26, -6, -14, -4, 0)
      c.bezierCurveTo(-6, 14, -30, 26, -30, 56)
      c.lineTo(30, 56)
      c.bezierCurveTo(30, 26, 6, 14, 4, 0)
      c.bezierCurveTo(6, -14, 30, -26, 30, -56)
      c.closePath()
    }
    drop(s, 0.35, 12, 5)
    glass()
    fill(c, 'rgba(220,235,255,0.14)')
    noShadow(c)
    const sand = lg(c, 0, -56, 0, 56, '#F7DC8C', '#E9B955', '#C98E2E')
    c.save()
    glass()
    c.clip()
    const level = lerp(-44, -2, q)
    if (q < 1) {
      c.beginPath()
      c.moveTo(-40, level)
      c.quadraticCurveTo(0, level + 7 * (1 - q), 40, level)
      c.lineTo(40, 0)
      c.lineTo(-40, 0)
      c.closePath()
      fill(c, sand)
    }
    const h = lerp(5, 42, q)
    c.beginPath()
    c.moveTo(-40, 56)
    c.lineTo(-40, 56 - h * 0.3)
    c.quadraticCurveTo(0, 56 - h * 1.3, 40, 56 - h * 0.3)
    c.lineTo(40, 56)
    c.closePath()
    fill(c, sand)
    if (q > 0 && q < 1 && flip >= 1) {
      rr(c, -0.9, -1, 1.8, 57 - h, 0.9)
      fill(c, '#E9B955')
      for (let i = 0; i < 6; i += 1) {
        const y = -1 + ((s.t * 2.2 + i / 6) % 1) * (57 - h)
        circ(c, (rnd(i, 3) - 0.5) * 1.6, y, 0.9)
        fill(c, '#FFF0B8')
      }
    }
    c.restore()
    glass()
    stroke(c, 'rgba(255,255,255,0.75)', 1.6)
    c.beginPath()
    c.moveTo(-24, -48)
    c.bezierCurveTo(-24, -30, -12, -20, -8, -10)
    stroke(c, 'rgba(255,255,255,0.7)', 2.2)
    // 木框
    for (const x of [-33, 33]) {
      rr(c, x - 2.2, -58, 4.4, 116, 2)
      fill(c, lg(c, x - 2.2, 0, x + 2.2, 0, '#5A2E12', '#C98A4E', '#5A2E12'))
    }
    for (const y of [-66, 56]) {
      drop(s, 0.3, 6, 3)
      rr(c, -40, y, 80, 10, 4)
      fill(c, lg(c, 0, y, 0, y + 10, '#C98A4E', '#7A4219'))
      noShadow(c)
      rr(c, -40, y + (y < 0 ? 8 : 0), 80, 2, 1)
      fill(c, gold(c, 0, 0, -40, 40))
    }
    c.restore()
    // 右边的标签
    const le = s.still ? 1 : ease.out3(seg(t, 0.25, 0.6))
    if (le > 0) {
      c.save()
      c.globalAlpha *= le
      c.translate((1 - le) * -20, 0)
      const card = (): void => rrc(c, 52, 0, 124, 80, 12)
      navy(s, card, -40, 40)
      text(s, s.str('text', '诉讼时效'), 52, -16, { size: 17, font: F.song, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 106 })
      rr(c, 30, -2, 44, 1.2, 0.6)
      fill(c, 'rgba(243,210,122,0.6)')
      text(s, s.str('text2', '3 年'), 52, 18, { size: 28, font: F.song, weight: 900, fill: gold(c, 4, 32), maxW: 106 })
      c.restore()
    }
  }
})

/** 老式电话听筒（竖着，听筒在上、话筒在下，把手弯向左） */
function receiver(s: S, col: string): void {
  const c = s.c
  const body = lg(c, -10, -50, 30, 50, shade(col, 0.35), col, shade(col, -0.35))
  drop(s, 0.4, 10, 5)
  c.beginPath()
  c.arc(36, 0, 44, PI * 0.64, PI * 1.36)
  stroke(c, body, 15)
  noShadow(c)
  for (const d of [-1, 1]) {
    c.save()
    c.translate(24, d * 42)
    c.rotate(d * 0.42)
    drop(s, 0.35, 8, 4)
    rrc(c, 0, 0, 32, 19, 9)
    fill(c, body)
    noShadow(c)
    rrc(c, 2, d * 4, 24, 6, 3)
    fill(c, rgba(shade(col, -0.5), 0.6))
    c.restore()
  }
  c.beginPath()
  c.arc(36, 0, 40, PI * 0.82, PI * 1.18)
  stroke(c, 'rgba(255,255,255,0.55)', 2.4)
}

add({
  id: 'pk-law-hotline',
  name: '法律援助热线',
  box: [250, 120],
  at: [0.5, 0.74],
  kw: '热线 电话 12348 法律援助 咨询 求助 拨打',
  note: '红色听筒一阵阵响铃抖动、两边冒出声波，号码一位一位亮起来。默认是法律援助热线 12348，号码和标题都能改',
  params: [pText('text', '标题', '法律援助热线'), pText('num', '号码', '12348'), pColor('accent', '听筒色', '#E0263A')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const col = s.col('accent', '#E0263A')
    const e = ease.out3(s.in(0.35))
    const ringing = !s.still && t > 0.3 && (t - 0.3) % 1.2 < 0.7
    const jit = ringing ? Math.sin(t * 62) * 0.13 : 0
    c.save()
    c.globalAlpha *= e
    const card = (): void => rrc(c, 30, 0, 176, 86, 16)
    navy(s, card, -43, 43)
    text(s, s.str('text', '法律援助热线'), 30, -22, { size: 15, font: F.song, weight: 900, fill: gold(c, -30, -14), sp: 3, maxW: 150 })
    const num = s.str('num', '12348')
    chars(s, num, 30, 14, { size: 40, font: F.cond, weight: 700, fill: '#FFFFFF', sp: 3, maxW: 150 }, (i) => {
      const u = s.still ? 1 : seg(t, 0.3 + i * 0.1, 0.45 + i * 0.1)
      return { a: lerp(0.18, 1, u), y: (1 - ease.out3(u)) * 4, fill: u >= 1 ? '#FFFFFF' : '#9FB4E0' }
    })
    c.restore()
    // 听筒（压在卡片左边，伸出去一点）
    c.save()
    c.globalAlpha *= e
    c.translate(-78, 0)
    c.rotate(rad(-28) + jit)
    c.translate(-14, 0)
    receiver(s, col)
    c.restore()
    if (ringing) {
      const ph = ((t - 0.3) % 1.2) / 0.7
      c.save()
      c.globalAlpha *= Math.sin(ph * PI)
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = 3
      c.lineCap = 'round'
      for (const r of [16, 26]) {
        c.beginPath()
        c.arc(-108, -34, r, -PI * 0.95, -PI * 0.55)
        c.stroke()
      }
      c.restore()
    }
  }
})

add({
  id: 'pk-law-void',
  name: '霸王条款无效',
  box: [220, 170],
  at: [0.5, 0.28],
  kw: '霸王条款 无效 不合理 格式条款 合同陷阱 消费者 概不退换',
  note: '合同里那条不合理的条款先被标黄，一道红线划掉，再「啪」地盖上「无效」红章，纸面跟着一震',
  params: [pText('text', '标题', '霸王条款'), pText('text2', '条款', '本店商品概不退换'), pText('text3', '章字', '无效')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    const hit = 1.0
    const shake = s.still ? 0 : (1 - seg(t, hit, hit + 0.3)) * (t >= hit ? Math.sin(t * 80) * 2.4 : 0)
    const pw = 186
    const ph = 122
    c.save()
    c.globalAlpha *= e
    c.translate(shake, (1 - e) * 16)
    c.rotate(rad(2))
    const card = (): void => rr(c, -pw / 2, -ph / 2, pw, ph, 6)
    paper(s, card, -ph / 2, ph / 2)
    rr(c, -pw / 2, -ph / 2, 6, ph, 3)
    fill(c, SEAL)
    text(s, s.str('text', '霸王条款'), -pw / 2 + 18, -ph / 2 + 18, { size: 15, font: F.song, weight: 900, fill: INK, align: 'left', sp: 2, maxW: 120 })
    line(c, -pw / 2 + 18, -20, pw - 40)
    const hy = 2
    const hu = s.still ? 1 : ease.out2(seg(t, 0.25, 0.5))
    if (hu > 0) {
      rr(c, -pw / 2 + 14, hy - 9, (pw - 30) * hu, 18, 3)
      fill(c, 'rgba(255,214,60,0.8)')
    }
    text(s, s.str('text2', '本店商品概不退换'), -pw / 2 + 18, hy + 0.5, { size: 14, font: F.song, weight: 900, fill: INK, align: 'left', maxW: pw - 40 })
    line(c, -pw / 2 + 18, 24, pw - 40)
    line(c, -pw / 2 + 18, 38, (pw - 40) * 0.55)
    const su = s.still ? 1 : ease.io2(seg(t, 0.55, 0.85))
    if (su > 0) {
      const pts = wobble(bez([-pw / 2 + 12, hy + 2], [-20, hy - 3], [30, hy + 4], [pw / 2 - 12, hy - 1], 24), 0.8, 6)
      c.save()
      glow(s, 'rgba(215,25,45,0.5)', 4)
      trim(c, pts, su)
      stroke(c, '#D7192D', 3.8)
      c.restore()
    }
    c.restore()
    const pu = s.still ? 1 : seg(t, hit - 0.12, hit + 0.06)
    if (pu > 0) {
      c.save()
      c.globalAlpha *= c01(pu * 2) * 0.93
      c.translate(46, 32)
      c.rotate(rad(-14))
      c.scale(lerp(2.3, 1, ease.in2(pu)), lerp(2.3, 1, ease.in2(pu)))
      const box = (): void => rrc(c, 0, 0, 92, 44, 4)
      box()
      stroke(c, '#D7192D', 4)
      rrc(c, 0, 0, 82, 34, 2)
      stroke(c, '#D7192D', 1.4)
      text(s, s.str('text3', '无效'), 0, 1.5, { size: 26, font: F.song, weight: 900, fill: '#D7192D', sp: 10, maxW: 74 })
      c.restore()
    }
  }
})

add({
  id: 'pk-law-redline',
  name: '法律红线',
  box: [250, 135],
  at: [0.5, 0.3],
  kw: '红线 底线 不可逾越 禁区 法律底线 警戒 边界',
  note: '两根金属立柱之间拉出一道发光的红线，光点沿着线流动、红线一明一暗地脉动；上面「法律红线」，下面「不可逾越」',
  params: [pText('text', '标题', '法律红线'), pText('text2', '小字', '不可逾越'), pColor('accent', '线色', '#FF2638')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const red = s.col('accent', '#FF2638')
    const pe = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    const lu = s.still ? 1 : ease.io2(seg(t, 0.3, 0.7))
    const pulse = s.still ? 1 : 0.72 + 0.28 * Math.sin(t * TAU * 1.4)
    const ly = 6
    const X = 104
    for (const d of [-1, 1]) {
      const x = d * X
      c.save()
      c.globalAlpha *= pe
      c.translate(0, (1 - pe) * 20)
      ell(c, x, 44, 15, 4.5)
      fill(c, 'rgba(0,0,0,0.35)')
      rr(c, x - 4, ly, 8, 38, 3)
      fill(c, chrome(c, 0, 0, x - 4, x + 4))
      rr(c, x - 9, 38, 18, 6, 3)
      fill(c, lg(c, 0, 38, 0, 44, '#5A606A', '#1E2126'))
      circ(c, x, ly, 6.5)
      glow(s, rgba(red, 0.9 * pulse), 10)
      fill(c, rg(c, x - 2, ly - 2, 1, 7, '#FFFFFF', red, shade(red, -0.4)))
      noShadow(c)
      c.restore()
    }
    if (lu > 0) {
      const x1 = lerp(-X, X, lu)
      c.save()
      c.lineCap = 'round'
      c.globalAlpha *= 0.35 * pulse
      glow(s, red, 14)
      c.beginPath()
      c.moveTo(-X, ly)
      c.lineTo(x1, ly)
      stroke(c, red, 10)
      c.restore()
      c.save()
      glow(s, rgba(red, 0.9), 8)
      c.beginPath()
      c.moveTo(-X, ly)
      c.lineTo(x1, ly)
      stroke(c, red, 3.4)
      noShadow(c)
      c.beginPath()
      c.moveTo(-X, ly)
      c.lineTo(x1, ly)
      stroke(c, 'rgba(255,255,255,0.85)', 1)
      c.restore()
      if (lu >= 1) {
        for (let i = 0; i < 4; i += 1) {
          const x = -X + (((s.still ? 0.2 : t * 0.55) + i / 4) % 1) * X * 2
          c.save()
          glow(s, '#FFFFFF', 8)
          ell(c, x, ly, 5, 1.8)
          fill(c, '#FFFFFF')
          c.restore()
        }
      }
    }
    const te = s.still ? 1 : ease.out3(seg(t, 0.55, 0.9))
    if (te > 0) {
      c.save()
      c.globalAlpha *= te
      c.translate(0, (1 - te) * -10)
      text(s, s.str('text', '法律红线'), 0, -30, { size: 32, font: F.song, weight: 900, fill: '#FFFFFF', st: [[shade(red, -0.6), 8]], sh: [rgba(red, 0.6), 14], sp: 6, maxW: 190 })
      c.restore()
      c.save()
      c.globalAlpha *= te
      text(s, s.str('text2', '不可逾越'), 0, 34, { size: 15, font: F.song, weight: 900, fill: red, st: [['#1A0508', 5]], sp: 10, maxW: 150 })
      c.restore()
    }
  }
})

add({
  id: 'pk-law-court',
  name: '庭审现场',
  box: [210, 205],
  at: [0.5, 0.26],
  kw: '法院 法庭 开庭 庭审 审判 司法 建筑',
  note: '台阶升起、六根立柱从中间往两边依次长高，横梁和山墙落下来，山墙里的天平亮起；下方牌子「庭审现场」',
  params: [pText('text', '牌子', '庭审现场')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    c.translate(0, -12)
    const marble = (x0: number, x1: number): CanvasGradient => lg(c, x0, 0, x1, 0, '#C9CFD8', '#FFFFFF', '#E4E8EE', '#AEB6C2')
    // 台阶
    const se = s.still ? 1 : ease.out3(seg(t, 0, 0.3))
    c.save()
    c.globalAlpha *= se
    c.translate(0, (1 - se) * 20)
    drop(s, 0.35, 10, 4)
    const steps: Array<[number, number]> = [
      [88, 58],
      [81, 51],
      [74, 44]
    ]
    for (const [hw, y] of steps) {
      rr(c, -hw, y, hw * 2, 7, 1.5)
      fill(c, lg(c, 0, y, 0, y + 7, '#F4F6F9', '#B9C0CB'))
    }
    noShadow(c)
    c.restore()
    // 立柱
    const xs = [-60, -36, -12, 12, 36, 60]
    xs.forEach((x, i) => {
      const g = s.still ? 1 : ease.out3(seg(t, 0.2 + Math.abs(i - 2.5) * 0.08, 0.5 + Math.abs(i - 2.5) * 0.08))
      if (g <= 0) return
      const topY = 44 - 66 * g
      rr(c, x - 7, topY, 14, 44 - topY, 1)
      fill(c, marble(x - 7, x + 7))
      c.fillStyle = 'rgba(120,130,145,0.35)'
      c.fillRect(x - 3, topY + 4, 0.9, 40 - topY - 4 + 0)
      c.fillRect(x + 2.2, topY + 4, 0.9, 40 - topY - 4 + 0)
      if (g > 0.85) {
        rr(c, x - 9.5, topY - 3, 19, 5, 1.5)
        fill(c, marble(x - 9.5, x + 9.5))
        rr(c, x - 9, 40, 18, 4, 1.2)
        fill(c, marble(x - 9, x + 9))
      }
    })
    // 横梁
    const be = s.still ? 1 : seg(t, 0.62, 0.85)
    if (be > 0) {
      c.save()
      c.globalAlpha *= c01(be * 3)
      c.translate(0, (1 - ease.bounce(be)) * -40)
      drop(s, 0.3, 8, 3)
      rr(c, -80, -34, 160, 12, 1.5)
      fill(c, lg(c, 0, -34, 0, -22, '#FFFFFF', '#C9CFD8'))
      noShadow(c)
      c.fillStyle = 'rgba(120,130,145,0.3)'
      for (let x = -76; x < 78; x += 8) c.fillRect(x, -26, 4, 3)
      c.restore()
    }
    // 山墙
    const pe = s.still ? 1 : seg(t, 0.78, 1.05)
    if (pe > 0) {
      c.save()
      c.globalAlpha *= c01(pe * 3)
      c.translate(0, (1 - ease.bounce(pe)) * -50)
      drop(s, 0.35, 10, 4)
      poly(c, [-88, -35, 88, -35, 0, -76])
      fill(c, lg(c, 0, -76, 0, -35, '#FFFFFF', '#D3D8E0'))
      noShadow(c)
      poly(c, [-70, -39, 70, -39, 0, -69])
      fill(c, lg(c, 0, -69, 0, -39, '#E8ECF1', '#C3CAD4'))
      const sh = s.still ? 0.8 : 0.5 + 0.5 * Math.sin(Math.max(0, t - 1.05) * TAU * 0.8)
      if (pe >= 1) {
        circ(c, 0, -50, 16)
        fill(c, rg(c, 0, -50, 0, 16, `rgba(255,214,120,${0.55 * sh})`, 'rgba(255,214,120,0)'))
      }
      scales(s, 0, -40, 0.24, 0)
      c.restore()
    }
    const ne = s.still ? 1 : ease.back(seg(t, 1.0, 1.3), 1.8)
    if (ne > 0) {
      c.save()
      scaleAt(c, 0, 90, Math.max(0.001, ne))
      const plate = (): void => rrc(c, 0, 90, 150, 36, 8)
      navy(s, plate, 72, 108)
      text(s, s.str('text', '庭审现场'), 0, 90.5, { size: 20, font: F.song, weight: 900, fill: gold(c, 78, 102), sp: 7, maxW: 128 })
      c.restore()
    }
  }
})

add({
  id: 'pk-law-fraud',
  name: '谨防诈骗',
  box: [190, 210],
  at: [0.78, 0.32],
  kw: '诈骗 反诈 电信诈骗 陌生来电 骗局 防骗 提醒 骗子',
  note: '手机一阵阵震动、屏幕上是「陌生来电」，随后一个大红禁止圈转一圈画出来压在上面，下方横幅「谨防诈骗」',
  params: [pText('text', '横幅', '谨防诈骗'), pText('text2', '来电显示', '陌生来电')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    c.translate(0, -8)
    const e = ease.out3(s.in(0.3))
    const banAt = 0.95
    const buzzing = !s.still && t < banAt + 0.3 && t % 0.9 < 0.5
    const jx = buzzing ? Math.sin(t * 84) * 2.2 : 0
    const jr = buzzing ? Math.sin(t * 84 + 1) * 0.035 : 0
    c.save()
    c.globalAlpha *= e
    c.translate(jx, (1 - e) * 20)
    c.rotate(jr)
    drop(s, 0.45, 14, 7)
    rr(c, -40, -84, 80, 150, 14)
    fill(c, lg(c, -40, 0, 40, 0, '#2A2D34', '#0F1013', '#2A2D34'))
    noShadow(c)
    rr(c, -36, -79, 72, 140, 10)
    fill(c, lg(c, 0, -79, 0, 61, '#2B3550', '#151A2A', '#0C0F18'))
    rrc(c, 0, -73, 22, 5, 2.5)
    fill(c, '#050608')
    circ(c, 0, -40, 15)
    fill(c, lg(c, 0, -55, 0, -25, '#8E95A3', '#5A606C'))
    text(s, '?', 0, -39, { size: 19, font: F.black, weight: 900, fill: '#FFFFFF' })
    text(s, s.str('text2', '陌生来电'), 0, -12, { size: 13, weight: 800, fill: '#FFFFFF', maxW: 64 })
    text(s, '归属地未知', 0, 3, { size: 8.5, weight: 600, fill: '#8E95A3' })
    const pr = s.still ? 0 : (t % 1.1) / 1.1
    for (const [x, col] of [
      [-17, '#FF3B30'],
      [17, '#34C759']
    ] as Array<[number, string]>) {
      if (x > 0 && !s.still) {
        c.save()
        c.globalAlpha *= 1 - pr
        circ(c, x, 40, 10 + pr * 9)
        stroke(c, col, 1.6)
        c.restore()
      }
      circ(c, x, 40, 10)
      fill(c, lg(c, 0, 30, 0, 50, shade(col, 0.2), shade(col, -0.15)))
      rrc(c, x, 40, 11, 4, 2)
      fill(c, '#FFFFFF')
    }
    c.restore()
    if (buzzing) {
      c.save()
      c.globalAlpha *= 0.85
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = 2.6
      c.lineCap = 'round'
      c.beginPath()
      for (const d of [-1, 1]) {
        for (const y of [-34, -18]) {
          c.moveTo(d * 48, y)
          c.lineTo(d * 56, y - 5)
          c.moveTo(d * 48, y + 8)
          c.lineTo(d * 56, y + 13)
        }
      }
      c.stroke()
      c.restore()
    }
    const bu = s.still ? 1 : ease.io2(seg(t, banAt, banAt + 0.35))
    if (bu > 0) {
      const cy = -10
      c.save()
      c.beginPath()
      c.moveTo(0, cy)
      c.arc(0, cy, 200, -PI * 0.75, -PI * 0.75 + bu * TAU)
      c.closePath()
      c.clip()
      drop(s, 0.4, 8, 3)
      circ(c, 0, cy, 64)
      stroke(c, '#FFFFFF', 16)
      noShadow(c)
      circ(c, 0, cy, 64)
      stroke(c, '#E5141F', 11)
      c.restore()
      const ku = s.still ? 1 : ease.out3(seg(t, banAt + 0.28, banAt + 0.45))
      if (ku > 0) {
        const a = Math.cos(PI / 4) * 64
        const p0: Pt = [-a, cy - a]
        const p1: Pt = [lerp(-a, a, ku), lerp(cy - a, cy + a, ku)]
        c.beginPath()
        c.moveTo(...p0)
        c.lineTo(...p1)
        stroke(c, '#FFFFFF', 16, 'butt')
        c.beginPath()
        c.moveTo(...p0)
        c.lineTo(...p1)
        stroke(c, '#E5141F', 11, 'butt')
      }
    }
    const re = s.still ? 1 : ease.back(seg(t, banAt + 0.3, banAt + 0.6), 1.8)
    if (re > 0) {
      c.save()
      scaleAt(c, 0, 90, Math.max(0.001, re))
      const band = (): void => rrc(c, 0, 90, 156, 36, 9)
      cut(s, band, { w: 4 })
      band()
      fill(c, lg(c, 0, 72, 0, 108, '#F2384A', '#B50E22'))
      text(s, s.str('text', '谨防诈骗'), 0, 90.5, { size: 21, font: F.song, weight: 900, fill: '#FFFFFF', sp: 7, maxW: 136 })
      c.restore()
    }
  }
})

/** 一枚金币（y = 顶面中心，厚 5） */
function coin(c: CanvasRenderingContext2D, x: number, y: number): void {
  c.beginPath()
  c.moveTo(x - 18, y)
  c.lineTo(x - 18, y + 5)
  c.ellipse(x, y + 5, 18, 6, 0, PI, 0, true)
  c.lineTo(x + 18, y)
  c.ellipse(x, y, 18, 6, 0, 0, PI, false)
  c.closePath()
  fill(c, lg(c, x - 18, 0, x + 18, 0, '#7A5418', '#E2B850', '#F6E27A', '#B8862B', '#6E4A12'))
  ell(c, x, y, 18, 6)
  fill(c, lg(c, x - 18, y - 6, x + 18, y + 6, '#FFF3B0', '#E2B850', '#B8862B'))
  ell(c, x, y, 12.5, 4)
  stroke(c, 'rgba(110,74,18,0.55)', 1)
}

add({
  id: 'pk-law-money',
  name: '依法赔偿',
  box: [200, 180],
  at: [0.5, 0.28],
  kw: '赔偿 赔款 金额 补偿 违约金 损失 钱 金币',
  note: '金币一枚枚落下来垒成三摞，上方金额跟着从 0 滚到目标数，下方牌子「依法赔偿」',
  params: [pText('text', '牌子', '依法赔偿'), pText('text2', '金额', '¥50000')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const xs = [-42, 0, 42]
    const counts = [4, 6, 8]
    const base = 46
    const order: Array<[number, number]> = []
    for (let r = 0; r < 8; r += 1) for (let i = 0; i < 3; i += 1) if (r < counts[i]) order.push([i, r])
    const dropAt = (k: number): number => 0.15 + k * 0.05
    c.save()
    c.globalAlpha *= 0.35 * c01(s.in(0.3) * 2)
    ell(c, 0, base + 12, 86, 9)
    fill(c, rg(c, 0, base + 12, 0, 86, 'rgba(0,0,0,0.9)', 'rgba(0,0,0,0)'))
    c.restore()
    for (let i = 0; i < 3; i += 1) {
      for (let r = 0; r < counts[i]; r += 1) {
        const k = order.findIndex(([a, b]) => a === i && b === r)
        const u = s.still ? 1 : seg(t, dropAt(k), dropAt(k) + 0.22)
        if (u <= 0) continue
        const y = base - r * 5 - 92 * (1 - ease.in2(u))
        c.save()
        c.globalAlpha *= c01(u * 4)
        if (r === 0) drop(s, 0.3, 6, 3)
        coin(c, xs[i], y)
        noShadow(c)
        c.restore()
      }
    }
    const last = dropAt(order.length - 1) + 0.22
    const nu = s.still ? 1 : ease.out3(seg(t, 0.2, last))
    const amount = countUp(s.str('text2', '¥50000'), nu)
    text(s, amount, 0, -38, { size: 36, font: F.cond, weight: 700, fill: lg(c, 0, -56, 0, -20, '#FFF6D2', '#F3D27A', '#B8862B'), st: [[NAVY_LO, 8]], sh: ['rgba(0,0,0,0.4)', 8, 3], maxW: 180 })
    if (nu >= 1) {
      twinkle(s, 66, -56, 6, '#FFF3B0', 1.3, 0.2)
      twinkle(s, -70, -30, 4.5, '#FFFFFF', 1.6, 0.6)
    }
    const le = s.still ? 1 : ease.back(seg(t, last - 0.1, last + 0.2), 1.8)
    if (le > 0) {
      c.save()
      scaleAt(c, 0, 76, Math.max(0.001, le))
      const plate = (): void => rrc(c, 0, 76, 140, 34, 8)
      navy(s, plate, 59, 93)
      text(s, s.str('text', '依法赔偿'), 0, 76.5, { size: 19, font: F.song, weight: 900, fill: gold(c, 64, 88), sp: 6, maxW: 120 })
      c.restore()
    }
  }
})

add({
  id: 'pk-law-lawyer',
  name: '律师说法',
  box: [230, 125],
  at: [0.36, 0.2],
  kw: '律师 说法 法律解读 专业 律师讲 普法',
  note: '藏青对话框从尾巴那里弹出来，左边金色徽章里一把小法槌，「律师说法」一个字一个字打出来，光标闪烁',
  params: [pText('text', '文字', '律师说法'), pText('text2', '小字', 'LAWYER TALK')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.back(s.in(0.38), 1.7)
    const x = -104
    const y = -36
    const w = 208
    const h = 72
    c.save()
    scaleAt(c, -70, 52, Math.max(0.001, e))
    const shape = (): void => bubble(c, x, y, w, h, 20, -74, 52, 18)
    navy(s, shape, y, y + h)
    circ(c, -72, 0, 24)
    fill(c, gold(c, -24, 24))
    circ(c, -72, 0, 20)
    fill(c, rg(c, -76, -6, 2, 22, NAVY_HI, NAVY_LO))
    c.save()
    c.translate(-72, 0)
    c.rotate(rad(-38))
    gavel(s, -10, 0, 0.3)
    c.restore()
    text(s, s.str('text2', 'LAWYER TALK'), -40, -17, { size: 9, font: F.cond, weight: 700, fill: '#F3D27A', align: 'left', sp: 2, maxW: 120 })
    const str = s.str('text', '律师说法')
    const list = [...str]
    const n = s.still ? list.length : Math.min(list.length, Math.floor(seg(t, 0.4, 0.4 + list.length * 0.12) * list.length + 0.0001))
    const shown = list.slice(0, n).join('')
    const tw = shown ? text(s, shown, -40, 8, { size: 28, font: F.song, weight: 900, fill: '#FFFFFF', align: 'left', maxW: 128 }) : 0
    const blink = s.still ? false : Math.floor(t * 2.4) % 2 === 0 || n < list.length
    if (blink) {
      rr(c, -40 + Math.min(tw, 128) + 3, -5, 2.6, 26, 1.3)
      fill(c, '#F3D27A')
    }
    c.restore()
  }
})

add({
  id: 'pk-law-qa',
  name: '法律问答',
  box: [240, 150],
  at: [0.5, 0.26],
  kw: '问答 提问 回答 Q&A 咨询 解答 能不能',
  note: '藏青问题卡先弹出来，米白答案卡从右边滑进来压在下面；问题和答案都能改',
  params: [pText('text', '问题', '能七天无理由退货吗？'), pText('text2', '答案', '可以，商品完好即可')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const qe = s.still ? 1 : ease.back(seg(t, 0.05, 0.4), 1.6)
    const ae = s.still ? 1 : ease.out3(seg(t, 0.6, 0.95))
    const fy = s.osc(2.6) * 1.6
    if (qe > 0) {
      c.save()
      scaleAt(c, -110, -34, Math.max(0.001, qe))
      c.translate(0, ae >= 1 ? fy : 0)
      const card = (): void => rr(c, -112, -62, 204, 54, 14)
      navy(s, card, -62, -8)
      circ(c, -88, -35, 15)
      fill(c, gold(c, -50, -20))
      text(s, 'Q', -88, -34, { size: 18, font: F.black, weight: 900, fill: NAVY_LO })
      text(s, s.str('text', '能七天无理由退货吗？'), -66, -34.5, { size: 16, font: F.song, weight: 900, fill: '#FFFFFF', align: 'left', maxW: 148 })
      c.restore()
    }
    if (ae > 0) {
      c.save()
      c.globalAlpha *= c01(ae * 2)
      c.translate((1 - ae) * 90, 0)
      const card = (): void => rr(c, -92, 6, 204, 54, 14)
      paper(s, card, 6, 60)
      rr(c, -92, 6, 204, 54, 14)
      stroke(c, 'rgba(200,16,46,0.25)', 1.2)
      circ(c, -68, 33, 15)
      fill(c, lg(c, 0, 18, 0, 48, '#E8414F', '#A80C1E'))
      text(s, 'A', -68, 34, { size: 18, font: F.black, weight: 900, fill: '#FFFFFF' })
      text(s, s.str('text2', '可以，商品完好即可'), -46, 32.5, { size: 16, font: F.song, weight: 900, fill: INK, align: 'left', maxW: 148 })
      c.restore()
    }
  }
})

add({
  id: 'pk-law-process',
  name: '诉讼流程',
  box: [240, 125],
  at: [0.5, 0.24],
  kw: '流程 步骤 诉讼 起诉 审理 判决 进度 程序',
  note: '三个节点用金线连起来：进度线走到哪个节点，那个节点就翻成金色打上勾、下面的字点亮。三步的名字都能改',
  params: [pText('head', '标题', '诉讼流程'), pText('text', '第一步', '起诉'), pText('text2', '第二步', '审理'), pText('text3', '第三步', '判决')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const e = ease.out3(s.in(0.3))
    const pu = s.still ? 1 : ease.io2(seg(t, 0.35, 1.55))
    const xs = [-82, 0, 82]
    const y = -2
    const labels = [s.str('text', '起诉'), s.str('text2', '审理'), s.str('text3', '判决')]
    c.save()
    c.globalAlpha *= e
    text(s, s.str('head', '诉讼流程'), 0, -44, { size: 15, font: F.song, weight: 900, fill: gold(c, -52, -36), st: [[NAVY_LO, 5]], sp: 8, maxW: 150 })
    rr(c, -82, y - 2.5, 164, 5, 2.5)
    fill(c, 'rgba(255,255,255,0.22)')
    if (pu > 0) {
      c.save()
      glow(s, 'rgba(255,214,120,0.6)', 6)
      rr(c, -82, y - 2.5, 164 * pu, 5, 2.5)
      fill(c, gold(c, 0, 0, -82, 82))
      c.restore()
    }
    xs.forEach((x, i) => {
      const at = i / 2
      const lit = pu >= at - 0.001
      const pop = s.still ? 0 : Math.sin(seg(pu, at, at + 0.14) * PI) * (pu < 1 || i === 2 ? 1 : 1)
      c.save()
      scaleAt(c, x, y, 1 + pop * 0.18)
      drop(s, 0.4, 10, 4)
      circ(c, x, y, 21)
      fill(c, lit ? gold(c, y - 21, y + 21) : lg(c, 0, y - 21, 0, y + 21, NAVY_HI, NAVY_LO))
      noShadow(c)
      circ(c, x, y, 21)
      stroke(c, lit ? 'rgba(255,255,255,0.8)' : gold(c, y - 21, y + 21), 2)
      if (lit) {
        const ck = checkPts(x, y + 1, 20)
        c.beginPath()
        c.moveTo(...ck[0])
        c.lineTo(...ck[1])
        c.lineTo(...ck[2])
        stroke(c, NAVY_LO, 4)
      } else text(s, String(i + 1), x, y + 1, { size: 20, font: F.cond, weight: 700, fill: '#F3D27A' })
      c.restore()
      text(s, labels[i], x, y + 38, { size: 17, font: F.song, weight: 900, fill: lit ? '#F3D27A' : '#FFFFFF', st: [[NAVY_LO, 6]], sp: 2, maxW: 74 })
    })
    c.restore()
  }
})

add({
  id: 'pk-law-lock',
  name: '隐私保护',
  box: [200, 195],
  at: [0.5, 0.28],
  kw: '隐私 个人信息 保护 加密 安全 锁 数据',
  note: '锁梁「咔哒」扣进锁身，锁孔亮起青光，外面两圈虚线护盾反向转起来；下方「隐私保护」',
  params: [pText('text', '文字', '隐私保护'), pColor('accent', '光色', '#4FD8FF')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const glowC = s.col('accent', '#4FD8FF')
    const e = ease.back(s.in(0.35), 1.6)
    const close = s.still ? 1 : ease.in2(seg(t, 0.35, 0.55))
    const o = 1 - close
    const lit = s.still ? 1 : ease.out2(seg(t, 0.55, 0.85))
    const cy = -6
    c.save()
    scaleAt(c, 0, cy + 30, Math.max(0.001, e))
    if (lit > 0) {
      for (const [r, dir, dash] of [
        [80, 1, [10, 7]],
        [92, -1, [3, 6]]
      ] as Array<[number, number, number[]]>) {
        c.save()
        c.globalAlpha *= lit * 0.75
        c.translate(0, cy + 6)
        c.rotate((s.still ? 0.3 : t * 0.5) * dir)
        c.setLineDash(dash)
        circ(c, 0, 0, r)
        stroke(c, glowC, 2)
        c.setLineDash([])
        c.restore()
      }
    }
    // 锁梁（在锁身后面）
    c.save()
    c.translate(0, -16 * o)
    rotAt(c, -24, cy, -0.5 * o)
    c.beginPath()
    c.moveTo(-24, cy + 24)
    c.lineTo(-24, cy - 18)
    c.arc(0, cy - 18, 24, PI, 0)
    c.lineTo(24, cy + 24)
    stroke(c, '#1E2228', 14, 'butt')
    c.beginPath()
    c.moveTo(-24, cy + 24)
    c.lineTo(-24, cy - 18)
    c.arc(0, cy - 18, 24, PI, 0)
    c.lineTo(24, cy + 24)
    stroke(c, chrome(c, cy - 42, cy + 24, -24, 24), 9.5, 'butt')
    c.restore()
    // 锁身
    const body = (): void => rr(c, -40, cy, 80, 66, 13)
    navy(s, body, cy, cy + 66)
    gloss(s, body, cy, cy + 26, 0.25)
    c.save()
    if (lit > 0) glow(s, rgba(glowC, lit), 14)
    circ(c, 0, cy + 28, 7.5)
    fill(c, lit > 0 ? mixGlow(glowC, lit) : NAVY_LO)
    poly(c, [-4, cy + 30, 4, cy + 30, 6, cy + 48, -6, cy + 48])
    fill(c, lit > 0 ? mixGlow(glowC, lit) : NAVY_LO)
    c.restore()
    c.restore()
    if (!s.still) sparks(s, { n: 8, x: 24, y: cy + 2, t0: 0.55, dur: 0.35, r0: 4, r1: 24, size: 2.4, colors: ['#FFFFFF', glowC], kind: 'line', seed: 7 })
    const le = s.still ? 1 : ease.back(seg(t, 0.75, 1.05), 1.8)
    if (le > 0) {
      c.save()
      scaleAt(c, 0, 84, Math.max(0.001, le))
      const pill = (): void => rrc(c, 0, 84, 132, 34, 17)
      navy(s, pill, 67, 101)
      text(s, s.str('text', '隐私保护'), 0, 84.5, { size: 18, font: F.song, weight: 900, fill: '#FFFFFF', sp: 5, maxW: 112 })
      c.restore()
    }
  }
})

/** 锁孔的颜色：从暗到亮 */
function mixGlow(col: string, u: number): string {
  return u >= 1 ? col : rgba(col, 0.25 + 0.75 * u)
}

add({
  id: 'pk-law-chain',
  name: '证据链',
  box: [250, 115],
  at: [0.5, 0.3],
  kw: '证据链 链条 完整 环环相扣 证明 关联',
  note: '一环一环的金属链节依次扣上，全扣好后一道金光从左到右沿着链子跑过去，下方「证据链完整」',
  params: [pText('text', '文字', '证据链完整')],
  draw: (s) => {
    const c = s.c
    const t = s.t
    const xs = [-96, -48, 0, 48, 96]
    const y = -10
    const pops = xs.map((_, i) => (s.still ? 1 : ease.back(seg(t, 0.15 + i * 0.15, 0.4 + i * 0.15), 2)))
    const lx = s.still ? -999 : lerp(-150, 150, seg(t, 1.05, 1.75))
    const shineAt = (x: number): number => Math.exp(-Math.pow((x - lx) / 26, 2))
    // 先画正面的环，再画侧面的环（侧环从正环中间穿过去）
    for (const pass of [0, 1]) {
      xs.forEach((x, i) => {
        if (i % 2 !== pass) return
        const g = pops[i]
        if (g <= 0) return
        c.save()
        scaleAt(c, x, y, Math.max(0.001, g))
        if (pass === 0) {
          drop(s, 0.38, 8, 4)
          rrc(c, x, y, 58, 30, 15)
          stroke(c, '#1E2228', 10)
          noShadow(c)
          rrc(c, x, y, 58, 30, 15)
          stroke(c, chrome(c, y - 15, y + 15), 6.5)
          rrc(c, x, y - 1, 52, 24, 12)
          stroke(c, 'rgba(255,255,255,0.4)', 1)
        } else {
          drop(s, 0.38, 8, 4)
          rrc(c, x, y, 60, 10, 5)
          fill(c, '#1E2228')
          noShadow(c)
          rrc(c, x, y, 57, 7, 3.5)
          fill(c, chrome(c, y - 3.5, y + 3.5))
        }
        const sh = shineAt(x)
        if (sh > 0.02) {
          c.save()
          c.globalAlpha *= sh
          glow(s, 'rgba(255,214,120,0.9)', 12)
          if (pass === 0) {
            rrc(c, x, y, 58, 30, 15)
            stroke(c, '#FFE08A', 6.5)
          } else {
            rrc(c, x, y, 57, 7, 3.5)
            fill(c, '#FFE08A')
          }
          c.restore()
        }
        c.restore()
      })
    }
    const le = s.still ? 1 : ease.back(seg(t, 1.5, 1.8), 1.8)
    if (le > 0) {
      c.save()
      scaleAt(c, 0, 38, Math.max(0.001, le))
      const pill = (): void => rrc(c, 0, 38, 150, 32, 16)
      navy(s, pill, 22, 54)
      circ(c, -58, 38, 9)
      fill(c, gold(c, 29, 47))
      const ck = checkPts(-58, 38.8, 10.5)
      c.beginPath()
      c.moveTo(...ck[0])
      c.lineTo(...ck[1])
      c.lineTo(...ck[2])
      stroke(c, NAVY_LO, 2.4)
      text(s, s.str('text', '证据链完整'), 8, 38.5, { size: 16, font: F.song, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 106 })
      c.restore()
    }
  }
})

// ── 静态 ─────────────────────────────────────────────────────────────

add({
  id: 'pk-law-code',
  name: '民法典',
  still: true,
  box: [140, 175],
  at: [0.2, 0.26],
  kw: '民法典 法典 法律书 法条 宪法 刑法 书',
  note: '红色烫金封面的厚法典，侧面露出书页，挂一条金色书签带。书名和上方小字都能改',
  params: [pText('text', '书名', '民法典'), pText('text2', '上方小字', '中华人民共和国'), pColor('accent', '封面色', '#8E1B22')],
  draw: (s) => {
    const c = s.c
    const cover = s.col('accent', '#8E1B22')
    c.rotate(rad(-5))
    // 书口（右侧书页）+ 封底的边
    drop(s, 0.42, 14, 7)
    poly(c, [44, -66, 58, -58, 58, 72, 44, 66])
    fill(c, shade(cover, -0.4))
    noShadow(c)
    poly(c, [44, -63, 55, -56, 55, 68, 44, 63])
    fill(c, lg(c, 44, 0, 55, 0, '#E9DFC6', '#FFFDF6'))
    c.strokeStyle = 'rgba(150,130,90,0.35)'
    c.lineWidth = 0.6
    c.beginPath()
    for (let i = 1; i < 6; i += 1) {
      const x = 44 + i * 1.9
      c.moveTo(x, -63 + i * 1.3)
      c.lineTo(x, 63 + i * 0.9)
    }
    c.stroke()
    // 书签带
    poly(c, [36, 60, 46, 60, 46, 92, 41, 86, 36, 92])
    fill(c, gold(c, 60, 92, 36, 46))
    // 封面
    const face = (): void => rr(c, -48, -68, 94, 136, 5)
    drop(s, 0.3, 6, 3)
    face()
    fill(c, lg(c, -48, -68, 46, 68, shade(cover, 0.18), cover, shade(cover, -0.25)))
    noShadow(c)
    rr(c, -48, -68, 8, 136, 4)
    fill(c, lg(c, -48, 0, -40, 0, shade(cover, -0.35), shade(cover, 0.05)))
    rr(c, -34, -58, 72, 116, 3)
    stroke(c, gold(c, -58, 58), 1.6)
    rr(c, -30, -54, 64, 108, 2)
    stroke(c, 'rgba(243,210,122,0.5)', 0.8)
    text(s, s.str('text2', '中华人民共和国'), 2, -36, { size: 9, font: F.song, weight: 900, fill: gold(c, -40, -32), sp: 1.5, maxW: 56 })
    vtext(s, s.str('text', '民法典'), 2, 10, 24, { size: 22, font: F.song, weight: 900, fill: gold(c, -20, 40), sh: ['rgba(0,0,0,0.35)', 3, 1.5] })
    gloss(s, face, -68, -10, 0.2)
  }
})

add({
  id: 'pk-law-medal',
  name: '公平正义徽章',
  still: true,
  box: [160, 185],
  at: [0.8, 0.26],
  kw: '公平 正义 法治 徽章 勋章 天平 荣誉',
  note: '金边藏青圆徽：中间天平，下方一圈月桂，外环刻着「公平 · 正义 · 法治」，底下垂两条绶带',
  params: [pText('text', '外环上', '公平 · 正义 · 法治'), pText('text2', '外环下', 'JUSTICE')],
  draw: (s) => {
    const c = s.c
    const cy = -14
    for (const [d, col] of [
      [-1, SEAL],
      [1, NAVY]
    ] as Array<[number, string]>) {
      c.save()
      c.translate(d * 18, cy + 44)
      c.rotate(d * 0.32)
      drop(s, 0.35, 8, 4)
      poly(c, [-13, 0, 13, 0, 13, 52, 0, 42, -13, 52])
      fill(c, lg(c, -13, 0, 13, 0, shade(col, 0.2), col, shade(col, -0.25)))
      noShadow(c)
      c.restore()
    }
    const disc = (): void => circ(c, 0, cy, 66)
    cut(s, disc, { w: 3 })
    disc()
    fill(c, gold(c, cy - 66, cy + 66))
    circ(c, 0, cy, 61)
    fill(c, rg(c, -16, cy - 20, 4, 66, NAVY_HI, NAVY, NAVY_LO))
    circ(c, 0, cy, 48)
    stroke(c, gold(c, cy - 48, cy + 48), 1.6)
    arcText(s, s.str('text', '公平 · 正义 · 法治'), 0, cy, 54.5, -PI / 2, { size: 9.5, font: F.song, weight: 900, fill: '#F3D27A' }, 1.12)
    arcText(s, s.str('text2', 'JUSTICE'), 0, cy, 55.5, PI / 2, { size: 8.5, font: F.serif, weight: 700, fill: '#F3D27A' }, 1.5, -1)
    c.save()
    c.translate(0, cy + 6)
    c.scale(0.5, 0.5)
    laurel(s, 0, 0, 74, 1, 1)
    laurel(s, 0, 0, 74, -1, 1)
    c.restore()
    scales(s, 0, cy + 30, 0.42, 0)
  }
})

add({
  id: 'pk-law-disclaimer',
  name: '免责声明',
  still: true,
  box: [245, 90],
  at: [0.5, 0.86],
  kw: '免责声明 声明 仅供参考 不构成 法律意见 提示',
  note: '深色半透明小卡：金色竖条 + 圆形「i」+「免责声明」，下面两行说明文字可改。放在片头或片尾角落',
  params: [pText('text', '标题', '免责声明'), pText('text2', '第一行', '本视频仅作普法分享，不构成法律意见'), pText('text3', '第二行', '具体问题请咨询执业律师')],
  draw: (s) => {
    const c = s.c
    const card = (): void => rr(c, -120, -38, 240, 76, 12)
    drop(s, 0.4, 12, 5)
    card()
    fill(c, 'rgba(14,18,30,0.86)')
    noShadow(c)
    card()
    stroke(c, 'rgba(243,210,122,0.35)', 1.2)
    c.save()
    card()
    c.clip()
    c.fillStyle = gold(c, -38, 38)
    c.fillRect(-120, -38, 5, 76)
    c.restore()
    circ(c, -92, -14, 11)
    stroke(c, '#F3D27A', 2)
    text(s, 'i', -92, -13.5, { size: 14, font: F.serif, weight: 700, fill: '#F3D27A' })
    text(s, s.str('text', '免责声明'), -74, -14, { size: 16, font: F.song, weight: 900, fill: '#F3D27A', align: 'left', sp: 3, maxW: 120 })
    text(s, s.str('text2', '本视频仅作普法分享，不构成法律意见'), -102, 9, { size: 11.5, weight: 600, fill: '#E6E9EF', align: 'left', maxW: 208 })
    text(s, s.str('text3', '具体问题请咨询执业律师'), -102, 25, { size: 10, weight: 500, fill: '#9AA3B2', align: 'left', maxW: 208 })
  }
})

add({
  id: 'pk-law-copyright',
  name: '侵权必究',
  still: true,
  box: [215, 95],
  at: [0.74, 0.12],
  kw: '版权 原创 侵权必究 盗用 搬运 禁止转载 copyright',
  note: '红色版权圆标 + 深色牌子「原创内容 / 侵权必究」，适合放在片头角落',
  params: [pText('text', '上行', '原创内容'), pText('text2', '下行', '侵权必究')],
  draw: (s) => {
    const c = s.c
    const plate = (): void => rr(c, -44, -30, 150, 60, 14)
    cut(s, plate, { w: 4 })
    plate()
    fill(c, lg(c, 0, -30, 0, 30, '#2C303A', '#14161B'))
    text(s, s.str('text', '原创内容'), 34, -10, { size: 13, weight: 700, fill: '#B8BECA', sp: 2, maxW: 110 })
    text(s, s.str('text2', '侵权必究'), 34, 12, { size: 22, font: F.song, weight: 900, fill: '#FFFFFF', sp: 3, maxW: 116 })
    const disc = (): void => circ(c, -62, 0, 40)
    cut(s, disc, { w: 4.5 })
    disc()
    fill(c, rg(c, -72, -12, 4, 44, '#F2384A', SEAL, '#8A0A1B'))
    circ(c, -62, 0, 29)
    stroke(c, '#FFFFFF', 4.5)
    c.beginPath()
    c.arc(-62, 0, 14, PI * 0.25, PI * 1.75)
    stroke(c, '#FFFFFF', 5.5)
  }
})

add({
  id: 'pk-law-vseal',
  name: '以案说法',
  still: true,
  box: [80, 175],
  scale: 0.62,
  at: [0.12, 0.3],
  kw: '以案说法 印章 闲章 竖排 案例 古风',
  note: '竖长的白文闲章，红底留白字，边上有崩口和不匀的印泥，四个字竖排',
  params: [pText('text', '印文', '以案说法'), pColor('accent', '印泥色', '#C8102E')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#C8102E')
    const paperCol = '#FFF4EC'
    const chs = [...s.str('text', '以案说法').replace(/\s+/g, '')].slice(0, 5)
    const H = 150
    const box = (): void => rr(c, -30, -H / 2, 60, H, 9)
    c.rotate(rad(3))
    box()
    fill(c, lg(c, -30, -H / 2, 30, H / 2, shade(col, 0.1), col, shade(col, -0.14)))
    rr(c, -25, -H / 2 + 5, 50, H - 10, 6)
    stroke(c, rgba(paperCol, 0.85), 1.6)
    const gap = (H - 26) / Math.max(1, chs.length)
    chs.forEach((ch, i) => {
      c.save()
      c.translate(0, -H / 2 + 13 + gap * (i + 0.5))
      c.scale(1, Math.min(1.25, gap / 34))
      text(s, ch, 0, 1, { size: 34, font: F.song, weight: 900, fill: paperCol })
      c.restore()
    })
    c.save()
    box()
    c.clip()
    for (let i = 0; i < 60; i += 1) {
      circ(c, -30 + rnd(i, 31) * 60, -H / 2 + rnd(i, 32) * H, 0.4 + rnd(i, 33) * 1.4)
      fill(c, rgba(paperCol, 0.5))
    }
    for (let i = 0; i < 9; i += 1) {
      const left = i % 2 === 0
      circ(c, left ? -30 : 30, -H / 2 + rnd(i, 34) * H, 1.5 + rnd(i, 35) * 2.6)
      fill(c, rgba(paperCol, 0.92))
    }
    c.restore()
  }
})

add({
  id: 'pk-law-roadsign',
  name: '违法必究',
  still: true,
  box: [150, 200],
  at: [0.8, 0.3],
  kw: '违法必究 警示牌 注意 法槌 警告 黄牌',
  note: '黄黑菱形警示牌，中间一把法槌剪影，下面黑底黄字「违法必究」',
  params: [pText('text', '文字', '违法必究')],
  draw: (s) => {
    const c = s.c
    const cy = -22
    const R = 64
    const dia: Pt[] = [
      [0, cy - R],
      [R, cy],
      [0, cy + R],
      [-R, cy]
    ]
    const sign = (): void => roundPoly(c, dia, 12)
    cut(s, sign, { w: 5 })
    sign()
    fill(c, lg(c, 0, cy - R, 0, cy + R, '#FFE04A', '#FFC21A', '#F0A800'))
    roundPoly(
      c,
      dia.map(([x, y]) => [x * 0.84, cy + (y - cy) * 0.84] as Pt),
      9
    )
    stroke(c, '#17181C', 5)
    gloss(s, sign, cy - R, cy - 10, 0.35)
    // 法槌剪影
    c.save()
    c.translate(0, cy + 4)
    c.rotate(rad(-35))
    c.fillStyle = '#17181C'
    rr(c, -12, -3.2, 52, 6.4, 3.2)
    c.fill()
    rr(c, -24, -16, 18, 32, 4)
    c.fill()
    rr(c, -26, -18, 22, 5, 2)
    c.fill()
    rr(c, -26, 13, 22, 5, 2)
    c.fill()
    c.restore()
    rr(c, -22, cy + 30, 44, 4, 2)
    fill(c, '#17181C')
    const plate = (): void => rrc(c, 0, 70, 124, 34, 6)
    cut(s, plate, { w: 4 })
    plate()
    fill(c, '#17181C')
    text(s, s.str('text', '违法必究'), 0, 70.5, { size: 19, font: F.song, weight: 900, fill: '#FFD21F', sp: 6, maxW: 108 })
  }
})

add({
  id: 'pk-law-tip',
  name: '法律小贴士',
  still: true,
  box: [150, 190],
  at: [0.2, 0.3],
  kw: '小贴士 提示 要点 注意事项 记事板 法律知识',
  note: '夹在写字板上的便签：标题「法律小贴士」带小灯泡，下面三条打金勾的要点（第一条文字可改）',
  params: [pText('text', '标题', '法律小贴士'), pText('text2', '第一条', '记得保留证据'), pText('text3', '第二条', '注意诉讼时效')],
  draw: (s) => {
    const c = s.c
    c.rotate(rad(-4))
    const board = (): void => rr(c, -58, -76, 116, 154, 10)
    drop(s, 0.42, 14, 7)
    board()
    fill(c, lg(c, -58, -76, 58, 78, NAVY_HI, NAVY, NAVY_LO))
    noShadow(c)
    const sheet = (): void => rr(c, -49, -62, 98, 130, 4)
    sheet()
    fill(c, lg(c, 0, -62, 0, 68, '#FFFFFF', '#F3EEE2'))
    // 夹子
    drop(s, 0.35, 6, 3)
    rr(c, -24, -84, 48, 22, 6)
    fill(c, chrome(c, -84, -62))
    noShadow(c)
    rr(c, -10, -90, 20, 10, 5)
    stroke(c, chrome(c, -90, -80), 3)
    rr(c, -24, -84, 48, 22, 6)
    stroke(c, 'rgba(30,34,40,0.5)', 1)
    // 灯泡
    circ(c, -32, -40, 8)
    fill(c, rg(c, -34, -42, 1, 9, '#FFF6C8', '#FFD23A', '#E29A0A'))
    rr(c, -35.5, -33, 7, 5, 1.5)
    fill(c, '#8C929C')
    text(s, s.str('text', '法律小贴士'), 6, -40, { size: 15, font: F.song, weight: 900, fill: INK, sp: 1, maxW: 64 })
    rr(c, -40, -27, 80, 1.6, 0.8)
    fill(c, gold(c, 0, 0, -40, 40))
    const rows = [s.str('text2', '记得保留证据'), s.str('text3', '注意诉讼时效'), '']
    rows.forEach((row, i) => {
      const y = -8 + i * 22
      const ck = checkPts(-34, y, 12)
      c.beginPath()
      c.moveTo(...ck[0])
      c.lineTo(...ck[1])
      c.lineTo(...ck[2])
      stroke(c, '#C99A2E', 3)
      if (row) text(s, row, -24, y, { size: 11.5, font: F.song, weight: 900, fill: INK, align: 'left', maxW: 66 })
      else line(c, -24, y, 52, 'rgba(30,36,51,0.22)')
    })
    line(c, -38, 58, 60, 'rgba(30,36,51,0.15)')
  }
})

add({
  id: 'pk-law-legal',
  name: '合法合规',
  still: true,
  box: [145, 190],
  at: [0.8, 0.28],
  kw: '合法 合规 认证 通过 符合规定 正规 绿标',
  note: '绿色花边奖章 + 两条绶带：上半个大勾，下面白字「合法合规」',
  params: [pText('text', '文字', '合法合规'), pColor('accent', '颜色', '#139A5B')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#139A5B')
    const cy = -20
    for (const d of [-1, 1]) {
      c.save()
      c.translate(d * 20, cy + 42)
      c.rotate(d * 0.28)
      drop(s, 0.35, 8, 4)
      poly(c, [-15, 0, 15, 0, 15, 58, 0, 46, -15, 58])
      fill(c, lg(c, -15, 0, 15, 0, shade(col, 0.15), col, shade(col, -0.3)))
      noShadow(c)
      c.restore()
    }
    const seal = (): void => scallop(c, 0, cy, 62, 24, 0.075)
    cut(s, seal, { w: 4.5 })
    seal()
    fill(c, rg(c, -16, cy - 20, 4, 66, shade(col, 0.4), col, shade(col, -0.3)))
    circ(c, 0, cy, 48)
    stroke(c, 'rgba(255,255,255,0.85)', 2)
    gloss(s, seal, cy - 62, cy - 10, 0.3)
    const ck = checkPts(0, cy - 10, 36)
    c.save()
    shadow(s, rgba(shade(col, -0.6), 0.7), 0, 2.5)
    c.beginPath()
    c.moveTo(...ck[0])
    c.lineTo(...ck[1])
    c.lineTo(...ck[2])
    stroke(c, '#FFFFFF', 8)
    c.restore()
    text(s, s.str('text', '合法合规'), 0, cy + 24, { size: 16, font: F.song, weight: 900, fill: '#FFFFFF', st: [[shade(col, -0.5), 4]], sp: 2, maxW: 84 })
  }
})

add({
  id: 'pk-law-article',
  name: '法条引用',
  still: true,
  box: [250, 95],
  at: [0.5, 0.78],
  kw: '法条 引用 条文 原文 第几条 规定 依据',
  note: '藏青引用卡：左边金色竖条，上面金色小字写出处（《民法典》第1165条），下面是条文原句，右边一个淡淡的大引号',
  params: [pText('text', '出处', '《民法典》第1165条'), pText('text2', '条文', '行为人因过错侵害他人民事权益造成损害的，应当承担侵权责任。')],
  draw: (s) => {
    const c = s.c
    const card = (): void => rr(c, -120, -40, 240, 80, 12)
    navy(s, card, -40, 40, false)
    card()
    stroke(c, 'rgba(243,210,122,0.4)', 1.2)
    c.save()
    card()
    c.clip()
    c.fillStyle = gold(c, -40, 40)
    c.fillRect(-120, -40, 5, 80)
    text(s, '”', 92, 18, { size: 110, font: F.serif, weight: 700, fill: 'rgba(243,210,122,0.12)' })
    c.restore()
    text(s, s.str('text', '《民法典》第1165条'), -102, -20, { size: 13, font: F.song, weight: 900, fill: '#F3D27A', align: 'left', maxW: 200 })
    rr(c, -102, -8, 34, 1.4, 0.7)
    fill(c, 'rgba(243,210,122,0.6)')
    const body = s.str('text2', '行为人因过错侵害他人民事权益造成损害的，应当承担侵权责任。')
    const list = [...body]
    const cut1 = Math.min(list.length, 15)
    text(s, list.slice(0, cut1).join(''), -102, 10, { size: 13, font: F.song, weight: 700, fill: '#FFFFFF', align: 'left', maxW: 206 })
    if (list.length > cut1) text(s, list.slice(cut1, 30).join('') + (list.length > 30 ? '…' : ''), -102, 28, { size: 13, font: F.song, weight: 700, fill: '#FFFFFF', align: 'left', maxW: 206 })
  }
})

add({
  id: 'pk-law-consumer',
  name: '消费维权',
  still: true,
  box: [150, 185],
  at: [0.8, 0.3],
  kw: '消费维权 消费者 权益 购物 3·15 投诉 退款',
  note: '红色购物袋上印着白色盾牌和对勾，袋角挂一个「3·15」小吊牌，下方牌子「消费维权」',
  params: [pText('text', '牌子', '消费维权'), pText('text2', '吊牌', '3·15'), pColor('accent', '袋子色', '#E2343F')],
  draw: (s) => {
    const c = s.c
    const col = s.col('accent', '#E2343F')
    const cy = -16
    const bag = (): void => poly(c, [-50, cy - 36, 50, cy - 36, 56, cy + 54, -56, cy + 54])
    cut(s, bag, { w: 5 })
    c.beginPath()
    c.arc(-6, cy - 36, 18, PI, 0)
    stroke(c, '#FFFFFF', 11)
    c.beginPath()
    c.arc(22, cy - 36, 18, PI, 0)
    stroke(c, '#FFFFFF', 11)
    c.beginPath()
    c.arc(-6, cy - 36, 18, PI, 0)
    stroke(c, shade(col, -0.35), 4.5)
    c.beginPath()
    c.arc(22, cy - 36, 18, PI, 0)
    stroke(c, shade(col, -0.35), 4.5)
    bag()
    fill(c, lg(c, -56, cy - 36, 56, cy + 54, shade(col, 0.2), col, shade(col, -0.25)))
    poly(c, [-50, cy - 36, 50, cy - 36, 51, cy - 28, -51, cy - 28])
    fill(c, shade(col, -0.25))
    shield(c, 0, cy + 10, 52, 60)
    fill(c, '#FFFFFF')
    const ck = checkPts(0, cy + 10, 26)
    c.beginPath()
    c.moveTo(...ck[0])
    c.lineTo(...ck[1])
    c.lineTo(...ck[2])
    stroke(c, col, 5.5)
    // 吊牌
    c.save()
    c.translate(56, cy - 26)
    c.rotate(rad(18))
    c.beginPath()
    c.moveTo(-8, -6)
    c.quadraticCurveTo(0, -16, 6, -2)
    stroke(c, '#D9D2C2', 1.4)
    const tg = (): void => rrc(c, 8, 16, 34, 26, 5)
    cut(s, tg, { w: 2.6, blur: 5, oy: 2 })
    tg()
    fill(c, lg(c, 0, 3, 0, 29, '#FFF3B0', '#FFC928'))
    text(s, s.str('text2', '3·15'), 8, 16.5, { size: 12, font: F.cond, weight: 700, fill: '#7A2A00', maxW: 30 })
    c.restore()
    const plate = (): void => rrc(c, 0, 66, 128, 32, 8)
    navy(s, plate, 50, 82)
    text(s, s.str('text', '消费维权'), 0, 66.5, { size: 18, font: F.song, weight: 900, fill: gold(c, 56, 78), sp: 6, maxW: 110 })
  }
})
