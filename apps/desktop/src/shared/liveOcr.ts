/** 直播评论识别（截直播伴侣的评论区 → Windows 自带文字识别）：主进程和渲染进程之间传的东西 */

/** paddle = PP-OCRv4（随包模型，准，默认）；windows = Windows 自带识别（不用模型）*/
export type LiveOcrEngine = 'paddle' | 'windows'

export type LiveOcrStatus = {
  ok: boolean
  engine?: LiveOcrEngine
  /** 随包的 PP-OCR 模型在不在 */
  paddle?: boolean
  /** 识别进程起来了 */
  started: boolean
  /** 用的识别语言（zh-Hans-CN 等） */
  lang?: string
  /** 系统里装了的识别语言 */
  langs?: string
  message: string
}

/** 一行字和它在截图里的位置（像素） */
export type LiveOcrLine = { text: string; x: number; y: number; w: number; h: number }

export type LiveOcrResult = {
  ok: boolean
  message?: string
  /** 识别耗时（毫秒，不含截图） */
  ms?: number
  engine?: LiveOcrEngine
  w?: number
  h?: number
  lines?: LiveOcrLine[]
}

export type LiveOcrSource = { id: string; name: string; thumb: string }
