/**
 * 内置原创角色（手绘动画窗口里「导入…」/ AI 的 import_parts from:"builtin:…"）。
 *
 * 每个角色 = 一组部件（头、头发、眼睛、嘴型、身体、手臂、手势…，每个部件若干变体）+ 默认站姿。
 * 部件是用窗口里 AI 的那套画布工具一笔一笔画出来、填色桶上色、save_part 存成部件后导出的数据
 * （animCharacterData.ts），和用户画的是同一种数据。要改角色：在窗口里导入 → 拆开改 → 存成部件 / 存成角色，
 * 存过的动画里的部件和角色可以再导入别的动画。
 */
import type { AnimCharacter, AnimPart } from './animDoc'
import { ANIM_CHARACTER_DATA } from './animCharacterData'

export type AnimCharacterPack = { id: string; name: string; note: string; parts: AnimPart[]; character: AnimCharacter }

export const ANIM_BUILTIN_CHARACTERS: readonly AnimCharacterPack[] = ANIM_CHARACTER_DATA
