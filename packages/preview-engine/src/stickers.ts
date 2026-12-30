import { ProjectIndex } from './projectIndex'
import { inspectingObjects, withPaintObjects } from './paintObjects'
import { sameMotionValue, type MotionParamDef, type MotionParamGroup, type MotionValues } from './motionParams'
import { previewLog } from './previewLog'
import type { MotionSoundCue } from './motionSound'

/**
 * 贴纸动画（sticker）的基础设施：类型、分类、注册表、绘制入口。
 *
 * ## 内置贴纸已清空（2026-09-26）
 *
 * 原来的 482 张内置贴纸（热门 / 符号 / 播放 / 勾选 / 互动 / 文字 / 指引 / 综艺 / 科技 /
 * 情感 / 学校 / 上班 / 生活）连同它们的通用画法（按 style / icon 分派的形状、图标库
 * stickerGraphics / stickerIcons、各族手绘 art*.ts、emoji 映射、poseOf 动作节奏）已经全部删除，
 * 等待重新开发。旧实现完整保存在分支 `backup/v1.6-2026-09-26`。
 * 素材库贴纸（`库/动画贴纸库` 的 Lottie 动画 / 彩色矢量表情）的装载与播放管线也已删除（2026-09-27）。
 *
 * 现在每张贴纸都**自带 `draw`**（自制贴纸 = 动效设计 / 花字文档包出来的画法）。
 * 面板、分类栏、拖放、时间线、属性面板、预览与导出的管线都保留；新的内置贴纸加进
 * `STICKER_ASSETS`，参数写进 `params`，画法写进 `draw`（可以直接用 `mg/` 工具箱）。
 */

export const STICKER_PATH_PREFIX = 'kb-sticker:'

/**
 * 动作节奏的标签（不是文件格式）。内置贴纸删除后，它只剩给属性面板挑说明文案用。
 */
export type StickerFormat = 'svg' | 'svg-anim' | 'lottie' | 'motion'
export type StickerCategory =
  // 题材贴纸包（stickerPack/）：顺序按面板分类栏
  /** 配套的小贴纸（stickerPack/eb1.ts，pk-eb1-：手绘箭头 / 红笔圈 / 圆点标注 / 拍立得 / 情绪符号 / 胶带标签…，都自带音效） */
  | 'eb1'
  /** 配套的贴纸动画（stickerPack/eb2.ts，pk-eb2-：红色对勾 / 鼠标点击 / 立体感叹号 / 手绘问号 / 皇冠 / 接缝标签 / 波浪线 / 印章 / 漂浮几何 / 虚线圈 / 荧光笔 / 时间轴月份，都自带音效） */
  | 'eb2'
  | 'board'
  /** 律动图文 风格5「白卡讲解」的小零件（stickerPack/wcard.ts，pk-er2-wcard-） */
  | 'wcard'
  | 'talk'
  | 'law'
  | 'school'
  | 'travel'
  | 'vlog'
  | 'study'
  | 'history'
  | 'science'
  | 'variety'
  | 'wedding'
  | 'shoot'
  | 'tech'
  | 'news'
  | 'birthday'
  | 'work'
  // 通用（kb- 包装组件里的贴纸）
  | 'emotion'
  /** 表情包：原创角色配一句话（stickerPack/meme.ts，pk-meme-） */
  | 'meme'
  | 'split'
  /** 排版元素：视频效果「排版」模板里拆出来的独立元件（stickerPack/template.ts，画法同 layoutPb/els*） */
  | 'template'
  /** 电影标题：东方电影海报标题（毛笔书法 / 细宋大字 + 英文 + 副标 + 印章，stickerPack/film.ts，画法在 filmTitle.ts） */
  | 'film'
  | 'hot'
  | 'life'
  | 'symbol'
  | 'player'
  | 'mark'
  | 'social'
  | 'guide'
  | 'text'
  /** 免责声明 / 版权警示卡（stickerPack/disclaimer.ts）：黑底红标题 + 逐行白字，英文文案 */
  | 'disclaimer'
  /** 艺术字：按笔画画出来的书法 / 手写 / 涂鸦字（stickerPack/art.ts → handLetter.ts） */
  | 'art'
  /** 用户/AI 在动效设计窗口里做出来的（`kind: 'sticker'` 的 MotionDoc）。内置贴纸不会用这一类。 */
  | 'custom'
/**
 * 画法分派字段。原来的一整套内置形状（burst / pill / stamp / neon …）已删除，
 * 现存的贴纸都自带 `draw`，这个字段只剩 `'icon'` 一个取值，保留是为了不改动各处的数据结构。
 */
export type StickerStyle = 'icon'

export type StickerAssetDef = {
  id: string
  name: string
  category: StickerCategory
  format: StickerFormat
  durationFrames: number
  style: StickerStyle
  /** 图标键 / 检索词（面板搜索会匹配它） */
  icon?: string
  text: string
  text2: string
  colors: [string, string, string]
  x: number
  y: number
  params: MotionParamDef[]
  /**
   * 画法。签名与 `MotionAssetDef.draw` 一致：进度 + 画幅 + 已合并默认值的参数表。
   *
   * 类型上仍是可选的（数据结构不变），但内置的通用画法已删除 —— 没有 `draw` 的贴纸画不出来。
   * `drawStickerAsset` 直接调它，位置 / 缩放 / 旋转也由画法自己按参数处理。
   */
  draw?: (ctx: CanvasRenderingContext2D, p: number, w: number, h: number, params?: MotionValues) => void
  /** 面板上的说明文字（tooltip）。 */
  note?: string
  /** 自带的声音（MotionDoc.sounds）：放上时间线时由桌面端合成、挂到片段上（clip.sound） */
  sounds?: MotionSoundCue[]
  /** 画法里直接引用的本地图片（自制文档 image 图层的 src）：引擎提前解码，导出第一帧就有图 */
  imagePaths?: string[]
  /** 二级分类（中文），面板上的子筛选；同一分类里出现两个以上不同的 sub 才显示子筛选条 */
  sub?: string
  /** 额外搜索词 */
  keywords?: string
  /** 面板缩略图专用参数（居中、放大到占满卡片），只影响缩略图 */
  thumb?: MotionValues
  /**
   * 缩略图取景：按 zoom 倍大小的画幅来画，让画幅里 (cx, cy) 这一点落在缩略图中央。只影响缩略图。
   * 给内置动效文档贴纸用：它们按成片位置画、字又小，直接缩放画布的话小字号会被画布的最小字号顶大。
   */
  thumbFrame?: { zoom: number; cx: number; cy: number }
}

export const STICKER_CATEGORIES: Array<{ id: StickerCategory | 'all'; label: string }> = [
  { id: 'all', label: '全部' },
  // 题材贴纸包（每类都有「动态 / 静态」子筛选）
  { id: 'eb1', label: '人物聚焦' },
  { id: 'eb2', label: '人像排版' },
  { id: 'board', label: '讲解板' },
  { id: 'wcard', label: '白卡讲解' },
  { id: 'talk', label: '口播' },
  { id: 'law', label: '法律' },
  { id: 'school', label: '学校' },
  { id: 'travel', label: '旅游' },
  { id: 'vlog', label: 'vlog' },
  { id: 'study', label: '学习' },
  { id: 'history', label: '历史' },
  { id: 'science', label: '科普' },
  { id: 'variety', label: '综艺' },
  { id: 'wedding', label: '婚礼' },
  { id: 'shoot', label: '拍摄' },
  { id: 'tech', label: '科技' },
  { id: 'news', label: '新闻' },
  { id: 'birthday', label: '生日' },
  { id: 'work', label: '工作' },
  // 通用包装贴纸（kb- 组件）
  { id: 'hot', label: '热门' },
  { id: 'mark', label: '勾选' },
  { id: 'social', label: '互动' },
  { id: 'text', label: '文字' },
  { id: 'disclaimer', label: '免责声明' },
  { id: 'art', label: '艺术字' },
  { id: 'guide', label: '指引' },
  { id: 'emotion', label: '情感' },
  { id: 'meme', label: '表情包' },
  { id: 'split', label: '分屏元素' },
  { id: 'template', label: '排版元素' },
  { id: 'film', label: '电影标题' },
  // 符号 / 播放 / 生活 三类目前没有贴纸，不在分类栏里占位（类型保留，旧数据不受影响）
  // 放在最后：自定义是「自己做的」，不该和内置分类混在一起抢注意力
  { id: 'custom', label: '自定义' }
]

/**
 * ⚠️ 已从界面撤掉，保留仅为兼容外部引用。
 *
 * `format` 不代表文件格式，这个筛选维度对使用者零信息量；真正有用的筛选是分类和搜索。
 */
export const STICKER_FORMATS: Array<{ id: StickerFormat | 'all'; label: string }> = [
  { id: 'all', label: '全部格式' },
  { id: 'svg', label: 'SVG' },
  { id: 'svg-anim', label: 'SVG动画' },
  { id: 'lottie', label: 'Lottie' },
  { id: 'motion', label: 'Motion' }
]

export const STICKER_PARAM_GROUPS: Array<{ id: MotionParamGroup; label: string }> = [
  { id: 'transform', label: '位置' },
  { id: 'anim', label: '动作' },
  { id: 'look', label: '外观' },
  { id: 'text', label: '文案' },
  /** 自制贴纸里每个带 id 的图层一节（显示 / 位移 / 缩放 / 旋转 / 不透明度 / 文字 / 颜色），见 motionDocElements.ts */
  { id: 'mods', label: '元件' }
]

/**
 * 内置贴纸表。当前为空 —— 原有内置贴纸已删除，等待重新开发（见文件头）。
 *
 * 新的内置贴纸加在这里即可：面板、注册表查重、`stickerAssetById`、引擎绘制都会自动认它。
 */
export const STICKER_ASSETS: StickerAssetDef[] = []

/**
 * 自定义贴纸注册表（运行时可增删）。和 `motion.ts` 的 `customMotion` 是同一套做法。
 *
 * 值是已经包好的 `StickerAssetDef`（`draw` 内部转发给 `paintMotionDoc`），
 * 所以面板、缩略图、引擎绘制、Inspector、关键帧全都不用知道它是自定义的 ——
 * 尤其是参数：`stickerControls` 本来就是 `return def.params`，把 MotionDoc 声明的
 * 参数填进这个字段就自动打通了整条调参链路。
 */
export const projectStickers = new ProjectIndex<StickerAssetDef>()
const customSticker = new Map<string, StickerAssetDef>()

/** 注册（或替换）一个自定义贴纸。id 与内置冲突时拒绝，避免遮蔽内置。 */
export function registerCustomSticker(def: StickerAssetDef): { ok: boolean; message: string } {
  if (STICKER_ASSETS.some((item) => item.id === def.id)) {
    return { ok: false, message: `id「${def.id}」和内置贴纸冲突，换一个` }
  }
  customSticker.set(def.id, def)
  return { ok: true, message: `已注册自定义贴纸「${def.name}」` }
}

export function unregisterCustomSticker(id: string): boolean {
  return customSticker.delete(id)
}

/** 当前已注册的自定义贴纸（面板的「自定义」分类用它）。 */
export function customStickerAssets(): StickerAssetDef[] {
  return [...customSticker.values()]
}

/** 一次性替换全部自定义贴纸（启动时从磁盘加载完调一次）。 */
export function setCustomStickerAssets(defs: StickerAssetDef[]): void {
  customSticker.clear()
  for (const def of defs) {
    if (STICKER_ASSETS.some((item) => item.id === def.id)) continue
    customSticker.set(def.id, def)
  }
}

/**
 * 换过 id 的内置贴纸：老工程里存的是旧 id（素材 path、片段载荷），查的时候换成新 id，照样画得出来。
 * - pk-study-hachimaki → pk-study-sprint-banner：原「必胜头巾」（白底红日的日式必胜鉢卷，带日本军国主义的联想），换成中式红横幅
 */
const RENAMED_STICKERS: Readonly<Record<string, string>> = { 'pk-study-hachimaki': 'pk-study-sprint-banner' }

export function stickerAssetById(id: string): StickerAssetDef | undefined {
  // 内置优先：注册时已经挡了同名，这里再按同一顺序查，语义一致
  const builtin = RENAMED_STICKERS[id] ?? id
  return STICKER_ASSETS.find((item) => item.id === builtin) ?? projectStickers.get(id) ?? customSticker.get(id)
}

/** 内置 + 自定义的完整清单。面板与清单查询遍历用这个，不要直接用 `STICKER_ASSETS`。 */
export function allStickerAssets(): StickerAssetDef[] {
  if (!customSticker.size) return STICKER_ASSETS
  return [...STICKER_ASSETS, ...customSticker.values()]
}

export function stickerPath(id: string): string {
  return `${STICKER_PATH_PREFIX}${id}`
}

export function stickerIdFromPath(path: string): string | null {
  return path.startsWith(STICKER_PATH_PREFIX) ? path.slice(STICKER_PATH_PREFIX.length) : null
}

export function stickerControls(def: StickerAssetDef): MotionParamDef[] {
  return def.params
}

export function mergeStickerParams(def: StickerAssetDef, stored?: MotionValues | null): MotionValues {
  const defaults = Object.fromEntries(def.params.map((item) => [item.key, item.default]))
  return { ...defaults, ...(stored ?? {}) }
}

export function compactStickerParams(def: StickerAssetDef, values: MotionValues): MotionValues {
  const defaults = mergeStickerParams(def)
  const next: MotionValues = {}
  for (const [key, value] of Object.entries(values)) {
    if (key.startsWith('obj') && value!==undefined) {next[key]=value;continue}
    if (value === undefined || sameMotionValue(value, defaults[key] ?? (typeof value === 'string' ? '' : 0))) {
      continue
    }
    next[key] = value
  }
  return next
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function hexAlpha(color: string, alpha: number): string {
  const hex = color.trim()
  if (!hex.startsWith('#') || (hex.length !== 7 && hex.length !== 4)) {
    return `rgba(255,255,255,${alpha})`
  }
  const full =
    hex.length === 4 ? [hex[1] + hex[1], hex[2] + hex[2], hex[3] + hex[3]] : [hex.slice(1, 3), hex.slice(3, 5), hex.slice(5, 7)]
  const [r, g, b] = full.map((item) => parseInt(item, 16))
  return `rgba(${r},${g},${b},${alpha})`
}

export function drawStickerAsset(
  ctx: CanvasRenderingContext2D,
  id: string,
  progress: number,
  width: number,
  height: number,
  params?: MotionValues,
  opacity = 1
): void {
  const def = stickerAssetById(id)
  if (!def) {
    // 贴纸 id 查不到 → 时间线上有这一条但画面上什么都没有。
    // 旧工程里引用的内置贴纸已随内置库一起删除，会走到这里。
    previewLog.warnOnce(`sticker-miss:${id}`, 'sticker', `贴纸 id 不存在，该层不会绘制：${id}`, {
      id,
      已注册数量: allStickerAssets().length
    })
    return
  }
  if (!def.draw) {
    // 内置的通用画法已删除：不带 draw 的贴纸没有东西可画
    previewLog.warnOnce(`sticker-nodraw:${id}`, 'sticker', `贴纸没有画法，该层不会绘制：${def.name}`, { id })
    return
  }
  const values = mergeStickerParams(def, params)
  // 画法自带：位置 / 缩放 / 旋转由它自己按参数处理 —— 在这里再加一层外层变换，
  // 用户就会遇到「改 x 动了两倍」这种对不上的情况。
  ctx.save()
  ctx.globalAlpha = clamp(opacity, 0, 1)
  try {
    if (id.startsWith('pk-art-') && (inspectingObjects() || String(values.__objectState ?? '').includes('"letter-'))) {
      def.draw(ctx, progress, width, height, values)
    } else withPaintObjects(ctx,values,(surface,at)=>def.draw!(surface,clamp(at==null?progress:at/Number(values.__clipSec||1),0,1),width,height,values),
      progress*Number(values.__clipSec||1))
  } catch (error) {
    if (inspectingObjects()) throw error
    previewLog.warnOnce(`sticker-draw:${id}`, 'sticker', `贴纸绘制出错：${def.name}`, {
      id,
      detail: error instanceof Error ? error.message : String(error)
    })
  }
  ctx.restore()
}

export function paintStickerThumb(
  ctx: CanvasRenderingContext2D,
  id: string,
  width: number,
  height: number,
  /** 指定进度（面板悬停预览用）；不传取一个「已经展开」的静帧 */
  progress?: number
): boolean {
  const def = stickerAssetById(id)
  if (!def) {
    previewLog.warnOnce(`sticker-thumb-miss:${id}`, 'sticker', `贴纸缩略图取不到定义：${id}`, { id })
    return false
  }
  ctx.fillStyle = '#12141a'
  ctx.fillRect(0, 0, width, height)
  const glow = ctx.createRadialGradient(width * 0.5, height * 0.46, 8, width * 0.5, height * 0.46, width * 0.48)
  glow.addColorStop(0, hexAlpha(def.colors[1], 0.22))
  glow.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  // 自制贴纸不接受外部塞 scale/x/y（那些键不一定存在于它声明的参数里），只有自己声明了 thumb 的才用；
  // 取略过半的进度，让有入场动画的文档已经展开、有循环动画的落在中段
  const frame = def.thumbFrame
  if (!frame) drawStickerAsset(ctx, id, progress ?? 0.55, width, height, def.thumb, 1)
  else {
    ctx.save()
    ctx.translate(width * (0.5 - frame.cx * frame.zoom), height * (0.5 - frame.cy * frame.zoom))
    drawStickerAsset(ctx, id, progress ?? 0.55, width * frame.zoom, height * frame.zoom, def.thumb, 1)
    ctx.restore()
  }
  return true
}
