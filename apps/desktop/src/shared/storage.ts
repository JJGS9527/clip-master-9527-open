/**
 * 生成物的两套落盘目录：**工程缓存** 与 **资产**。
 *
 * ## 为什么要分两套
 *
 * 以前 AI 生成的东西散在 userData 的七八个目录里（kb-audio / kb-generated /
 * kb-storyboard / 缓存\tts / temp\kb-canvas …），有的被容量上限悄悄淘汰、有的永远不清，
 * 用户既不知道它们在哪，也没法决定「哪些要长期留着」。
 *
 * 现在的口径：
 * - **工程缓存**：生成出来默认就落在 `<工程目录>\缓存\<分类>`（工程还没保存过时落在
 *   `userData\缓存\未保存工程\<分类>`）。它是「这个工程试出来的东西」，
 *   可以在「设置 → 缓存与资产」里按分类单独清理。
 * - **资产**：用户点「保存为资产」才会复制到 `<资产目录>\<分类>`。资产是永久的，
 *   **软件里没有任何删除资产文件的入口**，只能去资产目录里手动删。
 *
 * 两套目录用同一份分类表（同一个 id、同一个中文文件夹名），
 * 这样「缓存里的 AI 音乐」和「资产里的 AI 音乐」在磁盘上一眼对得上。
 */

/** 生成物分类。工程缓存与资产共用这一套 id。 */
export type GeneratedCategory =
  | 'aiImage'
  | 'imageEdit'
  | 'aiMusic'
  | 'aiSfx'
  | 'sfxRender'
  | 'aiVoice'
  | 'audioProcess'
  | 'motion'
  | 'sticker'
  | 'effect'
  | 'cover'
  | 'compositeFrame'
  | 'freezeFrame'
  | 'matting'
  | 'storyboard'
  | 'learning'
  | 'mgScene'
  | 'soundfont'
  | 'pianoRoll'
  | 'handAnim'
  | 'templateMedia'
  | 'aiVideo'
  | 'depth'
  | 'beat'
  | 'tutorial'
  | 'narration'

export type GeneratedCategoryDef = {
  id: GeneratedCategory
  /** 界面上的名字 */
  label: string
  /** 磁盘上的文件夹名（中文，用户会去翻） */
  folder: string
  /** 一句话说明里面放的是什么 */
  note: string
}

/**
 * 分类表。**文件夹名一旦发布就不要改**：改了等于让已有缓存和资产都变成孤儿。
 */
export const GENERATED_CATEGORIES: readonly GeneratedCategoryDef[] = [
  { id: 'aiImage', label: 'AI 图像', folder: 'AI图像', note: 'AI 画布、对话出图、生成素材' },
  { id: 'imageEdit', label: '图像编辑', folder: '图像编辑', note: '画布里的裁剪、放大、线稿控制图' },
  { id: 'aiMusic', label: 'AI 音乐', folder: 'AI音乐', note: 'YuE 生成的配乐与歌曲' },
  { id: 'aiSfx', label: 'AI 音效', folder: 'AI音效', note: 'Stable Audio 等模型生成的音效' },
  { id: 'sfxRender', label: '音效渲染', folder: '音效渲染', note: '内置音效库离线渲成的 wav' },
  { id: 'aiVoice', label: 'AI 配音', folder: 'AI配音', note: 'TTS 配音' },
  { id: 'audioProcess', label: '音频处理', folder: '音频处理', note: '人声分离、变声、配乐适配（按小节剪到画面长度）的产物' },
  { id: 'motion', label: '动效', folder: '动效', note: '动效设计存成的动效文档（json）' },
  { id: 'sticker', label: '贴纸动画', folder: '贴纸动画', note: '动效设计存成的贴纸文档（json）' },
  { id: 'effect', label: '自定义效果', folder: '自定义效果', note: '对话里定义的分屏 / 排版 / 文字 / 花字（json）' },
  { id: 'cover', label: '封面', folder: '封面', note: '导出的封面图与封面图层素材' },
  { id: 'compositeFrame', label: '合成帧', folder: '合成帧', note: '从时间线提取的合成画面' },
  { id: 'freezeFrame', label: '定格', folder: '定格', note: '画面定格图' },
  { id: 'matting', label: '抠像', folder: '抠像', note: 'AI 抠像结果（带透明通道的视频）' },
  { id: 'storyboard', label: '分镜图', folder: '分镜图', note: 'AI 画布里故事板的分镜、角色、场景图' },
  { id: 'learning', label: '学习复刻', folder: '学习复刻', note: '学习复刻模式抽的帧、联系表与风格档案' },
  { id: 'mgScene', label: 'MG 场景', folder: 'MG场景', note: 'AI 写的 MG 动画场景源码，以及渲染出的视频片段' },
  { id: 'soundfont', label: '音色库', folder: '音色库', note: 'SoundFont 音色库（sf2 / sf3）：下载的免费可商用音色库（附许可说明）和自己导入的' },
  { id: 'pianoRoll', label: '钢琴卷帘', folder: '钢琴卷帘', note: '钢琴卷帘写的曲子渲染出的音频、导出的 MIDI' },
  { id: 'handAnim', label: '手绘动画', folder: '手绘动画', note: '手绘动画窗口里逐帧画的动画文档、角色部件库（json）' },
  { id: 'templateMedia', label: '模板素材', folder: '模板素材', note: '套用视频模板时从模板里复制出来的素材（模板库本身在资产目录的「模板」里）' },
  { id: 'aiVideo', label: 'AI 视频', folder: 'AI视频', note: '云端视频模型生成的片段（万相 / HappyHorse / Seedance / 海螺）' },
  { id: 'depth', label: '深度图', folder: '深度图', note: '万物生长用的照片深度图（Depth Anything，删了下次重算）' },
  { id: 'beat', label: '节拍', folder: '节拍', note: 'AI 节拍检测的结果：每首歌的拍点、强拍、速度（Beat This!，几 KB 的 json，删了下次重算）' },
  { id: 'tutorial', label: '教程录屏', folder: '教程录屏', note: '「教程（实验）」录下的软件界面录屏：跟随鼠标放大后的成片，勾了「保留原始录像」还有一份没放大的' },
  { id: 'narration', label: '旁白录音', folder: '旁白录音', note: '时间线工具栏「旁白」用麦克风录的旁白（wav），录完放到时间线的音频轨上、进素材库' }
]

export const GENERATED_CATEGORY_IDS: readonly GeneratedCategory[] = GENERATED_CATEGORIES.map((item) => item.id)

export function isGeneratedCategory(value: unknown): value is GeneratedCategory {
  return typeof value === 'string' && (GENERATED_CATEGORY_IDS as readonly string[]).includes(value)
}

export function generatedCategoryDef(id: GeneratedCategory): GeneratedCategoryDef {
  return GENERATED_CATEGORIES.find((item) => item.id === id) ?? GENERATED_CATEGORIES[0]
}

/** 自定义文档（动效 / 贴纸 / 效果）用到的三个分类。 */
export type DocCategory = 'motion' | 'sticker' | 'effect'

/** 文档的 kind → 该落到哪个分类。未知 kind 按效果处理（分屏 / 排版 / 文字 / 花字都在效果里）。 */
export function docCategoryOfKind(kind: unknown): DocCategory {
  if (kind === 'sticker') return 'sticker'
  if (kind === 'motion' || kind === undefined || kind === null || kind === '') return 'motion'
  return 'effect'
}

/** 一个目录的占用统计。 */
export type StorageUsage = {
  id: string
  label: string
  note: string
  dir: string
  bytes: number
  files: number
  exists: boolean
  /** 能不能在软件里清理（资产永远是 false） */
  clearable: boolean
}

export type StorageInfo = {
  /** 当前工程目录；null = 工程还没保存过 */
  projectDir: string | null
  /** 当前工程缓存的根目录 */
  projectCacheRoot: string
  /** true = 工程还没保存，缓存落在「未保存工程」的临时位置 */
  projectCacheFallback: boolean
  assetRoot: string
  /** 没有改过资产目录时用的默认位置 */
  assetRootDefault: string
  /** 总缓存目录（全局缓存的根：代理、胶片条、转场预览、配音、未保存工程缓存…），现在在用的 */
  cacheRoot: string
  /** 默认的总缓存目录：程序（exe）所在目录下的「缓存」 */
  cacheRootDefault: string
  /** custom = 用户指定；default = 程序目录；fallback = 前两者写不进去，退回 userData\缓存 */
  cacheRootSource: 'custom' | 'default' | 'fallback'
  /** 退回兜底的原因 */
  cacheRootReason?: string
  /** 改过但还没重启：重启后会改用的目录（空串 = 没有待生效的修改） */
  cacheRootPending: string
  /** 工程缓存各分类 */
  cache: StorageUsage[]
  /** 全局缓存（代理、胶片条、临时工作目录、旧版目录…） */
  global: StorageUsage[]
  /** 资产各分类 */
  assets: StorageUsage[]
}

export type StorageScope = 'cache' | 'global' | 'asset'

export type StorageClearResult = { ok: boolean; removed: number; bytes: number; message: string }

export type StoragePathResult = { ok: boolean; path: string; message: string; already?: boolean }

export type StorageProjectState = {
  projectDir: string | null
  projectCacheRoot: string
  assetRoot: string
  /** 另存为时从旧缓存带过来的自定义文档数 */
  carriedDocs: number
}

/** 路径落在哪一类目录里：资产 / 当前工程缓存 / 其它 */
export type StoragePlace = 'asset' | 'cache' | 'other'

export type StorageWriteRequest = {
  category: GeneratedCategory
  /** 文件名（不含目录）。会被安全化，重名自动加序号 */
  name: string
  dataBase64: string
  /** 写到哪：cache（默认）= 当前工程缓存；asset = 资产目录 */
  scope?: 'cache' | 'asset'
}
