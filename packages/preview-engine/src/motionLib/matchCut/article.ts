import type { MotionParamDef } from '../../motionParams'
import { E, P, clamp, fam, hash, luma, rgba, rng, type M, type Fam } from '../kit'
import { flow, fontOf, setLS, textW, toneColor, type C, type Flow } from './layout'
import { capturingPaint, paintSection } from '../../paintObjects'
import { ARTICLE_MIXES, hasArticleLayers, type MatchCutTimeline } from './schedule'
import type { Pool } from './pool'
import { editArticles } from './articleCopy'

const article = (s: MotionParamDef): MotionParamDef => ({ ...s, when: [{ key: 'mix', is: ARTICLE_MIXES }] })
const browser = (s: MotionParamDef): MotionParamDef => ({ ...s, when: [{ key: 'mix', is: ['browser'] }] })
export const articleParams = [
  article(P.num('fisheye', '鱼眼强度', 0.52, 0, 1, 0.01)),
  article(P.num('edgeBlur', '边缘虚化（1080p 像素）', 3.6, 0, 12, 0.1)),
  { ...article(P.num('clearRadius', '清晰区半径', 0.21, 0.08, 0.5, 0.01)), when: [{ key: 'mix', is: ARTICLE_MIXES }, { key: 'edgeBlur', not: [0] }] },
  browser(P.text('browserHost', '地址栏域名（留空自动换站）', '')),
  browser(P.num('barSize', '浏览器工具栏大小', 1, 0.75, 1.25, 0.05)),
  browser(P.pick('findBar', '页内查找框', 'show', [['show', '显示'], ['hide', '隐藏']])),
  article(P.text('headlines', '每篇标题（依次用 | 分隔）', '')),
  article(P.text('copy', '含关键词的整篇正文（依次用 | 分隔）', '')),
  article(P.text('folio', '刊头或资料库名', '影像手记')),
  article(P.num('density', '文章字号倍率', 1, 0.65, 1.6, 0.05)),
  article(P.num('focus', '正文淡化', 0.24, 0, 0.85, 0.01)),
  {
    ...article(P.num('pen', '标记粗细', 1, 0.35, 2, 0.05)),
    when: [
      { key: 'mix', is: ARTICLE_MIXES },
      { key: 'mark', not: ['none', 'ink'] }
    ]
  }
]
const entries = (s: string) =>
  s.split(/[|\n]/).map((x) => x.trim()).filter(Boolean)
const num = (n: number) => String(n).padStart(2, '0')
const em = 64

// 首选在原文中定位，不拆句、不重复插入。兼容旧工程分别传 lines 和无关键词正文的用法。
function source(m: M, pool: Pool, i: number, R: () => number) {
  const read = (key: string) => {
    const list = entries(m.s(key))
    return list.length ? list[i % list.length] : ''
  }
  const word = pool.word
  const story = /^AI\s*剪辑$/i.test(word) ? editArticles[i % editArticles.length] : undefined
  const title = read('headlines') || story?.[0] || pool.headlineOther(R)
  const own = read('copy')
  let body = own || story?.[1].replace('AI剪辑', word) || pool.para(R, 11)
  const line = read('lines')
  const match = line.includes(word) ? body.indexOf(line) : -1
  if (match >= 0) return { title, body, at: match + line.indexOf(word) }
  const at = body.indexOf(word)
  if (at >= 0 && (own || !line.includes(word))) return { title, body, at }
  const insert = line.includes(word) ? line : pool.statement(R)
  const sentence = /[。！？.!?]$/.test(insert) ? insert : insert + '。'
  const stop = /[。！？.!?]/g
  const sentences = Array.from(body.matchAll(stop), (s) => s.index! + 1)
  const start = at >= 0 ? sentences.filter((p) => p <= at).pop() ?? 0 : sentences.find((p) => p >= 28) ?? sentences[0] ?? body.length
  const end = at >= 0 ? sentences.find((p) => p > at) ?? body.length : start
  const before = body.slice(0, start)
  const prefix = before && !/[。！？.!?]$/.test(before) ? before + '。' : before
  body = prefix + sentence + body.slice(end)
  return { title, body, at: prefix.length + sentence.indexOf(word) }
}

// 整篇先折行。只选择栏宽，不给关键词造一条独立的行，也不改原文顺序。
// 镜头推进时沿用相同的栏宽，避免字在相邻帧间跳行。
function typeset(c: C, word: string, body: string, at: number, font: string, lh: number, ideal: number, bias: number, above: number, below: number) {
  let best: { f: Flow; width: number; cost: number } | undefined
  const min = Math.ceil(textW(c, font, word) / em) + 4
  const cols = Math.max(min, Math.round(ideal / em))
  for (let d = -3; d <= 6; d++) {
    if (cols + d < min) continue
    const width = (cols + d) * em
    const f = flow(c, word, [{ text: body, at }], { x: 0, y: 0, w: width, font, em, lh, justify: true })
    const b = f.focus
    if (!b) continue
    const cx = b.x + b.w / 2
    const margin = Math.min(b.x, width - b.x - b.w)
    const empty = Math.max(0, above - b.base - 2.1 * em) + Math.max(0, below - f.bottom + b.base)
    const cost = Math.abs(cx / width - bias) * 32 + Math.abs(d) * 0.56 + Math.max(0, 3 - margin / em) * 3 + empty / em * 3
    if (!best || cost < best.cost) best = { f, width, cost }
  }
  return best
}

export function browserTitle(m: M, pool: Pool, i: number) {
  return source(m, pool, i, rng(m.n('seed') * 731 + i * 3571)).title
}

/** 移动、旋转、缩放整张纸，令正文中实际出现的词停在取景中心。 */
export function drawArticle(m: M, pool: Pool, i: number, tl: MatchCutTimeline, zoom: number, angle: number): number {
  const { c, S, t, D } = m
  const web = m.s('mix') === 'browser'
  const dark = m.s('mix') === 'index', proof = m.s('mix') === 'proof', press = !dark && !proof && !web
  const R = rng(m.n('seed') * 731 + i * 3571)
  const accent = m.col('accent')
  const stock = web ? ['#FFFFFF', '#F8FAFD', '#FFFDF9', '#FAFAFC'] : press
    ? ['#F3EEDA', '#F6F2E7', '#E3DFCE', '#F5EFDF']
    : proof
      ? ['#FAF7EE', '#FFEBDC', '#F4F3ED', '#F2E9DD']
      : ['#0B1918', '#101A21', '#0C1116', '#101E21']
  const paper = toneColor(m.s('look'), stock[i % stock.length])
  const ink = dark ? '#F2F6EF' : toneColor(m.s('look'), press ? '#19160F' : '#16181B')
  const edge = proof ? accent : dark ? rgba(accent, 0.75) : ink
  const word = pool.word
  const { title, body, at } = source(m, pool, i, R)
  const family: Fam = press ? 'serif' : web ? (i % 4 === 2 ? 'serif' : 'sans') : dark ? 'sans' : i % 3 === 1 ? 'serif' : 'sans'
  const weight = web ? [450, 500, 550, 450][i % 4] : press ? [500, 600, 450, 650][i % 4] : proof ? [550, 450, 650][i % 3] : 500
  const font = fontOf(em, weight, fam(family))
  const lh = em * ((proof ? 1.59 : dark ? 1.56 : 1.46) + R() * 0.09)
  const close = i % 5 === 2 || i % 7 === 3
  const ratio = (web ? (i === 0 ? 0.8 : close ? 0.96 : 0.8 + R() * 0.07) : i === 0 ? (dark ? 0.823 : 0.87) : close ? 1.19 : 0.98 + R() * 0.12) * m.n('density')
  const size = Math.min(m.n('wordH') * S * ratio, (m.w * 0.69 * em) / Math.max(1, textW(c, font, word)))
  const width = (m.w / size) * em * (dark || web ? 0.83 : 0.95)
  const target = m.h * m.n('wordY')
  const bias = i === 0 ? 0.5 : 0.43 + R() * 0.14 - (dark ? 0.045 : 0)
  const layout = typeset(c, word, body, at, font, lh, width, bias, (target * em) / size, ((m.h - target) * em) / size)
  const b = layout?.f.focus
  if (!layout || !b) return 0
  const { f, width: cw } = layout
  const cx = b.x + b.w / 2, cy = b.base - (b.asc - b.desc) / 2
  const start = tl.starts[i] || 0
  const dur = (tl.starts[i + 1] ?? tl.cutEnd) - start
  const dive = tl.ending === 'zoom' ? clamp((t - tl.cutEnd) / Math.max(0.05, D - tl.cutEnd)) : 0
  // 第一页是全景，连刊头一起取景。用户把词写到长文末尾时，保留可读字号。
  const fit = i === 0 ? Math.max(0.054 * S, target / (cy / em + 2.79)) : size
  const scale = (Math.min(fit, size) / em) * zoom * (1 + 13 * E.in4(dive))
  c.save()
  c.fillStyle = paper
  c.fillRect(0, 0, m.w, m.h)
  c.translate(m.w / 2, target)
  c.rotate(angle)
  c.scale(scale, scale)
  c.translate(-cx, -cy)
  c.textBaseline = 'alphabetic'
  c.textAlign = 'left'
  const text = (s: string, x: number, y: number, h: number, color: string, face: Fam, wt: number, maxWidth: number) => {
    c.fillStyle = color
    c.font = fontOf(h, wt, fam(face))
    c.fillText(s, x, y, maxWidth)
  }
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const page = num(i + 1)
  const rule = -1.94 * em
  const left = dark ? -1.26 * em : 0
  const head = em * (press ? 1.35 : proof ? 1.38 : 1.22)
  if (!web) text(m.s('folio'), left, rule - 0.2 * em, em * 0.46, ink, family, 700, cw * 0.63)
  c.textAlign = 'right'
  if (!web) text(page + '   /   ' + num(tl.starts.length), cw, rule - 0.2 * em, 0.42 * em, edge, 'mono', 600, cw * 0.28)
  if (!web) rect(left, rule, cw - left, proof ? 6 : 2.5, edge)
  if (press) rect(0, rule + 5, cw, 1.1, edge)
  const centered = press && i % 2 === 0
  c.textAlign = centered ? 'center' : 'left'
  if (proof) text(page, 0, -0.47 * em, head, accent, 'en', 800, 2 * em)
  // 横版的文章标题已经在标签栏显示，避免被固定导航栏遮住一半。
  if (!web || m.P) text(title, centered ? cw / 2 : proof ? 2.35 * em : 0, -0.47 * em, head, ink, press ? 'serif' : 'sans', 850, cw - (proof ? 2.4 * em : 0))
  if (dark) {
    rect(-0.46 * em, 0, 1.5, f.bottom, rgba(accent, 0.48))
    c.textAlign = 'right'
    f.lines.forEach((l, j) => text(num(j + 1), -0.7 * em, l.y - em * 0.14, 0.4 * em, edge, 'mono', 500, em))
  }

  const mark = m.s('mark') === 'auto' ? (proof ? 'circle' : 'marker') : m.s('mark')
  const pen = m.n('pen')
  const reveal = i === 0 && dur > 0.2 ? E.out3(clamp((t + 0.035) / (dur * 0.54))) : 1
  const hw = b.w / 2 + 0.045 * em
  const hh = (b.asc + b.desc) / 2
  const stroke = em * 0.052 * pen
  const end = -hw + 2 * hw * reveal
  c.save()
  c.translate(cx, cy)
  c.beginPath()
  c.rect(-hw - em, -em, hw + em + end + (reveal === 1 ? em : 0), em * 2)
  c.clip()
  c.strokeStyle = accent
  c.lineWidth = stroke
  c.lineCap = 'round'
  if (mark === 'marker') {
    const h = 2 * hh + em * (0.07 + 0.14 * pen)
    if (press) {
      c.rotate(-0.012)
      for (let j = 0; j < 10; j++) {
        const dx = hash(j, i + 7) * 0.07 * em
        rect(-hw - dx, -h / 2 + (j * h) / 10, hw * 2 + dx + hash(j, 3) * 0.08 * em, h / 10 + 0.9, rgba(accent, 0.94))
      }
    } else rect(-hw, -h / 2, 2 * hw, h, accent)
  } else if (mark === 'circle') {
    c.beginPath()
    c.ellipse(0, 0, hw + 0.056 * em, hh + 0.218 * em, -0.052, -2.4, 3.84)
    c.stroke()
    c.lineWidth *= 0.5
    c.beginPath()
    c.ellipse(0, 0, hw + 0.085 * em, hh + 0.177 * em, -0.074, 1.47, 4.26)
    c.stroke()
  } else if (mark === 'box') c.strokeRect(-hw, -hh - em * 0.08, hw * 2, 2 * hh + em * 0.16)
  else if (mark === 'underline') rect(-hw, hh + em * 0.055, hw * 2, stroke * 1.65, accent)
  c.restore()

  // 逐行原样绘制，含词行也只排一次。反白时仅对同一行做裁切着色，字距和基线完全不变。
  c.textAlign = 'left'
  c.font = font
  const tint = rgba(ink, 1 - m.n('focus') * 0.77)
  for (const line of f.lines) {
    const s = line.runs.map((r) => r.t).join('')
    const x = line.runs[0].x
    if (line.ls) setLS(c, line.ls)
    const overprint = line.y === b.base && (mark === 'ink' || (mark === 'marker' && (luma(accent) > 0.35) === dark))
    const hot = mark === 'ink' ? accent : dark ? '#101314' : '#FFFFFF'
    c.fillStyle = tint
    if (line.y === b.base && capturingPaint(c) && hasArticleLayers(m.v)) {
      // The printed line and its clipped ink pass represent one keyword.
      // Expose the keyword once so a replacement never leaves the old ink.
      for (const run of line.runs) {
        if (!run.hot) {
          c.fillText(run.t, run.x, line.y)
          continue
        }
        c.save()
        if (overprint && reveal === 1) c.fillStyle = hot
        else if (overprint && reveal > 0) {
          const mask = c.createLinearGradient(b.x, 0, b.x + b.w, 0)
          mask.addColorStop(0, hot)
          mask.addColorStop(reveal, hot)
          mask.addColorStop(reveal, tint)
          mask.addColorStop(1, tint)
          c.fillStyle = mask
        }
        paintSection(c, {id:'mcword', name:'关键词'}, dest => dest.fillText(run.t, run.x, line.y))
        c.restore()
      }
      if (line.ls) setLS(c, 0)
      continue
    }
    c.fillText(s, x, line.y)
    if (overprint) {
      c.save()
      c.beginPath()
      c.rect(b.x, cy - em * 0.62, b.w * reveal, em * 1.24)
      c.clip()
      c.fillStyle = hot
      c.fillText(s, x, line.y)
      c.restore()
    }
    if (line.ls) setLS(c, 0)
  }
  c.restore()
  if (dive > 0.7) rect(0, 0, m.w, m.h, rgba('#FFFFFF', E.in2((dive - 0.7) / 0.3)))
  return b.w * scale
}
