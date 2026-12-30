/**
 * 效果 API：给 AI 剪辑用的机器可读描述。
 * 除了 id / 名称 / 分类，还给出**每个参数的类型与范围**、**时间语义（哪几个参数控制什么时机）**、
 * **需要几层素材**、**能不能打关键帧 / 跟音频卡点** —— 这样 AI 才知道"什么时候、怎么加、动画多长"。
 */
import {
  allEffectAssets,
  effectAssetById,
  effectControls,
  effectMatchesCategory,
  effectSupportsKeyframe,
  type EffectAssetDef,
  type EffectCategory
} from './effects'
import { isMaterialSlot, type MotionParamDef } from './motionParams'
import { usesBeatTrack } from './effectBeats'
import { previewLog } from './previewLog'

/** 时间类参数在效果里扮演的角色（按参数名识别，不用逐个效果手写） */
const TIMING_ROLES: Record<string, 'entry' | 'hold' | 'exit' | 'perSegment' | 'delay' | 'speed'> = {
  inSec: 'entry',
  enterSec: 'entry',
  introSec: 'entry',
  pullSec: 'entry',
  riseSec: 'entry',
  walkSec: 'entry',
  inRatio: 'entry',
  delay: 'delay',
  delaySec: 'delay',
  holdSec: 'hold',
  showSec: 'hold',
  staySec: 'hold',
  displaySec: 'hold',
  holdList: 'perSegment',
  outSec: 'exit',
  dropSec: 'exit',
  leaveSec: 'exit',
  exitSec: 'exit',
  slideSec: 'exit',
  moveSec: 'exit',
  speed: 'speed'
}

const BEAT_MODE_KEY = 'timingMode'
const BEAT_TRACK_KEY = 'audioTrackId'

export type EffectParamApi = {
  key: string
  label: string
  type: string
  group: string
  /** 时间角色（只有时间类参数才有） */
  role?: 'entry' | 'hold' | 'exit' | 'perSegment' | 'delay' | 'speed'
  default?: number | string | boolean
  min?: number
  max?: number
  step?: number
  unit?: string
  options?: string[]
  when?: MotionParamDef['when']
  whenAny?: MotionParamDef['whenAny']
  /** 素材位：留空时收轨道上重叠的图片 / 视频（见 layers.materials） */
  source?: string
}

export type EffectTimingApi = {
  /** static = 无时间参数；phases = 入场/展示/出场；segments = 一段一段（多段可调） */
  mode: 'static' | 'phases' | 'segments'
  entry?: string[]
  hold?: string[]
  exit?: string[]
  /** 逐段时长列表参数（如每张展示时长） */
  perSegment?: string
  delay?: string[]
  /** 支持跟随音频卡点时给出的两个参数名 */
  beatSync?: { modeKey: string; trackKey: string }
  /** 需要几层重叠素材 */
  layers: {
    multi: boolean
    /** 至少需要几条重叠的视频轨（多轨效果一般 ≥2：主画面 + 若干素材） */
    min: number
    /** 多轨效果里"主画面/底部素材"用哪个参数选 */
    mainPictureKey?: string
    /** 抽卡类：卡数 = 重叠层数 − 1 */
    cardsFromLayers?: boolean
    /**
     * 素材位个数：画面来自和效果条时间重叠、口播画面上方轨道上的图片 / 视频片段
     * （按轨道从下到上、同一条轨按先后依次填），收进去的片段不再单独铺满画面
     */
    materials?: number
  }
  /** 能不能给数值参数打关键帧 */
  keyframable: boolean
}

export type EffectApiBrief = {
  id: string
  name: string
  category: EffectCategory
  /** 默认时长（帧） */
  durationFrames: number
  timing: EffectTimingApi
}

const BASE_SELECT_KEYS = new Set(['baseMode', 'bottomMode'])

function paramApi(spec: MotionParamDef): EffectParamApi {
  const out: EffectParamApi = {
    key: spec.key,
    label: spec.label,
    type: String(spec.type ?? 'range'),
    group: String(spec.group ?? ''),
    role: TIMING_ROLES[spec.key]
  }
  if (typeof spec.default === 'number' || typeof spec.default === 'string' || typeof spec.default === 'boolean') {
    out.default = spec.default
  }
  if (typeof spec.min === 'number') out.min = spec.min
  if (typeof spec.max === 'number') out.max = spec.max
  if (typeof spec.step === 'number') out.step = spec.step
  if (typeof spec.unit === 'string') out.unit = spec.unit
  if (Array.isArray(spec.options)) out.options = spec.options.map((option) => option.value)
  if (spec.when?.length) out.when = spec.when
  if (spec.whenAny?.length) out.whenAny = spec.whenAny
  if (isMaterialSlot(spec)) out.source = '轨道素材（留空 = 收重叠的图片 / 视频片段；也可填图片路径）'
  return out
}

export function effectTimingApi(def: EffectAssetDef): EffectTimingApi {
  const specs = effectControls(def)
  const keys = specs.map((spec) => spec.key)
  const entry = keys.filter((key) => TIMING_ROLES[key] === 'entry')
  const hold = keys.filter((key) => TIMING_ROLES[key] === 'hold')
  const exit = keys.filter((key) => TIMING_ROLES[key] === 'exit')
  const perSegment = keys.find((key) => TIMING_ROLES[key] === 'perSegment')
  const delay = keys.filter((key) => TIMING_ROLES[key] === 'delay')
  const beatSync =
    keys.includes(BEAT_MODE_KEY) || usesBeatTrack(def.id)
      ? { modeKey: BEAT_MODE_KEY, trackKey: BEAT_TRACK_KEY }
      : undefined
  const multi = def.id.startsWith('fx-split-')
  const materials = multi ? 0 : specs.filter(isMaterialSlot).length
  return {
    mode: entry.length || hold.length || exit.length ? (perSegment ? 'segments' : 'phases') : 'static',
    entry: entry.length ? entry : undefined,
    hold: hold.length ? hold : undefined,
    exit: exit.length ? exit : undefined,
    perSegment,
    delay: delay.length ? delay : undefined,
    beatSync,
    layers: {
      multi,
      min: multi ? 2 : 1,
      mainPictureKey: keys.find((key) => BASE_SELECT_KEYS.has(key)),
      cardsFromLayers: multi && (keys.includes('cardW') || keys.includes('peek')),
      materials: materials || undefined
    },
    keyframable: effectSupportsKeyframe(def)
  }
}

export function effectApiBrief(def: EffectAssetDef): EffectApiBrief {
  return {
    id: def.id,
    name: def.name,
    category: def.category,
    durationFrames: def.durationFrames,
    timing: effectTimingApi(def)
  }
}

/** 单个效果的完整描述（含每个参数的范围 / 选项 / 时间角色） */
export function describeEffectApi(effectId: string): (EffectApiBrief & { params: EffectParamApi[] }) | null {
  const def = effectAssetById(effectId)
  if (!def) {
    // AI 工具会用这个接口查效果参数；查不到说明模型给了个不存在的 id，
    // 后续「设置参数」也一定会失败，必须留痕。
    previewLog.warn('effectApi', `查询了不存在的效果 id：${effectId}`, { effectId })
    return null
  }
  return { ...effectApiBrief(def), params: effectControls(def).map(paramApi) }
}

/** 列表：可按分类 / 关键词过滤（支持聚合分类 base=基础效果），withParams 时带上参数表 */
export function listEffectApi(options: {
  category?: string
  query?: string
  withParams?: boolean
  limit?: number
}): Array<EffectApiBrief | (EffectApiBrief & { params: EffectParamApi[] })> {
  const query = (options.query ?? '').trim().toLowerCase()
  const limit = Math.max(1, Math.min(200, options.limit ?? 60))
  const filter = (options.category ?? 'all') as EffectCategory | 'all'
  // 内置 + 对话里定义的自定义效果（自定义分屏也要能被 AI 查到、描述到）
  const items = allEffectAssets().filter((def) => {
    if (!effectMatchesCategory(def, filter)) return false
    if (query && !def.name.toLowerCase().includes(query) && !def.id.includes(query)) return false
    return true
  }).slice(0, limit)
  return items.map((def) => (options.withParams ? describeEffectApi(def.id) ?? effectApiBrief(def) : effectApiBrief(def)))
}
