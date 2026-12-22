/**
 * 「一键下载模型」的两档清单（API 配置页搜索框右边的按钮，组件 ModelBundleDialog.tsx）。
 *
 * 选法（2026-12-09 和用户定的）：开发版日志里 AI 剪辑真正跑过的模型必选（whisper large-v3-turbo 转写、VoxCPM2 / Qwen3-TTS 配音和音色克隆、MODNet 抠像），
 * 再加人声分离、字幕逐字对齐、对口型、生图，以及没有好显卡时能兜底的轻量模型；「完整」再加音效、配乐、另一种音色克隆和深度图。
 *
 * - 每一项都走软件里已有的下载通道（模型 = downloadLocalModel；智能抠像 = samDownload；对口型 = lipSyncDownload；引擎 = engineDownload），
 *   下载地址、校验、断点续传、装到哪都由那些通道管（装到 libRoot / 用户设置的模型目录，不写死任何本机路径）。
 * - 标点断句、静音检测（VAD）没放进来：软件里还没有用到这两类模型的功能，也没有它们的下载地址。
 * - approxMB 只用来在确认框里估总大小（按开发机上下好的文件量的），实际以下载时的大小为准。
 */
export type BundleProvider = 'whisper' | 'sherpa' | 'matting' | 'sd' | 'yue'
export type BundleItem =
  /** alts：同一个模型的其他量化版本（装了其中任何一个就算已装，默认模型填装着的那个；例：开发机上是 voxcpm2-q8_0） */
  | { kind: 'model'; provider: BundleProvider; id: string; name: string; use: string; approxMB: number; engines?: string[]; alts?: string[] }
  | { kind: 'sam'; id: 'sam2.1-tiny-video'; name: string; use: string; approxMB: number }
  | { kind: 'musetalk'; id: 'musetalk-v15'; name: string; use: string; approxMB: number }
  /** 旁人说话检测（sherpa-onnx 说话人分离的两个模型，程序随 sherpa 引擎来） */
  | { kind: 'speakers'; id: 'speaker-diarization'; name: string; use: string; approxMB: number; engines?: string[] }
  | { kind: 'engine'; id: string; name: string; use: string; approxMB: number; nvidiaOnly?: boolean; noNvidiaOnly?: boolean }
export type ModelBundleId = 'basic' | 'full'
export type ModelBundle = { id: ModelBundleId; name: string; note: string; items: BundleItem[] }

/** 引擎：whisper.cpp、audio.cpp、onnxruntime 随安装包带着；这里补安装包里没有、程序能下载的 */
const ENGINES: BundleItem[] = [
  { kind: 'engine', id: 'cuda12-runtime', name: 'CUDA 12 运行库', use: '有 NVIDIA 显卡时配音、生图走显卡', approxMB: 900, nvidiaOnly: true },
  { kind: 'engine', id: 'sherpa-cpu', name: 'sherpa-onnx 引擎', use: 'SenseVoice 转写、Kokoro 配音', approxMB: 60 },
  { kind: 'engine', id: 'sd-cuda12', name: '生图引擎（CUDA 版）', use: '有 NVIDIA 显卡时生图', approxMB: 300, nvidiaOnly: true },
  { kind: 'engine', id: 'sd-vulkan', name: '生图引擎（Vulkan 版）', use: '没有 NVIDIA 显卡时生图', approxMB: 80, noNvidiaOnly: true }
]
const BASIC: BundleItem[] = [
  ...ENGINES,
  { kind: 'model', provider: 'whisper', id: 'large-v3-turbo', name: 'Whisper large-v3-turbo', use: '语音转写（AI 剪辑默认用它）', approxMB: 1549 },
  { kind: 'model', provider: 'yue', id: 'voxcpm2', name: 'VoxCPM2', use: '配音、音色克隆（AI 剪辑配音最常用）', approxMB: 2818, alts: ['voxcpm2-q8_0', 'voxcpm2-q4_0', 'voxcpm2-f16'] },
  { kind: 'model', provider: 'yue', id: 'qwen3-tts-1.7b', name: 'Qwen3-TTS 1.7B', use: '配音（AI 有时自动挑它）', approxMB: 2570 },
  { kind: 'model', provider: 'matting', id: 'modnet-preview', name: 'MODNet', use: 'AI 抠人像', approxMB: 25 },
  { kind: 'model', provider: 'yue', id: 'htdemucs', name: 'HTDemucs', use: '人声分离', approxMB: 80 },
  { kind: 'model', provider: 'yue', id: 'qwen3-forced-aligner-0.6b', name: 'Qwen3 强制对齐 0.6B', use: '字幕逐字对时间', approxMB: 1078 },
  { kind: 'musetalk', id: 'musetalk-v15', name: 'MuseTalk 1.5', use: 'AI 对口型', approxMB: 989 },
  { kind: 'model', provider: 'sd', id: 'z-image-turbo', name: 'Z-Image Turbo（含文本编码器和 VAE）', use: 'AI 生图', approxMB: 8000, engines: ['sd-cuda12', 'sd-vulkan'] },
  { kind: 'model', provider: 'sherpa', id: 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17', name: 'SenseVoice', use: '快速转写（显卡弱时兜底）', approxMB: 228, engines: ['sherpa-cpu'] },
  { kind: 'model', provider: 'sherpa', id: 'kokoro-multi-lang-v1_0', name: 'Kokoro', use: '轻量配音（不吃显存）', approxMB: 383, engines: ['sherpa-cpu'] },
  { kind: 'model', provider: 'matting', id: 'isnet-general-q8', name: 'ISNet', use: '抠物体（产品、物品）', approxMB: 42 },
  { kind: 'sam', id: 'sam2.1-tiny-video', name: 'SAM2.1 tiny', use: '点一下物体逐帧跟着抠', approxMB: 181 },
  { kind: 'speakers', id: 'speaker-diarization', name: '旁人说话检测', use: '单人口播里混进了别人的声音时，分出谁在说（只在要求时用）', approxMB: 44, engines: ['sherpa-cpu'] }
]
const EXTRA: BundleItem[] = [
  { kind: 'model', provider: 'yue', id: 'stable-audio-sfx', name: 'Stable Audio 音效', use: 'AI 生成音效', approxMB: 1606 },
  { kind: 'model', provider: 'yue', id: 'yue2-3b-q4_0', name: 'YuE2 3B q4', use: 'AI 生成配乐', approxMB: 2542 },
  { kind: 'model', provider: 'yue', id: 'yue2-vae-f16', name: 'YuE2 VAE', use: '配乐生成要配套', approxMB: 253 },
  { kind: 'model', provider: 'yue', id: 'cosyvoice3', name: 'CosyVoice3', use: '另一种音色克隆', approxMB: 2153 },
  { kind: 'model', provider: 'matting', id: 'depth-anything-v2-small', name: 'Depth Anything V2 small', use: '深度图（景深、分层）', approxMB: 26 }
]
export const MODEL_BUNDLES: ModelBundle[] = [
  { id: 'basic', name: '基础', note: 'AI 剪辑在用的转写、配音、音色克隆、抠像，加人声分离、字幕对齐、对口型、生图和轻量兜底模型', items: BASIC },
  { id: 'full', name: '完整', note: '基础全部，再加音效、配乐、另一种音色克隆和深度图', items: [...BASIC, ...EXTRA] }
]
/** 这一项在这台电脑上要不要下（显卡不对的引擎跳过） */
export function bundleItemApplies(item: BundleItem, nvidia: boolean): boolean {
  if (item.kind !== 'engine') return true
  if (item.nvidiaOnly && !nvidia) return false
  if (item.noNvidiaOnly && nvidia) return false
  return true
}
/**
 * 下完以后要顺手填的默认模型（只填空着的，用户自己选过的不动）和要打开的服务。
 * key = provider，值 = { 字段: 模型 id }；字段名和 apiSettings 里各服务的默认模型字段一致。
 */
export const BUNDLE_DEFAULTS: Record<BundleProvider, Record<string, string>> = {
  whisper: { defaultAsrModel: 'large-v3-turbo' },
  sherpa: { defaultAsrModel: 'sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17', defaultTtsModel: 'kokoro-multi-lang-v1_0' },
  matting: { defaultMattingModel: 'modnet-preview' },
  sd: { defaultImageModel: 'z-image-turbo' },
  yue: { defaultTtsModel: 'voxcpm2', defaultSepModel: 'htdemucs', defaultAlignModel: 'qwen3-forced-aligner-0.6b', defaultSfxModel: 'stable-audio-sfx', defaultMusicModel: 'yue2-3b-q4_0' }
}
