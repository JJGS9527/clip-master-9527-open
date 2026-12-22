/**
 * 实验功能「Blender 角色唱歌」（接剪辑高手9527 角色主播插件 kb_character_host）：渲染进程和主进程之间传的东西。
 *
 * 歌词（大模型写）、歌曲（YuE / 云端音乐，或者现成的歌）、逐字对齐、节拍都由剪辑软件做好，整理成一份「表演方案」（plan）；
 * 主进程只管：后台 Blender 打开角色文件 → 插件按方案生成口型 / 表情 / 律动 / 手势 / 环绕运镜 / 舞台 → 分段渲染 PNG → FFmpeg 合成 MP4。
 * 同一份方案也能交给 Blender 里打开着的插件（插件侧边栏的对话框通过 MCP 调 plan_blender_singer 拿到它）。
 */

/** 逐字时间（秒） */
export type BlenderSingerWord = { text: string; start: number; end: number }
/** 逐行时间（秒） */
export type BlenderSingerLine = { text: string; start: number; end?: number }

export type BlenderSingerPlan = {
  mode: 'singer'
  fps: number
  /** 成片时长（秒，歌唱完留一点尾奏） */
  duration: number
  /** 歌曲文件（放进 Blender 的视频序列编辑器，插件里播放能听到） */
  audio: string
  /** 歌曲的 16 kHz 单声道 WAV（插件读响度，律动跟着歌的强弱走） */
  song_wav?: string
  /** 分离出的人声（16 kHz 单声道 WAV）：哪里在唱、唱多响 → 嘴张多大 */
  vocal_path?: string
  lyrics: string
  lines: BlenderSingerLine[]
  words?: BlenderSingerWord[]
  beats?: number[]
  bpm?: number
  groove?: { style?: string; energy?: number }
  expressions?: Array<{ start: number; end: number; name: string; weight?: number; fade?: number }>
  gestures?: Array<{ start: number; end: number; name: string; side?: 'L' | 'R' | 'both' }>
  camera?: { shot?: string; speed?: string; period?: number; direction?: number; start?: number }
  stage?: string
  render?: { width?: number; height?: number; engine?: string; samples?: number }
  mouth_gain?: number
  seed?: number
  /** 歌名（成片文件名用） */
  title?: string
}

export type BlenderSingerRenderRequest = {
  /** 任务 id（取消用） */
  id: string
  plan: BlenderSingerPlan
  /** 角色文件（.blend，不给用设置里的 / 默认的 Main.blend） */
  blend?: string
  /** 出片文件名（不带扩展名） */
  name?: string
}

export type BlenderSingerProgress = {
  id: string
  phase: 'prepare' | 'scene' | 'render' | 'encode' | 'done' | 'error'
  /** 0..1 */
  percent: number
  message: string
}

export type BlenderSingerRenderResult = {
  ok: boolean
  message: string
  path?: string
  durationSec?: number
  frames?: number
  cancelled?: boolean
  /** 插件生成表演的摘要（帧数、BPM、手势数…） */
  summary?: Record<string, unknown>
  ms?: number
}

export type BlenderSingerStatus = {
  /** 能出片 */
  ok: boolean
  blender: string | null
  /** 角色文件 */
  blend: string | null
  /** 随软件带的插件在哪 */
  addonSource: string | null
  /** 要装到哪（这个 Blender 的 extensions\user_default\kb_character_host） */
  addonTarget: string | null
  /** missing 没装 / current 随软件的这一版 / outdated 旧版 / linked 目录联接（开发用） / foreign 别处装的 */
  addonState: 'missing' | 'current' | 'outdated' | 'linked' | 'foreign'
  addonVersion?: string
  canInstall: boolean
  message: string
}

export type BlenderSingerInstallResult = {
  ok: boolean
  action?: 'installed' | 'updated' | 'kept'
  message: string
  dir?: string
  state: BlenderSingerStatus['addonState']
}

/** 歌曲 → 16 kHz 单声道 WAV（插件读响度用；放在设置目录里，Blender 里的插件之后也能读到） */
export type BlenderSingerPrepareResult = { ok: boolean; message: string; wav?: string; durationSec?: number }

export type BlenderSingerConfig = { blender?: string; blend?: string }

/** 插件认识的表情 / 手势 / 律动 / 景别（AI 工具的参数、大模型写方案都按这几个来） */
export const SINGER_EXPRESSIONS = ['smile', 'laugh', 'bliss', 'surprise', 'sad', 'angry', 'wink', 'pucker'] as const
export const SINGER_EXPRESSION_CN: Record<string, string> = {
  smile: '微笑',
  laugh: '开心大笑',
  bliss: '陶醉闭眼',
  surprise: '惊讶',
  sad: '难过',
  angry: '生气',
  wink: '眨眼',
  pucker: '嘟嘴'
}
export const SINGER_GESTURES = ['reach', 'open', 'chest', 'raise', 'wave', 'beat'] as const
export const SINGER_GESTURE_CN: Record<string, string> = {
  reach: '单手前伸',
  open: '张开双臂',
  chest: '手放胸口',
  raise: '举手',
  wave: '挥手',
  beat: '随拍摆手'
}
export const SINGER_GROOVES = ['idle', 'sway', 'bounce'] as const
export const SINGER_SHOTS = ['full', 'medium', 'close'] as const
export const SINGER_SPEEDS = ['slow', 'normal', 'fast'] as const
export const SINGER_STAGES = ['concert', 'studio'] as const
