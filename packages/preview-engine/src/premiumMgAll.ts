/**
 * 叙事排版 所有风格的 MG 演示，按 kind 的前缀分到各自的文件：
 * c 风格1（集装箱）、q 风格2（不可知的问题）、a 风格3（阿基米德）、w 风格4（颜色和波）、r 风格5（定宽曲线 / 井盖）、
 * s 风格6（共生）、d 风格7（我思故我在）、b 风格8（服装品牌：只在全屏段）；e / t / h / g 风格9–12、n / f / m / u / z 风格13–17（lockStyle9–17.ts，也只在全屏段）。trackScene.ts 只认这一个入口。
 */
import type { Box, Ctx, DemoData, Geo, Pen } from './pushKit'
import { drawPremiumDemo, isPremiumDemo, PREMIUM_DEMO_DEFAULTS, type PremiumDemoKind } from './premiumMg'
import { drawPremiumDemo2, isPremium2Demo, PREMIUM2_DEMO_DEFAULTS, type Premium2DemoKind } from './premiumMg2'
import { drawMg3, isMg3, MG3_DEFAULTS, type Mg3Kind } from './premiumMg3'
import { drawMg4, isMg4, MG4_DEFAULTS, type Mg4Kind } from './premiumMg4'
import { drawMg5, isMg5, MG5_DEFAULTS, type Mg5Kind } from './premiumMg5'
import { drawMg6, isMg6, MG6_DEFAULTS, type Mg6Kind } from './premiumMg6'
import { drawMg7, isMg7, MG7_DEFAULTS, type Mg7Kind } from './premiumMg7'
import { drawMg8, isMg8, MG8_DEFAULTS, type Mg8Kind } from './premiumMg8'
import { drawMg9, isMg9, MG9_DEFAULTS, type Mg9Kind } from './lockStyle9'
import { drawMg10, isMg10, MG10_DEFAULTS, type Mg10Kind } from './lockStyle10'
import { drawMg11, isMg11, MG11_DEFAULTS, type Mg11Kind } from './lockStyle11'
import { drawMg12, isMg12, MG12_DEFAULTS, type Mg12Kind } from './lockStyle12'
import { drawMg13, isMg13, MG13_DEFAULTS, type Mg13Kind } from './lockStyle13'
import { drawMg14, isMg14, MG14_DEFAULTS, type Mg14Kind } from './lockStyle14'
import { drawMg15, isMg15, MG15_DEFAULTS, type Mg15Kind } from './lockStyle15'
import { drawMg16, isMg16, MG16_DEFAULTS, type Mg16Kind } from './lockStyle16'
import { drawMg17, isMg17, MG17_DEFAULTS, type Mg17Kind } from './lockStyle17'

export type AnyPremiumKind = PremiumDemoKind | Premium2DemoKind | Mg3Kind | Mg4Kind | Mg5Kind | Mg6Kind | Mg7Kind | Mg8Kind | Mg9Kind | Mg10Kind | Mg11Kind | Mg12Kind | Mg13Kind | Mg14Kind | Mg15Kind | Mg16Kind | Mg17Kind
export const ALL_PREMIUM_DEFAULTS: Record<string, DemoData> = { ...PREMIUM_DEMO_DEFAULTS, ...PREMIUM2_DEMO_DEFAULTS, ...MG3_DEFAULTS, ...MG4_DEFAULTS, ...MG5_DEFAULTS, ...MG6_DEFAULTS, ...MG7_DEFAULTS, ...MG8_DEFAULTS, ...MG9_DEFAULTS, ...MG10_DEFAULTS, ...MG11_DEFAULTS, ...MG12_DEFAULTS, ...MG13_DEFAULTS, ...MG14_DEFAULTS, ...MG15_DEFAULTS, ...MG16_DEFAULTS, ...MG17_DEFAULTS }
/** 画了就返回 true（不是叙事排版 的演示返回 false，调用方改用通用的 drawDemo） */
export function drawAnyPremium(c: Ctx, kind: string, b: Box, d: DemoData, p: number, t: number, pen: Pen, g: Geo): boolean {
  if (isPremiumDemo(kind)) drawPremiumDemo(c, kind, b, d, p, t, pen, g)
  else if (isPremium2Demo(kind)) drawPremiumDemo2(c, kind, b, d, p, t, pen, g)
  else if (isMg3(kind)) drawMg3(c, kind, b, d, p, t, pen, g)
  else if (isMg4(kind)) drawMg4(c, kind, b, d, p, t, pen, g)
  else if (isMg5(kind)) drawMg5(c, kind, b, d, p, t, pen, g)
  else if (isMg6(kind)) drawMg6(c, kind, b, d, p, t, pen, g)
  else if (isMg7(kind)) drawMg7(c, kind, b, d, p, t, pen, g)
  else if (isMg8(kind)) drawMg8(c, kind, b, d, p, t, pen, g)
  else if (isMg9(kind)) drawMg9(c, kind, b, d, p, t, pen, g)
  else if (isMg10(kind)) drawMg10(c, kind, b, d, p, t, pen, g)
  else if (isMg11(kind)) drawMg11(c, kind, b, d, p, t, pen, g)
  else if (isMg12(kind)) drawMg12(c, kind, b, d, p, t, pen, g)
  else if (isMg13(kind)) drawMg13(c, kind, b, d, p, t, pen, g)
  else if (isMg14(kind)) drawMg14(c, kind, b, d, p, t, pen, g)
  else if (isMg15(kind)) drawMg15(c, kind, b, d, p, t, pen, g)
  else if (isMg16(kind)) drawMg16(c, kind, b, d, p, t, pen, g)
  else if (isMg17(kind)) drawMg17(c, kind, b, d, p, t, pen, g)
  else return false
  return true
}
