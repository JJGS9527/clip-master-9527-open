/**
 * aitutorial 讲解动画总表（宣传展示 风格46「AI 教程」）。类型和字段见各分包文件头：
 *   aitutorial-demos-a.js  title / chapter / concept / quote / stat / bullets / checklist / tip / faq / keys / outro / compare
 *   aitutorial-demos-b.js  diagram / flow / timeline / files / params / logos / material
 *   aitutorial-demos-c.js  code / terminal / browser / web / media
 *   aitutorial-demos-d.js  codex / prompt
 *   aitutorial-demos-e.js  camera / sphere / curve
 * 改了类型 / 字段要和 shared/aiTutorial.ts 的 AI_TUTORIAL_DEMOS、editor6Skill.ts 的 ref style46 一起改。
 */
import { CSS_A, DEMOS_A } from './aitutorial-demos-a.js'
import { CSS_B, DEMOS_B } from './aitutorial-demos-b.js'
import { CSS_C, DEMOS_C } from './aitutorial-demos-c.js'
import { CSS_D, DEMOS_D } from './aitutorial-demos-d.js'
import { CSS_E, DEMOS_E } from './aitutorial-demos-e.js'
import { ICONS_USED, preloadIcons as preload } from './aitutorial-util.js'

export const DEMOS = { ...DEMOS_A, ...DEMOS_B, ...DEMOS_C, ...DEMOS_D, ...DEMOS_E }
export const CSS = CSS_A + CSS_B + CSS_C + CSS_D + CSS_E
export function preloadIcons(names) {
  return preload([...ICONS_USED, 'brand-javascript', ...names])
}
