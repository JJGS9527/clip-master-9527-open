/**
 * 角色主播（make_character_talk）：用软件里的水果角色 / 方块人当口播主播，按配音逐帧渲染成视频。
 *
 * 渲染在编辑器渲染进程里逐帧画（水果走 3D合成的渲染器，方块人走内置角色模型），
 * 像素经帧管道（和合成导出同一套：preload 直接写系统命名管道，不走 IPC）交给主进程的 ffmpeg 编码，配音混进去。
 * 见 main/characterHostService.ts、renderer/src/lib/characterHostTools.ts。
 */

export const STORYBOOK_HOSTS = ['storybook-guide', 'storybook-girl'] as const
export type StorybookHostId = (typeof STORYBOOK_HOSTS)[number]
export function isStorybookHost(id: CharacterHostId): id is StorybookHostId {
  return (STORYBOOK_HOSTS as readonly string[]).includes(id)
}

/** 可以出镜的角色：水果、方块人及全身绘本主播 */
export const CHARACTER_HOSTS = ['orange', 'apple', 'strawberry', 'tomato', 'banana', 'dragonfruit', 'block-female', 'block-male', ...STORYBOOK_HOSTS] as const
export type CharacterHostId = (typeof CHARACTER_HOSTS)[number]

export const CHARACTER_HOST_LABELS: Record<CharacterHostId, string> = {
  'storybook-guide': '草帽绘本主播',
  'storybook-girl': '贝雷帽绘本主播',
  orange: '橘子',
  apple: '苹果',
  strawberry: '草莓',
  tomato: '西红柿',
  banana: '香蕉',
  dragonfruit: '火龙果',
  'block-female': '方块人（女生）',
  'block-male': '方块人（男生）'
}

/** 景别：特写（脸占满）/ 半身（默认，像真人口播）/ 全身 */
export const CHARACTER_HOST_SHOTS = ['close', 'upper', 'full'] as const
export type CharacterHostShot = (typeof CHARACTER_HOST_SHOTS)[number]

/** 整体情绪基调 */
export const CHARACTER_HOST_MOODS = ['cheerful', 'calm', 'serious', 'excited'] as const
export type CharacterHostMood = (typeof CHARACTER_HOST_MOODS)[number]

/** 开一个编码任务：rgba 原始帧从管道进来，配音（可选）混进去 */
export type HostEncodeStart = {
  width: number
  height: number
  fps: number
  /** true = VP9 + yuva420p 的透明 WebM；false = H.264 MP4 */
  alpha: boolean
  /** 配音文件（混进成片）；不给就是无声 */
  audioPath?: string
  /** 成片文件名（不带扩展名） */
  name: string
}

export type HostEncodeInfo =
  | { ok: true; jobId: string; frameBytes: number; /** 帧管道路径；没有就用 characterHostFrame 走 IPC 传帧 */ framePipe?: string }
  | { ok: false; message: string }

export type HostEncodeResult = { ok: boolean; message: string; path?: string; cancelled?: boolean; frames?: number; ms?: number }

/** 从现成的透明版里截一段（抠像要的是某一段时，见 renderer/src/lib/presetMatte.ts） */
export type HostMatteCut = { path: string; startSec: number; durationSec: number; hasAudio: boolean; name: string }
