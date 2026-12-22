/**
 * 读文档 / 表格的文字内容 —— 类型与规格。
 *
 * 实现在 `main/readDocument.ts`（要用 node 的 fs 与 zlib）。类型放这里是因为
 * **preload 也要用**，而 preload 归 `tsconfig.web.json` 管，它的 include 里没有
 * `src/main` —— 从 main 导入类型会直接报 TS6307。
 */

/** 纯文本类：直接读，零解析。 */
export const DOC_PLAIN_EXT = [
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.srt',
  '.vtt',
  '.log',
  '.xml'
] as const

/**
 * 代码 / 配置 / 字幕 / 网页之类「本质是纯文本」的格式：和上面一样直接读。
 *
 * 单列出来是为了对话框的文件选择器能按类分组显示；读法完全一样。
 * `.ts` 也在这里：它既可能是 TypeScript 也可能是 MPEG-TS 视频 —— 读的时候会先嗅一下
 * 是不是二进制，是就报「不是文本」，由调用方改按视频处理。
 */
export const DOC_CODE_EXT = [
  '.ass',
  '.ssa',
  '.lrc',
  '.sub',
  '.yaml',
  '.yml',
  '.toml',
  '.ini',
  '.cfg',
  '.conf',
  '.properties',
  '.html',
  '.htm',
  '.css',
  '.scss',
  '.less',
  '.js',
  '.mjs',
  '.cjs',
  '.jsx',
  '.ts',
  '.tsx',
  '.vue',
  '.py',
  '.java',
  '.kt',
  '.c',
  '.h',
  '.cpp',
  '.hpp',
  '.cs',
  '.go',
  '.rs',
  '.rb',
  '.php',
  '.swift',
  '.lua',
  '.sql',
  '.sh',
  '.bat',
  '.ps1',
  '.r',
  '.m',
  '.tex',
  '.rtf'
] as const

/** 需要解 ZIP 的 Office 格式（docx / xlsx 本质是装着 XML 的 ZIP 包）。 */
export const DOC_OOXML_EXT = ['.docx', '.xlsx'] as const

/** PDF：自己解内容流（见 main/readPdf.ts），扫描版（整页是图片）读不出字 */
export const DOC_PDF_EXT = ['.pdf'] as const

/**
 * 明确不支持、但要给出可操作建议的格式。
 *
 * 给建议而不是只说「不支持」：用户手上就是那个文件，他需要知道下一步做什么。
 */
export const DOC_UNSUPPORTED: Record<string, string> = {
  '.doc': '.doc 是老的二进制格式（不是 ZIP）。用 Word 另存为 .docx 或 .txt。',
  '.xls': '.xls 是老的二进制格式（不是 ZIP）。用 Excel 另存为 .xlsx 或 .csv。',
  '.pptx': '幻灯片的文字分散在每页里，顺序不一定是你想要的。需要的话把要用的文字复制成 txt。',
  '.pages': 'Pages 格式没有公开规范。导出成 docx 或 txt。',
  '.numbers': 'Numbers 格式没有公开规范。导出成 xlsx 或 csv。'
}

/** 单个文档最多读多少字符。再多也塞不进上下文，只会把窗口占满。 */
export const DOC_MAX_CHARS = 60_000

/** 文件体积上限。几十兆的「文档」通常是嵌了图片，正文其实很短，但解压会很慢。 */
export const DOC_MAX_BYTES = 64 * 1024 * 1024

/**
 * 读文档的选项。
 *
 * `source` 区分两个入口，口径不一样：
 * - `agent`（默认，AI 工具 read_document）：路径是模型给的，可能来自提示注入 ——
 *   只认已知的文档扩展名，并拒绝隐藏目录、密钥 / 证书、程序自己的数据目录（里面有 API 密钥）；
 * - `attachment`（用户在对话框里亲手附的文件）：不认识的扩展名也按内容嗅探，是纯文本就读。
 */
export type ReadDocumentOptions = {
  /** 从第几个字开始读（长文档分段读，上一段结果里的 nextOffset） */
  offset?: number
  source?: 'agent' | 'attachment'
}

/** 文件选择器里「文档和文本」一组的扩展名（不带点） */
export const DOC_PICKER_EXTENSIONS: string[] = [...DOC_PLAIN_EXT, ...DOC_CODE_EXT, ...DOC_OOXML_EXT, ...DOC_PDF_EXT].map(
  (ext) => ext.slice(1)
)

export type ReadDocumentResult =
  | {
    ok: true
    name: string
    kind: 'text' | 'docx' | 'xlsx' | 'pdf'
    /** pdf：页数 */
    pages?: number
    /** 这一段从第几个字开始 */
    offset: number
    /** 后面还有：下一段从这里读（没有 = 已经读完） */
    nextOffset?: number
    chars: number
    truncated: boolean
    /** xlsx 时是每个工作表的名字。 */
    sheets?: string[]
    content: string
  }
  | { ok: false; message: string }
