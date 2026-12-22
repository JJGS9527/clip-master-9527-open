/**
 * 像素风格11–15 各自的画法入口。11 用共用的卡片引擎（pixelScene.ts），它的外框 / 页眉 / 场景 / 演示格画法可以在参数里换；
 * 12–15 各是一套独立的设计：12 像素窗口台（电脑桌面）、13 像素冒险榜（RPG 游戏画面）、14 像素资料夹（档案夹）、15 像素黑板课（教室黑板）。
 * 12–15 每套有自己的版式表（c01–c20 主画面大、m01–m20 主画面小）、词排法表（w01–w21）、MG 演示表（g01–g25）、动画表（a01–a20）。
 */
import type { Ctx } from './pixelKit'
import { paintPixelFrame, type PxFrameIn } from './pixelScene'
import { DESK_ANIMS, DESK_DEMOS, DESK_LAYOUTS, DESK_WORDS, paintDesktopFrame } from './pxDesktop'
import { RPG_ANIMS, RPG_DEMOS, RPG_LAYOUTS, RPG_WORDS, paintRpgFrame } from './pxRpg'
import { BINDER_ANIMS, BINDER_DEMOS, BINDER_LAYOUTS, BINDER_WORDS, paintBinderFrame } from './pxBinder'
import { CHALK_ANIMS, CHALK_DEMOS, CHALK_LAYOUTS, CHALK_WORDS, paintChalkFrame } from './pxChalk'
import type { LayoutRow, StyleAnim } from './pxStyleKit'

export type PxStyleKit = {
  layouts: LayoutRow[]
  words: Array<[string, string]>
  demos: Array<[string, string]>
  anims: StyleAnim[]
  paint: (g: Ctx, f: PxFrameIn) => void
}
export const PX_STYLE_KITS: Record<number, PxStyleKit> = {
  12: { layouts: DESK_LAYOUTS, words: DESK_WORDS, demos: DESK_DEMOS, anims: DESK_ANIMS, paint: paintDesktopFrame },
  13: { layouts: RPG_LAYOUTS, words: RPG_WORDS, demos: RPG_DEMOS, anims: RPG_ANIMS, paint: paintRpgFrame },
  14: { layouts: BINDER_LAYOUTS, words: BINDER_WORDS, demos: BINDER_DEMOS, anims: BINDER_ANIMS, paint: paintBinderFrame },
  15: { layouts: CHALK_LAYOUTS, words: CHALK_WORDS, demos: CHALK_DEMOS, anims: CHALK_ANIMS, paint: paintChalkFrame }
}
export function paintPxStyle(style: number, g: Ctx, f: PxFrameIn): void {
  const kit = PX_STYLE_KITS[style]
  if (kit) kit.paint(g, f)
  else paintPixelFrame(g, f)
}
