import type { VideoGenMode } from './cloudMedia'

/**
 * 本机显卡生视频（stable-diffusion.cpp 的 `sd-cli -M vid_gen`）：每个能用的模型一份规格。
 *
 * 只收 8GB / 12GB 显卡跑得动的那几家（2026-12 在 HuggingFace 核对过文件和许可）：
 * - 8GB：Wan2.1 T2V 1.3B、Wan2.1 VACE 1.3B、Wan2.2 TI2V 5B、Wan2.2 TI2V 5B Turbo（4 步）；
 * - 12GB：Wan2.2 I2V A14B 4 步蒸馏（lightx2v）、Wan2.1 14B（T2V / I2V / 首尾帧）、HunyuanVideo 1.5 480p（T2V / I2V）。
 * 24GB 级的 LTX-2.x、MiniMax-H3、LingBot 不在这里（目录里能下载，但本地生视频还没接它们）。
 *
 * 命令行写法照引擎自带的 docs/wan.md、docs/hunyuan_video.md；采样参数照各模型页：
 * Turbo / lightx2v 蒸馏版是 4 步、cfg 1；Wan2.2 A14B 是两个专家（高噪 + 低噪），引擎的总步数 = `--steps` + `--high-noise-steps`。
 *
 * 显存：权重默认放内存、用到哪个搬哪个进显存（`--offload-to-cpu`），VAE 分块解码（`--vae-tiling`），
 * 所以真正卡住小显存的是分辨率 × 帧数；14B 那几个还要 32GB 内存放两个专家。
 */

export type LocalVideoFamily = 'wan21' | 'wan22-5b' | 'wan22-a14b' | 'wan-vace' | 'hunyuan15'

export type LocalVideoResolution = '480P' | '720P'

export type LocalVideoProfile = {
  /** 模型 id（= 模型目录里的主文件名，去掉扩展名；和 API 配置的模型目录、下载包同名） */
  id: string
  family: LocalVideoFamily
  modes: VideoGenMode[]
  /** 输出帧率：Wan2.1 / Wan2.2 A14B 是 16，Wan2.2 5B 和 HunyuanVideo 1.5 是 24 */
  fps: number
  /** 一次最多多少帧（4n+1）：Wan 81 帧 / 121 帧 = 5 秒 */
  maxFrames: number
  duration: { min: number; max: number; default: number }
  resolutions: LocalVideoResolution[]
  defaultResolution: LocalVideoResolution
  /** 采样步数（MoE 模型是低噪专家的步数） */
  steps: number
  /** MoE：高噪专家的步数（引擎总步数 = steps + highNoiseSteps） */
  highNoiseSteps?: number
  cfg: number
  /** 不写 = 交给引擎按模型选 */
  flowShift?: number
  sampler?: string
  /** 视频 VAE 的文件名模式（`*` 通配，只锚开头，见 sdPatternRegExp） */
  vae: string[]
  /** 文本编码器：Wan 是 umt5-xxl，HunyuanVideo 1.5 是 byt5 glyph（走 --t5xxl） */
  t5xxl: string[]
  /** 多模态文本编码器（HunyuanVideo 1.5：Qwen2.5-VL 7B，走 --llm） */
  llm?: string[]
  /** Wan2.1 的图生 / 首尾帧还要 CLIP Vision H */
  clipVision?: boolean
  /** MoE 的第二个专家：放在模型目录 components/ 下的文件名 */
  highNoiseFile?: string
  /** 参考图模式最多收几张（VACE 只收 1 张） */
  maxRefImages: number
  /** 推荐显存（GB）：设置页按它分组 */
  vram: number
  /** 给界面看的一句话 */
  note: string
}

/** 宽高（都是 32 的倍数：Wan2.2 5B 的 VAE 是 16 倍下采样再 2×2 打块，32 对所有家族都安全） */
const SIZES: Record<LocalVideoResolution, Record<string, [number, number]>> = {
  '480P': { '16:9': [832, 480], '9:16': [480, 832], '1:1': [640, 640], '4:3': [640, 480], '3:4': [480, 640] },
  '720P': { '16:9': [1280, 704], '9:16': [704, 1280], '1:1': [960, 960], '4:3': [960, 704], '3:4': [704, 960] }
}

export const LOCAL_VIDEO_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4']

const WAN21_VAE = ['wan_2*1_vae', 'wan2*1_vae']
const WAN22_VAE = ['wan2*2_vae', 'wan_2*2_vae']
const UMT5 = ['umt5']

const PROFILES: LocalVideoProfile[] = [
  // ---------------- 8GB ----------------
  {
    id: 'wan22-ti2v-5b-turbo',
    family: 'wan22-5b',
    modes: ['t2v', 'i2v'],
    fps: 24,
    maxFrames: 121,
    duration: { min: 1, max: 5, default: 5 },
    resolutions: ['480P', '720P'],
    defaultResolution: '720P',
    steps: 4,
    cfg: 1,
    flowShift: 5,
    sampler: 'euler',
    vae: WAN22_VAE,
    t5xxl: UMT5,
    maxRefImages: 0,
    vram: 8,
    note:
      '本机显卡 · Wan2.2 TI2V 5B Turbo（4 步）：文生 / 首帧图生，720P 24fps，最长 5 秒。8GB 显卡能跑（6GB 也行，用 480P），' +
      '12GB 卡 720P 5 秒一般几分钟。Apache-2.0，可商用。不出声音'
  },
  {
    id: 'wan22-ti2v-5b',
    family: 'wan22-5b',
    modes: ['t2v', 'i2v'],
    fps: 24,
    maxFrames: 121,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P', '720P'],
    defaultResolution: '720P',
    steps: 30,
    cfg: 5,
    flowShift: 5,
    sampler: 'euler',
    vae: WAN22_VAE,
    t5xxl: UMT5,
    maxRefImages: 0,
    vram: 8,
    note:
      '本机显卡 · Wan2.2 TI2V 5B（原版 30 步）：文生 / 首帧图生，720P 24fps，最长 5 秒。画质比 Turbo 稳、慢 7 倍左右；' +
      '8GB 显卡建议 480P。Apache-2.0，可商用'
  },
  {
    id: 'wan21-t2v-1.3b',
    family: 'wan21',
    modes: ['t2v'],
    fps: 16,
    maxFrames: 81,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P'],
    defaultResolution: '480P',
    steps: 25,
    cfg: 6,
    flowShift: 3,
    sampler: 'euler',
    vae: WAN21_VAE,
    t5xxl: UMT5,
    maxRefImages: 0,
    vram: 6,
    note: '本机显卡 · Wan2.1 T2V 1.3B：只做文生视频，480P 16fps，最长 5 秒。显存要求最低（6–8GB），画质一般，适合空镜 / 背景动效。Apache-2.0'
  },
  {
    id: 'wan21-vace-1.3b',
    family: 'wan-vace',
    modes: ['t2v', 'r2v'],
    fps: 16,
    maxFrames: 81,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P'],
    defaultResolution: '480P',
    steps: 25,
    cfg: 6,
    flowShift: 3,
    sampler: 'euler',
    vae: WAN21_VAE,
    t5xxl: UMT5,
    maxRefImages: 1,
    vram: 8,
    note:
      '本机显卡 · Wan2.1 VACE 1.3B：文生视频，或接一张参考图（人物 / 物件）让它出演，480P 16fps，最长 5 秒。8GB 显卡能跑。Apache-2.0'
  },
  // ---------------- 12GB ----------------
  {
    id: 'wan22-i2v-a14b-4step',
    family: 'wan22-a14b',
    modes: ['i2v', 'flf2v'],
    fps: 16,
    maxFrames: 81,
    duration: { min: 1, max: 5, default: 5 },
    resolutions: ['480P', '720P'],
    defaultResolution: '480P',
    steps: 2,
    highNoiseSteps: 2,
    cfg: 1,
    flowShift: 5,
    sampler: 'euler',
    vae: WAN21_VAE,
    t5xxl: UMT5,
    highNoiseFile: 'wan22-i2v-a14b-4step-high-noise.gguf',
    maxRefImages: 0,
    vram: 12,
    note:
      '本机显卡 · Wan2.2 I2V A14B 4 步蒸馏（lightx2v）：首帧图生 / 首尾帧，画面和动作是本地里最好的一档，480P / 720P 16fps，最长 5 秒。' +
      '两个专家各 8GB，12GB 显卡能跑，但电脑内存要 32GB。Apache-2.0'
  },
  {
    id: 'wan22-i2v-a14b',
    family: 'wan22-a14b',
    modes: ['i2v', 'flf2v'],
    fps: 16,
    maxFrames: 81,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P', '720P'],
    defaultResolution: '480P',
    steps: 10,
    highNoiseSteps: 10,
    cfg: 3.5,
    flowShift: 5,
    sampler: 'euler',
    vae: WAN21_VAE,
    t5xxl: UMT5,
    highNoiseFile: 'wan22-i2v-a14b-high-noise.gguf',
    maxRefImages: 0,
    vram: 16,
    note: '本机显卡 · Wan2.2 I2V A14B（原版 20 步）：首帧图生 / 首尾帧。比 4 步蒸馏版慢 10 倍左右，12GB 卡能跑但很慢，内存要 32GB。Apache-2.0'
  },
  {
    id: 'wan22-t2v-a14b',
    family: 'wan22-a14b',
    modes: ['t2v'],
    fps: 16,
    maxFrames: 81,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P', '720P'],
    defaultResolution: '480P',
    steps: 10,
    highNoiseSteps: 8,
    cfg: 3.5,
    flowShift: 3,
    sampler: 'euler',
    vae: WAN21_VAE,
    t5xxl: UMT5,
    highNoiseFile: 'wan22-t2v-a14b-high-noise.gguf',
    maxRefImages: 0,
    vram: 16,
    note: '本机显卡 · Wan2.2 T2V A14B（18 步）：文生视频，画质好但慢；12GB 卡能跑，内存要 32GB。Apache-2.0'
  },
  {
    id: 'wan21-i2v-14b',
    family: 'wan21',
    modes: ['i2v'],
    fps: 16,
    maxFrames: 81,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P'],
    defaultResolution: '480P',
    steps: 25,
    cfg: 5,
    flowShift: 3,
    sampler: 'euler',
    vae: WAN21_VAE,
    t5xxl: UMT5,
    clipVision: true,
    maxRefImages: 0,
    vram: 12,
    note: '本机显卡 · Wan2.1 I2V 14B 480P：首帧图生视频，16fps，最长 5 秒。12GB 显卡能跑（慢）。新机器优先用 Wan2.2 I2V A14B 4 步版。Apache-2.0'
  },
  {
    id: 'wan21-flf2v-14b',
    family: 'wan21',
    modes: ['flf2v'],
    fps: 16,
    maxFrames: 81,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P', '720P'],
    defaultResolution: '480P',
    steps: 25,
    cfg: 5,
    flowShift: 3,
    sampler: 'euler',
    vae: WAN21_VAE,
    t5xxl: UMT5,
    clipVision: true,
    maxRefImages: 0,
    vram: 12,
    note: '本机显卡 · Wan2.1 FLF2V 14B：首尾帧生视频（给开头和结尾两张图，中间自动补动作），16fps，最长 5 秒。12GB 显卡能跑（慢）。Apache-2.0'
  },
  {
    id: 'wan21-t2v-14b',
    family: 'wan21',
    modes: ['t2v'],
    fps: 16,
    maxFrames: 81,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P', '720P'],
    defaultResolution: '480P',
    steps: 25,
    cfg: 6,
    flowShift: 3,
    sampler: 'euler',
    vae: WAN21_VAE,
    t5xxl: UMT5,
    maxRefImages: 0,
    vram: 12,
    note: '本机显卡 · Wan2.1 T2V 14B：文生视频，16fps，最长 5 秒。12GB 显卡能跑（慢）。Apache-2.0'
  },
  {
    id: 'hunyuan-video-15-480p-t2v',
    family: 'hunyuan15',
    modes: ['t2v'],
    fps: 24,
    maxFrames: 121,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P'],
    defaultResolution: '480P',
    steps: 20,
    cfg: 1,
    sampler: 'euler',
    vae: ['hunyuanvideo15_vae', 'hunyuanvideo1*5*vae'],
    t5xxl: ['byt5'],
    llm: ['qwen2*5-vl-7b'],
    maxRefImages: 0,
    vram: 12,
    note:
      '本机显卡 · HunyuanVideo 1.5 480P 文生视频（cfg 蒸馏版）：24fps，最长 5 秒，中文提示词理解好。12GB 显卡能跑。' +
      '许可是腾讯混元社区许可：不适用于欧盟、英国、韩国，月活过 1 亿要另外申请'
  },
  {
    id: 'hunyuan-video-15-480p-i2v',
    family: 'hunyuan15',
    modes: ['i2v'],
    fps: 24,
    maxFrames: 121,
    duration: { min: 1, max: 5, default: 3 },
    resolutions: ['480P'],
    defaultResolution: '480P',
    steps: 20,
    cfg: 1,
    sampler: 'euler',
    vae: ['hunyuanvideo15_vae', 'hunyuanvideo1*5*vae'],
    t5xxl: ['byt5'],
    llm: ['qwen2*5-vl-7b'],
    maxRefImages: 0,
    vram: 12,
    note:
      '本机显卡 · HunyuanVideo 1.5 480P 首帧图生视频（cfg 蒸馏版）：24fps，最长 5 秒。12GB 显卡能跑。' +
      '许可是腾讯混元社区许可：不适用于欧盟、英国、韩国，月活过 1 亿要另外申请'
  }
]

/** 这个模型 id 能不能在本机生视频（不能 = null） */
export function localVideoProfile(modelId: string): LocalVideoProfile | null {
  const id = modelId.trim().toLowerCase()
  if (!id) return null
  return PROFILES.find((item) => item.id === id) ?? null
}

export function localVideoProfiles(): readonly LocalVideoProfile[] {
  return PROFILES
}

/** 宽高：按分辨率档 + 比例查表（比例不在表里按 16:9） */
export function localVideoSize(resolution: string, ratio: string | undefined): { width: number; height: number } {
  const tier = SIZES[(resolution as LocalVideoResolution) in SIZES ? (resolution as LocalVideoResolution) : '480P']
  const [width, height] = tier[ratio ?? ''] ?? tier['16:9']
  return { width, height }
}

/** 秒数 → 帧数：按 fps 算，再取成 4n+1（Wan / HunyuanVideo 的 VAE 时间压缩是 4 倍），封顶 maxFrames */
export function localVideoFrames(profile: LocalVideoProfile, seconds: number): number {
  const wanted = Math.max(1, Math.round(seconds * profile.fps))
  const snapped = Math.max(5, Math.round((wanted - 1) / 4) * 4 + 1)
  return Math.min(profile.maxFrames, snapped)
}
