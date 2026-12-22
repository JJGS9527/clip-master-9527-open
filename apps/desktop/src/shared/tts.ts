import { QWEN_CUSTOM, RYAN_ID } from './qwenCustomVoice'
import type { ApiProviderId } from './apiSettings'
import type { VoiceTiming } from './voiceTiming'

/** TTS 合成请求 */
export type TtsRequest = {
  engine: string
  /** 引擎自己的模型 id（云端用它，不传就用该厂商的 defaultTtsModel） */
  model?: string
  /** 音色 id（云端音色名 / 本地 TTS 模型 id） */
  voice?: string
  text: string
  /** 每行 [起秒-止秒] 台词。同一次请求按时段合成一条带留白的配音。 */
  timed?: boolean
  /** 语速，1 = 原速 */
  speed?: number
  /** 音色克隆：参考音频（绝对路径，通常来自素材页的音频素材） */
  referencePath?: string
  /** 音色克隆：参考音频的跟读文本 */
  referenceText?: string
  /** 新音色名字（克隆时给音色起名，仅本地/接口支持时用） */
  voiceName?: string
  /** 音色描述（voice design，本地下发 --instruct；Qwen3-TTS / VoxCPM2 支持） */
  instruct?: string
  /** 情感（本地下发 --emotion；IndexTTS2 / NeuTTS 支持） */
  emotion?: string
  /** 语言（本地下发 --language；多语言模型用） */
  language?: string
  /**
   * 音调（半音，-12…12，0 = 不变）。各引擎通用：
   * 豆包（additions.post_process.pitch）、MiniMax（voice_setting.pitch）、千问实时（pitch_rate）用引擎自己的参数，
   * 其余引擎（本地 audio.cpp、OpenAI、Gemini、千问非实时、MiMo）合成后用 ffmpeg 变调不变速补上（见 main/ttsService.ts）。
   */
  pitchShift?: number
  /** 能量（本地下发 --energy-scale） */
  energyScale?: number
  /** 风格标签 key=value（本地下发 --style-tag，可多条） */
  styleTags?: string[]
}

export type TtsResult = {
  ok: boolean
  path?: string
  message: string
  /** 引擎返回的时长（秒），拿不到就 0 */
  durationSec?: number
  /** 按时间配音的实测发声区间，未插值生成词时间。 */
  timing?: VoiceTiming
  /**
   * 分段质检（本地 VoxCPM2 稳定版才有，见 main/ttsRobust.ts）：分了几段、几段重配过才过、
   * 重配几次还没对上的那几段（原文 / 转写听到的 / 对上的比例）、音色从哪来
   */
  qc?: { segments: number; retried: number; bad: Array<{ text: string; heard: string; score: number }>; voice: string }
  /** 这次实际用的引擎 / 模型 / 音色 / 参数（调用方没给音色时引擎自己挑的默认值也写在这里，AI 收尾回复要照着说） */
  used?: TtsUsed
  /** 引擎自己的参数已经把音调做了（主进程内部用：没做的由 ffmpeg 补） */
  pitchApplied?: boolean
  /** 这次克隆实际用的参考音频（主进程内部用：配音修整拿它当音质基准，返回前去掉） */
  referenceUsed?: string
}

/** 一次合成实际用了什么 */
export type TtsUsed = {
  engine: string
  model: string
  /** 音色：音色 ID，或者说明音色从哪来（「参考音频克隆」「默认音色…」） */
  voice: string
  speed?: number
  /** 音调（半音） */
  pitch?: number
  /** 音调是谁做的：引擎参数 / ffmpeg 变调 */
  pitchVia?: 'engine' | 'ffmpeg'
  /** 用到了随包音色（resources/mg/voices/catalog.json 里的 id），界面和 AI 用它对上音色编号 */
  builtinVoice?: string
  /** 换过模型 / 音色时的说明（例如 Qwen3-TTS 没给参考音频改用 VoxCPM2） */
  note?: string
}

export type TtsVoice = {
  id: string
  name: string
  tags?: string[]
}

/** 云端 TTS 走哪种接口形状 */
export type TtsKind = 'local' | 'doubao' | 'openai' | 'gemini' | 'qwen' | 'mimo' | 'minimax' | 'unsupported'

/**
 * MiMo 音色复刻的样本上限（官方：Base64 编码后 ≤10MB，仅 mp3 / wav）。
 *
 * 注意是**编码后**的大小，base64 会放大 4/3，所以原始文件的可用预算只有约 7.5MB。
 */
export const MIMO_TTS_CLONE_BASE64_LIMIT_BYTES = 10 * 1024 * 1024

export type TtsEngine = {
  id: string
  label: string
  kind: TtsKind
  /** 厂商 id（云端用它取 apiKey/baseUrl） */
  providerId?: ApiProviderId
  /** 默认模型 */
  model?: string
  /** 可选模型（id + 显示名） */
  models?: Array<{ id: string; name: string }>
  /** 引擎级音色（云端用） */
  voices: TtsVoice[]
  /** 按模型给音色（本地用：不同模型音色表不一样） */
  voicesByModel?: Record<string, TtsVoice[]>
  /** 某个模型没有固定音色时的说明（克隆/音色设计类） */
  modelNotes?: Record<string, string>
  /** 各模型支持的能力（来自 audio.cpp model_specs 的 capabilities） */
  modelSupports?: Record<string, { clone?: boolean; design?: boolean; emotion?: boolean }>
  /** 情感取值固定的模型 → 界面给下拉（值来自 model_specs 的 enum） */
  emotionOptions?: Record<string, string[]>
  /** 置灰原因（kind=unsupported 时显示） */
  note?: string
}

/** 本地 audio.cpp 的 TTS 模型（来自 shared/localModelPacks.ts 的真实清单） */
const LOCAL_TTS_MODELS: Array<{ id: string; name: string }> = [
  { id: 'kokoro-tts', name: 'Kokoro-82M（54 音色）' },
  { id: 'supertonic-3', name: 'Supertonic-3（10 音色 · 31 语言）' },
  { id: 'magpie-tts-multilingual', name: 'MagpieTTS 多语言（5 音色）' },
  { id: 'neutts-2e', name: 'NeuTTS 2E（9 音色 · 7 情感）' },
  { id: 'cosyvoice3', name: 'CosyVoice3（中文强 · 克隆/风格）' },
  { id: 'glm-tts', name: 'GLM-TTS（中英克隆）' },
  { id: 'fish-audio-s2-pro', name: 'Fish Audio S2 Pro（80+ 语言）' },
  { id: 'confucius4-tts', name: 'Confucius4-TTS（克隆/长文）' },
  { id: 'fireredtts3-instruct', name: 'FireRedTTS3 Instruct（克隆/音色设计）' },
  { id: 'fireredtts3-base', name: 'FireRedTTS3 Base（零样本克隆）' },
  { id: 'breeze-tts-2', name: 'BreezeTTS 2（指令/克隆）' },
  { id: 'dots-tts-soar', name: 'DotTTS SOAR（克隆/风格/长文）' },
  { id: 'outetts-1.0-1b', name: 'OuteTTS 1.0 1B（23 语言克隆）' },
  { id: QWEN_CUSTOM, name: 'Qwen3-TTS 0.6B CustomVoice（Ryan）' },
  { id: 'qwen3-tts-1.7b', name: 'Qwen3-TTS 1.7B（克隆/音色描述）' },
  { id: 'chatterbox-tts', name: 'Chatterbox（克隆）' },
  { id: 'chatterbox-turbo', name: 'Chatterbox Turbo（克隆 · 更快）' },
  { id: 'voxcpm2', name: 'VoxCPM2（克隆/音色描述）' },
  { id: 'voxcpm1', name: 'VoxCPM 0.5B（短参考克隆）' },
  { id: 'moss-tts-local-v1.5', name: 'MOSS-TTS Local 1.5（31 语言克隆）' },
  { id: 'omnivoice', name: 'OmniVoice（600+ 语言克隆 / 音色描述）' },
  { id: 'moss-tts-nano', name: 'MOSS-TTS-Nano（克隆）' },
  { id: 'index-tts2', name: 'IndexTTS2（克隆/情感）' },
  { id: 'higgs-audio-v3-tts', name: 'Higgs Audio v3（克隆）' },
  { id: 'irodori-tts-v4-small', name: 'Irodori TTS v4（日语 · 克隆/设计）' },
  { id: 'pocket-tts-english', name: 'PocketTTS 英语（1 音色 · 轻量）' },
  { id: 'sanotts-heart', name: 'SanoTTS（多语言 · 极小）' },
  { id: 'soprano-1.1-80m', name: 'Soprano 1.1 80M（英文 · 极轻）' },
  { id: 'echo-tts', name: 'Echo-TTS（英文克隆）' },
  { id: 'audio8-tts-0.6b', name: 'Audio8 TTS 0.6B（粤/中/多语言）' },
  { id: 'sopro-v2-turbo', name: 'Sopro V2 Turbo（120M 克隆）' },
  { id: 'miotts-1.7b', name: 'MioTTS 1.7B（英/日克隆）' },
  { id: 'moss-voicegen', name: 'MOSS 音色生成（音色设计）' }
]

/** MagpieTTS 的内置音色（spec: voice_id enum） */
const MAGPIE_VOICES: TtsVoice[] = [
  { id: 'Aria', name: 'Aria', tags: ['女'] },
  { id: 'Jason', name: 'Jason', tags: ['男'] },
  { id: 'John', name: 'John', tags: ['男'] },
  { id: 'Leo', name: 'Leo', tags: ['男'] },
  { id: 'Sofia', name: 'Sofia', tags: ['女'] }
]

/** NeuTTS 的内置音色（spec: voice_id enum，默认 emily） */
const NEUTTS_VOICES: TtsVoice[] = [
  { id: 'emily', name: 'Emily（默认）', tags: ['女'] },
  { id: 'dave', name: 'Dave', tags: ['男'] },
  { id: 'greta', name: 'Greta', tags: ['女'] },
  { id: 'jo', name: 'Jo', tags: ['中性'] },
  { id: 'juliette', name: 'Juliette', tags: ['女'] },
  { id: 'mateo', name: 'Mateo', tags: ['男'] },
  { id: 'paul', name: 'Paul', tags: ['男'] },
  { id: 'sophie', name: 'Sophie', tags: ['女'] },
  { id: 'steven', name: 'Steven', tags: ['男'] }
]

/** NeuTTS 的情感取值（spec: emotion enum） */
const NEUTTS_EMOTIONS = ['happy', 'neutral', 'sad', 'angry', 'fearful', 'disgusted', 'surprised']

/** Kokoro-82M 的 54 个内置音色（来源：audio.cpp model_specs/kokoro_tts.json，CLI 用 --voice-id 传） */
const KOKORO_VOICES: TtsVoice[] = [
  { id: 'zf_xiaobei', name: '晓贝', tags: ['女', '中文'] },
  { id: 'zf_xiaoni', name: '晓妮', tags: ['女', '中文'] },
  { id: 'zf_xiaoxiao', name: '晓晓', tags: ['女', '中文'] },
  { id: 'zf_xiaoyi', name: '晓伊', tags: ['女', '中文'] },
  { id: 'zm_yunjian', name: '云健', tags: ['男', '中文'] },
  { id: 'zm_yunxi', name: '云希', tags: ['男', '中文'] },
  { id: 'zm_yunxia', name: '云夏', tags: ['男', '中文'] },
  { id: 'zm_yunyang', name: '云扬', tags: ['男', '中文'] },
  { id: 'af_alloy', name: 'Alloy', tags: ['女', '美英'] },
  { id: 'af_aoede', name: 'Aoede', tags: ['女', '美英'] },
  { id: 'af_bella', name: 'Bella', tags: ['女', '美英'] },
  { id: 'af_heart', name: 'Heart（默认）', tags: ['女', '美英'] },
  { id: 'af_jessica', name: 'Jessica', tags: ['女', '美英'] },
  { id: 'af_kore', name: 'Kore', tags: ['女', '美英'] },
  { id: 'af_nicole', name: 'Nicole', tags: ['女', '美英'] },
  { id: 'af_nova', name: 'Nova', tags: ['女', '美英'] },
  { id: 'af_river', name: 'River', tags: ['女', '美英'] },
  { id: 'af_sarah', name: 'Sarah', tags: ['女', '美英'] },
  { id: 'af_sky', name: 'Sky', tags: ['女', '美英'] },
  { id: 'am_adam', name: 'Adam', tags: ['男', '美英'] },
  { id: 'am_echo', name: 'Echo', tags: ['男', '美英'] },
  { id: 'am_eric', name: 'Eric', tags: ['男', '美英'] },
  { id: 'am_fenrir', name: 'Fenrir', tags: ['男', '美英'] },
  { id: 'am_liam', name: 'Liam', tags: ['男', '美英'] },
  { id: 'am_michael', name: 'Michael', tags: ['男', '美英'] },
  { id: 'am_onyx', name: 'Onyx', tags: ['男', '美英'] },
  { id: 'am_puck', name: 'Puck', tags: ['男', '美英'] },
  { id: 'am_santa', name: 'Santa', tags: ['男', '美英'] },
  { id: 'bf_alice', name: 'Alice', tags: ['女', '英英'] },
  { id: 'bf_emma', name: 'Emma', tags: ['女', '英英'] },
  { id: 'bf_isabella', name: 'Isabella', tags: ['女', '英英'] },
  { id: 'bf_lily', name: 'Lily', tags: ['女', '英英'] },
  { id: 'bm_daniel', name: 'Daniel', tags: ['男', '英英'] },
  { id: 'bm_fable', name: 'Fable', tags: ['男', '英英'] },
  { id: 'bm_george', name: 'George', tags: ['男', '英英'] },
  { id: 'bm_lewis', name: 'Lewis', tags: ['男', '英英'] },
  { id: 'ef_dora', name: 'Dora', tags: ['女', '西语'] },
  { id: 'em_alex', name: 'Alex', tags: ['男', '西语'] },
  { id: 'em_santa', name: 'Santa', tags: ['男', '西语'] },
  { id: 'ff_siwis', name: 'Siwis', tags: ['女', '法语'] },
  { id: 'hf_alpha', name: 'Alpha', tags: ['女', '印地语'] },
  { id: 'hf_beta', name: 'Beta', tags: ['女', '印地语'] },
  { id: 'hm_omega', name: 'Omega', tags: ['男', '印地语'] },
  { id: 'hm_psi', name: 'Psi', tags: ['男', '印地语'] },
  { id: 'if_sara', name: 'Sara', tags: ['女', '意大利语'] },
  { id: 'im_nicola', name: 'Nicola', tags: ['男', '意大利语'] },
  { id: 'jf_alpha', name: 'Alpha', tags: ['女', '日语'] },
  { id: 'jf_gongitsune', name: '权狐', tags: ['女', '日语'] },
  { id: 'jf_nezumi', name: '鼠', tags: ['女', '日语'] },
  { id: 'jf_tebukuro', name: '手套', tags: ['女', '日语'] },
  { id: 'jm_kumo', name: '云', tags: ['男', '日语'] },
  { id: 'pf_dora', name: 'Dora', tags: ['女', '葡语'] },
  { id: 'pm_alex', name: 'Alex', tags: ['男', '葡语'] },
  { id: 'pm_santa', name: 'Santa', tags: ['男', '葡语'] }
]

/** Supertonic 的内置音色（来源：model_specs/supertonic.json 的 voice_styles） */
const SUPERTONIC_VOICES: TtsVoice[] = [
  { id: 'F1', name: 'F1', tags: ['女', '31 语言'] },
  { id: 'F2', name: 'F2', tags: ['女'] },
  { id: 'F3', name: 'F3', tags: ['女'] },
  { id: 'F4', name: 'F4', tags: ['女'] },
  { id: 'F5', name: 'F5', tags: ['女'] },
  { id: 'M1', name: 'M1', tags: ['男'] },
  { id: 'M2', name: 'M2', tags: ['男'] },
  { id: 'M3', name: 'M3', tags: ['男'] },
  { id: 'M4', name: 'M4', tags: ['男'] },
  { id: 'M5', name: 'M5', tags: ['男'] }
]

/**
 * 豆包 2.0 公版音色（`_uranus_bigtts`，资源 seed-tts-2.0）。
 * 本地文档没有完整音色表（都指向控制台音色库），这里只列文档里出现过的；其它的在控制台音色库复制 ID 手填。
 */
const DOUBAO_V2_VOICES: TtsVoice[] = [
  { id: 'zh_female_vv_uranus_bigtts', name: 'Vivi 2.0', tags: ['女', '中文'] },
  { id: 'en_male_tim_uranus_bigtts', name: 'Tim 2.0', tags: ['男', '英文'] },
  { id: 'en_female_dacey_uranus_bigtts', name: 'Dacey 2.0', tags: ['女', '英文'] },
  { id: 'en_female_stokie_uranus_bigtts', name: 'Stokie 2.0', tags: ['女', '英文'] }
]

/**
 * MiniMax 系统音色（《同步语音合成 HTTP》《查询可用音色ID》里出现过的，原样抄写）。
 * 完整列表 300+，在「我的音色」页可以用 get_voice 拉；这里只放常用的。
 */
const MINIMAX_VOICES: TtsVoice[] = [
  { id: 'male-qn-qingse', name: '青涩青年', tags: ['男', '中文'] },
  { id: 'female-chengshu', name: '成熟女性', tags: ['女', '中文'] },
  { id: 'female-tianmei', name: '甜美女性', tags: ['女', '中文'] },
  { id: 'Chinese (Mandarin)_Reliable_Executive', name: '沉稳高管', tags: ['男', '中文'] },
  { id: 'Chinese (Mandarin)_News_Anchor', name: '新闻女声', tags: ['女', '中文'] },
  { id: 'Chinese (Mandarin)_Lyrical_Voice', name: '抒情嗓音', tags: ['中文'] },
  { id: 'Chinese (Mandarin)_HK_Flight_Attendant', name: '港腔空乘', tags: ['女', '中文'] },
  { id: 'audiobook_male_1', name: '有声书男声', tags: ['男', '中文'] },
  { id: 'Cantonese_GentleLady', name: '温柔女声（粤语）', tags: ['女', '粤语'] },
  { id: 'English_Graceful_Lady', name: 'Graceful Lady', tags: ['女', '英文'] },
  { id: 'English_Insightful_Speaker', name: 'Insightful Speaker', tags: ['英文'] },
  { id: 'English_Persuasive_Man', name: 'Persuasive Man', tags: ['男', '英文'] },
  { id: 'English_radiant_girl', name: 'Radiant Girl', tags: ['女', '英文'] },
  { id: 'Japanese_Whisper_Belle', name: 'Whisper Belle', tags: ['女', '日语'] }
]

/** MiniMax 的情绪取值（voice_setting.emotion）。fluent / whisper 只有 2.6 系认，2.8 不认 whisper */
const MINIMAX_EMOTIONS_28 = ['', 'happy', 'sad', 'angry', 'fearful', 'disgusted', 'surprised', 'calm']
const MINIMAX_EMOTIONS_26 = [...MINIMAX_EMOTIONS_28, 'fluent', 'whisper']

const DOUBAO_VOICES: TtsVoice[] = [
  { id: 'zh_female_shuangkuaisisi_moon_bigtts', name: '爽快思思', tags: ['女', '中文'] },
  { id: 'zh_male_wennuanahu_moon_bigtts', name: '温暖阿虎', tags: ['男', '中文'] },
  { id: 'zh_female_cancan_mars_bigtts', name: '灿灿', tags: ['女', '中文'] },
  { id: 'zh_male_beijingxiaoye_moon_bigtts', name: '北京小爷', tags: ['男', '中文'] },
  { id: 'zh_female_tianmeixiaoyuan_moon_bigtts', name: '甜美小源', tags: ['女', '中文'] },
  { id: 'zh_male_yuanboxiaoshu_moon_bigtts', name: '渊博小叔', tags: ['男', '中文'] },
  { id: 'zh_female_wanwanxiaohe_moon_bigtts', name: '湾湾小何', tags: ['女', '中文'] },
  { id: 'zh_male_shaonianzixin_moon_bigtts', name: '少年梓辛', tags: ['男', '中文'] },
  { id: 'en_female_amanda_mars_bigtts', name: 'Amanda', tags: ['女', '英文'] },
  { id: 'en_male_jackson_mars_bigtts', name: 'Jackson', tags: ['男', '英文'] }
]

const OPENAI_VOICES: TtsVoice[] = [
  { id: 'alloy', name: 'Alloy', tags: ['中性'] },
  { id: 'ash', name: 'Ash', tags: ['男'] },
  { id: 'ballad', name: 'Ballad', tags: ['叙事'] },
  { id: 'coral', name: 'Coral', tags: ['女'] },
  { id: 'echo', name: 'Echo', tags: ['男'] },
  { id: 'fable', name: 'Fable', tags: ['叙事'] },
  { id: 'nova', name: 'Nova', tags: ['女'] },
  { id: 'onyx', name: 'Onyx', tags: ['男', '低沉'] },
  { id: 'sage', name: 'Sage', tags: ['女'] },
  { id: 'shimmer', name: 'Shimmer', tags: ['女'] },
  { id: 'verse', name: 'Verse', tags: ['男'] }
]

const GEMINI_VOICES: TtsVoice[] = [
  { id: 'Kore', name: 'Kore', tags: ['女'] },
  { id: 'Puck', name: 'Puck', tags: ['男'] },
  { id: 'Charon', name: 'Charon', tags: ['男', '低沉'] },
  { id: 'Zephyr', name: 'Zephyr', tags: ['女', '明亮'] },
  { id: 'Fenrir', name: 'Fenrir', tags: ['男'] },
  { id: 'Leda', name: 'Leda', tags: ['女'] },
  { id: 'Orus', name: 'Orus', tags: ['男'] },
  { id: 'Aoede', name: 'Aoede', tags: ['女'] },
  { id: 'Callirrhoe', name: 'Callirrhoe', tags: ['女'] },
  { id: 'Enceladus', name: 'Enceladus', tags: ['男'] },
  { id: 'Iapetus', name: 'Iapetus', tags: ['男'] },
  { id: 'Umbriel', name: 'Umbriel', tags: ['男'] },
  { id: 'Algieba', name: 'Algieba', tags: ['男'] },
  { id: 'Despina', name: 'Despina', tags: ['女'] },
  { id: 'Erinome', name: 'Erinome', tags: ['女'] }
]

/**
 * Qwen-TTS（qwen3-tts-flash）的预置音色。原来清单里的「Seren」是拼错的 Serena（《错误码》：
 * Input should be 'Cherry', 'Serena', 'Ethan' or 'Chelsie'）；Serena / Chelsie 是老 qwen-tts 的音色，Qwen3 换了一批。
 */
const QWEN_VOICES: TtsVoice[] = [
  { id: 'Cherry', name: 'Cherry 芊悦', tags: ['女', '中文'] },
  { id: 'Ethan', name: 'Ethan 晨煦', tags: ['男', '中文'] },
  { id: 'Nofish', name: 'Nofish 不吃鱼', tags: ['男', '中文'] },
  { id: 'Jennifer', name: 'Jennifer', tags: ['女', '英文'] },
  { id: 'Ryan', name: 'Ryan 甜茶', tags: ['男', '中文'] },
  { id: 'Katerina', name: 'Katerina', tags: ['女'] },
  { id: 'Elias', name: 'Elias 墨讲师', tags: ['男', '中文'] },
  { id: 'Dylan', name: 'Dylan（北京话）', tags: ['男', '方言'] },
  { id: 'Jada', name: 'Jada（上海话）', tags: ['女', '方言'] },
  { id: 'Sunny', name: 'Sunny（四川话）', tags: ['女', '方言'] },
  { id: 'Marcus', name: 'Marcus（陕西话）', tags: ['男', '方言'] },
  { id: 'Rocky', name: 'Rocky（粤语）', tags: ['男', '粤语'] },
  { id: 'Kiki', name: 'Kiki（粤语）', tags: ['女', '粤语'] }
]

/**
 * Qwen-Audio-TTS（qwen-audio-3.0-tts-plus）的音色和 Qwen-TTS 不是一套（longan… 这一族，按百炼在线文档的示例）。
 * 完整清单见百炼「Qwen-Audio-TTS 音色列表」，这里只放几个，别的可以手填。
 */
const QWEN_AUDIO_VOICES: TtsVoice[] = [
  { id: 'longanlingxin', name: '龙安灵心', tags: ['女', '中文'] },
  { id: 'longanqian', name: '龙安倩', tags: ['女', '中文'] },
  { id: 'longanlingxi', name: '龙安灵溪', tags: ['女', '中文'] },
  { id: 'longanxiaoxin', name: '龙安小欣', tags: ['女', '中文'] },
  { id: 'longanlufeng', name: '龙安路风', tags: ['男', '中文'] }
]

/**
 * TTS 引擎表。kind 决定主进程走哪条接口；unsupported 的会在界面里置灰并写出原因。
 * 音色 id 支持手填（云端音色经常更新，卡片只是常用清单）。
 */
export const TTS_ENGINES: TtsEngine[] = [
  {
    id: 'local',
    label: '本地 audio.cpp',
    kind: 'local',
    model: 'kokoro-tts',
    models: LOCAL_TTS_MODELS,
    // 本地没有"引擎级音色"，音色按模型给
    voices: [],
    voicesByModel: {
      [QWEN_CUSTOM]: [{ id: RYAN_ID, name: 'Ryan', tags: ['科普旁白', '男声', '科普'] }],
      'kokoro-tts': KOKORO_VOICES,
      'supertonic-3': SUPERTONIC_VOICES,
      'magpie-tts-multilingual': MAGPIE_VOICES,
      'neutts-2e': NEUTTS_VOICES,
      'pocket-tts-english': [{ id: 'alba', name: 'Alba（默认）', tags: ['女', '英文'] }],
      'sanotts-heart': [{ id: 'heart', name: 'Heart', tags: ['女', '英文'] }]
    },
    // 能力来自 audio.cpp 的 model_specs（capabilities）
    modelSupports: {
      'kokoro-tts': { clone: false },
      'supertonic-3': { clone: false },
      'magpie-tts-multilingual': { clone: false },
      'neutts-2e': { clone: false, emotion: true },
      'pocket-tts-english': { clone: true },
      'sanotts-heart': { clone: false },
      [QWEN_CUSTOM]: { clone: false, design: false },
      'qwen3-tts-1.7b': { clone: true, design: true },
      'chatterbox-tts': { clone: true },
      'chatterbox-turbo': { clone: true },
      voxcpm2: { clone: true, design: true },
      voxcpm1: { clone: true },
      'moss-tts-local-v1.5': { clone: true },
      omnivoice: { clone: true, design: true },
      'moss-tts-nano': { clone: true },
      'index-tts2': { clone: true, emotion: true },
      'higgs-audio-v3-tts': { clone: true },
      cosyvoice3: { clone: true },
      'glm-tts': { clone: true },
      'fish-audio-s2-pro': { clone: true },
      'outetts-1.0-1b': { clone: true },
      'confucius4-tts': { clone: true },
      'dots-tts-soar': { clone: true },
      'fireredtts3-instruct': { clone: true, design: true },
      'fireredtts3-base': { clone: true },
      'breeze-tts-2': { clone: true, design: true },
      'irodori-tts-v4-small': { clone: true, design: true },
      'echo-tts': { clone: true },
      'audio8-tts-0.6b': { clone: true },
      'sopro-v2-turbo': { clone: true },
      'miotts-1.7b': { clone: true },
      'moss-voicegen': { design: true }
    },
    /** 情感是固定枚举的模型（界面上给下拉） */
    emotionOptions: {
      'neutts-2e': NEUTTS_EMOTIONS
    },
    modelNotes: {
      'kokoro-tts': 'Kokoro 有 54 个内置音色（默认 af_heart），选中即用 --voice-id 下发。',
      'supertonic-3': 'Supertonic 有 10 个内置音色（F1–F5 / M1–M5），支持 31 种语言。',
      'magpie-tts-multilingual': 'MagpieTTS 有 5 个内置音色（Aria / Jason / John / Leo / Sofia）。',
      'neutts-2e': 'NeuTTS 有 9 个内置音色 + 7 种情感（happy / sad / angry…），只支持英文。',
      'pocket-tts-english': 'PocketTTS 英文包只有 1 个内置音色 alba（其它语言是单独的包：德语/意语/葡语/西语）。',
      'sanotts-heart': 'SanoTTS 音色按语言分包，这里下的是英文 heart；其它语言（vi/id/cs/de/es/fr/it/pt/ro/ru/tr/ne/hi）在同一个仓库的不同 GGUF 里。',
      [QWEN_CUSTOM]: 'Ryan 是科普旁白的默认科普旁白。使用本地预置音色，无需参考音频。',
      'qwen3-tts-1.7b':
        'Qwen3-TTS 1.7B Base 没有内置音色：用「音色克隆」页给参考音频 + 跟读文本，或在下面填音色描述（voice design）。',
      'chatterbox-tts': 'Chatterbox 只支持参考音频克隆（speaker_reference）：去「音色克隆」页选参考音频。',
      'chatterbox-turbo': 'Chatterbox Turbo 是蒸馏版（更快），同样只支持参考音频克隆。',
      voxcpm2: 'VoxCPM2 支持参考音频克隆 + 音色描述（voice design）。',
      voxcpm1: 'VoxCPM 0.5B 支持短参考音频克隆（16k 输出）。',
      'moss-tts-local-v1.5': 'MOSS-TTS Local 1.5：31 语言 + 零样本克隆 + 长文。',
      omnivoice: 'OmniVoice（k2-fsa）：600+ 语言零样本克隆，也能按描述设计音色；语言下拉选了就按那个语言念。',
      'moss-tts-nano': 'MOSS-TTS-Nano 只支持参考音频克隆，没有内置音色。',
      'index-tts2': 'IndexTTS2 支持情感控制 + 参考音频克隆：克隆页选参考音频，下面填情感。',
      'higgs-audio-v3-tts': 'Higgs Audio v3 只支持参考音频克隆。',
      cosyvoice3: 'CosyVoice3：零样本克隆 + 指令/风格控制，中文表现强；音色用参考音频给。',
      'glm-tts': 'GLM-TTS：中英零样本合成与克隆，音色用参考音频给。',
      'fish-audio-s2-pro': 'Fish Audio S2 Pro：80+ 语言、表现力强，克隆用参考音频。',
      'outetts-1.0-1b': 'OuteTTS 1.0 1B：23 语言，短参考音频 one-shot 克隆。',
      'confucius4-tts': 'Confucius4-TTS：多语言克隆 + 长文（支持离线与流式）。',
      'dots-tts-soar': 'DotTTS SOAR：零样本克隆 + 风格控制 + 长文。',
      'fireredtts3-instruct': 'FireRedTTS3 Instruct：指令化 TTS / 音色设计 / 情感，也支持克隆。',
      'fireredtts3-base': 'FireRedTTS3 Base：零样本克隆。',
      'breeze-tts-2': 'BreezeTTS 2：指令化 TTS + 参考音频克隆。',
      'irodori-tts-v4-small': 'Irodori TTS v4：日语模型，支持克隆与音色设计。',
      'echo-tts': 'Echo-TTS：英文零样本克隆（2.8B 扩散 Transformer）。',
      'audio8-tts-0.6b': 'Audio8 TTS 0.6B：粤语/中文/多语言，表现力强，克隆用参考音频。',
      'sopro-v2-turbo': 'Sopro V2 Turbo：120M 零样本克隆。',
      'miotts-1.7b': 'MioTTS 1.7B：英/日轻量 LLM TTS，克隆用参考音频。',
      'moss-voicegen': '这是音色生成（voice design / style_condition）模型，不是直接念稿的 TTS。'
    }
  },
  /**
   * 豆包语音合成 V3（`/api/v3/tts/unidirectional`，见 main/ttsService.ts 的 doubaoTts）。
   *
   * 「模型」在这里其实是**资源 ID**：资源和音色族必须匹配（1.0 资源只认 1.0 音色，2.0 只认 2.0），
   * 不匹配报 45000000 speaker permission denied。复刻 / 设计出来的 S_ 音色走 seed-icl-2.0。
   */
  {
    id: 'doubao',
    label: '豆包 / 火山',
    kind: 'doubao',
    providerId: 'doubao',
    model: 'seed-tts-2.0',
    models: [
      { id: 'seed-tts-2.0', name: '语音合成 2.0（公版 2.0 音色）' },
      { id: 'seed-tts-1.0', name: '语音合成 1.0（公版 1.0 音色）' },
      { id: 'seed-tts-2.0-standard', name: '复刻音色 2.0 · 标准' },
      { id: 'seed-tts-2.0-expressive', name: '复刻音色 2.0 · 高表现力' }
    ],
    voices: DOUBAO_V2_VOICES,
    voicesByModel: {
      'seed-tts-2.0': DOUBAO_V2_VOICES,
      'seed-tts-1.0': DOUBAO_VOICES,
      'seed-tts-2.0-standard': [],
      'seed-tts-2.0-expressive': []
    },
    modelSupports: {
      'seed-tts-2.0': { design: true },
      'seed-tts-1.0': {},
      'seed-tts-2.0-standard': {},
      'seed-tts-2.0-expressive': { design: true }
    },
    modelNotes: {
      'seed-tts-2.0':
        '2.0 公版音色（ID 以 _uranus_bigtts 结尾）。「音色描述」这一栏是语音指令（例如「用特别痛心的语气说」），不计费。' +
        '更多音色去火山控制台音色库复制 ID 手填。',
      'seed-tts-1.0': '1.0 公版音色（_moon_ / _mars_ 这一代）。1.0 音色只能配 1.0 资源，选错会报音色无权限。',
      'seed-tts-2.0-standard': '用「我的音色」页复刻 / 设计出来的 S_ 开头音色（资源 seed-icl-2.0），时延低。',
      'seed-tts-2.0-expressive':
        '复刻音色的高表现力版：支持语音指令（填在「音色描述」）和 <cot text=语速缓慢>…</cot> 语音标签，效果有波动。'
    }
  },
  {
    id: 'openai',
    label: 'OpenAI',
    kind: 'openai',
    providerId: 'openai',
    model: 'gpt-4o-mini-tts',
    models: [
      { id: 'gpt-4o-mini-tts', name: 'gpt-4o-mini-tts' },
      { id: 'tts-1', name: 'tts-1' },
      { id: 'tts-1-hd', name: 'tts-1-hd' }
    ],
    voices: OPENAI_VOICES
  },
  {
    id: 'gemini',
    label: 'Gemini',
    kind: 'gemini',
    providerId: 'gemini',
    model: 'gemini-3.1-flash-tts-preview',
    voices: GEMINI_VOICES
  },
  /**
   * 千问 / 百炼。三条接口（本地 Qwen API 目录没有语音合成文档，按百炼在线文档接，上线前请用真 Key 试一次）：
   * - qwen3-tts-flash：Qwen-TTS 非实时 HTTP（multimodal-generation），Cherry / Ethan 这套预置音色（默认）；
   * - qwen-audio-3.0-tts-plus：Qwen-Audio-TTS 非实时 HTTP（audio/tts/SpeechSynthesizer），longan… 这套音色；
   * - qwen3-tts-vc / vd-realtime：实时合成（WebSocket），只能用「我的音色」页复刻 / 设计出来的音色，
   *   而且合成模型必须和创建音色时的 target_model 一致（百炼的铁律，不一致报 voice not supported）。
   * CosyVoice 的复刻要公网音频地址、合成也是另一套 WebSocket 协议，本软件没接。
   */
  {
    id: 'qwen',
    label: '千问 / 百炼',
    kind: 'qwen',
    providerId: 'qwen',
    model: 'qwen3-tts-flash',
    models: [
      { id: 'qwen3-tts-flash', name: 'Qwen3-TTS Flash（预置音色）' },
      { id: 'qwen-audio-3.0-tts-plus', name: 'Qwen-Audio 3.0 TTS Plus' },
      { id: 'qwen3-tts-vc-realtime-2026-01-15', name: 'Qwen3 TTS 复刻音色（实时）' },
      { id: 'qwen3-tts-vd-realtime-2026-01-15', name: 'Qwen3 TTS 设计音色（实时）' }
    ],
    voices: QWEN_VOICES,
    voicesByModel: {
      'qwen3-tts-flash': QWEN_VOICES,
      'qwen-audio-3.0-tts-plus': QWEN_AUDIO_VOICES,
      'qwen3-tts-vc-realtime-2026-01-15': [],
      'qwen3-tts-vd-realtime-2026-01-15': []
    },
    modelNotes: {
      'qwen3-tts-flash': 'Qwen-TTS 预置音色（含北京话 / 上海话 / 四川话 / 粤语）。非实时接口没有语速参数。',
      'qwen-audio-3.0-tts-plus':
        'Qwen-Audio-TTS：音色是 longan… 这一套（和 Qwen3-TTS 的 Cherry 那套不通用，混用会报参数错误），完整清单见百炼音色列表、可手填。',
      'qwen3-tts-vc-realtime-2026-01-15': '只能用「我的音色」页复刻出来的千问音色（创建时选的就是这个模型）。',
      'qwen3-tts-vd-realtime-2026-01-15': '只能用「我的音色」页设计出来的千问音色（创建时选的就是这个模型）。'
    }
  },
  {
    id: 'glm',
    label: '智谱 GLM',
    kind: 'unsupported',
    providerId: 'glm',
    model: 'glm-tts',
    note: 'GLM-TTS 接口还没接（要智谱专用音频接口）',
    voices: []
  },
  /**
   * 小米 MiMo TTS 系列（三个模型能力互斥）。
   *
   * 官方走的是 `/chat/completions`，不是独立的 TTS 路径，而且有两条反直觉的规则：
   * 目标文本必须放 **assistant** 消息，user 消息是给风格指令用的（内容不会被念出来）。
   * 详见 `main/ttsService.ts` 的 `mimoTts`。
   *
   * 注意这一家**没有** speed / pitch / volume 之类的数值参数，
   * 语速情绪全靠自然语言指令或文本里的标签控制。
   */
  {
    id: 'mimo',
    label: '小米 MiMo',
    kind: 'mimo',
    providerId: 'mimo',
    model: 'mimo-v2.5-tts',
    models: [
      { id: 'mimo-v2.5-tts', name: 'MiMo TTS（预置音色 · 支持唱歌）' },
      { id: 'mimo-v2.5-tts-voicedesign', name: 'MiMo 音色设计（文字描述音色）' },
      { id: 'mimo-v2.5-tts-voiceclone', name: 'MiMo 音色复刻（传样本音频）' }
    ],
    /**
     * 预置精品音色。中文音色的 Voice ID **就是中文字本身**，没有拼音别名，
     * 所以请求体必须 UTF-8（照官方音色表逐条抄）。
     */
    voices: [
      { id: 'mimo_default', name: 'MiMo 默认（中国集群=冰糖）', tags: ['默认'] },
      { id: '冰糖', name: '冰糖（中文女）', tags: ['中文', '女'] },
      { id: '茉莉', name: '茉莉（中文女）', tags: ['中文', '女'] },
      { id: '苏打', name: '苏打（中文男）', tags: ['中文', '男'] },
      { id: '白桦', name: '白桦（中文男）', tags: ['中文', '男'] },
      { id: 'Mia', name: 'Mia（英文女）', tags: ['英文', '女'] },
      { id: 'Chloe', name: 'Chloe（英文女）', tags: ['英文', '女'] },
      { id: 'Milo', name: 'Milo（英文男）', tags: ['英文', '男'] },
      { id: 'Dean', name: 'Dean（英文男）', tags: ['英文', '男'] }
    ],
    /** 预置音色只有 mimo-v2.5-tts 能用，另两个模型的音色来自描述或样本 */
    voicesByModel: {
      'mimo-v2.5-tts-voicedesign': [],
      'mimo-v2.5-tts-voiceclone': []
    },
    modelNotes: {
      'mimo-v2.5-tts':
        '9 个预置精品音色。「音色描述」这一栏对它是**风格指令**（例如「用轻快上扬的语调报喜，语速稍快」）。' +
        '想唱歌就在文本最前面加 (唱歌)；也支持 (温柔)(东北话) 这类风格标签，以及句中插 (叹气)(轻笑) 的细粒度标签。',
      'mimo-v2.5-tts-voicedesign':
        '不用音色样本，改用一段文字描述音色（性别年龄 / 音色质感 / 情绪语气 / 语速节奏，1–4 句最好），填在「音色描述」里，**必填**。' +
        '别写混响 EQ 这类后期效果词，也别写互相矛盾的特征。不支持唱歌与预置音色。',
      'mimo-v2.5-tts-voiceclone':
        '传一段 mp3 或 wav 样本复刻音色（Base64 后要 ≤10MB，十几秒就够），不需要跟读文本。' +
        '「音色描述」对它是风格指令。不支持唱歌与预置音色。'
    },
    /**
     * 三个模型都标 `design`，因为 MiMo 的「音色描述」输入框对它们都有用 ——
     * 对 voicedesign 是音色本身（必填），对另两个是风格指令（可选）。
     * 这一家的语速情绪全靠自然语言，没有数值参数，所以这个框是唯一的风格入口。
     *
     * 不标 `emotion`：MiMo 没有独立的情绪参数，情绪也是写在同一段描述里的，
     * 标了会多出一个语义重叠的输入框。
     */
    modelSupports: {
      'mimo-v2.5-tts': { design: true },
      'mimo-v2.5-tts-voicedesign': { design: true },
      'mimo-v2.5-tts-voiceclone': { design: true, clone: true }
    }
  },
  /**
   * MiniMax 同步语音合成（`POST /v1/t2a_v2`，见 main/ttsService.ts 的 minimaxTts）。
   *
   * 原来这里标着「要 GroupId + 专用接口，还没接」—— 现在的官方文档里 t2a_v2 只要 Bearer API Key，没有 GroupId。
   * 复刻 / 设计出来的音色（「我的音色」页）也走这里，voice_id 填进 voice_setting 即可。
   * 限流很低（免费 10 RPM、充值 20 RPM），长稿整段合成，别逐句发。
   */
  {
    id: 'minimax',
    label: 'MiniMax',
    kind: 'minimax',
    providerId: 'minimax',
    model: 'speech-2.8-hd',
    models: [
      { id: 'speech-2.8-hd', name: 'Speech 2.8 HD（最新 · 语气词标签）' },
      { id: 'speech-2.8-turbo', name: 'Speech 2.8 Turbo（最快）' },
      { id: 'speech-2.6-hd', name: 'Speech 2.6 HD' },
      { id: 'speech-2.6-turbo', name: 'Speech 2.6 Turbo' },
      { id: 'speech-02-hd', name: 'Speech 02 HD（复刻相似度高）' },
      { id: 'speech-02-turbo', name: 'Speech 02 Turbo' }
    ],
    voices: MINIMAX_VOICES,
    modelSupports: {
      'speech-2.8-hd': { emotion: true },
      'speech-2.8-turbo': { emotion: true },
      'speech-2.6-hd': { emotion: true },
      'speech-2.6-turbo': { emotion: true },
      'speech-02-hd': { emotion: true },
      'speech-02-turbo': { emotion: true }
    },
    emotionOptions: {
      'speech-2.8-hd': MINIMAX_EMOTIONS_28,
      'speech-2.8-turbo': MINIMAX_EMOTIONS_28,
      'speech-2.6-hd': MINIMAX_EMOTIONS_26,
      'speech-2.6-turbo': MINIMAX_EMOTIONS_26,
      'speech-02-hd': MINIMAX_EMOTIONS_28,
      'speech-02-turbo': MINIMAX_EMOTIONS_28
    },
    modelNotes: {
      'speech-2.8-hd':
        '文本里可以写 (laughs)(sighs)(breath) 这类语气词标签，<#0.5#> 插 0.5 秒停顿。情绪留空 = 模型按文本自己判断。',
      'speech-2.8-turbo': '同 2.8 HD 的标签写法，生成更快。',
      'speech-2.6-hd': '情绪多了 fluent（生动）和 whisper（低语）。',
      'speech-02-hd': '复刻音色相似度最好；「我的音色」页设计出来的音色推荐配它。'
    }
  },
  {
    id: 'hunyuan',
    label: '混元',
    kind: 'unsupported',
    providerId: 'hunyuan',
    model: '',
    note: '混元 TTS 要走 TokenHub 专用接口，还没接',
    voices: []
  }
]

export function ttsEngineById(id: string | undefined): TtsEngine | undefined {
  return TTS_ENGINES.find((item) => item.id === id)
}

/**
 * 这个云端模型能不能拿来「念稿」（配音能力的候选过滤用）。
 *
 * 目录里同一家的 tts / voice 类里混着创建音色用的模型（qwen-voice-enrollment、voice-enrollment）、
 * 实时对话模型、本软件没接的 WebSocket 合成（CosyVoice）—— 不过滤的话自动挑选可能挑中它们，
 * 拿去合成必然失败。引擎表里列了模型清单的，只认清单里的。
 */
export function ttsModelListed(providerId: string, modelId: string): boolean {
  const engine = TTS_ENGINES.find((item) => item.providerId === providerId)
  if (!engine?.models?.length) return true
  const id = modelId.trim().toLowerCase()
  return engine.models.some((item) => item.id.toLowerCase() === id)
}

/** 云端音色的 7 天有效期（MiniMax 复刻 / 设计音色在首次正式合成前是临时的） */
export const MINIMAX_VOICE_TTL_MS = 7 * 24 * 3600 * 1000
