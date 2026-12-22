import type { ApiProviderId } from '../../../shared/apiSettings'
import { parseChoiceKey } from '../../../shared/capabilities'
import {
  VIDEO_MODE_LABELS,
  clampVideoDuration,
  nearestRatio,
  videoDurationsFor,
  videoModelSpec,
  videoResolutionsFor,
  type VideoGenMode,
  type VideoModelSpec
} from '../../../shared/cloudMedia'
import type { VideoGenRequest } from '../../../shared/videoGen'

/**
 * AI 画布「视频节点」的参数 → 一次生视频请求。
 *
 * 卡片（显示哪些选项、按钮为什么灰）和 store（真正发请求）都从这一个函数取结果：
 * 两边各算一遍的话，迟早出现「卡片上说能生成，点了却报缺首帧」这种对不上。
 * 纯函数，不碰任何 store。
 */

/** 视频节点自己的参数（提示词照图像节点的习惯放在 node.text） */
export type CanvasVideoParams = {
  /** `providerId/modelId`；空 = 画布记住的上一个生视频模型 */
  cloudKey?: string
  /** 'auto' = 按接线推断：接了参考图 → 参考图生视频；首尾帧都接了 → 首尾帧；只接首帧 → 图生视频；都没接 → 文生视频 */
  mode?: VideoGenMode | 'auto'
  negative?: string
  durationSec?: number
  resolution?: string
  /** 空 = 按工程画幅挑最近的一档 */
  aspectRatio?: string
  withAudio?: boolean
  /** 0 / 空 = 随机 */
  seed?: number
}

/** 接到视频节点上的图（已经从上游节点取成文件路径） */
export type VideoNodeInputs = { first?: string; last?: string; refs: string[] }

export type VideoPlan = {
  spec: VideoModelSpec | null
  cloudKey: string
  /** 真正会用的玩法 */
  mode: VideoGenMode
  /** 玩法是按接线推断出来的（卡片上写明「自动」） */
  inferred: boolean
  resolutions: string[]
  resolution: string
  durations: number[]
  duration: number
  /** 这个模型 + 玩法能不能选比例（图生视频大多跟随首帧） */
  ratioUsable: boolean
  ratio: string
  /** 空串 = 可以生成；否则是按钮灰掉的原因（卡片上原样显示） */
  problem: string
  request: Omit<VideoGenRequest, 'requestId'> | null
}

export function inferVideoMode(inputs: VideoNodeInputs): VideoGenMode {
  if (inputs.refs.length) return 'r2v'
  if (inputs.first && inputs.last) return 'flf2v'
  if (inputs.first) return 'i2v'
  return 't2v'
}

export function planVideo(args: {
  params: CanvasVideoParams | undefined
  prompt: string
  inputs: VideoNodeInputs
  /** 节点没选模型时用哪个（画布记住的上一个） */
  fallbackKey: string
  /** 工程画幅：没选比例时按它挑最近的一档 */
  projectWidth: number
  projectHeight: number
}): VideoPlan {
  const params = args.params ?? {}
  const cloudKey = (params.cloudKey ?? '').trim() || args.fallbackKey.trim()
  const choice = parseChoiceKey(cloudKey)
  const spec = cloudKey ? videoModelSpec(choice.providerId, choice.modelId) : null
  const inferred = !params.mode || params.mode === 'auto'
  const wanted: VideoGenMode = inferred ? inferVideoMode(args.inputs) : (params.mode as VideoGenMode)
  const empty: VideoPlan = {
    spec,
    cloudKey,
    mode: wanted,
    inferred,
    resolutions: [],
    resolution: '',
    durations: [],
    duration: params.durationSec ?? 5,
    ratioUsable: false,
    ratio: '',
    problem: '',
    request: null
  }
  if (!spec) {
    return { ...empty, problem: cloudKey ? `「${choice.modelId || cloudKey}」不是能生视频的模型` : '先在下面选一个生视频模型' }
  }
  const resolutions = videoResolutionsFor(spec, wanted)
  const resolution = params.resolution && resolutions.includes(params.resolution) ? params.resolution : spec.defaultResolution
  const durations = videoDurationsFor(spec, resolution)
  const duration = clampVideoDuration(spec, resolution, params.durationSec)
  const ratioUsable = spec.ratios.length > 0 && (wanted === 't2v' || wanted === 'r2v' || Boolean(spec.ratioWithImage))
  const ratio =
    params.aspectRatio && spec.ratios.includes(params.aspectRatio)
      ? params.aspectRatio
      : nearestRatio(args.projectWidth, args.projectHeight, spec.ratios.filter((item) => item !== 'adaptive'))
  const plan: VideoPlan = { ...empty, resolutions, resolution, durations, duration, ratioUsable, ratio }
  const prompt = args.prompt.trim()
  const fail = (problem: string): VideoPlan => ({ ...plan, problem })
  if (!spec.modes.includes(wanted)) {
    const can = spec.modes.map((item) => VIDEO_MODE_LABELS[item]).join('、')
    return fail(
      inferred
        ? `按接线是「${VIDEO_MODE_LABELS[wanted]}」，这个模型不支持（它能做：${can}）：换个模型，或在「玩法」里手动选`
        : `这个模型不支持「${VIDEO_MODE_LABELS[wanted]}」（它能做：${can}）`
    )
  }
  if (!prompt && (wanted === 't2v' || wanted === 'r2v')) return fail('写一段画面描述（主体 + 动作 + 镜头 + 场景）')
  if (!prompt && spec.needsPrompt) return fail('这个模型图生视频也要写画面描述（画面怎么动）')
  if ((wanted === 'i2v' || wanted === 'flf2v') && !args.inputs.first) return fail('把一张图接到左边的「首帧」口')
  if (wanted === 'flf2v' && !args.inputs.last) return fail('把一张图接到左边的「尾帧」口')
  if (wanted === 'r2v' && !args.inputs.refs.length) return fail('至少接一张参考图（左边的「参考」口）')
  const request: Omit<VideoGenRequest, 'requestId'> = {
    providerId: choice.providerId as ApiProviderId,
    modelId: choice.modelId,
    mode: wanted,
    prompt,
    negative: spec.negative && params.negative?.trim() ? params.negative.trim() : undefined,
    firstFrame: wanted === 'i2v' || wanted === 'flf2v' ? args.inputs.first : undefined,
    lastFrame: wanted === 'flf2v' ? args.inputs.last : undefined,
    referenceImages: wanted === 'r2v' ? args.inputs.refs.slice(0, Math.max(1, spec.maxRefImages)) : undefined,
    durationSec: duration,
    resolution,
    aspectRatio: ratioUsable ? ratio : undefined,
    withAudio: spec.audio === 'switch' ? params.withAudio === true : undefined,
    seed: params.seed && params.seed > 0 ? params.seed : undefined
  }
  return { ...plan, request }
}
