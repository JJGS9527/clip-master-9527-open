/**
 * 题材动效 · 综艺（va-）：综艺节目包装的 30 个独立设计——节目 LOGO、吐槽花字、弹幕刷屏、哈哈哈、问号三连、害羞红晕、
 * 尴尬黑线、乌鸦飞过、震惊闪电、心碎、怒气值、名场面印章、评委举牌、幸运转盘、红蓝 PK、高能预警、REPLAY、眼冒金星、
 * 追光登场、嘉宾人设卡、任务卡、抢答器、二选一、BGM 起、慢动作、人气榜、晋级淘汰、掌声雷动、K.O.、老电视关机。
 * 整体是高饱和糖果色 + 深紫描边 + 厚度的「花字」体系，和口播 / 信息卡类的克制版式区分开。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  bell,
  chars,
  circle,
  clamp,
  confetti,
  countUp,
  dot,
  fmtNum,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  heart,
  icon,
  layer,
  lerp,
  lin,
  line,
  measure,
  motion,
  onColor,
  paper,
  para,
  photoCircle,
  pill,
  polyline,
  radial,
  rays,
  rgba,
  richChars,
  rng,
  rr,
  setFont,
  shade,
  shadow,
  shakeAt,
  sheen,
  shock,
  noShadow,
  sparkle,
  splitItems,
  star,
  stripes,
  strokeRR,
  text,
  toNum,
  twinkles,
  typed,
  zone,
  type C,
  type Fam,
  type Pt
} from './kit'

const INK = '#1E1035'
const HOT = '#FF3D7F'
const SUN = '#FFD60A'
const SKY = '#22D3EE'
const GRAPE = '#8B5CF6'
const LIME = '#A3E635'
const TANG = '#FF8A00'
const POP = [HOT, SUN, SKY, LIME, TANG, GRAPE]

// ── 花字 ─────────────────────────────────────────────────────────────

type HuaO = {
  size: number
  /** 填充上半 / 下半（中间一道硬分界，糖果感） */
  top: string
  bot: string
  /** 最外圈深色描边（也是厚度的颜色） */
  ink?: string
  /** 内圈描边 */
  rim?: string
  /** 厚度（往右下挤出的像素） */
  depth?: number
  /** 外圈 / 内圈描边宽（字号的倍数） */
  sw?: [number, number]
  fam?: Fam
  weight?: number
  maxW?: number
  align?: CanvasTextAlign
  /** 逐字排时的字距（字号的倍数） */
  gap?: number
}

/** 综艺花字：深色粗外边 + 白 / 彩色内边 + 上浅下深的双色填充 + 往右下挤出的厚度，返回宽度 */
function hua(c: C, s: string, x: number, y: number, o: HuaO): number {
  if (!s) return 0
  const fam = o.fam ?? 'round'
  const weight = o.weight ?? 900
  let size = o.size
  setFont(c, size, weight, fam)
  let w = c.measureText(s).width
  if (o.maxW && w > o.maxW) {
    size *= o.maxW / w
    setFont(c, size, weight, fam)
    w = c.measureText(s).width
  }
  // 描边别太粗：笔画密的汉字（哈、派、嘴）内圈描边一粗就把字腔糊死
  const [so, si] = o.sw ?? [0.2, 0.085]
  const ink = o.ink ?? INK
  const depth = o.depth ?? size * 0.08
  c.textAlign = o.align ?? 'center'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  c.strokeStyle = ink
  c.lineWidth = size * so
  const n = depth > 0 ? Math.max(2, Math.min(6, Math.round(depth / Math.max(1, size * 0.018)))) : 0
  for (let i = n; i >= 1; i--) {
    const d = (depth * i) / n
    c.strokeText(s, x + d * 0.35, y + d)
  }
  c.strokeText(s, x, y)
  c.strokeStyle = o.rim ?? '#FFFFFF'
  c.lineWidth = size * si
  c.strokeText(s, x, y)
  c.fillStyle = lin(c, 0, y - size * 0.45, 0, y + size * 0.45, [
    [0, shade(o.top, 0.3)],
    [0.47, o.top],
    [0.53, o.bot],
    [1, shade(o.bot, -0.18)]
  ])
  c.fillText(s, x, y)
  return w
}

/** 逐字排版：返回字号（超宽已缩）、每个字的宽度、字距和总宽；mul 是每个字的放大倍数 */
function huaLayout(c: C, list: string[], o: HuaO, mul?: number[]): { size: number; ws: number[]; gap: number; total: number } {
  let size = o.size
  setFont(c, size, o.weight ?? 900, o.fam ?? 'round')
  let gap = size * (o.gap ?? 0.02)
  let ws = list.map((ch, i) => c.measureText(ch).width * (mul?.[i] ?? 1))
  let total = ws.reduce((a, b) => a + b, 0) + gap * Math.max(0, list.length - 1)
  if (o.maxW && total > o.maxW) {
    const f = o.maxW / total
    size *= f
    gap *= f
    ws = ws.map((v) => v * f)
    total = o.maxW
  }
  return { size, ws, gap, total }
}

type CharPose = { k: number; sc?: number; r?: number; dx?: number; dy?: number; top?: string; bot?: string }

/** 逐字花字：每个字自己的缩放 / 旋转 / 位移 / 颜色，返回总宽 */
function huaChars(c: C, s: string, x: number, y: number, o: HuaO, fx: (i: number, n: number) => CharPose, mul?: number[]): number {
  const list = Array.from(s)
  const n = list.length
  if (!n) return 0
  const L = huaLayout(c, list, o, mul)
  let px = o.align === 'left' ? x : o.align === 'right' ? x - L.total : x - L.total / 2
  const base = c.globalAlpha
  for (let i = 0; i < n; i++) {
    const cx = px + L.ws[i] / 2
    px += L.ws[i] + L.gap
    const f = fx(i, n)
    if (f.k <= 0) continue
    c.save()
    c.translate(cx + (f.dx ?? 0), y + (f.dy ?? 0))
    if (f.r) c.rotate(f.r)
    const sc = f.sc ?? 1
    if (sc !== 1) c.scale(Math.max(0.001, sc), Math.max(0.001, sc))
    c.globalAlpha = base * clamp(f.k)
    const sz = L.size * (mul?.[i] ?? 1)
    hua(c, list[i], 0, 0, { ...o, size: sz, depth: o.depth !== undefined ? (o.depth * sz) / o.size : undefined, maxW: undefined, align: 'center', top: f.top ?? o.top, bot: f.bot ?? o.bot })
    c.restore()
  }
  return L.total
}

/** 手绘小表情（黄脸 + 深色描边）：laugh 笑哭 / shock 震惊 / sweat 流汗 / cool 墨镜 */
function emoFace(c: C, kind: string, x: number, y: number, r: number, t: number): void {
  c.save()
  c.translate(x, y)
  dot(c, 0, 0, r, radial(c, -r * 0.3, -r * 0.35, 0, r * 1.3, ['#FFF3A0', '#FFD43B', '#F59F00']))
  c.strokeStyle = INK
  c.lineWidth = r * 0.12
  circle(c, 0, 0, r)
  c.stroke()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.fillStyle = INK
  if (kind === 'laugh') {
    for (const sd of [-1, 1]) {
      c.beginPath()
      c.arc(sd * r * 0.36, -r * 0.12, r * 0.2, Math.PI * 1.1, Math.PI * 1.9)
      c.stroke()
    }
    c.beginPath()
    c.moveTo(-r * 0.5, r * 0.12)
    c.quadraticCurveTo(0, r * 0.95, r * 0.5, r * 0.12)
    c.closePath()
    c.fill()
    c.save()
    c.clip()
    dot(c, 0, r * 0.62, r * 0.3, '#FF6B81')
    c.restore()
    // 两边飙出来的眼泪
    for (const sd of [-1, 1]) {
      const f = fract(t * 1.6 + (sd > 0 ? 0.5 : 0))
      const tx = sd * (r * 0.62 + f * r * 0.7)
      const ty = -r * 0.1 - Math.sin(f * Math.PI) * r * 0.45 + f * r * 0.3
      c.fillStyle = rgba('#7DD3FC', 1 - f * 0.6)
      c.beginPath()
      c.ellipse(tx, ty, r * 0.13, r * 0.19, sd * 0.6, 0, TAU)
      c.fill()
    }
  } else if (kind === 'shock') {
    for (const sd of [-1, 1]) {
      dot(c, sd * r * 0.36, -r * 0.16, r * 0.24, '#FFFFFF')
      c.stroke()
      dot(c, sd * r * 0.36, -r * 0.13, r * 0.09, INK)
    }
    c.fillStyle = INK
    c.beginPath()
    c.ellipse(0, r * 0.45, r * 0.16, r * 0.24, 0, 0, TAU)
    c.fill()
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.5
      line(c, Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25, Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.6, INK, r * 0.12)
    }
  } else if (kind === 'sweat') {
    for (const sd of [-1, 1]) line(c, sd * r * 0.5, -r * 0.12, sd * r * 0.2, -r * 0.12, INK, r * 0.12)
    c.beginPath()
    for (let i = 0; i <= 8; i++) {
      const px = lerp(-r * 0.4, r * 0.4, i / 8)
      const py = r * 0.42 + Math.sin(i * 1.6) * r * 0.06
      if (i) c.lineTo(px, py)
      else c.moveTo(px, py)
    }
    c.stroke()
    const dy = fract(t * 0.6) * r * 0.25
    c.fillStyle = '#7DD3FC'
    c.beginPath()
    c.moveTo(r * 0.7, -r * 0.75 + dy)
    c.quadraticCurveTo(r * 0.98, -r * 0.35 + dy, r * 0.7, -r * 0.25 + dy)
    c.quadraticCurveTo(r * 0.42, -r * 0.35 + dy, r * 0.7, -r * 0.75 + dy)
    c.fill()
    c.lineWidth = r * 0.07
    c.stroke()
  } else {
    // 墨镜 + 歪嘴笑
    c.fillStyle = INK
    for (const sd of [-1, 1]) {
      c.beginPath()
      c.ellipse(sd * r * 0.36, -r * 0.14, r * 0.3, r * 0.2, 0, 0, TAU)
      c.fill()
    }
    line(c, -r * 0.1, -r * 0.2, r * 0.1, -r * 0.2, INK, r * 0.1)
    dot(c, -r * 0.46, -r * 0.2, r * 0.06, 'rgba(255,255,255,0.8)')
    dot(c, r * 0.26, -r * 0.2, r * 0.06, 'rgba(255,255,255,0.8)')
    c.beginPath()
    c.moveTo(-r * 0.32, r * 0.42)
    c.quadraticCurveTo(r * 0.1, r * 0.62, r * 0.42, r * 0.28)
    c.stroke()
  }
  c.restore()
}

/** 简笔乌鸦（朝左飞）：flap -1..1 是翅膀位置 */
function crowBird(c: C, x: number, y: number, s: number, flap: number): void {
  c.save()
  c.translate(x, y)
  c.rotate(-0.06 + flap * 0.05)
  const body = '#141018'
  // 远侧翅膀（稍浅，在身体后面）
  const wing = (tipY: number, col: string): void => {
    c.fillStyle = col
    c.beginPath()
    c.moveTo(-s * 0.42, -s * 0.1)
    c.quadraticCurveTo(-s * 0.2, tipY * 0.75 - s * 0.1, s * 0.2, tipY)
    c.lineTo(s * 0.34, tipY * 0.82)
    c.lineTo(s * 0.32, tipY * 0.62)
    c.lineTo(s * 0.46, tipY * 0.5)
    c.quadraticCurveTo(s * 0.44, tipY * 0.2, s * 0.32, -s * 0.02)
    c.closePath()
    c.fill()
  }
  wing(-flap * s * 1.05 - s * 0.2, '#2C2633')
  c.fillStyle = body
  c.beginPath()
  c.ellipse(0, 0, s * 0.85, s * 0.34, -0.08, 0, TAU)
  c.fill()
  dot(c, -s * 0.82, -s * 0.16, s * 0.3, body)
  c.beginPath()
  c.moveTo(-s * 1.06, -s * 0.24)
  c.lineTo(-s * 1.48, -s * 0.1)
  c.lineTo(-s * 1.06, -s * 0.04)
  c.closePath()
  c.fill()
  c.beginPath()
  c.moveTo(s * 0.62, -s * 0.12)
  c.lineTo(s * 1.42, -s * 0.34)
  c.lineTo(s * 1.5, s * 0.06)
  c.lineTo(s * 1.32, s * 0.02)
  c.lineTo(s * 1.36, s * 0.24)
  c.lineTo(s * 0.62, s * 0.14)
  c.closePath()
  c.fill()
  dot(c, -s * 0.9, -s * 0.22, s * 0.055, 'rgba(255,255,255,0.9)')
  wing(-flap * s * 1.25, body)
  c.restore()
}

const VARIETY_A: MotionAssetDef[] = [
  motion({
    id: 'va-logo',
    name: '节目标题 LOGO',
    cat: 'variety',
    sec: 5,
    build: 1.9,
    note: '综艺片头标题：身后一枚星芒徽章弹出并慢慢转，标题花字（深色粗描边 + 白边 + 糖果双色填充 + 厚度）逐字蹦出、左右交替歪头，落定后整体轻轻晃；下面一条弯弯的燕尾飘带写期数 / 时间，字沿着飘带弧度排，四周小星星闪。节目开场、环节标题用',
    params: [P.text('text', '标题', '周末欢乐派'), P.text('text2', '飘带文字', '第 12 期 · 今晚八点见'), P.accent(HOT), P.color('ribbon', '飘带色', SUN)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', HOT)
      const rib = m.col('ribbon', SUN)
      const cx = z.cx
      const cy = m.P ? m.h * 0.3 : m.h * 0.42
      const size = m.P ? u * 12.5 : u * 13
      const ro = size * 2.5
      const kb = m.k(0, 0.6, E.outBack)
      if (kb > 0) {
        c.save()
        c.translate(cx, cy)
        c.rotate(m.t * 0.22 - (1 - kb) * 0.8)
        c.scale(kb, kb)
        shadow(c, 'rgba(0,0,0,0.35)', u * 3, u * 1.2)
        star(c, 0, 0, ro, ro * 0.9, 30, 0)
        c.fillStyle = INK
        c.fill()
        noShadow(c)
        star(c, 0, 0, ro * 0.95, ro * 0.855, 30, 0)
        c.fillStyle = radial(c, 0, -ro * 0.3, 0, ro, [shade(acc, 0.3), acc, shade(acc, -0.3)])
        c.fill()
        rays(c, 0, 0, ro * 0.12, ro * 0.8, 18, 0, 'rgba(255,255,255,0.13)', 0.5)
        c.setLineDash([u * 0.9, u * 1.1])
        c.strokeStyle = 'rgba(255,255,255,0.55)'
        c.lineWidth = u * 0.45
        circle(c, 0, 0, ro * 0.7)
        c.stroke()
        c.setLineDash([])
        c.restore()
      }
      // 燕尾飘带
      const kr = m.k(1.05, 0.55, E.out3)
      if (kr > 0) {
        const s2 = m.s('text2')
        const rs = m.P ? u * 3.3 : u * 2.9
        const tw = measure(c, s2, { size: rs, weight: 900 })
        const full = Math.max(tw + rs * 3.2, size * 3.4)
        const rw = full * kr
        const ry = cy + size * 1.02
        const bh = rs * 2.1
        const bend = rs * 0.55
        const lw = Math.max(1.5, u * 0.45)
        c.lineJoin = 'round'
        for (const sd of [-1, 1]) {
          const ex = cx + (sd * rw) / 2
          const ty = ry + bh * 0.42
          const tx0 = ex - sd * rs * 1.3
          const tx1 = ex + sd * rs * 2.4 * kr
          c.beginPath()
          c.moveTo(tx0, ty - bh / 2)
          c.lineTo(tx1, ty - bh / 2)
          c.lineTo(tx1 - sd * rs * 0.9, ty)
          c.lineTo(tx1, ty + bh / 2)
          c.lineTo(tx0, ty + bh / 2)
          c.closePath()
          c.fillStyle = shade(rib, -0.22)
          c.fill()
          c.strokeStyle = INK
          c.lineWidth = lw
          c.stroke()
          c.beginPath()
          c.moveTo(ex, ry + bh / 2)
          c.lineTo(tx0, ty + bh / 2)
          c.lineTo(tx0, ry + bh / 2)
          c.closePath()
          c.fillStyle = shade(rib, -0.5)
          c.fill()
          c.stroke()
        }
        const x0 = cx - rw / 2
        const x1 = cx + rw / 2
        c.beginPath()
        c.moveTo(x0, ry - bh / 2)
        c.quadraticCurveTo(cx, ry - bh / 2 + bend, x1, ry - bh / 2)
        c.lineTo(x1, ry + bh / 2)
        c.quadraticCurveTo(cx, ry + bh / 2 + bend, x0, ry + bh / 2)
        c.closePath()
        c.fillStyle = lin(c, 0, ry - bh / 2, 0, ry + bh / 2 + bend, [shade(rib, 0.25), rib, shade(rib, -0.12)])
        c.fill()
        c.strokeStyle = INK
        c.lineWidth = lw
        c.stroke()
        const kt = m.k(1.45, 0.35)
        chars(c, s2, cx, ry, { size: rs, weight: 900, color: onColor(rib, INK, '#FFFFFF'), maxW: full - rs * 2.4 }, (i, n) => {
          const t = (i + 0.5) / n
          return { a: kt, dy: 2 * t * (1 - t) * bend, r: Math.atan((2 * (1 - 2 * t) * bend) / Math.max(1, full)) }
        })
      }
      const land = m.k(1.2, 0.6)
      huaChars(c, m.s('text'), cx, cy - size * 0.1, { size, top: '#FFFFFF', bot: '#FFE45C', rim: acc, depth: size * 0.11, maxW: z.W * 0.96 }, (i) => {
        const ki = m.k(0.3 + i * 0.09, 0.55, E.outBack2)
        const sway = Math.sin(m.t * 2.6 + i * 0.9) * 0.035 * land
        return {
          k: ki * 3,
          sc: ki,
          r: (i % 2 ? 0.16 : -0.16) * (1 - clamp(ki)) + sway,
          dy: -(1 - clamp(ki)) * size * 0.6 + Math.sin(m.t * 3 + i * 0.8) * size * 0.03 * land
        }
      })
      c.globalAlpha = m.A * m.k(0.9, 0.5)
      twinkles(c, 7, 12, cx - ro * 1.4, cy - ro * 0.95, ro * 2.8, ro * 1.6, m.t, '#FFFFFF', u * 1.7)
      c.globalAlpha = m.A
    }
  }),

  motion({
    id: 'va-caption',
    name: '吐槽花字',
    cat: 'variety',
    sec: 4,
    build: 1.4,
    note: '综艺后期最常用的吐槽字幕：圆体白字 + 彩色粗描边 + 深色外边，一个字一个字「啵」地弹出来，**重点词**换成黄色并放大一号；句尾跟一个手绘小表情（笑哭 / 震惊 / 流汗 / 墨镜，会动），左上角斜贴一枚小标签。落定后每个字轻轻起伏，像跟着节奏在念',
    params: [
      P.text('text', '花字（**重点**）', '这操作**我直接看呆**'),
      P.text('tag', '小标签', '弹幕护体'),
      P.pick('emo', '表情', 'laugh', [
        ['laugh', '笑哭'],
        ['shock', '震惊'],
        ['sweat', '流汗'],
        ['cool', '墨镜'],
        ['none', '不要']
      ]),
      P.accent(HOT)
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', HOT)
      const rc = richChars(m.s('text'))
      const n = rc.list.length
      if (!n) return
      const size = m.P ? u * 7.2 : u * 6.4
      const y = m.P ? z.low : m.h * 0.78
      const emo = m.s('emo', 'laugh')
      const er = size * 0.6
      const emoW = emo === 'none' ? 0 : er * 2.6
      const mul = rc.hi.map((hh) => (hh ? 1.22 : 1))
      const o: HuaO = { size, top: '#FFFFFF', bot: '#FFE9F1', ink: shade(acc, -0.6), rim: acc, sw: [0.28, 0.13], depth: size * 0.07, maxW: z.W - emoW }
      const L = huaLayout(c, rc.list, o, mul)
      const x0 = z.cx - (L.total + emoW) / 2
      const done = m.k(0.2 + n * 0.06, 0.5)
      huaChars(
        c,
        rc.str,
        x0,
        y,
        { ...o, align: 'left' },
        (i) => {
          const ki = m.k(0.1 + i * 0.06, 0.4, E.outBack2)
          const bob = Math.sin(m.t * 5 - i * 0.7) * size * 0.04 * done
          const hi = rc.hi[i]
          return { k: ki * 4, sc: ki, dy: bob - (1 - clamp(ki)) * size * 0.3, r: (hash(i, 3) - 0.5) * 0.12, top: hi ? '#FFF7B0' : undefined, bot: hi ? SUN : undefined }
        },
        mul
      )
      if (emo !== 'none') {
        const ke = m.k(0.2 + n * 0.06, 0.45, E.outBack2)
        if (ke > 0) {
          c.save()
          c.translate(x0 + L.total + er * 1.45, y - size * 0.05)
          c.rotate(Math.sin(m.t * 4) * 0.12)
          c.scale(ke, ke)
          emoFace(c, emo, 0, 0, er, m.t)
          c.restore()
        }
      }
      const tag = m.s('tag')
      const kt = m.k(0, 0.4, E.outBack2)
      if (tag && kt > 0) {
        c.save()
        c.translate(x0 + size * 0.2, y - size * 0.98)
        c.rotate(-0.09)
        c.scale(kt, kt)
        pill(c, tag, 0, 0, { size: size * 0.36, bg: acc, color: onColor(acc, INK, '#FFFFFF'), weight: 900, align: 'left', stroke: INK })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-danmaku',
    name: '弹幕刷屏',
    cat: 'variety',
    sec: 8,
    build: 0.6,
    note: '一整屏弹幕从右往左刷过：按轨道排、长的跑得快，大部分是白字黑边，夹着彩色弹幕和带头像、爱心的「高级弹幕」胶囊；中段顶部会钉住一条红色固定弹幕（比如「前方高能」）。弹幕内容用 | 分隔，密度可调。名场面、爆笑段落全程挂着用',
    params: [
      P.text('text', '弹幕（| 分隔）', '哈哈哈哈哈哈|名场面预定|这段我能看一百遍|笑死我了|前排围观|awsl|空降成功|泪目了|弹幕护体|来了来了|DNA动了|这也太好笑了吧'),
      P.text('top', '顶部固定弹幕', '前方高能 非战斗人员请撤离'),
      P.num('dens', '密度', 1.5, 0.6, 3, 0.1),
      P.accent(SUN)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const items = splitItems(m.s('text'))
      if (!items.length) return
      const acc = m.col('accent', SUN)
      const dens = m.n('dens', 1.5)
      const lanes = m.P ? 7 : 6
      const y0 = m.P ? h * 0.16 : h * 0.1
      const y1 = m.P ? h * 0.5 : h * 0.58
      const lh = (y1 - y0) / (lanes - 1)
      const fs = m.P ? u * 3.9 : u * 3.3
      const rate = dens * 2.2
      const total = Math.ceil((m.D + 1) * rate) + 2
      // 统一速度（不会追尾）；每条按时间顺序找一条已经空出来的轨道，都占满就顺延，整屏不会叠字
      const v = (w + u * 30) / 6.2
      const gapX = u * 4
      const free: number[] = new Array(lanes).fill(-99)
      c.globalAlpha = m.A * m.k(0, 0.4)
      for (let j = 0; j < total; j++) {
        let t0 = j / rate - 0.9 + hash(j, 2) * 0.3
        const s = items[(j * 7 + Math.floor(hash(j, 9) * 3)) % items.length]
        const kind = hash(j, 7)
        const vip = kind > 0.84
        const sz = vip ? fs * 1.05 : fs
        const tw = measure(c, s, { size: sz, weight: 800 }) + (vip ? sz * 2.6 : 0)
        const pref = Math.floor(hash(j, 5) * lanes)
        let lane = -1
        for (let q = 0; q < lanes; q++) {
          const l = (pref + q) % lanes
          if (free[l] <= t0) {
            lane = l
            break
          }
        }
        if (lane < 0) {
          lane = free.indexOf(Math.min(...free))
          t0 = free[lane]
        }
        free[lane] = t0 + (tw + gapX) / v
        const x = w - (m.t - t0) * v
        if (x > w || x < -tw) continue
        const y = y0 + lane * lh
        if (vip) {
          const ph = sz * 1.7
          c.fillStyle = lin(c, x, 0, x + tw, 0, [rgba(acc, 0.92), rgba(HOT, 0.88)])
          c.beginPath()
          c.roundRect(x, y - ph / 2, tw, ph, ph / 2)
          c.fill()
          c.strokeStyle = 'rgba(255,255,255,0.75)'
          c.lineWidth = Math.max(1, u * 0.22)
          c.stroke()
          dot(c, x + ph / 2, y, ph * 0.36, '#FFFFFF')
          dot(c, x + ph / 2, y, ph * 0.3, lin(c, x, y - ph, x + ph, y + ph, [SKY, GRAPE]))
          text(c, s, x + ph * 1.05, y, { size: sz, weight: 800, color: onColor(acc, INK, '#FFFFFF'), align: 'left' })
          c.fillStyle = '#FFFFFF'
          heart(c, x + tw - sz * 0.75, y + sz * 0.02, sz * 0.62)
          c.fill()
        } else {
          const col = kind > 0.62 ? POP[j % POP.length] : '#FFFFFF'
          text(c, s, x, y, { size: sz, weight: 800, color: col, align: 'left', stroke: 'rgba(0,0,0,0.7)', sw: sz * 0.16 })
        }
      }
      const top = m.s('top')
      if (top) {
        const ka = Math.min(m.k(1.2, 0.3), 1 - m.k(4.4, 0.3))
        if (ka > 0) {
          const ty = y0 - lh * 0.95
          const fs2 = fs * 1.15
          text(c, top, w / 2, ty, { size: fs2, weight: 900, color: '#FF4D4F', stroke: '#FFFFFF', sw: fs2 * 0.2, a: ka, maxW: w * 0.9 })
        }
      }
      c.globalAlpha = m.A
    }
  }),

  motion({
    id: 'va-hahaha',
    name: '哈哈哈笑翻',
    cat: 'variety',
    sec: 4.5,
    build: 1,
    note: '大号花字「哈哈哈哈」逐字砸出来，之后像笑到停不下来一样从左到右轮流蹦跳；四周不停喷出彩色的小「哈」字，带重力往外抛开、转着淡出，两侧上角有抖动的动作线。爆笑、笑场时用',
    params: [P.text('text', '大字', '哈哈哈哈'), P.text('ch', '飞出来的字', '哈'), P.accent(SUN)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', SUN)
      const cy = m.P ? m.h * 0.28 : m.h * 0.3
      const size = m.P ? u * 12 : u * 11
      const ch = m.s('ch', '哈') || '哈'
      const kA = m.k(0.2, 0.3)
      for (let i = 0; i < 26; i++) {
        const per = 1.5 + hash(i, 1) * 0.9
        const ph = (m.t - 0.3 - hash(i, 2) * per) / per
        if (ph < 0) continue
        const f = fract(ph)
        const cyc = Math.floor(ph)
        const ang = -Math.PI / 2 + (hash(i + cyc * 17, 3) - 0.5) * 2.8
        const dist = (size * 1.4 + hash(i + cyc * 5, 4) * size * 1.8) * E.out3(f)
        const px = z.cx + Math.cos(ang) * dist * 1.5
        const py = cy + Math.sin(ang) * dist * 0.8 + f * f * size * 1.1
        const fs = size * (0.26 + hash(i, 5) * 0.32)
        const a = clamp(f * 6) * (1 - f) * kA
        if (a <= 0.01) continue
        c.save()
        c.translate(px, py)
        c.rotate((hash(i + cyc, 6) - 0.5) * 1.2 + f * (hash(i, 8) - 0.5) * 2)
        text(c, ch, 0, 0, { size: fs, weight: 900, fam: 'round', color: POP[(i + cyc) % POP.length], stroke: INK, sw: fs * 0.15, a })
        c.restore()
      }
      const live = m.k(0.6, 0.4)
      const tot = huaChars(c, m.s('text'), z.cx, cy, { size, top: '#FFFFFF', bot: acc, rim: TANG, depth: size * 0.1, maxW: z.W }, (i) => {
        const ki = m.k(0.05 + i * 0.07, 0.45, E.outBack2)
        const ph = fract(m.t / 0.9 - i * 0.12)
        const hop = ph < 0.35 ? Math.sin((ph / 0.35) * Math.PI) * live : 0
        return { k: ki * 3, sc: ki * (1 + hop * 0.06), dy: -hop * size * 0.22 - (1 - clamp(ki)) * size * 0.4, r: (i % 2 ? 0.07 : -0.07) + hop * (i % 2 ? 0.06 : -0.06) }
      })
      if (live > 0) {
        c.save()
        c.lineCap = 'round'
        for (const sd of [-1, 1]) {
          const bx = z.cx + sd * (tot / 2 + size * 0.12)
          const by = cy - size * 0.5
          const jit = 1 + 0.18 * Math.sin(m.t * 22 + sd)
          for (let j = 0; j < 3; j++) {
            const a = sd > 0 ? -0.25 - j * 0.45 : Math.PI + 0.25 + j * 0.45
            const r0 = size * 0.12
            const r1 = size * (0.36 + (j === 1 ? 0.08 : 0)) * jit
            line(c, bx + Math.cos(a) * r0, by + Math.sin(a) * r0, bx + Math.cos(a) * r1, by + Math.sin(a) * r1, INK, size * 0.1)
            line(c, bx + Math.cos(a) * r0, by + Math.sin(a) * r0, bx + Math.cos(a) * r1, by + Math.sin(a) * r1, acc, size * 0.05)
          }
        }
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-question',
    name: '问号三连',
    cat: 'variety',
    sec: 4.5,
    build: 1.6,
    note: '三个一大两小的花字问号依次「砰砰砰」弹出来（蓝 / 粉 / 黄），弹出时带弹簧晃，中间最大的那个隔一会儿原地 3D 转一圈；下面一行白字吐槽，四周飘着小问号。懵了、没听懂、灵魂疑问时放在头顶',
    params: [P.text('text', '下方吐槽', '我是谁？我在哪？'), P.accent(HOT)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', HOT)
      const cy = m.P ? m.h * 0.24 : m.h * 0.27
      const size = m.P ? u * 14 : u * 14
      for (let i = 0; i < 8; i++) {
        const f = fract(m.t * 0.35 + hash(i, 1))
        const px = z.cx + (hash(i, 2) - 0.5) * size * 4.6
        const py = cy + size * 0.6 - f * size * 1.8
        const a = bell(f) * 0.8 * m.k(1, 0.5)
        if (a <= 0.01) continue
        text(c, '?', px, py, { size: size * (0.18 + hash(i, 3) * 0.14), weight: 900, fam: 'round', color: POP[i % POP.length], stroke: INK, sw: size * 0.04, a })
      }
      const marks: Array<[number, number, number, number, string, string]> = [
        [-0.95, 0.22, 0.6, -0.2, shade(SKY, 0.3), SKY],
        [0, -0.04, 1, 0.04, shade(acc, 0.3), acc],
        [0.92, 0.14, 0.78, 0.22, shade(SUN, 0.35), TANG]
      ]
      marks.forEach(([dx, dy, sc, tilt, top, bot], i) => {
        const t0 = 0.1 + i * 0.32
        const kq = m.k(t0, 0.5, E.outBack2)
        if (kq <= 0) return
        const dt = Math.max(0, m.T - t0)
        const wob = Math.sin(dt * 10) * 0.3 * Math.exp(-dt * 3.2)
        let sx = 1
        if (i === 1 && m.t > 1.8) {
          const ph = fract((m.t - 1.8) / 2.6)
          if (ph < 0.22) sx = Math.cos((ph / 0.22) * TAU)
        }
        c.save()
        c.translate(z.cx + dx * size, cy + dy * size)
        c.rotate(tilt + wob + Math.sin(m.t * 2 + i) * 0.04)
        c.scale(kq * sx, kq)
        hua(c, '?', 0, 0, { size: size * sc, top, bot, depth: size * sc * 0.1 })
        c.restore()
      })
      const kt = m.k(1.1, 0.4, E.outBack)
      if (kt > 0) {
        const fs = m.P ? u * 4.6 : u * 4
        c.save()
        c.translate(z.cx, cy + size * 1.05)
        c.scale(kt, kt)
        text(c, m.s('text'), 0, 0, { size: fs, weight: 900, fam: 'round', color: '#FFFFFF', stroke: INK, sw: fs * 0.26, maxW: z.W })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-blush',
    name: '害羞红晕',
    cat: 'variety',
    sec: 4.5,
    build: 1.2,
    note: '动漫式害羞：两团柔和的粉色红晕带「///」斜线，一呼一吸地泛红；中间往上冒小爱心，头顶两侧「噗噗」冒热气，旁边歪着一行手写「害羞」。用外层位置 / 缩放把两团红晕对到人物脸颊上（两颊间距可调）',
    params: [P.text('text', '手写字', '害羞'), P.num('gap', '两颊间距', 1, 0.6, 1.6, 0.05), P.accent('#FF6B9A')],
    draw(m) {
      const { c, u } = m
      const acc = m.col('accent', '#FF6B9A')
      const cx = m.w / 2
      const cy = m.P ? m.h * 0.36 : m.h * 0.5
      const r = m.P ? u * 7 : u * 6.5
      const gap = r * 3.2 * m.n('gap', 1)
      const kb = m.k(0, 0.6, E.out3)
      const pulse = 1 + 0.07 * Math.sin(m.t * 3)
      c.save()
      c.lineCap = 'round'
      for (const sd of [-1, 1]) {
        const bx = cx + (sd * gap) / 2
        c.save()
        c.translate(bx, cy)
        c.scale(1, 0.56)
        const rr = r * 1.25 * pulse
        c.fillStyle = radial(c, 0, 0, 0, rr, [rgba(acc, 0.78 * kb), rgba(acc, 0.36 * kb), rgba(acc, 0)])
        circle(c, 0, 0, rr)
        c.fill()
        c.restore()
        for (let i = 0; i < 4; i++) {
          const kx = m.k(0.25 + i * 0.07 + (sd > 0 ? 0.05 : 0), 0.22, E.out2)
          if (kx <= 0) continue
          const lx = bx + (i - 1.5) * r * 0.4
          const ax = lx + r * 0.15
          const ay = cy - r * 0.3
          line(c, ax, ay, lerp(ax, lx - r * 0.15, kx), lerp(ay, cy + r * 0.3, kx), rgba(shade(acc, -0.25), 0.9), r * 0.11)
        }
      }
      c.restore()
      for (let i = 0; i < 5 && m.t > 0.6; i++) {
        const f = fract((m.t - 0.6) / 2.2 + i / 5)
        const hx = cx + Math.sin(f * 5 + i * 2) * r * 0.5 + (hash(i, 2) - 0.5) * r * 0.6
        const hy = cy - r * 0.6 - f * r * 4
        const hs = r * (0.35 + hash(i, 3) * 0.3) * (0.6 + 0.4 * E.outBack(clamp(f * 4)))
        const a = clamp(f * 5) * (1 - f) * m.k(0.6, 0.3)
        if (a <= 0.01) continue
        c.globalAlpha = m.A * a
        c.fillStyle = i % 2 ? acc : '#FF94B8'
        heart(c, hx, hy, hs)
        c.fill()
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = hs * 0.1
        c.stroke()
      }
      c.globalAlpha = m.A
      for (const sd of [-1, 1]) {
        for (let j = 0; j < 2; j++) {
          const f = fract(m.t / 1.4 + j * 0.5 + (sd > 0 ? 0.25 : 0))
          const px = cx + sd * (gap * 0.42 + f * r * 0.8)
          const py = cy - r * 3.4 - f * r * 1.6
          const pr = r * (0.22 + f * 0.3)
          const a = bell(f) * 0.85 * m.k(0.8, 0.4)
          if (a <= 0.01) continue
          c.globalAlpha = m.A * a
          dot(c, px, py, pr, '#FFFFFF')
          dot(c, px - pr * 0.8, py + pr * 0.35, pr * 0.7, '#FFFFFF')
          dot(c, px + pr * 0.8, py + pr * 0.3, pr * 0.75, '#FFFFFF')
        }
      }
      c.globalAlpha = m.A
      const kt = m.k(0.7, 0.45, E.outBack)
      if (kt > 0) {
        const fs = m.P ? u * 6 : u * 5.4
        const tx = cx + gap * 0.62 + r * 0.6
        const ty = cy - r * 2.2
        c.save()
        c.translate(tx, ty)
        c.rotate(0.14 + Math.sin(m.t * 2.4) * 0.04)
        c.scale(kt, kt)
        text(c, m.s('text'), 0, 0, { size: fs, weight: 800, fam: 'hand', color: '#FFFFFF', stroke: acc, sw: fs * 0.22 })
        sparkle(c, fs * 1.3, -fs * 0.6, fs * 0.32 * (0.6 + 0.4 * bell(fract(m.t))), '#FFFFFF', 0.95)
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-awkward',
    name: '尴尬黑线',
    cat: 'variety',
    sec: 5,
    build: 1.6,
    note: '冷场专用：画面上沿压一层冷灰，一排漫画「黑线」从顶上一根根垂下来，旁边一颗大汗珠慢慢往下滑，一阵带卷儿的冷风横着吹过，下面一行细字「空气突然安静」，省略号一个点一个点冒出来',
    params: [P.text('text', '文字', '空气突然安静'), P.flag('wind', '冷风', true), P.accent('#7DD3FC')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7DD3FC')
      const kd = m.k(0, 0.6)
      c.fillStyle = lin(c, 0, 0, 0, h * 0.6, [rgba('#161A33', 0.6 * kd), rgba('#161A33', 0)])
      c.fillRect(0, 0, w, h * 0.6)
      const N = m.P ? 9 : 13
      const span = m.P ? w * 0.34 : w * 0.24
      const top = m.P ? h * 0.1 : 0
      c.save()
      c.lineCap = 'round'
      for (let i = 0; i < N; i++) {
        const xi = w / 2 + lerp(-span, span, i / (N - 1)) + (hash(i, 1) - 0.5) * u * 1.6
        const len = h * (0.15 + hash(i, 2) * 0.14) * (m.P ? 0.85 : 1)
        const kl = m.k(0.15 + hash(i, 3) * 0.5, 0.55, E.out3)
        if (kl <= 0) continue
        const y1 = top + len * kl
        line(c, xi + u * 0.25, top, xi + u * 0.25, y1, 'rgba(255,255,255,0.22)', u * 0.35)
        c.strokeStyle = lin(c, 0, top, 0, top + len, [rgba('#0E0A1A', 0.95), rgba('#0E0A1A', 0.05)])
        c.lineWidth = u * 0.42
        c.beginPath()
        c.moveTo(xi, top)
        c.lineTo(xi, y1)
        c.stroke()
      }
      c.restore()
      const kD = m.k(0.7, 0.5, E.outBack)
      if (kD > 0) {
        const r = m.P ? u * 3.6 : u * 3.4
        const dx = w / 2 + span + r * 2.5
        const dy = (m.P ? h * 0.27 : h * 0.3) + m.k(1.1, 3, E.io2) * r * 2.2
        const sq = 1 + 0.05 * Math.sin(m.t * 6)
        c.save()
        c.translate(dx, dy)
        c.scale(kD / sq, kD * sq)
        c.beginPath()
        c.moveTo(0, -r * 1.9)
        c.bezierCurveTo(r * 0.35, -r * 1.05, r, -r * 0.6, r, 0)
        c.arc(0, 0, r, 0, Math.PI)
        c.bezierCurveTo(-r, -r * 0.6, -r * 0.35, -r * 1.05, 0, -r * 1.9)
        c.closePath()
        c.fillStyle = lin(c, 0, -r * 1.9, 0, r, ['#E9FBFF', acc, shade(acc, -0.28)])
        c.fill()
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = r * 0.14
        c.lineJoin = 'round'
        c.stroke()
        c.fillStyle = 'rgba(255,255,255,0.85)'
        c.beginPath()
        c.ellipse(-r * 0.4, -r * 0.1, r * 0.16, r * 0.34, 0.35, 0, TAU)
        c.fill()
        c.restore()
      }
      if (m.b('wind', true) && m.t > 0.9) {
        c.save()
        c.lineCap = 'round'
        for (let j = 0; j < 3; j++) {
          const per = 2.6
          const head = fract((m.t - 0.9) / per + j * 0.23) * 1.5
          const wy = (m.P ? h * 0.42 : h * 0.48) + (j - 1) * u * 4.5
          const pts: Array<[number, number]> = []
          const R = u * (m.P ? 5 : 7) * (1 - j * 0.15)
          for (let i = 0; i <= 90; i++) {
            const s = head - 0.28 + (i / 90) * 0.28
            if (s < 0 || s > 1.2) continue
            let px = lerp(-w * 0.1, w * 1.1, s)
            let py = wy + Math.sin(s * TAU * 1.4 + j) * u * 1.4
            // 中间卷一个小圈：叠一段整圆，往回绕的速度大于前进速度就会打结
            const d = (s - (0.5 + j * 0.08)) / 0.05
            if (Math.abs(d) < 1) {
              const a = (d + 1) * Math.PI
              px += R * Math.sin(a)
              py -= R * (1 - Math.cos(a))
            }
            pts.push([px, py])
          }
          if (pts.length < 2) continue
          c.strokeStyle = 'rgba(235,245,255,0.6)'
          c.lineWidth = u * 0.32
          c.beginPath()
          pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
          c.stroke()
        }
        c.restore()
      }
      const kt = m.k(1.0, 0.6)
      if (kt > 0) {
        const fs = m.P ? u * 4.4 : u * 3.6
        const ty = m.P ? z.low : h * 0.76
        const s = m.s('text')
        const tw = measure(c, s, { size: fs, weight: 500 })
        const ext = fs * 2.2
        const tx = w / 2 - ext / 2
        text(c, s, tx, ty, { size: fs, weight: 500, color: '#E5E7EB', a: kt, shadow: HALO, blur: u, ls: fs * 0.12 })
        for (let j = 0; j < 3; j++) {
          const kj = m.k(1.6 + j * 0.45, 0.25, E.outBack)
          if (kj > 0) dot(c, tx + tw / 2 + fs * 0.55 + j * fs * 0.6, ty + fs * 0.25, fs * 0.11 * kj, '#E5E7EB')
        }
      }
    }
  }),

  motion({
    id: 'va-crows',
    name: '乌鸦飞过',
    cat: 'variety',
    sec: 5,
    build: 1.8,
    note: '冷场 / 无语的经典梗：几只简笔乌鸦扇着翅膀一前一后从右往左飞过画面上方（大小、高度、扑翅节奏各不相同），有两只身后拖着一句「嘎——」，画面中间三个大点「……」依次冒出来，上沿压一层淡淡的冷灰',
    params: [P.text('text', '叫声', '嘎——'), P.num('n', '乌鸦数量', 4, 1, 7, 1), P.flag('dots', '省略号', true)],
    draw(m) {
      const { c, u, w, h } = m
      const n = Math.round(m.n('n', 4))
      const yb = m.P ? h * 0.2 : h * 0.22
      const cs = m.P ? u * 5 : u * 4.4
      const kd = m.k(0, 0.6)
      c.fillStyle = lin(c, 0, 0, 0, h * 0.45, [rgba('#1A1D2E', 0.42 * kd), rgba('#1A1D2E', 0)])
      c.fillRect(0, 0, w, h * 0.45)
      const call = m.s('text')
      for (let i = 0; i < n; i++) {
        const delay = 0.1 + i * 0.38 + hash(i, 1) * 0.15
        const dur = 3.4 + hash(i, 2) * 0.9
        const f = (m.T - delay) / dur
        if (f < 0 || f > 1) continue
        const s = cs * (0.75 + hash(i, 4) * 0.5)
        const x = lerp(w + s * 3, -s * 3, f)
        const y = yb + (hash(i, 3) - 0.5) * h * 0.13 + Math.sin(f * TAU * 1.1 + i) * u * 1.6
        const flap = Math.sin(m.t * (11 + hash(i, 5) * 4) + i * 1.7)
        crowBird(c, x, y, s, flap)
        if (call && i % 2 === 0) {
          const fs = s * 0.85
          const a = clamp(f * 5) * clamp((1 - f) * 4)
          text(c, call, x + s * 2.4, y - s * 1.1 + Math.sin(m.t * 9 + i) * u * 0.3, { size: fs, weight: 900, fam: 'round', color: '#FFFFFF', stroke: INK, sw: fs * 0.24, align: 'left', a })
        }
      }
      if (m.b('dots', true)) {
        const dy = m.P ? h * 0.35 : h * 0.44
        const r = m.P ? u * 2.2 : u * 2
        for (let j = 0; j < 3; j++) {
          const kj = m.k(0.7 + j * 0.45, 0.4, E.outBack2)
          if (kj <= 0) continue
          const px = w / 2 + (j - 1) * r * 3.6
          dot(c, px + r * 0.25, dy + r * 0.35, r * kj, INK)
          dot(c, px, dy, r * kj, '#FFFFFF')
          c.strokeStyle = INK
          c.lineWidth = r * 0.3
          circle(c, px, dy, r * kj)
          c.stroke()
        }
      }
    }
  })
]

// ── B 段用的小工具 ──────────────────────────────────────────────────

/** 闪电折线：中点位移法，seed 固定同一道闪电 */
function boltPts(x0: number, y0: number, x1: number, y1: number, seed: number, depth = 5, rough = 0.32): Pt[] {
  const R = rng(seed)
  let pts: Pt[] = [
    [x0, y0],
    [x1, y1]
  ]
  let amp = Math.hypot(x1 - x0, y1 - y0) * rough
  for (let d = 0; d < depth; d++) {
    const out: Pt[] = [pts[0]]
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1]
      const [bx, by] = pts[i]
      const len = Math.hypot(bx - ax, by - ay) || 1
      const off = (R() - 0.5) * amp
      out.push([(ax + bx) / 2 - ((by - ay) / len) * off, (ay + by) / 2 + ((bx - ax) / len) * off], pts[i])
    }
    pts = out
    amp *= 0.5
  }
  return pts
}

/** 发光的闪电：三层叠加（宽淡 → 窄亮 → 白芯），用 lighter 叠出电光 */
function strokeBolt(c: C, pts: Pt[], lw: number, col: string, a: number): void {
  if (a <= 0.01 || pts.length < 2) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (const [mul, al, cc] of [
    [5, 0.16, col],
    [2.2, 0.45, col],
    [0.8, 1, '#FFFFFF']
  ] as Array<[number, number, string]>) {
    c.strokeStyle = rgba(cc, al * a)
    c.lineWidth = lw * mul
    c.beginPath()
    pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
    c.stroke()
  }
  c.restore()
}

/** 三层火苗（底在 x,y，往上 s 高） */
function flame(c: C, x: number, y: number, s: number, t: number, seed: number): void {
  for (const [mul, col] of [
    [1, '#FF3B1F'],
    [0.72, '#FF9F1C'],
    [0.42, '#FFF3B0']
  ] as Array<[number, string]>) {
    const hh = s * mul * (0.88 + 0.22 * Math.sin(t * 17 + seed + mul * 5))
    const ww = s * 0.34 * mul
    const sw = Math.sin(t * 11 + seed + mul * 3) * ww * 0.45
    c.beginPath()
    c.moveTo(x - ww, y)
    c.quadraticCurveTo(x - ww * 1.05, y - hh * 0.5, x + sw, y - hh)
    c.quadraticCurveTo(x + ww * 1.05, y - hh * 0.5, x + ww, y)
    c.quadraticCurveTo(x, y + ww * 0.7, x - ww, y)
    c.closePath()
    c.fillStyle = col
    c.fill()
  }
}

/** 漫画「💢」青筋：四段朝中心鼓的弧，深色底边 + 彩色芯 */
function vein(c: C, x: number, y: number, r: number, col: string): void {
  c.save()
  c.translate(x, y)
  c.lineCap = 'round'
  for (const pass of [0, 1]) {
    c.strokeStyle = pass ? col : INK
    c.lineWidth = r * (pass ? 0.3 : 0.5)
    for (const [sx, sy] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1]
    ]) {
      const a = Math.atan2(-sy, -sx)
      c.beginPath()
      c.arc(sx * r * 0.95, sy * r * 0.95, r * 0.62, a - Math.PI * 0.28, a + Math.PI * 0.28)
      c.stroke()
    }
  }
  c.restore()
}

/** 转盘第 i 格的颜色：按糖果色轮换，最后一格和第一格撞色时换一个 */
function segCol(i: number, n: number): string {
  if (i === n - 1 && n > 1 && i % POP.length === 0) return POP[2]
  return POP[i % POP.length]
}

/** 平行四边形路径（sk 是斜切量，正数往右斜） */
function slant(c: C, x: number, y: number, w: number, h: number, sk: number): void {
  c.beginPath()
  c.moveTo(x + sk, y)
  c.lineTo(x + w, y)
  c.lineTo(x + w - sk, y + h)
  c.lineTo(x, y + h)
  c.closePath()
}

const VARIETY_B: MotionAssetDef[] = [
  motion({
    id: 'va-shock',
    name: '震惊闪电',
    cat: 'variety',
    sec: 4.5,
    build: 0.9,
    note: '动漫式「背后一道雷」：画面四周压暗，人物两侧各劈下一道带分叉的发光闪电（每隔一秒重新劈一次、形状都不一样），劈下瞬间整屏闪白、大字「震惊！」跟着猛抖，下面一行小字吐槽。听到惊人消息、反转时用',
    params: [P.text('text', '大字', '震惊！'), P.text('text2', '小字', '这也行？？'), P.accent('#7C9CFF')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C9CFF')
      const t1 = m.T - 0.15
      const per = 1.1
      const si = t1 >= 0 ? Math.floor(t1 / per) : -1
      const f = t1 >= 0 ? fract(t1 / per) : 1
      const kd = m.k(0.1, 0.3)
      c.fillStyle = radial(c, w / 2, h * 0.45, Math.min(w, h) * 0.22, Math.max(w, h) * 0.75, ['rgba(12,8,40,0)', rgba('#0C0828', 0.62 * kd)])
      c.fillRect(0, 0, w, h)
      if (si >= 0 && f < 0.42) {
        const flick = hash(Math.floor(m.t * 30), si) > 0.25 ? 1 : 0.35
        const a = (1 - f / 0.42) * flick
        for (const sd of [-1, 1]) {
          const bx = w / 2 + sd * (m.P ? w * 0.3 : w * 0.24) + (hash(si, sd + 3) - 0.5) * w * 0.06
          const pts = boltPts(bx + sd * w * 0.05, -h * 0.02, bx - sd * w * 0.03, m.P ? h * 0.5 : h * 0.64, si * 7 + (sd > 0 ? 1 : 0), 6, 0.3)
          strokeBolt(c, pts, u * 0.5, acc, a)
          for (let b = 0; b < 2; b++) {
            const p0 = pts[Math.floor(pts.length * (0.3 + b * 0.25))]
            const ang = Math.PI / 2 - sd * (0.55 + hash(si, b + 4) * 0.45)
            const len = h * (0.1 + hash(si, b + 8) * 0.08)
            const br = boltPts(p0[0], p0[1], p0[0] + Math.cos(ang) * len, p0[1] + Math.sin(ang) * len, si * 13 + b + (sd > 0 ? 5 : 0), 4, 0.35)
            strokeBolt(c, br, u * 0.28, acc, a * 0.8)
          }
        }
        if (f < 0.12) {
          c.fillStyle = rgba('#FFFFFF', (1 - f / 0.12) * 0.35)
          c.fillRect(0, 0, w, h)
        }
      }
      const size = m.P ? u * 15 : u * 14
      const ty = m.P ? z.mid - u * 8 : h * 0.44
      const kt = m.k(0.15, 0.45, E.outBack2)
      if (kt > 0) {
        const sh = si >= 0 && f < 0.3 ? Math.pow(1 - f / 0.3, 2) * u * 1.6 : 0
        c.save()
        c.translate(w / 2 + Math.sin(m.t * 90) * sh, ty + Math.cos(m.t * 77) * sh)
        c.rotate(-0.05)
        c.scale(kt, kt)
        hua(c, m.s('text'), 0, 0, { size, top: '#FFFFFF', bot: '#C7D2FE', ink: '#0B0830', rim: acc, sw: [0.22, 0.1], depth: size * 0.1, maxW: z.W })
        c.restore()
      }
      const k2 = m.k(0.7, 0.4, E.outBack)
      if (k2 > 0) {
        const fs = m.P ? u * 4.8 : u * 4.2
        c.save()
        c.translate(w / 2, ty + size * 0.95)
        c.scale(k2, k2)
        text(c, m.s('text2'), 0, 0, { size: fs, weight: 900, fam: 'round', color: '#FFFFFF', stroke: '#0B0830', sw: fs * 0.22, maxW: z.W })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-heartbreak',
    name: '心碎一地',
    cat: 'variety',
    sec: 4.5,
    build: 2.6,
    note: '一颗饱满的糖果红心弹出来、怦怦跳两下，然后从顶上的凹口一路裂到心尖（裂缝是画出来的），「咔」地裂成两半往两边翻着掉下去，碎渣四溅；之后飘起冷色细雨，大字「心碎了」蓝灰色落下。被拒绝、扎心、BE 时用',
    params: [P.text('text', '大字', '心碎了'), P.flag('rain', '冷雨', true), P.accent('#FF3B5C')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF3B5C')
      const cx = z.cx
      const cy = m.P ? h * 0.33 : h * 0.4
      const s = m.P ? u * 30 : u * 26
      const k = s / 2
      const kin = m.k(0, 0.5, E.outBack2)
      if (kin <= 0) return
      const tb = m.T - 0.5
      const beat = tb > 0 && tb < 0.9 ? Math.pow(bell(fract(tb / 0.45)), 3) * 0.09 : 0
      const tc = 1.45
      const kc = m.k(tc, 0.35, E.in2)
      const tsp = tc + 0.45
      const ts = Math.max(0, m.T - tsp)
      const Z: Pt[] = [
        [0, -k * 0.42],
        [-k * 0.13, -k * 0.16],
        [k * 0.11, k * 0.08],
        [-k * 0.1, k * 0.32],
        [k * 0.09, k * 0.55],
        [-k * 0.05, k * 0.76],
        [0, k * 0.95]
      ]
      const body = (): void => {
        heart(c, 0, 0, s)
        c.fillStyle = radial(c, -k * 0.35, -k * 0.35, 0, k * 1.5, [shade(acc, 0.35), acc, shade(acc, -0.35)])
        c.fill()
        c.strokeStyle = INK
        c.lineWidth = u * 0.7
        c.lineJoin = 'round'
        c.stroke()
        c.fillStyle = 'rgba(255,255,255,0.55)'
        c.beginPath()
        c.ellipse(-k * 0.5, -k * 0.42, k * 0.2, k * 0.11, -0.6, 0, TAU)
        c.fill()
      }
      const crack = (kk: number): void => {
        const part = kk >= 1 ? Z : Z.slice(0, Math.max(1, Math.floor(kk * (Z.length - 1)) + 1))
        if (kk < 1 && part.length < Z.length) {
          const fi = kk * (Z.length - 1) - (part.length - 1)
          const a = Z[part.length - 1]
          const b = Z[part.length]
          part.push([lerp(a[0], b[0], fi), lerp(a[1], b[1], fi)])
        }
        c.lineJoin = 'miter'
        c.beginPath()
        part.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
        c.strokeStyle = INK
        c.lineWidth = u * 0.8
        c.stroke()
      }
      if (ts <= 0) {
        c.save()
        c.translate(cx, cy)
        c.scale(kin * (1 + beat), kin * (1 + beat))
        body()
        if (kc > 0) crack(kc)
        c.restore()
      } else {
        const fade = 1 - clamp((ts - 1.1) / 0.5)
        for (const sd of [-1, 1]) {
          const dx = sd * (k * 0.22 * E.out3(clamp(ts * 3)) + ts * k * 0.45)
          const dy = ts * ts * k * 1.9 - E.out2(clamp(ts * 4)) * k * 0.1
          c.save()
          c.globalAlpha = m.A * fade
          c.translate(cx + dx, cy + dy)
          c.rotate(sd * (0.12 + ts * 0.55))
          c.beginPath()
          c.moveTo(Z[0][0], -k * 2)
          Z.forEach((p) => c.lineTo(p[0], p[1]))
          c.lineTo(Z[Z.length - 1][0], k * 2)
          c.lineTo(sd * k * 2, k * 2)
          c.lineTo(sd * k * 2, -k * 2)
          c.closePath()
          c.clip()
          body()
          crack(1)
          c.restore()
        }
        for (let i = 0; i < 10; i++) {
          const p = Z[1 + (i % 5)]
          const a = -Math.PI / 2 + (hash(i, 1) - 0.5) * 2.6
          const sp = k * (1.2 + hash(i, 2) * 1.4)
          const px = cx + p[0] + Math.cos(a) * sp * ts
          const py = cy + p[1] + Math.sin(a) * sp * ts + ts * ts * k * 2.4
          const al = 1 - clamp(ts / 0.9)
          if (al <= 0) continue
          const r = k * (0.05 + hash(i, 3) * 0.06)
          c.save()
          c.globalAlpha = m.A * al
          c.translate(px, py)
          c.rotate(ts * 8 * (hash(i, 4) - 0.5))
          c.beginPath()
          c.moveTo(0, -r)
          c.lineTo(r * 0.9, r * 0.6)
          c.lineTo(-r * 0.8, r * 0.7)
          c.closePath()
          c.fillStyle = i % 3 ? acc : '#FFFFFF'
          c.fill()
          c.restore()
        }
        if (m.b('rain', true)) {
          const kr = clamp(ts / 0.6)
          c.save()
          c.strokeStyle = rgba('#BFD7FF', 0.45 * kr)
          c.lineWidth = Math.max(1, u * 0.18)
          c.lineCap = 'round'
          c.beginPath()
          for (let i = 0; i < 46; i++) {
            const rx = hash(i, 11) * w
            const sp = 0.7 + hash(i, 12) * 0.5
            const ry = fract(m.t * sp * 0.8 + hash(i, 13)) * h * 1.1 - h * 0.05
            const len = u * (2 + hash(i, 14) * 2.5)
            c.moveTo(rx, ry)
            c.lineTo(rx - len * 0.18, ry + len)
          }
          c.stroke()
          c.restore()
        }
        const kt = m.k(tsp + 0.25, 0.55, E.outBounce)
        if (kt > 0) {
          const size = m.P ? u * 11 : u * 10
          const fy = cy + (m.P ? u * 5 : u * 2)
          hua(c, m.s('text'), cx, lerp(fy - size * 2.5, fy, kt), { size, top: '#E8F1FF', bot: '#9DB8E8', ink: '#101A33', rim: '#4F6FA8', depth: size * 0.08, maxW: z.W })
        }
      }
    }
  }),

  motion({
    id: 'va-anger',
    name: '怒气值爆表',
    cat: 'variety',
    sec: 5,
    build: 2.8,
    note: '头顶一枚漫画青筋「💢」一跳一跳地鼓，下方一根「怒气值」能量槽越涨越快（黄 → 橙 → 红分格），槽头一簇火苗跟着走；满格瞬间槽体狂抖、斜盖一个「MAX」，上面砸下大字「气死我了！」，青筋又多冒一个。生气、破防、被气笑时用',
    params: [P.text('text', '槽名', '怒气值'), P.text('text2', '满格大字', '气死我了！'), P.accent('#FF2D2D')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF2D2D')
      const kv = m.k(0, 0.45, E.outBack2)
      const vr = m.P ? u * 6 : u * 5.5
      const vx = m.P ? w * 0.7 : w * 0.62
      const vy = m.P ? h * 0.2 : h * 0.2
      const beat = 1 + 0.2 * Math.pow(bell(fract(m.t * 1.9)), 6)
      if (kv > 0) vein(c, vx, vy, vr * kv * beat, acc)
      const W = z.W * (m.P ? 0.86 : 0.5)
      const bh = m.P ? u * 4.2 : u * 3.6
      const by = m.P ? h * 0.6 : h * 0.8
      const x0 = z.cx - W / 2
      const ks = m.k(0.2, 0.45, E.out3)
      if (ks <= 0) return
      const kf = E.in2(clamp((m.T - 0.5) / 1.9))
      const full = kf >= 1
      const tFull = 2.4
      const shk = full ? Math.max(0, 1 - (m.T - tFull) / 0.6) * u * 1.2 + u * 0.15 : 0
      const sx = Math.sin(m.t * 80) * shk
      const sy = Math.cos(m.t * 67) * shk
      c.save()
      c.translate(sx, sy)
      c.globalAlpha = m.A * ks
      const fs = bh * 0.62
      const lw = pill(c, m.s('text'), x0, by - bh * 1.15, { size: fs, bg: acc, color: '#FFFFFF', weight: 900, align: 'left', stroke: INK })
      text(c, `${Math.round(kf * 100)}%`, x0 + lw + fs * 0.6, by - bh * 1.15, { size: fs * 1.15, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', stroke: INK, sw: fs * 0.25 })
      shadow(c, 'rgba(0,0,0,0.4)', u * 2, u * 0.6)
      c.fillStyle = 'rgba(16,8,24,0.82)'
      c.beginPath()
      c.roundRect(x0, by - bh / 2, W, bh, bh / 2)
      c.fill()
      noShadow(c)
      c.strokeStyle = INK
      c.lineWidth = u * 0.5
      c.stroke()
      const pad = bh * 0.16
      const iw = W - pad * 2
      const N = 12
      const gw = iw / N
      const grad = lin(c, x0 + pad, 0, x0 + pad + iw, 0, [SUN, TANG, acc])
      for (let i = 0; i < N; i++) {
        const f0 = i / N
        const seg = clamp((kf - f0) * N)
        if (seg <= 0) break
        const sx0 = x0 + pad + i * gw + gw * 0.08
        c.fillStyle = grad
        c.beginPath()
        c.roundRect(sx0, by - bh / 2 + pad, (gw * 0.84) * seg, bh - pad * 2, (bh - pad * 2) * 0.3)
        c.fill()
      }
      if (kf > 0.02) {
        const fx = x0 + pad + iw * kf
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, fx, by, bh * 1.4, '#FF7A1A', 0.5)
        c.restore()
        flame(c, fx - bh * 0.1, by + bh * 0.2, bh * (1.2 + kf * 0.6), m.t, 1)
      }
      if (full) {
        const gp = 0.5 + 0.5 * Math.sin(m.t * 10)
        c.strokeStyle = rgba(acc, 0.35 + gp * 0.4)
        c.lineWidth = u * (0.6 + gp * 0.6)
        c.beginPath()
        c.roundRect(x0 - u * 0.8, by - bh / 2 - u * 0.8, W + u * 1.6, bh + u * 1.6, bh / 2 + u * 0.8)
        c.stroke()
        const km = m.k(tFull, 0.35, E.outBack2)
        c.save()
        c.translate(x0 + W - bh * 1.2, by)
        c.rotate(-0.18)
        c.scale(km, km)
        hua(c, 'MAX', 0, 0, { size: bh * 1.15, top: '#FFFFFF', bot: SUN, rim: acc, fam: 'impact', depth: bh * 0.1 })
        c.restore()
      }
      c.restore()
      if (full) {
        const k2 = m.k(tFull + 0.1, 0.4, E.outBack2)
        vein(c, vx + vr * 2.1, vy + vr * 1.3, vr * 0.62 * k2 * (2 - beat), acc)
        const size = m.P ? u * 10 : u * 8.5
        const ty = by - bh * 1.15 - size * 1.1
        const kt = m.k(tFull + 0.05, 0.4, E.outBack2)
        if (kt > 0) {
          c.save()
          c.translate(z.cx + sx * 1.5, ty + sy * 1.5)
          c.rotate(-0.04)
          c.scale(kt, kt)
          hua(c, m.s('text2'), 0, 0, { size, top: '#FFF1E6', bot: '#FF6B3D', ink: '#2A0505', rim: acc, depth: size * 0.1, maxW: z.W })
          c.restore()
        }
      }
    }
  }),

  motion({
    id: 'va-stamp',
    name: '名场面印章',
    cat: 'variety',
    sec: 4.5,
    build: 1.4,
    note: '定格成「名场面」：先闪一下白、四周压暗、四角出现取景框，一枚带做旧斑驳的红色印章从空中砸下来（双边框 + 大字 + 英文小字 + 日期），落地震一下、溅出几点印泥；下面再补一条小标签「建议反复观看」。高光时刻、经典台词定格用',
    params: [P.text('text', '印章大字', '名场面'), P.text('text2', '印章日期', '2026.10.01'), P.text('note', '下方标签', '建议反复观看'), P.accent('#E8212E')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#E8212E')
      const fl = 1 - m.k(0.03, 0.35, E.out2)
      if (fl > 0 && m.T > 0.02) {
        c.fillStyle = rgba('#FFFFFF', fl * 0.55)
        c.fillRect(0, 0, w, h)
      }
      const kd = m.k(0.05, 0.4)
      c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.3, Math.max(w, h) * 0.72, [rgba('#000000', 0.12 * kd), rgba('#000000', 0.5 * kd)])
      c.fillRect(0, 0, w, h)
      const kb = m.k(0.1, 0.4, E.out3)
      if (kb > 0) {
        const ins = Math.min(w, h) * 0.07 + (1 - kb) * u * 5
        c.save()
        c.globalAlpha = m.A * kb
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = u * 0.5
        c.lineCap = 'round'
        const L = Math.min(w, h) * 0.08
        const top = m.P ? h * 0.12 : ins
        const bot = m.P ? h * 0.78 : h - ins
        for (const [px, py, dx, dy] of [
          [ins, top, 1, 1],
          [w - ins, top, -1, 1],
          [ins, bot, 1, -1],
          [w - ins, bot, -1, -1]
        ]) {
          c.beginPath()
          c.moveTo(px, py + dy * L)
          c.lineTo(px, py)
          c.lineTo(px + dx * L, py)
          c.stroke()
        }
        c.restore()
      }
      const tS = 0.45
      const kf = clamp((m.T - tS) / 0.22)
      if (m.T < tS) return
      const SW = m.P ? w * 0.66 : h * 0.62
      const SH = SW * 0.56
      const g = layer('va-stamp', SW, SH)
      if (!g) return
      const lw0 = SW * 0.028
      g.strokeStyle = acc
      g.lineWidth = lw0
      g.beginPath()
      g.roundRect(lw0, lw0, SW - lw0 * 2, SH - lw0 * 2, SH * 0.08)
      g.stroke()
      g.lineWidth = lw0 * 0.35
      g.beginPath()
      g.roundRect(lw0 * 2.4, lw0 * 2.4, SW - lw0 * 4.8, SH - lw0 * 4.8, SH * 0.05)
      g.stroke()
      text(g, 'MEMORABLE  MOMENT', SW / 2, SH * 0.2, { size: SH * 0.075, weight: 800, fam: 'en', color: acc, ls: SH * 0.02 })
      text(g, m.s('text'), SW / 2, SH * 0.5, { size: SH * 0.36, weight: 900, fam: 'kai', color: acc, maxW: SW * 0.8, ls: SH * 0.03 })
      const ds = `★  ${m.s('text2')}  ★`
      text(g, ds, SW / 2, SH * 0.8, { size: SH * 0.085, weight: 800, fam: 'num', color: acc, ls: SH * 0.012 })
      line(g, SW * 0.14, SH * 0.29, SW * 0.86, SH * 0.29, acc, lw0 * 0.25)
      line(g, SW * 0.14, SH * 0.69, SW * 0.86, SH * 0.69, acc, lw0 * 0.25)
      // 做旧：在离屏层上扣掉斑点和划痕
      g.globalCompositeOperation = 'destination-out'
      const R = rng(41)
      g.fillStyle = '#000'
      g.beginPath()
      for (let i = 0; i < 220; i++) {
        const px = R() * SW
        const py = R() * SH
        const r = SW * (0.0015 + R() * R() * 0.007)
        g.moveTo(px + r, py)
        g.arc(px, py, r, 0, TAU)
      }
      g.fill()
      g.strokeStyle = '#000'
      for (let i = 0; i < 7; i++) {
        g.lineWidth = SW * (0.002 + R() * 0.003)
        const px = R() * SW
        const py = R() * SH
        g.beginPath()
        g.moveTo(px, py)
        g.lineTo(px + (R() - 0.3) * SW * 0.3, py + (R() - 0.5) * SH * 0.12)
        g.stroke()
      }
      g.globalCompositeOperation = 'source-over'
      const sc = kf < 1 ? lerp(2.3, 1, E.in3(kf)) : 1 + 0.07 * Math.exp(-(m.T - tS - 0.22) * 9) * Math.sin((m.T - tS - 0.22) * 30)
      const cy = m.P ? h * 0.4 : h * 0.47
      const land = m.T - tS - 0.22
      const sh = land > 0 && land < 0.3 ? (1 - land / 0.3) * u * 1.2 : 0
      c.save()
      c.translate(w / 2 + Math.sin(m.t * 90) * sh, cy + Math.cos(m.t * 70) * sh)
      c.rotate(-0.16)
      c.scale(sc, sc)
      c.globalAlpha = m.A * clamp(kf * 2) * 0.94
      c.drawImage(g.canvas, -SW / 2, -SH / 2)
      c.restore()
      if (land > 0) {
        shock(c, w / 2, cy, clamp(land / 0.5), SW * 0.3, SW * 0.75, '#FFFFFF', u * 0.5)
        for (let i = 0; i < 9; i++) {
          const a = hash(i, 21) * TAU
          const d = SW * (0.42 + hash(i, 22) * 0.2) * E.out3(clamp(land / 0.18))
          dot(c, w / 2 + Math.cos(a) * d, cy + Math.sin(a) * d * 0.62, SW * (0.006 + hash(i, 23) * 0.012), rgba(acc, 0.9))
        }
      }
      const note = m.s('note')
      const kn = m.k(tS + 0.5, 0.4, E.outBack)
      if (note && kn > 0) {
        const fs = m.P ? u * 3.8 : u * 3
        c.save()
        c.translate(w / 2, cy + SH * 0.5 + fs * 2.2)
        c.scale(kn, kn)
        pill(c, `▶ ${note}`, 0, 0, { size: fs, bg: '#FFFFFF', color: acc, weight: 900, align: 'center', stroke: INK })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-paddles',
    name: '评委举牌',
    cat: 'variety',
    sec: 6,
    build: 3.2,
    note: '一排评委打分牌依次从下面举起来：先露出彩色背面，再一翻亮出分数，木柄上挂着评委名牌，举着的牌子轻轻晃；全部亮完后最高分那块戴上皇冠发光，上方弹出「平均分」并滚动到结果。选秀、比赛、才艺打分用',
    params: [P.text('text', '分数（| 分隔）', '9.6|10|9.8|9.9'), P.text('names', '评委（| 分隔）', '导师 A|导师 B|导师 C|导师 D'), P.text('title', '汇总标题', '平均分'), P.accent(SUN)],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const acc = m.col('accent', SUN)
      const scores = splitItems(m.s('text')).slice(0, 6)
      const names = splitItems(m.s('names'))
      const N = scores.length
      if (!N) return
      const vals = scores.map((s) => toNum(s, 0))
      const best = vals.indexOf(Math.max(...vals))
      const spanW = z.W * (m.P ? 0.98 : 0.78)
      const sp = spanW / N
      const r = Math.min(sp * 0.4, m.P ? u * 10 : u * 8.5)
      const baseY = m.P ? h * 0.56 : h * 0.62
      const tAll = 0.2 + N * 0.22 + 0.8
      for (let i = 0; i < N; i++) {
        const t0 = 0.2 + i * 0.22
        const kr = m.k(t0, 0.55, E.outBack)
        if (kr <= 0) continue
        const kf = m.k(t0 + 0.45, 0.35, E.io2)
        const x = z.cx - spanW / 2 + sp * (i + 0.5)
        const y = lerp(h + r * 2.5, baseY, kr) + Math.sin(m.t * 2.2 + i * 1.3) * u * 0.4
        const col = POP[i % POP.length]
        c.save()
        c.translate(x, y)
        c.rotate(Math.sin(m.t * 1.7 + i) * 0.04)
        // 木柄
        c.fillStyle = lin(c, -r * 0.1, 0, r * 0.1, 0, ['#B7793F', '#E3A866', '#A0632D'])
        c.fillRect(-r * 0.1, r * 0.85, r * 0.2, r * 3)
        c.strokeStyle = INK
        c.lineWidth = u * 0.35
        c.strokeRect(-r * 0.1, r * 0.85, r * 0.2, r * 3)
        const nm = names[i] ?? ''
        if (nm) pill(c, nm, 0, r * 1.8, { size: r * 0.3, bg: INK, color: '#FFFFFF', weight: 800, align: 'center', stroke: 'rgba(255,255,255,0.5)' })
        const isBest = i === best && m.T > tAll
        if (isBest) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          glow(c, 0, 0, r * 1.9, acc, 0.45 + 0.15 * Math.sin(m.t * 5))
          c.restore()
        }
        const sx = Math.max(0.02, Math.abs(Math.cos(kf * Math.PI)))
        const front = kf > 0.5
        c.save()
        c.scale(sx, 1)
        shadow(c, 'rgba(0,0,0,0.35)', u * 2, u * 0.8)
        dot(c, 0, 0, r, INK)
        noShadow(c)
        if (front) {
          dot(c, 0, 0, r * 0.92, col)
          dot(c, 0, 0, r * 0.76, lin(c, 0, -r, 0, r, ['#FFFFFF', '#F1F1F6']))
          text(c, scores[i], 0, r * 0.04, { size: r * 0.72, weight: 900, fam: 'num', color: INK, maxW: r * 1.35 })
        } else {
          dot(c, 0, 0, r * 0.92, lin(c, 0, -r, 0, r, [shade(col, 0.2), shade(col, -0.25)]))
          star(c, 0, 0, r * 0.42, r * 0.18, 5)
          c.fillStyle = 'rgba(255,255,255,0.85)'
          c.fill()
        }
        c.restore()
        if (isBest) {
          const kc = m.k(tAll, 0.4, E.outBack2)
          if (kc > 0) {
            c.save()
            c.translate(0, -r * 1.12)
            c.rotate(-0.12)
            c.scale(kc, kc)
            icon(c, 'crown', 0, 0, r * 0.9, acc, { fill: true })
            icon(c, 'crown', 0, 0, r * 0.9, INK, { lw: 1.6 })
            c.restore()
          }
        }
        c.restore()
      }
      const ka = m.k(tAll, 0.45, E.outBack)
      if (ka > 0) {
        const avg = vals.reduce((a, b) => a + b, 0) / N
        const fs = m.P ? u * 9 : u * 7.5
        const ty = baseY - r * 2.1 - fs * 0.4
        c.save()
        c.translate(z.cx, ty)
        c.scale(ka, ka)
        const lab = m.s('title')
        const lw = measure(c, lab, { size: fs * 0.36, weight: 900 })
        pill(c, lab, -fs * 1.6 - lw / 2, 0, { size: fs * 0.36, bg: acc, color: INK, weight: 900, align: 'center', stroke: INK })
        hua(c, countUp(fmtNum(avg, { dec: 2 }), m.k(tAll + 0.1, 0.9, E.out3)), fs * 0.55, 0, { size: fs, top: '#FFFFFF', bot: acc, rim: TANG, fam: 'num', depth: fs * 0.08 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-wheel',
    name: '幸运大转盘',
    cat: 'variety',
    sec: 6.5,
    build: 4.4,
    note: '游戏环节转盘：外圈一圈跑马灯泡追着亮，盘面按选项分色，转起来先快后慢（越来越慢的减速曲线），顶上的指针每过一根格挡就被拨一下；停下后中奖那格一闪一闪，下面弹出「抽中：××」并喷彩纸。选项用 | 分隔，停在第几项可以指定',
    params: [
      P.text('text', '选项（| 分隔）', '再来一次|唱首歌|真心话|大冒险|免罚卡|喝苦瓜汁'),
      P.num('pick', '停在第几项', 3, 1, 12, 1),
      P.text('title', '标题', '幸运大转盘'),
      P.accent(HOT)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', HOT)
      const items = splitItems(m.s('text')).slice(0, 12)
      const n = items.length
      if (n < 2) return
      const pick = clamp(Math.round(m.n('pick', 3)) - 1, 0, n - 1)
      const R = m.P ? w * 0.36 : h * 0.27
      const cx = w / 2
      const cy = m.P ? h * 0.37 : h * 0.47
      const seg = TAU / n
      const kin = m.k(0, 0.5, E.outBack)
      if (kin <= 0) return
      const sp0 = 0.5
      const spD = 3.4
      const kS = E.out4(clamp((m.T - sp0) / spD))
      const final = 6 * TAU - pick * seg + seg * 0.16
      const rot = final * kS
      const stopped = m.T >= sp0 + spD
      const title = m.s('title')
      if (title) {
        const fs = m.P ? u * 7 : u * 5.2
        hua(c, title, cx, cy - R * 1.32, { size: fs, top: '#FFFFFF', bot: SUN, rim: acc, depth: fs * 0.08, maxW: w * 0.8 })
      }
      c.save()
      c.translate(cx, cy)
      c.scale(kin, kin)
      shadow(c, 'rgba(0,0,0,0.45)', u * 4, u * 1.5)
      dot(c, 0, 0, R * 1.13, INK)
      noShadow(c)
      dot(c, 0, 0, R * 1.08, lin(c, 0, -R, 0, R, ['#FFE38A', '#F2B705', '#C98A00']))
      const nb = Math.max(16, n * 3)
      const chase = Math.floor(m.t * 8)
      for (let i = 0; i < nb; i++) {
        const a = (i / nb) * TAU
        const lit = (i + chase) % 3 === 0
        const bx = Math.cos(a) * R * 1.04
        const by = Math.sin(a) * R * 1.04
        if (lit) glow(c, bx, by, R * 0.07, '#FFF7CC', 0.9)
        dot(c, bx, by, R * 0.026, lit ? '#FFFFFF' : '#8A5A00')
      }
      dot(c, 0, 0, R * 0.995, INK)
      for (let i = 0; i < n; i++) {
        const a0 = -Math.PI / 2 + rot + i * seg - seg / 2
        const col = segCol(i, n)
        c.beginPath()
        c.moveTo(0, 0)
        c.arc(0, 0, R * 0.97, a0, a0 + seg)
        c.closePath()
        c.fillStyle = col
        c.fill()
        if (stopped && i === pick) {
          c.fillStyle = rgba('#FFFFFF', 0.22 + 0.25 * (0.5 + 0.5 * Math.sin(m.t * 10)))
          c.fill()
        }
      }
      c.fillStyle = radial(c, 0, 0, R * 0.3, R * 0.97, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.2)'])
      circle(c, 0, 0, R * 0.97)
      c.fill()
      c.strokeStyle = 'rgba(255,255,255,0.9)'
      c.lineWidth = Math.max(1.5, R * 0.012)
      c.beginPath()
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + rot + i * seg - seg / 2
        c.moveTo(0, 0)
        c.lineTo(Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97)
      }
      c.stroke()
      for (let i = 0; i < n; i++) {
        const a = rot + i * seg
        const col = segCol(i, n)
        const arc = seg * R * 0.64
        c.save()
        c.rotate(a)
        const fs = Math.min(R * 0.13, (arc * 0.82) / Math.max(2, Array.from(items[i]).length))
        text(c, items[i], 0, -R * 0.66, { size: fs, weight: 900, color: onColor(col, INK, '#FFFFFF'), maxW: arc * 0.9 })
        c.restore()
      }
      dot(c, 0, 0, R * 0.17, INK)
      dot(c, 0, 0, R * 0.135, radial(c, -R * 0.04, -R * 0.05, 0, R * 0.16, ['#FFFFFF', '#FFE38A', '#E0A800']))
      star(c, 0, 0, R * 0.075, R * 0.032, 5)
      c.fillStyle = acc
      c.fill()
      // 指针：每过一根格挡被拨一下
      const ph = fract(rot / seg + 0.5)
      const speed = stopped ? 0 : 1 - clamp((m.T - sp0) / spD)
      const flick = ph < 0.22 ? Math.sin((ph / 0.22) * Math.PI) * Math.min(1, speed * 2.2) : 0
      c.save()
      c.translate(0, -R * 1.1)
      c.rotate(-flick * 0.45)
      c.beginPath()
      c.moveTo(-R * 0.1, -R * 0.06)
      c.lineTo(R * 0.1, -R * 0.06)
      c.lineTo(0, R * 0.2)
      c.closePath()
      c.fillStyle = acc
      c.fill()
      c.strokeStyle = INK
      c.lineWidth = R * 0.025
      c.lineJoin = 'round'
      c.stroke()
      dot(c, 0, -R * 0.04, R * 0.035, '#FFFFFF')
      c.restore()
      c.restore()
      if (stopped) {
        const tr = m.T - sp0 - spD
        const kr = m.k(sp0 + spD + 0.1, 0.45, E.outBack2)
        const fs = m.P ? u * 6.5 : u * 5
        const ry = cy + R * 1.34
        c.save()
        c.translate(cx, ry)
        c.scale(kr, kr)
        hua(c, `抽中：${items[pick]}`, 0, 0, { size: fs, top: '#FFFFFF', bot: SUN, rim: acc, depth: fs * 0.08, maxW: w * 0.86 })
        c.restore()
        confetti(c, { seed: 12, n: 70, t: tr, x: cx, y: ry, ang: -Math.PI / 2, spread: 2.2, speed: u * 120, g: u * 160, colors: POP, size: u * 1.3, life: 2.4 })
      }
    }
  }),

  motion({
    id: 'va-pk',
    name: '红蓝 PK 条',
    cat: 'variety',
    sec: 6,
    build: 2.8,
    note: '顶部的对抗血条：两边斜切队伍名牌（头像圆 + 队名）从左右滑进来，中间「VS」砸下带冲击圈；下面一根红蓝对顶的能量条，两边比分滚动、交界处一团电火花跟着推，最后停在真实比例并保持微小的拉锯，领先一方头上冒「领先」。两队对抗、投票对决、battle 用',
    params: [
      P.text('a', '左方', '红队'),
      P.text('b', '右方', '蓝队'),
      P.text('va', '左方分数', '62'),
      P.text('vb', '右方分数', '38'),
      P.color('ca', '左方色', '#FF3B5C'),
      P.color('cb', '右方色', '#3B82F6')
    ],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const ca = m.col('ca', '#FF3B5C')
      const cb = m.col('cb', '#3B82F6')
      const va = Math.max(0, toNum(m.s('va'), 50))
      const vb = Math.max(0, toNum(m.s('vb'), 50))
      const ratio = va + vb > 0 ? va / (va + vb) : 0.5
      const BW = z.W * (m.P ? 1 : 0.8)
      const x0 = z.cx - BW / 2
      const top = m.P ? h * 0.15 : h * 0.1
      const ph = m.P ? u * 7.4 : u * 6.2
      const bh = m.P ? u * 4.6 : u * 3.8
      const by = top + ph + u * 2.2 + bh / 2
      const kp = m.k(0, 0.5, E.out3)
      const pw = BW * 0.36
      const sk = ph * 0.35
      for (const sd of [-1, 1]) {
        const col = sd < 0 ? ca : cb
        const name = sd < 0 ? m.s('a') : m.s('b')
        const px = sd < 0 ? x0 - (1 - kp) * pw : x0 + BW - pw + (1 - kp) * pw
        c.save()
        c.globalAlpha = m.A * kp
        shadow(c, 'rgba(0,0,0,0.4)', u * 2, u * 0.8)
        slant(c, px, top, pw, ph, sd < 0 ? -sk : sk)
        c.fillStyle = lin(c, px, top, px + pw, top + ph, sd < 0 ? [shade(col, 0.15), shade(col, -0.25)] : [shade(col, -0.25), shade(col, 0.15)])
        c.fill()
        noShadow(c)
        c.strokeStyle = INK
        c.lineWidth = u * 0.45
        c.stroke()
        const ar = ph * 0.34
        const ax = sd < 0 ? px + ph * 0.55 : px + pw - ph * 0.55
        dot(c, ax, top + ph / 2, ar * 1.12, '#FFFFFF')
        dot(c, ax, top + ph / 2, ar, lin(c, ax - ar, top, ax + ar, top + ph, [shade(col, 0.4), col]))
        text(c, Array.from(name.trim())[0] ?? '?', ax, top + ph / 2 + ar * 0.05, { size: ar * 1.05, weight: 900, color: '#FFFFFF' })
        text(c, name, sd < 0 ? ax + ar * 1.6 : ax - ar * 1.6, top + ph / 2, { size: ph * 0.36, weight: 900, color: '#FFFFFF', align: sd < 0 ? 'left' : 'right', maxW: pw - ph * 1.6 })
        c.restore()
      }
      const kv = m.k(0.45, 0.35, E.out3)
      if (kv > 0) {
        const vs = ph * 1.05
        const sc = lerp(3, 1, kv) * (1 + 0.04 * Math.sin(m.t * 6) * m.k(1, 0.4))
        c.save()
        c.globalAlpha = m.A * clamp(kv * 2)
        c.translate(z.cx, top + ph / 2)
        c.rotate(-0.08)
        c.scale(sc, sc)
        hua(c, 'VS', 0, 0, { size: vs, top: '#FFF6B0', bot: SUN, rim: HOT, fam: 'impact', depth: vs * 0.1 })
        c.restore()
        shock(c, z.cx, top + ph / 2, m.k(0.8, 0.5, E.out2), ph * 0.6, ph * 2.4, '#FFFFFF', u * 0.5)
      }
      const kb = m.k(0.7, 0.4, E.out3)
      if (kb <= 0) return
      const live = Math.sin(m.t * 1.7) * 0.012 * m.k(2.6, 0.5)
      const r = lerp(0.5, ratio, E.io3(m.k(1.0, 1.6))) + live
      const jx = x0 + BW * clamp(r, 0.04, 0.96)
      c.save()
      c.globalAlpha = m.A * kb
      c.beginPath()
      c.roundRect(x0, by - bh / 2, BW, bh, bh / 2)
      c.fillStyle = INK
      c.fill()
      c.save()
      c.clip()
      c.fillStyle = lin(c, 0, by - bh / 2, 0, by + bh / 2, [shade(ca, 0.25), ca, shade(ca, -0.2)])
      c.fillRect(x0, by - bh / 2, jx - x0, bh)
      c.fillStyle = lin(c, 0, by - bh / 2, 0, by + bh / 2, [shade(cb, 0.25), cb, shade(cb, -0.2)])
      c.fillRect(jx, by - bh / 2, x0 + BW - jx, bh)
      stripes(c, x0, by - bh / 2, jx - x0, bh, bh * 0.9, 'rgba(255,255,255,0.12)', m.t * u * 14)
      stripes(c, jx, by - bh / 2, x0 + BW - jx, bh, bh * 0.9, 'rgba(255,255,255,0.12)', -m.t * u * 14)
      c.fillStyle = 'rgba(255,255,255,0.22)'
      c.fillRect(x0, by - bh / 2, BW, bh * 0.32)
      c.restore()
      c.strokeStyle = INK
      c.lineWidth = u * 0.45
      c.beginPath()
      c.roundRect(x0, by - bh / 2, BW, bh, bh / 2)
      c.stroke()
      const kn = m.k(1.0, 1.6, E.out3)
      text(c, countUp(m.s('va'), kn), x0 + bh * 0.6, by, { size: bh * 0.62, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', stroke: 'rgba(0,0,0,0.35)', sw: bh * 0.08 })
      text(c, countUp(m.s('vb'), kn), x0 + BW - bh * 0.6, by, { size: bh * 0.62, weight: 900, fam: 'num', color: '#FFFFFF', align: 'right', stroke: 'rgba(0,0,0,0.35)', sw: bh * 0.08 })
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, jx, by, bh * 1.5, '#FFFFFF', 0.55)
      for (let i = 0; i < 6; i++) {
        const a = hash(i + Math.floor(m.t * 14) * 7, 3) * TAU
        const d = bh * (0.4 + hash(i, Math.floor(m.t * 14)) * 0.7)
        sparkle(c, jx + Math.cos(a) * d, by + Math.sin(a) * d * 0.8, bh * 0.22, i % 2 ? SUN : '#FFFFFF', 0.9, a)
      }
      c.restore()
      const pts = boltPts(jx, by - bh * 0.9, jx, by + bh * 0.9, Math.floor(m.t * 12), 3, 0.5)
      strokeBolt(c, pts, u * 0.22, SUN, 0.9)
      c.restore()
      const kl = m.k(2.6, 0.4, E.outBack2)
      if (kl > 0 && va !== vb) {
        const left = va > vb
        const lx = left ? x0 + pw * 0.62 : x0 + BW - pw * 0.62
        c.save()
        c.translate(lx, top - ph * 0.32)
        c.rotate(left ? -0.08 : 0.08)
        c.scale(kl, kl)
        pill(c, '领先', 0, 0, { size: ph * 0.26, bg: SUN, color: INK, weight: 900, align: 'center', stroke: INK })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-alert',
    name: '高能预警',
    cat: 'variety',
    sec: 5,
    build: 1,
    note: '整屏进入警戒状态：上下两条黄黑警示带从两边横扫进来，带子里滚动「WARNING · 前方高能」字条；四周一圈红光呼吸闪，中间圆角警告三角弹出，大字「高能预警」砸下来并时不时故障抖一下（红青错位 + 横向切片）。高能片段、名场面之前用',
    params: [P.text('text', '大字', '高能预警'), P.text('text2', '滚动字条', 'WARNING · 前方高能 · 非战斗人员请迅速撤离'), P.accent('#FF2D2D')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF2D2D')
      const pulse = 0.5 + 0.5 * Math.sin(m.t * 6)
      const kv = m.k(0, 0.4)
      c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.35, Math.max(w, h) * 0.72, [rgba(acc, 0), rgba(acc, (0.22 + pulse * 0.28) * kv)])
      c.fillRect(0, 0, w, h)
      const bhh = m.P ? u * 6 : u * 5
      const bands: Array<[number, number]> = m.P
        ? [
          [h * 0.12, 1],
          [h * 0.64, -1]
        ]
        : [
          [h * 0.07, 1],
          [h * 0.86, -1]
        ]
      const msg = m.s('text2')
      bands.forEach(([y, dir], bi) => {
        const kb = m.k(0.05 + bi * 0.1, 0.4, E.out3)
        if (kb <= 0) return
        const bw = w * kb
        const bx = dir > 0 ? 0 : w - bw
        c.save()
        c.beginPath()
        c.rect(bx, y - bhh / 2, bw, bhh)
        c.clip()
        c.fillStyle = SUN
        c.fillRect(bx, y - bhh / 2, bw, bhh)
        const sh = bhh * 0.24
        stripes(c, bx, y - bhh / 2, bw, sh, sh * 2.2, INK, m.t * u * 8 * dir)
        stripes(c, bx, y + bhh / 2 - sh, bw, sh, sh * 2.2, INK, m.t * u * 8 * dir)
        const fs = bhh * 0.34
        const unit = `${msg}     `
        const uw = Math.max(1, measure(c, unit, { size: fs, weight: 900 }))
        const off = fract((m.t * u * 9) / uw) * uw
        for (let x = -off * dir - uw; x < w + uw; x += uw) text(c, unit, x, y + fs * 0.04, { size: fs, weight: 900, color: INK, align: 'left' })
        c.restore()
      })
      const cy = m.P ? h * 0.36 : h * 0.44
      const size = m.P ? u * 13 : u * 12
      const ki = m.k(0.25, 0.45, E.outBack2)
      if (ki > 0) {
        const tr = size * 0.75
        const iy = cy - size * 1.05
        c.save()
        c.translate(w / 2, iy)
        c.scale(ki * (1 + 0.05 * pulse), ki * (1 + 0.05 * pulse))
        c.beginPath()
        c.moveTo(0, -tr * 0.62)
        c.lineTo(tr * 0.62, tr * 0.46)
        c.lineTo(-tr * 0.62, tr * 0.46)
        c.closePath()
        c.lineJoin = 'round'
        c.strokeStyle = INK
        c.lineWidth = tr * 0.28
        c.stroke()
        c.fillStyle = SUN
        c.fill()
        c.strokeStyle = SUN
        c.lineWidth = tr * 0.14
        c.stroke()
        text(c, '!', 0, tr * 0.08, { size: tr * 0.62, weight: 900, fam: 'impact', color: INK })
        c.restore()
      }
      const kt = m.k(0.4, 0.3, E.out3)
      if (kt > 0) {
        const sc = lerp(1.7, 1, kt)
        const gl = fract(m.t / 0.8)
        const glitch = m.T > 1 && gl < 0.14
        const o: HuaO = { size, top: '#FFFFFF', bot: '#FFC2C2', ink: '#3A0000', rim: acc, depth: size * 0.1, maxW: z.W }
        const s = m.s('text')
        c.save()
        c.translate(w / 2, cy)
        c.scale(sc, sc)
        c.globalAlpha = m.A * clamp(kt * 2)
        if (glitch) {
          const d = u * 1.1
          c.save()
          c.globalCompositeOperation = 'lighter'
          text(c, s, -d, 0, { size, weight: 900, fam: 'round', color: 'rgba(0,255,255,0.55)', maxW: z.W })
          text(c, s, d, 0, { size, weight: 900, fam: 'round', color: 'rgba(255,0,80,0.55)', maxW: z.W })
          c.restore()
          const cuts = 3
          for (let j = 0; j < cuts; j++) {
            const y0 = -size * 0.7 + (j * size * 1.4) / cuts
            c.save()
            c.beginPath()
            c.rect(-w, y0, w * 2, (size * 1.4) / cuts)
            c.clip()
            hua(c, s, (hash(j, Math.floor(m.t * 20)) - 0.5) * u * 4, 0, o)
            c.restore()
          }
        } else hua(c, s, 0, 0, o)
        c.restore()
      }
    }
  })
]

// ── C 段用的小工具 ──────────────────────────────────────────────────

/** 圆滚滚的小黄鸟（嘴朝左），flap -1..1 */
function birdie(c: C, x: number, y: number, s: number, flap: number, col: string): void {
  c.save()
  c.translate(x, y)
  c.lineWidth = s * 0.16
  c.strokeStyle = INK
  c.lineJoin = 'round'
  c.beginPath()
  c.moveTo(-s * 0.85, -s * 0.05)
  c.lineTo(-s * 1.38, s * 0.1)
  c.lineTo(-s * 0.85, s * 0.28)
  c.closePath()
  c.fillStyle = TANG
  c.fill()
  c.stroke()
  dot(c, 0, 0, s, radial(c, -s * 0.3, -s * 0.4, 0, s * 1.3, [shade(col, 0.4), col]))
  circle(c, 0, 0, s)
  c.stroke()
  c.save()
  c.translate(s * 0.18, s * 0.16)
  c.rotate(-0.35 + flap * 0.55)
  c.beginPath()
  c.ellipse(s * 0.2, 0, s * 0.52, s * 0.28, 0, 0, TAU)
  c.fillStyle = shade(col, -0.18)
  c.fill()
  c.stroke()
  c.restore()
  // 晕乎乎的 × 眼
  const ex = -s * 0.4
  const ey = -s * 0.24
  const e = s * 0.13
  line(c, ex - e, ey - e, ex + e, ey + e, INK, s * 0.12)
  line(c, ex - e, ey + e, ex + e, ey - e, INK, s * 0.12)
  c.restore()
}

/** OSD 字：白字 + 红青错位（录像机屏显） */
function osd(c: C, s: string, x: number, y: number, size: number, align: CanvasTextAlign, u: number): void {
  const d = u * 0.25
  c.save()
  c.globalCompositeOperation = 'lighter'
  text(c, s, x - d, y, { size, weight: 800, fam: 'mono', color: 'rgba(255,0,60,0.6)', align })
  text(c, s, x + d, y, { size, weight: 800, fam: 'mono', color: 'rgba(0,220,255,0.6)', align })
  c.restore()
  text(c, s, x, y, { size, weight: 800, fam: 'mono', color: '#FFFFFF', align, shadow: 'rgba(0,0,0,0.5)', blur: u * 0.6 })
}

const VARIETY_C: MotionAssetDef[] = [
  motion({
    id: 'va-replay',
    name: 'REPLAY 回放',
    cat: 'variety',
    sec: 5,
    build: 1.8,
    note: '老录像带回放屏显：整屏扫描线、一条跟踪噪点带上下滚，前一秒多是「◀◀ REWIND」倒带（时码飞快往回倒、画面有撕裂线），然后切成「▶ SLOW ×0.5」慢放，右上角 REPLAY，右下角弹出反白斜切角标「精彩回放」。名场面再看一遍时套在回放片段上',
    params: [P.text('text', '角标大字', '精彩回放'), P.text('tc', '时码（时:分:秒）', '00:12:08'), P.text('rate', '慢放倍率', '×0.5')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const rw = 1.4
      const rew = m.T < rw
      const kA = m.k(0, 0.25)
      c.fillStyle = rgba('#0A0A14', 0.18 * kA)
      c.fillRect(0, 0, w, h)
      c.fillStyle = rgba('#000000', 0.16 * kA)
      c.beginPath()
      const gap = Math.max(3, u * 0.4)
      for (let y = 0; y < h; y += gap) c.rect(0, y, w, gap * 0.4)
      c.fill()
      const bandY = (fract(m.t * (rew ? 0.9 : 0.25)) * 1.3 - 0.15) * h
      const bh = h * (rew ? 0.09 : 0.04)
      const tick = Math.floor(m.t * 24)
      c.save()
      c.globalAlpha = m.A * kA * (rew ? 0.75 : 0.35)
      c.fillStyle = 'rgba(255,255,255,0.06)'
      c.fillRect(0, bandY - bh / 2, w, bh)
      c.fillStyle = 'rgba(255,255,255,0.75)'
      c.beginPath()
      for (let i = 0; i < 70; i++) {
        const ny = bandY + (hash(i, tick) - 0.5) * bh
        const nx = hash(i + 50, tick) * w
        c.rect(nx, ny, u * (2 + hash(i, tick + 3) * 14), Math.max(1, u * 0.18))
      }
      c.fill()
      c.restore()
      if (rew && kA > 0) {
        for (let i = 0; i < 3; i++) {
          const ty = hash(i, Math.floor(m.t * 12)) * h
          line(c, 0, ty, w, ty, 'rgba(255,255,255,0.25)', Math.max(1, u * 0.15))
        }
      }
      const top = m.P ? h * 0.14 : h * 0.1
      const fs = m.P ? u * 4.6 : u * 4
      const by = m.P ? h * 0.63 : h * 0.9
      if (kA > 0.5) {
        const on = fract(m.t / 0.8) < 0.6
        if (rew) {
          if (on) osd(c, '◀◀', z.L, top, fs, 'left', u)
          osd(c, 'REWIND', z.L + fs * 2.4, top, fs, 'left', u)
        } else {
          osd(c, '▶', z.L, top, fs, 'left', u)
          osd(c, `SLOW ${m.s('rate')}`, z.L + fs * 1.5, top, fs, 'left', u)
        }
        osd(c, 'REPLAY', z.R, top, fs, 'right', u)
        const [hh, mm, ss] = m.s('tc', '00:12:08').split(':').map((n) => Number(n) || 0)
        const base = hh * 3600 + mm * 60 + ss
        const back = rew ? (m.T / rw) * 9 : 9 - (m.T - rw) * 0.5
        const cur = Math.max(0, base - back)
        const p2 = (v: number): string => String(Math.floor(v)).padStart(2, '0')
        const tc = `${p2(cur / 3600)}:${p2((cur % 3600) / 60)}:${p2(cur % 60)}:${p2(fract(cur) * 30)}`
        osd(c, `SP  ${tc}`, z.L, by, fs * 0.9, 'left', u)
      }
      const kb = m.k(rw - 0.1, 0.45, E.outBack)
      if (kb > 0) {
        const size = m.P ? u * 5.6 : u * 5
        const s = m.s('text')
        const tw = measure(c, s, { size, weight: 900 })
        const pw = tw + size * 1.6
        const ph = size * 1.55
        c.save()
        c.translate(z.R, by - (m.P ? size * 2.2 : 0))
        c.scale(kb, kb)
        c.save()
        c.globalCompositeOperation = 'lighter'
        slant(c, -pw - u * 0.5, -ph / 2, pw, ph, ph * 0.3)
        c.fillStyle = 'rgba(255,0,60,0.55)'
        c.fill()
        slant(c, -pw + u * 0.5, -ph / 2, pw, ph, ph * 0.3)
        c.fillStyle = 'rgba(0,220,255,0.55)'
        c.fill()
        c.restore()
        slant(c, -pw, -ph / 2, pw, ph, ph * 0.3)
        c.fillStyle = '#FFFFFF'
        c.fill()
        text(c, s, -pw / 2, size * 0.04, { size, weight: 900, color: '#0B0B12', ls: size * 0.06 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-dizzy',
    name: '眼冒金星',
    cat: 'variety',
    sec: 5,
    build: 0.8,
    note: '被打懵 / 转晕了：头顶一圈有透视的椭圆轨道，几颗金星和两只「× 眼」小黄鸟绕着头转（转到后面变小变暗、转到前面变大），轨道虚线淡淡的，旁边一串歪歪扭扭的「晕~」波浪字。用外层位置把轨道对到人物头顶',
    params: [P.text('text', '字', '晕了~'), P.num('n', '星星 + 小鸟数', 6, 3, 9, 1)],
    draw(m) {
      const { c, u } = m
      const cx = m.w / 2
      const cy = m.P ? m.h * 0.24 : m.h * 0.26
      const rx = m.P ? u * 22 : u * 17
      const ry = rx * 0.26
      const kin = m.k(0, 0.5, E.outBack)
      if (kin <= 0) return
      const n = Math.round(m.n('n', 6))
      const spin = m.t * 2.4
      c.save()
      c.globalAlpha = m.A * 0.4 * clamp(kin)
      c.setLineDash([u * 1.2, u * 1])
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(1, u * 0.25)
      c.beginPath()
      c.ellipse(cx, cy, rx * kin, ry * kin, -0.1, 0, TAU)
      c.stroke()
      c.setLineDash([])
      c.restore()
      const list = Array.from({ length: n }, (_, i) => {
        const a = spin + (i * TAU) / n
        return { i, a, d: Math.sin(a) }
      }).sort((p, q) => p.d - q.d)
      for (const it of list) {
        const ca = Math.cos(it.a)
        const sa = Math.sin(it.a)
        const ox = ca * rx * kin
        const oy = sa * ry * kin
        const x = cx + ox * Math.cos(-0.1) - oy * Math.sin(-0.1)
        const y = cy + ox * Math.sin(-0.1) + oy * Math.cos(-0.1)
        const depth = (it.d + 1) / 2
        const sc = 0.62 + 0.38 * depth
        c.save()
        c.globalAlpha = m.A * (0.55 + 0.45 * depth)
        const bird = it.i % 3 === 1
        if (bird) {
          c.translate(x, y)
          c.scale(sa < 0 ? -1 : 1, 1)
          birdie(c, 0, Math.sin(m.t * 9 + it.i) * u * 0.4, u * 2.4 * sc, Math.sin(m.t * 16 + it.i), SUN)
        } else {
          const s = u * 2.8 * sc
          c.translate(x, y)
          c.rotate(m.t * 3 + it.i)
          star(c, 0, 0, s, s * 0.46, 5)
          c.fillStyle = radial(c, -s * 0.2, -s * 0.3, 0, s * 1.2, ['#FFF7B0', SUN, TANG])
          c.fill()
          c.strokeStyle = INK
          c.lineWidth = s * 0.16
          c.lineJoin = 'round'
          c.stroke()
        }
        c.restore()
      }
      const kt = m.k(0.4, 0.4, E.outBack)
      if (kt > 0) {
        const fs = m.P ? u * 5.4 : u * 4.6
        c.save()
        c.translate(cx + rx * 1.12, cy - ry * 1.6)
        c.rotate(0.12)
        c.scale(kt, kt)
        chars(c, m.s('text'), 0, 0, { size: fs, weight: 900, fam: 'round', color: '#FFFFFF', stroke: INK, sw: fs * 0.2, align: 'left' }, (i) => ({
          dy: Math.sin(m.t * 4 + i * 0.9) * fs * 0.18,
          r: Math.sin(m.t * 3 + i) * 0.18
        }))
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-stage',
    name: '追光登场',
    cat: 'variety',
    sec: 6,
    build: 2.2,
    note: '舞台追光：整个画面暗下来，一束带柔边的追光从左边扫到中间落定，光柱里飘着灰尘颗粒、地上一圈光池；落定后下方亮出「有请」+ 金色衬线大名 + 身份小字，两边闪着金星。嘉宾出场、选手亮相、揭晓人物用',
    params: [P.text('text', '小字', '有请'), P.text('name', '名字', '神秘嘉宾'), P.text('role', '身份', '人气歌手 · 本期飞行嘉宾'), P.accent('#FFD27A')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD27A')
      const kd = m.k(0, 0.4)
      const ks = m.k(0.2, 1.3, E.io3)
      const px = lerp(w * 0.14, w * 0.5, ks) + Math.sin(m.t * 0.8) * u * 0.6 * m.k(1.5, 0.5)
      const py = m.P ? h * 0.56 : h * 0.7
      const prx = m.P ? w * 0.3 : w * 0.15
      const pry = prx * 0.24
      const sx = w * 0.5 + (px - w * 0.5) * 0.35
      const sy = -h * 0.08
      const ct = u * 2
      // 暗场画在 1/10 分辨率的离屏层上再放大回来：放大时的插值就是柔边（canvas filter blur 太慢）
      const ls = 0.1
      const g = layer('va-stage', w * ls, h * ls)
      if (!g) return
      g.setTransform(ls, 0, 0, ls, 0, 0)
      g.fillStyle = rgba('#05030F', 0.8 * kd)
      g.fillRect(0, 0, w, h)
      g.globalCompositeOperation = 'destination-out'
      g.fillStyle = lin(g, 0, sy, 0, py, ['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.9)'])
      g.beginPath()
      g.moveTo(sx - ct, sy)
      g.lineTo(sx + ct, sy)
      g.lineTo(px + prx, py)
      g.lineTo(px - prx, py)
      g.closePath()
      g.fill()
      g.save()
      g.translate(px, py)
      g.scale(1, pry / prx)
      g.fillStyle = radial(g, 0, 0, 0, prx * 1.15, ['rgba(0,0,0,1)', 'rgba(0,0,0,0.9)', 'rgba(0,0,0,0)'])
      circle(g, 0, 0, prx * 1.15)
      g.fill()
      g.restore()
      g.globalCompositeOperation = 'source-over'
      c.save()
      c.imageSmoothingEnabled = true
      c.imageSmoothingQuality = 'high'
      c.drawImage(g.canvas, 0, 0, g.canvas.width, g.canvas.height, 0, 0, w, h)
      c.restore()
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = lin(c, 0, sy, 0, py, [rgba(acc, 0.02), rgba(acc, 0.17 * kd)])
      c.beginPath()
      c.moveTo(sx - ct, sy)
      c.lineTo(sx + ct, sy)
      c.lineTo(px + prx * 0.92, py)
      c.lineTo(px - prx * 0.92, py)
      c.closePath()
      c.fill()
      c.save()
      c.translate(px, py)
      c.scale(1, pry / prx)
      c.fillStyle = radial(c, 0, 0, 0, prx, [rgba(acc, 0.32 * kd), rgba(acc, 0)])
      circle(c, 0, 0, prx)
      c.fill()
      c.restore()
      c.fillStyle = rgba('#FFF6DA', 0.8 * kd)
      c.beginPath()
      for (let i = 0; i < 46; i++) {
        const v = fract(hash(i, 1) + m.t * (0.02 + hash(i, 5) * 0.03))
        const yy = lerp(sy, py, v) + Math.sin(m.t * 0.9 + i) * u * 0.8
        const f = (yy - sy) / (py - sy)
        const hw = lerp(ct, prx * 0.9, f)
        const xx = lerp(sx, px, f) + (hash(i, 2) - 0.5) * 2 * hw * 0.85 + Math.sin(m.t * 0.6 + i * 2) * u
        const r = u * (0.12 + hash(i, 3) * 0.22) * (0.5 + 0.5 * bell(fract(m.t * 0.5 + hash(i, 4))))
        c.moveTo(xx + r, yy)
        c.arc(xx, yy, r, 0, TAU)
      }
      c.fill()
      c.restore()
      const kn = m.k(1.55, 0.6, E.out3)
      if (kn > 0) {
        const ty = m.P ? h * 0.66 : h * 0.83
        const ns = m.P ? u * 9 : u * 7.5
        const gold = lin(c, 0, ty - ns * 0.5, 0, ty + ns * 0.5, ['#FFF4C2', '#F5C451', '#B7862B'])
        text(c, m.s('text'), w / 2, ty - ns * 0.95, { size: ns * 0.32, weight: 700, color: rgba('#FFF4D6', 0.9), ls: ns * 0.25, a: kn })
        c.save()
        c.translate(w / 2, ty + (1 - kn) * u * 3)
        text(c, m.s('name'), 0, 0, { size: ns, weight: 900, fam: 'serif', color: gold, shadow: rgba(acc, 0.65), blur: u * 2.4, a: kn, maxW: z.W, ls: ns * 0.06 })
        c.restore()
        const nw = Math.min(z.W, measure(c, m.s('name'), { size: ns, weight: 900, fam: 'serif', ls: ns * 0.06 }))
        const kl = m.k(1.8, 0.6, E.out3)
        for (const sd of [-1, 1]) {
          const x0 = w / 2 + sd * (nw / 2 + ns * 0.4)
          line(c, x0, ty, x0 + sd * ns * 1.4 * kl, ty, rgba(acc, 0.85), Math.max(1, u * 0.22))
          sparkle(c, x0 + sd * ns * 1.55 * kl, ty, ns * 0.2 * bell(fract(m.t * 0.7 + (sd > 0 ? 0.5 : 0))) * kl, '#FFF4C2', 0.95)
        }
        text(c, m.s('role'), w / 2, ty + ns * 0.95, { size: ns * 0.3, weight: 700, color: '#F8F1E0', a: m.k(1.9, 0.5), maxW: z.W, ls: ns * 0.04 })
      }
    }
  }),

  motion({
    id: 'va-guest',
    name: '嘉宾人设卡',
    cat: 'variety',
    sec: 6,
    build: 2,
    note: '综艺嘉宾介绍：一块斜切的彩色色块从左边冲进来，背后衬着巨大的空心描边名字，左侧圆头像（可换图）带白圈弹出，右边花字名字 + 身份 + 「综艺感」星级，色块上沿依次蹦出三个歪着的人设标签。嘉宾首次出场、人物介绍用',
    params: [
      P.text('name', '名字', '林小鹿'),
      P.text('role', '身份', '新晋综艺咖 · 本期常驻'),
      P.text('tags', '人设标签（| 分隔）', '综艺感拉满|反差萌|干饭王'),
      P.num('stars', '综艺感星级', 4, 0, 5, 0.5),
      P.image('img', '头像'),
      P.accent(HOT)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', HOT)
      const W = m.P ? z.W : w * 0.46
      const H = m.P ? u * 30 : u * 24
      const cy = m.P ? h * 0.56 : h * 0.74
      const x0 = z.L
      const y0 = cy - H / 2
      const sk = H * 0.22
      const kS = m.k(0, 0.5, E.out4)
      if (kS <= 0) return
      const sx = x0 - W * (1 - kS)
      shadow(c, 'rgba(0,0,0,0.4)', u * 3, u)
      slant(c, sx, y0, W, H, sk)
      c.fillStyle = lin(c, sx, y0, sx + W, y0 + H, [shade(acc, 0.12), shade(acc, -0.3)])
      c.fill()
      noShadow(c)
      c.save()
      c.clip()
      text(c, m.s('name'), sx + W * 0.62, y0 + H * 0.5, { size: H * 0.95, weight: 900, color: 'rgba(0,0,0,0)', stroke: 'rgba(255,255,255,0.16)', sw: u * 0.35 })
      stripes(c, sx, y0, W, H, H * 0.22, 'rgba(255,255,255,0.05)', m.t * u * 3, 0.3)
      c.restore()
      slant(c, sx, y0, W, H, sk)
      c.strokeStyle = INK
      c.lineWidth = u * 0.5
      c.stroke()
      const k2 = m.k(0.12, 0.5, E.out4)
      slant(c, x0 - W * (1 - k2) + sk * 0.2, y0 + H * 0.9, W * 0.62, H * 0.18, H * 0.05)
      c.fillStyle = SUN
      c.fill()
      c.stroke()
      const ar = H * 0.33
      const ax = x0 + sk + ar * 1.2
      const ka = m.k(0.3, 0.45, E.outBack2)
      if (ka > 0) {
        c.save()
        c.translate(ax, cy - H * 0.02)
        c.scale(ka, ka)
        dot(c, 0, 0, ar * 1.14, INK)
        dot(c, 0, 0, ar * 1.08, '#FFFFFF')
        photoCircle(c, m.s('img'), 0, 0, ar)
        c.restore()
      }
      const tx = ax + ar * 1.5
      const kn = m.k(0.4, 0.45, E.out3)
      if (kn > 0) {
        const ns = H * 0.27
        const maxW = x0 + W - sk - tx - u * 2
        c.save()
        c.globalAlpha = m.A * kn
        c.translate((1 - kn) * u * 6, 0)
        hua(c, m.s('name'), tx, y0 + H * 0.3, { size: ns, top: '#FFFFFF', bot: '#FFF0C2', rim: shade(acc, -0.35), align: 'left', depth: ns * 0.07, maxW })
        text(c, m.s('role'), tx, y0 + H * 0.56, { size: H * 0.1, weight: 800, color: '#FFFFFF', align: 'left', maxW })
        const st = clamp(m.n('stars', 4), 0, 5)
        text(c, '综艺感', tx, y0 + H * 0.76, { size: H * 0.085, weight: 800, color: rgba('#FFFFFF', 0.8), align: 'left' })
        const sx0 = tx + H * 0.42
        for (let i = 0; i < 5; i++) {
          const ki = m.k(0.7 + i * 0.08, 0.3, E.outBack2)
          if (ki <= 0) continue
          const px = sx0 + i * H * 0.13
          const py = y0 + H * 0.76
          const r = H * 0.055 * ki
          star(c, px, py, r, r * 0.45, 5)
          c.fillStyle = 'rgba(0,0,0,0.25)'
          c.fill()
          const fillK = clamp(st - i)
          if (fillK > 0) {
            c.save()
            c.beginPath()
            c.rect(px - r, py - r, r * 2 * fillK, r * 2)
            c.clip()
            star(c, px, py, r, r * 0.45, 5)
            c.fillStyle = SUN
            c.fill()
            c.restore()
          }
        }
        c.restore()
      }
      const tags = splitItems(m.s('tags')).slice(0, 4)
      let tx2 = x0 + sk + u * 2
      tags.forEach((tg, i) => {
        const kt = m.k(0.8 + i * 0.18, 0.4, E.outBack2)
        const fs = m.P ? u * 3.3 : u * 2.7
        const tw = measure(c, tg, { size: fs, weight: 900 }) + fs * 1.4
        if (kt > 0) {
          c.save()
          c.translate(tx2 + tw / 2, y0 - fs * 0.9)
          c.rotate((i % 2 ? 0.06 : -0.07) + Math.sin(m.t * 2 + i) * 0.02)
          c.scale(kt, kt)
          const bg = [SUN, SKY, LIME, '#FFFFFF'][i % 4]
          pill(c, `#${tg}`, 0, 0, { size: fs, bg, color: INK, weight: 900, align: 'center', stroke: INK })
          c.restore()
        }
        tx2 += tw + fs * 0.6
      })
    }
  }),

  motion({
    id: 'va-mission',
    name: '任务卡',
    cat: 'variety',
    sec: 7,
    build: 3,
    note: '真人秀发任务：一封牛皮纸信封从下面升上来、封口翻开，任务卡从信封里抽出来、信封落下去；卡片上是红色抬头 + 斜盖的「任务」圆章、逐字打出的任务内容、一个开始倒计时的限时小钟，底部斜纹警示条写「任务失败将接受惩罚」',
    params: [
      P.text('title', '抬头', '本期任务'),
      P.text('text', '任务内容', '在 5 分钟内，让三位路人对你说出「你今天真好看」'),
      P.text('time', '限时（分:秒）', '05:00'),
      P.text('warn', '底部提示', '任务失败将接受惩罚'),
      P.accent('#E5383B')
    ],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#E5383B')
      const W = m.P ? w * 0.82 : u * 62
      const H = W * 0.64
      const cx = w / 2
      const cy = m.P ? h * 0.42 : h * 0.5
      const kE = m.k(0, 0.5, E.out3)
      const kFlap = m.k(0.5, 0.35, E.io2)
      const kCard = m.k(0.8, 0.6, E.out3)
      const kOut = m.k(1.45, 0.5, E.in2)
      const EW = W * 1.04
      const EH = H * 0.62
      const ey = lerp(h + EH, cy + H * 0.3, kE) + kOut * h * 0.6
      const paperC = '#E9C891'
      const envA = 1 - kOut
      const ex0 = cx - EW / 2
      const ey0 = ey - EH / 2
      if (envA > 0) {
        c.save()
        c.globalAlpha = m.A * envA
        shadow(c, 'rgba(0,0,0,0.35)', u * 3, u)
        fillRR(c, ex0, ey0, EW, EH, u * 1.2, lin(c, 0, ey0, 0, ey0 + EH, [shade(paperC, -0.08), shade(paperC, -0.2)]))
        noShadow(c)
        if (kFlap > 0.5) {
          const fy = -(kFlap - 0.5) * 2
          c.beginPath()
          c.moveTo(ex0, ey0)
          c.lineTo(ex0 + EW, ey0)
          c.lineTo(cx, ey0 + EH * 0.55 * fy)
          c.closePath()
          c.fillStyle = shade(paperC, -0.14)
          c.fill()
        }
        c.restore()
      }
      // 卡片
      const ccy = lerp(ey + EH * 0.1, cy, kCard)
      if (kCard > 0 || kE > 0) {
        const x = cx - W / 2
        const y = ccy - H / 2
        c.save()
        if (envA > 0 && kOut < 0.6) {
          c.beginPath()
          c.rect(0, 0, w, ey0 + EH * 0.42)
          c.clip()
        }
        paper(c, x, y, W, H, u * 1.4, { tone: ['#FFFDF7', '#F6EEDD'], seed: 9 })
        const hh = H * 0.2
        c.save()
        rr(c, x, y, W, H, u * 1.4)
        c.clip()
        c.fillStyle = lin(c, x, y, x + W, y, [acc, shade(acc, -0.25)])
        c.fillRect(x, y, W, hh)
        stripes(c, x, y + H - H * 0.13, W, H * 0.13, H * 0.06, rgba(acc, 0.16), m.t * u * 4, 0.5)
        c.restore()
        text(c, m.s('title'), x + W * 0.06, y + hh / 2, { size: hh * 0.46, weight: 900, color: '#FFFFFF', align: 'left', ls: hh * 0.05 })
        text(c, 'MISSION', x + W * 0.94, y + hh / 2, { size: hh * 0.3, weight: 800, fam: 'en', color: rgba('#FFFFFF', 0.7), align: 'right', ls: hh * 0.12 })
        const kT = m.k(1.9, 1.6, E.lin)
        const body = m.s('text')
        para(c, typed(body, kT), x + W * 0.07, y + hh + H * 0.15, { size: H * 0.075, weight: 800, color: '#2A2116', align: 'left', maxW: W * 0.62, lh: 1.5, lines: 3 })
        const kSeal = m.k(1.3, 0.3, E.outBack2)
        if (kSeal > 0) {
          const sr = H * 0.17
          c.save()
          c.translate(x + W * 0.82, y + hh + H * 0.27)
          c.rotate(-0.25)
          c.scale(lerp(1.8, 1, kSeal), lerp(1.8, 1, kSeal))
          c.globalAlpha = m.A * clamp(kSeal * 2) * 0.88
          c.strokeStyle = acc
          c.lineWidth = sr * 0.1
          circle(c, 0, 0, sr)
          c.stroke()
          c.lineWidth = sr * 0.035
          circle(c, 0, 0, sr * 0.8)
          c.stroke()
          text(c, '任务', 0, sr * 0.04, { size: sr * 0.62, weight: 900, fam: 'kai', color: acc })
          star(c, 0, -sr * 0.62, sr * 0.1, sr * 0.045, 5)
          c.fillStyle = acc
          c.fill()
          c.restore()
        }
        const [mm, ss] = m.s('time', '05:00').split(':').map((s) => Number(s) || 0)
        const secs = mm * 60 + ss
        const rem = Math.max(0, secs - Math.max(0, m.t - 2.4))
        const p2 = (v: number): string => String(Math.floor(v)).padStart(2, '0')
        const colon = fract(m.t) < 0.5 || m.t < 2.4 ? ':' : ' '
        const ty = y + H - H * 0.27
        const cs = H * 0.075
        icon(c, 'alarm', x + W * 0.07 + cs * 0.6, ty, cs * 1.4, acc, { lw: 2.2 })
        text(c, `限时 ${p2(rem / 60)}${colon}${p2(rem % 60)}`, x + W * 0.07 + cs * 1.6, ty, { size: cs, weight: 900, fam: 'num', color: acc, align: 'left' })
        const warn = m.s('warn')
        if (warn) text(c, `⚠ ${warn}`, x + W / 2, y + H - H * 0.065, { size: H * 0.055, weight: 900, color: acc, maxW: W * 0.9 })
        c.restore()
      }
      // 信封前袋（盖在卡片下半截上）
      if (envA > 0) {
        c.save()
        c.globalAlpha = m.A * envA
        c.beginPath()
        c.moveTo(ex0, ey0 + EH * 0.08)
        c.lineTo(cx, ey0 + EH * 0.58)
        c.lineTo(ex0 + EW, ey0 + EH * 0.08)
        c.lineTo(ex0 + EW, ey0 + EH)
        c.lineTo(ex0, ey0 + EH)
        c.closePath()
        c.fillStyle = lin(c, 0, ey0, 0, ey0 + EH, [paperC, shade(paperC, -0.1)])
        c.fill()
        c.strokeStyle = rgba('#7A5524', 0.35)
        c.lineWidth = Math.max(1, u * 0.2)
        c.stroke()
        if (kFlap <= 0.5) {
          const fy = 1 - kFlap * 2
          c.beginPath()
          c.moveTo(ex0, ey0)
          c.lineTo(ex0 + EW, ey0)
          c.lineTo(cx, ey0 + EH * 0.55 * fy)
          c.closePath()
          c.fillStyle = shade(paperC, 0.06)
          c.fill()
          c.stroke()
          if (fy > 0.6) {
            dot(c, cx, ey0 + EH * 0.5 * fy, EH * 0.09, acc)
            text(c, '★', cx, ey0 + EH * 0.5 * fy, { size: EH * 0.1, weight: 900, color: '#FFE3A3' })
          }
        }
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-buzzer',
    name: '抢答器',
    cat: 'variety',
    sec: 4.5,
    build: 1.6,
    note: '一台立体的红色抢答按钮（金属底座 + 一圈跑马灯 + 带高光的圆顶），先闪着等人按；「啪」一下被拍扁、整圈灯同时爆闪、冲击波往外扩，上方砸出「叮！」和「抢答成功」花字，再滑出选手名牌。抢答、竞猜、知识问答环节用',
    params: [P.text('text', '大字', '抢答成功'), P.text('who', '选手', '3 号 · 林小鹿'), P.accent('#FF2D55')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF2D55')
      const cx = w / 2
      const by = m.P ? h * 0.6 : h * 0.8
      const R = m.P ? u * 16 : u * 12
      const kIn = m.k(0, 0.45, E.outBack)
      if (kIn <= 0) return
      const tP = 0.9
      const pd = m.T >= tP ? bell(clamp((m.T - tP) / 0.32)) : 0
      const hit = m.T >= tP
      c.save()
      c.translate(cx, by)
      c.scale(kIn, kIn)
      const br = R * 1.4
      const bh = R * 0.42
      const ery = br * 0.3
      shadow(c, 'rgba(0,0,0,0.5)', u * 4, u * 1.4)
      c.beginPath()
      c.ellipse(0, bh, br, ery, 0, 0, Math.PI)
      c.lineTo(-br, 0)
      c.ellipse(0, 0, br, ery, 0, Math.PI, 0, true)
      c.closePath()
      c.fillStyle = lin(c, -br, 0, br, 0, ['#1C1E28', '#4A4E5E', '#1C1E28'])
      c.fill()
      noShadow(c)
      c.beginPath()
      c.ellipse(0, 0, br, ery, 0, 0, TAU)
      c.fillStyle = lin(c, 0, -ery, 0, ery, ['#D9DEE8', '#8C93A3'])
      c.fill()
      c.beginPath()
      c.ellipse(0, 0, br * 0.86, ery * 0.86, 0, 0, TAU)
      c.fillStyle = '#20222C'
      c.fill()
      const nb = 18
      const chase = Math.floor(m.t * 10)
      const flash = hit && fract((m.T - tP) * 5) < 0.5 && m.T < tP + 1.6
      for (let i = 0; i < nb; i++) {
        const a = (i / nb) * TAU
        const lx = Math.cos(a) * br * 0.93
        const ly = Math.sin(a) * ery * 0.93
        const lit = hit ? flash || m.T > tP + 1.6 : (i + chase) % 3 === 0
        if (lit) glow(c, lx, ly, R * 0.16, '#FFE9A8', 0.8)
        dot(c, lx, ly, R * 0.05, lit ? '#FFFBEA' : '#6B5B2A')
      }
      const dr = R * 0.78
      const dh = dr * 0.75 * (1 - pd * 0.45)
      const dy = -bh * 0.1 + pd * R * 0.08
      c.beginPath()
      c.ellipse(0, dy, dr, dr * 0.3, 0, 0, Math.PI)
      c.ellipse(0, dy, dr, dh, 0, Math.PI, TAU)
      c.closePath()
      c.fillStyle = radial(c, -dr * 0.3, dy - dh * 0.6, dr * 0.05, dr * 1.3, [shade(acc, 0.5), acc, shade(acc, -0.45)])
      c.fill()
      c.strokeStyle = INK
      c.lineWidth = u * 0.4
      c.stroke()
      c.fillStyle = 'rgba(255,255,255,0.55)'
      c.beginPath()
      c.ellipse(-dr * 0.32, dy - dh * 0.55, dr * 0.28, dh * 0.16, -0.35, 0, TAU)
      c.fill()
      if (!hit) {
        const pulse = 0.5 + 0.5 * Math.sin(m.t * 7)
        c.strokeStyle = rgba('#FFFFFF', 0.25 + 0.35 * pulse)
        c.lineWidth = u * 0.4
        c.beginPath()
        c.ellipse(0, dy - dh * 0.2, dr * (1.15 + pulse * 0.08), dh * (1.2 + pulse * 0.08), 0, 0, TAU)
        c.stroke()
      }
      c.restore()
      if (hit) {
        const th = m.T - tP
        for (let j = 0; j < 2; j++) {
          const kk = clamp((th - j * 0.15) / 0.7)
          if (kk > 0 && kk < 1) {
            c.strokeStyle = rgba(j ? SUN : '#FFFFFF', 1 - kk)
            c.lineWidth = u * (0.8 - kk * 0.5)
            c.beginPath()
            c.ellipse(cx, by, R * (1.3 + kk * 2.2), R * (0.45 + kk * 0.8), 0, 0, TAU)
            c.stroke()
          }
        }
        const kd = m.k(tP, 0.3, E.outBack2)
        const ds = m.P ? u * 9 : u * 8
        c.save()
        c.translate(cx + R * 1.5, by - R * 1.5)
        c.rotate(0.18 + Math.sin(m.t * 8) * 0.04)
        c.scale(kd, kd)
        hua(c, '叮！', 0, 0, { size: ds, top: '#FFFFFF', bot: SUN, rim: TANG, depth: ds * 0.1 })
        c.restore()
        const kt = m.k(tP + 0.2, 0.4, E.outBack2)
        if (kt > 0) {
          const size = m.P ? u * 10 : u * 9
          const ty = by - R * 2.7
          c.save()
          c.translate(cx, ty)
          c.scale(kt, kt)
          hua(c, m.s('text'), 0, 0, { size, top: '#FFFFFF', bot: '#FFE45C', rim: acc, depth: size * 0.1, maxW: z.W })
          c.restore()
          const kw = m.k(tP + 0.5, 0.4, E.out3)
          const who = m.s('who')
          if (who && kw > 0) {
            const fs = m.P ? u * 3.8 : u * 3.2
            pill(c, who, cx, ty + size * 0.92 + (1 - kw) * u * 3, { size: fs, bg: INK, color: '#FFFFFF', weight: 900, align: 'center', stroke: SUN, a: kw })
          }
        }
      }
    }
  }),

  motion({
    id: 'va-vote',
    name: '二选一投票',
    cat: 'variety',
    sec: 6,
    build: 3,
    note: '「你选哪个？」二选一：上方问题，两张微微歪着的选项卡（A 粉 / B 蓝，竖屏上下排），卡里的「液体」带着波浪往上涨到各自的百分比，数字一起滚；涨完后票多的那张放大、戴皇冠、描边发光，另一张变暗。甜咸之争、站队互动用',
    params: [P.text('q', '问题', '你站哪一边？'), P.text('a', '选项 A', '甜粽子'), P.text('b', '选项 B', '咸粽子'), P.text('pa', 'A 的票数 / 百分比', '58'), P.text('pb', 'B 的票数 / 百分比', '42')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const va = Math.max(0, toNum(m.s('pa'), 50))
      const vb = Math.max(0, toNum(m.s('pb'), 50))
      const tot = va + vb || 1
      const pcts = [va / tot, vb / tot]
      const cols = [HOT, SKY]
      const labels = [m.s('a'), m.s('b')]
      const L = !m.P
      const cw = L ? u * 36 : z.W * 0.86
      const ch = L ? u * 30 : h * 0.15
      const centers: Array<[number, number, number]> = L
        ? [
          [w / 2 - cw / 2 - u * 3.5, h * 0.53, -0.04],
          [w / 2 + cw / 2 + u * 3.5, h * 0.53, 0.04]
        ]
        : [
          [w / 2, h * 0.36, -0.02],
          [w / 2, h * 0.54, 0.02]
        ]
      const kq = m.k(0, 0.45, E.outBack)
      if (kq > 0) {
        const qs = m.P ? u * 7 : u * 5.6
        const qy = L ? h * 0.53 - ch / 2 - qs * 1.4 : h * 0.36 - ch / 2 - qs * 1.3
        c.save()
        c.translate(w / 2, qy)
        c.scale(kq, kq)
        hua(c, m.s('q'), 0, 0, { size: qs, top: '#FFFFFF', bot: '#FFE45C', rim: GRAPE, depth: qs * 0.08, maxW: z.W })
        c.restore()
      }
      const kf = E.io2(m.k(1.0, 1.6, E.lin))
      const tWin = 2.8
      const win = va === vb ? -1 : va > vb ? 0 : 1
      for (let i = 0; i < 2; i++) {
        const [x, y, tilt] = centers[i]
        const ki = m.k(0.2 + i * 0.15, 0.5, E.outBack)
        if (ki <= 0) continue
        const isWin = win === i && m.T > tWin
        const isLose = win >= 0 && win !== i && m.T > tWin
        const kw = m.k(tWin, 0.4, E.outBack)
        const sc = ki * (isWin ? 1 + 0.06 * kw : isLose ? 1 - 0.04 * kw : 1)
        const col = cols[i]
        c.save()
        c.translate(x, y)
        c.rotate(tilt)
        c.scale(sc, sc)
        const x0 = -cw / 2
        const y0 = -ch / 2
        const r = u * 2
        shadow(c, 'rgba(0,0,0,0.4)', u * 3, u)
        fillRR(c, x0, y0, cw, ch, r, lin(c, 0, y0, 0, y0 + ch, ['#2A1D47', '#140B26']))
        noShadow(c)
        c.save()
        rr(c, x0, y0, cw, ch, r)
        c.clip()
        const lvl = pcts[i] * kf
        const amp = u * 0.9 * (1 - kf * 0.5)
        const top = y0 + ch * (1 - lvl)
        c.beginPath()
        c.moveTo(x0, y0 + ch)
        for (let j = 0; j <= 24; j++) {
          const px = x0 + (cw * j) / 24
          c.lineTo(px, top + Math.sin(j * 0.7 + m.t * 3 + i * 2) * amp)
        }
        c.lineTo(x0 + cw, y0 + ch)
        c.closePath()
        c.fillStyle = lin(c, 0, top, 0, y0 + ch, [shade(col, 0.2), shade(col, -0.25)])
        c.fill()
        c.fillStyle = 'rgba(255,255,255,0.18)'
        for (let j = 0; j < 7; j++) {
          const bx = x0 + cw * hash(j, i + 3)
          const byy = y0 + ch - fract(m.t * (0.3 + hash(j, i) * 0.4) + hash(j, 9)) * ch * lvl
          dot(c, bx, byy, u * (0.3 + hash(j, i + 7) * 0.4), 'rgba(255,255,255,0.22)')
        }
        if (isLose) {
          c.fillStyle = rgba('#000000', 0.35 * kw)
          c.fillRect(x0, y0, cw, ch)
        }
        c.restore()
        rr(c, x0, y0, cw, ch, r)
        c.strokeStyle = isWin ? rgba(SUN, 0.6 + 0.4 * Math.sin(m.t * 6)) : 'rgba(255,255,255,0.5)'
        c.lineWidth = u * (isWin ? 0.7 : 0.3)
        c.stroke()
        const bs = Math.min(cw, ch) * 0.13
        dot(c, x0 + bs * 1.3, y0 + bs * 1.3, bs, col)
        text(c, i ? 'B' : 'A', x0 + bs * 1.3, y0 + bs * 1.33, { size: bs * 1.1, weight: 900, fam: 'en', color: '#FFFFFF' })
        const ls = L ? ch * 0.17 : ch * 0.26
        text(c, labels[i], L ? 0 : x0 + bs * 3, L ? y0 + ch * 0.36 : 0, { size: ls, weight: 900, color: '#FFFFFF', align: L ? 'center' : 'left', maxW: cw * 0.6, shadow: 'rgba(0,0,0,0.4)', blur: u })
        const ps = L ? ch * 0.22 : ch * 0.34
        text(c, `${Math.round(pcts[i] * 100 * kf)}%`, L ? 0 : x0 + cw - bs * 1.2, L ? y0 + ch * 0.68 : 0, { size: ps, weight: 900, fam: 'num', color: '#FFFFFF', align: L ? 'center' : 'right', stroke: 'rgba(0,0,0,0.3)', sw: ps * 0.08 })
        if (isWin) {
          c.save()
          c.translate(L ? 0 : x0 + cw * 0.5, y0 - u * 0.5)
          c.rotate(-0.1)
          c.scale(kw, kw)
          icon(c, 'crown', 0, -u * 2, u * 7, SUN, { fill: true })
          icon(c, 'crown', 0, -u * 2, u * 7, INK, { lw: 1.6 })
          c.restore()
        }
        c.restore()
      }
      const kv = m.k(0.55, 0.35, E.outBack2)
      if (kv > 0) {
        const vx = L ? w / 2 : w / 2 + z.W * 0.38
        const vy = L ? h * 0.53 : h * 0.45
        const vs = m.P ? u * 5 : u * 5
        c.save()
        c.translate(vx, vy)
        c.scale(kv, kv)
        hua(c, 'VS', 0, 0, { size: vs, top: '#FFF6B0', bot: SUN, rim: HOT, fam: 'impact', depth: vs * 0.1 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-bgm',
    name: 'BGM 起',
    cat: 'variety',
    sec: 6,
    build: 1.4,
    note: '角落里的黑胶唱机：唱片带纹路一直转（高光不跟着转，才像真的），唱臂摆过来落针，旁边毛玻璃信息条写「BGM 起」+ 歌名 + 歌手，下面一排跳动的频谱，唱片上不断冒出彩色音符飘走。插入背景音乐、氛围转折时用',
    params: [P.text('text', '标签', 'BGM 起'), P.text('song', '歌名', '夏日漱石'), P.text('artist', '歌手', '某某乐队'), P.accent(HOT)],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const acc = m.col('accent', HOT)
      const R = m.P ? u * 11 : u * 8.5
      const cy = m.P ? h * 0.6 : h * 0.8
      const cx = z.L + R * 1.15
      const kin = m.k(0, 0.5, E.out3)
      if (kin <= 0) return
      const song = m.s('song')
      const art = m.s('artist')
      const fs = R * 0.36
      const infoW = Math.max(measure(c, song, { size: fs, weight: 900 }), measure(c, art, { size: fs * 0.7, weight: 700 }), R * 2.2) + R * 0.6
      const gx = cx - R * 1.25
      const gw = R * 2.5 + infoW + R * 0.4
      c.save()
      c.globalAlpha = m.A * kin
      c.translate((1 - kin) * -u * 8, 0)
      glass(c, gx, cy - R * 1.2, gw, R * 2.4, R * 0.35, { tint: '#1E1630' })
      c.save()
      c.translate(cx, cy)
      dot(c, 0, 0, R, '#0D0D10')
      c.save()
      c.rotate(m.t * 2.4)
      c.strokeStyle = 'rgba(255,255,255,0.07)'
      c.lineWidth = Math.max(1, R * 0.012)
      c.beginPath()
      for (let rr2 = R * 0.42; rr2 < R * 0.97; rr2 += R * 0.055) {
        c.moveTo(rr2, 0)
        c.arc(0, 0, rr2, 0, TAU)
      }
      c.stroke()
      dot(c, 0, 0, R * 0.36, lin(c, -R * 0.36, -R * 0.36, R * 0.36, R * 0.36, [shade(acc, 0.25), shade(acc, -0.25)]))
      text(c, '♪', 0, -R * 0.14, { size: R * 0.24, weight: 900, color: '#FFFFFF' })
      line(c, -R * 0.2, R * 0.16, R * 0.2, R * 0.16, 'rgba(255,255,255,0.7)', Math.max(1, R * 0.02))
      c.restore()
      dot(c, 0, 0, R * 0.04, '#DADDE3')
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (const a of [-0.9, Math.PI - 0.9]) {
        c.beginPath()
        c.moveTo(0, 0)
        c.arc(0, 0, R * 0.97, a - 0.22, a + 0.22)
        c.closePath()
        c.fillStyle = radial(c, 0, 0, R * 0.4, R, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.09)'])
        c.fill()
      }
      c.restore()
      c.restore()
      // 唱臂
      const ka = m.k(0.3, 0.6, E.io2)
      const pvx = cx + R * 1.02
      const pvy = cy - R * 0.92
      const ang = lerp(-0.25, 0.42, ka) + Math.sin(m.t * 6) * 0.004 * ka
      const al = R * 1.25
      c.save()
      c.translate(pvx, pvy)
      c.rotate(ang)
      line(c, 0, 0, 0, al, '#C9CED8', R * 0.06)
      c.fillStyle = '#E6E9EF'
      c.fillRect(-R * 0.08, al - R * 0.04, R * 0.16, R * 0.22)
      c.restore()
      dot(c, pvx, pvy, R * 0.11, '#9CA3AF')
      dot(c, pvx, pvy, R * 0.05, '#E5E7EB')
      const ix = cx + R * 1.3
      pill(c, `♫ ${m.s('text')}`, ix, cy - R * 0.62, { size: fs * 0.62, bg: acc, color: '#FFFFFF', weight: 900, align: 'left' })
      text(c, song, ix, cy - R * 0.02, { size: fs, weight: 900, color: '#FFFFFF', align: 'left', maxW: infoW })
      text(c, art, ix, cy + R * 0.4, { size: fs * 0.62, weight: 700, color: rgba('#FFFFFF', 0.65), align: 'left', maxW: infoW })
      const nb = 14
      const bw2 = (infoW * 0.9) / nb
      for (let i = 0; i < nb; i++) {
        const lv = 0.25 + 0.75 * Math.abs(Math.sin(m.t * (3 + hash(i, 1) * 4) + i * 0.8)) * (0.5 + 0.5 * hash(i + Math.floor(m.t * 8), 2)) * ka
        const bh2 = R * 0.34 * lv
        fillRR(c, ix + i * bw2, cy + R * 0.92 - bh2, bw2 * 0.6, bh2, bw2 * 0.25, i % 2 ? rgba(acc, 0.9) : 'rgba(255,255,255,0.85)')
      }
      c.restore()
      for (let i = 0; i < 6; i++) {
        const f = fract((m.t - 0.8) / 2.4 + i / 6)
        if (m.t < 0.8) break
        const nx = cx + Math.sin(f * 6 + i) * R * 0.5 + (hash(i, 3) - 0.3) * R
        const ny = cy - R * 0.6 - f * R * 2.6
        const a = clamp(f * 5) * (1 - f) * kin
        if (a <= 0.02) continue
        const ns = R * (0.32 + hash(i, 4) * 0.18)
        c.save()
        c.translate(nx, ny)
        c.rotate(Math.sin(m.t * 3 + i) * 0.3)
        text(c, i % 2 ? '♫' : '♪', 0, 0, { size: ns, weight: 900, color: POP[i % POP.length], stroke: INK, sw: ns * 0.12, a })
        c.restore()
      }
    }
  })
]

// ── D 段用的小工具 ──────────────────────────────────────────────────

/** 粗 V 形箭头路径：dir 1 尖朝上 / -1 尖朝下，(x,y) 是中心，s 是宽 */
function chevron(c: C, x: number, y: number, s: number, dir: number): void {
  const t = s * 0.26
  const e = s * 0.25
  c.beginPath()
  c.moveTo(x - s / 2, y + dir * e)
  c.lineTo(x, y - dir * e)
  c.lineTo(x + s / 2, y + dir * e)
  c.lineTo(x + s / 2, y + dir * (e + t))
  c.lineTo(x, y - dir * (e - t))
  c.lineTo(x - s / 2, y + dir * (e + t))
  c.closePath()
}

/** 往当前路径里追加一个圆角矩形子路径（不 beginPath，配合 evenodd 挖洞用） */
function rrSub(c: C, x: number, y: number, w: number, h: number, r: number): void {
  const k = Math.max(0, Math.min(r, w / 2, h / 2))
  c.moveTo(x + k, y)
  c.arcTo(x + w, y, x + w, y + h, k)
  c.arcTo(x + w, y + h, x, y + h, k)
  c.arcTo(x, y + h, x, y, k)
  c.arcTo(x, y, x + w, y, k)
  c.closePath()
}

/**
 * 卡通手掌：腕在原点、指尖朝 -y，s 是腕到中指尖的大致高度。
 * 先把每一块（掌心 / 四指 / 拇指）都描一圈深色粗边、再整体填色，块与块之间的接缝被填色盖掉，只剩外轮廓。
 */
function clapHand(c: C, s: number, sleeve: string): void {
  const fingers: Array<[number, number, number]> = [
    [-0.2, 0.34, -0.1],
    [-0.067, 0.43, -0.035],
    [0.067, 0.41, 0.03],
    [0.2, 0.31, 0.1]
  ]
  const fw = s * 0.135
  const part = (i: number): void => {
    if (i === 0) {
      rr(c, -s * 0.27, -s * 0.6, s * 0.54, s * 0.62, s * 0.17)
      return
    }
    c.save()
    if (i <= 4) {
      const [fx, len, rot] = fingers[i - 1]
      c.translate(fx * s, -s * 0.5)
      c.rotate(rot)
      rr(c, -fw / 2, -len * s, fw, len * s + fw * 0.6, fw / 2)
    } else {
      c.translate(-s * 0.23, -s * 0.2)
      c.rotate(-0.9)
      rr(c, -fw / 2, -s * 0.32, fw, s * 0.32 + fw * 0.6, fw / 2)
    }
    c.restore()
  }
  c.lineJoin = 'round'
  c.strokeStyle = INK
  c.lineWidth = s * 0.09
  for (let i = 0; i < 6; i++) {
    part(i)
    c.stroke()
  }
  c.fillStyle = lin(c, 0, -s * 0.95, 0, 0, ['#FFE6CC', '#FFC69C', '#F2A779'])
  for (let i = 0; i < 6; i++) {
    part(i)
    c.fill()
  }
  // 掌纹 + 高光
  c.strokeStyle = rgba(INK, 0.3)
  c.lineWidth = s * 0.025
  c.lineCap = 'round'
  c.beginPath()
  c.arc(-s * 0.02, -s * 0.12, s * 0.17, -Math.PI * 0.95, -Math.PI * 0.45)
  c.stroke()
  c.fillStyle = 'rgba(255,255,255,0.35)'
  c.beginPath()
  c.ellipse(s * 0.1, -s * 0.42, s * 0.07, s * 0.11, 0.3, 0, TAU)
  c.fill()
  // 袖口
  rr(c, -s * 0.3, -s * 0.03, s * 0.6, s * 0.22, s * 0.06)
  c.lineWidth = s * 0.07
  c.strokeStyle = INK
  c.stroke()
  c.fillStyle = lin(c, 0, -s * 0.03, 0, s * 0.19, [shade(sleeve, 0.2), shade(sleeve, -0.2)])
  c.fill()
}

/** 矩形周长上等距的 n 个点（从左上角顺时针） */
function perimPts(x: number, y: number, w: number, h: number, n: number): Pt[] {
  const per = 2 * (w + h)
  const out: Pt[] = []
  for (let i = 0; i < n; i++) {
    let d = (i / n) * per
    if (d < w) out.push([x + d, y])
    else if ((d -= w) < h) out.push([x + w, y + d])
    else if ((d -= h) < w) out.push([x + w - d, y + h])
    else out.push([x, y + h - (d - w)])
  }
  return out
}

const VARIETY_D: MotionAssetDef[] = [
  motion({
    id: 'va-slowmo',
    name: '慢动作',
    cat: 'variety',
    sec: 5,
    build: 2,
    note: '慢镜头包装：上下电影黑边推进来、画面压一层冷色暗角，「慢动作」大字拖着一串残影从左边滑进来，越滑越慢、停住后还在一点点往前蹭；下面英文字距慢慢拉开，秒表指针慢悠悠地走、旁边是倍率；黑边里有缓缓移动的帧刻度尺和帧率屏显。高光瞬间、摔倒、名场面放慢时用',
    params: [P.text('text', '大字', '慢动作'), P.text('sub', '英文', 'SLOW MOTION'), P.text('rate', '倍率', '×0.25'), P.text('fps', '帧率屏显', '240 FPS'), P.accent(SKY)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', SKY)
      const kb = m.k(0, 0.7, E.out4)
      const bar = (m.P ? h * 0.07 : h * 0.11) * kb
      // 冷色调 + 暗角
      c.save()
      c.globalAlpha = m.A * kb
      c.fillStyle = 'rgba(8,22,52,0.24)'
      c.fillRect(0, 0, w, h)
      c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.3, Math.hypot(w, h) * 0.62, ['rgba(0,0,0,0)', 'rgba(0,4,14,0.55)'])
      c.fillRect(0, 0, w, h)
      c.restore()
      // 几乎静止的光尘
      c.fillStyle = rgba('#DFF4FF', 0.5 * kb)
      c.beginPath()
      for (let i = 0; i < 44; i++) {
        const x = fract(hash(i, 11) + m.t * 0.004 * (0.5 + hash(i, 12))) * w
        const y = fract(hash(i, 13) - m.t * 0.01 * (0.4 + hash(i, 14))) * h
        const r = u * (0.1 + hash(i, 15) * 0.26)
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fill()
      // 电影黑边 + 帧刻度尺 + 屏显
      c.fillStyle = '#04050A'
      c.fillRect(0, 0, w, bar)
      c.fillRect(0, h - bar, w, bar)
      const ka = clamp((kb - 0.6) / 0.4)
      if (ka > 0) {
        const step = u * 1.6
        const off = (m.t * u * 0.9) % (step * 5)
        const base = bar - u * 1.1
        c.strokeStyle = rgba('#FFFFFF', 0.32 * ka)
        c.lineWidth = Math.max(1, u * 0.12)
        c.beginPath()
        for (let j = 0; ; j++) {
          const x = j * step - off
          if (x > w) break
          const tall = j % 5 === 0
          c.moveTo(x, base)
          c.lineTo(x, base - (tall ? u * 1.5 : u * 0.7))
        }
        c.stroke()
        dot(c, w / 2, base - u * 2.4, u * 0.45, rgba(acc, ka))
        const fs = m.P ? u * 2.6 : u * 2.2
        if (bar > fs * 1.8) {
          const oy = h - bar / 2
          text(c, `▶ ${m.s('rate')}`, z.L, oy, { size: fs, weight: 800, fam: 'mono', color: rgba('#FFFFFF', 0.8), align: 'left', a: ka })
          text(c, m.s('fps'), z.R, oy, { size: fs, weight: 800, fam: 'mono', color: rgba(acc, 0.95), align: 'right', a: ka })
        }
      }
      // 大字：每个字自己的位移（先快后极慢），残影间距跟着速度变
      const list = Array.from(m.s('text'))
      if (!list.length) return
      const size = m.P ? u * 15 : u * 13.5
      const ty = m.P ? h * 0.42 : h * 0.43
      const o: HuaO = { size, top: '#FFFFFF', bot: '#CDEFFF', ink: '#071330', rim: acc, depth: size * 0.07, maxW: z.W * 0.9, gap: 0.14 }
      const L = huaLayout(c, list, o)
      const pos = (T: number, i: number): number => {
        const t0 = 0.35 + i * 0.12
        const k = E.outExpo(clamp((T - t0) / 1.7))
        return -(1 - k) * w * 0.55 + Math.max(0, T - t0) * u * 0.25
      }
      // 字底下一道冷光拖尾
      const kst = m.k(0.4, 1.2, E.out3)
      if (kst > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const x1 = w / 2 + L.total / 2 + pos(m.T, list.length - 1) * 0.2
        c.fillStyle = lin(c, x1 - w * 0.7, 0, x1, 0, [rgba(acc, 0), rgba(acc, 0.35 * (1 - kst * 0.6))])
        c.fillRect(x1 - w * 0.7, ty + L.size * 0.58, w * 0.7, Math.max(1, u * 0.3))
        c.fillRect(x1 - w * 0.5, ty - L.size * 0.62, w * 0.5, Math.max(1, u * 0.18))
        c.restore()
      }
      let px = w / 2 - L.total / 2
      for (let i = 0; i < list.length; i++) {
        const cx = px + L.ws[i] / 2
        px += L.ws[i] + L.gap
        const kc = clamp((m.T - 0.35 - i * 0.12) / 0.3)
        if (kc <= 0) continue
        const x = cx + pos(m.T, i)
        const v = (pos(m.T, i) - pos(m.T - 0.05, i)) / 0.05
        const sp = u * 0.8 + v * 0.03
        c.save()
        c.globalCompositeOperation = 'lighter'
        for (let j = 5; j >= 1; j--) {
          text(c, list[i], x - sp * j, ty, { size: L.size, weight: 900, fam: 'round', color: rgba(acc, 0.2 * (1 - j / 6) * kc) })
        }
        c.restore()
        c.save()
        c.globalAlpha = m.A * kc
        hua(c, list[i], x, ty, { ...o, size: L.size, depth: L.size * 0.07, maxW: undefined, align: 'center' })
        c.restore()
      }
      // 英文：字距慢慢拉开
      const kS = m.k(1.2, 0.6, E.out3)
      const fs = m.P ? u * 3.4 : u * 2.8
      const sy = ty + L.size * 0.98
      if (kS > 0) {
        const ls = fs * (0.4 + 0.5 * m.k(1.2, 3.6, E.out2))
        const sub = m.s('sub')
        const sw = measure(c, sub, { size: fs, weight: 800, fam: 'en', ls })
        text(c, sub, w / 2, sy, { size: fs, weight: 800, fam: 'en', color: rgba('#E6F6FF', 0.95), ls, a: kS, shadow: 'rgba(0,0,0,0.5)', blur: u })
        for (const sd of [-1, 1]) {
          const x0 = w / 2 + sd * (sw / 2 + fs * 0.9)
          line(c, x0, sy, x0 + sd * fs * 3 * kS, sy, rgba(acc, 0.85 * kS), Math.max(1, u * 0.2))
        }
      }
      // 秒表 + 倍率
      const kw = m.k(1.5, 0.5, E.outBack)
      if (kw > 0) {
        const R = m.P ? u * 4.2 : u * 3.4
        const rate = m.s('rate')
        const rs = R * 1.45
        const rw = measure(c, rate, { size: rs, weight: 900, fam: 'num' })
        const gh = R * 3.1
        const gw = R * 2 + R * 1.1 + rw + gh * 0.6
        const gy = sy + fs * 1.6 + gh / 2
        c.save()
        c.translate(w / 2, gy)
        c.scale(kw, kw)
        glass(c, -gw / 2, -gh / 2, gw, gh, gh / 2, { tint: '#0B1730', edge: rgba(acc, 0.55) })
        const sx = -gw / 2 + gh * 0.3 + R
        const sY = R * 0.1
        fillRR(c, sx - R * 0.17, sY - R * 1.32, R * 0.34, R * 0.3, R * 0.06, '#DCE8F7')
        c.save()
        c.translate(sx, sY)
        c.rotate(0.75)
        fillRR(c, -R * 0.1, -R * 1.22, R * 0.2, R * 0.26, R * 0.05, '#DCE8F7')
        c.restore()
        dot(c, sx, sY, R * 1.04, '#DCE8F7')
        dot(c, sx, sY, R * 0.86, '#0E1A33')
        const ha = -Math.PI / 2 + m.t * 0.55
        c.beginPath()
        c.moveTo(sx, sY)
        c.arc(sx, sY, R * 0.8, ha - 0.9, ha)
        c.closePath()
        c.fillStyle = lin(c, sx + Math.cos(ha - 0.9) * R, sY + Math.sin(ha - 0.9) * R, sx + Math.cos(ha) * R, sY + Math.sin(ha) * R, [rgba(acc, 0), rgba(acc, 0.55)])
        c.fill()
        c.strokeStyle = rgba('#FFFFFF', 0.7)
        c.lineWidth = Math.max(1, R * 0.07)
        c.beginPath()
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU
          const r0 = i % 3 === 0 ? R * 0.6 : R * 0.7
          c.moveTo(sx + Math.cos(a) * r0, sY + Math.sin(a) * r0)
          c.lineTo(sx + Math.cos(a) * R * 0.8, sY + Math.sin(a) * R * 0.8)
        }
        c.stroke()
        line(c, sx, sY, sx + Math.cos(ha) * R * 0.74, sY + Math.sin(ha) * R * 0.74, acc, Math.max(1.5, R * 0.12))
        dot(c, sx, sY, R * 0.14, '#FFFFFF')
        text(c, rate, sx + R * 2.1, sY - R * 0.02, { size: rs, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left' })
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-rank',
    name: '人气榜',
    cat: 'variety',
    sec: 7,
    build: 3.6,
    note: '综艺人气排行：顶上缎带标题 + 皇冠，下面几行深紫榜单条从最后一名往上依次滑进来，每行是奖牌名次、名字、按票数长的彩色进度条和滚动票数；第二名先压着第一名，两秒多时第一名票数猛涨「逆袭」，两行带弧线换位，冠军行换金牌、描金边、扫一道光。投票结果、人气排名、谁最受欢迎用',
    params: [
      P.text('text', '标题', '本期人气榜'),
      P.text('items', '名字:票数（| 分隔）', '林小鹿:98200|阿杰:87650|小美:76400|大壮:65100|豆豆:52300'),
      P.text('unit', '单位', '票'),
      P.text('tag', '逆袭标签', '逆袭'),
      P.accent(HOT)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', HOT)
      const rows = splitItems(m.s('items'))
        .map((it) => {
          const [nm, v] = it.split(/[:：]/)
          return { name: (nm ?? '').trim(), v: Math.max(0, toNum(v ?? '', 0)) }
        })
        .filter((r) => r.name)
        .sort((a, b) => b.v - a.v)
        .slice(0, 6)
      const N = rows.length
      if (!N) return
      const W = m.P ? z.W : Math.min(z.W, u * 62)
      const rh = m.P ? u * 8.4 : u * 6.6
      const gap = rh * 0.24
      const headH = rh * 2
      const total = headH + N * rh + (N - 1) * gap
      const y0 = (m.P ? h * 0.44 : h * 0.53) - total / 2
      const vmax = rows[0].v || 1
      const swap = N >= 2 && rows[0].v > rows[1].v
      const tSw = 0.35 + N * 0.2 + 1.0
      const tWin = swap ? tSw + 0.75 : tSw - 0.3
      const unit = m.s('unit')
      // 标题缎带
      const kh = m.k(0, 0.5, E.outBack)
      if (kh > 0) {
        const hy = y0 + headH * 0.48
        const ts = rh * 0.56
        const title = m.s('text')
        const tw = measure(c, title, { size: ts, weight: 900, ls: ts * 0.1 })
        const bw = Math.min(W * 0.8, tw + ts * 2.4)
        const bh = ts * 1.7
        c.save()
        c.translate(w / 2, hy)
        c.scale(kh, kh)
        for (const sd of [-1, 1]) {
          const ix = (sd * bw) / 2
          const ex = sd * (bw / 2 + bh * 0.95)
          c.beginPath()
          c.moveTo(ix - sd * bh * 0.4, -bh * 0.3)
          c.lineTo(ex, -bh * 0.3)
          c.lineTo(ex - sd * bh * 0.38, bh * 0.2)
          c.lineTo(ex, bh * 0.7)
          c.lineTo(ix - sd * bh * 0.4, bh * 0.7)
          c.closePath()
          c.fillStyle = shade(acc, -0.4)
          c.fill()
          c.beginPath()
          c.moveTo(ix - sd * bh * 0.4, bh / 2)
          c.lineTo(ix, bh / 2)
          c.lineTo(ix, bh * 0.7)
          c.closePath()
          c.fillStyle = shade(acc, -0.65)
          c.fill()
        }
        shadow(c, 'rgba(0,0,0,0.35)', u * 2, u * 0.6)
        c.fillStyle = lin(c, 0, -bh / 2, 0, bh / 2, [shade(acc, 0.25), acc, shade(acc, -0.15)])
        c.fillRect(-bw / 2, -bh / 2, bw, bh)
        noShadow(c)
        c.fillStyle = 'rgba(255,255,255,0.35)'
        c.fillRect(-bw / 2, -bh / 2 + bh * 0.1, bw, Math.max(1, bh * 0.05))
        text(c, title, 0, bh * 0.03, { size: ts, weight: 900, color: '#FFFFFF', ls: ts * 0.1, shadow: rgba(INK, 0.6), blur: u * 0.6, oy: u * 0.2, maxW: bw * 0.9 })
        c.save()
        c.translate(0, -bh * 0.98)
        c.rotate(Math.sin(m.t * 2) * 0.06)
        icon(c, 'crown', 0, 0, bh * 1.05, SUN, { fill: true })
        icon(c, 'crown', 0, 0, bh * 1.05, INK, { lw: 1.6 })
        c.restore()
        c.restore()
      }
      const rowY = (slot: number): number => y0 + headH + slot * (rh + gap) + rh / 2
      const barCols = [SUN, HOT, SKY, LIME, GRAPE, TANG]
      const medal = (rank: number, x: number, y: number, r: number): void => {
        const mc: Array<[string, string]> = [
          ['#FFF0A8', '#D49A12'],
          ['#F7F9FC', '#93A0B4'],
          ['#FFD2B0', '#B5652B']
        ]
        if (rank < 3) {
          const [a, b] = mc[rank]
          star(c, x, y, r * 1.12, r * 0.94, 14, m.t * 0.3)
          c.fillStyle = shade(b, -0.15)
          c.fill()
          dot(c, x, y, r * 0.9, lin(c, x - r, y - r, x + r, y + r, [a, b]))
          c.strokeStyle = rgba('#FFFFFF', 0.6)
          c.lineWidth = Math.max(1, r * 0.08)
          circle(c, x, y, r * 0.72)
          c.stroke()
          text(c, String(rank + 1), x, y + r * 0.05, { size: r * 1.05, weight: 900, fam: 'num', color: shade(b, -0.5) })
        } else {
          dot(c, x, y, r * 0.86, 'rgba(255,255,255,0.12)')
          text(c, String(rank + 1), x, y + r * 0.05, { size: r * 0.95, weight: 900, fam: 'num', color: 'rgba(255,255,255,0.85)' })
        }
      }
      const drawRow = (i: number): void => {
        const r = rows[i]
        const s0 = swap && i < 2 ? 1 - i : i
        const tIn = 0.35 + (N - 1 - s0) * 0.2
        const kin = m.k(tIn, 0.55, E.outBack)
        if (kin <= 0) return
        const kf = m.k(tIn + 0.2, 1, E.out3)
        const kp = swap && i < 2 ? m.k(tSw + 0.15, 0.55, E.io3) : 0
        const slot = swap && i < 2 ? lerp(s0, i, kp) : i
        const lift = swap && i === 0 ? Math.sin(kp * Math.PI) : 0
        let val = r.v * kf
        if (swap && i === 0) {
          const pre = Math.min(r.v, rows[1].v * 0.94)
          const ks = m.k(tSw, 0.6, E.out3)
          val = ks > 0 ? lerp(pre, r.v, ks) : pre * kf
        }
        const rank = Math.round(slot)
        const isWin = i === 0 && m.T >= tWin
        const kg = isWin ? m.k(tWin, 0.4) : 0
        c.save()
        c.globalAlpha = m.A * clamp(kin * 1.6)
        c.translate(w / 2 + (1 - kin) * W * 0.5 + lift * u * 2.6, rowY(slot))
        const sc = 1 + lift * 0.05 + kg * 0.02
        c.scale(sc, sc)
        const xL = -W / 2
        const rad = rh * 0.3
        shadow(c, 'rgba(0,0,0,0.42)', u * 2.2, u * 0.6)
        fillRR(c, xL, -rh / 2, W, rh, rad, lin(c, 0, -rh / 2, 0, rh / 2, ['#2D1F4E', '#170D2C']))
        noShadow(c)
        const col = barCols[i % barCols.length]
        const bx = xL + rh * 1.2
        const bwMax = W - rh * 1.2 - rh * 0.22
        const f = clamp(val / vmax)
        if (f > 0) {
          const bw = bwMax * f
          fillRR(c, bx, -rh * 0.34, bw, rh * 0.68, rh * 0.2, lin(c, bx, 0, bx + bw, 0, [rgba(col, 0.12), rgba(col, 0.62)]))
          fillRR(c, bx + bw - Math.min(bw, u * 0.6), -rh * 0.34, Math.min(bw, u * 0.6), rh * 0.68, rh * 0.1, rgba(shade(col, 0.4), 0.95))
        }
        if (isWin) {
          strokeRR(c, xL, -rh / 2, W, rh, rad, rgba(SUN, (0.65 + 0.35 * Math.sin(m.t * 5)) * kg), Math.max(1.5, u * 0.45))
          sheen(c, xL, -rh / 2, W, rh, m.k(tWin, 0.9, E.io2), rad, 'rgba(255,240,180,0.4)')
        } else {
          strokeRR(c, xL, -rh / 2, W, rh, rad, 'rgba(255,255,255,0.1)', 1)
        }
        medal(rank, xL + rh * 0.62, 0, rh * 0.36)
        if (isWin) {
          c.save()
          c.translate(xL + rh * 0.62, -rh * 0.46)
          c.rotate(-0.25)
          c.scale(m.k(tWin, 0.4, E.outBack), m.k(tWin, 0.4, E.outBack))
          icon(c, 'crown', 0, 0, rh * 0.5, SUN, { fill: true })
          icon(c, 'crown', 0, 0, rh * 0.5, INK, { lw: 1.4 })
          c.restore()
        }
        const ns = rh * 0.36
        text(c, r.name, bx + rh * 0.3, rh * 0.02, { size: ns, weight: 900, color: '#FFFFFF', align: 'left', maxW: W * 0.4, shadow: 'rgba(0,0,0,0.6)', blur: u * 0.8 })
        const us = rh * 0.26
        const uw = unit ? measure(c, unit, { size: us, weight: 700 }) + us * 0.3 : 0
        const xr = W / 2 - rh * 0.35
        if (unit) text(c, unit, xr, rh * 0.06, { size: us, weight: 700, color: 'rgba(255,255,255,0.75)', align: 'right' })
        text(c, fmtNum(Math.round(val), { sep: true }), xr - uw, rh * 0.03, { size: ns * 1.05, weight: 900, fam: 'num', color: isWin ? '#FFF1B0' : '#FFFFFF', align: 'right', stroke: rgba(INK, 0.8), sw: ns * 0.12 })
        if (swap && i === 0) {
          const kt = m.k(tSw + 0.3, 0.4, E.outBack)
          if (kt > 0) {
            c.save()
            c.translate(xL + W * 0.62, -rh * 0.5)
            c.rotate(-0.08)
            c.scale(kt, kt)
            pill(c, `▲1 ${m.s('tag')}`, 0, 0, { size: rh * 0.25, bg: acc, color: '#FFFFFF', weight: 900, align: 'center', stroke: INK })
            c.restore()
          }
        }
        if (isWin) twinkles(c, 31, 6, xL, -rh * 0.8, W, rh * 1.6, m.t, '#FFF4C2', u * 1.1)
        c.restore()
      }
      for (let i = N - 1; i >= 0; i--) drawRow(i)
    }
  }),

  motion({
    id: 'va-promote',
    name: '晋级 / 淘汰',
    cat: 'variety',
    sec: 6,
    build: 2.8,
    note: '赛制结果揭晓：一张「结果揭晓」背面卡弹出来，边上一圈跑马灯越跑越快、卡片像心跳一样一下下鼓，然后整张卡翻面——晋级：金色正面 + 头像名字，背后金光转起来、两侧金色箭头往上涌、彩纸喷出，「晋级」花字砸下；淘汰：灰色正面、名字被红线划掉，整个画面压暗发灰，红色「淘汰」印章斜着砸下、震出裂纹，灰箭头往下掉。选秀、闯关、PK 出结果用',
    params: [
      P.pick('mode', '结果', 'up', [
        ['up', '晋级'],
        ['out', '淘汰']
      ]),
      P.text('name', '选手名', '林小鹿'),
      P.text('no', '编号', 'No.07'),
      P.text('text', '结果大字（留空按结果）', ''),
      P.image('img', '头像'),
      P.accent(SUN)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const up = m.s('mode', 'up') !== 'out'
      const acc = m.col('accent', SUN)
      const RED = '#E5243B'
      const word = m.s('text').trim() || (up ? '晋级' : '淘汰')
      const cw = m.P ? z.W * 0.58 : u * 31
      const ch = cw * 1.3
      const cx = w / 2
      const cy = m.P ? h * 0.42 : h * 0.47
      const tF = 1.7
      const kIn = m.k(0, 0.5, E.outBack)
      if (kIn <= 0) return
      const kF = m.k(tF, 0.42, E.io2)
      const kR = m.k(tF + 0.25, 0.5, E.out3)
      const tS = tF + 0.5
      const [shx, shy] = up ? [0, 0] : shakeAt(m.T, tS, u * 1.6, 0.4)
      c.save()
      c.translate(shx, shy)
      // 揭晓前压暗一点，揭晓后：晋级亮回来 + 金光；淘汰更暗更灰
      const dim = 0.28 * clamp(kIn) * (1 - kR) + (up ? 0 : 0.5 * kR)
      if (dim > 0) {
        c.fillStyle = rgba(up ? '#0A0618' : '#14161C', dim)
        c.fillRect(-u * 4, -u * 4, w + u * 8, h + u * 8)
      }
      if (kR > 0) {
        if (up) {
          const rr0 = Math.max(cw, ch) * 0.45
          const rr1 = Math.max(cw, ch) * 1.25
          rays(c, cx, cy, rr0, rr1, 20, m.t * 0.18, radial(c, cx, cy, rr0, rr1, [rgba(acc, 0.22 * kR), rgba(acc, 0)]), 0.35)
          glow(c, cx, cy, cw * 1.2, acc, 0.3 * kR)
        }
        // 两侧的箭头流
        const col = up ? acc : '#8A8F9C'
        const dir = up ? 1 : -1
        for (const sd of [-1, 1]) {
          const ax = cx + sd * (cw / 2 + (m.P ? z.W * 0.12 : u * 9))
          const cs = m.P ? u * 7 : u * 5.5
          for (let j = 0; j < 5; j++) {
            const f = fract(m.t * (up ? 0.7 : 0.4) + j / 5)
            const yy = cy + ch * 0.5 - dir * (f * ch) + (up ? 0 : -ch)
            const a = bell(f) * kR
            if (a <= 0.02) continue
            chevron(c, ax, yy, cs, dir)
            c.fillStyle = rgba(j % 2 && up ? '#FFFFFF' : col, a * 0.9)
            c.fill()
          }
        }
      }
      // 卡片
      const front = kF >= 0.5
      const sx = Math.max(0.02, Math.abs(Math.cos(kF * Math.PI)))
      const beat = front ? 0 : 0.03 * Math.pow(bell(fract(m.t * (1.2 + m.T * 0.5))), 3) * clamp(m.T - 0.5)
      c.save()
      c.translate(cx, cy)
      c.scale(sx * kIn * (1 + beat), kIn * (1 + beat))
      const x0 = -cw / 2
      const yt = -ch / 2
      const rad = cw * 0.07
      if (!front) {
        shadow(c, 'rgba(0,0,0,0.5)', u * 4, u * 1.2)
        fillRR(c, x0, yt, cw, ch, rad, lin(c, 0, yt, 0, -yt, ['#3B2370', '#1A0E36']))
        noShadow(c)
        c.save()
        rr(c, x0, yt, cw, ch, rad)
        c.clip()
        stripes(c, x0, yt, cw, ch, cw * 0.09, 'rgba(255,255,255,0.04)', m.t * cw * 0.05)
        c.restore()
        strokeRR(c, x0 + cw * 0.05, yt + cw * 0.05, cw * 0.9, ch - cw * 0.1, rad * 0.7, rgba(acc, 0.8), Math.max(1.5, cw * 0.012))
        hua(c, '?', 0, -ch * 0.06, { size: cw * 0.62, top: '#FFFFFF', bot: '#FFE45C', rim: GRAPE, fam: 'round', depth: cw * 0.04 })
        text(c, '结果揭晓', 0, ch * 0.3, { size: cw * 0.1, weight: 900, color: '#FFFFFF', ls: cw * 0.03 })
        // 跑马灯：一批画暗灯、一批画亮灯（各一条路径）
        const pts = perimPts(x0 + cw * 0.025, yt + cw * 0.025, cw * 0.95, ch - cw * 0.05, 30)
        const spd = 6 + m.T * 6
        const lit = Math.floor(m.t * spd)
        const br = cw * 0.016
        c.beginPath()
        pts.forEach(([px, py], i) => {
          if ((i + lit) % 3 === 0) return
          c.moveTo(px + br, py)
          c.arc(px, py, br, 0, TAU)
        })
        c.fillStyle = 'rgba(255,220,150,0.35)'
        c.fill()
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.beginPath()
        pts.forEach(([px, py], i) => {
          if ((i + lit) % 3 !== 0) return
          c.moveTo(px + br * 2.6, py)
          c.arc(px, py, br * 2.6, 0, TAU)
        })
        c.fillStyle = rgba(acc, 0.28)
        c.fill()
        c.restore()
        c.beginPath()
        pts.forEach(([px, py], i) => {
          if ((i + lit) % 3 !== 0) return
          c.moveTo(px + br * 1.2, py)
          c.arc(px, py, br * 1.2, 0, TAU)
        })
        c.fillStyle = '#FFF7D6'
        c.fill()
      } else {
        shadow(c, up ? rgba(acc, 0.6) : 'rgba(0,0,0,0.55)', u * 5, u * 1.2)
        fillRR(c, x0, yt, cw, ch, rad, up ? lin(c, 0, yt, 0, -yt, ['#FFF4C4', acc, shade(acc, -0.35)]) : lin(c, 0, yt, 0, -yt, ['#5A606E', '#2A2E37']))
        noShadow(c)
        strokeRR(c, x0 + cw * 0.04, yt + cw * 0.04, cw * 0.92, ch - cw * 0.08, rad * 0.7, up ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.18)', Math.max(1.5, cw * 0.012))
        const ar = cw * 0.25
        const ay = yt + ch * 0.32
        dot(c, 0, ay, ar * 1.12, up ? '#FFFFFF' : '#9AA0AC')
        photoCircle(c, m.s('img'), 0, ay, ar)
        if (!up) dot(c, 0, ay, ar, 'rgba(40,44,52,0.5)')
        const no = m.s('no')
        if (no) pill(c, no, 0, ay + ar * 1.12, { size: cw * 0.065, bg: up ? INK : '#1C1F26', color: up ? SUN : '#C7CBD3', weight: 900, align: 'center', fam: 'num' })
        const ns = cw * 0.15
        const ny = yt + ch * 0.66
        const name = m.s('name')
        text(c, name, 0, ny, { size: ns, weight: 900, color: up ? INK : '#D5D8DE', maxW: cw * 0.85 })
        if (!up) {
          const nw = Math.min(cw * 0.85, measure(c, name, { size: ns, weight: 900 }))
          const kx = m.k(tF + 0.3, 0.3, E.out3)
          line(c, -nw / 2 - ns * 0.2, ny + ns * 0.05, -nw / 2 - ns * 0.2 + (nw + ns * 0.4) * kx, ny - ns * 0.05, RED, Math.max(2, ns * 0.12))
        }
        if (up) sheen(c, x0, yt, cw, ch, m.k(tF + 0.3, 0.9, E.io2), rad, 'rgba(255,255,255,0.55)')
      }
      c.restore()
      // 结果大字
      const kw = m.k(tS - 0.08, 0.32, E.out4)
      if (kw > 0) {
        const ws = m.P ? u * 15 : u * 12
        const wy = cy + ch * 0.44
        if (up) {
          c.save()
          c.translate(cx, wy)
          c.scale(lerp(2.4, 1, kw), lerp(2.4, 1, kw))
          c.globalAlpha = m.A * clamp(kw * 2)
          hua(c, word, 0, 0, { size: ws, top: '#FFFFFF', bot: '#FFE45C', rim: HOT, depth: ws * 0.1, maxW: z.W })
          c.restore()
          shock(c, cx, wy, m.k(tS, 0.6, E.out2), ws * 0.5, ws * 2.6, '#FFFFFF', u * 0.6)
          if (m.T > tS) confetti(c, { seed: 77, n: 90, t: m.T - tS, x: cx, y: wy, ang: -Math.PI / 2, spread: 2.4, speed: u * 130, g: u * 150, colors: POP, size: u * 1.25, life: 2.6 })
        } else {
          // 裂纹（先画，在印章下面）
          const kc = m.k(tS, 0.25, E.out2)
          if (kc > 0) {
            c.save()
            c.lineJoin = 'round'
            for (let i = 0; i < 7; i++) {
              const a = (i / 7) * TAU + hash(i, 3) * 0.6
              const len = Math.min(w, h) * (0.22 + hash(i, 4) * 0.25)
              const pts = boltPts(cx, wy, cx + Math.cos(a) * len, wy + Math.sin(a) * len, 40 + i, 4, 0.22)
              polyline(c, pts, kc, 'rgba(0,0,0,0.55)', Math.max(1.5, u * 0.4))
              polyline(
                c,
                pts.map(([px, py]) => [px + u * 0.15, py + u * 0.15] as Pt),
                kc,
                'rgba(255,255,255,0.35)',
                Math.max(1, u * 0.12)
              )
            }
            c.restore()
          }
          c.save()
          c.translate(cx, wy)
          c.rotate(-0.2)
          const sc = lerp(2.6, 1, kw)
          c.scale(sc, sc)
          c.globalAlpha = m.A * clamp(kw * 2)
          setFont(c, ws, 900, 'sans')
          const tw = Math.min(z.W * 0.7, c.measureText(word).width)
          const bw = tw + ws * 0.9
          const bh = ws * 1.45
          shadow(c, 'rgba(0,0,0,0.45)', u * 2, u * 0.6)
          strokeRR(c, -bw / 2, -bh / 2, bw, bh, ws * 0.16, RED, ws * 0.12)
          noShadow(c)
          strokeRR(c, -bw / 2 + ws * 0.16, -bh / 2 + ws * 0.16, bw - ws * 0.32, bh - ws * 0.32, ws * 0.08, RED, ws * 0.04)
          fillRR(c, -bw / 2, -bh / 2, bw, bh, ws * 0.16, 'rgba(229,36,59,0.08)')
          text(c, word, 0, ws * 0.04, { size: ws, weight: 900, color: RED, maxW: z.W * 0.7, ls: ws * 0.08 })
          c.restore()
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'va-applause',
    name: '掌声雷动',
    cat: 'variety',
    sec: 6,
    build: 1.4,
    note: '鼓掌：一对卡通手掌按节奏啪啪拍（拍得快、收得慢，合上那一下有冲击线和往两边扩的声波弧，旁边随机蹦出「啪！」小花字），下面「掌声雷动」逐字跟着节拍跳，再下面一条现场分贝表：LED 格子从绿冲到红、每拍一下跳一截，数字跟着跳。精彩表演后、全场叫好、给自己鼓掌用',
    params: [
      P.text('text', '大字', '掌声雷动'),
      P.text('pop', '拟声字', '啪'),
      P.text('label', '表头', '现场掌声'),
      P.text('db', '分贝', '112'),
      P.num('rate', '拍手速度', 2.6, 1.2, 4, 0.1, '次/秒', 'anim'),
      P.accent(HOT)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', HOT)
      const rate = clamp(m.n('rate', 2.6), 0.5, 6)
      const s = m.P ? u * 18 : u * 14
      const cx = w / 2
      const cy = m.P ? h * 0.37 : h * 0.45
      const kin = m.k(0, 0.5, E.outBack)
      if (kin <= 0) return
      const t0 = 0.4
      const tc = Math.max(0, m.t - t0)
      const on = m.t > t0
      const ph = fract(tc * rate)
      const ci = Math.floor(tc * rate)
      // 0 = 合上：拍下去快、张开慢
      const open = on ? (ph < 0.25 ? E.out3(ph / 0.25) : 1 - E.in3((ph - 0.25) / 0.75)) : 0.7
      const hit = on ? Math.exp(-ph * 6) : 0
      const tipY = cy - s * 0.92
      // 声波弧
      if (on) {
        c.save()
        c.lineCap = 'round'
        for (let j = 0; j < 3; j++) {
          const f = fract(tc * rate * 0.5 + j / 3)
          const r = s * (0.75 + f * 0.95)
          const a = (1 - f) * kin
          for (const sd of [-1, 1]) {
            const a0 = sd > 0 ? -0.55 : Math.PI - 0.55
            c.beginPath()
            c.arc(cx, cy - s * 0.55, r, a0, a0 + 1.1)
            c.strokeStyle = rgba(INK, 0.55 * a)
            c.lineWidth = s * 0.07 * (1 - f * 0.5)
            c.stroke()
            c.strokeStyle = rgba('#FFFFFF', 0.9 * a)
            c.lineWidth = s * 0.035 * (1 - f * 0.5)
            c.stroke()
          }
        }
        c.restore()
      }
      // 两只手（左手原样、右手镜像），合上时右手盖在左手上
      c.save()
      c.translate(cx, cy)
      c.scale(kin, kin)
      for (const sd of [-1, 1]) {
        c.save()
        c.translate(sd * (s * 0.12 + open * s * 0.26), -hit * s * 0.03)
        if (sd > 0) c.scale(-1, 1)
        c.rotate(0.52 - open * 0.6)
        clapHand(c, s, sd < 0 ? acc : shade(acc, -0.12))
        c.restore()
      }
      c.restore()
      // 冲击线
      if (on && ph < 0.2) {
        const a = 1 - ph / 0.2
        c.save()
        c.lineCap = 'round'
        for (let i = 0; i < 7; i++) {
          const ang = -Math.PI * (0.12 + (0.76 * i) / 6)
          const r0 = s * (0.3 + (1 - a) * 0.25)
          const r1 = r0 + s * 0.32 * a
          const x0 = cx + Math.cos(ang) * r0
          const y0 = tipY + Math.sin(ang) * r0
          const x1 = cx + Math.cos(ang) * r1
          const y1 = tipY + Math.sin(ang) * r1
          line(c, x0, y0, x1, y1, INK, s * 0.09)
          line(c, x0, y0, x1, y1, SUN, s * 0.045)
        }
        c.restore()
      }
      // 啪！
      const pop = m.s('pop')
      if (on && pop) {
        for (let j = 0; j < 3; j++) {
          const q = ci - j
          if (q < 0) break
          const age = tc - q / rate
          if (age < 0 || age > 0.8) continue
          const side = q % 2 ? 1 : -1
          const px = cx + side * s * (1.05 + hash(q, 2) * 0.5)
          const py = cy - s * (0.55 + hash(q, 3) * 0.6) - age * s * 0.3
          const ks = E.outBack(clamp(age / 0.16))
          const a = 1 - clamp((age - 0.5) / 0.3)
          const ps = s * 0.42 * (0.85 + hash(q, 4) * 0.35)
          c.save()
          c.translate(px, py)
          c.rotate((hash(q, 5) - 0.5) * 0.6)
          c.scale(ks, ks)
          c.globalAlpha = m.A * a
          const col = POP[q % POP.length]
          hua(c, `${pop}！`, 0, 0, { size: ps, top: '#FFFFFF', bot: col, rim: col === SUN ? HOT : SUN, depth: ps * 0.08 })
          c.restore()
        }
      }
      // 大字跟节拍跳
      const ts = m.P ? u * 11 : u * 9
      const ty = m.P ? h * 0.5 : h * 0.66
      huaChars(c, m.s('text'), cx, ty, { size: ts, top: '#FFFFFF', bot: SUN, rim: acc, depth: ts * 0.1, maxW: z.W, gap: 0.04 }, (i) => {
        const ke = m.k(0.25 + i * 0.08, 0.45, E.outBack)
        const f = fract(tc * rate - i * 0.07)
        const b = on && f < 0.28 ? bell(f / 0.28) : 0
        return { k: clamp(ke * 2), sc: ke * (1 + 0.1 * b), dy: -b * ts * 0.14, r: (i % 2 ? 1 : -1) * 0.04 }
      })
      // 分贝表
      const kmt = m.k(0.6, 0.5, E.out3)
      if (kmt > 0) {
        const mw = m.P ? z.W * 0.84 : u * 54
        const mh = m.P ? u * 7 : u * 5.4
        const my = ty + ts * 1.05 + mh / 2
        const mx = cx - mw / 2
        c.save()
        c.globalAlpha = m.A * kmt
        c.translate(0, (1 - kmt) * u * 3)
        glass(c, mx, my - mh / 2, mw, mh, mh / 2, { tint: '#1E1035', edge: rgba(acc, 0.5) })
        const label = m.s('label')
        const ls = mh * 0.32
        const lw = measure(c, label, { size: ls, weight: 800 })
        text(c, label, mx + mh * 0.45, my, { size: ls, weight: 800, color: 'rgba(255,255,255,0.85)', align: 'left' })
        const dbv = Math.max(0, toNum(m.s('db'), 112))
        const lvl = m.k(0.7, 0.9, E.out3) * (0.74 + 0.22 * hit)
        const vs = mh * 0.46
        const vtxt = `${Math.round(dbv * (0.88 + 0.12 * lvl) * m.k(0.7, 0.9, E.out3))}`
        const vw = measure(c, '000', { size: vs, weight: 900, fam: 'num' }) + measure(c, 'dB', { size: ls, weight: 800, fam: 'en' }) + ls * 0.4
        const xr = mx + mw - mh * 0.45
        text(c, 'dB', xr, my + vs * 0.08, { size: ls, weight: 800, fam: 'en', color: 'rgba(255,255,255,0.7)', align: 'right' })
        text(c, vtxt, xr - measure(c, 'dB', { size: ls, weight: 800, fam: 'en' }) - ls * 0.3, my, { size: vs, weight: 900, fam: 'num', color: lvl > 0.86 ? '#FF8FA8' : '#FFFFFF', align: 'right' })
        const sx0 = mx + mh * 0.45 + lw + mh * 0.4
        const sx1 = xr - vw - mh * 0.3
        const nSeg = 22
        const sg = (sx1 - sx0) / nSeg
        const segH = mh * 0.42
        for (let i = 0; i < nSeg; i++) {
          const f = (i + 0.5) / nSeg
          const litOn = f < lvl
          const col = f < 0.55 ? LIME : f < 0.8 ? SUN : HOT
          fillRR(c, sx0 + i * sg, my - segH / 2, sg * 0.66, segH, sg * 0.15, litOn ? col : 'rgba(255,255,255,0.1)')
        }
        c.restore()
      }
    }
  }),

  motion({
    id: 'va-ko',
    name: 'K.O. 一击制胜',
    cat: 'variety',
    sec: 6,
    build: 2.6,
    note: '格斗游戏结算：顶部两条斜切血条 + 中间倒计时，右边那条被连击三下（每下有打击火花、屏幕一震、左边连击数跳起来，血条先掉、白色残血再慢慢追上），掉空瞬间全屏白闪、速度线乱闪、裂纹炸开，铬金属「K.O.」逐个字母砸下来，最后弹出「WINNER + 名字」。怼赢了、反杀、一句话把对方说服用',
    params: [P.text('p1', '左边名字', '林小鹿'), P.text('p2', '右边名字', '杠精本精'), P.text('text', '大字', 'K.O.'), P.text('win', '胜者标签', 'WINNER'), P.accent(SUN)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', SUN)
      const hits = [0.6, 0.95, 1.3]
      const dmg = [0.26, 0.3, 0.44]
      const tK = 1.45
      const cy = m.P ? h * 0.42 : h * 0.5
      let hp = 1
      let lag = 1
      let combo = 0
      hits.forEach((t0, i) => {
        if (m.T < t0) return
        hp -= dmg[i]
        combo++
        lag -= dmg[i] * E.io2(clamp((m.T - t0 - 0.2) / 0.4))
      })
      hp = Math.max(0, hp)
      lag = Math.max(hp, lag)
      let [sx, sy] = shakeAt(m.T, tK, u * 2.4, 0.5)
      for (const t0 of hits) {
        const [a, b] = shakeAt(m.T, t0, u * 0.9, 0.25)
        sx += a
        sy += b
      }
      c.save()
      c.translate(sx, sy)
      const age = m.T - tK
      // KO 之后：暗红暗角 + 抖动的速度线
      if (age > 0) {
        const kd = clamp(age / 0.15)
        c.fillStyle = radial(c, w / 2, cy, Math.min(w, h) * 0.25, Math.hypot(w, h) * 0.6, [rgba('#3A0006', 0), rgba('#3A0006', 0.6 * kd)])
        c.fillRect(-u * 5, -u * 5, w + u * 10, h + u * 10)
        rays(c, w / 2, cy, Math.min(w, h) * 0.28, Math.hypot(w, h) * 0.7, 46, hash(Math.floor(m.t * 20), 3) * TAU, rgba('#FFFFFF', 0.1 * kd), 0.1)
      }
      // 血条
      const kb = m.k(0, 0.45, E.out3)
      if (kb > 0) {
        const by = (m.P ? h * 0.15 : h * 0.1) - (1 - kb) * u * 14
        const tb = m.P ? u * 11 : u * 8.5
        const bh = m.P ? u * 3.6 : u * 2.8
        const bw = (z.W - tb) / 2 - u
        const sk = bh * 0.7
        const lx = z.L
        const rx = z.R - bw
        const bars: Array<[number, number, number, number]> = [
          [lx, 1, 1, -1],
          [rx, hp, lag, 1]
        ]
        for (const [x, v, lg, side] of bars) {
          c.save()
          shadow(c, 'rgba(0,0,0,0.45)', u * 1.5, u * 0.4)
          slant(c, x - u * 0.4, by - bh / 2 - u * 0.4, bw + u * 0.8, bh + u * 0.8, side * sk)
          c.fillStyle = INK
          c.fill()
          noShadow(c)
          slant(c, x, by - bh / 2, bw, bh, side * sk)
          c.clip()
          const blink = side > 0 && age > 0 && fract(m.t * 3) < 0.5
          c.fillStyle = blink ? '#8A0F1C' : '#4A0A12'
          c.fillRect(x - sk, by - bh / 2, bw + sk * 2, bh)
          // 血条锚在外侧，从靠中间那头往外掉：左条从右往左缩、右条从左往右缩
          const seg = (f: number, col: string | CanvasGradient): void => {
            if (f <= 0) return
            c.fillStyle = col
            if (side < 0) c.fillRect(x - sk, by - bh / 2, bw * f + sk, bh)
            else c.fillRect(x + bw * (1 - f), by - bh / 2, bw * f + sk, bh)
          }
          seg(lg, '#FFFFFF')
          seg(v, lin(c, 0, by - bh / 2, 0, by + bh / 2, ['#FFF27A', acc, '#E07B00']))
          c.fillStyle = 'rgba(255,255,255,0.35)'
          c.fillRect(x - sk, by - bh / 2 + bh * 0.12, bw + sk * 2, bh * 0.16)
          c.restore()
        }
        const ns = bh * 0.95
        text(c, m.s('p1'), lx + sk * 0.3, by + bh * 1.35, { size: ns, weight: 900, color: '#FFFFFF', align: 'left', italic: true, stroke: INK, sw: ns * 0.22, maxW: bw * 0.8 })
        text(c, m.s('p2'), z.R - sk * 0.3, by + bh * 1.35, { size: ns, weight: 900, color: '#FFFFFF', align: 'right', italic: true, stroke: INK, sw: ns * 0.22, maxW: bw * 0.8 })
        // 倒计时
        const tx = w / 2
        const th = bh * 2.3
        fillRR(c, tx - tb / 2 + u * 0.5, by - th / 2, tb - u, th, th * 0.18, INK)
        strokeRR(c, tx - tb / 2 + u * 0.5, by - th / 2, tb - u, th, th * 0.18, acc, Math.max(1.5, u * 0.35))
        const left = age > 0 ? Math.max(0, 18 - Math.floor(tK * 2)) : Math.max(0, 18 - Math.floor(m.T * 2))
        text(c, String(left).padStart(2, '0'), tx, by + th * 0.03, { size: th * 0.62, weight: 900, fam: 'num', color: '#FFFFFF' })
      }
      // 连击数
      if (combo > 0) {
        const lastHit = hits[combo - 1]
        const kc = E.outBack(clamp((m.T - lastHit) / 0.2))
        const a = 1 - clamp((m.T - tK - 0.6) / 0.3)
        if (a > 0) {
          const cs = m.P ? u * 7.5 : u * 6
          c.save()
          c.translate(z.L + cs * 1.2, m.P ? h * 0.27 : h * 0.3)
          c.rotate(-0.08)
          c.scale(lerp(1.4, 1, kc), lerp(1.4, 1, kc))
          c.globalAlpha = m.A * a
          hua(c, String(combo), 0, 0, { size: cs, top: '#FFFFFF', bot: acc, rim: HOT, fam: 'impact', depth: cs * 0.1 })
          hua(c, combo > 1 ? 'HITS' : 'HIT', cs * 0.48, cs * 0.12, { size: cs * 0.55, top: '#FFFFFF', bot: '#FFC2CD', rim: HOT, fam: 'impact', align: 'left', depth: cs * 0.06 })
          c.restore()
        }
      }
      // 打击火花
      hits.forEach((t0, i) => {
        const a = (m.T - t0) / 0.28
        if (a < 0 || a > 1) return
        const hx = w * (0.56 + (hash(i, 1) - 0.5) * 0.16)
        const hy = cy + (hash(i, 2) - 0.5) * h * 0.12
        const R = u * 13 * Math.sqrt(1 - a) * (0.6 + a * 0.6)
        shock(c, hx, hy, a, R * 0.4, R * 2.2, '#FFFFFF', u * 0.6)
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, hx, hy, R * 2.2, acc, 0.45 * (1 - a))
        star(c, hx, hy, R, R * 0.3, 8, hash(i, 3) * TAU)
        c.fillStyle = radial(c, hx, hy, 0, R, ['#FFFFFF', rgba(acc, 0.9), rgba(HOT, 0)])
        c.fill()
        c.strokeStyle = rgba('#FFFFFF', 1 - a)
        c.lineWidth = Math.max(1, u * 0.3)
        c.lineCap = 'round'
        c.beginPath()
        for (let j = 0; j < 9; j++) {
          const ang = (j / 9) * TAU + hash(j, i) * 0.5
          const r0 = R * (0.5 + a * 1.2)
          c.moveTo(hx + Math.cos(ang) * r0, hy + Math.sin(ang) * r0)
          c.lineTo(hx + Math.cos(ang) * (r0 + R * 0.6), hy + Math.sin(ang) * (r0 + R * 0.6))
        }
        c.stroke()
        c.restore()
      })
      // K.O.
      if (age > 0) {
        const kc = m.k(tK, 0.22, E.out2)
        c.save()
        c.lineJoin = 'round'
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU + hash(i, 9) * 0.5
          const len = Math.min(w, h) * (0.3 + hash(i, 10) * 0.3)
          const pts = boltPts(w / 2, cy, w / 2 + Math.cos(a) * len, cy + Math.sin(a) * len, 90 + i, 4, 0.2)
          polyline(c, pts, kc, 'rgba(20,0,4,0.7)', Math.max(2, u * 0.55))
          polyline(c, pts, kc, 'rgba(255,255,255,0.75)', Math.max(1, u * 0.16))
        }
        c.restore()
        const ks = m.P ? u * 26 : u * 25
        const list = Array.from(m.s('text'))
        const mul = list.map((ch) => (ch === '.' || ch === '。' ? 0.7 : 1))
        const o: HuaO = { size: ks, top: '#F6F8FC', bot: '#7C8698', ink: '#1A0508', rim: '#E11D2A', fam: 'impact', depth: ks * 0.11, maxW: z.W, gap: 0.02, sw: [0.16, 0.07] }
        huaChars(c, m.s('text'), w / 2, cy, o, (i) => {
          const kl = clamp((age - i * 0.09) / 0.16)
          const e = E.out4(kl)
          return { k: kl > 0 ? 1 : 0, sc: lerp(3, 1, e), r: (1 - e) * (i % 2 ? 0.2 : -0.2) }
        }, mul)
        for (let i = 0; i < list.length; i++) {
          if (age - i * 0.09 > 0.16) shock(c, w / 2, cy, clamp((age - i * 0.09 - 0.16) / 0.5), ks * 0.4, ks * 2, '#FFFFFF', u * 0.5)
        }
        const L = huaLayout(c, list, o, mul)
        for (let j = 0; j < 2; j++) {
          const f = fract(m.t * 0.6 + j * 0.5)
          if (age < 0.6) break
          sparkle(c, w / 2 - L.total / 2 + L.total * hash(Math.floor(m.t * 0.6 + j * 0.5), j + 4), cy - L.size * 0.35, u * 3 * bell(f), '#FFFFFF', 1)
        }
        const kw = m.k(tK + 0.75, 0.45, E.outBack)
        if (kw > 0) {
          const fs = m.P ? u * 4.6 : u * 3.8
          const wl = m.s('win')
          const nm = m.s('p1')
          const w1 = measure(c, wl, { size: fs, weight: 900, fam: 'impact', italic: true })
          const w2 = measure(c, nm, { size: fs, weight: 900 })
          const pw = w1 + w2 + fs * 2.6
          const ph = fs * 1.7
          c.save()
          c.translate(w / 2, cy + L.size * 0.85)
          c.scale(kw, kw)
          shadow(c, 'rgba(0,0,0,0.45)', u * 2, u * 0.6)
          slant(c, -pw / 2, -ph / 2, pw, ph, ph * 0.35)
          c.fillStyle = INK
          c.fill()
          noShadow(c)
          slant(c, -pw / 2, -ph / 2, w1 + fs * 1.4, ph, ph * 0.35)
          c.fillStyle = acc
          c.fill()
          text(c, wl, -pw / 2 + (w1 + fs * 1.4) / 2, fs * 0.04, { size: fs, weight: 900, fam: 'impact', italic: true, color: INK })
          text(c, nm, pw / 2 - (w2 + fs * 1.2) / 2 - ph * 0.15, fs * 0.04, { size: fs, weight: 900, color: '#FFFFFF' })
          c.restore()
        }
        // 白闪
        if (age < 0.35) {
          c.fillStyle = rgba('#FFFFFF', 0.85 * Math.pow(1 - age / 0.35, 2))
          c.fillRect(-u * 5, -u * 5, w + u * 10, h + u * 10)
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'va-tvoff',
    name: '老电视关机',
    cat: 'variety',
    sec: 5,
    build: 3.2,
    note: '显像管电视关机收尾：先是一层 CRT 质感（圆角显像管黑框、扫描线、轻微闪烁、左上角绿色频道屏显），然后画面上下往中间压成一条刺眼的白线，白线再往中间缩成一个亮点，亮点慢慢熄灭，黑屏上打字机打出绿色屏显小字 + 闪烁光标。节目结尾、片尾、话题戛然而止用',
    params: [P.text('text', '黑屏小字', '下期再见~'), P.text('ch', '频道屏显', 'AV-1'), P.accent('#7CFF6B')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#7CFF6B')
      const kIn = m.k(0, 0.4)
      const t1 = 1.3
      const t2 = t1 + 0.3
      const t3 = t2 + 0.24
      const kV = m.k(t1, t2 - t1, E.in3)
      const kH = m.k(t2, t3 - t2, E.in2)
      const kD = m.k(t3, 0.9, E.out2)
      const cx = w / 2
      const cy = h / 2
      if (kV < 1) {
        // 扫描线 + 闪烁
        c.fillStyle = rgba('#000000', 0.18 * kIn)
        c.beginPath()
        const gap = Math.max(3, u * 0.45)
        for (let y = 0; y < h; y += gap) c.rect(0, y, w, gap * 0.45)
        c.fill()
        const fl = (hash(Math.floor(m.t * 24), 7) - 0.5) * 0.07 * kIn
        c.fillStyle = fl > 0 ? rgba('#FFFFFF', fl) : rgba('#000000', -fl)
        c.fillRect(0, 0, w, h)
        // 滚动的亮带（显像管刷新）
        const by = fract(m.t * 0.35) * h * 1.2 - h * 0.1
        c.fillStyle = lin(c, 0, by - h * 0.06, 0, by + h * 0.06, ['rgba(255,255,255,0)', rgba('#FFFFFF', 0.05 * kIn), 'rgba(255,255,255,0)'])
        c.fillRect(0, by - h * 0.06, w, h * 0.12)
        // 暗角 + 显像管圆角黑框
        c.fillStyle = radial(c, cx, cy, Math.min(w, h) * 0.35, Math.hypot(w, h) * 0.56, ['rgba(0,0,0,0)', rgba('#000000', 0.6 * kIn)])
        c.fillRect(0, 0, w, h)
        const inset = u * 1.2
        const R = Math.min(w, h) * 0.09
        c.beginPath()
        c.rect(0, 0, w, h)
        rrSub(c, inset, inset, w - inset * 2, h - inset * 2, R)
        c.fillStyle = rgba('#050505', kIn)
        c.fill('evenodd')
        strokeRR(c, inset, inset, w - inset * 2, h - inset * 2, R, rgba('#FFFFFF', 0.08 * kIn), Math.max(1, u * 0.3))
        // 频道屏显
        const fs = m.P ? u * 5 : u * 4.2
        if (m.T < t1 - 0.1) {
          const a = kIn * (fract(m.t * 1.2) < 0.75 ? 1 : 0.35)
          text(c, m.s('ch'), z.L + u * 2, m.P ? h * 0.13 : h * 0.13, { size: fs, weight: 800, fam: 'mono', color: acc, align: 'left', shadow: rgba(acc, 0.9), blur: u * 1.4, a })
          const vy = m.P ? h * 0.13 + fs * 1.4 : h * 0.13 + fs * 1.3
          c.save()
          c.globalAlpha = m.A * a
          c.fillStyle = acc
          for (let i = 0; i < 12; i++) c.fillRect(z.L + u * 2 + i * fs * 0.42, vy - fs * 0.22, fs * 0.28, fs * 0.44 * (i < 8 ? 1 : 0.35))
          c.restore()
        }
      }
      if (kV > 0) {
        const thin = u * 0.4
        const lh = kH > 0 ? thin : Math.max(thin, h * (1 - kV))
        const lw = kH > 0 ? Math.max(u * 0.8, w * (1 - kH)) : w
        const gone = kH >= 1
        c.fillStyle = '#000000'
        c.beginPath()
        c.rect(-u * 2, -u * 2, w + u * 4, h + u * 4)
        if (!gone) c.rect(cx - lw / 2, cy - lh / 2, lw, lh)
        c.fill('evenodd')
        if (!gone) {
          // 越压越白：亮带里叠白，边上一点点羽化黑
          c.save()
          c.globalCompositeOperation = 'lighter'
          c.fillStyle = rgba('#E4EEFF', 0.12 + 0.8 * kV)
          c.fillRect(cx - lw / 2, cy - lh / 2, lw, lh)
          c.restore()
          const fe = Math.min(lh / 2, u * 5)
          if (fe > 1) {
            c.fillStyle = lin(c, 0, cy - lh / 2, 0, cy - lh / 2 + fe, ['rgba(0,0,0,0.9)', 'rgba(0,0,0,0)'])
            c.fillRect(cx - lw / 2, cy - lh / 2, lw, fe)
            c.fillStyle = lin(c, 0, cy + lh / 2 - fe, 0, cy + lh / 2, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.9)'])
            c.fillRect(cx - lw / 2, cy + lh / 2 - fe, lw, fe)
          }
          if (kV > 0.7) {
            const g = (kV - 0.7) / 0.3
            c.save()
            c.globalCompositeOperation = 'lighter'
            c.translate(cx, cy)
            c.scale(1, 0.06)
            c.fillStyle = radial(c, 0, 0, 0, lw * 0.6, [rgba('#CFE2FF', 0.6 * g), rgba('#7FA8FF', 0.2 * g), 'rgba(0,0,0,0)'])
            c.fillRect(-lw * 0.6, -lw * 0.6, lw * 1.2, lw * 1.2)
            c.restore()
            c.fillStyle = '#FFFFFF'
            c.fillRect(cx - lw / 2, cy - thin / 2, lw, thin)
          }
        }
        if (kH > 0.6) {
          const g = Math.min(1, (kH - 0.6) / 0.4) * (1 - kD)
          const r = u * (0.9 - kD * 0.5)
          c.save()
          c.globalCompositeOperation = 'lighter'
          c.fillStyle = radial(c, cx, cy, 0, u * 10 * (1 - kD * 0.4), [rgba('#DCE9FF', 0.7 * g), rgba('#6E9BFF', 0.18 * g), 'rgba(0,0,0,0)'])
          c.fillRect(cx - u * 10, cy - u * 10, u * 20, u * 20)
          c.restore()
          dot(c, cx, cy, r, rgba('#FFFFFF', g))
        }
        // 熄灭后的荧光余晖 + 屏显小字
        if (gone) {
          const s = m.s('text')
          const kt = m.k(t3 + 0.9, 0.9, E.lin)
          if (kt > 0 && s) {
            const fs = m.P ? u * 6.4 : u * 5.2
            const shown = typed(s, kt)
            const tw = measure(c, s, { size: fs, weight: 800, fam: 'mono' })
            const x0 = cx - tw / 2
            text(c, shown, x0, cy, { size: fs, weight: 800, fam: 'mono', color: acc, align: 'left', shadow: rgba(acc, 0.9), blur: u * 1.6 })
            const sw = measure(c, shown, { size: fs, weight: 800, fam: 'mono' })
            if (fract(m.t * 1.8) < 0.55 || kt < 1) {
              c.fillStyle = acc
              c.fillRect(x0 + sw + fs * 0.12, cy - fs * 0.45, fs * 0.5, fs * 0.9)
            }
          }
        }
      }
    }
  })
]

export const VARIETY: MotionAssetDef[] = [...VARIETY_A, ...VARIETY_B, ...VARIETY_C, ...VARIETY_D]
