import { clamp, motion, P, rgba, setFont, wrap, type Fam, type M } from './kit'

type WordBreaker = { segment: (row: string) => Iterable<{ index: number }> }
let breaker: WordBreaker | undefined
const words = new Map<string, Set<number>>()
function wordStarts(row: string) {
  let seen = words.get(row)
  if (seen) return seen
  const ctor = (Intl as unknown as { Segmenter?: new (locale: string, options: { granularity: string }) => WordBreaker }).Segmenter
  if (!ctor) return
  breaker ??= new ctor('zh-CN', { granularity: 'word' })
  seen = new Set(Array.from(breaker.segment(row), value => value.index))
  if (words.size >= 128) words.clear()
  words.set(row, seen)
  return seen
}

// Preserve word and number boundaries before balancing a pair. Respect manual line breaks.
export function composedLines(c: M['c'], text: string, width: number): string[] {
  const wrapRow = (row: string) => {
    if (c.measureText(row).width <= width) return [row]
    const letters = Array.from(row)
    const starts = row.length < 110 ? wordStarts(row) : undefined
    let codeUnits = 0
    let best = Infinity, pair: string[] | undefined
    if (row.length < 110) for (let i = 1; i < letters.length; i++) {
      const before = letters[i - 1], after = letters[i]
      codeUnits += before.length
      if (/\d/u.test(before) && /^[%％℃°万亿米元秒倍年]/u.test(after)) continue
      if (/[\p{Script=Latin}\d]/u.test(before) && /[\p{Script=Latin}\d]/u.test(after)) continue
      const left = letters.slice(0, i).join('').trimEnd()
      const right = letters.slice(i).join('').trimStart()
      if (!left || !right || /[《“（(]$/u.test(left) || /^[，。；：、！？》”）!?,.:;)]/u.test(right)) continue
      const a = c.measureText(left).width, b = c.measureText(right).width
      if (Math.max(a, b) > width) continue
      const brokenWord = starts && !starts.has(codeUnits)
      const orphan = /^[的得地吗呢了着吧嘛]/u.test(right) || /[把让和不在从与给将到]/u.test(left.slice(-1))
      const gap = Math.abs(a - b) / width + (brokenWord ? 1.3 : 0) + (orphan ? 0.86 : 0)
        - (/[，、：。！？,:;]$/u.test(left) ? 0.32 : 0)
      if (gap < best) { best = gap; pair = [left, right] }
    }
    return pair ?? wrap(c, row, width).filter(Boolean)
  }
  return text.split(/\r?\n/u).flatMap(wrapRow).filter(Boolean)
}

/** Screen-space text only. The picture, any crop and the sound stay independently editable.
 * Measure in the actual render font. Keep the final bounds fixed during animation. */
let graphemes: WordBreaker | undefined
function typeStops(text: string): number[] {
  const ctor = (Intl as unknown as { Segmenter?: new (locale: string, options: { granularity: string }) => WordBreaker }).Segmenter
  if (ctor) {
    graphemes ??= new ctor('zh', { granularity: 'grapheme' })
    return [...Array.from(graphemes.segment(text), p => p.index), text.length]
  }
  const stops = [0]
  for (const code of text) stops.push(stops[stops.length - 1] + code.length)
  return stops
}

// Choose contrasting type only for the small highlighted word, not a background panel.
function onAccent(value: string) {
  const rgb = value.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i)
  if (!rgb) return '#FFFFFF'
  const [r,g,b] = rgb.slice(1).map(code => {
    const v = parseInt(code,16) / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? '#101217' : '#FFFFFF'
}

function drawType(m: M) {
  const { c, w, h, S, D, t } = m
  const title = m.s('words').trim()
  if (!title) return
  const highlight = m.s('stress').trim()
  const marking = m.s('stressLook', 'color')
  const second = m.s('support').trim()
  const family = m.s('typeface', 'sans') as Fam
  const weight = m.n('weight', 780)
  const italic = m.b('italic')
  const align = m.s('side')
  const center = align === 'center'
  const right = align === 'right'
  const accent = m.col('accent', '#F9D470')
  const ink = m.col('ink', '#FFFEFA')
  const width = Math.min(w * 0.92, w * m.n('measure', 0.8))
  const leading = m.n('leading', 1.12)
  const timing = m.s('entrance')
  const delay = Math.min(D * 0.32, m.n('delay', 0))
  const inSec = Math.min((D - delay) * 0.52, m.n('riseSec', 0.52))
  const outSec = Math.min((D - delay) * 0.32, m.n('leaveSec', 0.28))
  const smooth = (v: number) => { const u = clamp(v); return u * u * (3 - 2 * u) }
  const inside = smooth((t - delay) / Math.max(0.001, inSec))
  const leave = m.s('departure')
  const exit = leave === 'hold' ? 0 : smooth((t - D + outSec) / Math.max(0.001, outSec))
  const travel = S * m.n('travel', 0.06)
  if (!inside || exit >= 1) return
  c.save()
  let size = S * m.n('sizePct', 9.5) / 100
  let lines: string[] = []
  let small: string[] = []
  const sub = m.n('supportScale', 0.45)
  const subGap = m.n('gap', 0.26)
  let height = 0, longest = 0
  for (let round = 0; round < 24; round++) {
    setFont(c, size, weight, family, italic)
    lines = composedLines(c, title, width)
    longest = Math.max(0, ...lines.map(s => c.measureText(s).width))
    if (second) {
      setFont(c, size * sub, 530, family)
      small = composedLines(c, second, width)
      longest = Math.max(longest, ...small.map(s => c.measureText(s).width))
    }
    height = size * ((lines.length - 1) * leading + 1 + (small.length ? subGap + small.length * sub * (leading + 0.1) : 0))
    if (lines.length <= 3 && small.length <= 2 && height < h * 0.52 && longest <= width * 1.01) break
    size *= 0.9
  }
  const x = clamp(w * m.n('px', 0.5),
    w * 0.04 + (center ? longest * 0.5 : right ? longest : 0),
    w * 0.96 - (center ? longest * 0.5 : right ? 0 : longest))
  const y = clamp(h * m.n('py', 0.7), 0.06 * h + height / 2, h * 0.94 - height / 2)
  const shade = m.n('dim', 0.36)
  const alpha = m.n('alpha', 1)
  c.globalAlpha *= alpha * (1 - exit)
  // A gradual falloff behind the words keeps bright footage readable without a rectangular plate.
  if (shade > 0) {
    const span = Math.max(height * 1.75, S * 0.34)
    const sideSpan = Math.max(longest * 1.33, w * 0.29)
    const endX = right ? x - sideSpan : x + sideSpan
    const g = center ? c.createLinearGradient(0, y - span, 0, y + span)
      : c.createLinearGradient(right ? w : 0, y, endX, y)
    const color = m.col('shade', '#111420')
    const stops = center ? [[0, 0], [0.24, 0.4], [0.5, 1], [0.76, 0.4], [1, 0]]
      : [[0, 0.96], [0.45, 0.86], [0.7, 0.52], [1, 0]]
    for (const [pos, amount] of stops) {
      g.addColorStop(pos, rgba(color, inside * amount * shade))
    }
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
  c.translate(x, y + (leave === 'rise' ? -travel * exit * 0.65 : 0))
  if (timing === 'lens') {
    const k = 1 + m.n('travel', 0.06) * (1 - inside)
    c.scale(k, k)
  }
  c.textAlign = 'left'
  c.textBaseline = 'middle'
  c.lineJoin = 'round'
  const stagger = m.n('stagger', 0.38)
  const offsetX = (lineWidth: number) => center ? -lineWidth / 2 : right ? -lineWidth : 0
  function place(text: string, i: number, secondary: boolean) {
    const fs = secondary ? size * sub : size
    setFont(c, fs, secondary ? 530 : weight, family, secondary ? false : italic)
    const mid = -height / 2 + size * (secondary
      ? 1 + (lines.length - 1) * leading + subGap + sub * (i + 0.5) * (leading + 0.1)
      : 0.52 + i * leading)
    const lineW = c.measureText(text).width
    const start = offsetX(lineW)
    const mark = secondary || !highlight ? -1 : text.indexOf(highlight)
    const parts = mark < 0 ? [text] : [text.slice(0, mark), highlight, text.slice(mark + highlight.length)]
    let prefix = ''
    parts.forEach((part, index) => {
      if (!part) return
      const progress = secondary ? 1 : (i + index / Math.max(1, parts.length)) / Math.max(1, lines.length)
      const u = smooth(((t - delay) / Math.max(inSec, 0.001) - progress * stagger) / (1 - stagger))
      const dx = timing === 'slide' ? (right ? 1 : -1) * travel * (1 - u) : 0
      const dy = timing === 'rise' ? travel * (1 - u)
        : timing === 'jump' ? -travel * 0.52 * Math.sin(Math.PI * u) : 0
      const left = start + c.measureText(prefix).width
      c.save()
      c.globalAlpha *= u
      if (timing === 'unfold') {
        c.beginPath()
        c.rect(start - fs * 0.2, mid - fs * 0.75, (lineW + fs * 0.4) * u, fs * 1.5)
        c.clip()
      }
      c.translate(left + dx, mid + dy)
      const marked = !secondary && index === 1
      if (timing === 'type' && u < 1) {
        // Reveal whole clusters in the final line's layout. Do not recenter prefixes.
        const stops = typeStops(part)
        const shown = stops[Math.min(stops.length - 1, Math.floor(u * stops.length))]
        if (!shown) { c.restore(); prefix += part; return }
        c.beginPath()
        c.rect(-fs * 0.08, -fs * 0.8, c.measureText(part.slice(0, shown)).width + fs * 0.08, fs * 1.6)
        c.clip()
      }
      if (timing === 'stamp' || timing === 'pop' || marked && marking === 'scale') {
        const travelRatio = m.n('travel', 0.06)
        const k = timing === 'stamp' ? 1 + travelRatio * 1.55 * (1 - u) ** 3
          : timing === 'pop' ? 1 - travelRatio * (1 - u) * Math.cos(Math.PI * 1.35 * u) : 1
        const anchor = c.measureText(part).width / 2
        c.translate(anchor, 0)
        c.scale(k, k * (marked && marking === 'scale' ? 1 + 0.09 * u : 1))
        c.translate(-anchor, 0)
      }
      const block = marked && marking === 'block'
      const under = marked && marking === 'underline'
      if (under || block) {
        c.fillStyle = accent
        const itemWidth = c.measureText(part).width
        if (under) c.fillRect(0, fs * 0.486, itemWidth * u, fs * 0.047)
        else c.fillRect(0, -fs * 0.508, itemWidth, fs * 1.024)
      }
      c.fillStyle = block ? onAccent(accent) : secondary || marked && !under ? accent : ink
      c.shadowColor = rgba(m.col('shadowColor', '#080C15'), m.n('shadow', 0.6))
      c.shadowBlur = fs * m.n('blur', 0.15)
      c.shadowOffsetY = fs * 0.04
      if (block) { c.shadowBlur = 0; c.shadowOffsetY = 0 }
      const edge = block ? 0 : fs * m.n('edge', 0.022)
      if (edge > 0) {
        c.strokeStyle = m.col('edgeInk', '#101217')
        c.lineWidth = edge
        c.strokeText(part, 0, 0)
      }
      c.fillText(part, 0, 0)
      c.restore()
      prefix += part
    })
  }
  lines.forEach((line, i) => place(line, i, false))
  small.forEach((line, i) => place(line, i, true))
  c.restore()
}

export const FILM_LETTERING = motion({
  id: 'cm-film-voice', name: '随声题字', cat: 'text', sec: 4, exitMode: 'self',
  note: '在实景上按语气分层揭示短句与重点。字形实测换行，独立控制读区、衬色与入退场。',
  params: [
    P.text('words', '主句', '风从哪里来'), P.text('stress', '强调原词', '风'), P.text('support', '补充信息', '海面与陆地'),
    P.pick('typeface', '字体', 'sans', [['sans','黑体'],['serif','宋体'],['round','圆体'],['kai','楷体'],['mono','等宽体'],['cond','窄体'],['impact','特粗体']]),
    P.num('weight', '字重', 780, 300, 950, 10), P.flag('italic', '斜体', false),
    P.num('sizePct', '主字号', 9.5, 2, 24, 0.25, '%'), P.num('supportScale', '副字号比例', 0.45, 0.26, 1, 0.01),
    P.num('leading', '行距', 1.12, 1, 2, 0.02), P.num('gap', '两级间距', 0.26, 0.02, 1, 0.02),
    P.pick('side', '对齐', 'center', [['left','左'],['center','中'],['right','右']]),
    P.num('px', '水平锚点', 0.5, 0, 1, 0.01), P.num('py', '纵向锚点', 0.7, 0, 1, 0.01),
    P.num('measure', '行宽上限', 0.8, 0.25, 0.92, 0.01),
    P.color('ink', '文字色', '#FFFEFA'), P.accent('#F9D470'), P.num('alpha', '不透明度', 1, 0, 1, 0.01),
    P.color('shade', '衬色', '#111420'), P.num('dim', '衬色浓度', 0.36, 0, 1, 0.01),
    P.color('edgeInk', '描边色', '#101217'), P.num('edge', '描边粗细', 0.022, 0, 0.16, 0.005),
    P.color('shadowColor', '阴影色', '#080C15'), P.num('shadow', '阴影浓度', 0.6, 0, 1, 0.02),
    P.num('blur', '阴影柔化', 0.15, 0, 0.7, 0.01),
    P.pick('stressLook', '重点表现', 'color', [['color','变色'],['scale','放大'],['block','色块反衬'],['underline','原文标记']]),
    P.pick('entrance', '入场', 'rise', [['rise','升起'],['slide','侧移'],['lens','推近'],['unfold','揭示'],
      ['fade','淡入'],['pop','弹入'],['type','逐字出现'],['jump','轻跳'],['stamp','盖章']]),
    P.num('riseSec', '入场时间', 0.52, 0.05, 2, 0.01, '秒', 'anim'),
    P.num('delay', '延迟', 0, 0, 1, 0.01, '秒', 'anim'),
    P.num('travel', '位移或缩放幅度', 0.06, 0, 0.24, 0.005, '', 'anim'),
    P.num('stagger', '分段错开', 0.38, 0, 0.85, 0.01, '', 'anim'),
    P.pick('departure', '退场', 'rise', [['fade','淡出'],['rise','上移'],['hold','保持']]),
    P.num('leaveSec', '退场时间', 0.28, 0.04, 1.8, 0.01, '秒', 'anim')
  ].map(param => {
    if (param.key === 'supportScale' || param.key === 'gap') return { ...param, when: [{ key: 'support', not: [''] }] }
    if (param.key === 'edgeInk') return { ...param, when: [{ key: 'edge', not: [0] }] }
    if (param.key === 'shade') return { ...param, when: [{ key: 'dim', not: [0] }] }
    if (param.key === 'shadowColor' || param.key === 'blur') return { ...param, when: [{ key: 'shadow', not: [0] }] }
    if (param.key === 'leaveSec') return { ...param, when: [{ key: 'departure', not: ['hold'] }] }
    if (param.key === 'stressLook') return { ...param, when: [{ key: 'stress', not: [''] }] }
    if (param.key === 'accent') return { ...param, whenAny: [{ key: 'support', not: [''] }, { key: 'stress', not: [''] }] }
    if (param.key === 'travel') return { ...param, whenAny: [{ key: 'entrance', not: ['unfold','fade','type'] }, { key: 'departure', is: ['rise'] }] }
    return param
  }),
  draw: drawType
})
