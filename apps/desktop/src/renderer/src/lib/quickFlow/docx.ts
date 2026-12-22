/**
 * 把一篇 Markdown 文章写成 .docx（文章重制版用）：只认文章里会出现的几种写法 ——
 * `# ` 标题、`## ` / `### ` 小标题、`- ` / `* ` / `1. ` 列表、`> ` 引用、`**加粗**`、空行分段、`---` 分隔线。
 * 不带样式表，格式直接写在每一段上（标题黑体加粗、正文宋体 12 磅、1.5 倍行距、首行不缩进），Word / WPS 打开都一样。
 * docx 就是几份 XML 打成 zip（fflate 打包），不用另装库。
 */
import { strToU8, zipSync } from 'fflate'

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

type RunOpts = { bold?: boolean; italic?: boolean; size?: number; font?: 'serif' | 'sans'; color?: string }

function run(text: string, o: RunOpts): string {
  const east = o.font === 'sans' ? '黑体' : '宋体'
  const latin = o.font === 'sans' ? 'Arial' : 'Times New Roman'
  const props = [
    `<w:rFonts w:ascii="${latin}" w:hAnsi="${latin}" w:eastAsia="${east}" w:cs="${latin}"/>`,
    o.bold ? '<w:b/><w:bCs/>' : '',
    o.italic ? '<w:i/><w:iCs/>' : '',
    o.color ? `<w:color w:val="${o.color}"/>` : '',
    `<w:sz w:val="${o.size ?? 24}"/><w:szCs w:val="${o.size ?? 24}"/>`
  ].join('')
  return `<w:r><w:rPr>${props}</w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r>`
}

/** 一行里的 **加粗** 拆成几段 */
function inline(text: string, base: RunOpts): string {
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean)
  return parts.map((p) => (p.startsWith('**') && p.endsWith('**') ? run(p.slice(2, -2), { ...base, bold: true }) : run(p, base))).join('')
}

function para(runs: string, o: { align?: 'center' | 'left'; before?: number; after?: number; indentLeft?: number; border?: boolean } = {}): string {
  const props = [
    o.align === 'center' ? '<w:jc w:val="center"/>' : '',
    `<w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 120}" w:line="360" w:lineRule="auto"/>`,
    o.indentLeft ? `<w:ind w:left="${o.indentLeft}"/>` : '',
    o.border ? '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="999999"/></w:pBdr>' : ''
  ].join('')
  return `<w:p><w:pPr>${props}</w:pPr>${runs}</w:p>`
}

export function markdownToDocxXml(md: string): string {
  const out: string[] = []
  let first = true
  for (const raw of md.replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.trimEnd()
    if (!line.trim()) continue
    let m: RegExpExecArray | null
    if ((m = /^#\s+(.+)$/.exec(line))) {
      out.push(para(inline(m[1], { bold: true, size: 40, font: 'sans' }), { align: 'center', before: first ? 0 : 240, after: 240 }))
    } else if ((m = /^##\s+(.+)$/.exec(line))) {
      out.push(para(inline(m[1], { bold: true, size: 30, font: 'sans' }), { before: 240, after: 120 }))
    } else if ((m = /^###+\s+(.+)$/.exec(line))) {
      out.push(para(inline(m[1], { bold: true, size: 26, font: 'sans' }), { before: 180, after: 80 }))
    } else if (/^(-{3,}|\*{3,})$/.test(line.trim())) {
      out.push(para('', { border: true, after: 200 }))
    } else if ((m = /^\s*[-*]\s+(.+)$/.exec(line))) {
      out.push(para(run('• ', { size: 24 }) + inline(m[1], { size: 24 }), { indentLeft: 360 }))
    } else if ((m = /^\s*(\d+)[.、]\s*(.+)$/.exec(line))) {
      out.push(para(run(`${m[1]}. `, { size: 24 }) + inline(m[2], { size: 24 }), { indentLeft: 360 }))
    } else if ((m = /^>\s?(.*)$/.exec(line))) {
      out.push(para(inline(m[1], { italic: true, size: 24, color: '555555' }), { indentLeft: 480 }))
    } else {
      out.push(para(inline(line.trim(), { size: 24 })))
    }
    first = false
  }
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    `<w:body>${out.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="851" w:footer="992" w:gutter="0"/></w:sectPr></w:body></w:document>`
  )
}

/** Markdown → .docx 的字节 */
export function markdownToDocx(md: string, title: string): Uint8Array {
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '</Types>'
    ),
    '_rels/.rels': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '</Relationships>'
    ),
    'docProps/core.xml': strToU8(
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        `<dc:title>${esc(title)}</dc:title><dc:creator>剪辑高手9527</dc:creator>` +
        `<dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>` +
        '</cp:coreProperties>'
    ),
    'word/document.xml': strToU8(markdownToDocxXml(md))
  }
  return zipSync(files, { level: 6 })
}

export function bytesToBase64(bytes: Uint8Array): string {
  let s = ''
  const step = 0x8000
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode(...bytes.subarray(i, i + step))
  return btoa(s)
}
