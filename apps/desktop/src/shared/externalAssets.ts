/**
 * 「外部资产」窗口：主进程 ↔ 渲染进程之间的数据形状（扫描见 main/externalAssets.ts）。
 *
 * 外部资产是程序目录里的固有文件夹（安装版 = 安装目录\resources\外部资产，开发态 = apps/desktop/resources/外部资产），
 * 下面固定七个文件夹：视频 / 图像 / 音效 / 音乐 / 表情包 / GIF / 动画，对应窗口第一行的七个切换按钮。
 * 分类不写死，按文件夹现读，最多认两级：
 * - 一级文件夹 → 左侧下拉框；直接放在「视频」等根目录里的文件归到下拉框的「未分类」；
 * - 二级文件夹 → 下拉框下面的分类列表；直接放在一级文件夹里的文件在「全部」里看；
 * - 二级下面更深的文件夹不再单独成类，里面的文件并进它所在的二级分类。
 *
 * 每个切换项收哪些文件见 main/externalAssets.ts 的 accepts()。
 */

/** 七个固有文件夹（顺序就是窗口第一行的顺序） */
export const EXTERNAL_ASSET_TABS = ['视频', '图像', '音效', '音乐', '表情包', 'GIF', '动画'] as const
export type ExternalAssetTab = (typeof EXTERNAL_ASSET_TABS)[number]

export function isExternalAssetTab(value: unknown): value is ExternalAssetTab {
  return typeof value === 'string' && (EXTERNAL_ASSET_TABS as readonly string[]).includes(value)
}

/**
 * 改过名的老文件夹 → 现在的切换项。老版本只有一个「音频」，现在分成「音效」和「音乐」：
 * 启动时把「音频」文件夹改名成「音效」（main/externalAssets.ts），收藏里的相对路径跟着改（favoriteStore）。
 */
export const EXTERNAL_ASSET_RENAMED: Readonly<Record<string, ExternalAssetTab>> = { 音频: '音效' }

/** 老名字也认：「音频/a.mp3」→「音效/a.mp3」；不是老名字原样返回 */
export function migrateExternalRel(rel: string): string {
  const slash = rel.indexOf('/')
  const head = slash < 0 ? rel : rel.slice(0, slash)
  const now = EXTERNAL_ASSET_RENAMED[head]
  return now ? `${now}${slash < 0 ? '' : rel.slice(slash)}` : rel
}

/** 相对路径（「表情包/情绪/a.gif」）开头那一段是哪个切换项；老名字按新名字算 */
export function externalTabOfRel(rel: string): ExternalAssetTab | null {
  const head = migrateExternalRel(rel.replace(/\\/g, '/')).split('/')[0]
  return isExternalAssetTab(head) ? head : null
}

/** 音频类切换项：放上时间线时进哪条音频轨（音效 → 音效轨，音乐 → 配乐轨），不再按时长猜 */
export const EXTERNAL_AUDIO_ROLE: Readonly<Partial<Record<ExternalAssetTab, 'sfx' | 'music'>>> = { 音效: 'sfx', 音乐: 'music' }

export type ExternalAssetFile = {
  /** 相对外部资产根目录的路径，'/' 分隔（如「视频/口播/开场/a.mp4」）：收藏、列表 key 都用它，换安装目录也不变 */
  rel: string
  /** 绝对路径 */
  path: string
  /** 文件名（带扩展名） */
  name: string
  bytes: number
  mtimeMs: number
  /** 文件自带的名称标签（只有「音效」切换项有，见 main/sfxTags.ts） */
  title?: string
  /** 文件自带的描述标签（只有「音效」切换项有） */
  description?: string
}

/** 二级分类：它下面所有层级的文件都算进来 */
export type ExternalAssetSub = { name: string; files: ExternalAssetFile[] }

/** 一级分类 */
export type ExternalAssetGroup = {
  name: string
  /** 直接放在一级文件夹里、没进二级的文件 */
  files: ExternalAssetFile[]
  subs: ExternalAssetSub[]
}

export type ExternalAssetListing = {
  tab: ExternalAssetTab
  /** 这个切换项对应的文件夹（绝对路径） */
  dir: string
  groups: ExternalAssetGroup[]
  /** 直接放在这个切换项根目录里的文件（下拉框里的「未分类」） */
  loose: ExternalAssetFile[]
  total: number
  /** 文件太多，只列了前 EXTERNAL_ASSET_LIMIT 个 */
  truncated: boolean
  /** 文件夹读不了时的说明（读到的部分照样给） */
  error?: string
}

/** 每个切换项最多列多少个文件（再多界面也看不过来，扫描也太慢） */
export const EXTERNAL_ASSET_LIMIT = 20000
/** 主进程 → 渲染进程：外部资产「音效」文件夹里的文件变了（后台文件监视，main/externalAssets.ts） */
export const EXTERNAL_SFX_CHANGED_CHANNEL = 'externalAssets:sfxChanged'
