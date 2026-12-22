import {
  API_PROVIDERS,
  MODEL_KIND_FIELD,
  installedModels,
  isLocalProvider,
  modelsOfKind,
  providerReadiness,
  type ApiModelInfo,
  type ApiModelKind,
  type ApiProviderId,
  type ApiSettings
} from './apiSettings'
import { CLOUD_ASR_KINDS } from './asr'
import { CLOUD_IMAGE_PROVIDERS, CLOUD_VIDEO_PROVIDERS, LOCAL_VIDEO_PROVIDERS, cloudImageSpec, videoModelSpec } from './cloudMedia'
import { cloudMusicSpec, CLOUD_MUSIC_PROVIDERS } from './cloudMusic'
import {
  audioCppConvertsVoice,
  audioCppSeparatesStems,
  audioCppUpscalesAudio
} from './localModelPacks'
import { TTS_ENGINES, ttsModelListed } from './tts'

/**
 * 「能力」而不是「模型类别」。
 *
 * ## 为什么要有这一层
 *
 * 之前每个 AI 工具各自决定用什么模型，而且判据都是硬编码的：
 * `generate_voiceover` 写死 `engine: 'local'`、`generate_music` 把 `modelId`
 * 原样传下去、`detect_scenes` 自己跑一套 `pickModel`。三处互不相干，
 * 也都不看「这个模型到底装了没」。
 *
 * 结果就是用户报的那个 bug：这台机器上**一个本地 TTS 模型都没装**
 * （yue 目录里只有 htdemucs / qwen3-forced-aligner / stable-audio-sfx / yue2-3b-q4_0），
 * 而 MiMo 的云 TTS 是配好的 —— 但 `generate_voiceover` 默认 `'local'`，
 * 于是每次配音都撞在「模型目录里没有找到」上。程序手里有可用的路，就是没人去选。
 *
 * 所以把「要干什么」（能力）和「用什么干」（厂商 + 模型）拆开：
 * 能力是固定的九项，每项的可选项由**本机实际状态**算出来（本地看装没装、
 * 云端看密钥配没配），用户可以在设置里对每项钉死一个选择，不钉就自动挑。
 */
export const MODEL_CAPABILITIES = [
  'chat',
  'vision',
  'asr',
  'tts',
  'music',
  'sfx',
  'image',
  'video',
  'matting',
  'separate'
] as const

export type ModelCapability = (typeof MODEL_CAPABILITIES)[number]

export type CapabilityDef = {
  id: ModelCapability
  /** 设置页上的标题 */
  label: string
  /** 这项能力是干什么的、哪些功能会用到它 */
  purpose: string
  /**
   * 满足这项能力的模型类别。
   *
   * `vision` 特殊：它要的是 `chat` 类里**能看图**的那些，所以类别同为 chat，
   * 靠下面的 `needsVision` 再筛一层。
   */
  kinds: ApiModelKind[]
  /** 只要能看图的对话模型（画面理解） */
  needsVision?: boolean
  /**
   * 只要**人声分离**模型。
   *
   * 见 `audioCppSeparatesStems` 的说明：`'voice'` 这个 kind 是「和人声有关的处理」
   * 的大杂烩（分离 / 变声 / 超分 / 音色复刻），单靠 kind 分不开。
   */
  onlyStemSeparation?: boolean
  /**
   * 只在这几家里找。不填 = 所有厂商。
   *
   * 抠像、人声分离这类没有云端对手，钉死在本地引擎上；
   * 反过来对话类没有本地实现（本地引擎不做对话），由 `isLocalProvider` 自然排除。
   */
  providers?: ApiProviderId[]
}

export const CAPABILITY_DEFS: CapabilityDef[] = [
  {
    id: 'chat',
    label: '对话 / 剪辑决策',
    purpose: 'AI 对话窗口的主循环：读时间线、决定怎么剪、调用各种工具。不看图的纯文本活儿也走它。',
    kinds: ['chat']
  },
  {
    id: 'vision',
    label: '画面理解',
    purpose:
      '抽帧看画面定人脸、抓合成帧自检、镜头切分、B-roll 编排。必须是**能看图**的对话模型 —— ' +
      '选到纯文本模型时厂商会整个请求拒掉，而那句报错指不到「换个模型」。',
    kinds: ['chat'],
    needsVision: true
  },
  {
    id: 'asr',
    label: '语音转写',
    purpose: '口播逐字稿与词级时间戳。字幕、气口检测、语境剪辑都靠它。本地 whisper 免费且有词级时间戳。',
    kinds: ['asr']
  },
  {
    id: 'tts',
    label: '配音（TTS）',
    purpose: '文字转语音：旁白、补录漏词、多语言配音。',
    kinds: ['tts', 'voice']
  },
  {
    id: 'music',
    label: '配乐',
    purpose:
      '按歌词与曲风生成背景音乐 / 歌曲。本地 YuE2（audio.cpp），或云端 MiniMax music-3.0 / 2.6（只对历史付费用户开放）/ ' +
      '千问 Fun-Music（见 shared/cloudMusic.ts）。',
    kinds: ['music']
  },
  {
    id: 'sfx',
    label: '音效 / 拟音',
    purpose: '生成转场音、环境音、拟音。',
    kinds: ['sfx'],
    providers: ['yue']
  },
  {
    id: 'image',
    label: '出图（缺素材时生成）',
    purpose:
      '素材不够时生成画面：B-roll 空镜、分镜图、封面底图。' +
      '本地 SD（`canvas:generate` → sdGenerate），或云端：千问 qwen-image 3.0 / 2.0 / 万相 / Z-Image / 可灵（百炼）、' +
      '豆包 Seedream 5.0 Pro / Flash / 5.0 / 4.x、MiniMax image-01（main/cloudImage.ts）。' +
      '只列真的接了接口的云模型（见 shared/cloudMedia.ts 的 cloudImageSpec）。',
    kinds: ['image'],
    providers: ['sd', ...CLOUD_IMAGE_PROVIDERS]
  },
  {
    id: 'video',
    label: '生视频',
    purpose:
      '文生视频 / 图生视频 / 首尾帧 / 参考图生视频：千问万相 3.0 / 2.7 与 HappyHorse、豆包 Seedance 2.5 / 2.0 / 1.x、' +
      'MiniMax H3 / 海螺（main/videoGen.ts），以及本机显卡的 Wan2.1 / Wan2.2 / HunyuanVideo 1.5（stable-diffusion.cpp，main/sdVideo.ts）。' +
      '云端是异步任务，一条几十秒到十几分钟，按秒或按 token 计费；本机的不花钱，8GB / 12GB 显卡几分钟到几十分钟一条。' +
      '本机只列 shared/localVideo.ts 里登记过的模型（LTX-2.x、MiniMax-H3 这类 24GB 级的还没接）。',
    kinds: ['video'],
    providers: [...LOCAL_VIDEO_PROVIDERS, ...CLOUD_VIDEO_PROVIDERS]
  },
  {
    id: 'matting',
    label: 'AI 抠像',
    purpose: '把人物从背景里抠出来。只有本地实现。',
    kinds: ['matting'],
    providers: ['matting']
  },
  {
    id: 'separate',
    label: '人声分离',
    purpose: '把一条混音拆成人声与伴奏（htdemucs 这类）。只有本地 audio.cpp 实现。',
    /**
     * 分离模型的 kind 是 `'voice'`（和音色复刻、变声混在一类），不是 `'music'`。
     * 改造时这里一开始写的是 `['music']`，核对脚本立刻抓到了：
     * 「人声分离自动会用 yue/yue2-3b-q4_0」—— 拿音乐生成模型去做分离。
     * 真正的筛选靠下面的 `onlyStemSeparation`。
     */
    kinds: ['voice'],
    providers: ['yue'],
    onlyStemSeparation: true
  }
]

export function capabilityDef(id: ModelCapability): CapabilityDef | undefined {
  return CAPABILITY_DEFS.find((item) => item.id === id)
}

/**
 * 这家厂商的**这条链路到底接没接**。
 *
 * 光看「有没有这一类的模型」不够 —— 内置目录里列着模型、代码里却没有对应的
 * 接口实现，是这个项目里真实存在过的情况：`TTS_ENGINES` 里有好几家标着
 * `kind: 'unsupported'`（note 写的就是「接口还没接」），而 `shared/asr.ts` 的
 * `CLOUD_ASR_DEDICATED` 也列了一串「这家没有 ASR」。
 *
 * 不做这层过滤，设置页会把那些厂商列成可选项，用户选完一调就失败 ——
 * 而这正是我们要修掉的那类 bug（「界面上能选，选了必然失败」）。
 */
function providerSupportsCapability(cap: ModelCapability, providerId: ApiProviderId): boolean {
  if (cap === 'tts') {
    const engine = TTS_ENGINES.find(
      (item) => item.providerId === providerId || (providerId === 'yue' && item.id === 'local')
    )
    return Boolean(engine) && engine?.kind !== 'unsupported'
  }
  if (cap === 'asr') {
    // 本地两家（whisper / sherpa）各有实现；云端只认 CLOUD_ASR_KINDS 里登记过接口形状的
    if (providerId === 'whisper' || providerId === 'sherpa') return true
    return Boolean(CLOUD_ASR_KINDS[providerId])
  }
  if (cap === 'image') return providerId === 'sd' || CLOUD_IMAGE_PROVIDERS.includes(providerId)
  if (cap === 'video') return LOCAL_VIDEO_PROVIDERS.includes(providerId) || CLOUD_VIDEO_PROVIDERS.includes(providerId)
  if (cap === 'music') return providerId === 'yue' || CLOUD_MUSIC_PROVIDERS.includes(providerId)
  return true
}

/**
 * 这一个模型能不能干这项能力（厂商层面接了之后，再按模型细筛）。
 *
 * 云端出图 / 生视频 / 云配乐只列**接了接口**的模型：目录里列着、但没接的（视频编辑、数字人）
 * 和已经停服的（MiniMax 的 music-*-free）不进候选，免得自动挑选挑中一个发不出去的。
 */
function modelSupportsCapability(cap: ModelCapability, providerId: ApiProviderId, modelId: string): boolean {
  if (cap === 'image' && providerId !== 'sd') return Boolean(cloudImageSpec(providerId, modelId))
  if (cap === 'video') return Boolean(videoModelSpec(providerId, modelId))
  if (cap === 'music' && providerId !== 'yue') return Boolean(cloudMusicSpec(providerId, modelId))
  /**
   * 配音：这三家的目录里混着创建音色用的模型（qwen-voice-enrollment / voice-enrollment）、
   * 实时对话、没接的 CosyVoice WebSocket —— 只认 TTS 引擎表里列了的合成模型（见 ttsModelListed）。
   */
  if (cap === 'tts' && (providerId === 'qwen' || providerId === 'doubao' || providerId === 'minimax')) {
    return ttsModelListed(providerId, modelId)
  }
  // 千问的流式 ASR 是 WebSocket，本软件只接了录音文件识别和 Flash / Realtime 的 HTTP 方式
  if (cap === 'asr' && providerId === 'qwen') return !/streaming/i.test(modelId)
  return true
}

/** 用户对某项能力钉死的选择。两个字段都为空串 = 不钉，自动挑。 */
export type ModelChoice = {
  providerId: string
  modelId: string
}

export const EMPTY_CHOICE: ModelChoice = { providerId: '', modelId: '' }

export type ModelPrefs = Record<ModelCapability, ModelChoice>

export function defaultModelPrefs(): ModelPrefs {
  return Object.fromEntries(MODEL_CAPABILITIES.map((id) => [id, { ...EMPTY_CHOICE }])) as ModelPrefs
}

/**
 * 一个可选项。
 *
 * `ready` 是**本机实际状态**：本地引擎看模型文件在不在，云厂商看密钥配没配。
 * 不 ready 的也返回（而不是过滤掉），因为设置页要把它们列出来并写明原因 ——
 * 只列可用的话，用户会以为「这个软件不支持 MiMo 配音」，而真相是密钥没填。
 */
export type CapabilityOption = {
  /** 稳定 key：`providerId/modelId`。存进设置、也当 <option> 的 value */
  key: string
  providerId: ApiProviderId
  modelId: string
  label: string
  /** 厂商显示名 */
  providerName: string
  local: boolean
  ready: boolean
  /** 不可用的原因；可用时是空串 */
  note: string
  /** 能看图（只有对话模型有意义） */
  vision?: boolean
  /** 这家厂商自己把它钉成了这一类的默认模型（自动挑选时优先） */
  isProviderDefault?: boolean
}

export function choiceKey(providerId: string, modelId: string): string {
  return providerId && modelId ? `${providerId}/${modelId}` : ''
}

export function parseChoiceKey(key: string): ModelChoice {
  const at = key.indexOf('/')
  if (at <= 0) return { ...EMPTY_CHOICE }
  return { providerId: key.slice(0, at), modelId: key.slice(at + 1) }
}

/**
 * TTS 引擎 id ↔ 厂商 id 的换算。
 *
 * `ttsGenerate` 收的是**引擎 id**（`TTS_ENGINES[].id`）而不是厂商 id，
 * 两者大多同名（`mimo` / `doubao` / `openai`），但本地那条是 `'local'` 对
 * 厂商 `'yue'`。不做这层换算，设置里选的「yue / kokoro-tts」传下去会被当成
 * 不存在的引擎 —— 而 `ttsEngineById` 找不到时是静默退回默认引擎的。
 */
export function ttsEngineIdOf(providerId: string): string {
  if (providerId === 'yue') return 'local'
  return providerId
}

export function providerOfTtsEngine(engineId: string): ApiProviderId {
  if (engineId === 'local') return 'yue'
  return engineId as ApiProviderId
}

/**
 * 某项能力在这台机器上有哪些可选项，已装 / 已配置的排在前面。
 *
 * 本地引擎只列**扫到文件**的（`installedModels`）—— 这是和改造前最大的区别：
 * 之前 `TTS_ENGINES` 里那 31 个本地 TTS 是硬编码清单，跟磁盘状态无关，
 * 界面上能选、选了必然失败。现在列表本身就是「能用的」。
 */
export function capabilityOptions(cap: ModelCapability, settings: ApiSettings | null): CapabilityOption[] {
  const def = capabilityDef(cap)
  if (!def || !settings) return []
  const out: CapabilityOption[] = []
  for (const provider of API_PROVIDERS) {
    if (def.providers && !def.providers.includes(provider.id)) continue
    // 这条链路没接的厂商直接不列（见 providerSupportsCapability）
    if (!providerSupportsCapability(cap, provider.id)) continue
    const config = settings.providers[provider.id]
    if (!config) continue
    const local = isLocalProvider(provider.id)
    /**
     * 对话类能力（chat / vision）跳过本地引擎：whisper / audio.cpp / SD / 抠像
     * 都不做对话。不跳的话下拉里会冒出一堆「本地 · 未装」的噪音。
     */
    if (local && (cap === 'chat' || cap === 'vision')) continue
    const readiness = providerReadiness(config)
    const models = config.models ?? []
    /**
     * 本地：只要真装了的。云端：按类别取目录里的（云模型没有「装」这回事，
     * 有密钥就能用；模型清单来自厂商 `/models` 或内置目录）。
     */
    const candidates: ApiModelInfo[] = local
      ? def.kinds.flatMap((kind) => installedModels(models, kind))
      : def.kinds.flatMap((kind) => modelsOfKind(models, kind))
    /**
     * 这家厂商为这几类各自钉的「默认模型」。
     *
     * 用它来给自动挑选排序 —— 不这么做的话排在最前的是**模型数组里的第一个**，
     * 而那个顺序是 `mergeLiveAndCatalog` 按 `id.localeCompare` 排出来的。
     * 实测后果：MiMo 的配音自动挑中了 `mimo-v2-tts`，而 V2 整代已经下线，
     * 正确的是 `mimo-v2.5-tts`（也正是这家 `defaultTtsModel` 的值）。
     * 默认字段是照官方文档维护的，比字典序可信得多。
     */
    const preferredIds = new Set(
      def.kinds
        .map((kind) => config.fields?.[MODEL_KIND_FIELD[kind]]?.trim())
        .filter((item): item is string => Boolean(item))
    )
    for (const model of candidates) {
      if (def.needsVision && model.vision === false) continue
      if (def.onlyStemSeparation && !audioCppSeparatesStems(model.id)) continue
      if (!modelSupportsCapability(cap, provider.id, model.id)) continue
      /**
       * 「配音」要排掉不合成语音的那些。
       *
       * `kinds` 里带了 `'voice'` 是为了收云端的音色复刻 / 音色设计模型
       * （`mimo-v2.5-tts-voiceclone` 确实是用来合成语音的）。但本地那个 kind 里
       * 还混着分离、变声、超分 —— 核对脚本抓到过「配音自动挑中 yue/htdemucs」，
       * 也就是拿分离模型去合成语音。
       */
      if (
        cap === 'tts' &&
        (audioCppSeparatesStems(model.id) ||
          audioCppConvertsVoice(model.id) ||
          audioCppUpscalesAudio(model.id))
      ) {
        continue
      }
      /**
       * `vision === undefined` 表示「不确定」（见 apiSettings 的 inferVision）。
       * 画面理解这项能力上要放它过 —— 一律挡掉会把厂商新上线、清单里还没标注的
       * 模型全部劝退，而那些往往正是能看图的。
       */
      const ready = local ? true : readiness.ready
      const note = local ? '' : readiness.note
      out.push({
        key: choiceKey(provider.id, model.id),
        providerId: provider.id,
        modelId: model.id,
        label: model.name || model.id,
        providerName: provider.name,
        local,
        ready,
        note,
        vision: model.vision,
        isProviderDefault: preferredIds.has(model.id)
      })
    }
  }
  /**
   * 排序 = 自动挑选的优先级。三层，从粗到细：
   * ① 可用的在前（不可用的只是给设置页展示原因）；
   * ② 本地在前（免费、不出网、不受限流）；
   * ③ 同组内，这家厂商自己钉的默认模型在前（比字典序可信，见 preferredIds 的说明）。
   */
  const rank = (item: CapabilityOption): number =>
    (item.ready ? 0 : 4) + (item.local ? 0 : 2) + (item.isProviderDefault ? 0 : 1)
  return out
    .map((item, index) => ({ item, index }))
    // 稳定排序：同 rank 保持进入顺序（也就是 API_PROVIDERS 的注册顺序）
    .sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index)
    .map((entry) => entry.item)
}

/** 这个结果是怎么来的，写进工具返回给 AI 看 */
export type CapabilitySource = '调用方指定' | '设置里指定' | '自动挑选'

export type CapabilityResolution =
  | {
    ok: true
    providerId: ApiProviderId
    modelId: string
    source: CapabilitySource
    local: boolean
    /** TTS 用：传给 ttsGenerate 的 engine 值 */
    engineId: string
  }
  | {
    ok: false
    message: string
    /** 当前能用的选项，直接报给 AI / 用户，省一次来回 */
    available: string[]
  }

/**
 * 定下这次到底用哪个模型。
 *
 * 优先级：**调用方显式指定 > 设置里钉死的 > 自动挑第一个可用的**。
 *
 * 显式指定但那个模型不可用时**直接失败**，并把可用清单一起回报 ——
 * 不静默换一个。静默换的话 AI 会以为自己那次指定生效了，
 * 下一轮还照原样传，而用户看到的是「我明明选了 A，出来的是 B」。
 */
export function resolveCapability(
  cap: ModelCapability,
  settings: ApiSettings | null,
  prefs: ModelPrefs | null,
  requested?: { providerId?: string; modelId?: string }
): CapabilityResolution {
  const def = capabilityDef(cap)
  const options = capabilityOptions(cap, settings)
  const usable = options.filter((item) => item.ready)
  const describe = (item: CapabilityOption): string =>
    `${item.providerId}/${item.modelId}（${item.local ? '本地' : item.providerName}）`
  const available = usable.map(describe)

  const wantedModel = requested?.modelId?.trim() ?? ''
  const wantedProvider = requested?.providerId?.trim() ?? ''
  const pick = (item: CapabilityOption, source: CapabilitySource): CapabilityResolution => ({
    ok: true,
    providerId: item.providerId,
    modelId: item.modelId,
    source,
    local: item.local,
    engineId: ttsEngineIdOf(item.providerId)
  })

  if (wantedModel) {
    // 只给了模型没给厂商也能认：模型 id 在这台机器上通常是唯一的
    const hit = usable.find(
      (item) => item.modelId === wantedModel && (!wantedProvider || item.providerId === wantedProvider)
    )
    if (hit) return pick(hit, '调用方指定')
    const known = options.find((item) => item.modelId === wantedModel)
    return {
      ok: false,
      message: known
        ? `「${wantedModel}」现在不能用：${known.local ? '模型文件没装（先 install_model）' : known.note || '这个厂商还没配好'}。` +
        (available.length ? `现在能用的是：${available.join('、')}` : '这项能力现在一个可用的都没有。')
        : `没有名为「${wantedModel}」的${def?.label ?? cap}模型。` +
        (available.length
          ? `现在能用的是：${available.join('、')}`
          : '这项能力现在一个可用的都没有 —— 本地模型没装、云厂商也没配好。'),
      available
    }
  }

  const saved = prefs?.[cap]
  if (saved?.modelId) {
    const hit = usable.find(
      (item) => item.modelId === saved.modelId && (!saved.providerId || item.providerId === saved.providerId)
    )
    if (hit) return pick(hit, '设置里指定')
    /**
     * 设置里钉的那个现在不可用（模型被删了、密钥被清了）——**不报错，退回自动挑**。
     *
     * 和「调用方显式指定」相反：那是本轮的明确意图，静默换掉会误导；
     * 而设置里的是很久以前定的默认值，为一个过期的默认值把功能整个堵死不合理。
     * 但要在返回里说清用的不是设置里那个（下面 source 会是「自动挑选」）。
     */
  }

  if (usable.length) return pick(usable[0] as CapabilityOption, '自动挑选')
  return {
    ok: false,
    message:
      `这台机器上没有可用的${def?.label ?? cap}模型：` +
      (options.length
        ? `${options.length} 个候选全都不可用（本地的没装、云端的没配密钥）。` +
        '本地模型用 install_model 装，云厂商去「菜单栏 → API 配置」填密钥。'
        : '连候选都没有，可能是厂商配置整个空着。'),
    available: []
  }
}
