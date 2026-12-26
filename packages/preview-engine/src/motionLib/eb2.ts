/**
 * 动效「人像排版」分类（eb2-）：配套的口播排版文字和时间展示，照竖屏口播排版参考图做：
 * - 标题类：主副标题、斜切姓名条 / 漫画白卡、渐变横幅卡、封面大字、头顶弯字、竖排书法标题、暗色小标签；
 * - 关键词类：3D 卡牌关键词、清单打勾面板、编号胶囊清单、对话金句卡、信息胶囊卡、散落想法词、大小混排三行、巨大数字；
 * - 时间展示：圆弧刻度盘年份、滚码日期、翻页钟、刻度尺、竖排日期 + 竖向滚码年份。
 *
 * 和「人物聚焦」的区别：人物聚焦 是低饱和、柔投影、手绘感的「干净舒服」；人像排版 是排版感 —— 粗斜体、色块、卡片、
 * 3D 倾斜、巨字、数字和时间的机械动画，信息密度高。两套不要混用在同一条片子里。
 *
 * 约定同 kit.ts：尺寸按 m.u（短边 1%），动作按秒；竖屏是主场景，横屏字号收 15%。
 * 会出现 / 弹出 / 滚动的元件自带 sounds（放上时间线时由桌面端合成挂到片段上）；声音时间点按默认节奏写死，元件内部节奏也是固定的。
 */
import type { MotionAssetDef } from '../motion'
import type { MotionSoundCue } from '../motionSound'
import { fontFamilyOf } from '../fontKit'
import {
  E,
  P,
  TAU,
  card,
  check,
  chars,
  clamp,
  clipRect,
  dot,
  fillRR,
  glass,
  hash,
  lerp,
  lin,
  luma,
  measure,
  motion,
  noShadow,
  photo,
  photoCircle,
  rgba,
  rr,
  shade,
  shadow,
  shineFill,
  splitItems,
  strokeRR,
  text,
  countUp,
  type C,
  type M,
  type MotionSpec
} from './kit'

function withSound(spec: MotionSpec, sounds: MotionSoundCue[]): MotionAssetDef {
  return { ...motion(spec), sounds }
}

/** 字号：参数按 u，横屏收 15% */
const sz = (m: M, n: number): number => m.u * n * (m.P ? 1 : 0.85)

const POS: Array<[string, string]> = [
  ['top', '顶部'],
  ['upper', '上三分之一'],
  ['center', '画面中间'],
  ['chest', '胸前'],
  ['low', '字幕上方']
]

function posY(m: M, pos: string): number {
  const P0: Record<string, number> = { top: 0.14, upper: 0.27, center: 0.45, chest: 0.6, low: 0.7 }
  const L0: Record<string, number> = { top: 0.16, upper: 0.3, center: 0.5, chest: 0.66, low: 0.78 }
  return m.h * ((m.P ? P0 : L0)[pos] ?? 0.45)
}

function scaledAt(c: C, x: number, y: number, s: number, draw: () => void): void {
  if (s <= 0.002) return
  c.save()
  c.translate(x, y)
  c.scale(s, s)
  c.translate(-x, -y)
  draw()
  c.restore()
}

/** 自定的深色字（印在浅色版面上）：不再垫压在视频上用的黑投影。空串 = 原来的白字，照旧带投影 */
const darkInk = (ink: string): boolean => !!ink && luma(ink) < 0.5

/** Anton（随包的窄粗西文，kit 的字体档里没有）：字体串和 text() 同一套写法（Anton 只有 400 一档） */
const antonFont = (size: number): string => `400 ${Math.max(1, Math.round(size))}px ${fontFamilyOf('anton')}`
function antonWidth(c: C, s: string, size: number): number {
  c.font = antonFont(size)
  return c.measureText(s).width
}
/** 一行 Anton 字（居中；投影 / 透明度 / 基线同 text() 的选项） */
function antonText(c: C, s: string, x: number, y: number, o: { size: number; color: string; a?: number; shadow?: string; blur?: number; oy?: number; base?: CanvasTextBaseline }): void {
  const a = o.a ?? 1
  if (!s || a <= 0.002) return
  c.save()
  c.font = antonFont(o.size)
  c.textAlign = 'center'
  c.textBaseline = o.base ?? 'middle'
  c.globalAlpha *= a
  if (o.shadow) {
    c.shadowColor = o.shadow
    c.shadowBlur = o.blur ?? o.size * 0.25
    c.shadowOffsetY = o.oy ?? 0
  }
  c.fillStyle = o.color
  c.fillText(s, x, y)
  c.restore()
}

/** 片段里第几个元素出现的时间点：固定节奏（声音按它写死） */
const at = (start: number, gap: number, i: number): number => start + gap * i

/** 黄色波浪下划线（封面字底下那一笔） */
function wavy(c: C, x0: number, x1: number, y: number, amp: number, k: number, color: string, lw: number): void {
  if (k <= 0) return
  const end = lerp(x0, x1, clamp(k))
  c.save()
  c.strokeStyle = color
  c.lineWidth = lw
  c.lineCap = 'round'
  c.beginPath()
  for (let x = x0; x <= end; x += Math.max(2, lw * 0.6)) {
    const yy = y + Math.sin(((x - x0) / Math.max(1, amp * 3.2)) * Math.PI) * amp
    if (x === x0) c.moveTo(x, yy)
    else c.lineTo(x, yy)
  }
  c.stroke()
  c.restore()
}

// ── 中文数字（竖排日期用） ────────────────────────────────────────────
const CN = '零一二三四五六七八九'
function cnNum(n: number): string {
  const v = Math.max(0, Math.min(99, Math.round(n)))
  if (v < 10) return CN[v]
  if (v === 10) return '十'
  if (v < 20) return `十${CN[v % 10]}`
  return `${CN[Math.floor(v / 10)]}十${v % 10 ? CN[v % 10] : ''}`
}

/** 「2026-10-26」「2026年10月26日」「10/26」都能读出年 / 月 / 日（读不到的给 0） */
function parseDate(raw: string): { y: number; mo: number; d: number } {
  const nums = (raw.match(/\d+/g) ?? []).map(Number)
  if (nums.length >= 3) return { y: nums[0], mo: nums[1], d: nums[2] }
  if (nums.length === 2) return nums[0] > 31 ? { y: nums[0], mo: nums[1], d: 0 } : { y: 0, mo: nums[0], d: nums[1] }
  return { y: nums[0] ?? 0, mo: 0, d: 0 }
}

/** 时间展示共用的深色底板（参考图里的灰黑圆角板） */
function timePanel(m: M, cx: number, cy: number, w: number, h: number): void {
  if (!m.b('panel', true)) return
  const k = m.k(0, 0.35)
  if (k <= 0) return
  m.c.save()
  m.c.globalAlpha *= k
  glass(m.c, cx - w / 2, cy - h / 2, w, h, m.u * 3, { a: 0.62, tint: '#1c1d21' })
  m.c.restore()
}

const GOLD = '#e8c27a'
const GOLD_HI = '#fff1c8'

/** 时间展示下面那行说明（空 = 不画）：字色跟 ink（空 = 白字带投影，深色字不垫投影） */
const TIME_NOTE = 3.4
function timeNote(m: M, s: string, x: number, y: number, inkC: string, k: number): void {
  if (!s.trim() || k <= 0) return
  const ns = sz(m, TIME_NOTE)
  text(m.c, s, x, y, { size: ns, weight: 700, color: inkC || '#f2f2f2', a: k, ls: ns * 0.06, maxW: m.w * 0.6, shadow: darkInk(inkC) ? undefined : 'rgba(0,0,0,0.5)', blur: ns * 0.2 })
}

export const EB2_MOTIONS: MotionAssetDef[] = [
  // ── 主副标题 ───────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-title-stack',
      name: '主副标题（粗斜体主标题 + 副标题）',
      cat: 'eb2',
      sec: 4,
      build: 0.8,
      exit: 0.3,
      note: '口播排版最常见的一组标题：粗斜体主标题从左边滑进来，副标题逐字跟出来（前面可加「*」）。压在画面上用白字黑边 + 黄副标题，浅色版面用深蓝，暗色版面用白→薄荷渐变',
      params: [
        P.text('title', '主标题', '主标题内容'),
        P.text('sub', '副标题', '副标题内容位置参考'),
        P.pick('look', '配色', 'white', [
          ['white', '白字黑边 + 黄副标题'],
          ['navy', '深蓝字（浅色版面）'],
          ['mint', '白→薄荷渐变（暗色版面）']
        ]),
        P.pick('pos', '位置', 'top', POS),
        P.pick('align', '对齐', 'left', [
          ['left', '左对齐'],
          ['center', '居中']
        ]),
        P.flag('star', '副标题前加「*」', false),
        P.color('fill', '主标题颜色（空 = 按配色）', ''),
        P.color('stroke', '主标题描边颜色（空 = 按配色）', ''),
        { ...P.color('subColor', '副标题颜色（空 = 按配色）', ''), when: [{ key: 'sub', not: [''] }] },
        P.pick('font', '标题字体', 'sans', [
          ['sans', '黑体（思源黑体）'],
          ['serif', '宋体（思源宋体）']
        ])
      ],
      draw(m) {
        const { c } = m
        const left = m.s('align', 'left') === 'left'
        const x0 = left ? m.w * 0.07 : m.w / 2
        const y = posY(m, m.s('pos', 'top'))
        const size = sz(m, 8.4)
        const look = m.s('look', 'white')
        const k = m.k(0, 0.42, E.outBack)
        const dx = (1 - m.k(0, 0.4)) * -m.u * 12
        const fillC = m.s('fill').trim()
        const strokeC = m.s('stroke').trim()
        const subC = m.s('subColor').trim()
        const fontFam = m.s('font', 'sans') === 'serif' ? ('serif' as const) : undefined
        const fill = fillC || (look === 'navy' ? '#1c4fa8' : look === 'mint' ? lin(c, 0, y - size * 0.5, 0, y + size * 0.5, ['#ffffff', '#9df0c6']) : '#ffffff')
        const stroke = strokeC || (look === 'navy' ? 'rgba(255,255,255,0.95)' : 'rgba(8,12,26,0.88)')
        m.alpha(clamp(m.k(0, 0.25)))
        scaledAt(c, x0, y, 0.9 + 0.1 * k, () => {
          text(c, m.s('title'), x0 + dx, y, {
            size,
            weight: 900,
            fam: fontFam,
            italic: true,
            color: fill,
            stroke,
            sw: size * 0.13,
            align: left ? 'left' : 'center',
            maxW: m.w * 0.86,
            shadow: 'rgba(0,0,0,0.35)',
            blur: size * 0.2,
            oy: size * 0.06
          })
        })
        const sub = `${m.b('star', false) ? '*' : ''}${m.s('sub')}`
        if (!sub.trim()) return
        const ss = size * 0.42
        const ks = m.k(0.25, 0.5, E.lin)
        chars(
          c,
          sub,
          x0 + dx * 0.4,
          y + size * 0.86,
          {
            size: ss,
            weight: 800,
            fam: fontFam,
            italic: true,
            color: subC || (look === 'navy' ? '#2c4470' : '#ffd23a'),
            stroke: look === 'navy' ? 'rgba(255,255,255,0.9)' : '#141414',
            sw: ss * 0.2,
            align: left ? 'left' : 'center',
            maxW: m.w * 0.84
          },
          (i, n) => {
            const a = clamp(ks * n * 1.3 - i)
            return a <= 0 ? null : { a, dy: (1 - a) * ss * 0.4 }
          }
        )
      }
    },
    [{ at: 0.02, sfx: 'swipe-text', gain: -11 }]
  ),

  // ── 斜切姓名条 / 漫画白卡 ──────────────────────────────────────────
  withSound(
    {
      id: 'eb2-name-slant',
      name: '斜切姓名条（蓝色斜切牌 + 黄色小签 / 漫画白卡）',
      cat: 'eb2',
      sec: 3.5,
      build: 0.7,
      exit: 0.3,
      note: '人物旁边的姓名条 / 小标题：蓝色斜切牌从左往右展开 + 下面一张黄色小签 + 指向人的小尖角；或者漫画风的倾斜白卡（网点投影 + 橙黄粗字 + 一行小字）。放在胸前或头侧',
      params: [
        P.text('title', '主字', '主标题内容'),
        P.text('sub', '小签 / 小字', 'SPECIAL CUT'),
        P.pick('look', '样式', 'blue', [
          ['blue', '蓝色斜切牌 + 黄色小签'],
          ['comic', '漫画倾斜白卡']
        ]),
        P.num('px', '位置·水平', 0.62, 0, 1, 0.005),
        P.num('py', '位置·垂直', 0.5, 0, 1, 0.005),
        P.color('fill', '牌子颜色', '#2160e8'),
        P.color('accent', '小签颜色', '#ffd23a')
      ],
      draw(m) {
        const { c } = m
        const cx = m.n('px', 0.62) * m.w
        const cy = m.n('py', 0.5) * m.h
        const title = m.s('title')
        const size = sz(m, 6.2)
        const look = m.s('look', 'blue')
        const tw = Math.min(m.w * 0.62, measure(c, title, { size, weight: 900, italic: true }))
        const w = tw + size * 1.6
        const h = size * 1.7
        const kOpen = m.k(0, 0.38, E.out4)
        const kSub = m.k(0.3, 0.3, E.outBack)
        if (look === 'comic') {
          c.save()
          c.translate(cx, cy)
          c.rotate(-0.1)
          scaledAt(c, 0, 0, Math.max(0.01, m.k(0, 0.35, E.outBack)), () => {
            // 网点投影
            c.save()
            c.beginPath()
            c.rect(-w / 2 + size * 0.35, -h / 2 + size * 0.35, w, h * 1.5)
            c.clip()
            c.fillStyle = 'rgba(0,0,0,0.55)'
            for (let yy = -h / 2; yy < h * 1.2; yy += size * 0.22) for (let xx = -w / 2; xx < w * 0.6; xx += size * 0.22) dot(c, xx + size * 0.4, yy + size * 0.4, size * 0.06, 'rgba(0,0,0,0.6)')
            c.restore()
            fillRR(c, -w / 2, -h / 2, w, h * 1.45, size * 0.12, '#ffffff')
            strokeRR(c, -w / 2, -h / 2, w, h * 1.45, size * 0.12, '#121212', size * 0.08)
            // 指向人的尖角
            c.fillStyle = '#ffffff'
            c.beginPath()
            c.moveTo(-w * 0.32, h * 0.92)
            c.lineTo(-w * 0.5 - size * 0.7, h * 1.4)
            c.lineTo(-w * 0.16, h * 0.92)
            c.fill()
            text(c, title, 0, -size * 0.05, { size, weight: 900, italic: true, color: '#ff9a1a', stroke: '#1a1a1a', sw: size * 0.14, maxW: w - size * 0.6 })
            text(c, m.s('sub'), w * 0.42, size * 0.95, { size: size * 0.36, weight: 700, color: '#333333', align: 'right', maxW: w * 0.8 })
          })
          c.restore()
          return
        }
        // 蓝色斜切牌：从左往右展开
        c.save()
        c.translate(cx, cy)
        c.transform(1, 0, -0.24, 1, 0, 0)
        c.save()
        c.beginPath()
        c.rect(-w / 2 - size, -h, (w + size * 2) * kOpen, h * 2)
        c.clip()
        shadow(c, 'rgba(0,0,0,0.35)', size * 0.4, size * 0.12)
        fillRR(c, -w / 2, -h / 2, w, h, size * 0.14, lin(c, 0, -h / 2, 0, h / 2, [m.col('fill', '#2160e8'), rgba(m.col('fill', '#2160e8'), 0.82)]))
        noShadow(c)
        fillRR(c, -w / 2, -h / 2, w, h * 0.12, [size * 0.14, size * 0.14, 0, 0], 'rgba(255,255,255,0.25)')
        // 尖角
        c.fillStyle = m.col('fill', '#2160e8')
        c.beginPath()
        c.moveTo(w * 0.28, h / 2 - 1)
        c.lineTo(w * 0.4, h / 2 + size * 0.7)
        c.lineTo(w * 0.42, h / 2 - 1)
        c.fill()
        c.restore()
        c.restore()
        if (kOpen > 0.4) text(c, title, cx, cy, { size, weight: 900, italic: true, color: '#ffffff', a: clamp((kOpen - 0.4) * 2.5), maxW: tw + 1, shadow: 'rgba(0,0,0,0.3)', blur: size * 0.15 })
        const sub = m.s('sub')
        if (sub.trim() && kSub > 0) {
          const ss = size * 0.36
          const sw = measure(c, sub, { size: ss, weight: 800 }) + ss * 1.6
          const sx = cx - w / 2 + sw / 2 - size * 0.2
          const sy = cy + h / 2 + ss * 0.6
          scaledAt(c, sx, sy, kSub, () => {
            c.save()
            c.translate(sx, sy)
            c.transform(1, 0, -0.24, 1, 0, 0)
            fillRR(c, -sw / 2, -ss * 0.8, sw, ss * 1.6, ss * 0.2, m.col('accent', '#ffd23a'))
            c.restore()
            text(c, `— ${sub} —`, sx, sy, { size: ss, weight: 800, italic: true, color: '#1b2a55' })
          })
        }
      }
    },
    [
      { at: 0.02, sfx: 'swipe', gain: -12 },
      { at: 0.32, sfx: 'pop', gain: -13 }
    ]
  ),

  // ── 渐变横幅卡 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-banner',
      name: '渐变横幅卡（粉青渐变卡 + 歪斜粗大字 + 小字）',
      cat: 'eb2',
      sec: 3.5,
      build: 0.6,
      exit: 0.3,
      note: '章节 / 主题牌子：上粉下青的渐变圆角卡弹出来，歪着的白色粗大字砸在卡上（比卡大一圈、冲出边），卡的下半截一行字距拉开的小字。黑点阵 / 抠像描边的版面上放在头顶',
      params: [
        P.text('title', '大字', '人物排版'),
        P.text('sub', '小字', '6种画面排版'),
        P.color('fill', '上半颜色', '#ff6b8a'),
        P.color('fill2', '下半颜色', '#1aa3a8'),
        P.pick('pos', '位置', 'top', POS)
      ],
      draw(m) {
        const { c } = m
        const cy = posY(m, m.s('pos', 'top')) + m.u * 3
        const cw = m.w * 0.78
        const ch = sz(m, 19)
        const cx = m.w / 2
        const kCard = m.k(0, 0.35, E.outBack)
        const kSlam = m.k(0.12, 0.3, E.out3)
        scaledAt(c, cx, cy, kCard, () => {
          shadow(c, 'rgba(0,0,0,0.4)', m.u * 3, m.u * 0.8)
          fillRR(c, cx - cw / 2, cy - ch / 2, cw, ch, m.u * 2, lin(c, 0, cy - ch / 2, 0, cy + ch / 2, [m.col('fill', '#ff6b8a'), [0.55, m.col('fill', '#ff6b8a')], [0.62, m.col('fill2', '#1aa3a8')], m.col('fill2', '#1aa3a8')]))
          noShadow(c)
          strokeRR(c, cx - cw / 2, cy - ch / 2, cw, ch, m.u * 2, 'rgba(255,255,255,0.35)', m.u * 0.4)
          const ss = sz(m, 3.6)
          text(c, m.s('sub'), cx, cy + ch * 0.3, { size: ss, weight: 800, color: '#ffffff', ls: ss * 0.25, maxW: cw * 0.86 })
        })
        if (kSlam <= 0) return
        const size = sz(m, 11)
        c.save()
        c.translate(cx, cy - ch * 0.1)
        c.rotate(-0.07)
        const s = 1 + (1 - kSlam) * 0.9
        c.scale(s, s)
        m.alpha(clamp(kSlam * 2))
        text(c, m.s('title'), 0, 0, { size, weight: 900, italic: true, color: '#ffffff', maxW: cw * 1.04, shadow: 'rgba(40,0,20,0.55)', blur: size * 0.12, oy: size * 0.07, ls: size * 0.04 })
        c.restore()
      }
    },
    [
      { at: 0.02, sfx: 'pop', gain: -12 },
      { at: 0.14, sfx: 'title-hit', gain: -11 }
    ]
  ),

  // ── 3D 卡牌关键词 ─────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-card-stack',
      name: '3D 卡牌关键词（倾斜发光卡依次滑入，讲到谁谁亮）',
      cat: 'eb2',
      sec: 4.5,
      build: 1,
      exit: 0.3,
      note: '一口气说两三个要点：人物在一边，另一边三张倾斜的发光卡片依次滑进来（卡面可以放图），点亮时间（times）给了就讲到哪张亮哪张，其余压暗。人物抠像描边 + 暗科技底的版面最搭',
      params: [
        P.text('items', '卡片文字（| 分隔，2–4 张）', '卡牌关键词-1|卡牌关键词-2|卡牌关键词-3'),
        P.image('img', '卡面图 1'),
        P.image('img2', '卡面图 2'),
        P.image('img3', '卡面图 3'),
        P.pick('side', '卡片在', 'right', [
          ['right', '右边'],
          ['left', '左边']
        ]),
        P.text('times', '点亮的秒数（逗号分隔，空 = 全亮）', ''),
        P.color('edge', '卡边发光色', '#bfe1ff'),
        P.color('cardFill', '卡面底色（空 = 深蓝；填了且这张没配图 = 纯色卡）', ''),
        P.color('ink', '卡片字色（空 = 白字）', '')
      ],
      draw(m) {
        const { c } = m
        const items = splitItems(m.s('items')).slice(0, 4)
        if (!items.length) return
        const right = m.s('side', 'right') !== 'left'
        const cw = m.P ? m.w * 0.46 : m.w * 0.3
        const ch = m.P ? m.h * 0.075 : m.h * 0.14
        const gap = ch * 0.22
        const x = right ? m.w * 0.94 - cw : m.w * 0.06
        const y0 = m.h * (m.P ? 0.36 : 0.22)
        const times = splitItems(m.s('times').replace(/[,，]/g, '|'))
          .map(Number)
          .filter((v) => Number.isFinite(v))
        let active = -1
        times.forEach((tt, i) => {
          if (m.t >= tt) active = i
        })
        const imgs = [m.s('img'), m.s('img2'), m.s('img3'), m.s('img')]
        const cardFill = m.s('cardFill').trim()
        const inkC = m.s('ink').trim()
        items.forEach((label, i) => {
          const k = m.k(at(0.15, 0.22, i), 0.4, E.out4)
          if (k <= 0) return
          const y = y0 + i * (ch + gap)
          const lit = active < 0 || active === i
          c.save()
          c.globalAlpha *= clamp(k * 1.6) * (lit ? 1 : 0.5)
          c.translate((1 - k) * (right ? m.w * 0.4 : -m.w * 0.4), 0)
          c.translate(x + cw / 2, y + ch / 2)
          c.transform(1, right ? -0.13 : 0.13, 0, 1, 0, 0)
          const s = active === i ? 1.06 : 1
          c.scale(s, s)
          c.translate(-cw / 2, -ch / 2)
          shadow(c, rgba(m.col('edge', '#bfe1ff'), lit ? 0.85 : 0.2), m.u * (lit ? 2.6 : 1), 0)
          fillRR(c, 0, 0, cw, ch, m.u * 0.8, cardFill || '#1d2b45')
          noShadow(c)
          // 填了卡面底色、这张又没配图：纯色卡（不画占位图和压暗渐变）
          if (!cardFill || (imgs[i] ?? '').trim()) {
            c.save()
            rr(c, 0, 0, cw, ch, m.u * 0.8)
            c.clip()
            photo(c, imgs[i] ?? '', 0, 0, cw, ch, 0, 210 + i * 25)
            c.fillStyle = cardFill ? lin(c, 0, 0, cw, 0, [rgba(cardFill, 0.72), rgba(cardFill, 0.25)]) : lin(c, 0, 0, cw, 0, ['rgba(10,18,40,0.72)', 'rgba(10,18,40,0.25)'])
            c.fillRect(0, 0, cw, ch)
            c.restore()
          }
          strokeRR(c, 0, 0, cw, ch, m.u * 0.8, lit ? '#eaf5ff' : 'rgba(234,245,255,0.5)', m.u * 0.45)
          const size = Math.min(ch * 0.46, sz(m, 4.4))
          text(c, label, cw * 0.08, ch / 2, { size, weight: 900, italic: true, color: inkC || '#ffffff', align: 'left', maxW: cw * 0.86, shadow: darkInk(inkC) ? undefined : 'rgba(0,0,0,0.6)', blur: size * 0.2 })
          c.restore()
        })
      }
    },
    [
      { at: 0.15, sfx: 'swipe', gain: -14 },
      { at: 0.37, sfx: 'swipe', gain: -14 },
      { at: 0.59, sfx: 'swipe', gain: -14 }
    ]
  ),

  // ── 清单打勾面板 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-checklist',
      name: '清单打勾面板（半透明面板 + 金色标题 + 1/2/3 + 红色对勾）',
      cat: 'eb2',
      sec: 4,
      build: 1.9,
      exit: 0.3,
      note: '总结几条要点：头顶一块半透明圆角面板，金色标题，下面 1. 2. 3. 逐条出来，每条右边弹一个红色圆形对勾（每 0.5 秒一条）。人物站在面板前面（抠像）效果最好',
      params: [
        P.text('title', '标题', '排版'),
        P.text('items', '要点（| 分隔，最多 4 条）', '这里是文字|这里是文字|这里是文字'),
        P.color('accent', '标题颜色', '#e8c27a'),
        P.color('tick', '对勾圆颜色', '#e8343a'),
        P.pick('pos', '位置', 'top', POS),
        P.color('panel', '面板颜色（空 = 半透明暗面板；填了 = 实色印刷面板）', ''),
        P.color('ink', '条目字色（空 = 白字）', '')
      ],
      draw(m) {
        const { c } = m
        const items = splitItems(m.s('items')).slice(0, 4)
        const panelC = m.s('panel').trim()
        const inkC = m.s('ink').trim()
        const size = sz(m, 4.6)
        const lh = size * 1.6
        const titleSize = sz(m, 7.5)
        const pw = m.P ? m.w * 0.66 : m.w * 0.42
        const ph = titleSize * 1.6 + items.length * lh + size * 1.2
        const cx = m.w / 2
        const top = posY(m, m.s('pos', 'top')) - titleSize * 0.8
        const kP = m.k(0, 0.4, E.out3)
        c.save()
        c.globalAlpha *= kP
        c.translate(0, (1 - kP) * m.u * 4)
        if (panelC) card(c, cx - pw / 2, top, pw, ph, m.u * 2.6, panelC, { shadow: 'rgba(0,0,0,0.16)', blur: m.u * 2, oy: m.u * 0.5 })
        else glass(c, cx - pw / 2, top, pw, ph, m.u * 2.6, { a: 0.42, tint: '#6d675f', edge: 'rgba(255,255,255,0.3)' })
        text(c, m.s('title'), cx, top + titleSize * 0.9, { size: titleSize, weight: 900, fam: 'serif', color: m.col('accent', GOLD), maxW: pw * 0.86, shadow: panelC ? undefined : 'rgba(0,0,0,0.3)', blur: titleSize * 0.15 })
        c.restore()
        items.forEach((item, i) => {
          const t0 = at(0.45, 0.5, i)
          const k = m.k(t0, 0.3, E.out3)
          if (k <= 0) return
          const y = top + titleSize * 1.75 + i * lh + lh * 0.4
          const label = `${i + 1}.${item}`
          const tw = Math.min(pw * 0.7, measure(c, label, { size, weight: 700 }))
          const x = cx - (tw + size * 1.6) / 2
          text(c, label, x + (1 - k) * -m.u * 3, y, { size, weight: 700, color: inkC || '#ffffff', align: 'left', a: k, maxW: pw * 0.7, shadow: panelC || darkInk(inkC) ? undefined : 'rgba(0,0,0,0.35)', blur: size * 0.2 })
          const kc = m.k(t0 + 0.12, 0.3, E.outBack)
          if (kc <= 0) return
          const r = size * 0.55
          const tx = x + tw + size * 1.05
          scaledAt(c, tx, y, kc, () => {
            dot(c, tx, y, r * 1.08, '#ffffff')
            dot(c, tx, y, r, m.col('tick', '#e8343a'))
            check(c, tx, y + r * 0.04, r * 1.05, m.k(t0 + 0.2, 0.2, E.out2), '#ffffff', r * 0.28)
          })
        })
      }
    },
    [
      { at: 0.55, sfx: 'correct', gain: -12 },
      { at: 1.05, sfx: 'correct', gain: -12 },
      { at: 1.55, sfx: 'correct', gain: -12 }
    ]
  ),

  // ── 编号胶囊清单 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-numbered',
      name: '编号胶囊清单（#01 #02 #03 + 彩色斜胶囊 + 物品图）',
      cat: 'eb2',
      sec: 4,
      build: 1.2,
      exit: 0.3,
      note: '分类 / 品类清单：半透明的大号编号「#01」，后面一条彩色斜胶囊写类目，胶囊尾巴上压一张物品图（可选）。每 0.25 秒弹一条，放在人物胸前一侧',
      params: [
        P.text('items', '类目（| 分隔，最多 4 条）', '美妆|穿搭|鞋包'),
        P.image('img', '物品图 1'),
        P.image('img2', '物品图 2'),
        P.image('img3', '物品图 3'),
        P.num('px', '整组位置·水平', 0.6, 0, 1, 0.005),
        P.num('py', '第一条位置·垂直', 0.46, 0, 1, 0.005),
        P.color('pill', '胶囊颜色（空 = 粉 / 青 / 橙 / 紫轮换）', ''),
        P.color('pillInk', '胶囊字色（空 = 白字）', ''),
        P.color('numColor', '编号颜色（空 = 半透明白）', '')
      ],
      draw(m) {
        const { c } = m
        const items = splitItems(m.s('items')).slice(0, 4)
        const colors = ['#ff6fa5', '#23b5b0', '#ff7a2c', '#7b6cff']
        const pillC = m.s('pill').trim()
        const pillInk = m.s('pillInk').trim()
        const numC = m.s('numColor').trim()
        const size = sz(m, 5.2)
        const ch = size * 1.7
        const gap = ch * 0.55
        const cx = m.n('px', 0.6) * m.w
        const y0 = m.n('py', 0.46) * m.h
        const imgs = [m.s('img'), m.s('img2'), m.s('img3'), '']
        items.forEach((label, i) => {
          const k = m.k(at(0.1, 0.25, i), 0.35, E.outBack)
          if (k <= 0) return
          const y = y0 + i * (ch + gap)
          const tw = measure(c, label, { size, weight: 900, italic: true })
          const cw = tw + size * 2.2 + (imgs[i] ? size * 2.4 : 0)
          const x = cx - cw / 2 + size * 1.2
          c.save()
          c.globalAlpha *= clamp(k * 2)
          scaledAt(c, x, y, k, () => {
            c.save()
            c.translate(x, y)
            c.transform(1, 0, -0.2, 1, 0, 0)
            shadow(c, 'rgba(0,0,0,0.3)', size * 0.4, size * 0.1)
            const pc = pillC || colors[i % 4]
            fillRR(c, 0, -ch / 2, cw, ch, ch / 2, lin(c, 0, 0, cw, 0, [pc, rgba(pc, 0.78)]))
            noShadow(c)
            fillRR(c, ch * 0.2, -ch / 2 + ch * 0.12, cw - ch * 0.4, ch * 0.16, ch * 0.08, 'rgba(255,255,255,0.28)')
            c.restore()
            text(c, label, x + size * 0.9, y + size * 0.03, { size, weight: 900, italic: true, color: pillInk || '#ffffff', align: 'left', shadow: darkInk(pillInk) ? undefined : 'rgba(0,0,0,0.25)', blur: size * 0.1 })
            if (imgs[i]) {
              const iw = size * 2.6
              c.save()
              shadow(c, 'rgba(0,0,0,0.35)', size * 0.5, size * 0.15)
              photo(c, imgs[i], x + cw - iw * 0.8, y - iw * 0.62, iw, iw * 1.1, size * 0.25)
              c.restore()
            }
            // 半透明大号编号压在胶囊前头
            const ns = size * 1.5
            text(c, `#0${i + 1}`, x - size * 0.4, y, { size: ns, weight: 900, fam: 'serif', italic: true, color: numC || 'rgba(255,255,255,0.42)', align: 'right', stroke: 'rgba(0,0,0,0.25)', sw: ns * 0.04 })
          })
          c.restore()
        })
      }
    },
    [
      { at: 0.1, sfx: 'pop', gain: -13 },
      { at: 0.35, sfx: 'pop', gain: -13, pitch: 2 },
      { at: 0.6, sfx: 'pop', gain: -13, pitch: 4 }
    ]
  ),

  // ── 对话金句卡 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-chat-quote',
      name: '对话金句卡（圆头像 + 黄色标题 + 白色说明卡，左右交替）',
      cat: 'eb2',
      sec: 5,
      build: 1.6,
      exit: 0.3,
      note: '把一段观点拆成三张聊天式卡片：圆形头像 + 黄色小标题 + 白色说明卡（带青色尖角指向头像），一左一右交替、每 0.5 秒一张。适合干货、法律、职场类口播的整屏信息页（人物不出镜或缩在角落）',
      params: [
        P.text('title', '小标题（| 分隔；只写一个就三张都用它）', '做事要学会换角度思考'),
        P.text('items', '三段说明（| 分隔）', '不知道大家有没有发现，很多问题本质并不复杂。|我们想多了，换个角度瞬间就能想通。|先做再说，边做边改。'),
        P.image('avatar', '头像'),
        P.color('accent', '小标题颜色', '#ffd23a'),
        P.color('tab', '尖角颜色', '#2fe0d0')
      ],
      draw(m) {
        const { c } = m
        const items = splitItems(m.s('items')).slice(0, 3)
        const titles = splitItems(m.s('title'))
        // 竖屏三行压在 0.1–0.67 之间，给底部字幕留位置
        const rowH = m.h * (m.P ? 0.21 : 0.27)
        const y0 = m.h * (m.P ? 0.1 : 0.06)
        const r = m.P ? m.w * 0.11 : m.h * 0.11
        const cardW = m.P ? m.w * 0.56 : m.w * 0.34
        const size = sz(m, 3.3)
        items.forEach((body, i) => {
          const t0 = at(0.1, 0.5, i)
          const kA = m.k(t0, 0.32, E.outBack)
          if (kA <= 0) return
          const leftAv = i % 2 === 0
          const cy = y0 + i * rowH + rowH * 0.5
          const ax = leftAv ? m.w * 0.16 : m.w * 0.84
          scaledAt(c, ax, cy, kA, () => {
            shadow(c, 'rgba(0,0,0,0.4)', m.u * 2, m.u * 0.5)
            dot(c, ax, cy, r + m.u * 0.6, '#ffffff')
            noShadow(c)
            photoCircle(c, m.s('avatar'), ax, cy, r, 30)
          })
          const kC = m.k(t0 + 0.12, 0.32, E.out3)
          if (kC <= 0) return
          const cx0 = leftAv ? ax + r * 0.9 : ax - r * 0.9 - cardW
          const lines = Math.min(4, Math.ceil(measure(c, body, { size, weight: 600 }) / (cardW * 0.86)))
          const cardH = Math.max(size * 3.4, lines * size * 1.5 + size * 1.4)
          const cardY = cy - cardH * 0.28
          c.save()
          c.globalAlpha *= kC
          c.translate((1 - kC) * (leftAv ? -m.u * 5 : m.u * 5), 0)
          const ts = sz(m, 4.2)
          text(c, titles[i] ?? titles[0] ?? '', leftAv ? cx0 + cardW : cx0, cardY - ts * 0.85, { size: ts, weight: 900, color: m.col('accent', '#ffd23a'), align: leftAv ? 'right' : 'left', maxW: cardW, shadow: 'rgba(0,0,0,0.4)', blur: ts * 0.15 })
          // 尖角
          c.fillStyle = m.col('tab', '#2fe0d0')
          c.beginPath()
          if (leftAv) {
            c.moveTo(cx0 + size * 0.2, cardY + size * 0.3)
            c.lineTo(cx0 - size * 1.4, cardY + cardH * 0.5)
            c.lineTo(cx0 + size * 0.2, cardY + cardH * 0.85)
          } else {
            c.moveTo(cx0 + cardW - size * 0.2, cardY + size * 0.3)
            c.lineTo(cx0 + cardW + size * 1.4, cardY + cardH * 0.5)
            c.lineTo(cx0 + cardW - size * 0.2, cardY + cardH * 0.85)
          }
          c.fill()
          shadow(c, 'rgba(0,0,0,0.3)', m.u * 1.6, m.u * 0.4)
          fillRR(c, cx0, cardY, cardW, cardH, size * 0.45, '#ffffff')
          noShadow(c)
          const words = Array.from(body)
          let lineStr = ''
          let ly = cardY + size * 1.2
          let shown = 0
          const reveal = Math.floor(m.k(t0 + 0.2, 0.5, E.lin) * words.length)
          for (const ch of words) {
            if (shown >= reveal) break
            if (measure(c, lineStr + ch, { size, weight: 600 }) > cardW * 0.86) {
              text(c, lineStr, cx0 + cardW * 0.07, ly, { size, weight: 600, color: '#1b1b1b', align: 'left' })
              lineStr = ''
              ly += size * 1.5
              if (ly > cardY + cardH - size * 0.4) break
            }
            lineStr += ch
            shown += 1
          }
          if (lineStr && ly <= cardY + cardH - size * 0.4) text(c, lineStr, cx0 + cardW * 0.07, ly, { size, weight: 600, color: '#1b1b1b', align: 'left' })
          c.restore()
        })
      }
    },
    [
      { at: 0.1, sfx: 'message-in', gain: -12 },
      { at: 0.6, sfx: 'message-in', gain: -12 },
      { at: 1.1, sfx: 'message-in', gain: -12 }
    ]
  ),

  // ── 信息胶囊卡 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-info-pills',
      name: '信息胶囊卡（圆头像标题 + 三张圆图胶囊说明）',
      cat: 'eb2',
      sec: 5,
      build: 1.3,
      exit: 0.3,
      note: '科普 / 测评的整屏信息页：上面圆头像 + 中文大标题 + 英文小字，下面三张半透明胶囊，每张左边一张圆形物品图、大名字、两行说明，依次弹出。底色用纯色 / 纸纹版面（fx-eb2 系列或画布底色）',
      params: [
        P.text('title', '标题', '水果介绍'),
        P.text('en', '英文小字', 'Fruit Introduction'),
        P.text('names', '名字（| 分隔）', '荔枝|榴莲|香蕉'),
        P.text('descs', '说明（| 分隔）', '热带水果，果肉白嫩多汁，清甜。|热带「水果之王」，果肉金黄绵密。|四季常见，软糯香甜，富含钾。'),
        P.image('avatar', '头像'),
        P.image('img', '图 1'),
        P.image('img2', '图 2'),
        P.image('img3', '图 3'),
        P.color('tone', '胶囊颜色', '#41604f')
      ],
      draw(m) {
        const { c } = m
        const names = splitItems(m.s('names')).slice(0, 3)
        const descs = splitItems(m.s('descs'))
        const imgs = [m.s('img'), m.s('img2'), m.s('img3')]
        const ts = sz(m, 9)
        const hy = m.h * (m.P ? 0.17 : 0.18)
        const kH = m.k(0, 0.4, E.out3)
        c.save()
        c.globalAlpha *= kH
        text(c, m.s('title'), m.w * 0.08, hy, { size: ts, weight: 900, fam: 'serif', color: '#ffffff', align: 'left', maxW: m.w * 0.55, shadow: 'rgba(0,0,0,0.45)', blur: ts * 0.15 })
        text(c, m.s('en'), m.w * 0.08, hy + ts * 0.85, { size: ts * 0.36, weight: 400, fam: 'script', color: '#f3e7c4', align: 'left', maxW: m.w * 0.55 })
        c.restore()
        const ar = m.P ? m.w * 0.15 : m.h * 0.14
        const kAv = m.k(0.1, 0.35, E.outBack)
        if (kAv > 0)
          scaledAt(c, m.w * 0.8, hy, kAv, () => {
            dot(c, m.w * 0.8, hy, ar + m.u * 0.6, 'rgba(255,255,255,0.9)')
            photoCircle(c, m.s('avatar'), m.w * 0.8, hy, ar, 30)
          })
        const pw = m.P ? m.w * 0.84 : m.w * 0.56
        const ph = m.P ? m.h * 0.1 : m.h * 0.17
        const x = m.w / 2 - pw / 2
        names.forEach((name, i) => {
          const k = m.k(at(0.35, 0.3, i), 0.35, E.outBack)
          if (k <= 0) return
          const y = m.h * (m.P ? 0.33 : 0.34) + i * (ph * 1.25)
          c.save()
          c.globalAlpha *= clamp(k * 2)
          c.translate((1 - k) * m.u * 8, 0)
          fillRR(c, x, y, pw, ph, ph / 2, rgba(m.col('tone', '#41604f'), 0.82))
          strokeRR(c, x, y, pw, ph, ph / 2, 'rgba(255,255,255,0.7)', m.u * 0.35)
          const r = ph * 0.56
          shadow(c, 'rgba(0,0,0,0.35)', m.u, m.u * 0.3)
          dot(c, x + r * 0.7, y + ph / 2, r + m.u * 0.4, '#ffffff')
          noShadow(c)
          photoCircle(c, imgs[i] ?? '', x + r * 0.7, y + ph / 2, r, 40 + i * 30)
          const ns = Math.min(ph * 0.42, sz(m, 6))
          text(c, name, x + r * 0.7, y + ph / 2, { size: ns, weight: 900, fam: 'serif', color: '#ffffff', stroke: 'rgba(0,0,0,0.6)', sw: ns * 0.12 })
          const ds = sz(m, 2.7)
          const desc = descs[i] ?? ''
          const dx = x + r * 1.9
          const maxW = pw - r * 1.9 - ph * 0.4
          const half = Math.ceil(Array.from(desc).length / 2)
          text(c, Array.from(desc).slice(0, half).join(''), dx, y + ph * 0.36, { size: ds, weight: 500, fam: 'serif', color: '#ffffff', align: 'left', maxW })
          text(c, Array.from(desc).slice(half).join(''), dx, y + ph * 0.66, { size: ds, weight: 500, fam: 'serif', color: '#ffffff', align: 'left', maxW })
          c.restore()
        })
      }
    },
    [
      { at: 0.35, sfx: 'pop', gain: -13 },
      { at: 0.65, sfx: 'pop', gain: -13, pitch: 2 },
      { at: 0.95, sfx: 'pop', gain: -13, pitch: 4 }
    ]
  ),

  // ── 散落想法词 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-scatter-words',
      name: '散落想法词（几个词大小错落围着人，**重点** 金色大字）',
      cat: 'eb2',
      sec: 4,
      build: 1.2,
      exit: 0.4,
      note: '说一串心里话 / 痛点（「没思路」「没灵感」「多看多练是正解」）：几个词大小错落地散在脸周围，一个个由虚变实浮出来、慢慢漂，用 **词** 标出的那个变成金色大字。配圆形人像窗或暗色版面',
      params: [
        P.text('words', '词（| 分隔，**词** = 金色大字）', '没思路..|**剪辑**|没灵感|多看多练是正解...'),
        P.num('faceX', '人脸中心·水平', 0.5, 0, 1, 0.005),
        P.num('faceY', '人脸中心·垂直', 0.3, 0, 1, 0.005),
        P.color('accent', '大字颜色', '#e8c27a')
      ],
      draw(m) {
        const { c } = m
        const words = splitItems(m.s('words')).slice(0, 6)
        const fx = m.n('faceX', 0.5) * m.w
        const fy = m.n('faceY', 0.3) * m.h
        const slots: Array<[number, number]> = [
          [-0.26, 0.17],
          [-0.12, 0.26],
          [0.2, 0.22],
          [-0.08, 0.34],
          [0.28, 0.08],
          [-0.3, 0.02]
        ]
        words.forEach((raw, i) => {
          const big = /^\*\*.*\*\*$/.test(raw.trim())
          const word = raw.replace(/\*\*/g, '')
          const k = m.k(at(0.1, 0.24, i), 0.5, E.out3)
          if (k <= 0) return
          const [sx, sy] = slots[i % slots.length]
          const x = fx + sx * m.w + Math.sin(m.t * 0.9 + i * 1.7) * m.u * 0.6
          const y = fy + sy * m.h + Math.cos(m.t * 0.8 + i) * m.u * 0.5
          const size = sz(m, big ? 8.6 : 4.4 + hash(i * 3.1) * 0.8)
          c.save()
          c.filter = k < 0.98 ? `blur(${((1 - k) * size * 0.25).toFixed(1)}px)` : 'none'
          text(c, word, x, y + (1 - k) * size * 0.4, {
            size,
            weight: big ? 900 : 700,
            fam: big ? 'serif' : 'sans',
            color: big ? m.col('accent', GOLD) : 'rgba(235,235,235,0.88)',
            a: k,
            shadow: 'rgba(0,0,0,0.55)',
            blur: size * 0.25,
            maxW: m.w * 0.6
          })
          c.restore()
        })
      }
    },
    [{ at: 0.1, sfx: 'sparkle', gain: -15 }]
  ),

  // ── 大小混排三行 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-mixed-lines',
      name: '大小混排三行（左对齐，**重点行** 金色大字）',
      cat: 'eb2',
      sec: 4,
      build: 0.9,
      exit: 0.35,
      note: '一句金句拆成三行左对齐：普通行白色中字，**重点行** 金色大字拉开字距，一行行从下往上升起；底部可以加一层压暗渐变托住字。放在人物胸前到字幕上方',
      params: [
        P.text('lines', '三行（| 分隔，**行** = 重点）', '把碎片化的知识|**技巧思维**|打磨成一个个完整的作品'),
        P.color('accent', '重点行颜色', '#f2c86a'),
        P.num('px', '左边位置', 0.12, 0, 1, 0.005),
        P.num('py', '中间行位置·垂直', 0.58, 0, 1, 0.005),
        P.flag('shade', '底部压暗渐变', true),
        P.pick('font', '字体', 'sans', [
          ['sans', '黑体（思源黑体）'],
          ['serif', '宋体（思源宋体）']
        ]),
        P.color('ink', '普通行字色（空 = 白字）', '')
      ],
      draw(m) {
        const { c } = m
        const lines = splitItems(m.s('lines')).slice(0, 4)
        const fontFam = m.s('font', 'sans') === 'serif' ? ('serif' as const) : undefined
        const inkC = m.s('ink').trim()
        const x = m.n('px', 0.12) * m.w
        const yMid = m.n('py', 0.58) * m.h
        if (m.b('shade', true)) {
          const kS = m.k(0, 0.4)
          c.save()
          c.globalAlpha *= kS
          c.fillStyle = lin(c, 0, yMid - m.h * 0.2, 0, m.h, ['rgba(0,0,0,0)', [0.45, 'rgba(0,0,0,0.6)'], 'rgba(0,0,0,0.85)'])
          c.fillRect(0, yMid - m.h * 0.2, m.w, m.h)
          c.restore()
        }
        const sizes = lines.map((l) => (/^\*\*.*\*\*$/.test(l.trim()) ? sz(m, 7.6) : sz(m, 4.6)))
        const total = sizes.reduce((a, b) => a + b * 1.3, 0)
        let y = yMid - total / 2
        lines.forEach((raw, i) => {
          const big = /^\*\*.*\*\*$/.test(raw.trim())
          const str = raw.replace(/\*\*/g, '')
          const size = sizes[i]
          y += size * 0.65
          const k = m.k(at(0.05, 0.16, i), 0.42, E.out4)
          if (k > 0) {
            clipRect(c, 0, y - size * 0.75, m.w, size * 1.5)
            text(c, str, x, y + (1 - k) * size * 1.1, {
              size,
              weight: 900,
              fam: fontFam,
              color: big ? m.col('accent', '#f2c86a') : inkC || '#ffffff',
              align: 'left',
              ls: big ? size * 0.12 : 0,
              maxW: m.w - x - m.w * 0.06,
              shadow: darkInk(inkC) ? undefined : 'rgba(0,0,0,0.45)',
              blur: size * 0.15
            })
            c.restore()
          }
          y += size * 0.65
        })
      }
    },
    [{ at: 0.05, sfx: 'swipe-text', gain: -12 }]
  ),

  // ── 巨大数字 ───────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-big-number',
      name: '巨大数字（前后小字 + 红色巨大数字滚动落定）',
      cat: 'eb2',
      sec: 3.5,
      build: 1.4,
      exit: 0.3,
      note: '判决金额、涨幅、粉丝数这类要砸给观众的数字：上面一行白色结论（可空），下面「支付 54000 元补偿金」—— 数字是红色巨字，从 0 滚到目标值、落定时一震。法律 / 财经口播最常用',
      params: [
        P.text('title', '上面一行（空 = 不要）', '认定公司违法'),
        { ...P.num('titleGap', '上面一行离数字多高（倍字号）', 1.25, 0.8, 3, 0.05), when: [{ key: 'title', not: [''] }] },
        P.text('prefix', '数字前', '支付'),
        P.text('num', '数字', '54000'),
        P.text('suffix', '数字后', '元补偿金'),
        P.color('accent', '数字颜色', '#ff2b2b'),
        P.pick('pos', '位置', 'upper', POS),
        P.pick('font', '数字字体', 'sans', [
          ['sans', '粗黑数字（Bahnschrift）'],
          ['anton', 'Anton（窄粗西文）'],
          ['serif', '宋体（思源宋体）']
        ]),
        {
          ...P.color('ink', '前后小字和上面一行的字色（空 = 白字）', ''),
          whenAny: [
            { key: 'prefix', not: [''] },
            { key: 'suffix', not: [''] },
            { key: 'title', not: [''] }
          ]
        }
      ],
      draw(m) {
        const { c } = m
        const cy = posY(m, m.s('pos', 'upper'))
        const ts = sz(m, 6.6)
        const title = m.s('title')
        const inkC = m.s('ink').trim()
        const ink = inkC || '#ffffff'
        const flat = darkInk(inkC)
        const font = m.s('font', 'sans')
        const numFam = font === 'serif' ? ('serif' as const) : ('num' as const)
        if (title.trim()) text(c, title, m.w / 2, cy - ts * m.n('titleGap', 1.25), { size: ts, weight: 900, color: ink, a: m.k(0, 0.3), ls: ts * 0.06, maxW: m.w * 0.86, shadow: flat ? undefined : 'rgba(0,0,0,0.5)', blur: ts * 0.2 })
        const kN = m.k(0.2, 1, E.out3)
        const numStr = countUp(m.s('num', '54000'), kN)
        const ns = sz(m, 15)
        const ss = sz(m, 5)
        const pre = m.s('prefix')
        const suf = m.s('suffix')
        // 宽度按最终数字量，滚动途中不跳位
        const nw = font === 'anton' ? antonWidth(c, m.s('num', '54000'), ns) : measure(c, m.s('num', '54000'), { size: ns, weight: 900, fam: numFam })
        const pw = pre ? measure(c, pre, { size: ss, weight: 900 }) + ss * 0.2 : 0
        const sw = suf ? measure(c, suf, { size: ss, weight: 900 }) + ss * 0.2 : 0
        const total = Math.min(m.w * 0.94, pw + nw + sw)
        const f = total / Math.max(1, pw + nw + sw)
        const x0 = m.w / 2 - total / 2
        const landed = m.k(1.2, 0.3, E.lin)
        const bump = landed > 0 && landed < 1 ? Math.sin(landed * Math.PI) * 0.12 : 0
        const [shx, shy] = landed > 0 && landed < 1 ? [Math.sin(m.T * 80) * m.u * 0.6 * (1 - landed), Math.cos(m.T * 70) * m.u * 0.4 * (1 - landed)] : [0, 0]
        const a = m.k(0.1, 0.25)
        const base = cy + ns * 0.2
        if (pre) text(c, pre, x0 + shx, base + shy, { size: ss * f, weight: 900, color: ink, align: 'left', a, shadow: flat ? undefined : 'rgba(0,0,0,0.5)', blur: ss * 0.2, base: 'alphabetic' })
        scaledAt(c, x0 + pw * f + (nw * f) / 2, base - ns * 0.35 * f, 1 + bump, () => {
          const no = { size: ns * f, weight: 900, fam: numFam, color: m.col('accent', '#ff2b2b'), a, shadow: flat ? undefined : 'rgba(0,0,0,0.45)', blur: ns * 0.1, oy: ns * 0.03, base: 'alphabetic' as const }
          if (font === 'anton') antonText(c, numStr, x0 + pw * f + (nw * f) / 2 + shx, base + shy, no)
          else text(c, numStr, x0 + pw * f + (nw * f) / 2 + shx, base + shy, no)
        })
        if (suf) text(c, suf, x0 + (pw + nw + ss * 0.2) * f + shx, base + shy, { size: ss * f, weight: 900, color: ink, align: 'left', a, shadow: flat ? undefined : 'rgba(0,0,0,0.5)', blur: ss * 0.2, base: 'alphabetic' })
      }
    },
    [
      { at: 0.2, sfx: 'number-roll', gain: -10 },
      { at: 1.2, sfx: 'title-hit', gain: -11 }
    ]
  ),

  // ── 竖排书法标题 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-vertical-title',
      name: '竖排书法标题（竖排大字 + 竖线 + 竖排小字 + 红印章）',
      cat: 'eb2',
      sec: 4,
      build: 1.2,
      exit: 0.35,
      note: '国风 / 人文 / 判决结果：竖排的大字一个个晕开写出来，旁边一根细竖线和一列竖排小字，小字顶上盖一个红色印章（盖章那一下有声音）。放在人物一侧的空白处',
      params: [
        P.text('title', '竖排大字', '三年两个月'),
        P.text('sub', '竖排小字', '最终判处陈某有期徒刑'),
        P.text('seal', '印章字（1–2 个字，空 = 不盖）', '判决'),
        P.pick('look', '字体', 'brush', [
          ['brush', '书法（楷体）'],
          ['bold', '粗黑']
        ]),
        P.color('fill', '大字颜色', '#e53935'),
        P.num('px', '大字位置·水平', 0.78, 0, 1, 0.005),
        P.num('py', '整列中心·垂直', 0.3, 0, 1, 0.005)
      ],
      draw(m) {
        const { c } = m
        const title = Array.from(m.s('title').replace(/\s+/g, ''))
        const sub = Array.from(m.s('sub').replace(/\s+/g, ''))
        const brush = m.s('look', 'brush') === 'brush'
        const x = m.n('px', 0.78) * m.w
        const cy = m.n('py', 0.3) * m.h
        const size = Math.min(sz(m, 10), (m.h * (m.h>m.w && cy>=m.h*.29 ? .47 : .42)) / Math.max(1, title.length))
        const step = size * 1.05
        const top = cy - ((title.length - 1) * step) / 2
        title.forEach((ch, i) => {
          const k = m.k(at(0.05, 0.12, i), 0.35, E.out3)
          if (k <= 0) return
          c.save()
          c.filter = k < 0.95 ? `blur(${((1 - k) * size * 0.12).toFixed(1)}px)` : 'none'
          scaledAt(c, x, top + i * step, 1.18 - 0.18 * k, () => {
            text(c, ch, x, top + i * step, { size, weight: 900, fam: brush ? 'kai' : 'sans', color: m.col('fill', '#e53935'), a: k, shadow: 'rgba(0,0,0,0.4)', blur: size * 0.12 })
          })
          c.restore()
        })
        const ss = Math.min(sz(m, 3.8), (m.h * 0.4) / Math.max(1, sub.length))
        const sx = x + size * 0.95
        const lineK = m.k(0.2, 0.5, E.out3)
        const lineTop = top - size * 0.4
        const lineBot = top + (title.length - 1) * step + size * 0.4
        c.save()
        c.strokeStyle = 'rgba(255,255,255,0.8)'
        c.lineWidth = Math.max(1, m.u * 0.25)
        c.beginPath()
        c.moveTo(sx - ss * 0.9, lineTop)
        c.lineTo(sx - ss * 0.9, lerp(lineTop, lineBot, lineK))
        c.stroke()
        c.restore()
        const sealTxt = m.s('seal').trim()
        const sealH = sealTxt ? ss * 2.4 : 0
        const subTop = lineTop + sealH + ss * 0.6
        sub.forEach((ch, i) => {
          const k = m.k(at(0.35, 0.05, i), 0.25)
          if (k <= 0) return
          text(c, ch, sx, subTop + i * ss * 1.18, { size: ss, weight: 600, fam: brush ? 'kai' : 'sans', color: '#ffffff', a: k, shadow: 'rgba(0,0,0,0.5)', blur: ss * 0.3 })
        })
        if (sealTxt) {
          const kS = m.k(0.85, 0.22, E.out3)
          if (kS > 0) {
            const sw = ss * 1.6
            const sy = lineTop + sealH / 2
            scaledAt(c, sx, sy, 1.6 - 0.6 * kS, () => {
              c.save()
              c.globalAlpha *= kS
              fillRR(c, sx - sw / 2, sy - sealH / 2, sw, sealH, ss * 0.2, '#c62828')
              const cs = Array.from(sealTxt).slice(0, 2)
              cs.forEach((ch, i) => text(c, ch, sx, sy + (i - (cs.length - 1) / 2) * ss * 1.05, { size: ss * 0.9, weight: 900, fam: 'kai', color: '#fff4e6' }))
              c.restore()
            })
          }
        }
      }
    },
    [
      { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
      { at: 0.85, sfx: 'stamp', gain: -10 }
    ]
  ),

  // ── 封面大字 ───────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-cover-title',
      name: '封面大字（白粗字 + 黄色手写重点 + 波浪线，上下两组）',
      cat: 'eb2',
      sec: 3,
      build: 0.8,
      exit: 0.3,
      note: '开头 1–3 秒当封面用：顶部「3招教你」白粗字 + 「无痛学习!」黄色手写体、底下一笔黄波浪；底部两行，第二行黄色巨字黑描边。两组先后砸下来',
      params: [
        P.text('lead', '顶部白字', '3招教你'),
        P.text('hi', '顶部黄字（手写感）', '无痛学习!'),
        P.text('line2', '底部第一行', '雅思听力&阅读'),
        P.text('line3', '底部第二行（巨字）', '如何自学9分'),
        P.color('accent', '黄色', '#ffd84a')
      ],
      draw(m) {
        const { c } = m
        const acc = m.col('accent', '#ffd84a')
        const k1 = m.k(0, 0.3, E.out3)
        const k2 = m.k(0.3, 0.3, E.out3)
        const top = m.h * (m.P ? 0.12 : 0.16)
        const s1 = sz(m, 8.2)
        if (k1 > 0) {
          const lead = m.s('lead')
          const hi = m.s('hi')
          const lw = measure(c, lead, { size: s1, weight: 900 })
          const hw = measure(c, hi, { size: s1 * 1.2, weight: 700, fam: 'hand' })
          const sc = Math.min(1, (m.w * 0.9) / (lw + hw + s1 * 0.3))
          scaledAt(c, m.w / 2, top, (1 + (1 - k1) * 0.6) * sc, () => {
            const xs = m.w / 2 - (lw + hw + s1 * 0.3) / 2
            c.globalAlpha *= clamp(k1 * 2)
            text(c, lead, xs, top, { size: s1, weight: 900, color: '#ffffff', align: 'left', stroke: 'rgba(0,0,0,0.6)', sw: s1 * 0.08, shadow: 'rgba(0,0,0,0.4)', blur: s1 * 0.15 })
            c.save()
            c.translate(xs + lw + s1 * 0.3 + hw / 2, top - s1 * 0.05)
            c.rotate(-0.06)
            text(c, hi, 0, 0, { size: s1 * 1.2, weight: 700, fam: 'hand', color: acc, stroke: 'rgba(0,0,0,0.75)', sw: s1 * 0.1 })
            c.restore()
            wavy(c, xs + lw + s1 * 0.3, xs + lw + s1 * 0.3 + hw, top + s1 * 0.75, s1 * 0.09, m.k(0.2, 0.35, E.out2), acc, s1 * 0.09)
          })
        }
        if (k2 > 0) {
          const s2 = sz(m, 7.2)
          const s3 = sz(m, 12.5)
          const yb = m.h * (m.P ? 0.8 : 0.74)
          scaledAt(c, m.w / 2, yb, 1 + (1 - k2) * 0.5, () => {
            c.globalAlpha *= clamp(k2 * 2)
            text(c, m.s('line2'), m.w * 0.06, yb - s3 * 0.95, { size: s2, weight: 900, color: '#ffffff', align: 'left', maxW: m.w * 0.88, stroke: 'rgba(0,0,0,0.6)', sw: s2 * 0.08, shadow: 'rgba(0,0,0,0.4)', blur: s2 * 0.15 })
            text(c, m.s('line3'), m.w * 0.06, yb, { size: s3, weight: 900, color: acc, align: 'left', maxW: m.w * 0.9, stroke: '#1a1a1a', sw: s3 * 0.1, shadow: 'rgba(0,0,0,0.45)', blur: s3 * 0.12, oy: s3 * 0.04 })
          })
        }
      }
    },
    [
      { at: 0.02, sfx: 'title-hit', gain: -11 },
      { at: 0.32, sfx: 'title-hit', gain: -12, pitch: -2 }
    ]
  ),

  // ── 头顶弯字 ───────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-arc-title',
      name: '头顶弯字（一行字沿圆弧弯在头顶，逐字亮起）',
      cat: 'eb2',
      sec: 3.5,
      build: 0.9,
      exit: 0.35,
      note: '圆形人像窗 / 圆形蒙版上面那一圈弯字（「让你的视频更有趣」「蒙版缩圈」）：字沿圆弧排在头顶，从左到右一个个亮起。faceX / faceY 对准圆心，r 调到和圆一样大',
      params: [
        P.text('text', '弯字', '让你的视频更有趣'),
        P.num('faceX', '圆心·水平', 0.5, 0, 1, 0.005),
        P.num('faceY', '圆心·垂直', 0.42, 0, 1, 0.005),
        P.num('r', '半径（画面短边比例）', 0.36, 0.1, 0.6, 0.005),
        P.num('size', '字号', 4.6, 2, 12, 0.1),
        P.color('fill', '字色', '#ffd774')
      ],
      draw(m) {
        const { c } = m
        const list = Array.from(m.s('text').replace(/\s+/g, ''))
        const n = list.length
        if (!n) return
        const cx = m.n('faceX', 0.5) * m.w
        const cy = m.n('faceY', 0.42) * m.h
        const size = sz(m, m.n('size', 4.6))
        const r = m.n('r', 0.36) * Math.min(m.w, m.h) + size * 0.9
        const step = (size * 1.28) / r
        const a0 = -Math.PI / 2 - ((n - 1) * step) / 2
        list.forEach((ch, i) => {
          const k = m.k(at(0.05, 0.07, i), 0.3, E.outBack)
          if (k <= 0) return
          const a = a0 + i * step
          c.save()
          c.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
          c.rotate(a + Math.PI / 2)
          c.scale(Math.max(0.01, k), Math.max(0.01, k))
          text(c, ch, 0, 0, { size, weight: 900, color: m.col('fill', '#ffd774'), a: clamp(k * 2), stroke: 'rgba(20,14,0,0.7)', sw: size * 0.12, shadow: 'rgba(0,0,0,0.4)', blur: size * 0.2 })
          c.restore()
        })
      }
    },
    [{ at: 0.05, sfx: 'sparkle', gain: -13 }]
  ),

  // ── 暗色小标签 ─────────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-dot-label',
      name: '暗色小标签（「·视频画面」+ 一行说明）',
      cat: 'eb2',
      sec: 3,
      build: 0.6,
      exit: 0.3,
      note: '画面窗 / 素材条左上角的小标注：半透明暗底横向展开，白色宋体「· 视频画面」，下面一行小字说明（可空）。说明画面内容、标注版块时用，很轻，不抢字幕',
      params: [
        P.text('text', '标签', '视频画面'),
        P.text('note', '下面的说明（空 = 不要）', ''),
        P.num('px', '位置·水平（左边）', 0.07, 0, 1, 0.005),
        P.num('py', '位置·垂直', 0.42, 0, 1, 0.005)
      ],
      draw(m) {
        const { c } = m
        const x = m.n('px', 0.07) * m.w
        const y = m.n('py', 0.42) * m.h
        const size = sz(m, 4.6)
        const label = `· ${m.s('text')}`
        const tw = measure(c, label, { size, weight: 700, fam: 'serif' })
        const k = m.k(0, 0.35, E.out4)
        fillRR(c, x - size * 0.4, y - size * 0.8, (tw + size * 0.9) * k, size * 1.6, size * 0.12, 'rgba(22,26,34,0.7)')
        clipRect(c, x - size * 0.4, y - size, (tw + size * 0.9) * k, size * 2)
        text(c, label, x, y, { size, weight: 700, fam: 'serif', color: '#ffffff', align: 'left' })
        c.restore()
        const note = m.s('note')
        if (note.trim()) text(c, note, x, y + size * 1.6, { size: size * 0.6, weight: 600, fam: 'serif', color: '#ffffff', align: 'left', a: m.k(0.3, 0.3), shadow: 'rgba(0,0,0,0.6)', blur: size * 0.3 })
      }
    },
    [{ at: 0.02, sfx: 'subtitle', gain: -14 }]
  ),

  // ── 时间：圆弧刻度盘 ───────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-time-dial',
      name: '时间·圆弧刻度盘（年份沿圆弧转到目标年）',
      cat: 'eb2',
      sec: 3.5,
      build: 2,
      exit: 0.35,
      note: '讲到「那一年」「过去几年」：年份沿一段圆弧排着，像旋钮一样转，目标年转到正上方时亮成金色、下面落一个金色大年份（「手搓」质感，配齿轮 / 上发条声）',
      params: [
        P.num('from', '起始年', 2019, 1900, 2100, 1),
        P.num('to', '目标年', 2026, 1900, 2100, 1),
        P.text('unit', '大年份后面的字（空 = 不要）', ''),
        P.pick('pos', '位置', 'top', POS),
        P.flag('panel', '深色底板', true),
        P.text('note', '大年份下面一行说明（空 = 不要）', ''),
        P.color('ink', '弧线、刻度、年份和说明的字色（空 = 白色）', ''),
        P.color('accent', '目标年和大年份颜色（空 = 金色）', '')
      ],
      draw(m) {
        const { c } = m
        const inkC = m.s('ink').trim()
        const accC = m.s('accent').trim()
        const flat = darkInk(inkC)
        const note = m.s('note')
        const from = Math.round(m.n('from', 2019))
        const to = Math.round(m.n('to', 2026))
        const dir = from <= to ? 1 : -1
        const years: number[] = []
        for (let y = from; years.length < 40; y += dir) {
          years.push(y)
          if (y === to) break
        }
        const n = years.length
        const anchor = posY(m, m.s('pos', 'top'))
        const R = m.u * (m.P ? 26 : 22)
        const cx = m.w / 2
        const cy0 = anchor + R * 0.6
        const noteH = note.trim() ? sz(m, TIME_NOTE) * 2.2 : 0
        timePanel(m, cx, anchor - R * 0.05 + noteH / 2, R * 2.6, R * 1.35 + noteH)
        const kIn = m.k(0.05, 0.35)
        const f = (n - 1) * E.io3(m.k(0.25, 1.5, E.lin))
        const da = 0.34
        c.save()
        c.globalAlpha *= kIn
        // 弧线 + 小刻度
        c.strokeStyle = inkC ? rgba(inkC, 0.45) : 'rgba(255,255,255,0.32)'
        c.lineWidth = Math.max(1, m.u * 0.22)
        c.beginPath()
        c.arc(cx, cy0, R, -Math.PI / 2 - 1.25, -Math.PI / 2 + 1.25)
        c.stroke()
        for (let j = -24; j <= 24; j += 1) {
          const a = -Math.PI / 2 + (j / 4 - (f % 1)) * da
          if (Math.abs(a + Math.PI / 2) > 1.25) continue
          const len = m.u * (j % 4 === 0 ? 0 : 0.8)
          if (len <= 0) continue
          c.beginPath()
          c.moveTo(cx + Math.cos(a) * (R - len), cy0 + Math.sin(a) * (R - len))
          c.lineTo(cx + Math.cos(a) * R, cy0 + Math.sin(a) * R)
          c.stroke()
        }
        years.forEach((yr, i) => {
          const a = -Math.PI / 2 + (i - f) * da
          const off = Math.abs(a + Math.PI / 2)
          if (off > 1.3) return
          const fade = clamp(1 - off / 1.3)
          const near = clamp(1 - off / (da * 0.6))
          const px = cx + Math.cos(a) * R
          const py = cy0 + Math.sin(a) * R
          dot(c, px, py, m.u * (0.75 + near * 0.5), near > 0.5 ? accC || GOLD : inkC ? rgba(inkC, 0.85) : 'rgba(255,255,255,0.85)')
          if (near > 0.5) {
            c.save()
            c.strokeStyle = accC || GOLD
            c.lineWidth = m.u * 0.25
            c.beginPath()
            c.arc(px, py, m.u * 1.8, 0, TAU)
            c.stroke()
            c.restore()
          }
          c.save()
          c.translate(cx + Math.cos(a) * (R + m.u * 4.2), cy0 + Math.sin(a) * (R + m.u * 4.2))
          c.rotate(a + Math.PI / 2)
          text(c, String(yr), 0, 0, { size: sz(m, 3.2 + near * 1.2), weight: 700, fam: 'num', color: near > 0.5 ? accC || GOLD_HI : inkC || '#ffffff', a: fade })
          c.restore()
        })
        c.restore()
        const kBig = m.k(1.75, 0.4, E.outBack)
        if (kBig > 0) {
          const bs = sz(m, 11)
          const label = `${to}${m.s('unit')}`
          scaledAt(c, cx, cy0 - R * 0.3, kBig, () => {
            text(c, label, cx, cy0 - R * 0.3, { size: bs, weight: 800, fam: 'num', color: shineFill(c, cx - bs * 2, cx + bs * 2, accC || GOLD, accC ? shade(accC, 0.35) : GOLD_HI, m.k(1.9, 0.8, E.lin)), a: clamp(kBig * 2), shadow: flat ? undefined : 'rgba(0,0,0,0.45)', blur: bs * 0.15 })
          })
          timeNote(m, note, cx, cy0 - R * 0.3 + bs * 0.95, inkC, clamp(kBig * 2))
        }
      }
    },
    [
      { at: 0.25, sfx: 'ratchet', gain: -10 },
      { at: 0.3, sfx: 'gears', gain: -15 },
      { at: 1.8, sfx: 'ding', gain: -13 }
    ]
  ),

  // ── 时间：滚码日期 ─────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-time-slot',
      name: '时间·滚码日期（数字像老虎机一样滚到「2026年10月26日」）',
      cat: 'eb2',
      sec: 3.5,
      build: 1.8,
      exit: 0.35,
      note: '交代具体日期：后面一个半透明金色大年份慢慢浮出，前面「xxxx年xx月xx日」的每位数字竖着滚、从左到右依次落定（配数据读出 / 数字滚动声）。日期写成「2026年10月26日」或「2026-10-26」都行',
      params: [
        P.text('date', '日期', '2026年10月26日'),
        P.flag('bigYear', '后面的金色大年份', true),
        P.pick('pos', '位置', 'top', POS),
        P.flag('panel', '深色底板', true),
        P.text('note', '日期下面一行说明（空 = 不要）', ''),
        P.color('ink', '日期数字、年月日和说明的字色（空 = 白色）', ''),
        { ...P.color('yearColor', '后面大年份的颜色（空 = 金色渐变）', ''), when: [{ key: 'bigYear', is: [true] }] }
      ],
      draw(m) {
        const { c } = m
        const inkC = m.s('ink').trim()
        const yearC = m.s('yearColor').trim()
        const flat = darkInk(inkC)
        const raw = m.s('date', '2026年10月26日')
        const { y: yy, mo, d } = parseDate(raw)
        const str = /[年月日]/.test(raw) ? raw.trim() : `${yy}年${String(mo).padStart(2, '0')}月${String(d).padStart(2, '0')}日`
        const cy = posY(m, m.s('pos', 'top'))
        const size = sz(m, 6.4)
        const list = Array.from(str)
        const digitW = measure(c, '0', { size, weight: 700, fam: 'num' }) * 1.05
        const unitS = size * 0.82
        const widths = list.map((ch) => (/\d/.test(ch) ? digitW : measure(c, ch, { size: unitS, weight: 700 }) + size * 0.12))
        const total = widths.reduce((a, b) => a + b, 0)
        timePanel(m, m.w / 2, cy, Math.max(total * 1.25, m.w * 0.6), size * 4.2)
        if (m.b('bigYear', true) && yy) {
          const kb = m.k(0.1, 1.2, E.out3)
          const bs = sz(m, 24)
          c.save()
          c.filter = kb < 0.98 ? `blur(${((1 - kb) * bs * 0.05).toFixed(1)}px)` : 'none'
          scaledAt(c, m.w / 2, cy, 1.15 - 0.15 * kb, () => {
            text(c, String(yy), m.w / 2, cy, { size: bs, weight: 900, fam: 'num', color: lin(c, 0, cy - bs * 0.5, 0, cy + bs * 0.5, yearC ? [rgba(yearC, 0.42), rgba(yearC, 0.2)] : ['rgba(255,226,150,0.6)', 'rgba(160,110,30,0.35)']), a: kb * 0.85 })
          })
          c.restore()
        }
        let x = m.w / 2 - total / 2
        let di = 0
        list.forEach((ch, i) => {
          const w = widths[i]
          const cx = x + w / 2
          x += w
          if (!/\d/.test(ch)) {
            const k = m.k(0.3 + di * 0.1, 0.3)
            text(c, ch, cx, cy, { size: unitS, weight: 700, color: inkC || '#f2f2f2', a: k, shadow: flat ? undefined : 'rgba(0,0,0,0.5)', blur: size * 0.2 })
            return
          }
          const target = Number(ch)
          const k = clamp((m.T - 0.15) / (0.7 + di * 0.12))
          const e = E.out4(k)
          const r = target + (1 - e) * (12 + di * 4)
          const base = Math.floor(r)
          const lh = size * 1.12
          const speed = (1 - e) * (1 - e)
          clipRect(c, cx - w / 2, cy - size * 0.62, w, size * 1.24)
          // 滚得快时糊一点（运动模糊），落定后清晰
          c.filter = speed > 0.02 ? `blur(${(speed * size * 0.12).toFixed(1)}px)` : 'none'
          for (let vv = base - 1; vv <= base + 1; vv += 1) {
            const digit = ((vv % 10) + 10) % 10
            text(c, String(digit), cx, cy + (vv - r) * lh, { size, weight: 700, fam: 'num', color: inkC || (k >= 1 ? '#ffffff' : '#d9d9d9'), a: m.k(0.05, 0.2), shadow: flat ? undefined : 'rgba(0,0,0,0.5)', blur: size * 0.2 })
          }
          c.filter = 'none'
          c.restore()
          di += 1
        })
        timeNote(m, m.s('note'), m.w / 2, cy + size * 1.4, inkC, m.k(0.7 + di * 0.12, 0.35))
      }
    },
    [
      { at: 0.15, sfx: 'number-roll', gain: -9 },
      { at: 0.2, sfx: 'data', gain: -15 }
    ]
  ),

  // ── 时间：翻页钟 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-time-flip',
      name: '时间·翻页钟（四块数字牌依次翻到目标年 + 金色日期）',
      cat: 'eb2',
      sec: 3.5,
      build: 1.8,
      exit: 0.35,
      note: '时间跨度 / 回到某一年：几块深色翻页牌从起始数字一块块翻到目标数字（上半页翻下来、下半页翻开），全部翻完下面亮出一行金色小日期。起止写同样位数的数字（年份、比分、价格都行）',
      params: [
        P.text('from', '起始', '1999'),
        P.text('to', '目标', '2025'),
        P.text('sub', '下面的金色小字（空 = 不要）', '10/26'),
        P.pick('pos', '位置', 'top', POS),
        P.flag('panel', '深色底板', true),
        { ...P.color('subColor', '下面那行小字颜色（空 = 金色）', ''), when: [{ key: 'sub', not: [''] }] },
        { ...P.num('subLs', '下面那行小字的字间距（倍字号）', 0.5, 0, 1, 0.02), when: [{ key: 'sub', not: [''] }] },
        P.color('tileColor', '翻页牌颜色（空 = 深灰）', ''),
        P.color('digitColor', '牌上数字颜色（空 = 白色）', '')
      ],
      draw(m) {
        const { c } = m
        const to = Array.from(m.s('to', '2025').replace(/\s+/g, '')).slice(0, 6)
        const fromRaw = Array.from(m.s('from', '1999').replace(/\s+/g, ''))
        const from = to.map((_, i) => fromRaw[i] ?? '0')
        const n = to.length
        if (!n) return
        const cy = posY(m, m.s('pos', 'top'))
        const cw = sz(m, n > 4 ? 8 : 9.6)
        const ch = cw * 1.42
        const gap = cw * 0.18
        const total = n * cw + (n - 1) * gap
        const x0 = m.w / 2 - total / 2
        const sub = m.s('sub')
        timePanel(m, m.w / 2, cy + (sub ? ch * 0.18 : 0), total + cw * 1.4, ch * (sub ? 1.95 : 1.5))
        const kIn = m.k(0, 0.3, E.out3)
        const fs = ch * 0.62
        const tileC = m.s('tileColor').trim()
        const digitC = m.s('digitColor').trim() || '#f4f4f4'
        const face = (x: number, y: number, digit: string, half: 'top' | 'bottom' | 'full', sy = 1): void => {
          c.save()
          c.translate(x + cw / 2, y + ch / 2)
          c.scale(1, sy)
          c.translate(-(x + cw / 2), -(y + ch / 2))
          c.beginPath()
          if (half === 'top') c.rect(x, y, cw, ch / 2)
          else if (half === 'bottom') c.rect(x, y + ch / 2, cw, ch / 2)
          else c.rect(x, y, cw, ch)
          c.clip()
          fillRR(c, x, y, cw, ch, cw * 0.12, lin(c, 0, y, 0, y + ch, tileC ? [shade(tileC, 0.16), [0.5, shade(tileC, 0.04)], [0.5, tileC], shade(tileC, -0.25)] : ['#45484f', [0.5, '#2a2c31'], [0.5, '#232529'], '#1a1b1f']))
          text(c, digit, x + cw / 2, y + ch / 2 + fs * 0.04, { size: fs, weight: 700, fam: 'num', color: digitC })
          c.restore()
        }
        to.forEach((target, i) => {
          const x = x0 + i * (cw + gap)
          const y = cy - ch / 2 + (1 - kIn) * m.u * 3
          c.save()
          c.globalAlpha *= kIn
          shadow(c, 'rgba(0,0,0,0.5)', m.u * 1.5, m.u * 0.5)
          fillRR(c, x, y, cw, ch, cw * 0.12, tileC ? shade(tileC, -0.1) : '#1d1e22')
          noShadow(c)
          const old = from[i] ?? '0'
          const t0 = at(0.3, 0.28, i)
          const p = old === target ? 1 : clamp((m.T - t0) / 0.36)
          if (p <= 0) face(x, y, old, 'full')
          else if (p >= 1) face(x, y, target, 'full')
          else if (p < 0.5) {
            face(x, y, target, 'top')
            face(x, y, old, 'bottom')
            face(x, y, old, 'top', Math.max(0.01, Math.cos(p * Math.PI)))
          } else {
            face(x, y, target, 'top')
            face(x, y, old, 'bottom')
            face(x, y, target, 'bottom', Math.max(0.01, -Math.cos(p * Math.PI)))
          }
          // 中缝 + 两边的轴
          c.fillStyle = 'rgba(0,0,0,0.6)'
          c.fillRect(x, y + ch / 2 - Math.max(1, m.u * 0.15), cw, Math.max(2, m.u * 0.3))
          c.restore()
        })
        if (sub.trim()) {
          const k = m.k(at(0.3, 0.28, n - 1) + 0.4, 0.4, E.out3)
          const ss = sz(m, 3.6)
          text(c, sub, m.w / 2, cy + ch * 0.5 + ss * 1.4, { size: ss, weight: 700, fam: 'serif', color: m.s('subColor').trim() || GOLD, a: k, ls: ss * m.n('subLs', 0.5) })
        }
      }
    },
    [
      { at: 0.3, sfx: 'tick', gain: -11 },
      { at: 0.58, sfx: 'tick', gain: -11 },
      { at: 0.86, sfx: 'tick', gain: -11 },
      { at: 1.14, sfx: 'tick', gain: -11 },
      { at: 0.3, sfx: 'gears', gain: -16 }
    ]
  ),

  // ── 时间：刻度尺 ───────────────────────────────────────────────────
  withSound(
    {
      id: 'eb2-time-ruler',
      name: '时间·刻度尺（横向刻度滑到目标年 + 金色大日期浮出）',
      cat: 'eb2',
      sec: 3.5,
      build: 1.9,
      exit: 0.35,
      note: '时间线推进：一条横向刻度尺（年份 + 细刻度）从左往右滑，目标年停在中间的发光指针上、变成金色，后面一个半透明金色大日期由虚变实浮出（「渐显」质感，配高频光感声）',
      params: [
        P.num('to', '目标年', 2026, 1900, 2100, 1),
        P.num('span', '滑过几年', 5, 1, 30, 1),
        P.text('sub', '后面的金色大字（空 = 不要）', '10/26'),
        P.pick('pos', '位置', 'top', POS),
        P.flag('panel', '深色底板', true),
        P.num('spread', '刻度尺宽度（倍）', 1, 0.4, 1.5, 0.05),
        P.text('note', '刻度尺下面一行说明（空 = 不要）', ''),
        P.color('ink', '刻度、年份和说明的字色（空 = 白色）', ''),
        P.color('accent', '目标年和指针颜色（空 = 浅金年份 + 白色发光指针）', ''),
        { ...P.color('subColor', '后面大字的颜色（空 = 金色渐变）', ''), when: [{ key: 'sub', not: [''] }] }
      ],
      draw(m) {
        const { c } = m
        const inkC = m.s('ink').trim()
        const accC = m.s('accent').trim()
        const subC = m.s('subColor').trim()
        const to = Math.round(m.n('to', 2026))
        const span = Math.max(1, Math.round(m.n('span', 5)))
        const cy = posY(m, m.s('pos', 'top'))
        const cx = m.w / 2
        const yearW = m.u * (m.P ? 15 : 12)
        const half = m.w * (m.P ? 0.42 : 0.3) * m.n('spread', 1)
        timePanel(m, cx, cy - m.u * 2, half * 2.15, m.u * 26)
        const sub = m.s('sub')
        if (sub.trim()) {
          const kb = m.k(1.1, 0.9, E.out3)
          const bs = sz(m, 17)
          c.save()
          c.filter = kb < 0.98 ? `blur(${((1 - kb) * bs * 0.08).toFixed(1)}px)` : 'none'
          text(c, sub, cx, cy - bs * 0.55, { size: bs, weight: 900, fam: 'num', color: lin(c, 0, cy - bs, 0, cy, subC ? [rgba(subC, 0.5), rgba(subC, 0.25)] : ['rgba(255,228,160,0.7)', 'rgba(150,104,30,0.4)']), a: kb * 0.9 })
          c.restore()
        }
        const kIn = m.k(0, 0.3)
        const f = to - span + span * E.io3(m.k(0.2, 1.4, E.lin))
        c.save()
        c.globalAlpha *= kIn
        const lo = Math.floor(f - half / yearW) - 1
        const hi = Math.ceil(f + half / yearW) + 1
        for (let yr = lo; yr <= hi; yr += 1) {
          for (let j = 0; j < 10; j += 1) {
            const x = cx + (yr + j / 10 - f) * yearW
            const off = Math.abs(x - cx)
            if (off > half) continue
            const a = clamp(1 - off / half) ** 0.6
            const len = m.u * (j === 0 ? 3.2 : j === 5 ? 2 : 1.2)
            c.fillStyle = inkC ? rgba(inkC, 0.75 * a) : `rgba(255,255,255,${(0.75 * a).toFixed(3)})`
            c.fillRect(x - Math.max(0.5, m.u * 0.1), cy - len / 2, Math.max(1, m.u * 0.2), len)
            if (j === 0) {
              const near = clamp(1 - Math.abs(yr - f) * 1.6)
              text(c, String(yr), x, cy - m.u * 4.2, { size: sz(m, 2.6 + near * 0.9), weight: 700, fam: 'num', color: near > 0.4 ? accC || GOLD_HI : inkC || '#ffffff', a: a * (0.6 + 0.4 * near) })
            }
          }
        }
        c.restore()
        timeNote(m, m.s('note'), cx, cy + m.u * 8, inkC, m.k(1.2, 0.5, E.out3))
        // 发光指针
        const kp = m.k(0.1, 0.4, E.outBack)
        if (kp > 0) {
          const py = cy + m.u * 3.6
          const pc = accC || '#ffffff'
          c.save()
          c.globalAlpha *= clamp(kp)
          c.fillStyle = lin(c, 0, py - m.u * 2.8, 0, py + m.u * 1.2, accC ? [rgba(accC, 0), accC] : ['rgba(255,255,255,0)', '#ffffff'])
          c.fillRect(cx - m.u * 0.12, py - m.u * 2.8, m.u * 0.24, m.u * 2.8)
          c.fillStyle = pc
          c.shadowColor = accC ? rgba(accC, 0.45) : '#ffffff'
          c.shadowBlur = m.u * (1.5 + Math.sin(m.t * 6) * 0.5)
          c.beginPath()
          c.moveTo(cx, py - m.u * 0.6)
          c.quadraticCurveTo(cx + m.u * 0.25, py + m.u * 0.5, cx + m.u * 2.2 * kp, py + m.u * 1)
          c.lineTo(cx - m.u * 2.2 * kp, py + m.u * 1)
          c.quadraticCurveTo(cx - m.u * 0.25, py + m.u * 0.5, cx, py - m.u * 0.6)
          c.fill()
          c.restore()
        }
      }
    },
    [
      { at: 0.2, sfx: 'light-sweep', gain: -11 },
      { at: 1.5, sfx: 'sparkle', gain: -12 }
    ]
  ),

  // ── 时间：竖排日期 + 竖向滚码年份 ─────────────────────────────────
  withSound(
    {
      id: 'eb2-time-vertical',
      name: '时间·竖排日期 + 竖向滚码年份（「十月二十六」+ 2025）',
      cat: 'eb2',
      sec: 3.5,
      build: 1.6,
      exit: 0.35,
      note: '人文 / 纪实感的日期：左边金色竖排中文日期「十月二十六」，中间一根竖向刻度，右边大年份竖着滚动（上下一年带运动模糊探出来），落到目标年停住',
      params: [
        P.text('date', '日期（年-月-日）', '2025-10-26'),
        P.pick('pos', '位置', 'top', POS),
        P.flag('panel', '深色底板', true),
        P.text('note', '下面一行说明（空 = 不要）', ''),
        P.color('dateColor', '竖排中文日期颜色（空 = 金色）', ''),
        P.color('ink', '竖刻度、大年份和说明的字色（空 = 白色渐变）', '')
      ],
      draw(m) {
        const { c } = m
        const inkC = m.s('ink').trim()
        const note = m.s('note')
        const { y: yr, mo, d } = parseDate(m.s('date', '2025-10-26'))
        const cn = `${mo ? `${cnNum(mo)}月` : ''}${d ? cnNum(d) : ''}`
        const cy = posY(m, m.s('pos', 'top'))
        const ys = sz(m, 12)
        const yw = measure(c, String(yr || 2025), { size: ys, weight: 900, fam: 'num' })
        const cs = sz(m, 3.4)
        const total = cs * 1.2 + m.u * 4 + yw
        const x0 = m.w / 2 - total / 2
        const noteH = note.trim() ? sz(m, TIME_NOTE) * 2.4 : 0
        timePanel(m, m.w / 2, cy + noteH / 2, total + m.u * 12, ys * 2.2 + noteH)
        const kIn = m.k(0, 0.4)
        // 竖排中文日期
        const list = Array.from(cn)
        const colH = list.length * cs * 1.12
        list.forEach((ch, i) => {
          const k = m.k(0.1 + i * 0.06, 0.3)
          text(c, ch, x0 + cs * 0.6, cy - colH / 2 + cs * 0.56 + i * cs * 1.12, { size: cs, weight: 700, fam: 'serif', color: m.s('dateColor').trim() || GOLD, a: k })
        })
        // 竖向刻度
        const rx = x0 + cs * 1.2 + m.u * 1.6
        c.save()
        c.globalAlpha *= kIn
        c.fillStyle = inkC ? rgba(inkC, 0.75) : 'rgba(255,255,255,0.75)'
        c.fillRect(rx, cy - colH * 0.6, Math.max(1, m.u * 0.22), colH * 1.2)
        for (let j = 0; j <= 12; j += 1) {
          const ty = cy - colH * 0.6 + (colH * 1.2 * j) / 12
          const len = m.u * (j % 4 === 0 ? 1.6 : 0.8)
          c.fillRect(rx, ty, len, Math.max(1, m.u * 0.18))
        }
        c.restore()
        // 竖向滚码年份
        const target = yr || 2025
        const k = m.k(0.15, 1.3, E.lin)
        const e = E.out4(k)
        const r = target - (1 - e) * 6
        const lh = ys * 1.05
        const yx = rx + m.u * 2.4
        clipRect(c, yx - m.u, cy - lh * 1.1, yw + m.u * 4, lh * 2.2)
        const speed = (1 - e) * (1 - e)
        for (let v = Math.floor(r) - 1; v <= Math.floor(r) + 2; v += 1) {
          const dy = (v - r) * lh
          const far = Math.abs(dy) / lh
          if (far > 1.2) continue
          c.save()
          const blur = speed * ys * 0.1 + (far > 0.4 ? ys * 0.04 * far : 0)
          if (blur > 0.3) c.filter = `blur(${blur.toFixed(1)}px)`
          text(c, String(v), yx, cy + dy, {
            size: ys,
            weight: 900,
            fam: 'num',
            align: 'left',
            color: lin(c, 0, cy + dy - ys * 0.5, 0, cy + dy + ys * 0.5, inkC ? [inkC, shade(inkC, 0.3)] : ['#ffffff', '#9a9ca2']),
            a: kIn * clamp(1 - far * 0.75)
          })
          c.restore()
        }
        c.restore()
        timeNote(m, note, m.w / 2, cy + lh * 1.1 + sz(m, TIME_NOTE) * 1.1, inkC, m.k(1, 0.4, E.out3))
      }
    },
    [
      { at: 0.15, sfx: 'ratchet', gain: -10 },
      { at: 1.3, sfx: 'click', gain: -12 }
    ]
  )
]

