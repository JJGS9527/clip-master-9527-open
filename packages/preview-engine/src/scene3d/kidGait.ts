/** 每完整左右两步的前进距离（模型原尺寸，毫米）与循环秒数。供骨骼、手排动作和自动分镜共用。 */
export const KID_GAIT = {
  walk: { stride: 720, duration: 1, contact: 0.5 },
  run: { stride: 1140, duration: 0.6, contact: 0.34 }
} as const
