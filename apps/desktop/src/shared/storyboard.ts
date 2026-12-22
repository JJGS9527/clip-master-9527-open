import type { ApiProviderId } from './apiSettings'
import { getStylePreset, type StylePreset } from './storyboardStyles'

/**
 * 故事板的数据契约与提示词拼装。
 *
 * 放在 shared 而不是渲染层：拆解（主进程调 LLM）和出图（渲染层拼提示词）
 * 用的是**同一套**字段与同一个拼装器。两边各写一份的话，LLM 产出的分镜
 * 和界面实际拼出来的提示词会慢慢对不上，而这种偏差极难察觉。
 *
 * 字段取自 PenShot 的 fragment schema（景别 / 时长 / per-shot 负向 /
 * scene_context / 溯源），按本项目的场景裁剪。
 */

/** 景别。顺序是从远到近，界面下拉照这个顺序排 */
export const SHOT_SIZES = [
  'establishing',
  'wide',
  'full',
  'medium',
  'closeup',
  'extreme-closeup',
  'insert'
] as const
export type ShotSize = (typeof SHOT_SIZES)[number]

/** 景别 → 中文标签 + 英文提示词写法（提示词要用英文，模型认得更准） */
export const SHOT_SIZE_INFO: Record<ShotSize, { label: string; prompt: string }> = {
  establishing: { label: '大全景', prompt: 'establishing shot' },
  wide: { label: '全景', prompt: 'wide shot' },
  full: { label: '全身', prompt: 'full shot' },
  medium: { label: '中景', prompt: 'medium shot' },
  closeup: { label: '特写', prompt: 'close-up shot' },
  'extreme-closeup': { label: '大特写', prompt: 'extreme close-up' },
  insert: { label: '插入镜头', prompt: 'insert shot, detail of object' }
}

export const CAMERA_MOVES = [
  'static',
  'pan',
  'tilt',
  'push-in',
  'pull-out',
  'handheld',
  'aerial'
] as const
export type CameraMove = (typeof CAMERA_MOVES)[number]

export const CAMERA_MOVE_INFO: Record<CameraMove, { label: string; prompt: string }> = {
  static: { label: '固定', prompt: 'static camera' },
  pan: { label: '横摇', prompt: 'panning camera' },
  tilt: { label: '纵摇', prompt: 'tilting camera' },
  'push-in': { label: '推进', prompt: 'slow push in, dolly in' },
  'pull-out': { label: '拉出', prompt: 'slow pull out, dolly out' },
  handheld: { label: '手持', prompt: 'handheld camera, slight shake' },
  aerial: { label: '航拍', prompt: 'aerial view, drone shot' }
}

/**
 * 角色资产。
 *
 * `appearance` 是**外观锚点** —— 会被注入每一个该角色出场的分镜提示词。
 * 这是当前引擎下最实用的角色一致性手段之一（另两个是定妆图走 IP-Adapter、
 * 以及下面的反漂移负向词）。
 */
export type StoryCharacter = {
  id: string
  name: string
  /** 服装 / 发型 / 体型的固定描述，例如 "short black hair, gray wool sweater, round glasses" */
  appearance: string
  /** 定妆图 / 三视图路径，走 IP-Adapter */
  sheetPath?: string
  /** 生成这张定妆图用过的提示词，留着好重出 */
  sheetPrompt?: string
  /**
   * 关键道具/配色，用来生成反漂移负向词。
   *
   * 例如 ['gray wool blanket', 'black phone'] 会变成
   * `wrong gray wool blanket color, wrong black phone color`。
   * 这一手是从 PenShot 的输出里学来的，而且**完全不依赖引擎能力** ——
   * 纯提示词层面，sd.cpp 今天就能吃。
   */
  keyProps: string[]
  /**
   * 定妆图的 seed 偏移。
   *
   * 有这个字段才能同时满足两件事：改了 appearance 重出能得到**可复现**的同一张图，
   * 以及「换一张」时把偏移 +1 换个构图。不存下来的话每次重出都是随机的，
   * 而定妆图是全片角色一致性的锚 —— 它自己先漂了，后面全白搭。
   */
  seedOffset?: number
  status?: 'idle' | 'running' | 'error'
  error?: string
  requestId?: string
}

/** 场景资产：环境锚点 + 定调图 */
export type StoryScene = {
  id: string
  name: string
  /** 环境描述，例如 "dim city apartment living room, heavy rain outside window" */
  setting: string
  /** 场景定调图，走 initImage + 低 strength 锁色调 */
  platePath?: string
  platePrompt?: string
  keyProps: string[]
  /** 同 StoryCharacter.seedOffset */
  seedOffset?: number
  status?: 'idle' | 'running' | 'error'
  error?: string
  requestId?: string
}

export type StoryShot = {
  id: string
  // ── 镜头语言（结构化，不再是一团自由文本） ──
  size: ShotSize
  move: CameraMove
  /** 画面主体动作，这是 LLM / 人真正要写的内容 */
  action: string
  /** 引用哪些角色、哪个场景 → 决定注入哪些锚点、挂哪张参考图 */
  characterIds: string[]
  sceneId?: string
  /** 时间/光线，例如 "late night 11 PM" / "golden hour" */
  timeOfDay?: string
  // ── 声音（给 TTS 与字幕，也决定排时间线的长度） ──
  dialogue?: string
  speakerId?: string
  /** 这一镜多长（秒）。之前排时间线是死板的每镜 5 秒 */
  durationSec: number
  // ── 出图 ──
  /**
   * 用户手改过的最终提示词。
   *
   * 留空 = 由上面各字段自动拼（改任何字段都会跟着变）；
   * 一旦填了就以它为准，自动拼装不再覆盖 —— 否则用户精修过的提示词
   * 会在下次改景别时被悄悄冲掉。
   */
  promptOverride?: string
  /** 这一镜专属负向词（在全局负向之外追加） */
  negativeExtra?: string
  /** 覆盖全局的出图参数，留空继承。让某一镜能单独竖构图 */
  override?: { width?: number; height?: number; steps?: number; cfgScale?: number }
  seedOffset: number
  imagePath?: string
  /** 抽卡候选（第三期用），pickedIndex 指向当前选中的那张 */
  candidates?: string[]
  pickedIndex?: number
  status: 'idle' | 'running' | 'error'
  error?: string
  requestId?: string
  progress?: number
  progressLabel?: string
  previewUrl?: string
  /** 溯源：这一镜来自原文的哪一段（PenShot 的做法，出问题能对回原文） */
  sourceQuote?: string
}

/** 给 LLM 拆解用的请求 */
export type StoryBreakdownRequest = {
  /** 原文：文章 / 故事 / 小说片段 */
  text: string
  /** 目标分镜数。0 = 由模型按内容自己决定 */
  targetShots?: number
  /** 每镜默认时长（秒），模型会在此基础上按内容微调 */
  defaultDurationSec?: number
  /** 画面取向提示，例如「电影感写实」「日系动画」 */
  styleHint?: string
  /**
   * 外观锚点的书写口径，来自画风预设。
   *
   * 要单独传是因为它**覆盖的是一条硬规则**而不是补充口味：默认规则让模型写
   * 「发型 + 布料 + 配色 + 配饰」，这在简笔画里全是废字 —— 几笔画不出布料质感。
   * 不换口径的话，简笔画的外观锚点会被塞满出不来的细节，反而挤掉那一两个
   * 真正能画出来的识别特征。
   */
  appearanceRule?: string
  /** 已有的角色/场景：让模型沿用现成的名字，而不是给同一个人再建一条 */
  knownCharacters?: string[]
  knownScenes?: string[]
  providerId?: ApiProviderId
  modelId?: string
}

/** 拆解进度。分块跑的时候要让人看到进展，否则长文会像卡死 */
export type StoryBreakdownProgress = {
  stage: 'entities' | 'shots'
  /** 当前第几块 / 共几块（从 1 开始） */
  chunk: number
  chunks: number
  /** 到目前为止已经攒出多少条 */
  found: number
  label: string
}

export type StoryBreakdownResult = {
  ok: boolean
  message: string
  characters?: StoryCharacter[]
  scenes?: StoryScene[]
  shots?: StoryShot[]
  /** 失败时指出卡在哪一步，以及模型原样输出的开头，便于排查 */
  failedAt?: 'entities' | 'shots' | 'parse'
  rawHead?: string
}

// ──────────────────────────────────────────────────────────────
// 提示词拼装
// ──────────────────────────────────────────────────────────────

function clean(value: string | undefined): string {
  return (value ?? '').trim().replace(/[,，;；]+$/, '')
}

/**
 * 反漂移负向词。
 *
 * 把这一镜出现过的关键道具，以「颜色画错」的形式写进负向。
 * 来源是 PenShot 的实际输出（`wrong blanket color` / `wrong phone color`）——
 * 它不需要引擎支持任何特殊能力，是当前技术栈下成本最低的细节保真手段。
 *
 * 去重后最多取 6 项：负向词堆太多会稀释每一项的权重。
 */
export function antiDriftNegatives(props: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of props) {
    const prop = clean(raw).toLowerCase()
    if (!prop || seen.has(prop)) continue
    seen.add(prop)
    out.push(`wrong ${prop} color`)
    if (out.length >= 6) break
  }
  return out
}

/**
 * 拼出一镜的正向提示词。
 *
 * 语序照 PenShot 实际输出的顺序：
 * 景别 → 时间 → 场景 → 角色(含外观锚点) → 动作 → 道具 → 机位 → 全局风格。
 * 景别放最前是有讲究的 —— 让模型先定构图，再往里填内容。
 *
 * 画风预设会动两处语序/取舍（见 storyboardStyles.ts 的说明）：
 * - `styleFirst`：强风格化的画风把风格词提到**最前面**。排在一长串场景描述后面
 *   会被压掉 —— 模型先画出写实场景，再勉强抽象一下，结果两头不像。
 * - `lighting: false`：单色线稿不认「时间 / 光线」，timeOfDay 不进提示词。
 *   "late night, dim rim light" 会把模型推回写实渲染，和「白底粗线条」直接冲突。
 *   拼出来的提示词在界面上是可见的，所以这不是暗改。
 */
export function buildShotPrompt(
  shot: StoryShot,
  context: {
    characters: StoryCharacter[]
    scenes: StoryScene[]
    /** 全局风格提示词（所有分镜共用） */
    stylePrompt: string
    /** 画风预设。留空按默认（写实）处理，语序与原来一致 */
    preset?: StylePreset
  }
): string {
  const preset = context.preset ?? getStylePreset(undefined)
  const style = clean(context.stylePrompt)
  // 用户手改过就以他的为准，只补全局风格（位置同样听预设的）
  if (clean(shot.promptOverride)) {
    const own = clean(shot.promptOverride)
    return (preset.styleFirst ? [style, own] : [own, style]).filter(Boolean).join(', ')
  }
  const scene = context.scenes.find((item) => item.id === shot.sceneId)
  const cast = shot.characterIds
    .map((id) => context.characters.find((item) => item.id === id))
    .filter((item): item is StoryCharacter => Boolean(item))

  const parts: string[] = []
  if (preset.styleFirst && style) parts.push(style)
  parts.push(SHOT_SIZE_INFO[shot.size].prompt)
  if (preset.lighting && clean(shot.timeOfDay)) parts.push(clean(shot.timeOfDay))
  if (scene && clean(scene.setting)) parts.push(clean(scene.setting))
  // 角色写成「名字 + 外观锚点」：只有名字模型不认识，只有外观则多角色时分不清谁是谁
  for (const person of cast) {
    const appearance = clean(person.appearance)
    const name = clean(person.name)
    parts.push(appearance ? (name ? `${name} (${appearance})` : appearance) : name)
  }
  if (clean(shot.action)) parts.push(clean(shot.action))
  // 道具单列一次：场景与角色的道具合起来去重，让模型别漏掉关键物件
  const props = [...(scene?.keyProps ?? []), ...cast.flatMap((item) => item.keyProps)]
    .map(clean)
    .filter(Boolean)
  const uniqueProps = [...new Set(props)]
  if (uniqueProps.length) parts.push(uniqueProps.slice(0, 6).join(', '))
  parts.push(CAMERA_MOVE_INFO[shot.move].prompt)
  if (!preset.styleFirst && style) parts.push(style)
  return parts.filter(Boolean).join(', ')
}

/**
 * 拼出一镜的负向提示词：全局负向 + 本镜额外 + 反漂移项。
 *
 * 单色画风（`colorAnchors: false`）**不加反漂移项**：`wrong blanket color`
 * 在黑白线稿里没有任何意义，而负向词有权重预算 —— 六条废词会把
 * 真正管用的 `shading` / `gradients` 稀释掉。
 */
export function buildShotNegative(
  shot: StoryShot,
  context: {
    characters: StoryCharacter[]
    scenes: StoryScene[]
    /** 全局负向词 */
    negative: string
    /** 画风预设。留空按默认（写实，带反漂移）处理 */
    preset?: StylePreset
  }
): string {
  const preset = context.preset ?? getStylePreset(undefined)
  const scene = context.scenes.find((item) => item.id === shot.sceneId)
  const cast = shot.characterIds
    .map((id) => context.characters.find((item) => item.id === id))
    .filter((item): item is StoryCharacter => Boolean(item))
  const props = [...(scene?.keyProps ?? []), ...cast.flatMap((item) => item.keyProps)]
  const parts = [
    clean(context.negative),
    clean(shot.negativeExtra),
    ...(preset.colorAnchors ? antiDriftNegatives(props) : [])
  ]
  // 去重：全局负向里可能已经写过同样的词
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of parts.filter(Boolean)) {
    for (const item of part.split(',').map((piece) => piece.trim()).filter(Boolean)) {
      const key = item.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      out.push(item)
    }
  }
  return out.join(', ')
}

/**
 * 这一镜该挂哪张参考图。
 *
 * 优先级：角色定妆图 > 场景定调图 > 全局风格参考图。
 * 理由是「角色画错」比「色调偏了」严重得多 —— 观众一眼能看出换了个人，
 * 但不太会注意到两镜的色温差一点。
 *
 * 只返回一张：IP-Adapter 一次只吃一张参考图。
 */
export function pickReferenceImage(
  shot: StoryShot,
  context: { characters: StoryCharacter[]; scenes: StoryScene[]; fallback?: string }
): { path: string; from: 'character' | 'scene' | 'global' | 'none' } {
  for (const id of shot.characterIds) {
    const person = context.characters.find((item) => item.id === id)
    if (person?.sheetPath) return { path: person.sheetPath, from: 'character' }
  }
  const scene = context.scenes.find((item) => item.id === shot.sceneId)
  if (scene?.platePath) return { path: scene.platePath, from: 'scene' }
  if (clean(context.fallback)) return { path: clean(context.fallback), from: 'global' }
  return { path: '', from: 'none' }
}

/**
 * 角色定妆图的提示词。
 *
 * 取景措辞跟着画风走，不能写死。原来这里固定是
 * `neutral expression, even soft lighting, plain light gray background, full detail` ——
 * 那是写实风的要求，放进简笔画就是**反向指令**（要柔光、要细节、要灰底）。
 * 而定妆图是全片角色一致性的锚点，它自己先跑偏了，后面每一镜都跟着偏。
 */
export function buildCharacterSheetPrompt(
  person: StoryCharacter,
  stylePrompt: string,
  preset?: StylePreset
): string {
  const look = preset ?? getStylePreset(undefined)
  const style = clean(stylePrompt)
  const parts = [
    look.styleFirst ? style : '',
    'character reference sheet, front view',
    clean(person.name),
    clean(person.appearance),
    look.sheetLook,
    look.styleFirst ? '' : style
  ]
  return parts.filter(Boolean).join(', ')
}

/** 场景定调图的提示词：无人空镜，用来锁环境与色调。取景措辞同样跟着画风走 */
export function buildScenePlatePrompt(scene: StoryScene, stylePrompt: string, preset?: StylePreset): string {
  const look = preset ?? getStylePreset(undefined)
  const style = clean(stylePrompt)
  const parts = [
    look.styleFirst ? style : '',
    'establishing shot',
    look.plateLook,
    clean(scene.setting),
    scene.keyProps.map(clean).filter(Boolean).slice(0, 6).join(', '),
    look.styleFirst ? '' : style
  ]
  return parts.filter(Boolean).join(', ')
}

/** 秒 → 帧，排时间线用。至少一帧，否则片段长度为 0 会被时间线丢掉 */
export function shotFrames(durationSec: number, fps: number): number {
  const frames = Math.round((Number(durationSec) || 0) * fps)
  return Math.max(1, frames)
}

/**
 * 机位 → 视频效果 id（本项目 preview-engine 的 `fx-*`）。
 *
 * 出的图是静帧，排到时间线上如果什么都不加就是一串死幻灯片 ——
 * 分镜里写的机位在这里才真正落地成画面运动。
 *
 * 几个不完全对应的地方照实写在这里，而不是硬凑：
 * - `static`（固定机位）就该**不加效果**，硬给一个缓推等于违背分镜；
 * - 引擎没有纯纵摇，`tilt` 用 `fx-drift`（二维缓动）近似；
 * - `aerial` 用 `fx-kenburns`（缓推 + 漂移），最接近航拍的缓慢移动感。
 *
 * 值都经过核对确实注册在 EFFECT_ASSETS 里（fx-pan 横移 / fx-drift 漂移 /
 * fx-push 推进 / fx-pull 拉远落位 / fx-shake 抖动 / fx-kenburns 缓推镜头）。
 * 调用方仍然要用 effectAssetById 兜一层：引擎改名时要能发现，而不是静默不加效果。
 */
export const MOVE_EFFECT: Record<CameraMove, string> = {
  static: '',
  pan: 'fx-pan',
  tilt: 'fx-drift',
  'push-in': 'fx-push',
  'pull-out': 'fx-pull',
  handheld: 'fx-shake',
  aerial: 'fx-kenburns'
}

// ──────────────────────────────────────────────────────────────
// seed 分段
// ──────────────────────────────────────────────────────────────

/**
 * 分镜、角色定妆图、场景定调图各占一个 seed 区段。
 *
 * 不分段的话，第 100 万个分镜才会和第一个角色撞 —— 听起来不可能，
 * 但只要有人把基准 seed 调成 `20260101 + 1`，两套偏移就会整体错位重叠。
 * 分段是为了让「某一镜莫名和定妆图构图一模一样」这种极难排查的现象根本不会发生。
 */
export const CHARACTER_SEED_BAND = 1_000_000
export const SCENE_SEED_BAND = 2_000_000

export function shotSeed(baseSeed: number, seedOffset: number): number {
  return baseSeed + (Number(seedOffset) || 0)
}

export function characterSeed(baseSeed: number, seedOffset: number | undefined): number {
  return baseSeed + CHARACTER_SEED_BAND + (Number(seedOffset) || 0)
}

export function sceneSeed(baseSeed: number, seedOffset: number | undefined): number {
  return baseSeed + SCENE_SEED_BAND + (Number(seedOffset) || 0)
}

// ──────────────────────────────────────────────────────────────
// 老数据迁移
// ──────────────────────────────────────────────────────────────

/** 中文景别标签 → 结构化景别。长标签排前面，否则「大特写」会先被「特写」吃掉 */
const SIZE_BY_LABEL: Array<[string, ShotSize]> = (
  Object.entries(SHOT_SIZE_INFO) as Array<[ShotSize, { label: string; prompt: string }]>
)
  .map(([size, info]) => [info.label, size] as [string, ShotSize])
  .sort((a, b) => b[0].length - a[0].length)

/** 老分镜里常见但不在标签表里的写法 */
const SIZE_ALIASES: Array<[string, ShotSize]> = [
  ['远景', 'wide'],
  ['近景', 'closeup'],
  ['中近景', 'medium'],
  ['空镜', 'establishing'],
  ['全景镜头', 'wide']
]

/**
 * 从一段自由文本的**开头**认出景别，并把这个词摘掉。
 *
 * 老故事板的描述都长这样：「中景，主角推门进入咖啡馆，暖光」。迁移时把「中景」
 * 提到结构化字段里，剩下的才是 action。
 *
 * 只认开头 + 后面紧跟分隔符这一种形态。宽松匹配（例如在句中搜「特写」）会误伤
 * 「他特写般地盯着」这类句子，把用户写的字悄悄删掉 —— 迁移宁可漏，不可错。
 */
export function detectShotSize(text: string): { size?: ShotSize; rest: string } {
  const raw = (text ?? '').trim()
  if (!raw) return { rest: '' }
  for (const [label, size] of [...SIZE_BY_LABEL, ...SIZE_ALIASES].sort((a, b) => b[0].length - a[0].length)) {
    if (!raw.startsWith(label)) continue
    const tail = raw.slice(label.length)
    const separator = tail.match(/^[\s,，、:：;；。]+/)
    // 「中景」后面必须是分隔符或直接结束，否则「中景深镜头」会被切成「深镜头」
    if (!separator && tail.length) continue
    return { size, rest: tail.slice(separator ? separator[0].length : 0).trim() }
  }
  return { rest: raw }
}

/** 默认每镜时长（秒）。5 秒是静帧分镜的常规长度，也和时间线里图片的默认时长一致 */
export const DEFAULT_SHOT_SEC = 5

function newId(prefix: string): string {
  const uuid =
    globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}-${uuid.slice(0, 8)}`
}

function enumOr<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined
}

function strList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
}

/**
 * 「来源不可信」的分镜。
 *
 * size / move 放宽成 string：老 localStorage 里可能是任何值，LLM 也常给
 * `"close up"`、`"MEDIUM"` 这种表外写法。标成枚举的话调用方就得先自己转一次，
 * 而**规范化本来就是这个模块的职责**。
 */
export type LooseShot = Omit<Partial<StoryShot>, 'size' | 'move'> & {
  description?: string
  size?: string
  move?: string
}

/**
 * 把「来源不可信的分镜」规范成 StoryShot。
 *
 * 两个调用方共用这一份：localStorage 里的老数据，以及 LLM 吐回来的 JSON。
 * 各写一份的话，LLM 少给一个字段就会在渲染层炸 undefined，而迁移那边早就处理过了。
 *
 * 缺字段一律补默认值而不是丢弃整条 —— 宁可拿到一条「景别是中景、动作为空」的分镜
 * 让用户自己补，也不要静默少一个镜头。
 */
export function normalizeShot(raw: LooseShot, index = 0): StoryShot {
  // 老描述形如「中景，主角推门进入咖啡馆」：把景别提到结构化字段，剩下的才是 action
  const legacy = typeof raw.description === 'string' ? detectShotSize(raw.description) : undefined
  const duration = Number(raw.durationSec)
  return {
    id: str(raw.id) ?? newId('shot'),
    size: enumOr(raw.size, SHOT_SIZES, legacy?.size ?? 'medium'),
    move: enumOr(raw.move, CAMERA_MOVES, 'static'),
    action: str(raw.action) ?? legacy?.rest ?? '',
    characterIds: strList(raw.characterIds),
    sceneId: str(raw.sceneId),
    timeOfDay: str(raw.timeOfDay),
    dialogue: str(raw.dialogue),
    speakerId: str(raw.speakerId),
    durationSec: Number.isFinite(duration) && duration > 0 ? duration : DEFAULT_SHOT_SEC,
    promptOverride: str(raw.promptOverride),
    negativeExtra: str(raw.negativeExtra),
    override: raw.override,
    // 老分镜没有 seedOffset：按当时的顺序补下标偏移，让各镜构图散开而不是继续互相克隆
    seedOffset: Number.isFinite(raw.seedOffset) ? (raw.seedOffset as number) : index,
    imagePath: raw.imagePath,
    candidates: strList(raw.candidates).length ? strList(raw.candidates) : undefined,
    pickedIndex: Number.isFinite(raw.pickedIndex) ? raw.pickedIndex : undefined,
    // 运行态一律清掉：上次没跑完就关了应用，留着会让分镜永远卡在「生成中」
    status: raw.status === 'error' ? 'error' : 'idle',
    error: raw.status === 'error' ? raw.error : undefined,
    sourceQuote: str(raw.sourceQuote)
  }
}

export function normalizeCharacter(raw: Partial<StoryCharacter>, index = 0): StoryCharacter {
  return {
    id: str(raw.id) ?? newId('char'),
    name: raw.name ?? '',
    appearance: raw.appearance ?? '',
    sheetPath: raw.sheetPath,
    sheetPrompt: raw.sheetPrompt,
    keyProps: strList(raw.keyProps),
    seedOffset: Number.isFinite(raw.seedOffset) ? raw.seedOffset : index,
    status: 'idle'
  }
}

export function normalizeScene(raw: Partial<StoryScene>, index = 0): StoryScene {
  return {
    id: str(raw.id) ?? newId('scene'),
    name: raw.name ?? '',
    setting: raw.setting ?? '',
    platePath: raw.platePath,
    platePrompt: raw.platePrompt,
    keyProps: strList(raw.keyProps),
    seedOffset: Number.isFinite(raw.seedOffset) ? raw.seedOffset : index,
    status: 'idle'
  }
}

// ──────────────────────────────────────────────────────────────
// 长文分块
// ──────────────────────────────────────────────────────────────

/**
 * 一块原文的字符上限。
 *
 * 2400 字大约能切出 10~20 个镜头，模型一次输出得完，也不至于为了凑长度
 * 把后半段草草收尾。再大就会看到典型的「前面细、后面粗」——
 * 模型接近输出上限时会自己压缩剩余内容。
 */
export const STORY_CHUNK_CHARS = 2400

/** 抽实体可以吃更大的块：它输出的是一张短表，不随原文长度线性增长 */
export const ENTITY_CHUNK_CHARS = 6000

/**
 * 把长文切块，**优先在段落边界切**，其次句子边界，最后才硬切。
 *
 * 为什么不简单按字数硬切：切在句子中间会让模型看到半句话，
 * 它会自己「补完」一个原文里不存在的情节，而这种编造极难被发现 ——
 * 产出的分镜看着通顺，回头对原文却找不到出处。
 */
export function chunkStoryText(text: string, maxChars = STORY_CHUNK_CHARS): string[] {
  const raw = (text ?? '').trim()
  if (!raw) return []
  /**
   * 只兜住 0 / 负数 / NaN，**不给一个「合理下限」**。
   *
   * 之前这里写的是 `Math.max(200, maxChars)`，于是调用方要 100 实际拿到 200 ——
   * 参数被悄悄改掉，而返回值看起来完全正常。这种「善意的纠正」比直接报错难查得多。
   */
  const limit = Math.max(1, Math.floor(maxChars) || 1)
  if (raw.length <= limit) return [raw]

  // 先按空行分段；没有空行的整篇文章退化成一个大段，交给下面的句子切分
  const paragraphs = raw
    .split(/\n\s*\n+/)
    .map((item) => item.trim())
    .filter(Boolean)

  const pieces: string[] = []
  for (const paragraph of paragraphs) {
    if (paragraph.length <= limit) {
      pieces.push(paragraph)
      continue
    }
    // 句末标点**留在前一句**（后行断言），否则每句都会以标点开头
    const sentences = paragraph.split(/(?<=[。！？!?；;\n])/u).filter((item) => item.trim())
    let buffer = ''
    for (const sentence of sentences) {
      if (buffer && buffer.length + sentence.length > limit) {
        pieces.push(buffer.trim())
        buffer = ''
      }
      // 单句就超长（没有标点的长段）：只能硬切
      if (sentence.length > limit) {
        if (buffer.trim()) pieces.push(buffer.trim())
        buffer = ''
        for (let at = 0; at < sentence.length; at += limit) {
          pieces.push(sentence.slice(at, at + limit).trim())
        }
        continue
      }
      buffer += sentence
    }
    if (buffer.trim()) pieces.push(buffer.trim())
  }

  // 再把小段贪心地并起来，避免切出一堆 200 字的碎块（每块都要单独调一次 LLM）
  const chunks: string[] = []
  let current = ''
  for (const piece of pieces) {
    if (!current) {
      current = piece
      continue
    }
    if (current.length + piece.length + 2 <= limit) {
      current += `\n\n${piece}`
    } else {
      chunks.push(current)
      current = piece
    }
  }
  if (current) chunks.push(current)
  return chunks
}

// ──────────────────────────────────────────────────────────────
// 解析模型输出
// ──────────────────────────────────────────────────────────────

/**
 * 从模型回复里抠出 JSON 对象。
 *
 * 要处理三种常见形态：裸 JSON、```json 围栏、以及「好的，这是结果：{...}」这种
 * 带前言的。即使 system prompt 里写了「只输出 JSON」，仍然有相当比例的模型会加前言 ——
 * 与其反复调教提示词，不如在解析侧宽容一点。
 */
export function parseJsonObject(reply: string): { data: Record<string, unknown> | null; head: string } {
  const text = (reply ?? '').trim()
  const head = text.slice(0, 240)
  if (!text) return { data: null, head }
  // 去掉 ```json … ``` 围栏
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const body = fenced ? fenced[1].trim() : text
  const candidates = [body]
  // 带前言时取第一个 { 到最后一个 }
  const first = body.indexOf('{')
  const last = body.lastIndexOf('}')
  if (first > 0 && last > first) candidates.push(body.slice(first, last + 1))
  else if (first === 0 && last > 0 && last < body.length - 1) candidates.push(body.slice(0, last + 1))
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return { data: parsed as Record<string, unknown>, head }
      }
    } catch {
      // 换下一个候选
    }
  }
  return { data: null, head }
}

/**
 * 从解析结果里取一个数组字段，认多个可能的键名。
 *
 * 模型很爱自己改键名（characters / character_list / roles 都见过），
 * 为此重跑一次 LLM 的代价远大于这里多列几个别名。
 */
export function pickArray(data: Record<string, unknown> | null, keys: string[]): Record<string, unknown>[] {
  if (!data) return []
  for (const key of keys) {
    const value = data[key]
    if (Array.isArray(value)) {
      return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    }
  }
  return []
}

/** 名字对齐用的归一化：去空白、去标点、转小写。模型常会把「林夏」写成「林 夏」或加引号 */
export function normalizeName(name: string): string {
  return (name ?? '')
    .toLowerCase()
    .replace(/[\s"'「」『』《》()（）[\]【】,，.。:：;；!！?？-]/g, '')
}

/**
 * 按名字把模型给的引用对回实体 id。
 *
 * 模型没法知道我们生成的随机 id，所以第二步让它填**名字**。
 * 归一化后匹配，匹配不上就丢掉并计数 —— 静默塞一个不存在的 id
 * 会让提示词少掉外观锚点，而界面上看不出任何异常。
 */
export function mergeCharacters(
  existing: StoryCharacter[],
  incoming: StoryCharacter[]
): { merged: StoryCharacter[]; idMap: Record<string, string> } {
  const merged = existing.map((item) => ({ ...item, keyProps: [...item.keyProps] }))
  const idMap: Record<string, string> = {}
  for (const person of incoming) {
    const key = normalizeName(person.name)
    const hit = key ? merged.find((item) => normalizeName(item.name) === key) : undefined
    if (hit) {
      idMap[person.id] = hit.id
      // 只补空字段：已有的外观通常是用户手改过的，定妆图更是不能丢
      if (!hit.appearance.trim() && person.appearance.trim()) hit.appearance = person.appearance
      for (const prop of person.keyProps) {
        if (!hit.keyProps.some((item) => normalizeName(item) === normalizeName(prop))) hit.keyProps.push(prop)
      }
      continue
    }
    idMap[person.id] = person.id
    merged.push({ ...person, keyProps: [...person.keyProps] })
  }
  // seed 偏移按最终顺序重排，避免合并后两个角色用同一个偏移
  merged.forEach((item, index) => {
    if (!Number.isFinite(item.seedOffset)) item.seedOffset = index
  })
  return { merged, idMap }
}

export function mergeScenes(
  existing: StoryScene[],
  incoming: StoryScene[]
): { merged: StoryScene[]; idMap: Record<string, string> } {
  const merged = existing.map((item) => ({ ...item, keyProps: [...item.keyProps] }))
  const idMap: Record<string, string> = {}
  for (const scene of incoming) {
    const key = normalizeName(scene.name)
    const hit = key ? merged.find((item) => normalizeName(item.name) === key) : undefined
    if (hit) {
      idMap[scene.id] = hit.id
      if (!hit.setting.trim() && scene.setting.trim()) hit.setting = scene.setting
      for (const prop of scene.keyProps) {
        if (!hit.keyProps.some((item) => normalizeName(item) === normalizeName(prop))) hit.keyProps.push(prop)
      }
      continue
    }
    idMap[scene.id] = scene.id
    merged.push({ ...scene, keyProps: [...scene.keyProps] })
  }
  merged.forEach((item, index) => {
    if (!Number.isFinite(item.seedOffset)) item.seedOffset = index
  })
  return { merged, idMap }
}

/**
 * 把**新拆出来的**分镜里的实体引用按 idMap 改写。
 *
 * 为什么必须有这一步：拆解在主进程跑，它给「已知角色」重新生成了一套 id
 * （只把名字传过去了 —— 传 id 没意义，模型认名字不认 id）。合并时按名字对上了
 * 现有角色，分镜引用的却还是主进程那套新 id。不改写的话，分镜会挂着一个
 * 查不到的 id：提示词里少了外观锚点、定妆图也不会被当参考图，
 * 而界面上完全看不出异常 —— 只是出的图不像。
 *
 * 映射里没有的 id 一律**丢掉**：留着就是上面那个「查不到」的情况，
 * 而一个空引用比一个坏引用容易发现（界面上角色标签直接不亮）。
 * 所以这个函数只能喂新分镜，不能喂现有分镜 —— 后者的 id 不在映射里，会被清空。
 */
export function remapShotEntities(
  shots: StoryShot[],
  characterMap: Record<string, string>,
  sceneMap: Record<string, string>
): StoryShot[] {
  return shots.map((shot) => {
    const characterIds: string[] = []
    for (const id of shot.characterIds) {
      const mapped = characterMap[id]
      if (mapped && !characterIds.includes(mapped)) characterIds.push(mapped)
    }
    return {
      ...shot,
      characterIds,
      sceneId: shot.sceneId ? sceneMap[shot.sceneId] : undefined,
      speakerId: shot.speakerId ? characterMap[shot.speakerId] : undefined
    }
  })
}

export function resolveNames<T extends { id: string; name: string }>(
  names: unknown,
  pool: T[]
): { ids: string[]; missed: string[] } {
  const wanted = strList(names)
  const ids: string[] = []
  const missed: string[] = []
  for (const name of wanted) {
    const key = normalizeName(name)
    if (!key) continue
    const hit =
      pool.find((item) => normalizeName(item.name) === key) ??
      // 再退一步认包含关系：「林夏」对得上「林夏（女主）」
      pool.find((item) => {
        const candidate = normalizeName(item.name)
        return candidate.length > 1 && (candidate.includes(key) || key.includes(candidate))
      })
    if (hit) {
      if (!ids.includes(hit.id)) ids.push(hit.id)
    } else {
      missed.push(name)
    }
  }
  return { ids, missed }
}
