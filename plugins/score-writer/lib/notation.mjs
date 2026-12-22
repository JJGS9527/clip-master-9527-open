/**
 * 记谱写法（一小节一段文字）⇄ 事件列表。
 *
 * 写法（详见 skills/score-writing/references/notation.md）：
 *   音符   C4q  F#4e  Bb3h.  （音名 + 升降 + 八度 + 时值 + 附点；C4 = 中央 C，写实际音高）
 *   时值   w 全 h 二分 q 四分 e 八分 s 十六分 t 三十二分，后面加 . 或 .. 是附点
 *   休止   Rq  Rh.  ；整小节休止写 R 或留空
 *   和弦   [C4 E4 G4]h
 *   连音   {3 C4e D4e E4e}   （3 个音占 2 个的时间；{5:4 …} 写明比例）
 *   连线   C4h~  （和下一个同音高的音连起来，可以跨小节）
 *   圆滑线 (C4e D4e E4q)   （括号贴在第一个音前面、最后一个音后面）
 *   力度   C4q!mf  ；渐强 !cresc、渐弱 !dim 从这个音开始，!end 或下一个力度记号结束
 *   奏法   C4q*stacc  *acc  *ten  *marc  *ferm
 *
 * 解析结果是普通对象，可以直接 JSON 存。序列化回去得到规范写法（read-score 返回的就是规范写法）。
 */
import { DIV, ScoreError, beatsText, durTicks, parsePitch, pitchText } from './theory.mjs'

export const DYNAMICS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'sfz', 'sf', 'fp', 'rfz']
const HAIRPINS = new Set(['cresc', 'dim', 'end'])
const ARTIC_ALIASES = {
  stacc: 'stacc',
  staccato: 'stacc',
  st: 'stacc',
  acc: 'acc',
  accent: 'acc',
  ten: 'ten',
  tenuto: 'ten',
  marc: 'marc',
  marcato: 'marc',
  ferm: 'ferm',
  fermata: 'ferm'
}
const DEFAULT_NORMAL = { 2: 3, 3: 2, 4: 3, 5: 4, 6: 4, 7: 4 }

function fail(message) {
  throw new ScoreError(message)
}

/** 一个音符 / 和弦 / 休止的 token（不含连音括号） */
function parseEvent(token) {
  let s = token
  let slurStart = false
  if (s.startsWith('(')) {
    slurStart = true
    s = s.slice(1)
  }
  let pitches = null
  let rest = false
  if (s.startsWith('[')) {
    const close = s.indexOf(']')
    if (close < 0) fail(`「${token}」：和弦少了右方括号 ]`)
    const inner = s.slice(1, close).split(/[\s,]+/).filter(Boolean)
    if (!inner.length) fail(`「${token}」：和弦里没有音`)
    pitches = inner.map((text) => {
      const p = parsePitch(text)
      if (!p) fail(`「${token}」：认不出音高「${text}」（写成 C4、F#3、Bb2 这样，八度数字不能省）`)
      return p
    })
    s = s.slice(close + 1)
  } else {
    const m = /^([A-Ga-g](?:##|bb|#|b|x|n)?\d|[Rr])/.exec(s)
    if (!m) fail(`认不出「${token}」：音符写成 音名+八度+时值（C4q、F#4e、Bb3h.），休止写 Rq`)
    if (m[1] === 'R' || m[1] === 'r') rest = true
    else pitches = [parsePitch(m[1])]
    s = s.slice(m[1].length)
  }
  const d = /^([whqest])(\.{0,2})/.exec(s)
  let dur = null
  let dots = 0
  if (d) {
    dur = d[1]
    dots = d[2].length
    s = s.slice(d[0].length)
  } else if (!rest) {
    fail(`「${token}」：缺时值。音高后面要跟 w h q e s t 之一（例如 C4q）`)
  }
  const event = rest ? { t: 'r' } : { t: 'n', pitches }
  if (dur) {
    event.dur = dur
    event.dots = dots
  }
  if (slurStart) event.slurStart = true
  // 修饰：~ ) !力度 *奏法
  while (s.length) {
    if (s[0] === '~') {
      if (rest) fail(`「${token}」：休止不能连线`)
      event.tie = true
      s = s.slice(1)
    } else if (s[0] === ')') {
      event.slurEnd = true
      s = s.slice(1)
    } else if (s[0] === '!') {
      const m = /^!([a-z]+)/.exec(s)
      if (!m) fail(`「${token}」：! 后面要写力度（${DYNAMICS.join(' ')}）或 cresc / dim / end`)
      if (HAIRPINS.has(m[1])) event.hairpin = m[1]
      else if (DYNAMICS.includes(m[1])) event.dyn = m[1]
      else fail(`「${token}」：认不出力度「${m[1]}」，可用 ${DYNAMICS.join(' ')}，渐强 cresc、渐弱 dim、结束 end`)
      s = s.slice(m[0].length)
    } else if (s[0] === '*') {
      const m = /^\*([a-z]+)/.exec(s)
      const name = m ? ARTIC_ALIASES[m[1]] : null
      if (!name) fail(`「${token}」：认不出奏法，可用 *stacc 断音 *acc 重音 *ten 保持音 *marc 强音 *ferm 延长记号`)
      if (rest && name !== 'ferm') fail(`「${token}」：休止只能加延长记号 *ferm`)
      event.artic = [...(event.artic ?? []), name]
      s = s.slice(m[0].length)
    } else {
      fail(`「${token}」：多出了「${s}」。修饰只有 ~ 连线、) 圆滑线结束、!力度、*奏法`)
    }
  }
  if (rest && (event.slurStart || event.slurEnd)) fail(`「${token}」：圆滑线要贴在音符上，不能贴在休止上`)
  return event
}

/** 把一小节的文字切成 token：空白分隔，方括号里的空白不切，花括号单独成 token */
function tokenize(text) {
  const tokens = []
  let i = 0
  let current = ''
  let depth = 0
  const flush = () => {
    if (current) tokens.push(current)
    current = ''
  }
  while (i < text.length) {
    const ch = text[i]
    if (ch === '[') depth += 1
    if (ch === ']') depth = Math.max(0, depth - 1)
    if (depth === 0 && /\s/.test(ch)) {
      flush()
    } else if (depth === 0 && ch === '{') {
      flush()
      const m = /^\{(\d+)(?::(\d+))?/.exec(text.slice(i))
      if (!m) fail('连音要写成 {3 C4e D4e E4e} 或 {5:4 …}：左花括号后面紧跟连音数字')
      tokens.push({ open: Number(m[1]), normal: m[2] ? Number(m[2]) : undefined })
      i += m[0].length
      continue
    } else if (depth === 0 && ch === '}') {
      flush()
      tokens.push({ close: true })
    } else {
      current += ch
    }
    i += 1
  }
  if (depth) fail('和弦少了右方括号 ]')
  flush()
  return tokens
}

/** 一个事件实际占多少 tick（连音按比例缩） */
export function eventTicks(event, capacity) {
  if (event.t === 'm') return capacity
  if (!event.dur) return capacity
  const base = durTicks(event.dur, event.dots ?? 0)
  return event.tup ? (base * event.tup.normal) / event.tup.actual : base
}

/**
 * 解析一小节。capacity = 这一小节该有多少 tick（拍号 / 弱起决定）。
 * 返回事件数组；时值对不上或写错抛 ScoreError。空字符串 / "R" = 整小节休止（返回 []）。
 */
export function parseMeasure(text, capacity) {
  const source = String(text ?? '').trim()
  if (!source || source === 'R' || source === 'r') return []
  const tokens = tokenize(source)
  const events = []
  let tuplet = null
  let tupletId = 0
  for (const token of tokens) {
    if (typeof token === 'object' && token.open) {
      if (tuplet) fail('连音里不能再套连音')
      const actual = token.open
      const normal = token.normal ?? DEFAULT_NORMAL[actual]
      if (!normal || actual < 2 || actual > 12 || normal < 1 || normal > 12) fail(`连音 {${actual}${token.normal ? `:${token.normal}` : ''} …} 写不了，常用 {3 …}、{5:4 …}、{6:4 …}`)
      tupletId += 1
      tuplet = { actual, normal, id: tupletId, start: events.length }
      continue
    }
    if (typeof token === 'object' && token.close) {
      if (!tuplet) fail('多了一个右花括号 }')
      const members = events.slice(tuplet.start)
      if (members.length < 2) fail('连音里至少要两个音（或休止）')
      members.forEach((event, index) => {
        event.tup = { actual: tuplet.actual, normal: tuplet.normal, id: tuplet.id, ...(index === 0 ? { first: true } : {}), ...(index === members.length - 1 ? { last: true } : {}) }
      })
      tuplet = null
      continue
    }
    const event = parseEvent(token)
    if (!event.dur) {
      if (tokens.length > 1) fail('不带时值的 R 只能单独写（整小节休止）；小节里的休止要写时值，例如 Rq')
      return []
    }
    events.push(event)
  }
  if (tuplet) fail('连音少了右花括号 }')
  for (const event of events) {
    const ticks = eventTicks(event, capacity)
    if (!Number.isInteger(ticks)) fail(`连音 {${event.tup.actual}:${event.tup.normal}} 配 ${event.dur} 时值算不出整数时长，换一种写法`)
  }
  const total = events.reduce((sum, event) => sum + eventTicks(event, capacity), 0)
  if (total !== capacity) {
    const diff = capacity - total
    fail(
      diff > 0
        ? `时值不够：写了 ${beatsText(total)} 拍，这一小节要 ${beatsText(capacity)} 拍（少 ${beatsText(diff)} 拍，用休止补齐）`
        : `时值太多：写了 ${beatsText(total)} 拍，这一小节只有 ${beatsText(capacity)} 拍（多 ${beatsText(-diff)} 拍，跨小节的长音用 ~ 连到下一小节）`
    )
  }
  return events
}

function formatEvent(event) {
  let s = event.slurStart ? '(' : ''
  if (event.t === 'r') s += 'R'
  else if (event.pitches.length === 1) s += pitchText(event.pitches[0])
  else s += `[${event.pitches.map(pitchText).join(' ')}]`
  s += `${event.dur}${'.'.repeat(event.dots ?? 0)}`
  if (event.tie) s += '~'
  if (event.slurEnd) s += ')'
  if (event.dyn) s += `!${event.dyn}`
  if (event.hairpin) s += `!${event.hairpin}`
  for (const a of event.artic ?? []) s += `*${a}`
  return s
}

/** 事件数组 → 规范写法（整小节休止是空字符串） */
export function formatMeasure(events) {
  if (!events.length) return ''
  const parts = []
  for (const event of events) {
    const text = formatEvent(event)
    if (event.tup?.first) {
      const ratio = DEFAULT_NORMAL[event.tup.actual] === event.tup.normal ? `${event.tup.actual}` : `${event.tup.actual}:${event.tup.normal}`
      parts.push(`{${ratio} ${text}`)
    } else {
      parts.push(text)
    }
    if (event.tup?.last) parts[parts.length - 1] += '}'
  }
  return parts.join(' ')
}

/** 规范化：解析再序列化（顺便校验）。返回规范写法 */
export function normalizeMeasure(text, capacity) {
  return formatMeasure(parseMeasure(text, capacity))
}

export { DIV }
