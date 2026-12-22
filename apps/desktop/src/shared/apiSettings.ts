import { QWEN_CUSTOM } from './qwenCustomVoice'
import { LLAMA_CATALOG, LLAMA_TIER_LABEL } from './llamaCatalog'
export const API_PROVIDER_IDS = [
  'whisper',
  'sherpa',
  'matting',
  'sd',
  'yue',
  'llama',
  'lipsync',
  'audiounderstand',
  'openai',
  'claude',
  'gemini',
  'grok',
  'qwen',
  'hunyuan',
  'doubao',
  'kling',
  'kimi',
  'deepseek',
  'mimo',
  'minimax',
  'glm'
] as const

export type ApiProviderId = (typeof API_PROVIDER_IDS)[number]

export const LOCAL_PROVIDER_IDS = ['whisper', 'sherpa', 'matting', 'sd', 'yue', 'llama', 'lipsync', 'audiounderstand'] as const

export function isLocalProvider(id: ApiProviderId): id is (typeof LOCAL_PROVIDER_IDS)[number] {
  return (LOCAL_PROVIDER_IDS as readonly string[]).includes(id)
}
/**
 * 能不能拿来对话（AI 剪辑 / 动效设计 / 对话窗口的厂商下拉）：云端大模型，加上本机 llama.cpp。
 * 其余本地引擎（转写、出图、音频）不会聊天。
 */
export function isChatProvider(def: { id: ApiProviderId; kind?: 'cloud' | 'local' }): boolean {
  return def.kind !== 'local' || def.id === 'llama'
}

export type ApiFieldKind = 'text' | 'password' | 'select' | 'url' | 'path'

export type ApiFieldOption = { value: string; label: string }

export type ApiFieldDef = {
  key: string
  label: string
  kind: ApiFieldKind
  hint?: string
  placeholder?: string
  options?: ApiFieldOption[]
  secret?: boolean
  required?: boolean
  pathKind?: 'file' | 'directory'
}

export type ApiProviderDef = {
  id: ApiProviderId
  name: string
  group: string
  subtitle: string
  consoleUrl: string
  envKey: string
  fields: ApiFieldDef[]
  kind?: 'cloud' | 'local'
  linkLabel?: string
}

export type ApiProviderConfig = {
  enabled: boolean
  fields: Record<string, string>
  models: ApiModelInfo[]
  modelsFetchedAt?: string
  modelsSource?: 'live' | 'catalog'
}

export type ApiSettings = {
  version: 1
  defaultProvider: ApiProviderId
  providers: Record<ApiProviderId, ApiProviderConfig>
}

export type ApiTestResult = {
  ok: boolean
  message: string
}

export const API_MODEL_KINDS = [
  'chat',
  'image',
  'video',
  'music',
  /**
   * 音效 / 拟音。
   *
   * 单列一类而不是塞进 `music` 或 `voice`：这三个模型（Stable Audio SFX、ControlFoley、
   * MiDashengLM-Gen）既不写歌也不说话，参数键也和音乐模型完全不同（见 shared/sfxAudio.ts）。
   * 之前它们一半被标成 `voice`、另一半被 `audioCppKindOf` 判成 `music`，
   * 结果是「没下载时出现在声音组、下载完跳到音乐组」，还会混进音乐生成页的模型下拉。
   */
  'sfx',
  'asr',
  'tts',
  'voice',
  'embedding',
  '3d',
  'matting'
] as const

export type ApiModelKind = (typeof API_MODEL_KINDS)[number]

/** 模型跑通还需要哪些配套文件（文本编码器 / VAE / CLIP…） */
export type ApiModelRequirement = {
  /** 角色：扩散模型 / 文本编码器 / VAE / 图像编码器 / 视觉投影 */
  role: string
  fileName: string
  /** 本机是否已经有这个文件 */
  present?: boolean
}

export type ApiModelInfo = {
  id: string
  name: string
  kind: ApiModelKind
  ownedBy?: string
  vram?: number
  license?: string
  note?: string
  /**
   * 能不能接受图片输入（多模态理解）。
   *
   * 这不是可选的锦上添花：AI 剪辑要抽帧看画面、动效设计要渲染出来自己核对，
   * 选到不支持图片的模型时厂商会直接拒掉整个请求（MiMo 返回
   * `404 No endpoints found that support image input`），而那条报文完全指不到
   * 「换个模型就行」。有这个标记才能在下拉里提前说清楚。
   */
  vision?: boolean
  /**
   * 上下文窗口（token）。
   *
   * 用来决定一次能塞多少张图 —— 镜头切分要把一条长素材的几百帧送进去，
   * 而**能一批送完就别分批**：分批之后模型看不到全局，压在批边界上的那次镜头切换
   * 两边都看不全。1M 窗口的模型能一次吃下 600 帧（约 18 万 token），
   * 256K 的就得切两批。写死一个批大小会让前者白白降质。
   */
  contextTokens?: number
  /** 依赖清单（主要是图像/视频生成这类多组件模型） */
  requires?: ApiModelRequirement[]
  /** 这个文件在哪个目录找到的（对齐 ComfyUI 的类目：checkpoints / unet / vae / text_encoders / loras …） */
  folder?: string
}

/** 配套文件（VAE / 文本编码器 / LoRA…）：在列表里展示但不可当主模型选 */
export function isComponentModel(model: ApiModelInfo): boolean {
  return model.ownedBy === 'component'
}

/**
 * 这个模型**文件真的在本机磁盘上**吗。
 *
 * ## 为什么必须有这个函数
 *
 * `ApiProviderConfig.models` 是「实扫结果 + 内置目录」合并后的清单
 * （见 {@link mergeLiveAndCatalog}）：本地引擎那几家动辄三十几条，其中绝大多数
 * 只是「官方有这个模型、你可以下」，磁盘上并不存在。两者唯一的区别就是
 * 实扫出来的条目带 `ownedBy: 'installed'`。
 *
 * 之前这个判据是散在各个组件里的字面量 `model.ownedBy === 'installed'`
 * （ApiSettingsDialog、MusicModelDownload、SfxGenerateView 各写一份），
 * 而**喂给 AI 的那一处漏了**：`probeEnvironment` 直接把整个 `models` 数组
 * 当成「已装模型」报给模型。于是 AI 从一份 33 条的清单里挑了个没下载的
 * （`minimax-h3-audiocpp`）去配音，拿到「模型目录里没有找到」——
 * 而它看到的那份清单标题明明写着「已装模型」。
 *
 * 做成函数就是为了让这个判据只有一处、谁都能用。
 */
export function isInstalledModel(model: ApiModelInfo): boolean {
  return model.ownedBy === 'installed'
}

/**
 * 真正可用的本机模型：文件在磁盘上、且不是配套文件。
 *
 * `kind` 传了就只要那一类 —— 配音要 `'tts'`、配乐要 `'music'`。
 * 不按类过滤的话「已装模型」里会混进 htdemucs（人声分离）这种跟当前任务无关的条目，
 * 而 AI 只会看列表第一条。
 */
export function installedModels(models: ApiModelInfo[], kind?: ApiModelKind): ApiModelInfo[] {
  return models.filter(
    (item) =>
      isInstalledModel(item) &&
      !isComponentModel(item) &&
      // 扫出来的配套文件 id 带 `component:` 前缀，ownedBy 也是 component；两条都挡一下
      !item.id.startsWith('component:') &&
      item.kind !== 'embedding' &&
      (kind ? item.kind === kind : true)
  )
}

export type ApiModelListResult = {
  ok: boolean
  message: string
  source: 'live' | 'catalog'
  fetchedAt: string
  models: ApiModelInfo[]
}

export const MODEL_KIND_LABELS: Record<ApiModelKind, string> = {
  chat: '对话 / 文本',
  image: '图像生成',
  video: '视频生成',
  music: '歌曲 / 音乐',
  sfx: '音效 / 拟音',
  asr: '语音识别 ASR',
  tts: '语音合成 TTS',
  voice: '声音复刻 / 实时语音',
  embedding: '向量化',
  '3d': '3D 生成',
  matting: 'AI 抠像'
}

export const MODEL_KIND_FIELD: Record<ApiModelKind, string> = {
  chat: 'defaultModel',
  image: 'defaultImageModel',
  video: 'defaultVideoModel',
  music: 'defaultMusicModel',
  sfx: 'defaultSfxModel',
  asr: 'defaultAsrModel',
  tts: 'defaultTtsModel',
  voice: 'defaultVoiceModel',
  embedding: 'defaultEmbeddingModel',
  '3d': 'default3dModel',
  matting: 'defaultMattingModel'
}

const DEFAULT_FIELD_KEYS = new Set(Object.values(MODEL_KIND_FIELD))

export function isDefaultModelField(key: string): boolean {
  return DEFAULT_FIELD_KEYS.has(key)
}

export function inferModelKind(id: string, hinted?: string): ApiModelKind {
  if (hinted && API_MODEL_KINDS.includes(hinted as ApiModelKind)) return hinted as ApiModelKind
  const s = id.toLowerCase()
  if (/(birefnet|modnet|isnet|u2net|silueta|matting|portrait-onnx)/.test(s)) return 'matting'
  if (/(seed3d|hyper3d|hitem3d|hy-3d|hy-world)/.test(s)) return '3d'
  if (/embedding/.test(s)) return 'embedding'
  // MiniMax 的 music-2.6 / -free / music-cover / music-3.0 都是 music- 开头（原来只认 music-2.x，翻唱和 3.0 被认成对话）
  if (/(fun-music|(^|\/)music-)/.test(s)) return 'music'
  if (/(voice-enrollment|voice-design|voiceclone|voicedesign|seed-icl|glm-tts-clone|qwen-voice|wand-dubbing)/.test(s)) {
    return 'voice'
  }
  if (/(gpt-realtime|gpt-audio)/.test(s)) return 'voice'
  if (
    /(whisper|fun-asr|funasr|paraformer|sense-voice|sense_voice|zipformer|telespeech|moonshine|parakeet|fire-red|firered|glm-asr|transcribe|seedasr|bigasr|mimo-v2\.5-asr|mimo-v2-.*asr|qwen-audio.*asr|qwen3-asr|hy-asr|wand-asr|silero)/.test(
      s
    )
  ) {
    return 'asr'
  }
  if (/(tts|speech-|cosyvoice|seed-tts|glm-tts|mimo-v2\.5-tts|mimo-v2-tts|kokoro|matcha|vits-|zipvoice|piper)/.test(s)) {
    return 'tts'
  }
  if (/(qwen-audio.*realtime|omni-plus-realtime|glm-realtime|live-preview|native-audio|live-translate)/.test(s)) {
    return 'voice'
  }
  if (/lyria/.test(s)) return 'music'
  if (/(yue2|yue-|audiocpp)/.test(s)) return 'music'
  if (/(wan2|wan_?2|t2v|i2v|flf2v|vace|ti2v|ltx-?2|ltx2|hunyuan.?video|minimax.?h3|lingbot|animatediff)/.test(s)) {
    return 'video'
  }
  if (
    /(^sd[-_]?\d|sdxl|sd_xl|sd-turbo|sd_turbo|stable-diffusion|v1-5|dreamshaper|realistic.?vision|openjourney|analog-diffusion|ssd-1b|segmind-vega|sdxs|sd35|sd3\.5|flux|schnell|kontext|qwen-image|qwen_image|chroma|z-image|z_image|ovis|hidream|boogu|krea|mage-flow|longcat|ernie-image|^anima|^lens|sefi|sensenova|ideogram|minit2i|taesd|\.safetensors|\.ckpt|\.gguf)/.test(
      s
    )
  ) {
    return 'image'
  }
  if (
    /(seedream|dall-e|gpt-image|qwen-image|z-image|image-01|cogview|glm-image|glm-ocr|imagine-image|kling.*image|wan2[.-]\d+-image|imagen|flash-image|flash-lite-image|pro-image|hy-image|hunyuan-image)/.test(
      s
    )
  ) {
    return 'image'
  }
  if (
    /(seedance|sora|hailuo|kling|cogvideox|vidu|imagine-video|happyhorse|wan[23][.-]|animate|i2v|t2v|r2v|videoedit|video-o1|minimax-h3|veo-|gemini-omni|hy-video|yt-video|hunyuan-video)/.test(
      s
    )
  ) {
    return 'video'
  }
  /**
   * 本地推理引擎常见家族（来自 库\ai程序 里 LocalAI 的 gallery 与 ComfyUI 的 models 分类）：
   * 这些名字里没有 "tts/asr/video" 之类的关键词，靠上面的规则会掉进 chat，这里补齐。
   */
  if (/(sherpa-onnx-vad|silero-vad|vad-)/.test(s)) return 'asr'
  if (/(pocket-tts|parler-tts|supertonic|kokoros|vibevoice|sherpa-onnx-tts|matcha-tts)/.test(s)) return 'tts'
  if (/(bge-|bge_|sentencetransformers|colbert|reranker|embed)/.test(s)) return 'embedding'
  if (/(trellis|hunyuan3d|triposg|instantmesh|mesh-?gen)/.test(s)) return '3d'
  if (/(audioldm|ace-?step|stable-?audio|audio-?gen|musicgen)/.test(s)) return 'music'
  if (
    /(wan-ggml|ltx-ggml|sd-ggml|z-image-ggml|flux-ggml|qwen-image-ggml|diffusion_models|stablediffusion\d*|sd_?ggml)/.test(
      s
    )
  ) {
    return /ltx|wan/.test(s) ? 'video' : 'image'
  }
  return 'chat'
}

/**
 * 按模型 ID 推断「这个模型能不能看图」。
 *
 * 返回值是**三态**，不是布尔：
 * - `true`      官方文档明写支持图片输入
 * - `false`     官方文档明写不支持（这一家有视觉分支，但这个型号不在其中）
 * - `undefined` 拿不准
 *
 * `undefined` 必须和 `false` 区别对待。消费方只能在 `false` 时说「不能看图」，
 * `undefined` 时闭嘴。猜错的代价不对称：把能看图的说成不能，用户会去换掉一个
 * 本来就好用的模型，而且换了还是一样，没有出路。
 *
 * ## 为什么只认 MiMo 一家
 *
 * 靠名字判断视觉能力在别家根本不成立，随手就是一堆反例（依据 `库\模型api`
 * 各厂商官方文档）：
 * - 豆包能看图的是 `doubao-seed-1-6/1-8/2-0` 全系，**名字里既没有 vl 也没有
 *   vision**；偏偏 `doubao-seed-translation-*`、`doubao-seed-character-*` 同样以
 *   `doubao-seed-` 开头却是纯文本，而 `doubao-1-5-vision-pro-32k-250115` 名字里
 *   有 vision 却只支持图片、不支持视频。
 * - 千问主力 `qwen3.7-max` / `qwen3.6-plus` / `qwen3.5-flash` 都支持图像输入，
 *   名字里没有 `vl`；而 `moonshot-v1-8k`、`deepseek-v4-pro` 里的那个 `v`
 *   只是版本号，用 `v` 去匹配会大面积误判。
 * - Kimi 官方的图片理解示例用的是 `kimi-k2.6`，名字里没有 vision。
 * - OpenAI 的 `gpt-4o-transcribe`、`gpt-4o-mini-tts` 顶着 gpt-4o 的名头，
 *   其实是语音转写和语音合成。
 *
 * 所以别家一律返回 `undefined`，把答案让给两个更可靠的来源：内置目录
 * {@link FALLBACK_MODELS}（照官方文档逐条标注），以及厂商自己的能力字段
 * （Kimi `/v1/models` 的 `supports_image_in`、Grok `/v1/language-models` 的
 * `input_modalities`）。等哪家的命名规律真站得住脚，再往这里加。
 *
 * @param kind 已判定的模型类别。只有对话模型才谈得上「能不能看图」，
 *   传进来能挡掉 `mimo-v2.5-asr` 这类同前缀的语音模型。
 */
export function inferVision(id: string, kind?: ApiModelKind): boolean | undefined {
  if (kind && kind !== 'chat') return undefined
  const s = id.toLowerCase()

  /**
   * 小米 MiMo。**必须按版本分界，因为命名规律在 V2.6 变过一次。**
   *
   * 官方《图片理解》《视频理解》《音频理解》三篇的支持名单是同四个：
   * `mimo-v2.6-pro`、`mimo-v2.6-flash`、`mimo-v2.6-pro-ultraspeed`、`mimo-v2.5`。
   *
   * - **V2.6 起全系原生全模态**。Pro 内建 681M 参数的视觉编码器与专用音频编码器，
   *   不是在文本模型上外挂视觉适配器。三个型号上下文都是 1M。
   * - **V2.5 则只有 Omni 档收图**：`mimo-v2.5` 可以，而 `mimo-v2.5-pro` 的能力栏里
   *   **没有「全模态理解」**，发图会被整个请求拒掉并回
   *   `404 No endpoints found that support image input`。
   * - V2 整代已下线，这里保留判断只为认出用户配置里可能残留的旧 id。
   *
   * 所以「名字里有 pro 就是纯文本」这条规律**只在 V2.5 及以前成立**，
   * 照搬到 V2.6 会把用户选的 `mimo-v2.6-pro` 误判成不能看图 —— 而误判的代价是
   * 红字劝他换模型，换了还是一样。这也是这个函数为什么不敢对别家下结论。
   */
  if (/^mimo-v\d/.test(s)) {
    const version = mimoVersion(s)
    // V2.6 及以后：全系全模态，Pro / Flash / UltraSpeed 一律收图
    if (version !== undefined && version >= MIMO_OMNIMODAL_SINCE) return true
    // Omni 是 V2.6 之前的视觉分支名
    if (/omni/.test(s)) return true
    // V2.5 及以前的 Pro / Flash 确实没有全模态
    if (version !== undefined && /-(pro|flash)(-|$)/.test(s)) return false
    // 裸版本号在 V2.5 是 Omni 档：`mimo-v2.5` 本身即全模态、1M 上下文
    if (/^mimo-v2\.5$/.test(s)) return true
    /**
     * 版本号都认不出来的型号留 `undefined`。
     * 说 true 会让用户白传几十兆图片再吃 404，说 false 会把可能好用的新型号
     * 劝退，都不如老实承认不知道。
     */
    return undefined
  }

  return undefined
}

/**
 * MiMo 从哪个版本起全系原生全模态。用 `主版本 * 100 + 次版本` 编码，所以 2.6 → 206。
 *
 * 这么编码是为了避开浮点比较，也为了让 `mimo-v2.20` 这种两位次版本号排在
 * `mimo-v2.6` 之后（按字符串比 "2.20" < "2.6"，按段数值比才对）。
 */
const MIMO_OMNIMODAL_SINCE = 206

/**
 * 从 MiMo 模型 id 里取出版本号，编码成 `主版本 * 100 + 次版本`。
 *
 * `mimo-v2.6-pro` → 206，`mimo-v2.5` → 205，`mimo-v2-omni` → 200。
 * 认不出来返回 `undefined`，调用方据此走「不确定」分支。
 */
function mimoVersion(id: string): number | undefined {
  const matched = /^mimo-v(\d+)(?:\.(\d+))?/.exec(id)
  if (!matched) return undefined
  const major = Number(matched[1])
  if (!Number.isFinite(major)) return undefined
  const minor = matched[2] === undefined ? 0 : Number(matched[2])
  return major * 100 + (Number.isFinite(minor) ? minor : 0)
}

export function normalizeModel(item: Partial<ApiModelInfo> & { id: string }): ApiModelInfo {
  const kind = inferModelKind(item.id, item.kind)
  return {
    id: item.id,
    name: item.name || item.id,
    kind,
    ownedBy: item.ownedBy,
    vram: typeof item.vram === 'number' ? item.vram : undefined,
    license: item.license,
    note: item.note,
    requires: item.requires,
    folder: item.folder,
    /**
     * `vision` 与 `contextTokens` 必须留住，而且要能按模型名推断。
     *
     * 这两项原来在这里**被整个丢掉**，后果很具体：动效设计窗口判断
     * 「这个模型能不能看图」读的就是 `info.vision`，丢了之后恒为 undefined，
     * 于是**选中真正支持视觉的 Omni 模型也会被红字判成「不能看图」** ——
     * 而那条提示还会建议用户去换模型，换了也一样。
     *
     * 显式给了就用显式的（内置清单按官方文档标注过）；没给就按模型名推断，
     * 这样厂商上线新模型（例如 mimo-v2.6-omni）不用等我们更新清单也能认出来。
     */
    vision: item.vision ?? inferVision(item.id, kind),
    contextTokens: item.contextTokens
  }
}

export function mergeLiveAndCatalog(live: ApiModelInfo[], catalog: ApiModelInfo[]): ApiModelInfo[] {
  const map = new Map<string, ApiModelInfo>()
  for (const model of catalog) map.set(model.id, normalizeModel(model))
  for (const model of live) {
    const existing = map.get(model.id)
    const kind =
      existing && existing.kind !== 'chat' ? existing.kind : inferModelKind(model.id, model.kind)
    map.set(model.id, {
      id: model.id,
      name: model.name && model.name !== model.id ? model.name : existing?.name || model.name || model.id,
      kind,
      ownedBy: model.ownedBy || existing?.ownedBy,
      vram: model.vram ?? existing?.vram,
      license: model.license ?? existing?.license,
      note: model.note ?? existing?.note,
      /**
       * 实扫得到的这两项必须留住。
       *
       * 之前这里手工拼新对象时漏了它们，于是：
       * - `folder`：API 配置弹窗里「这文件在哪个目录找到的」对已装模型永远不显示，
       *   目录放错了也看不出来；
       * - `requires`：依赖清单退回按家族「应该需要什么」，
       *   而带 present 状态的对勾（到底齐没齐）从来没生效过。
       */
      requires: model.requires ?? existing?.requires,
      folder: model.folder ?? existing?.folder,
      /**
       * 同样不能丢（见 {@link normalizeModel} 里的说明）。
       *
       * 优先级：实扫结果 > 内置清单 > 按名字推断。内置清单是照官方文档标的，
       * 比推断准；推断只负责接住清单里还没有的新模型。
       */
      vision: model.vision ?? existing?.vision ?? inferVision(model.id, kind),
      contextTokens: model.contextTokens ?? existing?.contextTokens
    })
  }
  return [...map.values()].sort((left, right) => {
    const kindDelta = API_MODEL_KINDS.indexOf(left.kind) - API_MODEL_KINDS.indexOf(right.kind)
    return kindDelta !== 0 ? kindDelta : left.id.localeCompare(right.id)
  })
}

export function modelsOfKind(models: ApiModelInfo[], kind: ApiModelKind): ApiModelInfo[] {
  return models.filter((item) => item.kind === kind)
}

/** 这个厂商有没有填过密钥（字段名里带 key / token / secret 的那些）。 */
export function providerHasKey(config: ApiProviderConfig | undefined): boolean {
  if (!config) return false
  // 本机 llama.cpp 不要密钥（能不能用看模型装没装、引擎找不找得到）
  if (config.fields.chatRuntime === 'llama.cpp') return true
  return Object.entries(config.fields).some(
    ([key, value]) => /key|token|secret/i.test(key) && String(value ?? '').trim().length > 0
  )
}

/**
 * 「这个厂商现在能不能直接用」以及不能用的**一句话原因**。
 *
 * 抽出来是因为三处要用同一套判断：AI 剪辑面板、动效设计面板的发送门禁，
 * 以及那两处的厂商下拉框。下拉框原来只按 `kind !== 'local'` 过滤、
 * **完全不看配置状态**，于是能选到一个没启用的厂商，选完面板才说
 * 「『小米 MiMo』在 API 配置里是关闭状态，发不出去」—— 用户已经踩过一次。
 */
export function providerReadiness(config: ApiProviderConfig | undefined): {
  ready: boolean
  /** 不能用的原因；能用时是空串 */
  note: string
} {
  if (!config) return { ready: false, note: '未配置' }
  if (!config.enabled) return { ready: false, note: '未启用' }
  if (!providerHasKey(config)) return { ready: false, note: '缺密钥' }
  return { ready: true, note: '' }
}

export function kindsInModels(models: ApiModelInfo[]): ApiModelKind[] {
  return API_MODEL_KINDS.filter((kind) => models.some((item) => item.kind === kind))
}

const QWEN_REGIONS: ApiFieldOption[] = [
  { value: 'beijing', label: '华北2（北京）' },
  { value: 'singapore', label: '新加坡' },
  { value: 'virginia', label: '美国（弗吉尼亚）' },
  { value: 'frankfurt', label: '德国（法兰克福）' }
]

export const API_PROVIDERS: ApiProviderDef[] = [
  {
    id: 'whisper',
    name: 'Whisper.cpp',
    group: '本地 GPU',
    kind: 'local',
    subtitle:
      '本机 CUDA：OpenAI Whisper ggml。只接入 GPU 版 whisper-cli，CPU 版暂不接入。模型来自 whisper.cpp 官方 ggml。',
    consoleUrl: 'https://huggingface.co/ggerganov/whisper.cpp',
    envKey: 'WHISPER_MODEL_DIR',
    linkLabel: '打开官方 ggml 模型页',
    fields: [
      {
        key: 'modelDir',
        label: '模型目录',
        kind: 'path',
        pathKind: 'directory',
        required: true,
        placeholder: '选择本机模型目录',
        hint: 'ggml-*.bin 会下载到这里。点模型旁的「下载」从 Hugging Face 拉取'
      },
      {
        key: 'binaryPath',
        label: 'whisper-cli（GPU）',
        kind: 'path',
        pathKind: 'file',
        placeholder: 'build\\bin\\whisper-cli.exe',
        hint: '需用 GGML_CUDA=ON 编译。留空则在源码目录自动查找'
      },
      {
        key: 'sourceDir',
        label: '源码目录',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '留空自动查找'
      },
      {
        key: 'backend',
        label: '推理后端',
        kind: 'select',
        options: [{ value: 'cuda', label: 'NVIDIA CUDA（仅 GPU）' }]
      },
      { key: 'device', label: 'GPU 序号', kind: 'text', placeholder: '0' },
      { key: 'defaultAsrModel', label: '默认识别模型', kind: 'text', placeholder: 'large-v3-turbo' }
    ]
  },
  {
    id: 'sherpa',
    name: 'Sherpa-ONNX',
    group: '本地 GPU',
    kind: 'local',
    subtitle:
      '本机 ONNX Runtime：FunASR Paraformer / Nano、SenseVoice、Whisper ONNX、Qwen3-ASR、Zipformer、FireRed、TeleSpeech，以及 Kokoro / Matcha / VITS / ZipVoice TTS。N 卡用 CUDA 版构建；没有的话在「引擎配置」里下载官方 CPU 版。',
    consoleUrl: 'https://k2-fsa.github.io/sherpa/onnx/pretrained_models/index.html',
    envKey: 'SHERPA_MODEL_DIR',
    linkLabel: '打开 Sherpa 预训练模型目录',
    fields: [
      {
        key: 'modelDir',
        label: '模型目录',
        kind: 'path',
        pathKind: 'directory',
        required: true,
        placeholder: '选择本机模型目录',
        hint: '解压后的模型目录。点「下载」从 Sherpa 官方 Release 拉取并自动解压'
      },
      {
        key: 'binaryPath',
        label: 'sherpa-onnx-offline',
        kind: 'path',
        pathKind: 'file',
        placeholder: 'build\\bin\\sherpa-onnx-offline.exe',
        hint: 'CUDA 版（自己用 CUDA 版 ONNX Runtime 编译）或下面「下载引擎」装的官方 CPU 版都行。留空则自动查找'
      },
      {
        key: 'sourceDir',
        label: '源码目录',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '留空自动查找'
      },
      {
        key: 'backend',
        label: '推理后端',
        kind: 'select',
        // CPU 这项是必须留的退路：官方 release 的预编译包是 CPU 版 onnxruntime，
        // 选 cuda 会在加载执行提供器时失败，报的又是一句看不懂的 onnxruntime 错误
        options: [
          { value: 'cuda', label: 'ONNX Runtime CUDA（GPU，需 CUDA 版构建）' },
          { value: 'cpu', label: 'ONNX Runtime CPU（兼容性最好，慢）' }
        ]
      },
      { key: 'device', label: 'GPU 序号', kind: 'text', placeholder: '0' },
      {
        key: 'numThreads',
        label: '线程数',
        kind: 'text',
        placeholder: '4',
        hint: 'CPU 后端时影响最大；留空用 4'
      },
      {
        key: 'senseVoiceLanguage',
        label: 'SenseVoice 语言',
        kind: 'text',
        placeholder: 'auto',
        hint: '仅 SenseVoice 族有效：auto / zh / en / ja / ko / yue，留空=auto'
      },
      { key: 'defaultAsrModel', label: '默认识别模型', kind: 'text', placeholder: 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17' }
    ]
  },
  {
    id: 'matting',
    name: 'AI 抠像',
    group: '本地模型',
    kind: 'local',
    subtitle:
      '分两档：预览档 MODNet（Apache-2.0，约 25MB，可跟时间轴）；成片档 BiRefNet 系列（MIT，含 HR / DIS / General-244 / Lite）、IS-Net、U²-Net 与 BEN2（MIT，新一代高质量）。RMBG-1.4 / 2.0 质量高但仅限非商用，已标注。不依赖 Python。算法抠像用已有色度抠像，不必下模型。未收录：RVM（GPL-3.0）、imgly（AGPL）。',
    consoleUrl: 'https://huggingface.co/onnx-community/BiRefNet-portrait-ONNX',
    envKey: 'MATTING_MODEL_DIR',
    linkLabel: '打开 BiRefNet Portrait ONNX',
    fields: [
      {
        key: 'modelDir',
        label: '模型目录',
        kind: 'path',
        pathKind: 'directory',
        required: true,
        placeholder: '选择本机模型目录',
        hint: 'ONNX 权重大约 50MB–1GB。点模型旁的「下载」从 Hugging Face / GitHub 拉取'
      },
      {
        key: 'backend',
        label: '推理后端',
        kind: 'select',
        options: [
          { value: 'onnxruntime', label: 'ONNX Runtime（随软件安装，无 Python）' }
        ],
        hint: '推理引擎（onnxruntime-node）随软件一起安装，不用单独下载，只需要在上面下载模型'
      },
      { key: 'device', label: 'GPU 序号', kind: 'text', placeholder: '0' },
      { key: 'defaultMattingModel', label: '默认抠像模型', kind: 'text', placeholder: 'birefnet-portrait-fp16' }
    ]
  },
  {
    id: 'sd',
    name: 'Stable Diffusion.cpp',
    group: '本地 GPU',
    kind: 'local',
    subtitle:
      '本机 GPU 文生图 / 生视频：stable-diffusion.cpp 的 sd-cli / sd-server。出图支持 SD1.5/SDXL、SD3.5、FLUX.1/2、Qwen-Image、Qwen-Image 2.1（能直接出透明 PNG）、Chroma、Z-Image、Ovis、HiDream 等家族；' +
      '生视频（AI 画布的视频节点、AI 对话）支持 Wan2.1 / Wan2.2 / HunyuanVideo 1.5，8GB 显卡用 Wan2.2 5B Turbo、12GB 显卡用 Wan2.2 I2V A14B 4 步版（LTX-2.x、MiniMax-H3 只能下载备用）。' +
      'CUDA 12 与 Vulkan 两套引擎包，CPU 版暂不接入。下载模型会自动带上文本编码器 / VAE 这些配套。',
    consoleUrl: 'https://github.com/leejet/stable-diffusion.cpp',
    envKey: 'SD_MODEL_DIR',
    linkLabel: '打开 stable-diffusion.cpp',
    fields: [
      {
        key: 'engine',
        label: '推理引擎',
        kind: 'select',
        options: [
          { value: 'cuda12', label: 'NVIDIA CUDA 12' },
          { value: 'vulkan', label: 'Vulkan（通用 GPU / AMD·Intel）' }
        ],
        hint: 'CUDA 12 需要 cudart / cuBLAS 运行时目录；Vulkan 直接使用显卡驱动'
      },
      {
        key: 'engineDir',
        label: '引擎目录',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '留空自动查找',
        hint: '含 sd-cli.exe 的目录。留空则按「推理引擎」自动查找 库\\sd-master-*-bin-win-*（装了几版时用最新的）。指着库里的旧版、而库里有同类型新版时自动改用新版'
      },
      {
        key: 'runtimeDir',
        label: 'CUDA 运行时目录',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '留空自动查找',
        hint: 'CUDA 12 引擎的 cudart64_12 / cublas64_12 / cublasLt64_12。留空自动查找，运行时会自动加入 PATH，无需手动配置。Vulkan 可留空'
      },
      {
        key: 'binaryPath',
        label: 'sd-cli（GPU）',
        kind: 'path',
        pathKind: 'file',
        placeholder: 'sd-cli.exe',
        hint: '留空则在引擎目录里自动查找 sd-cli.exe'
      },
      {
        key: 'modelDir',
        label: '模型目录',
        kind: 'path',
        pathKind: 'directory',
        required: true,
        placeholder: '选择本机模型目录',
        hint: 'safetensors / GGUF 会下载到这里。点模型旁的「下载」从 Hugging Face 拉取'
      },
      { key: 'device', label: 'GPU 序号', kind: 'text', placeholder: '0' },
      {
        key: 'styleDir',
        label: '风格资产目录',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '选择本机风格资产目录',
        hint: '放 IP-Adapter / clip_vision / ControlNet；LoRA 放其下的 lora 子目录。用于同风格故事生成'
      },
      {
        key: 'loraDir',
        label: 'LoRA 目录',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '选择本机 LoRA 目录',
        hint: '风格 LoRA（.safetensors）放这里，生成时会自动加 <lora:名:权重>'
      },
      {
        key: 'ipAdapterPath',
        label: 'IP-Adapter 模型（可选）',
        kind: 'path',
        pathKind: 'file',
        placeholder: '自动在风格资产目录查找 ip-adapter*.safetensors'
      },
      {
        key: 'clipVisionPath',
        label: 'CLIP Vision（可选）',
        kind: 'path',
        pathKind: 'file',
        placeholder: '自动在风格资产目录查找 clip_vision*.safetensors'
      },
      {
        key: 'controlNetPath',
        label: 'ControlNet（可选）',
        kind: 'path',
        pathKind: 'file',
        placeholder: '自动在风格资产目录查找 control*.safetensors'
      },
      { key: 'defaultImageModel', label: '默认文生图模型', kind: 'text', placeholder: 'sd15' },
      {
        key: 'defaultVideoModel',
        label: '默认生视频模型',
        kind: 'text',
        placeholder: 'wan22-ti2v-5b-turbo',
        hint: '8GB 显卡推荐 wan22-ti2v-5b-turbo；12GB 显卡图生视频推荐 wan22-i2v-a14b-4step。AI 画布的视频节点和 AI 对话没指定模型时优先用它（要先下载）'
      },
      {
        key: 'videoMemory',
        label: '生视频显存策略',
        kind: 'select',
        options: [
          { value: 'auto', label: '自动（按显卡显存定）' },
          { value: 'low', label: '省显存（8GB 卡：权重放内存 + 分块解码，慢一些）' },
          { value: 'high', label: '大显存（24GB 以上：全放显存，最快）' }
        ],
        hint: '自动 = 显存不到 20GB 就把权重放内存、VAE 分块解码。显存不够报错时改成「省显存」，再把分辨率降到 480P、时长降到 3 秒'
      }
    ]
  },
  {
    id: 'llama',
    name: 'llama.cpp（本地对话）',
    group: '本地 GPU',
    kind: 'local',
    subtitle:
      '本机 GPU 跑开源大模型（GGUF）当 AI 剪辑的对话模型：llama.cpp 的 llama-server（CUDA 12），用到时自动起、闲置一段时间自动关（把显存还给出图 / 配音）。' +
      '走 OpenAI 兼容接口，支持工具调用（Qwen3 系列实测能稳定调工具）。本地模型上下文小（Qwen3 约 4 万 token），AI 剪辑会自动只带最常用的工具、压缩工具说明、裁掉太早的对话。' +
      '不花钱、不出网，但比云端大模型笨一些：复杂的一键成片建议还是用云端。',
    consoleUrl: 'https://github.com/ggml-org/llama.cpp',
    envKey: 'LLAMA_MODEL_DIR',
    linkLabel: '打开 llama.cpp',
    fields: [
      {
        key: 'engineDir',
        label: '引擎目录',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '留空自动查找',
        hint: '含 llama-server.exe 的目录（官方 Windows CUDA 12 版，cudart / cuBLAS 的 dll 解压在同一个目录）。留空自动查找 库\\llama-*-bin-win-cuda*（装了几版时用最新的）'
      },
      {
        key: 'modelDir',
        label: '模型目录',
        kind: 'path',
        pathKind: 'directory',
        required: true,
        placeholder: '选择本机模型目录',
        hint: '对话模型（.gguf）下载到这里。Stable Diffusion.cpp 模型目录 components/ 里已有的 Qwen3 文本编码器也认得出来、直接用（同一个文件，不用再下）'
      },
      {
        key: 'defaultModel',
        label: '默认对话模型',
        kind: 'text',
        placeholder: 'qwen3-8b-q4_k_m'
      },
      {
        key: 'ctxSize',
        label: '上下文长度（token）',
        kind: 'text',
        placeholder: '40960',
        hint: '留空 = 40960（Qwen3 的原生长度）。越长越占显存：12GB 显卡跑 8B 模型 40960 约占 9.7GB'
      },
      {
        key: 'gpuLayers',
        label: '放进显存的层数',
        kind: 'text',
        placeholder: 'auto',
        hint: '留空 / auto = 按显存自动分（llama-server 的 --fit：放不下的层和 MoE 专家放内存，大模型也能跑，只是慢）。填数字就固定这么多层（99 = 全放 GPU）'
      },
      { key: 'idleMinutes', label: '闲置几分钟后关掉', kind: 'text', placeholder: '10', hint: '关掉后显存还给出图 / 配音；下次对话自动重新加载（8B 模型约 5 秒）' },
      { key: 'device', label: 'GPU 序号', kind: 'text', placeholder: '0' }
    ]
  },
  {
    id: 'yue',
    name: 'audio.cpp（本地音频）',
    group: '本地 GPU',
    kind: 'local',
    subtitle:
      '本机 GPU 音频引擎 audio.cpp（无需 Python）：支持 YuE2 歌词生成整首歌、VibeVoice ASR、VoxCPM TTS 等。YuE2 主模型 + VAE + sidecars 一并下载。注意：YuE2 权重为 CC-BY-NC-4.0，仅限非商用；VibeVoice-ASR 为 MIT。',
    consoleUrl: 'https://github.com/0xShug0/audio.cpp',
    envKey: 'YUE_MODEL_DIR',
    linkLabel: '打开 audio.cpp',
    fields: [
      {
        key: 'engineDir',
        label: '引擎目录',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '留空自动查找',
        hint: 'audio.cpp 的构建产物目录（含 audiocpp_cli.exe）。留空则自动查找 库\\audio.cpp*'
      },
      {
        key: 'binaryPath',
        label: 'audiocpp_cli',
        kind: 'path',
        pathKind: 'file',
        placeholder: 'audiocpp_cli.exe',
        hint: '留空则在引擎目录 / build 里自动查找 audiocpp_cli.exe'
      },
      {
        key: 'modelDir',
        label: '模型目录',
        kind: 'path',
        pathKind: 'directory',
        required: true,
        placeholder: '选择本机模型目录',
        hint: 'GGUF 主模型 + VAE + sidecars 会下载到这里。点模型旁的「下载」从 Hugging Face / hf-mirror 拉取'
      },
      {
        key: 'backend',
        label: '后端',
        kind: 'select',
        options: [
          { value: 'cuda', label: 'CUDA' },
          { value: 'vulkan', label: 'Vulkan' },
          { value: 'cpu', label: 'CPU' }
        ]
      },
      { key: 'threads', label: '线程数', kind: 'text', placeholder: '8' },
      /**
       * 每种任务一个默认模型，**不能合并**。
       *
       * `audioCppRun` 在调用方没传 modelId 时按任务读对应字段兜底。合并的后果很具体：
       * 改造前只有 `defaultMusicModel`，于是**所有**任务都拿它兜底 ——
       * 一次不带 model 的配音请求被派成了 `--task tts --family yue2 --model yue2-3b-q4_0.gguf`，
       * 拿音乐模型跑 TTS，family 都对不上。日志里那次「配音失败」就是这么来的。
       */
      { key: 'defaultMusicModel', label: '默认音乐模型', kind: 'text', placeholder: 'yue2-3b-q4_0' },
      { key: 'defaultSfxModel', label: '默认音效模型', kind: 'text', placeholder: 'stable-audio-sfx' },
      {
        key: 'defaultTtsModel',
        label: '默认配音模型',
        kind: 'text',
        placeholder: 'kokoro-tts',
        hint: '本地 TTS 要单独下载。一个都没装时配音会走云厂商（在「设置 → 模型与工具」里能看到实际会用哪个）'
      },
      {
        key: 'defaultSepModel',
        label: '默认人声分离模型',
        kind: 'text',
        placeholder: 'htdemucs'
      },
      {
        key: 'defaultAlignModel',
        label: '默认强制对齐模型',
        kind: 'text',
        placeholder: 'qwen3-forced-aligner-0.6b',
        hint: '歌词逐字对齐用。音乐面板的「对齐歌词」走它'
      }
    ]
  },
  {
    id: 'lipsync',
    name: 'AI 对口型',
    group: '本地模型',
    kind: 'local',
    subtitle:
      '拍的时候嘴没动 / 说的不是这段话：按配音把嘴重新做一遍（时间线上右键视频片段 →「AI 对口型」）。内置 MuseTalk 1.5（MIT，可商用，ONNX 走显卡，约 1 GB，第一次用时下载）；两个外部备用：LatentSync 1.6（默认，画质更好、慢几十倍，模型包里的找脸权重只许非商用）和 TBDub（Apache-2.0，画面更自然，权重 15 GB、要 32 GB 内存，更慢）。外部备用可以在下面「一键配置外部备用」里装。',
    consoleUrl: 'https://github.com/TMElyralab/MuseTalk',
    envKey: 'LIPSYNC_MODEL_DIR',
    linkLabel: '打开 MuseTalk',
    fields: [
      {
        key: 'modelDir',
        label: 'MuseTalk 模型目录',
        kind: 'path',
        pathKind: 'directory',
        required: true,
        placeholder: '选择本机模型目录',
        hint: '在上面点「下载」会下到这里（约 1 GB）'
      },
      { key: 'device', label: 'GPU 序号', kind: 'text', placeholder: '0', hint: 'DirectML 的显卡序号，一般是 0；没有可用的显卡会退到 CPU（很慢）' },
      {
        key: 'latentEngineDir',
        label: 'LatentSync · audio.cpp 目录（外部备用）',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '留空自动查找',
        hint: '要 v0.9.6 以上的 CUDA 版（含 audiocpp_cli.exe 和 model_specs\\latentsync.json）。留空就在库目录里找 audio.cpp*'
      },
      {
        key: 'latentModel',
        label: 'LatentSync · 模型文件（外部备用）',
        kind: 'path',
        pathKind: 'file',
        placeholder: 'latentsync-1.6-q8_0-f16.gguf',
        hint: 'audio-cpp/LatentSync-1.6-GGUF 里的 GGUF（推荐 q8_0-f16，约 2 GB）。这里的文件不在时，用一键配置下到的那份'
      },
      {
        key: 'tbdubDir',
        label: 'TBDub · 运行环境目录（外部备用）',
        kind: 'path',
        pathKind: 'directory',
        placeholder: '留空自动查找',
        hint: '一键配置装出来的目录（里面有 venv、TBDub、checkpoints）。路径不能有中文（MediaPipe 打不开）。留空用一键配置的默认位置'
      }
    ]
  },
  {
    id: 'audiounderstand',
    name: '听音模型（音效搜索 / 写描述）',
    group: '本地模型',
    kind: 'local',
    subtitle:
      '让软件「听懂」音效：CLAP（LAION larger_clap_general，ONNX，约 0.8 GB，CPU 跑、不占显存）用来按声音搜索音效、给外部资产音效归类、AI 配音效时按描述挑声音；Qwen3-Omni-30B-A3B-Captioner（Q4_K_M，约 20 GB，要显存 8–9 GB + 内存约 12 GB）用来给音效写描述（右键「用 AI 写描述」）。两个模型都是 Apache 2.0，可商用，不打进安装包，在下面下载。',
    consoleUrl: 'https://huggingface.co/laion/larger_clap_general',
    envKey: 'AUDIO_UNDERSTAND_MODEL_DIR',
    linkLabel: '打开 CLAP 模型页',
    fields: [
      {
        key: 'modelDir',
        label: '模型目录',
        kind: 'path',
        pathKind: 'directory',
        required: true,
        placeholder: '选择本机模型目录',
        hint: '在上面点「下载」会下到这里'
      },
      {
        key: 'captionCpuMoe',
        label: '描述模型放内存的专家层数',
        kind: 'text',
        placeholder: '30',
        hint: '12 GB 显卡用 30（评测设置）；显存更大可以调小'
      }
    ]
  },
  {
    id: 'openai',
    name: 'OpenAI',
    group: '国际大模型',
    subtitle: 'GPT 对话、GPT Image 生图、Sora 视频、Whisper ASR、TTS / Realtime 语音。',
    consoleUrl: 'https://platform.openai.com/api-keys',
    envKey: 'OPENAI_API_KEY',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true, placeholder: 'sk-…' },
      {
        key: 'baseUrl',
        label: 'Base URL',
        kind: 'url',
        placeholder: 'https://api.openai.com/v1'
      },
      { key: 'organization', label: 'Organization', kind: 'text', hint: '可选，OpenAI-Organization' },
      { key: 'project', label: 'Project', kind: 'text', hint: '可选，OpenAI-Project' },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'gpt-5.6' }
    ]
  },
  {
    id: 'claude',
    name: 'Claude',
    group: '国际大模型',
    subtitle: 'Claude 对话与视觉理解。官方目前没有独立图像/视频生成模型。',
    consoleUrl: 'https://console.anthropic.com/settings/keys',
    envKey: 'ANTHROPIC_API_KEY',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true, placeholder: 'sk-ant-…' },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', placeholder: 'https://api.anthropic.com' },
      {
        key: 'anthropicVersion',
        label: 'API Version',
        kind: 'text',
        hint: '请求头 anthropic-version',
        placeholder: '2023-06-01'
      },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'claude-opus-4-8' }
    ]
  },
  {
    id: 'grok',
    name: 'Grok',
    group: '国际大模型',
    subtitle: 'Grok 对话，以及 grok-imagine 图像 / 视频生成。可用 /v1/image-generation-models 与 /v1/video-generation-models。',
    consoleUrl: 'https://console.x.ai',
    envKey: 'XAI_API_KEY',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true, placeholder: 'xai-…' },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', placeholder: 'https://api.x.ai/v1' },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'grok-4.6' }
    ]
  },
  {
    id: 'gemini',
    name: 'Gemini',
    group: '国际大模型',
    subtitle: 'Google AI Studio：Gemini 对话、Nano Banana 生图、Veo 视频、Lyria 歌曲、TTS / Transcribe / Live。',
    consoleUrl: 'https://aistudio.google.com/apikey',
    envKey: 'GEMINI_API_KEY',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true, placeholder: 'AIza…' },
      {
        key: 'baseUrl',
        label: 'Base URL',
        kind: 'url',
        placeholder: 'https://generativelanguage.googleapis.com/v1beta'
      },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'gemini-3.8-flash' }
    ]
  },
  {
    id: 'qwen',
    name: '通义千问',
    group: '国内大模型',
    subtitle:
      '百炼同一 Key：千问对话（思考可开关）、千问 / 万相 / Z-Image / 可灵出图、万相 3.0 / 2.7 与 HappyHorse 生视频、Fun-Music 歌曲、' +
      'Fun-ASR 转写、千问 TTS 与声音复刻 / 设计。Key、地址、模型必须同一地域（北京 / 新加坡的 Key 不通用）；Fun-Music 与可灵只有北京。',
    consoleUrl: 'https://bailian.console.aliyun.com/?tab=model#/api-key',
    envKey: 'DASHSCOPE_API_KEY',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true, placeholder: 'sk-…' },
      { key: 'region', label: '地域', kind: 'select', options: QWEN_REGIONS },
      {
        key: 'workspaceId',
        label: '业务空间 ID',
        kind: 'text',
        hint: '新加坡专属域名需要 WorkspaceId；德国（法兰克福）必须填（那边只有 {WorkspaceId}.eu-central-1 一种域名，不填等于没配好）'
      },
      { key: 'openaiBaseUrl', label: 'OpenAI 兼容地址', kind: 'url' },
      { key: 'anthropicBaseUrl', label: 'Anthropic 兼容地址', kind: 'url' },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'qwen3.8-max' }
    ]
  },
  {
    id: 'hunyuan',
    name: '腾讯混元',
    group: '国内大模型',
    subtitle:
      'TokenHub：Hy4 / Hy3 对话、Hy-Image 生图、HY-Video 视频、Hy-ASR、优图 VITA、生 3D。混元旧 OpenAI 地址可改 Base URL。',
    consoleUrl: 'https://console.cloud.tencent.com/tokenhub/apikey',
    envKey: 'TOKENHUB_API_KEY',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true, placeholder: 'TokenHub API Key' },
      {
        key: 'baseUrl',
        label: 'Base URL',
        kind: 'url',
        placeholder: 'https://tokenhub.tencentmaas.com/v1',
        hint: '旧混元 OpenAI 兼容：https://api.hunyuan.cloud.tencent.com/v1'
      },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'hy4-preview' }
    ]
  },
  {
    id: 'doubao',
    name: '豆包 / 方舟',
    group: '国内大模型',
    subtitle:
      '方舟 Key：Seed 2.0 对话（思考开关 + 强度）、Seedream 出图、Seedance 生视频。' +
      '语音是另一套 openspeech 密钥：语音合成 V3、录音文件识别极速版、声音复刻 / 音色设计（复刻要先在控制台买 S_ 槽位）。',
    consoleUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
    envKey: 'ARK_API_KEY',
    fields: [
      { key: 'apiKey', label: '方舟 API Key', kind: 'password', secret: true, required: true, placeholder: 'ARK_API_KEY' },
      {
        key: 'baseUrl',
        label: '方舟 Base URL',
        kind: 'url',
        placeholder: 'https://ark.cn-beijing.volces.com/api/v3'
      },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'doubao-seed-2-0-lite-260428' },
      {
        key: 'speechApiKey',
        label: '语音 API Key',
        kind: 'password',
        secret: true,
        hint: '新版控制台 X-Api-Key，TTS / ASR / 同传'
      },
      {
        key: 'speechAppId',
        label: '语音 App ID',
        kind: 'text',
        hint: '旧版控制台 X-Api-App-Key / X-Api-App-Id'
      },
      {
        key: 'speechAccessKey',
        label: '语音 Access Token',
        kind: 'password',
        secret: true,
        hint: '旧版控制台 X-Api-Access-Key'
      }
    ]
  },
  {
    id: 'kling',
    name: '可灵',
    group: '视频生成',
    subtitle: '可灵视频（kling-v3 / Omni / O1）、动作控制、数字人与音色。没有公开列出模型接口。',
    consoleUrl: 'https://app.klingai.com/global/dev/document-api/quickStart/productIntroduction/overview',
    envKey: 'KLING_ACCESS_KEY',
    fields: [
      { key: 'accessKey', label: 'Access Key', kind: 'password', secret: true, required: true },
      { key: 'secretKey', label: 'Secret Key', kind: 'password', secret: true, required: true },
      {
        key: 'baseUrl',
        label: 'Base URL',
        kind: 'url',
        placeholder: 'https://api-beijing.klingai.com'
      },
      { key: 'defaultModel', label: '默认视频模型', kind: 'text', placeholder: 'kling-v3' }
    ]
  },
  {
    id: 'kimi',
    name: 'Kimi',
    group: '国内大模型',
    subtitle:
      'Moonshot OpenAI 兼容（https://api.moonshot.cn/v1）。只有对话：K3（1M、始终思考，强度 low / high / max）、' +
      'K2.6（思考可开关）、K2.7 Code（始终思考）；都能看图看视频。K2.5 与 moonshot-v1 已于 2026-08-31 下线。没有出图、视频、语音接口。',
    consoleUrl: 'https://platform.kimi.com/console/api-keys',
    envKey: 'MOONSHOT_API_KEY',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', placeholder: 'https://api.moonshot.cn/v1' },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'kimi-k3' }
    ]
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    group: '国内大模型',
    /**
     * 依据官方《模型 & 价格》《图像理解》《思考模式》（api-docs.deepseek.com，2026-10-21 查）。
     * 模型逐条的说明见 FALLBACK_MODELS.deepseek。
     */
    subtitle:
      'DeepSeek 对话（OpenAI 兼容）。现在只有两个模型：deepseek-flash（V4.1 Flash，能看图）和 deepseek-v4-pro（V4 Pro，纯文本，不能看图）。' +
      '两个都是 1M 上下文、最大输出 384K、默认开思考。工作日 9–12、14–18 点（北京时间，节假日除外）是高峰价，其余时间半价。' +
      '旧名 deepseek-chat / deepseek-reasoner（官方公告 2026-07-24 起停用）和 deepseek-v4-flash 会自动换成 deepseek-flash。官方没有图像 / 视频 / 语音生成模型。',
    consoleUrl: 'https://platform.deepseek.com/api_keys',
    envKey: 'DEEPSEEK_API_KEY',
    linkLabel: '打开 DeepSeek 开放平台',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true, placeholder: 'sk-…' },
      {
        key: 'openaiBaseUrl',
        label: 'OpenAI 兼容地址',
        kind: 'url',
        placeholder: 'https://api.deepseek.com',
        hint: '对话走这个地址。留空用官方的 https://api.deepseek.com'
      },
      {
        key: 'anthropicBaseUrl',
        label: 'Anthropic 兼容地址',
        kind: 'url',
        placeholder: 'https://api.deepseek.com/anthropic',
        hint: '本软件对话不走这个地址，只用上面的 OpenAI 兼容地址'
      },
      {
        key: 'defaultModel',
        label: '默认对话模型',
        kind: 'text',
        // 只有 Flash 能看图；V4 Pro 选了就用不了抽帧看画面、渲染自检
        placeholder: 'deepseek-flash（能看图；deepseek-v4-pro 是纯文本）'
      }
    ]
  },
  {
    id: 'mimo',
    name: '小米 MiMo',
    group: '国内大模型',
    /**
     * 依据新版官方文档（库\模型api\mimo API\新，2026-09 快照）：《模型列表》《首次调用 API》《深度思考》。
     * 模型逐条的说明见 FALLBACK_MODELS.mimo。
     */
    subtitle:
      'MiMo 对话，以及独立 ASR、TTS、音色复刻与音色设计模型。' +
      '对话模型是 V2.6 全系（Pro / Flash / Pro UltraSpeed）：1M 上下文、最大输出 128K，原生全模态，能看图、看视频、听音频；' +
      '限流按账号（同一模型下所有 Key 合计），Pro / Flash 各 RPM 100、TPM 10M，UltraSpeed 是定制服务。' +
      '深度思考默认开，只有开 / 关两档（没有 low / high / max 强度），思考时 temperature / top_p 固定 1.0 / 0.95。' +
      'mimo-v2.5 与 mimo-v2.5-pro 已于 2026-10-21 10:00 下线，旧配置发请求时自动换成 V2.6 Flash / Pro。本软件也只在 MiMo 上接了视频输入。',
    consoleUrl: 'https://platform.xiaomimimo.com',
    envKey: 'MIMO_API_KEY',
    fields: [
      {
        key: 'plan',
        label: '套餐',
        kind: 'select',
        options: [
          { value: 'payg', label: '按量付费（sk-）' },
          // 个人版 tp-、团队版 ttp- 都走 Token Plan 的同一套地址（《首次调用 API》）
          { value: 'token', label: '代币计划（个人版 tp- / 团队版 ttp-）' }
        ]
      },
      {
        key: 'apiKey',
        label: 'API Key',
        kind: 'password',
        secret: true,
        required: true,
        placeholder: 'sk-…、tp-… 或 ttp-…'
      },
      { key: 'openaiBaseUrl', label: 'OpenAI 兼容地址', kind: 'url' },
      { key: 'anthropicBaseUrl', label: 'Anthropic 兼容地址', kind: 'url' },
      {
        key: 'defaultModel',
        label: '默认对话模型',
        kind: 'text',
        // V2.6 全系原生全模态；V2.5 / V2.5-Pro 已下线，发请求时会自动换成 V2.6（见 mimoModelAlias）
        placeholder: 'mimo-v2.6-flash（V2.6 全系都能看图、看视频、听音频）'
      }
    ]
  },
  {
    id: 'minimax',
    name: 'MiniMax',
    group: '国内大模型',
    subtitle:
      '同一个 Key：M3 对话（能看图看视频，思考可关）、H3 / 海螺视频（H3 要按量购买）、image-01 出图、speech 语音合成（不用 GroupId）、' +
      '音色快速复刻 / 设计（复刻要实名认证；临时音色 7 天内要正式用一次）、music-3.0 / 2.6 配乐与翻唱' +
      '（2026-08-20 起只对历史付费用户开放，限免版已停服）。没有语音识别。',
    consoleUrl: 'https://platform.minimaxi.com/user-center/basic-information/interface-key',
    envKey: 'MINIMAX_API_KEY',
    fields: [
      {
        key: 'apiKey',
        label: 'API Key',
        kind: 'password',
        secret: true,
        required: true,
        hint: '按量付费 Key；只有 Token Plan 订阅的，这一栏可以空着、填下面那栏'
      },
      {
        key: 'tokenPlanKey',
        label: 'Token Plan Key',
        kind: 'password',
        secret: true,
        hint: '订阅套餐专用，与按量 Key 独立；两个都填时优先用按量 Key'
      },
      { key: 'openaiBaseUrl', label: 'OpenAI 兼容地址', kind: 'url', placeholder: 'https://api.minimaxi.com/v1' },
      {
        key: 'anthropicBaseUrl',
        label: 'Anthropic 兼容地址',
        kind: 'url',
        placeholder: 'https://api.minimaxi.com/anthropic'
      },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'MiniMax-M3' }
    ]
  },
  {
    id: 'glm',
    name: '智谱 GLM',
    group: '国内大模型',
    subtitle: 'GLM 对话、GLM-Image / CogView 生图、CogVideoX / Vidu 视频、GLM-TTS / ASR / 音色复刻。',
    consoleUrl: 'https://bigmodel.cn/usercenter/proj-mgmt/apikeys',
    envKey: 'ZHIPU_API_KEY',
    fields: [
      { key: 'apiKey', label: 'API Key', kind: 'password', secret: true, required: true },
      {
        key: 'endpoint',
        label: '端点',
        kind: 'select',
        options: [
          { value: 'paas', label: '通用（paas/v4）' },
          { value: 'coding', label: '编码套餐（coding/paas/v4）' }
        ]
      },
      { key: 'baseUrl', label: 'Base URL', kind: 'url', placeholder: 'https://open.bigmodel.cn/api/paas/v4' },
      { key: 'defaultModel', label: '默认对话模型', kind: 'text', placeholder: 'glm-5.3' }
    ]
  }
]

export const SECRET_FIELD_KEYS = new Set(
  API_PROVIDERS.flatMap((provider) => provider.fields.filter((field) => field.secret).map((field) => field.key))
)

/**
 * 本地引擎路径默认值里代表「库根目录」的占位符。
 *
 * 为什么要用占位符：这些默认值不是提示文案，而是**首次启动就写进
 * `userData\api-settings.json` 的实际值**。原来它们是写死的
 * 开发机绝对路径，换一台机器就找不到对应的库：
 * - 语音识别、抠像、出图、配乐全部指向一个不存在的盘，
 * - 界面上只说「模型找不到」，用户得自己把五个 provider 的十几个路径逐个改对。
 *
 * 现在存的是 `{LIB}\whisper.cpp-master\models` 这样的相对形式，由主进程在
 * 材化默认值时用真实的库根目录（见 `main/localRuntime.ts` 的 `resolveLibRoot`）替换。
 * 用户自己填过的绝对路径不受影响 —— 已存在的设置文件会盖在默认值之上。
 */
export const LIB_ROOT_TOKEN = '{LIB}'

/**
 * 把字段里的 {@link LIB_ROOT_TOKEN} 换成真实的库根目录。
 *
 * 放在 shared 里是为了让渲染进程展示设置时也能用同一套替换规则，
 * 但库根目录的**解析**只能在主进程做（要读文件系统）。
 */
export function expandLibRoot<T extends Record<string, string>>(fields: T, libRoot: string): T {
  if (!libRoot) return fields
  let touched = false
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === 'string' && value.includes(LIB_ROOT_TOKEN)) {
      out[key] = value.split(LIB_ROOT_TOKEN).join(libRoot)
      touched = true
    } else {
      out[key] = value
    }
  }
  return (touched ? out : fields) as T
}

const DEFAULT_FIELDS: Record<ApiProviderId, Record<string, string>> = {
  whisper: {
    modelDir: '{LIB}\\whisper.cpp-master\\models',
    binaryPath: '{LIB}\\whisper.cpp-master\\build-cuda\\bin\\whisper-cli.exe',
    sourceDir: '{LIB}\\whisper.cpp-master',
    backend: 'cuda',
    device: '0',
    defaultAsrModel: 'large-v3-turbo'
  },
  sherpa: {
    modelDir: '{LIB}\\sherpa-onnx-master\\models',
    binaryPath: '{LIB}\\sherpa-onnx-master\\build-cuda\\bin\\sherpa-onnx-offline.exe',
    sourceDir: '{LIB}\\sherpa-onnx-master',
    backend: 'cuda',
    device: '0',
    defaultAsrModel: 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17',
    defaultTtsModel: 'kokoro-multi-lang-v1_0'
  },
  matting: {
    modelDir: '{LIB}\\matting-models',
    backend: 'onnxruntime',
    device: '0',
    defaultMattingModel: 'birefnet-portrait-fp16'
  },
  sd: {
    engine: 'cuda12',
    engineDir: '{LIB}\\sd-master-1d0a58a-bin-win-cuda12-x64',
    runtimeDir: '{LIB}\\cudart-sd-bin-win-cu12-x64',
    binaryPath: '{LIB}\\sd-master-1d0a58a-bin-win-cuda12-x64\\sd-cli.exe',
    modelDir: '{LIB}\\sd-models',
    device: '0',
    styleDir: '{LIB}\\sd-style',
    loraDir: '{LIB}\\sd-style\\lora',
    ipAdapterPath: '',
    clipVisionPath: '',
    controlNetPath: '',
    defaultImageModel: 'sd15',
    defaultVideoModel: 'wan22-ti2v-5b-turbo',
    videoMemory: 'auto'
  },
  yue: {
    engineDir: '{LIB}\\audio.cpp-dev',
    binaryPath: '',
    modelDir: '{LIB}\\yue-models',
    backend: 'cuda',
    threads: '8',
    defaultMusicModel: 'yue2-3b-q4_0',
    defaultSfxModel: 'stable-audio-sfx',
    /**
     * 配音**刻意留空**。
     *
     * 本地 TTS 模型是要单独下载的，而这里给个默认值等于宣称「装了」——
     * 之前那个 bug 的形状就是这样：配音默认走本地，本地一个 TTS 都没装，
     * 每次都撞「模型目录里没有找到」，而同机的云 TTS 明明可用。
     * 留空之后，能力解析（shared/capabilities.ts）会自然退到云端或用户指定的那个。
     */
    defaultTtsModel: '',
    defaultSepModel: 'htdemucs',
    defaultAlignModel: 'qwen3-forced-aligner-0.6b'
  },
  lipsync: {
    modelDir: '{LIB}\\lipsync-models\\musetalk-v15-onnx',
    device: '0',
    latentEngineDir: '',
    latentModel: '{LIB}\\lipsync-models\\latentsync-1.6-gguf\\latentsync-1.6-q8_0-f16.gguf',
    tbdubDir: ''
  },
  audiounderstand: {
    modelDir: '{LIB}\\audio-understand-models',
    captionCpuMoe: '30'
  },
  llama: {
    chatRuntime: 'llama.cpp',
    engineDir: '',
    modelDir: '{LIB}\\llm-models',
    defaultModel: '',
    ctxSize: '',
    gpuLayers: '',
    idleMinutes: '10',
    device: '0'
  },
  openai: {
    apiKey: '',
    baseUrl: 'https://api.openai.com/v1',
    organization: '',
    project: '',
    defaultModel: 'gpt-5.6',
    defaultImageModel: 'gpt-image-2',
    defaultVideoModel: 'sora-2',
    defaultAsrModel: 'gpt-transcribe',
    defaultTtsModel: 'gpt-4o-mini-tts',
    defaultVoiceModel: 'gpt-realtime-2.1'
  },
  claude: {
    apiKey: '',
    baseUrl: 'https://api.anthropic.com',
    anthropicVersion: '2023-06-01',
    defaultModel: 'claude-opus-4-8'
  },
  grok: {
    apiKey: '',
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-4.6',
    defaultImageModel: 'grok-imagine-image-2.0',
    defaultVideoModel: 'grok-imagine-video-1.5'
  },
  gemini: {
    apiKey: '',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-3.8-flash',
    defaultImageModel: 'gemini-3.1-flash-image',
    defaultVideoModel: 'veo-3.1-generate-preview',
    defaultMusicModel: 'lyria-3.5',
    defaultAsrModel: 'gemini-3.5-transcribe',
    defaultTtsModel: 'gemini-3.1-flash-tts-preview',
    defaultVoiceModel: 'gemini-3.1-flash-live-preview',
    defaultEmbeddingModel: 'gemini-embedding-001'
  },
  qwen: {
    apiKey: '',
    region: 'beijing',
    workspaceId: '',
    openaiBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    anthropicBaseUrl: 'https://dashscope.aliyuncs.com/apps/anthropic',
    defaultModel: 'qwen3.8-max',
    /**
     * 出图 / 生视频 / 转写的默认值必须是接了接口的模型（默认值会被「自动挑选」优先挑中）。
     * qwen-image-3.0、万相 3.0 照在线文档接上了，但默认值仍落在用得久的 2.0 Pro / 万相 2.7 上，用户可以自己换。
     */
    defaultImageModel: 'qwen-image-2.0-pro',
    defaultVideoModel: 'wan2.7-t2v',
    defaultMusicModel: 'fun-music-v1',
    defaultAsrModel: 'fun-asr',
    defaultTtsModel: 'qwen3-tts-flash',
    defaultVoiceModel: 'qwen-voice-enrollment'
  },
  hunyuan: {
    apiKey: '',
    baseUrl: 'https://tokenhub.tencentmaas.com/v1',
    defaultModel: 'hy4-preview',
    defaultImageModel: 'hy-image-v3',
    defaultVideoModel: 'hy-video-1.5',
    defaultAsrModel: 'hy-asr-3.0-preview',
    defaultVoiceModel: 'wand-dubbing-clone-v2',
    default3dModel: 'hy-3d-3.1'
  },
  doubao: {
    apiKey: '',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    defaultModel: 'doubao-seed-2-0-lite-260428',
    // Seedream 5.0 Pro / Flash、Seedance 2.5 照在线文档接上了；默认值不换（Seedance 2.5 开通要账户余额 ≥200 元）
    defaultImageModel: 'doubao-seedream-5-0-260128',
    defaultVideoModel: 'doubao-seedance-2-0-260128',
    defaultTtsModel: 'seed-tts-2.0',
    defaultAsrModel: 'bigmodel',
    defaultVoiceModel: 'seed-icl-2.0',
    default3dModel: 'doubao-seed3d-2-0-260328',
    speechApiKey: '',
    speechAppId: '',
    speechAccessKey: ''
  },
  kling: {
    accessKey: '',
    secretKey: '',
    baseUrl: 'https://api-beijing.klingai.com',
    defaultModel: 'kling-v3',
    defaultVideoModel: 'kling-v3'
  },
  kimi: {
    apiKey: '',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'kimi-k3'
  },
  deepseek: {
    apiKey: '',
    openaiBaseUrl: 'https://api.deepseek.com',
    anthropicBaseUrl: 'https://api.deepseek.com/anthropic',
    /**
     * 默认给 `deepseek-flash`：DeepSeek 只有它能看图（官方《模型 & 价格》「图像理解」一栏），
     * 而这个软件的主线活儿全要看画面（抽帧定人脸、渲染自检、镜头切分）。
     * 它也是便宜的那一档：输出单价不到 V4 Pro 的三分之一。
     */
    defaultModel: 'deepseek-flash'
  },
  mimo: {
    plan: 'payg',
    apiKey: '',
    openaiBaseUrl: 'https://api.xiaomimimo.com/v1',
    anthropicBaseUrl: 'https://api.xiaomimimo.com/anthropic',
    /**
     * 默认给 `mimo-v2.6-flash`。
     *
     * 两个条件同时要满足，这一档是唯一都占上的：
     *
     * 1. **必须能看图**。这个软件的主线活儿全要看画面：AI 剪辑抽帧定人脸、
     *    动效设计渲染出来自己核对、镜头切分逐秒读画面。默认落在纯文本型号上
     *    等于开箱就干不了这些，而失败长相是厂商拒掉整个请求、回一句
     *    `404 No endpoints found that support image input` —— 那句话指不到
     *    「换个模型就行」，用户只会以为这个软件的视觉功能是坏的。
     * 2. **不能贵**。视觉自检是反复调用的：改一次参数抓一次帧，一条片子几十次。
     *    Flash 的价格约是同代 Pro 的三分之一，上下文一样 1M，能力同样是原生全模态。
     *
     * 要更强可以在界面上换成 `mimo-v2.6-pro`，V2.6 全系都收图。
     */
    defaultModel: 'mimo-v2.6-flash',
    defaultAsrModel: 'mimo-v2.5-asr',
    defaultTtsModel: 'mimo-v2.5-tts',
    defaultVoiceModel: 'mimo-v2.5-tts-voiceclone'
  },
  minimax: {
    apiKey: '',
    tokenPlanKey: '',
    openaiBaseUrl: 'https://api.minimaxi.com/v1',
    anthropicBaseUrl: 'https://api.minimaxi.com/anthropic',
    defaultModel: 'MiniMax-M3',
    defaultImageModel: 'image-01',
    /**
     * 视频默认留在海螺 2.3：MiniMax H3 要另外按量购买。
     * 配乐原来是 music-2.6-free —— 官方 2026-08-20 停了全部限免音乐接口，换成官方推荐的 music-3.0
     * （付费的音乐接口同时只对历史付费用户开放，新账户哪个都调不通，见 shared/cloudMusic.ts）。
     */
    defaultVideoModel: 'MiniMax-Hailuo-2.3',
    defaultTtsModel: 'speech-2.8-hd',
    defaultMusicModel: 'music-3.0'
  },
  glm: {
    apiKey: '',
    endpoint: 'paas',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-5.3',
    defaultImageModel: 'glm-image',
    defaultVideoModel: 'cogvideox-3',
    defaultTtsModel: 'glm-tts',
    defaultAsrModel: 'glm-asr-2512',
    defaultVoiceModel: 'glm-tts-clone'
  }
}

function m(
  kind: ApiModelKind,
  id: string,
  name?: string,
  extra?: { vram?: number; license?: string; note?: string; vision?: boolean; contextTokens?: number }
): ApiModelInfo {
  return {
    id,
    name: name || id,
    kind,
    vram: extra?.vram,
    license: extra?.license,
    note: extra?.note,
    vision: extra?.vision,
    contextTokens: extra?.contextTokens
  }
}

/**
 * 常见上下文窗口的字面值，标注模型时直接用，避免到处写魔数。
 *
 * 原来还有个 `CTX_256K`，跟着 MiMo V2 整代下线一起删了 —— 当时它只有那几条在用。
 */
const CTX_1M = 1_000_000
/** 语音类模型的窗口就是这么小（MiMo 的 ASR / TTS 都是 8K），不是写错。 */
const CTX_8K = 8_000

export const FALLBACK_MODELS: Record<ApiProviderId, ApiModelInfo[]> = {
  whisper: [
    m('asr', 'tiny', 'Whisper Tiny'),
    m('asr', 'tiny.en', 'Whisper Tiny English'),
    m('asr', 'base', 'Whisper Base'),
    m('asr', 'base.en', 'Whisper Base English'),
    m('asr', 'small', 'Whisper Small'),
    m('asr', 'small.en', 'Whisper Small English'),
    m('asr', 'medium', 'Whisper Medium'),
    m('asr', 'medium.en', 'Whisper Medium English'),
    m('asr', 'large-v2', 'Whisper Large v2'),
    m('asr', 'large-v3', 'Whisper Large v3'),
    m('asr', 'large-v3-turbo', 'Whisper Large v3 Turbo'),
    m('asr', 'large-v3-turbo-q5_0', 'Whisper Large v3 Turbo Q5'),
    m('asr', 'large-v3-turbo-q8_0', 'Whisper Large v3 Turbo Q8')
  ],
  sherpa: [
    m('asr', 'sherpa-onnx-paraformer-zh-2024-03-09', 'FunASR Paraformer 中英'),
    m('asr', 'sherpa-onnx-paraformer-zh-small-2024-03-09', 'FunASR Paraformer Small'),
    m('asr', 'sherpa-onnx-funasr-nano-int8-2025-12-30', 'FunASR Nano'),
    m('asr', 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17', 'SenseVoice 中英日韩粤'),
    m('asr', 'sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25', 'Qwen3-ASR 0.6B'),
    m('asr', 'sherpa-onnx-whisper-tiny', 'Sherpa Whisper Tiny'),
    m('asr', 'sherpa-onnx-whisper-base', 'Sherpa Whisper Base'),
    m('asr', 'sherpa-onnx-whisper-small', 'Sherpa Whisper Small'),
    m('asr', 'sherpa-onnx-whisper-medium', 'Sherpa Whisper Medium'),
    m('asr', 'sherpa-onnx-whisper-large-v3', 'Sherpa Whisper Large v3'),
    m('asr', 'sherpa-onnx-streaming-paraformer-bilingual-zh-en', '流式 FunASR Paraformer 中英'),
    m('asr', 'sherpa-onnx-streaming-zipformer-bilingual-zh-en-2023-02-20', '流式 Zipformer 中英'),
    m('asr', 'sherpa-onnx-zipformer-ctc-zh-int8-2025-07-03', 'Zipformer CTC 中文'),
    m('asr', 'sherpa-onnx-fire-red-asr-large-zh_en-2025-02-16', 'FireRed ASR 中英'),
    m('asr', 'sherpa-onnx-telespeech-ctc-int8-zh-2024-06-04', 'TeleSpeech 方言'),
    m('asr', 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8', 'NeMo Parakeet 0.6B'),
    m('asr', 'sherpa-onnx-moonshine-tiny-en-int8', 'Moonshine Tiny'),
    m('asr', 'sherpa-onnx-moonshine-base-en-int8', 'Moonshine Base'),
    m('tts', 'kokoro-multi-lang-v1_0', 'Kokoro 多语 TTS'),
    m('tts', 'vits-zh-aishell3', 'VITS 中文 AISHELL-3'),
    m('tts', 'matcha-icefall-zh-baker', 'Matcha 中文 TTS'),
    m('tts', 'sherpa-onnx-zipvoice-distill-int8-zh-en-emilia', 'ZipVoice 中英'),
    m('asr', 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17', 'SenseVoice INT8 中英日韩粤'),
    m('asr', 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2025-09-09', 'SenseVoice INT8 2025'),
    m('asr', 'sherpa-onnx-paraformer-zh-2025-10-07', 'FunASR Paraformer 中文 2025'),
    m('asr', 'sherpa-onnx-paraformer-zh-int8-2025-10-07', 'FunASR Paraformer 中文 INT8 2025'),
    m('asr', 'sherpa-onnx-paraformer-en-2024-03-09', 'FunASR Paraformer 英文'),
    m('asr', 'sherpa-onnx-paraformer-trilingual-zh-cantonese-en', 'FunASR Paraformer 中粤英'),
    m('asr', 'sherpa-onnx-streaming-paraformer-trilingual-zh-cantonese-en', '流式 Paraformer 中粤英'),
    m('asr', 'sherpa-onnx-streaming-zipformer-zh-int8-2025-06-30', '流式 Zipformer 中文 INT8'),
    m('asr', 'sherpa-onnx-streaming-zipformer-en-2023-06-26', '流式 Zipformer 英文'),
    m('asr', 'sherpa-onnx-streaming-zipformer-multi-zh-hans-int8-2023-12-13', '流式 Zipformer 多口音中文 INT8'),
    m('asr', 'sherpa-onnx-streaming-zipformer-ctc-zh-int8-2025-06-30', '流式 Zipformer CTC 中文 INT8'),
    m('asr', 'sherpa-onnx-fire-red-asr2-ctc-zh_en-int8-2026-02-25', 'FireRed ASR2 CTC 中英 INT8'),
    m('asr', 'sherpa-onnx-fire-red-asr2-zh_en-int8-2026-02-26', 'FireRed ASR2 中英 INT8'),
    m('asr', 'sherpa-onnx-whisper-turbo', 'Sherpa Whisper Turbo'),
    m('asr', 'sherpa-onnx-whisper-distil-large-v3.5', 'Whisper Distil Large v3.5'),
    m('asr', 'sherpa-onnx-whisper-distil-large-v3', 'Whisper Distil Large v3'),
    m('asr', 'sherpa-onnx-moonshine-base-zh-quantized-2026-02-27', 'Moonshine Base 中文'),
    m('asr', 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8', 'NeMo Parakeet v3 INT8'),
    m('asr', 'sherpa-onnx-nemo-canary-180m-flash-en-es-de-fr-int8', 'NeMo Canary 180M 多语 INT8'),
    m('asr', 'sherpa-onnx-zipformer-ja-reazonspeech-2024-08-01', 'Zipformer 日语'),
    m('asr', 'sherpa-onnx-zipformer-korean-2024-06-24', 'Zipformer 韩语'),
    m('asr', 'sherpa-onnx-zipformer-cantonese-2024-03-13', 'Zipformer 粤语'),
    m('asr', 'sherpa-onnx-wenetspeech-yue-u2pp-conformer-ctc-zh-en-cantonese-int8-2025-09-10', 'WenetSpeech 粤语 INT8'),
    m('asr', 'sherpa-onnx-zipformer-ctc-small-zh-int8-2025-07-16', 'Zipformer CTC Small 中文 INT8'),
    m('asr', 'sherpa-onnx-dolphin-base-ctc-multi-lang-int8-2025-04-02', 'Dolphin Base 多语 INT8'),
    m('asr', 'sherpa-onnx-zipformer-ru-int8-2025-04-20', 'Zipformer 俄语 INT8'),
    m('asr', 'sherpa-onnx-zipformer-vi-int8-2025-04-20', 'Zipformer 越南语 INT8'),
    m('asr', 'sherpa-onnx-zipformer-thai-2024-06-20', 'Zipformer 泰语'),
    m('tts', 'kokoro-multi-lang-v1_1', 'Kokoro 多语 v1.1'),
    m('tts', 'kokoro-int8-multi-lang-v1_1', 'Kokoro 多语 v1.1 INT8'),
    m('tts', 'matcha-icefall-zh-en', 'Matcha 中英 TTS'),
    m('tts', 'matcha-icefall-en_US-ljspeech', 'Matcha 英文 TTS'),
    m('tts', 'vits-zh-hf-fanchen-C', 'VITS 中文 繁辰 C'),
    m('tts', 'vits-zh-hf-fanchen-unity', 'VITS 中文 繁辰 Unity'),
    m('tts', 'vits-zh-hf-theresa', 'VITS 中文 Theresa'),
    m('tts', 'vits-zh-hf-keqing', 'VITS 中文 刻晴'),
    m('tts', 'vits-zh-hf-echo', 'VITS 中文 Echo'),
    m('tts', 'vits-zh-hf-eula', 'VITS 中文 Eula'),
    m('tts', 'vits-piper-zh_CN-huayan-medium', 'Piper 中文 华妍'),
    m('tts', 'vits-piper-zh_CN-chaowen-medium', 'Piper 中文 超文'),
    m('tts', 'vits-piper-zh_CN-xiao_ya-medium-int8', 'Piper 中文 小雅 INT8'),
    m('tts', 'sherpa-onnx-vits-zh-ll', 'VITS 中文 LL'),
    m('tts', 'sherpa-onnx-zipvoice-distill-fp32-zh-en-emilia', 'ZipVoice 中英 FP32')
  ],
  matting: [
    m('matting', 'modnet-preview', 'MODNet（预览档）', { vram: 1, license: 'Apache-2.0' }),
    m('matting', 'modnet-preview-fp16', 'MODNet FP16（预览档）', { vram: 1, license: 'Apache-2.0' }),
    m('matting', 'modnet-webcam', 'MODNet Webcam（预览档·视频）', { vram: 1, license: 'Apache-2.0' }),
    m('matting', 'birefnet-portrait-fp16', 'BiRefNet Portrait FP16（成片档·口播推荐）', { vram: 3, license: 'MIT' }),
    m('matting', 'birefnet-portrait', 'BiRefNet Portrait FP32（成片档）', { vram: 4, license: 'MIT' }),
    m('matting', 'birefnet-matting', 'BiRefNet Matting（成片档·发丝）', { vram: 3, license: 'MIT' }),
    m('matting', 'birefnet-hr-matting', 'BiRefNet HR Matting（成片档·高分辨率发丝）', { vram: 4, license: 'MIT' }),
    m('matting', 'birefnet-general-fp16', 'BiRefNet General FP16（成片档）', { vram: 3, license: 'MIT' }),
    m('matting', 'birefnet-general-244', 'BiRefNet General epoch244（成片档·最新权重）', { vram: 4, license: 'MIT' }),
    m('matting', 'birefnet-hr-general', 'BiRefNet HR General（成片档·高清通用）', { vram: 4, license: 'MIT' }),
    m('matting', 'birefnet-dis', 'BiRefNet DIS（成片档·Dichotomous）', { vram: 4, license: 'MIT' }),
    m('matting', 'birefnet-lite', 'BiRefNet Lite（成片档·更快）', { vram: 2, license: 'MIT' }),
    m('matting', 'birefnet-lite-fp16', 'BiRefNet Lite FP16（成片档·更快）', { vram: 2, license: 'MIT' }),
    m('matting', 'ben2-fp16', 'BEN2 FP16（成片档·新一代高质量）', { vram: 4, license: 'MIT' }),
    m('matting', 'isnet-general', 'IS-Net DIS（成片档·通用高清）', { vram: 3, license: 'MIT' }),
    m('matting', 'isnet-general-q8', 'IS-Net DIS Q8（成片档）', { vram: 2, license: 'MIT' }),
    m('matting', 'depth-anything-v2-small', '深度图 Depth Anything V2 Small（万物生长用，不是抠像）', { vram: 1, license: 'Apache-2.0' }),
    m('matting', 'u2net-human', 'U²-Net 人像（成片档）', { vram: 2, license: 'Apache-2.0' }),
    m('matting', 'u2netp', 'U²-NetP 轻量（成片档）', { vram: 1, license: 'Apache-2.0' }),
    m('matting', 'rmbg-2.0-fp16', 'RMBG-2.0 FP16（高质量·仅非商用）', { vram: 4, license: 'CC-BY-NC 非商用' }),
    m('matting', 'rmbg-1.4', 'RMBG-1.4（仅非商用）', { vram: 3, license: 'BRIA 非商用' })
  ],
  sd: [
    // 图像：SD 1.x / 2.x / XL 与社区微调
    m('image', 'sd15', 'SD 1.5（v1-5-pruned）', { vram: 4, license: 'OpenRAIL-M' }),
    m('image', 'sdxl-base', 'SDXL Base 1.0', { vram: 8, license: 'OpenRAIL++-M' }),
    m('image', 'sdxl-turbo', 'SDXL Turbo（1 步）', { vram: 8, license: 'Stability 非商用' }),
    m('image', 'sd-turbo', 'SD Turbo（1 步）', { vram: 4, license: 'Stability 非商用' }),
    m('image', 'realistic-vision-51', 'Realistic Vision 5.1', { vram: 4, license: 'OpenRAIL-M' }),
    m('image', 'openjourney-v4', 'OpenJourney v4', { vram: 4, license: 'OpenRAIL-M' }),
    m('image', 'analog-diffusion', 'Analog Diffusion', { vram: 4, license: 'OpenRAIL-M' }),
    m('image', 'juggernaut-xl-v9', 'Juggernaut XL v9（写实 SDXL）', { vram: 8, license: 'OpenRAIL-M' }),
    // 图像：蒸馏 / 极小 U-Net
    m('image', 'ssd-1b', 'SSD-1B（省 33% 时间）', { vram: 6, license: 'Apache-2.0' }),
    m('image', 'segmind-vega', 'Segmind Vega', { vram: 8, license: 'Apache-2.0' }),
    m('image', 'sdxs-512', 'SDXS-512（1 步极快）', { vram: 4, license: 'OpenRAIL++' }),
    m('image', 'sdxs-09', 'SDXS-512-0.9', { vram: 4, license: 'OpenRAIL++' }),
    // 图像：SD 3.5
    m('image', 'sd35-large', 'SD 3.5 Large FP8（clip_l+clip_g+t5xxl）', { vram: 12, license: 'Stability 社区' }),
    m('image', 'sd35-medium', 'SD 3.5 Medium', { vram: 8, license: 'Stability 社区', note: 'SD 3.5 Medium。需要 clip_l + clip_g + t5xxl 三个文本编码器。引擎文档 docs/sd3.md。' }),
    // 图像：FLUX.1 / FLUX.2
    m('image', 'flux1-schnell', 'FLUX.1 schnell（Q4_K）', { vram: 12, license: 'Apache-2.0' }),
    m('image', 'flux1-dev', 'FLUX.1 dev（Q4_K）', { vram: 12, license: 'FLUX dev 非商用' }),
    m('image', 'flux1-kontext', 'FLUX.1 Kontext dev（图像编辑）', { vram: 12, license: 'FLUX dev 非商用' }),
    m('image', 'flux2-dev', 'FLUX.2 dev 32B', {
      vram: 24,
      license: 'FLUX.2 dev 非商用（BFL Non-Commercial）',
      note: '32B 整流变换器，能生成也能编辑/多图参考。需要 VAE flux2_ae + 文本编码器 Mistral-Small-3.2-24B（这是全家族里唯一用 Mistral 的）。官方 cfg 1.0。24GB 显存跑 Q4 量化比较稳。'
    }),
    m('image', 'flux2-klein-4b', 'FLUX.2 klein 4B（蒸馏 · 4 步）', {
      vram: 8,
      license: 'Apache-2.0',
      note: '4B 整流变换器，Apache-2.0 可商用。文本编码器是 **Qwen3-4B**（不是 Mistral，这点常搞错）+ VAE flux2_ae。蒸馏版：官方 cfg 1.0 / 4 步，别用 cfg 7 否则过饱和。支持文生图、图像编辑、多图参考。3090/4070 级别显卡就能跑。'
    }),
    m('image', 'flux2-klein-base-4b', 'FLUX.2 klein base 4B（非蒸馏）', {
      vram: 8,
      license: 'Apache-2.0',
      note: '同 klein 4B 的组件（Qwen3-4B + flux2_ae），但**没有蒸馏**：官方 cfg 4.0 / 20 步，出图更慢但可控性更好。'
    }),
    m('image', 'flux2-klein-9b', 'FLUX.2 klein 9B（蒸馏 · 4 步）', {
      vram: 12,
      license: 'Apache-2.0',
      note: '9B 版，文本编码器是 **Qwen3-8B**（比 4B 版大一档）+ VAE flux2_ae。蒸馏：cfg 1.0 / 4 步。'
    }),
    m('image', 'flux2-klein-base-9b', 'FLUX.2 klein base 9B（非蒸馏）', {
      vram: 12,
      license: 'Apache-2.0',
      note: '同 klein 9B 组件（Qwen3-8B + flux2_ae），非蒸馏：cfg 4.0 / 20 步。'
    }),
    // 图像：Qwen-Image
    m('image', 'qwen-image', 'Qwen-Image', { vram: 16, license: 'Apache-2.0' }),
    m('image', 'qwen-image-edit', 'Qwen-Image-Edit', { vram: 16, license: 'Apache-2.0' }),
    // unsloth 合集（huggingface.co/unsloth）里的新版：结构和组件同上一行，Q4_K_S 主模型 11.8GB
    m('image', 'qwen-image-2512', 'Qwen-Image-2512（unsloth GGUF · 字和排版更准）', {
      vram: 12,
      license: 'Apache-2.0',
      note: 'Qwen-Image 的 2025-12 版文生图，unsloth/Qwen-Image-2512-GGUF 的 Q4_K_S。组件同 Qwen-Image：Qwen2.5-VL + mmproj + qwen_image_vae（已装过 Qwen-Image 的不用重下）。12GB 显卡放不下的层 sd.cpp 会挪到内存，慢一些。'
    }),
    m('image', 'qwen-image-edit-2511', 'Qwen-Image-Edit-2511（unsloth GGUF · 指令改图）', {
      vram: 12,
      license: 'Apache-2.0',
      note: 'Qwen-Image-Edit 的 2025-11 版，unsloth/Qwen-Image-Edit-2511-GGUF 的 Q4_K_S，按一句话改图（可给几张参考图）。组件同 Qwen-Image-Edit。'
    }),
    m('image', 'qwen-image-layered', 'Qwen-Image-Layered', { vram: 16, license: 'Apache-2.0', note: 'Qwen-Image 的分层版本。组件同 Qwen-Image：Qwen2.5-VL + mmproj + qwen_image_vae。引擎文档 docs/qwen_image.md。' }),
    /**
     * Qwen-Image 2.1（2026-09-20）：7B，**能直接出透明背景 PNG** —— 透明与否由提示词决定，
     * 程序按官方格式包提示词（shared/sdFolders.ts 的 sdTransparentPrompt）。
     * 组件和老 Qwen-Image 不通用：Qwen3-VL-8B + 它自己的 qwen_image_2.1_vae。
     * 许可是 Qwen Research（非商用），这一条必须写在标签上 —— AI 剪辑出的片子多半要商用。
     */
    m('image', 'qwen-image-2.1-turbo', 'Qwen-Image 2.1 Turbo（8 步 · 能出透明 PNG）', {
      vram: 12,
      license: 'Qwen Research（非商用，商用需另签授权）',
      note:
        'Qwen-Image 2.1 的 8 步蒸馏版，AI 剪辑出素材首选（8 步、cfg 1，计算量约是 base 的 1/5）。**能直接出透明背景 PNG**：generate_asset 传 transparent=true，程序把提示词包成官方 RGBA 格式（This is an RGBA image with transparency…），出来的图带 alpha、入库标成透明叠加层。' +
        '组件和老 Qwen-Image 不通用：文本编码器 Qwen3-VL-8B（Q4_K_M 约 5GB）+ VAE qwen_image_2.1_vae（0.7GB），整包约 9.9GB；拿参考图编辑另需 Qwen3-VL-8B 的 mmproj（1.2GB，「组件·Qwen3-VL 8B mmproj」单独下）。' +
        '官方 cfg 1.0 / 8 步 + 固定 sigma 表，程序自动带上；尺寸按 32 对齐。**要 2026-09-20 之后的引擎**：引擎配置 → 下载引擎，装 1d0a58a 版。12GB 显存可跑（自动 --offload-to-cpu）。' +
        '许可是 Qwen Research License：只许研究 / 评估，商用要找通义另签。引擎文档 docs/qwen_image_2.1.md。'
    }),
    m('image', 'qwen-image-2.1', 'Qwen-Image 2.1（能出透明 PNG）', {
      vram: 12,
      license: 'Qwen Research（非商用，商用需另签授权）',
      note:
        'Qwen-Image 2.1 base：文生图 + 参考图编辑，字写得准、版式好，**能直接出透明背景 PNG**（generate_asset 传 transparent=true）。官方 cfg 6.0 / 20 步 / euler，比 Turbo 慢但可控性更好。' +
        '组件同 Turbo：Qwen3-VL-8B + qwen_image_2.1_vae（和老 Qwen-Image 的 VAE / Qwen2.5-VL 都不通用），编辑另需 Qwen3-VL-8B 的 mmproj。**要 2026-09-20 之后的引擎（1d0a58a）**。' +
        '许可是 Qwen Research License：只许研究 / 评估，商用要找通义另签。引擎文档 docs/qwen_image_2.1.md。'
    }),
    // 图像：Chroma
    m('image', 'chroma1-hd', 'Chroma1-HD', { vram: 12, license: 'Apache-2.0' }),
    m('image', 'chroma1-radiance', 'Chroma1-Radiance', { vram: 12, license: 'Apache-2.0', note: 'Chroma1-Radiance，Chroma 的 radiance 变体。引擎文档 docs/chroma_radiance.md。' }),
    // 图像：Z-Image
    m('image', 'z-image', 'Z-Image（base）', {
      vram: 6,
      license: 'Apache-2.0',
      note: '文本编码器 Qwen3-4B + VAE 用的是 **FLUX.1-schnell 的 ae**（本地按 ae_z_image 存）。base 版官方 cfg 5.0。官方说 4GB 显存都能跑（Q4_K_M 量化）。'
    }),
    m('image', 'z-image-turbo', 'Z-Image Turbo（蒸馏 · 8 步）', {
      vram: 4,
      license: 'Apache-2.0',
      note: '蒸馏版：官方 cfg 1.0 / 8 步，最省显存的一档（Q4_K_M 在 4GB 卡上能跑）。组件同 base：Qwen3-4B-Instruct + FLUX.1-schnell 的 ae。'
    }),
    // 图像：其他 DiT
    m('image', 'ovis-image', 'Ovis-Image 7B', {
      vram: 8,
      license: 'Apache-2.0',
      note: '文本编码器是专用的 ovis_2.5（5GB，不能拿别的顶）+ VAE 用 FLUX.1-schnell 的 ae。官方 cfg 5.0，引擎会自动加 --offload-to-cpu 并在扩散模型上开 flash attention 省显存。'
    }),
    m('image', 'hidream-o1', 'HiDream-O1-Image', { vram: 16, license: '以模型页为准（未核实）', note: 'HiDream-O1 图像模型，引擎有专门的加载路径。引擎文档 docs/hidream_o1_image.md。' }),
    m('image', 'boogu-image', 'Boogu Image', { vram: 16, license: '以模型页为准（未核实）', note: 'Boogu 图像模型。引擎文档 docs/boogu_image.md。' }),
    m('image', 'boogu-image-edit', 'Boogu Image Edit', { vram: 16, license: '以模型页为准（未核实）', note: 'Boogu 的图像编辑版，用 -r 传参考图。引擎文档 docs/boogu_image.md。' }),
    m('image', 'anima', 'Anima', { vram: 8, license: '以模型页为准（未核实）', note: 'Anima 图像模型。引擎文档 docs/anima.md。' }),
    m('image', 'anima2', 'Anima2', { vram: 8, license: '以模型页为准（未核实）', note: 'Anima 第二代。引擎文档 docs/anima.md。' }),
    m('image', 'ernie-image', 'ERNIE-Image', { vram: 12, license: '以模型页为准（未核实）', note: '百度 ERNIE-Image。引擎文档 docs/ernie_image.md。' }),
    m('image', 'ernie-image-turbo', 'ERNIE-Image Turbo', { vram: 12, license: '以模型页为准（未核实）', note: 'ERNIE-Image 的蒸馏版，步数更少。引擎文档 docs/ernie_image.md。' }),
    m('image', 'krea2', 'Krea-2', { vram: 16, license: '以模型页为准（未核实）', note: 'Krea 2，引擎 2026/06 起支持。引擎文档 docs/krea2.md。' }),
    m('image', 'krea2-turbo', 'Krea-2 Turbo', { vram: 16, license: '以模型页为准（未核实）', note: 'Krea 2 蒸馏版。引擎文档 docs/krea2.md。' }),
    m('image', 'mage-flow', 'Mage-Flow', { vram: 16, license: '以模型页为准（未核实）', note: 'Mage-Flow 图像模型。引擎文档 docs/mage_flow.md。没有一键下载：microsoft/Mage-Flow 仓库要登录 HuggingFace 同意条款后手动下载。' }),
    m('image', 'mage-flow-turbo', 'Mage-Flow Turbo', { vram: 16, license: '以模型页为准（未核实）', note: 'Mage-Flow 蒸馏版。引擎文档 docs/mage_flow.md。没有一键下载：microsoft/Mage-Flow-Turbo 仓库要登录 HuggingFace 同意条款后手动下载。' }),
    m('image', 'longcat-image', 'LongCat Image', { vram: 12, license: '以模型页为准（未核实）', note: '美团 LongCat 图像模型。引擎文档 docs/longcat_image.md。' }),
    m('image', 'longcat-image-edit', 'LongCat Image Edit', { vram: 12, license: '以模型页为准（未核实）', note: 'LongCat 的编辑版，用 -r 传参考图。引擎文档 docs/longcat_image.md。' }),
    m('image', 'minit2i', 'MiniT2I', { vram: 4, license: '以模型页为准（未核实）', note: '极小的文生图模型，显存要求很低。引擎文档 docs/minit2i.md。' }),
    m('image', 'pid', 'PiD PixelDiT（超分）', { vram: 8, license: '以模型页为准（未核实）', note: 'PiD（PixelDiT）：像素域扩散，引擎 2026/05 起支持。引擎文档 docs/pid.md。' }),
    m('image', 'lens', 'Lens', { vram: 16, license: '以模型页为准（未核实）', note: 'Lens 用的是「Lens DiT + FLUX.2 的 VAE + GPT-OSS-20B 当文本编码器」这套组合，文本编码器很大，显存要留够。引擎文档 docs/lens.md。' }),
    m('image', 'sefi-image', 'SeFi-Image', { vram: 8, license: '以模型页为准（未核实 · gated）', note: 'SeFi-Image，HuggingFace 上是 gated 仓库，要先在模型页同意条款才能下载。引擎文档 docs/sefi_image.md。' }),
    m('image', 'sensenova-u1', 'SenseNova-U1.5', { vram: 16, license: '以模型页为准（未核实）', note: '商汤 SenseNova U1.5。引擎文档 docs/sensenova_u1.md。没有一键下载：要整个仓库的分片 safetensors 加索引文件，按文档手动放。' }),
    m('image', 'ideogram4', 'Ideogram 4', { vram: 24, license: '以模型页为准（未核实）', note: 'Ideogram 4，引擎 2026/06 起支持本地推理。引擎文档 docs/ideogram4.md。没有一键下载：官方只给 FP8 权重，要先按文档用脚本转格式。' }),
    /**
     * 2026-11 新增（HuggingFace 上核对过文件）：Boogu 的 Turbo 版、FLUX.1 Krea，以及一批 Q8_0 高精度版 ——
     * 画质比 Q4 更接近原版，给 16GB 以上显存的机器用（FLUX.2 dev Q8 要 40GB 级）。组件和 Q4 版完全一样，下过的不重下。
     */
    m('image', 'boogu-image-turbo', 'Boogu Image Turbo', { vram: 24, license: '以模型页为准（未核实）', note: 'Boogu 的少步数版。主模型 bf16 约 19GB，自动开 --offload-to-cpu；配 FLUX.1 的 ae + Qwen3-VL-8B。' }),
    m('image', 'flux1-krea-dev', 'FLUX.1 Krea dev（Q4_K_M）', { vram: 10, license: 'FLUX.1 dev 非商用', note: 'Krea 和 BFL 合作调的 FLUX.1 dev，写实质感更好、少「AI 味」。6.5GB，组件同 FLUX.1。' }),
    m('image', 'flux1-krea-dev-q8', 'FLUX.1 Krea dev（Q8_0 高精度）', { vram: 16, license: 'FLUX.1 dev 非商用', note: '11.8GB。' }),
    m('image', 'flux1-dev-q8', 'FLUX.1 dev（Q8_0 高精度）', { vram: 16, license: 'FLUX.1 dev 非商用', note: '11.8GB。' }),
    m('image', 'flux1-kontext-q8', 'FLUX.1 Kontext dev（Q8_0 高精度 · 改图）', { vram: 16, license: 'FLUX.1 dev 非商用', note: '11.8GB。' }),
    m('image', 'flux2-dev-q8', 'FLUX.2 dev（Q8_0 高精度）', { vram: 40, license: 'FLUX.2 dev 非商用', note: '主模型 32.6GB + Mistral 编码器 16.8GB；48GB 显存或大内存 + offload。' }),
    m('image', 'flux2-klein-4b-q8', 'FLUX.2 klein 4B（Q8_0 高精度）', { vram: 10, license: 'Apache-2.0', note: '4GB，比 Q4_0 细节更稳。' }),
    m('image', 'flux2-klein-9b-q8', 'FLUX.2 klein 9B（Q8_0 高精度）', { vram: 16, license: 'FLUX.2 klein 非商用', note: '9.3GB，配 Qwen3-8B 编码器。' }),
    m('image', 'qwen-image-q8', 'Qwen-Image（Q8_0 高精度）', { vram: 24, license: 'Apache-2.0', note: '20.3GB，中文字渲染更准。' }),
    m('image', 'qwen-image-2512-q8', 'Qwen-Image-2512（Q8_0 高精度）', { vram: 24, license: 'Apache-2.0', note: '20.8GB。' }),
    m('image', 'qwen-image-edit-2511-q8', 'Qwen-Image-Edit-2511（Q8_0 高精度 · 改图）', { vram: 24, license: 'Apache-2.0', note: '20.8GB。' }),
    m('image', 'qwen-image-2.1-q8', 'Qwen-Image 2.1（Q8_0 高精度 · 透明 PNG）', { vram: 16, license: '研究用途', note: '7.1GB，配 Qwen3-VL-8B + 2.1 自己的 VAE。' }),
    m('image', 'qwen-image-2.1-turbo-q8', 'Qwen-Image 2.1 Turbo（Q8_0 高精度 · 透明 PNG）', { vram: 16, license: '研究用途', note: '7.1GB，8 步。' }),
    m('image', 'z-image-turbo-q8', 'Z-Image Turbo（Q8_0 高精度）', { vram: 12, license: 'Apache-2.0', note: '6.7GB，8 步，可商用。' }),
    m('image', 'z-image-q8', 'Z-Image（Q8_0 高精度）', { vram: 12, license: 'Apache-2.0', note: '6.7GB，非蒸馏版，cfg 5。' }),
    m('image', 'chroma1-hd-q8', 'Chroma1-HD（Q8_0 高精度）', { vram: 16, license: 'Apache-2.0', note: '9.1GB。' }),
    m('image', 'ovis-image-q8', 'Ovis-Image 7B（Q8_0 高精度）', { vram: 16, license: 'Apache-2.0', note: '7.3GB。' }),
    /**
     * 视频：本机显卡生视频（AI 画布的视频节点、AI 对话的 generate_video；规格表 shared/localVideo.ts，管线 main/sdVideo.ts）。
     * 显存分档按 8GB / 12GB 显卡实际能跑的写：权重放内存（--offload-to-cpu）+ VAE 分块解码，所以 14B 那几个 12GB 卡也能跑，
     * 代价是要 32GB 内存、慢。下载大小 = 主模型 + 配套（umt5 5.6GB 和 VAE 各家族共用，下过一次就不再下）。
     */
    // ---- 8GB 显卡 ----
    m('video', 'wan22-ti2v-5b-turbo', 'Wan2.2 TI2V 5B Turbo（4 步 · 8G 卡推荐）', {
      vram: 8,
      license: 'Apache-2.0',
      note: '文生 / 首帧图生视频，720P 24fps，最长 5 秒，4 步出片。主模型 Q4_K_M 3.2GB + wan2.2_vae 1.3GB + umt5 5.6GB，整包约 10GB。6GB 显卡用 480P 也能跑。'
    }),
    m('video', 'wan22-ti2v-5b', 'Wan2.2 TI2V 5B（原版 30 步）', {
      vram: 8,
      license: 'Apache-2.0',
      note: '文生 / 首帧图生视频，720P 24fps，最长 5 秒。比 Turbo 稳、慢 7 倍左右。主模型 Q4_K_S 2.9GB + wan2.2_vae + umt5，整包约 10GB。'
    }),
    m('video', 'wan21-t2v-1.3b', 'Wan2.1 T2V 1.3B（6G 卡可用）', {
      vram: 6,
      license: 'Apache-2.0',
      note: '只做文生视频，480P 16fps，最长 5 秒，显存要求最低、画质一般。主模型 Q8_0 1.5GB + wan_2.1_vae 0.24GB + umt5 5.6GB。'
    }),
    m('video', 'wan21-vace-1.3b', 'Wan2.1 VACE 1.3B（参考图出演）', {
      vram: 8,
      license: 'Apache-2.0',
      note: '文生视频，或接一张参考图（人物 / 物件）让它出演，480P 16fps，最长 5 秒。主模型 Q8_0 2.2GB + wan_2.1_vae + umt5。'
    }),
    // ---- 12GB 显卡 ----
    m('video', 'wan22-i2v-a14b-4step', 'Wan2.2 I2V A14B 4 步蒸馏（12G 卡推荐 · 图生 / 首尾帧）', {
      vram: 12,
      license: 'Apache-2.0',
      note: 'lightx2v 4 步蒸馏版：首帧图生 / 首尾帧，本地画质最好的一档，480P / 720P 16fps，最长 5 秒。两个专家各 8.2GB（Q4_K_S）+ wan_2.1_vae + umt5，整包约 22GB；电脑内存要 32GB。'
    }),
    m('video', 'hunyuan-video-15-480p-t2v', 'HunyuanVideo 1.5 480P 文生视频', {
      vram: 12,
      license: '腾讯混元社区许可（不适用欧盟 / 英国 / 韩国）',
      note: '腾讯混元 8.3B，cfg 蒸馏版，480P 24fps，最长 5 秒，中文提示词理解好。主模型 Q4_K_M 4.7GB + VAE 2.4GB + Qwen2.5-VL 7B 4.4GB + byt5 0.4GB，整包约 12GB。还没在本机实测过。'
    }),
    m('video', 'hunyuan-video-15-480p-i2v', 'HunyuanVideo 1.5 480P 图生视频', {
      vram: 12,
      license: '腾讯混元社区许可（不适用欧盟 / 英国 / 韩国）',
      note: '首帧图生视频，cfg 蒸馏版，480P 24fps，最长 5 秒。组件同 HunyuanVideo 1.5 文生视频。还没在本机实测过。'
    }),
    m('video', 'wan21-t2v-14b', 'Wan2.1 T2V 14B', { vram: 12, license: 'Apache-2.0', note: '文生视频，480P / 720P 16fps。主模型 Q4_K_S 8.6GB；12GB 卡能跑但慢（25 步）。' }),
    m('video', 'wan21-i2v-14b', 'Wan2.1 I2V 14B 480P', { vram: 12, license: 'Apache-2.0', note: '首帧图生视频，480P 16fps。主模型 Q4_K_S 9.7GB + CLIP Vision H 1.2GB；12GB 卡能跑但慢，新机器优先用 Wan2.2 I2V A14B 4 步版。' }),
    m('video', 'wan21-flf2v-14b', 'Wan2.1 FLF2V 14B（首尾帧）', { vram: 12, license: 'Apache-2.0', note: '首尾帧生视频，480P / 720P 16fps。主模型 Q4_K_S 9.7GB + CLIP Vision H；12GB 卡能跑但慢。' }),
    // ---- 16GB 以上（12GB 卡 + 32GB 内存也能跑，很慢）----
    m('video', 'wan22-t2v-a14b', 'Wan2.2 T2V A14B（MoE · 18 步）', { vram: 16, license: 'Apache-2.0', note: '文生视频。两个专家各 8.2GB（Q4_K_S）+ wan_2.1_vae + umt5，内存要 32GB。' }),
    m('video', 'wan22-i2v-a14b', 'Wan2.2 I2V A14B（MoE · 20 步）', { vram: 16, license: 'Apache-2.0', note: '首帧图生 / 首尾帧。两个专家各 8.2GB（Q4_K_S）+ wan_2.1_vae + umt5，内存要 32GB。比 4 步蒸馏版慢 10 倍左右。' }),
    m('video', 'wan21-vace-14b', 'Wan 2.1 VACE 14B', { vram: 12, license: 'Apache-2.0', note: 'Wan 2.1 VACE（可控编辑）。本地生视频还没接 VACE 14B（只接了 1.3B），现在只能下载备用。引擎文档 docs/wan.md。' }),
    // 视频：其他（本地生视频还没接这些，只能下载备用）
    m('video', 'hunyuan-video-15', 'HunyuanVideo 1.5（720P 原版）', { vram: 24, license: '腾讯混元社区许可（不适用欧盟 / 英国 / 韩国）', note: '腾讯混元视频 1.5 的 720P 原版，没有一键下载。12GB 卡请用上面的 480P 版。引擎文档 docs/hunyuan_video.md。' }),
    m('video', 'ltx23-distilled', 'LTX-2.3 22B Distilled（音视频）', { vram: 16, license: 'LTX 许可', note: 'LTX-2.3 22B 蒸馏版（能出音视频）。组件：video_vae + audio_vae + Gemma-3-12B + embeddings connectors。引擎文档 docs/ltx2.md。' }),
    m('video', 'ltx23-dev', 'LTX-2.3 22B Dev', { vram: 24, license: 'LTX 许可', note: 'LTX-2.3 22B dev。需要 video_vae + audio_vae + Gemma-3-12B 文本编码器 + embeddings connectors 四件套。引擎文档 docs/ltx2.md。' }),
    /**
     * LTX-2.5（2026-08）：和 2.3 同一套 transformer / VAE 结构，但文本编码器换成了 **LTX 微调过的 Gemma 4 12B**
     * （投影层打包在里面，所以不要 embeddings connectors；Google 原版 Gemma 4 顶不了）。
     * 视频 VAE 必须用 **conv** 版 —— 默认那个是扩散解码器，引擎没实现。组件和 2.3 一个都不通用。
     */
    m('video', 'ltx25-distilled', 'LTX-2.5 22B Distilled（音视频 · 8 步）', {
      vram: 16,
      license: 'LTX-2 社区许可（有营收门槛，商用前核对）',
      note:
        'LTX-2.5 22B 蒸馏版（能同时出画面和声音，8 步、cfg 1）。组件和 LTX-2.3 不通用：文本编码器是 LTX 版 Gemma 4 12B（自带投影，不要 connectors，INT8 convrot 约 15.4GB）+ 视频 VAE（conv 版，1.45GB）+ 音频 VAE（0.36GB）；主模型 UD-Q4_K_XL 14GB，整包约 31GB，磁盘先留够。' +
        '要 2026-08 之后的引擎（1d0a58a 可以）。本地生视频还没接 LTX（要 16GB 以上显存），现在只能下载备用。引擎文档 docs/ltx2.md。'
    }),
    m('video', 'ltx25-dev', 'LTX-2.5 22B Dev', {
      vram: 24,
      license: 'LTX-2 社区许可（有营收门槛，商用前核对）',
      note:
        'LTX-2.5 22B dev（非蒸馏，30 步、cfg 3）。组件同 LTX-2.5 Distilled：LTX 版 Gemma 4 12B + conv 视频 VAE + 音频 VAE。本地生视频还没接 LTX，现在只能下载备用。引擎文档 docs/ltx2.md。'
    }),
    m('video', 'minimax-h3', 'MiniMax-H3（音视频 / 参考）', { vram: 24, license: '以模型页为准（未核实）', note: 'MiniMax-H3 音视频模型，引擎 day-1 支持。需要 video_vae + audio_vae 两个 VAE。本地生视频还没接它（要 24GB 以上显存）。引擎文档 docs/minimax_h3.md。' }),
    m('video', 'lingbot-video', 'LingBot Video', { vram: 24, license: '以模型页为准（未核实）', note: 'LingBot 视频模型。本地生视频还没接它。引擎文档 docs/lingbot_video.md。' }),
    m('video', 'animatediff-motion', 'AnimateDiff 运动模块（SD1.5）', { vram: 4, license: '以模型页为准（未核实）', note: 'AnimateDiff 运动模块，挂在 SD1.5 上做短动画。本软件还没有生成入口。引擎文档 docs/animatediff.md。' }),
    // 组件：文本编码器 / VAE / connectors（单独下载，供各家族模型使用）
    m('image', 'comp-flux-clip-l', '组件·FLUX clip_l', { license: 'FLUX' }),
    m('image', 'comp-flux-t5xxl-fp16', '组件·FLUX T5XXL FP16', { license: 'Apache-2.0' }),
    m('image', 'comp-flux-t5xxl-fp8', '组件·FLUX T5XXL FP8', { license: 'Apache-2.0' }),
    m('image', 'comp-flux-ae', '组件·FLUX VAE', { license: 'FLUX' }),
    m('image', 'comp-flux2-ae', '组件·FLUX.2 VAE', { license: 'FLUX2' }),
    m('image', 'comp-mistral-small3.2', '组件·FLUX.2 Mistral 编码器', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen25vl-7b', '组件·Qwen2.5-VL 7B', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen25vl-mmproj', '组件·Qwen2.5-VL mmproj', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen3vl-4b', '组件·Qwen3-VL 4B', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen3vl-8b', '组件·Qwen3-VL 8B', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen3vl-8b-mmproj', '组件·Qwen3-VL 8B mmproj（Qwen-Image 2.1 编辑用）', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen-image-2.1-vae', '组件·Qwen-Image 2.1 VAE', { license: 'Qwen Research（非商用）' }),
    m('image', 'comp-qwen3-4b', '组件·Qwen3 4B', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen3-8b', '组件·Qwen3 8B', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen3-06b-base', '组件·Qwen3 0.6B Base（Anima 编码器）', { license: 'Apache-2.0' }),
    m('image', 'comp-ministral3-3b', '组件·Ministral 3 3B（ERNIE-Image 编码器）', { license: 'Apache-2.0' }),
    m('image', 'comp-flan-t5-large', '组件·flan-t5-large（MiniT2I 编码器）', { license: 'Apache-2.0' }),
    m('image', 'comp-ovis-2.5', '组件·Ovis 2.5 编码器', { license: 'Apache-2.0' }),
    m('image', 'comp-qwen-image-vae', '组件·Qwen-Image VAE', { license: 'Apache-2.0' }),
    m('image', 'comp-ae-z-image', '组件·Z-Image / FLUX VAE(ae)', { license: 'Apache-2.0' }),
    m('image', 'comp-wan21-vae', '组件·Wan 2.1 VAE', { license: 'Apache-2.0' }),
    m('image', 'comp-wan22-vae', '组件·Wan 2.2 VAE', { license: 'Apache-2.0' }),
    m('image', 'comp-umt5-xxl', '组件·umt5-xxl 编码器', { license: 'Apache-2.0' }),
    m('image', 'comp-clip-vision-h', '组件·CLIP Vision H', { license: 'Apache-2.0' }),
    m('image', 'comp-hunyuanvideo15-vae', '组件·HunyuanVideo 1.5 VAE', { license: '腾讯混元社区许可' }),
    m('image', 'comp-byt5-glyph', '组件·byt5 glyph 编码器（HunyuanVideo 1.5）', { license: 'Apache-2.0' }),
    m('image', 'comp-gemma3-12b', '组件·Gemma-3 12B', { license: 'Gemma' }),
    m('image', 'comp-ltx-connectors', '组件·LTX connectors', { license: 'LTX' }),
    m('image', 'comp-ltx-video-vae', '组件·LTX 视频 VAE', { license: 'LTX' }),
    m('image', 'comp-ltx-audio-vae', '组件·LTX 音频 VAE', { license: 'LTX' }),
    m('image', 'comp-ltx25-gemma4', '组件·LTX-2.5 Gemma 4 12B 编码器（INT8）', { license: 'LTX / Gemma' }),
    m('image', 'comp-ltx25-video-vae', '组件·LTX-2.5 视频 VAE（conv）', { license: 'LTX' }),
    m('image', 'comp-ltx25-audio-vae', '组件·LTX-2.5 音频 VAE', { license: 'LTX' }),
    m('image', 'comp-minimax-video-vae', '组件·MiniMax 视频 VAE', { license: 'MiniMax' }),
    m('image', 'comp-minimax-audio-vae', '组件·MiniMax 音频 VAE', { license: 'MiniMax' }),
    m('image', 'comp-minimax-llm', '组件·MiniMax Qwen3-VL 32B', { license: 'MiniMax' }),
    m('image', 'comp-ip-adapter-sd15', '组件·IP-Adapter SD1.5（风格一致）', { license: 'Apache-2.0' }),
    m('image', 'comp-ip-adapter-plus-sd15', '组件·IP-Adapter Plus SD1.5', { license: 'Apache-2.0' }),
    m('image', 'comp-ip-adapter-sdxl', '组件·IP-Adapter SDXL', { license: 'Apache-2.0' }),
    m('image', 'comp-ip-adapter-plus-sdxl', '组件·IP-Adapter Plus SDXL', { license: 'Apache-2.0' }),
    m('image', 'comp-controlnet-sd15-canny', '组件·ControlNet SD1.5 线稿（canny）', { license: 'OpenRAIL', note: '画布「构图控制」节点用，配 canny 线稿图；只支持 SD1.5 系主模型。0.7GB' }),
    m('image', 'comp-controlnet-sd15-softedge', '组件·ControlNet SD1.5 软边缘（softedge）', { license: 'OpenRAIL', note: '配「软边缘」控制图；只支持 SD1.5 系主模型。0.7GB' }),
    m('image', 'comp-controlnet-sd15-lineart', '组件·ControlNet SD1.5 线框（lineart）', { license: 'OpenRAIL', note: '配「线框」控制图；只支持 SD1.5 系主模型。0.7GB' }),
    m('image', 'comp-controlnet-sd15-depth', '组件·ControlNet SD1.5 深度（depth）', { license: 'OpenRAIL', note: '配「深度图」控制图；只支持 SD1.5 系主模型。0.7GB' }),
    m('image', 'comp-clip-vision-ipa', '组件·CLIP Vision（IP-Adapter 用）', { license: 'Apache-2.0' })
  ],
  yue: [
    m('music', 'yue2-3b-q4_0', 'YuE2-3B Q4_0（歌词→整首歌，8GB 显卡）', { vram: 8, license: 'CC-BY-NC 非商用' }),
    m('music', 'yue2-3b-q8_0', 'YuE2-3B Q8_0（12GB 显卡推荐 · 综合效果最好）', {
      vram: 9,
      license: 'CC-BY-NC 非商用',
      note: '2026-11 本地开源歌曲模型里综合评测最高（报道称超过 LeVo 2、MiniMax Music 3、HeartMuLa、ACE-Step 1.5）。官方实测峰值显存 8.9GB（Q8_0 主模型 + F16 VAE）；RTX 4070 SUPER 12GB 实测：一段 25 秒中文说唱 10 秒出完、显存占用约 4.6GB。'
    }),
    m('music', 'yue2-3b-bf16', 'YuE2-3B BF16（原始精度）', { vram: 13, license: 'CC-BY-NC 非商用' }),
    m('music', 'yue2-vae-f16', '组件·YuE2 VAE F16', { license: 'CC-BY-NC 非商用' }),
    m('music', 'yue2-vae-f32', '组件·YuE2 VAE F32', { license: 'CC-BY-NC 非商用' }),
    m('asr', 'vibevoice-asr-streaming-7b', 'VibeVoice ASR Streaming 7B（Q4_K）', { license: 'MIT' }),
    // audio.cpp 官方综合包（audio-cpp/audio.cpp-gguf）里的热门模型
    m('music', 'ace-step-1.5-turbo', 'ACE-Step 1.5 Turbo（音乐）', { license: 'MIT' }),
    /**
     * HeartMuLa 3B（audio.cpp family heartmula，audio-cpp/audio.cpp-gguf 的 HeartMuLa-GGUF/heartmula-q8_0.gguf，7.6GB）：
     * 歌词 + 标签 → 带人声的歌，同条件横评里吐字最清楚，Apache-2.0 可商用；不能出纯音乐（写了 instrumental 也会唱）。
     * 官方 memory_saver 报告里原生精度 120 秒要 25GB，所以 Q8_0 + mem_saver 才能塞进 12GB，速度约是 ACE-Step 的 1/3.5。
     */
    m('music', 'heartmula-3b-q8_0', 'HeartMuLa 3B Q8_0（吐字最清楚 · 可商用）', {
      vram: 12,
      license: 'Apache-2.0',
      note: '歌词 + 风格标签 → 带人声的整首歌，中文吐字比 YuE2 / ACE-Step 清楚；不能出纯音乐。12GB 显卡会自动开省显存模式（mem_saver），一首 90 秒的歌要一两分钟。'
    }),
    // 音效三件套：kind 必须是 'sfx'，和 audioCppKindOf 保持一致，否则下载前后会跳组
    m('sfx', 'stable-audio-sfx', 'Stable Audio 3 Small SFX（音效，推荐）', { license: '以模型页为准（未核实）' }),
    m('sfx', 'controlfoley', 'ControlFoley（拟音，可跟画面）', { license: 'Apache-2.0' }),
    m('sfx', 'midashenglm-gen', 'MiDashengLM-Gen（结构化混音）', { license: '以模型页为准（未核实）' }),
    m('music', 'stable-audio-music', 'Stable Audio 3 Small Music（音乐）', { license: '以模型页为准（未核实）' }),
    m('music', 'stable-audio-medium', 'Stable Audio 3 Medium（音乐）', { license: '以模型页为准（未核实）' }),
    m('music', 'audiosr', 'AudioSR（音频超分）', { license: '以模型页为准（未核实）' }),
    m('tts', 'kokoro-tts', 'Kokoro 82M（多语 TTS）', { license: 'Apache-2.0' }),
    m('tts', QWEN_CUSTOM, 'Qwen3-TTS 0.6B CustomVoice（Ryan · 科普旁白）', { license: 'Apache-2.0' }),
    m('tts', 'qwen3-tts-1.7b', 'Qwen3-TTS 1.7B（TTS）', { license: 'Apache-2.0' }),
    m('tts', 'chatterbox-tts', 'Chatterbox TTS（音色克隆）', { license: 'MIT' }),
    m('tts', 'voxcpm2', 'VoxCPM2（TTS）', { license: '以模型页为准（未核实）' }),
    m('tts', 'moss-tts-nano', 'MOSS-TTS Nano 100M', { license: '以模型页为准（未核实）' }),
    m('tts', 'index-tts2', 'IndexTTS2（TTS）', { license: '以模型页为准（未核实）' }),
    m('tts', 'supertonic-3', 'Supertonic 3（TTS）', { license: '以模型页为准（未核实）' }),
    m('tts', 'higgs-audio-v3-tts', 'Higgs Audio v3 TTS 4B', { license: '以模型页为准（未核实）' }),
    m('tts', 'moss-voicegen', 'MOSS VoiceGenerator（音色设计）', { license: '以模型页为准（未核实）' }),
    m('asr', 'qwen3-asr-0.6b', 'Qwen3-ASR 0.6B', { license: 'Apache-2.0' }),
    m('asr', 'parakeet-tdt-v3', 'NeMo Parakeet TDT v3', { license: 'CC-BY-4.0' }),
    // 强制对齐：歌词已知时把文本对到音频上，音乐面板的「对齐歌词」用它
    m('asr', 'qwen3-forced-aligner-0.6b', 'Qwen3 强制对齐 0.6B（歌词逐字对齐）', {
      license: 'Apache-2.0'
    }),
    m('asr', 'nemotron-asr-streaming', 'Nemotron 3.5 ASR Streaming 0.6B', { license: '以模型页为准（未核实）' }),
    m('voice', 'htdemucs', 'HTDemucs（人声/伴奏分离）', { license: 'MIT' }),
    m('voice', 'bs-roformer', 'BS-RoFormer（人声分离）', { license: '以模型页为准（未核实）' }),
    m('voice', 'mel-band-roformer', 'Mel-Band-RoFormer（人声分离）', { license: '以模型页为准（未核实）' }),
    m('voice', 'seed-vc', 'Seed-VC（音色转换）', { license: '以模型页为准（未核实）' }),
    m('voice', 'rvc', 'RVC（音色转换）', { license: '以模型页为准（未核实）' }),
    m('voice', 'vevo2', 'Vevo2（语音转换）', { license: '以模型页为准（未核实）' }),
    m('video', 'minimax-h3-audiocpp', 'MiniMax-H3（audio.cpp·音视频生成）', { vram: 24, license: '以模型页为准（未核实）' })
  ],
  // 对口型的两个引擎不走通用的「模型列表」：下载 / 状态在引擎配置页的专用面板里（LipSyncSettings）
  lipsync: [],
  // 听音模型也不走通用的「模型列表」：下载 / 状态在引擎配置页的专用面板里（AudioUnderstandSettings）
  audiounderstand: [],
  llama: [
    m('chat', 'qwen3-8b-q4_k_m', 'Qwen3-8B Q4_K_M（12GB 显卡推荐）', {
      vram: 10,
      license: 'Apache 2.0',
      vision: false,
      contextTokens: 40960,
      note: '中文好、工具调用稳，能开关深度思考。4070 SUPER 实测：生成约 80 token/秒，读提示词约 2800 token/秒；40960 上下文约占 9.7GB 显存。和 FLUX.2 klein 9B 的文本编码器是同一个文件，出图那边下过就不用再下'
    }),
    m('chat', 'qwen3-4b-instruct-2507-q4_k_m', 'Qwen3-4B-Instruct-2507 Q4_K_M（8GB 显卡）', {
      vram: 6,
      license: 'Apache 2.0',
      vision: false,
      contextTokens: 40960,
      note: '更小更快，不带思考；工具调用能用，但复杂任务容易漏步骤。和 Z-Image / klein 4B 的文本编码器是同一个文件'
    }),
    m('chat', 'qwen3-14b-q4_k_m', 'Qwen3-14B Q4_K_M（16GB 显卡）', {
      vram: 14,
      license: 'Apache 2.0',
      vision: false,
      contextTokens: 40960,
      note: '比 8B 聪明一截；12GB 显卡要把上下文调到 16384 左右才放得下'
    }),
    m('chat', 'qwen3-vl-8b-q4_k_m', 'Qwen3-VL-8B Q4_K_M（能看图）', {
      vram: 11,
      license: 'Apache 2.0',
      vision: true,
      contextTokens: 40960,
      note: '能看抽帧 / 预览截图（视觉投影 mmproj 一起下）。和 Qwen-Image 2.1 的文本编码器是同一个文件'
    }),
    // 其余的从 HuggingFace 目录来（shared/llamaCatalog.ts）：从 8GB 显卡能跑的小模型，到要服务器的几百 GB 旗舰
    ...LLAMA_CATALOG.filter((e) => !['qwen3-8b-q4_k_m', 'qwen3-4b-instruct-2507-q4_k_m', 'qwen3-14b-q4_k_m', 'qwen3-vl-8b-q4_k_m'].includes(e.id)).map((e) =>
      m('chat', e.id, `${e.label} ${e.quant}`, {
        vram: Math.ceil(e.sizeGB + 1.5),
        license: '以模型页为准',
        vision: Boolean(e.mmproj),
        note: `${LLAMA_TIER_LABEL[e.tier]} · ${e.sizeGB}GB${e.parts.length > 1 ? ` · ${e.parts.length} 个分卷` : ''} · ${e.note}。来源 huggingface.co/${e.repo}`
      })
    )
  ],
  openai: [
    m('chat', 'gpt-5.6', 'GPT-5.6'),
    m('chat', 'gpt-5.6-sol', 'GPT-5.6 Sol'),
    m('chat', 'gpt-5.6-terra', 'GPT-5.6 Terra'),
    m('chat', 'gpt-5.6-luna', 'GPT-5.6 Luna'),
    m('chat', 'gpt-5.5', 'GPT-5.5'),
    m('chat', 'gpt-5.4', 'GPT-5.4'),
    m('chat', 'gpt-5.4-mini', 'GPT-5.4 Mini'),
    m('image', 'gpt-image-2', 'GPT Image 2'),
    m('image', 'gpt-image-1.5', 'GPT Image 1.5（将于 2026-12-01 下线）'),
    m('image', 'gpt-image-1', 'GPT Image 1（将于 2026-10-23 下线）'),
    m('image', 'gpt-image-1-mini', 'GPT Image 1 Mini（将于 2026-12-01 下线）'),
    m('video', 'sora-2', 'Sora 2（将于 2026-09-24 下线）'),
    m('video', 'sora-2-pro', 'Sora 2 Pro（将于 2026-09-24 下线）'),
    m('asr', 'gpt-transcribe', 'GPT Transcribe'),
    m('asr', 'gpt-live-transcribe', 'GPT Live Transcribe'),
    m('asr', 'whisper-1', 'Whisper（将于 2027-02-26 下线）'),
    m('asr', 'gpt-4o-transcribe', 'GPT-4o Transcribe（将于 2027-02-26 下线）'),
    m('asr', 'gpt-4o-mini-transcribe', 'GPT-4o Mini Transcribe（将于 2027-02-26 下线）'),
    m('tts', 'gpt-4o-mini-tts', 'GPT-4o Mini TTS'),
    m('tts', 'tts-1', 'TTS-1'),
    m('tts', 'tts-1-hd', 'TTS-1 HD'),
    m('voice', 'gpt-realtime-2.1', 'Realtime 2.1'),
    m('voice', 'gpt-audio-1.5', 'GPT Audio 1.5'),
    m('voice', 'gpt-audio', 'GPT Audio（将于 2027-01-20 下线）'),
    m('voice', 'gpt-realtime-translate', 'Realtime Translate'),
    m('embedding', 'text-embedding-3-large', 'Embedding 3 Large'),
    m('embedding', 'text-embedding-3-small', 'Embedding 3 Small')
  ],
  claude: [
    m('chat', 'claude-opus-4-8', 'Claude Opus 4.8'),
    m('chat', 'claude-opus-5', 'Claude Opus 5'),
    m('chat', 'claude-sonnet-5', 'Claude Sonnet 5'),
    m('chat', 'claude-opus-4-7', 'Claude Opus 4.7'),
    m('chat', 'claude-sonnet-4-6', 'Claude Sonnet 4.6'),
    m('chat', 'claude-haiku-4-5', 'Claude Haiku 4.5')
  ],
  grok: [
    m('chat', 'grok-4.6', 'Grok 4.6'),
    m('chat', 'grok-4.5', 'Grok 4.5'),
    m('chat', 'grok-4.3', 'Grok 4.3'),
    m('chat', 'grok-4.20-0309-reasoning', 'Grok 4.20 Reasoning'),
    m('chat', 'grok-4.20-0309-non-reasoning', 'Grok 4.20 Non-reasoning'),
    m('chat', 'grok-build-0.1', 'Grok Build'),
    m('image', 'grok-imagine-image-2.0', 'Grok Imagine Image 2.0'),
    m('image', 'grok-imagine-image', 'Grok Imagine Image'),
    m('image', 'grok-imagine-image-quality', 'Grok Imagine Image Quality（已弃用）'),
    m('video', 'grok-imagine-video-1.5', 'Grok Imagine Video 1.5'),
    m('video', 'grok-imagine-video', 'Grok Imagine Video')
  ],
  gemini: [
    m('chat', 'gemini-3.8-flash', 'Gemini 3.8 Flash'),
    m('chat', 'gemini-3.7-flash', 'Gemini 3.7 Flash'),
    m('chat', 'gemini-3.6-flash', 'Gemini 3.6 Flash'),
    m('chat', 'gemini-3.5-flash', 'Gemini 3.5 Flash'),
    m('chat', 'gemini-3.5-flash-lite', 'Gemini 3.5 Flash-Lite'),
    m('chat', 'gemini-3.1-flash-lite', 'Gemini 3.1 Flash-Lite'),
    m('chat', 'gemini-3.1-pro-preview', 'Gemini 3.1 Pro Preview'),
    m('chat', 'gemini-3-flash-preview', 'Gemini 3 Flash Preview'),
    m('chat', 'gemini-2.5-pro', 'Gemini 2.5 Pro'),
    m('chat', 'gemini-2.5-flash', 'Gemini 2.5 Flash'),
    m('chat', 'gemini-2.5-flash-lite', 'Gemini 2.5 Flash-Lite'),
    m('image', 'gemini-3.1-flash-image', 'Nano Banana 2'),
    m('image', 'gemini-3.1-flash-lite-image', 'Nano Banana 2 Lite'),
    m('image', 'gemini-3-pro-image', 'Nano Banana Pro'),
    m('image', 'gemini-2.5-flash-image', 'Nano Banana'),
    m('video', 'veo-3.1-generate-preview', 'Veo 3.1'),
    m('video', 'veo-3.1-fast-generate-preview', 'Veo 3.1 Fast'),
    m('video', 'veo-3.1-lite-generate-preview', 'Veo 3.1 Lite'),
    m('video', 'gemini-omni-1.1-flash', 'Gemini Omni 1.1 Flash'),
    m('music', 'lyria-3.5', 'Lyria 3.5'),
    m('music', 'lyria-3-clip-preview', 'Lyria 3 Clip Preview'),
    m('music', 'lyria-3-pro-preview', 'Lyria 3 Pro Preview'),
    m('music', 'lyria-realtime-exp', 'Lyria Realtime'),
    m('asr', 'gemini-3.5-transcribe', 'Gemini 3.5 Transcribe'),
    m('asr', 'gemini-3.5-transcribe-live', 'Gemini 3.5 Transcribe Live'),
    m('tts', 'gemini-3.1-flash-tts-preview', 'Gemini 3.1 Flash TTS Preview'),
    m('tts', 'gemini-2.5-flash-preview-tts', 'Gemini 2.5 Flash TTS'),
    m('tts', 'gemini-2.5-pro-preview-tts', 'Gemini 2.5 Pro TTS'),
    m('voice', 'gemini-3.1-flash-live-preview', 'Gemini 3.1 Flash Live Preview'),
    m('voice', 'gemini-3.5-live-translate-preview', 'Gemini 3.5 Live Translate'),
    m('voice', 'gemini-2.5-flash-native-audio-preview-12-2025', 'Gemini 2.5 Flash Native Audio'),
    m('embedding', 'gemini-embedding-2-preview', 'Gemini Embedding 2 Preview'),
    m('embedding', 'gemini-embedding-001', 'Gemini Embedding 001')
  ],
  /**
   * 千问 / 百炼。对话按《OpenAI兼容-Chat》《Anthropic兼容-Messages》的模型清单与能力表标注（2026-10 本地文档）；
   * 出图 / 视频 / 音乐 / ASR 按各自的接口文档。3.8 系、qwen-image-3.0、万相 3.0 是比本地文档更新的模型：
   * 对话走同一个 OpenAI 兼容接口；qwen-image-3.0、万相 3.0 照官网在线 API 参考接上了出图 / 生视频（见 shared/cloudMedia.ts）。
   */
  qwen: [
    m('chat', 'qwen3.8-max', '千问 3.8 Max', { vision: true, note: '2026-08 发布的旗舰，收文本 / 图片 / 视频' }),
    m('chat', 'qwen3.8-flash', '千问 3.8 Flash'),
    m('chat', 'qwen3.7-max', '千问 3.7 Max', { note: '支持保留思考（preserve_thinking）与 max_completion_tokens' }),
    m('chat', 'qwen3.7-plus', '千问 3.7 Plus', { vision: true, note: '多模态（图片 / 视频），Anthropic 兼容文档的主示例模型' }),
    m('chat', 'qwen3.7-flash', '千问 3.7 Flash'),
    m('chat', 'qwen3.6-plus', '千问 3.6 Plus'),
    m('chat', 'qwen3.6-flash', '千问 3.6 Flash', { vision: true, note: '全模态，便宜快' }),
    m('chat', 'qwen3.5-plus', '千问 3.5 Plus', { vision: true, note: '全模态' }),
    m('chat', 'qwen3.5-flash', '千问 3.5 Flash', { vision: true, note: '全模态' }),
    m('chat', 'qwen3-max', '千问 3 Max', { vision: false, note: '纯文本' }),
    m('chat', 'qwen3.5-omni-plus', '千问 3.5 Omni Plus', { vision: true, note: '全模态（含音频输入）' }),
    m('chat', 'qwen3.5-omni-flash', '千问 3.5 Omni Flash', { vision: true, note: '全模态（含音频输入）' }),
    m('chat', 'qwen-plus', '千问 Plus', { vision: false, note: '纯文本' }),
    m('chat', 'qwen-flash', '千问 Flash', { vision: false }),
    m('chat', 'qwen-turbo', '千问 Turbo', { vision: false }),
    m('chat', 'qwen3-vl-plus', '千问 3 VL Plus', { vision: true, note: '视觉专用，图片 + 视频' }),
    m('chat', 'qwen3-vl-flash', '千问 3 VL Flash', { vision: true, note: '视觉专用，图片 + 视频' }),
    m('chat', 'qwen-vl-max', '千问 VL Max', { vision: true }),
    m('chat', 'qwen-vl-plus', '千问 VL Plus', { vision: true }),
    m('chat', 'qwen3-coder-plus', '千问 Coder Plus', { vision: false }),
    m('chat', 'qwen3-coder-next', '千问 Coder Next', { vision: false }),
    m('image', 'qwen-image-2.0-pro', '千问文生图 2.0 Pro', {
      note: '生图编辑二合一（带参考图就是编辑），1–6 张，自由宽高；文字渲染强，适合封面大字'
    }),
    m('image', 'qwen-image-2.0', '千问文生图 2.0', { note: '2.0 加速版，生图编辑二合一' }),
    m('image', 'qwen-image-max', '千问文生图 Max', { note: '真实感更强，固定 5 档尺寸、每次 1 张' }),
    m('image', 'qwen-image-plus', '千问文生图 Plus', { note: '多风格 + 文字渲染，固定 5 档尺寸、每次 1 张' }),
    m('image', 'qwen-image', '千问文生图', { note: '同 Plus（Plus 更便宜）' }),
    m('image', 'qwen-image-edit-max', '千问图像编辑 Max', { note: '必须带 1–3 张参考图' }),
    m('image', 'qwen-image-edit-plus', '千问图像编辑 Plus', { note: '必须带 1–3 张参考图' }),
    m('image', 'qwen-image-edit', '千问图像编辑', { note: '必须带参考图；固定 1 张、不能指定尺寸' }),
    m('image', 'qwen-image-3.0-pro', '千问文生图 3.0 Pro', {
      note: '生图编辑二合一（1–3 张参考图），1–6 张，自由宽高，有反向提示词；3.0 系画质最好的一档'
    }),
    m('image', 'qwen-image-3.0', '千问文生图 3.0', { note: '同 3.0 Pro，兼顾质量与速度' }),
    m('image', 'wan2.7-image-pro', '万相 2.7 图像 Pro', { note: '文生图 / 0–9 张参考图编辑；纯文生图可出 4K' }),
    m('image', 'wan2.7-image', '万相 2.7 图像', { note: '比 Pro 快，不出 4K' }),
    m('image', 'wan2.6-t2i', '万相 2.6 文生图', { note: '总像素 1280²–1440²' }),
    m('image', 'wan2.6-image', '万相 2.6 图像', { note: '编辑 / 多图参考 / 风格迁移，必须带 1–4 张参考图' }),
    m('image', 'z-image-turbo', 'Z-Image Turbo', { note: '轻量快速，中英文字渲染' }),
    m('image', 'kling/kling-v3-image-generation', '可灵 V3 图像（百炼）', { note: '只有北京地域，要先在百炼开通可灵' }),
    m('image', 'kling/kling-v3-omni-image-generation', '可灵 V3 Omni 图像（百炼）', { note: '只有北京地域' }),
    m('video', 'wan2.7-t2v', '万相 2.7 文生视频', { note: '2–15 秒，720P / 1080P，自动配背景音乐 / 音效' }),
    m('video', 'wan2.7-i2v-2026-04-25', '万相 2.7 图生视频', { note: '首帧 / 首尾帧，宽高比跟随首帧' }),
    m('video', 'wan2.7-r2v', '万相 2.7 参考生视频', { note: '1–5 张参考图（人物 / 物件 / 场景）' }),
    m('video', 'happyhorse-1.0-t2v', 'HappyHorse 1.0 文生视频', { note: '3–15 秒，出片快（一两分钟）' }),
    m('video', 'happyhorse-1.0-i2v', 'HappyHorse 1.0 图生视频', { note: '首帧图生视频' }),
    m('video', 'happyhorse-1.0-r2v', 'HappyHorse 1.0 参考生视频', { note: '1–9 张参考图' }),
    m('video', 'happyhorse-1.1-t2v', 'HappyHorse 1.1 文生视频'),
    m('video', 'happyhorse-1.1-i2v', 'HappyHorse 1.1 图生视频'),
    m('video', 'happyhorse-1.1-r2v', 'HappyHorse 1.1 参考生视频'),
    m('video', 'wan3.0-video', '万相 3.0 视频', {
      note: '文生 / 首帧 / 首尾帧 / 参考图（最多 10 张）一个模型全包，2–30 秒，480P–1080P，声音可开关（同价）'
    }),
    m('video', 'wan3.0-video-prime', '万相 3.0 视频 Prime', { note: '高速版，能力同标准版' }),
    m('video', 'wan2.7-videoedit', '万相 2.7 视频编辑', { note: '要视频输入（公网 / OSS 地址），本软件还没接' }),
    m('video', 'happyhorse-1.0-video-edit', 'HappyHorse 视频编辑', { note: '要视频输入，本软件还没接' }),
    m('video', 'wan2.2-s2v', '万相数字人', { note: '单图 + 音频对口型，本软件还没接' }),
    m('video', 'wan2.2-animate-mix', '万相视频换人', { note: '本软件还没接' }),
    m('video', 'wan2.2-animate-move', '万相图生动作', { note: '本软件还没接' }),
    m('music', 'fun-music-v1', 'Fun-Music v1', { note: '邀测，只有北京地域；歌词或描述出歌（带人声）' }),
    m('music', 'fun-music-preview', 'Fun-Music Preview', { note: '邀测，只有北京地域' }),
    m('asr', 'fun-asr', 'Fun-ASR', { note: '录音文件识别：先传百炼临时空间再识别，词级时间戳，长素材用它' }),
    m('asr', 'fun-asr-mtl', 'Fun-ASR 多语种', { note: '录音文件识别，30 种语言' }),
    m('asr', 'fun-asr-flash-2026-06-15', 'Fun-ASR Flash', { note: '同步识别，base64 直传，15 分钟以内的素材最快' }),
    m('asr', 'fun-asr-realtime', 'Fun-ASR Realtime', { note: 'HTTP 同步方式，只有北京地域' }),
    m('asr', 'qwen-audio-3.0-asr-flash-filetrans', '千问音频 ASR Flash 文件', { note: '本地文档没有，按录音文件识别发' }),
    m('asr', 'qwen-audio-3.0-asr-flash-streaming', '千问音频 ASR Flash 流式', { note: '流式（WebSocket），本软件没接' }),
    m('tts', 'qwen3-tts-flash', 'Qwen3-TTS Flash', { note: 'Qwen-TTS 非实时，Cherry / Ethan 等预置音色（含方言）' }),
    m('tts', 'qwen-audio-3.0-tts-plus', '千问音频 TTS Plus', { note: 'Qwen-Audio-TTS 非实时，longan… 音色（和 Qwen3-TTS 的不通用）' }),
    m('tts', 'cosyvoice-v3.5-plus', 'CosyVoice 3.5 Plus'),
    m('tts', 'cosyvoice-v3.5-flash', 'CosyVoice 3.5 Flash'),
    m('tts', 'qwen3-tts-vc-realtime-2026-01-15', 'Qwen3 TTS 复刻'),
    m('tts', 'qwen3-tts-vd-realtime-2026-01-15', 'Qwen3 TTS 设计'),
    m('voice', 'qwen-audio-3.0-realtime-plus', '千问音频实时对话'),
    m('voice', 'qwen3.5-omni-plus-realtime', '千问 3.5 Omni 实时'),
    m('voice', 'voice-enrollment', 'CosyVoice 声音复刻'),
    m('voice', 'qwen-voice-enrollment', 'Qwen 声音复刻'),
    m('voice', 'qwen-voice-design', 'Qwen 声音设计')
  ],
  hunyuan: [
    m('chat', 'hy4-preview', 'Hy4 Preview'),
    m('chat', 'hy3', 'Hy3'),
    m('chat', 'hunyuan-role-latest', 'Hy-Role Latest'),
    m('chat', 'hy-role', 'Hy-Role'),
    m('chat', 'hy-mt2-pro', 'Hy-MT2 Pro'),
    m('chat', 'hy-mt2-plus', 'Hy-MT2 Plus'),
    m('chat', 'hy-mt2-lite', 'Hy-MT2 Lite'),
    m('chat', 'hunyuan-turbos-latest', '混元 TurboS Latest'),
    m('chat', 'hunyuan-t1', '混元 T1'),
    m('chat', 'hunyuan-a13b', '混元 A13B'),
    m('chat', 'hunyuan-lite', '混元 Lite'),
    m('chat', 'hy-vision-2.0-instruct', 'HY Vision 2.0 Instruct'),
    m('chat', 'hunyuan-t1-vision-20250916', 'HY Vision 1.5 Thinking'),
    m('chat', 'hunyuan-turbos-vision-video-20250728', 'HY Vision Video'),
    m('chat', 'youtu-vita', '优图 VITA'),
    m('image', 'hy-image-v3', 'Hy-Image 3.0'),
    m('video', 'hy-video-1.5', 'HY-Video 1.5'),
    m('video', 'yt-video-2.0', '优图 Video 2.0'),
    m('video', 'yt-video-humanactor', '优图 HumanActor'),
    m('video', 'yt-video-fx', '优图 Video FX'),
    m('asr', 'hy-asr-3.0-preview', 'Hy-ASR 3.0 Preview'),
    m('asr', 'wand-asr-v1', 'WAND ASR v1'),
    m('voice', 'wand-dubbing-clone-v2', 'WAND 配音克隆 v2'),
    m('voice', 'wand-dubbing-clone-v1', 'WAND 配音克隆 v1'),
    m('3d', 'hy-3d-3.1', 'HY-3D 3.1'),
    m('3d', 'hy-3d-3.0', 'HY-3D 3.0'),
    m('3d', 'hy-3d-express', 'HY-3D Express'),
    m('3d', 'hy-world2-scene', '混元世界 2.1 场景'),
    m('3d', 'hy-world2-panorama', '混元世界 2.1 全景')
  ],
  /**
   * 豆包 / 方舟。对话按《模型列表》的规格表与能力表（2026-10 本地文档）；出图《Seedream 4.0-5.0 教程》，
   * 视频《视频生成教程》《Doubao Seedance 2.0 系列教程》，语音按 openspeech 的 V3 接口文档。
   * Seedream 5.0 Pro / Flash、Seedance 2.5 比本地文档新，照官网在线教程接上了（见 shared/cloudMedia.ts）。
   */
  doubao: [
    m('chat', 'doubao-seed-2-0-pro-260215', 'Seed 2.0 Pro', { vision: true, note: '256K 上下文，最大回答 128K；图片 / 视频' }),
    m('chat', 'doubao-seed-2-0-lite-260428', 'Seed 2.0 Lite', {
      vision: true,
      note: '图片 / 视频 / 音频输入；默认输出思考摘要，包间延迟偏高'
    }),
    m('chat', 'doubao-seed-2-0-mini-260428', 'Seed 2.0 Mini', { vision: true, note: '图片 / 视频 / 音频输入，便宜快' }),
    m('chat', 'doubao-seed-2-0-lite-260215', 'Seed 2.0 Lite（260215）', { vision: true }),
    m('chat', 'doubao-seed-2-0-mini-260215', 'Seed 2.0 Mini（260215）', { vision: true }),
    m('chat', 'doubao-seed-2-0-code-preview-260215', 'Seed 2.0 Code', { vision: true }),
    m('chat', 'doubao-seed-1-8-251228', 'Seed 1.8', { vision: true }),
    m('chat', 'doubao-seed-1-6-251015', 'Seed 1.6', { vision: true }),
    m('chat', 'doubao-seed-1-6-flash-250828', 'Seed 1.6 Flash', { vision: true }),
    m('chat', 'doubao-seed-1-6-vision-250815', 'Seed 1.6 Vision', { vision: true, note: '视觉定位 + GUI 任务' }),
    m('chat', 'doubao-seed-character-251128', 'Seed Character', { vision: false, note: '角色扮演，纯文本，没有思考' }),
    m('image', 'doubao-seedream-5-0-260128', 'Seedream 5.0', {
      note: '文生图 / 最多 14 张参考图编辑、多图融合；总像素至少 2560×1440'
    }),
    m('image', 'doubao-seedream-5-0-lite-260128', 'Seedream 5.0 Lite', { note: '同 5.0（文档写同时支持这个 ID）' }),
    m('image', 'doubao-seedream-4-5-251128', 'Seedream 4.5'),
    m('image', 'doubao-seedream-4-0-250828', 'Seedream 4.0', { note: '总像素下限低（1280×720 起）' }),
    m('image', 'doubao-seedream-5-0-pro-260628', 'Seedream 5.0 Pro', {
      note: '文生图 / 最多 10 张参考图编辑、多图融合；总像素 1280×720 到约 2150²'
    }),
    m('image', 'doubao-seedream-5-0-flash-260915', 'Seedream 5.0 Flash', { note: '同 5.0 Pro，更快更便宜' }),
    m('video', 'doubao-seedance-2-0-260128', 'Seedance 2.0', {
      note: '文生 / 首帧 / 首尾帧 / 参考图，4–15 秒，可开有声；不收真人人脸参考图'
    }),
    m('video', 'doubao-seedance-2-0-fast-260128', 'Seedance 2.0 Fast', { note: '更快更便宜，不支持 1080p' }),
    m('video', 'doubao-seedance-2-0-mini-260615', 'Seedance 2.0 Mini', { note: '最便宜的 2.0，不支持 1080p' }),
    m('video', 'doubao-seedance-1-5-pro-251215', 'Seedance 1.5 Pro', { note: '文生 / 首帧 / 首尾帧，4–12 秒，可开有声' }),
    m('video', 'doubao-seedance-1-0-pro-250528', 'Seedance 1.0 Pro', { note: '2–12 秒，无声' }),
    m('video', 'doubao-seedance-1-0-pro-fast-251015', 'Seedance 1.0 Pro Fast', { note: '文生 / 首帧，便宜快，无声' }),
    m('video', 'doubao-seedance-2-5-260628', 'Seedance 2.5', {
      note: '文生 / 首帧 / 首尾帧 / 参考图（最多 30 张），4–30 秒，可开有声；开通要账户余额 ≥200 元或买资源包'
    }),
    m('3d', 'doubao-seed3d-2-0-260328', 'Seed3D 2.0'),
    m('3d', 'hyper3d-gen2-260112', 'Hyper3D Gen2'),
    m('3d', 'hitem3d-2-0-251223', 'Hitem3D 2.0'),
    m('embedding', 'doubao-embedding-vision-251215', '多模态向量'),
    m('tts', 'seed-tts-2.0', '豆包语音合成 2.0（公版 2.0 音色）'),
    m('tts', 'seed-tts-1.0', '豆包语音合成 1.0（公版 1.0 音色）'),
    m('tts', 'seed-tts-2.0-standard', '复刻音色 2.0 · 标准', { note: '用 S_ 开头的复刻 / 设计音色，时延低' }),
    m('tts', 'seed-tts-2.0-expressive', '复刻音色 2.0 · 高表现力', { note: '支持语音指令与语音标签，效果有波动' }),
    m('voice', 'seed-icl-2.0', '豆包声音复刻 2.0', { note: '要先在控制台买复刻槽位（S_ 开头的 speaker_id）' }),
    m('asr', 'bigmodel', '豆包大模型 ASR', { note: '录音文件识别极速版：一次请求出结果，≤2 小时、≤100MB' })
  ],
  kling: [
    m('video', 'kling-v3', '可灵 V3'),
    m('video', 'kling-v3-omni', '可灵 V3 Omni'),
    m('video', 'kling-video-o1', '可灵 O1'),
    m('video', 'kling-v2-6', '可灵 V2.6'),
    m('video', 'kling-v2-5-turbo', '可灵 V2.5 Turbo'),
    m('video', 'kling-v2-1-master', '可灵 V2.1 Master'),
    m('video', 'kling-v2-master', '可灵 V2 Master'),
    m('video', 'kling-v1-6', '可灵 V1.6'),
    m('video', 'kling-v1', '可灵 V1')
  ],
  /**
   * Kimi。本地文档（《创建对话补全》《模型参数参考》）只到 k2.7-code / k2.6；k3 与下线信息来自官方在线页面。
   * Kimi 只有对话 + 文件接口：没有出图、视频、语音合成与识别。
   */
  kimi: [
    m('chat', 'kimi-k3', 'Kimi K3', {
      vision: true,
      contextTokens: CTX_1M,
      note: '旗舰，1M 上下文，图片 + 视频；始终思考，强度 low / high / max'
    }),
    m('chat', 'kimi-k2.7-code', 'Kimi K2.7 Code', { vision: true, note: '代码场景，始终思考（关不掉）' }),
    m('chat', 'kimi-k2.7-code-highspeed', 'Kimi K2.7 Code Highspeed', { vision: true, note: '同 K2.7 Code，输出更快' }),
    m('chat', 'kimi-k2.6', 'Kimi K2.6', { vision: true, note: '256K，图片 + 视频，思考可开可关' }),
    m('chat', 'kimi-k2.5', 'Kimi K2.5', { note: '2026-08-31 已下线，调用返回 404，请换 K2.6 / K3' })
  ],
  /**
   * DeepSeek，逐条照官方《模型 & 价格》《图像理解》《思考模式》《限速与隔离》与更新日志标注
   * （api-docs.deepseek.com，2026-10-21 查）。三件要紧的事：
   *
   * 1. **只剩两个模型名。** API 参考里 `model` 的取值就是 `deepseek-flash` 和 `deepseek-v4-pro`。
   *    `deepseek-chat` / `deepseek-reasoner` 按 2026-04-24 的公告于 2026-07-24 停用；
   *    `deepseek-v4-flash` / `deepseek-v4-flash-vision-exp` 对应的模型已下线，只是暂时路由到 V4.1 Flash。
   *    这几个旧名不再列出，发请求时由 {@link deepseekModelAlias} 换成 `deepseek-flash`。
   * 2. **能看图的只有 Flash。** 价格页「图像理解」一栏：Flash 支持，V4 Pro 不支持。
   *    两条都显式标 vision，不留给推断（`deepseek-v4-pro` 里的 v 是版本号，见 inferVision）。
   * 3. **默认开思考，而且带 tools 的请求之后都要回传 reasoning_content**，否则 400。
   *    见 main/llmChat.ts 的 openaiReasoning / deepseekThinking / openaiOutputLimit。
   *
   * 价格是元 / 百万 token。高峰是北京时间工作日 9:00–12:00、14:00–18:00（法定节假日除外），
   * 其余时段（含周末、节假日全天）是半价。并发上限按账号算，超了回 429。
   */
  deepseek: [
    m('chat', 'deepseek-flash', 'DeepSeek Flash（V4.1 · 能看图，推荐）', {
      vision: true,
      contextTokens: CTX_1M,
      note:
        '当前版本 DeepSeek-V4.1-Flash-1017（2026-10-17 升级，模型名不变）。原生多模态，能看图（JPEG / PNG / GIF / WebP）；官方没有视频、音频输入。' +
        '上下文 1M，最大输出 384K；默认开思考（强度 low / high / max，默认 high），支持工具调用和 JSON Output。' +
        '图片只能放在 user 消息里；每张按尺寸折算，最多 1024 token；一次请求最多 600 张、请求体不超过 48 MiB。' +
        '价格（元 / 百万 token，高峰 / 闲时）：输入 2 / 1，命中缓存的输入 0.04 / 0.02，输出 8 / 4。账号并发上限 2500。' +
        '旧名 deepseek-v4-flash、deepseek-v4-flash-vision-exp、deepseek-chat、deepseek-reasoner 发请求时会自动换成它'
    }),
    /**
     * `deepseek-v4-pro` 显式 `vision: false`：官方价格页「图像理解」一栏写的是「不支持」。
     * 不标的话是 `undefined`（=「不确定」），动效设计、手绘动画窗口就不会提醒「这个模型不能看图」，
     * 用户要等发了图被拒才知道。
     */
    m('chat', 'deepseek-v4-pro', 'DeepSeek V4 Pro（纯文本）', {
      vision: false,
      contextTokens: CTX_1M,
      note:
        '当前版本 DeepSeek-V4-Pro-0813。纯文本：官方写明不支持图像理解，AI 剪辑的抽帧看画面、渲染自检、镜头切分要发图，会被接口拒掉，这些活儿请用 deepseek-flash。' +
        '上下文 1M，最大输出 384K；默认开思考，支持工具调用和 JSON Output。' +
        '价格（元 / 百万 token，高峰 / 闲时）：输入 9 / 4.5，命中缓存的输入 0.3 / 0.15，输出 27 / 13.5，是 Flash 的 3 倍以上。账号并发上限 500。' +
        '官方在 V4.1 Flash 的发布说明里称 Flash 各项指标已全面超过 V4 Pro；V4 Pro 是应用户要求保留的，有变动官方会另行通知'
    })
  ],
  /**
   * MiMo 全量模型，逐条照官方《模型列表》标注。三件要紧的事：
   *
   * 1. **多模态能力分两代，口径相反。** 官方《图片理解》《视频理解》《音频理解》
   *    三篇的支持名单都是同四个：`mimo-v2.6-pro` / `mimo-v2.6-flash` /
   *    `mimo-v2.6-pro-ultraspeed` / `mimo-v2.5`。而 `mimo-v2.5-pro` 的能力栏里
   *    **没有「全模态理解」**（只有文本生成、深度思考、函数调用、结构化输出、联网搜索）。
   *    所以「名字里有 pro 就是纯文本」只在 V2.5 成立，V2.6 的 Pro 反而是全模态的。
   * 2. **V2 系列已经整代下线**，新版模型列表里查不到 `mimo-v2-omni` /
   *    `mimo-v2-pro` / `mimo-v2-flash` / `mimo-v2-tts`。留着它们只会让用户选中
   *    一个必然报错的型号，所以从这张表里删掉。
   * 3. **`mimo-v2.5` 与 `mimo-v2.5-pro` 已于 2026-10-21 10:00 下线**，名字里标出来，
   *    别让人在下线的型号上建新依赖。条目暂时留着：老配置里还选着它们的用户能在列表里认出来，
   *    发请求时由 {@link mimoModelAlias} 换成 V2.6。
   *
   * 每一条都**显式标 vision**，不留给推断 —— 这一家的命名规律已经变过一次了。
   */
  mimo: [
    m('chat', 'mimo-v2.6-flash', 'MiMo V2.6 Flash（全模态，推荐）', {
      vision: true,
      contextTokens: CTX_1M,
      note:
        '原生全模态，上下文 1M / 最大输出 128K，309B 总参 15B 激活。' +
        '能看图、看视频、听音频，支持深度思考、函数调用、结构化输出、联网搜索；限流 RPM 100、TPM 10M。' +
        '深度思考默认开，只有开 / 关（没有强度档位），思考时 temperature / top_p 固定 1.0 / 0.95。' +
        '价格约是 Pro 的三分之一 —— 抽帧看画面、渲染自检这类要反复调用的活儿用它最划算（官方选型：高频调用与规模化任务）'
    }),
    m('chat', 'mimo-v2.6-pro', 'MiMo V2.6 Pro（全模态，最强）', {
      vision: true,
      contextTokens: CTX_1M,
      note:
        '原生全模态，上下文 1M / 最大输出 128K，1.02T 总参 42B 激活。' +
        '能力栏同 Flash（深度思考、函数调用、结构化输出、联网搜索），限流 RPM 100、TPM 10M；深度思考默认开、只有开 / 关。' +
        '当前最强的一档，复杂项目、长链路 Agent 任务用它（官方选型：复杂项目、长程任务、高价值工作）'
    }),
    m('chat', 'mimo-v2.6-pro-ultraspeed', 'MiMo V2.6 Pro UltraSpeed（全模态，需开通）', {
      vision: true,
      contextTokens: CTX_1M,
      note:
        '和 V2.6 Pro 同一个权重，输出速度约 10 倍；上下文 1M / 最大输出 128K。' +
        '官方标注为定制服务（限流要联系小米），需开通后才能调用，普通账号直接用会失败'
    }),
    m('chat', 'mimo-v2.5', 'MiMo V2.5 Omni（已于 2026-10-21 下线）', {
      vision: true,
      contextTokens: CTX_1M,
      note:
        '全模态理解，上下文 1M。官方公告 2026-10-21 10:00 下线；配置里还选着它的，发请求时会自动换成 mimo-v2.6-flash。' +
        '别在它上面建新依赖，改用 V2.6 系列'
    }),
    /**
     * `mimo-v2.5-pro` 显式 `vision: false`，不靠推断。
     *
     * 不写的话它是 `undefined`（=「不确定」），而这张表有出口是
     * **不过 {@link normalizeModel}** 的（`modelPick` 的 candidatesOf 直接拿
     * `FALLBACK_MODELS[id]` 兜底），推断在那条路径上不跑。后果是动效设计窗口
     * 对一个确知不支持视觉的型号保持沉默，用户发了图才拿到 404。
     */
    m('chat', 'mimo-v2.5-pro', 'MiMo V2.5 Pro（纯文本，已于 2026-10-21 下线）', {
      vision: false,
      contextTokens: CTX_1M,
      note:
        '纯文本，上下文 1M。能力栏里没有「全模态理解」，发图会被整个请求拒掉。' +
        '官方公告 2026-10-21 10:00 下线；配置里还选着它的，发请求时会自动换成 mimo-v2.6-pro。要看图请用 V2.6 系列'
    }),
    /**
     * ASR 的上下文只有 8K、输出 2K，而且 **TPM 只有 10K**（对话模型是 10M，差三个量级）。
     * 这个限制直接决定长音频必须自己切片，见 `main/asrCloud.ts` 里 MiMo 的处理。
     */
    m('asr', 'mimo-v2.5-asr', 'MiMo ASR（中英 + 方言）', {
      contextTokens: CTX_8K,
      note:
        '中英双语与粤语/吴语/闽南语/四川话等方言，自动加标点，能转带伴奏的歌词。仅收 wav / mp3，base64 上限 10MB。' +
        '语种用 asr_options.language 指定（auto / zh / en，默认自动检测）。上下文 8K / 最大输出 2K，TPM 仅 10K；按量计费'
    }),
    m('tts', 'mimo-v2.5-tts', 'MiMo TTS（预置音色 + 唱歌）', {
      contextTokens: CTX_8K,
      note:
        '预置精品音色：冰糖 / 茉莉 / 苏打 / 白桦（中文）、Mia / Chloe / Milo / Dean（英文），mimo_default 按部署集群取冰糖或 Mia。' +
        '支持唱歌模式（文本开头加「(唱歌)」）、风格与音频标签；低延迟流式已上线（流式要用 pcm16）。' +
        '合成文本放 assistant 消息，user 消息可选（写风格指令）。输出 24kHz 单声道，上下文 8K / 最大输出 8K。官方计费：限时免费'
    }),
    m('voice', 'mimo-v2.5-tts-voiceclone', 'MiMo 音色复刻', {
      contextTokens: CTX_8K,
      note:
        '传一段 mp3/wav 样本（base64 ≤10MB，带 data: 前缀）复刻音色。不支持唱歌模式与预置音色。' +
        '低延迟流式暂未上线：流式调用会等推理完才一次性返回。官方计费：限时免费'
    }),
    m('voice', 'mimo-v2.5-tts-voicedesign', 'MiMo 音色设计', {
      contextTokens: CTX_8K,
      note:
        '用一段文字描述音色（性别年龄/质感/情绪/语速，1–4 句）直接生成，user 消息必填（写音色描述）。不支持唱歌模式与预置音色。' +
        '低延迟流式暂未上线：流式调用会等推理完才一次性返回。官方计费：限时免费'
    })
  ],
  minimax: [
    m('chat', 'MiniMax-M3', 'MiniMax M3', {
      vision: true,
      contextTokens: CTX_1M,
      note: '1M 上下文，图片 + 视频；思考可关（thinking.type=disabled）'
    }),
    m('chat', 'MiniMax-M2.7', 'MiniMax M2.7', { vision: false, note: '纯文本，思考关不掉' }),
    m('chat', 'MiniMax-M2.7-highspeed', 'MiniMax M2.7 Highspeed', { vision: false, note: '同 M2.7，约 100 TPS' }),
    m('chat', 'MiniMax-M2.5', 'MiniMax M2.5', { vision: false }),
    m('chat', 'MiniMax-M2.5-highspeed', 'MiniMax M2.5 Highspeed', { vision: false }),
    m('chat', 'MiniMax-M2.1', 'MiniMax M2.1', { vision: false }),
    m('chat', 'MiniMax-M2.1-highspeed', 'MiniMax M2.1 Highspeed', { vision: false }),
    m('image', 'image-01', 'MiniMax Image 01', { note: '自定宽高 512–2048；带 1 张人像参考图做人物主体参考' }),
    m('image', 'image-01-live', 'MiniMax Image 01 Live', { note: '多了画风，不能自定宽高' }),
    m('video', 'MiniMax-Hailuo-2.3', 'Hailuo 2.3', { note: '文生 / 图生，6 或 10 秒（1080P 只能 6 秒）' }),
    m('video', 'MiniMax-Hailuo-2.3-Fast', 'Hailuo 2.3 Fast', { note: '只能图生视频，更快更便宜' }),
    m('video', 'MiniMax-Hailuo-02', 'Hailuo 02', { note: '文生 / 图生 / 首尾帧' }),
    m('video', 'S2V-01', 'S2V-01 主体参考', { note: '一张人物正脸照当主体生成视频' }),
    m('video', 'MiniMax-H3', 'MiniMax H3', {
      note: 'V2 接口：文生 / 首帧 / 首尾帧 / 参考图（最多 9 张），768P / 2K，4–15 秒，出片带声音；要按量购买'
    }),
    m('video', 'MiniMax-H3-Max', 'MiniMax H3 Max', { note: 'H3 极速版：480P / 768P，5–15 秒' }),
    m('tts', 'speech-2.8-hd', 'Speech 2.8 HD', { note: '最新 HD，支持 (laughs)(sighs) 这类语气词标签' }),
    m('tts', 'speech-2.8-turbo', 'Speech 2.8 Turbo', { note: '最新 Turbo，生成最快' }),
    m('tts', 'speech-2.6-hd', 'Speech 2.6 HD', { note: '韵律出色；支持 fluent / whisper 情绪' }),
    m('tts', 'speech-2.6-turbo', 'Speech 2.6 Turbo'),
    m('tts', 'speech-02-hd', 'Speech 02 HD', { note: '复刻相似度出色；音色设计推荐配它' }),
    m('tts', 'speech-02-turbo', 'Speech 02 Turbo'),
    m('music', 'music-3.0', 'MiniMax Music 3.0', {
      note: '官方推荐：歌词出歌、纯音乐、自动写词。2026-08-20 起只对历史付费用户开放'
    }),
    m('music', 'music-2.6', 'MiniMax Music 2.6', { note: '上一代；2026-08-20 起只对历史付费用户开放' }),
    m('music', 'music-2.6-free', 'MiniMax Music 2.6 Free', { note: '限免版 2026-08-20 起停止服务，调不通了' }),
    m('music', 'music-cover', 'MiniMax Music Cover', { note: '翻唱：给一首参考歌曲重新演绎；只对历史付费用户开放' }),
    m('music', 'music-cover-free', 'MiniMax Music Cover Free', { note: '限免版 2026-08-20 起停止服务，调不通了' })
  ],
  glm: [
    m('chat', 'glm-5.3', 'GLM-5.3'),
    m('chat', 'glm-5.3-flash', 'GLM-5.3 Flash'),
    m('chat', 'glm-5.2', 'GLM-5.2'),
    m('chat', 'glm-5.1', 'GLM-5.1'),
    m('chat', 'glm-5', 'GLM-5'),
    m('chat', 'glm-5-turbo', 'GLM-5 Turbo'),
    m('chat', 'glm-5v-turbo', 'GLM-5V Turbo'),
    m('chat', 'glm-4.7', 'GLM-4.7'),
    m('chat', 'glm-4-flash', 'GLM-4 Flash'),
    m('image', 'glm-image', 'GLM-Image'),
    m('image', 'glm-ocr', 'GLM-OCR'),
    m('image', 'cogview-4', 'CogView-4'),
    m('image', 'cogview-4-250304', 'CogView-4 250304'),
    m('image', 'cogview-3-flash', 'CogView-3 Flash'),
    m('video', 'cogvideox-3', 'CogVideoX-3'),
    m('video', 'cogvideox-2', 'CogVideoX-2'),
    m('video', 'cogvideox-flash', 'CogVideoX Flash'),
    m('video', 'viduq1-text', 'Vidu Q1 文生视频'),
    m('video', 'viduq1-image', 'Vidu Q1 图生视频'),
    m('video', 'vidu2-image', 'Vidu 2 图生视频'),
    m('tts', 'glm-tts', 'GLM-TTS'),
    m('asr', 'glm-asr-2512', 'GLM-ASR-2512'),
    m('voice', 'glm-tts-clone', 'GLM 音色复刻'),
    m('voice', 'glm-realtime', 'GLM Realtime'),
    m('voice', 'glm-4-voice', 'GLM-4 Voice'),
    m('embedding', 'embedding-3', 'Embedding-3')
  ]
}

export function emptyProviderConfig(id: ApiProviderId): ApiProviderConfig {
  return {
    enabled: false,
    fields: { ...DEFAULT_FIELDS[id] },
    models: FALLBACK_MODELS[id].map((item) => ({ ...item })),
    modelsSource: 'catalog'
  }
}

export function createDefaultApiSettings(): ApiSettings {
  const providers = {} as Record<ApiProviderId, ApiProviderConfig>
  for (const id of API_PROVIDER_IDS) providers[id] = emptyProviderConfig(id)
  return { version: 1, defaultProvider: 'qwen', providers }
}

export function getProviderDef(id: ApiProviderId): ApiProviderDef {
  const found = API_PROVIDERS.find((item) => item.id === id)
  if (!found) throw new Error(`未知 API 厂商：${id}`)
  return found
}

export function qwenOpenAiBase(region: string, workspaceId: string): string {
  const space = workspaceId.trim()
  if (region === 'singapore') {
    return space
      ? `https://${space}.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1`
      : 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'
  }
  if (region === 'virginia') return 'https://dashscope-us.aliyuncs.com/compatible-mode/v1'
  if (region === 'frankfurt') {
    return space
      ? `https://${space}.eu-central-1.maas.aliyuncs.com/compatible-mode/v1`
      : 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1'
  }
  return 'https://dashscope.aliyuncs.com/compatible-mode/v1'
}

export function qwenAnthropicBase(region: string, workspaceId: string): string {
  const space = workspaceId.trim()
  if (region === 'singapore') {
    return space
      ? `https://${space}.ap-southeast-1.maas.aliyuncs.com/apps/anthropic`
      : 'https://dashscope-intl.aliyuncs.com/apps/anthropic'
  }
  if (region === 'virginia') return 'https://dashscope-us.aliyuncs.com/apps/anthropic'
  if (region === 'frankfurt') {
    return space
      ? `https://${space}.eu-central-1.maas.aliyuncs.com/apps/anthropic`
      : 'https://dashscope-intl.aliyuncs.com/apps/anthropic'
  }
  return 'https://dashscope.aliyuncs.com/apps/anthropic'
}

export function mimoOpenAiBase(plan: string): string {
  return plan === 'token' ? 'https://token-plan-cn.xiaomimimo.com/v1' : 'https://api.xiaomimimo.com/v1'
}

export function mimoAnthropicBase(plan: string): string {
  return plan === 'token' ? 'https://token-plan-cn.xiaomimimo.com/anthropic' : 'https://api.xiaomimimo.com/anthropic'
}

/** MiMo V2.5 / V2.5-Pro 的官方下线时刻：北京时间 2026-10-21 10:00 */
export const MIMO_V25_SUNSET_MS = Date.UTC(2026, 9, 21, 2, 0, 0)

/**
 * 把已下线（或到期即将下线）的 MiMo 模型 id 换成官方推荐的替代型号。
 *
 * 用户的设置、工程里的「钉死模型」、AI 传的 modelId 都可能是老名字：
 * V2 系列已整代下线（新版模型列表里查不到），V2.5 / V2.5-Pro 于 2026-10-21 下线。
 * 下线后的老 id 请求会直接失败，而报错只是一句「模型不存在」，用户不会想到是型号过期了。
 * 所以在发请求前统一换掉 —— 能力上 V2.6 是 V2.5 的超集（V2.6 全系全模态），不会降级。
 *
 * @returns 替代 id；不需要替换时原样返回
 */
export function mimoModelAlias(modelId: string, nowMs: number = Date.now()): string {
  const id = modelId.trim()
  const retiredV2: Record<string, string> = {
    'mimo-v2-omni': 'mimo-v2.6-flash',
    'mimo-v2-flash': 'mimo-v2.6-flash',
    'mimo-v2-pro': 'mimo-v2.6-pro',
    'mimo-v2-tts': 'mimo-v2.5-tts'
  }
  if (retiredV2[id]) return retiredV2[id] as string
  if (nowMs >= MIMO_V25_SUNSET_MS) {
    if (id === 'mimo-v2.5') return 'mimo-v2.6-flash'
    if (id === 'mimo-v2.5-pro') return 'mimo-v2.6-pro'
  }
  return id
}

/**
 * 把 DeepSeek 停用 / 下线的旧模型名换成 `deepseek-flash`。
 *
 * 依据官方文档（api-docs.deepseek.com，2026-10-21 查）：
 * - `deepseek-chat` / `deepseek-reasoner`：2026-04-24 的公告说 2026-07-24 停止使用，
 *   停用前分别指向 V4 Flash 的非思考 / 思考模式。现在 API 参考里 `model` 只剩
 *   `deepseek-flash` 和 `deepseek-v4-pro`。
 * - `deepseek-v4-flash` / `deepseek-v4-flash-vision-exp`：对应模型已下线，官方说是
 *   「暂时」路由到 V4.1 Flash，没给停止路由的日期。
 *
 * 老配置、工程里钉的模型、AI 传的 modelId 都可能还是这些名字。发请求前换掉，
 * 免得哪天官方停了路由，用户只看到一句「模型不存在」。换过去以后开不开思考
 * 由请求里的 `thinking` 决定（见 main/llmChat.ts 的 deepseekThinking），不再靠模型名区分。
 *
 * @returns 替代 id；不需要替换时原样返回
 */
export function deepseekModelAlias(modelId: string): string {
  const id = modelId.trim()
  const retired: Record<string, string> = {
    'deepseek-chat': 'deepseek-flash',
    'deepseek-reasoner': 'deepseek-flash',
    'deepseek-v4-flash': 'deepseek-flash',
    'deepseek-v4-flash-vision-exp': 'deepseek-flash'
  }
  return retired[id] ?? id
}

/**
 * Kimi 已下线的模型名 → 现役替代。
 *
 * 官方模型页与 Platform Changelog：`kimi-k2.5` 和整个 `moonshot-v1` 系列（含 auto、vision-preview）
 * 2026-08-31 全平台下线，调用返回 404 model not found。本地《创建对话补全》还把 k2.5 写成可用 ——
 * 老配置里存着它的用户会一直撞 404。换成 k2.6：同样能开关思考、能看图（vision-preview 的替代也是它）。
 */
export function kimiModelAlias(modelId: string): string {
  const id = modelId.trim()
  if (id === 'kimi-k2.5' || /^moonshot-v1-/.test(id)) return 'kimi-k2.6'
  return id
}

export function glmBase(endpoint: string): string {
  return endpoint === 'coding'
    ? 'https://open.bigmodel.cn/api/coding/paas/v4'
    : 'https://open.bigmodel.cn/api/paas/v4'
}

export function qwenDashScopeBase(region: string, workspaceId: string): string {
  const space = workspaceId.trim()
  if (region === 'singapore') {
    return space
      ? `https://${space}.ap-southeast-1.maas.aliyuncs.com/api/v1`
      : 'https://dashscope-intl.aliyuncs.com/api/v1'
  }
  if (region === 'virginia') return 'https://dashscope-us.aliyuncs.com/api/v1'
  if (region === 'frankfurt') {
    return space
      ? `https://${space}.eu-central-1.maas.aliyuncs.com/api/v1`
      : 'https://dashscope-intl.aliyuncs.com/api/v1'
  }
  return 'https://dashscope.aliyuncs.com/api/v1'
}

/**
 * DashScope 原生接口的**域名根**（不带 `/api/v1`）。
 *
 * 百炼文档里原生接口一律写成「Base URL + /api/v1/services/…」「Base URL + /api/v1/tasks/{id}」，
 * Base URL 是纯域名；而上面的 `qwenDashScopeBase` 带了 `/api/v1`（给 `/models` 列表用）。
 * 拿后者去拼 `/api/v1/services/…` 会得到 `/api/v1/api/v1/services/…`，整条 404 ——
 * TTS、录音文件识别、出图、生视频都踩过。拼原生路径一律用这个。
 */
export function qwenDashScopeRoot(region: string, workspaceId: string): string {
  return qwenDashScopeBase(region, workspaceId).replace(/\/api\/v1\/?$/, '')
}

export function applyDerivedFields(id: ApiProviderId, fields: Record<string, string>): Record<string, string> {
  const next = { ...fields }
  if (id === 'qwen') {
    next.openaiBaseUrl = qwenOpenAiBase(next.region ?? 'beijing', next.workspaceId ?? '')
    next.anthropicBaseUrl = qwenAnthropicBase(next.region ?? 'beijing', next.workspaceId ?? '')
  }
  if (id === 'mimo') {
    next.openaiBaseUrl = mimoOpenAiBase(next.plan ?? 'payg')
    next.anthropicBaseUrl = mimoAnthropicBase(next.plan ?? 'payg')
  }
  if (id === 'glm') next.baseUrl = glmBase(next.endpoint ?? 'paas')
  return next
}

export function providerConfigured(id: ApiProviderId, config: ApiProviderConfig): boolean {
  // MiniMax 的按量 API Key 和 Token Plan Key 是两套独立账户（《接口概览》），填了哪个都能调
  if (id === 'minimax') return Boolean(config.fields.apiKey?.trim() || config.fields.tokenPlanKey?.trim())
  /**
   * 千问选了德国（法兰克福）却没填业务空间 ID：那个地域只有 `{WorkspaceId}.eu-central-1.maas.aliyuncs.com` 一种域名，
   * 原来悄悄落到新加坡的旧域名，Key 和地域对不上全部 401，报错只说 Key 无效 —— 当成没配好。
   */
  if (id === 'qwen' && config.fields.region === 'frankfurt' && !config.fields.workspaceId?.trim()) return false
  const def = getProviderDef(id)
  return def.fields.filter((field) => field.required).every((field) => Boolean(config.fields[field.key]?.trim()))
}

export function mergeApiSettings(raw: unknown): ApiSettings {
  const fallback = createDefaultApiSettings()
  if (!raw || typeof raw !== 'object') return fallback
  const input = raw as Partial<ApiSettings> & { providers?: Record<string, Partial<ApiProviderConfig>> }
  const defaultProvider = API_PROVIDER_IDS.includes(input.defaultProvider as ApiProviderId)
    ? (input.defaultProvider as ApiProviderId)
    : fallback.defaultProvider
  const providers = {} as Record<ApiProviderId, ApiProviderConfig>
  for (const id of API_PROVIDER_IDS) {
    const incoming = input.providers?.[id]
    const local = isLocalProvider(id)
    const incomingModels = Array.isArray(incoming?.models)
      ? incoming.models
        .filter((item): item is ApiModelInfo => Boolean(item && typeof item.id === 'string'))
        /**
         * 云厂商存盘的 note 只可能是当时内置目录的副本（厂商 /models 不回说明）：丢掉，让这一版目录的说明生效。
         * 不丢的话 mergeLiveAndCatalog 里存盘的那份优先，目录里改过的说明（「已接上」「已停服」）对老用户永远不显示。
         * 本地引擎的 note 是扫描结果（「配套文件」这类），留着。
         */
        .map((item) => normalizeModel(local ? item : { ...item, note: undefined }))
      : []
    providers[id] = {
      enabled: Boolean(incoming?.enabled),
      fields: { ...DEFAULT_FIELDS[id], ...(incoming?.fields ?? {}) },
      models: mergeLiveAndCatalog(incomingModels, FALLBACK_MODELS[id]),
      modelsFetchedAt: incoming?.modelsFetchedAt,
      modelsSource: incoming?.modelsSource ?? 'catalog'
    }
  }
  return { version: 1, defaultProvider, providers }
}
