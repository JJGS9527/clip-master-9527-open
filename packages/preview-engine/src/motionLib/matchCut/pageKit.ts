/**
 * 页面共用的东西：一页的数据结构、关键词怎么标（荧光笔 / 红框 / 下划线 / 手绘圈 / 变色 / 网页查找高亮 / PDF 高亮 / 代码选中）、
 * 纸张投影、占位照片、头像。尺寸都在「页面坐标」里（正文字号 30 上下），画的时候外面已经缩放好了。
 */
import { fam, rr, scribbleRing } from '../kit'
import { alphaOf, lumaOf, toneColor, type C, type View, type WordBox } from './layout'
import type { Pool, Rand } from './pool'

export type Fams = { serif: string; sans: string; kai: string; round: string; mono: string; en: string; num: string }

let FAMS: Fams | null = null
export function fams(): Fams {
  if (!FAMS) {
    const sans = fam('sans')
    FAMS = { serif: fam('serif'), sans, kai: fam('kai'), round: fam('round'), mono: `${fam('mono')}, ${sans}`, en: fam('en'), num: fam('num') }
  }
  return FAMS
}

/**
 * 画面在页面上能看到多大，以关键词的墨迹高为 1：关键词中心到画面左右边的距离 hw、到上边 up、到下边 down
 * （刚切进来、镜头还没推近时最大）。横屏 16:9 默认约 hw 7.1 / up 4 / down 4，竖屏反过来。
 * 排版按它挑版式：画面宽的时候关键词得离纸边够远（比如备忘录换成带侧栏的平板版式）。
 */
export type PageFit = { hw: number; up: number; down: number }

export type PageIn = {
  kind: string
  i: number
  R: Rand
  pool: Pool
  word: string
  look: string
  /** 全局标法（auto = 页面自己挑） */
  mark: string
  accent: string
  extra: { pinyin: string; en: string; title: string }
  fit: PageFit
  c: C
}

export type PageModel = {
  kind: string
  /** 关键词的位置；null = 这一页没排进去（被挤出页面了），调用方换一页 */
  word: WordBox | null
  /** 纸 / 屏幕在页面坐标里的范围：选页时要求它盖满整个画面（盖不满的版式换一个随机数重排） */
  sheet: { x: number; y: number; w: number; h: number }
  /**
   * 纸 / 屏幕外面铺的颜色（屏幕坐标里铺满）。挑出来的页几乎都盖满画面，这个只在实在盖不满时露出来：
   * 纸质的是下面垫着的另一页（略暗一点），屏幕类是界面本身的底色（像窗口更宽一些），不会露出黑底。
   */
  under: string
  /** 深色页面（标记用浅色 / 字反白） */
  dark: boolean
  /**
   * 在页面坐标里画整页。k = 页面 → 屏幕的缩放（发丝线、投影按屏幕像素算）；
   * phase = 标记画到哪了（0..1：第一页停得久，荧光笔 / 红框是一笔划出来的）
   */
  draw: (c: C, view: View, k: number, phase: number) => void
}

export const T = (p: Pick<PageIn, 'look'>, color: string): string => toneColor(p.look, color)

// ── 关键词标记 ──────────────────────────────────────────────────────

/** under = 画在字下面的底色；over = 画在字上面的笔迹；hot = 关键词本身的颜色 */
export type MarkPlan = { style: string; hot?: string }

const RED = '#E0352B'

/** 这一页用哪种标法：全局指定了就用全局的，auto 用页面自己的（auto 参数） */
export function markPlan(p: Pick<PageIn, 'mark'>, auto: string, dark: boolean): MarkPlan {
  const style = p.mark === 'auto' ? auto : p.mark
  switch (style) {
    case 'ink':
      return { style, hot: dark ? '#FF8A65' : '#D23A2E' }
    case 'red':
      return { style, hot: '#E8380D' }
    case 'link':
      return { style, hot: dark ? '#8AB4F8' : '#3366CC' }
    case 'tag':
      return { style, hot: dark ? '#FF9E6E' : '#E8663D' }
    case 'marker':
    case 'search':
    case 'pdf':
      // 深色页面上的浅色字压在黄底上看不清：高亮里的字换成深色（夜间模式划线就是这样）
      return { style, hot: dark ? '#141414' : undefined }
    default:
      return { style }
  }
}

function inkBox(wb: WordBox, padX: number, padTop: number, padBottom: number): { x0: number; y0: number; x1: number; y1: number } {
  return { x0: wb.x - padX * wb.em, y0: wb.base - wb.asc - padTop * wb.em, x1: wb.x + wb.w + padX * wb.em, y1: wb.base + wb.desc + padBottom * wb.em }
}

/** 字下面的那一层（荧光笔 / 查找高亮 / PDF 高亮 / 选中底色）；phase 0..1 = 荧光笔划过去的进度 */
export function markUnder(c: C, plan: MarkPlan, wb: WordBox, accent: string, dark: boolean, seed: number, phase = 1): void {
  if (phase <= 0) return
  const s = plan.style
  if (s === 'marker') {
    const b = inkBox(wb, 0.12, 0.06, 0.14)
    const x1 = b.x0 + (b.x1 - b.x0) * phase
    const j = (k: number): number => (Math.sin(seed * 12.9898 + k * 78.233) * 0.5 + 0.5) * wb.em * 0.06
    c.save()
    c.fillStyle = alphaOf(accent, dark ? 0.92 : 0.88)
    c.beginPath()
    c.moveTo(b.x0 + j(1), b.y0 + j(2))
    c.lineTo(x1 - j(3), b.y0 + wb.em * 0.03 + j(4))
    c.lineTo(x1 + j(5), b.y1 - j(6))
    c.lineTo(b.x0 - j(7), b.y1 - wb.em * 0.02 + j(8))
    c.closePath()
    c.fill()
    c.restore()
    return
  }
  if (s === 'search') {
    const b = inkBox(wb, 0.05, 0.08, 0.1)
    c.save()
    c.fillStyle = '#FFE14D'
    c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
    c.strokeStyle = '#F29A05'
    c.lineWidth = wb.em * 0.05
    c.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
    c.restore()
    return
  }
  if (s === 'pdf') {
    const b = inkBox(wb, 0.04, 0.12, 0.16)
    c.save()
    c.fillStyle = 'rgba(255,214,40,0.5)'
    c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
    c.restore()
    return
  }
  if (s === 'select') {
    const b = inkBox(wb, 0.02, 0.16, 0.2)
    c.save()
    c.fillStyle = '#264F78'
    c.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)
    c.restore()
  }
}

/** 字上面的笔迹（红框 / 下划线 / 手绘圈） */
export function markOver(c: C, plan: MarkPlan, wb: WordBox, accent: string, dark: boolean, seed: number, phase = 1): void {
  if (phase <= 0) return
  const s = plan.style
  const em = wb.em
  if (s === 'box') {
    const b = inkBox(wb, 0.16, 0.16, 0.2)
    c.save()
    c.strokeStyle = dark ? '#FF6B5E' : RED
    c.lineCap = 'round'
    c.lineJoin = 'round'
    for (let pass = 0; pass < 2; pass += 1) {
      const d = (k: number): number => Math.sin(seed * 3.7 + pass * 11 + k) * em * 0.035
      c.lineWidth = em * (pass ? 0.04 : 0.065)
      c.beginPath()
      c.moveTo(b.x0 + d(1), b.y0 + d(2))
      c.lineTo(b.x1 + d(3), b.y0 + d(4))
      c.lineTo(b.x1 + d(5), b.y1 + d(6))
      c.lineTo(b.x0 + d(7), b.y1 + d(8))
      c.closePath()
      if (phase < 1) c.setLineDash([Math.max(0.001, phase) * (b.x1 - b.x0 + b.y1 - b.y0) * 2, 1e5])
      c.stroke()
    }
    c.restore()
    return
  }
  if (s === 'underline') {
    const y = wb.base + Math.max(wb.desc, em * 0.06) + em * 0.12
    const x0 = wb.x - em * 0.05
    const x1 = x0 + (wb.w + em * 0.1) * phase
    c.save()
    c.strokeStyle = dark ? alphaOf(accent, 0.95) : lumaOf(accent) > 0.6 ? RED : accent
    c.lineWidth = em * 0.075
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x0, y)
    const n = 6
    for (let i = 1; i <= n; i += 1) c.lineTo(x0 + ((x1 - x0) * i) / n, y + Math.sin(seed + i * 1.7) * em * 0.025)
    c.stroke()
    c.restore()
    return
  }
  if (s === 'circle') {
    const cx = wb.x + wb.w / 2
    const cy = wb.base - (wb.asc - wb.desc) / 2
    scribbleRing(c, cx, cy, wb.w / 2 + em * 0.42, (wb.asc + wb.desc) / 2 + em * 0.36, phase, dark ? '#FF6B5E' : RED, em * 0.06, Math.round(seed * 100) % 97)
  }
}

export const MARK_UNDER = new Set(['marker', 'search', 'pdf', 'select'])

// ── 小零件 ──────────────────────────────────────────────────────────

/** 这一帧的取景超出了纸 / 屏幕（w × h）：屏幕类页面这时不画窗口投影和手机边框，让界面底色直接接上 */
export const opened = (view: View, w: number, h: number): boolean => view.x0 < 0 || view.y0 < 0 || view.x1 > w || view.y1 > h

/** 字号 em 的关键词周围要露出多少页面（左右各 x、上 up、下 down，页面坐标）：墨迹高按 0.9em 估 */
export function reach(p: Pick<PageIn, 'fit'>, em: number): { x: number; up: number; down: number } {
  const ink = em * 0.9
  return { x: p.fit.hw * ink, up: p.fit.up * ink, down: p.fit.down * ink }
}

/**
 * 字号 em、中心大约在 (cx, cy) 的关键词，放在 w × h 的纸上能不能让画面整个落在纸上（挑版式用的估算，
 * 选页时还会按真实墨迹精确复核）。cx 给 null = 还不知道横向落在哪，只看纸够不够宽。
 */
export function roomFor(p: Pick<PageIn, 'fit'>, em: number, w: number, h: number, cx: number | null, cy: number): boolean {
  const r = reach(p, em)
  if (cy - r.up < 0 || cy + r.down > h) return false
  if (cx === null) return r.x * 2 <= w
  return cx - r.x >= 0 && cx + r.x <= w
}

/** 纸 / 窗口的投影（shadowBlur 不跟着变换缩放，按屏幕像素给） */
export function sheetShadow(c: C, x: number, y: number, w: number, h: number, fill: string, k: number, r = 0, strength = 0.42): void {
  c.save()
  c.shadowColor = `rgba(0,0,0,${strength})`
  c.shadowBlur = Math.min(160, Math.max(6, 34 * k))
  c.shadowOffsetY = Math.min(60, Math.max(2, 10 * k))
  c.fillStyle = fill
  if (r > 0) {
    rr(c, x, y, w, h, r)
    c.fill()
  } else c.fillRect(x, y, w, h)
  c.restore()
}

/** 一条发丝线（宽度按屏幕像素至少 1px） */
export function hair(c: C, x0: number, y0: number, x1: number, y1: number, color: string, k: number, width = 1.2): void {
  c.strokeStyle = color
  c.lineWidth = Math.max(width, 1 / Math.max(1e-3, k))
  c.beginPath()
  c.moveTo(x0, y0)
  c.lineTo(x1, y1)
  c.stroke()
}

/** 占位「照片」：渐变天空 + 远山 / 楼群 / 太阳几块形状（一眼看过去像张图，不是真照片） */
export function photo(c: C, p: Pick<PageIn, 'look'>, x: number, y: number, w: number, h: number, R: Rand, r = 0): void {
  const palettes: Array<[string, string, string, string]> = [
    ['#8EC5E8', '#F4D7B2', '#4A6B7C', '#2E4756'],
    ['#F6B78C', '#F9E2C2', '#7C4D5E', '#3E2A3A'],
    ['#A7C7A1', '#E9EFD9', '#4F6B4A', '#2D3F2B'],
    ['#9DB4D8', '#E6E9F2', '#5C6B88', '#323C52'],
    ['#E7C9A0', '#F7EBDD', '#8A6A4F', '#4A382A']
  ]
  const [sky, glow, mid, dark] = palettes[Math.floor(R() * palettes.length)].map((col) => T(p, col))
  c.save()
  if (r > 0) rr(c, x, y, w, h, r)
  else {
    c.beginPath()
    c.rect(x, y, w, h)
  }
  c.clip()
  const g = c.createLinearGradient(x, y, x, y + h)
  g.addColorStop(0, sky)
  g.addColorStop(0.7, glow)
  g.addColorStop(1, glow)
  c.fillStyle = g
  c.fillRect(x, y, w, h)
  // 太阳
  c.fillStyle = alphaOf('#FFFFFF', 0.55)
  c.beginPath()
  c.arc(x + w * (0.2 + R() * 0.6), y + h * (0.25 + R() * 0.2), Math.min(w, h) * 0.08, 0, Math.PI * 2)
  c.fill()
  // 远山
  c.fillStyle = mid
  c.beginPath()
  c.moveTo(x, y + h)
  const n = 7
  for (let i = 0; i <= n; i += 1) c.lineTo(x + (w * i) / n, y + h * (0.48 + R() * 0.22))
  c.lineTo(x + w, y + h)
  c.closePath()
  c.fill()
  // 近处楼群 / 树
  c.fillStyle = dark
  let bx = x
  while (bx < x + w) {
    const bw = w * (0.05 + R() * 0.08)
    const bh = h * (0.12 + R() * 0.3)
    c.fillRect(bx, y + h - bh, bw * 0.92, bh)
    bx += bw
  }
  c.restore()
}

/** 头像：圆 / 圆角方块 + 名字第一个字 */
export function avatar(c: C, cx: number, cy: number, size: number, name: string, color: string, shape: 'circle' | 'square', font: string): void {
  c.save()
  c.fillStyle = color
  if (shape === 'circle') {
    c.beginPath()
    c.arc(cx, cy, size / 2, 0, Math.PI * 2)
    c.fill()
  } else {
    rr(c, cx - size / 2, cy - size / 2, size, size, size * 0.14)
    c.fill()
  }
  c.fillStyle = '#FFFFFF'
  c.font = font
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(Array.from(name)[0] ?? '?', cx, cy + size * 0.03)
  c.restore()
}

export const AVATAR_COLORS = ['#F2994A', '#56CCF2', '#6FCF97', '#BB6BD9', '#EB5757', '#2D9CDB', '#F2C94C', '#9B51E0', '#27AE60']

/**
 * 纸纹：一百来根很短很细的纤维（按页面随机数，同一页每次一样）。
 * 页面常被放大四五倍看，纤维要按「推近了也只是细小的毛」来定尺寸，长了就成了一道道划痕。
 */
export function fibers(c: C, x: number, y: number, w: number, h: number, seed: number, color: string, n = 120): void {
  c.save()
  c.fillStyle = color
  for (let i = 0; i < n; i += 1) {
    const a = Math.sin(seed * 91.7 + i * 12.9898) * 43758.5453
    const fx = a - Math.floor(a)
    const b = Math.sin(seed * 47.3 + i * 78.233) * 24634.6345
    const fy = b - Math.floor(b)
    const d = Math.sin(seed * 13.1 + i * 4.7) * 9631.17
    const fl = d - Math.floor(d)
    c.fillRect(x + fx * w, y + fy * h, 4 + fl * 18, 0.7)
  }
  c.restore()
}

/** 中文数字（章节号） */
export function cnNum(n: number): string {
  const d = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
  if (n < 10) return d[n]
  if (n < 20) return `十${n % 10 ? d[n % 10] : ''}`
  return `${d[Math.floor(n / 10)]}十${n % 10 ? d[n % 10] : ''}`
}

export { alphaOf, lumaOf }
