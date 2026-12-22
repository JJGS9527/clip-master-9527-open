/**
 * 动效 / 贴纸自带的声音：MotionDoc 顶层 `sounds` 里声明的音效点。
 *
 * 引擎这边只负责「声明长什么样」：音效怎么合成、怎么混成一段、挂到片段上，
 * 在桌面端渲染层（apps/desktop/src/renderer/src/lib/motionSound.ts，用自研音效引擎）；
 * 片段挂上的那段 wav 由预览引擎和导出按普通音频混进去（clip.sound）。
 *
 * 单独一个没有依赖的文件：motionDoc.ts、motion.ts、stickers.ts 都要引用这个类型，
 * 放进任何一边都会让另外两边多一条 import（motion ↔ motionDoc 之间刻意不互相 import）。
 */
export type MotionSoundCue = {
  /** 秒：从元件开头算；负数 = 距结尾（出场的声音写负数，用户拉长 / 缩短元件时跟着结尾走） */
  at: number
  /** 音效 id（内置音效目录 / 我的音效）；写中文名或关键词时找最接近的 */
  sfx: string
  /** 增益 dB（0 = 音效库标准响度，约 -16 LUFS；压在口播上的一般 -8 ~ -14） */
  gain?: number
  /** 声像 -1（左）..1（右） */
  pan?: number
  /** 移调（半音） */
  pitch?: number
  /**
   * at 对的是声音的哪一处。不写 = 自动：一下就响的从 at 开始，前面带铺垫的（气流、上升）最响处落在 at；
   * 'start' = 就从 at 开始响；'peak' = 最响处落在 at。
   */
  align?: 'start' | 'peak'
}

/** 一份文档最多声明这么多个音效点（元件只有几秒，再多就是写错了） */
export const MOTION_SOUND_MAX_CUES = 24
