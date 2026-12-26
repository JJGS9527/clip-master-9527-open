import { outlineLabel } from '../deckRoundings'
/**
 * 动效「人像排版」第二批（eb2b）：配整片版式底板（fx-eb2-s1 / s2 / s4）的信息区排版元件。
 * 都排进一个框（boxX / boxY / boxW / boxH，画面比例），工具直接把底板的 column 框给它们；字号放不下时按框自动缩。
 *
 * - eb2-spec-tag     部件标签关键词（工业说明书）：橙色方块里等宽编号，先横移到位，粗斜体关键词再从方块下面竖着推出来，最后一道黑线画过去
 * - eb2-point-box    考点框（教辅讲义）：钴蓝标题条 + 柠檬黄「考点 1」小块横向推出，浅钴蓝框体往下展开，正文逐行打出、**词** 荧光笔刷过
 * - eb2-spread-head  专题大标题（封面专题）：栏目红条 + 等宽栏目名，宋体 900 大标题逐行从遮罩下面推上来，Cormorant 斜体副题和署名晚一点淡入
 *
 * 人像排版 的排版感：粗斜体、实色色块、机械的两段式动作；不发光、不用渐变。
 */
import type { MotionAssetDef } from '../motion'
import type { MotionParamDef } from '../motionParams'
import type { MotionSoundCue } from '../motionSound'
import { fontFamilyOf } from '../fontKit'
import { E, P, clamp, motion, richParts, splitItems, type C, type M, type MotionSpec } from './kit'

function withSound(spec: MotionSpec, sounds: MotionSoundCue[]): MotionAssetDef {
  return { ...motion(spec), sounds }
}

// ── 共用 ──────────────────────────────────────────────────────────────

type Box = { x: number; y: number; w: number; h: number }
const boxParam = (key: string, label: string, def: number): MotionParamDef => ({ key, label, type: 'range', group: 'transform', min: 0, max: 1, step: 0.001, default: def })
const BOX = (x: number, y: number, w: number, h: number): MotionParamDef[] => [
  boxParam('boxX', '排版框·左边（占画面宽）', x),
  boxParam('boxY', '排版框·上边（占画面高）', y),
  boxParam('boxW', '排版框·宽（占画面宽）', w),
  boxParam('boxH', '排版框·高（占画面高）', h)
]
const TIMING = (inDef: number, outDef: number): MotionParamDef[] => [
  P.num('inSec', '入场时长', inDef, 0.1, 2, 0.01, '秒', 'anim'),
  P.num('outSec', '出场淡出时长', outDef, 0, 1.5, 0.01, '秒', 'anim')
]
const nonEmpty = (key: string): MotionParamDef['when'] => [{ key, not: [''] }]
const boxOf = (m: M, d: [number, number, number, number]): Box => ({
  x: m.n('boxX', d[0]) * m.w,
  y: m.n('boxY', d[1]) * m.h,
  w: Math.max(4, m.n('boxW', d[2]) * m.w),
  h: Math.max(4, m.n('boxH', d[3]) * m.h)
})

/** 出场淡出（按真实秒，outSec = 0 不淡） */
function outFade(m: M): number {
  const o = m.n('outSec', 0.25)
  return o <= 0.001 ? 1 : 1 - E.io2(clamp((m.t - (m.D - o)) / o))
}

type FK = 'sans' | 'serif' | 'mono' | 'anton' | 'cormorant'
function ff(c: C, px: number, weight: number, k: FK, italic = false): void {
  c.font = `${italic ? 'italic ' : ''}${Math.round(clamp(weight, 100, 900))} ${Math.max(1, Math.round(px))}px ${fontFamilyOf(k)}`
}
function spacing(c: C, px: number): void {
  const s = c as C & { letterSpacing?: string }
  if (typeof s.letterSpacing === 'string') s.letterSpacing = `${px.toFixed(2)}px`
}
function ellipsize(c: C, s: string, maxW: number): string {
  if (c.measureText(s).width <= maxW) return s
  const list = Array.from(s)
  while (list.length > 1 && c.measureText(`${list.join('')}…`).width > maxW) list.pop()
  return `${list.join('')}…`
}
/** 一行字放进 maxW：按比例缩（最小 0.6 倍），还放不下截断加省略号 */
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

type Run = { t: string; hi: boolean; w: number; x: number }
/** 带 **重点** 的一行：量好每段的宽和起点（set 设好字体后量）。放不下时整行按比例缩（最小 minK 倍） */
function richRuns(c: C, s: string, px: number, maxW: number, set: (p: number) => void, minK = 0.6): { runs: Run[]; px: number; total: number } {
  const parts = richParts(s).filter((p) => p.t)
  const measureAt = (p: number): { runs: Run[]; total: number } => {
    set(p)
    let x = 0
    const runs = parts.map((q) => {
      const w = c.measureText(q.t).width
      const r = { t: q.t, hi: q.hi, w, x }
      x += w
      return r
    })
    return { runs, total: x }
  }
  let r = measureAt(px)
  let size = px
  if (r.total > maxW && r.total > 0) {
    size = Math.max(px * minK, (px * maxW) / r.total)
    r = measureAt(size)
  }
  return { runs: r.runs, px: size, total: r.total }
}
/** 逗号分隔的秒数 */
const timesOf = (raw: string): number[] =>
  raw
    .split(/[,，]/)
    .map((x) => (x.trim() ? Number(x) : Number.NaN))
    .filter((x) => Number.isFinite(x))

// ── 部件标签关键词 ────────────────────────────────────────────────────

const SPEC_BOX: [number, number, number, number] = [0.045, 0.17, 0.4, 0.605]

const specTag = withSound(
  {
    id: 'eb2-spec-tag',
    name: '部件标签关键词（橙色编号方块横移到位 → 粗斜体关键词竖着推出 → 黑线画过）',
    cat: 'eb2',
    sec: 4,
    build: 0.8,
    exit: 0.25,
    exitMode: 'self',
    note: '整片版式底板「工业说明书」信息区里的关键词，像说明书上的部件标签：上面一个橙色方块写等宽编号「05.1」，下面一行粗斜体关键词（**词** 用信号色），再下面一行等宽说明。入场是机械的两段式：方块先横移到位，关键词再从方块下面竖着推出来，最后一道黑线从左画到右',
    params: [
      P.text('index', '编号（方块里的等宽字）', '05.1'),
      P.text('indexSeries', '自动编号分组（同组按时间连续编号，留空手填）', ''),
      P.text('text', '关键词（**词** = 信号色）', '**本地**部署'),
      P.text('spec', '下面一行说明（等宽，空 = 不显示）', 'LOCAL · 国内直连'),
      P.color('boxColor', '编号方块颜色', '#FF5A1F'),
      P.color('indexColor', '编号字色', '#151515'),
      P.color('ink', '关键词颜色', '#151515'),
      P.accent('#FF5A1F', '强调色（**词**）'),
      P.flag('rule', '关键词圆角框', true),
      { ...P.color('ruleColor', '关键词圆角框线颜色', '#151515'), when: [{ key: 'rule', is: [true] }] },
      P.flag('snap', '两段式入场（先横移、再竖推）', true),
      P.num('size', '关键词字号（占画面高）', 0.09, 0.04, 0.16, 0.001),
      P.flag('italic', '关键词斜体', true),
      P.pick('font', '关键词字体', 'sans', [
        ['sans', '粗黑（思源黑体 900）'],
        ['serif', '宋体（思源宋体 900）']
      ]),
      { ...P.color('specColor', '说明字色', '#8E908C'), when: nonEmpty('spec') },
      { ...P.num('specSize', '说明字号（占画面高）', 0.022, 0.012, 0.05, 0.001), when: nonEmpty('spec') },
      ...TIMING(0.32, 0.25),
      ...BOX(...SPEC_BOX)
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const b = boxOf(m, SPEC_BOX)
      const base = c.globalAlpha
      const px0 = m.n('size', 0.09) * m.h
      const inSec = Math.max(0.05, m.n('inSec', 0.32))
      const half = inSec / 2
      const snap = m.b('snap', true)
      const italic = m.b('italic', true)
      // 编号方块
      const idx = m.s('index').trim()
      const ipx = Math.max(6, px0 * 0.3)
      ff(c, ipx, 700, 'mono')
      spacing(c, ipx * 0.08)
      const iw = idx ? c.measureText(idx).width + ipx * 1.3 : ipx * 1.8
      const ih = ipx * 1.9
      const bx = b.x
      const by = b.y + b.h * 0.3 - ih
      const k1 = snap ? m.k(0, half, E.out4) : m.k(0, inSec, E.out3)
      if (k1 <= 0) {
        spacing(c, 0)
        return
      }
      const dx = snap ? (1 - k1) * -0.06 * m.w : 0
      c.globalAlpha = base * (snap ? Math.min(1, k1 * 3) : k1)
      c.fillStyle = m.col('boxColor', '#FF5A1F')
      c.fillRect(bx + dx, by, iw, ih)
      if (idx) {
        c.fillStyle = m.col('indexColor', '#151515')
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(idx, bx + dx + ipx * 0.65, by + ih / 2 + ipx * 0.04)
      }
      spacing(c, 0)
      // 关键词：从方块下沿往下推出来
      const k2 = snap ? m.k(half, half, E.out4) : k1
      const kwFont: FK = m.s('font', 'sans') === 'serif' ? 'serif' : 'sans'
      const fit = richRuns(c, m.s('text').trim(), px0, b.w, (p) => ff(c, p, 900, kwFont, italic))
      const px = fit.px
      const ky = by + ih + px * 0.98
      if (k2 > 0 && fit.runs.length) {
        c.save()
        c.beginPath()
        c.rect(b.x - px, by + ih, b.w + px * 2, px * 1.3)
        c.clip()
        c.globalAlpha = base * (snap ? 1 : k2)
        const dy = snap ? -(1 - k2) * px * 1.15 : (1 - k2) * px * 0.3
        ff(c, px, 900, kwFont, italic)
        c.textAlign = 'left'
        c.textBaseline = 'alphabetic'
        const ink = m.col('ink', '#151515')
        const accent = m.col('accent', '#FF5A1F')
        for (const r of fit.runs) {
          c.fillStyle = r.hi ? accent : ink
          c.fillText(r.t, b.x + r.x, ky + dy)
        }
        c.restore()
      }
      // 关键词到位后显出外围圆角框。
      const lineY = ky + px * 0.24
      if (m.b('rule', true)) {
        const kr = m.k(inSec, inSec * 0.62, E.io2)
        if (kr > 0) {
          c.save()
          c.globalAlpha = base * kr
          const pad = px * 0.22
          outlineLabel(c, { x: b.x - pad, y: ky - px * 0.98, w: Math.min(b.w, fit.total) + pad * 2, h: px * 1.26 },
            m.col('ruleColor', '#151515'), px * 0.29, Math.max(1, m.h * 0.0016))
          c.restore()
        }
      }
      // 说明
      const spec = m.s('spec').trim()
      if (spec) {
        const ks = m.k(inSec * 1.1, 0.3, E.out2)
        if (ks > 0) {
          const spx = m.n('specSize', 0.022) * m.h
          const f2 = fitLine(c, spec, spx, b.w, (p) => {
            ff(c, p, 500, 'mono')
            spacing(c, p * 0.12)
          })
          c.globalAlpha = base * ks
          c.fillStyle = m.col('specColor', '#8E908C')
          c.textAlign = 'left'
          c.textBaseline = 'alphabetic'
          c.fillText(f2.s, b.x, lineY + f2.px * 1.9 + (1 - ks) * 0.006 * m.h)
          spacing(c, 0)
        }
      }
      c.globalAlpha = base
    }
  },
  [
    { at: 0.02, sfx: 'click', gain: -13 },
    { at: 0.16, sfx: 'swipe', gain: -14 }
  ]
)

// ── 考点框 ────────────────────────────────────────────────────────────

const POINT_BOX: [number, number, number, number] = [0.06, 0.16, 0.4, 0.58]
/** 换行或 | 分隔的几行（最多 n 行） */
const linesOf = (raw: string, n: number): string[] => splitItems(raw.replace(/\r?\n/g, '|')).slice(0, n)

const pointBox = withSound(
  {
    id: 'eb2-point-box',
    name: '考点框（钴蓝标题条 + 柠檬黄考点小块横推 → 浅钴蓝框体展开 → 正文逐行打出、**词** 荧光刷过）',
    cat: 'eb2',
    sec: 5,
    build: 1.8,
    exit: 0.25,
    exitMode: 'self',
    note: '整片版式底板「教辅讲义」信息区的主力：一条钴蓝标题条（左边柠檬黄小块写「考点 1」，右边白色粗斜体标题）横向推出，下面浅钴蓝框体往下展开，1–3 行正文逐行打出（按 times 或每行 lineSec 秒），**词** 用荧光笔刷过。「易错」类把小块写成「易错」、颜色换成警示红',
    params: [
      P.text('tab', '左边小块文字', '考点 1'),
      P.text('title', '标题条文字', '先把环境装对'),
      P.text('lines', '正文（换行或 | 分隔，1–3 行；**词** = 荧光笔）', '本地要有 **Python 3.10**|显卡驱动不能太旧|模型文件放进**指定目录**'),
      P.text('times', '每行出现的秒数（逗号分隔，空 = 按每行间隔）', ''),
      P.color('tabColor', '小块颜色', '#FFE14D'),
      P.color('tabInk', '小块字色', '#14171F'),
      P.color('barColor', '标题条颜色', '#1F3FBF'),
      P.color('barInk', '标题条字色', '#FFFFFF'),
      P.color('boxFill', '框体底色', '#DDE3F7'),
      P.color('ink', '正文字色', '#14171F'),
      P.color('marker', '荧光笔颜色', '#FFE14D'),
      P.color('border', '框线颜色（空 = 不描边）', ''),
      { ...P.num('lineSec', '每行间隔', 0.5, 0.1, 2, 0.01, '秒', 'anim'), when: [{ key: 'times', is: [''] }] },
      P.num('size', '正文字号（占画面高）', 0.04, 0.02, 0.08, 0.001),
      ...TIMING(0.4, 0.25),
      ...BOX(...POINT_BOX)
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const base = c.globalAlpha
      const b = boxOf(m, POINT_BOX)
      const px0 = m.n('size', 0.04) * m.h
      const sc = Math.max(0.05, m.n('inSec', 0.4)) / 0.4
      const tpx = px0 * 1.2
      const barH = tpx * 1.75
      const kBar = m.k(0, 0.18 * sc, E.out4)
      if (kBar <= 0) return
      // 标题条：从左往右推出
      c.save()
      c.beginPath()
      c.rect(b.x, b.y, b.w * kBar, barH)
      c.clip()
      c.fillStyle = m.col('barColor', '#1F3FBF')
      c.fillRect(b.x, b.y, b.w, barH)
      const tab = m.s('tab').trim()
      let tx = b.x + tpx * 0.6
      if (tab) {
        const f = fitLine(c, tab, tpx * 0.8, b.w * 0.4, (p) => ff(c, p, 900, 'sans', true))
        const tw = f.w + tpx * 1.0
        c.fillStyle = m.col('tabColor', '#FFE14D')
        c.fillRect(b.x, b.y, tw, barH)
        c.fillStyle = m.col('tabInk', '#14171F')
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(f.s, b.x + tpx * 0.5, b.y + barH / 2 + f.px * 0.04)
        tx = b.x + tw + tpx * 0.5
      }
      const title = m.s('title').trim()
      if (title) {
        const f = fitLine(c, title, tpx, b.x + b.w - tx - tpx * 0.4, (p) => ff(c, p, 900, 'sans', true))
        c.fillStyle = m.col('barInk', '#FFFFFF')
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(f.s, tx, b.y + barH / 2 + f.px * 0.04)
      }
      c.restore()
      // 框体：往下展开
      const lines = linesOf(m.s('lines'), 3).filter(s=>s.trim())
      if(!lines.length)return
      const lh = px0 * 1.75
      const bodyH = Math.min(b.h - barH, Math.max(1, lines.length) * lh + px0 * 1.1)
      const times = timesOf(m.s('times'))
      const openAt = times.length && Number.isFinite(times[0]) ? Math.max(0,times[0]-.035*sc) : .18*sc
      const kBody = m.k(openAt, 0.22 * sc, E.out3)
      if (kBody <= 0) return
      const by = b.y + barH
      c.fillStyle = m.col('boxFill', '#DDE3F7')
      c.fillRect(b.x, by, b.w, bodyH * kBody)
      const border = m.s('border').trim()
      if (border) {
        c.strokeStyle = border
        c.lineWidth = Math.max(1, 0.003 * m.h)
        c.strokeRect(b.x, b.y, b.w, barH + bodyH * kBody)
      }
      // 正文：逐行打出，荧光笔跟着刷
      const gap = m.n('lineSec', 0.5)
      const ink = m.col('ink', '#14171F')
      const marker = m.col('marker', '#FFE14D')
      const padX = px0 * 0.7
      lines.forEach((ln, i) => {
        const t0 = times.length ? (times[i] ?? Infinity) : .215 * sc + gap * i
        const k = E.out3(clamp((m.t - t0) / 0.3))
        if (k <= 0) return
        const fit = richRuns(c, ln, px0, b.w - padX * 2, (p) => ff(c, p, 700, 'sans'))
        const y = by + px0 * 0.55 + lh * (i + 0.5)
        if (y > by + bodyH * kBody) return
        const x0 = b.x + padX
        const reveal = fit.total * k
        for (const r of fit.runs) {
          if (!r.hi || r.x >= reveal) continue
          c.globalAlpha = base * 0.85
          c.fillStyle = marker
          c.fillRect(x0 + r.x - fit.px * 0.08, y - fit.px * 0.12, Math.min(r.w, reveal - r.x) + fit.px * 0.16, fit.px * 0.58)
        }
        c.globalAlpha = base
        c.save()
        c.beginPath()
        c.rect(x0 - 1, y - lh / 2, reveal + 2, lh)
        c.clip()
        ff(c, fit.px, 700, 'sans')
        c.fillStyle = ink
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        for (const r of fit.runs) c.fillText(r.t, x0 + r.x, y)
        c.restore()
      })
    }
  },
  [{ at: 0.02, sfx: 'swipe-text', gain: -12 }, ...[0.4, 0.9, 1.4].map((at) => ({ at, sfx: 'tap', gain: -14 }))]
)

// ── 专题大标题 ────────────────────────────────────────────────────────

const SPREAD_BOX: [number, number, number, number] = [0.07, 0.12, 0.38, 0.62]

const spreadHead = withSound(
  {
    id: 'eb2-spread-head',
    name: '专题大标题（栏目红条 + 宋体大标题逐行从遮罩下推出 + 斜体副题和署名）',
    cat: 'eb2',
    sec: 5,
    build: 1.1,
    exit: 0.3,
    exitMode: 'self',
    note: '整片版式底板「封面专题」左页的大标题，像杂志专题开篇：栏目红小条 + 等宽栏目名，下面 1–2 行宋体 900 大标题（**词** 用栏目红，按字数自动缩进框里），再下面 Cormorant 斜体副题和等宽署名。机械排版式入场：每行从自己的遮罩下面往上推，副题晚 0.15 秒淡入。做封面时字号调大、居中，放在底板的刊头区',
    params: [
      P.text('section', '栏目名（等宽大写，空 = 不画红条和栏目名）', '专题 · FEATURE'),
      P.text('title', '大标题（| 或换行分两行；**词** = 强调色）', 'AI 替代的是**任务**|不是人'),
      P.text('deck', '副题（斜体，空 = 不显示）', '但它会先轮到刚入行的新人'),
      P.text('byline', '署名（等宽，空 = 不显示）', '文 / 本期主讲'),
      P.color('sectionColor', '栏目红条颜色', '#B3261E'),
      P.color('ink', '标题颜色', '#111111'),
      P.accent('#B3261E', '强调色（**词**）'),
      { ...P.color('deckColor', '副题颜色', '#8C857B'), when: nonEmpty('deck') },
      { ...P.color('byColor', '署名颜色', '#8C857B'), when: nonEmpty('byline') },
      P.num('size', '标题字号（占画面高）', 0.12, 0.06, 0.24, 0.001),
      P.pick('align', '对齐', 'left', [
        ['left', '左对齐（左页标题）'],
        ['center', '居中（封面）']
      ]),
      P.pick('anim', '入场方式', 'mask', [
        ['mask', '逐行从遮罩下推出'],
        ['rise', '逐行上浮淡入'],
        ['fade', '逐行淡入']
      ]),
      P.num('stagger', '行与行的间隔', 0.08, 0, 0.4, 0.005, '秒', 'anim'),
      ...TIMING(0.32, 0.3),
      ...BOX(...SPREAD_BOX)
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const base = c.globalAlpha
      const b = boxOf(m, SPREAD_BOX)
      const center = m.s('align', 'left') === 'center'
      const anim = m.s('anim', 'mask')
      const inSec = Math.max(0.05, m.n('inSec', 0.32))
      const stg = m.n('stagger', 0.08)
      const px0 = m.n('size', 0.12) * m.h
      const ax = center ? b.x + b.w / 2 : b.x
      let y = b.y
      // 栏目红条 + 栏目名
      const section = m.s('section').trim()
      if (section) {
        const spx = Math.max(6, px0 * 0.16)
        const ks = m.k(0, 0.25, E.out3)
        const bw = spx * 2.6
        ff(c, spx, 500, 'mono')
        spacing(c, spx * 0.2)
        const label = ellipsize(c, section.toUpperCase(), b.w - bw - spx)
        const lw = c.measureText(label).width
        const x0 = center ? ax - (bw + spx * 0.8 + lw) / 2 : ax
        c.globalAlpha = base * ks
        c.fillStyle = m.col('sectionColor', '#B3261E')
        c.fillRect(x0, y + spx * 0.3, bw * ks, spx * 0.42)
        c.fillStyle = m.col('ink', '#111111')
        c.textAlign = 'left'
        c.textBaseline = 'middle'
        c.fillText(label, x0 + bw + spx * 0.8, y + spx * 0.52)
        spacing(c, 0)
        y += spx * 2.2
      }
      // 大标题：两行用同一个字号（取放得下的那个）
      const lines = linesOf(m.s('title'), 2)
      const set = (p: number): void => ff(c, p, 900, 'serif')
      let px = px0
      for (const ln of lines) px = Math.min(px, richRuns(c, ln, px0, b.w, set, 0.55).px)
      const lh = px * 1.16
      const ink = m.col('ink', '#111111')
      const accent = m.col('accent', '#B3261E')
      let last = 0
      lines.forEach((ln, i) => {
        const fit = richRuns(c, ln, px, b.w, set, 1)
        const top = y + i * lh
        const start = 0.08 + i * stg
        last = start
        const k = m.k(start, inSec, E.out4)
        if (k <= 0) return
        const x0 = center ? ax - fit.total / 2 : ax
        c.save()
        if (anim === 'mask') {
          c.beginPath()
          c.rect(b.x - px, top, b.w + px * 2, lh * 1.04)
          c.clip()
        }
        c.globalAlpha = base * (anim === 'mask' ? 1 : k)
        const dy = anim === 'mask' ? (1 - k) * lh : anim === 'rise' ? (1 - k) * px * 0.35 : 0
        set(fit.px)
        c.textAlign = 'left'
        c.textBaseline = 'alphabetic'
        for (const r of fit.runs) {
          c.fillStyle = r.hi ? accent : ink
          c.fillText(r.t, x0 + r.x, top + px * 0.9 + dy)
        }
        c.restore()
      })
      y += Math.max(1, lines.length) * lh + px * 0.18
      // 副题 + 署名：晚 0.15 秒淡入
      const kd = m.k(last + inSec * 0.6 + 0.15, 0.35, E.out2)
      if (kd <= 0) return
      c.textAlign = center ? 'center' : 'left'
      c.textBaseline = 'alphabetic'
      const deck = m.s('deck').trim()
      if (deck) {
        const f = fitLine(c, deck, px * 0.3, b.w, (p) => ff(c, p, 500, 'cormorant', true))
        c.globalAlpha = base * kd
        c.fillStyle = m.col('deckColor', '#8C857B')
        y += f.px * 1.2
        c.fillText(f.s, ax, y + (1 - kd) * 0.006 * m.h)
        y += f.px * 0.5
      }
      const by = m.s('byline').trim()
      if (by) {
        const f = fitLine(c, by, Math.max(6, px * 0.15), b.w, (p) => {
          ff(c, p, 500, 'mono')
          spacing(c, p * 0.2)
        })
        c.globalAlpha = base * kd
        c.fillStyle = m.col('byColor', '#8C857B')
        y += f.px * 2
        c.fillText(f.s, ax, y)
        spacing(c, 0)
      }
      c.globalAlpha = base
    }
  },
  [{ at: 0.05, sfx: 'swipe-text', gain: -12 }]
)

// ── 卷宗条款卡 ────────────────────────────────────────────────────────

const CASE_BOX: [number, number, number, number] = [0.085, 0.15, 0.63, 0.63]
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
const caseNo = (style: string, i: number): string => (style === 'sect' ? `§${i + 1}` : style === 'num' ? `${i + 1}.` : `第${CN_NUM[i + 1] ?? String(i + 1)}条`)

const caseCard = withSound(
  {
    id: 'eb2-case-card',
    name: '卷宗条款卡（白纸文件卡落位 → 绕竖轴转过去 → 条款逐条划重点 → 右下角盖章）',
    cat: 'eb2',
    sec: 6,
    build: 1.6,
    exit: 0.3,
    exitMode: 'self',
    note: '整片版式底板「判决书」的标志元素：一张白纸文件卡（细黑边 + 柔投影），顶上宋体 900 标题 + 一条红细线，下面 2–4 条条款（第一条 / §1 / 1.），讲到哪条那条被划重点（朱砂下划线 / 红框 / 淡红荧光底），讲过的保持标记、字退成次墨，最后一条讲完 0.4 秒后右下角盖章。卡片先正着落位，再按 tilt 度绕竖轴转过去（伪透视）；tilt 0 = 平放（清单用）',
    params: [
      P.text('title', '卡片标题（宋体 900，空 = 不要标题和红线）', '地区政策 · 11 月 12 日生效'),
      P.text('items', '条款（| 分隔，2–4 条）', '人在中国大陆、港澳不能用|公司注册在这些地方不能用|被这些地方资本控股不能用'),
      P.pick('numStyle', '条款编号', 'cn', [
        ['cn', '第一条'],
        ['sect', '§1'],
        ['num', '1.']
      ]),
      P.text('times', '每条被划重点的秒数（逗号分隔、相对元件起点，空 = 按每条间隔）', ''),
      { ...P.num('rowSec', '每条间隔', 0.9, 0.2, 3, 0.01, '秒', 'anim'), when: [{ key: 'times', is: [''] }] },
      P.color('paperFill', '卡片纸色', '#FFFDF7'),
      P.color('ink', '条款字色', '#111111'),
      P.color('ink2', '讲过的条款字色', '#6F6A62'),
      P.accent('#C8102E', '强调色（红线、划重点）'),
      P.pick('mark', '划重点方式', 'underline', [
        ['underline', '朱砂下划线（从左往右画）'],
        ['box', '红框框住'],
        ['marker', '淡红荧光底']
      ]),
      P.num('tilt', '卡片倾斜（绕竖轴，0 = 平放）', 8, 0, 14, 0.1, '°'),
      {
        ...P.pick('tiltDir', '往哪边转', 'left', [
          ['left', '左边往里（右边朝前）'],
          ['right', '右边往里（左边朝前）']
        ]),
        when: [{ key: 'tilt', not: [0] }]
      },
      P.text('stamp', '印章字（空 = 不盖章）', '属实'),
      { ...P.color('stampColor', '印章颜色', '#C8102E'), when: nonEmpty('stamp') },
      P.num('size', '条款字号（占画面高）', 0.04, 0.018, 0.06, 0.001),
      { ...P.num('titleSize', '标题字号（占画面高）', 0.046, 0.02, 0.09, 0.001), when: nonEmpty('title') },
      ...TIMING(0.4, 0.3),
      ...BOX(...CASE_BOX)
    ],
    draw(m) {
      const { c } = m
      m.alpha(outFade(m))
      const base = c.globalAlpha
      const b = boxOf(m, CASE_BOX)
      const inSec = Math.max(0.05, m.n('inSec', 0.4))
      const kIn = m.k(0, inSec, E.out4)
      if (kIn <= 0) return
      const items = splitItems(m.s('items')).slice(0, 4)
      const title = m.s('title').trim()
      const tiltDeg = clamp(m.n('tilt', 8), 0, 30)
      const dir = m.s('tiltDir', 'left') === 'right' ? -1 : 1
      // 落位之后再转过去（0.45 秒）：横向按 cos 压缩 + 竖向斜切，像绕竖轴转了 tilt 度
      const kt = tiltDeg > 0.01 ? m.k(inSec, 0.45, E.io2) : 0
      const ang = (tiltDeg * kt * Math.PI) / 180
      const ink = m.col('ink', '#111111')
      const ink2 = m.col('ink2', '#6F6A62')
      const accent = m.col('accent', '#C8102E')
      const markMode = m.s('mark', 'underline')
      c.save()
      c.globalAlpha = base * Math.min(1, kIn * 1.4)
      const cx = b.x + b.w / 2
      const cy = b.y + b.h / 2 + (1 - kIn) * 0.04 * m.h
      c.translate(cx, cy)
      c.transform(Math.cos(ang), dir * Math.sin(ang) * 0.42, 0, 1, 0, 0)
      c.translate(-b.w / 2, -b.h / 2)
      // 纸卡：柔投影 + 细黑边
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.22)'
      c.shadowBlur = 0.03 * m.h
      c.shadowOffsetY = 0.012 * m.h
      c.fillStyle = m.col('paperFill', '#FFFDF7')
      c.fillRect(0, 0, b.w, b.h)
      c.restore()
      c.strokeStyle = ink
      c.lineWidth = Math.max(1, 0.0016 * m.h)
      c.strokeRect(0, 0, b.w, b.h)
      const pad = Math.min(b.w, b.h) * 0.08
      let y = pad
      if (title) {
        const f = fitLine(c, title, m.n('titleSize', 0.046) * m.h, b.w - pad * 2, (p) => ff(c, p, 900, 'serif'))
        c.fillStyle = ink
        c.textAlign = 'left'
        c.textBaseline = 'alphabetic'
        c.fillText(f.s, pad, y + f.px * 0.9)
        y += f.px * 1.25
        c.fillStyle = accent
        c.fillRect(pad, y, b.w - pad * 2, Math.max(1, 0.0025 * m.h))
        y += f.px * 0.55
      }
      // 条款：讲到哪条划哪条，讲过的保持标记、字退成次墨
      const times = timesOf(m.s('times'))
      const gap = m.n('rowSec', 0.9)
      const start = inSec + (tiltDeg > 0.01 ? 0.5 : 0.15)
      const rowT = items.map((_, i) => (times.length ? (times[i] ?? Infinity) : start + gap * i))
      const px0 = m.n('size', 0.04) * m.h
      const room = Math.max(px0, b.h - y - pad * 0.6)
      const lh = Math.min(px0 * 2.3, room / Math.max(1, items.length))
      const px = Math.min(px0, lh / 1.7)
      const style = m.s('numStyle', 'cn')
      ff(c, px, 900, 'sans')
      const numW = Math.max(...items.map((_, i) => c.measureText(caseNo(style, i)).width), px) + px * 0.7
      items.forEach((item, i) => {
        const ky = m.k(start * 0.6 + i * 0.08, 0.3, E.out3)
        if (ky <= 0) return
        const ty = y + lh * (i + 0.62)
        const on = m.t >= rowT[i]
        const past = i + 1 < rowT.length && m.t >= (rowT[i + 1] ?? Infinity)
        c.save()
        c.globalAlpha *= ky
        ff(c, px, 900, 'sans')
        c.textAlign = 'left'
        c.textBaseline = 'alphabetic'
        c.fillStyle = on && !past ? accent : ink
        c.fillText(caseNo(style, i), pad, ty)
        const f = fitLine(c, item, px, b.w - pad * 2 - numW, (p) => ff(c, p, 700, 'sans'))
        const x0 = pad + numW
        const km = on ? m.k(rowT[i], 0.35, E.out3) : 0
        if (km > 0 && markMode === 'marker') {
          c.fillStyle = rgbaHex(accent, 0.18)
          c.fillRect(x0 - px * 0.15, ty - f.px * 0.95, (f.w + px * 0.3) * km, f.px * 1.25)
        }
        c.fillStyle = past ? ink2 : ink
        c.fillText(f.s, x0, ty)
        if (km > 0 && markMode === 'underline') {
          c.fillStyle = accent
          c.fillRect(x0, ty + f.px * 0.22, f.w * km, Math.max(1.5, 0.004 * m.h))
        }
        if (km > 0 && markMode === 'box') {
          c.globalAlpha *= km
          c.strokeStyle = accent
          c.lineWidth = Math.max(1.5, 0.0035 * m.h)
          c.strokeRect(x0 - px * 0.25, ty - f.px * 1.02, f.w + px * 0.5, f.px * 1.42)
        }
        c.restore()
      })
      // 盖章：最后一条划完 0.4 秒后，0.12 秒砸下去、轻微回弹
      const stamp = m.s('stamp').trim()
      const last = rowT.length ? rowT[rowT.length - 1] : start
      if (stamp && Number.isFinite(last)) {
        const ts = last + 0.35 + 0.4
        const ks = m.k(ts, 0.12, E.out3)
        if (ks > 0) {
          const settle = m.k(ts + 0.12, 0.18, E.out2)
          const sc = 1.6 - 0.65 * ks + 0.05 * settle
          const r = Math.min(b.w, b.h) * 0.15
          const sx = b.w - pad - r
          const sy = b.h - pad * 0.6 - r
          const col = m.col('stampColor', '#C8102E')
          c.save()
          c.globalAlpha *= 0.88 * Math.min(1, ks * 1.5)
          c.translate(sx, sy)
          c.rotate(-0.14)
          c.scale(sc, sc)
          c.strokeStyle = col
          c.lineWidth = r * 0.07
          c.beginPath()
          c.arc(0, 0, r, 0, Math.PI * 2)
          c.stroke()
          c.lineWidth = r * 0.03
          c.beginPath()
          c.arc(0, 0, r * 0.84, 0, Math.PI * 2)
          c.stroke()
          const f = fitLine(c, stamp, r * 0.62, r * 1.45, (p) => ff(c, p, 900, 'serif'))
          c.fillStyle = col
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText(f.s, 0, f.px * 0.04)
          c.restore()
        }
      }
      c.restore()
      c.globalAlpha = base
    }
  },
  [
    { at: 0.02, sfx: 'page', gain: -12 },
    ...[0.9, 1.8, 2.7].map((at) => ({ at, sfx: 'tap', gain: -14 })),
    { at: 3.45, sfx: 'stamp', gain: -10 }
  ]
)

/** #RRGGBB → rgba */
function rgbaHex(hex: string, a: number): string {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((x) => x + x).join('') : h.slice(0, 6)
  const n = parseInt(full, 16)
  if (!Number.isFinite(n)) return `rgba(200,16,46,${a})`
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`
}

export const EB2B_MOTIONS: MotionAssetDef[] = [specTag, pointBox, spreadHead, caseCard]
