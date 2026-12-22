/**
 * 「无版权音乐」：CC0 背景音乐（音效窗口「无版权音效」右边的页签，见 main/freeMusic.ts）。
 *
 * 目录 = `素材\无版权音乐`，下面一层是用途分类文件夹（轻快积极、商务资讯、温暖抒情…），
 * 每首的中文名 / 描述写在文件自带的标签里；catalog.json 补充分类用途、时长、风格、作者和来源。
 * `_原始包`、`_工具` 这类 `_` 开头的文件夹不算分类，也不打进安装包。
 *
 * 安装包只带一部分曲子（packaging/stage-free-music.mjs 按清单挑，随包的 catalog.json 带 `subset`），
 * 完整曲库另有曲库包：解压后在「完整曲库…」里选文件夹，或者解压到默认位置，软件优先读完整曲库（见 shared/freeLibrary.ts）。
 */
import type { FreeLibraryWhere } from './freeLibrary'

/** 无版权音乐在时间线 / 收藏 / AI 工具里的 id 前缀：`freemusic:<rel>` */
export const FREE_MUSIC_PREFIX = 'freemusic:'

/** 相对随包资源根（或 `库` 的上一级）的目录 */
export const FREE_MUSIC_DIR_PARTS = ['素材', '无版权音乐'] as const

export type FreeMusicFile = {
  /** `freemusic:` + rel */
  id: string
  /** 相对无版权音乐根目录，用 `/` 分隔，例如 `轻快积极/Ukulele Song.ogg` */
  rel: string
  /** 绝对路径 */
  path: string
  /** 文件名（含扩展名） */
  name: string
  /** 文件自带的名称标签（中文名） */
  title?: string
  /** 文件自带的描述标签 */
  description?: string
  /** 分类 = 所在的一级文件夹名 */
  category: string
  bytes: number
  mtimeMs: number
  /** 时长（秒，来自 catalog.json） */
  durationSec?: number
  /** 配乐风格 id（shared/mgMusicStyles.ts 的 tech / pop / warm…，来自 catalog.json），AI 按风格挑曲用 */
  styles?: string[]
  /** 原曲名（英文） */
  originalTitle?: string
  /** 作者 */
  author?: string
}

export type FreeMusicListing = FreeLibraryWhere & {
  /** 找到的无版权音乐目录（找不到时是空串） */
  dir: string
  /** 分类文件夹（按 catalog.json 的顺序），use = catalog.json 里写的用途 */
  categories: Array<{ name: string; use?: string; count: number }>
  files: FreeMusicFile[]
  /** 找不到目录 / 读不了时的说明 */
  error?: string
}
