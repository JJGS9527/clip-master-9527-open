/**
 * 读音效文件自带的「名称 / 描述」标签（音效窗口的卡片名、搜索都先用它，见 main/sfxTags.ts）。
 *
 * 不跑 ffprobe：已装版外部资产的音效有一万多个，每个起一次进程要好几分钟。
 * 这里只按格式小块读文件头：
 * - OGG / Opus：拼第一个逻辑流的页，取 Vorbis 注释包（\x03vorbis）或 OpusTags 包；
 * - FLAC：VORBIS_COMMENT 元数据块（前面带 ID3 的先跳过）；
 * - MP3：ID3v2.2 / 2.3 / 2.4 的 TIT2、COMM（以及 TXXX:DESCRIPTION）；
 * - WAV：RIFF 逐块走到 LIST/INFO 的 INAM、ICMT；
 * - M4A / MP4：moov › udta › meta › ilst 的 ©nam、desc、©cmt。
 * 键不分大小写；描述 = DESCRIPTION，没有就用 COMMENT。读不出、格式不认识一律返回 {}，不抛。
 *
 * 只 import node: 模块（自检脚本会把这个文件单独编译了跑）。
 */
import { open, type FileHandle } from 'node:fs/promises'
import { extname } from 'node:path'

export type SfxTagInfo = { title?: string; description?: string }

/** 标签块最多读这么多字节（带封面图的 Vorbis 注释 / ID3 可能很大，超过就不读了） */
const MAX_TAG_BYTES = 8 * 1024 * 1024

type Src = { size: number; read(pos: number, len: number): Promise<Buffer> }

async function withFile<T>(path: string, run: (src: Src) => Promise<T>): Promise<T> {
  const fh: FileHandle = await open(path, 'r')
  try {
    const size = (await fh.stat()).size
    const src: Src = {
      size,
      async read(pos, len) {
        const want = Math.max(0, Math.min(len, size - pos))
        if (want <= 0) return Buffer.alloc(0)
        const buf = Buffer.alloc(want)
        const { bytesRead } = await fh.read(buf, 0, want, pos)
        return bytesRead === want ? buf : buf.subarray(0, bytesRead)
      }
    }
    return await run(src)
  } finally {
    await fh.close()
  }
}

/** 收到的原始键值（键已转大写），同一个键只留第一个 */
type Raw = Map<string, string>

function put(raw: Raw, key: string, value: string): void {
  const k = key.trim().toUpperCase()
  const v = value.replace(/\0+$/g, '').trim()
  if (!k || !v || raw.has(k)) return
  raw.set(k, v)
}

function finish(raw: Raw, titleKeys: string[], descKeys: string[]): SfxTagInfo {
  const out: SfxTagInfo = {}
  for (const key of titleKeys) {
    const v = raw.get(key)
    if (v) {
      out.title = v
      break
    }
  }
  for (const key of descKeys) {
    const v = raw.get(key)
    if (v) {
      out.description = v
      break
    }
  }
  return out
}

const utf8Strict = new TextDecoder('utf-8', { fatal: true })

/** 先按 UTF-8，不合法再按 latin1（WAV 的 INFO 块没有规定编码） */
function utf8OrLatin1(buf: Buffer): string {
  try {
    return utf8Strict.decode(buf)
  } catch {
    return buf.toString('latin1')
  }
}

// ---------------------------------------------------------------- Vorbis 注释（OGG / Opus / FLAC 共用）

function parseVorbisComment(buf: Buffer, offset: number, raw: Raw): void {
  let p = offset
  if (p + 4 > buf.length) return
  const vendorLen = buf.readUInt32LE(p)
  p += 4 + vendorLen
  if (p + 4 > buf.length) return
  const count = buf.readUInt32LE(p)
  p += 4
  for (let i = 0; i < count && p + 4 <= buf.length; i += 1) {
    const len = buf.readUInt32LE(p)
    p += 4
    if (p + len > buf.length) return
    const text = buf.subarray(p, p + len).toString('utf8')
    p += len
    const eq = text.indexOf('=')
    if (eq > 0) put(raw, text.slice(0, eq), text.slice(eq + 1))
  }
}

async function readOgg(src: Src): Promise<Raw> {
  const raw: Raw = new Map()
  let pos = 0
  let serial: number | null = null
  const packets: Buffer[] = []
  let current: Buffer[] = []
  let total = 0
  while (pos + 27 <= src.size && packets.length < 2 && total < MAX_TAG_BYTES) {
    const head = await src.read(pos, 27)
    if (head.length < 27 || head.toString('latin1', 0, 4) !== 'OggS') break
    const nsegs = head[26]
    const table = await src.read(pos + 27, nsegs)
    if (table.length < nsegs) break
    let bodyLen = 0
    for (const n of table) bodyLen += n
    const pageSerial = head.readUInt32LE(14)
    const bodyPos = pos + 27 + nsegs
    pos = bodyPos + bodyLen
    if (serial === null) serial = pageSerial
    if (pageSerial !== serial) continue
    const body = await src.read(bodyPos, bodyLen)
    total += body.length
    let at = 0
    for (const n of table) {
      current.push(body.subarray(at, at + n))
      at += n
      if (n < 255) {
        packets.push(Buffer.concat(current))
        current = []
        if (packets.length >= 2) break
      }
    }
  }
  const comment = packets[1]
  if (!comment) return raw
  if (comment.length >= 7 && comment[0] === 3 && comment.toString('latin1', 1, 7) === 'vorbis') parseVorbisComment(comment, 7, raw)
  else if (comment.toString('latin1', 0, 8) === 'OpusTags') parseVorbisComment(comment, 8, raw)
  return raw
}

/** ID3v2 标签头的总长（含 10 字节头），不是 ID3 就是 0 */
function id3Length(head: Buffer): number {
  if (head.length < 10 || head.toString('latin1', 0, 3) !== 'ID3') return 0
  const size = ((head[6] & 0x7f) << 21) | ((head[7] & 0x7f) << 14) | ((head[8] & 0x7f) << 7) | (head[9] & 0x7f)
  const footer = head[5] & 0x10 ? 10 : 0
  return 10 + size + footer
}

async function readFlac(src: Src): Promise<Raw> {
  const raw: Raw = new Map()
  let pos = id3Length(await src.read(0, 10))
  if ((await src.read(pos, 4)).toString('latin1') !== 'fLaC') return raw
  pos += 4
  for (let guard = 0; guard < 128 && pos + 4 <= src.size; guard += 1) {
    const h = await src.read(pos, 4)
    if (h.length < 4) break
    const last = (h[0] & 0x80) !== 0
    const type = h[0] & 0x7f
    const len = (h[1] << 16) | (h[2] << 8) | h[3]
    if (type === 4) {
      if (len <= MAX_TAG_BYTES) parseVorbisComment(await src.read(pos + 4, len), 0, raw)
      break
    }
    pos += 4 + len
    if (last) break
  }
  return raw
}

// ---------------------------------------------------------------- MP3（ID3v2）

/** 按 ID3 的文本编码解一段（0 = latin1、1 = 带 BOM 的 UTF-16、2 = UTF-16BE、3 = UTF-8） */
function decodeId3(buf: Buffer, enc: number): string {
  if (enc === 3) return buf.toString('utf8')
  if (enc === 0) return buf.toString('latin1')
  let b = buf
  let le = enc === 1
  if (enc === 1 && b.length >= 2) {
    if (b[0] === 0xfe && b[1] === 0xff) {
      le = false
      b = b.subarray(2)
    } else if (b[0] === 0xff && b[1] === 0xfe) {
      le = true
      b = b.subarray(2)
    }
  }
  const even = b.subarray(0, b.length - (b.length % 2))
  if (le) return even.toString('utf16le')
  const swapped = Buffer.from(even)
  swapped.swap16()
  return swapped.toString('utf16le')
}

/** 找一段编码文字的结束符（0/3 是一个 0 字节，1/2 是对齐的两个 0 字节）：返回 [正文结束, 下一段开始] */
function id3Terminator(buf: Buffer, from: number, enc: number): [number, number] {
  if (enc === 1 || enc === 2) {
    for (let i = from; i + 1 < buf.length; i += 2) if (buf[i] === 0 && buf[i + 1] === 0) return [i, i + 2]
    return [buf.length, buf.length]
  }
  const i = buf.indexOf(0, from)
  return i < 0 ? [buf.length, buf.length] : [i, i + 1]
}

/** 文本帧可能有多个值（用 0 隔开）：只取第一个 */
function firstId3Text(buf: Buffer, from: number, enc: number): string {
  const [end] = id3Terminator(buf, from, enc)
  return decodeId3(buf.subarray(from, end), enc)
}

async function readMp3(src: Src): Promise<Raw> {
  const raw: Raw = new Map()
  const head = await src.read(0, 10)
  const total = id3Length(head)
  if (!total) return raw
  const major = head[3]
  if (major < 2 || major > 4) return raw
  const tag = await src.read(10, Math.min(total - 10, MAX_TAG_BYTES))
  let p = 0
  if (head[5] & 0x40 && major >= 3) {
    // 扩展头：2.3 的长度不含自己的 4 字节，2.4 的是 syncsafe 且含自己
    if (tag.length < 4) return raw
    p = major === 4 ? ((tag[0] & 0x7f) << 21) | ((tag[1] & 0x7f) << 14) | ((tag[2] & 0x7f) << 7) | (tag[3] & 0x7f) : tag.readUInt32BE(0) + 4
  }
  const idLen = major === 2 ? 3 : 4
  const headLen = major === 2 ? 6 : 10
  let comment: string | undefined
  let namedComment: string | undefined
  while (p + headLen <= tag.length) {
    const id = tag.toString('latin1', p, p + idLen)
    if (!/^[A-Z0-9]+$/.test(id)) break
    let size: number
    if (major === 2) size = (tag[p + 3] << 16) | (tag[p + 4] << 8) | tag[p + 5]
    else if (major === 4) size = ((tag[p + 4] & 0x7f) << 21) | ((tag[p + 5] & 0x7f) << 14) | ((tag[p + 6] & 0x7f) << 7) | (tag[p + 7] & 0x7f)
    else size = tag.readUInt32BE(p + 4)
    const flags = major === 2 ? 0 : tag.readUInt16BE(p + 8)
    let body = tag.subarray(p + headLen, Math.min(tag.length, p + headLen + size))
    p += headLen + size
    // 压缩 / 加密的帧不解；2.4 的「数据长度指示」多出 4 字节先跳过（不同步标志不处理）
    if (major === 3 && flags & 0x00c0) continue
    if (major === 4) {
      if (flags & 0x000c) continue
      if (flags & 0x0001) body = body.subarray(4)
    }
    if (body.length < 1) continue
    const enc = body[0]
    if (id === 'TIT2' || id === 'TT2') {
      put(raw, 'TITLE', firstId3Text(body, 1, enc))
    } else if (id === 'COMM' || id === 'COM') {
      if (body.length < 4) continue
      const [descEnd, textFrom] = id3Terminator(body, 4, enc)
      const desc = decodeId3(body.subarray(4, descEnd), enc).trim()
      const text = firstId3Text(body, textFrom, enc)
      if (!desc) comment ??= text
      else namedComment ??= text
    } else if (id === 'TXXX' || id === 'TXX') {
      const [descEnd, textFrom] = id3Terminator(body, 1, enc)
      const desc = decodeId3(body.subarray(1, descEnd), enc).trim()
      // ffmpeg 写 MP3 时把 -metadata comment= / description= 写成 TXXX:comment / TXXX:description（不是 COMM），ffprobe 读出来就是 comment
      const key = desc.toUpperCase()
      if (key === 'DESCRIPTION' || key === 'COMMENT') put(raw, key, firstId3Text(body, textFrom, enc))
    }
  }
  const pick = comment ?? namedComment
  if (pick) put(raw, 'COMMENT', pick)
  return raw
}

// ---------------------------------------------------------------- WAV（RIFF LIST/INFO）

async function readWav(src: Src): Promise<Raw> {
  const raw: Raw = new Map()
  const head = await src.read(0, 12)
  if (head.length < 12 || head.toString('latin1', 0, 4) !== 'RIFF' || head.toString('latin1', 8, 12) !== 'WAVE') return raw
  let pos = 12
  for (let guard = 0; guard < 512 && pos + 8 <= src.size; guard += 1) {
    const h = await src.read(pos, 8)
    if (h.length < 8) break
    const id = h.toString('latin1', 0, 4)
    const size = h.readUInt32LE(4)
    if (id === 'LIST' && size >= 4 && size <= MAX_TAG_BYTES) {
      const body = await src.read(pos + 8, size)
      if (body.toString('latin1', 0, 4) === 'INFO') {
        let p = 4
        while (p + 8 <= body.length) {
          const sub = body.toString('latin1', p, p + 4)
          const len = body.readUInt32LE(p + 4)
          const value = body.subarray(p + 8, Math.min(body.length, p + 8 + len))
          const end = value.indexOf(0)
          const text = utf8OrLatin1(end < 0 ? value : value.subarray(0, end))
          if (sub === 'INAM') put(raw, 'TITLE', text)
          else if (sub === 'ICMT') put(raw, 'COMMENT', text)
          p += 8 + len + (len % 2)
        }
      }
    }
    // 流式写出的 data 块长度可能是 0xFFFFFFFF：后面不会再有块
    if (size === 0xffffffff) break
    pos += 8 + size + (size % 2)
  }
  return raw
}

// ---------------------------------------------------------------- M4A / MP4（iTunes 元数据）

type Atom = { type: string; start: number; body: number; end: number }

async function childAtoms(src: Src, from: number, to: number): Promise<Atom[]> {
  const out: Atom[] = []
  let pos = from
  for (let guard = 0; guard < 4096 && pos + 8 <= to; guard += 1) {
    const h = await src.read(pos, 16)
    if (h.length < 8) break
    let size = h.readUInt32BE(0)
    const type = h.toString('latin1', 4, 8)
    let body = pos + 8
    if (size === 1) {
      if (h.length < 16) break
      size = Number(h.readBigUInt64BE(8))
      body = pos + 16
    } else if (size === 0) {
      size = to - pos
    }
    if (size < body - pos || pos + size > to) break
    out.push({ type, start: pos, body, end: pos + size })
    pos += size
  }
  return out
}

async function findAtom(src: Src, from: number, to: number, type: string): Promise<Atom | undefined> {
  for (const atom of await childAtoms(src, from, to)) if (atom.type === type) return atom
  return undefined
}

async function readM4a(src: Src): Promise<Raw> {
  const raw: Raw = new Map()
  const moov = await findAtom(src, 0, src.size, 'moov')
  if (!moov) return raw
  const metas: Atom[] = []
  const udta = await findAtom(src, moov.body, moov.end, 'udta')
  if (udta) {
    const meta = await findAtom(src, udta.body, udta.end, 'meta')
    if (meta) metas.push(meta)
  }
  const direct = await findAtom(src, moov.body, moov.end, 'meta')
  if (direct) metas.push(direct)
  const keys: Record<string, string> = { '\u00a9nam': 'TITLE', desc: 'DESCRIPTION', '\u00a9cmt': 'COMMENT' }
  for (const meta of metas) {
    // meta 是 full box：子 atom 前面有 4 字节版本 / 标志
    const ilst = await findAtom(src, meta.body + 4, meta.end, 'ilst')
    if (!ilst) continue
    for (const item of await childAtoms(src, ilst.body, ilst.end)) {
      const key = keys[item.type]
      if (!key || item.end - item.body > MAX_TAG_BYTES) continue
      const data = await findAtom(src, item.body, item.end, 'data')
      if (!data || data.end - data.body < 8) continue
      const buf = await src.read(data.body, data.end - data.body)
      const kind = buf.readUInt32BE(0) & 0xffffff
      const value = buf.subarray(8)
      put(raw, key, kind === 2 ? decodeId3(value, 2) : value.toString('utf8'))
    }
  }
  return raw
}

// ---------------------------------------------------------------- 入口

const TITLE_KEYS = ['TITLE']
const DESC_KEYS = ['DESCRIPTION', 'COMMENT']

/** 读一个音效文件的名称 / 描述标签；读不出返回 {}，不抛 */
export async function readSfxTags(path: string): Promise<SfxTagInfo> {
  try {
    const ext = extname(path).toLowerCase()
    return await withFile(path, async (src) => {
      let raw: Raw
      if (ext === '.ogg' || ext === '.oga' || ext === '.opus') raw = await readOgg(src)
      else if (ext === '.flac') raw = await readFlac(src)
      else if (ext === '.mp3') raw = await readMp3(src)
      else if (ext === '.wav' || ext === '.wave') raw = await readWav(src)
      else if (ext === '.m4a' || ext === '.mp4' || ext === '.aac' || ext === '.m4b') raw = await readM4a(src)
      else {
        // 扩展名不认识：按文件头猜一下
        const magic = (await src.read(0, 12)).toString('latin1')
        if (magic.startsWith('OggS')) raw = await readOgg(src)
        else if (magic.startsWith('fLaC')) raw = await readFlac(src)
        else if (magic.startsWith('ID3')) raw = await readMp3(src)
        else if (magic.startsWith('RIFF')) raw = await readWav(src)
        else if (magic.slice(4, 8) === 'ftyp') raw = await readM4a(src)
        else raw = new Map()
      }
      return finish(raw, TITLE_KEYS, DESC_KEYS)
    })
  } catch {
    return {}
  }
}

/** 自检脚本用：把原始键值也吐出来（键已转大写） */
export async function readSfxTagsRaw(path: string): Promise<Record<string, string>> {
  try {
    const ext = extname(path).toLowerCase()
    return await withFile(path, async (src) => {
      const raw =
        ext === '.flac' ? await readFlac(src) : ext === '.mp3' ? await readMp3(src) : ext === '.wav' ? await readWav(src) : ext === '.m4a' ? await readM4a(src) : await readOgg(src)
      return Object.fromEntries(raw)
    })
  } catch {
    return {}
  }
}
