/**
 * 音效文件自带的「名称 / 描述」标签：音效窗口右键「编辑名称和描述」写进文件本身（不重新编码，见 main/sfxTags.ts）。
 * 外部资产「音效」和「无版权音效」两处都用这一套。
 */

/**
 * 改名称时要不要顺带把文件改名成「名称.扩展名」。
 * 用户 12-01 定了：只改文件里的名称，不改文件名。这里是唯一定义；改成 true 时目标文件名已存在就不改，并在结果里说明。
 */
export const SFX_RENAME_FILE_WITH_TITLE = false

/** 能写名称 / 描述的格式（ffmpeg -c copy 写得进标签、读得回来的） */
export const SFX_TAG_WRITABLE_EXTS = ['.ogg', '.oga', '.opus', '.flac', '.mp3', '.wav', '.m4a'] as const

/** 名称 / 描述最多多少字（超过的截掉） */
export const SFX_TAG_TITLE_MAX = 200
export const SFX_TAG_DESCRIPTION_MAX = 1000

export type SfxTagWriteRequest = {
  /** 音效文件的绝对路径：只认外部资产「音效」文件夹和无版权音效文件夹里的 */
  path: string
  title: string
  description: string
}

export type SfxTagWriteResult = {
  ok: boolean
  /** 给用户看的一句话：成功写了什么，或者为什么没写成 */
  message: string
  /** 写完后的文件路径（SFX_RENAME_FILE_WITH_TITLE 为 false 时总是原路径） */
  path: string
  title?: string
  description?: string
}
