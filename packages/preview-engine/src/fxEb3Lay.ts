/**
 * 「多层版式」海报类风格（6 花爆海报、7 绿野光带）的版式元件共用：主画面从常驻边框的窗口连续变形到别的版式、
 * 版式里的内容按入场动效出来、讲完再变回去。
 *
 * 眉头注释不 import 引擎（技能索引自检会把引擎换成桩），元件表照各风格文件写，改元件时一起改。
 */
import { paintSpeaker } from './hostFraming'
import { clamp, clamp01, lerp, type Box, type Ctx } from './fxWgKit'
import { easeBack, easeInOut } from './fxEb3'

export const TAU = Math.PI * 2

/** 版式里的一个框（像素）：r = 圆角半径，rot = 歪多少（弧度） */
export type LRect = { x: number; y: number; w: number; h: number; r: number; rot: number }

export const lerpL = (a: LRect, b: LRect, e: number): LRect => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e), r: lerp(a.r, b.r, e), rot: lerp(a.rot, b.rot, e) })

/** 版式进度：0 = 还是常驻边框的样子，1 = 完全变成这个版式；开头 inSec 变过来、结尾 outSec 变回去 */
export function morphOf(t: number, dur: number, inSec: number, outSec: number): number {
  const a = inSec > 0.01 ? easeInOut(t / inSec) : 1
  const b = outSec > 0.01 ? easeInOut((dur - t) / outSec) : 1
  return Math.min(a, b)
}

/** 内容出现的系数：版式变到一大半之后才出来，第 i 个错开一点 */
export const contentK = (e: number, i = 0, stagger = 0.08): number => clamp01((e - 0.55 - i * stagger) / 0.4)

/** 主画面按人脸取景铺进一个框（框小的时候推近到脸，脸在框里偏上） */
export function mainCover(ctx: Ctx, snap: HTMLCanvasElement, W: number, H: number, box: Box, face: Box, r: Box, faceY = 0.42): void {
  const small = Math.min(r.w / W, r.h / H) < 0.4
  paintSpeaker(ctx, snap, box, face, r, small ? .5 : faceY, small ? .65 : 0)
}

/** 绕框中心转好，执行 fn（fn 里用框自己的坐标画） */
export function inRect(ctx: Ctx, r: LRect, fn: () => void): void {
  ctx.save()
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2)
  ctx.rotate(r.rot)
  ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2))
  fn()
  ctx.restore()
}

export const S_ANIMS: Array<[string, string]> = [
  ['pop', '弹出来（默认）'],
  ['slide', '从旁边滑进来'],
  ['drop', '从上面掉下来落地一弹'],
  ['spin', '转着放大出来']
]

/**
 * 入场动效：对 (cx, cy) 为中心的一块内容做变换后执行 fn；k = 0..1（0 = 还没出来），side = 从哪边滑（-1 左 / 1 右）。
 * 返回 false 表示还没出来（不用画）。
 */
export function enter(ctx: Ctx, anim: string, k: number, cx: number, cy: number, S: number, side: number, fn: () => void): boolean {
  if (k <= 0.001) return false
  ctx.save()
  ctx.globalAlpha *= clamp01(k * 2)
  ctx.translate(cx, cy)
  if (anim === 'slide') ctx.translate((1 - easeInOut(k)) * side * S * 0.5, 0)
  else if (anim === 'drop') {
    const b = easeBack(k, 2.2)
    ctx.translate(0, (1 - clamp(b, 0, 1.2)) * -S * 0.35)
  } else if (anim === 'spin') {
    const s = clamp(easeBack(k, 1.4), 0.05, 1.15)
    ctx.rotate((1 - clamp01(k)) * side * 1.2)
    ctx.scale(s, s)
  } else {
    const s = clamp(easeBack(k, 1.8), 0.05, 1.2)
    ctx.scale(s, s)
  }
  ctx.translate(-cx, -cy)
  fn()
  ctx.restore()
  return true
}

/** 讲到第几个的秒数（times 逗号分隔 → 平均分） */
export function cuesOfTimes(raw: string, n: number, dur: number, first = 0): number[] {
  const own = raw.split(',').map((s) => (s.trim() ? parseFloat(s.trim()) : NaN))
  const out: number[] = []
  for (let i = 0; i < n; i += 1) {
    const fb = first + ((dur - first) * i) / Math.max(1, n)
    const at = Number.isFinite(own[i]) ? own[i] : fb
    out.push(Math.max(i ? out[i - 1] : 0, clamp(at, 0, dur)))
  }
  return out
}

export const curAt = (cues: number[], t: number): number => cues.reduce((c, at, i) => (t >= at ? i : c), -1)

/** 打字：t 秒后打出了几个字 */
export const typed = (text: string, t: number, cps = 14): string => Array.from(text).slice(0, Math.max(0, Math.floor(t * cps))).join('')

/** 一个点到人脸外沿（标注默认指向脸旁边：人脸框右侧 / 左侧中间） */
export function nearFace(face: Box, W: number, side: number): [number, number] {
  const x = side > 0 ? face.x + face.w * 1.05 : face.x - face.w * 0.05
  return [clamp(x, W * 0.08, W * 0.92), face.y + face.h * 0.55]
}

const NO_HEAD = new Set(Array.from('，。！？、；：,.!?;:…）》」』”’)'))

/**
 * 气泡里的一段话折成几行（按当前字体量）：先算要几行，再把每行宽度均分（不出现最后一行只剩一个字），
 * 标点不放到行首（挪回上一行末尾）。
 */
export function wrapLines(ctx: Ctx, text: string, maxW: number, maxLines = 4): string[] {
  const chars = Array.from(text)
  if (!chars.length) return []
  const total = ctx.measureText(text).width
  const n = clamp(Math.ceil(total / Math.max(1, maxW)), 1, maxLines)
  const target = Math.min(maxW, total / n + ctx.measureText('字').width * 0.6)
  const lines: string[] = []
  let line = ''
  for (const ch of chars) {
    if (line && lines.length < n - 1 && ctx.measureText(line + ch).width > target && !NO_HEAD.has(ch)) {
      lines.push(line)
      line = ch
    } else line += ch
  }
  if (line) lines.push(line)
  return lines
}

/**
 * 版式里内容的出场系数（按时间，不按变形进度）：窗口变到一半多时第 i 个开始出来，每个用 0.5 秒（入场动画看得清），
 * 结尾在窗口变回去之前 0.3 秒收掉。
 */
export function contentOf(t: number, dur: number, inSec: number, outSec: number): (i?: number, stagger?: number) => number {
  return (i = 0, stagger = 0.12) => {
    const a = clamp01((t - inSec * 0.55 - i * stagger) / 0.5)
    const b = outSec > 0.01 ? clamp01((dur - t - outSec * 0.5) / 0.3) : 1
    return Math.min(a, b)
  }
}
