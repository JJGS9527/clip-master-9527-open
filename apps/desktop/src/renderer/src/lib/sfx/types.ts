/**
 * 自研音效引擎的公共类型。
 *
 * 三层结构：
 * - 模型（SfxModel）：一种「怎么发声」的物理 / 合成方法（电弧、铃铛、发动机、雨……），带参数表；
 * - 层（SfxLayer）：选一个模型、给一组参数、放在某个时间点；
 * - 预设（SfxPreset）：一条音效 = 几层叠在一起 + 一组后期（空间、声像、音高、限幅）。
 * 音效面板里的每张卡片是一个预设；生成器页调的就是这些参数。
 */
import type { Stereo } from './dsp'
import type { Rng } from './rng'

export type ParamValue = number | string | boolean
export type Params = Record<string, ParamValue>

type ParamBase = {
  key: string
  label: string
  hint?: string
  /** 只在这些 mode 下有意义（界面据此隐藏无关滑杆）；不写 = 总有意义 */
  only?: readonly string[]
}

export type NumberParam = ParamBase & {
  kind?: 'number'
  min: number
  max: number
  step?: number
  default: number
  unit?: string
  /** 随机变体时的抖动幅度（占量程的比例），0 / 不写 = 不抖 */
  jitter?: number
  /** 按对数刻度拖（频率、时间） */
  log?: boolean
}

export type ChoiceParam = ParamBase & {
  kind: 'choice'
  choices: ReadonlyArray<{ value: string; label: string }>
  default: string
}

export type BoolParam = ParamBase & { kind: 'bool'; default: boolean }

/** 自由文本（音符序列这类） */
export type TextParam = ParamBase & { kind: 'text'; default: string }

export type ParamDef = NumberParam | ChoiceParam | BoolParam | TextParam

export type ModelCtx = {
  /** 这一层专属的随机源（由 seed 派生，确定性） */
  rng: Rng
}

/** 解析后的参数：缺省值已补齐，数值已夹在量程内 */
export type Resolved = {
  n: (key: string) => number
  s: (key: string) => string
  b: (key: string) => boolean
}

export type SfxModel = {
  id: string
  label: string
  /** 一句话：它能做出什么声音 */
  note: string
  params: ParamDef[]
  /** 渲干声（立体声，48k）。长度由模型自己决定（铃铛要留余音） */
  render: (p: Resolved, ctx: ModelCtx) => Stereo
}

export type SfxLayer = {
  model: string
  params?: Params
  /** 分贝 */
  gain?: number
  /** 起点（秒） */
  at?: number
  /** 声像 -1..1（只挪位置，不压宽度） */
  pan?: number
  /** 这一层的随机盐（同一模型叠两层时让它们不同） */
  salt?: number
}

/** 后期（每条音效都有，生成器页的「通用」一栏） */
export type SfxPost = {
  /** 电平微调（dB，响度归一之后再加） */
  level?: number
  /** 音高（半音，变速式：音高和时长一起变） */
  pitch?: number
  reverse?: boolean
  lowcut?: number
  highcut?: number
  drive?: number
  /** 立体声宽度 0..2 */
  width?: number
  /** 起始声像 / 终止声像（不同就是一次横移） */
  pan?: number
  panTo?: number
  /** 混响湿声量 0..1 */
  space?: number
  /** 房间大小 0..1 */
  room?: number
  /** 混响时长（秒） */
  decay?: number
  /** 驶过（多普勒）强度 0..1，0 = 关 */
  passby?: number
  /** 驶过速度（米/秒） */
  passSpeed?: number
  /** 最近距离（米） */
  passDist?: number
  /** 最近点出现在整段的什么位置 0..1 */
  passAt?: number
  /** 关掉响度归一（极少数要保留原始动态的） */
  raw?: boolean
}

export type SfxCategoryId =
  | 'electric'
  | 'vehicle'
  | 'magic'
  | 'bell'
  | 'impact'
  | 'transition'
  | 'ui'
  | 'pack'
  | 'nature'
  | 'animal'
  | 'mech'
  | 'scifi'
  | 'cartoon'
  | 'foley'
  | 'mood'
  | 'weapon'
  | 'crowd'
  | 'game'

export type SfxPreset = {
  id: string
  name: string
  category: SfxCategoryId
  layers: SfxLayer[]
  post?: SfxPost
  /** 搜索用的别名（中文 / 英文都行） */
  tags?: readonly string[]
  /** 默认 seed（不写 = 由 id 算） */
  seed?: number
}
