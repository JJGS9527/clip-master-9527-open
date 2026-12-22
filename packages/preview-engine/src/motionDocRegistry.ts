/**
 * MotionDoc 的装载层：把一份声明式文档放进（或撤出）对应的资产库。
 *
 * ## 为什么单独一个文件
 *
 * `motionDoc.ts` 只管 IR 本身 —— 校验、求值、绘制、以及「包成资产定义」这三件纯函数的事，
 * 它不认识注册表。`motion.ts` / `stickers.ts` 只管注册表，它们不认识 MotionDoc。
 * 两边都不 import 对方，装载这件事就落在这个第三方模块里，依赖方向是单向的：
 *
 *     motionDocRegistry → motionDoc
 *                      → motion / stickers
 *
 * 好处是将来内置侧要不要感知自定义资产，都不会牵连出 import 环。
 *
 * ## 为什么要有统一入口
 *
 * 「存成动效还是贴纸」这个分派只能有一处。如果保存按钮自己判一次、启动加载再判一次，
 * 两处早晚会不一致 —— 用户存成贴纸、重启后却出现在动效库里，而且很难查。
 */

import { motionDocToAsset, motionDocToSticker, parseMotionDoc, type MotionDoc } from './motionDoc'
import {
  customMotionAssets,
  registerCustomMotion,
  setCustomMotionAssets,
  unregisterCustomMotion
} from './motion'
import {
  customStickerAssets,
  registerCustomSticker,
  setCustomStickerAssets,
  unregisterCustomSticker
} from './stickers'

export type MotionDocLoadResult = {
  ok: boolean
  message: string
  /** 进的是哪个库 —— 调用方据此决定切到哪个面板、提示语怎么写 */
  kind: 'motion' | 'sticker'
}

/** 装载一份已校验的文档。id 与内置资产冲突时拒绝（由各自注册表判定）。 */
/**
 * 走这里装载的都是**用户自制**的文档（动效设计窗口保存的、AI 工具生成的、启动时从磁盘装回来的），
 * 所以都生成元件参数（每个带 id 的图层在属性面板里一节，见 motionDocElements.ts）。内置文档不走这里。
 */
const CUSTOM_WRAP = { elements: true } as const

/** 装载一份已校验的文档。id 与内置资产冲突时拒绝（由各自注册表判定）。 */
export function registerMotionDoc(doc: MotionDoc): MotionDocLoadResult {
  if (doc.kind === 'sticker') {
    const result = registerCustomSticker(motionDocToSticker(doc, CUSTOM_WRAP))
    return { ...result, kind: 'sticker' }
  }
  const result = registerCustomMotion(motionDocToAsset(doc, CUSTOM_WRAP))
  return { ...result, kind: 'motion' }
}

/**
 * 撤出一份文档。
 *
 * 两个库都试一遍而不是只看 `kind`：文档的 kind 可能在保存后被改过（原来是动效、
 * 改成贴纸再存），只按当前 kind 撤会把旧那条留在另一个库里变成幽灵资产。
 */
export function unregisterMotionDoc(id: string): boolean {
  const a = unregisterCustomMotion(id)
  const b = unregisterCustomSticker(id)
  return a || b
}

/**
 * 一次性装载全部自定义文档（启动时从磁盘读完调一次）。
 *
 * 逐条校验：坏掉的那一份被跳过并记进 `failed`，不影响其余的加载。
 * 这比「一份坏了整批不加载」友好得多 —— 用户手改过某个 JSON 出了错，
 * 不该连带让其它十几个自制资产全部消失。
 */
export function loadMotionDocs(inputs: unknown[]): {
  motions: number
  stickers: number
  failed: Array<{ index: number; id?: string; message: string; issues: string[] }>
} {
  const motions: ReturnType<typeof motionDocToAsset>[] = []
  const stickers: ReturnType<typeof motionDocToSticker>[] = []
  const failed: Array<{ index: number; id?: string; message: string; issues: string[] }> = []
  inputs.forEach((input, index) => {
    const parsed = parseMotionDoc(input)
    if (!parsed.ok) {
      const id =
        input && typeof input === 'object' && 'id' in input && typeof input.id === 'string' ? input.id : undefined
      failed.push({ index, id, message: parsed.message, issues: parsed.issues })
      return
    }
    if (parsed.doc.kind === 'sticker') stickers.push(motionDocToSticker(parsed.doc, CUSTOM_WRAP))
    else motions.push(motionDocToAsset(parsed.doc, CUSTOM_WRAP))
  })
  // 整批替换而不是逐条 register：启动加载的语义是「磁盘上有什么，内存里就是什么」，
  // 逐条 register 会把上一次会话里已删掉的资产留在表里
  setCustomMotionAssets(motions)
  setCustomStickerAssets(stickers)
  return { motions: motions.length, stickers: stickers.length, failed }
}

/** 当前自定义资产的条数（面板空状态提示、设置页统计用）。 */
export function customAssetCounts(): { motions: number; stickers: number } {
  return { motions: customMotionAssets().length, stickers: customStickerAssets().length }
}
