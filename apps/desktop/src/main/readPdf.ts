import { constants as zlibConstants, inflateRawSync, inflateSync } from 'node:zlib'

/**
 * 从 PDF 里读出文字（给 AI 当资料用，不是排版还原）。
 *
 * ## 为什么自己写
 *
 * 和 docx / xlsx 一样不引依赖（见 readDocument.ts 的说明）。只需要「文字 + 大致的换行」，
 * 用不着完整的 PDF 渲染器：
 * 1. 扫出所有 `N G obj … endobj`，再展开对象流（ObjStm，PDF 1.5 之后很常见）；
 * 2. 从 Catalog 走页面树拿到页序，资源（字体、表单 XObject）按规范向下继承；
 * 3. 解内容流（Flate / ASCIIHex / ASCII85），只认文字相关的操作符（Tf Tj TJ ' " Td TD Tm T* cm q Q Do）；
 * 4. 字节 → 字：优先 ToUnicode CMap；中文常见的预定义编码（UniGB-UCS2、GBK-EUC 等）按编码解；
 *    简单字体按 WinAnsi + Differences 字形名。
 *
 * ## 读不了的情况（明确报错，不给乱码）
 *
 * - 加密的 PDF（哪怕能直接打开，内容流也是加密存放的）；
 * - 扫描件 / 图片版（整页是图片，没有文字层）；
 * - 只用字形编号、又没带 ToUnicode 的字体（读出来只能是乱码）。
 */

type PdfName = { kind: 'name'; value: string }
type PdfStr = { kind: 'str'; bytes: Buffer }
type PdfRef = { kind: 'ref'; num: number }
type PdfDict = { kind: 'dict'; map: Map<string, PdfValue> }
type PdfOp = { kind: 'op'; value: string }
type PdfValue = number | boolean | null | PdfName | PdfStr | PdfRef | PdfDict | PdfOp | PdfValue[]

type PdfObject = { value: PdfValue; stream?: Buffer }

type Token =
  | { t: 'num'; v: number }
  | { t: 'str'; v: Buffer }
  | { t: 'name'; v: string }
  | { t: 'kw'; v: string }
  | { t: 'punct'; v: '<<' | '>>' | '[' | ']' | '{' | '}' }

const WHITE = new Uint8Array(256)
for (const code of [0x00, 0x09, 0x0a, 0x0c, 0x0d, 0x20]) WHITE[code] = 1
const DELIM = new Uint8Array(256)
for (const code of [0x28, 0x29, 0x3c, 0x3e, 0x5b, 0x5d, 0x7b, 0x7d, 0x2f, 0x25]) DELIM[code] = 1
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)$/

class Lexer {
  pos: number

  constructor(
    readonly buf: Buffer,
    start = 0,
    readonly end = buf.length
  ) {
    this.pos = start
  }

  byte(at: number): number {
    return this.buf[at] ?? 0
  }

  skipWhite(): void {
    while (this.pos < this.end) {
      const code = this.byte(this.pos)
      if (WHITE[code]) {
        this.pos += 1
        continue
      }
      if (code === 0x25) {
        // % 注释到行尾
        while (this.pos < this.end && this.byte(this.pos) !== 0x0a && this.byte(this.pos) !== 0x0d) this.pos += 1
        continue
      }
      break
    }
  }

  next(): Token | null {
    for (let guard = 0; guard < 8; guard += 1) {
      this.skipWhite()
      if (this.pos >= this.end) return null
      const code = this.byte(this.pos)
      if (code === 0x28) return { t: 'str', v: this.literal() }
      if (code === 0x3c) {
        if (this.byte(this.pos + 1) === 0x3c) {
          this.pos += 2
          return { t: 'punct', v: '<<' }
        }
        return { t: 'str', v: this.hex() }
      }
      if (code === 0x3e) {
        this.pos += 1
        if (this.byte(this.pos) === 0x3e) {
          this.pos += 1
          return { t: 'punct', v: '>>' }
        }
        continue
      }
      if (code === 0x5b || code === 0x5d || code === 0x7b || code === 0x7d) {
        this.pos += 1
        return { t: 'punct', v: String.fromCharCode(code) as '[' | ']' | '{' | '}' }
      }
      if (code === 0x2f) return { t: 'name', v: this.name() }
      if (code === 0x29) {
        // 多出来的右括号：跳过
        this.pos += 1
        continue
      }
      const start = this.pos
      while (this.pos < this.end && !WHITE[this.byte(this.pos)] && !DELIM[this.byte(this.pos)]) this.pos += 1
      const word = this.buf.toString('latin1', start, this.pos)
      return NUMBER.test(word) ? { t: 'num', v: Number(word) } : { t: 'kw', v: word }
    }
    return null
  }

  private literal(): Buffer {
    this.pos += 1
    let depth = 1
    const out: number[] = []
    while (this.pos < this.end) {
      const code = this.byte(this.pos)
      this.pos += 1
      if (code === 0x5c) {
        const next = this.byte(this.pos)
        this.pos += 1
        if (next === 0x6e) out.push(0x0a)
        else if (next === 0x72) out.push(0x0d)
        else if (next === 0x74) out.push(0x09)
        else if (next === 0x62) out.push(0x08)
        else if (next === 0x66) out.push(0x0c)
        else if (next === 0x0d) {
          // 行尾续行：\ + CR(LF) 什么都不产生
          if (this.byte(this.pos) === 0x0a) this.pos += 1
        } else if (next === 0x0a) {
          // 同上
        } else if (next >= 0x30 && next <= 0x37) {
          let value = next - 0x30
          for (let k = 0; k < 2; k += 1) {
            const digit = this.byte(this.pos)
            if (digit < 0x30 || digit > 0x37) break
            value = value * 8 + digit - 0x30
            this.pos += 1
          }
          out.push(value & 0xff)
        } else out.push(next)
        continue
      }
      if (code === 0x28) depth += 1
      else if (code === 0x29) {
        depth -= 1
        if (depth === 0) break
      }
      out.push(code)
    }
    return Buffer.from(out)
  }

  private hex(): Buffer {
    this.pos += 1
    let digits = ''
    while (this.pos < this.end) {
      const code = this.byte(this.pos)
      this.pos += 1
      if (code === 0x3e) break
      if ((code >= 0x30 && code <= 0x39) || (code >= 0x41 && code <= 0x46) || (code >= 0x61 && code <= 0x66)) {
        digits += String.fromCharCode(code)
      }
    }
    return Buffer.from(digits.length % 2 ? `${digits}0` : digits, 'hex')
  }

  private name(): string {
    this.pos += 1
    const start = this.pos
    while (this.pos < this.end && !WHITE[this.byte(this.pos)] && !DELIM[this.byte(this.pos)]) this.pos += 1
    // #xx 转义（名字里的空格、非 ASCII 字节）
    return this.buf
      .toString('latin1', start, this.pos)
      .replace(/#([0-9a-fA-F]{2})/g, (_m, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
  }
}

function isDict(value: PdfValue | undefined): value is PdfDict {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && (value as PdfDict).kind === 'dict'
}

function isName(value: PdfValue | undefined): value is PdfName {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && (value as PdfName).kind === 'name'
}

function isStr(value: PdfValue | undefined): value is PdfStr {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && (value as PdfStr).kind === 'str'
}

function isRef(value: PdfValue | undefined): value is PdfRef {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && (value as PdfRef).kind === 'ref'
}

function numOf(value: PdfValue | undefined, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * 解析一个值。allowRefs：文件结构里 `12 0 R` 是引用；内容流里没有引用，
 * 关掉可以省掉每个数字都往后多看两个 token 的开销（内容流里全是坐标）。
 */
function parseValue(lx: Lexer, first: Token | null, allowRefs: boolean, depth = 0): PdfValue | undefined {
  const tok = first ?? lx.next()
  if (!tok || depth > 64) return undefined
  switch (tok.t) {
    case 'num': {
      if (!allowRefs || !Number.isInteger(tok.v) || tok.v < 0) return tok.v
      const save = lx.pos
      const second = lx.next()
      if (second && second.t === 'num' && Number.isInteger(second.v)) {
        const third = lx.next()
        if (third && third.t === 'kw' && third.v === 'R') return { kind: 'ref', num: tok.v }
      }
      lx.pos = save
      return tok.v
    }
    case 'str':
      return { kind: 'str', bytes: tok.v }
    case 'name':
      return { kind: 'name', value: tok.v }
    case 'kw':
      if (tok.v === 'true') return true
      if (tok.v === 'false') return false
      if (tok.v === 'null') return null
      return { kind: 'op', value: tok.v }
    case 'punct': {
      if (tok.v === '[') {
        const items: PdfValue[] = []
        for (let guard = 0; guard < 1_000_000; guard += 1) {
          const next = lx.next()
          if (!next || (next.t === 'punct' && next.v === ']')) break
          const value = parseValue(lx, next, allowRefs, depth + 1)
          if (value !== undefined) items.push(value)
        }
        return items
      }
      if (tok.v === '<<') {
        const map = new Map<string, PdfValue>()
        for (let guard = 0; guard < 100_000; guard += 1) {
          const key = lx.next()
          if (!key || (key.t === 'punct' && key.v === '>>')) break
          if (key.t !== 'name') continue
          const value = parseValue(lx, null, allowRefs, depth + 1)
          if (value !== undefined) map.set(key.v, value)
        }
        return { kind: 'dict', map }
      }
      return undefined
    }
  }
}

/** 单个流最多解出多少字节：文字内容流很少过几 MB，超过这个数的多半是图片或者恶意构造的「解压炸弹」 */
const MAX_STREAM_BYTES = 48 * 1024 * 1024
/** 一份 PDF 总共最多解多少字节：解析跑在主进程里，不能让一个文件把内存吃光 */
const MAX_TOTAL_DECODED = 256 * 1024 * 1024

function inflateLoose(data: Buffer): Buffer | null {
  const limit = { maxOutputLength: MAX_STREAM_BYTES }
  try {
    return inflateSync(data, limit)
  } catch {
    // 截断 / 尾部带垃圾的流很常见：按「能解多少解多少」再试（超过上限同样会抛，落到最后返回 null）
  }
  try {
    return inflateSync(data, { ...limit, finishFlush: zlibConstants.Z_SYNC_FLUSH })
  } catch {
    // 个别生成器写的是不带 zlib 头的裸 deflate
  }
  try {
    return inflateRawSync(data, { ...limit, finishFlush: zlibConstants.Z_SYNC_FLUSH })
  } catch {
    return null
  }
}

function asciiHexDecode(data: Buffer): Buffer {
  const hex = data
    .toString('latin1')
    .replace(/>[\s\S]*$/, '')
    .replace(/[^0-9a-fA-F]/g, '')
  return Buffer.from(hex.length % 2 ? `${hex}0` : hex, 'hex')
}

function ascii85Decode(data: Buffer): Buffer {
  const text = data.toString('latin1')
  const open = text.indexOf('<~')
  const out: number[] = []
  let group: number[] = []
  const flush = (count: number): void => {
    let value = 0
    for (const digit of group) value = value * 85 + digit
    const bytes = [(value >>> 24) & 255, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]
    out.push(...bytes.slice(0, count))
  }
  for (let i = open >= 0 ? open + 2 : 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code === 0x7e) break
    if (code === 0x7a && group.length === 0) {
      out.push(0, 0, 0, 0)
      continue
    }
    if (code < 33 || code > 117) continue
    group.push(code - 33)
    if (group.length === 5) {
      flush(4)
      group = []
    }
  }
  if (group.length > 1) {
    const count = group.length - 1
    while (group.length < 5) group.push(84)
    flush(count)
  }
  return Buffer.from(out)
}

const decoders = new Map<string, { decode: (input: Uint8Array) => string }>()
function decodeWith(label: string, bytes: Uint8Array): string {
  let decoder = decoders.get(label)
  if (!decoder) {
    try {
      decoder = new TextDecoder(label)
    } catch {
      decoder = new TextDecoder('latin1')
    }
    decoders.set(label, decoder)
  }
  return decoder.decode(bytes)
}

const ALL_BYTES = Uint8Array.from({ length: 256 }, (_v, i) => i)
/** WinAnsi（≈ cp1252）码表：简单字体没有 ToUnicode 时的兜底 */
const WIN_ANSI = decodeWith('windows-1252', ALL_BYTES)
/** MacRoman 码表（WHATWG 里叫 macintosh） */
const MAC_ROMAN = decodeWith('macintosh', ALL_BYTES)

/** 常见字形名 → 字（Differences 里只写字形名） */
const GLYPHS: Record<string, string> = {
  space: ' ',
  exclam: '!',
  quotedbl: '"',
  numbersign: '#',
  dollar: '$',
  percent: '%',
  ampersand: '&',
  quotesingle: "'",
  quoteright: '’',
  quoteleft: '‘',
  quotedblleft: '“',
  quotedblright: '”',
  parenleft: '(',
  parenright: ')',
  asterisk: '*',
  plus: '+',
  comma: ',',
  hyphen: '-',
  minus: '-',
  period: '.',
  slash: '/',
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  colon: ':',
  semicolon: ';',
  less: '<',
  equal: '=',
  greater: '>',
  question: '?',
  at: '@',
  bracketleft: '[',
  backslash: '\\',
  bracketright: ']',
  asciicircum: '^',
  underscore: '_',
  grave: '`',
  braceleft: '{',
  bar: '|',
  braceright: '}',
  asciitilde: '~',
  bullet: '•',
  endash: '–',
  emdash: '—',
  ellipsis: '…',
  fi: 'fi',
  fl: 'fl',
  ff: 'ff',
  ffi: 'ffi',
  ffl: 'ffl',
  copyright: '©',
  registered: '®',
  trademark: '™',
  degree: '°'
}

function glyphChar(name: string): string | undefined {
  if (name.length === 1) return name
  const known = GLYPHS[name]
  if (known) return known
  const uni = /^uni((?:[0-9A-Fa-f]{4})+)$/.exec(name)
  if (uni) {
    const groups = uni[1]?.match(/.{4}/g) ?? []
    return groups.map((hex) => String.fromCharCode(Number.parseInt(hex, 16))).join('')
  }
  const u = /^u([0-9A-Fa-f]{4,6})$/.exec(name)
  if (u?.[1]) {
    const code = Number.parseInt(u[1], 16)
    return code <= 0x10ffff ? String.fromCodePoint(code) : undefined
  }
  const variant = /^([A-Za-z])\.\w+$/.exec(name)
  return variant?.[1]
}

function bigEndian(bytes: Uint8Array): number {
  let value = 0
  for (const byte of bytes) value = value * 256 + byte
  return value
}

type CMap = { map: Map<number, string>; ranges: Array<{ len: number; lo: number; hi: number }>; lens: number[] }

/** 码 → 表键（码长最多 4 字节，值 < 2^32，乘 8 仍在安全整数内） */
function codeKey(len: number, value: number): number {
  return value * 8 + len
}

function parseCMap(data: Buffer): CMap {
  const lx = new Lexer(data)
  const map = new Map<number, string>()
  const ranges: CMap['ranges'] = []
  const lens = new Set<number>()
  let mode: 'none' | 'space' | 'char' | 'range' = 'none'
  let pending: PdfValue[] = []
  for (let guard = 0; guard < 2_000_000; guard += 1) {
    const tok = lx.next()
    if (!tok) break
    if (tok.t === 'kw') {
      if (tok.v === 'begincodespacerange') mode = 'space'
      else if (tok.v === 'beginbfchar') mode = 'char'
      else if (tok.v === 'beginbfrange') mode = 'range'
      else if (tok.v.startsWith('end')) mode = 'none'
      pending = []
      continue
    }
    if (mode === 'none') continue
    const value = parseValue(lx, tok, false)
    if (value === undefined) continue
    pending.push(value)
    if (mode === 'space' && pending.length === 2) {
      const [lo, hi] = pending
      if (isStr(lo) && isStr(hi) && lo.bytes.length) {
        ranges.push({ len: lo.bytes.length, lo: bigEndian(lo.bytes), hi: bigEndian(hi.bytes) })
        lens.add(lo.bytes.length)
      }
      pending = []
    } else if (mode === 'char' && pending.length === 2) {
      const [src, dst] = pending
      if (isStr(src) && src.bytes.length) {
        lens.add(src.bytes.length)
        if (isStr(dst)) map.set(codeKey(src.bytes.length, bigEndian(src.bytes)), decodeWith('utf-16be', dst.bytes))
        else if (isName(dst)) {
          const char = glyphChar(dst.value)
          if (char) map.set(codeKey(src.bytes.length, bigEndian(src.bytes)), char)
        }
      }
      pending = []
    } else if (mode === 'range' && pending.length === 3) {
      const [lo, hi, dst] = pending
      if (isStr(lo) && isStr(hi) && lo.bytes.length) {
        const len = lo.bytes.length
        const from = bigEndian(lo.bytes)
        // 一段最多展开 65536 个码：坏文件里 00000000..FFFFFFFF 这种范围会把内存吃光
        const to = Math.min(bigEndian(hi.bytes), from + 65_535)
        lens.add(len)
        if (Array.isArray(dst)) {
          for (let code = from, index = 0; code <= to && index < dst.length; code += 1, index += 1) {
            const item = dst[index]
            if (isStr(item)) map.set(codeKey(len, code), decodeWith('utf-16be', item.bytes))
          }
        } else if (isStr(dst)) {
          const base = decodeWith('utf-16be', dst.bytes)
          if (base) {
            const head = base.slice(0, -1)
            const last = base.charCodeAt(base.length - 1)
            for (let code = from; code <= to; code += 1) {
              map.set(codeKey(len, code), head + String.fromCharCode(last + (code - from)))
            }
          }
        }
      }
      pending = []
    }
  }
  return { map, ranges, lens: [...lens].sort((a, b) => a - b) }
}

/** 字节 → 文字 + 前进宽度（千分之一 em，按字体里记的字宽） */
type FontDecoder = (bytes: Buffer) => { text: string; width: number }

const CJK = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/

/**
 * 文字收集。
 *
 * PDF 里没有「空格」和「换行」这种东西，只有「在哪儿画哪几个字」：
 * - 竖向位置变了（超过小半个字高）= 换行；
 * - 同一行上，这一段的起点离上一段的终点隔了一截（超过约五分之一个字宽）= 词间空格。
 *   中文字之间不补空格（两端都是中日韩字符时跳过）。
 */
class TextSink {
  private readonly parts: string[] = []
  chars = 0
  private lastY: number | null = null
  private lastEndX: number | null = null
  private lastChar = ''

  write(text: string, x: number, y: number, endX: number, size: number): void {
    const unit = Math.max(1, size)
    if (this.lastY !== null && Math.abs(y - this.lastY) > unit * 0.45) this.newline()
    else if (
      this.lastEndX !== null &&
      x - this.lastEndX > unit * 0.18 &&
      this.lastChar &&
      !/\s/.test(this.lastChar) &&
      !/^\s/.test(text) &&
      !(CJK.test(this.lastChar) && CJK.test(text.charAt(0)))
    ) {
      this.parts.push(' ')
    }
    this.lastY = y
    this.lastEndX = endX
    this.parts.push(text)
    this.chars += text.length
    this.lastChar = text.charAt(text.length - 1)
  }

  private newline(): void {
    if (this.lastChar && this.lastChar !== '\n') {
      this.parts.push('\n')
      this.lastChar = '\n'
    }
  }

  page(): void {
    this.parts.push('\n\n')
    this.lastChar = '\n'
    this.lastY = null
    this.lastEndX = null
  }

  result(): string {
    return this.parts
      .join('')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  }
}

const IDENTITY: number[] = [1, 0, 0, 1, 0, 0]

/** 矩阵乘法 m × n（PDF 的行向量约定：先 m 后 n） */
function multiply(m: number[], n: number[]): number[] {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = m
  const [na = 1, nb = 0, nc = 0, nd = 1, ne = 0, nf = 0] = n
  return [a * na + b * nc, a * nb + b * nd, c * na + d * nc, c * nb + d * nd, e * na + f * nc + ne, e * nb + f * nd + nf]
}

/** 平移(tx, ty) × m */
function translate(tx: number, ty: number, m: number[]): number[] {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = m
  return [a, b, c, d, tx * a + ty * c + e, tx * b + ty * d + f]
}

class PdfDoc {
  readonly objects = new Map<number, PdfObject>()
  /** 映射得上 / 映射不上的字数：后者占多数说明字体编码读不懂，结果会是乱码 */
  mapped = 0
  unmapped = 0
  private readonly fontCache = new Map<PdfDict, FontDecoder>()

  constructor(
    private readonly buf: Buffer,
    private readonly text: string
  ) {
    this.scan()
    this.expandObjectStreams()
  }

  /** 扫出所有 `N G obj`。同号的后出现的覆盖先出现的（增量更新就是往文件尾追加新版本） */
  private scan(): void {
    const re = /(\d+)\s+(\d+)\s+obj\b/g
    let match: RegExpExecArray | null
    while ((match = re.exec(this.text))) {
      const num = Number(match[1])
      const lx = new Lexer(this.buf, match.index + match[0].length)
      const value = parseValue(lx, null, true)
      if (value === undefined) continue
      lx.skipWhite()
      let stream: Buffer | undefined
      if (isDict(value) && this.text.startsWith('stream', lx.pos)) {
        let start = lx.pos + 6
        if (this.buf[start] === 0x0d) start += 1
        if (this.buf[start] === 0x0a) start += 1
        let end = -1
        const length = value.map.get('Length')
        if (typeof length === 'number' && length >= 0 && start + length <= this.buf.length) {
          if (/^\s*endstream/.test(this.text.slice(start + length, start + length + 32))) end = start + length
        }
        if (end < 0) {
          // 长度是间接引用、或者写错了：退回找 endstream
          const found = this.text.indexOf('endstream', start)
          if (found < 0) continue
          end = found
          if (this.buf[end - 1] === 0x0a) end -= 1
          if (this.buf[end - 1] === 0x0d) end -= 1
        }
        stream = this.buf.subarray(start, Math.max(start, end))
        // 不在流的二进制内容里继续找「N G obj」
        re.lastIndex = Math.max(re.lastIndex, end)
      } else {
        re.lastIndex = Math.max(re.lastIndex, lx.pos)
      }
      this.objects.set(num, stream ? { value, stream } : { value })
    }
  }

  private expandObjectStreams(): void {
    const containers = [...this.objects.values()].filter(
      (item) => isDict(item.value) && this.nameOf(item.value.map.get('Type')) === 'ObjStm' && item.stream
    )
    for (const container of containers) {
      const dict = container.value as PdfDict
      const data = this.decode(dict, container.stream as Buffer)
      if (!data) continue
      const count = numOf(this.deref(dict.map.get('N')))
      const first = numOf(this.deref(dict.map.get('First')), -1)
      if (count <= 0 || first < 0 || first > data.length) continue
      const head = new Lexer(data, 0, first)
      const entries: Array<[number, number]> = []
      for (let index = 0; index < count; index += 1) {
        const a = head.next()
        const b = head.next()
        if (!a || !b || a.t !== 'num' || b.t !== 'num') break
        entries.push([a.v, b.v])
      }
      for (const [num, offset] of entries) {
        if (this.objects.has(num)) continue
        const value = parseValue(new Lexer(data, first + offset), null, true)
        if (value !== undefined) this.objects.set(num, { value })
      }
    }
  }

  deref(value: PdfValue | undefined): PdfValue | undefined {
    let current = value
    for (let hop = 0; hop < 16 && isRef(current); hop += 1) current = this.objects.get(current.num)?.value
    return current
  }

  nameOf(value: PdfValue | undefined): string | undefined {
    const resolved = this.deref(value)
    return isName(resolved) ? resolved.value : undefined
  }

  dictOf(value: PdfValue | undefined): PdfDict | undefined {
    const resolved = this.deref(value)
    return isDict(resolved) ? resolved : undefined
  }

  /** 已经解压出来的总字节数（到 MAX_TOTAL_DECODED 就不再解新的流） */
  private decodedBytes = 0

  decode(dict: PdfDict, raw: Buffer): Buffer | null {
    if (this.decodedBytes > MAX_TOTAL_DECODED) return null
    const data = this.decodeFilters(dict, raw)
    if (data) this.decodedBytes += data.length
    return data
  }

  private decodeFilters(dict: PdfDict, raw: Buffer): Buffer | null {
    const filter = this.deref(dict.map.get('Filter'))
    const filters = Array.isArray(filter) ? filter : filter === undefined || filter === null ? [] : [filter]
    let data = raw
    for (const item of filters) {
      const name = this.nameOf(item)
      if (name === 'FlateDecode' || name === 'Fl') {
        const out = inflateLoose(data)
        if (!out) return null
        data = out
      } else if (name === 'ASCIIHexDecode' || name === 'AHx') data = asciiHexDecode(data)
      else if (name === 'ASCII85Decode' || name === 'A85') data = ascii85Decode(data)
      // 图片压缩（DCT / JPX / CCITT / JBIG2）和 LZW 里没有要的文字
      else return null
    }
    return data
  }

  /** 引用指向的流（解码后） */
  stream(value: PdfValue | undefined): { dict: PdfDict; data: Buffer; num: number } | null {
    if (!isRef(value)) return null
    const object = this.objects.get(value.num)
    if (!object?.stream || !isDict(object.value)) return null
    const data = this.decode(object.value, object.stream)
    return data ? { dict: object.value, data, num: value.num } : null
  }

  /** 页面树 → 按页序排好的页（资源向下继承） */
  pages(): Array<{ dict: PdfDict; resources?: PdfDict }> {
    const out: Array<{ dict: PdfDict; resources?: PdfDict }> = []
    const seen = new Set<PdfDict>()
    const walk = (node: PdfValue | undefined, inherited: PdfDict | undefined, depth: number): void => {
      const dict = this.dictOf(node)
      if (!dict || seen.has(dict) || depth > 64) return
      seen.add(dict)
      const resources = this.dictOf(dict.map.get('Resources')) ?? inherited
      const kids = this.deref(dict.map.get('Kids'))
      if (Array.isArray(kids)) {
        for (const kid of kids) walk(kid, resources, depth + 1)
        return
      }
      out.push({ dict, resources })
    }
    const catalog = [...this.objects.values()].find(
      (item) => isDict(item.value) && this.nameOf(item.value.map.get('Type')) === 'Catalog'
    )
    if (catalog && isDict(catalog.value)) walk(catalog.value.map.get('Pages'), undefined, 0)
    if (!out.length) {
      // 找不到目录（文件坏了一截）：退回按对象号收集所有页
      const loose = [...this.objects.entries()].sort((a, b) => a[0] - b[0])
      for (const [, item] of loose) {
        if (isDict(item.value) && this.nameOf(item.value.map.get('Type')) === 'Page') {
          out.push({ dict: item.value, resources: this.dictOf(item.value.map.get('Resources')) })
        }
      }
    }
    return out
  }

  pageText(page: { dict: PdfDict; resources?: PdfDict }, sink: TextSink): void {
    const raw = page.dict.map.get('Contents')
    const list = this.deref(raw)
    const refs = Array.isArray(list) ? list : [raw]
    const parts: Buffer[] = []
    for (const ref of refs) {
      const stream = this.stream(ref)
      if (stream) parts.push(stream.data, Buffer.from('\n'))
    }
    if (parts.length) this.runContent(Buffer.concat(parts), page.resources, sink, 0, new Set())
  }

  private fontsOf(resources: PdfDict | undefined): Map<string, PdfDict> {
    const out = new Map<string, PdfDict>()
    const fonts = this.dictOf(resources?.map.get('Font'))
    if (!fonts) return out
    for (const [name, value] of fonts.map) {
      const dict = this.dictOf(value)
      if (dict) out.set(name, dict)
    }
    return out
  }

  private fontDecoder(font: PdfDict): FontDecoder {
    const hit = this.fontCache.get(font)
    if (hit) return hit
    const decoder = this.buildFontDecoder(font)
    this.fontCache.set(font, decoder)
    return decoder
  }

  /** 简单字体的字宽（千分之一 em）：FirstChar + Widths，缺的按 MissingWidth / 半个字宽估 */
  private simpleWidths(font: PdfDict): (code: number) => number {
    const first = numOf(this.deref(font.map.get('FirstChar')))
    const descriptor = this.dictOf(font.map.get('FontDescriptor'))
    const missing = numOf(this.deref(descriptor?.map.get('MissingWidth'))) || 500
    const widths = this.deref(font.map.get('Widths'))
    const list = Array.isArray(widths) ? widths.map((item) => numOf(this.deref(item), missing)) : []
    return (code) => list[code - first] ?? missing
  }

  /** CID 字体的字宽：DescendantFonts[0] 的 W 表（两种写法）+ DW 默认宽 */
  private cidWidths(font: PdfDict): { of: (cid: number) => number; dw: number } {
    const descendants = this.deref(font.map.get('DescendantFonts'))
    const cidFont = Array.isArray(descendants) ? this.dictOf(descendants[0]) : undefined
    const dw = numOf(this.deref(cidFont?.map.get('DW')), 1000) || 1000
    const widths = new Map<number, number>()
    const table = this.deref(cidFont?.map.get('W'))
    if (Array.isArray(table)) {
      for (let index = 0; index < table.length;) {
        const first = this.deref(table[index])
        const second = this.deref(table[index + 1])
        if (typeof first !== 'number') {
          index += 1
          continue
        }
        if (Array.isArray(second)) {
          // c [w1 w2 …]：从 c 起逐个
          second.forEach((item, offset) => {
            const width = this.deref(item)
            if (typeof width === 'number') widths.set(first + offset, width)
          })
          index += 2
        } else if (typeof second === 'number') {
          // c1 c2 w：一段同宽
          const width = this.deref(table[index + 2])
          if (typeof width === 'number') for (let cid = first; cid <= Math.min(second, first + 65_535); cid += 1) widths.set(cid, width)
          index += 3
        } else index += 1
      }
    }
    return { of: (cid) => widths.get(cid) ?? dw, dw }
  }

  private buildFontDecoder(font: PdfDict): FontDecoder {
    const composite = this.nameOf(font.map.get('Subtype')) === 'Type0'
    const encodingName = this.nameOf(font.map.get('Encoding')) ?? ''
    const cid = composite ? this.cidWidths(font) : null
    // Identity 编码下码就是 CID，能查到真字宽；别的预定义编码码 ≠ CID，只能按默认宽估
    const identity = /^Identity-[HV]$/.test(encodingName)
    const cidWidth = (code: number): number => (cid ? (identity ? cid.of(code) : cid.dw) : 500)
    const simpleWidth = composite ? null : this.simpleWidths(font)
    const toUnicode = this.stream(font.map.get('ToUnicode'))
    if (toUnicode) {
      const cmap = parseCMap(toUnicode.data)
      if (cmap.map.size) return this.cmapDecoder(cmap, composite, simpleWidth ?? cidWidth)
    }
    if (composite) {
      const dw = cid?.dw ?? 1000
      // 预定义的 Unicode / 国标编码：码本身就能按编码解
      const label = /UCS2|UTF16/i.test(encodingName)
        ? 'utf-16be'
        : /^(GBK|GBK2K|GBpc|GBT|GB)-/i.test(encodingName)
          ? 'gbk'
          : /^(B5|ETen|HKscs|ETHK|CNS)/i.test(encodingName)
            ? 'big5'
            : /RKSJ/i.test(encodingName)
              ? 'shift_jis'
              : /^(KSC|UHC)/i.test(encodingName)
                ? 'euc-kr'
                : ''
      if (label) {
        return (bytes) => {
          const text = decodeWith(label, bytes)
          this.mapped += text.length
          return { text, width: text.length * dw }
        }
      }
      // Identity-H 又没带 ToUnicode：码是字形编号，和字对不上
      return (bytes) => {
        this.unmapped += Math.max(1, bytes.length >> 1)
        let width = 0
        for (let index = 0; index + 1 < bytes.length; index += 2) width += cidWidth(((bytes[index] ?? 0) << 8) | (bytes[index + 1] ?? 0))
        return { text: '', width }
      }
    }
    const differences = new Map<number, string>()
    const encoding = this.dictOf(font.map.get('Encoding'))
    // 基础码表：Mac 上生成的 PDF 常用 MacRoman（引号、破折号的码位和 WinAnsi 不一样）
    const baseName = encoding ? this.nameOf(encoding.map.get('BaseEncoding')) : encodingName
    const base = baseName === 'MacRomanEncoding' ? MAC_ROMAN : WIN_ANSI
    const diffs = encoding ? this.deref(encoding.map.get('Differences')) : undefined
    if (Array.isArray(diffs)) {
      let code = 0
      for (const item of diffs) {
        if (typeof item === 'number') code = item
        else if (isName(item)) {
          const char = glyphChar(item.value)
          if (char !== undefined) differences.set(code, char)
          code += 1
        }
      }
    }
    const widthOf = simpleWidth ?? ((): number => 500)
    return (bytes) => {
      let text = ''
      let width = 0
      for (const byte of bytes) {
        text += differences.get(byte) ?? base.charAt(byte)
        width += widthOf(byte)
      }
      this.mapped += bytes.length
      return { text, width }
    }
  }

  private cmapDecoder(cmap: CMap, composite: boolean, widthOf: (code: number) => number): FontDecoder {
    const lens = cmap.lens.length ? cmap.lens : [composite ? 2 : 1]
    const longest = lens[lens.length - 1] ?? 1
    return (bytes) => {
      let text = ''
      let width = 0
      let index = 0
      while (index < bytes.length) {
        let used = 0
        for (const len of lens) {
          if (index + len > bytes.length) break
          let value = 0
          for (let k = 0; k < len; k += 1) value = value * 256 + (bytes[index + k] ?? 0)
          if (cmap.ranges.length && !cmap.ranges.some((range) => range.len === len && value >= range.lo && value <= range.hi)) {
            continue
          }
          const char = cmap.map.get(codeKey(len, value))
          if (char !== undefined || len === longest) {
            if (char !== undefined) {
              text += char
              this.mapped += 1
            } else this.unmapped += 1
            width += widthOf(value)
            used = len
            break
          }
        }
        index += used || lens[0] || 1
      }
      return { text, width }
    }
  }

  /**
   * 解释一段内容流，只跟踪和文字位置有关的状态：
   * 文本矩阵 Tm / 行矩阵 Tlm（Td TD T* Tm）、字号、水平缩放、行距，外加 CTM（cm q Q）。
   * 每画一段字就算出它在页面上的起点和终点，交给 TextSink 判断换行和词间空格。
   */
  private runContent(
    content: Buffer,
    resources: PdfDict | undefined,
    sink: TextSink,
    depth: number,
    forms: Set<number>,
    baseCtm: number[] = IDENTITY
  ): void {
    const lx = new Lexer(content)
    const fonts = this.fontsOf(resources)
    const operands: PdfValue[] = []
    let font: FontDecoder | null = null
    let fontSize = 12
    let leading = 0
    let hScale = 1
    let tm = IDENTITY
    let tlm = IDENTITY
    let ctm = baseCtm
    const stack: number[][] = []
    const last = (): PdfValue | undefined => operands[operands.length - 1]
    const moveLine = (tx: number, ty: number): void => {
      tlm = translate(tx, ty, tlm)
      tm = tlm
    }
    const show = (bytes: Buffer): void => {
      if (!font) return
      const decoded = font(bytes)
      const start = multiply(tm, ctm)
      tm = translate((decoded.width / 1000) * fontSize * hScale, 0, tm)
      if (!decoded.text) return
      const end = multiply(tm, ctm)
      const size = Math.abs(fontSize) * (Math.hypot(start[2] ?? 0, start[3] ?? 1) || 1)
      sink.write(decoded.text, start[4] ?? 0, start[5] ?? 0, end[4] ?? 0, size)
    }
    for (let guard = 0; guard < 5_000_000; guard += 1) {
      const tok = lx.next()
      if (!tok) break
      if (tok.t !== 'kw') {
        const value = parseValue(lx, tok, false)
        if (value !== undefined) operands.push(value)
        if (operands.length > 64) operands.splice(0, operands.length - 64)
        continue
      }
      switch (tok.v) {
        case 'BT':
          tm = IDENTITY
          tlm = IDENTITY
          break
        case 'Tf': {
          const name = operands[operands.length - 2]
          const size = last()
          if (isName(name)) {
            const dict = fonts.get(name.value)
            font = dict ? this.fontDecoder(dict) : null
          }
          if (typeof size === 'number' && size) fontSize = size
          break
        }
        case 'Td':
        case 'TD': {
          const ty = numOf(last())
          if (tok.v === 'TD') leading = -ty
          moveLine(numOf(operands[operands.length - 2]), ty)
          break
        }
        case 'Tm': {
          const matrix = operands.slice(-6)
          if (matrix.length === 6 && matrix.every((item) => typeof item === 'number')) {
            tlm = matrix as number[]
            tm = tlm
          }
          break
        }
        case 'TL':
          leading = numOf(last())
          break
        case 'Tz':
          hScale = numOf(last(), 100) / 100 || 1
          break
        case 'T*':
          moveLine(0, -leading)
          break
        case 'Tj': {
          const value = last()
          if (isStr(value)) show(value.bytes)
          break
        }
        case "'":
        case '"': {
          moveLine(0, -leading)
          const value = last()
          if (isStr(value)) show(value.bytes)
          break
        }
        case 'TJ': {
          const value = last()
          if (Array.isArray(value)) {
            for (const item of value) {
              if (isStr(item)) show(item.bytes)
              // 数字 = 往回挪多少（千分之一 em）：负数往前挪，词间空格常常就是这么排出来的
              else if (typeof item === 'number') tm = translate((-item / 1000) * fontSize * hScale, 0, tm)
            }
          }
          break
        }
        case 'cm': {
          const matrix = operands.slice(-6)
          if (matrix.length === 6 && matrix.every((item) => typeof item === 'number')) ctm = multiply(matrix as number[], ctm)
          break
        }
        case 'q':
          stack.push(ctm)
          if (stack.length > 64) stack.shift()
          break
        case 'Q':
          ctm = stack.pop() ?? ctm
          break
        case 'Do': {
          const name = last()
          if (!isName(name) || depth >= 4) break
          const xobjects = this.dictOf(resources?.map.get('XObject'))
          const ref = xobjects?.map.get(name.value)
          // 先看原始字典是不是表单：图片 XObject（扫描件每页一张大图）不解压，省掉大量无用功
          const raw = isRef(ref) ? this.objects.get(ref.num)?.value : undefined
          if (!isDict(raw) || this.nameOf(raw.map.get('Subtype')) !== 'Form') break
          const form = this.stream(ref)
          if (!form || forms.has(form.num)) break
          const matrix = this.deref(form.dict.map.get('Matrix'))
          const formCtm =
            Array.isArray(matrix) && matrix.length === 6 && matrix.every((item) => typeof item === 'number')
              ? multiply(matrix as number[], ctm)
              : ctm
          forms.add(form.num)
          this.runContent(form.data, this.dictOf(form.dict.map.get('Resources')) ?? resources, sink, depth + 1, forms, formCtm)
          forms.delete(form.num)
          break
        }
        case 'ID':
          // 内嵌图片：ID 之后是二进制数据，直接跳到 EI
          skipInlineImage(lx)
          break
        default:
          break
      }
      operands.length = 0
    }
  }
}

function skipInlineImage(lx: Lexer): void {
  let index = lx.pos + 1
  while (index + 1 < lx.end) {
    if (
      lx.byte(index) === 0x45 &&
      lx.byte(index + 1) === 0x49 &&
      WHITE[lx.byte(index - 1)] &&
      (index + 2 >= lx.end || WHITE[lx.byte(index + 2)] || DELIM[lx.byte(index + 2)])
    ) {
      lx.pos = index + 2
      return
    }
    index += 1
  }
  lx.pos = lx.end
}

/**
 * 读 PDF 里的文字。读不了（加密 / 扫描件 / 字体编码读不懂）时抛出一句人能看懂、带下一步建议的错误。
 *
 * @param maxChars 读到这么多字就停（后面的页不再解析）
 */
export function readPdfText(buffer: Buffer, maxChars: number): { text: string; pages: number } {
  if (!buffer.subarray(0, 1024).toString('latin1').includes('%PDF-')) {
    throw new Error('不是有效的 PDF 文件（文件头不对）')
  }
  const text = buffer.toString('latin1')
  if (/\/Encrypt\s*(\d+\s+\d+\s+R|<<)/.test(text)) {
    throw new Error(
      '这份 PDF 是加密的（即使能直接打开，正文也是加密存放的），读不出文字。请在阅读器里「打印」成不加密的 PDF，或复制文字成 txt 再给我'
    )
  }
  const doc = new PdfDoc(buffer, text)
  const pages = doc.pages()
  if (!pages.length) throw new Error('这份 PDF 里找不到页面（文件可能不完整）')
  const sink = new TextSink()
  for (const [index, page] of pages.entries()) {
    if (index > 0) sink.page()
    doc.pageText(page, sink)
    if (sink.chars > maxChars * 1.2) break
  }
  const out = sink.result()
  const visible = out.replace(/\s+/g, '')
  // 平均每页不到三个字 = 没有文字层（扫描件）。只看前 50 页：几百页的扫描件偶尔有几页带页码，不该因此放行
  if (visible.length < Math.max(1, Math.min(pages.length, 50) * 3)) {
    throw new Error(
      '这份 PDF 基本读不出文字：多半是扫描件 / 图片版（整页是图片，没有文字层）。可以把要看的页截图附给我，或先用 OCR 转成文字'
    )
  }
  const garbage = (visible.match(/[\uFFFD\u0000-\u0008\u000E-\u001F]/g) ?? []).length
  if (garbage > visible.length * 0.3 || doc.unmapped > doc.mapped * 1.5) {
    throw new Error('这份 PDF 用了读不懂的字体编码，读出来会是乱码。请在阅读器里复制文字成 txt，或另存为 docx 再给我')
  }
  return { text: out, pages: pages.length }
}
