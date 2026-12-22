/**
 * 题材动效 · 历史（hi-）：历史科普 / 人物传记 / 古代题材口播的 30 个包装——朝代时间轴、圣旨、竹简、篆刻印章、
 * 年号换算、人物生卒、行军路线图、青铜纹标题、烽火传讯、古文句读、历史上的今天、多米诺因果、世系图、兵力对比、
 * 文物展签、碑帖拓片、泛黄老照片、绝密档案、旧报纸头版、方孔古钱、水墨章节、奏折朱批、日晷时辰、人物卡牌、
 * 战旗、立轴挂画、宫门开启、编钟、金榜题名、海捕文书。
 */
import type { MotionAssetDef } from '../motion'
import { motionPicture } from '../motionImages'
import {
  E,
  HALO,
  P,
  TAU,
  arrowHead,
  bell,
  chars,
  circle,
  clamp,
  clipRect,
  confetti,
  dot,
  fillRR,
  floaters,
  fmtNum,
  fract,
  glass,
  glow,
  hash,
  icon,
  layer,
  lerp,
  lin,
  line,
  lineCount,
  measure,
  motion,
  paper,
  para,
  parseRows,
  partial,
  pathLength,
  photo,
  photoCircle,
  pill,
  polyline,
  quadPts,
  radial,
  rays,
  rgba,
  richParts,
  ring,
  ripples,
  rng,
  rr,
  scribbleRing,
  shade,
  shakeAt,
  sheen,
  shock,
  smoothPts,
  sparkle,
  splitItems,
  star,
  staticPattern,
  strokeRR,
  text,
  typed,
  zone,
  type C,
  type Pt,
  type TO
} from './kit'

const INK = '#1C1917'
const CINNABAR = '#B4232A'
const GOLD = '#C9A55A'
/** 旧纸（泛黄） */
const AGED: [string, string] = ['#F2E8CF', '#DCCAA3']
/** 宣纸 */
const RICE: [string, string] = ['#F8F3E6', '#ECE2CC']

/** 年份显示：负数是公元前 */
const yearStr = (y: number): string => (y < 0 ? `前${-y}` : String(y))

const STEMS = '甲乙丙丁戊己庚辛壬癸'
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥'
const ZODIAC = '鼠牛虎兔龙蛇马羊猴鸡狗猪'

/** 干支纪年 + 生肖（公元前传负数；历史纪年没有公元 0 年，公元前 1 年是庚申） */
function ganzhi(y: number): { gz: string; zodiac: string } {
  const astro = y < 0 ? y + 1 : y
  const i = (((astro - 4) % 60) + 60) % 60
  return { gz: STEMS[i % 10] + BRANCHES[i % 12], zodiac: ZODIAC[i % 12] }
}

const CN_DIGIT = '〇一二三四五六七八九'

/** 1..99 → 一 … 九十九（月、日、序号用） */
function cnCount(n: number): string {
  const v = Math.max(0, Math.min(99, Math.round(n)))
  if (v < 10) return CN_DIGIT[v]
  const t = Math.floor(v / 10)
  const o = v % 10
  return `${t === 1 ? '' : CN_DIGIT[t]}十${o ? CN_DIGIT[o] : ''}`
}

const PUNCT = '，。、；：！？,.;:!?'
/** 古文去掉标点和空白（竹简 / 碑帖这类本来就没有标点的载体用） */
const bare = (s: string): string => s.replace(/[\s，。、；：！？,.;:!?“”‘’"'（）()]/g, '')

/**
 * 竖排一列：x 是列中线，y 是第一个字的中线。标点挤在右上角、只占半格。
 * k 给了就从上往下逐字出现（每个字带一点墨晕）。返回这一列的高度。
 */
function vcol(c: C, s: string, x: number, y: number, size: number, o: Omit<TO, 'size'> & { step?: number; k?: number } = {}): number {
  const list = Array.from(s.replace(/\s+/g, ''))
  const step = o.step ?? size * 1.12
  const n = list.length
  let row = 0
  list.forEach((ch, i) => {
    const kk = o.k === undefined ? 1 : clamp(o.k * (n + 1) - i)
    const isP = PUNCT.includes(ch)
    if (kk > 0) {
      if (isP) text(c, ch === '，' || ch === ',' ? '、' : ch, x + size * 0.36, y + (row - 0.35) * step, { ...o, size: size * 0.7, a: (o.a ?? 1) * kk })
      else text(c, ch, x, y + row * step, { ...o, size, a: (o.a ?? 1) * kk, shadow: kk < 1 ? rgba(INK, 0.35) : o.shadow, blur: kk < 1 ? (1 - kk) * size * 0.3 : o.blur })
    }
    row += isP ? 0.45 : 1
  })
  return row * step
}

/** 竖排列高（不画） */
const vlen = (s: string): number => Array.from(s.replace(/\s+/g, '')).reduce((sum, ch) => sum + (PUNCT.includes(ch) ? 0.45 : 1), 0)

type SealO = { color?: string; style?: 'bai' | 'zhu'; seed?: number; paper?: string; a?: number; rot?: number }

/**
 * 一方印：白文（红底留白字）/ 朱文（红框红字）。印文从右列起、自上而下排，字按格子拉伸填满；
 * 边线带一点抖动，再撒纸色的斑驳点（印泥不匀）。cx, cy 是中心，size 是边长。
 */
function seal(c: C, s: string, cx: number, cy: number, size: number, o: SealO = {}): void {
  const col = o.color ?? CINNABAR
  const bai = (o.style ?? 'bai') === 'bai'
  const chars = Array.from(s.replace(/\s+/g, '')).slice(0, 9)
  const n = Math.max(1, chars.length)
  const cols = n <= 2 ? 1 : n <= 6 ? 2 : 3
  const perCol = Math.ceil(n / cols)
  const R = rng(o.seed ?? 7)
  const half = size / 2
  const paperCol = o.paper ?? '#F6EEDF'
  c.save()
  c.translate(cx, cy)
  if (o.rot) c.rotate(o.rot)
  if (o.a !== undefined) c.globalAlpha *= clamp(o.a)
  const corners: Pt[] = [
    [-half, -half],
    [half, -half],
    [half, half],
    [-half, half]
  ]
  const pts: Pt[] = []
  for (let si = 0; si < 4; si++) {
    const [ax, ay] = corners[si]
    const [bx, by] = corners[(si + 1) % 4]
    for (let j = 0; j < 6; j++) {
      const t = j / 6
      pts.push([lerp(ax, bx, t) + (R() - 0.5) * size * 0.018, lerp(ay, by, t) + (R() - 0.5) * size * 0.018])
    }
  }
  c.beginPath()
  pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.closePath()
  if (bai) {
    c.fillStyle = lin(c, -half, -half, half, half, [shade(col, 0.1), col, shade(col, -0.12)])
    c.fill()
  } else {
    c.strokeStyle = col
    c.lineWidth = size * 0.055
    c.lineJoin = 'round'
    c.stroke()
  }
  const inner = size * (bai ? 0.84 : 0.76)
  const cellW = inner / cols
  for (let j = 0; j < cols; j++) {
    const list = chars.slice(j * perCol, (j + 1) * perCol)
    if (!list.length) continue
    const cellH = inner / list.length
    const fs = Math.min(cellW, cellH)
    list.forEach((ch, r) => {
      c.save()
      c.translate(inner / 2 - cellW * (j + 0.5), -inner / 2 + cellH * (r + 0.5))
      c.scale((cellW * 0.95) / fs, (cellH * 0.95) / fs)
      text(c, ch, 0, fs * 0.04, { size: fs, weight: bai ? 900 : 700, fam: 'serif', color: bai ? paperCol : col })
      c.restore()
    })
  }
  // 印泥不匀：纸色斑驳点（白文的红底上、朱文只在纸上才撒）
  if (bai || o.paper) {
    const nn = Math.round(26 + size * 0.15)
    for (let i = 0; i < nn; i++) {
      const px = (R() - 0.5) * size * 0.96
      const py = (R() - 0.5) * size * 0.96
      dot(c, px, py, size * (0.004 + R() * 0.011), rgba(paperCol, 0.45 + R() * 0.5))
    }
    if (bai) {
      for (let i = 0; i < 2; i++) {
        const cc = corners[Math.floor(R() * 4)]
        dot(c, cc[0] * 0.97, cc[1] * 0.97, size * (0.03 + R() * 0.03), paperCol)
      }
    }
  }
  c.restore()
}

/** 雷纹一格（方折回旋）：以 (0,0) 为中心、半边长 a 的方螺旋点列 */
function leiUnit(a: number, flip: boolean): Pt[] {
  const d = a / 2
  const dirs: Pt[] = [
    [1, 0],
    [0, -1],
    [-1, 0],
    [0, 1]
  ]
  const lens = [1, 1, 2, 2, 3, 3, 4, 4]
  let x = 0
  let y = 0
  const pts: Pt[] = [[0, 0]]
  lens.forEach((l, i) => {
    const [dx, dy] = dirs[i % 4]
    x += dx * l * d
    y += dy * l * d
    pts.push([flip ? -x : x, y])
  })
  return pts
}

/** 雷纹带：上下两道边线 + 一排方折回旋纹，k 从中间往两边画出来 */
function leiBand(c: C, x: number, y: number, w: number, h: number, color: string, lw: number, k = 1): void {
  if (k <= 0) return
  const cx = x + w / 2
  const half = (w / 2) * k
  line(c, cx - half, y, cx + half, y, color, lw)
  line(c, cx - half, y + h, cx + half, y + h, color, lw)
  const a = h * 0.36
  const step = a * 2.5
  const n = Math.floor(w / step)
  const x0 = cx - ((n - 1) * step) / 2
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineJoin = 'miter'
  c.lineCap = 'square'
  for (let i = 0; i < n; i++) {
    const ux = x0 + i * step
    if (Math.abs(ux - cx) > half - a) continue
    const pts = leiUnit(a, i % 2 === 1)
    c.beginPath()
    pts.forEach(([px, py], j) => (j ? c.lineTo(ux + px, y + h / 2 + py) : c.moveTo(ux + px, y + h / 2 + py)))
    c.stroke()
  }
  c.lineCap = 'butt'
}

/**
 * 毛笔横扫的一笔：实笔（起笔圆钝、收笔参差）+ 往后拖的一根根毛笔丝（飞白）。
 * (x0, y0) → (x1, y1)，h 是笔宽，k 是画出来的进度。
 */
function brush(c: C, x0: number, y0: number, x1: number, y1: number, h: number, k: number, color: string, seed = 3): void {
  if (k <= 0) return
  const R = rng(seed)
  const L = Math.hypot(x1 - x0, y1 - y0)
  const len = L * clamp(k)
  const core = Math.min(len, L * 0.8)
  c.save()
  c.translate(x0, y0)
  c.rotate(Math.atan2(y1 - y0, x1 - x0))
  c.fillStyle = color
  const N = 24
  const th = (f: number): number => h * 0.5 * (0.9 + 0.1 * Math.sin(f * Math.PI)) * (1 - 0.22 * f)
  c.beginPath()
  for (let i = 0; i <= N; i++) {
    const f = i / N
    const px = core * f
    const py = -th(f) + Math.sin(f * 6 + seed) * h * 0.035
    if (i) c.lineTo(px, py)
    else c.moveTo(px, py)
  }
  // 收笔参差
  for (let i = 1; i < 8; i++) {
    const f = i / 8
    c.lineTo(core - R() * h * 0.7 * Math.sin(f * Math.PI), lerp(-th(1), th(1), f))
  }
  for (let i = N; i >= 0; i--) {
    const f = i / N
    c.lineTo(core * f, th(f) + Math.sin(f * 5 + seed * 2) * h * 0.035)
  }
  c.closePath()
  c.fill()
  c.beginPath()
  c.ellipse(h * 0.08, 0, h * 0.34, h * 0.5, 0, 0, TAU)
  c.fill()
  // 飞白
  const nb = 28
  c.lineCap = 'round'
  for (let i = 0; i < nb; i++) {
    const f = i / (nb - 1)
    const off = (f - 0.5) * h * 0.8
    const reach = L * (0.84 + R() * 0.16) - Math.abs(f - 0.5) * L * 0.18 * R()
    const xe = Math.min(len, reach)
    const xs = core * (0.45 + R() * 0.2)
    if (xe <= xs) continue
    c.strokeStyle = rgba(color, 0.5 + R() * 0.5)
    c.lineWidth = (h / nb) * (1.1 + R() * 1.2)
    c.beginPath()
    c.moveTo(xs, off)
    c.quadraticCurveTo((xs + xe) / 2, off + (R() - 0.5) * h * 0.12, xe, off * (0.88 + R() * 0.18))
    c.stroke()
  }
  c.lineCap = 'butt'
  c.restore()
}

/**
 * 历史地图上的进军箭头：沿点列由细（w0）变粗（w1）、起笔燕尾、头部三角，k 是画出来的进度。返回箭头尖。
 */
function fatArrow(c: C, pts: Pt[], k: number, w0: number, w1: number, color: string): Pt {
  if (k <= 0 || pts.length < 2) return pts[0]
  const total = pathLength(pts)
  const headL = w1 * 2.1
  const kb = clamp((total * clamp(k) - headL) / total)
  const body = partial(pts, kb)
  const tipPart = partial(pts, k)
  const tip = tipPart[tipPart.length - 1]
  const left: Pt[] = []
  const right: Pt[] = []
  let run = 0
  for (let i = 0; i < body.length; i++) {
    const p = body[i]
    const o = body[Math.max(0, i - 1)]
    const q = body[Math.min(body.length - 1, i + 1)]
    if (i > 0) run += Math.hypot(p[0] - o[0], p[1] - o[1])
    const ang = Math.atan2(q[1] - o[1], q[0] - o[0])
    const hw = lerp(w0, w1, run / total) / 2
    left.push([p[0] + Math.cos(ang - Math.PI / 2) * hw, p[1] + Math.sin(ang - Math.PI / 2) * hw])
    right.push([p[0] + Math.cos(ang + Math.PI / 2) * hw, p[1] + Math.sin(ang + Math.PI / 2) * hw])
  }
  const end = body[body.length - 1]
  const ha = Math.atan2(tip[1] - end[1], tip[0] - end[0])
  const hw = lerp(w0, w1, kb) * 1.05
  const s0 = body[0]
  const s1 = pts[1]
  const sa = Math.atan2(s1[1] - s0[1], s1[0] - s0[0])
  c.beginPath()
  left.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
  c.lineTo(end[0] + Math.cos(ha - Math.PI / 2) * hw, end[1] + Math.sin(ha - Math.PI / 2) * hw)
  c.lineTo(tip[0], tip[1])
  c.lineTo(end[0] + Math.cos(ha + Math.PI / 2) * hw, end[1] + Math.sin(ha + Math.PI / 2) * hw)
  for (let i = right.length - 1; i >= 0; i--) c.lineTo(right[i][0], right[i][1])
  c.lineTo(s0[0] + Math.cos(sa) * w0 * 0.7, s0[1] + Math.sin(sa) * w0 * 0.7)
  c.closePath()
  c.fillStyle = color
  c.fill()
  return tip
}

/** 三层火舌（外红、中橙、内黄）随时间摇曳；(x, y) 是火的底部中点，s 是火高 */
function fire(c: C, x: number, y: number, s: number, t: number, seed = 1, a = 1): void {
  if (s <= 0) return
  const layers: Array<[string, number]> = [
    ['#D9361C', 1],
    ['#F7931E', 0.7],
    ['#FFE58A', 0.4]
  ]
  layers.forEach(([col, k], li) => {
    const sw = Math.sin(t * 9 + seed + li * 1.7) * s * 0.09
    const hh = s * k * (0.9 + Math.sin(t * 13 + seed * 3 + li) * 0.1)
    const ww = s * 0.36 * (0.55 + 0.45 * k)
    c.beginPath()
    c.moveTo(x - ww, y)
    c.bezierCurveTo(x - ww * 1.05, y - hh * 0.45, x - ww * 0.35 + sw, y - hh * 0.72, x + sw * 1.5, y - hh)
    c.bezierCurveTo(x + ww * 0.45 + sw, y - hh * 0.62, x + ww * 1.05, y - hh * 0.42, x + ww, y)
    c.quadraticCurveTo(x, y + ww * 0.35, x - ww, y)
    c.closePath()
    c.fillStyle = rgba(col, a)
    c.fill()
  })
}

/** 圆角矩形裁切（调用方自己 save / restore） */
function rrClip(c: C, x: number, y: number, w: number, h: number, r: number): void {
  rr(c, x, y, w, h, r)
  c.clip()
}

/** 卡片四周此起彼伏的小星光 */
function twinkle(c: C, cx: number, cy: number, W: number, H: number, t: number, color: string): void {
  for (let i = 0; i < 8; i++) {
    const a = hash(i, 3) * TAU
    const px = cx + Math.cos(a) * W * (0.55 + hash(i, 4) * 0.2)
    const py = cy + Math.sin(a) * H * (0.5 + hash(i, 5) * 0.15)
    const f = fract(t * (0.5 + hash(i, 6) * 0.6) + hash(i, 7))
    sparkle(c, px, py, W * 0.035 * bell(f), color, bell(f), f)
  }
}

/** 没选图时的画心：绢本水墨山水（远山淡、近坡浓、山脚化进雾里，松点、皴笔、江上一叶扁舟） */
function inkLandscape(c: C, x: number, y: number, w: number, h: number, t: number): void {
  c.save()
  c.beginPath()
  c.rect(x, y, w, h)
  c.clip()
  c.fillStyle = lin(c, 0, y, 0, y + h, ['#EFE6CC', '#E4D7B6'])
  c.fillRect(x, y, w, h)
  const R = rng(1350)
  const hills = [
    { base: 0.4, amp: 0.22, col: '96,110,116', a: 0.32, seed: 1.3, cut: 2 },
    { base: 0.6, amp: 0.3, col: '62,68,66', a: 0.55, seed: 4.1, cut: 0.82 },
    { base: 0.86, amp: 0.2, col: '34,36,34', a: 0.78, seed: 7.7, cut: 0.58 }
  ]
  for (const hl of hills) {
    const ytop = y + h * (hl.base - hl.amp)
    c.beginPath()
    c.moveTo(x, y + h)
    for (let i = 0; i <= 48; i++) {
      const v = i / 48
      const fall = clamp((hl.cut - v) / 0.22)
      const peak = (Math.pow(Math.sin(v * Math.PI * 1.35 + hl.seed), 2) * 0.72 + Math.sin(v * 9 + hl.seed * 3) * 0.12 + 0.16) * fall
      c.lineTo(x + w * v, y + h * hl.base - h * hl.amp * peak + (1 - fall) * h * 0.08)
    }
    c.lineTo(x + w, y + h)
    c.closePath()
    c.fillStyle = lin(c, 0, ytop, 0, y + h * (hl.base + 0.14), [`rgba(${hl.col},${hl.a})`, `rgba(${hl.col},${hl.a * 0.4})`, `rgba(${hl.col},0)`])
    c.fill()
  }
  for (let i = 0; i < 26; i++) {
    const px = x + R() * w * 0.6
    const py = y + h * (0.5 + R() * 0.3)
    line(c, px, py, px + w * 0.035, py + h * 0.018, 'rgba(30,30,28,0.22)', Math.max(1, w * 0.006))
  }
  // 松点：几簇小墨点当远树
  for (let k = 0; k < 5; k++) {
    const tx = x + w * (0.1 + k * 0.09 + R() * 0.04)
    const ty = y + h * (0.5 + R() * 0.08)
    for (let i = 0; i < 9; i++) dot(c, tx + (R() - 0.5) * w * 0.05, ty + (R() - 0.5) * h * 0.02, w * (0.004 + R() * 0.006), 'rgba(24,30,24,0.55)')
  }
  const by = y + h * 0.82 + Math.sin(t * 1.2) * h * 0.003
  const bx = x + w * 0.7 + Math.sin(t * 0.5) * w * 0.01
  c.fillStyle = 'rgba(30,26,22,0.82)'
  c.beginPath()
  c.moveTo(bx - w * 0.07, by)
  c.quadraticCurveTo(bx, by + h * 0.014, bx + w * 0.07, by)
  c.lineTo(bx + w * 0.05, by + h * 0.007)
  c.lineTo(bx - w * 0.05, by + h * 0.007)
  c.closePath()
  c.fill()
  line(c, bx + w * 0.012, by, bx + w * 0.012, by - h * 0.028, 'rgba(30,26,22,0.82)', Math.max(1, w * 0.006))
  for (let i = 0; i < 4; i++) line(c, x + w * (0.55 + i * 0.08), by + h * (0.03 + i * 0.01), x + w * (0.66 + i * 0.08), by + h * (0.03 + i * 0.01), 'rgba(60,60,60,0.18)', Math.max(1, w * 0.004))
  c.restore()
}

/** 兵力 / 倍数这类数：整数不带小数，非整数保留一位 */
const fmtCount = (v: number, dec = 1): string => fmtNum(v, { dec, trim: true })

const HISTORY_A: MotionAssetDef[] = [
  motion({
    id: 'hi-dynasty',
    name: '朝代时间轴',
    cat: 'history',
    sec: 7,
    build: 3.6,
    note: '按真实年代比例排开的朝代色带：先从左到右铺开两千多年，再镜头一推聚焦到指定朝代（色带放大、年份刻度自动换档），上方弹出朝代卡：起止年、历时多少年、一句话标签。讲朝代背景 / 历史科普开篇定位用',
    params: [
      P.text('rows', '朝代（名:起/止；公元前写负数）', '秦:-221/-207；汉:-202/220；三国:220/280；晋:266/420；南北朝:420/589；隋:581/618；唐:618/907；五代:907/960；宋:960/1279；元:1271/1368；明:1368/1644；清:1636/1912'),
      P.text('focus', '聚焦朝代（留空不聚焦）', '唐'),
      P.text('text', '朝代标签', '贞观之治 · 开元盛世'),
      P.accent('#C9A55A')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const rows = parseRows(m.s('rows'))
        .filter((r) => r.vs.length >= 2 && r.vs[1] > r.vs[0])
        .slice(0, 16)
      if (!rows.length) return
      const lo = Math.min(...rows.map((r) => r.vs[0]))
      const hi = Math.max(...rows.map((r) => r.vs[1]))
      const want = m.s('focus').trim()
      const fi = want ? rows.findIndex((r) => r.label === want) : -1
      const f = fi >= 0 ? rows[fi] : null
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      const x0 = z.L + u * 3
      const x1 = z.R - u * 3
      const by = m.P ? z.low - u * 2 : m.h * 0.72
      const bh = u * 2.8
      const py = by - u * 13
      const ph = u * 23.5
      m.alpha(ka)
      glass(c, z.L, py, z.R - z.L, ph, u * 1.6, { a: 0.82 })
      const kr = m.k(0.25, 1.4, E.io2)
      const kz = f ? m.k(1.9, 1.2, E.io3) : 0
      let v0 = lo
      let v1 = hi
      if (f) {
        const span = f.vs[1] - f.vs[0]
        const pad = Math.max(span * 0.8, (hi - lo) * 0.04)
        v0 = lerp(lo, f.vs[0] - pad, kz)
        v1 = lerp(hi, f.vs[1] + pad, kz)
      }
      const X = (yr: number): number => x0 + ((yr - v0) / (v1 - v0)) * (x1 - x0)
      const sweep = x0 + (x1 - x0) * kr
      clipRect(c, x0 - u * 0.5, py, sweep - x0 + u, ph)
      // 刻度：间距够宽的档位才显示，推近时细档位渐渐浮出来
      const ppy = (x1 - x0) / (v1 - v0)
      const seen = new Set<number>()
      for (const st of [500, 100, 50, 10]) {
        const a = clamp((st * ppy - u * 8) / (u * 5))
        if (a <= 0) break
        for (let yv = Math.ceil(v0 / st) * st; yv <= v1; yv += st) {
          if (seen.has(yv)) continue
          seen.add(yv)
          const tx = X(yv)
          if (tx < x0 - 1 || tx > x1 + 1) continue
          line(c, tx, by + bh + u * 0.7, tx, by + bh + u * 1.7, rgba('#FFFFFF', 0.5 * a), Math.max(1, u * 0.18))
          text(c, yv === 0 ? '公元' : yearStr(yv), tx, by + bh + u * 3.7, { size: u * 2, weight: 600, fam: 'num', color: 'rgba(255,255,255,0.72)', a })
        }
      }
      rows.forEach((r, i) => {
        const a = Math.max(X(r.vs[0]), x0 - u)
        const b = Math.min(X(r.vs[1]), x1 + u)
        if (b <= a) return
        const isF = i === fi
        const hh = isF ? bh * (1 + 0.55 * kz) : bh
        const yy = by + (bh - hh) / 2
        const base = isF ? acc : i % 2 ? '#7D6B55' : '#A8957A'
        if (isF && kz > 0) {
          c.shadowColor = rgba(acc, 0.85 * kz)
          c.shadowBlur = u * 2.5 * kz
        }
        fillRR(c, a, yy, b - a, hh, Math.min(u * 0.4, (b - a) / 2), lin(c, 0, yy, 0, yy + hh, [shade(base, 0.2), shade(base, -0.14)]))
        c.shadowBlur = 0
        c.shadowColor = 'rgba(0,0,0,0)'
        line(c, a, yy, a, yy + hh, 'rgba(0,0,0,0.4)', Math.max(1, u * 0.12))
      })
      rows.forEach((r, i) => {
        const a = Math.max(X(r.vs[0]), x0)
        const b = Math.min(X(r.vs[1]), x1)
        const cx = (a + b) / 2
        if (b < a || cx < x0 - u || cx > x1 + u) return
        const isF = i === fi
        const ly = by - (i % 2 ? u * 7.6 : u * 3.6)
        const la = clamp((sweep - cx) / (u * 4))
        const dim = isF ? 1 : 1 - kz * 0.45
        line(c, cx, ly + u * 1.6, cx, by - u * 0.3, rgba('#FFFFFF', 0.3 * la * dim), Math.max(1, u * 0.12))
        text(c, r.label, cx, ly, { size: isF ? lerp(u * 2.6, u * 3.3, kz) : u * 2.6, weight: isF ? 900 : 700, fam: 'kai', color: isF ? acc : '#F5EEDC', a: la * dim, shadow: HALO, blur: u * 0.6 })
      })
      c.restore()
      if (f) {
        const kc = m.k(2.95, 0.55, E.outBack)
        if (kc > 0) {
          const fx = clamp((X(f.vs[0]) + X(f.vs[1])) / 2, x0, x1)
          const cw = Math.min(z.W * 0.8, u * 48)
          const ch = u * 17
          const cx = clamp(fx, z.L + cw / 2, z.R - cw / 2)
          const bot = py - u * 2.6
          c.save()
          c.translate(fx, bot)
          c.scale(clamp(kc, 0, 1.1), clamp(kc, 0, 1.1))
          c.translate(-fx, -bot)
          m.alpha(ka * clamp(kc * 1.4))
          glass(c, cx - cw / 2, bot - ch, cw, ch, u * 1.4, { a: 0.9 })
          c.fillStyle = 'rgba(21,24,33,0.92)'
          c.beginPath()
          c.moveTo(fx - u * 1.6, bot - 1)
          c.lineTo(fx, bot + u * 1.8)
          c.lineTo(fx + u * 1.6, bot - 1)
          c.closePath()
          c.fill()
          fillRR(c, cx - cw / 2, bot - ch, cw, u * 0.5, [u * 1.4, u * 1.4, 0, 0], acc)
          const lx = cx - cw / 2 + u * 3
          const nw = text(c, f.label, lx, bot - ch * 0.56, { size: u * 7, weight: 900, fam: 'kai', color: acc, align: 'left', maxW: cw * 0.42 })
          const rx = lx + nw + u * 3
          text(c, `${yearStr(f.vs[0])} — ${yearStr(f.vs[1])}`, rx, bot - ch * 0.7, { size: u * 3, weight: 700, fam: 'num', color: '#FFFFFF', align: 'left', maxW: cx + cw / 2 - rx - u * 2 })
          pill(c, `历时 ${Math.round(f.vs[1] - f.vs[0])} 年`, rx, bot - ch * 0.44, { size: u * 2.1, bg: rgba(acc, 0.22), color: acc, weight: 800, stroke: rgba(acc, 0.6) })
          text(c, m.s('text'), lx, bot - ch * 0.17, { size: u * 2.5, weight: 600, color: 'rgba(255,255,255,0.82)', align: 'left', maxW: cw - u * 6 })
          c.restore()
        }
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-edict',
    name: '圣旨展开',
    cat: 'history',
    sec: 7,
    build: 2.8,
    note: '明黄织锦圣旨：两根卷轴从中间往两边拉开，云纹锦边、团花暗纹，竖排从右往左「奉天承运 皇帝诏曰」、正文、落款年月，最后一方「制诰之宝」朱印压在年月上，一道金光扫过。古装剧情解说 / 宣布结论 / 搞笑「朕宣布」都能用（空格分列）',
    params: [P.text('head', '起首（空格分列）', '奉天承运 皇帝诏曰'), P.text('text', '正文（空格分列）', '朕惟治天下 以安民为本 尔等恪尽职守 勤勉有加 特予嘉奖 以示恩荣 钦此'), P.text('date', '落款', '康熙二十年五月'), P.text('seal', '印文', '制诰之宝'), P.accent('#B4232A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const W = m.P ? z.W : Math.min(m.w * 0.8, u * 150)
      const H = m.P ? u * 54 : Math.min(m.h * 0.58, u * 58)
      const cx = z.cx
      const y = m.P ? m.h * 0.4 - H / 2 : (m.h - H) / 2
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      const ko = m.k(0.45, 1.35, E.io3)
      const rw = u * 2.8
      const half = (W / 2 - rw) * ko
      m.alpha(ka)
      c.save()
      c.translate(cx, y + H / 2)
      c.scale(lerp(0.92, 1, ka), lerp(0.92, 1, ka))
      c.translate(-cx, -(y + H / 2))
      const bandH = H * 0.1
      if (half > 1) {
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = u * 3
        c.shadowOffsetY = u * 0.8
        c.fillStyle = '#E5B54E'
        c.fillRect(cx - half, y, half * 2, H)
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        clipRect(c, cx - half, y, half * 2, H)
        const x0 = cx - W / 2 + rw
        const fw = W - rw * 2
        c.fillStyle = lin(c, 0, y, 0, y + H, ['#F4D57E', '#EFC862', '#E6B44A'])
        c.fillRect(x0, y, fw, H)
        // 团花暗纹
        const g = H * 0.16
        for (let gx = x0 + g * 0.5; gx < x0 + fw; gx += g) {
          for (let gy = y + bandH + g * 0.5; gy < y + H - bandH; gy += g) {
            const off = (Math.round((gx - x0) / g) % 2) * g * 0.5
            c.strokeStyle = 'rgba(160,110,20,0.12)'
            c.lineWidth = Math.max(1, u * 0.15)
            circle(c, gx, gy + off, g * 0.18)
            c.stroke()
            dot(c, gx, gy + off, g * 0.05, 'rgba(160,110,20,0.12)')
          }
        }
        // 云纹锦边
        for (const by0 of [y, y + H - bandH]) {
          c.fillStyle = lin(c, 0, by0, 0, by0 + bandH, ['#C98F2A', '#E2AE48', '#C3862A'])
          c.fillRect(x0, by0, fw, bandH)
          c.strokeStyle = 'rgba(110,60,10,0.55)'
          c.lineWidth = Math.max(1, u * 0.22)
          const cy0 = by0 + bandH / 2
          const step = bandH * 1.6
          c.beginPath()
          for (let px = x0; px <= x0 + fw; px += u * 0.8) c.lineTo(px, cy0 + Math.sin(((px - x0) / step) * TAU) * bandH * 0.18)
          c.stroke()
          for (let px = x0 + step * 0.25; px < x0 + fw; px += step) {
            circle(c, px, cy0 - bandH * 0.08, bandH * 0.16)
            c.stroke()
            circle(c, px + step * 0.5, cy0 + bandH * 0.08, bandH * 0.16)
            c.stroke()
          }
          line(c, x0, by0 + (by0 === y ? bandH : 0), x0 + fw, by0 + (by0 === y ? bandH : 0), 'rgba(120,70,10,0.5)', Math.max(1, u * 0.2))
        }
        // 竖排正文
        const innerTop = y + bandH + u * 2.2
        const innerH = H - bandH * 2 - u * 4.4
        const segs = (s: string): string[] => s.split(/[\s/／|]+/).map((x) => x.trim()).filter(Boolean)
        const head = segs(m.s('head'))
        const body: string[] = []
        const capGuess = 7
        for (const sgm of segs(m.s('text'))) {
          const ch = Array.from(sgm)
          for (let i = 0; i < ch.length; i += capGuess) body.push(ch.slice(i, i + capGuess).join(''))
        }
        const date = m.s('date')
        const cols = [...head, ...body]
        const longest = Math.max(4, ...cols.map((s) => vlen(s)))
        let fs = innerH / (longest * 1.12)
        const nCols = cols.length + (date ? 1.4 : 0)
        let pitch = fs * 1.6
        if (nCols * pitch > fw - u * 8) {
          pitch = (fw - u * 8) / nCols
          fs = Math.min(fs, pitch / 1.35)
        }
        const totalW = nCols * pitch
        let colX = cx + totalW / 2 - pitch / 2
        cols.forEach((s, i) => {
          const isHead = i < head.length
          vcol(c, s, colX, innerTop + fs * 0.55, isHead ? fs * 1.05 : fs, { weight: isHead ? 900 : 700, fam: 'kai', color: '#2A1A0C' })
          colX -= pitch * (isHead && i === head.length - 1 ? 1.25 : 1)
        })
        if (date) {
          colX -= pitch * 0.2
          const dfs = Math.min(fs * 0.82, innerH / (vlen(date) * 1.12 + 0.6))
          vcol(c, date, colX, innerTop + innerH * 0.18, dfs, { weight: 700, fam: 'kai', color: '#2A1A0C' })
          const ks = m.k(2.0, 0.24, E.in2)
          if (ks > 0) {
            const ss = Math.min(innerH * 0.4, pitch * 2.4)
            const [sx, sy] = shakeAt(m.T, 2.24, u * 0.5, 0.3)
            seal(c, m.s('seal'), colX + sx, innerTop + innerH * 0.6 + sy, ss * lerp(1.5, 1, ks), { color: acc, style: 'bai', seed: 31, a: ks * 0.92, rot: -0.03 })
          }
        }
        sheen(c, cx - half, y, half * 2, H, m.k(2.35, 1.1, E.io2), 0, 'rgba(255,248,220,0.45)', 0.16)
        c.restore()
      }
      // 卷轴（两根）
      const roller = (rx: number): void => {
        const top = y - u * 2
        const hh = H + u * 4
        fillRR(c, rx - rw / 2, top, rw, hh, rw * 0.3, lin(c, rx - rw / 2, 0, rx + rw / 2, 0, ['#3B2412', '#7A4E26', '#A0703C', '#4A2C14']))
        for (const ky of [top - u * 1.7, top + hh]) fillRR(c, rx - rw * 0.66, ky, rw * 1.32, u * 1.7, u * 0.5, lin(c, rx - rw * 0.66, 0, rx + rw * 0.66, 0, ['#8C6A1F', '#F3D98B', '#B8902F']))
      }
      roller(cx - half - rw / 2)
      roller(cx + half + rw / 2)
      c.restore()
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-bamboo',
    name: '竹简展开',
    cat: 'history',
    sec: 7,
    build: 3.4,
    note: '一卷竹简从右往左摊开：两道麻绳编联，简片一根根落位，卷着的简束越摊越细；每根简从上往下一列字，首简是朱色篇名。先秦文献 / 古籍原文 / 诸子名句出场用（原文里的标点会自动去掉——竹简本来就没有标点）',
    params: [P.text('title', '篇名（首简）', '论语·学而'), P.text('text', '原文', '学而时习之，不亦说乎？有朋自远方来，不亦乐乎？人不知而不愠，不亦君子乎？'), P.num('per', '每简字数', 8, 4, 16, 1), P.accent('#9A2A1C')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#9A2A1C')
      const raw = Array.from(bare(m.s('text')))
      const per = Math.round(clamp(m.n('per', 8), 4, 16))
      const slips: Array<{ s: string; title: boolean }> = [{ s: m.s('title'), title: true }]
      for (let i = 0; i < raw.length && slips.length < 15; i += per) slips.push({ s: raw.slice(i, i + per).join(''), title: false })
      while (slips.length < 7) slips.push({ s: '', title: false })
      const n = slips.length
      const availW = m.P ? z.W : m.w * 0.62
      const availH = m.P ? m.h * 0.36 : m.h * 0.66
      let pitch = availW / n
      let fs = pitch * 0.53
      let sh = per * fs * 1.12 + fs * 2.4
      if (sh > availH) {
        fs = availH / (per * 1.12 + 2.4)
        sh = availH
        pitch = Math.min(pitch, fs / 0.53)
      }
      const sw = pitch * 0.88
      const totalW = pitch * n
      const right = z.cx + totalW / 2
      const top = m.P ? z.title - u * 4 : (m.h - sh) / 2
      const ka = m.k(0, 0.35, E.out3)
      if (ka <= 0) return
      m.alpha(ka)
      const q = m.k(0.35, 0.2 * n, E.io2) * n
      const cords = [top + sh * 0.17, top + sh * 0.83]
      const slip = (i: number, cxs: number, wk: number): void => {
        const base = shade('#D6BB78', (hash(i, 3) - 0.5) * 0.14)
        const x = cxs + sw / 2 - sw * wk
        const w = sw * wk
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u * 1.2
        c.shadowOffsetY = u * 0.4
        fillRR(c, x, top, w, sh, u * 0.35, lin(c, x, 0, x + w, 0, [shade(base, -0.22), shade(base, 0.12), base, shade(base, -0.28)]))
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        for (let j = 0; j < 2; j++) {
          const fx = x + w * (0.25 + hash(i, 10 + j) * 0.5)
          line(c, fx, top + sh * 0.04, fx, top + sh * 0.96, 'rgba(110,80,30,0.16)', Math.max(1, u * 0.1))
        }
      }
      for (let i = 0; i < n; i++) {
        const kk = clamp(q - i)
        if (kk <= 0) break
        const xi = right - pitch * (i + 0.5)
        slip(i, xi, E.out2(kk))
        const ta = clamp((q - i - 0.75) * 2.2)
        const s = slips[i]
        if (ta > 0 && s.s) {
          if (s.title) vcol(c, s.s, xi, top + fs * 1.4, fs * 0.82, { weight: 800, fam: 'kai', color: acc, a: ta })
          else vcol(c, s.s, xi, top + fs * 1.4, fs, { weight: 800, fam: 'kai', color: '#2B1D10', a: ta })
        }
      }
      // 编绳
      const left = right - pitch * q
      for (const cy of cords) {
        line(c, left, cy, right, cy, '#5A3B1C', u * 0.55)
        c.strokeStyle = 'rgba(30,18,8,0.55)'
        c.lineWidth = Math.max(1, u * 0.14)
        for (let px = right - u * 0.6; px > left; px -= u * 1.1) {
          c.beginPath()
          c.moveTo(px, cy - u * 0.28)
          c.lineTo(px - u * 0.5, cy + u * 0.28)
          c.stroke()
        }
        for (let i = 0; i < Math.floor(q); i++) dot(c, right - pitch * (i + 1) + (pitch - sw) / 2, cy, u * 0.45, '#4A2F16')
      }
      // 还卷着的简束
      const rem = n - q
      const rwid = pitch * (0.9 + 0.18 * rem) * clamp(rem)
      if (rwid > 1) {
        const rx = left - rwid / 2
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = u * 1.5
        fillRR(c, rx - rwid / 2, top - u * 0.6, rwid, sh + u * 1.2, Math.min(rwid * 0.45, u * 2), lin(c, rx - rwid / 2, 0, rx + rwid / 2, 0, ['#7A5E30', '#C8AA68', '#E6D094', '#B59551', '#6E5228']))
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        const nl = Math.ceil(rem) + 3
        for (let j = 1; j < nl; j++) {
          const lx = rx - Math.cos((j / nl) * Math.PI) * rwid * 0.48
          line(c, lx, top, lx, top + sh, 'rgba(70,48,18,0.35)', Math.max(1, u * 0.12))
        }
        for (const cy of cords) fillRR(c, rx - rwid / 2, cy - u * 0.35, rwid, u * 0.7, u * 0.3, '#5A3B1C')
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-seal',
    name: '篆刻钤印',
    cat: 'history',
    sec: 5.5,
    build: 2.4,
    note: '一块青玉印石从上方压下、抬起，宣纸上留下一方朱印（白文红底留白字 / 朱文红框红字可选，边线带残破、印泥斑驳），旁边写出印名、出处。讲印章 / 书画鉴藏 / 「盖章认证」式的结论都能用；印文 1–9 个字自动排格',
    params: [P.text('text', '印文', '石渠宝笈'), P.pick('style', '样式', 'zhu', [['zhu', '朱文（红字）'], ['bai', '白文（留白字）']]), P.text('name', '印名', '石渠宝笈'), P.text('desc', '说明', '清 · 乾隆内府鉴藏印'), P.accent('#B4232A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const style = m.s('style') === 'bai' ? 'bai' : 'zhu'
      const s = m.P ? u * 32 : u * 30
      const cw = m.P ? z.W * 0.86 : s + u * 52
      const ch = m.P ? s + u * 30 : s + u * 14
      const x = z.cx - cw / 2
      const y = m.P ? z.title - u * 4 : (m.h - ch) / 2
      const sx = m.P ? z.cx : x + u * 7 + s / 2
      const sy = m.P ? y + u * 6 + s / 2 : y + ch / 2
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      c.save()
      c.translate(0, (1 - ka) * u * 4)
      m.alpha(ka)
      paper(c, x, y, cw, ch, u * 0.6, { tone: RICE, seed: 211 })
      strokeRR(c, x + u * 1.2, y + u * 1.2, cw - u * 2.4, ch - u * 2.4, 0, 'rgba(120,90,50,0.25)', Math.max(1, u * 0.12))
      // 印（压下那一刻才出现，被印石盖着）
      const tPress = 1.0
      if (m.T >= tPress) {
        const spread = m.k(tPress, 0.5, E.out2)
        seal(c, m.s('text'), sx, sy, s * lerp(0.985, 1, spread), { color: acc, style, seed: 47, paper: '#F3ECDD', a: 0.94, rot: -0.02 })
      }
      // 印石：落下 → 压 → 抬走
      const down = m.k(0.35, 0.65, E.in3)
      const up = m.k(1.25, 0.6, E.in2)
      if (up < 1) {
        const lift = (1 - down) * u * 70 + up * u * 55
        const squash = m.T > tPress && m.T < tPress + 0.18 ? 0.965 : 1
        const sa = 1 - up
        // 印石的影子
        c.globalAlpha = m.A * ka * sa * clamp(down) * 0.35
        c.fillStyle = radial(c, sx, sy, 0, s * 0.8, ['rgba(0,0,0,0.7)', 'rgba(0,0,0,0)'])
        c.fillRect(sx - s, sy - s, s * 2, s * 2)
        m.alpha(ka * sa)
        const bw = s * 1.04
        const bh = s * 1.15
        const by = sy + s / 2 - bh * squash - lift
        const grd = lin(c, sx - bw / 2, 0, sx + bw / 2, 0, ['#1F3D33', '#3F7262', '#5E9481', '#2C5246'])
        fillRR(c, sx - bw / 2, by, bw, bh * squash, u * 0.8, grd)
        // 玉石纹
        c.strokeStyle = 'rgba(220,240,230,0.18)'
        c.lineWidth = Math.max(1, u * 0.2)
        c.beginPath()
        c.moveTo(sx - bw * 0.4, by + bh * 0.2)
        c.bezierCurveTo(sx - bw * 0.1, by + bh * 0.35, sx + bw * 0.1, by + bh * 0.15, sx + bw * 0.42, by + bh * 0.42)
        c.stroke()
        fillRR(c, sx - bw / 2, by + bh * squash - u * 1.1, bw, u * 1.1, [0, 0, u * 0.8, u * 0.8], rgba(acc, 0.85))
        // 瓦钮
        c.fillStyle = lin(c, sx - bw * 0.3, 0, sx + bw * 0.3, 0, ['#244A3E', '#5E9481', '#2C5246'])
        c.beginPath()
        c.ellipse(sx, by + u * 0.5, bw * 0.3, bh * 0.32, 0, Math.PI, TAU)
        c.fill()
        dot(c, sx, by - bh * 0.13, bw * 0.07, '#10221C')
        m.alpha(ka)
      }
      // 印名 / 说明
      const kt = m.k(1.6, 0.6, E.out3)
      if (kt > 0) {
        const tx = m.P ? z.cx : x + u * 14 + s
        const ty = m.P ? y + u * 12 + s : y + ch * 0.36
        const al = m.P ? 'center' : 'left'
        const maxW = m.P ? cw - u * 8 : cw - s - u * 18
        text(c, m.s('name'), tx, ty, { size: u * 5.6, weight: 900, fam: 'kai', color: INK, align: al, a: kt, maxW })
        line(c, m.P ? tx - u * 6 * kt : tx, ty + u * 4.2, m.P ? tx + u * 6 * kt : tx + u * 12 * kt, ty + u * 4.2, acc, Math.max(1, u * 0.35))
        text(c, m.s('desc'), tx, ty + u * 8, { size: u * 2.6, weight: 600, color: '#6B5B45', align: al, a: kt, maxW })
        text(c, `印文 · ${m.s('text')} · ${style === 'bai' ? '白文' : '朱文'}`, tx, ty + u * 12.4, { size: u * 2.1, weight: 600, color: '#9C8B72', align: al, a: kt, maxW, ls: u * 0.2 })
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-era',
    name: '年号纪年换算',
    cat: 'history',
    sec: 6,
    build: 2.6,
    note: '古籍年号 ⇄ 公元纪年对照卡：左边年号（带在位帝王），右边公元年份像里程表一样一位位滚到位，底下自动算出干支、生肖、距今多少年（公元前写负数，按史学惯例没有公元 0 年）。读史料、讲古文时交代「这到底是哪一年」用',
    params: [P.text('era', '年号纪年', '贞观三年'), P.text('ruler', '帝王', '唐太宗 李世民'), P.num('year', '公元年份', 629, -3000, 2100, 1), P.num('now', '今年', 2026, 1900, 2200, 1), P.accent('#B4232A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const year = Math.round(m.n('year', 629)) || 1
      const now = Math.round(m.n('now', 2026))
      const { gz, zodiac } = ganzhi(year)
      const ago = year < 0 ? now - year - 1 : now - year
      const W = m.P ? z.W : Math.min(z.W * 0.7, u * 100)
      const H = u * 35
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 4 : z.low - H * 0.62
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      c.save()
      c.translate(0, (1 - ka) * u * 5)
      m.alpha(ka)
      paper(c, x, y, W, H, u * 0.6, { tone: AGED, seed: 66 })
      strokeRR(c, x + u * 1.1, y + u * 1.1, W - u * 2.2, H - u * 2.2, 0, 'rgba(90,60,30,0.7)', Math.max(1, u * 0.25))
      strokeRR(c, x + u * 1.9, y + u * 1.9, W - u * 3.8, H - u * 3.8, 0, rgba(acc, 0.55), Math.max(1, u * 0.12))
      // 四角回纹
      const ca = u * 1.1
      const corners: Array<[number, number, boolean]> = [
        [x + u * 3.4, y + u * 3.4, false],
        [x + W - u * 3.4, y + u * 3.4, true],
        [x + u * 3.4, y + H - u * 3.4, false],
        [x + W - u * 3.4, y + H - u * 3.4, true]
      ]
      c.strokeStyle = rgba(acc, 0.7)
      c.lineWidth = Math.max(1, u * 0.18)
      for (const [qx, qy, fl] of corners) {
        c.beginPath()
        leiUnit(ca, fl).forEach(([px, py], i) => (i ? c.lineTo(qx + px, qy + py) : c.moveTo(qx + px, qy + py)))
        c.stroke()
      }
      const Ax = x + W * 0.27
      const Bx = x + W * 0.73
      const Ay = y + u * 6.4
      const By = Ay
      const ke = m.k(0.3, 0.5, E.out3)
      const half = W * 0.4
      pill(c, '年号纪年', Ax, Ay, { size: u * 2, bg: acc, color: '#FFF6E8', weight: 800, align: 'center', a: ke, ls: u * 0.25 })
      text(c, m.s('era'), Ax, Ay + u * 8.6, { size: u * 7.4, weight: 900, fam: 'kai', color: INK, a: ke, maxW: half })
      text(c, m.s('ruler'), Ax, Ay + u * 15.4, { size: u * 2.6, weight: 600, fam: 'kai', color: '#6B5236', a: ke, maxW: half })
      // 换算箭头
      const ar = m.k(0.6, 0.6, E.outBack)
      if (ar > 0) {
        c.save()
        c.translate(x + W / 2, Ay + u * 8.6)
        c.rotate((1 - ar) * Math.PI)
        c.scale(clamp(ar, 0, 1.2), clamp(ar, 0, 1.2))
        line(c, -u * 3.4, -u * 1.2, u * 3, -u * 1.2, '#6B5236', u * 0.42)
        arrowHead(c, u * 3.6, -u * 1.2, 0, u * 1.7, '#6B5236')
        line(c, u * 3.4, u * 1.2, -u * 3, u * 1.2, acc, u * 0.42)
        arrowHead(c, -u * 3.6, u * 1.2, Math.PI, u * 1.7, acc)
        c.restore()
      }
      pill(c, '公元纪年', Bx, By, { size: u * 2, bg: '#3F3226', color: '#FFF6E8', weight: 800, align: 'center', a: ke, ls: u * 0.25 })
      // 里程表滚动的年份
      const digits = String(Math.abs(year)).split('').map(Number)
      const nd = digits.length
      const fsY = u * 7.4
      const dw = fsY * 0.6
      const lh = fsY * 1.15
      const yy = By + u * 8.6
      const preW = year < 0 ? measure(c, '公元前', { size: u * 2.6, weight: 700, fam: 'kai' }) + u * 0.8 : 0
      const nianW = measure(c, '年', { size: u * 4, weight: 800, fam: 'kai' })
      let px = Bx - (preW + nd * dw + u * 0.8 + nianW) / 2
      if (year < 0) {
        text(c, '公元前', px, yy + u * 1.6, { size: u * 2.6, weight: 700, fam: 'kai', color: '#6B5236', align: 'left', a: ke })
        px += preW
      }
      digits.forEach((d, i) => {
        const kd = m.k(0.75 + i * 0.16, 1.2 + (nd - i) * 0.1, E.out3)
        const v = (d + 10 * (2 + nd - i)) * kd
        const base = Math.floor(v)
        const fr = v - base
        clipRect(c, px - u * 0.2, yy - lh / 2, dw + u * 0.4, lh)
        text(c, String(base % 10), px + dw / 2, yy - fr * lh, { size: fsY, weight: 800, fam: 'num', color: kd >= 1 ? acc : INK, a: ke })
        text(c, String((base + 1) % 10), px + dw / 2, yy + (1 - fr) * lh, { size: fsY, weight: 800, fam: 'num', color: INK, a: ke })
        c.restore()
        px += dw
      })
      text(c, '年', px + u * 0.8, yy + u * 1.2, { size: u * 4, weight: 800, fam: 'kai', color: INK, align: 'left', a: ke })
      const kb = m.k(2.3, 0.5, E.out3)
      text(c, `距今约 ${ago.toLocaleString('en-US')} 年`, Bx, By + u * 15.4, { size: u * 2.5, weight: 700, color: '#6B5236', a: kb, maxW: half })
      // 干支 / 生肖
      const tags = [`干支 · ${gz}年`, `生肖 · ${zodiac}`]
      const ts = u * 2.2
      const widths = tags.map((s) => measure(c, s, { size: ts, weight: 800 }) + ts * 1.4)
      let tx = z.cx - (widths.reduce((a, b) => a + b, 0) + u * 1.6 * (tags.length - 1)) / 2
      tags.forEach((s, i) => {
        const kk = m.k(2.4 + i * 0.15, 0.45, E.outBack)
        if (kk > 0) {
          c.save()
          c.translate(tx + widths[i] / 2, y + H - u * 5.4)
          c.scale(kk, kk)
          pill(c, s, 0, 0, { size: ts, bg: i ? 'rgba(63,50,38,0.12)' : rgba(acc, 0.14), color: i ? '#3F3226' : acc, weight: 800, align: 'center', stroke: i ? 'rgba(63,50,38,0.4)' : rgba(acc, 0.5) })
          c.restore()
        }
        tx += widths[i] + u * 1.6
      })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-figure',
    name: '人物生卒卡',
    cat: 'history',
    sec: 7,
    build: 3.2,
    note: '历史人物出场卡：金边圆形画像（可换图）、名字逐字落下、字号、身份标签，下面一条生卒年线从生年画到卒年，途经的人生节点依次点亮，最后角上弹出「享年 N 岁」。人物传记 / 名人盘点 / 讲到某人时交代生平用',
    params: [
      P.text('text', '姓名', '苏轼'),
      P.text('zi', '字号', '字子瞻 · 号东坡居士'),
      P.text('tags', '身份标签', '北宋,文学家,书画家'),
      P.num('born', '生年', 1037, -3000, 2100, 1),
      P.num('died', '卒年', 1101, -3000, 2100, 1),
      P.text('events', '生平节点（年:事；…）', '1057:进士及第；1079:乌台诗案；1080:贬谪黄州；1097:远谪儋州'),
      P.image('img', '画像'),
      P.accent('#C9A55A')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const born = Math.round(m.n('born', 1037))
      const died = Math.round(m.n('died', 1101))
      const age = died - born - (born < 0 && died > 0 ? 1 : 0)
      const W = m.P ? z.W : Math.min(z.W * 0.74, u * 118)
      const H = m.P ? u * 68 : u * 37
      const x = z.L
      const y = m.P ? z.title - u * 10 : m.h - H - u * 9
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      c.save()
      c.translate((1 - ka) * -u * 6, 0)
      m.alpha(ka)
      glass(c, x, y, W, H, u * 1.6, { a: 0.88, tint: '#1A1612' })
      fillRR(c, x, y, W, u * 0.45, [u * 1.6, u * 1.6, 0, 0], acc)
      const R = u * 12
      const mx = m.P ? z.cx : x + u * 5.6 + R
      const my = m.P ? y + u * 5.6 + R : y + H / 2
      const kr = m.k(0.15, 0.9, E.io2)
      m.alpha(ka * clamp(kr * 1.5))
      photoCircle(c, m.s('img'), mx, my, R, 32)
      m.alpha(ka)
      ring(c, mx, my, R + u * 0.4, kr, u * 0.6, acc, undefined, -Math.PI / 2, 'butt')
      ring(c, mx, my, R + u * 1.7, kr, Math.max(1, u * 0.16), rgba(acc, 0.6), undefined, Math.PI / 2, 'butt')
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2
        const kk = clamp(kr * 4 - i)
        if (kk <= 0) continue
        c.save()
        c.translate(mx + Math.cos(a) * (R + u * 1.7), my + Math.sin(a) * (R + u * 1.7))
        c.rotate(Math.PI / 4)
        c.scale(kk, kk)
        c.fillStyle = acc
        c.fillRect(-u * 0.55, -u * 0.55, u * 1.1, u * 1.1)
        c.restore()
      }
      const ix = m.P ? z.cx : mx + R + u * 6
      const al: CanvasTextAlign = m.P ? 'center' : 'left'
      const infoW = m.P ? W - u * 8 : x + W - ix - u * 4
      const iy = m.P ? my + R + u * 7 : y + u * 9
      chars(c, m.s('text'), ix, iy, { size: u * 7.4, weight: 900, fam: 'kai', color: '#FFFFFF', align: al, ls: u * 0.7, maxW: infoW }, (i) => {
        const kk = m.k(0.45 + i * 0.09, 0.45, E.out3)
        return { a: kk, dy: (1 - kk) * -u * 2.4 }
      })
      text(c, m.s('zi'), ix, iy + u * 6.4, { size: u * 2.8, weight: 600, fam: 'kai', color: 'rgba(255,255,255,0.75)', align: al, a: m.k(0.8, 0.5), maxW: infoW })
      const tags = splitItems(m.s('tags')).slice(0, 5)
      const ts = u * 2.1
      const tws = tags.map((s) => measure(c, s, { size: ts, weight: 700 }) + ts * 1.4)
      let tx = m.P ? z.cx - (tws.reduce((a, b) => a + b, 0) + u * (tags.length - 1)) / 2 : ix
      tags.forEach((s, i) => {
        const kk = m.k(1.0 + i * 0.12, 0.4, E.outBack)
        if (kk > 0) pill(c, s, tx, iy + u * 12.4, { size: ts, bg: i === 0 ? acc : 'rgba(255,255,255,0.1)', color: i === 0 ? '#1A1612' : '#F5EEDC', weight: 700, a: clamp(kk), stroke: i === 0 ? undefined : 'rgba(255,255,255,0.25)' })
        tx += tws[i] + u
      })
      // 生卒线
      const ly = m.P ? y + H - u * 8.6 : y + H - u * 8.4
      const bs = u * 2.6
      const bTxt = yearStr(born)
      const dTxt = yearStr(died)
      const bw = measure(c, bTxt, { size: bs, weight: 800, fam: 'num' })
      const dw = measure(c, dTxt, { size: bs, weight: 800, fam: 'num' })
      const left = m.P ? x + u * 5 : ix
      const right = x + W - u * 5
      const lx0 = left + bw + u * 1.6
      const lx1 = right - dw - u * 1.6
      const kl = m.k(1.3, 1.6, E.io2)
      const kn = m.k(1.2, 0.4)
      text(c, bTxt, left, ly, { size: bs, weight: 800, fam: 'num', color: acc, align: 'left', a: kn })
      text(c, '生', left + bw / 2, ly + u * 3.2, { size: u * 1.9, weight: 700, fam: 'kai', color: 'rgba(255,255,255,0.6)', a: kn })
      line(c, lx0, ly, lx1, ly, 'rgba(255,255,255,0.16)', u * 0.45)
      const head = lerp(lx0, lx1, kl)
      if (kl > 0) {
        c.strokeStyle = lin(c, lx0, 0, lx1, 0, [rgba(acc, 0.45), acc])
        c.lineWidth = u * 0.45
        c.beginPath()
        c.moveTo(lx0, ly)
        c.lineTo(head, ly)
        c.stroke()
        dot(c, lx0, ly, u * 0.8, acc)
        if (kl < 1) glow(c, head, ly, u * 3, acc, 0.8)
        dot(c, head, ly, u * 0.7, '#FFF6E0')
      }
      const span = died - born || 1
      const evs = splitItems(m.s('events'))
        .map((s) => s.match(/^\s*(-?\d+)\s*[:：]\s*(.+)$/))
        .filter((mm): mm is RegExpMatchArray => Boolean(mm))
        .map((mm) => ({ yr: Number(mm[1]), s: mm[2].trim() }))
        .filter((e) => e.yr >= born && e.yr <= died)
        .slice(0, 6)
      evs.forEach((e, i) => {
        const ex = lerp(lx0, lx1, (e.yr - born) / span)
        const kk = clamp((head - ex) / (u * 3))
        if (kk <= 0) return
        const up = i % 2 === 1
        dot(c, ex, ly, u * 0.55 * (1 + bell(kk) * 0.6), '#FFFFFF')
        line(c, ex, ly + (up ? -u * 0.9 : u * 0.9), ex, ly + (up ? -u * 1.8 : u * 1.8), rgba('#FFFFFF', 0.5 * kk), Math.max(1, u * 0.14))
        text(c, `${yearStr(e.yr)} ${e.s}`, ex, ly + (up ? -u * 3.2 : u * 3.4), { size: u * 1.95, weight: 700, color: '#F5EEDC', a: kk, maxW: u * 20 })
      })
      const kd = m.k(2.9, 0.4)
      text(c, dTxt, right, ly, { size: bs, weight: 800, fam: 'num', color: acc, align: 'right', a: kd })
      text(c, '卒', right - dw / 2, ly + u * 3.2, { size: u * 1.9, weight: 700, fam: 'kai', color: 'rgba(255,255,255,0.6)', a: kd })
      const kg = m.k(3.0, 0.5, E.outBack)
      if (kg > 0) {
        const gx = x + W - u * 3.4
        const gy = y + u * 5.4
        c.save()
        c.translate(gx, gy)
        c.scale(kg, kg)
        pill(c, `享年 ${age} 岁`, 0, 0, { size: u * 2.3, bg: rgba(acc, 0.2), color: acc, weight: 800, align: 'right', stroke: rgba(acc, 0.65) })
        c.restore()
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-campaign',
    name: '行军路线图',
    cat: 'history',
    sec: 7,
    build: 4.4,
    note: '历史课本式的古地图：旧纸底、山形符号、江河，城池一座座点亮，粗红箭头（由细到粗、燕尾起笔）沿进军路线推过去，到战役地点双剑交叉、火光四起，再画出蓝色虚线撤退路线；左上角题签、右上指北、底部图例。讲战役 / 远征 / 迁都路线用',
    params: [
      P.text('text', '题签', '赤壁之战 · 曹军南下'),
      P.text('cities', '途经城池（按顺序）', '邺城,许昌,宛城,新野,襄阳,江陵,赤壁'),
      P.text('battle', '战役地点', '赤壁'),
      P.text('river', '江河名', '长江'),
      P.flag('retreat', '画撤退路线', true),
      P.accent('#C0262D')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#C0262D')
      const BLUEINK = '#2B5D9E'
      const names = splitItems(m.s('cities')).slice(0, 8)
      if (names.length < 2) return
      const W = m.P ? z.W : Math.min(z.W * 0.66, u * 116)
      const H = m.P ? u * 80 : W * 0.6
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 9 : (m.h - H) / 2 + u * 2
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      c.save()
      c.translate(z.cx, y + H / 2)
      c.scale(lerp(0.95, 1, ka), lerp(0.95, 1, ka))
      c.translate(-z.cx, -(y + H / 2))
      m.alpha(ka)
      paper(c, x, y, W, H, u * 0.5, { tone: AGED, seed: 303 })
      strokeRR(c, x + u * 1, y + u * 1, W - u * 2, H - u * 2, 0, 'rgba(92,62,30,0.8)', Math.max(1, u * 0.3))
      strokeRR(c, x + u * 1.8, y + u * 1.8, W - u * 3.6, H - u * 3.6, 0, 'rgba(92,62,30,0.45)', Math.max(1, u * 0.12))
      const MX = (v: number): number => x + W * v
      const MY = (v: number): number => y + H * v
      const kt = m.k(0.3, 0.7)
      // 江河
      const rv = (v: number, off: number): number => MY(0.79 + off) + Math.sin(v * 7.5 + 0.6) * H * 0.025 + Math.sin(v * 17) * H * 0.006
      c.globalAlpha = m.A * ka * kt
      c.beginPath()
      for (let i = 0; i <= 60; i++) {
        const v = 0.025 + (i / 60) * 0.95
        if (i) c.lineTo(MX(v), rv(v, 0))
        else c.moveTo(MX(v), rv(v, 0))
      }
      for (let i = 60; i >= 0; i--) {
        const v = 0.025 + (i / 60) * 0.95
        c.lineTo(MX(v), rv(v, 0.05))
      }
      c.closePath()
      c.fillStyle = 'rgba(86,128,160,0.32)'
      c.fill()
      c.strokeStyle = 'rgba(52,88,120,0.6)'
      c.lineWidth = Math.max(1, u * 0.2)
      c.stroke()
      for (let i = 0; i < 9; i++) {
        const v = 0.08 + i * 0.1
        const wy = rv(v, 0.025)
        c.beginPath()
        c.arc(MX(v), wy + u * 0.4, u * 0.8, Math.PI * 1.15, Math.PI * 1.85)
        c.stroke()
      }
      text(c, m.s('river'), MX(0.33), rv(0.33, 0.025), { size: u * 2.3, weight: 700, fam: 'kai', color: '#2F5878', ls: u * 1.2 })
      // 山
      const hills: Pt[] = [
        [0.5, 0.2],
        [0.585, 0.24],
        [0.075, 0.6],
        [0.15, 0.67],
        [0.9, 0.3],
        [0.95, 0.4],
        [0.37, 0.72]
      ]
      hills.forEach(([hx, hy], i) => {
        const s = u * (2.2 + hash(i, 4) * 1.2)
        const px = MX(hx)
        const py = MY(hy)
        c.beginPath()
        c.moveTo(px - s, py)
        c.lineTo(px - s * 0.35, py - s * 0.95)
        c.lineTo(px, py - s * 0.45)
        c.lineTo(px + s * 0.42, py - s * 0.78)
        c.lineTo(px + s, py)
        c.fillStyle = 'rgba(120,88,48,0.18)'
        c.fill()
        c.strokeStyle = 'rgba(92,62,30,0.75)'
        c.lineWidth = Math.max(1, u * 0.2)
        c.stroke()
        line(c, px - s * 0.2, py - s * 0.62, px - s * 0.05, py - s * 0.15, 'rgba(92,62,30,0.45)', Math.max(1, u * 0.12))
        line(c, px + s * 0.55, py - s * 0.5, px + s * 0.66, py - s * 0.12, 'rgba(92,62,30,0.45)', Math.max(1, u * 0.12))
      })
      m.alpha(ka)
      // 城池位置：沿模板曲线等距取点
      const tpl = smoothPts(
        [
          [0.12, 0.17],
          [0.3, 0.29],
          [0.22, 0.46],
          [0.4, 0.55],
          [0.58, 0.42],
          [0.72, 0.58],
          [0.85, 0.7]
        ],
        12
      )
      const n = names.length
      const nodes: Pt[] = names.map((_, i) => {
        const part = partial(tpl, i / (n - 1))
        const [vx, vy] = part[part.length - 1]
        return [MX(vx), MY(vy)]
      })
      const steps = 10
      const route = n >= 3 ? smoothPts(nodes, steps) : nodes
      const total = pathLength(route)
      const nodeF = nodes.map((_, i) => {
        const idx = n >= 3 ? i * steps : i
        return pathLength(route.slice(0, idx + 1)) / total
      })
      const kRoute = m.k(0.9, 2.2, E.io2)
      fatArrow(c, route, kRoute, u * 0.9, u * 2.3, rgba(acc, 0.9))
      const bi = Math.max(0, names.indexOf(m.s('battle').trim()))
      const battleIdx = names.indexOf(m.s('battle').trim()) >= 0 ? bi : -1
      // 撤退路线
      if (m.b('retreat', true) && battleIdx >= 2) {
        const from = nodes[battleIdx]
        const to = nodes[Math.max(0, battleIdx - 3)]
        const mxp = (from[0] + to[0]) / 2 + (to[1] - from[1]) * 0.35
        const myp = (from[1] + to[1]) / 2 - (to[0] - from[0]) * 0.35
        const pts = quadPts(from[0], from[1] - u * 1.5, mxp, myp, to[0] + u * 2, to[1] + u * 1.5)
        const kb = m.k(3.6, 1.1, E.io2)
        if (kb > 0) {
          c.setLineDash([u * 1.2, u * 0.9])
          const tip = polyline(c, partial(pts, kb), 1, BLUEINK, u * 0.55)
          c.setLineDash([])
          const pp = partial(pts, Math.max(0, kb - 0.03))
          const prev = pp[pp.length - 1]
          arrowHead(c, tip[0], tip[1], Math.atan2(tip[1] - prev[1], tip[0] - prev[0]), u * 2.2, BLUEINK)
        }
      }
      // 城池
      nodes.forEach(([px, py], i) => {
        const kk = i === 0 ? m.k(0.5, 0.4) : clamp((kRoute - nodeF[i] + 0.05) * 12)
        if (kk <= 0) return
        const s = u * 1.5 * E.outBack(kk)
        c.fillStyle = '#F2E8CF'
        c.fillRect(px - s, py - s, s * 2, s * 2)
        c.strokeStyle = '#3B2A18'
        c.lineWidth = Math.max(1, u * 0.3)
        c.strokeRect(px - s, py - s, s * 2, s * 2)
        c.fillStyle = '#3B2A18'
        c.fillRect(px - s * 0.42, py - s * 0.42, s * 0.84, s * 0.84)
        const rightSide = px < x + W * 0.8
        text(c, names[i], px + (rightSide ? u * 2.4 : -u * 2.4), py - u * 0.2, { size: u * 2.6, weight: 800, fam: 'kai', color: '#2B1D10', align: rightSide ? 'left' : 'right', a: kk, stroke: 'rgba(242,232,207,0.92)', sw: u * 0.6 })
      })
      // 战役
      if (battleIdx >= 0) {
        const [bx, by] = nodes[battleIdx]
        const kbt = m.k(0.9 + 2.2 * Math.min(1, nodeF[battleIdx] + 0.02), 0.5, E.outBack)
        if (kbt > 0) {
          glow(c, bx, by, u * 8, '#F97316', 0.4 * clamp(kbt))
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * TAU + 0.3
            const r = u * (3.4 + hash(i, 8) * 1.4)
            const fl = 0.82 + Math.sin(m.t * 9 + i * 2) * 0.18
            icon(c, 'flame', bx + Math.cos(a) * r, by + Math.sin(a) * r * 0.7 + u * 0.6, u * 3 * clamp(kbt) * fl, i % 2 ? '#F59E0B' : '#EF4444', { fill: true, a: clamp(kbt) })
          }
          shock(c, bx, by, m.k(0.9 + 2.2 * nodeF[battleIdx], 0.7), u * 2, u * 9, acc, u * 0.4)
          c.save()
          c.translate(bx, by - u * 5.6)
          c.scale(kbt, kbt)
          dot(c, 0, 0, u * 2.4, acc)
          icon(c, 'swords', 0, 0, u * 3, '#FFF6E8', { lw: 2.2 })
          c.restore()
        }
      }
      // 题签 / 指北 / 图例
      const title = m.s('text')
      const tfs = m.P ? u * 3 : u * 2.8
      const tw = measure(c, title, { size: tfs, weight: 900, fam: 'kai' }) + u * 4
      fillRR(c, x + u * 3, y + u * 3, tw, tfs * 2, 0, 'rgba(242,232,207,0.95)')
      strokeRR(c, x + u * 3, y + u * 3, tw, tfs * 2, 0, '#3B2A18', Math.max(1, u * 0.22))
      strokeRR(c, x + u * 3.5, y + u * 3.5, tw - u, tfs * 2 - u, 0, 'rgba(59,42,24,0.5)', Math.max(1, u * 0.1))
      text(c, title, x + u * 3 + tw / 2, y + u * 3 + tfs, { size: tfs, weight: 900, fam: 'kai', color: '#2B1D10' })
      const nx = x + W - u * 6
      const ny = y + u * 8
      c.fillStyle = '#3B2A18'
      c.beginPath()
      c.moveTo(nx, ny - u * 3.2)
      c.lineTo(nx + u * 1, ny)
      c.lineTo(nx, ny - u * 0.6)
      c.lineTo(nx - u * 1, ny)
      c.closePath()
      c.fill()
      text(c, '北', nx, ny - u * 5, { size: u * 2.2, weight: 900, fam: 'kai', color: '#3B2A18' })
      const lgY = y + H - u * 4.2
      const lgs = u * 1.9
      let lgX = x + u * 4
      fatArrow(c, [[lgX, lgY], [lgX + u * 5, lgY]], 1, u * 0.5, u * 0.9, rgba(acc, 0.9))
      lgX += u * 6.4
      lgX += text(c, '进军', lgX, lgY, { size: lgs, weight: 700, fam: 'kai', color: '#2B1D10', align: 'left' }) + u * 2.4
      if (m.b('retreat', true)) {
        c.setLineDash([u * 0.8, u * 0.6])
        line(c, lgX, lgY, lgX + u * 4.6, lgY, BLUEINK, u * 0.45)
        c.setLineDash([])
        arrowHead(c, lgX + u * 5, lgY, 0, u * 1.5, BLUEINK)
        lgX += u * 6.6
        lgX += text(c, '撤退', lgX, lgY, { size: lgs, weight: 700, fam: 'kai', color: '#2B1D10', align: 'left' }) + u * 2.4
      }
      if (battleIdx >= 0) {
        dot(c, lgX + u * 1.1, lgY, u * 1.1, acc)
        icon(c, 'swords', lgX + u * 1.1, lgY, u * 1.4, '#FFF6E8', { lw: 2.4 })
        text(c, '战役', lgX + u * 2.8, lgY, { size: lgs, weight: 700, fam: 'kai', color: '#2B1D10', align: 'left' })
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-bronze',
    name: '青铜铭文标题',
    cat: 'history',
    sec: 5,
    build: 2.2,
    note: '青铜器质感的标题牌：墨绿铜锈底板，上下两道雷纹带从中间往两边铸出，带正中目纹，标题逐字从铸范里升起、金属高光扫过，四周点点铜锈。讲商周 / 青铜器 / 礼制，或任何需要「厚重感」的篇章标题',
    params: [P.text('text', '标题', '青铜时代'), P.text('sub', '副标题', '商 · 周 · 礼乐文明'), P.accent('#3AA58C', '铜锈色')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const pat = m.col('accent', '#3AA58C')
      const BR = '#C9A15A'
      const title = m.s('text')
      const fs = m.P ? u * 11 : u * 12
      const tw = measure(c, title, { size: fs, weight: 900, fam: 'serif', ls: fs * 0.14 })
      const W = Math.min(z.W, Math.max(tw + u * 20, u * 62))
      const bandH = u * 3.4
      const H = bandH * 2 + fs * 1.5 + u * 14
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 6 : (m.h - H) / 2 - u * 4
      const ka = m.k(0, 0.45, E.out3)
      if (ka <= 0) return
      c.save()
      c.translate(z.cx, y + H / 2)
      c.scale(lerp(1.04, 1, ka), lerp(1.04, 1, ka))
      c.translate(-z.cx, -(y + H / 2))
      m.alpha(ka)
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x, y, W, H, u * 1.2, lin(c, x, y, x + W * 0.3, y + H, ['#3A4A40', '#26322B', '#1A221E']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      strokeRR(c, x + u * 0.8, y + u * 0.8, W - u * 1.6, H - u * 1.6, u * 0.8, 'rgba(214,190,130,0.35)', Math.max(1, u * 0.18))
      // 铜锈
      const kp = m.k(0.7, 0.8)
      const R = rng(808)
      for (let i = 0; i < 70; i++) {
        const edge = R() < 0.7
        const px = x + R() * W
        const py = edge ? (R() < 0.5 ? y + R() * H * 0.22 : y + H - R() * H * 0.22) : y + R() * H
        dot(c, px, py, u * (0.15 + R() * 0.6), rgba(R() < 0.75 ? pat : '#9FD8C6', (0.15 + R() * 0.4) * kp))
      }
      const kb = m.k(0.15, 0.9, E.io3)
      const bx = x + u * 3
      const bw = W - u * 6
      const t1 = y + u * 2.6
      const t2 = y + H - u * 2.6 - bandH
      leiBand(c, bx, t1, bw, bandH, BR, Math.max(1, u * 0.3), kb)
      leiBand(c, bx, t2, bw, bandH, BR, Math.max(1, u * 0.3), kb)
      for (const by of [t1, t2]) {
        const ke = m.k(0.2, 0.4, E.outBack)
        if (ke <= 0) continue
        c.save()
        c.translate(z.cx, by + bandH / 2)
        c.scale(ke, ke)
        c.rotate(Math.PI / 4)
        c.fillStyle = '#26322B'
        c.fillRect(-bandH * 0.62, -bandH * 0.62, bandH * 1.24, bandH * 1.24)
        c.strokeStyle = BR
        c.lineWidth = Math.max(1, u * 0.3)
        c.strokeRect(-bandH * 0.62, -bandH * 0.62, bandH * 1.24, bandH * 1.24)
        c.restore()
        dot(c, z.cx, by + bandH / 2, bandH * 0.22, BR)
      }
      // 标题：逐字从铸范里升起
      const ty = t1 + bandH + u * 4.4 + fs * 0.62
      const metal = lin(c, 0, -fs * 0.5, 0, fs * 0.5, ['#FFEFC2', '#E1B566', '#9A6A30', '#D19A50'])
      clipRect(c, x, ty - fs * 0.75, W, fs * 1.45)
      const rise = (i: number): number => m.k(0.55 + i * 0.1, 0.6, E.out3)
      chars(c, title, z.cx + u * 0.35, ty + u * 0.45, { size: fs, weight: 900, fam: 'serif', color: 'rgba(8,12,10,0.85)', ls: fs * 0.14, maxW: W - u * 10 }, (i) => {
        const kk = rise(i)
        return kk > 0 ? { dy: (1 - kk) * fs * 1.1 } : null
      })
      chars(c, title, z.cx, ty, { size: fs, weight: 900, fam: 'serif', color: metal, ls: fs * 0.14, maxW: W - u * 10 }, (i) => {
        const kk = rise(i)
        return kk > 0 ? { dy: (1 - kk) * fs * 1.1 } : null
      })
      c.restore()
      // 高光扫过
      const ks = m.k(1.55, 0.9, E.io2)
      if (ks > 0 && ks < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        sheen(c, x, ty - fs * 0.7, W, fs * 1.4, ks, 0, 'rgba(255,230,170,0.35)', 0.12)
        c.restore()
      }
      text(c, m.s('sub'), z.cx, t2 - u * 3.2, { size: u * 2.7, weight: 700, color: '#D9C08A', ls: u * 0.9, a: m.k(1.2, 0.6), maxW: W - u * 8 })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-beacon',
    name: '烽火传讯',
    cat: 'history',
    sec: 6.5,
    build: 3.4,
    note: '暮色里的长城烽燧：山脊上一座座烽火台由近及远依次点燃，火星沿山脊一路飞向下一座，狼烟随风斜着升起，左上角题字。讲边关告急 / 消息传递 / 「一传十十传百」式的扩散都能用',
    params: [P.text('text', '题字', '烽火传讯'), P.text('sub', '小字', '边关告急 · 日行千里'), P.num('towers', '烽火台数', 5, 3, 7, 1), P.accent('#F97316', '火光色')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F97316')
      const W = m.P ? z.W : Math.min(m.w * 0.62, u * 112)
      const H = m.P ? u * 58 : W * 0.52
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 6 : (m.h - H) / 2
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      c.save()
      m.alpha(ka)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      fillRR(c, x, y, W, H, u * 1.6, lin(c, 0, y, 0, y + H, ['#121A33', '#2B2444', '#7A3B3A', '#D0642C']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.save()
      fillRR(c, x, y, W, H, u * 1.6, 'rgba(0,0,0,0)')
      c.clip()
      for (let i = 0; i < 34; i++) {
        const sx = x + hash(i, 1) * W
        const sy = y + hash(i, 2) * H * 0.45
        dot(c, sx, sy, u * (0.1 + hash(i, 3) * 0.18), rgba('#FFFFFF', 0.25 + 0.5 * Math.abs(Math.sin(m.t * (1 + hash(i, 4) * 2) + i))))
      }
      glow(c, x + W * 0.82, y + H * 0.2, u * 4, '#FDF3D8', 0.5)
      dot(c, x + W * 0.82, y + H * 0.2, u * 1.6, '#FDF3D8')
      // 远山（雾气里的淡色一层）
      const ridge = (v: number, base: number, amp: number, seed: number): number =>
        y + H * base - Math.sin(v * 5.2 + seed) * H * amp - Math.sin(v * 13 + seed * 2) * H * amp * 0.35 - Math.sin(v * 2.1 + seed) * H * amp * 0.8
      c.beginPath()
      c.moveTo(x, y + H)
      for (let i = 0; i <= 50; i++) c.lineTo(x + (W * i) / 50, ridge(i / 50, 0.66, 0.05, 4))
      c.lineTo(x + W, y + H)
      c.closePath()
      c.fillStyle = 'rgba(70,40,48,0.75)'
      c.fill()
      const nearR = (v: number): number => ridge(v, 0.86, 0.06, 1.3) + (1 - v) * H * 0.0
      c.beginPath()
      c.moveTo(x, y + H)
      for (let i = 0; i <= 60; i++) c.lineTo(x + (W * i) / 60, nearR(i / 60))
      c.lineTo(x + W, y + H)
      c.closePath()
      c.fillStyle = lin(c, 0, y + H * 0.7, 0, y + H, ['#1E1612', '#0B0807'])
      c.fill()
      // 烽火台：近大远小，从右往左
      const n = Math.round(clamp(m.n('towers', 5), 3, 7))
      const base = H * 0.24
      const tw: Array<{ x: number; y: number; s: number; t0: number }> = []
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1)
        const v = lerp(0.86, 0.12, f)
        const s = base * lerp(1, 0.38, Math.pow(f, 0.8))
        const ty = i === 0 ? nearR(v) : ridge(v, lerp(0.86, 0.7, f), lerp(0.06, 0.05, f), lerp(1.3, 4, f))
        tw.push({ x: x + W * v, y: ty + s * 0.08, s, t0: 0.9 + i * 0.48 })
      }
      for (let i = n - 1; i >= 0; i--) {
        const T0 = tw[i]
        const s = T0.s
        const bw = s * 0.78
        const tw2 = s * 0.56
        const bodyH = s * 0.74
        const top = T0.y - bodyH
        // 夯土台身（收分的梯形）+ 出挑的台顶 + 垛口
        c.beginPath()
        c.moveTo(T0.x - bw / 2, T0.y)
        c.lineTo(T0.x - tw2 / 2, top)
        c.lineTo(T0.x + tw2 / 2, top)
        c.lineTo(T0.x + bw / 2, T0.y)
        c.closePath()
        c.fillStyle = lin(c, T0.x - bw / 2, 0, T0.x + bw / 2, 0, ['#2E231A', '#43332A', '#1C140F'])
        c.fill()
        const capW = tw2 * 1.16
        c.fillStyle = '#2A1F17'
        c.fillRect(T0.x - capW / 2, top - s * 0.07, capW, s * 0.07)
        const mer = 4
        for (let j = 0; j < mer; j++) c.fillRect(T0.x - capW / 2 + (j * capW) / mer + capW / mer / 6, top - s * 0.16, (capW / mer) * 0.62, s * 0.1)
        for (let j = 1; j < 6; j++) {
          const f = j / 6
          const ly = lerp(T0.y, top, f)
          const half = lerp(bw, tw2, f) / 2
          line(c, T0.x - half, ly, T0.x + half, ly, 'rgba(0,0,0,0.32)', Math.max(1, s * 0.012))
          const off = (j % 2) * 0.5
          for (let q = 0; q < 3; q++) {
            const jx = T0.x - half + ((q + 0.5 + off) / 3.5) * half * 2
            line(c, jx, ly, jx, ly + (T0.y - top) / 6, 'rgba(0,0,0,0.22)', Math.max(1, s * 0.01))
          }
        }
        c.fillStyle = '#0A0705'
        c.beginPath()
        c.moveTo(T0.x - s * 0.08, T0.y)
        c.lineTo(T0.x - s * 0.08, T0.y - s * 0.18)
        c.arc(T0.x, T0.y - s * 0.18, s * 0.08, Math.PI, 0)
        c.lineTo(T0.x + s * 0.08, T0.y)
        c.fill()
        const lit = clamp((m.T - T0.t0) / 0.35)
        if (lit > 0) {
          // 火光勾出台身右缘
          c.strokeStyle = rgba(acc, 0.55 * lit)
          c.lineWidth = Math.max(1, s * 0.025)
          c.beginPath()
          c.moveTo(T0.x + tw2 / 2, top)
          c.lineTo(T0.x + bw / 2, T0.y)
          c.stroke()
          c.fillStyle = rgba(acc, 0.5 * lit)
          c.fillRect(T0.x - capW / 2, top - s * 0.07, capW, s * 0.025)
          // 狼烟
          for (let j = 0; j < 12; j++) {
            const age = fract(m.t * 0.32 + j / 12 + hash(i, 9))
            const life = clamp((m.T - T0.t0) * 0.6 - age)
            if (life <= 0) continue
            const px = T0.x - age * s * 1.9 + Math.sin(age * 6 + j) * s * 0.06
            const py = top - s * 0.25 - age * s * 3.2
            const r = s * (0.12 + age * 0.42)
            dot(c, px, py, r, rgba('#625957', (1 - age) * 0.48 * clamp(life * 3)))
          }
          glow(c, T0.x, top - s * 0.16, s * 1.1 * (0.9 + Math.sin(m.t * 11 + i) * 0.08), acc, 0.55 * lit)
          fire(c, T0.x, top - s * 0.07, s * 0.62 * E.outBack(lit), m.t, i * 3.1)
        }
        // 火星飞向下一座
        if (i < n - 1) {
          const nx = tw[i + 1]
          const kf = clamp((m.T - T0.t0 - 0.12) / (nx.t0 - T0.t0 - 0.12))
          if (kf > 0 && kf < 1) {
            const mx = (T0.x + nx.x) / 2
            const my = Math.min(T0.y - T0.s, nx.y - nx.s) - H * 0.12
            const pts = quadPts(T0.x, T0.y - T0.s, mx, my, nx.x, nx.y - nx.s, 30)
            const tail = partial(pts, kf)
            const head = tail[tail.length - 1]
            polyline(c, partial(tail.slice(Math.max(0, tail.length - 9)), 1), 1, rgba('#FFD08A', 0.7), Math.max(1, u * 0.3))
            glow(c, head[0], head[1], u * 1.8, '#FFD08A', 0.9)
            dot(c, head[0], head[1], u * 0.45, '#FFFFFF')
          }
        }
      }
      c.restore()
      // 题字
      const kt = m.k(0.35, 0.6, E.out3)
      const tfs = m.P ? u * 7.4 : H * 0.12
      chars(c, m.s('text'), x + u * 4, y + u * 4 + tfs * 0.6, { size: tfs, weight: 900, fam: 'kai', color: '#FFF4E0', align: 'left', ls: tfs * 0.08, shadow: 'rgba(0,0,0,0.6)', blur: u, maxW: W * 0.6 }, (i) => {
        const kk = m.k(0.35 + i * 0.1, 0.5, E.out3)
        return { a: kk, dy: (1 - kk) * tfs * 0.3 }
      })
      text(c, m.s('sub'), x + u * 4.4, y + u * 6.6 + tfs * 1.2, { size: u * 2.5, weight: 700, color: rgba('#FFE7C2', 0.85), align: 'left', ls: u * 0.4, a: kt, maxW: W * 0.6 })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-punctuate',
    name: '古文句读',
    cat: 'history',
    sec: 7,
    build: 4.2,
    note: '稿纸格里先写出一段没有标点的古文，再用朱笔一处处圈点：句末画圈「。」、停顿点一点「、」，最后在下方浮现白话译文。讲古文断句 / 文言文翻译 / 「标点不同意思全变」用（原文照常带标点输入，会自动转成圈点）',
    params: [P.text('src', '出处', '《论语 · 学而》'), P.text('text', '原文（带标点）', '学而时习之，不亦说乎？有朋自远方来，不亦乐乎？'), P.text('trans', '译文', '学了又按时温习，不也很愉快吗？有志同道合的人从远方来，不也很快乐吗？'), P.accent('#C0262D')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#C0262D')
      const list: string[] = []
      const marks: Array<{ i: number; ju: boolean }> = []
      for (const ch of Array.from(m.s('text').replace(/[\s“”‘’"']/g, ''))) {
        if ('。？！.?!'.includes(ch)) {
          if (list.length) marks.push({ i: list.length - 1, ju: true })
        } else if ('，、；：,;:'.includes(ch)) {
          if (list.length) marks.push({ i: list.length - 1, ju: false })
        } else list.push(ch)
      }
      const n = list.length
      if (!n) return
      const W = m.P ? z.W : Math.min(z.W * 0.74, u * 120)
      const per = Math.min(n, m.P ? 8 : 12)
      const bs = Math.min((W - u * 8) / per, u * 9.5)
      const rows = Math.ceil(n / per)
      const gap = bs * 0.22
      const gridW = per * bs
      const tfs = m.P ? u * 3 : u * 2.8
      const trans = m.s('trans')
      const transLines = trans ? lineCount(c, trans, { size: tfs, weight: 600, fam: 'kai', maxW: W - u * 10 }) : 0
      const H = u * 10 + rows * (bs + gap) + (trans ? u * 4 + transLines * tfs * 1.6 : 0) + u * 3
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 6 : (m.h - H) / 2
      const ka = m.k(0, 0.45, E.out3)
      if (ka <= 0) return
      c.save()
      c.translate(0, (1 - ka) * u * 4)
      m.alpha(ka)
      paper(c, x, y, W, H, u * 0.5, { tone: RICE, seed: 515 })
      seal(c, '句读', x + u * 5.4, y + u * 5.2, u * 4.6, { color: acc, style: 'bai', seed: 12 })
      text(c, m.s('src'), x + u * 9.4, y + u * 5.2, { size: u * 2.8, weight: 800, fam: 'kai', color: '#4A3A28', align: 'left', maxW: W - u * 14 })
      const gx = z.cx - gridW / 2
      const gy = y + u * 10
      for (let r = 0; r < rows; r++) {
        const ry = gy + r * (bs + gap)
        const cnt = Math.min(per, n - r * per)
        strokeRR(c, gx, ry, cnt * bs, bs, 0, rgba(acc, 0.55), Math.max(1, u * 0.2))
        for (let j = 1; j < cnt; j++) line(c, gx + j * bs, ry, gx + j * bs, ry + bs, rgba(acc, 0.35), Math.max(1, u * 0.12))
      }
      list.forEach((ch, i) => {
        const kk = m.k(0.35 + i * 0.045, 0.35, E.out2)
        if (kk <= 0) return
        const bx = gx + (i % per) * bs
        const by = gy + Math.floor(i / per) * (bs + gap)
        text(c, ch, bx + bs / 2, by + bs * 0.52, { size: bs * 0.66, weight: 700, fam: 'kai', color: INK, a: kk, shadow: kk < 1 ? rgba(INK, 0.4) : undefined, blur: (1 - kk) * bs * 0.2 })
      })
      const tMark = 0.55 + n * 0.045
      marks.forEach((mk, j) => {
        const kk = m.k(tMark + j * 0.28, 0.3, E.outBack)
        if (kk <= 0) return
        const bx = gx + (mk.i % per) * bs
        const by = gy + Math.floor(mk.i / per) * (bs + gap)
        const px = bx + bs * 0.9
        const py = by + bs * 0.86
        c.save()
        c.translate(px, py)
        c.scale(kk, kk)
        if (mk.ju) {
          c.strokeStyle = acc
          c.lineWidth = bs * 0.045
          circle(c, 0, 0, bs * 0.11)
          c.stroke()
        } else dot(c, 0, 0, bs * 0.075, acc)
        c.restore()
        shock(c, px, py, m.k(tMark + j * 0.28, 0.4), bs * 0.08, bs * 0.3, acc, Math.max(1, u * 0.15))
      })
      if (trans) {
        const kt = m.k(tMark + marks.length * 0.28 + 0.2, 0.9, E.lin)
        const ty = gy + rows * (bs + gap) + u * 3
        line(c, x + u * 5, ty - u * 0.5, x + u * 5 + (W - u * 10) * clamp(kt * 3), ty - u * 0.5, 'rgba(120,90,50,0.3)', Math.max(1, u * 0.12))
        text(c, '译', x + u * 5, ty + u * 2.6, { size: u * 2.2, weight: 900, color: acc, align: 'left', a: clamp(kt * 3) })
        para(c, trans, x + u * 9, ty + u * 2.6, { size: tfs, weight: 600, fam: 'kai', color: '#4A3A28', align: 'left', maxW: W - u * 14, lh: 1.6, reveal: kt })
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-this-day',
    name: '历史上的今天',
    cat: 'history',
    sec: 6.5,
    build: 3.4,
    note: '黄铜机械计数器：四个字轮从今年一路倒拨回那一年（越往低位转得越快，带一点拖影），咔哒停稳后下面滑出当天发生的事。每日历史 / 纪念日 / 「XX 年前的今天」用',
    params: [P.text('date', '日期', '10 月 1 日'), P.num('year', '那一年', 1949, 1, 9999, 1), P.num('now', '从哪年拨回', 2026, 1, 9999, 1), P.text('text', '事件', '中华人民共和国成立'), P.text('sub', '补充', '开国大典在北京天安门广场隆重举行'), P.accent('#C0262D')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#C0262D')
      const target = Math.round(clamp(m.n('year', 1949), 1, 9999))
      const from = Math.round(clamp(m.n('now', 2026), 1, 9999))
      const nd = Math.max(4, String(Math.max(target, from)).length)
      const dh = m.P ? u * 13 : u * 12
      const dw = dh * 0.66
      const gap = dh * 0.12
      const HW = nd * dw + (nd - 1) * gap + u * 18
      const HH = dh + u * 6
      const cx = z.cx
      const hy = m.P ? z.title - u * 2 : m.h * 0.3
      const ka = m.k(0, 0.45, E.outBack)
      if (ka <= 0) return
      const kr = m.k(0.6, 2.2, E.io3)
      const v = lerp(from, target, kr)
      const vPrev = lerp(from, target, m.k(0.6 - 0.04, 2.2, E.io3))
      const speed = Math.abs(v - vPrev) / 0.04
      const [sx, sy] = shakeAt(m.T, 2.8, u * 0.6, 0.3)
      c.save()
      c.translate(cx + sx, hy + HH / 2 + sy)
      c.scale(clamp(ka, 0, 1.1), clamp(ka, 0, 1.1))
      c.translate(-cx, -(hy + HH / 2))
      m.alpha(clamp(ka))
      // 日期签
      const dts = u * 2.4
      const dtxt = `${m.s('date')} · 历史上的今天`
      pill(c, dtxt, cx, hy - u * 3, { size: dts, bg: acc, color: '#FFF6E8', weight: 800, align: 'center', ls: u * 0.2 })
      // 黄铜外壳
      const x0 = cx - HW / 2
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x0, hy, HW, HH, u * 2, lin(c, 0, hy, 0, hy + HH, ['#F2D48C', '#B88A3E', '#7C5A24', '#C99C4E']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      strokeRR(c, x0 + u * 0.6, hy + u * 0.6, HW - u * 1.2, HH - u * 1.2, u * 1.6, 'rgba(255,240,200,0.45)', Math.max(1, u * 0.18))
      for (const [px, py] of [
        [x0 + u * 2.4, hy + u * 2.4],
        [x0 + HW - u * 2.4, hy + u * 2.4],
        [x0 + u * 2.4, hy + HH - u * 2.4],
        [x0 + HW - u * 2.4, hy + HH - u * 2.4]
      ] as Pt[]) {
        dot(c, px, py, u * 0.8, lin(c, px - u, py - u, px + u, py + u, ['#FBE7B0', '#7C5A24']))
        line(c, px - u * 0.5, py + u * 0.3, px + u * 0.5, py - u * 0.3, 'rgba(60,40,10,0.7)', Math.max(1, u * 0.15))
      }
      vcol(c, '公元', x0 + u * 6, hy + HH / 2 - u * 1.6, u * 2.6, { weight: 900, fam: 'kai', color: '#4A3210', step: u * 3.2 })
      text(c, '年', x0 + HW - u * 6, hy + HH / 2, { size: u * 3.6, weight: 900, fam: 'kai', color: '#4A3210' })
      // 字轮
      const wx0 = cx - (nd * dw + (nd - 1) * gap) / 2
      const wy = hy + (HH - dh) / 2
      for (let p = 0; p < nd; p++) {
        const pos = nd - 1 - p
        const wxp = wx0 + p * (dw + gap)
        fillRR(c, wxp - u * 0.4, wy - u * 0.4, dw + u * 0.8, dh + u * 0.8, u * 0.8, '#1A120A')
        clipRect(c, wxp, wy, dw, dh)
        c.fillStyle = lin(c, 0, wy, 0, wy + dh, ['#8C8579', '#F4EEE2', '#FFFFFF', '#F4EEE2', '#8C8579'])
        c.fillRect(wxp, wy, dw, dh)
        const pw = Math.pow(10, pos)
        const wv = v / pw
        const digit = Math.floor(wv) % 10
        // 里程表进位：高位只在所有低位都是 9、最低位从 9 转向 0 的那一格里跟着转
        const roll = pos === 0 ? fract(wv) : clamp((v % pw) - (pw - 1))
        const spd = speed / pw
        const blurA = clamp((spd - 6) / 20)
        const fsd = dh * 0.78
        for (let j = -1; j <= 1; j++) {
          const d = (((digit + j) % 10) + 10) % 10
          const py = wy + dh / 2 + (j - roll) * dh
          text(c, String(d), wxp + dw / 2, py + dh * 0.03, { size: fsd, weight: 800, fam: 'num', color: '#17120C', a: 1 - blurA * 0.55 })
          if (blurA > 0) {
            text(c, String(d), wxp + dw / 2, py - dh * 0.14, { size: fsd, weight: 800, fam: 'num', color: '#17120C', a: blurA * 0.25 })
            text(c, String(d), wxp + dw / 2, py + dh * 0.14, { size: fsd, weight: 800, fam: 'num', color: '#17120C', a: blurA * 0.25 })
          }
        }
        c.fillStyle = lin(c, 0, wy, 0, wy + dh, ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)'])
        c.fillRect(wxp, wy, dw, dh)
        c.restore()
        line(c, wxp, wy + dh / 2, wxp + dw, wy + dh / 2, 'rgba(0,0,0,0.12)', Math.max(1, u * 0.1))
      }
      sheen(c, x0, hy, HW, HH, m.k(2.9, 0.8, E.io2), u * 2, 'rgba(255,250,230,0.4)', 0.14)
      m.alpha(1)
      c.restore()
      // 事件卡
      const ke = m.k(2.95, 0.6, E.out3)
      if (ke > 0) {
        const ew = Math.min(z.W, Math.max(HW, u * 70))
        const efs = m.P ? u * 4.6 : u * 4.2
        const sub = m.s('sub')
        const eh = efs * 1.6 + (sub ? u * 6 : 0) + u * 5
        const ey = hy + HH + u * 3
        clipRect(c, cx - ew / 2 - u * 2, ey - u * 0.5, ew + u * 4, eh + u * 4)
        c.translate(0, (1 - ke) * -eh)
        m.alpha(ke)
        glass(c, cx - ew / 2, ey, ew, eh, u * 1.4, { a: 0.9 })
        fillRR(c, cx - ew / 2, ey, u * 0.7, eh, [u * 1.4, 0, 0, u * 1.4], acc)
        text(c, m.s('text'), cx, ey + u * 2.4 + efs * 0.75, { size: efs, weight: 900, color: '#FFFFFF', maxW: ew - u * 8 })
        if (sub) text(c, sub, cx, ey + u * 3.4 + efs * 1.6 + u * 2.2, { size: u * 2.5, weight: 600, color: 'rgba(255,255,255,0.75)', maxW: ew - u * 8 })
        c.restore()
        m.alpha(1)
      }
    }
  }),

  motion({
    id: 'hi-domino',
    name: '多米诺因果链',
    cat: 'history',
    sec: 7,
    build: 4.6,
    note: '一排越来越高的多米诺骨牌，每块下方写一个历史原因；手指一推，骨牌一块撞一块倒下（真实的旋转与倚靠角度），最后一块落地，上方砸出结果。讲「一连串原因导致了……」的因果链 / 蝴蝶效应 / 王朝由盛转衰',
    params: [P.text('items', '原因链（逗号分隔，3–6 个）', '均田制瓦解,府兵制崩溃,节度使坐大,安史之乱'), P.text('text', '最终结果', '唐朝由盛转衰'), P.accent('#C0262D')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#C0262D')
      const items = splitItems(m.s('items')).slice(0, 6)
      const n = items.length
      if (n < 2) return
      const g = 1.2
      const availW = m.P ? z.W - u * 4 : Math.min(z.W * 0.82, u * 130)
      const maxH = m.P ? u * 32 : u * 34
      let bracket = 0
      for (let i = 0; i < n; i++) bracket += 0.25 * Math.pow(g, i) + (i < n - 1 ? 0.55 * Math.pow(g, i) : 0)
      bracket += 0.95 * Math.pow(g, n - 1)
      const h0 = Math.min(availW / bracket, maxH / Math.pow(g, n - 1))
      const hs = items.map((_, i) => h0 * Math.pow(g, i))
      const ws = hs.map((h) => h * 0.25)
      const span = h0 * bracket
      const fy = m.P ? z.mid + u * 16 : m.h * 0.7
      const xs: number[] = []
      let px = z.cx - span / 2
      for (let i = 0; i < n; i++) {
        xs.push(px)
        px += ws[i] + (i < n - 1 ? 0.55 * hs[i] : 0)
      }
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      m.alpha(ka)
      // 时间轴：每块从直立倒到撞上下一块的时刻
      const T0: number[] = []
      const tau: number[] = []
      let tt = 1.15
      for (let i = 0; i < n; i++) {
        T0.push(tt)
        tau.push(0.3 * Math.sqrt(hs[i] / h0) * (i === n - 1 ? 1.7 : 1))
        tt += tau[i]
      }
      const own = (i: number): number => E.in2(clamp((m.T - T0[i]) / tau[i]))
      const hitA = hs.map((h, i) => (i < n - 1 ? Math.asin(clamp((0.55 * h) / h)) : Math.PI / 2))
      const restA = hs.map((h, i) => (i < n - 1 ? Math.acos(clamp(ws[i + 1] / h)) : Math.PI / 2))
      const ang: number[] = new Array(n).fill(0)
      for (let i = n - 1; i >= 0; i--) {
        const f = own(i)
        if (i === n - 1) {
          const land = clamp((m.T - T0[i] - tau[i]) / 0.25)
          ang[i] = f * (Math.PI / 2) - Math.sin(land * Math.PI) * 0.05
        } else if (f < 1) ang[i] = hitA[i] * f
        else {
          const prog = i + 1 === n - 1 ? ang[i + 1] / (Math.PI / 2) : (ang[i + 1] - 0) / restA[i + 1]
          ang[i] = lerp(hitA[i], restA[i], clamp(prog))
        }
      }
      // 地面：一道压暗的影带托住骨牌
      const gx0 = Math.max(z.L - u * 2, xs[0] - u * 5)
      const gx1 = Math.min(z.R + u * 2, xs[n - 1] + ws[n - 1] + hs[n - 1] + u * 3)
      c.fillStyle = lin(c, 0, fy - u * 2, 0, fy + u * 12, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0)'])
      c.fillRect(gx0 - u * 4, fy - u * 2, gx1 - gx0 + u * 8, u * 14)
      line(c, gx0, fy, gx1, fy, 'rgba(255,255,255,0.55)', Math.max(1, u * 0.3))
      // 推一下的手
      const kh = m.k(0.45, 0.5, E.out3)
      const kb = m.k(1.0, 0.25, E.in2)
      if (kh > 0 && m.T < T0[0] + 0.5) {
        const hx = xs[0] - u * 6 + kh * u * 2.4 + kb * u * 1.6
        icon(c, 'hand-finger', hx, fy - hs[0] * 0.8, u * 5, '#FFFFFF', { rot: Math.PI / 2, a: clamp(kh) * clamp((T0[0] + 0.5 - m.T) * 3), lw: 2 })
      }
      const NUM = '壹贰叁肆伍陆'
      for (let i = 0; i < n; i++) {
        const w = ws[i]
        const h = hs[i]
        c.save()
        c.translate(xs[i] + w, fy)
        c.rotate(ang[i])
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = u * 1.8
        c.shadowOffsetX = u * 0.4
        fillRR(c, -w, -h, w, h, w * 0.14, lin(c, -w, 0, 0, 0, ['#FFFDF7', '#EFE6D4', '#D2C4A8']))
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetX = 0
        strokeRR(c, -w + w * 0.09, -h + w * 0.09, w * 0.82, h - w * 0.18, w * 0.1, 'rgba(90,64,36,0.45)', Math.max(1, w * 0.03))
        line(c, -w * 0.8, -h / 2, -w * 0.2, -h / 2, 'rgba(60,40,20,0.55)', Math.max(1, w * 0.035))
        text(c, NUM[i] ?? String(i + 1), -w / 2, -h * 0.75, { size: w * 0.6, weight: 900, fam: 'kai', color: acc })
        const pips = i + 1
        for (let j = 0; j < pips; j++) {
          const col = j % 2
          const row = Math.floor(j / 2)
          const rowsN = Math.ceil(pips / 2)
          dot(c, -w / 2 + (pips === 1 ? 0 : (col - 0.5) * w * 0.36), -h * 0.25 + (row - (rowsN - 1) / 2) * w * 0.3, w * 0.075, '#1C1917')
        }
        c.restore()
      }
      // 地上的原因标注（交错两行，倒下也看得见）
      items.forEach((s, i) => {
        const kk = m.k(0.3 + i * 0.1, 0.4)
        const lx = xs[i] + ws[i] / 2
        const low = i % 2 === 1
        const ly = fy + (low ? u * 7.6 : u * 3.6)
        line(c, lx, fy + u * 0.8, lx, ly - u * 1.6, rgba('#FFFFFF', 0.35 * kk), Math.max(1, u * 0.12))
        const hit = m.T >= T0[i]
        const cs = m.P ? u * 3 : u * 2.7
        const cw = Math.min(u * 26, measure(c, s, { size: cs, weight: 800, fam: 'kai' }))
        const tx = clamp(lx, z.L + cw / 2, z.R - cw / 2)
        text(c, s, tx, ly, { size: cs, weight: 800, fam: 'kai', color: hit ? '#FFE3B0' : '#FFFFFF', a: kk, shadow: HALO, blur: u * 0.8, maxW: u * 26 })
      })
      // 结果
      const tEnd = T0[n - 1] + tau[n - 1]
      const kr = m.k(tEnd + 0.05, 0.5, E.outBack)
      if (kr > 0) {
        const ry = fy - hs[n - 1] - u * 9
        const rs = m.P ? u * 6.4 : u * 6
        const [sx, sy] = shakeAt(m.T, tEnd, u * 0.8, 0.3)
        c.save()
        c.translate(z.cx + sx, ry + sy)
        c.scale(clamp(kr, 0, 1.15), clamp(kr, 0, 1.15))
        const tw = measure(c, m.s('text'), { size: rs, weight: 900, fam: 'kai' })
        brush(c, -tw / 2 - u * 4, u * 0.4, tw / 2 + u * 4, -u * 0.4, rs * 1.5, m.k(tEnd, 0.35, E.out2), acc, 77)
        text(c, m.s('text'), 0, 0, { size: rs, weight: 900, fam: 'kai', color: '#FFFFFF', shadow: 'rgba(0,0,0,0.4)', blur: u, maxW: z.W - u * 8 })
        pill(c, '结果', -tw / 2 - u * 4, -rs * 1.05, { size: u * 2, bg: '#FFFFFF', color: acc, weight: 900, align: 'left' })
        c.restore()
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-lineage',
    name: '世系图',
    cat: 'history',
    sec: 7,
    build: 3.6,
    note: '族谱式的世系图：一代一行，直角连线一层层往下长出子嗣，主线（标 * 的那位）用朱红名牌连成一条继承线，左侧标「一世 / 二世…」。讲帝王传承 / 家族关系 / 门派师承用（写法：每代用 ； 分隔，同代用 , 分隔，名字前加 * 表示往下接的那一支）',
    params: [P.text('text', '标题', '明初帝系'), P.text('levels', '世系（；分代 ,分人 *主线）', '朱元璋；朱标,*朱棣,朱橚；*朱高炽,朱高煦,朱高燧；*朱瞻基'), P.accent('#B4232A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const levels = m
        .s('levels')
        .split(/[;；\n]+/)
        .map((s) =>
          s
            .split(/[,，、]+/)
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 5)
        )
        .filter((l) => l.length)
        .slice(0, 6)
      if (!levels.length) return
      const W = m.P ? z.W : Math.min(m.w * 0.6, u * 104)
      const rh = m.P ? u * 16 : u * 14
      const nh = m.P ? u * 6.8 : u * 6.2
      const H = u * 13 + levels.length * rh
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 9 : (m.h - H) / 2
      const ka = m.k(0, 0.45, E.out3)
      if (ka <= 0) return
      c.save()
      c.translate(0, (1 - ka) * u * 4)
      m.alpha(ka)
      paper(c, x, y, W, H, u * 0.5, { tone: AGED, seed: 616 })
      strokeRR(c, x + u, y + u, W - u * 2, H - u * 2, 0, 'rgba(92,62,30,0.55)', Math.max(1, u * 0.2))
      text(c, m.s('text'), z.cx, y + u * 5.4, { size: u * 3.6, weight: 900, fam: 'kai', color: '#2B1D10', ls: u * 0.6 })
      line(c, z.cx - u * 10, y + u * 8.4, z.cx + u * 10, y + u * 8.4, rgba(acc, 0.6), Math.max(1, u * 0.2))
      const ns = m.P ? u * 3.3 : u * 3.1
      type Node = { name: string; main: boolean; x: number; y: number; w: number }
      const rowsN: Node[][] = []
      let parentX = z.cx
      const innerL = x + u * 12
      const innerR = x + W - u * 4
      levels.forEach((lv, li) => {
        const items = lv.map((raw) => {
          const main = raw.startsWith('*')
          const name = raw.replace(/^\*/, '')
          return { name, main, w: measure(c, name, { size: ns, weight: 800, fam: 'kai' }) + u * 4, x: 0, y: y + u * 12 + li * rh + nh / 2 }
        })
        if (items.length === 1) items[0].main = true
        if (!items.some((it) => it.main)) items[0].main = true
        const gapX = u * 2.4
        const total = items.reduce((s, it) => s + it.w, 0) + gapX * (items.length - 1)
        let sx = clamp(parentX - total / 2, innerL, innerR - total)
        if (total > innerR - innerL) sx = innerL
        items.forEach((it) => {
          it.x = sx + it.w / 2
          sx += it.w + gapX
        })
        rowsN.push(items)
        parentX = items.find((it) => it.main)?.x ?? items[0].x
      })
      // 整棵树在版心里居中
      const all = rowsN.flat()
      const minX = Math.min(...all.map((it) => it.x - it.w / 2))
      const maxX = Math.max(...all.map((it) => it.x + it.w / 2))
      const shift = clamp((innerL + innerR) / 2 - (minX + maxX) / 2, innerL - minX, innerR - maxX)
      all.forEach((it) => (it.x += shift))
      rowsN.forEach((row, li) => {
        const t0 = 0.4 + li * 0.55
        text(c, `${cnCount(li + 1)}世`, x + u * 5.8, row[0].y, { size: u * 2.6, weight: 800, fam: 'kai', color: '#8A6A44', a: m.k(t0, 0.4) })
        if (li > 0) {
          const par = rowsN[li - 1].find((it) => it.main) ?? rowsN[li - 1][0]
          const kl = m.k(t0 - 0.25, 0.4, E.out2)
          const midY = par.y + nh / 2 + (rh - nh) / 2
          const col = 'rgba(92,62,30,0.75)'
          const lw = Math.max(1, u * 0.28)
          line(c, par.x, par.y + nh / 2, par.x, lerp(par.y + nh / 2, midY, clamp(kl * 2)), col, lw)
          if (kl > 0.5) {
            const kk = clamp(kl * 2 - 1)
            const lx = Math.min(...row.map((it) => it.x), par.x)
            const rx = Math.max(...row.map((it) => it.x), par.x)
            line(c, lerp(par.x, lx, kk), midY, lerp(par.x, rx, kk), midY, col, lw)
            row.forEach((it) => line(c, it.x, midY, it.x, lerp(midY, it.y - nh / 2, kk), col, lw))
          }
        }
        row.forEach((it, j) => {
          const kk = m.k(t0 + j * 0.08, 0.4, E.outBack)
          if (kk <= 0) return
          c.save()
          c.translate(it.x, it.y)
          c.scale(clamp(kk, 0, 1.1), clamp(kk, 0, 1.1))
          if (it.main) {
            fillRR(c, -it.w / 2, -nh / 2, it.w, nh, u * 0.6, lin(c, 0, -nh / 2, 0, nh / 2, [shade(acc, 0.12), shade(acc, -0.12)]))
            strokeRR(c, -it.w / 2 + u * 0.4, -nh / 2 + u * 0.4, it.w - u * 0.8, nh - u * 0.8, u * 0.4, rgba(GOLD, 0.9), Math.max(1, u * 0.15))
            text(c, it.name, 0, u * 0.1, { size: ns, weight: 800, fam: 'kai', color: '#FFF6E8' })
          } else {
            fillRR(c, -it.w / 2, -nh / 2, it.w, nh, u * 0.6, '#FBF6EA')
            strokeRR(c, -it.w / 2, -nh / 2, it.w, nh, u * 0.6, 'rgba(92,62,30,0.6)', Math.max(1, u * 0.18))
            text(c, it.name, 0, u * 0.1, { size: ns, weight: 700, fam: 'kai', color: '#2B1D10' })
          }
          c.restore()
        })
      })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-troops',
    name: '兵力对比',
    cat: 'history',
    sec: 7,
    build: 3.8,
    note: '两军对垒：左右各一面牙旗（旗上姓氏）、兵力数字滚动、按同一比例列出的步卒方阵（一个小兵代表多少一眼可比），中间双剑交锋，底部兵力比例条；最后在胜方盖上「以少胜多」之类的战果印。讲战役双方实力 / 以少胜多 / 势力对比',
    params: [
      P.text('text', '战役', '赤壁之战 · 公元 208 年'),
      P.text('lname', '左方', '曹操军'),
      P.text('lflag', '左旗字', '曹'),
      P.num('ln', '左方兵力', 20, 0, 9999, 0.1),
      P.text('rname', '右方', '孙刘联军'),
      P.text('rflag', '右旗字', '孙'),
      P.num('rn', '右方兵力', 5, 0, 9999, 0.1),
      P.text('unit', '单位', '万'),
      P.pick('win', '胜方', 'right', [['left', '左方'], ['right', '右方'], ['none', '不标']]),
      P.text('tag', '战果', '以少胜多'),
      P.accent('#B4232A')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const LC = '#2F4E86'
      const ln = Math.max(0, m.n('ln', 20))
      const rn = Math.max(0, m.n('rn', 5))
      const unit = m.s('unit')
      const W = m.P ? z.W : Math.min(z.W * 0.82, u * 130)
      const H = m.P ? u * 67 : u * 60
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 10 : (m.h - H) / 2
      const ka = m.k(0, 0.45, E.out3)
      if (ka <= 0) return
      c.save()
      m.alpha(ka)
      glass(c, x, y, W, H, u * 1.6, { a: 0.86, tint: '#16130F' })
      text(c, m.s('text'), z.cx, y + u * 5, { size: m.P ? u * 3.6 : u * 3.4, weight: 900, fam: 'kai', color: '#F5E7C8', ls: u * 0.4, maxW: W - u * 8 })
      const maxV = Math.max(ln, rn, 1e-6)
      const per = maxV / (m.P ? 25 : 30)
      const side = (isL: boolean): void => {
        const col = isL ? LC : acc
        const sx = isL ? x + W * 0.25 : x + W * 0.75
        const dir = isL ? -1 : 1
        const val = isL ? ln : rn
        const t0 = isL ? 0.3 : 0.5
        // 牙旗
        const kf = m.k(t0, 0.6, E.outBack)
        const poleX = sx + dir * W * 0.16
        const poleTop = y + u * 9
        const fh = m.P ? u * 11 : u * 10
        const fw = fh * 0.9
        if (kf > 0) {
          line(c, poleX, poleTop - u, poleX, poleTop + fh * 2.2, '#C9B08A', Math.max(1, u * 0.4))
          dot(c, poleX, poleTop - u * 1.2, u * 0.7, GOLD)
          c.save()
          c.translate(poleX, poleTop)
          c.scale(-dir * clamp(kf, 0, 1.1), 1)
          const wave = (t: number): number => Math.sin(m.t * 4 + t * 5 + (isL ? 0 : 2)) * fh * 0.05 * t
          c.beginPath()
          c.moveTo(0, 0)
          const teeth = 6
          for (let j = 0; j <= teeth; j++) {
            const tx = (j / teeth) * fw
            c.lineTo(tx, wave(j / teeth))
            if (j < teeth) c.lineTo(tx + fw / teeth / 2, -fh * 0.08 + wave((j + 0.5) / teeth))
          }
          c.lineTo(fw * 0.82, fh * 0.5 + wave(0.8))
          c.lineTo(fw, fh + wave(1))
          c.lineTo(0, fh)
          c.closePath()
          c.fillStyle = lin(c, 0, 0, fw, fh, [shade(col, 0.15), col, shade(col, -0.25)])
          c.fill()
          c.restore()
          const fc = isL ? m.s('lflag') : m.s('rflag')
          text(c, fc, poleX - dir * fw * 0.45, poleTop + fh * 0.5, { size: fh * 0.5, weight: 900, fam: 'kai', color: '#FFF6E8', a: clamp(kf) })
        }
        // 名称 + 兵力
        const ky = y + (m.P ? u * 13 : u * 12)
        const kv = m.k(t0 + 0.3, 1.2, E.out3)
        const nameS = m.P ? u * 3.3 : u * 3.1
        text(c, isL ? m.s('lname') : m.s('rname'), sx - dir * u * 4, ky, { size: nameS, weight: 800, fam: 'kai', color: '#FFFFFF', align: isL ? 'left' : 'right', a: m.k(t0, 0.4), maxW: W * 0.3 })
        const vs = fmtCount(val * kv, Number.isInteger(val) ? 0 : 1)
        const vfs = m.P ? u * 8 : u * 8.4
        const vw = text(c, vs, sx - dir * u * 4, ky + vfs * 0.95, { size: vfs, weight: 800, fam: 'num', color: isL ? '#9DB7E8' : '#FF8A80', align: isL ? 'left' : 'right', a: m.k(t0, 0.4) })
        text(c, unit, isL ? sx - dir * u * 4 + vw + u : sx - dir * u * 4 - vw - u, ky + vfs * 1.1, { size: u * 3, weight: 800, fam: 'kai', color: 'rgba(255,255,255,0.8)', align: isL ? 'left' : 'right', a: m.k(t0, 0.4) })
        // 方阵
        const cnt = Math.max(val > 0 ? 1 : 0, Math.round(val / per))
        const cols = m.P ? 5 : 6
        const gs = m.P ? u * 3.8 : u * 3.1
        const gx0 = sx - ((cols - 1) * gs * 1.15 + gs * 0.3) / 2
        const gy0 = ky + vfs * 2 + u * 3
        for (let j = 0; j < cnt; j++) {
          const r = Math.floor(j / cols)
          const cc = j % cols
          const kk = m.k(t0 + 0.4 + r * 0.12 + cc * 0.02, 0.35, E.out3)
          if (kk <= 0) continue
          const px = gx0 + cc * gs * 1.15 + (r % 2) * gs * 0.3
          const py = gy0 + r * gs * 1.25 + (1 - kk) * gs
          c.globalAlpha = m.A * ka * kk
          line(c, px + gs * 0.28, py - gs * 0.85, px + gs * 0.28, py + gs * 0.5, '#CBB48C', Math.max(1, gs * 0.07))
          c.fillStyle = '#E8DCC4'
          c.beginPath()
          c.moveTo(px + gs * 0.28, py - gs * 1.05)
          c.lineTo(px + gs * 0.36, py - gs * 0.82)
          c.lineTo(px + gs * 0.2, py - gs * 0.82)
          c.fill()
          dot(c, px, py - gs * 0.36, gs * 0.17, '#E8DCC4')
          fillRR(c, px - gs * 0.3, py - gs * 0.16, gs * 0.6, gs * 0.62, gs * 0.12, lin(c, 0, py - gs * 0.16, 0, py + gs * 0.46, [shade(col, 0.25), shade(col, -0.15)]))
        }
        m.alpha(ka)
      }
      side(true)
      side(false)
      // 交锋
      const ks = m.k(1.2, 0.5, E.outBack)
      if (ks > 0) {
        const cy = y + (m.P ? u * 26 : u * 22)
        rays(c, z.cx, cy, u * 3, u * 7 * clamp(ks), 12, m.t * 0.4, rgba(acc, 0.35))
        c.save()
        c.translate(z.cx, cy)
        c.scale(ks, ks)
        dot(c, 0, 0, u * 3.6, '#1A1612')
        c.strokeStyle = rgba(GOLD, 0.9)
        c.lineWidth = Math.max(1, u * 0.25)
        circle(c, 0, 0, u * 3.6)
        c.stroke()
        icon(c, 'swords', 0, 0, u * 4.2, '#FFF6E8', { lw: 2 })
        c.restore()
      }
      // 比例条
      const by = y + H - u * 7
      const bw = W - u * 12
      const bx = x + u * 6
      const kb = m.k(1.6, 1.0, E.io3)
      const share = ln + rn > 0 ? ln / (ln + rn) : 0.5
      fillRR(c, bx, by, bw, u * 1.6, u * 0.8, 'rgba(255,255,255,0.12)')
      fillRR(c, bx, by, bw * share * kb, u * 1.6, [u * 0.8, 0, 0, u * 0.8], LC)
      fillRR(c, bx + bw - bw * (1 - share) * kb, by, bw * (1 - share) * kb, u * 1.6, [0, u * 0.8, u * 0.8, 0], acc)
      const ratio = ln && rn ? (ln >= rn ? `${fmtCount(ln / rn)} : 1` : `1 : ${fmtCount(rn / ln)}`) : ''
      if (ratio) text(c, `兵力比 ${ratio}`, z.cx, by - u * 2.6, { size: u * 2.4, weight: 800, color: 'rgba(255,255,255,0.85)', a: kb })
      // 战果印
      const win = m.s('win')
      const tag = m.s('tag')
      if (win !== 'none' && tag) {
        const kt = m.k(3.0, 0.28, E.in2)
        if (kt > 0) {
          const wx = win === 'left' ? x + W * 0.27 : x + W * 0.73
          const wy = y + H * 0.62
          const ts = m.P ? u * 4.2 : u * 4.4
          const tw = measure(c, tag, { size: ts, weight: 900, fam: 'kai', ls: u * 0.4 }) + u * 4
          const [sx, sy] = shakeAt(m.T, 3.28, u * 0.6, 0.3)
          c.save()
          c.translate(wx + sx, wy + sy)
          c.rotate(-0.14)
          c.scale(lerp(1.8, 1, kt), lerp(1.8, 1, kt))
          c.globalAlpha = m.A * ka * kt * 0.92
          strokeRR(c, -tw / 2, -ts * 0.9, tw, ts * 1.8, u * 0.6, acc, u * 0.55)
          strokeRR(c, -tw / 2 + u * 0.8, -ts * 0.9 + u * 0.8, tw - u * 1.6, ts * 1.8 - u * 1.6, u * 0.4, acc, Math.max(1, u * 0.2))
          text(c, tag, 0, ts * 0.04, { size: ts, weight: 900, fam: 'kai', color: acc, ls: u * 0.4 })
          c.restore()
        }
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-museum',
    name: '文物展签',
    cat: 'history',
    sec: 6.5,
    build: 2.6,
    note: '博物馆展柜：文物照片在黑色展柜里被顶光一盏盏点亮（光锥、暗角），旁边米白展签依次写出等级标识、名称、英文名和「年代 / 材质 / 尺寸 / 馆藏」信息行。讲文物 / 逛博物馆 / 国宝档案用',
    params: [
      P.image('img', '文物照片'),
      P.text('level', '等级标识（可空）', '国家一级文物'),
      P.text('text', '名称', '后母戊鼎'),
      P.text('en', '英文名（可空）', 'Houmuwu Ding'),
      P.text('info', '信息（项:内容；…）', '年代:商代后期；材质:青铜；尺寸:通高 133 厘米 · 重 832.84 千克；馆藏:中国国家博物馆'),
      P.text('no', '展品编号', 'No. 0001'),
      P.accent('#B4232A')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const W = m.P ? z.W : Math.min(z.W * 0.8, u * 128)
      const dW = m.P ? W : W * 0.5
      const dH = m.P ? u * 40 : u * 52
      const lW = m.P ? W : W - dW - u * 3
      const rows = splitItems(m.s('info'))
        .map((s) => s.match(/^(.+?)[:：]\s*(.+)$/))
        .filter((mm): mm is RegExpMatchArray => Boolean(mm))
        .slice(0, 6)
      const lH = m.P ? u * 28 + rows.length * u * 4.6 : dH
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 12 : (m.h - dH) / 2
      const ka = m.k(0, 0.45, E.out3)
      if (ka <= 0) return
      c.save()
      m.alpha(ka)
      // 展柜
      const dx = x
      const dy = y
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      fillRR(c, dx, dy, dW, dH, u * 1.2, lin(c, 0, dy, 0, dy + dH, ['#17181C', '#0B0C0E']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      const kl = m.k(0.35, 0.5)
      const flick = kl < 1 ? (Math.sin(m.T * 60) > 0.2 ? 1 : 0.45) : 1
      const pad = u * 1.6
      c.save()
      fillRR(c, dx + pad, dy + pad, dW - pad * 2, dH - pad * 2, u * 0.8, '#000')
      c.clip()
      m.alpha(ka * kl * flick)
      photo(c, m.s('img'), dx + pad, dy + pad, dW - pad * 2, dH - pad * 2, u * 0.8, 36)
      const vcx = dx + dW / 2
      c.fillStyle = radial(c, vcx, dy + dH * 0.5, dW * 0.12, Math.max(dW, dH) * 0.62, ['rgba(0,0,0,0)', 'rgba(0,0,0,0.25)', 'rgba(0,0,0,0.85)'])
      c.fillRect(dx, dy, dW, dH)
      c.save()
      c.globalCompositeOperation = 'screen'
      c.beginPath()
      c.moveTo(vcx - dW * 0.06, dy)
      c.lineTo(vcx + dW * 0.06, dy)
      c.lineTo(vcx + dW * 0.42, dy + dH)
      c.lineTo(vcx - dW * 0.42, dy + dH)
      c.closePath()
      c.fillStyle = lin(c, 0, dy, 0, dy + dH, ['rgba(255,240,210,0.32)', 'rgba(255,240,210,0.06)', 'rgba(255,240,210,0)'])
      c.fill()
      c.restore()
      c.restore()
      m.alpha(ka)
      dot(c, vcx, dy + pad * 0.6, u * 0.6, rgba('#FFF4DA', kl))
      // 展签
      const lx = m.P ? x : dx + dW + u * 3
      const ly = m.P ? dy + dH + u * 2.4 : dy
      const ks = m.k(0.7, 0.55, E.out3)
      if (ks > 0) {
        c.save()
        c.translate((1 - ks) * u * 6, 0)
        m.alpha(ka * ks)
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u * 2
        fillRR(c, lx, ly, lW, lH, u * 0.5, '#F4F1EA')
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        const ix = lx + u * 4
        const iw = lW - u * 8
        let cy = ly + u * 5
        const lv = m.s('level')
        if (lv) {
          pill(c, lv, ix, cy, { size: u * 2, bg: acc, color: '#FFFFFF', weight: 800, r: u * 0.4, a: m.k(0.9, 0.4) })
          cy += u * 5.6
        } else cy += u * 1.4
        const ns = m.P ? u * 5.6 : u * 5.2
        text(c, m.s('text'), ix, cy, { size: ns, weight: 900, fam: 'serif', color: '#111111', align: 'left', maxW: iw, a: m.k(1.0, 0.5) })
        cy += ns * 0.95
        const en = m.s('en')
        if (en) {
          text(c, en, ix, cy, { size: u * 2.3, weight: 500, fam: 'en', italic: true, color: '#55534E', align: 'left', maxW: iw, a: m.k(1.1, 0.5) })
          cy += u * 3.4
        }
        line(c, ix, cy, ix + iw * m.k(1.2, 0.5, E.out2), cy, '#111111', Math.max(1, u * 0.22))
        cy += u * 4
        rows.forEach((r, i) => {
          const kk = m.k(1.35 + i * 0.14, 0.4)
          if (kk <= 0) return
          text(c, r[1].trim(), ix, cy + (1 - kk) * u, { size: u * 2.1, weight: 700, color: '#8A857B', align: 'left', a: kk, ls: u * 0.15 })
          text(c, r[2].trim(), ix + u * 9, cy + (1 - kk) * u, { size: u * 2.4, weight: 600, color: '#26241F', align: 'left', a: kk, maxW: iw - u * 9 })
          cy += u * 4.6
        })
        text(c, m.s('no'), lx + lW - u * 4, ly + lH - u * 3, { size: u * 1.9, weight: 700, fam: 'mono', color: '#9C978C', align: 'right', a: m.k(1.6, 0.5) })
        c.restore()
      }
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-rubbing',
    name: '碑帖拓片',
    cat: 'history',
    sec: 7,
    build: 3.2,
    note: '一幅装裱好的黑底白字拓片：墨包一下下「扑」上去，乌金墨色从右上往左下逐块拓出来，石面斑驳、界格隐约，碑字是石头本色的白；右上角一条题签写碑名与书家，左下一方收藏印。讲书法碑帖 / 石刻 / 古迹原文用',
    params: [P.text('text', '碑文', '维贞观六年孟夏之月皇帝避暑乎九成之宫此则随之仁寿宫也'), P.num('per', '每行字数', 6, 3, 12, 1), P.text('title', '题签', '九成宫醴泉铭 · 唐 欧阳询'), P.text('seal', '收藏印', '墨缘'), P.accent('#B4232A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const list = Array.from(bare(m.s('text'))).slice(0, 60)
      if (!list.length) return
      const per = Math.round(clamp(m.n('per', 6), 3, 12))
      const cols = Math.ceil(list.length / per)
      const W = m.P ? z.W * 0.88 : Math.min(m.w * 0.46, u * 84)
      const H = m.P ? u * 74 : u * 76
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 12 : (m.h - H) / 2
      const ka = m.k(0, 0.45, E.out3)
      if (ka <= 0) return
      c.save()
      m.alpha(ka)
      // 装裱：外层宣纸 + 一圈米色绫边
      paper(c, x, y, W, H, u * 0.4, { tone: RICE, seed: 727 })
      const bx = x + W * 0.07
      const by = y + H * 0.06
      const bw = W * 0.86
      const bh = H * 0.84
      fillRR(c, bx - u * 1.4, by - u * 1.4, bw + u * 2.8, bh + u * 2.8, 0, '#D9CFB8')
      strokeRR(c, bx - u * 1.4, by - u * 1.4, bw + u * 2.8, bh + u * 2.8, 0, 'rgba(120,96,60,0.45)', Math.max(1, u * 0.12))
      // 拓片（离屏：先画完整墨面和字，再用「扑墨」的圆点做遮罩）
      const fs = Math.min((bh * 0.86) / (per * 1.16), (bw * 0.86) / (cols * 1.32))
      const kd = m.k(0.45, 2.3, E.lin)
      // 完整的墨面 + 碑字只画一次缓存成图案；每帧只按「扑墨」圆点 clip 后贴一次
      const pat = staticPattern(c, 'hi-rubbing', `${list.join('')}|${per}|${Math.round(bw)}|${Math.round(bh)}|${u.toFixed(2)}`, bw, bh, (L) => {
        const R = rng(731)
        const pts: Pt[] = []
        const edge = (ax: number, ay: number, bx2: number, by2: number): void => {
          for (let i = 0; i < 14; i++) {
            const t = i / 14
            pts.push([lerp(ax, bx2, t) + (R() - 0.5) * u * 0.9, lerp(ay, by2, t) + (R() - 0.5) * u * 0.9])
          }
        }
        const e = u * 0.8
        edge(e, e, bw - e, e)
        edge(bw - e, e, bw - e, bh - e)
        edge(bw - e, bh - e, e, bh - e)
        edge(e, bh - e, e, e)
        L.beginPath()
        pts.forEach(([px, py], i) => (i ? L.lineTo(px, py) : L.moveTo(px, py)))
        L.closePath()
        L.fillStyle = lin(L, 0, 0, bw, bh, ['#1D1D1F', '#0E0E10', '#19191B'])
        L.fill()
        // 墨色不匀：大片淡斑 + 横向的拓包擦痕
        for (let i = 0; i < 140; i++) dot(L, R() * bw, R() * bh, u * (0.6 + R() * 3), `rgba(${80 + Math.floor(R() * 40)},${80 + Math.floor(R() * 40)},${82 + Math.floor(R() * 40)},${(0.025 + R() * 0.04).toFixed(3)})`)
        for (let i = 0; i < 26; i++) {
          const sy = R() * bh
          const sx = R() * bw
          line(L, sx, sy, sx + u * (3 + R() * 9), sy + (R() - 0.5) * u, 'rgba(120,120,124,0.06)', u * (0.4 + R() * 0.8))
        }
        const tW = cols * fs * 1.32
        const right = bw / 2 + tW / 2
        const top = (bh - per * fs * 1.16) / 2
        for (let j = 1; j < cols; j++) line(L, right - j * fs * 1.32, top - fs * 0.3, right - j * fs * 1.32, top + per * fs * 1.16 + fs * 0.1, 'rgba(230,224,210,0.1)', Math.max(1, u * 0.1))
        for (let j = 0; j < cols; j++) vcol(L, list.slice(j * per, (j + 1) * per).join(''), right - (j + 0.5) * fs * 1.32, top + fs * 0.6, fs, { weight: 700, fam: 'kai', color: '#E9E3D4', step: fs * 1.16 })
        // 石面风化：字上撒墨点、墨面撒白点
        for (let i = 0; i < 260; i++) dot(L, R() * bw, R() * bh, u * (0.08 + R() * 0.3), R() < 0.65 ? 'rgba(14,14,16,0.85)' : 'rgba(225,220,205,0.25)')
      })
      if (pat && kd > 0) {
        c.save()
        c.translate(bx, by)
        if (kd < 1) {
          const cell = u * 4.4
          const gcx = Math.ceil(bw / cell) + 1
          const gcy = Math.ceil(bh / cell) + 1
          c.beginPath()
          for (let gy = 0; gy < gcy; gy++) {
            for (let gx = 0; gx < gcx; gx++) {
              const order = (1 - gx / gcx) * 0.5 + (gy / gcy) * 0.5
              const t0 = order * 0.82 + hash(gx * 31 + gy, 5) * 0.12
              const kk = clamp((kd - t0) / 0.1)
              if (kk <= 0) continue
              const px = gx * cell + (hash(gx, gy) - 0.5) * cell * 0.4
              const py = gy * cell + (hash(gy, gx + 7) - 0.5) * cell * 0.4
              const r = cell * 0.98 * E.out2(kk)
              c.moveTo(px + r, py)
              c.arc(px, py, r, 0, TAU)
            }
          }
          c.clip()
        }
        c.fillStyle = pat
        c.fillRect(0, 0, bw, bh)
        c.restore()
      }
      {
        // 墨包的影子
        if (kd > 0 && kd < 1) {
          const order = kd / 0.94
          const px = bx + bw * (1 - clamp(order * 1.6 - 0.3)) * 0.9 + Math.sin(m.T * 18) * u
          const py = by + bh * clamp(order * 1.4 - 0.2) + Math.cos(m.T * 18) * u * 0.6
          glow(c, px, py, u * 6, '#000000', 0.35)
        }
      }
      // 题签 + 收藏印
      const kt = m.k(2.6, 0.5)
      const tsW = u * 4.6
      const tsH = Math.min(bh * 0.7, vlen(m.s('title')) * u * 2.6 + u * 3)
      const tsx = bx + bw - tsW - u * 1.6
      const tsy = by + u * 1.6
      m.alpha(ka * kt)
      fillRR(c, tsx, tsy, tsW, tsH, 0, '#F1E9D6')
      strokeRR(c, tsx, tsy, tsW, tsH, 0, 'rgba(120,90,50,0.6)', Math.max(1, u * 0.12))
      vcol(c, m.s('title').replace(/\s+/g, ''), tsx + tsW / 2, tsy + u * 2.2, u * 2.2, { weight: 800, fam: 'kai', color: '#2B1D10', step: u * 2.5 })
      m.alpha(ka)
      const ks = m.k(2.9, 0.22, E.in2)
      if (ks > 0) seal(c, m.s('seal'), bx + u * 4.5, by + bh + u * 0.2, u * 6 * lerp(1.5, 1, ks), { color: acc, style: 'bai', seed: 19, a: ks * 0.92 })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-old-photo',
    name: '泛黄老照片',
    cat: 'history',
    sec: 6.5,
    build: 2.2,
    note: '花边老照片：带波浪齿边的相纸斜着落下，画面从一片曝白里慢慢显影成棕褐色（自动去色 + 做旧暗角 + 跳动的胶片颗粒和划痕），底边手写年份地点。讲近代史 / 老城旧事 / 家族往事，放任何照片都会变成老照片',
    params: [P.image('img', '照片'), P.text('text', '手写题字', '一九三六年 · 北平'), P.text('sub', '小字（可空）', '摄于前门大街'), P.num('tilt', '倾斜（度）', -3, -12, 12, 0.5)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const W = m.P ? z.W * 0.84 : Math.min(m.w * 0.42, u * 80)
      const iw = W - u * 5.2
      const ih = iw * 0.72
      const H = ih + u * 15
      const cx = z.cx
      const cy = m.P ? z.title + H / 2 - u * 6 : m.h / 2
      const ka = m.k(0, 0.7, E.out3)
      if (ka <= 0) return
      const tilt = (m.n('tilt', -3) * Math.PI) / 180
      c.save()
      c.translate(cx, cy - (1 - ka) * u * 10)
      c.rotate(lerp(tilt - 0.12, tilt, ka))
      c.scale(lerp(1.08, 1, ka), lerp(1.08, 1, ka))
      m.alpha(clamp(ka * 1.6))
      // 花边相纸
      const x0 = -W / 2
      const y0 = -H / 2
      const per = u * 2.2
      const amp = u * 0.45
      c.beginPath()
      const sideTo = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number, first: boolean): void => {
        const len = Math.hypot(bx - ax, by - ay)
        const steps = Math.max(8, Math.round(len / (per / 6)))
        for (let i = 0; i <= steps; i++) {
          const t = i / steps
          const w = amp * (0.5 + 0.5 * Math.cos((t * len * TAU) / per))
          const px = lerp(ax, bx, t) + nx * w
          const py = lerp(ay, by, t) + ny * w
          if (first && i === 0) c.moveTo(px, py)
          else c.lineTo(px, py)
        }
      }
      sideTo(x0, y0, x0 + W, y0, 0, -1, true)
      sideTo(x0 + W, y0, x0 + W, y0 + H, 1, 0, false)
      sideTo(x0 + W, y0 + H, x0, y0 + H, 0, 1, false)
      sideTo(x0, y0 + H, x0, y0, -1, 0, false)
      c.closePath()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      c.fillStyle = lin(c, x0, y0, x0 + W, y0 + H, ['#F3EAD3', '#E6D7B6', '#D8C49B'])
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      // 去色 + 做旧（离屏）
      const px0 = x0 + u * 2.6
      const py0 = y0 + u * 2.6
      // 去色 + 棕褐 + 暗角 + 固定霉点是静态的：缓存成图案（图片加载完成后会重建一次）；颗粒、划痕、显影、闪烁每帧直接画在主画布上
      const img = m.s('img')
      const pat = staticPattern(c, 'hi-old-photo', `${img}|${motionPicture(img.trim()) ? 1 : 0}|${Math.round(iw)}|${Math.round(ih)}`, iw, ih, (L) => {
        photo(L, img, 0, 0, iw, ih, 0, 32)
        L.globalCompositeOperation = 'saturation'
        L.fillStyle = '#808080'
        L.fillRect(0, 0, iw, ih)
        L.globalCompositeOperation = 'multiply'
        L.fillStyle = '#E2BF8C'
        L.fillRect(0, 0, iw, ih)
        L.globalCompositeOperation = 'source-over'
        L.fillStyle = radial(L, iw / 2, ih / 2, Math.min(iw, ih) * 0.25, Math.max(iw, ih) * 0.72, ['rgba(40,22,8,0)', 'rgba(40,22,8,0.25)', 'rgba(30,16,6,0.7)'])
        L.fillRect(0, 0, iw, ih)
        for (let i = 0; i < 6; i++) dot(L, hash(i, 51) * iw, hash(i, 52) * ih, u * (0.15 + hash(i, 53) * 0.3), 'rgba(40,24,10,0.55)')
      })
      if (pat) {
        c.save()
        c.translate(px0, py0)
        c.beginPath()
        c.rect(0, 0, iw, ih)
        c.clip()
        c.fillStyle = pat
        c.fillRect(0, 0, iw, ih)
        // 胶片颗粒：两种颜色各合成一条路径
        const frame = Math.floor(m.t * 12)
        const R = rng(900 + frame)
        const dark = new Path2D()
        const lite = new Path2D()
        for (let i = 0; i < 160; i++) {
          const gx = R() * iw
          const gy = R() * ih
          const gr = u * (0.05 + R() * 0.14)
          const p = R() < 0.5 ? dark : lite
          p.moveTo(gx + gr, gy)
          p.arc(gx, gy, gr, 0, TAU)
        }
        c.fillStyle = 'rgba(30,18,8,0.35)'
        c.fill(dark)
        c.fillStyle = 'rgba(255,240,210,0.25)'
        c.fill(lite)
        const RS = rng(500 + Math.floor(m.t * 2))
        for (let i = 0; i < 2; i++) {
          const sx = RS() * iw
          line(c, sx, 0, sx + (RS() - 0.5) * u * 2, ih, 'rgba(255,245,225,0.28)', Math.max(1, u * 0.1))
        }
        // 显影：从曝白里慢慢出来
        const dev = m.k(0.5, 1.6, E.io2)
        c.fillStyle = `rgba(250,244,230,${(1 - dev).toFixed(3)})`
        c.fillRect(0, 0, iw, ih)
        const fl = 0.03 * Math.sin(m.t * 23) + 0.02 * Math.sin(m.t * 37)
        c.fillStyle = fl > 0 ? `rgba(255,248,230,${fl.toFixed(3)})` : `rgba(20,10,0,${(-fl).toFixed(3)})`
        c.fillRect(0, 0, iw, ih)
        c.restore()
      }
      strokeRR(c, px0, py0, iw, ih, 0, 'rgba(70,50,30,0.4)', Math.max(1, u * 0.12))
      const kt = m.k(1.6, 0.8, E.lin)
      text(c, typed(m.s('text'), kt), x0 + u * 3.4, y0 + H - u * 7.2, { size: u * 3.4, weight: 700, fam: 'kai', color: '#4A3420', align: 'left', maxW: W - u * 7 })
      text(c, m.s('sub'), x0 + W - u * 3.4, y0 + H - u * 3.6, { size: u * 2.1, weight: 600, fam: 'kai', color: '#7A6247', align: 'right', a: m.k(2.3, 0.5), maxW: W * 0.6 })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-dossier',
    name: '绝密档案',
    cat: 'history',
    sec: 7.5,
    build: 4,
    note: '牛皮纸档案袋：封口的绕线一圈圈解开、袋盖翻起，一页打字机文件从袋里抽出来，关键字段被黑条涂掉；随后「解密」红章砸下，黑条一条条退开露出真相。讲谍战 / 秘闻 / 「档案解密」式揭秘内容（** 包住的字一开始被涂黑）',
    params: [
      P.text('text', '文件标题', '关于“山鹰”行动的报告'),
      P.text('lines', '内容（；分行，**涂黑**）', '代号：**山鹰**；时间：1943 年 9 月；地点：**重庆 · 曾家岩**；任务：**护送密电码本出城**'),
      P.text('no', '档案编号', '渝密字第 0719 号'),
      P.text('tag', '解密章', '已解密'),
      P.accent('#B4232A')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const EW = m.P ? z.W * 0.84 : Math.min(m.w * 0.42, u * 76)
      const EH = EW * 0.5
      const ex = z.cx - EW / 2
      const ey = m.P ? z.mid - u * 2 : m.h * 0.56
      const DW = EW * 0.9
      const DH = EH * 1.25
      const ka = m.k(0, 0.45, E.out3)
      if (ka <= 0) return
      c.save()
      c.translate(0, (1 - ka) * u * 6)
      m.alpha(ka)
      const kUnwind = m.k(0.5, 0.7, E.io2)
      const kFlap = m.k(1.1, 0.45, E.io2)
      const kPull = m.k(1.5, 0.9, E.out3)
      // 翻起的袋盖（背面，在文件后面）
      const flapH = EH * 0.42
      if (kFlap > 0.5) {
        const f = (kFlap - 0.5) * 2
        c.fillStyle = lin(c, 0, ey - flapH * f, 0, ey, ['#B48A5A', '#9C7446'])
        c.beginPath()
        c.moveTo(ex, ey)
        c.lineTo(ex + EW * 0.12, ey - flapH * f)
        c.lineTo(ex + EW * 0.88, ey - flapH * f)
        c.lineTo(ex + EW, ey)
        c.closePath()
        c.fill()
      }
      // 文件
      const dx = z.cx - DW / 2
      const dy = ey + EH * 0.15 - kPull * DH * 0.86
      if (kPull > 0) {
        clipRect(c, ex - u * 4, ey - DH * 1.2, EW + u * 8, DH * 1.2 + EH * 0.5)
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = u * 2
        fillRR(c, dx, dy, DW, DH, u * 0.3, lin(c, 0, dy, 0, dy + DH, ['#FBF8F0', '#EFE9DA']))
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        const ix = dx + u * 3.2
        const iw = DW - u * 6.4
        text(c, '绝  密', ix, dy + u * 3.2, { size: u * 2.2, weight: 900, fam: 'serif', color: acc, align: 'left' })
        text(c, m.s('no'), dx + DW - u * 3.2, dy + u * 3.2, { size: u * 1.8, weight: 600, fam: 'serif', color: '#555048', align: 'right', maxW: iw * 0.6 })
        line(c, ix, dy + u * 5.4, ix + iw, dy + u * 5.4, 'rgba(40,36,30,0.6)', Math.max(1, u * 0.15))
        const ts = m.P ? u * 3.4 : u * 3.1
        text(c, m.s('text'), dx + DW / 2, dy + u * 9.4, { size: ts, weight: 900, fam: 'serif', color: '#1F1C18', maxW: iw })
        const lines = splitItems(m.s('lines')).slice(0, 6)
        const lsz = m.P ? u * 2.6 : u * 2.4
        const kUn = m.k(3.25, 1.0, E.io2)
        lines.forEach((ln, li) => {
          const ly = dy + u * 15 + li * lsz * 2
          let px = ix
          richParts(ln).forEach((p, pi) => {
            const w = measure(c, p.t, { size: lsz, weight: 600, fam: 'serif' })
            text(c, p.t, px, ly, { size: lsz, weight: p.hi ? 800 : 600, fam: 'serif', color: p.hi ? '#1F1C18' : '#3A352E', align: 'left' })
            if (p.hi) {
              const kk = clamp(kUn * (lines.length + 1) - li - pi * 0.3)
              const bw2 = (w + u * 0.8) * (1 - E.io2(kk))
              if (bw2 > 0.5) fillRR(c, px - u * 0.4 + (w + u * 0.8) - bw2, ly - lsz * 0.62, bw2, lsz * 1.24, u * 0.15, '#141210')
              else line(c, px, ly + lsz * 0.66, px + w, ly + lsz * 0.66, rgba(acc, 0.7), Math.max(1, u * 0.18))
            }
            px += w
          })
        })
        // 解密章
        const ks = m.k(2.9, 0.24, E.in2)
        if (ks > 0) {
          const tag = m.s('tag')
          const tsz = m.P ? u * 4.4 : u * 4
          const tw = measure(c, tag, { size: tsz, weight: 900, fam: 'kai', ls: u * 0.5 }) + u * 4
          const [sx, sy] = shakeAt(m.T, 3.14, u * 0.5, 0.3)
          c.save()
          c.translate(dx + DW * 0.74 + sx, dy + u * 21 + sy)
          c.rotate(-0.16)
          c.scale(lerp(1.7, 1, ks), lerp(1.7, 1, ks))
          c.globalAlpha = m.A * ka * ks * 0.9
          strokeRR(c, -tw / 2, -tsz * 0.85, tw, tsz * 1.7, u * 0.5, acc, u * 0.5)
          text(c, tag, 0, tsz * 0.04, { size: tsz, weight: 900, fam: 'kai', color: acc, ls: u * 0.5 })
          c.restore()
        }
        c.restore()
      }
      // 袋身（正面）
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 2.5
      c.shadowOffsetY = u * 0.8
      fillRR(c, ex, ey, EW, EH, [0, 0, u * 0.6, u * 0.6], lin(c, ex, ey, ex + EW, ey + EH, ['#CDA676', '#B88E5C', '#A57D4D']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      const R = rng(41)
      // 牛皮纸纤维
      for (let i = 0; i < 70; i++) {
        const fx = ex + R() * EW
        const fy2 = ey + R() * EH
        const a = R() * Math.PI
        const l = u * (0.8 + R() * 2.6)
        line(c, fx, fy2, fx + Math.cos(a) * l, fy2 + Math.sin(a) * l, R() < 0.5 ? 'rgba(90,60,30,0.12)' : 'rgba(255,235,200,0.12)', Math.max(1, u * 0.1))
      }
      text(c, '档 案 袋', ex + EW / 2, ey + EH * 0.7, { size: EH * 0.17, weight: 900, fam: 'kai', color: 'rgba(80,50,20,0.85)', ls: u * 0.8 })
      line(c, ex + EW * 0.22, ey + EH * 0.84, ex + EW * 0.78, ey + EH * 0.84, 'rgba(80,50,20,0.5)', Math.max(1, u * 0.14))
      text(c, m.s('no'), ex + EW / 2, ey + EH * 0.92, { size: EH * 0.065, weight: 700, fam: 'kai', color: 'rgba(80,50,20,0.75)', maxW: EW * 0.6 })
      // 袋上的「绝密」章
      c.save()
      c.translate(ex + EW * 0.84, ey + EH * 0.66)
      c.rotate(0.18)
      c.globalAlpha = m.A * ka * 0.85
      strokeRR(c, -EH * 0.17, -EH * 0.09, EH * 0.34, EH * 0.18, u * 0.3, acc, Math.max(1, u * 0.35))
      text(c, '绝密', 0, EH * 0.005, { size: EH * 0.1, weight: 900, fam: 'kai', color: acc, ls: u * 0.3 })
      c.restore()
      m.alpha(ka)
      // 未翻起的袋盖 + 绕线
      if (kFlap <= 0.5) {
        const f = 1 - kFlap * 2
        c.fillStyle = lin(c, 0, ey, 0, ey + flapH * f, ['#C49C6A', '#B08656'])
        c.beginPath()
        c.moveTo(ex, ey)
        c.lineTo(ex + EW, ey)
        c.lineTo(ex + EW * 0.88, ey + flapH * f)
        c.lineTo(ex + EW * 0.12, ey + flapH * f)
        c.closePath()
        c.fill()
        line(c, ex + EW * 0.12, ey + flapH * f, ex + EW * 0.88, ey + flapH * f, 'rgba(70,45,20,0.4)', Math.max(1, u * 0.15))
      }
      const b1x = z.cx
      const b1y = ey + flapH * 0.72
      const b2y = ey + flapH * 1.25
      if (kFlap <= 0.5) dot(c, b1x, b1y * (1 - kFlap * 2) + ey * kFlap * 2, u * 1.4, '#7A5530')
      dot(c, b1x, b2y, u * 1.4, '#7A5530')
      dot(c, b1x, b2y, u * 0.5, '#5A3B1C')
      const wind = 1 - kUnwind
      if (wind > 0.02 && kFlap <= 0.5) {
        c.strokeStyle = '#3E2A16'
        c.lineWidth = Math.max(1, u * 0.22)
        const turns = 2.5 * wind
        c.beginPath()
        for (let i = 0; i <= 40; i++) {
          const t = (i / 40) * turns * TAU
          const yy = lerp(b1y, b2y, (Math.sin(t) + 1) / 2)
          const xx = b1x + Math.sin(t * 2) * u * 1.6
          if (i) c.lineTo(xx, yy)
          else c.moveTo(xx, yy)
        }
        c.stroke()
      }
      // 垂下的线头
      c.strokeStyle = '#3E2A16'
      c.lineWidth = Math.max(1, u * 0.22)
      c.beginPath()
      c.moveTo(b1x, b2y)
      c.quadraticCurveTo(b1x + u * 3 * kUnwind, b2y + u * 4, b1x + u * (1 + 2.5 * kUnwind) + Math.sin(m.t * 2) * u * 0.4, b2y + u * (2 + 6 * kUnwind))
      c.stroke()
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-newspaper',
    name: '旧报纸头版',
    cat: 'history',
    sec: 6.5,
    build: 2.4,
    note: '老电影里的「报纸旋转飞来」：一张泛黄的民国报纸转着圈放大停在面前，报头、日期栏、特大号标题、副题、分栏正文和新闻照片（可换图）一应俱全，落定后红笔把标题圈了出来，镜头再慢慢推近。讲近代史大事件 / 「当年的报纸是这么写的」',
    params: [P.text('name', '报头', '申报'), P.text('date', '日期栏', '中华民国二十六年七月九日'), P.text('text', '头条标题', '卢沟桥事变爆发'), P.text('sub', '副题', '日军炮轰宛平县城 我守军奋起抵抗'), P.image('img', '新闻照片'), P.accent('#C0262D', '圈注颜色')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#C0262D')
      const PW = m.P ? z.W * 0.9 : Math.min(m.h * 0.62, u * 62)
      const PH = PW * 1.32
      const cx = z.cx
      const cy = m.P ? z.title + PH / 2 - u * 10 : m.h / 2
      const ks = m.k(0, 1.15, E.out3)
      if (ks <= 0) return
      const push = 1 + m.k(1.3, Math.max(1, m.D - 1.8), E.io2) * 0.04
      c.save()
      c.translate(cx, cy)
      c.rotate((1 - ks) * TAU * 3.25)
      const sc = lerp(0.04, 1, ks) * push
      c.scale(sc, sc)
      m.alpha(clamp(ks * 3))
      const x0 = -PW / 2
      const y0 = -PH / 2
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      c.fillStyle = lin(c, x0, y0, x0 + PW, y0 + PH, ['#EDE5CF', '#E3D8BC', '#D6C7A2'])
      c.fillRect(x0, y0, PW, PH)
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      c.fillStyle = lin(c, -PW * 0.04, 0, PW * 0.04, 0, ['rgba(90,70,40,0)', 'rgba(90,70,40,0.12)', 'rgba(90,70,40,0)'])
      c.fillRect(-PW * 0.04, y0, PW * 0.08, PH)
      const ink = '#1F1A14'
      const mx = x0 + PW * 0.05
      const mw = PW * 0.9
      // 报头
      const mh = PH * 0.15
      const my = y0 + PH * 0.035
      line(c, mx, my, mx + mw, my, ink, Math.max(1, PW * 0.006))
      line(c, mx, my + mh, mx + mw, my + mh, ink, Math.max(1, PW * 0.006))
      line(c, mx, my + mh + PW * 0.008, mx + mw, my + mh + PW * 0.008, ink, Math.max(1, PW * 0.002))
      text(c, m.s('name'), 0, my + mh * 0.52, { size: mh * 0.78, weight: 900, fam: 'kai', color: ink, ls: mh * 0.2, maxW: mw * 0.5 })
      const boxW = mw * 0.2
      strokeRR(c, mx, my + mh * 0.14, boxW, mh * 0.72, 0, ink, Math.max(1, PW * 0.002))
      para(c, m.s('date'), mx + boxW / 2, my + mh * 0.34, { size: PW * 0.022, weight: 700, fam: 'kai', color: ink, align: 'center', maxW: boxW * 0.86, lh: 1.35, lines: 3 })
      strokeRR(c, mx + mw - boxW, my + mh * 0.14, boxW, mh * 0.72, 0, ink, Math.max(1, PW * 0.002))
      para(c, '本埠新闻 日出一大张', mx + mw - boxW / 2, my + mh * 0.38, { size: PW * 0.022, weight: 700, fam: 'kai', color: ink, align: 'center', maxW: boxW * 0.8, lh: 1.35, lines: 2 })
      // 头条
      const hy = my + mh + PH * 0.075
      const hs = PW * 0.105
      const head = m.s('text')
      text(c, head, 0, hy, { size: hs, weight: 900, fam: 'serif', color: ink, maxW: mw, ls: hs * 0.05 })
      const hw = Math.min(mw, measure(c, head, { size: hs, weight: 900, fam: 'serif', ls: hs * 0.05 }))
      text(c, m.s('sub'), 0, hy + hs * 0.95, { size: PW * 0.038, weight: 800, fam: 'kai', color: '#3A3024', maxW: mw })
      line(c, mx, hy + hs * 1.42, mx + mw, hy + hs * 1.42, ink, Math.max(1, PW * 0.003))
      // 正文：四栏，第二、三栏上半是照片
      const by = hy + hs * 1.6
      const bh = y0 + PH * 0.95 - by
      const colW = mw / 4
      const R = rng(1937)
      for (let j = 0; j < 4; j++) {
        const cxj = mx + j * colW
        if (j > 0) line(c, cxj, by, cxj, by + bh, 'rgba(31,26,20,0.5)', Math.max(1, PW * 0.0015))
        const photoCol = j === 1 || j === 2
        let ly = by + PW * 0.02
        if (photoCol) ly += bh * 0.5
        if (j === 0 || j === 3) {
          text(c, j === 0 ? '前线急电' : '各界声援', cxj + colW / 2, ly + PW * 0.018, { size: PW * 0.03, weight: 900, fam: 'kai', color: ink })
          ly += PW * 0.05
        }
        while (ly < by + bh - PW * 0.01) {
          const lw2 = (colW - PW * 0.03) * (R() < 0.12 ? 0.55 : 0.92 + R() * 0.08)
          c.fillStyle = 'rgba(40,34,26,0.38)'
          c.fillRect(cxj + PW * 0.015, ly, lw2, PW * 0.007)
          ly += PW * 0.017
        }
      }
      const phx = mx + colW + PW * 0.012
      const phy = by + PW * 0.012
      const phw = colW * 2 - PW * 0.024
      const phh = bh * 0.42
      const L = layer('hi-newspaper', Math.max(1, phw * sc), Math.max(1, phh * sc))
      if (L && sc > 0.05) {
        L.save()
        L.scale(sc, sc)
        photo(L, m.s('img'), 0, 0, phw, phh, 0, 30)
        L.restore()
        L.globalCompositeOperation = 'saturation'
        L.fillStyle = '#808080'
        L.fillRect(0, 0, L.canvas.width, L.canvas.height)
        L.globalCompositeOperation = 'multiply'
        L.fillStyle = '#D9CBAE'
        L.fillRect(0, 0, L.canvas.width, L.canvas.height)
        L.globalCompositeOperation = 'source-over'
        c.drawImage(L.canvas, phx, phy, phw, phh)
      }
      strokeRR(c, phx, phy, phw, phh, 0, ink, Math.max(1, PW * 0.002))
      text(c, '图为前线守军', phx + phw / 2, phy + phh + PW * 0.025, { size: PW * 0.024, weight: 700, fam: 'kai', color: '#3A3024' })
      // 红笔圈标题
      const kc = m.k(1.45, 0.7, E.io2)
      if (kc > 0) scribbleRing(c, 0, hy, Math.min(hw / 2 + PW * 0.04, PW * 0.47), hs * 0.66, kc, rgba(acc, 0.85), PW * 0.008, 5)
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-coin',
    name: '方孔古钱',
    cat: 'history',
    sec: 6,
    build: 2.6,
    note: '一枚外圆内方的铜钱翻转着落下、弹两下停稳（钱孔是真透空的），正面钱文按对读或旋读排布，背面有月纹；铜绿斑驳、边郭隆起，落定后一道金光扫过，旁边写出钱名、朝代与一句话介绍。讲货币史 / 经济史 / 古代物价',
    params: [P.text('text', '钱文（4 字）', '开元通宝'), P.pick('order', '读法', 'dui', [['dui', '对读（上下右左）'], ['xuan', '旋读（上右下左）']]), P.text('era', '朝代', '唐 · 武德四年（621）始铸'), P.text('desc', '介绍', '开创「通宝」钱制，此后沿用一千三百年'), P.accent('#C9A55A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const R = m.P ? u * 19 : u * 18
      const cx = m.P ? z.cx : z.cx - u * 26
      const cy = m.P ? z.title + R - u * 2 : m.h * 0.46
      const kf = m.k(0, 1.25, E.lin)
      if (kf <= 0) return
      const fall = E.outBounce(clamp(m.T / 1.25))
      const yy = cy - (1 - fall) * u * 46
      const spin = (1 - E.out3(clamp(m.T / 1.35))) * TAU * 3
      const sx = Math.cos(spin)
      // 落地的影子
      c.fillStyle = radial(c, cx, cy + R * 1.08, 0, R, [`rgba(0,0,0,${(0.45 * fall).toFixed(3)})`, 'rgba(0,0,0,0)'])
      c.save()
      c.translate(cx, cy + R * 1.08)
      c.scale(1, 0.18)
      c.translate(-cx, -(cy + R * 1.08))
      c.fillRect(cx - R, cy + R * 0.08, R * 2, R * 2)
      c.restore()
      const squash = m.T > 0.4 && m.T < 1.3 ? 1 - Math.max(0, Math.sin(clamp((m.T - 0.45) / 0.85) * Math.PI * 3)) * 0.03 : 1
      c.save()
      c.translate(cx, yy)
      c.scale(Math.max(0.04, Math.abs(sx)), squash)
      const front = sx >= 0
      const hole = R * 0.19
      // 钱身（外圆 + 方孔，evenodd 让钱孔真的透空）
      const body = (): void => {
        c.beginPath()
        c.arc(0, 0, R, 0, TAU)
        c.rect(-hole, -hole, hole * 2, hole * 2)
      }
      // 钱地（略低、颜色深一点）
      body()
      c.fillStyle = lin(c, -R, -R, R, R, ['#C3924F', '#8E5D2B', '#64401D', '#86562A'])
      c.fill('evenodd')
      // 外郭、内郭（隆起、受光亮）
      const rimFill = lin(c, -R, -R, R, R, ['#F3CF8E', '#BE8A4B', '#7D5126', '#B47E44'])
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      c.arc(0, 0, R * 0.85, 0, TAU, true)
      c.fillStyle = rimFill
      c.fill()
      const ih = hole + R * 0.075
      c.beginPath()
      c.rect(-ih, -ih, ih * 2, ih * 2)
      c.rect(-hole, -hole, hole * 2, hole * 2)
      c.fill('evenodd')
      c.strokeStyle = 'rgba(50,25,8,0.55)'
      c.lineWidth = R * 0.02
      circle(c, R * 0.01, R * 0.012, R * 0.85)
      c.stroke()
      c.strokeRect(-ih + R * 0.008, -ih + R * 0.01, ih * 2, ih * 2)
      c.strokeStyle = 'rgba(255,236,190,0.6)'
      c.lineWidth = R * 0.016
      c.beginPath()
      c.arc(0, 0, R * 0.985, Math.PI * 1.05, Math.PI * 1.7)
      c.stroke()
      // 铜绿：沿着边郭和钱孔一簇簇长
      c.save()
      body()
      c.clip('evenodd')
      const P0 = rng(621)
      for (let i = 0; i < 70; i++) {
        const nearHole = P0() < 0.35
        const a = P0() * TAU
        const r = nearHole ? R * (0.26 + P0() * 0.14) : R * (0.74 + P0() * 0.24)
        const cl = P0() < 0.5 ? '#3AA58C' : '#6E9C7A'
        dot(c, Math.cos(a) * r, Math.sin(a) * r, R * (0.012 + P0() * 0.04), rgba(cl, 0.14 + P0() * 0.26))
      }
      c.restore()
      if (front) {
        const chs = Array.from(m.s('text')).slice(0, 4)
        const xuan = m.s('order') === 'xuan'
        const posD: Pt[] = [
          [0, -1],
          [0, 1],
          [1, 0],
          [-1, 0]
        ]
        const posX: Pt[] = [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0]
        ]
        const pos = xuan ? posX : posD
        chs.forEach((ch, i) => {
          const [px, py] = pos[i]
          const r = R * 0.58
          text(c, ch, px * r + R * 0.018, py * r + R * 0.022, { size: R * 0.34, weight: 900, fam: 'kai', color: 'rgba(45,22,6,0.75)' })
          text(c, ch, px * r - R * 0.006, py * r - R * 0.008, { size: R * 0.34, weight: 900, fam: 'kai', color: 'rgba(255,238,200,0.7)' })
          text(c, ch, px * r, py * r, { size: R * 0.34, weight: 900, fam: 'kai', color: '#DDB16C' })
        })
      } else {
        c.strokeStyle = '#F6D79A'
        c.lineWidth = R * 0.05
        c.beginPath()
        c.arc(0, -R * 0.36, R * 0.2, Math.PI * 0.15, Math.PI * 0.85)
        c.stroke()
      }
      c.restore()
      // 落定后的扫光
      const kg = m.k(1.5, 0.8, E.io2)
      if (kg > 0 && kg < 1) {
        c.save()
        c.beginPath()
        c.arc(cx, cy, R, 0, TAU)
        c.rect(cx - hole, cy - hole, hole * 2, hole * 2)
        c.clip('evenodd')
        c.globalCompositeOperation = 'lighter'
        sheen(c, cx - R, cy - R, R * 2, R * 2, kg, 0, 'rgba(255,230,170,0.5)', 0.18)
        c.restore()
        sparkle(c, cx + R * 0.6, cy - R * 0.7, u * 2.2 * bell(kg), '#FFF4D6', bell(kg))
      }
      // 文字
      const kt = m.k(1.6, 0.6, E.out3)
      if (kt > 0) {
        const tx = m.P ? z.cx : cx + R + u * 7
        const ty = m.P ? cy + R + u * 9 : cy - u * 6
        const al: CanvasTextAlign = m.P ? 'center' : 'left'
        const maxW = m.P ? z.W : z.R - tx
        c.save()
        c.translate(m.P ? 0 : (1 - kt) * u * 4, m.P ? (1 - kt) * u * 3 : 0)
        m.alpha(kt)
        text(c, m.s('text'), tx, ty, { size: u * 7, weight: 900, fam: 'kai', color: '#FFFFFF', align: al, ls: u * 0.8, shadow: HALO, blur: u, maxW })
        text(c, m.s('era'), tx, ty + u * 6.6, { size: u * 2.8, weight: 800, color: acc, align: al, shadow: HALO, blur: u * 0.6, maxW })
        text(c, m.s('desc'), tx, ty + u * 11, { size: u * 2.5, weight: 600, color: 'rgba(255,255,255,0.86)', align: al, shadow: HALO, blur: u * 0.6, maxW })
        c.restore()
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-ink-chapter',
    name: '水墨章节标题',
    cat: 'history',
    sec: 5.5,
    build: 2.2,
    note: '纪录片式章节页：上下电影黑边推入，底部两层水墨远山从雾里浮起，一笔浓墨横扫过画面（起笔圆钝、收笔飞白），白色楷书标题在墨迹上逐字晕开，左侧竖排章节号，右端一方朱印。历史纪录片 / 人物传记分章节、开篇大标题',
    params: [P.text('chapter', '章节', '第三章'), P.text('text', '标题', '玄武门之变'), P.text('sub', '副题', '武德九年 · 六月初四'), P.text('seal', '印文', '史'), P.flag('bars', '电影黑边', true), P.accent('#B4232A', '印色')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const ka = m.k(0, 0.6, E.out3)
      if (ka <= 0) return
      // 电影黑边
      if (m.b('bars', true)) {
        const bh = h * (m.P ? 0.07 : 0.1) * E.out3(m.k(0, 0.6))
        c.fillStyle = '#000000'
        c.fillRect(0, 0, w, bh)
        c.fillRect(0, h - bh, w, bh)
      }
      // 水墨远山（两层，雾气往下淡掉）
      const km = m.k(0.1, 1.4, E.out2)
      const mBase = m.P ? z.bottom : h * 0.9
      const layers: Array<[number, number, number, number]> = [
        [0.2, 0.5, 3.1, 0.28],
        [0.12, 0.68, 7.3, 0.42]
      ]
      layers.forEach(([amp, alpha, seed, rise], li) => {
        const top = mBase - h * amp - (1 - km) * h * 0.05 * (li + 1)
        c.beginPath()
        c.moveTo(0, mBase + h * 0.05)
        for (let i = 0; i <= 64; i++) {
          const v = i / 64
          const ridge = Math.sin(v * 6.3 + seed) * 0.35 + Math.sin(v * 13.7 + seed * 2) * 0.18 + Math.sin(v * 2.4 + seed) * 0.47
          c.lineTo(w * v, top + h * amp * (0.5 - ridge * 0.5) * 0.9)
        }
        c.lineTo(w, mBase + h * 0.05)
        c.closePath()
        c.fillStyle = lin(c, 0, top, 0, mBase + h * rise * 0.1, [rgba('#1A1A1C', alpha * km), rgba('#1A1A1C', alpha * 0.35 * km), 'rgba(26,26,28,0)'])
        c.fill()
      })
      // 浓墨一笔
      const ty = m.P ? z.title + u * 6 : h * 0.46
      const fs = m.P ? u * 9.6 : u * 10
      const title = m.s('text')
      const tw = Math.min(z.W * 0.86, measure(c, title, { size: fs, weight: 900, fam: 'kai', ls: fs * 0.12 }))
      const sx0 = z.cx - tw / 2 - fs * 1.6
      const sx1 = z.cx + tw / 2 + fs * 1.8
      const kb = m.k(0.35, 0.55, E.out2)
      brush(c, Math.max(z.L - u * 2, sx0), ty + fs * 0.08, Math.min(z.R + u * 2, sx1), ty - fs * 0.08, fs * 1.75, kb, '#0F0F10', 13)
      // 起笔处溅出的墨点
      const R0 = rng(23)
      const kk0 = clamp(kb * 3 - 0.3)
      for (let i = 0; i < 7; i++) {
        const px = Math.max(z.L * 0.5, sx0 + fs * 0.3 + (R0() - 0.65) * fs * 1.4)
        const py = ty + (R0() - 0.5) * fs * 2.2
        dot(c, px, py, fs * (0.02 + R0() * 0.045) * kk0, rgba('#0F0F10', 0.9))
      }
      chars(c, title, z.cx, ty, { size: fs, weight: 900, fam: 'kai', color: '#FFFFFF', ls: fs * 0.12, maxW: z.W * 0.86 }, (i, n) => {
        const kk = m.k(0.6 + (i / Math.max(1, n)) * 0.6, 0.5, E.out2)
        return kk > 0 ? { a: kk, s: lerp(1.12, 1, kk) } : null
      })
      // 章节号（竖排）+ 副题 + 印
      const kc = m.k(0.9, 0.5)
      const chap = m.s('chapter')
      if (chap) {
        const cs = m.P ? u * 2.6 : u * 2.4
        const cx0 = Math.max(z.L + cs, sx0 + fs * 0.25)
        line(c, cx0, ty - fs * 1.35, cx0, ty - fs * 1.35 + u * 3 * kc, 'rgba(255,255,255,0.7)', Math.max(1, u * 0.2))
        vcol(c, chap, cx0, ty - fs * 1.35 + u * 5, cs, { weight: 800, fam: 'kai', color: '#FFFFFF', a: kc, shadow: HALO, blur: u * 0.6, step: cs * 1.15 })
      }
      text(c, m.s('sub'), z.cx, ty + fs * 1.25, { size: m.P ? u * 2.8 : u * 2.6, weight: 700, color: '#FFFFFF', ls: u * 0.8, a: m.k(1.1, 0.6), shadow: HALO, blur: u, maxW: z.W })
      const ks = m.k(1.3, 0.22, E.in2)
      if (ks > 0) seal(c, m.s('seal'), Math.min(z.R - u * 3, z.cx + tw / 2 + fs * 0.9), ty - fs * 0.5, fs * 0.62 * lerp(1.6, 1, ks), { color: acc, style: 'bai', seed: 29, a: ks * 0.95, rot: 0.05 })
      void ka
    }
  }),

  motion({
    id: 'hi-memorial',
    name: '奏折朱批',
    cat: 'history',
    sec: 7.5,
    build: 4.4,
    note: '清宫奏折：明黄封面的折子一折一折往左拉开（折痕明暗交替、朱丝栏竖格），竖排写出奏事内容，最后皇帝的朱笔批语一个字一个字落在留白处，墨色未干还带着晕。讲清史 / 皇帝批阅 / 搞笑「朕知道了」都好用（正文空格分列）',
    params: [P.text('text', '奏事内容（空格分列）', '奏为恭报秋收分数事 窃查本年雨水调匀 各属秋禾俱获丰稔 合境安堵 理合恭折具奏 伏乞皇上圣鉴'), P.text('pi', '朱批', '知道了'), P.text('cover', '封面字', '奏'), P.accent('#C8161D', '朱批色')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#C8161D')
      const colsTxt = m
        .s('text')
        .split(/[\s/／|]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15)
      const perPanel = 3
      const nText = Math.max(1, Math.ceil(colsTxt.length / perPanel))
      const n = 1 + nText + 1
      const W = m.P ? z.W : Math.min(z.W * 0.8, u * 130)
      const pw = W / n
      const ph = m.P ? Math.min(u * 56, pw * 3.6) : Math.min(u * 60, pw * 3.4)
      const right = z.cx + W / 2
      const y = m.P ? z.title - u * 8 : (m.h - ph) / 2
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      c.save()
      m.alpha(ka)
      const longest = Math.max(4, ...colsTxt.map((s) => vlen(s)))
      const fs = Math.min(pw / (perPanel * 1.5), (ph - u * 9) / (longest * 1.12))
      const tOpen = (i: number): number => 0.45 + i * 0.32
      // 从左往右画（左边的折页压在右边下面）
      for (let i = n - 1; i >= 0; i--) {
        const k = i === 0 ? 1 : m.k(tOpen(i), 0.36, E.io2)
        if (k <= 0) continue
        const xr = right - i * pw
        const wk = pw * k
        const xl = xr - wk
        const even = i % 2 === 0
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = u * 1.6
        c.shadowOffsetY = u * 0.5
        if (i === 0) fillRR(c, xl, y, wk, ph, [0, u * 0.4, u * 0.4, 0], lin(c, xl, 0, xr, 0, ['#D9A53E', '#F0C866', '#E2B04C']))
        else fillRR(c, xl, y, wk, ph, i === n - 1 ? [u * 0.4, 0, 0, u * 0.4] : 0, lin(c, xl, 0, xr, 0, even ? ['#F7F1E1', '#EDE4CE'] : ['#E9E0C9', '#F6EFDD']))
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        // 折痕
        line(c, xr, y, xr, y + ph, even ? 'rgba(90,70,40,0.25)' : 'rgba(255,255,255,0.5)', Math.max(1, u * 0.14))
        if (k < 1) continue
        if (i === 0) {
          const cv = m.s('cover')
          strokeRR(c, xl + pw * 0.2, y + ph * 0.1, pw * 0.6, ph * 0.8, 0, 'rgba(120,70,10,0.45)', Math.max(1, u * 0.15))
          text(c, cv, xl + pw / 2, y + ph * 0.24, { size: pw * 0.42, weight: 900, fam: 'kai', color: '#7A3E0E', maxW: pw * 0.5 })
          continue
        }
        // 朱丝栏
        for (let j = 1; j < perPanel; j++) line(c, xl + (pw * j) / perPanel, y + u * 3, xl + (pw * j) / perPanel, y + ph - u * 3, 'rgba(200,40,30,0.18)', Math.max(1, u * 0.1))
        line(c, xl + u * 0.6, y + u * 3, xr - u * 0.6, y + u * 3, 'rgba(200,40,30,0.22)', Math.max(1, u * 0.1))
        line(c, xl + u * 0.6, y + ph - u * 3, xr - u * 0.6, y + ph - u * 3, 'rgba(200,40,30,0.22)', Math.max(1, u * 0.1))
        if (i <= nText) {
          const kt = m.k(tOpen(i) + 0.3, 0.5)
          for (let j = 0; j < perPanel; j++) {
            const s = colsTxt[(i - 1) * perPanel + j]
            if (!s) continue
            vcol(c, s, xr - (pw * (j + 0.5)) / perPanel, y + u * 4.4 + fs * 0.6, fs, { weight: 700, fam: 'kai', color: '#231A10', a: kt, step: fs * 1.12 })
          }
        }
      }
      // 朱批：留白的最后一折上，一个字一个字落笔
      const tPi = tOpen(n - 1) + 0.55
      const pi = Array.from(m.s('pi').replace(/\s+/g, '')).slice(0, 6)
      const lx = right - n * pw
      const ps = Math.min(pw * 0.62, (ph - u * 10) / Math.max(1, pi.length * 1.08))
      pi.forEach((ch, i) => {
        const kk = m.k(tPi + i * 0.38, 0.32, E.out2)
        if (kk <= 0) return
        const cy = y + u * 5 + ps * 0.6 + i * ps * 1.08
        const cxp = lx + pw / 2 + Math.sin(i * 1.7) * pw * 0.04
        c.save()
        c.translate(cxp, cy)
        c.rotate(-0.04 + i * 0.03)
        c.scale(lerp(1.25, 1, kk), lerp(1.25, 1, kk))
        text(c, ch, 0, 0, { size: ps, weight: 900, fam: 'kai', color: acc, a: kk, shadow: rgba(acc, 0.55), blur: (1 - kk) * ps * 0.3 + ps * 0.04 })
        c.restore()
        if (kk > 0.6) dot(c, cxp + ps * 0.42, cy + ps * 0.4, ps * 0.035, rgba(acc, 0.7))
      })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'hi-sundial',
    name: '日晷时辰',
    cat: 'history',
    sec: 6,
    build: 2.8,
    note: '石质日晷：盘面一圈十二时辰与九十六刻刻度，晷针的影子从卯时（日出）扫到指定时辰，该时辰的扇区亮起，旁边写出时辰名、对应的现代时间、古称（日中、黄昏、人定……）和一句注解。讲古人计时 / 「午时三刻」这类时间概念',
    params: [
      P.pick('hour', '时辰', '6', [
        ['0', '子时 23–1 点'],
        ['1', '丑时 1–3 点'],
        ['2', '寅时 3–5 点'],
        ['3', '卯时 5–7 点'],
        ['4', '辰时 7–9 点'],
        ['5', '巳时 9–11 点'],
        ['6', '午时 11–13 点'],
        ['7', '未时 13–15 点'],
        ['8', '申时 15–17 点'],
        ['9', '酉时 17–19 点'],
        ['10', '戌时 19–21 点'],
        ['11', '亥时 21–23 点']
      ]),
      P.text('text', '注解', '日上中天，一天中阳气最盛'),
      P.accent('#C9A55A')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const ALIAS = ['夜半', '鸡鸣', '平旦', '日出', '食时', '隅中', '日中', '日昳', '晡时', '日入', '黄昏', '人定']
      const hi = Math.round(clamp(Number(m.s('hour', '6')) || 0, 0, 11))
      const R = m.P ? u * 24 : u * 23
      const cx = m.P ? z.cx : z.cx - u * 24
      const cy = m.P ? z.title + R - u * 2 : m.h * 0.48
      const ka = m.k(0, 0.6, E.outBack)
      if (ka <= 0) return
      const ang = (i: number): number => Math.PI / 2 + (i * TAU) / 12
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(ka, 0, 1.1), clamp(ka, 0, 1.1))
      m.alpha(clamp(ka))
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      dot(c, 0, 0, R, radial(c, -R * 0.3, -R * 0.35, R * 0.1, R * 1.2, ['#E8E2D4', '#C9C0AE', '#9F9683']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      const SR = rng(77)
      for (let i = 0; i < 60; i++) {
        const a = SR() * TAU
        const r = R * Math.sqrt(SR())
        dot(c, Math.cos(a) * r, Math.sin(a) * r, R * (0.004 + SR() * 0.01), 'rgba(80,72,60,0.25)')
      }
      ring(c, 0, 0, R * 0.96, 1, R * 0.02, 'rgba(70,60,45,0.6)')
      ring(c, 0, 0, R * 0.72, 1, R * 0.012, 'rgba(70,60,45,0.45)')
      ring(c, 0, 0, R * 0.5, 1, R * 0.01, 'rgba(70,60,45,0.4)')
      // 当前时辰扇区
      const kh = m.k(1.9, 0.5)
      if (kh > 0) {
        c.beginPath()
        c.arc(0, 0, R * 0.95, ang(hi) - Math.PI / 12, ang(hi) + Math.PI / 12)
        c.arc(0, 0, R * 0.5, ang(hi) + Math.PI / 12, ang(hi) - Math.PI / 12, true)
        c.closePath()
        c.fillStyle = rgba(acc, 0.32 * kh)
        c.fill()
      }
      // 晷影：从卯时扫到目标时辰（画在刻度和字下面，字不会被挡）
      let target = ang(hi)
      while (target < ang(3)) target += TAU
      const kS = m.k(0.6, 1.3, E.io3)
      const sa = lerp(ang(3), target, kS)
      c.save()
      c.rotate(sa)
      c.shadowColor = 'rgba(20,15,10,0.5)'
      c.shadowBlur = R * 0.05
      c.beginPath()
      c.moveTo(0, -R * 0.035)
      c.lineTo(R * 0.86, -R * 0.006)
      c.lineTo(R * 0.86, R * 0.006)
      c.lineTo(0, R * 0.035)
      c.closePath()
      c.fillStyle = 'rgba(30,24,18,0.55)'
      c.fill()
      c.restore()
      for (let i = 0; i < 96; i++) {
        const a = Math.PI / 2 + ((i - 4) * TAU) / 96
        const major = i % 8 === 0
        const mid = i % 4 === 0
        const r0 = R * (major ? 0.72 : mid ? 0.86 : 0.9)
        c.strokeStyle = major ? 'rgba(60,50,35,0.75)' : 'rgba(60,50,35,0.45)'
        c.lineWidth = Math.max(1, R * (major ? 0.012 : 0.006))
        c.beginPath()
        c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
        c.lineTo(Math.cos(a) * R * 0.95, Math.sin(a) * R * 0.95)
        c.stroke()
      }
      for (let i = 0; i < 12; i++) {
        const a = ang(i)
        const on = i === hi && kh > 0
        const s = R * (on ? lerp(0.13, 0.16, kh) : 0.13)
        text(c, BRANCHES[i], Math.cos(a) * R * 0.61, Math.sin(a) * R * 0.61, { size: s, weight: 900, fam: 'kai', color: on ? shade(acc, -0.35) : '#3A3226' })
      }
      dot(c, 0, 0, R * 0.05, radial(c, -R * 0.015, -R * 0.015, 0, R * 0.05, ['#FFF3D6', '#A88A55', '#5A4628']))
      m.alpha(1)
      c.restore()
      // 说明卡
      const kt = m.k(2.0, 0.6, E.out3)
      if (kt > 0) {
        const name = `${BRANCHES[hi]}时`
        const from = (hi * 2 + 23) % 24
        const to = (hi * 2 + 1) % 24
        const range = `${String(from).padStart(2, '0')}:00 – ${String(to).padStart(2, '0')}:00`
        const tx = m.P ? z.cx : cx + R + u * 8
        const ty = m.P ? cy + R + u * 9 : cy - u * 7
        const al: CanvasTextAlign = m.P ? 'center' : 'left'
        const night = hi <= 2 || hi >= 10
        c.save()
        c.translate(m.P ? 0 : (1 - kt) * u * 4, m.P ? (1 - kt) * u * 3 : 0)
        m.alpha(kt)
        const nw = text(c, name, tx, ty, { size: u * 8, weight: 900, fam: 'kai', color: '#FFFFFF', align: al, shadow: HALO, blur: u })
        const ix = m.P ? tx + nw / 2 + u * 3.2 : tx + nw + u * 3.2
        icon(c, night ? 'moon' : 'sun', ix, ty - u * 1.6, u * 3.4, acc, { fill: true })
        text(c, range, tx, ty + u * 7, { size: u * 3.2, weight: 800, fam: 'num', color: acc, align: al, shadow: HALO, blur: u * 0.6 })
        pill(c, `古称 · ${ALIAS[hi]}`, tx, ty + u * 12, { size: u * 2.2, bg: rgba(acc, 0.22), color: '#FFF4DA', weight: 800, align: al === 'center' ? 'center' : 'left', stroke: rgba(acc, 0.7) })
        text(c, m.s('text'), tx, ty + u * 17, { size: u * 2.6, weight: 600, color: 'rgba(255,255,255,0.88)', align: al, shadow: HALO, blur: u * 0.6, maxW: m.P ? z.W : z.R - tx })
        c.restore()
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-hero-card',
    name: '历史人物卡牌',
    cat: 'history',
    sec: 6.5,
    build: 3,
    note: '游戏卡牌风的人物卡：卡背带纹章，翻过来是金框正面——稀有度、拱形画像（可换图）、飘带名牌、四项能力条依次充满、技能框，最后一道镭射炫光扫过，卡牌悬浮微动。历史人物盘点 / 「如果他是游戏角色」/ 战力排行',
    params: [
      P.image('img', '画像'),
      P.text('text', '名字', '李世民'),
      P.text('title', '称号', '唐太宗 · 天可汗'),
      P.text('rank', '稀有度', 'SSR'),
      P.text('stats', '能力（名:值；…，0–100）', '武力:88；智力:92；政治:97；统帅:95'),
      P.text('skill', '技能', '【贞观之治】国力 +50%，民心 +30%'),
      P.accent('#E3B65C')
    ],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E3B65C')
      const H = m.P ? u * 84 : u * 82
      const W = H * 0.66
      const cx = z.cx
      const cy = m.P ? z.title + H / 2 - u * 10 : m.h / 2
      const ka = m.k(0, 0.35, E.out3)
      if (ka <= 0) return
      const kf = m.k(0.15, 0.85, E.io3)
      const flip = Math.cos((1 - kf) * Math.PI)
      const float = m.T > 1.2 ? Math.sin((m.T - 1.2) * 1.6) * u * 0.8 : 0
      c.save()
      c.translate(cx, cy + float)
      c.scale(Math.max(0.03, Math.abs(flip)) * lerp(0.9, 1, kf), lerp(0.9, 1, kf))
      m.alpha(ka)
      const x0 = -W / 2
      const y0 = -H / 2
      const gold = lin(c, x0, y0, x0 + W, y0 + H, ['#FFF1C1', acc, '#9C6E26', acc, '#FFE6A3'])
      c.shadowColor = 'rgba(0,0,0,0.55)'
      c.shadowBlur = u * 4
      c.shadowOffsetY = u * 1.2
      fillRR(c, x0, y0, W, H, u * 2.4, gold)
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      const bw = u * 1.3
      if (flip < 0) {
        // 卡背
        fillRR(c, x0 + bw, y0 + bw, W - bw * 2, H - bw * 2, u * 1.6, lin(c, 0, y0, 0, y0 + H, ['#3A1214', '#1C0809']))
        c.strokeStyle = rgba(acc, 0.25)
        c.lineWidth = Math.max(1, u * 0.15)
        for (let i = -12; i <= 12; i++) {
          line(c, x0 + bw + i * u * 4, y0 + bw, x0 + bw + i * u * 4 + H, y0 + H - bw, rgba(acc, 0.12), Math.max(1, u * 0.12))
          line(c, x0 + W - bw - i * u * 4, y0 + bw, x0 + W - bw - i * u * 4 - H, y0 + H - bw, rgba(acc, 0.12), Math.max(1, u * 0.12))
        }
        dot(c, 0, 0, W * 0.24, '#2A0C0E')
        ring(c, 0, 0, W * 0.24, 1, u * 0.5, acc)
        ring(c, 0, 0, W * 0.29, 1, Math.max(1, u * 0.18), rgba(acc, 0.7))
        text(c, '史', 0, u * 0.4, { size: W * 0.26, weight: 900, fam: 'kai', color: acc })
      } else {
        fillRR(c, x0 + bw, y0 + bw, W - bw * 2, H - bw * 2, u * 1.6, lin(c, 0, y0, 0, y0 + H, ['#2B1A3A', '#170E22', '#0E0916']))
        // 稀有度
        const rank = m.s('rank')
        text(c, rank, x0 + bw + u * 2.4, y0 + bw + u * 4, { size: u * 4.4, weight: 900, fam: 'impact', color: gold, align: 'left', stroke: 'rgba(40,20,0,0.6)', sw: u * 0.5 })
        for (let i = 0; i < 5; i++) {
          star(c, x0 + W - bw - u * 3 - i * u * 3.2, y0 + bw + u * 4, u * 1.2, u * 0.5)
          c.fillStyle = acc
          c.fill()
        }
        // 拱形画像
        const px = x0 + bw + u * 2.4
        const py = y0 + bw + u * 8
        const pw = W - (bw + u * 2.4) * 2
        const phh = H * 0.42
        c.save()
        c.beginPath()
        c.moveTo(px, py + phh)
        c.lineTo(px, py + pw / 2)
        c.arc(px + pw / 2, py + pw / 2, pw / 2, Math.PI, 0)
        c.lineTo(px + pw, py + phh)
        c.closePath()
        c.clip()
        photo(c, m.s('img'), px, py, pw, phh, 0, 280)
        c.fillStyle = lin(c, 0, py + phh * 0.6, 0, py + phh, ['rgba(23,14,34,0)', 'rgba(23,14,34,0.85)'])
        c.fillRect(px, py, pw, phh)
        c.restore()
        c.strokeStyle = acc
        c.lineWidth = Math.max(1, u * 0.35)
        c.beginPath()
        c.moveTo(px, py + phh)
        c.lineTo(px, py + pw / 2)
        c.arc(px + pw / 2, py + pw / 2, pw / 2, Math.PI, 0)
        c.lineTo(px + pw, py + phh)
        c.stroke()
        // 飘带名牌
        const ry = py + phh - u * 1
        const rw = pw + u * 4
        const rh = u * 7.4
        c.beginPath()
        c.moveTo(-rw / 2 - u * 2, ry)
        c.lineTo(rw / 2 + u * 2, ry)
        c.lineTo(rw / 2, ry + rh / 2)
        c.lineTo(rw / 2 + u * 2, ry + rh)
        c.lineTo(-rw / 2 - u * 2, ry + rh)
        c.lineTo(-rw / 2, ry + rh / 2)
        c.closePath()
        c.fillStyle = lin(c, 0, ry, 0, ry + rh, ['#B4232A', '#7A1418'])
        c.fill()
        c.strokeStyle = acc
        c.lineWidth = Math.max(1, u * 0.2)
        c.stroke()
        text(c, m.s('text'), 0, ry + rh * 0.44, { size: u * 4.4, weight: 900, fam: 'kai', color: '#FFF6E0', ls: u * 0.5, maxW: rw * 0.8 })
        text(c, m.s('title'), 0, ry + rh + u * 2.4, { size: u * 2.2, weight: 700, color: rgba(acc, 0.95), maxW: pw })
        // 能力条
        const stats = parseRows(m.s('stats')).slice(0, 4)
        const sy0 = ry + rh + u * 6
        stats.forEach((s, i) => {
          const yy = sy0 + i * u * 3.3
          const kk = m.k(1.05 + i * 0.15, 0.7, E.out3)
          const v = clamp(s.v, 0, 100)
          text(c, s.label, px, yy, { size: u * 2.1, weight: 800, fam: 'kai', color: '#E9DCC4', align: 'left' })
          const bx = px + u * 7
          const bwid = pw - u * 13
          fillRR(c, bx, yy - u * 0.6, bwid, u * 1.2, u * 0.6, 'rgba(255,255,255,0.12)')
          fillRR(c, bx, yy - u * 0.6, bwid * (v / 100) * kk, u * 1.2, u * 0.6, lin(c, bx, 0, bx + bwid, 0, [shade(acc, -0.2), acc, '#FFF1C1']))
          text(c, String(Math.round(v * kk)), px + pw, yy, { size: u * 2.3, weight: 800, fam: 'num', color: '#FFFFFF', align: 'right' })
        })
        // 技能框
        const sk = m.s('skill')
        if (sk) {
          const kyy = sy0 + stats.length * u * 3.3 + u * 0.4
          const kh2 = y0 + H - bw - u * 2 - kyy
          if (kh2 > u * 4) {
            fillRR(c, px, kyy, pw, kh2, u * 0.8, 'rgba(0,0,0,0.35)')
            strokeRR(c, px, kyy, pw, kh2, u * 0.8, rgba(acc, 0.55), Math.max(1, u * 0.15))
            const mm = sk.match(/^(【.+?】)(.*)$/)
            if (mm) {
              text(c, mm[1], px + u * 1.6, kyy + kh2 * 0.32, { size: u * 2.3, weight: 900, fam: 'kai', color: acc, align: 'left', maxW: pw - u * 3 })
              text(c, mm[2].trim(), px + u * 1.6, kyy + kh2 * 0.7, { size: u * 2.1, weight: 600, color: '#F1E8D8', align: 'left', maxW: pw - u * 3 })
            } else text(c, sk, px + u * 1.6, kyy + kh2 / 2, { size: u * 2.2, weight: 700, color: '#F1E8D8', align: 'left', maxW: pw - u * 3 })
          }
        }
        // 镭射炫光
        const kh = m.k(2.0, 1.0, E.io2)
        if (kh > 0 && kh < 1) {
          c.save()
          rrClip(c, x0, y0, W, H, u * 2.4)
          c.globalCompositeOperation = 'screen'
          const bx = lerp(x0 - W, x0 + W * 1.6, kh)
          const g = lin(c, bx, y0, bx + W * 0.6, y0 + H * 0.4, ['rgba(255,0,128,0)', 'rgba(255,80,160,0.28)', 'rgba(120,200,255,0.32)', 'rgba(140,255,170,0.26)', 'rgba(255,240,120,0)'])
          c.fillStyle = g
          c.fillRect(x0, y0, W, H)
          c.restore()
        }
      }
      m.alpha(1)
      c.restore()
      if (m.T > 1.4) twinkle(c, cx, cy + float, W, H, m.t, acc)
    }
  }),

  motion({
    id: 'hi-war-flag',
    name: '战旗猎猎',
    cat: 'history',
    sec: 6,
    build: 1.8,
    note: '一面帅旗在风里真实地翻卷（整面旗按波浪切片位移、明暗随褶皱起伏），火焰齿边、圆心大字，旗杆上有枪头和红缨，火星从下方飘起，旗下写出标题。讲战争 / 王朝兴起 / 「XX 军来了」的开场；风力可调',
    params: [P.text('text', '旗上大字', '汉'), P.text('title', '标题', '大风起兮云飞扬'), P.text('sub', '小字', '公元前 202 年 · 汉王朝建立'), P.num('wind', '风力', 1, 0.2, 2.5, 0.1), P.accent('#B4232A', '旗色')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const wind = clamp(m.n('wind', 1), 0.2, 2.5)
      const FW = m.P ? u * 54 : u * 58
      const FH = FW * 0.66
      const teeth = FW * 0.06
      const poleX = z.cx - FW / 2 - u * 1
      const top = m.P ? z.title - u * 10 : m.h * 0.14
      const ka = m.k(0, 0.6, E.out3)
      if (ka <= 0) return
      m.alpha(ka)
      // 火星
      floaters(c, { seed: 202, n: 26, T: m.t, x: z.cx - FW * 0.7, y: top, w: FW * 1.4, h: FH * 2.2, kind: 'spark', colors: ['#FDBA74', '#F97316', '#FDE68A'], size: u * 1.1, speed: 0.22, a: 0.85 })
      // 旗面（离屏画平，再切条位移）
      const LW = FW + teeth
      const LH = FH + teeth * 2
      const A = layer('hi-flag-a', LW, LH)
      const amp = FH * 0.07 * wind
      const B = layer('hi-flag-b', LW, LH + amp * 2 + 2)
      if (A && B) {
        A.beginPath()
        A.moveTo(0, teeth)
        const nT = 12
        for (let i = 0; i < nT; i++) {
          A.lineTo(((i + 0.5) / nT) * FW, 0)
          A.lineTo(((i + 1) / nT) * FW, teeth)
        }
        const nR = 8
        for (let i = 0; i < nR; i++) {
          A.lineTo(FW + teeth, teeth + ((i + 0.5) / nR) * FH)
          A.lineTo(FW, teeth + ((i + 1) / nR) * FH)
        }
        for (let i = nT; i > 0; i--) {
          A.lineTo(((i - 0.5) / nT) * FW, LH)
          A.lineTo(((i - 1) / nT) * FW, teeth + FH)
        }
        A.closePath()
        A.fillStyle = '#E3B04B'
        A.fill()
        A.fillStyle = lin(A, 0, teeth, 0, teeth + FH, [shade(acc, 0.12), acc, shade(acc, -0.2)])
        A.fillRect(0, teeth, FW, FH)
        A.strokeStyle = 'rgba(255,220,140,0.85)'
        A.lineWidth = Math.max(1, u * 0.3)
        A.strokeRect(u * 1.4, teeth + u * 1.4, FW - u * 2.8, FH - u * 2.8)
        const r = FH * 0.32
        dot(A, FW * 0.52, teeth + FH / 2, r, '#F6EBD2')
        A.strokeStyle = '#1C1410'
        A.lineWidth = Math.max(1, u * 0.35)
        circle(A, FW * 0.52, teeth + FH / 2, r * 0.9)
        A.stroke()
        text(A, Array.from(m.s('text'))[0] ?? '', FW * 0.52, teeth + FH / 2 + r * 0.04, { size: r * 1.3, weight: 900, fam: 'kai', color: '#1C1410' })
        // 切条：离旗杆越远摆得越大，按褶皱斜率加明暗
        const N = 64
        const sw = LW / N
        const ph = m.t * 4.2 * wind
        const kOpen = m.k(0, 0.9, E.out3)
        for (let i = 0; i < N; i++) {
          const f = i / N
          const env = Math.pow(f, 1.15) * (0.4 + 0.6 * kOpen)
          const dy = Math.sin(f * 7.5 - ph) * amp * env + Math.sin(f * 13 - ph * 1.7) * amp * 0.25 * env
          B.drawImage(A.canvas, i * sw, 0, sw + 1, LH, i * sw, amp + dy, sw + 1, LH)
        }
        // 褶皱明暗：沿旗面横向一条连续的渐变（逐条上色会出竖条纹）
        B.globalCompositeOperation = 'source-atop'
        const g = B.createLinearGradient(0, 0, LW, 0)
        for (let i = 0; i <= 32; i++) {
          const f = i / 32
          const slope = Math.cos(f * 7.5 - ph) * Math.pow(f, 1.15) * (0.4 + 0.6 * kOpen)
          g.addColorStop(f, slope > 0 ? `rgba(0,0,0,${(slope * 0.34).toFixed(3)})` : `rgba(255,240,220,${(-slope * 0.18).toFixed(3)})`)
        }
        B.fillStyle = g
        B.fillRect(0, 0, LW, LH + amp * 2 + 2)
        B.globalCompositeOperation = 'source-over'
        c.drawImage(B.canvas, poleX + u * 0.6, top - amp)
      }
      // 旗杆、枪头、红缨
      const poleTop = top - u * 6
      const poleBot = top + FH * 1.45
      c.fillStyle = lin(c, poleX - u * 0.6, 0, poleX + u * 0.6, 0, ['#4A2E17', '#8B5A2B', '#3B2412'])
      c.fillRect(poleX - u * 0.6, poleTop, u * 1.2, poleBot - poleTop)
      c.fillStyle = lin(c, poleX - u, 0, poleX + u, 0, ['#9CA3AF', '#F3F4F6', '#6B7280'])
      c.beginPath()
      c.moveTo(poleX, poleTop - u * 5)
      c.lineTo(poleX + u * 1.1, poleTop - u * 0.6)
      c.lineTo(poleX - u * 1.1, poleTop - u * 0.6)
      c.closePath()
      c.fill()
      for (let i = 0; i < 12; i++) {
        const sway = Math.sin(m.t * 3 * wind + i * 0.5) * u * 0.8 * wind
        line(c, poleX, poleTop, poleX + sway + (i - 6) * u * 0.16, poleTop + u * (3.6 + (i % 3) * 0.5), i % 2 ? '#DC2626' : '#B91C1C', Math.max(1, u * 0.28))
      }
      for (let i = 0; i < 4; i++) dot(c, poleX, top + teeth + (FH * (i + 0.5)) / 4, u * 0.55, '#D6B26A')
      // 标题
      const kt = m.k(0.6, 0.6, E.out3)
      const ty = top + FH + teeth * 2 + u * 9
      const tfs = m.P ? u * 6.6 : u * 6.4
      chars(c, m.s('title'), z.cx, ty, { size: tfs, weight: 900, fam: 'kai', color: '#FFFFFF', ls: tfs * 0.1, shadow: 'rgba(0,0,0,0.65)', blur: u * 1.2, maxW: z.W }, (i) => {
        const kk = m.k(0.6 + i * 0.07, 0.4, E.out3)
        return { a: kk, dy: (1 - kk) * tfs * 0.4 }
      })
      text(c, m.s('sub'), z.cx, ty + tfs * 1.1, { size: u * 2.6, weight: 700, color: '#FDE7C2', ls: u * 0.5, a: kt, shadow: HALO, blur: u, maxW: z.W })
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-scroll-painting',
    name: '立轴挂画',
    cat: 'history',
    sec: 7,
    build: 2.8,
    note: '一幅立轴从天杆处往下展开：地杆带着画心落下、轻轻一弹，天头、惊燕、隔水、地头这些装裱部件都做全了；没选图时画心是一幅水墨山水（远山、近峰、扁舟），右上题字加印，画轴旁竖排写出画名与作者。讲书画名作 / 艺术史 / 国风片头',
    params: [P.image('img', '画心（不选=水墨山水）'), P.text('text', '画名', '富春山居图'), P.text('by', '作者', '元 · 黄公望'), P.text('inscr', '题字', '富春山居'), P.text('seal', '印', '大痴'), P.accent('#B4232A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const SH = m.P ? u * 96 : u * 82
      const SW = SH * 0.4
      const sx = m.P ? z.cx - SW / 2 - u * 8 : z.cx - SW / 2 - u * 10
      const sy = m.P ? z.top - u * 4 : (m.h - SH) / 2 + u * 2
      const ka = m.k(0, 0.4, E.out3)
      if (ka <= 0) return
      m.alpha(ka)
      const kd = m.k(0.35, 1.1, E.out3)
      const bounce = Math.sin(clamp((m.T - 1.45) / 0.35) * Math.PI) * u * 1.2 * (m.T > 1.45 ? 1 : 0)
      const open = SH * kd + bounce
      // 挂绳
      const hookY = sy - u * 6
      c.strokeStyle = '#6B4A2A'
      c.lineWidth = Math.max(1, u * 0.25)
      c.beginPath()
      c.moveTo(sx + SW * 0.2, sy)
      c.lineTo(sx + SW / 2, hookY)
      c.lineTo(sx + SW * 0.8, sy)
      c.stroke()
      dot(c, sx + SW / 2, hookY, u * 0.8, '#C9A55A')
      // 裱件（按展开高度裁切）
      clipRect(c, sx - u * 2, sy, SW + u * 4, open)
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 2.5
      c.fillStyle = '#5B6B5E'
      c.fillRect(sx, sy, SW, SH)
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      const tianH = SH * 0.17
      const diH = SH * 0.1
      c.fillStyle = lin(c, 0, sy, 0, sy + tianH, ['#556659', '#46564A'])
      c.fillRect(sx, sy, SW, tianH)
      c.fillStyle = lin(c, 0, sy + SH - diH, 0, sy + SH, ['#46564A', '#3B4A3F'])
      c.fillRect(sx, sy + SH - diH, SW, diH)
      // 惊燕
      for (const fx of [0.36, 0.64]) {
        c.fillStyle = '#C9BFA6'
        c.fillRect(sx + SW * fx - SW * 0.02, sy, SW * 0.04, tianH * 0.92)
      }
      // 隔水 + 画心
      const gx = sx + SW * 0.09
      const gw = SW * 0.82
      const gy = sy + tianH
      const gh = SH - tianH - diH
      c.fillStyle = '#D8CDB0'
      c.fillRect(gx, gy, gw, gh)
      const ix = gx + gw * 0.04
      const iy = gy + gh * 0.025
      const iw = gw * 0.92
      const ih = gh * 0.95
      // 选了图且已经载入就用图；没选（或还没载入）先画一幅水墨山水，不露灰色占位
      const path = m.s('img').trim()
      if (path && motionPicture(path)) photo(c, path, ix, iy, iw, ih, 0, 40)
      else inkLandscape(c, ix, iy, iw, ih, m.t)
      // 题字 + 印
      const ins = m.s('inscr')
      if (ins) {
        const fs = iw * 0.075
        vcol(c, ins, ix + iw * 0.86, iy + ih * 0.06, fs, { weight: 700, fam: 'kai', color: '#2B2118', step: fs * 1.12 })
        seal(c, m.s('seal'), ix + iw * 0.86, iy + ih * 0.06 + vlen(ins) * fs * 1.12 + fs * 0.6, fs * 1.5, { color: acc, style: 'bai', seed: 61, a: 0.9 })
      }
      c.restore()
      // 天杆
      fillRR(c, sx - u * 1, sy - u * 1, SW + u * 2, u * 1.6, u * 0.6, lin(c, 0, sy - u, 0, sy + u * 0.6, ['#7A5230', '#3E2614']))
      // 地杆 + 轴头（跟着展开的位置）
      const ry = sy + open
      fillRR(c, sx - u * 0.6, ry - u * 1, SW + u * 1.2, u * 2.2, u * 1, lin(c, 0, ry - u, 0, ry + u * 1.2, ['#8B5A2B', '#4A2C14']))
      for (const kx of [sx - u * 3.4, sx + SW + u * 0.6]) fillRR(c, kx, ry - u * 1.3, u * 2.8, u * 2.8, u * 0.8, lin(c, kx, 0, kx + u * 2.8, 0, ['#E8DCC0', '#FFFFFF', '#BFB295']))
      // 画名（竖排）
      const kt = m.k(1.5, 0.7)
      if (kt > 0) {
        const tx = sx + SW + u * 11
        const tfs = m.P ? u * 5.6 : u * 5.2
        // 竖排不加书名号（横排的《》竖着放是歪的），旁边一道细线代替
        const title = m.s('text').replace(/[《》]/g, '')
        const tlen = vlen(title)
        const ty = sy + SH * 0.18
        vcol(c, title, tx, ty, tfs, { weight: 900, fam: 'kai', color: '#FFFFFF', k: kt, shadow: HALO, blur: u * 0.8, step: tfs * 1.08 })
        vcol(c, m.s('by'), tx - tfs * 1.5, ty + tfs * 1.6, u * 2.8, { weight: 700, fam: 'kai', color: '#FDE7C2', a: m.k(2.0, 0.6), shadow: HALO, blur: u * 0.6, step: u * 3.3 })
        line(c, tx + tfs * 0.9, ty - tfs * 0.4, tx + tfs * 0.9, ty - tfs * 0.4 + tlen * tfs * 1.08 * kt, 'rgba(255,255,255,0.5)', Math.max(1, u * 0.18))
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-palace-gate',
    name: '宫门开启',
    cat: 'history',
    sec: 6,
    build: 2.6,
    note: '朱红宫门正面：横匾金字、九路金色门钉、铺首衔环一应俱全；两扇门带透视地向内推开（越开越暗、远边变矮），门后暖光与光束涌出，尘埃飘浮，标题从光里浮现。讲宫廷 / 故宫 / 「走进历史」类开场转场',
    params: [P.text('plaque', '匾额', '乾清门'), P.text('text', '门后标题', '紫禁城的六百年'), P.text('sub', '副题', '1420 — 2020'), P.accent('#F5C76A', '光色')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const lightCol = m.col('accent', '#F5C76A')
      const W = m.P ? z.W : Math.min(m.w * 0.62, u * 104)
      const H = m.P ? u * 100 : u * 86
      const x = z.cx - W / 2
      const y = m.P ? z.top - u * 6 : (m.h - H) / 2
      const ka = m.k(0, 0.45, E.out3)
      if (ka <= 0) return
      m.alpha(ka)
      const beamH = H * 0.16
      const dy0 = y + beamH
      const dH = H - beamH
      const leafW = (W - u * 4) / 2
      const ko = m.k(0.8, 1.5, E.io3)
      const theta = ko * 1.35
      // 门后的光
      const inner = { x: x + u * 2, y: dy0, w: W - u * 4, h: dH - u * 1 }
      if (ko > 0) {
        c.save()
        c.beginPath()
        c.rect(inner.x, inner.y, inner.w, inner.h)
        c.clip()
        c.fillStyle = radial(c, z.cx, inner.y + inner.h * 0.55, 0, inner.w * 0.8, [rgba('#FFF8E6', clamp(ko * 1.4)), rgba(lightCol, 0.92 * clamp(ko * 1.4)), rgba('#7A3416', 0.88 * clamp(ko * 1.4))])
        c.fillRect(inner.x, inner.y, inner.w, inner.h)
        rays(c, z.cx, inner.y + inner.h * 0.5, inner.w * 0.08, inner.w * 0.9, 14, m.t * 0.15, rgba('#FFFFFF', 0.16 * ko), 0.35)
        floaters(c, { seed: 1420, n: 30, T: m.t, x: inner.x, y: inner.y, w: inner.w, h: inner.h, kind: 'dot', colors: ['#FFFFFF', '#FFE7B0'], size: u * 0.7, speed: 0.06, a: 0.7 * ko })
        const kt = m.k(1.6, 0.7, E.out3)
        if (kt > 0) {
          const tfs = m.P ? u * 7.4 : u * 7
          c.save()
          c.translate(z.cx, inner.y + inner.h * 0.48)
          c.scale(lerp(0.9, 1, kt), lerp(0.9, 1, kt))
          text(c, m.s('text'), 0, 0, { size: tfs, weight: 900, fam: 'kai', color: '#5A1A0C', a: kt, ls: tfs * 0.08, maxW: inner.w * 0.9, shadow: 'rgba(255,255,255,0.6)', blur: u * 1.5 })
          text(c, m.s('sub'), 0, tfs * 1.1, { size: u * 3, weight: 800, fam: 'num', color: '#7A2E12', a: kt, ls: u * 0.8 })
          c.restore()
        }
        c.restore()
      }
      // 两扇门（离屏画平，再切条做透视）
      const L = layer('hi-gate-leaf', leafW, dH - u)
      if (L) {
        const lw = leafW
        const lh = dH - u
        L.fillStyle = lin(L, 0, 0, lw, 0, ['#8F1A15', '#B3261E', '#9C1D17'])
        L.fillRect(0, 0, lw, lh)
        L.strokeStyle = 'rgba(60,8,6,0.6)'
        L.lineWidth = Math.max(1, u * 0.3)
        L.strokeRect(u * 0.8, u * 0.8, lw - u * 1.6, lh - u * 1.6)
        const rows = 9
        const cols = 9
        const nr = Math.min(lw, lh) * 0.028
        for (let r = 0; r < rows; r++) {
          for (let q = 0; q < cols; q++) {
            const nx = lw * 0.1 + (q * lw * 0.8) / (cols - 1)
            const ny = lh * 0.08 + (r * lh * 0.62) / (rows - 1)
            dot(L, nx + nr * 0.25, ny + nr * 0.3, nr, 'rgba(50,10,4,0.5)')
            dot(L, nx, ny, nr, radial(L, nx - nr * 0.35, ny - nr * 0.35, 0, nr, ['#FFF0B8', '#E0A93A', '#8C5A12']))
          }
        }
        L.fillStyle = 'rgba(60,8,6,0.35)'
        L.fillRect(u, lh * 0.76, lw - u * 2, lh * 0.012)
        const leaf = L.canvas
        const drawLeaf = (left: boolean): void => {
          const hingeX = left ? inner.x : inner.x + inner.w
          const dir = left ? 1 : -1
          const N = 28
          const pw = lw * Math.cos(theta)
          if (pw < 1) return
          const farH = lh * (1 - 0.2 * Math.sin(theta))
          for (let i = 0; i < N; i++) {
            const f = i / N
            const f2 = (i + 1) / N
            const srcX = left ? f * lw : lw - f2 * lw
            const hh = lerp(lh, farH, (f + f2) / 2)
            const x0 = hingeX + dir * f * pw
            const x1 = hingeX + dir * f2 * pw
            c.drawImage(leaf, srcX, 0, lw / N + 0.5, lh, Math.min(x0, x1), dy0 + (lh - hh) / 2, Math.abs(x1 - x0) + 0.6, hh)
          }
          // 转开后变暗
          if (theta > 0) {
            c.beginPath()
            c.moveTo(hingeX, dy0)
            c.lineTo(hingeX + dir * pw, dy0 + (lh - farH) / 2)
            c.lineTo(hingeX + dir * pw, dy0 + (lh + farH) / 2)
            c.lineTo(hingeX, dy0 + lh)
            c.closePath()
            c.fillStyle = `rgba(20,4,2,${(0.55 * Math.sin(theta)).toFixed(3)})`
            c.fill()
          }
          // 铺首衔环
          const kx = hingeX + dir * pw * 0.88
          const kyy = dy0 + lh * 0.56
          const kr = lw * 0.075 * (0.4 + 0.6 * Math.cos(theta))
          c.save()
          c.translate(kx, kyy)
          c.scale(Math.max(0.05, Math.cos(theta)), 1)
          dot(c, 0, 0, kr, radial(c, -kr * 0.3, -kr * 0.3, 0, kr, ['#FFF0B8', '#D9A033', '#7A4E0E']))
          c.strokeStyle = '#7A4E0E'
          c.lineWidth = Math.max(1, kr * 0.12)
          circle(c, 0, kr * 0.9, kr * 0.75)
          c.stroke()
          c.strokeStyle = '#E8B84A'
          c.lineWidth = Math.max(1, kr * 0.08)
          circle(c, 0, kr * 0.9, kr * 0.75)
          c.stroke()
          dot(c, -kr * 0.3, -kr * 0.15, kr * 0.12, '#5A3608')
          dot(c, kr * 0.3, -kr * 0.15, kr * 0.12, '#5A3608')
          c.restore()
        }
        drawLeaf(true)
        drawLeaf(false)
      }
      // 门框 + 门楣 + 匾额
      c.fillStyle = '#3A1210'
      c.fillRect(x, dy0, u * 2, dH)
      c.fillRect(x + W - u * 2, dy0, u * 2, dH)
      c.fillRect(x, y + H - u, W, u)
      c.fillStyle = lin(c, 0, y, 0, dy0, ['#7A1C16', '#5A120E'])
      c.fillRect(x - u, y, W + u * 2, beamH)
      for (let i = 0; i < 10; i++) {
        const bx = x + (W * (i + 0.5)) / 10
        dot(c, bx, y + beamH * 0.18, u * 0.5, '#2E5E8C')
        dot(c, bx, y + beamH * 0.82, u * 0.5, '#3E7A5C')
      }
      const pw2 = Math.min(W * 0.5, u * 40)
      const ph2 = beamH * 0.78
      const px2 = z.cx - pw2 / 2
      const py2 = y + beamH * 0.11
      fillRR(c, px2, py2, pw2, ph2, u * 0.4, '#E3B04B')
      fillRR(c, px2 + u * 0.8, py2 + u * 0.8, pw2 - u * 1.6, ph2 - u * 1.6, u * 0.3, lin(c, 0, py2, 0, py2 + ph2, ['#1E3A5F', '#132741']))
      text(c, m.s('plaque'), z.cx, py2 + ph2 / 2 + u * 0.2, { size: ph2 * 0.55, weight: 900, fam: 'kai', color: '#F2C96B', ls: ph2 * 0.18, maxW: pw2 - u * 4 })
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-bianzhong',
    name: '编钟列鸣',
    cat: 'history',
    sec: 7,
    build: 4,
    note: '曾侯乙编钟式的钟架：漆木横梁、立柱，一排由大到小的青铜甬钟（钟口弧、枚、篆带、铜锈都画了），钟槌依次敲过去，每口钟被敲响就摆动、荡开声波，钟下弹出一个要点。讲礼乐 / 先秦文化，或者把「几个要点」做成一组钟依次敲响',
    params: [P.text('items', '每口钟「钟面字:说明」（逗号分隔，≤7；不写冒号就取第一个字铸在钟面）', '礼:礼仪,乐:乐舞,射:射箭,御:驾车,书:书写,数:算术'), P.text('text', '标题', '周代贵族 · 六艺'), P.accent('#C9A55A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      // 「礼:礼仪」→ 钟面铸「礼」，敲响后弹出「礼仪」；只写一个字就只铸字不弹签，避免同一个字出现两次
      const items = splitItems(m.s('items'))
        .slice(0, 7)
        .map((it) => {
          const mm = it.match(/^(.+?)[:：](.*)$/)
          const face = mm ? mm[1].trim() : it
          const note = mm ? mm[2].trim() : Array.from(it).length > 1 ? it : ''
          return { face: Array.from(face)[0] ?? '', note }
        })
      const n = items.length
      if (!n) return
      const W = m.P ? z.W * 0.94 : Math.min(m.w * 0.7, u * 120)
      const x = z.cx - W / 2
      const beamY = m.P ? z.title + u * 4 : m.h * 0.3
      const postH = m.P ? u * 40 : u * 44
      const ka = m.k(0, 0.5, E.out3)
      if (ka <= 0) return
      m.alpha(ka)
      text(c, m.s('text'), z.cx, beamY - u * 7, { size: m.P ? u * 4.6 : u * 4.4, weight: 900, fam: 'kai', color: '#FFFFFF', ls: u * 0.5, shadow: HALO, blur: u, a: m.k(0.2, 0.5), maxW: z.W })
      // 钟架
      const postW = u * 2.4
      for (const px of [x + u * 2, x + W - u * 2 - postW]) {
        fillRR(c, px, beamY, postW, postH, u * 0.4, lin(c, px, 0, px + postW, 0, ['#2A1A14', '#4A2E22', '#1C110C']))
        fillRR(c, px - u * 1.6, beamY + postH - u * 1.2, postW + u * 3.2, u * 2.4, u * 0.6, '#2A1A14')
      }
      const bh = u * 3
      fillRR(c, x - u * 2, beamY - bh / 2, W + u * 4, bh, u * 0.6, lin(c, 0, beamY - bh / 2, 0, beamY + bh / 2, ['#3A2218', '#1A0F0B']))
      line(c, x, beamY - bh * 0.16, x + W, beamY - bh * 0.16, '#A3261E', Math.max(1, u * 0.3))
      line(c, x, beamY + bh * 0.2, x + W, beamY + bh * 0.2, rgba(acc, 0.6), Math.max(1, u * 0.18))
      for (const ex of [x - u * 2, x + W + u * 2]) dot(c, ex, beamY, bh * 0.62, '#2A1A14')
      // 钟
      const inner = W - u * 12
      const step = inner / n
      const s0 = Math.min(step * 0.82, m.P ? u * 13 : u * 15)
      const strikeT = (i: number): number => 1.0 + i * 0.42
      items.forEach(({ face, note }, i) => {
        const s = s0 * (1 - (0.42 * i) / Math.max(1, n - 1))
        const hx = x + u * 6 + step * (i + 0.5)
        const hy = beamY + bh / 2
        const bodyH = s * 1.25
        const t0 = strikeT(i)
        const dt = m.T - t0
        const swing = dt > 0 ? Math.sin(dt * 7) * Math.exp(-dt * 2.2) * 0.12 : 0
        c.save()
        c.translate(hx, hy)
        c.rotate(swing)
        line(c, 0, 0, 0, u * 2.2, '#8C7A5A', Math.max(1, u * 0.3))
        const top = u * 2.2
        // 甬（柄）
        fillRR(c, -s * 0.07, top, s * 0.14, s * 0.32, s * 0.03, lin(c, -s * 0.07, 0, s * 0.07, 0, ['#5E4A26', '#A88A4E', '#5E4A26']))
        const by = top + s * 0.3
        const tw = s * 0.62
        const bw = s * 0.92
        c.beginPath()
        c.moveTo(-tw / 2, by)
        c.lineTo(tw / 2, by)
        c.lineTo(bw / 2, by + bodyH)
        c.quadraticCurveTo(0, by + bodyH * 0.84, -bw / 2, by + bodyH)
        c.closePath()
        c.fillStyle = lin(c, -bw / 2, 0, bw / 2, 0, ['#4E3A1C', '#9C7A3E', '#C9A55A', '#7A5E2C', '#3E2E16'])
        c.fill()
        c.save()
        c.clip()
        // 篆带 + 枚
        for (let r = 0; r < 3; r++) {
          const ry = by + bodyH * (0.14 + r * 0.17)
          line(c, -bw / 2, ry - bodyH * 0.07, bw / 2, ry - bodyH * 0.07, 'rgba(40,28,12,0.45)', Math.max(1, s * 0.012))
          for (let q = 0; q < 3; q++) {
            const off = (q - 1) * tw * 0.18
            dot(c, -tw * 0.32 + off, ry, s * 0.026, '#D9BC7A')
            dot(c, tw * 0.32 + off, ry, s * 0.026, '#D9BC7A')
          }
        }
        const SR = rng(i * 13 + 5)
        for (let q = 0; q < 10; q++) dot(c, (SR() - 0.5) * bw, by + SR() * bodyH, s * (0.02 + SR() * 0.05), rgba('#3AA58C', 0.18 + SR() * 0.2))
        c.restore()
        // 钟面中间的字
        text(c, face, 0, by + bodyH * 0.6, { size: s * 0.3, weight: 900, fam: 'kai', color: '#F6E2B0', shadow: 'rgba(30,18,6,0.7)', blur: s * 0.04 })
        c.restore()
        // 声波
        if (dt > 0 && dt < 1.6) ripples(c, hx, hy + top + s * 0.3 + bodyH * 0.5, dt, 0.5, s * 1.1, rgba(acc, 0.7 * (1 - dt / 1.6)), Math.max(1, u * 0.25), 3)
        // 敲响后弹出的要点
        const kl = note ? m.k(t0 + 0.05, 0.4, E.outBack) : 0
        if (kl > 0) {
          const ly = hy + top + s * 0.3 + bodyH + u * 4.2
          c.save()
          c.translate(hx, ly)
          c.scale(clamp(kl, 0, 1.1), clamp(kl, 0, 1.1))
          pill(c, note, 0, 0, { size: m.P ? u * 2.4 : u * 2.5, bg: 'rgba(20,14,10,0.82)', color: '#FFF4DA', weight: 800, align: 'center', stroke: rgba(acc, 0.7) })
          c.restore()
        }
      })
      // 钟槌
      const cur = clamp(Math.floor((m.T - 0.6) / 0.42), 0, n - 1)
      if (m.T > 0.6 && m.T < strikeT(n - 1) + 0.6) {
        const s = s0 * (1 - (0.42 * cur) / Math.max(1, n - 1))
        const hx = x + u * 6 + step * (cur + 0.5)
        const hit = beamY + bh / 2 + u * 2.2 + s * 0.3 + s * 1.25 * 0.55
        const ph2 = fract((m.T - 0.6) / 0.42)
        const back = ph2 < 0.6 ? E.out2(ph2 / 0.6) : 1 - E.in2((ph2 - 0.6) / 0.4)
        const mx = hx + s * 0.5 + back * u * 6
        c.save()
        c.translate(mx, hit)
        c.rotate(-0.5 + back * 0.4)
        line(c, 0, 0, u * 9, u * 2, '#6B4A2A', Math.max(1, u * 0.45))
        fillRR(c, -u * 1.2, -u * 1.6, u * 2.4, u * 3.2, u * 0.8, '#8B5A2B')
        c.restore()
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'hi-gold-list',
    name: '金榜题名',
    cat: 'history',
    sec: 6.5,
    build: 3.4,
    note: '殿试金榜：明黄榜纸「啪」地贴上，朱红回纹边框，「金榜」两个大字，状元、榜眼、探花三列竖排依次落下（每列一记鼓点震动），落款压一方御宝，最后红纸屑和金星洒下来。讲科举 / 状元 / 高考放榜梗都合适（写法：名次:姓名；…）',
    params: [P.text('text', '榜题', '金榜'), P.text('sub', '科次', '光绪三十年 · 甲辰科殿试'), P.text('names', '名次与姓名（；分隔）', '状元:刘春霖；榜眼:朱汝珍；探花:商衍鎏'), P.text('seal', '御宝', '皇帝之宝'), P.accent('#B4232A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const rows = splitItems(m.s('names'))
        .map((s) => s.split(/[:：]/))
        .map((p) => ({ rank: (p.length > 1 ? p[0] : '').trim(), name: (p.length > 1 ? p[1] : p[0]).trim() }))
        .filter((r) => r.name)
        .slice(0, 5)
      const W = m.P ? z.W * 0.92 : Math.min(m.w * 0.52, u * 96)
      const H = m.P ? u * 78 : u * 70
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 10 : (m.h - H) / 2
      const ks = m.k(0, 0.32, E.in2)
      if (ks <= 0) return
      const [sx, sy] = shakeAt(m.T, 0.32, u * 0.8, 0.3)
      c.save()
      c.translate(z.cx + sx, y + H / 2 + sy)
      const sc = lerp(1.14, 1, ks)
      c.scale(sc, sc)
      c.translate(-z.cx, -(y + H / 2))
      m.alpha(ks)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      fillRR(c, x, y, W, H, u * 0.4, lin(c, x, y, x + W, y + H, ['#F7D774', '#EFC24F', '#E3AE3C']))
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      strokeRR(c, x + u * 1.4, y + u * 1.4, W - u * 2.8, H - u * 2.8, 0, acc, u * 0.6)
      leiBand(c, x + u * 3, y + u * 2.6, W - u * 6, u * 2.2, rgba(acc, 0.85), Math.max(1, u * 0.22))
      leiBand(c, x + u * 3, y + H - u * 4.8, W - u * 6, u * 2.2, rgba(acc, 0.85), Math.max(1, u * 0.22))
      const hfs = m.P ? u * 9 : u * 8.4
      text(c, m.s('text'), z.cx, y + u * 6 + hfs * 0.7, { size: hfs, weight: 900, fam: 'kai', color: acc, ls: hfs * 0.3, stroke: '#FFF1C2', sw: u * 0.5 })
      text(c, m.s('sub'), z.cx, y + u * 7.4 + hfs * 1.5, { size: u * 2.5, weight: 800, fam: 'kai', color: '#6B3A10', ls: u * 0.4, maxW: W - u * 10 })
      // 三列竖排（右起）
      const top = y + u * 10 + hfs * 1.8
      const avail = y + H - u * 8 - top
      const n = Math.max(1, rows.length)
      const pitch = Math.min((W - u * 12) / n, u * 16)
      const right = z.cx + (pitch * n) / 2 - pitch / 2
      rows.forEach((r, i) => {
        const t0 = 0.75 + i * 0.5
        const kk = m.k(t0, 0.3, E.out3)
        if (kk <= 0) return
        const colX = right - i * pitch
        const rs = Math.min(pitch * 0.32, u * 3.4)
        const ns = Math.min(pitch * 0.5, (avail - rs * 3.4) / Math.max(2, vlen(r.name) * 1.1))
        c.save()
        c.translate(0, (1 - kk) * -u * 3)
        m.alpha(ks * kk)
        if (r.rank) {
          fillRR(c, colX - rs * 0.75, top - rs * 0.2, rs * 1.5, rs * 2.6, rs * 0.2, acc)
          vcol(c, r.rank, colX, top + rs * 0.4, rs, { weight: 900, fam: 'kai', color: '#FFF1C2', step: rs * 1.08 })
        }
        vcol(c, r.name, colX, top + rs * 3.4 + ns * 0.6, ns, { weight: 900, fam: 'kai', color: '#2A1606', step: ns * 1.1 })
        c.restore()
        m.alpha(ks)
        shock(c, colX, top + avail * 0.4, m.k(t0, 0.5), u * 3, u * 14, '#FFFFFF', u * 0.3)
      })
      // 御宝
      const kq = m.k(0.75 + n * 0.5 + 0.1, 0.24, E.in2)
      if (kq > 0) seal(c, m.s('seal'), x + W * 0.2, y + H - u * 13, u * 9 * lerp(1.6, 1, kq), { color: acc, style: 'bai', seed: 88, a: kq * 0.88, rot: -0.04 })
      m.alpha(1)
      c.restore()
      // 红纸屑 + 金星
      const tc = 0.75 + n * 0.5 + 0.3
      if (m.T > tc) {
        confetti(c, { seed: 1904, n: 46, t: m.T - tc, x: z.cx - W * 0.6, y: y - u * 4, w: W * 1.2, speed: u * 26, g: 0, colors: ['#DC2626', '#B91C1C', '#F59E0B', '#FDE68A'], size: u * 1.4, mode: 'rain', life: 4 })
        for (let i = 0; i < 6; i++) {
          const f = fract((m.T - tc) * 0.7 + hash(i, 2))
          sparkle(c, x + hash(i, 3) * W, y + hash(i, 4) * H, u * 1.8 * bell(f), '#FFF4C2', bell(f))
        }
      }
    }
  }),

  motion({
    id: 'hi-wanted',
    name: '海捕文书',
    cat: 'history',
    sec: 6.5,
    build: 2.8,
    note: '古装剧里的通缉告示：毛边黄纸被一枚铁钉「啪」地钉上墙、在风里微微晃，画像自动变成褪色的墨色小像，下面是犯人姓名、罪状、红色的赏银数目，最后官府大印压在落款上。讲古代案件 / 江湖传说 / 搞笑「全网通缉」都好用',
    params: [P.image('img', '画像'), P.text('name', '犯人', '张 三'), P.text('crime', '罪状', '劫掠官银 · 拒捕伤人'), P.text('reward', '赏格', '赏银 伍佰两'), P.text('office', '落款', '开封府 告示'), P.text('seal', '官印', '开封府印'), P.accent('#B4232A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', CINNABAR)
      const H = m.P ? u * 92 : u * 86
      const W = H * 0.66
      const cx = z.cx
      const top = m.P ? z.top - u * 4 : (m.h - H) / 2
      const ks = m.k(0, 0.3, E.in2)
      if (ks <= 0) return
      const sway = m.T > 0.4 ? Math.sin((m.T - 0.4) * 2.2) * 0.012 * Math.exp(-(m.T - 0.4) * 0.3) + Math.sin(m.t * 1.3) * 0.004 : 0
      const [sx, sy] = shakeAt(m.T, 0.3, u * 0.6, 0.25)
      c.save()
      c.translate(cx + sx, top + u * 1.5 + sy)
      c.rotate(sway)
      c.scale(lerp(1.18, 1, ks), lerp(1.18, 1, ks))
      m.alpha(ks)
      // 毛边纸
      const x0 = -W / 2
      const R = rng(1127)
      const pts: Pt[] = []
      const edge = (ax: number, ay: number, bx: number, by: number, nn: number): void => {
        for (let i = 0; i < nn; i++) {
          const t = i / nn
          pts.push([lerp(ax, bx, t) + (R() - 0.5) * u * 1.2, lerp(ay, by, t) + (R() - 0.5) * u * 1.2])
        }
      }
      edge(x0, 0, x0 + W, 0, 18)
      edge(x0 + W, 0, x0 + W, H, 26)
      edge(x0 + W, H, x0, H, 18)
      edge(x0, H, x0, 0, 26)
      c.beginPath()
      pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
      c.closePath()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      c.fillStyle = lin(c, x0, 0, x0 + W, H, ['#EBD9AE', '#DCC48F', '#C9AC72'])
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      for (let i = 0; i < 14; i++) dot(c, x0 + R() * W, R() * H, u * (0.6 + R() * 2.4), rgba('#8A6A3A', 0.05 + R() * 0.06))
      const ink = '#1E140B'
      const hs = W * 0.15
      text(c, '海捕文书', 0, u * 4 + hs * 0.6, { size: hs, weight: 900, fam: 'kai', color: ink, ls: hs * 0.12, maxW: W - u * 6 })
      line(c, x0 + u * 4, u * 5 + hs * 1.25, x0 + W - u * 4, u * 5 + hs * 1.25, ink, Math.max(1, u * 0.3))
      // 画像（离屏去色做旧）
      const pw = W * 0.56
      const ph = pw
      const py = u * 7 + hs * 1.35
      const L = layer('hi-wanted', pw, ph)
      if (L) {
        photo(L, m.s('img'), 0, 0, pw, ph, 0, 34)
        L.globalCompositeOperation = 'saturation'
        L.fillStyle = '#808080'
        L.fillRect(0, 0, pw, ph)
        L.globalCompositeOperation = 'multiply'
        L.fillStyle = '#E3CC9C'
        L.fillRect(0, 0, pw, ph)
        L.globalCompositeOperation = 'source-over'
        L.fillStyle = radial(L, pw / 2, ph / 2, pw * 0.25, pw * 0.75, ['rgba(220,196,143,0)', 'rgba(220,196,143,0.55)', 'rgba(210,184,128,0.9)'])
        L.fillRect(0, 0, pw, ph)
        c.drawImage(L.canvas, -pw / 2, py, pw, ph)
      }
      strokeRR(c, -pw / 2, py, pw, ph, 0, ink, Math.max(1, u * 0.35))
      // 文字
      const ty = py + ph + u * 4.5
      const ns = W * 0.11
      text(c, `犯人  ${m.s('name')}`, 0, ty, { size: ns, weight: 900, fam: 'kai', color: ink, maxW: W - u * 6 })
      text(c, `罪状：${m.s('crime')}`, 0, ty + ns * 1.05, { size: W * 0.045, weight: 700, fam: 'kai', color: '#3A2A16', maxW: W - u * 6 })
      const kr = m.k(0.9, 0.4, E.outBack)
      if (kr > 0) {
        c.save()
        c.translate(0, ty + ns * 2.1)
        c.scale(kr, kr)
        text(c, m.s('reward'), 0, 0, { size: W * 0.085, weight: 900, fam: 'kai', color: acc, ls: u * 0.4, maxW: W - u * 6 })
        c.restore()
      }
      // 落款在最底下一行，官印（朱文）骑在落款上——压字不压赏银
      const oo = { size: W * 0.045, weight: 800, fam: 'kai' as const, color: ink, align: 'right' as const }
      const oy = H - u * 6
      text(c, m.s('office'), x0 + W - u * 5, oy, oo)
      const ow = measure(c, m.s('office'), oo)
      const kq = m.k(1.4, 0.24, E.in2)
      const ss = W * 0.21
      if (kq > 0) seal(c, m.s('seal'), x0 + W - u * 5 - Math.min(ow * 0.42, W * 0.3), oy - ss * 0.1, ss * lerp(1.6, 1, kq), { color: acc, style: 'zhu', seed: 960, paper: '#DCC48F', a: kq * 0.88, rot: 0.06 })
      // 钉子
      dot(c, u * 0.3, u * 2.2, u * 1.2, 'rgba(0,0,0,0.35)')
      dot(c, 0, u * 1.8, u * 1.1, radial(c, -u * 0.3, u * 1.4, 0, u * 1.2, ['#E5E7EB', '#6B7280', '#1F2937']))
      m.alpha(1)
      c.restore()
    }
  })
]

export const HISTORY: MotionAssetDef[] = HISTORY_A
