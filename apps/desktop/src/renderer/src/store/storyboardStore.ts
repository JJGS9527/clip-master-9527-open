import { create } from 'zustand'
import { beginHistoryGroup, endHistoryGroup } from '../lib/history'
import {
  buildCharacterSheetPrompt,
  buildScenePlatePrompt,
  buildShotNegative,
  buildShotPrompt,
  characterSeed,
  DEFAULT_SHOT_SEC,
  mergeCharacters,
  mergeScenes,
  normalizeCharacter,
  normalizeScene,
  normalizeShot,
  pickReferenceImage,
  remapShotEntities,
  sceneSeed,
  shotFrames,
  shotSeed,
  MOVE_EFFECT,
  type CameraMove,
  type LooseShot,
  type ShotSize,
  type StoryCharacter,
  type StoryScene,
  type StoryShot
} from '../../../shared/storyboard'
import {
  detectStylePreset,
  getStylePreset,
  STYLE_PRESETS,
  type StylePresetId
} from '../../../shared/storyboardStyles'
import { parseChoiceKey } from '../../../shared/capabilities'
import type { Clip } from '@kb/project-schema'
import { effectAssetById, transitionAssetById } from '@kb/preview-engine'
import { useEditor } from '../store'
import { persistRead, persistWrite, storeAction, storeFail, storeNoop, trackedSet } from '../lib/storeLog'

export type { StoryCharacter, StoryScene, StoryShot } from '../../../shared/storyboard'

export type StyleAnchor = {
  /**
   * 画风预设 id。
   *
   * 存 id 而不是只存拼好的风格词：画风不止是一段正向词，它还决定语序、
   * 要不要反漂移负向、认不认光线、定妆图怎么取景、拆解 LLM 用哪套口径
   * （详见 shared/storyboardStyles.ts）。只存文本的话这五处就都丢了。
   *
   * `custom` = 用户自己改过风格词，别再按任何预设去覆盖他。
   */
  presetId: StylePresetId
  referenceImage: string
  stylePrompt: string
  loraModel: string
  loraWeight: number
  ipAdapterStrength: number
  seed: number
  modelId: string
  negative: string
  width: number
  height: number
  steps: number
  cfgScale: number
  /**
   * 场景定调图当底图重绘的强度，0 = 不用（默认）。
   *
   * 默认关掉是有原因的：定调图一旦当了底图，这一场所有分镜都会带上它的构图，
   * 好处是色调锁得死，坏处是镜头之间的差异被抹平。要不要这个取舍由用户决定，
   * 不该默认替他选。另外 Flux 系模型会把它走成 `-r` 编辑通道而不是加噪重绘，
   * strength 不生效 —— 这也是不适合当默认的理由。
   */
  scenePlateStrength: number
  /**
   * 一镜抽几张候选（引擎的 batch-count）。
   *
   * 值得做是因为成本几乎只有第一张：模型加载和条件编码在一次进程里只付一次，
   * 实测第二张只要第一张的四分之一时间。分镜恰恰是「挑一张顺眼的」场景，
   * 一次出 3 张再挑，比出一张不满意再重跑快得多。
   */
  batchCount: number
  /**
   * 出图通道。
   *
   * - `local`：每次起一个 sd-cli 进程，有按步进度和采样预览。
   * - `server`：常驻 sd-server，省掉每次约 1.5s 的模型加载，但
   *   **不支持 IP-Adapter / ControlNet**（那是服务端启动参数），
   *   也没有进度与预览帧。故事板的角色一致性正是靠 IP-Adapter，
   *   所以这里默认 local，选了 server 会在界面上明说代价。
   * - `cloud`：云端 API（千问 qwen-image / 万相、豆包 Seedream、MiniMax image-01，见 main/cloudImage.ts），按张计费。
   *   云端没有 IP-Adapter：定妆图 / 定调图 / 全局参考图改成「参考图」发给模型，一致性靠模型自己的多图参考；
   *   LoRA、步数、CFG、IP 强度这些本地专属参数云端不认。
   */
  engine: 'local' | 'server' | 'cloud'
  /** 云端模型：`providerId/modelId`（capabilities 的 choiceKey）。只在 engine = cloud 时用 */
  cloudKey: string
}

/** 排到时间线时怎么排。和出图参数分开：改这些不会让任何一张图作废 */
export type LayoutOptions = {
  /** 把每一镜的对白排成字幕，起止与该镜对齐 */
  subtitles: boolean
  /**
   * 按机位给每一镜加一个视频效果，让静帧动起来。
   *
   * 默认开：分镜出的是静帧，不加任何运动排出来就是一串死幻灯片，
   * 而「机位」这个字段本来就是为了描述画面怎么动。
   * 固定机位（static）不会被加效果 —— 那正是它的意思。
   */
  moveEffects: boolean
  /** 每两镜交接处的转场 id，空 = 不加。默认空：转场是风格选择，不该替用户决定 */
  transitionId: string
}

/**
 * 故事板的数据与动作（原文拆解、画风与一致性锚点、角色定妆、场景定调、逐镜出图、排到时间线）。
 *
 * 原来有个独立的「AI 故事板」窗口，现在并进了 AI 画布：剧本节点 / 角色节点 / 场景节点 / 分镜节点
 * 是这里数据的摊开（见 canvasStore 的 syncStoryboardNodes），编辑面板是 components/StoryboardEditors。
 * 这里不再管窗口形态。
 */
type StoryboardState = {
  title: string
  style: StyleAnchor
  /** 角色资产：外观锚点 + 定妆图，全片角色一致性靠它 */
  characters: StoryCharacter[]
  /** 场景资产：环境锚点 + 定调图 */
  scenes: StoryScene[]
  shots: StoryShot[]
  busyAll: boolean
  // ── 原文与 LLM 拆解 ──
  /** 待拆解的原文。存下来是为了「改一下再拆一次」不用重新粘贴 */
  source: string
  /** 拆解出的分镜想要几个，0 = 由模型按内容决定 */
  targetShots: number
  /** 画面取向提示，会同时进两步 LLM 的 system prompt */
  styleHint: string
  busyBreakdown: boolean
  breakdownLabel: string
  /** 排到时间线的选项 */
  layout: LayoutOptions
  setLayout: (patch: Partial<LayoutOptions>) => void
  setTitle: (title: string) => void
  /**
   * 改风格字段。
   *
   * 手改了 stylePrompt / negative 会**自动落到 `custom`**：界面上还高亮着
   * 「火柴人简笔画」而实际风格词早被改成别的，是最容易让人白跑几十秒的那种不一致。
   */
  setStyle: (patch: Partial<StyleAnchor>) => void
  /** 套用一个画风预设：一次改齐风格词、负向词与 presetId */
  setPreset: (id: StylePresetId) => void
  setSource: (source: string) => void
  setTargetShots: (count: number) => void
  setStyleHint: (hint: string) => void
  /** 文章 → 角色/场景/分镜。replace=true 会顶掉现有分镜（图片一并删掉） */
  breakdown: (replace: boolean) => Promise<string>
  setBreakdownProgress: (label: string) => void
  // ── 角色 ──
  addCharacter: (name?: string) => void
  updateCharacter: (id: string, patch: Partial<StoryCharacter>) => void
  removeCharacter: (id: string) => void
  /** 出定妆图。reroll = 换个构图（seed 偏移 +1）而不是原样重出 */
  generateCharacterSheet: (id: string, reroll?: boolean) => Promise<void>
  // ── 场景 ──
  addScene: (name?: string) => void
  updateScene: (id: string, patch: Partial<StoryScene>) => void
  removeScene: (id: string) => void
  generateScenePlate: (id: string, reroll?: boolean) => Promise<void>
  // ── 分镜 ──
  addShot: (patch?: Partial<StoryShot>) => void
  updateShot: (id: string, patch: Partial<StoryShot>) => void
  removeShot: (id: string) => void
  moveShot: (id: string, delta: number) => void
  /** 这一镜最终会下发的正向/负向提示词，界面上要能看见（拼出来的东西不该是黑盒） */
  shotPrompt: (id: string) => { prompt: string; negative: string; reference: string; referenceFrom: string }
  generateShot: (id: string) => Promise<void>
  /** 抽卡后挑一张当正选。其余候选留着，随时能换回去 */
  pickCandidate: (id: string, index: number) => void
  generateAll: () => Promise<void>
  /** 取消某一镜正在跑的出图 */
  cancelShot: (id: string) => void
  /** 取消批量：掐掉当前这镜，并且不再往下跑 */
  cancelAll: () => void
  /** 主进程推来的出图进度 + 采样预览帧（都不落持久化） */
  setProgress: (id: string, progress: number, previewUrl?: string, label?: string) => void
  layoutToTimeline: () => Promise<string>
  reset: () => void
  /** 随工程保存（lib/projectSessionParts.ts 的 storyboard 部分）：每个工程一份故事板，和画布上的故事板节点一起换 */
  captureForProject: () => unknown
  restoreForProject: (data: unknown, reason: 'open' | 'new') => void
}

const STORAGE_KEY = 'kb.storyboard.v1'

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
}

const DEFAULT_STYLE: StyleAnchor = {
  // 默认电影感写实：和老版本写死的那段风格词是同一套，升级上来的工程行为不变
  presetId: 'cinematic',
  referenceImage: '',
  stylePrompt: STYLE_PRESETS.cinematic.stylePrompt,
  loraModel: '',
  loraWeight: 0.8,
  ipAdapterStrength: 0.8,
  seed: 20260101,
  /**
   * 留空 = 用引擎配置里的默认模型。
   *
   * 原来写死 'sdxl-base'，而本机根本没装这个模型 —— 分镜出图会直接拿到
   * 「模型目录里没有找到 sdxl-base」。默认值不该假设用户装了某个特定模型。
   */
  modelId: '',
  negative: STYLE_PRESETS.cinematic.negative,
  width: 1024,
  height: 1024,
  /**
   * 0 = 自动，用模型家族的官方推荐值。
   *
   * 原来写死 steps 24 / cfg 7 并且**无条件下发**，等于绕过了主进程的家族推荐值。
   * 对 flux2-klein 这类蒸馏模型（官方 cfg 1.0 / 4 步）就是灾难：
   * 实测 cfg 10 / 20 步出的人像脸蜡质化、手指融合，而 cfg 1.0 / 4 步完全正常。
   * 所以这里改成 0，由主进程按当前模型家族决定。
   */
  steps: 0,
  cfgScale: 0,
  scenePlateStrength: 0,
  batchCount: 1,
  engine: 'local',
  cloudKey: ''
}

/**
 * 存在 localStorage 里的东西，字段一律当「可能缺、可能是别的形状」看待。
 *
 * shots 用 LooseShot 而不是 StoryShot：老数据里镜头语言是 `description` 一团自由文本，
 * 而它恰恰是迁移的唯一依据 —— 类型标成新结构的话 TS 会判定这个字段不存在。
 */
type SavedShape = {
  title?: string
  style?: Partial<StyleAnchor>
  shots?: LooseShot[]
  characters?: Array<Partial<StoryCharacter>>
  scenes?: Array<Partial<StoryScene>>
  source?: string
  targetShots?: number
  styleHint?: string
  layout?: Partial<LayoutOptions>
  /** 已归某个工程（见 restoreForProject） */
  bound?: boolean
}

const rawSaved = persistRead<SavedShape | null>('storyboard', STORAGE_KEY, null)

const DEFAULT_LAYOUT: LayoutOptions = { subtitles: true, moveEffects: true, transitionId: '' }

/**
 * 迁移后的形状。
 *
 * 分镜/角色/场景已经补齐成新结构，但 title 可能本来就没存过，
 * style 也可能只有老版本的那几个字段 —— 这两个继续保持「可能缺」。
 */
type MigratedShape = {
  title?: string
  style?: Partial<StyleAnchor>
  shots: StoryShot[]
  characters: StoryCharacter[]
  scenes: StoryScene[]
  source?: string
  targetShots?: number
  styleHint?: string
  layout?: Partial<LayoutOptions>
}

/** 存下来的故事板 → 新结构（localStorage 和工程存档里读出来的都走这里） */
function migrateSaved(raw: SavedShape | null): MigratedShape | null {
  if (!raw) return null
  const migrated: MigratedShape = {
    title: raw.title,
    style: raw.style ? { ...raw.style } : raw.style,
    source: raw.source,
    targetShots: raw.targetShots,
    styleHint: raw.styleHint,
    layout: raw.layout,
    // 规范化和 LLM 拆解走同一个入口（shared/storyboard），少一处形状分叉就少一类 undefined 崩溃
    shots: (Array.isArray(raw.shots) ? raw.shots : []).map(normalizeShot),
    characters: (Array.isArray(raw.characters) ? raw.characters : []).map(normalizeCharacter),
    scenes: (Array.isArray(raw.scenes) ? raw.scenes : []).map(normalizeScene)
  }
  /**
   * 老工程没有 presetId，只有一段自由的风格词。按内容反推一次。
   *
   * 逐字匹配不上就判 `custom`，而不是回落到默认预设 —— 后者会让「点一下预设」
   * 有机会冲掉用户精修过的风格词，而他根本没意识到系统认错了画风。
   */
  if (migrated.style && !migrated.style.presetId) {
    migrated.style.presetId = detectStylePreset(migrated.style.stylePrompt ?? '', migrated.style.negative ?? '')
    storeAction('storyboard', 'migrate.preset', {
      推断出的画风: migrated.style.presetId,
      风格词开头: (migrated.style.stylePrompt ?? '').slice(0, 40) || '(空)'
    })
  }
  return migrated
}

const saved: MigratedShape | null = migrateSaved(rawSaved)
/** 本机这份故事板已经归某个工程管了（false = 老版本的全局故事板，第一次打开工程时交给它；同画布的 canvasBound） */
let storyBound = rawSaved?.bound === true

if (rawSaved?.shots?.length) {
  storeAction('storyboard', 'load', {
    分镜数: rawSaved.shots.length,
    角色: rawSaved.characters?.length ?? 0,
    场景: rawSaved.scenes?.length ?? 0,
    从自由文本迁移: rawSaved.shots.filter((shot) => typeof shot.description === 'string').length,
    认出景别: (saved?.shots ?? []).filter(
      (shot, index) => rawSaved.shots?.[index]?.description && shot.size !== 'medium'
    ).length,
    补了seed偏移: rawSaved.shots.filter((shot) => !Number.isFinite(shot.seedOffset)).length,
    已出图: rawSaved.shots.filter((shot) => shot.imagePath).length
  })
}

/**
 * 批量生成的取消标记。
 *
 * 放模块作用域而不是 store 里：它只在一次 generateAll 的循环内有意义，
 * 进 store 就会被 trackedSet 当成状态变更打点，而且还得记得清理。
 */
let cancelAllRequested = false

/**
 * 这一镜在持久目录里占的所有图：正选 + 抽卡候选，去重。
 *
 * 删分镜 / 清空 / 重新拆解时都要按这个清理。只删 imagePath 的话，
 * 抽卡出的另外几张会永远留在 userData 里没人认领 —— 一次抽 4 张的话
 * 攒起来比正片本身还大。
 */
function shotImages(shot: StoryShot): string[] {
  return [...new Set([shot.imagePath, ...(shot.candidates ?? [])].filter((path): path is string => Boolean(path)))]
}

const FIRST_SHOT_ACTION = '主角走进画面，环境全景'

function firstShot(): StoryShot {
  return {
    id: uid('shot'),
    size: 'establishing',
    move: 'static',
    action: FIRST_SHOT_ACTION,
    characterIds: [],
    durationSec: DEFAULT_SHOT_SEC,
    seedOffset: 0,
    status: 'idle'
  }
}

/**
 * 故事板是不是「空白」的：没原文、没角色场景、只有新建时那一镜（没出图、没改过动作）。
 * AI 画布用它决定要不要把老故事板摊到画布上 —— 空白的不摊，免得每张画布都冒出一个空故事板。
 */
export function storyboardIsBlank(state: Pick<StoryboardState, 'source' | 'characters' | 'scenes' | 'shots'>): boolean {
  if (state.source.trim() || state.characters.length || state.scenes.length || state.shots.length > 1) return false
  const only = state.shots[0]
  return !only || (!only.imagePath && (!only.action.trim() || only.action === FIRST_SHOT_ACTION) && !only.dialogue?.trim())
}

export const useStoryboard = create<StoryboardState>((rawSet, get) => {
  const set = trackedSet<StoryboardState>('storyboard', rawSet, get)
  const persist = (): void => {
    // 分镜里存的是图片路径，条目多了 JSON 会变大；写失败要能看到
    persistWrite('storyboard', STORAGE_KEY, JSON.stringify({ ...snapshot(), bound: storyBound }))
  }
  /** 要存的那一份（localStorage 和工程存档同一份） */
  const snapshot = (): SavedShape => {
    const { title, style, shots, characters, scenes, source, targetShots, styleHint, layout } = get()
    /**
     * 运行态字段不进持久化：requestId 指向一个已经结束的进程，
     * progress/previewUrl 指向临时预览帧。存进去只会让下次打开时
     * 分镜卡在「生成中」并显示一张已被删掉的预览图。
     */
    const cleanShots = shots.map(({ requestId, progress, progressLabel, previewUrl, ...rest }) => ({
      ...rest,
      status: rest.status === 'running' ? ('idle' as const) : rest.status
    }))
    const cleanCharacters = characters.map(({ requestId, ...rest }) => ({
      ...rest,
      status: rest.status === 'running' ? ('idle' as const) : rest.status
    }))
    const cleanScenes = scenes.map(({ requestId, ...rest }) => ({
      ...rest,
      status: rest.status === 'running' ? ('idle' as const) : rest.status
    }))
    return {
      title,
      style,
      shots: cleanShots as unknown as LooseShot[],
      characters: cleanCharacters,
      scenes: cleanScenes,
      source,
      targetShots,
      styleHint,
      layout
    }
  }
  /** 迁移好的存档 → store 状态（初始化和随工程恢复共用） */
  const stateOf = (from: MigratedShape | null) => ({
    title: from?.title ?? '同风格故事分镜',
    style: { ...DEFAULT_STYLE, ...(from?.style ?? {}) },
    characters: from?.characters ?? [],
    scenes: from?.scenes ?? [],
    shots: from?.shots?.length ? from.shots : [firstShot()],
    source: from?.source ?? '',
    targetShots: Number.isFinite(from?.targetShots) ? (from?.targetShots as number) : 0,
    styleHint: from?.styleHint ?? '',
    layout: { ...DEFAULT_LAYOUT, ...(from?.layout ?? {}) }
  })

  /**
   * 跑一次出图并把产物搬到故事板的持久目录。
   *
   * 角色定妆图、场景定调图、分镜三处的流程完全一样（出图 → 另存 → 删旧图），
   * 各写一份必然会漏掉其中一步 —— 之前分镜漏的就是「另存」，结果 24 小时后整片变空白。
   */
  const runImage = async (input: {
    requestId: string
    prompt: string
    negative?: string
    seed: number
    width: number
    height: number
    referenceImage?: string
    initImage?: string
    strength?: number
    /** 一次出几张。资产（定妆图/定调图）固定 1，只有分镜会抽卡 */
    batchCount?: number
    /** 被换掉的旧图，成功后删掉，不留孤儿文件 */
    previousPaths?: string[]
  }): Promise<{ ok: true; paths: string[] } | { ok: false; error: string }> => {
    const style = get().style
    /** 云端通道：右列「出图通道」里选的 `provider/model`；没选就别发 */
    const cloud = style.engine === 'cloud' ? parseChoiceKey(style.cloudKey ?? '') : null
    if (cloud && !cloud.modelId) {
      storeNoop('storyboard', 'runImage', '云端通道没选模型', { requestId: input.requestId })
      return { ok: false, error: '出图通道选的是云端 API：先在右列「出图通道」里选一个云端模型' }
    }
    const result = await window.desktop.generateImage({
      requestId: input.requestId,
      prompt: input.prompt,
      negative: input.negative || undefined,
      modelId: style.modelId || undefined,
      width: input.width,
      height: input.height,
      // 0 = 不下发，让主进程用模型家族的官方推荐值（蒸馏模型给 cfg 7 会把人像画坏）
      steps: style.steps > 0 ? style.steps : undefined,
      cfgScale: style.cfgScale > 0 ? style.cfgScale : undefined,
      seed: input.seed,
      referenceImage: input.referenceImage || undefined,
      // 参考图是故事板自动挑的（角色定妆图 / 全局参考图）：模型或配套用不了 IP-Adapter 时跳过它照常出图，结果里写明没用上
      referenceOptional: true,
      ipAdapterStrength: style.ipAdapterStrength,
      initImage: input.initImage || undefined,
      strength: input.strength,
      loraModel: style.loraModel || undefined,
      loraWeight: style.loraWeight,
      batchCount: input.batchCount && input.batchCount > 1 ? input.batchCount : undefined,
      engine: style.engine,
      // 采样预览：proj 几乎不花时间且不需要额外模型，让用户看到画面在成形
      // （常驻服务端 / 云端不提供预览，传了也会被忽略）
      previewMode: cloud ? undefined : 'proj',
      // 产物直接落进当前工程缓存的「分镜图」，和画布出图分开，设置里能单独清
      storageCategory: 'storyboard',
      /**
       * 云端：厂商 + 模型来自右列的云端下拉（覆盖上面的本地 modelId）。
       * 定妆图 / 全局参考图（本地走 IP-Adapter 的那张）和定调图底图都当参考图发，顺序 = 提示词里的「图1、图2」。
       */
      ...(cloud
        ? {
          providerId: cloud.providerId,
          modelId: cloud.modelId,
          referenceImages: [input.referenceImage, input.initImage].filter((item): item is string => Boolean(item?.trim()))
        }
        : {})
    })
    if (!result.ok || !result.path) {
      return { ok: false, error: result.hint ? `${result.message}｜${result.hint}` : result.message }
    }
    /**
     * 出图产物在可清理的临时目录里，而故事板会把路径持久化 ——
     * 必须另存到故事板自己的目录，否则 24 小时后整片变空白。
     * batch>1 时每一张都要另存：候选也是用户会选中的图。
     */
    const produced = result.paths?.length ? result.paths : [result.path]
    const paths: string[] = []
    for (const source of produced) {
      const kept = await window.desktop.keepStoryboardImage(source)
      if (!kept.ok) storeFail('storyboard', 'keepImage', undefined, { message: kept.message })
      paths.push(kept.path || source)
    }
    for (const previous of input.previousPaths ?? []) {
      if (previous && !paths.includes(previous)) void window.desktop.dropStoryboardImage(previous)
    }
    return { ok: true, paths }
  }

  /** 定妆图走方图：IP-Adapter 要的是一张脸占比够大的参考，16:9 里人脸太小没用 */
  const sheetSize = (): number => {
    const { width, height } = get().style
    return Math.max(512, Math.round(Math.min(width, height) / 64) * 64)
  }

  return {
    ...stateOf(saved),
    busyAll: false,
    busyBreakdown: false,
    breakdownLabel: '',
    setLayout: (patch) => {
      set((state) => ({ layout: { ...state.layout, ...patch } }))
      persist()
    },
    setTitle: (title) => {
      set({ title })
      persist()
    },
    setStyle: (patch) => {
      set((state) => {
        /**
         * 手改风格词 / 负向词 → 自动落到 custom。
         *
         * 只在调用方**没有**自己指定 presetId 时才改（setPreset 会同时带上两者，
         * 不能被这里反手改成 custom）。不做这件事的话，卡片还高亮着「火柴人简笔画」
         * 而风格词早就是别的了 —— 用户按着预设的说明去调参，实际跑的是另一套。
         */
        const touchedText = patch.stylePrompt !== undefined || patch.negative !== undefined
        const next = { ...state.style, ...patch }
        if (touchedText && patch.presetId === undefined) next.presetId = 'custom'
        return { style: next }
      })
      persist()
    },
    setPreset: (id) => {
      const preset = STYLE_PRESETS[id]
      if (!preset) {
        storeNoop('storyboard', 'setPreset', '没有这个画风预设', { id })
        return
      }
      storeAction('storyboard', 'setPreset', {
        画风: preset.label,
        风格词在最前: preset.styleFirst,
        认光线: preset.lighting,
        反漂移负向: preset.colorAnchors
      })
      // custom 只是个标记，不带内容：套它的时候绝不能动用户已经写好的那两段文本
      if (id === 'custom') {
        set((state) => ({ style: { ...state.style, presetId: 'custom' } }))
        persist()
        return
      }
      set((state) => ({
        style: {
          ...state.style,
          presetId: id,
          stylePrompt: preset.stylePrompt,
          negative: preset.negative
        }
      }))
      persist()
    },
    setSource: (source) => {
      set({ source })
      persist()
    },
    setTargetShots: (count) => {
      set({ targetShots: Math.max(0, Math.round(count) || 0) })
      persist()
    },
    setStyleHint: (styleHint) => {
      set({ styleHint })
      persist()
    },
    setBreakdownProgress: (breakdownLabel) => set({ breakdownLabel }),

    /**
     * 文章 / 故事 → 角色 + 场景 + 分镜。
     *
     * 合并策略：角色和场景**按名字合并**（已有的补空字段，不覆盖），分镜看 replace ——
     * 追加是为了「一章一章地拆」，替换是为了「重新拆一遍」。
     * 默认不替换：拆解要跑几分钟且不可撤销，把用户已经出好图的分镜悄悄删掉太狠了。
     */
    breakdown: async (replace) => {
      if (get().busyBreakdown) {
        storeNoop('storyboard', 'breakdown', '拆解已经在跑了')
        return '正在拆解，请稍候'
      }
      const { source, targetShots, styleHint } = get()
      if (!source.trim()) {
        storeNoop('storyboard', 'breakdown', '原文为空')
        return '请先粘贴要拆解的文章或故事'
      }
      /**
       * 画风的取向和用户自己填的那行**并列**送过去，不是二选一、也不覆盖输入框。
       * 选了简笔画却让模型按写实风去切镜头，切出来的每一镜都塞不进画面。
       */
      const preset = getStylePreset(get().style.presetId)
      const hint = [preset.llmHint, styleHint.trim()].filter(Boolean).join('\n')
      set({ busyBreakdown: true, breakdownLabel: '准备中…' })
      const startedAt = performance.now()
      storeAction('storyboard', 'breakdown', {
        原文字数: source.length,
        目标分镜数: targetShots || '(由模型决定)',
        画风: preset.label,
        额外画面取向: styleHint || '(无)',
        替换现有分镜: replace
      })
      try {
        const result = await window.desktop.breakdownStory({
          text: source,
          targetShots: targetShots || undefined,
          defaultDurationSec: DEFAULT_SHOT_SEC,
          styleHint: hint || undefined,
          appearanceRule: preset.appearanceRule || undefined,
          // 把现有角色/场景名带过去，让模型沿用而不是给同一个人再建一条
          knownCharacters: get().characters.map((item) => item.name).filter(Boolean),
          knownScenes: get().scenes.map((item) => item.name).filter(Boolean)
        })
        if (!result.ok) {
          storeFail('storyboard', 'breakdown', undefined, {
            message: result.message,
            failedAt: result.failedAt,
            模型输出开头: result.rawHead
          })
          return result.message
        }
        const incomingShots = result.shots ?? []
        set((state) => {
          // 替换时把旧分镜的图删掉：它们已经没人引用了，留着只会占盘
          if (replace) {
            for (const shot of state.shots) {
              if (shot.requestId) void window.desktop.cancelGenerateImage(shot.requestId)
              for (const path of shotImages(shot)) void window.desktop.dropStoryboardImage(path)
            }
          }
          /**
           * 按名字合并资产，并把新分镜的引用改写到合并后的 id 上。
           * 主进程给「已知角色」重新生成了 id（只传了名字过去），不改写的话
           * 新分镜会挂着一个查不到的 id —— 出的图不像，但界面看不出毛病。
           */
          const people = mergeCharacters(state.characters, result.characters ?? [])
          const places = mergeScenes(state.scenes, result.scenes ?? [])
          const remapped = remapShotEntities(incomingShots, people.idMap, places.idMap)
          const keptShots = replace ? [] : state.shots.filter((shot) => shot.action.trim() || shot.imagePath)
          // seed 偏移在合并后统一重排，否则追加进来的分镜会和现有的撞号
          const shots = [...keptShots, ...remapped].map((shot, index) => ({ ...shot, seedOffset: index }))
          return { characters: people.merged, scenes: places.merged, shots }
        })
        persist()
        storeAction('storyboard', 'breakdown.ok', {
          新增分镜: incomingShots.length,
          现有分镜: get().shots.length,
          角色: get().characters.length,
          场景: get().scenes.length,
          耗时秒: Math.round((performance.now() - startedAt) / 1000)
        })
        return result.message
      } catch (error) {
        storeFail('storyboard', 'breakdown', error, { 原文字数: source.length })
        return error instanceof Error ? `拆解失败：${error.message}` : '拆解失败'
      } finally {
        set({ busyBreakdown: false, breakdownLabel: '' })
      }
    },

    // ──────────────── 角色 ────────────────
    addCharacter: (name = '') => {
      set((state) => ({
        characters: [
          ...state.characters,
          {
            id: uid('char'),
            name,
            appearance: '',
            keyProps: [],
            // 取当前最大偏移 +1，而不是 length：删过之后 length 会和已用偏移撞上
            seedOffset: state.characters.reduce((max, item) => Math.max(max, item.seedOffset ?? 0), -1) + 1,
            status: 'idle' as const
          }
        ]
      }))
      persist()
    },
    updateCharacter: (id, patch) => {
      set((state) => ({
        characters: state.characters.map((item) => (item.id === id ? { ...item, ...patch } : item))
      }))
      persist()
    },
    removeCharacter: (id) => {
      const person = get().characters.find((item) => item.id === id)
      if (!person) {
        storeNoop('storyboard', 'removeCharacter', '找不到该角色', { id })
        return
      }
      if (person.requestId) void window.desktop.cancelGenerateImage(person.requestId)
      if (person.sheetPath) void window.desktop.dropStoryboardImage(person.sheetPath)
      set((state) => ({
        characters: state.characters.filter((item) => item.id !== id),
        // 引用也要清掉，否则分镜会一直挂着一个不存在的角色 id，提示词里少了外观锚点却看不出原因
        shots: state.shots.map((shot) =>
          shot.characterIds.includes(id)
            ? {
              ...shot,
              characterIds: shot.characterIds.filter((item) => item !== id),
              speakerId: shot.speakerId === id ? undefined : shot.speakerId
            }
            : shot
        )
      }))
      storeAction('storyboard', 'removeCharacter', { id, 有定妆图: Boolean(person.sheetPath) })
      persist()
    },
    generateCharacterSheet: async (id, reroll = false) => {
      const person = get().characters.find((item) => item.id === id)
      if (!person || !person.appearance.trim()) {
        storeNoop('storyboard', 'generateCharacterSheet', person ? '外观描述为空' : '找不到该角色', { id })
        return
      }
      const seedOffset = (person.seedOffset ?? 0) + (reroll ? 1 : 0)
      const requestId = uid('sbc')
      const style = get().style
      const prompt = buildCharacterSheetPrompt(person, style.stylePrompt, getStylePreset(style.presetId))
      const seed = characterSeed(style.seed, seedOffset)
      get().updateCharacter(id, { status: 'running', error: undefined, requestId, seedOffset })
      storeAction('storyboard', 'generateCharacterSheet', { id, requestId, seed, 换一张: reroll })
      try {
        const done = await runImage({
          requestId,
          prompt,
          negative: style.negative,
          seed,
          width: sheetSize(),
          height: sheetSize(),
          previousPaths: person.sheetPath ? [person.sheetPath] : []
        })
        if (done.ok) {
          storeAction('storyboard', 'generateCharacterSheet.ok', { id, path: done.paths[0] })
          get().updateCharacter(id, {
            status: 'idle',
            sheetPath: done.paths[0],
            sheetPrompt: prompt,
            requestId: undefined
          })
        } else {
          storeFail('storyboard', 'generateCharacterSheet', undefined, { id, message: done.error })
          get().updateCharacter(id, { status: 'error', error: done.error, requestId: undefined })
        }
      } catch (error) {
        storeFail('storyboard', 'generateCharacterSheet', error, { id })
        get().updateCharacter(id, {
          status: 'error',
          error: error instanceof Error ? error.message : '生成失败',
          requestId: undefined
        })
      }
    },

    // ──────────────── 场景 ────────────────
    addScene: (name = '') => {
      set((state) => ({
        scenes: [
          ...state.scenes,
          {
            id: uid('scene'),
            name,
            setting: '',
            keyProps: [],
            seedOffset: state.scenes.reduce((max, item) => Math.max(max, item.seedOffset ?? 0), -1) + 1,
            status: 'idle' as const
          }
        ]
      }))
      persist()
    },
    updateScene: (id, patch) => {
      set((state) => ({ scenes: state.scenes.map((item) => (item.id === id ? { ...item, ...patch } : item)) }))
      persist()
    },
    removeScene: (id) => {
      const scene = get().scenes.find((item) => item.id === id)
      if (!scene) {
        storeNoop('storyboard', 'removeScene', '找不到该场景', { id })
        return
      }
      if (scene.requestId) void window.desktop.cancelGenerateImage(scene.requestId)
      if (scene.platePath) void window.desktop.dropStoryboardImage(scene.platePath)
      set((state) => ({
        scenes: state.scenes.filter((item) => item.id !== id),
        shots: state.shots.map((shot) => (shot.sceneId === id ? { ...shot, sceneId: undefined } : shot))
      }))
      storeAction('storyboard', 'removeScene', { id, 有定调图: Boolean(scene.platePath) })
      persist()
    },
    generateScenePlate: async (id, reroll = false) => {
      const scene = get().scenes.find((item) => item.id === id)
      if (!scene || !scene.setting.trim()) {
        storeNoop('storyboard', 'generateScenePlate', scene ? '环境描述为空' : '找不到该场景', { id })
        return
      }
      const seedOffset = (scene.seedOffset ?? 0) + (reroll ? 1 : 0)
      const requestId = uid('sbs')
      const style = get().style
      const prompt = buildScenePlatePrompt(scene, style.stylePrompt, getStylePreset(style.presetId))
      const seed = sceneSeed(style.seed, seedOffset)
      get().updateScene(id, { status: 'running', error: undefined, requestId, seedOffset })
      storeAction('storyboard', 'generateScenePlate', { id, requestId, seed, 换一张: reroll })
      try {
        const done = await runImage({
          requestId,
          prompt,
          // 定调图要的是空镜，把人明确排除掉，否则模型总爱往里塞个背影
          negative: [style.negative, 'people, person, human, crowd'].filter(Boolean).join(', '),
          seed,
          width: style.width,
          height: style.height,
          previousPaths: scene.platePath ? [scene.platePath] : []
        })
        if (done.ok) {
          storeAction('storyboard', 'generateScenePlate.ok', { id, path: done.paths[0] })
          get().updateScene(id, {
            status: 'idle',
            platePath: done.paths[0],
            platePrompt: prompt,
            requestId: undefined
          })
        } else {
          storeFail('storyboard', 'generateScenePlate', undefined, { id, message: done.error })
          get().updateScene(id, { status: 'error', error: done.error, requestId: undefined })
        }
      } catch (error) {
        storeFail('storyboard', 'generateScenePlate', error, { id })
        get().updateScene(id, {
          status: 'error',
          error: error instanceof Error ? error.message : '生成失败',
          requestId: undefined
        })
      }
    },

    // ──────────────── 分镜 ────────────────
    addShot: (patch) => {
      set((state) => ({
        shots: [
          ...state.shots,
          {
            id: uid('shot'),
            size: 'medium' as ShotSize,
            move: 'static' as CameraMove,
            action: '',
            characterIds: [],
            durationSec: DEFAULT_SHOT_SEC,
            status: 'idle' as const,
            // 取当前最大偏移 +1，而不是 length：删过分镜后 length 会和已用偏移撞上
            seedOffset: state.shots.reduce((max, item) => Math.max(max, item.seedOffset), -1) + 1,
            ...patch
          }
        ]
      }))
      persist()
    },
    updateShot: (id, patch) => {
      set((state) => ({ shots: state.shots.map((shot) => (shot.id === id ? { ...shot, ...patch } : shot)) }))
      persist()
    },
    removeShot: (id) => {
      const shot = get().shots.find((item) => item.id === id)
      if (!shot) {
        storeNoop('storyboard', 'removeShot', '找不到该分镜', { id })
        return
      }
      // 还在跑就先掐掉，否则进程继续烧显存、跑完还往一个已删的分镜上写结果
      if (shot.requestId) void window.desktop.cancelGenerateImage(shot.requestId)
      // 用户明确删除 → 顺手清掉持久目录里的图，不留孤儿文件。抽卡的候选也要一起删
      for (const path of shotImages(shot)) void window.desktop.dropStoryboardImage(path)
      set((state) => ({ shots: state.shots.filter((item) => item.id !== id) }))
      storeAction('storyboard', 'removeShot', { id, 删图: shotImages(shot).length })
      persist()
    },
    moveShot: (id, delta) => {
      set((state) => {
        const index = state.shots.findIndex((shot) => shot.id === id)
        const next = index + delta
        if (index < 0 || next < 0 || next >= state.shots.length) return state
        const shots = [...state.shots]
        const [item] = shots.splice(index, 1)
        shots.splice(next, 0, item)
        return { shots }
      })
      persist()
    },
    shotPrompt: (id) => {
      const { shots, characters, scenes, style } = get()
      const shot = shots.find((item) => item.id === id)
      if (!shot) return { prompt: '', negative: '', reference: '', referenceFrom: 'none' }
      const context = { characters, scenes, preset: getStylePreset(style.presetId) }
      const reference = pickReferenceImage(shot, { characters, scenes, fallback: style.referenceImage })
      return {
        prompt: buildShotPrompt(shot, { ...context, stylePrompt: style.stylePrompt }),
        negative: buildShotNegative(shot, { ...context, negative: style.negative }),
        reference: reference.path,
        referenceFrom: reference.from
      }
    },
    generateShot: async (id) => {
      const state = get()
      const shot = state.shots.find((item) => item.id === id)
      if (!shot) {
        storeNoop('storyboard', 'generateShot', '找不到该分镜', { id })
        return
      }
      const assembled = get().shotPrompt(id)
      if (!assembled.prompt.trim()) {
        // 「点了生成没反应」：动作和手改提示词都是空的，界面上没有提示
        storeNoop('storyboard', 'generateShot', '提示词拼不出内容（动作为空）', { id })
        return
      }
      const requestId = uid('sb')
      get().updateShot(id, {
        status: 'running',
        error: undefined,
        requestId,
        progress: 0,
        progressLabel: undefined,
        previewUrl: undefined
      })
      const style = state.style
      // 每一镜在基准 seed 上错开，避免全片共享同一个构图骨架
      const seed = shotSeed(style.seed, shot.seedOffset)
      /**
       * 场景定调图当底图：只在用户把强度调上去、且它没有被当成 IP-Adapter 参考图时才用。
       * 同一张图同时走两条通道是浪费，而且两条通道的影响会叠在一起，调参变得没法归因。
       */
      const plate = state.scenes.find((item) => item.id === shot.sceneId)?.platePath
      const useplate = Boolean(plate) && style.scenePlateStrength > 0 && plate !== assembled.reference
      storeAction('storyboard', 'generateShot', {
        id,
        requestId,
        画风: getStylePreset(style.presetId).label,
        景别: shot.size,
        机位: shot.move,
        角色数: shot.characterIds.length,
        提示词长度: assembled.prompt.length,
        手改提示词: Boolean(shot.promptOverride?.trim()),
        modelId: style.modelId || '(引擎默认)',
        尺寸: `${shot.override?.width ?? style.width}x${shot.override?.height ?? style.height}`,
        基准seed: style.seed,
        seed偏移: shot.seedOffset,
        实际seed: seed,
        参考图来源: assembled.referenceFrom,
        用定调图当底图: useplate,
        抽卡数: style.batchCount,
        通道: style.engine,
        lora: style.loraModel || '(无)'
      })
      /**
       * 常驻服务端 + 有参考图 = 必然失败（服务端明确拒绝 IP-Adapter / ControlNet）。
       * 提前记一条，否则用户只看到引擎那句话，不知道是自己换了通道导致的。
       */
      if (style.engine === 'server' && assembled.reference) {
        storeAction('storyboard', 'generateShot.serverNoReference', {
          id,
          参考图来源: assembled.referenceFrom
        })
      }
      try {
        const done = await runImage({
          requestId,
          prompt: assembled.prompt,
          negative: assembled.negative,
          seed,
          width: shot.override?.width ?? style.width,
          height: shot.override?.height ?? style.height,
          referenceImage: assembled.reference,
          initImage: useplate ? plate : undefined,
          strength: useplate ? style.scenePlateStrength : undefined,
          batchCount: style.batchCount,
          // 旧的候选整组换掉：留着会在持久目录里攒一堆没人引用的图
          previousPaths: shot.candidates?.length ? shot.candidates : shot.imagePath ? [shot.imagePath] : []
        })
        if (done.ok) {
          storeAction('storyboard', 'generateShot.ok', { id, 张数: done.paths.length, path: done.paths[0] })
          get().updateShot(id, {
            status: 'idle',
            imagePath: done.paths[0],
            // 只出一张时不留候选数组：界面就不会为一张图画出一排「候选」缩略图
            candidates: done.paths.length > 1 ? done.paths : undefined,
            pickedIndex: done.paths.length > 1 ? 0 : undefined,
            requestId: undefined,
            progress: undefined,
            progressLabel: undefined,
            previewUrl: undefined
          })
        } else {
          // 出图失败的详细原因在主进程 sd 日志里，这里记下是哪个分镜失败的
          storeFail('storyboard', 'generateShot', undefined, { id, message: done.error })
          get().updateShot(id, {
            status: 'error',
            error: done.error,
            requestId: undefined,
            progress: undefined,
            progressLabel: undefined,
            previewUrl: undefined
          })
        }
      } catch (error) {
        storeFail('storyboard', 'generateShot', error, { id, modelId: style.modelId })
        get().updateShot(id, {
          status: 'error',
          error: error instanceof Error ? error.message : '生成失败',
          requestId: undefined,
          progress: undefined,
          progressLabel: undefined,
          previewUrl: undefined
        })
      }
    },
    /**
     * 抽卡挑选：只改 pickedIndex 与 imagePath，**不删掉其它候选**。
     * 删了就没法换回去了，而「挑完发现上一张更好」太常见。
     * 候选会在下次重新生成这一镜时整组清掉。
     */
    pickCandidate: (id, index) => {
      const shot = get().shots.find((item) => item.id === id)
      const path = shot?.candidates?.[index]
      if (!shot || !path) {
        storeNoop('storyboard', 'pickCandidate', '没有这个候选', { id, index })
        return
      }
      storeAction('storyboard', 'pickCandidate', { id, index, path })
      get().updateShot(id, { pickedIndex: index, imagePath: path })
    },
    generateAll: async () => {
      if (get().busyAll) {
        storeNoop('storyboard', 'generateAll', '批量生成已经在跑了')
        return
      }
      const total = get().shots.length
      storeAction('storyboard', 'generateAll', { 分镜数: total })
      cancelAllRequested = false
      set({ busyAll: true })
      const startedAt = performance.now()
      let ran = 0
      try {
        for (const shot of get().shots) {
          // 每镜之间检查一次：取消不必等当前这镜跑完（当前那镜已经被 cancelAll 掐掉了）
          if (cancelAllRequested) {
            storeAction('storyboard', 'generateAll.cancelled', { 已跑: ran, 共: total })
            break
          }
          await get().generateShot(shot.id)
          ran += 1
        }
      } finally {
        const done = get().shots.filter((item) => item.imagePath).length
        storeAction('storyboard', 'generateAll.done', {
          分镜数: total,
          实际跑了: ran,
          已出图: done,
          失败: get().shots.filter((item) => item.status === 'error').length,
          被取消: cancelAllRequested,
          耗时秒: Math.round((performance.now() - startedAt) / 1000)
        })
        cancelAllRequested = false
        set({ busyAll: false })
      }
    },

    cancelShot: (id) => {
      const requestId = get().shots.find((item) => item.id === id)?.requestId
      if (!requestId) {
        storeNoop('storyboard', 'cancelShot', '这一镜没有在跑的请求', { id })
        return
      }
      storeAction('storyboard', 'cancelShot', { id, requestId })
      void window.desktop.cancelGenerateImage(requestId)
    },

    cancelAll: () => {
      // 先立旗，再掐当前那镜 —— 顺序反了的话 generateAll 可能已经进入下一镜
      cancelAllRequested = true
      const running = get().shots.find((item) => item.requestId)
      storeAction('storyboard', 'cancelAll', { 当前镜: running?.id ?? '(无)' })
      if (running?.requestId) void window.desktop.cancelGenerateImage(running.requestId)
    },

    /**
     * 进度只改运行态字段，**不落持久化** ——
     * 采样一秒好几帧，每帧写一次 localStorage 会把主线程拖住。
     */
    setProgress: (id, progress, previewUrl, label) => {
      set((state) => ({
        shots: state.shots.map((shot) =>
          shot.id === id
            ? {
              ...shot,
              progress,
              previewUrl: previewUrl ?? shot.previewUrl,
              progressLabel: label ?? shot.progressLabel
            }
            : shot
        )
      }))
    },
    layoutToTimeline: async () => {
      const shots = get().shots.filter((shot) => shot.imagePath)
      if (!shots.length) {
        storeNoop('storyboard', 'layoutToTimeline', '没有任何已出图的分镜', {
          分镜总数: get().shots.length
        })
        return '还没有生成任何分镜图片'
      }
      /**
       * 一次排版会往时间线里灌几十个片段（图片 + 字幕 + 机位效果 + 转场），
       * 每一步都是独立的 editor action。不开分组的话用户要按几十次 Ctrl+Z 才能退回去，
       * 而且中途任何一次撤销都会留下一半的排版结果。
       */
      beginHistoryGroup(`分镜排版（${shots.length} 个分镜）`)
      try {
        const editor = useEditor.getState()
        const timelineId = editor.project.activeTimelineId
        const timeline = editor.project.timelines.find((item) => item.id === timelineId)
        if (!timeline) {
          storeFail('storyboard', 'layoutToTimeline', undefined, {
            message: '找不到当前时间线',
            timelineId
          })
          return '找不到当前时间线'
        }
        let track = timeline.tracks.find((item) => item.kind === 'video' || item.kind === 'mixed')
        if (!track) {
          storeAction('storyboard', 'layoutToTimeline.addTrack', { 原因: '当前时间线没有视频轨' })
          editor.addTrack('video')
          const nextTimeline = useEditor.getState().project.timelines.find((item) => item.id === timelineId)
          track = nextTimeline?.tracks.find((item) => item.kind === 'video' || item.kind === 'mixed')
        }
        if (!track) {
          storeFail('storyboard', 'layoutToTimeline', undefined, { message: '无法创建视频轨' })
          return '无法创建视频轨'
        }
        const fps = editor.project.fps
        const trackId = track.id
        const layout = get().layout
        /** 当前这条轨上的片段。addAssetToTrack 不返回 clip id，只能靠前后差集找出新片段 */
        const clipsOnTrack = (): Clip[] => {
          const current = useEditor.getState().project.timelines.find((item) => item.id === timelineId)
          return current?.clips.filter((clip) => clip.trackId === trackId) ?? []
        }
        let cursor = 0
        let placed = 0
        let skipped = 0
        let captions = 0
        let effects = 0
        let transitions = 0
        /** 每一镜实际占的区间，用来在交接处放转场 */
        const spans: Array<{ start: number; end: number }> = []
        storeAction('storyboard', 'layoutToTimeline', {
          分镜数: shots.length,
          timelineId,
          trackId,
          fps,
          排字幕: layout.subtitles,
          机位转效果: layout.moveEffects,
          转场: layout.transitionId || '(无)'
        })
        for (const shot of shots) {
          const imported = await window.desktop.importMediaPaths([shot.imagePath as string], fps)
          if (!imported.assets.length) {
            // 图片文件已经被删/移动 → 这个分镜静默丢掉，用户会发现少了几个
            skipped += 1
            storeNoop('storyboard', 'layoutToTimeline', '分镜图片导入失败，已跳过', {
              id: shot.id,
              path: shot.imagePath,
              导入错误: imported.errors.slice(0, 3)
            })
            continue
          }
          useEditor.getState().addAssets(imported.assets)
          const asset = imported.assets[0]
          const before = new Set(clipsOnTrack().map((clip) => clip.id))
          useEditor.getState().addAssetToTrack(asset.id, trackId, cursor, timelineId)
          const clip = clipsOnTrack().find((item) => !before.has(item.id))
          if (!clip) {
            // 轨道被锁、或者被 addAssetToTrack 的种种校验拦下了（status 里有原因）
            skipped += 1
            storeNoop('storyboard', 'layoutToTimeline', '片段没有被放进轨道，已跳过', {
              id: shot.id,
              trackId,
              编辑器状态: useEditor.getState().status
            })
            continue
          }
          /**
           * 按镜头时长定长。
           *
           * 必须事后改：addAssetToTrack 对图片强制 `max(asset.durationFrames, fps*5)`，
           * 也就是不管分镜写了 2 秒还是 8 秒，放进去都是至少 5 秒 ——
           * 这正是以前「排出来每镜都一样长」的原因。
           * 静帧在 trimClip 里属于 procedural（上限 600 秒），拉长缩短都合法。
           */
          const frames = shotFrames(shot.durationSec, fps)
          useEditor.getState().patchClip(clip.id, { outFrame: frames }, timelineId)
          // 起点用引擎实际落点，不是我们请求的 cursor —— unoccupiedStart 可能把它往后挪过
          const start = clip.startFrame
          spans.push({ start, end: start + frames })

          // 对白 → 字幕，起止跟这一镜完全对齐
          if (layout.subtitles && shot.dialogue?.trim()) {
            const added = useEditor.getState().addSubtitleClip({
              text: shot.dialogue.trim(), timelineId,
              startFrame: start,
              durationFrames: frames
            })
            if (added.ok) captions += 1
            else storeNoop('storyboard', 'layoutToTimeline', '字幕没加上', { id: shot.id, 原因: added.message })
          }

          /**
           * 机位 → 视频效果，让静帧动起来。
           *
           * 请求落点是画面所在的那条轨、同一个起点，但 `addEffectToTrack` 现在会**自动避让**
           * （见 store 的 `resolveFxLane`）：那个位置被画面占着，所以效果会被摆到上层叠加轨，
           * 没有空轨就新建一条。分镜是顺序铺的、各镜之间不重叠，所以全部效果会落在同一条
           * 叠加轨上，不会每镜开一条。
           *
           * 仍然要**先放画面、再放效果**：避让是按「这段时间空不空」判的，
           * 画面还没落的话效果会占住主画面轨的位置，反过来把画面挤走。
           */
          if (layout.moveEffects) {
            const effectId = MOVE_EFFECT[shot.move]
            const def = effectId ? effectAssetById(effectId) : undefined
            if (effectId && !def) {
              // 引擎改了 id 就该被发现，而不是静默少一层运动
              storeNoop('storyboard', 'layoutToTimeline', '机位对应的视频效果不存在', {
                id: shot.id,
                机位: shot.move,
                effectId
              })
            } else if (def) {
              useEditor.getState().addEffectToTrack(effectId, trackId, start, timelineId)
              const overlayId = useEditor.getState().selectedClipId
              if (overlayId) {
                // outFrame 和 effect.durationFrames 都要改：前者是片段长度，后者是效果自己的时间基准
                useEditor.getState().patchClip(
                  overlayId,
                  { outFrame: frames, effect: { id: def.id, durationFrames: frames, params: {} } },
                  timelineId
                )
                effects += 1
              }
            }
          }
          cursor = start + frames
          placed += 1
        }

        /**
         * 每两镜的交接点上挂一条转场。
         *
         * 放在最后统一做：转场挂在交接点上，而只有全部画面都排完了，
         * 「交接点」才是最终位置（addTransitionToTrack 会吸附到最近的那个）。
         */
        const transitionId = layout.transitionId.trim()
        if (transitionId && spans.length > 1) {
          if (!transitionAssetById(transitionId)) {
            storeNoop('storyboard', 'layoutToTimeline', '转场 id 不存在，已跳过转场', { transitionId })
          } else {
            for (let at = 0; at < spans.length - 1; at += 1) {
              useEditor.getState().addTransitionToTrack(transitionId, trackId, spans[at].end, timelineId)
              transitions += 1
            }
          }
        }

        storeAction('storyboard', 'layoutToTimeline.done', {
          已排入: placed,
          跳过: skipped,
          字幕: captions,
          效果: effects,
          转场: transitions,
          总帧长: cursor,
          总秒长: Number((cursor / fps).toFixed(2))
        })
        const notes = [
          `已排入 ${placed} 个分镜（${(cursor / fps).toFixed(1)} 秒）`,
          captions ? `${captions} 条字幕` : '',
          effects ? `${effects} 个机位效果` : '',
          transitions ? `${transitions} 个转场` : '',
          skipped ? `跳过 ${skipped} 个` : ''
        ].filter(Boolean)
        return notes.join('，')
      } finally {
        endHistoryGroup()
      }
    },
    reset: () => {
      const { shots, characters, scenes } = get()
      storeAction('storyboard', 'reset', {
        被清空的分镜数: shots.length,
        角色: characters.length,
        场景: scenes.length,
        连带删图:
          shots.reduce((sum, item) => sum + shotImages(item).length, 0) +
          characters.filter((item) => item.sheetPath).length +
          scenes.filter((item) => item.platePath).length
      })
      // 清空是明确动作，把持久目录里那批图一起删掉，不然会一直攒着没人认领
      for (const shot of shots) {
        if (shot.requestId) void window.desktop.cancelGenerateImage(shot.requestId)
        for (const path of shotImages(shot)) void window.desktop.dropStoryboardImage(path)
      }
      for (const person of characters) {
        if (person.requestId) void window.desktop.cancelGenerateImage(person.requestId)
        if (person.sheetPath) void window.desktop.dropStoryboardImage(person.sheetPath)
      }
      for (const scene of scenes) {
        if (scene.requestId) void window.desktop.cancelGenerateImage(scene.requestId)
        if (scene.platePath) void window.desktop.dropStoryboardImage(scene.platePath)
      }
      set({
        title: '同风格故事分镜',
        /**
         * 风格不清：按钮说的是「清空分镜、角色、场景」，画风不在其中。
         *
         * 而且画风现在是一整套互相咬合的设置（风格词、负向词、语序、光线取舍、
         * 拆解口径），重选一次的成本远高于一个字段；清空本来是为了重排分镜，
         * 顺手把用户挑好的画风退回写实风，下一批图会莫名换个样子。
         */
        characters: [],
        scenes: [],
        shots: [firstShot()],
        // 原文不清：清空是为了重新排分镜，把辛苦粘进来的原文也删掉太意外了
        targetShots: 0
      })
      persist()
    },
    captureForProject: () => {
      storyBound = true
      return snapshot()
    },
    restoreForProject: (data, reason) => {
      const raw = data && typeof data === 'object' ? (data as SavedShape) : null
      // 换工程时手上还在跑的出图要掐掉，不然结果会写进下一个工程的分镜里
      for (const item of [...get().shots, ...get().characters, ...get().scenes]) {
        if (item.requestId) void window.desktop.cancelGenerateImage(item.requestId)
      }
      if (raw) {
        storyBound = true
        set({ ...stateOf(migrateSaved(raw)), busyAll: false, busyBreakdown: false, breakdownLabel: '' })
        persist()
        return
      }
      // 存档里没有故事板：升级前的全局故事板交给这个工程（同画布）；归过的换成空白（图不删，可能是别的工程的）
      if (!storyBound && !storyboardIsBlank(get())) {
        storyBound = true
        persist()
        storeAction('storyboard', 'restoreForProject.adoptLegacy', { 原因: reason, 分镜数: get().shots.length })
        return
      }
      storyBound = true
      set({ ...stateOf(null), style: get().style, busyAll: false, busyBreakdown: false, breakdownLabel: '' })
      persist()
    }
  }
})

/**
 * 出图进度 + 采样预览帧、拆解进度：订阅挂在 store 上。
 *
 * 原来挂在故事板面板的 effect 里，面板一关进度就丢了；现在编辑面板在 AI 画布的卡片里，
 * 随选中的节点出现、消失，更不能挂在组件上。和画布共用 canvas:generateProgress 这条通道：
 * 按 requestId 认，不是故事板的请求就不管（画布自己的节点由 InfiniteCanvasPanel 认领）。
 */
if (typeof window !== 'undefined' && window.desktop?.onCanvasImageProgress) {
  window.desktop.onCanvasImageProgress((progress) => {
    const target = useStoryboard.getState().shots.find((shot) => shot.requestId === progress.requestId)
    if (!target) return
    // 主进程给的是文件路径，转 url 是渲染层的事
    const previewUrl = progress.previewPath ? window.desktop.toMediaUrl(progress.previewPath) : undefined
    useStoryboard.getState().setProgress(target.id, progress.ratio, previewUrl, progress.label)
  })
  // 拆解进度：长文按段串着跑，不推进度的话界面会像卡死几分钟
  window.desktop.onStoryBreakdownProgress((progress) => {
    useStoryboard.getState().setBreakdownProgress(`${progress.label}（已得 ${progress.found}）`)
  })
}
