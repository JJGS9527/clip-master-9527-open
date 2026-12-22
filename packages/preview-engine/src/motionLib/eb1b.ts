/**
 * 动效「人物聚焦」第二批（eb1b）：配整片版式底板（fx-eb1-s1 / s3 / s7）的栏内排版元件。
 * 都排进一个框（boxX / boxY / boxW / boxH，画面比例，默认是 16:9 纸上留白的左栏），工具直接把底板的 column / caption 框给它们。
 * 字号按框自动缩（最小 0.6 倍，再放不下截断加省略号）；入场 inSec、出场淡出 outSec 都按秒。
 *
 * - eb1-col-word    栏内关键词：逐字上浮 / 淡入 / 写出，**词** 用强调色，下面一道细线 / 铅笔波浪线 / 蜡笔连笔线，晚一点出注释小字
 * - eb1-col-list    栏内要点：编号 + 条目按时间一条条出，讲到的主墨、讲过的退成次墨；可荧光刷过、打勾、下划线
 * - eb1-col-quote   栏内金句：逐行 / 逐字 / 整段显出，背后一个淡淡的大引号
 * - eb1-col-number  栏内数字：数字从 0 滚上去，单位小一号用强调色，可画一圈铅笔 / 蜡笔圈
 * - eb1-chapter     章节字：编号 + 细线 + 章节名 + 小字，上浮 / 写出 / 一字一片胶带
 * - eb1-mat-caption 素材图注：一道强调色短线 + 等宽图号 + 图注
 *
 * 和人像排版 刻意分开：没有粗斜体、色块卡片、立体倾斜、巨字和机械动画；颜色克制，只有一个强调色。
 */
import type { MotionAssetDef } from '../motion'
import type { MotionParamDef } from '../motionParams'
import type { MotionSoundCue } from '../motionSound'
import { fontFamilyOf } from '../fontKit'
import { E, P, clamp, countUp, motion, rgba, richChars, type C, type M, type MotionSpec } from './kit'
import { outlineLabel } from '../deckRoundings'
import { boilSeed, inkStrokes, washi, wobblePts, type CraftPt, type TapeLook } from '../eb1Craft'

function withSound(spec: MotionSpec, sounds: MotionSoundCue[]): MotionAssetDef {
  return { ...motion(spec), sounds }
}

// ── 共用参数 ──────────────────────────────────────────────────────────

const boxParam = (key: string, label: string, def: number): MotionParamDef => ({ key, label, type: 'range', group: 'transform', min: 0, max: 1, step: 0.001, default: def })
const BOX: MotionParamDef[] = [
  boxParam('boxX', '排版框·左边（占画面宽）', 0.065),
  boxParam('boxY', '排版框·上边（占画面高）', 0.16),
  boxParam('boxW', '排版框·宽（占画面宽）', 0.4),
  boxParam('boxH', '排版框·高（占画面高）', 0.6)
]
const TIMING = (inDef: number, outDef: number): MotionParamDef[] => [
  P.num('inSec', '入场时长', inDef, 0.1, 2, 0.01, '秒', 'anim'),
  P.num('outSec', '出场淡出时长', outDef, 0, 1.5, 0.01, '秒', 'anim')
]
const FONT3: Array<[string, string]> = [
  ['serif', '宋体（思源宋体）'],
  ['sans', '黑体（思源黑体）'],
  ['marker', '手写（霞鹜漫黑）']
]
const notMarker = [{ key: 'font', not: ['marker'] }]
const nonEmpty = (key: string): MotionParamDef['when'] => [{ key, not: [''] }]

type Box = { x: number; y: number; w: number; h: number }
const boxOf = (m: M): Box => ({ x: m.n('boxX', 0.065) * m.w, y: m.n('boxY', 0.16) * m.h, w: Math.max(4, m.n('boxW', 0.4) * m.w), h: Math.max(4, m.n('boxH', 0.6) * m.h) })

/** 出场淡出（按真实秒，outSec = 0 不淡） */
function outFade(m: M): number {
  const o = m.n('outSec', 0.3)
  return o <= 0.001 ? 1 : 1 - E.io2(clamp((m.t - (m.D - o)) / o))
}

type FK = 'serif' | 'sans' | 'marker' | 'mono' | 'cormorant'
const famOf = (k: FK): string => fontFamilyOf(k)
function ff(c: C, px: number, weight: number, k: FK, italic = false): void {
  c.font = `${italic ? 'italic ' : ''}${Math.round(clamp(weight, 100, 900))} ${Math.max(1, Math.round(px))}px ${famOf(k)}`
}
const fkOf = (s: string): FK => (s === 'sans' ? 'sans' : s === 'marker' ? 'marker' : 'serif')
/** 1080 高时的像素 → 当前画幅 */
const px1080 = (m: M, n: number): number => (n * m.h) / 1080

function ellipsize(c: C, s: string, maxW: number): string {
  if (c.measureText(s).width <= maxW) return s
  const list = Array.from(s)
  while (list.length > 1 && c.measureText(`${list.join('')}…`).width > maxW) list.pop()
  return `${list.join('')}…`
}

/** 一行字放进 maxW：按比例缩（最小 0.6 倍），还放不下就截断加省略号。返回字号和（可能截断的）文字 */
function fitLine(c: C, s: string, px: number, maxW: number, set: (p: number) => void): { px: number; s: string; w: number } {
  set(px)
  let w = c.measureText(s).width
  if (w <= maxW) return { px, s, w }
  const p2 = Math.max(px * 0.6, (px * maxW) / w)
  set(p2)
  const s2 = ellipsize(c, s, maxW)
  w = c.measureText(s2).width
  return { px: p2, s: s2, w }
}

/** 逐字排一行（字距 ls）：放不下先缩字号（最小 0.6 倍），再从尾巴截断。返回每个字的 x 和宽 */
function layoutChars(c: C, list: string[], px: number, ls: number, maxW: number, set: (p: number) => void): { list: string[]; xs: number[]; ws: number[]; total: number; px: number } {
  const measure = (p: number, l: string[]): { ws: number[]; total: number } => {
    set(p)
    const ws = l.map((ch) => c.measureText(ch).width)
    return { ws, total: ws.reduce((a, b) => a + b, 0) + ls * (p / px) * Math.max(0, l.length - 1) }
  }
  let size = px
  let cur = list.slice()
  let r = measure(size, cur)
  if (r.total > maxW) {
    size = Math.max(px * 0.6, (px * maxW) / r.total)
    r = measure(size, cur)
    while (r.total > maxW && cur.length > 1) {
      cur = [...cur.slice(0, -2), '…']
      r = measure(size, cur)
    }
  }
  const gap = ls * (size / px)
  const xs: number[] = []
  let x = 0
  for (const w of r.ws) {
    xs.push(x)
    x += w + gap
  }
  return { list: cur, xs, ws: r.ws, total: r.total, px: size }
}

/** 按字折行（中文逐字断） */
function wrap(c: C, s: string, maxW: number): string[] {
  const out: string[] = []
  for (const para of s.split(/\n/)) {
    let line = ''
    for (const ch of Array.from(para)) {
      if (line && c.measureText(line + ch).width > maxW) {
        out.push(line)
        line = ch.trim() ? ch : ''
      } else line += ch
    }
    out.push(line)
  }
  return out
}

/** 铅笔波浪线的点（x0 起宽 w，振幅 amp） */
function wavePts(x0: number, y: number, w: number, amp: number): CraftPt[] {
  const pts: CraftPt[] = []
  // 一个波大约 22 倍振幅宽：缓缓起伏，不是密密的锯齿
  const waves = Math.max(1.5, w / Math.max(2, amp * 22))
  const n = Math.max(16, Math.round(waves * 16))
  for (let i = 0; i <= n; i += 1) pts.push([x0 + (w * i) / n, y + Math.sin((i / n) * Math.PI * 2 * waves) * amp])
  return pts
}

/** 手绘圈（1.1 圈，起落笔错开） */
function ringPts(cx: number, cy: number, rx: number, ry: number): CraftPt[] {
  const pts: CraftPt[] = []
  for (let i = 0; i <= 64; i += 1) {
    const u = i / 64
    const a = -Math.PI * 0.62 + u * Math.PI * 2 * 1.1
    const wob = 1 + Math.sin(i * 0.7) * 0.02 + u * 0.05
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob])
  }
  return pts
}

/** 胶带拼字的几套低饱和配色（同 eb1-tape-title） */
const TAPE_SETS: Record<string, string[]> = {
  candy: ['#F6C9A8', '#BCD8E8', '#F3E3A3', '#CFE9DC', '#F6D3DC'],
  earth: ['#DCC3A4', '#CDC6A2', '#E8D6BC', '#C7B49C', '#DCCAB8'],
  sea: ['#BCD8E8', '#D2E5F1', '#AFCFDC', '#D8EAE5', '#C6D5EB'],
  berry: ['#EBBAC6', '#DAC6E8', '#F2D0D8', '#CDB8DC', '#F1DCE4']
}

// ── 栏内关键词 ────────────────────────────────────────────────────────

const colWord = withSound(
  {
    id: 'eb1-col-word',
    name: '栏内关键词（逐字上浮 + 细线画出 + 注释小字）',
    cat: 'eb1',
    sec: 4,
    build: 1.2,
    exit: 0.3,
    exitMode: 'self',
    note: '整片版式底板左栏里的关键词：**词** 用强调色，字逐个上浮淡入，下面一道细线 / 铅笔波浪线 / 蜡笔连笔线从左往右画出，晚 0.2 秒出注释小字。框（boxX…boxH）给底板的排版区',
    params: [
      P.text('text', '关键词（**词** = 强调色）', '只认**停留**'),
      P.text('note', '注释小字（空 = 不显示）', 'attention, not truth'),
      P.pick('font', '关键词字体', 'serif', FONT3),
      { ...P.num('weight', '关键词字重', 500, 300, 900, 100), when: notMarker },
      P.num('size', '关键词字号（占画面高）', 0.085, 0.03, 0.16, 0.001),
      P.color('ink', '字色', '#2A2622'),
      P.accent('#B8664E', '强调色（**词** 和下划线）'),
      P.pick('align', '对齐', 'left', [
        ['left', '左对齐'],
        ['center', '居中']
      ]),
      P.pick('anim', '入场方式', 'rise', [
        ['rise', '逐字上浮'],
        ['fade', '逐字淡入'],
        ['write', '从左往右写出']
      ]),
      P.num('stagger', '逐字间隔', 0.05, 0, 0.3, 0.005, '秒', 'anim'),
      P.pick('rule', '关键词圆角框', 'hair', [
        ['none', '不画'],
        ['hair', '细边'],
        ['pencil', '浅色圆框'],
        ['crayon', '加粗圆框']
      ]),
      { ...P.num('ruleW', '圆角框线粗细（1080 高时的像素）', 1.5, 0.5, 8, 0.1, 'px'), when: [{ key: 'rule', not: ['none'] }] },
      {
        ...P.pick('noteFont', '注释字体', 'italic', [
          ['italic', '西文斜体（Cormorant）'],
          ['mono', '等宽'],
          ['marker', '手写（霞鹜漫黑）']
        ]),
        when: nonEmpty('note')
      },
      { ...P.num('noteSize', '注释字号（占画面高）', 0.024, 0.012, 0.05, 0.001), when: nonEmpty('note') },
      { ...P.color('noteColor', '注释颜色', '#7A716A'), when: nonEmpty('note') },
      ...TIMING(0.45, 0.3),
      ...BOX
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const b = boxOf(m)
      const { list, hi } = richChars(m.s('text').trim())
      if (!list.length) return
      const fk = fkOf(m.s('font', 'serif'))
      const weight = fk === 'marker' ? 400 : m.n('weight', 500)
      const px0 = m.n('size', 0.085) * m.h
      const set = (p: number): void => ff(c, p, weight, fk)
      const L = layoutChars(c, list, px0, px0 * 0.04, b.w, set)
      const px = L.px
      const center = m.s('align', 'left') === 'center'
      const x0 = center ? b.x + (b.w - L.total) / 2 : b.x
      const y = b.y + b.h * 0.42
      const inSec = m.n('inSec', 0.45)
      const stg = m.n('stagger', 0.05)
      const anim = m.s('anim', 'rise')
      const ink = m.col('ink', '#2A2622')
      const accent = m.col('accent', '#B8664E')
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const base = c.globalAlpha
      L.list.forEach((ch, i) => {
        const k = m.k(i * stg, inSec, E.out3)
        if (k <= 0) return
        const cx = x0 + L.xs[i] + L.ws[i] / 2
        c.fillStyle = hi[i] && ch !== '…' ? accent : ink
        if (anim === 'write') {
          c.save()
          c.beginPath()
          c.rect(x0 + L.xs[i] - 1, y - px, (L.ws[i] + 2) * k, px * 2)
          c.clip()
          c.fillText(ch, cx, y)
          c.restore()
          return
        }
        c.globalAlpha = base * k
        c.fillText(ch, cx, anim === 'rise' ? y + (1 - k) * 0.02 * m.h : y)
        c.globalAlpha = base
      })
      const rule = m.s('rule', 'hair')
      const tr = Math.max(0, L.list.length - 1) * stg + inSec * 0.5
      if (rule !== 'none') {
        const kr = m.k(tr, 0.45, E.io2)
        const lw = px1080(m, m.n('ruleW', 1.5))
        const pad = px * 0.22
        c.save()
        c.globalAlpha *= kr
        outlineLabel(c, { x: x0 - pad, y: y - px * 0.7, w: L.total + pad * 2, h: px * 1.4 },
          rgba(accent, rule === 'pencil' ? 0.48 : 0.76), px * 0.36, rule === 'crayon' ? lw * 1.7 : lw)
        c.restore()
      }
      const note = m.s('note').trim()
      if (note) {
        const kn = m.k(tr + 0.2, 0.4, E.out2)
        if (kn > 0) {
          const nf = m.s('noteFont', 'italic')
          const npx = m.n('noteSize', 0.024) * m.h
          const nk: FK = nf === 'mono' ? 'mono' : nf === 'marker' ? 'marker' : 'cormorant'
          const fitN = fitLine(c, note, npx, b.w, (p) => ff(c, p, nk === 'cormorant' ? 500 : 400, nk, nk === 'cormorant'))
          c.globalAlpha = base * kn
          c.fillStyle = m.col('noteColor', '#7A716A')
          c.textAlign = center ? 'center' : 'left'
          c.fillText(fitN.s, center ? b.x + b.w / 2 : b.x, y + px * 0.66 + fitN.px * 1.5 + (1 - kn) * 0.008 * m.h)
          c.globalAlpha = base
        }
      }
    }
  },
  [{ at: 0.02, sfx: 'swipe-text', gain: -12 }]
)

// ── 栏内要点 ──────────────────────────────────────────────────────────

const LIST_MARKS: Array<[string, string]> = [
  ['none', '不标'],
  ['highlight', '讲到的那条荧光刷过'],
  ['tick', '讲完的那条打勾'],
  ['underline', '讲到的那条画下划线'],
  ['hitick', '荧光刷过 + 讲完打勾']
]

const colList = withSound(
  {
    id: 'eb1-col-list',
    name: '栏内要点（编号条目按时间出，讲过的退成次墨，可荧光 / 打勾）',
    cat: 'eb1',
    sec: 6,
    build: 2.4,
    exit: 0.3,
    exitMode: 'self',
    note: '整片版式底板左栏里的并列要点 / 步骤清单：编号 + 条目按 times（逗号分隔的秒）一条条出，讲到的主墨、讲过的退成次墨；mark 选荧光刷过、打勾或下划线',
    params: [
      P.text('title', '清单标题（空 = 不显示）', '剪一条片子要做的事'),
      P.text('items', '条目（换行或 | 分隔，2–5 条）', '挑素材|粗剪|配字幕|做包装'),
      P.text('times', '每条出现的秒数（逗号分隔，空 = 按间隔依次出）', ''),
      { ...P.num('stagger', '条目间隔', 0.6, 0.1, 4, 0.05, '秒', 'anim'), when: [{ key: 'times', is: [''] }] },
      P.pick('numStyle', '编号样式', 'mono', [
        ['mono', '等宽 01'],
        ['circle', '圈号'],
        ['dash', '短横'],
        ['none', '不编号']
      ]),
      { ...P.color('numColor', '编号颜色', '#B8664E'), when: [{ key: 'numStyle', not: ['none'] }] },
      P.pick('font', '条目字体', 'serif', FONT3),
      P.num('size', '条目字号（占画面高）', 0.05, 0.025, 0.09, 0.001),
      P.color('ink', '讲到的那条颜色', '#2A2622'),
      P.color('inkDone', '讲过的颜色', '#7A716A'),
      P.pick('mark', '标注', 'none', LIST_MARKS),
      { ...P.color('markColor', '勾 / 下划线颜色', '#C8473A'), when: [{ key: 'mark', is: ['tick', 'underline', 'hitick'] }] },
      { ...P.color('hiColor', '荧光颜色', '#F2DF7A'), when: [{ key: 'mark', is: ['highlight', 'hitick'] }] },
      { ...P.flag('boil', '手绘线抖动', true), when: [{ key: 'mark', is: ['tick', 'underline', 'hitick'] }] },
      { ...P.num('titleSize', '标题字号（占画面高）', 0.03, 0.015, 0.06, 0.001), when: nonEmpty('title') },
      { ...P.color('titleColor', '标题颜色', '#7A716A'), when: nonEmpty('title') },
      ...TIMING(0.35, 0.3),
      ...BOX
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const b = boxOf(m)
      let items = m
        .s('items')
        .split(/\n|\|/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 6)
      if (!items.length) return
      const title = m.s('title').trim()
      const times = m
        .s('times')
        .split(',')
        .map((s) => parseFloat(s))
        .filter((x) => Number.isFinite(x))
      const stg = m.n('stagger', 0.6)
      const appear = (i: number): number => (times.length ? (times[i] ?? (times[times.length - 1] as number) + (i - times.length + 1) * stg) : 0.25 + i * stg)
      const fk = fkOf(m.s('font', 'serif'))
      const weight = fk === 'marker' ? 400 : 500
      let px = m.n('size', 0.05) * m.h
      let tpx = title ? m.n('titleSize', 0.03) * m.h : 0
      const need = (p: number, tp: number, n: number): number => (title ? tp * 2 : 0) + n * p * 1.85
      let fit = Math.min(1, b.h / need(px, tpx, items.length))
      if (fit < 0.6) {
        fit = 0.6
        while (items.length > 1 && need(px * fit, tpx * fit, items.length) > b.h) items = items.slice(0, -1)
      }
      px *= fit
      tpx *= fit
      const lh = px * 1.85
      const numStyle = m.s('numStyle', 'mono')
      const mark = m.s('mark', 'none')
      const ticks = mark === 'tick' || mark === 'hitick'
      // 打勾画在编号前面，单独留一格，不压编号
      const tickW = ticks ? px * 1.1 : 0
      const gutter = tickW + (numStyle === 'none' ? 0 : px * 1.9)
      const inSec = m.n('inSec', 0.35)
      const base = c.globalAlpha
      let cur = -1
      items.forEach((_, i) => {
        if (m.T >= appear(i)) cur = i
      })
      const seed = m.b('boil', true) ? boilSeed(m.t) : 0
      if (title) {
        const kt = m.k(0, inSec, E.out3)
        const ft = fitLine(c, title, tpx, b.w, (p) => ff(c, p, fk === 'marker' ? 400 : 600, fk))
        c.globalAlpha = base * kt
        c.fillStyle = m.col('titleColor', '#7A716A')
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(ft.s, b.x, b.y + tpx * 0.8)
        c.globalAlpha = base
      }
      const top = b.y + (title ? tpx * 2 : 0)
      items.forEach((item, i) => {
        const t0 = appear(i)
        const k = m.k(t0, inSec, E.out3)
        if (k <= 0) return
        const y = top + i * lh + lh / 2 + (1 - k) * 0.015 * m.h
        const xText = b.x + gutter
        const done = i < cur
        const fl = fitLine(c, item, px, b.w - gutter, (p) => ff(c, p, weight, fk))
        c.globalAlpha = base * k
        // 荧光：讲到的那条背后刷过去，讲过以后淡掉
        if ((mark === 'highlight' || mark === 'hitick') && fl.w > 0) {
          const kh = m.k(t0 + 0.1, 0.35, E.io2)
          const fade = i + 1 < items.length && m.T >= appear(i + 1) ? 1 - clamp((m.T - appear(i + 1)) / 0.25) : 1
          if (kh > 0 && fade > 0) {
            c.fillStyle = rgba(m.col('hiColor', '#F2DF7A'), 0.55 * fade)
            c.fillRect(xText - px * 0.12, y - fl.px * 0.18, (fl.w + px * 0.24) * kh, fl.px * 0.62)
          }
        }
        ff(c, fl.px, weight, fk)
        c.fillStyle = done ? m.col('inkDone', '#7A716A') : m.col('ink', '#2A2622')
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(fl.s, xText, y)
        if (numStyle !== 'none') {
          const numC = m.col('numColor', '#B8664E')
          const nx = b.x + tickW + (gutter - tickW) * 0.38
          if (numStyle === 'mono') {
            ff(c, px * 0.72, 600, 'mono')
            c.textAlign = 'center'
            c.fillStyle = numC
            c.fillText(String(i + 1).padStart(2, '0'), nx, y)
          } else if (numStyle === 'circle') {
            c.strokeStyle = numC
            c.lineWidth = Math.max(0.6, px * 0.05)
            c.beginPath()
            c.arc(nx, y, px * 0.42, 0, Math.PI * 2)
            c.stroke()
            ff(c, px * 0.5, 500, 'mono')
            c.textAlign = 'center'
            c.fillStyle = numC
            c.fillText(String(i + 1), nx, y + px * 0.02)
          } else {
            c.fillStyle = numC
            c.fillRect(nx - px * 0.3, y - Math.max(0.6, px * 0.03), px * 0.6, Math.max(1.2, px * 0.06))
          }
        }
        const lw = Math.max(0.6, px * 0.07)
        const markC = m.col('markColor', '#C8473A')
        if (mark === 'underline' && i === cur) {
          const ku = m.k(t0 + 0.15, 0.4, E.io2)
          if (ku > 0) inkStrokes(c, [wobblePts(wavePts(xText, y + fl.px * 0.62, fl.w, px * 0.04), px * 0.015, seed + i)], ku, markC, lw * 0.7)
        }
        if (ticks && done) {
          const kt = m.k(appear(i + 1), 0.3, E.out2)
          const tx = b.x + (tickW ? tickW * 0.42 : gutter * 0.38)
          const pts: CraftPt[] = [
            [tx - px * 0.32, y - px * 0.02],
            [tx - px * 0.08, y + px * 0.26],
            [tx + px * 0.42, y - px * 0.36]
          ]
          if (kt > 0) inkStrokes(c, [wobblePts(pts, px * 0.02, seed + i + 4)], kt, markC, lw)
        }
        c.globalAlpha = base
      })
    }
  },
  [0.25, 0.85, 1.45, 2.05, 2.65].map((at) => ({ at, sfx: 'tap', gain: -13 }))
)

// ── 栏内金句 ──────────────────────────────────────────────────────────

const colQuote = withSound(
  {
    id: 'eb1-col-quote',
    name: '栏内金句（逐行显出 + 淡淡的大引号）',
    cat: 'eb1',
    sec: 5,
    build: 1.6,
    exit: 0.3,
    exitMode: 'self',
    note: '整片版式底板左栏里的金句：最多 3 行，逐行 / 逐字 / 整段显出，背后一个强调色的大引号（很淡），下面一行出处小字',
    params: [
      P.text('text', '金句（换行分行，最多 3 行）', '算法不看真假\n只看你停了多久'),
      P.text('by', '出处小字（空 = 不显示）', '—— 写给做内容的人'),
      P.pick('font', '字体', 'serif', FONT3),
      { ...P.num('weight', '字重', 300, 300, 900, 100), when: notMarker },
      P.num('size', '字号（占画面高）', 0.058, 0.03, 0.1, 0.001),
      P.num('lineGap', '行距（字号的倍数）', 1.55, 1.1, 2.4, 0.01),
      P.color('ink', '字色', '#2A2622'),
      P.pick('reveal', '显出方式', 'line', [
        ['line', '逐行'],
        ['char', '逐字'],
        ['fade', '整段淡入']
      ]),
      P.num('lineSec', '每行用时', 0.4, 0.1, 2, 0.01, '秒', 'anim'),
      P.pick('quoteMark', '大引号', 'serif', [
        ['none', '不画'],
        ['serif', '衬线引号'],
        ['marker', '手写引号']
      ]),
      { ...P.color('markColor', '引号颜色', '#B8664E'), when: [{ key: 'quoteMark', not: ['none'] }] },
      { ...P.num('markAlpha', '引号透明度', 0.18, 0.04, 1, 0.01), when: [{ key: 'quoteMark', not: ['none'] }] },
      { ...P.num('markSize', '引号大小（占画面高）', 0.16, 0.05, 0.35, 0.005), when: [{ key: 'quoteMark', not: ['none'] }] },
      { ...P.num('bySize', '出处字号（占画面高）', 0.022, 0.012, 0.045, 0.001), when: nonEmpty('by') },
      { ...P.color('byColor', '出处颜色', '#7A716A'), when: nonEmpty('by') },
      ...TIMING(0.4, 0.3),
      ...BOX
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const b = boxOf(m)
      const src = m
        .s('text')
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 3)
      if (!src.length) return
      const fk = fkOf(m.s('font', 'serif'))
      const weight = fk === 'marker' ? 400 : m.n('weight', 300)
      const px0 = m.n('size', 0.058) * m.h
      let px = px0
      ff(c, px, weight, fk)
      const widest = Math.max(...src.map((l) => c.measureText(l).width))
      if (widest > b.w) px = Math.max(px * 0.6, (px * b.w) / widest)
      ff(c, px, weight, fk)
      let rows = src
      // 英文长句缩到 0.6 倍还放不下：按词折成最多 3 行（以前直接截成「…」，2026-12-11 英文金句被截掉一半）。中文照旧缩小 / 截断
      if (src.some((l) => c.measureText(l).width > b.w + 0.5 && /\S\s+\S/.test(l))) {
        const byWords = (p: number): string[] => {
          ff(c, p, weight, fk)
          const out: string[] = []
          for (const para of src) {
            let line = ''
            for (const w of para.split(/\s+/).filter(Boolean)) {
              const next = line ? `${line} ${w}` : w
              if (line && c.measureText(next).width > b.w) {
                out.push(line)
                line = w
              } else line = next
            }
            if (line) out.push(line)
          }
          return out
        }
        px = px0
        rows = byWords(px)
        while (rows.length > 3 && px > px0 * 0.6 + 0.5) {
          px = Math.max(px0 * 0.6, px * 0.92)
          rows = byWords(px)
        }
        ff(c, px, weight, fk)
        if (rows.length > 3) rows = [...rows.slice(0, 2), ellipsize(c, `${rows[2]}…`, b.w)]
      }
      const lines = rows.map((l) => ellipsize(c, l, b.w))
      const gap = m.n('lineGap', 1.55)
      const by = m.s('by').trim()
      const bpx = by ? m.n('bySize', 0.022) * m.h : 0
      const blockH = lines.length * px * gap + (by ? bpx * 2.4 : 0)
      const y0 = b.y + Math.max(0, (b.h - blockH) / 2) + px * gap * 0.5
      const inSec = m.n('inSec', 0.4)
      const lineSec = m.n('lineSec', 0.4)
      const reveal = m.s('reveal', 'line')
      const base = c.globalAlpha
      const qm = m.s('quoteMark', 'serif')
      if (qm !== 'none') {
        const kq = m.k(0, inSec, E.out2)
        const mpx = m.n('markSize', 0.16) * m.h
        ff(c, mpx, qm === 'marker' ? 400 : 600, qm === 'marker' ? 'marker' : 'serif')
        c.globalAlpha = base * kq * m.n('markAlpha', 0.18)
        c.fillStyle = m.col('markColor', '#B8664E')
        c.textAlign = 'left'
        c.textBaseline = 'top'
        c.fillText('“', b.x - mpx * 0.12, y0 - px * gap * 0.5 - mpx * 0.28)
        c.globalAlpha = base
      }
      ff(c, px, weight, fk)
      c.fillStyle = m.col('ink', '#2A2622')
      c.textAlign = 'left'
      c.textBaseline = 'middle'
      lines.forEach((line, i) => {
        const y = y0 + i * px * gap
        const t0 = 0.1 + i * lineSec
        if (reveal === 'fade') {
          const k = m.k(0.1, inSec, E.out2)
          if (k <= 0) return
          c.globalAlpha = base * k
          c.fillText(line, b.x, y)
        } else if (reveal === 'char') {
          const chars = Array.from(line)
          const prog = clamp((m.T - t0) / lineSec) * chars.length
          let x = b.x
          chars.forEach((ch, j) => {
            const a = clamp(prog - j)
            if (a > 0) {
              c.globalAlpha = base * a
              c.fillText(ch, x, y)
            }
            x += c.measureText(ch).width
          })
        } else {
          const k = m.k(t0, lineSec * 1.2, E.out3)
          if (k <= 0) return
          c.globalAlpha = base * k
          c.fillText(line, b.x, y + (1 - k) * 0.012 * m.h)
        }
        c.globalAlpha = base
      })
      if (by) {
        const kb = m.k(0.1 + lines.length * lineSec, 0.4, E.out2)
        if (kb > 0) {
          const fb = fitLine(c, by, bpx, b.w, (p) => ff(c, p, 400, fk === 'marker' ? 'marker' : fk))
          c.globalAlpha = base * kb
          c.fillStyle = m.col('byColor', '#7A716A')
          c.fillText(fb.s, b.x, y0 + (lines.length - 0.5) * px * gap + fb.px * 1.6)
          c.globalAlpha = base
        }
      }
    }
  },
  [{ at: 0.05, sfx: 'reveal', gain: -14 }]
)

// ── 栏内数字 ──────────────────────────────────────────────────────────

const colNumber = withSound(
  {
    id: 'eb1-col-number',
    name: '栏内数字（从 0 滚上去 + 强调色单位，可加手绘圈）',
    cat: 'eb1',
    sec: 4,
    build: 1.4,
    exit: 0.3,
    exitMode: 'self',
    note: '整片版式底板左栏里的大数字：value 写「4 小时」，数字部分从 0 滚上去，其余是单位（小一号、强调色），下面一行说明；可画一圈铅笔 / 蜡笔圈',
    params: [
      P.text('value', '数字和单位（数字部分会滚动）', '4 小时'),
      P.text('label', '说明小字（空 = 不显示）', '一分钟成片背后的剪辑时间'),
      P.pick('font', '数字字体', 'serif-light', [
        ['serif-light', '细宋体'],
        ['mono', '等宽'],
        ['marker', '手写（霞鹜漫黑）']
      ]),
      P.num('size', '数字字号（占画面高）', 0.2, 0.06, 0.32, 0.001),
      P.color('ink', '数字颜色', '#2A2622'),
      P.color('unitColor', '单位颜色', '#B8664E'),
      P.num('unitScale', '单位大小（数字的倍数）', 0.4, 0.2, 1, 0.01),
      P.num('countSec', '滚动用时（0 = 不滚）', 0.9, 0, 3, 0.05, '秒', 'anim'),
      P.pick('circle', '手绘圈', 'none', [
        ['none', '不画'],
        ['pencil', '铅笔圈'],
        ['crayon', '蜡笔圈']
      ]),
      { ...P.color('circleColor', '圈的颜色', '#C8473A'), when: [{ key: 'circle', not: ['none'] }] },
      { ...P.num('labelSize', '说明字号（占画面高）', 0.026, 0.012, 0.05, 0.001), when: nonEmpty('label') },
      { ...P.color('labelColor', '说明颜色', '#7A716A'), when: nonEmpty('label') },
      ...TIMING(0.4, 0.3),
      ...BOX
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const b = boxOf(m)
      const raw = m.s('value').trim()
      if (!raw) return
      const mm = /^(.*?)(-?\d[\d,]*(?:\.\d+)?)(.*)$/.exec(raw)
      const pre = mm ? (mm[1] as string) : ''
      const numS = mm ? (mm[2] as string) : raw
      const unit = mm ? (mm[3] as string).trim() : ''
      const font = m.s('font', 'serif-light')
      const fk: FK = font === 'mono' ? 'mono' : font === 'marker' ? 'marker' : 'serif'
      const nw = font === 'mono' ? 500 : font === 'marker' ? 400 : 300
      let px = m.n('size', 0.2) * m.h
      const us = m.n('unitScale', 0.4)
      const widthAt = (p: number): { a: number; n: number; u: number } => {
        ff(c, p, nw, fk)
        const a = c.measureText(pre).width
        const n = c.measureText(numS).width
        ff(c, p * us, fk === 'serif' ? 500 : nw, fk)
        return { a, n, u: unit ? c.measureText(unit).width + p * 0.08 : 0 }
      }
      let w = widthAt(px)
      if (w.a + w.n + w.u > b.w) {
        px = Math.max(px * 0.6, (px * b.w) / (w.a + w.n + w.u))
        w = widthAt(px)
      }
      const inSec = m.n('inSec', 0.4)
      const ka = m.k(0, inSec, E.out3)
      if (ka <= 0) return
      const countSec = m.n('countSec', 0.9)
      const kc = countSec > 0.01 ? E.out3(clamp((m.T - 0.05) / countSec)) : 1
      const yb = b.y + b.h * 0.45 + px * 0.35 + (1 - ka) * 0.02 * m.h
      const base = c.globalAlpha
      c.globalAlpha = base * ka
      c.textBaseline = 'alphabetic'
      c.textAlign = 'left'
      ff(c, px, nw, fk)
      c.fillStyle = m.col('ink', '#2A2622')
      if (pre) c.fillText(pre, b.x, yb)
      c.fillText(mm ? countUp(numS, kc) : numS, b.x + w.a, yb)
      if (unit) {
        ff(c, px * us, fk === 'serif' ? 500 : nw, fk)
        c.fillStyle = m.col('unitColor', '#B8664E')
        c.fillText(unit, b.x + w.a + w.n + px * 0.08, yb)
      }
      const circle = m.s('circle', 'none')
      if (circle !== 'none') {
        const kr = m.k(0.05 + countSec + 0.1, 0.55, E.io2)
        if (kr > 0) {
          const seed = boilSeed(m.t)
          const cx = b.x + w.a + w.n / 2
          const cy = yb - px * 0.36
          inkStrokes(c, [wobblePts(ringPts(cx, cy, w.n * 0.5 + px * 0.22, px * 0.5), px * 0.01, seed + 2)], kr, m.col('circleColor', '#C8473A'), px * (circle === 'crayon' ? 0.035 : 0.016), { crayon: circle === 'crayon', seed })
        }
      }
      const label = m.s('label').trim()
      if (label) {
        const kl = m.k(inSec * 0.6, 0.4, E.out2)
        if (kl > 0) {
          const lk: FK = fk === 'mono' ? 'sans' : fk
          const fl = fitLine(c, label, m.n('labelSize', 0.026) * m.h, b.w, (p) => ff(c, p, 400, lk))
          c.globalAlpha = base * ka * kl
          c.fillStyle = m.col('labelColor', '#7A716A')
          c.textBaseline = 'middle'
          c.fillText(fl.s, b.x, yb + fl.px * 1.8)
        }
      }
      c.globalAlpha = base
    }
  },
  [{ at: 0.05, sfx: 'number-roll', gain: -12 }]
)

// ── 章节字 ────────────────────────────────────────────────────────────

const chapter = withSound(
  {
    id: 'eb1-chapter',
    name: '章节字（编号 + 细线 + 章节名，上浮 / 写出 / 胶带拼字）',
    cat: 'eb1',
    sec: 3,
    build: 1.2,
    exit: 0.3,
    exitMode: 'self',
    note: '整片版式底板左栏里的章节字：上面等宽编号（强调色）和一道细线，中间章节名，下面一行小字；入场可逐字上浮、从左往右写出，或一字一片和纸胶带',
    params: [
      P.text('num', '章节编号', '02'),
      P.text('title', '章节名', '算法只认停留'),
      P.text('sub', '小字（空 = 不显示）', 'CHAPTER TWO'),
      P.pick('font', '章节名字体', 'serif', FONT3),
      P.num('size', '章节名字号（占画面高）', 0.075, 0.03, 0.14, 0.001),
      P.color('ink', '章节名颜色', '#2A2622'),
      P.accent('#B8664E', '编号颜色'),
      P.pick('anim', '入场方式', 'rise', [
        ['rise', '逐字上浮'],
        ['write', '从左往右写出'],
        ['tape', '一字一片胶带']
      ]),
      {
        ...P.pick('tapeSet', '胶带配色', 'candy', [
          ['candy', '糖果'],
          ['earth', '大地'],
          ['sea', '海盐'],
          ['berry', '莓果']
        ]),
        when: [{ key: 'anim', is: ['tape'] }]
      },
      P.flag('rule', '编号下的细线', true),
      { ...P.color('ruleColor', '细线颜色', '#CBC2B6'), when: [{ key: 'rule', is: [true] }] },
      { ...P.color('subColor', '小字颜色', '#7A716A'), when: nonEmpty('sub') },
      ...TIMING(0.5, 0.3),
      ...BOX
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const b = boxOf(m)
      const px0 = m.n('size', 0.075) * m.h
      const inSec = m.n('inSec', 0.5)
      const base = c.globalAlpha
      const y0 = b.y + b.h * 0.3
      const numS = m.s('num').trim()
      const kn = m.k(0, inSec * 0.8, E.out3)
      c.textAlign = 'left'
      c.textBaseline = 'alphabetic'
      if (numS && kn > 0) {
        const npx = px0 * 0.42
        ff(c, npx, 500, 'mono')
        c.globalAlpha = base * kn
        c.fillStyle = m.col('accent', '#B8664E')
        c.fillText(numS, b.x, y0)
        c.globalAlpha = base
      }
      if (m.b('rule', true)) {
        const kr = m.k(0.1, 0.5, E.io2)
        if (kr > 0) {
          c.fillStyle = m.col('ruleColor', '#CBC2B6')
          c.fillRect(b.x, y0 + px0 * 0.22, b.w * 0.25 * kr, Math.max(0.6, px1080(m, 1.5)))
        }
      }
      const title = m.s('title').trim()
      const fk = fkOf(m.s('font', 'serif'))
      const weight = fk === 'marker' ? 400 : fk === 'sans' ? 700 : 500
      const set = (p: number): void => ff(c, p, weight, fk)
      const yt = y0 + px0 * 0.4 + px0 * 1.05
      const anim = m.s('anim', 'rise')
      let titleBottom = y0 + px0 * 0.4
      if (title) {
        const L = layoutChars(c, Array.from(title), px0, px0 * 0.04, b.w, set)
        titleBottom = yt + L.px * 0.35
        const ink = m.col('ink', '#2A2622')
        c.textAlign = 'center'
        c.textBaseline = 'alphabetic'
        const tape = TAPE_SETS[m.s('tapeSet', 'candy')] ?? TAPE_SETS.candy
        L.list.forEach((ch, i) => {
          const k = m.k(0.15 + i * 0.06, inSec, E.out3)
          if (k <= 0) return
          const cx = b.x + L.xs[i] + L.ws[i] / 2
          if (anim === 'tape') {
            washi(c, cx, yt - L.px * 0.34, L.ws[i] + L.px * 0.28, L.px * 1.1, (i % 2 ? 1 : -1) * 0.05, tape[i % tape.length] as string, { look: (['plain', 'stripe', 'dot', 'grid'] as TapeLook[])[i % 4], alpha: 0.85, reveal: k, seed: i + 2 })
            set(L.px)
            c.globalAlpha = base * k
            c.fillStyle = ink
            c.fillText(ch, cx, yt)
          } else if (anim === 'write') {
            c.save()
            c.beginPath()
            c.rect(b.x + L.xs[i] - 1, yt - L.px * 1.2, (L.ws[i] + 2) * k, L.px * 1.6)
            c.clip()
            set(L.px)
            c.fillStyle = ink
            c.fillText(ch, cx, yt)
            c.restore()
          } else {
            set(L.px)
            c.globalAlpha = base * k
            c.fillStyle = ink
            c.fillText(ch, cx, yt + (1 - k) * 0.02 * m.h)
          }
          c.globalAlpha = base
        })
      }
      const sub = m.s('sub').trim()
      if (sub) {
        const ks = m.k(0.35, 0.4, E.out2)
        if (ks > 0) {
          const spx = px0 * 0.26
          ff(c, spx, 400, 'mono')
          const sp = c as C & { letterSpacing?: string }
          if (typeof sp.letterSpacing === 'string') sp.letterSpacing = `${(spx * 0.2).toFixed(2)}px`
          c.globalAlpha = base * ks
          c.fillStyle = m.col('subColor', '#7A716A')
          c.textAlign = 'left'
          c.textBaseline = 'top'
          c.fillText(ellipsize(c, sub, b.w), b.x, titleBottom + spx * 1.2)
          if (typeof sp.letterSpacing === 'string') sp.letterSpacing = '0px'
          c.globalAlpha = base
        }
      }
    }
  },
  [{ at: 0.02, sfx: 'page', gain: -12 }]
)

// ── 素材图注 ──────────────────────────────────────────────────────────

const matCaption = motion({
  id: 'eb1-mat-caption',
  name: '素材图注（强调色短线 + 等宽图号 + 图注）',
  cat: 'eb1',
  sec: 4,
  build: 1,
  exit: 0.3,
  exitMode: 'self',
  note: '底板 mat（小窗素材）状态时写在图注框里：一道强调色短线、等宽图号（FIG. 02 / 图 2）、两三行图注。自身不带音效（底板进 mat 时工具配 swipe）',
  params: [
    P.text('label', '图号（空 = 不显示）', 'FIG. 02'),
    P.text('text', '图注（换行分行）', '算法看的是停留时长'),
    P.pick('font', '图注字体', 'serif', FONT3),
    P.num('size', '图注字号（占画面高）', 0.024, 0.012, 0.05, 0.001),
    P.color('ink', '图注颜色', '#2A2622'),
    P.accent('#B8664E', '图号和短线颜色'),
    P.flag('rule', '顶上的强调色短线', true),
    ...TIMING(0.35, 0.3),
    ...BOX
  ],
  draw(m) {
    const { c } = m
    m.alpha(outFade(m))
    const b = boxOf(m)
    const px = m.n('size', 0.024) * m.h
    const inSec = m.n('inSec', 0.35)
    const accent = m.col('accent', '#B8664E')
    const base = c.globalAlpha
    let y = b.y
    if (m.b('rule', true)) {
      const kr = m.k(0, inSec, E.io2)
      c.fillStyle = accent
      c.fillRect(b.x, y, Math.min(b.w, 0.03 * m.w) * kr, Math.max(0.6, px1080(m, 1.5)))
      y += px * 0.9
    }
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    const label = m.s('label').trim()
    if (label) {
      const kl = m.k(0.1, inSec, E.out2)
      const fl = fitLine(c, label, px * 0.8, b.w, (p) => ff(c, p, 500, 'mono'))
      c.globalAlpha = base * kl
      c.fillStyle = accent
      c.fillText(fl.s, b.x, y + fl.px * 0.8)
      c.globalAlpha = base
      y += fl.px * 2
    }
    const text = m.s('text').trim()
    if (!text) return
    const fk = fkOf(m.s('font', 'serif'))
    ff(c, px, fk === 'marker' ? 400 : 500, fk)
    const lh = px * 1.6
    const maxLines = Math.max(1, Math.floor((b.y + b.h - y) / lh))
    let lines = wrap(c, text, b.w)
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines)
      lines[maxLines - 1] = ellipsize(c, `${lines[maxLines - 1]}…`, b.w)
    }
    c.fillStyle = m.col('ink', '#2A2622')
    lines.forEach((line, i) => {
      const k = m.k(0.18 + i * 0.12, inSec, E.out3)
      if (k <= 0) return
      c.globalAlpha = base * k
      c.fillText(line, b.x, y + lh * (i + 0.5) + (1 - k) * 0.01 * m.h)
    })
    c.globalAlpha = base
  }
})

export const EB1B_MOTIONS: MotionAssetDef[] = [colWord, colList, colQuote, colNumber, chapter, matCaption]
