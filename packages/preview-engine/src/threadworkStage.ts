import { type Rect, lerpRect } from './deckKit'
import { roundPath } from './deckRoundings'
import { type Box } from './fxWgKit'
import { rgba } from './motionLib/kit'
import { editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'

export type ThreadworkLayout = {
  card: Rect; host: Rect; material: Rect; keyword: Rect; keypoint: Rect; decor: Rect; subtitle: Rect
}

type Pattern = readonly [name: string, hostShare: number, head: number, keywordShare: number, margin: number, step: number, side: number]
const patterns: readonly Pattern[] = [
  ['铺上工作台', .62, .104, .29, .000, .027, .16],
  ['两手交接', .49, .108, .38, .008, .066, .63],
  ['半幅样布', .46, .151, .22, .016, .019, .31],
  ['手边工具', .71, .090, .27, .006, .081, .78],
  ['纹路近看', .37, .128, .35, .011, .055, .23],
  ['压住布边', .57, .083, .41, .018, .024, .56],
  ['沿边走针', .64, .143, .23, .021, .059, .40],
  ['经纬对读', .45, .099, .30, .025, .036, .71],
  ['对半验样', .53, .121, .32, .008, .012, .49],
  ['侧光看纹', .39, .117, .23, .024, .025, .11],
  ['翻看背面', .68, .132, .35, .013, .046, .59],
  ['夹住两端', .58, .150, .27, .001, .018, .34],
  ['沿刻度落针', .50, .084, .24, .017, .047, .86],
  ['收紧线头', .41, .139, .31, .004, .079, .42],
  ['手势慢放', .72, .112, .37, .025, .032, .18],
  ['留一道布缝', .56, .096, .23, .010, .094, .33],
  ['正反两张', .44, .122, .42, .008, .042, .82],
  ['移到另半幅', .65, .119, .29, .021, .071, .76],
  ['边角检视', .51, .137, .39, .014, .021, .12],
  ['留住结尾', .66, .153, .31, .005, .013, .65]
]

export const threadworkNames = (): readonly string[] => patterns.map(([name]) => name)

/** All scenes keep the same region order on the same aspect so that any two can be interpolated without crossing. */
export function threadworkLayout(index: number, aspect: number): ThreadworkLayout {
  const [, share, head, keyShare, sideMargin, step, off] = patterns[Math.max(0, Math.min(19, Math.trunc(index) || 0))]
  const portrait = isShortVideoPortrait(aspect)
  const vertical = aspect < 1
  const gap = portrait ? .016 : .019
  const card: Rect = portrait ? [.035, .047, .965, .98] : [.031, .044, .969, .98]
  const left = card[0] + (portrait ? .050 : .021) + sideMargin
  const right = card[2] - (portrait ? .050 : .021) - sideMargin
  const top = card[1] + .022
  const [subTop, subBottom] = editorCaptionRange(aspect)
  const subtitle: Rect = [portrait ? .078 : .052, subTop, portrait ? .922 : .948, subBottom]
  const headBottom = top + head * (portrait ? .90 : .94)
  const where = right - left - gap * 2
  const first = left + where * keyShare
  const last = right - where * (.13 + off * .074)
  const keyword: Rect = [left, top + head * off * .15, first, headBottom]
  const keypoint: Rect = [first + gap, top, last - gap, headBottom - head * (1 - off) * .18]
  const decor: Rect = [last, top + head * .10, right, headBottom]
  const bodyTop = headBottom + gap
  const bodyBottom = subTop - gap
  let host: Rect
  let material: Rect
  if (portrait) {
    host = [left + step * off * .45, bodyTop + step * (1 - off) * .46, right - step * (1 - share) * .66, bodyBottom]
    material = [left + step * (1 - off) * .94, subBottom + gap + .038 * (1 - share), right - step * off * .90, card[3] - .030 - .032 * share]
  } else if (vertical) {
    const split = bodyTop + (bodyBottom - bodyTop - gap) * (.33 + (share - .37) * .83)
    host = [left + step * off, bodyTop, right - step * .55, split]
    material = [left + step * .52, split + gap, right - step * (1 - off), bodyBottom]
  } else {
    const split = left + (right - left - gap) * share
    host = [left, bodyTop + step * off, split, bodyBottom - step * (1 - off) * .30]
    material = [split + gap, bodyTop + step * (1 - off), right, bodyBottom - step * off * .48]
  }
  return { card, host, material, keyword, keypoint, decor, subtitle }
}

export function threadworkInterpolate(previous: ThreadworkLayout, current: ThreadworkLayout, progress: number): ThreadworkLayout {
  return {
    card: lerpRect(previous.card, current.card, progress),
    host: lerpRect(previous.host, current.host, progress),
    material: lerpRect(previous.material, current.material, progress),
    keyword: lerpRect(previous.keyword, current.keyword, progress),
    keypoint: lerpRect(previous.keypoint, current.keypoint, progress),
    decor: lerpRect(previous.decor, current.decor, progress),
    subtitle: current.subtitle
  }
}

type Ctx = CanvasRenderingContext2D

export function threadworkCloth(g: Ctx, b: Box, ink: string, density: number, relief: number): void {
  const step = Math.max(2, Math.min(b.w, b.h) * .014 / density)
  g.lineWidth = Math.max(.22, step * .12)
  for (let pass = 0; pass < 2; pass++) {
    g.strokeStyle = rgba(pass ? '#FFFFFF' : ink, relief * (pass ? .56 : .23))
    g.beginPath()
    const offset = pass * step * .19
    for (let x = b.x + step * .5 + offset; x < b.x + b.w; x += step) {
      g.moveTo(x, b.y)
      g.lineTo(x, b.y + b.h)
    }
    for (let y = b.y + step * .5 + offset; y < b.y + b.h; y += step) {
      g.moveTo(b.x, y)
      g.lineTo(b.x + b.w, y)
    }
    g.stroke()
  }
}

export function threadworkStitches(g: Ctx, b: Box, accent: string, progress: number, strength: number, count: number, weight=1): void {
  if (strength <= 0) return
  g.save()
  roundPath(g, b, 3)
  g.clip()
  g.lineWidth = Math.max(.65, Math.min(b.w, b.h) * .024 * weight)
  g.lineCap = 'round'
  g.strokeStyle = rgba(accent, strength * Math.min(.96,.60*weight))
  const y = b.y + b.h * .87
  const pitch = b.w * .81 / count
  const rise = Math.min(b.h * .10, pitch * .40)
  g.beginPath()
  for (let i = 0; i < count; i++) {
    const x = b.x + b.w * .095 + pitch * i
    const run = Math.min(1, Math.max(0, progress * count - i))
    if (run > 0) {
      g.moveTo(x, y)
      g.quadraticCurveTo(x + pitch * .33 * run, y - rise * run, x + pitch * .68 * run, y)
    }
  }
  g.stroke()
  g.restore()
}

