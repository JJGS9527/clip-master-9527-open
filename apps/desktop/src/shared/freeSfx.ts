/**
 * 「无版权音效」：CC0 真实录音音效（音效窗口第三个页签，见 main/freeSfx.ts）。
 *
 * 目录 = `素材\无版权音效`，下面一层是 22 个用途分类文件夹（转场嗖声、点击按键…自然声音、铃铛钟声），
 * 每个音效的名称 / 描述写在文件自带的标签里（catalog.json 只当补充：分类用途、时长）。
 *
 * 便携版自动识别程序旁的完整音效包。旧版部分库仍可通过 catalog.json 的 subset 识别。
 */
import type { FreeLibraryWhere } from './freeLibrary'

/** 无版权音效在时间线 / 收藏 / AI 工具里的 id 前缀：`free:<rel>` */
export const FREE_SFX_PREFIX = 'free:'

/** 相对随包资源根（或 `库` 的上一级）的目录 */
export const FREE_SFX_DIR_PARTS = ['素材', '无版权音效'] as const

export type FreeSfxFile = {
  /** `free:` + rel */
  id: string
  /** 相对无版权音效根目录，用 `/` 分隔，例如 `转场嗖声/嗖-01.ogg` */
  rel: string
  /** 绝对路径 */
  path: string
  /** 文件名（含扩展名） */
  name: string
  /** 文件自带的名称标签 */
  title?: string
  /** 文件自带的描述标签 */
  description?: string
  /** 分类 = 所在的一级文件夹名 */
  category: string
  bytes: number
  mtimeMs: number
  /** 时长（秒，来自 catalog.json，没有就不填） */
  durationSec?: number
}

export type FreeSfxListing = FreeLibraryWhere & {
  /** 找到的无版权音效目录（找不到时是空串） */
  dir: string
  /** 分类文件夹（按名字排序），use = catalog.json 里写的用途 */
  categories: Array<{ name: string; use?: string; count: number }>
  files: FreeSfxFile[]
  /** 找不到目录 / 读不了时的说明 */
  error?: string
}
