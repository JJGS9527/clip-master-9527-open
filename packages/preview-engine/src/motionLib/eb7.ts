/**
 * 动效窗口「三维动效 · 口播 MG」（eb7m-<id>）：三维动效 风格4 用到的 MG 零件，画法在 ../fxEb7Mg.ts（视频效果窗口 fx-eb7m-<id> 是同一份画法）。
 * 每个都自带音效（片段放上去自动合成挂上）；位置用自己的 zone 参数（整个画面 / 左边 / 右边），外层的 x / y / scale 照常能再挪。
 */
import type { MotionAssetDef } from '../motion'
import { EB7M_DESIGNS, drawEb7Mg } from '../fxEb7Mg'
import { motion } from './kit'

export const EB7_MOTIONS: MotionAssetDef[] = EB7M_DESIGNS.map((d) => ({
  ...motion({
    id: `eb7m-${d.id}`,
    name: `三维动效·口播 MG·${d.cn}`,
    cat: 'eb7',
    sec: d.sec,
    note: d.note,
    params: d.params,
    build: Math.min(2.2, d.still),
    exit: 0.4,
    // 淡出在 drawEb7Mg 里（背景不淡出）
    exitMode: 'self',
    draw: (m) => drawEb7Mg({ c: m.c, w: m.w, h: m.h, t: m.t, D: m.D, v: m.v }, d.id)
  }),
  sounds: d.sounds
}))
