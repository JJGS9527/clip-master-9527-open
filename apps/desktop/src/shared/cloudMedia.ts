import type { ApiProviderId } from './apiSettings'
import { LOCAL_VIDEO_RATIOS, localVideoProfile } from './localVideo'

/**
 * 云端出图 / 生视频接了哪些厂商、哪些模型，每个模型能收什么参数。
 *
 * 全部照各家官方文档写死成表：库\模型api 下的 Qwen API / Doubao API / MiniMax API（2026-10 读）；
 * 比本地文档新的型号（qwen-image-3.0、万相 3.0、Seedream 5.0 pro / flash、Seedance 2.5、MiniMax H3）
 * 照官网在线文档（2026-10-21 读，出处写在各自那一段）。
 * 渲染进程拿它决定下拉框里列什么、哪些选项能点；主进程拿它拼请求、夹参数。
 * 两边共用一份，免得界面上能选的和实际能发的对不上（「能选、选了必然失败」是这个项目反复修过的那类 bug）。
 *
 * 只登记**真的接了接口**的模型。目录里列着、但没接的（视频编辑、数字人这类要视频输入的）
 * 不在这里出现 —— 那些模型在设置里能看到，但出图 / 生视频窗口不列，免得用户选了才发现发不出去。
 */

// ─────────────────────────────── 出图 ───────────────────────────────

/** 一家厂商的出图接口形状（主进程按它分派） */
export type CloudImageFamily =
  /** 千问 qwen-image-2.0 / 3.0 系列：同步 multimodal-generation，生图编辑二合一，自由宽高 */
  | 'qwen-image-free'
  /** qwen-image-max / plus / qwen-image：同步，只能 5 档固定尺寸，固定 1 张 */
  | 'qwen-image-fixed'
  /** qwen-image-edit 系列：同步，必须带 1–3 张图 */
  | 'qwen-image-edit'
  /** 万相 wan2.6-t2i：同步文生图，总像素 [1280², 1440²] */
  | 'wan26-t2i'
  /** 万相 wan2.6-image：同步编辑模式，必须带 1–4 张图 */
  | 'wan26-image'
  /** 万相 wan2.7-image / -pro：同步，0–9 张参考图 */
  | 'wan27-image'
  /** z-image-turbo：同步文生图，固定 1 张 */
  | 'z-image'
  /** 可灵（百炼上调用）：只有异步，参考图只收公网 URL → 本软件只做文生图 */
  | 'kling-bailian'
  /** 豆包 Seedream 4.0–5.0：同步 images/generations */
  | 'seedream'
  /** MiniMax image-01 / image-01-live：同步 image_generation */
  | 'minimax-image'

export type CloudImageSpec = {
  family: CloudImageFamily
  /** 最多几张参考图（0 = 只能文生图） */
  maxRefs: number
  /** 必须带参考图（纯编辑模型） */
  needsRef: boolean
  /** 支持反向提示词 */
  negative: boolean
  /** 给界面看的一句话 */
  note: string
}

/** 出图接了的云厂商（顺序 = 下拉框顺序） */
export const CLOUD_IMAGE_PROVIDERS: readonly ApiProviderId[] = ['qwen', 'doubao', 'minimax']

/**
 * 这个云模型怎么出图；没接（或文档没写接口）返回 null。
 *
 * 认模型 id 用前缀 / 正则而不是逐条列：厂商隔几个月就发一个带日期的快照
 * （qwen-image-2.0-pro-2026-04-22、doubao-seedream-5-0-260128…），接口形状和同系列一样。
 */
export function cloudImageSpec(providerId: string, modelId: string): CloudImageSpec | null {
  const id = modelId.trim().toLowerCase()
  if (!id) return null
  if (providerId === 'qwen') {
    if (/^qwen-image-edit/.test(id)) {
      return {
        family: 'qwen-image-edit',
        maxRefs: 3,
        needsRef: true,
        negative: true,
        note: '图像编辑 / 多图融合：必须带 1–3 张参考图，用文字说要怎么改'
      }
    }
    /**
     * 3.0 系（《千问-图像生成与编辑 API 参考》在线版，2026-10-21 读）：和 2.0 同一个 multimodal-generation 接口、
     * 同样的 messages 结构与 parameters —— 总像素 512²–2048²、宽高比 1:8–8:1、1–6 张、1–3 张参考图、有反向提示词。
     * 同页的云端 qwen-image-2.1-pro / -turbo 和本地 Qwen-Image 2.1 同名，没接，免得 AI 和用户分不清走的是哪边。
     */
    if (/^qwen-image-3\.0/.test(id)) {
      return {
        family: 'qwen-image-free',
        maxRefs: 3,
        needsRef: false,
        negative: true,
        note:
          (/pro/.test(id) ? '千问图像 3.0 Pro（画质最好）：' : '千问图像 3.0（比 Pro 快）：') +
          '生图编辑二合一，只写提示词是文生图，带 1–3 张参考图是编辑 / 多图融合；文字渲染强，适合封面大字'
      }
    }
    // 2.0 系（含日期快照）
    if (/^qwen-image-2\.0/.test(id)) {
      return {
        family: 'qwen-image-free',
        maxRefs: 3,
        needsRef: false,
        negative: true,
        note: '生图编辑二合一：只写提示词是文生图，带 1–3 张参考图是编辑 / 多图融合；文字渲染强，适合封面大字'
      }
    }
    if (/^qwen-image(-max|-plus)?(-\d{4}-\d{2}-\d{2})?$/.test(id)) {
      return {
        family: 'qwen-image-fixed',
        maxRefs: 0,
        needsRef: false,
        negative: true,
        note: '只能 5 档固定尺寸（16:9 / 4:3 / 1:1 / 3:4 / 9:16），每次 1 张'
      }
    }
    if (/^wan2\.6-t2i/.test(id)) {
      return { family: 'wan26-t2i', maxRefs: 0, needsRef: false, negative: true, note: '万相 2.6 文生图' }
    }
    if (/^wan2\.6-image/.test(id)) {
      return {
        family: 'wan26-image',
        maxRefs: 4,
        needsRef: true,
        negative: true,
        note: '万相 2.6 图像编辑 / 多图参考 / 风格迁移：必须带 1–4 张参考图'
      }
    }
    if (/^wan2\.7-image/.test(id)) {
      return {
        family: 'wan27-image',
        maxRefs: 9,
        needsRef: false,
        negative: false,
        note: '万相 2.7：文生图，或带 0–9 张参考图编辑 / 多图参考（没有反向提示词）'
      }
    }
    if (/^z-image/.test(id)) {
      return { family: 'z-image', maxRefs: 0, needsRef: false, negative: false, note: 'Z-Image Turbo：轻量快速的文生图，中英文字渲染' }
    }
    if (/^kling\/kling-v3(-omni)?-image-generation/.test(id)) {
      return {
        family: 'kling-bailian',
        maxRefs: 0,
        needsRef: false,
        negative: false,
        note: '可灵（百炼上调用，仅北京地域，要先在百炼控制台开通可灵）：异步出图要一两分钟；参考图只收公网链接，本软件只做文生图'
      }
    }
    return null
  }
  if (providerId === 'doubao') {
    /**
     * 《Seedream 5.0 pro / flash 教程》（在线版，2026-10-21 读）：doubao-seedream-5-0-pro-260628 / -5-0-flash-260915，
     * 和别的 Seedream 同一个 images/generations 接口，但最多 10 张参考图、尺寸上下限不同、没有组图
     * （发请求的差别见 main/cloudImage.ts 的 seedreamSize / seedreamImage）。
     */
    if (/^doubao-seedream-5-0-(pro|flash)-\d{6}$/.test(id)) {
      return {
        family: 'seedream',
        maxRefs: 10,
        needsRef: false,
        negative: false,
        note:
          (/-pro-/.test(id) ? 'Seedream 5.0 Pro（画质更高）：' : 'Seedream 5.0 Flash（更快更便宜）：') +
          '文生图，或带最多 10 张参考图编辑 / 多图融合（没有反向提示词）'
      }
    }
    /**
     * 《Seedream 4.0-5.0 教程》（本地）：5.0 lite（doubao-seedream-5-0-260128 / -5-0-lite-260128）、4.5、4.0
     * （换日期快照的同系列照认）。
     */
    if (/^doubao-seedream-(5-0(-lite)?|4-5|4-0)-\d{6}$/.test(id)) {
      return {
        family: 'seedream',
        maxRefs: 14,
        needsRef: false,
        negative: false,
        note: 'Seedream：文生图，或带最多 14 张参考图编辑 / 多图融合（没有反向提示词）'
      }
    }
    return null
  }
  if (providerId === 'minimax') {
    if (/^image-01(-live)?$/.test(id)) {
      return {
        family: 'minimax-image',
        maxRefs: 1,
        needsRef: false,
        negative: false,
        note:
          id === 'image-01-live'
            ? 'image-01-live：多了画风（漫画 / 元气 / 中世纪 / 水彩），不能自定宽高'
            : 'image-01：文生图；带 1 张人像参考图时按人物主体参考出图'
      }
    }
    return null
  }
  return null
}

/** 宽高比字符串（16:9 这种）→ 数值 */
export function ratioValue(ratio: string): number {
  const match = /^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/.exec(ratio.trim())
  if (!match) return NaN
  const w = Number(match[1])
  const h = Number(match[2])
  return w > 0 && h > 0 ? w / h : NaN
}

/** 从一组候选比例里挑离 width/height 最近的（比较对数，避免横竖不对称） */
export function nearestRatio(width: number, height: number, ratios: readonly string[]): string {
  const target = Math.log(width > 0 && height > 0 ? width / height : 1)
  let best = ratios[0] ?? '1:1'
  let bestGap = Infinity
  for (const ratio of ratios) {
    const value = ratioValue(ratio)
    if (!Number.isFinite(value)) continue
    const gap = Math.abs(Math.log(value) - target)
    if (gap < bestGap) {
      bestGap = gap
      best = ratio
    }
  }
  return best
}

/**
 * 把想要的宽高缩放到「总像素在 [minPixels, maxPixels]、宽高比在 [1/maxAspect, maxAspect]」里，
 * 再对齐到 align 的倍数。比例尽量保持，越界时先夹比例再缩放。
 */
export function fitImageSize(
  width: number,
  height: number,
  limits: { minPixels: number; maxPixels: number; maxAspect?: number; align?: number }
): { width: number; height: number } {
  const align = limits.align && limits.align > 0 ? limits.align : 16
  let w = width > 0 ? width : 1024
  let h = height > 0 ? height : 1024
  const maxAspect = limits.maxAspect && limits.maxAspect > 1 ? limits.maxAspect : 8
  if (w / h > maxAspect) w = h * maxAspect
  if (h / w > maxAspect) h = w * maxAspect
  const pixels = w * h
  if (pixels > limits.maxPixels) {
    const scale = Math.sqrt(limits.maxPixels / pixels)
    w *= scale
    h *= scale
  } else if (pixels < limits.minPixels) {
    const scale = Math.sqrt(limits.minPixels / pixels)
    w *= scale
    h *= scale
  }
  // 对齐时往「不越界」的方向取：超上限就向下取整，低于下限就向上取整
  const roundTo = (value: number, mode: 'floor' | 'ceil' | 'round'): number =>
    Math.max(align, Math[mode](value / align) * align)
  let outW = roundTo(w, 'round')
  let outH = roundTo(h, 'round')
  if (outW * outH > limits.maxPixels) {
    outW = roundTo(w, 'floor')
    outH = roundTo(h, 'floor')
  } else if (outW * outH < limits.minPixels) {
    outW = roundTo(w, 'ceil')
    outH = roundTo(h, 'ceil')
  }
  return { width: outW, height: outH }
}

// ─────────────────────────────── 生视频 ───────────────────────────────

/**
 * 生视频的几种玩法：
 * - `t2v` 文生视频：只给提示词；
 * - `i2v` 图生视频（首帧）：一张图当第一帧，接着往下动；
 * - `flf2v` 首尾帧：给第一帧和最后一帧，模型补中间；
 * - `r2v` 参考生视频：几张参考图（人物 / 物件 / 场景）+ 提示词，画面里出现参考图里的主体。
 */
export type VideoGenMode = 't2v' | 'i2v' | 'flf2v' | 'r2v'

export const VIDEO_MODE_LABELS: Record<VideoGenMode, string> = {
  t2v: '文生视频',
  i2v: '图生视频（首帧）',
  flf2v: '首尾帧',
  r2v: '参考图生视频'
}

/**
 * 一家厂商的生视频接口形状：
 * - `dashscope-wan27` / `dashscope-wan3` / `dashscope-happyhorse`：千问 video-synthesis 异步接口（参数各不一样）；
 * - `seedance`：豆包 contents/generations/tasks；
 * - `hailuo`：MiniMax /v1/video_generation（海螺 2.3 / 02、S2V-01）；
 * - `hailuo-v2`：MiniMax /v2/video_generation（H3 / H3 Max，content 数组，和 v1 不通用）；
 * - `sdcpp`：本机显卡，stable-diffusion.cpp 的 `sd-cli -M vid_gen`（Wan / HunyuanVideo 1.5，见 shared/localVideo.ts、main/sdVideo.ts）。
 */
export type VideoGenFamily = 'dashscope-wan27' | 'dashscope-wan3' | 'dashscope-happyhorse' | 'seedance' | 'hailuo' | 'hailuo-v2' | 'sdcpp'

export type VideoModelSpec = {
  providerId: ApiProviderId
  family: VideoGenFamily
  /** 这个模型能做哪几种 */
  modes: VideoGenMode[]
  /** 可选时长（秒，整数）。`values` 有值时只能取这几个，否则 [min, max] 任意整数 */
  duration: { min: number; max: number; values?: number[]; default: number }
  /** 分辨率档位（原样是厂商的写法：720P / 1080P / 768P / 720p…） */
  resolutions: string[]
  defaultResolution: string
  /**
   * 可选宽高比；空数组 = 不能指定（跟随首帧图片）。
   * 首帧 / 首尾帧模式下多数模型都跟随图片，界面上把比例框置灰。
   */
  ratios: string[]
  /** 图生视频时还能不能指定比例（Seedance 1.x / 2.0 可以，会居中裁剪；Seedance 2.5、万相、HappyHorse、海螺跟随首帧） */
  ratioWithImage: boolean
  /** 有声视频：'auto' = 模型自己配背景音乐 / 音效（关不掉）；'switch' = 可开关；'none' = 无声 */
  audio: 'auto' | 'switch' | 'none'
  /** 参考图上限（r2v） */
  maxRefImages: number
  /** 收反向描述（万相 2.7、本机的 Wan / HunyuanVideo） */
  negative?: boolean
  /** 本机显卡生成（不计费、不出网；没有厂商任务 id，也就不能「接着取」） */
  local?: boolean
  /** 推荐显存（GB，本机模型才有） */
  vram?: number
  /** 每种玩法都必须写提示词（MiniMax H3：content 里必须有一项非空 text，图生视频也不例外） */
  needsPrompt?: boolean
  /** 给界面看的说明 */
  note: string
  /**
   * 某些分辨率只能配某些时长（海螺：1080P 只能 6 秒）。
   * 返回 null = 不限制。
   */
  durationsFor?: (resolution: string) => number[] | null
  /** 某些模式下分辨率表不同（海螺 02 图生多一个 512P） */
  resolutionsFor?: (mode: VideoGenMode) => string[] | null
}

const WAN_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4']
/** 万相 3.0：adaptive（默认，按输入素材和意图自动选）+ 6 档 */
const WAN3_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'adaptive']
const HAPPYHORSE_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '4:5', '5:4', '9:21', '21:9']
const SEEDANCE_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', 'adaptive']
/**
 * MiniMax H3：文生视频的 ratio 必填且不能是 adaptive；图生恒为 adaptive（由首帧决定，传别的会被忽略）；
 * 参考生默认 adaptive、也能指定。所以只列具体比例：文生 / 参考生按选的出，图生不发。
 */
const H3_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9']

/** 海螺的分辨率 × 时长：1080P 只能 6 秒，其余 6 / 10 秒 */
const hailuoDurations = (resolution: string): number[] => (/1080/i.test(resolution) ? [6] : [6, 10])

/**
 * 这个模型怎么生视频；没接（或文档里没有它的接口）返回 null。
 *
 * 依据：
 * - 千问：《万相2.7-文生视频 / 图生视频 / 参考生视频》《HappyHorse-文生视频 / 图生视频-基于首帧 / 参考生视频》；
 *   在线版《万相3.0-视频生成 API 参考》；
 * - 豆包：《视频生成教程》《Doubao Seedance 2.0 系列教程》；在线版《Seedance 2.5 教程》；
 * - MiniMax：《文生视频生成任务》《图生视频任务》《首尾帧生成视频》《主体参考视频生成任务》；
 *   在线版《创建视频生成任务》《查询任务》（V2，H3 / H3 Max）。
 */
export function videoModelSpec(providerId: string, modelId: string): VideoModelSpec | null {
  const id = modelId.trim().toLowerCase()
  if (!id) return null
  /**
   * 本机显卡（stable-diffusion.cpp）：规格表在 shared/localVideo.ts。
   * 图生视频的宽高比跟随首帧（主进程按首帧挑最近的一档），文生 / 参考生按选的比例出。
   */
  if (providerId === 'sd') {
    const profile = localVideoProfile(id)
    if (!profile) return null
    return {
      providerId: 'sd',
      family: 'sdcpp',
      modes: profile.modes,
      duration: { ...profile.duration },
      resolutions: profile.resolutions,
      defaultResolution: profile.defaultResolution,
      ratios: LOCAL_VIDEO_RATIOS,
      ratioWithImage: false,
      audio: 'none',
      maxRefImages: profile.maxRefImages,
      negative: true,
      local: true,
      vram: profile.vram,
      note: profile.note
    }
  }
  if (providerId === 'qwen') {
    /**
     * 万相 3.0（在线版《万相3.0-视频生成 API 参考》，2026-10-21 读）：一个模型统管文生 / 首帧 / 首尾帧 / 参考生，
     * 还是那个 video-synthesis 异步接口。2–30 秒、30fps；声音开关 `parameters.audio`（官方默认开、开不开同价 ——
     * 本软件和别家一样默认无声）；没有反向提示词；首帧 / 首尾帧和参考素材不能混用（这里四种玩法本来就是分开发的）。
     * wan3.0-video-prime 是高速版，能力和标准版一样。
     */
    if (/^wan3\.0-video/.test(id)) {
      return {
        providerId: 'qwen',
        family: 'dashscope-wan3',
        modes: ['t2v', 'i2v', 'flf2v', 'r2v'],
        duration: { min: 2, max: 30, default: 5 },
        resolutions: ['480P', '720P', '1080P'],
        defaultResolution: '1080P',
        ratios: WAN3_RATIOS,
        ratioWithImage: false,
        audio: 'switch',
        maxRefImages: 10,
        note:
          (/prime/.test(id) ? '万相 3.0 Prime（高速版，能力同标准版）：' : '万相 3.0：') +
          '文生 / 首帧 / 首尾帧 / 参考图（最多 10 张，提示词里用「图1、图2」指代）一个模型全包，2–30 秒，声音可开关（同价）；' +
          '首帧 / 首尾帧的宽高比跟随首帧。一般几分钟一条'
      }
    }
    if (/^wan2\.7-t2v/.test(id)) {
      return {
        providerId: 'qwen',
        family: 'dashscope-wan27',
        negative: true,
        modes: ['t2v'],
        duration: { min: 2, max: 15, default: 5 },
        resolutions: ['720P', '1080P'],
        defaultResolution: '1080P',
        ratios: WAN_RATIOS,
        ratioWithImage: false,
        audio: 'auto',
        maxRefImages: 0,
        note: '万相 2.7 文生视频：2–15 秒，自动配背景音乐 / 音效；多镜头直接在提示词里写分镜（第1个镜头[0-3秒]…）。一般要几分钟到十几分钟'
      }
    }
    if (/^wan2\.7-i2v/.test(id)) {
      return {
        providerId: 'qwen',
        family: 'dashscope-wan27',
        negative: true,
        modes: ['i2v', 'flf2v'],
        duration: { min: 2, max: 15, default: 5 },
        resolutions: ['720P', '1080P'],
        defaultResolution: '1080P',
        ratios: [],
        ratioWithImage: false,
        audio: 'auto',
        maxRefImages: 0,
        note: '万相 2.7 图生视频：首帧，或首帧 + 尾帧；宽高比跟随首帧图片，自动配背景音乐 / 音效'
      }
    }
    if (/^wan2\.7-r2v/.test(id)) {
      return {
        providerId: 'qwen',
        family: 'dashscope-wan27',
        negative: true,
        modes: ['r2v'],
        duration: { min: 2, max: 15, default: 5 },
        resolutions: ['720P', '1080P'],
        defaultResolution: '1080P',
        ratios: WAN_RATIOS,
        ratioWithImage: false,
        audio: 'auto',
        maxRefImages: 5,
        note: '万相 2.7 参考生视频：1–5 张参考图（人物 / 物件 / 场景），提示词里用「图1、图2」指代；一般要十分钟上下'
      }
    }
    if (/^happyhorse-[\d.]+-t2v/.test(id)) {
      return {
        providerId: 'qwen',
        family: 'dashscope-happyhorse',
        modes: ['t2v'],
        duration: { min: 3, max: 15, default: 5 },
        resolutions: ['720P', '1080P'],
        defaultResolution: '1080P',
        ratios: HAPPYHORSE_RATIOS,
        ratioWithImage: false,
        audio: 'none',
        maxRefImages: 0,
        note: 'HappyHorse 文生视频：3–15 秒，出片快（一般一两分钟）；官方默认带水印，本软件按不带水印发'
      }
    }
    if (/^happyhorse-[\d.]+-i2v/.test(id)) {
      return {
        providerId: 'qwen',
        family: 'dashscope-happyhorse',
        modes: ['i2v'],
        duration: { min: 3, max: 15, default: 5 },
        resolutions: ['720P', '1080P'],
        defaultResolution: '1080P',
        ratios: [],
        ratioWithImage: false,
        audio: 'none',
        maxRefImages: 0,
        note: 'HappyHorse 图生视频（首帧）：宽高比跟随首帧，24fps'
      }
    }
    if (/^happyhorse-[\d.]+-r2v/.test(id)) {
      return {
        providerId: 'qwen',
        family: 'dashscope-happyhorse',
        modes: ['r2v'],
        duration: { min: 3, max: 15, default: 5 },
        resolutions: ['720P', '1080P'],
        defaultResolution: '1080P',
        ratios: HAPPYHORSE_RATIOS,
        ratioWithImage: false,
        audio: 'none',
        maxRefImages: 9,
        note: 'HappyHorse 参考生视频：1–9 张参考图'
      }
    }
    return null
  }
  if (providerId === 'doubao') {
    /**
     * Seedance 2.5（在线版《Seedance 2.5 教程》，2026-10-21 读）：还是 contents/generations/tasks。
     * 4–30 秒；首帧 / 首尾帧只能 ratio=adaptive（比例跟随首帧，所以 ratioWithImage=false）；参考图 1–30 张；
     * 1080p 输出是 10bit H.265。开通要方舟账户余额 ≥200 元或买 2.5 资源包；同样不收含真人人脸的参考图。
     */
    if (/^doubao-seedance-2-5-/.test(id)) {
      return {
        providerId: 'doubao',
        family: 'seedance',
        modes: ['t2v', 'i2v', 'flf2v', 'r2v'],
        duration: { min: 4, max: 30, default: 5 },
        resolutions: ['480p', '720p', '1080p'],
        defaultResolution: '720p',
        ratios: SEEDANCE_RATIOS,
        ratioWithImage: false,
        audio: 'switch',
        maxRefImages: 30,
        note:
          'Seedance 2.5：文生 / 首帧 / 首尾帧 / 参考图（最多 30 张），4–30 秒，可开有声；首帧 / 首尾帧的比例跟随首帧。' +
          '1080p 是 10bit H.265，个别播放器放不了。开通要方舟账户余额 ≥200 元或买资源包；不收含真人人脸的参考图'
      }
    }
    // 2.0 家族只有标准 / -fast / -mini 三个（《Doubao Seedance 2.0 系列教程》）
    const isTwo = /^doubao-seedance-2-0-/.test(id)
    const isFast = /-(fast|mini)-/.test(id)
    if (isTwo) {
      return {
        providerId: 'doubao',
        family: 'seedance',
        modes: ['t2v', 'i2v', 'flf2v', 'r2v'],
        duration: { min: 4, max: 15, default: 5 },
        resolutions: isFast ? ['480p', '720p'] : ['480p', '720p', '1080p'],
        defaultResolution: '720p',
        ratios: SEEDANCE_RATIOS,
        ratioWithImage: true,
        audio: 'switch',
        maxRefImages: 9,
        note:
          'Seedance 2.0：文生 / 首帧 / 首尾帧 / 参考图（最多 9 张），4–15 秒，可开有声。' +
          '注意：2.0 系列不收含真人人脸的参考图（口播博主正脸会被审核拦下），人物请用 AI 生成的形象'
      }
    }
    if (/^doubao-seedance-1-5-pro/.test(id)) {
      return {
        providerId: 'doubao',
        family: 'seedance',
        modes: ['t2v', 'i2v', 'flf2v'],
        duration: { min: 4, max: 12, default: 5 },
        resolutions: ['480p', '720p', '1080p'],
        defaultResolution: '720p',
        ratios: SEEDANCE_RATIOS,
        ratioWithImage: true,
        audio: 'switch',
        maxRefImages: 0,
        note: 'Seedance 1.5 Pro：文生 / 首帧 / 首尾帧，4–12 秒，可开有声（有声价格是无声的两倍）'
      }
    }
    if (/^doubao-seedance-1-0-pro-fast/.test(id)) {
      return {
        providerId: 'doubao',
        family: 'seedance',
        modes: ['t2v', 'i2v'],
        duration: { min: 2, max: 12, default: 5 },
        resolutions: ['480p', '720p', '1080p'],
        defaultResolution: '720p',
        ratios: SEEDANCE_RATIOS.filter((item) => item !== 'adaptive'),
        ratioWithImage: true,
        audio: 'none',
        maxRefImages: 0,
        note: 'Seedance 1.0 Pro Fast：文生 / 首帧，2–12 秒，无声，便宜快'
      }
    }
    if (/^doubao-seedance-1-0-pro/.test(id)) {
      return {
        providerId: 'doubao',
        family: 'seedance',
        modes: ['t2v', 'i2v', 'flf2v'],
        duration: { min: 2, max: 12, default: 5 },
        resolutions: ['480p', '720p', '1080p'],
        defaultResolution: '720p',
        ratios: SEEDANCE_RATIOS.filter((item) => item !== 'adaptive'),
        ratioWithImage: true,
        audio: 'none',
        maxRefImages: 0,
        note: 'Seedance 1.0 Pro：文生 / 首帧 / 首尾帧，2–12 秒，无声'
      }
    }
    return null
  }
  if (providerId === 'minimax') {
    /**
     * MiniMax H3 / H3 Max（在线版 V2《创建视频生成任务》《查询任务》，2026-10-21 读）：新接口 /v2/video_generation，
     * content 数组（必须有一项非空 text + 带 role 的 image_url），和海螺的 /v1 不通用。
     * H3：768P / 2K、4–15 秒；H3 Max（极速版）：480P / 768P、5–15 秒。参考图最多 9 张；
     * 示例写的是 t2va / i2va / r2va（音画同出），没有关声音的参数。官方说明：要用 H3 请按量购买 API。
     */
    if (id === 'minimax-h3' || id === 'minimax-h3-max') {
      const max = id === 'minimax-h3-max'
      return {
        providerId: 'minimax',
        family: 'hailuo-v2',
        modes: ['t2v', 'i2v', 'flf2v', 'r2v'],
        duration: { min: max ? 5 : 4, max: 15, default: 5 },
        resolutions: max ? ['480P', '768P'] : ['768P', '2K'],
        defaultResolution: '768P',
        ratios: H3_RATIOS,
        ratioWithImage: false,
        audio: 'auto',
        maxRefImages: 9,
        needsPrompt: true,
        note:
          (max ? 'MiniMax H3 Max（极速版）：480P / 768P，5–15 秒；' : 'MiniMax H3：768P / 2K，4–15 秒；') +
          '文生 / 首帧 / 首尾帧 / 参考图（最多 9 张），出片带声音（没有关声音的开关）；每种玩法都要写提示词，图生的比例跟随首帧。' +
          '要在 MiniMax 开放平台按量购买'
      }
    }
    if (id === 'minimax-hailuo-2.3') {
      return {
        providerId: 'minimax',
        family: 'hailuo',
        modes: ['t2v', 'i2v'],
        duration: { min: 6, max: 10, values: [6, 10], default: 6 },
        resolutions: ['768P', '1080P'],
        defaultResolution: '768P',
        ratios: [],
        ratioWithImage: false,
        audio: 'none',
        maxRefImages: 0,
        note: '海螺 2.3：文生 / 图生，6 或 10 秒（1080P 只能 6 秒）；提示词里能写 [推进] [左摇] 这类运镜指令。无声',
        durationsFor: hailuoDurations
      }
    }
    if (id === 'minimax-hailuo-2.3-fast') {
      return {
        providerId: 'minimax',
        family: 'hailuo',
        modes: ['i2v'],
        duration: { min: 6, max: 10, values: [6, 10], default: 6 },
        resolutions: ['768P', '1080P'],
        defaultResolution: '768P',
        ratios: [],
        ratioWithImage: false,
        audio: 'none',
        maxRefImages: 0,
        note: '海螺 2.3 Fast：只能图生视频，更快更便宜；6 或 10 秒（1080P 只能 6 秒）',
        durationsFor: hailuoDurations
      }
    }
    if (id === 'minimax-hailuo-02') {
      return {
        providerId: 'minimax',
        family: 'hailuo',
        modes: ['t2v', 'i2v', 'flf2v'],
        duration: { min: 6, max: 10, values: [6, 10], default: 6 },
        resolutions: ['768P', '1080P'],
        defaultResolution: '768P',
        ratios: [],
        ratioWithImage: false,
        audio: 'none',
        maxRefImages: 0,
        note: '海螺 02：文生 / 图生 / 首尾帧（只有它能做首尾帧），6 或 10 秒（1080P 只能 6 秒；图生另有 512P）',
        durationsFor: hailuoDurations,
        resolutionsFor: (mode) => (mode === 'i2v' ? ['512P', '768P', '1080P'] : null)
      }
    }
    if (id === 's2v-01') {
      return {
        providerId: 'minimax',
        family: 'hailuo',
        modes: ['r2v'],
        duration: { min: 6, max: 6, values: [6], default: 6 },
        resolutions: ['720P'],
        defaultResolution: '720P',
        ratios: [],
        ratioWithImage: false,
        audio: 'none',
        maxRefImages: 1,
        note: 'S2V-01 主体参考：一张人物正脸照当主体，生成这个人出演的视频（只收单人单图）'
      }
    }
    return null
  }
  return null
}

/** 本机生视频的引擎（stable-diffusion.cpp） */
export const LOCAL_VIDEO_PROVIDERS: readonly ApiProviderId[] = ['sd']

/** 生视频接了的云厂商（顺序 = 下拉框顺序） */
export const CLOUD_VIDEO_PROVIDERS: readonly ApiProviderId[] = ['qwen', 'doubao', 'minimax']

/** 这个模型这个模式下能选的分辨率 */
export function videoResolutionsFor(spec: VideoModelSpec, mode: VideoGenMode): string[] {
  return spec.resolutionsFor?.(mode) ?? spec.resolutions
}

/** 这个模型这个分辨率下能选的时长（整数秒，升序） */
export function videoDurationsFor(spec: VideoModelSpec, resolution: string): number[] {
  const limited = spec.durationsFor?.(resolution)
  if (limited) return limited
  if (spec.duration.values?.length) return spec.duration.values
  const out: number[] = []
  for (let sec = spec.duration.min; sec <= spec.duration.max; sec += 1) out.push(sec)
  return out
}

/** 把想要的时长夹到这个模型能收的值上（取最近的合法值） */
export function clampVideoDuration(spec: VideoModelSpec, resolution: string, wanted: number | undefined): number {
  const options = videoDurationsFor(spec, resolution)
  const target = Number.isFinite(wanted) && (wanted as number) > 0 ? (wanted as number) : spec.duration.default
  let best = options[0] ?? spec.duration.default
  for (const value of options) {
    if (Math.abs(value - target) < Math.abs(best - target)) best = value
  }
  return best
}
