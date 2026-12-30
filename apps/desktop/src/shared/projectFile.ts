import { PROJECT_EXT, type Project } from '@kb/project-schema'

/**
 * 存档「信封」。
 *
 * 写入时和工程字段**同级**放在 JSON 根上，不另起一层包裹结构 —— 因为
 * `ProjectSchema` 是普通的 `z.object`（非 strict），解析时会把未知键静默 strip。
 * 这意味着：
 * - 新版程序写的存档，老版程序照样能打开（多出来的 kbMeta 被忽略）；
 * - 老存档没有 kbMeta，读的时候退回文件系统的 mtime / size，功能不受影响。
 *
 * 换成 `{ meta, project }` 那种包裹结构就要给所有旧存档写迁移，代价完全不值。
 */
export const PROJECT_META_KEY = 'kbMeta' as const

/**
 * 封面配方（封面窗口里设计的那一份）也用同样的信封方式随工程保存。
 *
 * 渲染进程保存时把它挂在工程对象的根上一起发过来（serializeProject 原样写出），
 * 打开时主进程从原始 JSON 里取出来放进 {@link OpenProjectResult.cover}，由渲染进程校验、还原。
 * 老版本程序读新存档会把它当未知键忽略，照样能打开。
 */
export const PROJECT_COVER_KEY = 'kbCover' as const

/**
 * 工作区状态（AI 对话、步骤计划、查过的资料、看过的素材、时间线视图…）也用同样的信封方式随工程保存。
 *
 * 以前这些全在 localStorage 或内存里、跟工程没关系：换个工程还是那几条对话，
 * AI 跑到一半软件卡死 / 被关掉，整段对话就没了（对话只在一轮结束时才落盘）。
 * 现在保存（含自动保存草稿）时渲染进程把 {@link ProjectSession} 挂在根上，打开时原样交回去还原。
 * 各部分由渲染进程 lib/projectSession.ts 的注册表收集 / 还原，主进程不解析内容。
 */
export const PROJECT_SESSION_KEY = 'kbSession' as const

export type ProjectSession = {
  version: 1
  /** ISO 时间串 */
  savedAt: string
  /** 各部分（agent / research / inspect / view…）自己的数据，结构由注册方定 */
  parts: Record<string, unknown>
}

/** 保存工程的结果。 */
export type ProjectSaveResult = {
  path: string
  bytes: number
  savedAt: string
  /** 封面图被带进了这个工程的缓存（旧路径 → 新路径），渲染进程要同步改内存里的封面 */
  coverPaths?: Record<string, string>
  /**
   * 软件生成 / 下载的素材被收进了工程文件夹（旧路径 → 新路径，见 main/projectMedia.ts），
   * 渲染进程要同步改内存里的素材路径，否则下次保存又按旧路径写回去。
   */
  mediaPaths?: Record<string, string>
  /** 这次新复制进工程文件夹的文件数 / 字节数 */
  mediaCopied?: number
  mediaBytes?: number
  /** 复制失败、仍引用原位置的素材数 */
  mediaFailed?: number
  /** 未能随工程保存的可编辑源文件，原渲染仍保留。 */
  sourceWarnings?: string[]
}

/** 同名保护是可恢复的选择，按结构化结果返回，界面可直接提示另存。 */
export type ProjectSaveToResult = ProjectSaveResult | { ok: false; reason: 'name-conflict'; message: string }

export type ProjectFileMeta = {
  /** 固定 'clip-master-9527'，用来识别「这是不是我们的存档」 */
  app: string
  appVersion: string
  /** ISO 时间串 */
  savedAt: string
  /** 存档格式版本（与 PROJECT_VERSION 同步） */
  projectVersion: number
  /** 保存时的工程规模，给最近项目列表直接展示，免得为了显示一行摘要去解析整个文件 */
  stats?: {
    timelines: number
    clips: number
    assets: number
    /** 主时间线时长（秒） */
    durationSec: number
  }
}

/** 一个文件已经不在了的素材。 */
export type MissingAsset = {
  id: string
  name: string
  /** 存档里记的绝对路径（已经打不开了） */
  path: string
  kind: string
}

/** 重链接的结果。 */
export type RelinkResult = {
  /** 成功接上的（含新路径） */
  fixed: Array<MissingAsset & { newPath: string }>
  /** 还是找不到的 */
  stillMissing: MissingAsset[]
  /** 这次扫了多少个目录，用来解释「为什么等了一会儿」 */
  scannedDirs: number
  /** 给界面直接显示的一句话 */
  message?: string
}

/** 打开工程的结果。 */
export type OpenProjectResult = {
  project: Project
  path: string
  meta?: ProjectFileMeta
  /**
   * 仅自动保存草稿有：这份草稿对应的正式工程文件路径。
   *
   * 恢复草稿后 `projectFilePath` 要指回它，而不是草稿本身 ——
   * 否则用户按 Ctrl+S 会把内容写回 autosave 目录里的临时文件，正式存档永远不更新。
   */
  originPath?: string
  /** 这份存档是从旧版本升级上来的（界面上提示一句，另存后才落到新格式） */
  migrated?: boolean
  /**
   * 为了能打开去掉的不合规字段（「位置=原值（原因）」，最多 50 条）。没有就不出现。
   * 这些设置回到了默认值；用户保存后正式存档才会变，原文件在 `backupPath` 留了一份。
   */
  repairs?: string[]
  /** 去掉字段前原文件的备份（同目录 `.修复前备份`） */
  backupPath?: string
  /**
   * 打开时自动重链接的结果。
   *
   * 工程里的素材是绝对路径，素材或工程一搬家就全部失链，而原来打开时**完全不校验**，
   * 失败被推迟到「预览黑屏」和「导出跑到那一段才中断」。现在打开时先体检一遍：
   * 能自动找回的直接改好（`project` 返回的已经是修正后的），找不到的放在
   * `relink.stillMissing` 里让界面提示用户指一个文件夹。
   *
   * 没有失链素材时这一项不存在，界面不必显示任何东西。
   */
  relink?: RelinkResult
  /**
   * 随工程保存的封面配方（{@link PROJECT_COVER_KEY}）。老存档 / 没设计过封面的工程没有这一项。
   * 类型是 unknown：文件可能被手改过，渲染进程还原前要自己校验。
   */
  cover?: unknown
  /** 随工程保存的工作区状态（{@link PROJECT_SESSION_KEY}）。老存档没有；unknown 同上，渲染进程自己校验 */
  session?: unknown
}

/** 最近项目列表的一条。 */
export type RecentProject = {
  path: string
  name: string
  /** 最后一次在本程序里打开/保存它的时间戳 */
  touchedAt: number
  /** 存档里记的保存时间（ISO），老存档退回文件 mtime */
  savedAt?: string
  sizeBytes?: number
  fps?: number
  width?: number
  height?: number
  stats?: ProjectFileMeta['stats']
  /** 读列表时实时探测：文件被移走/删掉的条目要能看出来而不是点了才报错 */
  missing?: boolean
}

// ---------------------------------------------------------------------------
// 工程文件名
// ---------------------------------------------------------------------------

const DEFAULT_PROJECT_STEM = '未命名工程'

export const LEGACY_PROJECT_EXT = '.kbproj.json'
const PROJECT_EXTENSIONS = [PROJECT_EXT, LEGACY_PROJECT_EXT]

// 新建和另存为只提供一个扩展名。打开时也能选到旧工程和早期单独以 .json 结尾的存档。
export const PROJECT_SAVE_FILTER = { name: '剪辑高手9527 工程', extensions: [PROJECT_EXT.slice(1)] }
export const PROJECT_OPEN_FILTERS = [
  { name: PROJECT_SAVE_FILTER.name, extensions: PROJECT_EXTENSIONS.map((ext) => ext.slice(1)) },
  { name: '旧版 JSON 工程', extensions: ['json'] }
]

/** 仅匹配正式的工程后缀。自动保存列表和清理不能把其他 JSON 或 .origin 旁注当成草稿。 */
export function hasProjectExtension(path: string): boolean {
  const lower = path.toLowerCase()
  return PROJECT_EXTENSIONS.some((ext) => lower.endsWith(ext))
}

/** 按原路径读取，具体内容仍由工程解析器校验。 */
export function canOpenProjectPath(path: string): boolean {
  return hasProjectExtension(path) || /\.json$/i.test(path)
}

/** 只去掉文件名末尾的工程后缀。旧版 Windows 对话框可能叠出多层 .kbproj 或 .json。 */
export function projectFileStem(path: string): string {
  let name = (path.split(/[\\/]/).pop() ?? '').replace(/[.\s]+$/, '')
  while (name) {
    const lower = name.toLowerCase()
    const suffix = [PROJECT_EXT, '.kbproj', '.json'].find((ext) => lower.endsWith(ext))
    if (!suffix) break
    name = name.slice(0, -suffix.length).replace(/[.\s]+$/, '')
  }
  return name
}

/** 所有写入入口统一使用当前扩展名，保留目录和文件名中间的点。 */
export function normalizeProjectFilePath(path: string): string {
  const cut = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'))
  return `${path.slice(0, cut + 1)}${projectFileStem(path) || DEFAULT_PROJECT_STEM}${PROJECT_EXT}`
}

// 默认在原工程所在目录另存，旧工程的文件名也会换成新后缀。
export function projectSaveDefaultPath(suggestedPath: string | undefined, projectName: string): string {
  return normalizeProjectFilePath((suggestedPath ?? '').trim() || projectName.trim() || DEFAULT_PROJECT_STEM)
}

/** 保存对话框选完之后实际写到哪。 */
export type ProjectSaveTarget = {
  path: string
  /** 收完的名字和选的不一样、又已经有这个文件：写之前要再问一句（对话框只替选的那个名字问过要不要替换） */
  needsConfirm: boolean
}

// 原生对话框只检查用户选择的文件。换后缀后若目标已存在，须单独确认替换。
export function resolveProjectSaveTarget(chosen: string, exists: (path: string) => boolean): ProjectSaveTarget {
  const path = normalizeProjectFilePath(chosen)
  return { path, needsConfirm: path.toLowerCase() !== chosen.toLowerCase() && exists(path) }
}

const DRAFT_STEM = /[\\/]autosave[\\/][^\\/]+__\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/i

/**
 * 这个路径是不是自动保存草稿（草稿不算「最近项目」，走开始页上方的「恢复」横幅）。
 *
 * 本数据目录 autosave 里的文件都算；另一个数据目录（开发版 / 安装版各有一个）里按草稿命名的文件也算。
 */
export function isAutosaveDraftPath(path: string, autosaveDir: string): boolean {
  const norm = (value: string): string => value.replace(/[\\/]+/g, '\\').replace(/\\$/, '').toLowerCase()
  if (norm(path).startsWith(`${norm(autosaveDir)}\\`)) return true
  const lower = path.toLowerCase()
  return PROJECT_EXTENSIONS.some((ext) => lower.endsWith(ext) && DRAFT_STEM.test(path.slice(0, -ext.length)))
}

/**
 * 最近项目的缩略图（开始页用）。主进程按需从工程里的画面抽一帧，缩到 480 以内，返回 data URL。
 * 不走 kb-media：那边的放行名单只认当前工程的素材目录，开始页时还没打开任何工程。
 */
export type RecentProjectThumb = { ok: true; dataUrl: string } | { ok: false; reason: string }

/** 自动保存草稿的一条。 */
export type AutosaveEntry = {
  path: string
  name: string
  savedAt: string
  sizeBytes: number
  /** 这份草稿对应的正式工程文件（没保存过的工程没有这一项） */
  originPath?: string
  stats?: ProjectFileMeta['stats']
}

/** 渲染进程同步给主进程的「未保存」状态，主进程关窗口前要用它决定是否拦一下。 */
export type ProjectDirtyState = {
  dirty: boolean
  name: string
  /** 工程是否已经有落盘路径（决定关闭确认里那句提示怎么写） */
  hasPath: boolean
}

/** 关窗口前主进程推给渲染进程的信号通道。 */
export const SAVE_BEFORE_CLOSE_CHANNEL = 'project:save-before-close'
/** 渲染进程保存完之后回报结果的通道。 */
export const CLOSE_SAVE_DONE_CHANNEL = 'project:close-save-done'
