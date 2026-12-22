/**
 * 贴纸图形注册表。
 *
 * 取代原来那条 `if (icon === 'play') ... else if (icon === 'pause') ...` 的长链：
 * 旧结构下 64 个图标散在 1000 行的 `drawMoreStickerIcon` 里，再接
 * `drawStickerIcon` 的 30 个内置符号，最后落到 `drawCatalogGraphic` 按 slug 查表，
 * 查不到就用 hash 取模随机给个圆/方/心/三角。改一个图形要在三个文件里找分支，
 * 而「随机兜底」意味着几百个文案贴纸压根没有专属图形。
 *
 * 这里改成一张 `Record<string, StickerArt>`：一个 id 对一个画法，
 * 缺失的直接可以枚举出来（见 `missingArt()`），不再用随机形状糊过去。
 *
 * 绘制约定：
 * - 坐标原点已经被调用方移到贴纸中心，画法只管在原点附近构图。
 * - `u` 是**目标直径**，所有尺寸按 u 取比例，不写绝对像素。
 *   常规图形控制在 ±0.5u 内，横向长条可以放到 ±0.5u 宽、更扁的高度。
 * - 描边一律用 `a.edge`（按主色自动挑的高反差色），不要用 `a.ink`：
 *   深色 ink 压在深色画面上等于没有轮廓，这是旧版最大的观感问题。
 */

import { edgeFor } from './paintKit'
import { drawEmoji } from './emojiArt'
import { previewLog } from './previewLog'

export type StickerArtCtx = {
  ctx: CanvasRenderingContext2D
  /** 目标直径。图形在 ±0.5u 内构图 */
  u: number
  /** 主色，用户可在参数面板改 */
  fill: string
  /** 纸色（分类调色板的亮色），用于底板、镂空 */
  paper: string
  /** 墨色（分类调色板的暗色），用于文字、细节 */
  ink: string
  /** 自动挑好的外描边色，保证在任意背景上有轮廓 */
  edge: string
  /** 文案（已合并用户覆盖值） */
  text: string
  /** 副文案 */
  text2: string
  /** 片段内秒数，驱动循环动画 */
  time: number
  /** 0..1 循环脉冲，来自运动姿态 */
  pulse: number
  /** 0..1 片段进度 */
  progress: number
  /** 强度参数，已折进 u，这里保留给需要额外响应的画法 */
  amount: number
  /** 入场完成度 0..1 */
  enter: number
  /** 退场完成度 0..1 */
  exit: number
  /**
   * 第 index 层的入场完成度。层号越大越晚到位。
   *
   * 用它把一张贴纸拆成「板 → 图形 → 文字」依次入场，
   * 而不是整张图一起硬切进画面。
   */
  layer: (index: number) => number
}

export type StickerArt = (a: StickerArtCtx) => void

/** 全部重写过的贴纸画法。键是 `StickerAssetDef.icon`（多数等于 slug）。 */
export const STICKER_ART: Record<string, StickerArt> = {}

/**
 * 贴纸 icon → Fluent Emoji 资源键的映射。
 *
 * 登记在这里的贴纸优先用 Fluent Emoji（成套设计的专业矢量图形）绘制，
 * 手绘画法退为回退 —— emoji 还没解码完的首帧、或资源缺失时用。
 *
 * 只映射「图形本身就该是这个物件」的条目。文案类贴纸不映射：
 * 它们要的是中文排版，emoji 只能作为配图出现在花字板上。
 */
export const EMOJI_FOR: Record<string, string> = {}

export function mapEmoji(entries: Record<string, string>): void {
  for (const [icon, key] of Object.entries(entries)) {
    EMOJI_FOR[icon] = key
  }
}

/**
 * 批量登记画法。
 *
 * 重复登记只警告并保留先注册的那个，不抛错 ——
 * 这些登记发生在模块顶层，抛错会让整个 preview-engine 初始化失败，
 * 于是「一条贴纸配错了」升级成「整个预览引擎打不开」。
 * 重复本身是配置错误，但代价不该是全线崩。
 */
export function registerArt(entries: Record<string, StickerArt>): void {
  for (const [key, art] of Object.entries(entries)) {
    if (STICKER_ART[key]) {
      previewLog.warnOnce(
        `sticker-art-dup:${key}`,
        'sticker',
        `贴纸画法重复登记，保留先注册的那个：${key}`,
        { key }
      )
      continue
    }
    STICKER_ART[key] = art
  }
}

export function hasArt(key: string): boolean {
  return Boolean(STICKER_ART[key])
}

export function drawArt(key: string, a: StickerArtCtx): boolean {
  // 有 emoji 映射的先走 emoji。画不成（还在解码 / 资源缺失）就落到手绘，
  // 这样首帧不会空白，也不依赖资源一定加载成功。
  const emojiKey = EMOJI_FOR[key]
  if (emojiKey) {
    const scaled = a.u * 0.92
    if (drawEmoji(a.ctx, emojiKey, 0, 0, scaled, { opacity: 1 })) return true
  }
  const art = STICKER_ART[key]
  if (!art) return false
  art(a)
  return true
}

/** 组装绘制上下文。`edge` 在这里统一算好，画法里不用再关心。 */
export function artCtx(
  ctx: CanvasRenderingContext2D,
  u: number,
  colors: { fill: string; paper: string; ink: string },
  text: { text: string; text2: string },
  motion: {
    time: number
    pulse: number
    progress: number
    amount: number
    enter?: number
    exit?: number
    layer?: (index: number) => number
  }
): StickerArtCtx {
  return {
    ctx,
    u,
    fill: colors.fill,
    paper: colors.paper,
    ink: colors.ink,
    edge: edgeFor(colors.fill, colors.paper),
    text: text.text,
    text2: text.text2,
    time: motion.time,
    pulse: motion.pulse,
    progress: motion.progress,
    amount: motion.amount,
    enter: motion.enter ?? 1,
    exit: motion.exit ?? 0,
    // 没给分层函数时退化成「全部已到位」，画法不用写分支
    layer: motion.layer ?? (() => 1)
  }
}
