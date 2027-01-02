/** Fixed local presets only. The renderer cannot pass a Blender file, script or output path. */
export const pigMotions = {
  SHOW: '山巅亮相', TALK: '说话与手势', TURN: '转向左侧', SPIN: '原地转一圈', SIDE: '侧身站立', WALK: '侧身走路',
  RUN: '侧身跑步', UPHILL: '正面走坡路', WAVE: '挥手打招呼', JUMP: '蓄力起跳', IDLE: '呼吸与眨眼', STILL: '站姿练习'
}
export const pigScenes = { MOUNTAIN: '山景横屏', PAPER: '白底方形', ALPHA: '透明方形', VERTICAL: '山景竖屏' }
export type PigRequest = {
  action: 'open' | 'render' | 'addon' | 'plan'
  story?: unknown
  storyId?: string
  motion: keyof typeof pigMotions
  background: keyof typeof pigScenes
  speed: number
  voicePath?: string
  strength?: number
}
export type PigResult = { message: string; project?: string; video?: string
  coverage?: import('./presenter').PresenterCoverage
  storyFile?: string; storyId?: string; checks?: string[]; frames?: number; shots?: number
  report?: string; listen?: number[]; medianHz?: number | null
}

export function checkPigRequest(r: PigRequest): void {
  if (!r || !['open','render','addon','plan'].includes(r.action) ||
      (r.storyId !== undefined && (typeof r.storyId !== 'string' || !/^[a-zA-Z0-9_-]{6}$/.test(r.storyId) || r.story !== undefined)) ||
      (r.story !== undefined && (!r.story || typeof r.story !== 'object' || Array.isArray(r.story))) ||
      (r.voicePath !== undefined && (typeof r.voicePath !== 'string' || !/\.(wav|mp3|flac|m4a|ogg)$/i.test(r.voicePath))) ||
      (r.strength !== undefined && (!Number.isFinite(r.strength) || r.strength < 0.15 || r.strength > 2)) ||
      typeof r.motion !== 'string' || !Object.hasOwn(pigMotions, r.motion) ||
      typeof r.background !== 'string' || !Object.hasOwn(pigScenes, r.background) ||
      !Number.isFinite(r.speed) || r.speed < 0.5 || r.speed > 2) {
    throw Error('请选择猪大山预设动作、背景和 0.5 到 2 倍的速度')
  }
}
