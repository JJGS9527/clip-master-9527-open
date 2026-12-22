/**
 * 文字模块（MG 工具箱 · TEXT）：测量缓存、字素切分、带字距的逐字排版、中文禁则 + 平衡断行、自动字号、
 * 关键词标记、逐字 / 逐词 / 逐行动画姿态、合并后的动画预设目录、绘制、滚轮数字、路径文字、口播字幕分页。
 *
 * 为什么自己排版：Canvas 的 fillText 只会画一整行，不会断行、不懂禁则（「。，」」会跑到行首），
 * 逐字动画又需要每个字的位置。所以：
 * - 版式在「编译期」算一次并按 (文字, 样式) 缓存；每帧只读字形记录 + 叠加姿态（22 hyperframes「measure once」）。
 * - 宽度在 100px 参考字号下测量后线性缩放（字距用 em，也随字号线性）→ 换字号不用重测（04 remotion fitText）。
 * - 相邻字对字距 kern(a,b) = W(ab) − W(a) − W(b) 复现浏览器 kerning；两个都是汉字时跳过（中文字体没有字对字距）。
 * - 断行 = 禁则断点 + Knuth–Plass 式 DP（typst / clreq 思路，净室实现）；最后一行半权重 + 孤字惩罚 → 两行字幕长度均衡。
 * - 标点挤压：相邻标点共用的半字空白压掉；行首开括号、行尾句读去掉半字空白；字幕模式行尾「，。」删除、行内变 0.5em 空隙。
 * - 中西文之间自动 1/4 em 间隙（clreq），手打的空格被它替换。
 *
 * 坐标：版式坐标以**文字块中心为原点 (0,0)**（图层 x/y 就是块中心），y 向下，glyph.y 是基线，glyph.x 是字格左缘。
 * 单位：内部一律 px + 弧度；TextStyle.letterSpacing 用 em（字号倍数），lineHeight 是字号倍数；动画时间用秒。
 * 确定性：textPoses 是 (layout, anim, t) 的纯函数；随机只用 random.ts 的 rand(seed,i,k)，抖动按 24Hz 量化。
 *
 * 来源（见 tmp-audit/animlib/99c-text-ai.md）：konva Text/TextPath（07）、pixi measureFont（08）、lottie 文字动画器（12）、
 * textillate / typed.js（13）、HTextView（14）、JIZURA（15）、react-bits（19）、hyperframes / motion-anything（22）、
 * animata（24）、typst + clreq 断行（29）、remotion 字幕（04 / 04b）。
 */
import { clamp01, easeCheck, easeFn, type EaseFn, type EaseSpec } from './ease'
import { rand, seedOf, shuffle } from './random'
import { mixColor, withAlpha } from './color'
import { noise1 } from './noise'
import type { PathSampler } from './types'
import { FONT_FACES, fontFamilyOf } from '../fontKit'

const TAU = Math.PI * 2
const DEG = Math.PI / 180
const clampN = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v)
const smooth = (a: number, b: number, x: number): number => {
  const u = clamp01((x - a) / (b - a || 1e-9))
  return u * u * (3 - 2 * u)
}
const lerp = (a: number, b: number, u: number): number => a + (b - a) * u

// ════════════════════════════════════════════════════════════════════
// 1.1 字体串 + 测量缓存
// ════════════════════════════════════════════════════════════════════

export interface FontSpec {
  /** 字号 px */
  size: number
  /** 字体档位 key（sans / serif / round / kai / mono，同 fontKit）或 CSS 字体栈（拉丁字体在前、中文在后） */
  family?: string
  /** 100..900 或 'bold' 等关键字；默认 700（展示文字） */
  weight?: number | string
  italic?: boolean
}

const GENERIC_RE = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-monospace|ui-sans-serif|ui-serif|ui-rounded|emoji|math)$/
const FACE_KEYS = new Set<string>(FONT_FACES.map((f) => f.key))
const familyMemo = new Map<string, string>()

/** 字体族：档位 key 走 fontKit（省略 = 应用默认黑体栈）；CSS 栈逐个加引号，没有通用族时在末尾补默认中文栈 */
export function familyCss(family?: string): string {
  const key = (family ?? '').trim()
  if (!key || FACE_KEYS.has(key)) return fontFamilyOf(key || undefined)
  const hit = familyMemo.get(key)
  if (hit) return hit
  const names = key
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  const quoted = names.map((n) => (GENERIC_RE.test(n) || /^["']/.test(n) ? n : `"${n.replace(/"/g, '')}"`))
  const out = names.some((n) => GENERIC_RE.test(n)) ? quoted.join(', ') : `${quoted.join(', ')}, ${fontFamilyOf(undefined)}`
  if (familyMemo.size > 256) familyMemo.clear()
  familyMemo.set(key, out)
  return out
}

const WEIGHT_NAMES: Record<string, number> = {
  thin: 100, hairline: 100, extralight: 200, ultralight: 200, light: 300, normal: 400, regular: 400, book: 400,
  medium: 500, semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, heavy: 900, black: 900
}

/** 字重 → 100..900 整数（中文只用真实字重，不做合成粗体） */
export function fontWeight(w: number | string | undefined, def = 700): number {
  let v = def
  if (typeof w === 'number' && Number.isFinite(w)) v = w
  else if (typeof w === 'string') {
    const s = w.trim().toLowerCase().replace(/[\s_-]/g, '')
    const num = Number(s)
    v = WEIGHT_NAMES[s] ?? (s !== '' && Number.isFinite(num) ? num : def)
  }
  return Math.round(Math.min(900, Math.max(100, v)))
}

/** ctx.font 串：`[italic ]weight sizepx families`（字号保留两位小数，不像 fontString 那样取整，避免排版与绘制错位） */
export function fontCss(o: FontSpec): string {
  const size = Math.max(1, Math.round((Number.isFinite(o.size) ? o.size : 16) * 100) / 100)
  return `${o.italic ? 'italic ' : ''}${fontWeight(o.weight)} ${size}px ${familyCss(o.family)}`
}

const REF = 100
interface MeasureCtx {
  font: string
  measureText(s: string): TextMetrics
}
let mctx: MeasureCtx | null | undefined
let mctxFont = ''

function getMeasureCtx(): MeasureCtx | null {
  if (mctx !== undefined) return mctx
  mctx = null
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const c = new OffscreenCanvas(8, 8).getContext('2d')
      if (c) mctx = c as unknown as MeasureCtx
    }
    if (!mctx && typeof document !== 'undefined') {
      const c = document.createElement('canvas').getContext('2d')
      if (c) mctx = c
    }
  } catch {
    mctx = null
  }
  return mctx
}

function setMeasureFont(c: MeasureCtx, ref: string): void {
  if (mctxFont !== ref) {
    c.font = ref
    mctxFont = ref
  }
}

const fontRefMemo = new Map<string, { ref: string; px: number }>()
/** 字体串 → 参考字号（100px）版本 + 实际 px */
function fontRef(font: string): { ref: string; px: number } {
  let hit = fontRefMemo.get(font)
  if (hit) return hit
  const m = /(\d*\.?\d+)px/.exec(font)
  const px = m ? Number(m[1]) : 16
  hit = { ref: m ? font.replace(m[0], `${REF}px`) : `${REF}px ${font}`, px: px > 0 ? px : 16 }
  if (fontRefMemo.size > 512) fontRefMemo.clear()
  fontRefMemo.set(font, hit)
  return hit
}

/** 没有 Canvas 时（node 单测）的宽度估计，单位 em */
function estimateEm(s: string): number {
  let w = 0
  for (const ch of s) {
    const c = ch.codePointAt(0) ?? 0
    if (c === 0x20) w += 0.3
    else if (c < 0x80) w += /[iljI.,:;!|'`]/.test(ch) ? 0.28 : /[mwMW@]/.test(ch) ? 0.85 : /[A-Z0-9]/.test(ch) ? 0.62 : 0.52
    else if (c >= 0x0300 && c <= 0x036f) w += 0
    else if (c >= 0x2e80 || c === 0x2014 || c === 0x2026) w += 1
    else w += 0.6
  }
  return w
}

const advCache = new Map<string, number>()
const ADV_MAX = 20000

function refWidth(ref: string, s: string): number {
  const key = `${ref}\u0001${s}`
  const hit = advCache.get(key)
  if (hit !== undefined) return hit
  const c = getMeasureCtx()
  let v: number
  if (c) {
    setMeasureFont(c, ref)
    v = c.measureText(s).width
  } else v = estimateEm(s) * REF
  if (advCache.size >= ADV_MAX) {
    let n = 0
    for (const k of advCache.keys()) {
      advCache.delete(k)
      n += 1
      if (n >= 2000) break
    }
  }
  advCache.set(key, v)
  return v
}

/** 一段文字的前进宽度（px，含浏览器 kerning；按 100px 参考字号缓存后线性缩放） */
export function measureAdvance(font: string, text: string): number {
  if (!text) return 0
  const f = fontRef(font)
  return (refWidth(f.ref, text) * f.px) / REF
}

export interface FontMetrics {
  /** 墨迹上 / 下沿（'|ÉqÅM国'），px */
  ascent: number
  descent: number
  /** 行排版用的 em 框上 / 下沿（fontBoundingBox；没有时 0.88 / 0.12 em），px */
  emAscent: number
  emDescent: number
}
const metricsMemo = new Map<string, FontMetrics>()

export function fontMetrics(font: string): FontMetrics {
  const f = fontRef(font)
  let m = metricsMemo.get(f.ref)
  if (!m) {
    m = { ascent: 0.8 * REF, descent: 0.2 * REF, emAscent: 0.88 * REF, emDescent: 0.12 * REF }
    const c = getMeasureCtx()
    if (c) {
      setMeasureFont(c, f.ref)
      const tm = c.measureText('|ÉqÅM国')
      const ok = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
      m = {
        ascent: ok(tm.actualBoundingBoxAscent) ? tm.actualBoundingBoxAscent : 0.8 * REF,
        descent: ok(tm.actualBoundingBoxDescent) ? tm.actualBoundingBoxDescent : 0.2 * REF,
        emAscent: ok(tm.fontBoundingBoxAscent) ? tm.fontBoundingBoxAscent : 0.88 * REF,
        emDescent: ok(tm.fontBoundingBoxDescent) ? tm.fontBoundingBoxDescent : 0.12 * REF
      }
    }
    if (metricsMemo.size > 256) metricsMemo.clear()
    metricsMemo.set(f.ref, m)
  }
  const k = f.px / REF
  return { ascent: m.ascent * k, descent: m.descent * k, emAscent: m.emAscent * k, emDescent: m.emDescent * k }
}

// ════════════════════════════════════════════════════════════════════
// 1.2 字素 / 词
// ════════════════════════════════════════════════════════════════════

interface SegLike {
  segment(s: string): Iterable<{ segment: string; index: number }>
}
type SegCtor = new (lang?: string, o?: { granularity: string }) => SegLike
const segCtor = (): SegCtor | null => (Intl as unknown as { Segmenter?: SegCtor }).Segmenter ?? null
let gSeg: SegLike | null | undefined
const wSegs = new Map<string, SegLike | null>()

/** 字素切分（emoji、组合附加符号不会被拆开）；有 Intl.Segmenter 用它，否则按码点 + 附加符号合并 */
export function graphemes(text: string): string[] {
  if (!text) return []
  if (gSeg === undefined) {
    const C = segCtor()
    gSeg = C ? new C('zh-CN', { granularity: 'grapheme' }) : null
  }
  const out: string[] = []
  if (gSeg) {
    for (const p of gSeg.segment(text)) out.push(p.segment)
    return out
  }
  let joinNext = false
  for (const cp of Array.from(text)) {
    const c = cp.codePointAt(0) ?? 0
    const attach =
      out.length > 0 &&
      (joinNext || /\p{M}/u.test(cp) || (c >= 0xfe00 && c <= 0xfe0f) || c === 0x200d || (c >= 0x1f3fb && c <= 0x1f3ff) || (c >= 0xe0020 && c <= 0xe007f))
    if (attach) out[out.length - 1] += cp
    else out.push(cp)
    joinNext = c === 0x200d
  }
  return out
}

/** 词起点（UTF-16 偏移集合）：Intl.Segmenter 词粒度（中文走 ICU 词典）；没有时每个汉字一个词、拉丁按空格 */
function wordStartOffsets(text: string, lang: string): Set<number> {
  const out = new Set<number>()
  let seg = wSegs.get(lang)
  if (seg === undefined) {
    const C = segCtor()
    try {
      seg = C ? new C(lang, { granularity: 'word' }) : null
    } catch {
      seg = C ? new C('zh-CN', { granularity: 'word' }) : null
    }
    wSegs.set(lang, seg)
  }
  if (seg) {
    for (const p of seg.segment(text)) out.add(p.index)
    return out
  }
  let off = 0
  for (const g of graphemes(text)) {
    out.add(off)
    off += g.length
  }
  return out
}

// ════════════════════════════════════════════════════════════════════
// 1.5 断行类别 + 禁则
// ════════════════════════════════════════════════════════════════════

export type BreakClass = 'ID' | 'OP' | 'CL' | 'EX' | 'NS' | 'IS' | 'IN' | 'B2' | 'PR' | 'PO' | 'AL' | 'NU' | 'SP' | 'GL' | 'ZW' | 'BK'

const setOf = (s: string): Set<string> => new Set(Array.from(s))
const OP_SET = setOf('（「『【《〈〔〖〘〚｛“‘([{')
const CL_SET = setOf('、。，．）」』】》〉〕〗〙〛｝”’)]}')
const EX_SET = setOf('！？!?')
const NS_SET = setOf('：；々〻ゝゞ・ー～〜·ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ')
const IS_SET = setOf(',.:;')
const IN_SET = setOf('…‥')
const B2_SET = setOf('—')
const PR_SET = setOf('$¥￥€£+#＃')
const PO_SET = setOf('%％‰℃°′″')
/** 右侧半字空白（句读、闭括号，zh-CN 字形靠左） */
const RIGHT_BLANK = setOf('，。、．：；？！」』）》〉】〕〗〙｝”’')
/** 左侧半字空白（开括号，字形靠右） */
const LEFT_BLANK = setOf('「『（《〈【〔〖〘｛“‘')
const NO_BREAK_AFTER = setOf('·・')
const SENT_END = setOf('。！？…!?.')
const CLAUSE_END = setOf('，、；：,;:')
/** 字幕模式：行尾删除的标点 / 行内变空隙的标点 */
const SUB_DROP = setOf('，。、；：')
const SUB_GAP = setOf('，、。')
const RE_WIDE = /^(?:[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3001-\u303f\uff01-\uff60\uffe0-\uffe6\u3200-\u33ff]|\p{Extended_Pictographic})/u
const RE_HAN = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u

const classMemo = new Map<string, BreakClass>()
/** 字素 → 断行类别（UAX#14 按中文需要压缩后的子集） */
export function breakClassOf(g: string): BreakClass {
  const hit = classMemo.get(g)
  if (hit) return hit
  let c: BreakClass
  if (g === '\n' || g === '\r\n' || g === '\r') c = 'BK'
  else if (g === ' ' || g === '\t' || g === '\u3000') c = 'SP'
  else if (g === '\u00a0' || g === '\u2060' || g === '\u202f' || g === '\ufeff') c = 'GL'
  else if (g === '\u200b') c = 'ZW'
  else if (OP_SET.has(g)) c = 'OP'
  else if (CL_SET.has(g)) c = 'CL'
  else if (EX_SET.has(g)) c = 'EX'
  else if (NS_SET.has(g)) c = 'NS'
  else if (IS_SET.has(g)) c = 'IS'
  else if (IN_SET.has(g)) c = 'IN'
  else if (B2_SET.has(g)) c = 'B2'
  else if (PR_SET.has(g)) c = 'PR'
  else if (PO_SET.has(g)) c = 'PO'
  else if (/^[0-9]/.test(g)) c = 'NU'
  else if (RE_WIDE.test(g)) c = 'ID'
  else c = 'AL'
  if (classMemo.size > 4096) classMemo.clear()
  classMemo.set(g, c)
  return c
}

const isLatinCls = (c: BreakClass): boolean => c === 'AL' || c === 'NU'

interface Item {
  g: string
  cls: BreakClass
  /** 汉字 / 假名 / 谚文（中西文间隙、字幕计数用） */
  han: boolean
  /** 全宽（汉字、全角标点、emoji）：两个全宽字之间不测字对字距 */
  wide: boolean
  /** 全宽标点（自然宽度 ≥ 0.8em），参与标点挤压 */
  fw: boolean
  off: number
  adv: number
  ox: number
  after: number
  shrink: number
  lshrink: boolean
  lcomp: boolean
  rcomp: boolean
  span: number
  word: number
  wordStart: boolean
  subDrop: boolean
  subGap: boolean
}

/** 断点规则：返回罚分；NaN = 禁止在 a|c 之间断行 */
function breakRule(a: Item, c: Item, prev: Item | undefined): number {
  const A = a.cls
  const C = c.cls
  if (C === 'CL' || C === 'EX' || C === 'NS' || C === 'IS' || C === 'IN') return NaN // 行首禁则
  if (C === 'SP' || C === 'GL' || C === 'ZW') return NaN
  if (A === 'OP' || A === 'GL') return NaN // 行尾禁则
  if (A === 'PR' && (C === 'NU' || C === 'OP' || C === 'AL')) return NaN
  if (isLatinCls(A) && C === 'PO') return NaN
  if (A === 'NU' && (c.g === '万' || c.g === '亿')) return NaN
  if (A === 'B2' && C === 'B2') return NaN
  if (NO_BREAK_AFTER.has(a.g)) return NaN
  if (isLatinCls(A) && isLatinCls(C)) return NaN // 拉丁词 / 数字内部
  if (A === 'IS' && isLatinCls(C) && prev && isLatinCls(prev.cls)) return NaN // 3.14 / v2.0 / 12:30
  let pen = 0
  const last = A === 'SP' && prev ? prev.g : a.g
  if (SENT_END.has(last)) pen -= 30
  else if (CLAUSE_END.has(last) || (a.subGap && A !== 'SP')) pen -= 20
  if (A === 'ID' && C === 'ID' && a.han && c.han && !c.wordStart) pen += 60 // 词内
  if ((a.han && isLatinCls(C)) || (isLatinCls(A) && c.han)) pen -= 3
  return pen
}

// ════════════════════════════════════════════════════════════════════
// 1.10 关键词标记：**重点** ==荧光笔== __下划线__（\* \= \_ 转义）
// ════════════════════════════════════════════════════════════════════

export type SpanKind = 'accent' | 'marker' | 'underline'
export interface TextSpan {
  /** plain 中的 UTF-16 偏移 [start, end) */
  start: number
  end: number
  kind: SpanKind
}
const MARKS: Record<string, SpanKind> = { '**': 'accent', '==': 'marker', __: 'underline' }

export function parseSpans(text: string): { plain: string; spans: TextSpan[] } {
  let plain = ''
  const spans: TextSpan[] = []
  const open: Partial<Record<SpanKind, number>> = {}
  let i = 0
  while (i < text.length) {
    const c = text[i]
    if (c === '\\' && i + 1 < text.length && '*=_\\'.includes(text[i + 1])) {
      plain += text[i + 1]
      i += 2
      continue
    }
    const two = text.slice(i, i + 2)
    const kind = MARKS[two]
    if (kind) {
      const s = open[kind]
      if (s !== undefined) {
        if (plain.length > s) spans.push({ start: s, end: plain.length, kind })
        delete open[kind]
      } else if (text.indexOf(two, i + 2) > i + 2) open[kind] = plain.length
      else plain += two
      i += 2
      continue
    }
    plain += c
    i += 1
  }
  spans.sort((a, b) => a.start - b.start || b.end - a.end)
  return { plain, spans }
}

// ════════════════════════════════════════════════════════════════════
// 1.4–1.6 排版：字宽模型 + 禁则 + 平衡断行（DP）/ 贪心 / 不换行
// ════════════════════════════════════════════════════════════════════

export interface TextStyle {
  /** 字号 px */
  size: number
  family?: string
  weight?: number | string
  italic?: boolean
  /** 字距，em（字号倍数；展示文字 −0.02，中文不低于 −0.02）。行尾最后一个字后面不加，居中不偏 */
  letterSpacing?: number
  /** 行高 = 字号 × lineHeight，默认 1.25 */
  lineHeight?: number
  /** justify = 除末行外两端对齐；distribute = 每行都撑满（标题） */
  align?: 'left' | 'center' | 'right' | 'justify' | 'distribute'
  /** 最大行宽 px（不给 = 不自动换行，只认 \n） */
  maxWidth?: number
  /** 给了 maxWidth 时默认 balanced */
  wrap?: 'none' | 'greedy' | 'balanced'
  /** 超过行数先缩字号（×0.94，最多 6 次、不小于 0.6×），再不行按 ellipsis 截断 */
  maxLines?: number
  ellipsis?: boolean
  /** maxLines 超出时是否允许自动缩字号（默认 true） */
  shrinkToFit?: boolean
  /** keep = 保留标点；subtitle = 字幕：行尾 ，。、；： 删除，行内 ，、。 变 0.5em 空隙 */
  punct?: 'keep' | 'subtitle'
  /** 末行最少字数（拉丁词算 2），默认 3 */
  minLastLine?: number
  /** 中西文间隙 em，默认 0.25（可压到一半） */
  cjkLatinGap?: number
  /** 是否解析 **x** ==x== __x__ 标记，默认 true */
  markup?: boolean
  lang?: string
}

export interface Glyph {
  /** 显示的字素（字幕模式被删的标点显示为空格） */
  ch: string
  /** 在 glyphs 数组里的下标 */
  i: number
  line: number
  word: number
  /** 字格左缘 x（px，块中心为原点） */
  x: number
  /** 基线 y */
  y: number
  /** 字格宽（前进量，已含标点挤压） */
  w: number
  isSpace: boolean
  span?: SpanKind
  /** 第几个标记（parseSpans 的 spans 下标） */
  spanId?: number
  /** 非空白字序号（空白 = −1） */
  ord: number
  /** 行内序号 */
  col: number
  /** 绘制偏移：fillText 在 x + ox（开括号左侧空白被压掉时为 −0.5em） */
  ox: number
  /** 原字符 */
  src: string
  cls: BreakClass
  /** plain 中的 UTF-16 偏移 */
  off: number
}

export interface TextLine {
  /** 行左缘 */
  x: number
  /** 基线 */
  y: number
  w: number
  /** glyphs 下标 [start, end) */
  start: number
  end: number
}

export interface TextLayout {
  glyphs: Glyph[]
  lines: TextLine[]
  /** 内容宽（最长行）/ 块高（行数 × 行高） */
  width: number
  height: number
  /** 实际字号 px（maxLines 自动缩字号后可能小于 style.size） */
  size: number
  font: string
  /** em 框上 / 下沿（px），字格框 = [y − asc, y + desc] */
  asc: number
  desc: number
  lineHeight: number
  /** 去掉标记后的文字 */
  text: string
  spans: TextSpan[]
  /** 有行放不下（单个字 / 词比 maxWidth 还宽） */
  overflow: boolean
  truncated: boolean
  align: NonNullable<TextStyle['align']>
}

interface Para {
  items: Item[]
  em: number
}

interface LineOpts {
  maxW: number
  subtitle: boolean
  minLast: number
}

/** 一段（\n 之间）→ 字宽模型 */
function buildPara(text: string, base: number, font: string, em: number, st: TextStyle, spans: TextSpan[], lang: string): Para {
  const subtitle = st.punct === 'subtitle'
  const ls = (st.letterSpacing ?? 0) * em
  const gap = (st.cjkLatinGap ?? 0.25) * em
  const starts = wordStartOffsets(text, lang)
  const items: Item[] = []
  let off = 0
  let word = -1
  let prevCls: BreakClass | null = null
  for (const g of graphemes(text)) {
    const cls = breakClassOf(g)
    const here = off
    off += g.length
    if (cls === 'BK') continue
    // 空格折叠：连续空格只留一个，段首空格去掉
    if (cls === 'SP' && (prevCls === null || prevCls === 'SP')) continue
    const nat = measureAdvance(font, g)
    const fw = (cls === 'OP' || cls === 'CL' || cls === 'EX' || cls === 'NS' || cls === 'IN' || cls === 'B2') && nat >= 0.8 * em
    const han = RE_HAN.test(g)
    const wide = cls === 'ID' || fw
    // 词起点：拉丁串连在一起；后置标点贴前一个词；开括号后面的字不另起词
    const attach = cls === 'CL' || cls === 'EX' || cls === 'NS' || cls === 'IS' || cls === 'IN' || cls === 'PO'
    let wordStart = cls !== 'SP' && !attach && (starts.has(here) || prevCls === 'SP' || prevCls === null)
    if (prevCls && isLatinCls(prevCls) && isLatinCls(cls)) wordStart = false
    if (prevCls === 'OP' || prevCls === 'PR') wordStart = false
    if (word < 0 && cls !== 'SP') wordStart = true
    if (wordStart) word += 1
    let span = -1
    const abs = base + here
    for (let s = 0; s < spans.length; s += 1) if (abs >= spans[s].start && abs < spans[s].end) span = s
    const subGap = subtitle && SUB_GAP.has(g)
    items.push({
      g, cls, han, wide, fw, off: abs, adv: subGap ? 0.5 * em : nat, ox: 0, after: 0,
      shrink: cls === 'SP' ? 0.33 * nat : 0, lshrink: false, lcomp: false, rcomp: false,
      span, word: Math.max(0, word), wordStart, subDrop: subtitle && SUB_DROP.has(g), subGap
    })
    prevCls = cls
  }
  while (items.length && items[items.length - 1].cls === 'SP') items.pop()
  const n = items.length
  for (let k = 0; k < n; k += 1) {
    const a = items[k]
    const b = k + 1 < n ? items[k + 1] : null
    // 中西文间隙（手打的空格被间隙替换）
    if (a.cls === 'SP' && k > 0 && b) {
      const p = items[k - 1]
      if ((p.han && isLatinCls(b.cls)) || (isLatinCls(p.cls) && b.han)) {
        a.adv = gap
        a.shrink = gap / 2
      }
    }
    if (b && ((a.han && isLatinCls(b.cls)) || (isLatinCls(a.cls) && b.han))) {
      a.after += gap
      a.shrink += gap / 2
    }
    // 标点挤压：相邻标点共用的半字空白压掉
    if (b && a.fw && !a.subGap && !b.subGap && RIGHT_BLANK.has(a.g) && b.fw) {
      a.adv -= 0.5 * em
      a.rcomp = true
    } else if (b && a.fw && !a.subGap && !b.subGap && b.fw && LEFT_BLANK.has(b.g)) {
      b.adv -= 0.5 * em
      b.ox = -0.5 * em
      b.lcomp = true
    }
    // 可压缩量：句读右侧 / 开括号左侧半字
    if (a.fw && !a.subGap && RIGHT_BLANK.has(a.g) && !a.rcomp) a.shrink += 0.5 * em
    if (a.fw && !a.subGap && LEFT_BLANK.has(a.g) && !a.lcomp) {
      a.shrink += 0.5 * em
      a.lshrink = true
    }
    // 字对字距 + 字距
    if (b) {
      let kern = 0
      if (!(a.wide && b.wide) && !a.subGap && !b.subGap && a.cls !== 'SP' && b.cls !== 'SP') {
        kern = measureAdvance(font, a.g + b.g) - measureAdvance(font, a.g) - measureAdvance(font, b.g)
        if (Math.abs(kern) < 0.002 * em) kern = 0
      }
      a.after += kern + ls
    }
  }
  return { items, em }
}

function startAdj(it: Item, em: number): number {
  return it.fw && LEFT_BLANK.has(it.g) && !it.lcomp && !it.subGap ? -0.5 * em : 0
}
function endAdj(it: Item, em: number, subtitle: boolean): number {
  if (it.cls === 'SP') return -it.adv
  if (subtitle && it.subDrop) return -it.adv
  if (it.fw && RIGHT_BLANK.has(it.g) && !it.rcomp) return -0.5 * em
  return 0
}

interface Prefix {
  PA: Float64Array
  PF: Float64Array
  PS: Float64Array
  PJ: Int32Array
  PR: Float64Array
}

function prefixOf(items: Item[]): Prefix {
  const n = items.length
  const PA = new Float64Array(n + 1)
  const PF = new Float64Array(n + 1)
  const PS = new Float64Array(n + 1)
  const PJ = new Int32Array(n + 1)
  const PR = new Float64Array(n + 1)
  for (let k = 0; k < n; k += 1) {
    const it = items[k]
    const nx = items[k + 1]
    PA[k + 1] = PA[k] + it.adv
    PF[k + 1] = PF[k] + it.after
    PS[k + 1] = PS[k] + it.shrink
    // 可两端对齐的间隙：拉丁词内部不算
    const just = !(nx && isLatinCls(it.cls) && isLatinCls(nx.cls))
    PJ[k + 1] = PJ[k] + (just ? 1 : 0)
    const runt = it.cls === 'SP' ? 0 : it.wide ? 1 : isLatinCls(it.cls) && it.wordStart ? 2 : 0
    PR[k + 1] = PR[k] + runt
  }
  return { PA, PF, PS, PJ, PR }
}

function lineWidth(P: Para, X: Prefix, i: number, j: number, subtitle: boolean): number {
  if (j <= i) return 0
  const it = P.items
  return X.PA[j] - X.PA[i] + X.PF[j - 1] - X.PF[i] + startAdj(it[i], P.em) + endAdj(it[j - 1], P.em, subtitle)
}

/** 行成本（typst 式 badness + 罚分；末行半权重 + 孤字惩罚） */
function lineCost(P: Para, X: Prefix, i: number, j: number, pen: number, o: LineOpts): { c: number; over: boolean } {
  const n = P.items.length
  const w = lineWidth(P, X, i, j, o.subtitle)
  const delta = o.maxW - w
  let bad: number
  let over = false
  if (delta < -0.01) {
    const S = X.PS[j] - X.PS[i]
    const r = S > 0 ? delta / S : -Infinity
    if (r < -1) {
      bad = 1e6
      over = true
    } else bad = 100 * Math.abs(r) ** 3
  } else {
    const J = Math.max(1, X.PJ[Math.max(i, j - 1)] - X.PJ[i])
    const r = delta / (J * 0.5 * P.em)
    bad = 100 * r * r * r
  }
  const last = j === n
  if (last) {
    bad *= 0.5
    if (i > 0) bad += 100 * Math.max(0, o.minLast - (X.PR[j] - X.PR[i]))
  }
  const c = 1 + Math.max(0, bad + (last ? 0 : pen))
  return { c: c * c, over }
}

interface Breaks {
  ends: number[]
  over: boolean
}

/**
 * 断点候选。emergency：只在「本身就比 maxW 宽」的不可断簇（长拉丁词、长数字、标点簇）内部追加断点
 * （拉丁词内 +200，其它 +1000），其余禁则照旧 —— 一个超长词不会连累同段别的词被拆开。
 */
function candidates(P: Para, emergency: boolean, maxW = Infinity, subtitle = false): { pos: number[]; pen: number[] } {
  const it = P.items
  const n = it.length
  const legal: number[] = [0]
  const lpen: number[] = [0]
  for (let b = 1; b < n; b += 1) {
    const r = breakRule(it[b - 1], it[b], it[b - 2])
    if (!Number.isNaN(r)) {
      legal.push(b)
      lpen.push(r)
    }
  }
  legal.push(n)
  lpen.push(0)
  if (!emergency || !Number.isFinite(maxW)) return { pos: legal, pen: lpen }
  const X = prefixOf(it)
  const pos: number[] = []
  const pen: number[] = []
  for (let c = 0; c < legal.length; c += 1) {
    pos.push(legal[c])
    pen.push(lpen[c])
    const a = legal[c]
    const b = legal[c + 1]
    if (b === undefined || lineWidth(P, X, a, b, subtitle) <= maxW) continue
    for (let k = a + 1; k < b; k += 1) {
      if (it[k].cls === 'SP') continue
      pos.push(k)
      pen.push(isLatinCls(it[k - 1].cls) && isLatinCls(it[k].cls) ? 200 : 1000)
    }
  }
  return { pos, pen }
}

/** 平衡断行 DP。maxLines > 0 时按行数分层（只在单段时用），找不到 ≤ maxLines 的解返回 null */
function solveBalanced(P: Para, o: LineOpts, maxLines: number, emergency: boolean): Breaks | null {
  const n = P.items.length
  if (n === 0) return { ends: [0], over: false }
  const X = prefixOf(P.items)
  const { pos, pen } = candidates(P, emergency, o.maxW, o.subtitle)
  const m = pos.length
  const L = maxLines > 0 ? Math.min(maxLines, m - 1) : 0
  const layers = L > 0 ? L : 1
  // L = 0：一维 DP（best[j]、lines[j]）；L > 0：best[l][j]
  const best: Float64Array[] = []
  const back: Int32Array[] = []
  const nl: Int32Array[] = []
  const overA: Uint8Array[] = []
  for (let l = 0; l <= layers; l += 1) {
    best.push(new Float64Array(m).fill(Infinity))
    back.push(new Int32Array(m).fill(-1))
    nl.push(new Int32Array(m))
    overA.push(new Uint8Array(m))
  }
  best[0][0] = 0
  for (let jj = 1; jj < m; jj += 1) {
    const j = pos[jj]
    let seen = 0
    for (let ii = jj - 1; ii >= 0; ii -= 1) {
      const i = pos[ii]
      const lc = lineCost(P, X, i, j, pen[jj], o)
      seen += 1
      if (L === 0) {
        if (best[0][ii] < Infinity) {
          const v = best[0][ii] + lc.c
          const lines = nl[0][ii] + 1
          if (v < best[0][jj] - 1e-9 || (Math.abs(v - best[0][jj]) <= 1e-9 && lines < nl[0][jj])) {
            best[0][jj] = v
            back[0][jj] = ii
            nl[0][jj] = lines
            overA[0][jj] = overA[0][ii] || (lc.over ? 1 : 0)
          }
        }
      } else {
        for (let l = 1; l <= L; l += 1) {
          const prev = l === 1 ? (ii === 0 ? 0 : Infinity) : best[l - 1][ii]
          if (prev === Infinity) continue
          const v = prev + lc.c
          if (v < best[l][jj]) {
            best[l][jj] = v
            back[l][jj] = ii
            overA[l][jj] = (l === 1 ? 0 : overA[l - 1][ii]) || (lc.over ? 1 : 0)
          }
        }
      }
      if (lc.over && seen >= 1) break
    }
  }
  const ends: number[] = []
  if (L === 0) {
    let jj = m - 1
    while (jj > 0) {
      ends.push(pos[jj])
      jj = back[0][jj]
    }
    return { ends: ends.reverse(), over: overA[0][m - 1] === 1 }
  }
  let bl = -1
  for (let l = 1; l <= L; l += 1) if (best[l][m - 1] < Infinity && (bl < 0 || best[l][m - 1] < best[bl][m - 1] - 1e-9)) bl = l
  if (bl < 0 || overA[bl][m - 1]) return null
  let jj = m - 1
  for (let l = bl; l >= 1; l -= 1) {
    ends.push(pos[jj])
    jj = back[l][jj]
  }
  return { ends: ends.reverse(), over: false }
}

/** 贪心（首次适配），与 DP 用同一套断点 / 宽度 */
function solveGreedy(P: Para, o: LineOpts, emergency: boolean): Breaks {
  const n = P.items.length
  if (n === 0) return { ends: [0], over: false }
  const X = prefixOf(P.items)
  const { pos } = candidates(P, emergency, o.maxW, o.subtitle)
  const ends: number[] = []
  let over = false
  let i = 0
  let lastOk = -1
  for (let jj = 1; jj < pos.length; jj += 1) {
    const j = pos[jj]
    const w = lineWidth(P, X, i, j, o.subtitle)
    const fits = w - (X.PS[j] - X.PS[i]) <= o.maxW + 0.01
    if (fits) {
      lastOk = j
      continue
    }
    if (lastOk > i) {
      ends.push(lastOk)
      i = lastOk
      lastOk = -1
      jj -= 1
    } else {
      ends.push(j)
      over = true
      i = j
      lastOk = -1
    }
  }
  if (i < n) ends.push(n)
  return { ends, over }
}

function breakPara(P: Para, o: LineOpts, mode: 'none' | 'greedy' | 'balanced', maxLines: number): Breaks {
  const n = P.items.length
  if (mode === 'none' || !Number.isFinite(o.maxW) || n === 0) return { ends: [n], over: false }
  if (mode === 'greedy') {
    const g = solveGreedy(P, o, false)
    return g.over ? solveGreedy(P, o, true) : g
  }
  if (maxLines > 0) {
    const r = solveBalanced(P, o, maxLines, false) ?? solveBalanced(P, o, maxLines, true)
    if (r) return r
  }
  const r = solveBalanced(P, o, 0, false) as Breaks
  return r.over ? (solveBalanced(P, o, 0, true) as Breaks) : r
}

interface RawLine {
  para: Para
  i: number
  j: number
  lastOfPara: boolean
}

function resolvedAlign(st: TextStyle): NonNullable<TextStyle['align']> {
  return st.align ?? 'center'
}

/** 在给定字号下排一次（不做缩字号 / 省略号） */
function layoutAt(plain: string, spans: TextSpan[], st: TextStyle, size: number): { lines: RawLine[]; font: string; over: boolean } {
  const font = fontCss({ size, family: st.family, weight: st.weight, italic: st.italic })
  const lang = st.lang ?? 'zh-CN'
  const maxW = st.maxWidth && st.maxWidth > 0 ? st.maxWidth : Infinity
  const mode = st.wrap ?? (Number.isFinite(maxW) ? 'balanced' : 'none')
  const o: LineOpts = { maxW, subtitle: st.punct === 'subtitle', minLast: st.minLastLine ?? 3 }
  const paras = plain.split('\n')
  const lines: RawLine[] = []
  let base = 0
  let over = false
  const single = paras.length === 1
  for (const text of paras) {
    const P = buildPara(text, base, font, size, st, spans, lang)
    base += text.length + 1
    const br = breakPara(P, o, mode, single ? (st.maxLines ?? 0) : 0)
    over = over || br.over
    let i = 0
    br.ends.forEach((j, k) => {
      lines.push({ para: P, i, j, lastOfPara: k === br.ends.length - 1 })
      i = j
    })
  }
  return { lines, font, over }
}

/** 行 → 字形（对齐、压缩、两端对齐） */
function commitLines(raw: RawLine[], st: TextStyle, size: number, font: string, plain: string, spans: TextSpan[], over: boolean, truncated: boolean): TextLayout {
  const align = resolvedAlign(st)
  const subtitle = st.punct === 'subtitle'
  const maxW = st.maxWidth && st.maxWidth > 0 ? st.maxWidth : Infinity
  const fm = fontMetrics(font)
  const LH = (st.lineHeight ?? 1.25) * size
  const glyphs: Glyph[] = []
  const lines: TextLine[] = []
  let ord = 0
  let contentW = 0
  const placed: Array<{ start: number; end: number; w: number }> = []
  for (const L of raw) {
    const P = L.para
    const X = prefixOf(P.items)
    const w0 = lineWidth(P, X, L.i, L.j, subtitle)
    const S = X.PS[L.j] - X.PS[L.i]
    const ratio = w0 > maxW && S > 0 ? Math.max((maxW - w0) / S, -1) : 0
    const J = Math.max(0, X.PJ[Math.max(L.i, L.j - 1)] - X.PJ[L.i])
    const justify = Number.isFinite(maxW) && w0 < maxW && J > 0 && (align === 'distribute' || (align === 'justify' && !L.lastOfPara))
    const extra = justify ? (maxW - w0) / J : 0
    const start = glyphs.length
    let x = 0
    for (let k = L.i; k < L.j; k += 1) {
      const it = P.items[k]
      let adv = it.adv
      let ox = it.ox
      if (k === L.i) {
        const sa = startAdj(it, P.em)
        adv += sa
        ox += sa
      }
      const isEnd = k === L.j - 1
      if (isEnd) adv += endAdj(it, P.em, subtitle)
      if (ratio < 0) {
        adv += ratio * it.shrink
        if (it.lshrink) ox += ratio * it.shrink
      }
      const hidden = it.cls === 'SP' || it.subGap || (isEnd && subtitle && it.subDrop)
      glyphs.push({
        ch: hidden ? ' ' : it.g, i: glyphs.length, line: placed.length, word: it.word,
        x, y: 0, w: Math.max(0, adv), isSpace: hidden, ord: hidden ? -1 : ord, col: k - L.i, ox, src: it.g,
        cls: it.cls, off: it.off,
        ...(it.span >= 0 ? { span: spans[it.span].kind, spanId: it.span } : {})
      })
      if (!hidden) ord += 1
      x += Math.max(0, adv)
      if (!isEnd) {
        x += it.after
        const nx = P.items[k + 1]
        if (justify && !(isLatinCls(it.cls) && nx && isLatinCls(nx.cls))) x += extra
      }
    }
    placed.push({ start, end: glyphs.length, w: x })
    contentW = Math.max(contentW, x)
  }
  const n = placed.length
  const height = n * LH
  const top = -height / 2
  const blockW = align !== 'center' && Number.isFinite(maxW) && (st.wrap ?? 'balanced') !== 'none' ? Math.max(maxW, contentW) : contentW
  placed.forEach((p, li) => {
    const lx = align === 'center' ? -p.w / 2 : align === 'right' ? blockW / 2 - p.w : -blockW / 2
    const y = top + li * LH + fm.emAscent + (LH - (fm.emAscent + fm.emDescent)) / 2
    for (let g = p.start; g < p.end; g += 1) {
      glyphs[g].x += lx
      glyphs[g].y = y
      glyphs[g].line = li
    }
    lines.push({ x: lx, y, w: p.w, start: p.start, end: p.end })
  })
  return {
    glyphs, lines, width: contentW, height, size, font, asc: fm.emAscent, desc: fm.emDescent, lineHeight: LH, text: plain,
    spans, overflow: over, truncated, align
  }
}

const layoutCache = new Map<string, TextLayout>()

/**
 * 排版（中文优先）：禁则断点 + 平衡断行 / 贪心 / 不换行；坐标以块中心为原点。
 * 结果按 (text, style) 缓存 —— 每帧调用是查表。
 */
export function layoutText(text: string, style: TextStyle): TextLayout {
  const key = `${text}\u0002${JSON.stringify(style)}`
  const hit = layoutCache.get(key)
  if (hit) return hit
  const { plain, spans } = style.markup === false ? { plain: text, spans: [] as TextSpan[] } : parseSpans(text)
  const size0 = Math.max(1, Number.isFinite(style.size) ? style.size : 16)
  const maxLines = style.maxLines && style.maxLines > 0 ? Math.floor(style.maxLines) : 0
  let size = size0
  let r = layoutAt(plain, spans, style, size)
  if (maxLines && style.shrinkToFit !== false) {
    for (let it = 0; it < 6 && (r.lines.length > maxLines || r.over) && size * 0.94 >= size0 * 0.6 - 1e-6; it += 1) {
      size *= 0.94
      r = layoutAt(plain, spans, style, size)
    }
  }
  let lines = r.lines
  let truncated = false
  if (maxLines && lines.length > maxLines && style.ellipsis) {
    lines = truncateLines(lines.slice(0, maxLines), style, size, r.font, plain, spans)
    truncated = true
  }
  const out = commitLines(lines, style, size, r.font, plain, spans, r.over, truncated)
  if (layoutCache.size >= 300) layoutCache.delete(layoutCache.keys().next().value as string)
  layoutCache.set(key, out)
  return out
}

/** 省略号：最后一行追加「…」，弹出字素直到放得下（konva _tryToAddEllipsisToLastLine） */
function truncateLines(lines: RawLine[], st: TextStyle, size: number, font: string, _plain: string, _spans: TextSpan[]): RawLine[] {
  const last = lines[lines.length - 1]
  const P = last.para
  const maxW = st.maxWidth && st.maxWidth > 0 ? st.maxWidth : Infinity
  const ell = measureAdvance(font, '…')
  const X = prefixOf(P.items)
  let j = last.j
  while (j > last.i && lineWidth(P, X, last.i, j, st.punct === 'subtitle') + ell > maxW) j -= 1
  while (j > last.i && (P.items[j - 1].cls === 'SP' || P.items[j - 1].subGap)) j -= 1
  const items = P.items.slice(0, j)
  const tail = P.items[j - 1]
  items.push({
    g: '…', cls: 'IN', han: false, wide: true, fw: false, off: tail ? tail.off + tail.g.length : 0, adv: ell, ox: 0, after: 0,
    shrink: 0, lshrink: false, lcomp: false, rcomp: false, span: -1, word: tail ? tail.word : 0, wordStart: false,
    subDrop: false, subGap: false
  })
  if (tail) tail.after = (st.letterSpacing ?? 0) * size
  const P2: Para = { items, em: P.em }
  return [...lines.slice(0, -1), { para: P2, i: last.i, j: items.length, lastOfPara: true }]
}

// ════════════════════════════════════════════════════════════════════
// 1.7 自动字号
// ════════════════════════════════════════════════════════════════════

/**
 * 在 box（px）里能放下的最大字号（px）。单行：闭式解（宽度与字号成正比）；多行：二分（≤ 14 次，0.5% 精度），
 * 每次试排用平衡断行，要求行数 ≤ maxLines、最宽行 ≤ box.w、块高 ≤ box.h。box 越大结果单调不减。
 */
export function fitText(text: string, style: TextStyle, box: { w: number; h: number }, o: { min?: number; max?: number } = {}): number {
  const lh = style.lineHeight ?? 1.25
  const minS = Math.max(1, o.min ?? 6)
  const maxS = Math.max(minS, o.max ?? Math.max(minS, box.h / lh))
  const multi = (style.maxLines ?? 1) > 1 || (style.wrap !== undefined && style.wrap !== 'none')
  if (!(box.w > 0 && box.h > 0)) return minS
  if (!multi) {
    const probe = layoutText(text, { ...style, size: 100, maxWidth: undefined, wrap: 'none', maxLines: undefined })
    const nl = Math.max(1, probe.lines.length)
    const byW = probe.width > 0 ? (100 * box.w) / probe.width : maxS
    return clampN(Math.min(byW, box.h / (nl * lh)), minS, maxS)
  }
  const ok = (s: number): boolean => {
    const L = layoutText(text, { ...style, size: s, maxWidth: box.w, shrinkToFit: false, ellipsis: false })
    if (L.overflow) return false
    if (style.maxLines && L.lines.length > style.maxLines) return false
    return L.width <= box.w + 0.5 && L.height <= box.h + 0.5
  }
  if (!ok(minS)) return minS
  if (ok(maxS)) return maxS
  let lo = minS
  let hi = maxS
  for (let k = 0; k < 14 && hi - lo > lo * 0.005; k += 1) {
    const mid = (lo + hi) / 2
    if (ok(mid)) lo = mid
    else hi = mid
  }
  return lo
}

// ════════════════════════════════════════════════════════════════════
// 2.1–2.2 字形姿态 + 组合规则
// ════════════════════════════════════════════════════════════════════

/**
 * 一个字的姿态（相对它排版位置的增量）。px + 弧度。
 * 组合规则（JIZURA combineChar）：dx dy rotate skewX blur track rotX rotY rgb 相加；scale opacity brightness 相乘；
 * clip 取交（min）；hide 短路；ch / color 后者覆盖（顺序 enter → hold → exit → emphasis）。
 */
export interface GlyphPose {
  dx: number
  dy: number
  scaleX: number
  scaleY: number
  /** 弧度 */
  rotate: number
  /** 弧度 */
  skewX: number
  opacity: number
  /** px */
  blur: number
  color?: string
  /** 替换显示的字（scramble），画在原字格中心，不重排 */
  ch?: string
  /** 0..1 从左到右的揭示比例（在字的静态字格里裁剪） */
  clip?: number
  /** 绕水平 / 竖直轴翻转（弧度，Canvas 2D 用 cos 压扁模拟，背面镜像） */
  rotX?: number
  rotY?: number
  /** 字距增量 px：累加到同一行后面所有字（居中行两边对称展开） */
  track?: number
  /** 亮度倍数（>1 向白混、<1 向黑混，不用 ctx.filter） */
  brightness?: number
  /** 0..1 向 paint.accent 混色 */
  accent?: number
  /** 裁剪到字自己的静态字格（遮罩上升 / 下沉） */
  mask?: boolean
  hide?: boolean
  /** RGB 分离重影偏移 px（故障风） */
  rgb?: number
  /** 拖影：n 个副本，第 m 个偏移 (dx,dy)·m/n、不透明度 alpha·(1 − m/(n+1)) */
  trail?: { n: number; dx: number; dy: number; alpha: number }
  /** 标记装饰（荧光笔 / 下划线 / 圈 / 框 …）的绘制进度 0..1；undefined = 画满 */
  deco?: number
  decoKind?: string
  /** 光标（在此字之后）不透明度 */
  caret?: number
}
type PoseDelta = Partial<GlyphPose>

export function identityPose(): GlyphPose {
  return { dx: 0, dy: 0, scaleX: 1, scaleY: 1, rotate: 0, skewX: 0, opacity: 1, blur: 0 }
}

/** 把增量 d 合进 into（原地） */
export function combinePose(into: GlyphPose, d: PoseDelta): GlyphPose {
  if (d.dx) into.dx += d.dx
  if (d.dy) into.dy += d.dy
  if (d.scaleX !== undefined) into.scaleX *= d.scaleX
  if (d.scaleY !== undefined) into.scaleY *= d.scaleY
  if (d.rotate) into.rotate += d.rotate
  if (d.skewX) into.skewX += d.skewX
  if (d.opacity !== undefined) into.opacity *= d.opacity
  if (d.blur) into.blur += d.blur
  if (d.rotX) into.rotX = (into.rotX ?? 0) + d.rotX
  if (d.rotY) into.rotY = (into.rotY ?? 0) + d.rotY
  if (d.track) into.track = (into.track ?? 0) + d.track
  if (d.rgb) into.rgb = (into.rgb ?? 0) + d.rgb
  if (d.brightness !== undefined) into.brightness = (into.brightness ?? 1) * d.brightness
  if (d.accent !== undefined) into.accent = Math.max(into.accent ?? 0, d.accent)
  if (d.clip !== undefined) into.clip = Math.min(into.clip ?? 1, d.clip)
  if (d.mask) into.mask = true
  if (d.hide) into.hide = true
  if (d.ch !== undefined) into.ch = d.ch
  if (d.color !== undefined) into.color = d.color
  if (d.trail) into.trail = d.trail
  if (d.deco !== undefined) into.deco = d.deco
  if (d.decoKind !== undefined) into.decoKind = d.decoKind
  if (d.caret !== undefined) into.caret = d.caret
  return into
}

// ════════════════════════════════════════════════════════════════════
// 2.1 动画单位：字 / 词 / 行 / 整体
// ════════════════════════════════════════════════════════════════════

export type UnitKind = 'char' | 'charAll' | 'word' | 'line' | 'all'
export interface TextUnit {
  k: number
  /** glyphs 下标 */
  glyphs: number[]
  /** 单位框（px，块中心坐标）；字框 = [x, x+w] × [y − asc, y + desc] */
  box: { x: number; y: number; w: number; h: number }
  /** 锚点（缩放 / 旋转中心），默认框内 (0.5, 0.55)：中文字的视觉中心 */
  ax: number
  ay: number
  word: number
  line: number
}
const unitCache = new WeakMap<TextLayout, Map<string, TextUnit[]>>()

export function textUnits(L: TextLayout, kind: UnitKind = 'char', anchor: readonly [number, number] = [0.5, 0.55]): TextUnit[] {
  let m = unitCache.get(L)
  if (!m) {
    m = new Map()
    unitCache.set(L, m)
  }
  const key = `${kind}|${anchor[0]}|${anchor[1]}`
  const hit = m.get(key)
  if (hit) return hit
  const groups: number[][] = []
  const keyOf = (g: Glyph): string =>
    kind === 'all' ? 'a' : kind === 'line' ? `l${g.line}` : kind === 'word' ? `w${g.word}|${g.line}` : `c${g.i}`
  const idx = new Map<string, number>()
  for (const g of L.glyphs) {
    if (g.isSpace && kind !== 'charAll') continue
    const k = keyOf(g)
    let gi = idx.get(k)
    if (gi === undefined) {
      gi = groups.length
      idx.set(k, gi)
      groups.push([])
    }
    groups[gi].push(g.i)
  }
  const out = groups.map((list, k): TextUnit => {
    let x0 = Infinity
    let x1 = -Infinity
    let y0 = Infinity
    let y1 = -Infinity
    for (const gi of list) {
      const g = L.glyphs[gi]
      x0 = Math.min(x0, g.x)
      x1 = Math.max(x1, g.x + g.w)
      y0 = Math.min(y0, g.y - L.asc)
      y1 = Math.max(y1, g.y + L.desc)
    }
    const box = { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) }
    const g0 = L.glyphs[list[0]]
    return { k, glyphs: list, box, ax: box.x + anchor[0] * box.w, ay: box.y + anchor[1] * box.h, word: g0.word, line: g0.line }
  })
  m.set(key, out)
  return out
}

// ════════════════════════════════════════════════════════════════════
// 2.4 错开顺序
// ════════════════════════════════════════════════════════════════════

export type TextOrder = 'lr' | 'rl' | 'center' | 'edges' | 'random' | 'evenodd' | 'word' | 'line' | 'ttb' | 'btt' | 'diagonal' | 'spiral'
export const TEXT_ORDERS: Record<TextOrder, { label: string; doc: string }> = {
  lr: { label: '从左到右', doc: 'Left to right (default; aliases normal/first).' },
  rl: { label: '从右到左', doc: 'Right to left (aliases reverse/last).' },
  center: { label: '从中间向两边', doc: 'Centre out; symmetric pairs start together.' },
  edges: { label: '从两边向中间', doc: 'Outside in.' },
  random: { label: '随机', doc: 'Seeded random order.' },
  evenodd: { label: '奇偶交替', doc: 'Even units first, then odd ones.' },
  word: { label: '按词', doc: 'All glyphs of a word start together.' },
  line: { label: '按行', doc: 'All glyphs of a line start together.' },
  ttb: { label: '从上到下', doc: 'Top to bottom across lines.' },
  btt: { label: '从下到上', doc: 'Bottom to top.' },
  diagonal: { label: '对角线', doc: 'Top-left to bottom-right sweep.' },
  spiral: { label: '螺旋', doc: 'Around the centre.' }
}
const ORDER_ALIAS: Record<string, TextOrder> = { normal: 'lr', first: 'lr', start: 'lr', reverse: 'rl', last: 'rl', end: 'rl' }

/** 每个单位的原始秩 ρ ≥ 0（lr: k；center: |k − (N−1)/2| …）；randomness 0..1 掺入种子噪声 */
export function rankUnits(
  U: readonly TextUnit[],
  order: string | number = 'lr',
  o: { seed?: number; randomness?: number; ties?: 'together' | 'sequential' } = {}
): number[] {
  const N = U.length
  const rho = new Array<number>(N).fill(0)
  if (N <= 1) return rho
  const c = (N - 1) / 2
  const name = typeof order === 'number' ? order : (ORDER_ALIAS[order] ?? order)
  let bx0 = Infinity
  let bx1 = -Infinity
  let by0 = Infinity
  let by1 = -Infinity
  for (const u of U) {
    bx0 = Math.min(bx0, u.ax)
    bx1 = Math.max(bx1, u.ax)
    by0 = Math.min(by0, u.ay)
    by1 = Math.max(by1, u.ay)
  }
  const nx = (u: TextUnit): number => (bx1 > bx0 ? (u.ax - bx0) / (bx1 - bx0) : 0.5)
  const ny = (u: TextUnit): number => (by1 > by0 ? (u.ay - by0) / (by1 - by0) : 0.5)
  const seed = o.seed ?? 0
  if (typeof name === 'number') {
    for (let k = 0; k < N; k += 1) rho[k] = Math.abs(k - clampN(Math.round(name), 0, N - 1))
  } else if (name === 'random') {
    const perm = shuffle(N, seed)
    for (let r = 0; r < N; r += 1) rho[perm[r]] = r
  } else {
    const w0 = U[0].word
    for (let k = 0; k < N; k += 1) {
      const u = U[k]
      switch (name) {
        case 'rl':
          rho[k] = N - 1 - k
          break
        case 'center':
          rho[k] = Math.abs(k - c)
          break
        case 'edges':
          rho[k] = c - Math.abs(k - c)
          break
        case 'evenodd':
          rho[k] = k % 2 === 0 ? k / 2 : Math.ceil(N / 2) + (k - 1) / 2
          break
        case 'word':
          rho[k] = u.word - w0
          break
        case 'line':
          rho[k] = u.line - U[0].line
          break
        case 'ttb':
          rho[k] = ny(u) * (N - 1)
          break
        case 'btt':
          rho[k] = (1 - ny(u)) * (N - 1)
          break
        case 'diagonal':
          rho[k] = ((nx(u) + ny(u)) / 2) * (N - 1)
          break
        case 'spiral': {
          const dx = nx(u) - 0.5
          const dy = ny(u) - 0.5
          rho[k] = (((Math.atan2(dy, dx) + Math.PI) / TAU + Math.hypot(dx, dy)) % 1) * (N - 1)
          break
        }
        default:
          rho[k] = k
      }
    }
    if (name === 'center' && o.ties === 'sequential') {
      const idx = rho.map((_, k) => k).sort((a, b) => rho[a] - rho[b] || a - b)
      idx.forEach((k, r) => {
        rho[k] = r
      })
    }
  }
  const r = clamp01(o.randomness ?? 0)
  if (r > 0) {
    const mx = Math.max(1e-9, ...rho)
    for (let k = 0; k < N; k += 1) rho[k] = ((1 - r) * (rho[k] / mx) + r * rand(seed, k, 11)) * mx
  }
  return rho
}

// ════════════════════════════════════════════════════════════════════
// 3 预设目录（入场 / 停留循环 / 退场 / 强调）
// ════════════════════════════════════════════════════════════════════

export interface TextAnimPhase {
  preset: string
  /** 动画单位；默认由预设决定（多数是 char） */
  unit?: UnitKind
  /** 秒/单位；或 {each | amount（总跨度）, from（顺序）, ease（按缓动分配）} */
  stagger?: number | { each?: number; amount?: number; from?: string | number; ease?: EaseSpec }
  /** 错开顺序（同 stagger.from）：lr rl center edges random evenodd word line ttb btt diagonal spiral 或下标 */
  order?: string | number
  /** 每个单位的时长（秒） */
  dur?: number
  ease?: EaseSpec
  /** 幅度倍数（停留循环 0..1，其余默认 1） */
  amp?: number
  seed?: number
  /** 0..1 顺序里掺入随机 */
  randomness?: number
  dir?: 'left' | 'right'
  /** 强调：开始时间（秒，默认 = 入场结束） */
  at?: number
  /** 强调作用于哪些字：带标记的字（默认）/ 某种标记 / all */
  span?: SpanKind | 'all'
  /** scramble 字符集：auto latin decrypt alnum symbols binary dots self 或自定义串 */
  charset?: string
  /** scramble 换字间隔（秒，默认 0.05） */
  tick?: number
  /** typewriter 光标：true（默认）/ false / 'keep' */
  caret?: boolean | 'keep'
  /** typewriter 每字秒数（默认 CJK 0.09 / 拉丁 0.06） */
  speed?: number
}
export interface TextAnim {
  enter?: TextAnimPhase
  hold?: TextAnimPhase
  exit?: TextAnimPhase
  emphasis?: TextAnimPhase
  /** 12 / 8 = 一拍二 / 一拍三的日式步进时间 */
  koma?: number
}

interface PI {
  /** 单位局部进度（错开后）/ 缓动后 */
  q: number
  e: number
  k: number
  n: number
  /** 归一化秩 0..1 */
  rho: number
  em: number
  u: TextUnit
  L: TextLayout
  g: Glyph
  seed: number
  amp: number
  /** 当前时间 / 本阶段开始时间 / 本单位延迟（秒） */
  t: number
  t0: number
  d: number
  dur: number
  /** 停留阶段已持续秒数 */
  lt: number
  /** 24Hz 量化步 */
  step: number
  r: number
  rs: number
  dir: number
  /** 强调：此单位是否是目标 */
  hit: boolean
  spec: TextAnimPhase
}
type PresetFn = (a: PI) => PoseDelta
interface PresetDef {
  label: string
  doc: string
  unit: UnitKind
  dur: number
  ease: string
  stagger?: number
  anchor?: [number, number]
  order?: string
  amp?: number
  fn: PresetFn
}
const P = (label: string, doc: string, unit: UnitKind, dur: number, ease: string, fn: PresetFn, extra: Partial<PresetDef> = {}): PresetDef => ({
  label, doc, unit, dur, ease, fn, ...extra
})

/** 多关键帧插值：ks 升序（0..1），段内用 segEase */
function keysAt(q: number, ks: readonly number[], vs: readonly number[], segEase: (x: number) => number = (x) => x): number {
  if (q <= ks[0]) return vs[0]
  for (let i = 1; i < ks.length; i += 1) {
    if (q <= ks[i]) return lerp(vs[i - 1], vs[i], segEase((q - ks[i - 1]) / (ks[i] - ks[i - 1] || 1)))
  }
  return vs[vs.length - 1]
}
const outQuad = (x: number): number => 1 - (1 - x) * (1 - x)
const outCubic = (x: number): number => 1 - (1 - x) ** 3
const unitH = (a: PI): number => a.u.box.h || a.em

const ENTER: Record<string, PresetDef> = {
  fadeUp: P('淡入上浮', 'Soft fade + small rise (0.25 em) per char/word — the safe default 口播 entrance.', 'char', 0.42, 'cubic.out', (a) => ({
    opacity: clamp01(a.e), dy: 0.25 * a.em * (1 - a.e)
  })),
  rise: P('逐字升起', 'Units rise 0.6 em into place while fading in.', 'char', 0.5, 'cubic-bezier(.2,.8,.2,1)', (a) => ({
    opacity: clamp01(a.e), dy: 0.6 * a.em * (1 - a.e)
  }), { stagger: 0.035 }),
  drop: P('逐字落下', 'Units come down 0.6 em from above while fading in.', 'char', 0.5, 'cubic-bezier(.2,.8,.2,1)', (a) => ({
    opacity: clamp01(a.e), dy: -0.6 * a.em * (1 - a.e)
  }), { stagger: 0.035 }),
  riseMask: P('遮罩上升', 'Each glyph slides up from behind its own baseline mask — clean premium reveal (char or line).', 'char', 0.6, 'quint.out', (a) => ({
    mask: true, dy: 1.15 * unitH(a) * (1 - a.e)
  }), { stagger: 0.05 }),
  dropMask: P('遮罩落下', 'Glyphs drop in from above inside their mask with a slight overshoot.', 'char', 0.6, 'back.out(1.35)', (a) => ({
    mask: true, dy: -1.15 * unitH(a) * (1 - a.e)
  }), { stagger: 0.05 }),
  slideIn: P('侧滑入', 'Short lateral slide (0.5 em) + fade; dir:"right" slides in from the right.', 'word', 0.52, 'cubic-bezier(.22,1,.36,1)', (a) => ({
    opacity: clamp01(a.e), dx: -a.dir * 0.5 * a.em * (1 - a.e)
  })),
  pop: P('弹出', 'Scale pop 0.5→1 with back overshoot; lively keywords / word-by-word captions.', 'word', 0.34, 'back.out(1.7)', (a) => {
    const s = 0.5 + 0.5 * a.e
    return { scaleX: s, scaleY: s, opacity: Math.min(1, 2.5 * a.q) }
  }, { stagger: 0.06 }),
  blurIn: P('模糊浮现', 'Units defocus in (blur 0.15 em → 0) with a tiny rise.', 'char', 0.6, 'quad.out', (a) => ({
    blur: 0.15 * a.em * (1 - a.e), opacity: clamp01(a.e), dy: 0.1 * a.em * (1 - a.e)
  }), { stagger: 0.03 }),
  deblur: P('整体对焦', 'Whole line sharpens from soft focus (premium, calm).', 'all', 0.8, 'cubic.out', (a) => {
    const s = 0.96 + 0.04 * a.e
    return { blur: 0.12 * a.em * (1 - a.e), scaleX: s, scaleY: s, opacity: clamp01(a.e) }
  }),
  blurTrack: P('模糊收字距', 'Defocus + letter-spacing collapse + slight shrink into place.', 'all', 0.6, 'cubic.out', (a) => {
    const s = 1 + 0.18 * (1 - a.e)
    return { blur: 0.3 * a.em * (1 - a.e), opacity: clamp01(a.e) ** 0.7, scaleX: s, scaleY: s, track: 0.5 * a.em * (1 - a.e) }
  }),
  blurDrop: P('模糊坠落', 'Words fall through blur with a tiny overshoot.', 'word', 0.7, 'linear', (a) => ({
    blur: keysAt(a.q, [0, 0.5, 1], [0.2, 0.1, 0]) * a.em,
    opacity: keysAt(a.q, [0, 0.5, 1], [0, 0.5, 1]),
    dy: keysAt(a.q, [0, 0.5, 1], [-1, 0.1, 0]) * a.em
  }), { stagger: 0.2 }),
  trackIn: P('字距收拢', 'Letter-spacing collapses in (luxury / titles).', 'all', 0.8, 'quint.out', (a) => ({
    track: 0.6 * a.em * (1 - a.e), opacity: outCubic(Math.min(1, 1.7 * a.q))
  })),
  monument: P('巨字收拢', 'trackIn + scale 1.42→1, slow and heavy (hero titles).', 'all', 1.3, 'quint.out', (a) => {
    const s = 1.42 - 0.42 * a.e
    return { track: 0.6 * a.em * (1 - a.e), opacity: outCubic(Math.min(1, 1.7 * a.q)), scaleX: s, scaleY: s }
  }),
  slam: P('重砸', 'Big-to-normal hit (1.6→1) with blur; impact moments, once per scene.', 'all', 0.7, 'back.out(1.6)', (a) => {
    const s = 1.6 - 0.6 * a.e
    return { scaleX: s, scaleY: s, blur: 0.15 * a.em * clamp01(1 - a.e), opacity: Math.min(1, 4 * a.q) }
  }),
  fly: P('飞入', 'Flies in from tiny and blurred, fast (hype).', 'all', 0.8, 'expo.out', (a) => {
    const s = 0.3 + 0.7 * a.e
    return { scaleX: s, scaleY: s, blur: 0.18 * a.em * (1 - a.e), opacity: clamp01(a.e) }
  }),
  zoomOut: P('巨大缩回', 'Starts 4.4× and shrinks to size with a small dip.', 'all', 0.6, 'expo.out', (a) => {
    const dip = a.q > 0.22 && a.q < 0.8 ? 0.035 * Math.sin((Math.PI * (a.q - 0.22)) / 0.58) : 0
    const s = 1 + 3.4 * (1 - a.e) - dip
    return { scaleX: s, scaleY: s, opacity: Math.min(1, 4 * a.q) }
  }),
  stamp: P('盖章', 'Slams in rotated like a stamp, then shakes and settles.', 'all', 0.7, 'linear', (a) => {
    if (a.q < 0.42) {
      const tt = a.q / 0.42
      const e = tt * tt
      const s = 2.3 - 1.3 * e
      return { scaleX: s, scaleY: s, rotate: -22 * DEG * (1 - e), opacity: Math.min(1, 3 * tt) }
    }
    const tt = (a.q - 0.42) / 0.58
    const sh = 0.05 * a.em * (1 - tt) ** 2
    const s = 1 - 0.05 * Math.exp(-9 * tt) * (1 - tt)
    return { dx: sh * (2 * rand(a.seed, a.step, 1) - 1), dy: sh * (2 * rand(a.seed, a.step, 2) - 1), scaleX: s, scaleY: s }
  }),
  stretch: P('横向回弹', 'Snaps in from very wide (4.2×) with speed streaks.', 'all', 0.45, 'expo.out', (a) => ({
    scaleX: 1 + 3.2 * (1 - a.e), opacity: Math.min(1, 3 * a.q),
    trail: { n: 4, dx: -0.55 * a.em * (1 - a.e), dy: 0, alpha: 0.3 * (1 - a.e) }
  })),
  whip: P('甩入', 'Whips in sideways with blur (fast captions).', 'word', 0.32, 'expo.out', (a) => ({
    dx: -a.dir * 0.4 * a.em * (1 - a.e), blur: 0.12 * a.em * (1 - a.e), opacity: clamp01(a.e), skewX: -a.dir * 12 * DEG * (1 - a.e)
  })),
  spin: P('旋入', 'Glyphs spin in from small.', 'char', 0.45, 'cubic.out', (a) => {
    const s = 0.4 + 0.6 * a.e
    return { rotate: -0.9 * (1 - a.e), scaleX: s, scaleY: s, opacity: clamp01(a.e) }
  }, { stagger: 0.035 }),
  flipX: P('翻转入', 'Flips up about the horizontal axis (card flip).', 'char', 0.6, 'cubic.out', (a) => ({
    rotX: (Math.PI / 2) * (1 - a.e), opacity: clamp01(a.e)
  })),
  foldIn: P('折叠展开', 'Unfolds from a top hinge with crease shading.', 'char', 0.65, 'cubic.out', (a) => ({
    rotX: -92 * DEG * (1 - a.e), opacity: clamp01(a.e), brightness: 1 - 0.55 * (1 - a.e)
  }), { stagger: 0.045, anchor: [0.5, 0] }),
  squashRise: P('拉伸弹起', 'Tall thin glyphs spring up and settle (playful).', 'char', 1.0, 'back.inOut(2)', (a) => ({
    opacity: clamp01(a.e), dy: 1.2 * unitH(a) * (1 - a.e), scaleY: 2.3 - 1.3 * a.e, scaleX: 0.7 + 0.3 * a.e
  }), { stagger: 0.03, anchor: [0.5, 0] }),
  bounceDrop: P('弹跳落下', 'Falls from above and bounces with squash (playful).', 'char', 0.95, 'bounce.out', (a) => ({
    dy: -(1 - a.e) * 2.4 * a.em, scaleY: 1 + 0.5 * (1 - a.q), scaleX: 1 - 0.2 * (1 - a.q), opacity: Math.min(1, 4 * a.q)
  }), { stagger: 0.05, anchor: [0.5, 1] }),
  jelly: P('果冻', 'Squishy scale settle with skew wobble.', 'word', 0.8, 'linear', (a) => {
    const ks = [0, 0.25, 0.5, 0.75, 1]
    const s = keysAt(a.q, ks, [0.5, 1.12, 0.92, 1.04, 1], outQuad)
    return { scaleX: s, scaleY: s, skewX: keysAt(a.q, ks, [0, 0, 6, -4, 0], outQuad) * DEG, opacity: Math.min(1, 4 * a.q) }
  }, { stagger: 0.08 }),
  waveIn: P('波浪入场', 'A damped travelling wave carries glyphs in.', 'char', 0.9, 'linear', (a) => {
    const damp = (1 - a.q) ** 1.6
    const ph = 3.6 * Math.PI * a.q - 0.8 * a.k
    return { opacity: clamp01(2.4 * a.q - 1.3 * a.rho), dy: -Math.sin(ph) * 0.66 * a.em * damp, rotate: Math.cos(ph) * 13 * DEG * damp }
  }, { stagger: 0 }),
  waveReveal: P('柔波显现', 'Soft blurred rise with a long tail (WWDC-style, slow).', 'charAll', 2.0, 'cubic.out', (a) => ({
    opacity: clamp01(a.e), dy: 0.8 * a.L.lineHeight * (1 - a.e), blur: 0.3 * a.em * (1 - a.e)
  }), { stagger: 0.05 }),
  expose: P('过曝显影', 'Overexposed flash that settles to normal.', 'all', 1.0, 'quad.out', (a) => {
    const s = 1.05 - 0.05 * a.e
    return { brightness: 1 + 2.2 * (1 - a.e), blur: 0.06 * a.em * (1 - a.e), scaleX: s, scaleY: s, opacity: Math.min(1, 3 * a.q) }
  }),
  scan: P('扫描展开', 'Opens vertically from a bright line (CRT/tech).', 'all', 0.75, 'quad.out', (a) => ({
    scaleY: 0.02 + 0.98 * a.e, brightness: 1 + 1.4 * (1 - a.e), opacity: Math.min(1, 5 * a.q)
  })),
  wipe: P('擦除揭示', 'Left-to-right mask reveal of the whole text (or per line).', 'all', 0.7, 'expo.inOut', (a) => ({ clip: clamp01(a.e) })),
  lightSpeedIn: P('光速冲入', 'Skewed dash in from the right with overshoot.', 'all', 0.5, 'linear', (a) => {
    const w = a.u.box.w || a.em
    const ks = [0, 0.6, 0.8, 1]
    return {
      dx: keysAt(a.q, ks, [1, -0.2, 0, 0], outQuad) * w,
      skewX: keysAt(a.q, ks, [-30, 30, -15, 0], outQuad) * DEG,
      opacity: keysAt(a.q, [0, 0.6], [0, 1])
    }
  }),
  readAlong: P('逐词点亮', 'Paragraph brightens word by word (read-along).', 'word', 0.5, 'cubic.out', (a) => ({
    opacity: 0.1 + 0.9 * clamp01(a.e), blur: 0.05 * a.em * (1 - a.e), rotate: 3 * DEG * (1 - a.e)
  }), { stagger: 0.05 }),
  typewriter: P('打字机', 'Types glyphs one by one with a caret (CJK ≈ 0.09 s/char, pauses after ，。); dur = fit to that time.', 'char', 0.06, 'linear', (a) =>
    a.t < a.t0 + a.d ? { opacity: 0 } : { scaleX: 1 + 0.2 * (1 - a.q), scaleY: 1 + 0.2 * (1 - a.q) }, { stagger: 0 }),
  scramble: P('乱码解码', 'Random characters resolve into the text left→right (tech/AI topics; CJK uses its own chars).', 'char', 1.0, 'linear', scrambleFn, { stagger: 0 }),
  glitchIn: P('故障入场', 'Glyphs flicker in with RGB split and jitter, settling at random times.', 'char', 0.5, 'linear', (a) => {
    const settle = 0.38 + 0.52 * a.r
    if (a.q >= settle) return {}
    const u = a.q / settle
    if (rand(a.seed, a.step, a.k * 3 + 1) > 0.35 + 0.65 * u) return { opacity: 0 }
    const h = rand(a.seed, a.step, a.k * 3 + 2)
    const sx = rand(a.seed, a.step, a.k * 3 + 3) < 0.35 ? lerp(0.55, 1.9, h) : 1
    return { dx: (2 * h - 1) * 0.5 * a.em * (1 - u), scaleX: sx, rgb: 0.08 * a.em * (1 - u) }
  }, { stagger: 0 }),
  neonOn: P('霓虹点亮', 'Tubes ignite with flicker, glyph by glyph (neon look).', 'char', 1.0, 'linear', (a) => {
    const ig = 0.3 + 0.45 * a.r
    const on = rand(a.seed, a.step, a.k + 500) < clamp01((a.q - ig) / Math.max(0.2, 0.95 - ig))
    return on ? { brightness: 1 + 0.4 * (1 - smooth(0.62, 0.92, a.q)) } : { opacity: 0.12 }
  }, { stagger: 0 })
}

const HOLD: Record<string, PresetDef> = {
  float: P('漂浮', 'Gentle bob per glyph (calm ambient).', 'char', 0, 'linear', (a) => {
    const A = 0.075 * a.em * a.amp
    return {
      dy: (0.55 * Math.sin(2.1 * a.lt + 1.3 * a.k + a.r * TAU) + 0.6 * noise1(a.seed, 0.9 * a.lt + 0.43 * a.k)) * A,
      dx: noise1(a.seed + 7, 0.6 * a.lt + 0.31 * a.k) * 0.35 * A
    }
  }, { amp: 0.6 }),
  sway: P('摇摆', 'Pendulum sway of the whole text (±2.6°).', 'all', 0, 'linear', (a) => ({ rotate: 2.6 * DEG * a.amp * Math.sin((TAU * a.lt) / 3.2) }), {
    anchor: [0.5, -0.5]
  }),
  breathe: P('呼吸', 'Slow size + spacing pulse.', 'all', 0, 'linear', (a) => {
    const s = 1 + 0.035 * Math.sin(TAU * 0.9 * a.lt) * a.amp
    return { scaleX: s, scaleY: s, track: 0.03 * a.em * Math.sin(TAU * 0.6 * a.lt) * a.amp }
  }),
  wave: P('波浪', 'Glyphs ride a travelling wave.', 'char', 0, 'linear', (a) => {
    const ph = 6.4 * a.lt + 0.75 * a.k
    return { dy: Math.sin(ph) * 0.14 * a.em * a.amp, rotate: Math.cos(ph) * 5 * DEG * a.amp }
  }),
  jitter: P('抖动', 'Nervous 24 Hz shake (tension, horror, cold).', 'char', 0, 'linear', (a) => {
    const j = 0.025 * a.em * a.amp
    return {
      dx: (2 * rand(a.seed, a.step, a.k * 4 + 1) - 1) * j,
      dy: (2 * rand(a.seed, a.step, a.k * 4 + 2) - 1) * j,
      rotate: (2 * rand(a.seed, a.step, a.k * 4 + 3) - 1) * 4 * DEG * a.amp
    }
  }),
  pulse: P('脉冲', 'Beat pulse every 0.5 s (decaying scale kick).', 'all', 0, 'linear', (a) => {
    const since = ((a.lt % 0.5) + 0.5) % 0.5
    const s = 1 + 0.055 * Math.exp(-9 * since) * a.amp
    return { scaleX: s, scaleY: s }
  }),
  heartbeat: P('心跳', 'Lub-dub double beat every 1.4 s.', 'all', 0, 'linear', (a) => {
    const ph = (((a.lt % 1.4) + 1.4) % 1.4) / 1.4
    const s = 1 + (keysAt(ph, [0, 0.14, 0.28, 0.42, 0.6, 1], [1, 1.12, 1, 1.08, 1, 1], outQuad) - 1) * a.amp
    return { scaleX: s, scaleY: s }
  }),
  beatHop: P('逐字跳', 'One glyph hops per beat (0.5 s), neighbours follow a little.', 'char', 0, 'linear', (a) => {
    const beat = Math.floor(a.lt / 0.5)
    const u = (a.lt - beat * 0.5) / 0.425
    const h = u >= 0 && u < 1 ? Math.sin(Math.PI * u) ** 0.7 : 0
    const idx = ((beat % a.n) + a.n) % a.n
    const w = (a.k === idx ? 1 : Math.abs(a.k - idx) === 1 ? 0.3 : 0) * h * a.amp
    return { dy: -0.2 * a.em * w, scaleY: 1 + 0.08 * w, scaleX: 1 - 0.05 * w }
  }),
  colorRun: P('流光变色', 'An accent-colour highlight runs along the text (7 glyphs/s).', 'char', 0, 'linear', (a) => {
    const pos = ((7 * a.lt) % (a.n + 6)) - 3
    const w = Math.exp(-((a.k - pos) ** 2) / 1.6) * a.amp
    return { accent: 0.9 * w, dy: -0.035 * a.em * w }
  }),
  shimmer: P('闪烁', 'Glyphs twinkle; a few sparkle in accent colour.', 'char', 0, 'linear', (a) => {
    const tw = 0.5 + 0.5 * noise1(a.seed, 3.2 * a.lt + 1.7 * a.k)
    const sp = rand(a.seed, a.step, a.k + 900) < 0.03 * a.amp
    return { opacity: 1 - 0.42 * tw * tw * a.amp, ...(sp ? { accent: 1, scaleX: 1.05, scaleY: 1.05 } : {}) }
  }),
  trackBreathe: P('字距呼吸', 'Letter-spacing breathes ±7.5 % em.', 'all', 0, 'linear', (a) => ({ track: 0.075 * a.em * Math.sin((TAU * a.lt) / 2.4) * a.amp })),
  orbitSmall: P('小圆周', 'Tiny circular drift per glyph.', 'char', 0, 'linear', (a) => {
    const ang = (TAU * a.lt) / 1.7 + 0.6 * a.k
    return { dx: Math.cos(ang) * 0.05 * a.em * a.amp, dy: Math.sin(ang) * 0.05 * a.em * a.amp }
  }),
  drift: P('横向漂移', 'Slow lateral drift of the whole text.', 'all', 0, 'linear', (a) => ({ dx: 0.035 * a.L.width * Math.sin((TAU * a.lt) / 8) * a.amp })),
  shine: P('扫光', 'A light sheen passes across the text every 2.5 s.', 'char', 0, 'linear', (a) => {
    const W = Math.max(a.L.width, a.em)
    const u = ((a.lt % 2.5) + 2.5) % 2.5 / 2.5
    const xc = -W + 2 * W * u
    const gx = a.u.box.x + a.u.box.w / 2
    const w = Math.exp(-(((gx - xc) / (0.15 * W)) ** 2))
    return { brightness: 1 + 1.2 * w * a.amp }
  }),
  glitchBursts: P('故障闪', 'Periodic glitch bursts (RGB split + tearing) every 2.5 s.', 'char', 0, 'linear', (a) => {
    const tt = ((a.lt % 2.5) + 2.5) % 2.5
    const env = tt < 0.2 ? (1 - tt / 0.2) ** 3 : 0
    if (env <= 0) return {}
    const tear = rand(a.seed, a.step, a.k + 99) < 0.3 ? (2 * rand(a.seed, a.step, a.k) - 1) * 0.3 * a.em : 0
    return { rgb: env * 0.08 * a.em * a.amp, dx: env * tear * a.amp }
  }),
  neonFlicker: P('霓虹闪烁', 'Occasional tube dropouts (1–2 steps at 24 Hz).', 'char', 0, 'linear', (a) =>
    rand(a.seed, Math.floor(a.step / 2), a.k + 300) < 0.015 * a.amp * 3 ? { opacity: 0.3 } : {})
}

const EXIT: Record<string, PresetDef> = {
  fadeOut: P('淡出', 'Fade out with a tiny grow (default exit).', 'all', 0.4, 'quad.in', (a) => {
    const s = 1 + 0.03 * a.e
    return { opacity: 1 - clamp01(a.e), scaleX: s, scaleY: s }
  }),
  fadeUpOut: P('上浮淡出', 'Leaves upward with a little blur.', 'char', 0.4, 'quad.in', (a) => ({
    dy: -0.25 * a.em * a.e, opacity: 1 - clamp01(a.e), blur: 0.1 * a.em * a.e
  })),
  sink: P('下沉遮罩', 'Sinks into its own baseline mask.', 'char', 0.3, 'cubic.in', (a) => ({ mask: true, dy: 1.4 * unitH(a) * a.e })),
  riseOut: P('上冲离开', 'Leaves upward with a speed stretch.', 'char', 0.3, 'cubic.in', (a) => ({
    dy: -1.5 * unitH(a) * a.e, scaleY: 1 + 0.3 * a.e, opacity: 1 - smooth(0.6, 1, a.q)
  })),
  slideOut: P('侧滑离开', 'Small wind-up then slides out, leading edge first.', 'all', 0.35, 'linear', (a) => {
    const W = Math.max(a.L.width, a.em)
    const dx = a.q < 0.15 ? -0.07 * a.em * (a.q / 0.15) : -0.07 * a.em + W * ((a.q - 0.15) / 0.85) ** 3
    return { dx: a.dir * dx, opacity: 1 - smooth(0.7, 1, a.q) }
  }),
  shrink: P('缩小消失', 'Shrinks and tightens.', 'all', 0.35, 'cubic.in', (a) => {
    const s = 1 - 0.96 * a.e
    return { scaleX: s, scaleY: s, opacity: 1 - a.e * a.e, track: -0.2 * a.em * a.e }
  }),
  blurOut: P('模糊消失', 'Defocus out with a slight grow.', 'char', 0.35, 'quad.in', (a) => {
    const s = 1 + 0.2 * a.e
    return { blur: 0.35 * a.em * a.e, opacity: 1 - clamp01(a.e), scaleX: s, scaleY: s }
  }),
  stretchOut: P('拉伸飞出', 'Snaps wide with streaks and vanishes.', 'all', 0.3, 'expo.in', (a) => ({
    scaleX: 1 + 5 * a.e, scaleY: 1 - 0.4 * a.e, opacity: 1 - smooth(0.7, 1, a.q),
    trail: { n: 3, dx: -0.8 * a.em * a.e, dy: 0, alpha: 0.3 * a.e }
  })),
  scatter: P('四散', 'Glyphs fly off in random directions, spinning.', 'char', 0.55, 'linear', (a) => {
    const q2 = clamp01((a.q - a.r * 0.35) / 0.65)
    const e = q2 * q2 * q2
    const ang = rand(a.seed, a.k, 5) * TAU
    const W = Math.max(a.L.width, 4 * a.em)
    const s = 1 + 0.8 * e
    return { dx: Math.cos(ang) * 0.7 * W * e, dy: Math.sin(ang) * 0.45 * W * e, rotate: a.rs * 540 * DEG * e, scaleX: s, scaleY: s, opacity: 1 - q2 * q2 }
  }, { stagger: 0 }),
  flipOut: P('翻转离开', 'Hinges away about the baseline.', 'char', 0.35, 'cubic.in', (a) => ({ rotX: -(Math.PI / 2) * a.e, opacity: 1 - smooth(0.8, 1, a.q) }), {
    anchor: [0.5, 1]
  }),
  foldOut: P('折叠收起', 'Folds up about the top edge.', 'char', 0.35, 'cubic.in', (a) => ({ rotX: (Math.PI / 2) * a.e, opacity: 1 - smooth(0.8, 1, a.q) }), {
    anchor: [0.5, 0]
  }),
  squash: P('关机', 'Collapses to a bright line then a dot (CRT power-off).', 'all', 0.35, 'linear', (a) =>
    a.q < 0.6
      ? { scaleY: 1 - 0.98 * (a.q / 0.6), brightness: 1 + a.q / 0.6 }
      : { scaleY: 0.02, scaleX: 1 - (a.q - 0.6) / 0.4, brightness: 2 }),
  wipeOut: P('擦除消失', 'Mask closes from the right.', 'all', 0.35, 'expo.inOut', (a) => ({ clip: 1 - clamp01(a.e) })),
  flyOff: P('冲镜头', 'Blows past the camera (scale up + blur).', 'all', 0.5, 'cubic.in', (a) => {
    const s = 1 + 1.5 * a.e
    return { scaleX: s, scaleY: s, blur: 0.16 * a.em * a.e, opacity: 1 - clamp01(a.e) }
  }),
  smokeOut: P('烟散', 'Each glyph drifts up, rotating into smoke.', 'char', 1.2, 'linear', (a) => ({
    rotate: 45 * DEG * a.e, dy: -2 * a.L.lineHeight * a.e, opacity: 1 - a.e, blur: (0.01 + 0.11 * a.e) * a.em
  }), { stagger: 0.06 }),
  evaporate: P('蒸发', 'Glyphs float up one line height and vanish.', 'char', 0.3, 'linear', (a) => ({ dy: -a.q * a.L.lineHeight, opacity: 1 - a.q }), { stagger: 0.03 }),
  hinge: P('合页掉落', 'Swings on its top-left corner, then drops (comic).', 'all', 2.0, 'linear', (a) => {
    if (a.q < 0.8) return { rotate: keysAt(a.q / 0.8, [0, 0.25, 0.5, 0.75, 1], [0, 80, 60, 80, 60], outQuad) * DEG }
    const u = (a.q - 0.8) / 0.2
    return { rotate: 60 * DEG, dy: 4 * a.L.lineHeight * u * u, opacity: 1 - u }
  }, { anchor: [0, 0] }),
  backspace: P('退格删除', 'Deleted right→left like backspace (0.03 s per char).', 'char', 0.001, 'linear', (a) => (a.q > 0 ? { opacity: 0 } : {}), {
    stagger: 0.03, order: 'rl'
  }),
  glitchOut: P('故障消失', 'Tears apart with rising RGB split, hard cut at the end.', 'char', 0.3, 'linear', (a) => {
    if (rand(a.seed, a.step, a.k + 40) < a.q * 0.8) return { opacity: 0 }
    return { dx: (2 * rand(a.seed, a.step, a.k + 50) - 1) * 0.5 * a.em * a.q, rgb: 0.1 * a.em * a.q }
  }, { stagger: 0 })
}

const EMPHASIS: Record<string, PresetDef> = {
  accent: P('重点变色', 'Keyword turns accent colour with a small scale bump.', 'char', 0.3, 'cubic.out', (a) => {
    if (!a.hit) return {}
    const s = 1 + 0.1 * Math.sin(Math.PI * a.q) * a.amp
    return { accent: clamp01(a.e), scaleX: s, scaleY: s }
  }, { stagger: 0.03 }),
  marker: P('荧光笔', 'Highlighter bar grows behind the keyword from the left.', 'char', 0.5, 'quad.out', (a) => (a.hit ? { deco: clamp01(a.e), decoKind: 'marker' } : {})),
  underline: P('下划线', 'Underline bar draws under the keyword.', 'char', 0.45, 'expo.out', (a) => (a.hit ? { deco: clamp01(a.e), decoKind: 'underline' } : {})),
  circle: P('画圈', 'Hand-drawn ellipse circles the keyword.', 'char', 0.6, 'cubic.out', (a) => (a.hit ? { deco: clamp01(a.e), decoKind: 'circle' } : {})),
  box: P('方框', 'A box draws around the keyword.', 'char', 0.5, 'cubic.out', (a) => (a.hit ? { deco: clamp01(a.e), decoKind: 'box' } : {})),
  strike: P('删除线', 'Strike-through line (before→after, wrong claims).', 'char', 0.3, 'cubic.out', (a) => (a.hit ? { deco: clamp01(a.e), decoKind: 'strike' } : {})),
  dots: P('着重号', 'Emphasis dots (傍点) pop above each keyword glyph.', 'char', 0.3, 'back.out(2)', (a) => (a.hit ? { deco: clamp01(a.e), decoKind: 'dots' } : {})),
  burst: P('放射线', '12 short rays burst around the keyword.', 'char', 0.4, 'cubic.out', (a) => (a.hit ? { deco: clamp01(a.e), decoKind: 'burst' } : {})),
  focus: P('聚焦', 'Keyword stays sharp, other words blur and dim.', 'char', 0.5, 'cubic.out', (a) => (a.hit ? {} : { blur: 0.06 * a.em * a.e, opacity: 1 - 0.5 * a.e })),
  pulseKey: P('重点脉冲', 'Keyword pulses once (sync `at` to the spoken word).', 'char', 0.5, 'linear', (a) => {
    if (!a.hit) return {}
    const env = a.q < 0.24 ? a.q / 0.24 : 1 - (a.q - 0.24) / 0.76
    const s = 1 + 0.08 * clamp01(env) * a.amp
    return { scaleX: s, scaleY: s }
  }),
  shake: P('抖一下', 'Keyword shakes briefly.', 'char', 0.4, 'linear', (a) => {
    if (!a.hit) return {}
    const j = 0.04 * a.em * (1 - a.q) * a.amp
    return { dx: (2 * rand(a.seed, a.step, a.k) - 1) * j, rotate: (2 * rand(a.seed, a.step, a.k + 7) - 1) * 3 * DEG * (1 - a.q) }
  })
}

const PRESET_ALIAS: Record<string, Record<string, string>> = {
  enter: {
    fadeStagger: 'fadeUp', 'fade-up': 'fadeUp', fade: 'fadeUp', fadeIn: 'fadeUp', riseIn: 'rise', 'mask-reveal-up': 'riseMask', maskedSlide: 'riseMask',
    slideL: 'slideIn', slideR: 'slideIn', boxpop: 'pop', popIn: 'pop', 'blur-in': 'blurIn', focusResolve: 'deblur', tracking: 'trackIn',
    stomp: 'slam', zoom: 'slam', zoomUp: 'fly', hyper: 'fly', slap: 'stamp', flip: 'flipX', anvil: 'bounceDrop', dropb: 'bounceDrop',
    rubber: 'jelly', elastic: 'jelly', shimmerIn: 'expose', editwipe: 'wipe', decrypt: 'scramble', gibberish: 'scramble', resolve: 'scramble',
    hackerDecode: 'scramble', type: 'typewriter', typing: 'typewriter', glitch: 'glitchIn', ignite: 'neonOn'
  },
  hold: { hWave: 'wave', bob: 'float', shake: 'jitter', glitch: 'glitchBursts', flicker: 'neonFlicker', sheen: 'shine' },
  exit: {
    fade: 'fadeOut', 'blur-out-up': 'fadeUpOut', riseOff: 'fadeUpOut', sinkMask: 'sink', untype: 'backspace', explode: 'scatter',
    powerOff: 'squash', irisClose: 'wipeOut', sliceOut: 'glitchOut', glitch: 'glitchOut'
  },
  emphasis: { highlight: 'marker', color: 'accent', crossOut: 'strike', emphasisDots: 'dots', pulse: 'pulseKey' }
}

const CATALOG: Record<'enter' | 'hold' | 'exit' | 'emphasis', Record<string, PresetDef>> = { enter: ENTER, hold: HOLD, exit: EXIT, emphasis: EMPHASIS }

/** 合并后的动画预设目录（AI 读 label / doc） */
export const TEXT_PRESETS: Record<'enter' | 'hold' | 'exit' | 'emphasis', Record<string, { label: string; doc: string }>> = {
  enter: catalogView(ENTER),
  hold: catalogView(HOLD),
  exit: catalogView(EXIT),
  emphasis: catalogView(EMPHASIS)
}
function catalogView(src: Record<string, PresetDef>): Record<string, { label: string; doc: string }> {
  const out: Record<string, { label: string; doc: string }> = {}
  for (const [k, v] of Object.entries(src)) out[k] = { label: v.label, doc: v.doc }
  return out
}
export const TEXT_PRESET_ALIASES = PRESET_ALIAS

function presetOf(phase: 'enter' | 'hold' | 'exit' | 'emphasis', name: string): PresetDef | null {
  const cat = CATALOG[phase]
  return cat[name] ?? cat[PRESET_ALIAS[phase][name] ?? ''] ?? null
}

// ── scramble 字符集 ──
const CHARSETS: Record<string, string> = {
  latin: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  decrypt: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!@#$%^&*()_+',
  alnum: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  symbols: '!@#$%^&*()_+-=[]{}<>/\\|~',
  binary: '01',
  dots: '.:'
}
const charsetMemo = new Map<string, { wide: string[]; narrow: string[] }>()
function scrambleSets(text: string, charset: string | undefined): { wide: string[]; narrow: string[] } {
  const key = `${charset ?? 'auto'}\u0001${text}`
  const hit = charsetMemo.get(key)
  if (hit) return hit
  let res: { wide: string[]; narrow: string[] }
  if (charset && charset !== 'auto' && charset !== 'self') {
    const set = graphemes(CHARSETS[charset] ?? charset)
    res = { wide: set, narrow: set }
  } else {
    const han = Array.from(new Set(graphemes(text).filter((g) => RE_HAN.test(g))))
    if (han.length < 6) han.push(...Array.from('口日目田王十丰').slice(0, 6 - han.length + 1))
    const narrow = charset === 'self' ? Array.from(new Set(graphemes(text).filter((g) => /\S/.test(g)))) : graphemes(CHARSETS.decrypt)
    res = { wide: han, narrow: narrow.length ? narrow : graphemes(CHARSETS.decrypt) }
  }
  if (charsetMemo.size > 128) charsetMemo.clear()
  charsetMemo.set(key, res)
  return res
}

function scrambleFn(a: PI): PoseDelta {
  if (a.t < a.t0) return { opacity: 0 }
  const settleAt = 0.25 + 0.75 * a.rho
  if (a.q >= settleAt) {
    const since = (a.q - settleAt) * a.dur
    return since < 0.12 ? { accent: 1 - since / 0.12 } : {}
  }
  if (a.q < 0.25 && rand(a.seed, a.k, 99) < 0.5) return { opacity: 0 }
  const tick = Math.max(1 / 60, a.spec.tick ?? 0.05)
  const j = Math.floor((a.t - a.t0) / tick)
  const sets = scrambleSets(a.L.text, a.spec.charset)
  const set = a.g.cls === 'ID' ? sets.wide : sets.narrow
  return { ch: set[Math.floor(rand(a.seed, a.k, j + 1000) * set.length) % set.length], opacity: 0.85 }
}

// ════════════════════════════════════════════════════════════════════
// 2.5 每个单位的入场 / 停留 / 退场窗口 → 字形姿态
// ════════════════════════════════════════════════════════════════════

/** 默认错开（秒/单位）：字 0.04 · 词 0.09 · 行 0.12（总跨度默认封顶 0.5 s） */
const UNIT_EACH: Record<UnitKind, number> = { char: 0.04, charAll: 0.04, word: 0.09, line: 0.12, all: 0 }
type PhaseName = 'enter' | 'hold' | 'exit' | 'emphasis'

interface Resolved {
  def: PresetDef
  units: TextUnit[]
  rho: number[]
  delay: number[]
  dur: number
  total: number
  ease: EaseFn
  amp: number
  seed: number
  each: number
  dir: number
  spec: TextAnimPhase
}

function resolvePhase(which: PhaseName, spec: TextAnimPhase | undefined, L: TextLayout, enterEach?: number): Resolved | null {
  if (!spec || typeof spec.preset !== 'string') return null
  const def = presetOf(which, spec.preset)
  if (!def) return null
  const kind: UnitKind = spec.unit && UNIT_EACH[spec.unit] !== undefined ? spec.unit : def.unit
  const units = textUnits(L, kind, def.anchor)
  const st = spec.stagger
  const stObj = typeof st === 'object' && st ? st : null
  const seed = seedOf(spec.seed ?? 0)
  const raw = rankUnits(units, spec.order ?? stObj?.from ?? def.order ?? 'lr', { seed, randomness: spec.randomness })
  const maxR = raw.length ? Math.max(...raw) : 0
  const rho = raw.map((r) => (maxR > 0 ? r / maxR : 0))
  let each: number
  let explicit = true
  if (typeof st === 'number' && Number.isFinite(st)) each = Math.max(0, st)
  else if (stObj && typeof stObj.each === 'number') each = Math.max(0, stObj.each)
  else if (stObj && typeof stObj.amount === 'number') each = maxR > 0 ? Math.max(0, stObj.amount) / maxR : 0
  else {
    explicit = false
    each = def.stagger ?? (which === 'exit' ? 0.5 * (enterEach ?? UNIT_EACH[kind]) : UNIT_EACH[kind])
  }
  if (!explicit && each * maxR > 0.5) each = 0.5 / maxR
  const sEase = stObj?.ease !== undefined ? easeFn(stObj.ease, (x) => x) : null
  let delay = raw.map((r, k) => (sEase ? sEase(rho[k]) * maxR : r) * each)
  let dur = typeof spec.dur === 'number' && spec.dur > 0 ? spec.dur : def.dur
  if (def === ENTER.typewriter) {
    // 打字机：按字的事件时间（CJK 0.09 s、拉丁 0.06 s，逗号后 +0.25 s、句号后 +0.45 s）；给了 dur 就缩放到 dur 内打完
    const T: number[] = []
    let acc = 0
    for (const u of units) {
      const g = L.glyphs[u.glyphs[0]]
      T.push(acc)
      acc += spec.speed ?? (g.cls === 'ID' ? 0.09 : 0.06)
      if (SENT_END.has(g.src)) acc += 0.45
      else if (CLAUSE_END.has(g.src)) acc += 0.25
    }
    const last = T.length ? T[T.length - 1] : 0
    const target = typeof spec.dur === 'number' && spec.dur > 0 ? Math.max(0, spec.dur - def.dur) : last
    delay = T.map((x) => (last > 0 ? (x * target) / last : 0))
    dur = def.dur
  }
  const maxD = delay.length ? Math.max(...delay) : 0
  return {
    def, units, rho, delay, dur, total: dur + maxD, ease: easeFn(spec.ease ?? def.ease, (x) => x),
    amp: typeof spec.amp === 'number' ? spec.amp : (def.amp ?? 1), seed, each, dir: spec.dir === 'right' ? -1 : 1, spec
  }
}

interface AnimPlan {
  en: Resolved | null
  ho: Resolved | null
  ex: Resolved | null
  em: Resolved | null
  enterAt: number
  enterEnd: number
  exitStart: number
  exitEnd: number
}
const planCache = new WeakMap<TextLayout, Map<string, AnimPlan>>()

function planOf(L: TextLayout, anim: TextAnim, clipSec: number, enterAt: number, exitAt: number | undefined): AnimPlan {
  let m = planCache.get(L)
  if (!m) {
    m = new Map()
    planCache.set(L, m)
  }
  const key = JSON.stringify([anim, clipSec, enterAt, exitAt ?? null])
  const hit = m.get(key)
  if (hit) return hit
  const en = resolvePhase('enter', anim.enter, L)
  const ex = resolvePhase('exit', anim.exit, L, en?.each)
  // 入场 + 退场超过片长 92% → 两者等比压缩（JIZURA planner）
  if (exitAt === undefined && en && ex && clipSec > 0 && en.total + ex.total > 0.92 * clipSec) {
    const f = (0.92 * clipSec) / (en.total + ex.total)
    for (const r of [en, ex]) {
      r.dur *= f
      r.delay = r.delay.map((d) => d * f)
      r.total *= f
    }
  }
  const enterEnd = enterAt + (en ? en.total : 0)
  const exitStart = ex ? (exitAt ?? clipSec - ex.total) : Infinity
  const plan: AnimPlan = {
    en, ex, ho: resolvePhase('hold', anim.hold, L), em: resolvePhase('emphasis', anim.emphasis, L),
    enterAt, enterEnd, exitStart, exitEnd: ex ? exitStart + ex.total : Infinity
  }
  if (m.size > 64) m.clear()
  m.set(key, plan)
  return plan
}

/** 文字动画的关键时间点（秒）：入场开始 / 结束、退场开始 / 结束 */
export function textAnimTimes(
  L: TextLayout,
  anim: TextAnim,
  clipSec: number,
  enterAt = 0,
  exitAt?: number
): { enterAt: number; enterEnd: number; exitStart: number; exitEnd: number } {
  const p = planOf(L, anim, clipSec, enterAt, exitAt)
  return { enterAt: p.enterAt, enterEnd: p.enterEnd, exitStart: p.exitStart, exitEnd: p.exitEnd }
}

const squash = (r: number | undefined): number => {
  if (!r) return 1
  const c = Math.cos(r)
  return (c < 0 ? -1 : 1) * Math.max(0.02, Math.abs(c))
}

/** 单位姿态（绕单位锚点）→ 每个字的姿态（绕字自己的锚点，锚点差折算进 dx/dy；clip 换算到字格） */
function applyUnit(out: GlyphPose[], L: TextLayout, u: TextUnit, d: PoseDelta): void {
  let any = false
  for (const _k in d) {
    any = true
    break
  }
  if (!any) return
  const rot = d.rotate ?? 0
  const sk = d.skewX ?? 0
  const sx = (d.scaleX ?? 1) * squash(d.rotY)
  const sy = (d.scaleY ?? 1) * squash(d.rotX)
  const linear = rot !== 0 || sk !== 0 || sx !== 1 || sy !== 1
  const cr = Math.cos(rot)
  const sr = Math.sin(rot)
  const tk = Math.tan(sk)
  for (const gi of u.glyphs) {
    const g = L.glyphs[gi]
    let ex = 0
    let ey = 0
    if (linear) {
      const vx = g.x + g.w * 0.5 - u.ax
      const vy = g.y - L.asc + (L.asc + L.desc) * 0.55 - u.ay
      if (vx !== 0 || vy !== 0) {
        const a1 = sx * vx
        const b1 = sy * vy
        const a2 = a1 + tk * b1
        ex = a2 * cr - b1 * sr - vx
        ey = a2 * sr + b1 * cr - vy
      }
    }
    let clip = d.clip
    if (clip !== undefined && u.glyphs.length > 1) clip = g.w > 0 ? clamp01((u.box.x + clip * u.box.w - g.x) / g.w) : clip
    combinePose(out[gi], ex || ey || clip !== d.clip ? { ...d, dx: (d.dx ?? 0) + ex, dy: (d.dy ?? 0) + ey, clip } : d)
  }
}

function evalPhase(
  out: GlyphPose[],
  L: TextLayout,
  R: Resolved,
  which: PhaseName,
  t: number,
  t0: number,
  step: number,
  extra: { amt?: number; lt?: number; hits?: Set<number> | null } = {}
): void {
  const n = R.units.length
  for (let k = 0; k < n; k += 1) {
    const u = R.units[k]
    const d = R.delay[k]
    const q = which === 'hold' ? 0 : R.dur > 0 ? clamp01((t - t0 - d) / R.dur) : t >= t0 + d ? 1 : 0
    if (which === 'enter' && q >= 1) continue
    if (which === 'exit') {
      if (q <= 0) continue
      if (q >= 1 - 1e-6) {
        for (const gi of u.glyphs) {
          out[gi].opacity = 0
          out[gi].hide = true
        }
        continue
      }
    }
    const r = rand(R.seed, k, 3)
    const a: PI = {
      q, e: R.ease(q), k, n, rho: R.rho[k], em: L.size, u, L, g: L.glyphs[u.glyphs[0]], seed: R.seed, amp: R.amp * (extra.amt ?? 1),
      t, t0, d, dur: R.dur, lt: extra.lt ?? 0, step, r, rs: 2 * r - 1, dir: R.dir, hit: extra.hits ? extra.hits.has(k) : true, spec: R.spec
    }
    applyUnit(out, L, u, R.def.fn(a))
  }
}

/**
 * 每个字在时间 t（秒）的姿态（与 layout.glyphs 一一对应）。纯函数：同样的 (layout, anim, time) → 同样的结果。
 * - enter：单位 k 的局部进度 u_k = clamp((t − enterAt − d_k)/dur)；窗口之前显示预设的起始姿态（多数是隐藏）。
 * - exit：默认在片尾结束（exitAt 可覆盖）；窗口之后隐藏。错开默认 = 入场的一半，同顺序。
 * - hold：入场落地前 15% 开始渐入、退场时渐出（一段时间一个属性只有一个主人）。
 * - emphasis：at（默认 = 入场结束）起作用于带标记的字；装饰进度写在 pose.deco。
 */
export function textPoses(L: TextLayout, anim: TextAnim, time: { t: number; clipSec: number; enterAt?: number; exitAt?: number }): GlyphPose[] {
  const G = L.glyphs
  const out = G.map(() => identityPose())
  if (!G.length || !anim) return out
  const koma = anim.koma && anim.koma > 0 ? anim.koma : 0
  const t = koma ? Math.floor(time.t * koma + 1e-6) / koma : time.t
  const plan = planOf(L, anim, time.clipSec, time.enterAt ?? 0, time.exitAt)
  const step = Math.floor(t * 24 + 1e-6)
  if (plan.en) {
    evalPhase(out, L, plan.en, 'enter', t, plan.enterAt, step)
    if (plan.en.def === ENTER.typewriter && plan.en.spec.caret !== false) typeCaret(out, plan, t)
  }
  if (plan.em) {
    const R = plan.em
    const want = R.spec.span
    const anySpan = G.some((g) => g.span)
    const hits = new Set<number>()
    R.units.forEach((u, k) => {
      const hit = want === 'all' || !anySpan || u.glyphs.some((gi) => (want ? G[gi].span === want : G[gi].span !== undefined))
      if (hit) hits.add(k)
    })
    evalPhase(out, L, R, 'emphasis', t, typeof R.spec.at === 'number' ? R.spec.at : plan.enterEnd, step, { hits })
  }
  if (plan.ho) {
    const inTot = plan.en ? plan.en.total : 0
    const envIn = plan.en ? clamp01((t - (plan.enterAt + 0.85 * inTot)) / 0.25) : 1
    const exP = plan.ex ? clamp01((t - plan.exitStart) / Math.max(1e-6, plan.ex.total)) : 0
    const amt = envIn * (1 - exP)
    if (amt > 0) evalPhase(out, L, plan.ho, 'hold', t, plan.enterEnd, step, { amt, lt: t - plan.enterEnd })
  }
  if (plan.ex && t >= plan.exitStart) evalPhase(out, L, plan.ex, 'exit', t, plan.exitStart, step)
  applyTracking(out, L)
  return out
}

/** 打字机光标：打字时常亮，打完后 0.7 s 余弦闪烁，入场结束 0.8 s 后消失（caret:'keep' 常驻） */
function typeCaret(out: GlyphPose[], plan: AnimPlan, t: number): void {
  const R = plan.en
  if (!R || t < plan.enterAt) return
  let last = -1
  for (let k = 0; k < R.units.length; k += 1) if (t >= plan.enterAt + R.delay[k]) last = k
  if (last < 0) return
  const typingEnd = plan.enterAt + (R.delay[R.delay.length - 1] ?? 0) + 0.12
  let alpha = t <= typingEnd ? 1 : 0.5 + 0.5 * Math.cos((TAU * (t - typingEnd)) / 0.7)
  if (R.spec.caret !== 'keep' && t > plan.enterEnd + 0.8) alpha = 0
  if (alpha <= 0.003) return
  const u = R.units[last]
  out[u.glyphs[u.glyphs.length - 1]].caret = alpha
}

/** track（字距增量）累加到同一行后面的字；居中行两边对称展开、右对齐行向左展开 */
function applyTracking(out: GlyphPose[], L: TextLayout): void {
  if (!out.some((p) => p.track)) return
  for (const line of L.lines) {
    let cum = 0
    for (let gi = line.start; gi < line.end; gi += 1) {
      out[gi].dx += cum
      cum += out[gi].track ?? 0
    }
    const total = line.end > line.start ? cum - (out[line.end - 1].track ?? 0) : 0
    const shift = L.align === 'center' ? total / 2 : L.align === 'right' ? total : 0
    if (shift) for (let gi = line.start; gi < line.end; gi += 1) out[gi].dx -= shift
  }
}

// ── 校验（中文消息，AI 可以照着改） ──
function editDistance(a: string, b: string): number {
  const m = a.length
  const n = b.length
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array<number>(n).fill(0)])
  for (let j = 1; j <= n; j += 1) d[0][j] = j
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
  }
  return d[m][n]
}
function nearestNames(name: string, pool: readonly string[], count = 5): string[] {
  const low = name.toLowerCase()
  return [...pool]
    .map((p) => ({ p, d: editDistance(low, p.toLowerCase()) - (p.toLowerCase().includes(low) || low.includes(p.toLowerCase()) ? 2 : 0) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map((x) => x.p)
}

const PHASES: readonly PhaseName[] = ['enter', 'hold', 'exit', 'emphasis']
const UNIT_NAMES = ['char', 'charAll', 'word', 'line', 'all']

export function textAnimIssues(anim: unknown): string[] {
  const out: string[] = []
  if (anim === undefined || anim === null) return out
  if (typeof anim !== 'object' || Array.isArray(anim)) return ['文字动画应是对象 {enter, hold, exit, emphasis, koma}']
  const A = anim as Record<string, unknown>
  for (const k of Object.keys(A)) {
    if (!(PHASES as readonly string[]).includes(k) && k !== 'koma') out.push(`未知字段「${k}」：文字动画只支持 enter / hold / exit / emphasis / koma`)
  }
  for (const ph of PHASES) {
    const v = A[ph]
    if (v === undefined) continue
    if (!v || typeof v !== 'object' || Array.isArray(v)) {
      out.push(`${ph} 应写成对象，例如 {preset: "${Object.keys(CATALOG[ph])[0]}"}`)
      continue
    }
    const s = v as Record<string, unknown>
    if (typeof s.preset !== 'string') {
      out.push(`${ph}.preset 缺失，可选：${Object.keys(CATALOG[ph]).slice(0, 14).join(' / ')} …`)
      continue
    }
    if (!presetOf(ph, s.preset)) {
      const pool = [...Object.keys(CATALOG[ph]), ...Object.keys(PRESET_ALIAS[ph])]
      out.push(`${ph}.preset「${s.preset}」不存在，最接近的：${nearestNames(s.preset, pool).join(' / ')}`)
    }
    if (s.unit !== undefined && !UNIT_NAMES.includes(String(s.unit))) out.push(`${ph}.unit「${String(s.unit)}」无效：只能是 char / word / line / all（charAll = 含空格）`)
    if (s.stagger !== undefined) {
      if (typeof s.stagger === 'number') {
        if (!(s.stagger >= 0 && s.stagger <= 2)) out.push(`${ph}.stagger 是相邻单位之间的秒数，应在 0..2（常用 字 0.03–0.05、词 0.08–0.12）`)
      } else if (!s.stagger || typeof s.stagger !== 'object') out.push(`${ph}.stagger 应是秒数或 {each, amount, from, ease}`)
      else {
        const st = s.stagger as Record<string, unknown>
        if (st.ease !== undefined) {
          const m = easeCheck(st.ease)
          if (m) out.push(`${ph}.stagger.ease：${m}`)
        }
        if (st.from !== undefined) orderIssue(`${ph}.stagger.from`, st.from, out)
      }
    }
    if (s.order !== undefined) orderIssue(`${ph}.order`, s.order, out)
    if (s.dur !== undefined && !(typeof s.dur === 'number' && s.dur > 0 && s.dur <= 30)) out.push(`${ph}.dur 是每个单位的秒数，应在 (0, 30]`)
    if (s.ease !== undefined) {
      const m = easeCheck(s.ease)
      if (m) out.push(`${ph}.ease：${m}`)
    }
    if (s.amp !== undefined && !(typeof s.amp === 'number' && s.amp >= 0 && s.amp <= 3)) out.push(`${ph}.amp 应在 0..3（停留循环常用 0.3–1）`)
    if (s.at !== undefined && !(typeof s.at === 'number' && s.at >= 0)) out.push(`${ph}.at 是开始时间（秒，≥ 0）`)
    if (s.span !== undefined && !['accent', 'marker', 'underline', 'all'].includes(String(s.span))) out.push(`${ph}.span 只能是 accent / marker / underline / all`)
  }
  if (A.koma !== undefined && !(A.koma === 0 || A.koma === 8 || A.koma === 12)) out.push('koma 只能是 0 / 8 / 12（一拍三 / 一拍二的步进时间）')
  return out
}

function orderIssue(path: string, v: unknown, out: string[]): void {
  if (typeof v === 'number' && Number.isFinite(v)) return
  const s = String(v)
  if (TEXT_ORDERS[s as TextOrder] || ORDER_ALIAS[s]) return
  out.push(`${path}「${s}」不是有效顺序，可选：${Object.keys(TEXT_ORDERS).join(' / ')} 或起点下标`)
}

// ════════════════════════════════════════════════════════════════════
// 绘制
// ════════════════════════════════════════════════════════════════════

export interface TextPaint {
  fill: string | CanvasGradient
  stroke?: string
  /** 描边的 canvas lineWidth（px）。默认画在填充下面（strokeFirst），可见边宽 ≈ strokeWidth/2 */
  strokeWidth?: number
  /** under（默认，字幕粗描边不吃字心）/ over（细描边压在字上） */
  strokeMode?: 'under' | 'over'
  /** 阴影（canvas 阴影，单位是设备像素，不随变换缩放） */
  shadow?: { color: string; blur: number; x?: number; y?: number }
  /** **重点** 的颜色，也是 accent 混色 / 下划线 / 圈 / 框的默认色 */
  accent?: string
  /** ==荧光笔== 底色（默认 accent 35% 不透明） */
  marker?: string
  /** __下划线__ 颜色（默认 accent） */
  underline?: string
  caret?: string
  /** RGB 分离重影两色 */
  ghostColors?: [string, string]
}
const DEFAULT_ACCENT = '#FFD23F'

interface Piece {
  spanId: number
  kind: SpanKind
  g0: number
  g1: number
}
const pieceCache = new WeakMap<TextLayout, Piece[]>()
/** 标记在每一行上的连续片段（一个标记跨行时每行一段） */
function spanPieces(L: TextLayout): Piece[] {
  const hit = pieceCache.get(L)
  if (hit) return hit
  const out: Piece[] = []
  let cur: Piece | null = null
  for (const g of L.glyphs) {
    if (g.spanId === undefined || !g.span) {
      cur = null
      continue
    }
    if (cur && cur.spanId === g.spanId && L.glyphs[cur.g1].line === g.line) cur.g1 = g.i
    else {
      cur = { spanId: g.spanId, kind: g.span, g0: g.i, g1: g.i }
      out.push(cur)
    }
  }
  // 片段两头的空格不算
  for (const p of out) {
    while (p.g1 > p.g0 && L.glyphs[p.g1].isSpace) p.g1 -= 1
    while (p.g0 < p.g1 && L.glyphs[p.g0].isSpace) p.g0 += 1
  }
  pieceCache.set(L, out)
  return out
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/** 标记装饰：荧光笔 / 下划线画在字下面，圈 / 框 / 删除线 / 着重号 / 放射线画在字上面 */
function drawDecos(ctx: CanvasRenderingContext2D, L: TextLayout, paint: TextPaint, poses: readonly GlyphPose[] | undefined, layer: 'under' | 'over', base: DOMMatrix, baseAlpha: number): void {
  const G = L.glyphs
  const em = L.size
  const accent = paint.accent ?? DEFAULT_ACCENT
  for (const pc of spanPieces(L)) {
    let kind: string = pc.kind
    let uMax = 0
    let anyDeco = false
    let alpha = 0
    let cnt = 0
    let dx = 0
    let dy = 0
    for (let gi = pc.g0; gi <= pc.g1; gi += 1) {
      const p = poses?.[gi]
      if (p?.decoKind) kind = p.decoKind
      if (p?.deco !== undefined) {
        anyDeco = true
        uMax = Math.max(uMax, p.deco)
      }
      if (G[gi].isSpace) continue
      cnt += 1
      alpha += p ? (p.hide ? 0 : clamp01(p.opacity)) : 1
      dx += p ? p.dx : 0
      dy += p ? p.dy : 0
    }
    if (kind === 'accent') continue
    const u = anyDeco ? clamp01(uMax) : 1
    const a = cnt ? alpha / cnt : 1
    if (u <= 0.001 || a <= 0.003) continue
    const under = kind === 'marker' || kind === 'underline'
    if ((layer === 'under') !== under) continue
    const g0 = G[pc.g0]
    const g1 = G[pc.g1]
    const x0 = g0.x + (cnt ? dx / cnt : 0)
    const w = g1.x + g1.w - g0.x
    const y = g0.y + (cnt ? dy / cnt : 0)
    const cy = y - 0.38 * em
    const color = kind === 'marker' ? (paint.marker ?? withAlpha(accent, 0.35)) : kind === 'underline' ? (paint.underline ?? accent) : accent
    ctx.setTransform(base)
    ctx.globalAlpha = baseAlpha * a
    ctx.fillStyle = color
    ctx.strokeStyle = color
    ctx.lineCap = 'round'
    ctx.setLineDash([])
    ctx.beginPath()
    switch (kind) {
      case 'marker':
        roundRectPath(ctx, x0 - 0.08 * em, y - 0.9 * em, (w + 0.16 * em) * u, 1.08 * em, 0.04 * em)
        ctx.fill()
        break
      case 'underline': {
        const th = Math.max(1.5, 0.06 * em)
        roundRectPath(ctx, x0, y + 0.2 * em - th / 2, Math.max(th, w * u), th, th / 2)
        ctx.fill()
        break
      }
      case 'strike':
        ctx.lineWidth = Math.max(1.5, 0.07 * em)
        ctx.moveTo(x0 - 0.05 * em, cy)
        ctx.lineTo(x0 - 0.05 * em + (w + 0.1 * em) * u, cy)
        ctx.stroke()
        break
      case 'circle': {
        ctx.lineWidth = Math.max(2, 0.06 * em)
        const rx = 0.65 * w + 0.15 * em
        const ry = 0.8 * em
        ctx.ellipse(x0 + w / 2, cy, rx, ry, -3 * DEG, -Math.PI / 2, -Math.PI / 2 + TAU * 1.04 * u)
        ctx.stroke()
        break
      }
      case 'box': {
        ctx.lineWidth = Math.max(2, 0.05 * em)
        const bw = w + 0.24 * em
        const bh = 1.2 * em
        const per = 2 * (bw + bh)
        ctx.setLineDash([per * u, per])
        ctx.rect(x0 - 0.12 * em, y - 0.95 * em, bw, bh)
        ctx.stroke()
        ctx.setLineDash([])
        break
      }
      case 'dots':
        for (let gi = pc.g0; gi <= pc.g1; gi += 1) {
          const g = G[gi]
          if (g.isSpace) continue
          ctx.moveTo(g.x + g.w / 2 + 0.06 * em * u, y - 1.06 * em)
          ctx.arc(g.x + g.w / 2, y - 1.06 * em, 0.06 * em * u, 0, TAU)
        }
        ctx.fill()
        break
      case 'burst': {
        ctx.lineWidth = Math.max(1.5, 0.05 * em)
        const cx = x0 + w / 2
        const r0 = Math.max(w / 2, 0.5 * em) + 0.2 * em
        for (let i = 0; i < 12; i += 1) {
          const ang = i * 30 * DEG - Math.PI / 2
          const len = (0.5 + 0.5 * rand(pc.spanId, i, 21)) * em * u
          ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 * 0.75)
          ctx.lineTo(cx + Math.cos(ang) * (r0 + len), cy + Math.sin(ang) * (r0 + len) * 0.75)
        }
        ctx.stroke()
        break
      }
      default:
        break
    }
  }
}

function glyphTransform(ctx: CanvasRenderingContext2D, L: TextLayout, g: Glyph, p: GlyphPose): void {
  const sx = p.scaleX * squash(p.rotY)
  const sy = p.scaleY * squash(p.rotX)
  if (p.rotate === 0 && p.skewX === 0 && sx === 1 && sy === 1) {
    if (p.dx || p.dy) ctx.translate(p.dx, p.dy)
    return
  }
  const ax = g.x + g.w * 0.5
  const ay = g.y - L.asc + (L.asc + L.desc) * 0.55
  ctx.translate(ax + p.dx, ay + p.dy)
  if (p.rotate) ctx.rotate(p.rotate)
  if (p.skewX) ctx.transform(1, 0, Math.tan(p.skewX), 1, 0, 0)
  ctx.scale(Math.abs(sx) < 1e-4 ? 1e-4 : sx, Math.abs(sy) < 1e-4 ? 1e-4 : sy)
  ctx.translate(-ax, -ay)
}

function setShadow(ctx: CanvasRenderingContext2D, s: TextPaint['shadow'] | null): void {
  if (s) {
    ctx.shadowColor = s.color
    ctx.shadowBlur = Math.max(0, s.blur)
    ctx.shadowOffsetX = s.x ?? 0
    ctx.shadowOffsetY = s.y ?? 0
  } else ctx.shadowColor = 'rgba(0,0,0,0)'
}

/** 一个字（或一串字）按 paint 画：描边在下（默认）→ 填充 → 描边在上（over） */
function paintString(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, fill: string | CanvasGradient, paint: TextPaint): void {
  const sw = paint.stroke && paint.strokeWidth && paint.strokeWidth > 0 ? paint.strokeWidth : 0
  const over = paint.strokeMode === 'over'
  if (sw && !over) {
    ctx.lineWidth = sw
    ctx.strokeStyle = paint.stroke as string
    setShadow(ctx, paint.shadow ?? null)
    ctx.strokeText(s, x, y)
    setShadow(ctx, null)
  } else setShadow(ctx, paint.shadow ?? null)
  ctx.fillStyle = fill
  ctx.fillText(s, x, y)
  if (sw && over) {
    setShadow(ctx, null)
    ctx.lineWidth = sw
    ctx.strokeStyle = paint.stroke as string
    ctx.strokeText(s, x, y)
  }
  setShadow(ctx, null)
}

function glyphFill(g: Glyph, p: GlyphPose | undefined, paint: TextPaint): string | CanvasGradient {
  const accent = paint.accent ?? DEFAULT_ACCENT
  let fill: string | CanvasGradient = p?.color ?? (g.span === 'accent' ? accent : paint.fill)
  if (typeof fill === 'string' && p) {
    if (p.accent && p.accent > 0.004) fill = mixColor(fill, accent, clamp01(p.accent))
    const b = p.brightness
    if (b !== undefined && Math.abs(b - 1) > 0.004) fill = b > 1 ? mixColor(fill, '#ffffff', clamp01((b - 1) / 2)) : mixColor(fill, '#000000', clamp01(1 - b))
  }
  return fill
}

/**
 * 画一个排好的文字块（原点 = 块中心，在 ctx 当前变换下）。poses 与 glyphs 一一对应（可省略 = 静态）。
 * 顺序：荧光笔 / 下划线 → 每个字（拖影 → RGB 重影 → 描边 → 填充 → 光标）→ 圈 / 框 / 删除线 / 着重号 / 放射线。
 * 渐变填充在版式坐标里建（整块共用一个渐变），字有姿态时渐变跟着字走。
 */
export function drawTextLayout(ctx: CanvasRenderingContext2D, layout: TextLayout, paint: TextPaint, poses?: readonly GlyphPose[]): void {
  const G = layout.glyphs
  if (!G.length) return
  ctx.save()
  try {
    const base = ctx.getTransform()
    const baseAlpha = ctx.globalAlpha
    const baseFilter = ctx.filter
    const baseComp = ctx.globalCompositeOperation
    const em = layout.size
    ctx.font = layout.font
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
    ctx.miterLimit = 2
    drawDecos(ctx, layout, paint, poses, 'under', base, baseAlpha)
    let curFilter = baseFilter
    const ghosts = paint.ghostColors ?? ['#ff2bd6', '#00f0ff']
    for (let i = 0; i < G.length; i += 1) {
      const g = G[i]
      if (g.isSpace) continue
      const p = poses?.[i]
      if (p && (p.hide || p.opacity < 0.003 || Math.abs(p.scaleX * p.scaleY) < 1.6e-5)) continue
      const alpha = baseAlpha * (p ? clamp01(p.opacity) : 1)
      const clip = p?.clip
      const clipped = !!p && (p.mask === true || (clip !== undefined && clip < 0.999))
      if (clipped && clip !== undefined && clip <= 0.001) continue
      ctx.setTransform(base)
      if (clipped && p) {
        ctx.save()
        const top = g.y - layout.asc - 0.1 * em
        const h = layout.asc + layout.desc + 0.2 * em
        if (p.mask) {
          ctx.beginPath()
          ctx.rect(g.x - 0.3 * em, top, g.w + 0.6 * em, h)
          ctx.clip()
        }
        if (clip !== undefined && clip < 0.999) {
          ctx.beginPath()
          ctx.rect(g.x - 0.02 * em, top - 0.5 * em, (g.w + 0.04 * em) * clip, h + em)
          ctx.clip()
        }
      }
      if (p) glyphTransform(ctx, layout, g, p)
      const blur = p ? p.blur : 0
      const want = blur > 0.3 ? `blur(${Math.round(blur * 4) / 4}px)` : baseFilter
      if (want !== curFilter) {
        ctx.filter = want
        curFilter = want
      }
      const ch = p?.ch ?? g.ch
      const x = p?.ch !== undefined && p.ch !== g.ch ? g.x + (g.w - measureAdvance(layout.font, ch)) / 2 : g.x + g.ox
      const fill = glyphFill(g, p, paint)
      if (p?.trail && p.trail.n > 0 && p.trail.alpha > 0.003) {
        const tr = p.trail
        ctx.fillStyle = fill
        for (let m = tr.n; m >= 1; m -= 1) {
          ctx.globalAlpha = alpha * tr.alpha * (1 - m / (tr.n + 1))
          ctx.fillText(ch, x + (tr.dx * m) / tr.n, g.y + (tr.dy * m) / tr.n)
        }
      }
      if (p?.rgb && Math.abs(p.rgb) > 0.3) {
        ctx.globalAlpha = alpha * 0.8
        ctx.globalCompositeOperation = 'screen'
        ctx.fillStyle = ghosts[0]
        ctx.fillText(ch, x - p.rgb, g.y)
        ctx.fillStyle = ghosts[1]
        ctx.fillText(ch, x + p.rgb, g.y)
        ctx.globalCompositeOperation = baseComp
      }
      ctx.globalAlpha = alpha
      paintString(ctx, ch, x, g.y, fill, paint)
      if (p?.caret && p.caret > 0.003) {
        ctx.globalAlpha = baseAlpha * clamp01(p.caret)
        ctx.fillStyle = paint.caret ?? (typeof paint.fill === 'string' ? paint.fill : '#ffffff')
        ctx.fillRect(g.x + g.w + 0.05 * em, g.y - 0.82 * em, Math.max(1, 0.06 * em), 0.92 * em)
      }
      if (clipped) {
        ctx.restore()
        curFilter = ctx.filter
      }
    }
    ctx.filter = baseFilter
    drawDecos(ctx, layout, paint, poses, 'over', base, baseAlpha)
  } finally {
    ctx.restore()
  }
}

// ════════════════════════════════════════════════════════════════════
// 3.5 特效：乱码 / 打字机文字、滚轮数字
// ════════════════════════════════════════════════════════════════════

/** 乱码解码后的字符串：u 0..1，字 k 在 u ≥ 0.25 + 0.75·k/(n−1) 时定格；中文从自身的汉字里挑 */
export function scrambleText(text: string, u: number, seed: number, charset?: string): string {
  const q = clamp01(u)
  if (q >= 1) return text
  const gs = graphemes(text)
  const sets = scrambleSets(text, charset)
  const n = gs.filter((g) => /\S/.test(g)).length
  const j = Math.floor(q * 40)
  let ord = 0
  return gs
    .map((g, k) => {
      if (!/\S/.test(g)) return g
      const rho = n > 1 ? ord / (n - 1) : 0
      ord += 1
      if (q >= 0.25 + 0.75 * rho) return g
      const set = RE_WIDE.test(g) ? sets.wide : sets.narrow
      return set[Math.floor(rand(seed, k, j + 1000) * set.length) % set.length]
    })
    .join('')
}

/** 打字机可见前缀：u 0..1；中文每字 1 份、拉丁 0.67 份，逗号后停 2.8 份、句号后停 5 份（≈ 0.25 s / 0.45 s @0.09 s/字） */
export function typewriterText(text: string, u: number): string {
  const gs = graphemes(text)
  if (!gs.length) return ''
  const ends: number[] = []
  let acc = 0
  for (const g of gs) {
    const c = breakClassOf(g)
    acc += c === 'SP' ? 0.4 : c === 'ID' ? 1 : 0.67
    ends.push(acc)
    if (SENT_END.has(g)) acc += 5
    else if (CLAUSE_END.has(g)) acc += 2.8
  }
  const total = ends[ends.length - 1]
  const at = clamp01(u) * total
  let n = 0
  while (n < ends.length && ends[n] <= at + 1e-9) n += 1
  return gs.slice(0, n).join('')
}

/**
 * 滚轮数字（机械进位里程表）：text = 格式化好的终值（如 "12,800" "¥1.28万"），u = 进度 0..1（调用方先缓动）。
 * 数字按等宽格居中（Canvas 没有 tabular-nums），分隔符 / 前后缀用自然宽度，整体宽度不抖。
 * odometer：第 k 列只在低一列 9→0 时滚动（14 counter 闭式解）；roll：每位独立从 0 滚到目标位，低位先走。
 * 原点 = 块中心（align 默认 center）。
 */
export function drawOdometer(
  ctx: CanvasRenderingContext2D,
  text: string,
  u: number,
  style: TextStyle,
  paint: TextPaint,
  o: { seed?: number; mode?: 'odometer' | 'roll' } = {}
): void {
  const gs = graphemes(text)
  if (!gs.length) return
  const font = fontCss({ size: style.size, family: style.family, weight: style.weight, italic: style.italic })
  const em = style.size
  const isD = (g: string): boolean => g.length === 1 && g >= '0' && g <= '9'
  let cellW = 0
  for (let d = 0; d <= 9; d += 1) cellW = Math.max(cellW, measureAdvance(font, String(d)))
  const ls = (style.letterSpacing ?? 0) * em
  const widths = gs.map((g) => (isD(g) ? cellW : measureAdvance(font, g)))
  const total = widths.reduce((s, w) => s + w, 0) + ls * Math.max(0, gs.length - 1)
  const align = style.align ?? 'center'
  let x = align === 'left' ? 0 : align === 'right' ? -total : -total / 2
  const fm = fontMetrics(font)
  const LH = (style.lineHeight ?? 1.25) * em
  const y = -LH / 2 + fm.emAscent + (LH - (fm.emAscent + fm.emDescent)) / 2
  const digitPos: number[] = []
  gs.forEach((g, i) => {
    if (isD(g)) digitPos.push(i)
  })
  const nd = digitPos.length
  const q = clamp01(u)
  let V = 0
  for (const i of digitPos) V = V * 10 + Number(gs[i])
  const v = V * q
  const seed = o.seed ?? 0
  // 每列的显示进度 / 不透明度（odometer 的前导零列在数值够大之前淡出；夹在数字之间的分隔符跟随左边那一列）
  const colAlpha: number[] = []
  const colPos: number[] = []
  digitPos.forEach((i, p) => {
    const k = nd - 1 - p
    const dg = Number(gs[i])
    let pos: number
    let alpha = 1
    if (q >= 1) pos = dg
    else if (o.mode === 'roll') {
      const s0 = nd > 1 ? (0.25 * k) / (nd - 1) : 0
      const turns = 1 + Math.floor(rand(seed, p, 31) * 2)
      pos = (dg + 10 * turns) * outCubic(clamp01((q - s0) / (1 - s0)))
    } else {
      const pk = Math.pow(10, k)
      pos = k === 0 ? v % 10 : (Math.floor(v / pk) % 10) + clamp01(((v % pk) - (pk - pk / 10)) / (pk / 10))
      if (k > 0) alpha = clamp01((v - 0.8 * pk) / (0.2 * pk))
    }
    colPos.push(pos)
    colAlpha.push(alpha)
  })
  // 滚动窗口以数字墨迹中心（基线上方 ≈ 0.36em）为中心，高 = 行高
  const yc = y - 0.36 * em
  ctx.save()
  try {
    ctx.font = font
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
    ctx.miterLimit = 2
    const baseAlpha = ctx.globalAlpha
    let seenDigit = -1
    gs.forEach((g, i) => {
      const w = widths[i]
      if (!isD(g)) {
        const between = seenDigit >= 0 && seenDigit < nd - 1
        const a = between ? colAlpha[seenDigit] : 1
        if (a > 0.003) {
          ctx.globalAlpha = baseAlpha * a
          paintString(ctx, g, x, y, paint.fill, paint)
          ctx.globalAlpha = baseAlpha
        }
      } else {
        const p = digitPos.indexOf(i)
        seenDigit = p
        const pos = colPos[p]
        const alpha = colAlpha[p]
        if (alpha > 0.003) {
          const d0 = ((Math.floor(pos) % 10) + 10) % 10
          const frac = pos - Math.floor(pos)
          ctx.save()
          ctx.beginPath()
          ctx.rect(x - 0.05 * em, yc - LH / 2, w + 0.1 * em, LH)
          ctx.clip()
          ctx.globalAlpha = baseAlpha * alpha
          const dx = (w - measureAdvance(font, String(d0))) / 2
          paintString(ctx, String(d0), x + dx, y - frac * LH, paint.fill, paint)
          if (frac > 0.001) {
            const d1 = (d0 + 1) % 10
            paintString(ctx, String(d1), x + (w - measureAdvance(font, String(d1))) / 2, y + (1 - frac) * LH, paint.fill, paint)
          }
          ctx.restore()
        }
      }
      x += w + ls
    })
  } finally {
    ctx.restore()
  }
}

// ════════════════════════════════════════════════════════════════════
// 1.9 路径文字
// ════════════════════════════════════════════════════════════════════

export interface PathGlyph {
  ch: string
  k: number
  /** 字格中心落在路径上的点（基线在路径上） */
  x: number
  y: number
  /** 弧度 */
  angle: number
  w: number
  visible: boolean
}

export interface TextPathOpts {
  /** 起点偏移（px，弧长）；做跑马灯就让它随时间变 */
  startOffset?: number
  align?: 'left' | 'center' | 'right' | 'justify'
  /** chord（默认，弦角更平滑）/ tangent / none */
  rotate?: 'chord' | 'tangent' | 'none'
  /** 字距 em */
  letterSpacing?: number
  /** 基线相对路径向上偏移 px */
  baselineShift?: number
  /** 闭合路径：超出长度回绕（环形徽章 / 跑马灯）；开放路径超出部分隐藏 */
  loop?: boolean
}

/** 路径文字的每字放置（konva TextPath：字格中点取位置，弦角取方向） */
export function pathGlyphs(text: string, sampler: PathSampler, style: TextStyle, o: TextPathOpts = {}): PathGlyph[] {
  const font = fontCss({ size: style.size, family: style.family, weight: style.weight, italic: style.italic })
  const em = style.size
  const gs = graphemes(text.replace(/\s*\n\s*/g, ' '))
  const n = gs.length
  const ls = (o.letterSpacing ?? style.letterSpacing ?? 0) * em
  const adv = gs.map((g) => measureAdvance(font, g))
  const kern = gs.map((g, i) => {
    if (i >= n - 1) return 0
    const b = gs[i + 1]
    if (RE_WIDE.test(g) && RE_WIDE.test(b)) return 0
    return measureAdvance(font, g + b) - adv[i] - measureAdvance(font, b)
  })
  let sw = 0
  for (let i = 0; i < n; i += 1) sw += adv[i] + (i < n - 1 ? kern[i] + ls : 0)
  const Lp = Math.max(1e-6, sampler.length)
  const align = o.align ?? 'left'
  let start = o.startOffset ?? 0
  if (align === 'center') start += (Lp - sw) / 2
  else if (align === 'right') start += Lp - sw
  const extra = align === 'justify' && n > 1 ? (Lp - sw) / (n - 1) : 0
  const wrap = (s: number): number => (((s % Lp) + Lp) % Lp)
  const shift = o.baselineShift ?? 0
  const out: PathGlyph[] = []
  let x = 0
  for (let i = 0; i < n; i += 1) {
    const s0 = start + x
    const s1 = s0 + adv[i]
    const mid = (s0 + s1) / 2
    const visible = o.loop ? true : mid >= 0 && mid <= Lp
    const p = sampler.at(o.loop ? wrap(mid) : mid)
    let angle = 0
    if (o.rotate === 'tangent') angle = p.angle
    else if (o.rotate !== 'none') {
      const a = sampler.at(o.loop ? wrap(s0) : s0)
      const b = sampler.at(o.loop ? wrap(s1) : s1)
      angle = Math.hypot(b.x - a.x, b.y - a.y) > 1e-6 && Math.abs(s1 - s0) < Lp / 2 ? Math.atan2(b.y - a.y, b.x - a.x) : p.angle
    }
    out.push({ ch: gs[i], k: i, x: p.x + Math.sin(angle) * shift, y: p.y - Math.cos(angle) * shift, angle, w: adv[i], visible: visible && /\S/.test(gs[i]) })
    x += adv[i] + (i < n - 1 ? kern[i] + ls + extra : 0)
  }
  return out
}

/** 沿路径画文字（PathSampler 来自 path.ts measurePath 或任何按弧长取样的对象）；poses 按字序（可省略） */
export function textOnPath(
  ctx: CanvasRenderingContext2D,
  text: string,
  sampler: PathSampler,
  style: TextStyle,
  paint: TextPaint,
  o: TextPathOpts = {},
  poses?: readonly GlyphPose[]
): void {
  const PG = pathGlyphs(text, sampler, style, o)
  if (!PG.length) return
  const em = style.size
  ctx.save()
  try {
    const base = ctx.getTransform()
    const baseAlpha = ctx.globalAlpha
    ctx.font = fontCss({ size: style.size, family: style.family, weight: style.weight, italic: style.italic })
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.lineJoin = 'round'
    ctx.miterLimit = 2
    for (const pg of PG) {
      if (!pg.visible) continue
      const p = poses?.[pg.k]
      if (p && (p.hide || p.opacity < 0.003)) continue
      ctx.setTransform(base)
      ctx.translate(pg.x, pg.y)
      ctx.rotate(pg.angle)
      if (p) {
        ctx.translate(p.dx, p.dy - 0.35 * em)
        if (p.rotate) ctx.rotate(p.rotate)
        ctx.scale(p.scaleX * squash(p.rotY) || 1e-4, p.scaleY * squash(p.rotX) || 1e-4)
        ctx.translate(0, 0.35 * em)
      }
      ctx.globalAlpha = baseAlpha * (p ? clamp01(p.opacity) : 1)
      let fill: string | CanvasGradient = p?.color ?? paint.fill
      if (typeof fill === 'string' && p?.accent) fill = mixColor(fill, paint.accent ?? DEFAULT_ACCENT, clamp01(p.accent))
      paintString(ctx, p?.ch ?? pg.ch, -pg.w / 2, 0, fill, paint)
    }
  } finally {
    ctx.restore()
  }
}

// ════════════════════════════════════════════════════════════════════
// 4 口播字幕：分页 + 当前词包络
// ════════════════════════════════════════════════════════════════════

export interface CaptionWord {
  text: string
  /** 秒（相对片段） */
  start: number
  end: number
  /** 0..1 响度（可选） */
  rms?: number
}
export interface CaptionPage {
  words: CaptionWord[]
  text: string
  /** 第一个词开始 / 最后一个词结束 */
  start: number
  end: number
  /** 页面显示窗口：in = 首词 − 0.08 s；out = min(下一页 in − 0.05, 末词 + 0.6) */
  inT: number
  outT: number
}
export interface CaptionPageOpts {
  /** 每行字数（9:16 → 12，16:9 → 18），默认 12 */
  charsPerLine?: number
  maxLines?: number
  /** 每页最多字数，默认 charsPerLine × maxLines */
  maxChars?: number
  /** 拉丁词每页最多词数，默认 6 */
  maxWords?: number
  /** 每页最长跨度（秒），默认 2.5 */
  maxSpan?: number
  /** 页最短时长（秒），默认 0.5 */
  minPage?: number
  /** 停顿 ≥ pause 秒换页，默认 0.5；逗号后停顿 ≥ commaPause 换页，默认 0.25 */
  pause?: number
  commaPause?: number
}
const DISCOURSE = ['但是', '所以', '然后', '因为', '其实', '而且', '那么', '首先', '其次', '最后', '另外']

const capCount = (s: string): number => {
  let n = 0
  for (const g of graphemes(s)) {
    const c = breakClassOf(g)
    if (c === 'SP' || c === 'CL' || c === 'EX' || c === 'IS') continue
    n += c === 'ID' ? 1 : 0.5
  }
  return n
}
const joinWords = (ws: readonly CaptionWord[]): string =>
  ws.reduce((s, w) => {
    const t = w.text.trim()
    if (!s) return t
    const a = s[s.length - 1]
    return /[A-Za-z0-9]/.test(a) && /^[A-Za-z0-9]/.test(t) ? `${s} ${t}` : s + t
  }, '')

/**
 * 口播字幕分页（remotion createTikTokStyleCaptions + hyperframes 分组 + JIZURA 规则合并）：
 * 停顿 ≥ 0.5 s、句末标点、逗号后停顿 ≥ 0.25 s、话语重置词（但是 所以 然后…）、超字数 / 超词数 / 跨度 > 2.5 s 时换页；
 * 太短的页（< 2 词或 < 0.5 s）并入前一页。
 */
export function captionPages(words: readonly CaptionWord[], o: CaptionPageOpts = {}): CaptionPage[] {
  const perLine = o.charsPerLine ?? 12
  const maxChars = o.maxChars ?? perLine * (o.maxLines ?? 2)
  const maxWords = o.maxWords ?? 6
  const maxSpan = o.maxSpan ?? 2.5
  const minPage = o.minPage ?? 0.5
  const pause = o.pause ?? 0.5
  const commaPause = o.commaPause ?? 0.25
  const ws = words.filter((w) => w && typeof w.text === 'string' && w.text.trim() && Number.isFinite(w.start) && Number.isFinite(w.end))
  const groups: CaptionWord[][] = []
  let cur: CaptionWord[] = []
  let chars = 0
  for (let i = 0; i < ws.length; i += 1) {
    const w = ws[i]
    const prev = ws[i - 1]
    if (cur.length && prev) {
      const gap = w.start - prev.end
      const pt = prev.text.trim()
      const wc = capCount(w.text)
      const latin = /^[A-Za-z]/.test(w.text.trim())
      const brk =
        gap >= pause ||
        /[。！？!?…]$/.test(pt) ||
        (/[，、；,;]$/.test(pt) && gap >= commaPause) ||
        DISCOURSE.some((d) => w.text.trim().startsWith(d)) ||
        chars + wc > maxChars ||
        (latin && cur.length + 1 > maxWords) ||
        w.end - cur[0].start > maxSpan
      if (brk) {
        groups.push(cur)
        cur = []
        chars = 0
      }
    }
    cur.push(w)
    chars += capCount(w.text)
  }
  if (cur.length) groups.push(cur)
  // 太短的页并入前一页（前一页不存在时并入后一页）
  const merged: CaptionWord[][] = []
  for (const g of groups) {
    const short = g.length < 2 || g[g.length - 1].end - g[0].start < minPage
    const prev = merged[merged.length - 1]
    if (short && prev && capCount(joinWords([...prev, ...g])) <= maxChars * 1.25) prev.push(...g)
    else merged.push([...g])
  }
  if (merged.length > 1) {
    const f = merged[0]
    if ((f.length < 2 || f[f.length - 1].end - f[0].start < minPage) && capCount(joinWords([...f, ...merged[1]])) <= maxChars * 1.25) {
      merged[1] = [...f, ...merged[1]]
      merged.shift()
    }
  }
  const pages: CaptionPage[] = merged.map((g) => ({
    words: g, text: joinWords(g), start: g[0].start, end: g[g.length - 1].end, inT: Math.max(0, g[0].start - 0.08), outT: g[g.length - 1].end + 0.6
  }))
  for (let i = 0; i + 1 < pages.length; i += 1) pages[i].outT = Math.max(pages[i].end, Math.min(pages[i].outT, pages[i + 1].inT - 0.05))
  return pages
}

/**
 * 当前词包络（hyperframes asr-keyword-glow）：词开始前 0，attack 内升到 1，词结束后 release 内降到 rest。
 * 同一个包络驱动颜色 / 放大 / 发光（karaoke 用 rest 0.1）。
 */
export function activeWordEnvelope(t: number, word: { start: number; end: number }, o: { attack?: number; release?: number; rest?: number } = {}): number {
  const A = Math.max(1e-3, o.attack ?? 0.12)
  const R = Math.max(1e-3, o.release ?? 0.3)
  const rest = o.rest ?? 0.25
  if (t < word.start) return 0
  if (t < word.end) return Math.min((t - word.start) / A, 1)
  if (t < word.end + R) return 1 - ((t - word.end) / R) * (1 - rest)
  return rest
}

/** 页内当前词下标（最后一个 start ≤ t 的词；都没开始 = −1） */
export function activeWordIndex(t: number, words: readonly { start: number }[]): number {
  let lo = 0
  let hi = words.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (words[mid].start <= t) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}
