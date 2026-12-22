/**
 * 听音模型（本地提供方 `audiounderstand`）：CLAP 音效搜索 / 归类，和 Qwen3-Omni-Captioner 写描述。主进程和渲染进程共用的类型和常量。
 *
 * 为什么 CLAP 用 ONNX + onnxruntime-node（CPU）而不是评测用的 transformers：
 * 软件里现有的本地推理全是 Node 里的 onnxruntime-node（深度图、节拍、SAM、人脸网格、对口型）或独立 exe（llama-server、audio.cpp、sd），
 * 没有 Python 运行时；transformers 方案要给用户装 Python + torch（几 GB）。Xenova/larger_clap_general 是 laion/larger_clap_general 的官方 ONNX 导出，
 * fp32，精度和评测一样，CPU 跑、不占显存，自然不和配音 / 出图抢显存。
 *
 * 描述模型只提供 Qwen3-Omni-30B-A3B-Captioner（Q4_K_M，跑在软件已带的 llama-server 上）：评测写对率 34%（MiDashengLM-7B 20%），
 * 短设计音效 39%（13%）；MiDashengLM 只能用 transformers 跑，要装 Python。
 */
import type { SfxRole } from './sfxChannel'

export const AUDIO_UNDERSTAND_DIR_NAME = 'audio-understand-models'

export type AudioModelFile = {
  /** 相对模型目录的路径（用 / 分隔） */
  rel: string
  /** 仓库里的路径 */
  repoFile: string
  bytes: number
}

export const CLAP_MODEL_ID = 'larger_clap_general-onnx'
export const CLAP_REPO = 'Xenova/larger_clap_general'
export const CLAP_FILES: readonly AudioModelFile[] = [
  { rel: 'larger_clap_general-onnx/audio_model.onnx', repoFile: 'onnx/audio_model.onnx', bytes: 281749092 },
  { rel: 'larger_clap_general-onnx/text_model.onnx', repoFile: 'onnx/text_model.onnx', bytes: 501513769 },
  { rel: 'larger_clap_general-onnx/vocab.json', repoFile: 'vocab.json', bytes: 798293 },
  { rel: 'larger_clap_general-onnx/merges.txt', repoFile: 'merges.txt', bytes: 456318 }
]

export const CAPTION_MODEL_ID = 'qwen3-omni-30b-a3b-captioner-q4_k_m'
export const CAPTION_REPO = 'presencesw/Qwen3-Omni-30B-A3B-Captioner-GGUF'
export const CAPTION_FILES: readonly AudioModelFile[] = [
  {
    rel: 'Qwen3-Omni-30B-A3B-Captioner-GGUF/Qwen3-Omni-30B-A3B-Captioner-Q4_K_M.gguf',
    repoFile: 'Qwen3-Omni-30B-A3B-Captioner-Q4_K_M.gguf',
    bytes: 18557053312
  },
  {
    rel: 'Qwen3-Omni-30B-A3B-Captioner-GGUF/mmproj-Qwen3-Omni-30B-A3B-Captioner-BF16.gguf',
    repoFile: 'mmproj-Qwen3-Omni-30B-A3B-Captioner-BF16.gguf',
    bytes: 2207465728
  }
]

export type AudioModelWhich = 'clap' | 'caption'

export type AudioModelsStatus = {
  modelDir: string
  clap: { installed: boolean; missing: string[]; bytes: number; indexed: number; downloading: boolean }
  caption: {
    installed: boolean
    missing: string[]
    bytes: number
    /** llama-server 所在目录（软件带的 llama.cpp） */
    engineDir: string
    engineOk: boolean
    ramGb: number
    /** 内存不够之类的提醒；没有就是空 */
    message: string
    downloading: boolean
  }
}

export type AudioModelDownloadProgress = {
  which: AudioModelWhich
  file: string
  received: number
  total: number
  percent: number
  phase: 'download' | 'done' | 'error'
  message: string
}

export type AudioModelDownloadResult = { ok: boolean; message: string; status: AudioModelsStatus }

export type ClapIndexResult = {
  ok: boolean
  message?: string
  /** 这批路径里已经有向量的个数（含这次新算的） */
  indexed: number
  /** 这次新算的个数（0 = 全部命中缓存） */
  added: number
  failed: Array<{ path: string; message: string }>
}

export type ClapIndexProgress = { done: number; total: number }

export type ClapSearchRequest = {
  /** 英文查询（CLAP 只认英文；中文先翻译） */
  query: string
  /** 只在这些文件里排（没建索引的不算，个数报在 notIndexed） */
  paths: string[]
  topK?: number
}

export type ClapSearchResult = { ok: boolean; message?: string; hits: Array<{ path: string; score: number }>; notIndexed: number }

export type ClapClassifyResult = {
  ok: boolean
  message?: string
  results: Array<{ path: string; ranked: Array<{ role: SfxRole; score: number }> }>
}

export const CLAP_NOT_INSTALLED = '没装听音模型（CLAP）：设置 → API 配置 → 听音模型 里下载'

// ── 写描述（Qwen3-Omni-Captioner，main/audioCaption.ts）────────────────

export const CAPTION_NOT_INSTALLED = '没装听音描述模型：设置 → API 配置 → 听音模型 里下载（约 20 GB）'
/** 右键「用 AI 写描述」灰掉时的提示 */
export const CAPTION_MENU_HINT = '没装听音描述模型：设置 → API 配置 → 听音模型 里下载（约 20 GB，要 8–9 GB 显存和 12 GB 内存）'
/** 短于这个秒数的声音模型常写错（评测：短设计音效写对率 39%），界面提醒用户试听核对 */
export const CAPTION_SHORT_SEC = 0.3
export type CaptionRunRequest = { jobId: string; paths: string[] }
export type CaptionItem = {
  path: string
  /** 模型的英文听音描述（失败时空） */
  en: string
  /** 对话模型改写的中文三句（改写失败时空，界面显示英文） */
  zh: string
  /** 听这一条用了几秒 */
  sec: number
  durationSec: number
  /** 不到 CAPTION_SHORT_SEC 秒 */
  short: boolean
  /** 给用户看的说明（改写失败的原因等），没有就空 */
  note: string
  /** 这一条没写成的原因；写成了没有这个字段 */
  error?: string
}
export type CaptionRunResult = { ok: boolean; message: string; cancelled: boolean; items: CaptionItem[] }
export type CaptionProgress = {
  jobId: string
  done: number
  total: number
  /** load = 加载模型；listen = 听音写英文；rewrite = 改写成中文；wait = 等配音 / 出图用完显卡 */
  phase: 'load' | 'listen' | 'rewrite' | 'wait'
  current: string
  message: string
}

/**
 * 每类音效的英文提示：第一条是「标签」（名 + 用途），后三条是查询。归类时四条文字向量求平均再归一。
 * 前 16 类照评测 clap_eval.py 的 CATS（这种做法归类最好：45.4%，前 3 含正确 75.3%）；
 * 后 6 类（自然 / 卡通 / 机械 / 铃铛 / 魔法 / 动物）是评测之后加的分类，提示照同样的格式写，没有评测数字。
 */
export const SFX_ROLE_CLAP_PROMPTS: Record<SfxRole, readonly string[]> = {
  whoosh: ['whoosh swoosh transition sound, fast air movement', 'whoosh', 'fast swoosh transition', 'air swish of a stick swinging'],
  riser: ['rising riser build-up sound before a reveal', 'rising riser', 'tension build up', 'sci-fi power up rising tone'],
  impact: ['heavy impact hit boom', 'heavy impact boom', 'cinematic hit', 'deep thud punch'],
  click: ['user interface button click', 'button click', 'mouse click', 'toggle switch click'],
  tick: ['short tick sound for counting numbers', 'tick tick counter', 'clock ticking', 'short tick'],
  pop: ['pop up appear sound, bubble pop', 'pop', 'bubble pop appear', 'item drop pop'],
  ding: ['notification chime ding, success bell', 'notification ding', 'success chime', 'bell ding'],
  error: ['error buzzer warning sound', 'error buzzer', 'wrong answer sound', 'warning alarm'],
  typing: ['keyboard typing sound', 'keyboard typing', 'typewriter', 'key presses'],
  glitch: ['digital glitch noise, rewind, data distortion', 'digital glitch', 'tape rewind', 'electronic distortion noise'],
  tech: ['sci-fi technology interface sound, force field, laser', 'sci-fi computer sound', 'laser zap', 'force field hum'],
  coin: ['coins and casino chips clinking', 'coins clinking', 'casino chips', 'cash money'],
  paper: ['paper and playing cards, page flip, card shuffle', 'playing card shuffle', 'page flip', 'paper slide'],
  knock: ['physical object impact, wood, metal, glass knock', 'wood knock', 'metal clang', 'glass clink'],
  foley: ['foley everyday sounds, door, cloth, dice, footsteps', 'door open', 'cloth rustle', 'dice roll'],
  ambience: ['quiet room ambience background noise', 'room tone ambience', 'background ambience', 'quiet room noise'],
  nature: ['nature sounds, thunder, rain, water drops and splashes', 'thunder rumble', 'rain falling', 'water splash'],
  cartoon: ['cartoon comedy sound effect, boing, bonk, slide whistle', 'cartoon boing', 'comedy bonk', 'slide whistle'],
  mech: ['mechanical tool sound, ratchet, gears, scissors', 'ratchet wrench', 'machine gears turning', 'scissors cutting'],
  bell: ['bell, gong and wood block strikes', 'bell ringing', 'gong hit', 'wood block hit'],
  magic: ['magic spell sparkle, fairy wand shimmer', 'magic sparkle', 'spell cast', 'fairy chime shimmer'],
  animal: ['animal and insect sounds, bird, dog, bee buzzing', 'bird chirping', 'dog bark', 'insect buzzing']
}
