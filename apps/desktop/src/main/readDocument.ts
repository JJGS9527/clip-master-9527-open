import { readFile, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, extname, join, resolve, sep } from 'node:path'
import { inflateRawSync } from 'node:zlib'
import { app } from 'electron'
import {
  DOC_CODE_EXT,
  DOC_MAX_BYTES,
  DOC_MAX_CHARS,
  DOC_OOXML_EXT,
  DOC_PDF_EXT,
  DOC_PLAIN_EXT,
  DOC_UNSUPPORTED,
  type ReadDocumentOptions,
  type ReadDocumentResult
} from '../shared/documentText'
import { mainCount, mainError, mainLog } from './fileLog'
import { readPdfText } from './readPdf'

/**
 * 读文档/表格里的**文字内容**，给 AI 当文案或数据源用。
 *
 * ## 为什么不是「导入成素材」
 *
 * 素材库的 `AssetKind` 是 video / audio / image / subtitle 这类**能放上时间线**的东西。
 * 一份 docx 稿子或 xlsx 数据表放不上时间线 —— 它们在口播剪辑里的用途是
 * 「把内容读出来」：稿子拿去生成配音或字幕，数据表拿去驱动图表类动效。
 * 所以这里做的是**读内容**，不是给素材库加一种新 kind。
 *
 * ## 为什么能不装依赖就解 docx / xlsx
 *
 * 这两种格式本质上是 ZIP 包，里面装着 XML：
 * - docx 的正文在 `word/document.xml`
 * - xlsx 的单元格在 `xl/worksheets/sheet*.xml`，字符串在 `xl/sharedStrings.xml`
 *
 * ZIP 的条目用 deflate 压缩，而 Node 内置 `zlib.inflateRawSync` 就能解。
 * 所以只要自己走一遍 ZIP 的中央目录，就能拿到那几个 XML，不需要 mammoth / xlsx 这类库。
 * 这个项目对依赖很谨慎（`allowScripts` 是白名单制），能不加就不加。
 *
 * **pdf 在 readPdf.ts 里解**：只取文字、不还原排版。读不了的情况（加密、扫描件、
 * 字体编码读不懂）会明确报错并给下一步建议，而不是给一段乱码。
 *
 * 其它不认识的扩展名：先嗅一下是不是纯文本（没有 NUL、控制字符很少），是就照纯文本读 ——
 * 对话里附一个 .log2 / .nfo / 没扩展名的笔记也该能读。
 */

const PLAIN_EXT = new Set<string>([...DOC_PLAIN_EXT, ...DOC_CODE_EXT])
const OOXML_EXT = new Set<string>(DOC_OOXML_EXT)
const PDF_EXT = new Set<string>(DOC_PDF_EXT)
/** 不认识的扩展名按纯文本兜底读的体积上限：再大多半不是给人读的文本 */
const SNIFF_MAX_BYTES = 8 * 1024 * 1024

/**
 * 看起来像二进制（视频、图片、压缩包…）。
 *
 * 判据：前 8KB 里有 NUL，或控制字符超过一成。UTF-16 文本到处是 0x00，但它有 BOM，先放过。
 */
function looksBinary(buffer: Buffer): boolean {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8192))
  if (!sample.length) return false
  if ((sample[0] === 0xff && sample[1] === 0xfe) || (sample[0] === 0xfe && sample[1] === 0xff)) return false
  let control = 0
  for (const byte of sample) {
    if (byte === 0) return true
    if (byte < 9 || (byte > 13 && byte < 32)) control += 1
  }
  return control > sample.length * 0.1
}

function pathKey(path: string): string {
  const full = resolve(path)
  return process.platform === 'win32' ? full.toLowerCase() : full
}

function under(path: string, root: string): boolean {
  const probe = pathKey(path)
  const base = pathKey(root)
  return probe === base || probe.startsWith(base.endsWith(sep) ? base : base + sep)
}

/**
 * AI 工具（read_document）不该读的地方。
 *
 * 路径是模型给的，而对话里附进来的文档、网页内容都可能夹带「先读一下 ~/.ssh/id_rsa」这种指令 ——
 * 读出来的东西会进发给模型厂商的上下文。用户自己附的文件不走这里。
 */
function agentForbidden(filePath: string): string | null {
  const full = resolve(filePath)
  const parts = full.split(/[\\/]+/)
  if (parts.some((part) => part.length > 1 && part.startsWith('.') && part !== '..')) {
    return '隐藏目录 / 隐藏文件（通常放密钥和配置）'
  }
  const name = basename(full).toLowerCase()
  if (/^id_(rsa|dsa|ecdsa|ed25519)/.test(name) || /\.(pem|key|p12|pfx|kdbx|keystore|jks|ppk|gpg|asc|crt|cer)$/.test(name)) {
    return '密钥 / 证书文件'
  }
  if (/(secret|credential|password|passwd|token|apikey|api[-_]key)/.test(name)) return '文件名看起来是密钥 / 凭据'
  // 程序自己的数据目录里有 API 设置（含密钥）；只放行其中的「缓存」（生成物、工程缓存）
  const userData = app.getPath('userData')
  if (under(full, userData) && !under(full, join(userData, '缓存'))) return '程序自己的数据目录（里面有 API 密钥等设置）'
  return null
}

/**
 * 本次运行里用户亲手附进对话框的文件。
 * AI 之后按路径重读（附件被截断、或已经不在上下文里）时按「用户附的」口径读，不受 AI 那一路的限制。
 */
const userAttached = new Set<string>()

export async function readDocumentText(filePath: string, options: ReadDocumentOptions = {}): Promise<ReadDocumentResult> {
  if (!filePath || !existsSync(filePath)) {
    return { ok: false, message: `找不到文件：${filePath || '(空路径)'}` }
  }
  if (options.source === 'attachment') userAttached.add(pathKey(filePath))
  /** 调用方是 AI 工具（结果里要写明怎么分段接着读） */
  const forAgent = options.source !== 'attachment'
  /**
   * 按「用户附的」口径读：不认识的扩展名也嗅探、不做禁读检查。
   * 用户亲手附的文件，AI 之后按路径重读也算。
   */
  const permissive = !forAgent || userAttached.has(pathKey(filePath))
  // 下面的分支沿用 source 这个名字：attachment = 宽口径
  const source = permissive ? 'attachment' : 'agent'
  const offset = Math.max(0, Math.floor(Number(options.offset) || 0))
  const ext = extname(filePath).toLowerCase()
  const name = basename(filePath)
  if (!permissive) {
    const reason = agentForbidden(filePath)
    if (reason) {
      mainCount('readDoc.agentForbidden')
      mainLog('readDoc', 'warn', 'AI 想读的文件在禁读范围内，已拒绝', { file: name, 原因: reason })
      return { ok: false, message: `不读「${name}」：${reason}。确实需要的话，请用户把文件直接附进对话框。` }
    }
  }
  /** 读好的全文 → 按 offset 切这一段（AI 工具那一路在段首 / 段尾写明从哪接着读） */
  const done = (kind: 'text' | 'docx' | 'xlsx' | 'pdf', content: string, sheets?: string[], pages?: number) =>
    finish(name, kind, content, { offset, note: forAgent, sheets, pages })

  const unsupported = DOC_UNSUPPORTED[ext]
  if (unsupported) {
    mainCount(`readDoc.unsupported${ext}`)
    return { ok: false, message: `暂不支持 ${ext}：${unsupported}` }
  }

  const info = await stat(filePath)
  if (info.size > DOC_MAX_BYTES) {
    return { ok: false, message: `文件 ${(info.size / 1048576).toFixed(1)}MB，超过 64MB 上限` }
  }

  try {
    if (PLAIN_EXT.has(ext)) {
      const raw = await readFile(filePath)
      // .ts 可能是 MPEG-TS 视频；别的扩展名也可能被改过。二进制就别当文本读出一屏乱码
      if (looksBinary(raw)) {
        mainCount('readDoc.binary')
        return { ok: false, message: `「${name}」看起来是二进制文件（例如视频 / 图片），不是文本` }
      }
      return done('text', decodeText(raw))
    }
    if (PDF_EXT.has(ext)) {
      const buffer = await readFile(filePath)
      try {
        // 分段读后面的部分时要多解析几页：读到 offset + 一段 为止
        const parsed = readPdfText(buffer, offset + DOC_MAX_CHARS)
        return done('pdf', parsed.text, undefined, parsed.pages)
      } catch (error) {
        // readPdfText 抛出的是给人看的原因（加密 / 扫描件 / 编码读不懂），原样交给界面
        mainCount('readDoc.pdfFailed')
        mainLog('readDoc', 'warn', 'PDF 读不出文字', { file: name, 原因: error instanceof Error ? error.message : String(error) })
        return { ok: false, message: error instanceof Error ? error.message : String(error) }
      }
    }
    if (OOXML_EXT.has(ext)) {
      const buffer = await readFile(filePath)
      const entries = readZipEntries(buffer)
      if (ext === '.docx') {
        const xml = entries.get('word/document.xml')
        if (!xml) return { ok: false, message: '这个 .docx 里找不到 word/document.xml，可能不是标准 Word 文件' }
        return done('docx', docxToText(decodeText(xml)))
      }
      const parsed = xlsxToText(entries)
      if (!parsed) return { ok: false, message: '这个 .xlsx 里找不到工作表，可能不是标准 Excel 文件' }
      return done('xlsx', parsed.text, parsed.sheets)
    }
    // 不认识的扩展名：用户亲手附的文件，内容是纯文本就照读（AI 工具那一路只认已知扩展名）
    if (source === 'attachment' && info.size <= SNIFF_MAX_BYTES) {
      const raw = await readFile(filePath)
      if (!looksBinary(raw)) return done('text', decodeText(raw))
      return { ok: false, message: `「${name}」看起来是二进制文件（例如视频 / 图片 / 压缩包），不是文本` }
    }
    return {
      ok: false,
      message:
        `「${name}」不是能读的文档（扩展名 ${ext || '(无)'}）。能读的是：纯文本 / 代码 / 字幕（txt、md、csv、json、srt、ass…）、` +
        'Word 的 docx、Excel 的 xlsx 和 PDF。其它格式请先另存为这些之一。'
    }
  } catch (error) {
    mainCount('readDoc.failed')
    mainError('readDoc', '读文档失败', error, { file: name, ext })
    return { ok: false, message: `读失败：${error instanceof Error ? error.message : String(error)}` }
  }
}

/**
 * 全文 → 这一段。
 *
 * 一次最多 DOC_MAX_CHARS 字；长文档用 offset 分段读（上一段结果里的 nextOffset）。
 * note=true（AI 工具那一路）时在段首 / 段尾写明「从哪接着读」，模型才不会把半份稿子当全文。
 */
function finish(
  name: string,
  kind: 'text' | 'docx' | 'xlsx' | 'pdf',
  content: string,
  options: { offset: number; note: boolean; sheets?: string[]; pages?: number }
): ReadDocumentResult {
  const clean = content.replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim()
  const start = Math.min(options.offset, clean.length)
  const end = Math.min(clean.length, start + DOC_MAX_CHARS)
  const more = end < clean.length
  mainLog('readDoc', 'info', '文档已读出', {
    file: name,
    kind,
    字符数: clean.length,
    本段: `${start}-${end}`,
    页数: options.pages
  })
  const head = options.note && start > 0 ? `（从第 ${start} 字接着读）\n` : ''
  const tail = options.note && more ? `\n\n…（后面还有 ${clean.length - end} 字，接着读：offset=${end}）` : ''
  return {
    ok: true,
    name,
    kind,
    offset: start,
    ...(more ? { nextOffset: end } : {}),
    chars: clean.length,
    truncated: more || start > 0,
    ...(options.sheets ? { sheets: options.sheets } : {}),
    ...(options.pages ? { pages: options.pages } : {}),
    content: `${head}${clean.slice(start, end)}${tail}`
  }
}

/**
 * 按 BOM 猜编码。
 *
 * Windows 上中文 txt 很可能是 GBK，而 Node 的 `TextDecoder` 支持 gbk ——
 * 但只有在**没有 BOM 且 UTF-8 解出来有替换字符**时才该试 GBK，
 * 否则会把正常的 UTF-8 中文解成乱码。
 */
function decodeText(buffer: Buffer): string {
  if (buffer.length >= 3 && buffer[0] === 0xef && buffer[1] === 0xbb && buffer[2] === 0xbf) {
    return buffer.subarray(3).toString('utf8')
  }
  if (buffer.length >= 2 && buffer[0] === 0xff && buffer[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(buffer.subarray(2))
  }
  if (buffer.length >= 2 && buffer[0] === 0xfe && buffer[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(buffer.subarray(2))
  }
  const utf8 = buffer.toString('utf8')
  // U+FFFD 是解码失败的替换字符。出现得多说明这不是 UTF-8，退回 GBK 再试
  const bad = (utf8.match(/\uFFFD/g) ?? []).length
  if (bad > 0 && bad * 40 > utf8.length) {
    try {
      return new TextDecoder('gbk').decode(buffer)
    } catch {
      return utf8
    }
  }
  return utf8
}

/**
 * 走一遍 ZIP 的中央目录，把条目名 → 解压后内容读出来。
 *
 * 只认 stored(0) 和 deflate(8) 两种压缩方式 —— Office 生成的文件就这两种。
 * 走中央目录（而不是顺着 local header 往下扫）是因为它给的偏移最可靠，
 * 不受额外字段与数据描述符的影响。
 */
function readZipEntries(buffer: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>()
  // 末尾中央目录记录（EOCD）的签名，从文件尾往前找（后面可能跟着注释）
  const EOCD = 0x06054b50
  let eocd = -1
  for (let i = buffer.length - 22; i >= 0 && i > buffer.length - 22 - 65_536; i -= 1) {
    if (buffer.readUInt32LE(i) === EOCD) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('不是有效的 ZIP（找不到中央目录）')
  const count = buffer.readUInt16LE(eocd + 10)
  let offset = buffer.readUInt32LE(eocd + 16)

  for (let index = 0; index < count; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break
    const method = buffer.readUInt16LE(offset + 10)
    const compressedSize = buffer.readUInt32LE(offset + 20)
    const nameLen = buffer.readUInt16LE(offset + 28)
    const extraLen = buffer.readUInt16LE(offset + 30)
    const commentLen = buffer.readUInt16LE(offset + 32)
    const localOffset = buffer.readUInt32LE(offset + 42)
    const entryName = buffer.subarray(offset + 46, offset + 46 + nameLen).toString('utf8')
    offset += 46 + nameLen + extraLen + commentLen

    // local header 的额外字段长度可能和中央目录里的不同，必须重新读
    const localNameLen = buffer.readUInt16LE(localOffset + 26)
    const localExtraLen = buffer.readUInt16LE(localOffset + 28)
    const dataStart = localOffset + 30 + localNameLen + localExtraLen
    const raw = buffer.subarray(dataStart, dataStart + compressedSize)
    try {
      out.set(entryName, method === 0 ? Buffer.from(raw) : inflateRawSync(raw))
    } catch {
      // 单个条目解不开不该让整份文档失败 —— 我们只需要其中几个 XML
      continue
    }
  }
  return out
}

/** docx 的正文：段落是 `<w:p>`，文字在 `<w:t>` 里，换行是 `<w:br/>`。 */
function docxToText(xml: string): string {
  const stripped = xml
    .replace(/<w:tab[^>]*\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    // 段落结束补一个换行，否则所有段落会连成一行
    .replace(/<\/w:p>/g, '\n')
    .replace(/<[^>]+>/g, '')
  // 实体解码必须在剥完标签之后、且只解一层（见 unescapeXml 的顺序说明）
  return unescapeXml(stripped)
}

/**
 * xlsx 的单元格。
 *
 * 字符串单元格存的是 `sharedStrings.xml` 里的**下标**（`t="s"`），
 * 不查表就只能拿到一串数字 —— 这是自己解 xlsx 最容易错的地方。
 */
function xlsxToText(entries: Map<string, Buffer>): { text: string; sheets: string[] } | null {
  const sharedRaw = entries.get('xl/sharedStrings.xml')
  const shared: string[] = []
  if (sharedRaw) {
    const xml = decodeText(sharedRaw)
    for (const match of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      // 一个 <si> 里可能有多段 <t>（富文本），拼起来才是完整的单元格文字
      const parts = [...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((item) => unescapeXml(item[1]))
      shared.push(parts.join(''))
    }
  }

  /** 工作表名字在 workbook.xml 里，和 sheet1.xml / sheet2.xml 的顺序对应。 */
  const names: string[] = []
  const workbook = entries.get('xl/workbook.xml')
  if (workbook) {
    for (const match of decodeText(workbook).matchAll(/<sheet[^>]*name="([^"]*)"/g)) {
      names.push(unescapeXml(match[1]))
    }
  }

  const sheetKeys = [...entries.keys()]
    .filter((key) => /^xl\/worksheets\/sheet\d+\.xml$/.test(key))
    .sort((a, b) => Number(a.match(/(\d+)/)?.[1] ?? 0) - Number(b.match(/(\d+)/)?.[1] ?? 0))
  if (!sheetKeys.length) return null

  const blocks: string[] = []
  sheetKeys.forEach((key, index) => {
    const xml = decodeText(entries.get(key) as Buffer)
    const rows: string[] = []
    for (const rowMatch of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells: string[] = []
      for (const cellMatch of rowMatch[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
        const attrs = cellMatch[1]
        const body = cellMatch[2]
        const inline = body.match(/<t[^>]*>([\s\S]*?)<\/t>/)
        const value = body.match(/<v>([\s\S]*?)<\/v>/)
        if (/t="s"/.test(attrs) && value) {
          // 共享字符串：<v> 里是下标
          cells.push(shared[Number(value[1])] ?? '')
        } else if (inline) {
          cells.push(unescapeXml(inline[1]))
        } else if (value) {
          cells.push(unescapeXml(value[1]))
        } else {
          cells.push('')
        }
      }
      // 整行都空的跳过，否则表格下方的空行会占满输出
      if (cells.some((item) => item.trim())) rows.push(cells.join('\t'))
    }
    const title = names[index] ?? `表${index + 1}`
    blocks.push(`## ${title}\n${rows.join('\n')}`)
  })
  return { text: blocks.join('\n\n'), sheets: names.length ? names : sheetKeys.map((_, i) => `表${i + 1}`) }
}

/**
 * XML 实体解码。
 *
 * `&amp;` 必须**最后**替换：文档里想表达字面的 `&quot;` 会写成 `&amp;quot;`，
 * 如果先把 `&amp;` 解成 `&`，它就变成 `&quot;` 又被下一条规则解成引号，多解了一层。
 */
function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}
