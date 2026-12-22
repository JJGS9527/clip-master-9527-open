/**
 * 渲染层里跑一份 Vox2 引擎（resources/mg/kit/reel.js —— 和 MG 渲染进程里画成片的是同一份代码）。
 *
 * make_reel_scene 落地前要用它：排镜头（focusPlan）、按真宽量字（fitTextItem / labelW）、模拟每一拍镜头落点做排版检查（layoutReport）。
 * 用同一份代码、同一台机器的同一套系统字体量，查出来的「切字 / 压脸 / 字叠字」就是成片里会出现的问题，不是另一套估算。
 *
 * 引擎是一个给页面用的 IIFE（往 window 上挂 MGReel）：这里给它一个空的 window 让它挂上去，不碰真正的 window；
 * mount 要的 MG / Image / DOMMatrix 都不给（这里只用纯函数那几个）。没有 DOM（离线自检）时不设量字画布，引擎退回估算。
 */
import reelSource from '../../../../resources/mg/kit/reel.js?raw'

type Raw = Record<string, unknown>
type Box = { x: number; y: number; w: number; h: number }

/** 引擎里这里用得到的几个函数（reel.js 的 window.MGReel 导出） */
export type ReelEngine = {
  plan: (spec: Raw) => { shots: Raw[]; notes: string[]; total: number; W: number; H: number } & Raw
  layoutReport: (sheet: Raw) => Array<{
    what: 'cut' | 'face' | 'overlap' | 'subject' | 'caption'
    block: boolean
    shot: number
    group?: number
    item?: number
    kind?: string
    text?: string
    at?: number
    amount?: number
    side?: string
    with?: string
  }>
  fitTextItem: (it: Raw, W: number, H: number, maxW: number, opts?: Raw) => { text: string; size: number; lines: number; width: number; fits: boolean; wrapped: boolean; shrunk: boolean }
  itemBox: (it: Raw, W: number, H: number) => Box
  stickerSize: (it: Raw, W: number, H: number, img: null) => { w: number; h: number }
  setMeasure: (ctx: unknown) => void
  BGS: Record<string, { name: string; program?: boolean; tiled?: boolean; cover?: boolean; tex?: string }>
  PROGRAM_BGS: Set<string>
  TEXTURES: Record<string, { file: string; tone: number }>
  BOARD: { bgZ: number; overZ: number; nearZ: number; zs: number[] }
} & Raw

let cached: ReelEngine | null = null

export function reelEngine(): ReelEngine {
  if (cached) return cached
  const sandbox: Raw = {}
  const doc = typeof document !== 'undefined' ? document : undefined
  // eslint-disable-next-line no-new-func
  new Function('window', 'document', 'Image', 'MG', 'setTimeout', 'DOMMatrix', reelSource)(sandbox, doc, undefined, undefined, setTimeout, undefined)
  const engine = sandbox.MGReel as ReelEngine | undefined
  if (!engine || typeof engine.plan !== 'function') throw new Error('图文片引擎（reel.js）没加载起来')
  if (doc) {
    try {
      const cv = doc.createElement('canvas')
      engine.setMeasure(cv.getContext('2d'))
    } catch {
      engine.setMeasure(null)
    }
  }
  cached = engine
  return engine
}
