/**
 * 模板库（视频模板 / 封面模板）的共享类型：主进程 main/templateLibrary.ts 与渲染进程共用。
 *
 * ## 存在哪
 * 用户级的模板库，放在资产目录下：`<资产目录>\模板\视频模板\<id>\`、`<资产目录>\模板\封面模板\<id>\`。
 * 每个模板一个文件夹（里面的名字全是 ASCII，打包 / 解包不怕代码页）：
 *
 * ```
 * template.json          模板文档（下面的 VideoTemplateDoc / CoverTemplateDoc）
 * thumb.jpg              缩略图
 * media/0001.mp4 …       打包进来的素材文件（视频 / 图片 / 音频）
 * mg/<场景 id>/          MG 场景源码（scene.json / index.html / 附带文件，不含 renders）
 * docs/<分类>/<id>.json  自定义动效 / 贴纸 / 效果 / 手绘动画文档
 * ```
 *
 * 模板文档里指向打包文件的地方写成 `tpl:media/0001.mp4`（{@link TEMPLATE_REF_PREFIX}），
 * 套用时主进程把文件复制进**当前工程缓存**（视频模板 →「模板素材」，封面模板 →「封面」），
 * 再把这些引用换成新的绝对路径 —— 工程从此不依赖模板库：删了模板、把工程拷走都不影响。
 * 没打包的素材原样记着绝对路径：换电脑后是真实片段（离线，可以重新链接），不会变成假片段。
 *
 * ## 导出 / 导入
 * 一个模板导出成一个 zip 文件（视频模板 `.kbtpl`，封面模板 `.kbcover`），用系统自带的 bsdtar 打包 / 解包。
 * 导出时可以选带不带素材文件；MG 场景代码和自定义效果文档很小，总是带上。
 */

export type TemplateKind = 'video' | 'cover'

export const VIDEO_TEMPLATE_FORMAT = 'kb-video-template'
export const COVER_TEMPLATE_FORMAT = 'kb-cover-template'
/** 模板文档版本（v1 是存在 localStorage 里的旧模板，只记了片段时间和素材路径） */
export const TEMPLATE_VERSION = 2
/** 指向模板文件夹里打包文件的引用前缀：`tpl:media/0001.mp4` */
export const TEMPLATE_REF_PREFIX = 'tpl:'
/**
 * MG 场景参数里引用素材用的是 kb-media 地址（`params.__assets`），不是路径：
 * 打包后写成 `tpl-url:media/0001.png`，套用时换回新位置的 kb-media 地址。
 */
export const TEMPLATE_URL_REF_PREFIX = 'tpl-url:'

/** 和 preload 的 toMediaUrl 同一个格式（主进程改写 MG 场景参数时用） */
export function mediaUrlOf(filePath: string): string {
  return `kb-media://local/media?p=${encodeURIComponent(filePath)}`
}

/** kb-media 地址 → 本机路径；不是 kb-media 地址返回 null */
export function mediaUrlPath(value: string): string | null {
  if (!value.startsWith('kb-media://')) return null
  try {
    return new URL(value).searchParams.get('p') || null
  } catch {
    return null
  }
}

/** 导出文件的扩展名 */
export const TEMPLATE_FILE_EXT: Record<TemplateKind, string> = { video: 'kbtpl', cover: 'kbcover' }

/** 模板卡片和保存 / 导出提示里的体积（封面模板常常只有几十 KB，统一按 MB 写会变成「0.0 MB」） */
export function formatTemplateBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${Math.max(0, Math.round(bytes))} B`
}

/** 自定义文档的分类（和 storage 的分类 id 一致） */
export type TemplateDocCategory = 'motion' | 'sticker' | 'effect' | 'handAnim'
export const TEMPLATE_DOC_CATEGORIES: readonly TemplateDocCategory[] = ['motion', 'sticker', 'effect', 'handAnim']

/** 打包记录（主进程写）：哪些文件打进来了、原来在哪、哪些当时就找不到 */
export type TemplatePackRecord = {
  /** 素材文件有没有打包进模板 */
  media: boolean
  files: Array<{ ref: string; original: string; bytes: number }>
  /** 保存时就找不到的文件（原样记着原路径） */
  missing: string[]
  bytes: number
  /** 打包进来的 MG 场景 id */
  scenes: string[]
  /** 打包进来的自定义文档 */
  docs: Array<{ category: TemplateDocCategory; id: string }>
}

/** 视频模板文档。timeline / subTimelines / assets 的形状就是工程里的 Timeline / Asset */
export type VideoTemplateDoc = {
  format: typeof VIDEO_TEMPLATE_FORMAT
  version: number
  id?: string
  name: string
  createdAt: string
  app?: string
  /** 列表上显示的一句话 */
  info?: string
  fps: number
  width: number
  height: number
  /** 主时间线内容的长度（帧） */
  durationFrames: number
  timeline: Record<string, unknown>
  /** 复合片段背后的子时间线（含嵌套） */
  subTimelines: Array<Record<string, unknown>>
  assets: Array<Record<string, unknown>>
  pack?: TemplatePackRecord
}

/** 封面模板文档。spec 就是封面窗口的 CoverSpec */
export type CoverTemplateDoc = {
  format: typeof COVER_TEMPLATE_FORMAT
  version: number
  id?: string
  name: string
  createdAt: string
  app?: string
  info?: string
  spec: Record<string, unknown>
  pack?: TemplatePackRecord
}

export type TemplateDoc = VideoTemplateDoc | CoverTemplateDoc

/** 模板库列表里的一项 */
export type TemplateSummary = {
  id: string
  kind: TemplateKind
  name: string
  createdAt: string
  /** 模板文件夹 */
  dir: string
  /** 缩略图绝对路径（没有就不给） */
  thumb?: string
  /** 素材打包了没有 / 打了几个 / 多大 / 保存时缺了几个 */
  media: boolean
  files: number
  bytes: number
  missing: number
  scenes: number
  docs: number
  /** 列表上显示用的一句话（视频：「12 个片段 · 1080×1920 · 30fps · 00:45」；封面：「3:4 · 2 张图 · 3 段字」） */
  info: string
}

export type TemplateSaveRequest = {
  kind: TemplateKind
  name: string
  /** 渲染进程拼好的模板文档（路径还是本机绝对路径） */
  doc: TemplateDoc
  /** 要打包的文件（绝对路径）；pack=false 时只记着，不复制 */
  files: string[]
  /** true = 把 files 复制进模板（换电脑 / 原文件挪走也能用） */
  pack: boolean
  /** 要带上的 MG 场景 id（在当前工程缓存里找） */
  scenes?: string[]
  /** 自定义文档 id 候选（在资产 / 工程缓存的四个文档分类里找，找到哪个带哪个） */
  docIds?: string[]
  /** 缩略图 JPEG 的 base64（不带 data: 前缀） */
  thumbBase64?: string
  /** 列表上显示的一句话 */
  info?: string
}

export type TemplateSaveResult = { ok: true; summary: TemplateSummary; message: string } | { ok: false; message: string }

export type TemplateLoadResult = { ok: true; doc: TemplateDoc; dir: string } | { ok: false; message: string }

export type TemplateMaterializeRequest = {
  kind: TemplateKind
  id: string
  /** 素材 id 的新旧对照（旧 → 新）：MG 场景参数里记着它用的素材 id，跟着换 */
  assetIdMap?: Record<string, string>
}

export type TemplateMaterializeResult =
  | {
    ok: true
    /** `tpl:media/0001.mp4` → 复制进工程缓存后的绝对路径 */
    paths: Record<string, string>
    /** MG 场景 id 的新旧对照（同 id 的场景已经在这个工程里时换了新 id） */
    sceneIds: Record<string, string>
    /** 复制进工程缓存的自定义文档数 / 工程里已经有的 */
    docsCopied: number
    docsPresent: number
    /** 模板里记着、但文件夹里没有的打包文件 */
    missing: string[]
    message: string
  }
  | { ok: false; message: string }

export type TemplateExportRequest = {
  kind: TemplateKind
  id: string
  /** true = 带上素材文件（没打包过的模板现在从原路径打包；原文件不在了的照旧记原路径） */
  media: boolean
}

export type TemplateFileResult = { ok: true; path: string; message: string } | { ok: false; canceled?: boolean; message: string }

export type TemplateImportResult = { ok: true; summary: TemplateSummary; message: string } | { ok: false; canceled?: boolean; message: string }
