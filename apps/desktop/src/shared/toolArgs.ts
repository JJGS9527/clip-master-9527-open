/**
 * 模型给的工具参数：解析、有把握的小修补、按 schema 纠正类型，修不了就说清楚错在哪。
 *
 * ## 为什么要有这一层
 *
 * 能力弱一些的模型（DeepSeek Flash、MiMo Flash 这一档）写长参数时常见几种失误：
 * - 外面套了 ```json 围栏、前后多了一句话；
 * - 整个对象又被包成了一个 JSON 字符串（`"{\"a\":1}"`）；
 * - 末尾多一个逗号、字符串里直接换行、写成 Python 的 True / None；
 * - 括号不配对（日志里的真实例子：`"masks": [[{…}, [3]]}` 少了一个 `]`）；
 * - 数字写成字符串、布尔写成 "true"、数组写成 "[1,2]" 字符串。
 * 原来一律 `JSON.parse`，失败只回一句「工具参数不是合法 JSON」，模型不知道错在哪，经常原样再错一遍；
 * 类型不对的则直接被工具当成「没传」。
 *
 * ## 修什么、不修什么
 *
 * 只修**意思不会变**的：围栏、外面的废话、二次编码、尾逗号、字符串里的裸控制字符、Python 字面量。
 * 括号不配对**不猜**（少的那个括号该补在哪，猜错了参数的意思就变了，工具会照着错的意思改工程），
 * 而是指出第几个字符、附近是什么、哪个括号没关上，让模型自己改。
 */

export type ToolArgsResult =
  | { ok: true; args: Record<string, unknown>; fixes: string[] }
  | { ok: false; message: string }

type Parsed = { ok: true; value: unknown } | { ok: false; error: string }

function tryParse(text: string): Parsed {
  try {
    return { ok: true, value: JSON.parse(text) as unknown }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function kindOf(value: unknown): string {
  if (Array.isArray(value)) return '数组'
  if (value === null) return 'null'
  if (typeof value === 'string') return '字符串'
  if (typeof value === 'number') return '数字'
  if (typeof value === 'boolean') return '布尔值'
  return typeof value
}

/** 解析出来的值 → 参数对象（处理二次编码和 null） */
function asArgs(value: unknown, fixes: string[]): ToolArgsResult {
  if (isPlainObject(value)) return { ok: true, args: value, fixes }
  if (value === null) return { ok: true, args: {}, fixes: [...fixes, '参数是 null，按空对象处理'] }
  if (typeof value === 'string') {
    const inner = tryParse(value.trim())
    if (inner.ok && isPlainObject(inner.value)) return { ok: true, args: inner.value, fixes: [...fixes, '参数对象被包成了 JSON 字符串，已解开'] }
  }
  return {
    ok: false,
    message: `工具参数要是一个 JSON 对象（{"参数名": 值, …}），收到的是${kindOf(value)}。请按工具的参数表重新调用一次`
  }
}

/**
 * 字符串感知地扫一遍：去掉尾逗号、把字符串里的裸换行 / 制表符转义、把 Python 的 True/False/None 换成 JSON 的。
 * 这几样都不改变意思。
 */
function sanitize(text: string): { text: string; fixes: string[] } {
  const fixes = new Set<string>()
  let out = ''
  let inString = false
  let escaped = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] as string
    if (inString) {
      if (escaped) {
        escaped = false
        out += ch
        continue
      }
      if (ch === '\\') {
        escaped = true
        out += ch
        continue
      }
      if (ch === '"') {
        inString = false
        out += ch
        continue
      }
      if (ch === '\n' || ch === '\r' || ch === '\t') {
        fixes.add('字符串里有没转义的换行 / 制表符，已转义')
        out += ch === '\n' ? '\\n' : ch === '\r' ? '\\r' : '\\t'
        continue
      }
      out += ch
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
      continue
    }
    if (ch === ',') {
      // 尾逗号：后面只有空白就到了 } 或 ]
      let j = i + 1
      while (j < text.length && /\s/.test(text[j] as string)) j += 1
      if (text[j] === '}' || text[j] === ']') {
        fixes.add('去掉了多余的尾逗号')
        continue
      }
      out += ch
      continue
    }
    // Python 字面量（只在值的位置、前后不是标识符字符时换）
    const word = /^(True|False|None)\b/.exec(text.slice(i, i + 6))
    if (word && !/[A-Za-z0-9_$]/.test(text[i - 1] ?? '')) {
      fixes.add('把 Python 的 True / False / None 换成了 JSON 的 true / false / null')
      out += word[1] === 'True' ? 'true' : word[1] === 'False' ? 'false' : 'null'
      i += (word[1] as string).length - 1
      continue
    }
    out += ch
  }
  return { text: out, fixes: [...fixes] }
}

type TopLevel = { start: number; end: number }

/** 顶层的 {…} 段（字符串感知、只看花括号和方括号的嵌套）；用来认「前后有废话」和「两个对象拼在一起」 */
function topLevelObjects(text: string): TopLevel[] {
  const found: TopLevel[] = []
  let depth = 0
  let start = -1
  let inString = false
  let escaped = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      if (depth > 0) inString = true
      continue
    }
    if (ch === '{' || ch === '[') {
      if (depth === 0 && ch === '{') start = i
      if (depth > 0 || ch === '{') depth += 1
      continue
    }
    if ((ch === '}' || ch === ']') && depth > 0) {
      depth -= 1
      if (depth === 0 && start >= 0) {
        found.push({ start, end: i + 1 })
        start = -1
      }
    }
  }
  return found
}

const BRACKET_NAME: Record<string, string> = { '{': '对象「{」', '[': '数组「[」' }
const CLOSER: Record<string, string> = { '{': '}', '[': ']' }

/** 第 index 个字符附近的一小段，换行压成空格 */
function around(text: string, index: number, radius = 50): string {
  const from = Math.max(0, index - radius)
  const to = Math.min(text.length, index + radius)
  return `${from > 0 ? '…' : ''}${text.slice(from, index)}⟦${text.slice(index, index + 1)}⟧${text.slice(index + 1, to)}${to < text.length ? '…' : ''}`.replace(
    /\s+/g,
    ' '
  )
}

/** 修不好时说清楚错在哪：括号不配对 / 没写完 / 字符串没闭合，或者 JSON.parse 报的位置 */
function diagnose(text: string, parseError: string): string {
  const stack: Array<{ ch: string; at: number }> = []
  let inString = false
  let escaped = false
  let stringAt = -1
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i] as string
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') {
      inString = true
      stringAt = i
      continue
    }
    if (ch === '{' || ch === '[') {
      stack.push({ ch, at: i })
      continue
    }
    if (ch === '}' || ch === ']') {
      const top = stack.pop()
      if (!top) return `第 ${i + 1} 个字符是多出来的「${ch}」（前面没有对应的开括号）。附近：${around(text, i)}`
      if (CLOSER[top.ch] !== ch) {
        return (
          `括号不配对：第 ${i + 1} 个字符是「${ch}」，但离它最近的还没关上的是第 ${top.at + 1} 个字符开的${BRACKET_NAME[top.ch]}` +
          `——多半是这前面少写了一个「${CLOSER[top.ch]}」。附近：${around(text, i)}`
        )
      }
    }
  }
  if (inString) return `第 ${stringAt + 1} 个字符开始的字符串没有闭合（少一个 "，或者字符串里的引号没写成 \\"）。附近：${around(text, stringAt)}`
  if (stack.length) {
    const open = stack.map((item) => CLOSER[item.ch]).reverse().join('')
    return `参数没写完：结尾还差「${open}」${stack.length > 1 ? `（${stack.length} 个括号没关上）` : ''}。如果参数很长，可能是输出被截断了，把内容拆小一点分几次调用`
  }
  const pos = /position (\d+)/.exec(parseError)
  const at = pos ? Number(pos[1]) : -1
  return at >= 0 ? `${parseError}。附近：${around(text, Math.min(at, Math.max(0, text.length - 1)))}` : parseError
}

export function parseToolArgs(raw: string | undefined | null): ToolArgsResult {
  let text = (raw ?? '').trim()
  if (!text) return { ok: true, args: {}, fixes: [] }
  const fixes: string[] = []

  const direct = tryParse(text)
  if (direct.ok) return asArgs(direct.value, fixes)

  const fence = /^```[a-zA-Z0-9_-]*\s*\n?([\s\S]*?)\n?\s*```$/.exec(text)
  if (fence) {
    text = (fence[1] ?? '').trim()
    fixes.push('去掉了外面的代码块围栏')
    const unfenced = tryParse(text)
    if (unfenced.ok) return asArgs(unfenced.value, fixes)
  }

  const cleaned = sanitize(text)
  if (cleaned.fixes.length) {
    const second = tryParse(cleaned.text)
    if (second.ok) return asArgs(second.value, [...fixes, ...cleaned.fixes])
  }

  // 前后有废话 / 两个对象拼在了一起
  const objects = topLevelObjects(cleaned.text)
  if (objects.length > 1) {
    const parsed = objects.map((item) => tryParse(cleaned.text.slice(item.start, item.end)))
    if (parsed.every((item) => item.ok)) {
      const texts = parsed.map((item) => (item.ok ? JSON.stringify(item.value) : ''))
      if (texts.every((item) => item === texts[0])) {
        return asArgs((parsed[0] as { ok: true; value: unknown }).value, [...fixes, ...cleaned.fixes, `同一份参数重复写了 ${objects.length} 遍，按一遍执行`])
      }
      return {
        ok: false,
        message:
          `工具参数里有 ${objects.length} 个 JSON 对象拼在了一起：一次调用只能传一个对象。` +
          '要调几次就分开发几个工具调用，每个调用各带自己的参数'
      }
    }
  }
  if (objects.length === 1) {
    const only = objects[0] as TopLevel
    const sliced = cleaned.text.slice(only.start, only.end)
    if (only.start > 0 || only.end < cleaned.text.length) {
      const third = tryParse(sliced)
      if (third.ok) return asArgs(third.value, [...fixes, ...cleaned.fixes, '去掉了 JSON 对象前后多出来的文字'])
    }
  }

  const failure = tryParse(cleaned.text)
  const detail = diagnose(cleaned.text, failure.ok ? '' : failure.error)
  return {
    ok: false,
    message: `工具参数不是合法 JSON：${detail}。请改好后重新调用（只传一个 JSON 对象，括号成对，字符串里的引号写成 \\"）`
  }
}

// ── 按 schema 纠正类型 ──

type Schema = {
  type?: unknown
  enum?: unknown
  items?: unknown
  properties?: unknown
}

function asSchema(value: unknown): Schema | null {
  return isPlainObject(value) ? (value as Schema) : null
}

function coerceValue(value: unknown, schemaLike: unknown, path: string, fixes: string[], depth: number): unknown {
  const schema = asSchema(schemaLike)
  if (!schema || depth > 8 || value === undefined) return value
  const type = typeof schema.type === 'string' ? schema.type : ''
  let next = value

  if (type === 'array') {
    if (typeof next === 'string' && next.trim().startsWith('[')) {
      const parsed = tryParse(next.trim())
      if (parsed.ok && Array.isArray(parsed.value)) {
        next = parsed.value
        fixes.push(`${path} 应是数组，收到的是 JSON 字符串，已解开`)
      }
    } else if (typeof next === 'number' || typeof next === 'boolean') {
      // 只包数字 / 布尔：字符串有的工具自己按逗号拆，包成单元素数组反而改了意思
      next = [next]
      fixes.push(`${path} 应是数组，收到单个值，已包成一项`)
    }
    if (Array.isArray(next) && schema.items) {
      const list = next
      const mapped = list.map((item, index) => coerceValue(item, schema.items, `${path}[${index}]`, fixes, depth + 1))
      // 一项都没改就留原数组：调用方靠引用判断「参数有没有被动过」
      if (mapped.some((item, index) => item !== list[index])) next = mapped
    }
    return next
  }

  if (type === 'object') {
    if (typeof next === 'string' && next.trim().startsWith('{')) {
      const parsed = tryParse(next.trim())
      if (parsed.ok && isPlainObject(parsed.value)) {
        next = parsed.value
        fixes.push(`${path} 应是对象，收到的是 JSON 字符串，已解开`)
      }
    }
    const props = isPlainObject(schema.properties) ? schema.properties : null
    if (props && isPlainObject(next)) {
      let copy: Record<string, unknown> | null = null
      for (const [key, sub] of Object.entries(props)) {
        if (!(key in next)) continue
        const before = next[key]
        const after = coerceValue(before, sub, path ? `${path}.${key}` : key, fixes, depth + 1)
        if (after !== before) {
          copy ??= { ...next }
          copy[key] = after
        }
      }
      if (copy) next = copy
    }
    return next
  }

  if (type === 'number' || type === 'integer') {
    if (typeof next === 'string' && next.trim() !== '' && Number.isFinite(Number(next.trim()))) {
      fixes.push(`${path} 应是数字，收到字符串「${next}」，已转成数字`)
      return Number(next.trim())
    }
    return next
  }

  if (type === 'boolean') {
    if (typeof next === 'string' && /^(true|false)$/i.test(next.trim())) {
      fixes.push(`${path} 应是 true / false，收到字符串「${next}」，已转换`)
      return next.trim().toLowerCase() === 'true'
    }
    return next
  }

  if (type === 'string' && (typeof next === 'number' || typeof next === 'boolean')) {
    next = String(next)
    fixes.push(`${path} 应是字符串，收到${kindOf(value)}，已转成字符串`)
  }

  // 枚举：大小写 / 前后空格不一致的认回去（「Landscape」「 fade」）
  if (Array.isArray(schema.enum) && typeof next === 'string' && !schema.enum.includes(next)) {
    const wanted = next.trim().toLowerCase()
    const hit = schema.enum.find((item): item is string => typeof item === 'string' && item.toLowerCase() === wanted)
    if (hit !== undefined) {
      fixes.push(`${path} 的取值「${next}」按可选值改成「${hit}」`)
      return hit
    }
  }
  return next
}

/**
 * 按工具的参数 schema 纠正类型：数组 / 对象被写成 JSON 字符串、数字 / 布尔写成字符串、枚举大小写不对。
 * 只在**能确定意思**时改，改不了的原样留给工具自己报错。返回新对象，不改传进来的那份。
 */
export function coerceToolArgs(
  args: Record<string, unknown>,
  parameters: unknown
): { args: Record<string, unknown>; fixes: string[] } {
  const fixes: string[] = []
  const schema = asSchema(parameters)
  if (!schema) return { args, fixes }
  const out = coerceValue(args, { ...schema, type: 'object' }, '', fixes, 0)
  return { args: isPlainObject(out) ? out : args, fixes }
}

// ── 工具名 ──

/**
 * 模型写出来的工具名 → 真实工具名。
 * 常见的写法差异：带了命名空间前缀（`functions.add_effect`、`default_api:add_effect`）、后面跟了括号、前后空格、大小写。
 */
export function resolveToolName(name: string, known: (candidate: string) => boolean): string {
  if (known(name)) return name
  const cleaned = name
    .trim()
    .replace(/^(functions?|tools?|default_api|api)[.:]/i, '')
    .replace(/\(\s*\)$/, '')
    .trim()
  if (known(cleaned)) return cleaned
  const lower = cleaned.toLowerCase()
  if (known(lower)) return lower
  const snake = lower.replace(/[\s-]+/g, '_')
  if (known(snake)) return snake
  return name
}

/** 编辑距离（只用来给「未知工具」挑几个最像的名字） */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0] as number
    row[0] = i
    for (let j = 1; j <= b.length; j += 1) {
      const temp = row[j] as number
      row[j] = Math.min((row[j] as number) + 1, (row[j - 1] as number) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = temp
    }
  }
  return row[b.length] as number
}

/** 和 name 最像的几个工具名：包含关系优先，其次编辑距离 */
export function similarToolNames(name: string, names: readonly string[], limit = 3): string[] {
  const key = name.trim().toLowerCase()
  if (!key) return []
  const parts = key.split(/[_\s.-]+/).filter((part) => part.length >= 3)
  return names
    .map((candidate) => {
      const lower = candidate.toLowerCase()
      const contains = lower.includes(key) || key.includes(lower)
      const shared = parts.filter((part) => lower.includes(part)).length
      return { candidate, score: contains ? -100 : distance(key, lower) - shared * 3 }
    })
    .filter((item) => item.score <= Math.max(4, Math.floor(key.length / 2)))
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((item) => item.candidate)
}
