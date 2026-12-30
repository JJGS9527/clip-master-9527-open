/**
 * 封面的一键抠图（主进程 main/coverCutout.ts 做，渲染进程 lib/coverTemplates.cutoutCoverLayer 调）：
 * 一张图 → 同样大小的透明 PNG（不裁边：封面里的图框和取景都不跳），抠人像或抠主体（物件、宠物、食物）。
 *
 * 模型都是设置 → AI 抠像里下载过的 ONNX（和视频 AI 抠像、贴纸抠图同一个目录）；这里只认「预处理和通用分割一样」的那几个
 * （BiRefNet / RMBG-2.0 / BEN2：1024 拉伸 + ImageNet；IS-Net：1024；U²-Net：320）。MODNet 的口径不一样，不在里面。
 */

/** person = 抠人像（人像专用模型优先）；object = 抠主体（通用物体模型优先） */
export type CoverCutoutMode = 'person' | 'object'

export type CoverCutoutRequest = {
  aiMethod?: import('./matting').AiMattingMethod
  algorithm?: import('./matting').MattingApplyRequest['algorithm']
  hints?: import('./matting').MattingHints
  path: string
  mode?: CoverCutoutMode
  /** true = 透明度只用模型的遮罩、不乘原图自带的透明度（AI 自定义抠像拿它当底稿：重抠一张抠过的图，抠掉的部分也能找回来） */
  raw?: boolean
}

export type CoverCutoutResult =
  | {
    ok: true
    /** 透明 PNG（工程缓存「封面」里），和原图一样大（长边超过 2048 的缩到 2048） */
    path: string
    width: number
    height: number
    /** 用的哪个模型（id）和它的名字 */
    model: string
    modelName: string
    /** 抠出来的部分占整张图多少（0..1） */
    share: number
    cached?: boolean
  }
  | {
    ok: false
    /** nomodel = 一个能用的模型都没下载；empty = 没认出主体；error = 读不了图 / 模型没跑成 */
    reason: 'nomodel' | 'empty' | 'error'
    message: string
  }

/** 抠人像按这个顺序找：人像专用的在前，没有就退到通用物体模型 */
export const COVER_PERSON_MODELS = [
  'birefnet-portrait-fp16',
  'birefnet-portrait',
  'rmbg-2.0-fp16',
  'birefnet-matting',
  'u2net-human',
  'birefnet-general-fp16',
  'birefnet-lite-fp16',
  'birefnet-lite',
  'ben2-fp16',
  'isnet-general',
  'isnet-general-q8',
  'birefnet-general-244',
  'u2netp'
] as const

/** 抠主体按这个顺序找：通用物体模型在前（人像模型会把物件当背景），最后才退到人像模型 */
export const COVER_OBJECT_MODELS = [
  'birefnet-lite-fp16',
  'birefnet-lite',
  'birefnet-general-fp16',
  'ben2-fp16',
  'rmbg-2.0-fp16',
  'isnet-general',
  'isnet-general-q8',
  'birefnet-general-244',
  'u2netp',
  'birefnet-portrait-fp16',
  'birefnet-portrait'
] as const

export const COVER_CUTOUT_MODEL_NAMES: Record<string, string> = {
  'birefnet-portrait-fp16': 'BiRefNet Portrait',
  'birefnet-portrait': 'BiRefNet Portrait',
  'rmbg-2.0-fp16': 'RMBG 2.0',
  'birefnet-matting': 'BiRefNet Matting',
  'u2net-human': 'U²-Net Human',
  'birefnet-general-fp16': 'BiRefNet General',
  'birefnet-lite-fp16': 'BiRefNet Lite',
  'birefnet-lite': 'BiRefNet Lite',
  'ben2-fp16': 'BEN2',
  'isnet-general': 'IS-Net',
  'isnet-general-q8': 'IS-Net Q8',
  'birefnet-general-244': 'BiRefNet General',
  u2netp: 'U²-NetP'
}

// ── AI 自定义抠像（封面编辑器里的抠像窗口，主进程 main/coverMatte.ts） ─────────────
//
// 渲染进程在窗口里点选 / 框选（SAM 2.1）、自动人像 / 主体（上面的一键抠图）、画笔修补，得到一张遮罩；
// 主进程把遮罩放大到原图尺寸、按画面边缘贴合一遍，乘进透明度，存成同样大小的透明 PNG。
// 合成放在主进程：浏览器的 canvas 会把透明处的 RGB 丢掉，再次修改抠过的图时要找回被抠掉的部分。

export type CoverMaskSourceRequest = { path: string }

export type CoverMaskSourceResult =
  | {
    ok: true
    /** 不透明的预览图（JPG，长边不超过 1600，透明处原来的颜色照样显示），工程缓存「封面」里 */
    preview: string
    /** 应用后输出 PNG 的尺寸（原图，长边超过 2048 的缩到 2048） */
    width: number
    height: number
    /** 原图自带透明度（PNG / WebP 里有不是 255 的像素） */
    hasAlpha: boolean
    /** 原图就是这里抠出来的透明 PNG（cutout-*.png）：它的透明度当底稿，应用时整个换掉 */
    ours: boolean
  }
  | { ok: false; message: string }

export type CoverMaskApplyRequest = {
  path: string
  /** 遮罩（w×h，0~255，255 = 保留），按原图比例 */
  mask: Uint8Array
  w: number
  h: number
  /** 边缘贴合（导向滤波，按原图的明暗边缘把遮罩边贴上去），默认开 */
  snap?: boolean
}

export type CoverMaskApplyResult =
  | {
    ok: true
    /** 透明 PNG（工程缓存「封面」里，cutout-*.png），和原图一样大 */
    path: string
    width: number
    height: number
    /** 保留下来的部分占整张图多少（0..1） */
    share: number
  }
  | { ok: false; message: string }
