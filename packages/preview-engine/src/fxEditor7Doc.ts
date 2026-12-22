import { E7_DOCUMENTARY_PARTS, e7DocEffectId, parseE7DocSeries, type E7DocKey } from '@kb/project-schema'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'

const ids = new Map(E7_DOCUMENTARY_PARTS.map(part => [e7DocEffectId(part.key), part]))
type E7DocPart = typeof E7_DOCUMENTARY_PARTS[number]
const light = new Set<E7DocKey>(['track', 'dossier', 'chart', 'type'])
const zooming = new Set<E7DocKey>(['proof', 'portal'])
const target = new Set<E7DocKey>(['dossier', 'scan', 'portal'])
const red = '#a53332'
const accentOf = (key: E7DocKey): string => key === 'scan' ? '#72d9ca' : key === 'chart' ? '#4657a0' : red
const inkOf = (key: E7DocKey): string => light.has(key) ? '#26221d' : '#fff3d9'
const baseOf = (key: E7DocKey): string => light.has(key) ? '#ede2ce' : '#211d19'
const fontOf = (key: E7DocKey): string => ['hook', 'proof', 'dossier'].includes(key) ? 'serif' : 'heavy'

export const E7_DOC_IDS = new Set(ids.keys())
export const E7_DOC_ASSETS: EffectAssetDef[] = [...ids].map(([id, part]) => {
  const { key } = part
  return {
    id, name: '档案拼贴 · ' + part.name, category: 'editor7doc', durationFrames: 108,
    params: [
      P.text('text', '文案（各行用 | 分隔）', part.copy),
      P.pick('font', '字体', fontOf(key), effectFontOptions()),
      P.num('textSize', '字号缩放', 1, .6, 1.45, .025),
      P.color('ink', '文字颜色', inkOf(key)),
      P.color('accent', '重点色', accentOf(key)),
      P.color('bg', '底色', baseOf(key)),
      P.num('enterSec', '入场 / 推进用时', key === 'portal' ? 2.6 : .8, .12, 5.5, .04, '秒', 'anim'),
      ...(part.alt ? [P.image('img', key === 'scan' ? '剖面或内部素材' : key === 'contact' ? '第二份档案' : '透明前景主体')] : []),
      ...(zooming.has(key) ? [P.num('zoom', '近景放大倍数', key === 'portal' ? 1.52 : 1.21, 1, 2.5, .02)] : []),
      ...(target.has(key) ? [
        P.num('anchorX', '标记 / 焦点横向位置', .53, .12, .88, .01), P.num('anchorY', '标记 / 焦点纵向位置', .54, .12, .88, .01)
      ] : []),
      ...(key === 'dossier' ? [
        P.num('tilt', '档案倾角', -6, -16, 16, 1, '°'),
        P.num('ring', '圈注大小', .147, .06, .29, .004),
        P.num('ringWidth', '圈线粗细', .005, .002, .02, .001)
      ] : []),
      ...(key === 'track' ? [
        P.pick('direction', '镜头横移方向', 'left', [['left', '左向'], ['right', '右向']]),
        P.num('travel', '素材平移距离', .25, .06, .46, .01)
      ] : []),
      ...(key === 'contact' ? [P.num('radius', '胶片窗圆角', .038, 0, .11, .002)] : []),
      ...(key === 'chart' ? [
        P.text('series', '点序与值（A:数值|B:数值）', 'A:18|B:29|C:42|D:56'),
        P.num('lineWidth', '曲线粗细', .005, .002, .019, .001)
      ] : []),
      ...(key === 'scan' ? [P.num('split', '地表上下分界', .48, .3, .64, .01)] : []),
      ...(key === 'portal' ? [P.num('wipeWidth', '前景遮挡宽度', .31, .12, .57, .01)] : [])
    ]
  }
})

const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
type XY = [number, number]
let cropCanvas: HTMLCanvasElement | undefined

/** The compositor snapshot includes transparent margins when source and canvas ratios differ. */
export function sourcePicture(snapshot: HTMLCanvasElement | null, area: Box): Pict | null {
  if (!snapshot) return null
  const x = Math.max(0, Math.ceil(area.x)), y = Math.max(0, Math.ceil(area.y))
  const width = Math.min(snapshot.width, Math.floor(area.x + area.w)) - x
  const height = Math.min(snapshot.height, Math.floor(area.y + area.h)) - y
  if (width <= 0 || height <= 0 || (width === snapshot.width && height === snapshot.height)) return pictOf(snapshot)
  const crop = cropCanvas ??= document.createElement('canvas')
  if (crop.width !== width) crop.width = width
  if (crop.height !== height) crop.height = height
  const c = crop.getContext('2d')!
  c.clearRect(0, 0, width, height)
  c.drawImage(snapshot, x, y, width, height, 0, 0, width, height)
  return pictOf(crop)
}

function draw(c: Ctx, w: number, h: number, part: E7DocPart, v: MotionValues, elapsed: number, duration: number,
  host: Pict | null, alt: Pict | null): void {
  const key = part.key
  const short = Math.min(w, h)
  const tall = h > w
  const n = (k: string, fallback: number) => numParam(v, k, fallback)
  const s = (k: string, fallback: string) => strParam(v, k, fallback)
  const color = s('accent', accentOf(key)), ink = s('ink', inkOf(key)), bg = s('bg', baseOf(key))
  const words = s('text', part.copy).split(/[|\n]/u).map(text => text.trim()).filter(Boolean).slice(0, 5)
  const [title, sub] = words
  const font = s('font', fontOf(key)), size = n('textSize', 1)
  const t = clamp(elapsed / Math.max(.12, Math.min(duration * .94, n('enterSec', key === 'portal' ? 2.6 : .8))))
  const ease = E.out3(t), fx = n('anchorX', .53), fy = n('anchorY', .54)
  const all = box(0, 0, w, h)

  const panel = (area: Box, fill: string, radius = 0): void => {
    c.beginPath()
    c.roundRect(area.x, area.y, area.w, area.h, Math.min(radius, area.w / 2, area.h / 2))
    c.fillStyle = fill
    c.fill()
  }
  const line = (points: XY[], stroke = color, thick = short * .003): void => {
    c.beginPath()
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
    c.strokeStyle = stroke
    c.lineWidth = thick
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke()
  }
  const fade = (alpha: number, render: () => void): void => {
    c.save()
    c.globalAlpha *= clamp(alpha)
    render()
    c.restore()
  }
  const text = (copy: string | undefined, x: number, y: number, fs: number, width: number, fill = ink,
    align: CanvasTextAlign = 'center'): void => {
    if (!copy) return
    c.font = effectFont(font, short * fs * size)
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillStyle = fill
    c.fillText(copy, x, y, width)
  }
  const picture = (p: Pict | null, a: Box, options: { zoom?: number; contain?: boolean; radius?: number; x?: number; y?: number } = {}): void => {
    if (!p) return
    c.save()
    c.beginPath()
    c.roundRect(a.x, a.y, a.w, a.h, options.radius ?? 0)
    c.clip()
    coverAt(c, p.img, p.iw, p.ih, a.x, a.y, a.w, a.h, options.x ?? .5, options.y ?? .5, options.zoom ?? 1, options.contain ?? false)
    c.restore()
  }
  const paper = (a: Box, fill = bg): void => {
    panel(a, fill)
    fade(.11, () => {
      for (let i = 1; i < 25; i++) {
        const y = a.y + a.h * i / 25
        line([[a.x, y], [a.x + a.w, y]], '#806449', short * .001)
      }
    })
  }
  const vignette = (): void => {
    const g = c.createRadialGradient(w * .5, h * .47, short * .21, w * .5, h * .5, Math.max(w, h) * .64)
    g.addColorStop(0, '#0000')
    g.addColorStop(1, '#070605dc')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  }
  const titleBar = (copy: string | undefined, secondary: string | undefined, at: number, width = w * .76): void => {
    if (!copy) return
    const x = (w - width) / 2
    const hh = short * (secondary ? .19 : .125)
    panel(box(x, at - hh / 2, width, hh), bg, short * .012)
    panel(box(x, at - hh / 2, short * .014, hh), color)
    text(copy, x + width * .5, at - (secondary ? short * .027 : 0), .089, width * .84)
    text(secondary, x + width * .5, at + short * .053, .04, width * .84, ink)
  }
  const slash = (x: number, y: number, length: number, progress: number): void => {
    line([[x, y], [x + length * progress, y - short * .009 * progress]], color, short * .007)
  }

  switch (key) {
    case 'hook': {
      panel(all, bg)
      picture(host, all, { zoom: 1 + .12 * ease })
      vignette()
      fade(.3 + ease * .7, () => {
        picture(alt, box(w * (tall ? .18 : .43) + short * (1 - ease) * .15,
          h * (tall ? .16 : .04), w * (tall ? .72 : .54), h * (tall ? .52 : .79)), { contain: true })
      })
      fade(t * 1.75, () => titleBar(title, sub, h * (tall ? .68 : .74) + short * .12 * (1 - ease), w * (tall ? .82 : .64)))
      return
    }
    case 'track': {
      const direction = s('direction', 'left') === 'left' ? -1 : 1
      const shift = direction * (t - .5) * w * n('travel', .25)
      const band = box(0, h * .3, w, h * .37)
      paper(all)
      c.save()
      c.beginPath()
      c.rect(band.x, band.y, band.w, band.h)
      c.clip()
      picture(host, band, { zoom: 1.38, x: clamp(.5 + shift / w * 2.2) })
      c.restore()
      panel(box(0, band.y + band.h - short * .05, w, short * .055), '#302c27')
      for (let i = -1; i < 12; i++) {
        const x = w * i * .115 - shift * .77
        line([[x, band.y + band.h - short * .023], [x + w * .051, band.y + band.h - short * .023]], color, short * .004)
      }
      const subject = box(w * .5 - short * .34 + shift, h * .29, short * .68, h * .39)
      picture(alt, subject, { contain: true })
      text(title, w * .5, h * .22, .09, w * .82)
      fade(t * 1.6, () => text(sub, w * .5, h * .76, .056, w * .82, color))
      return
    }
    case 'dossier': {
      paper(all)
      const ww = w * (tall ? .83 : .58), hh = h * (tall ? .55 : .68)
      c.save()
      c.translate(w / 2, h * .49 + (1 - ease) * short * .16)
      c.rotate(n('tilt', -6) * Math.PI / 180)
      fade(.23, () => panel(box(-ww / 2 + short * .03, -hh / 2 + short * .03, ww, hh), '#422c21'))
      paper(box(-ww / 2, -hh / 2, ww, hh), '#faf1dc')
      const a = box(-ww * .43, -hh * .39, ww * .86, hh * .63)
      panel(box(a.x - short * .008, a.y - short * .008, a.w + short * .016, a.h + short * .016), color)
      picture(host, a)
      text(title, -ww * .39, hh * .33, .07, ww * .8, ink, 'left')
      text(sub, -ww * .39, hh * .44, .035, ww * .8, ink, 'left')
      const p = clamp((t - .48) / .52)
      const r = Math.min(short * n('ring', .147), a.w * .28, a.h * .48)
      c.beginPath()
      c.ellipse(a.x + fx * a.w, a.y + fy * a.h, r, r * .74, -.22, -1.7, -1.7 + p * Math.PI * 2)
      c.lineWidth = short * n('ringWidth', .005)
      c.strokeStyle = color
      c.stroke()
      c.restore()
      return
    }
    case 'contact': {
      paper(all, bg)
      const ww = w * (tall ? .73 : .41), hh = h * (tall ? .48 : .63)
      if (tall) {
        const cx = w * .5 + w * (t < .56 ? -.075 * (1 - t) : .065 * (1 - ease))
        const top = h * .2
        fade(clamp((.64 - t) * 7), () => picture(host, box(cx - ww / 2, top, ww, hh), { radius: short * n('radius', .038) }))
        fade(clamp((t - .48) * 7), () => picture(alt, box(cx - ww / 2, top, ww, hh), { radius: short * n('radius', .038) }))
        text(t < .57 ? title : sub ?? title, w * .5, h * .76, .069, w * .8)
        slash(w * .37, h * .80, w * .26, ease)
      } else {
        const y = h * .15
        picture(host, box(w * .07, y, ww, hh), { radius: short * n('radius', .038) })
        fade(t * 2, () => picture(alt, box(w * .52 + short * .06 * (1 - ease), y, ww, hh), { radius: short * n('radius', .038) }))
        text(title, w * .275, h * .86, .061, ww * .9)
        text(sub, w * .725, h * .86, .061, ww * .9)
        slash(w * .60, h * .913, w * .25, ease)
      }
      return
    }
    case 'proof': {
      panel(all, bg)
      picture(host, all, { zoom: 1 + (n('zoom', 1.21) - 1) * ease })
      vignette()
      const dw = w * (tall ? .42 : .29)
      const at = h * .24 + short * .11 * (1 - ease)
      fade(t * 2.4, () => {
        panel(box((w - dw) / 2, at, dw, short * .125), color, short * .01)
        text(title, w * .5, at + short * .065, .094, dw * .86)
      })
      fade((t - .4) * 2.1, () => {
        panel(box(w * .11, h * .68, w * .78, short * .16), bg, short * .025)
        slash(w * .18, h * .68 + short * .12, w * .18, ease)
        text(sub, w / 2, h * .68 + short * .073, .07, w * .68)
      })
      return
    }
    case 'chart': {
      paper(all)
      const points = parseE7DocSeries(s('series', 'A:18|B:29|C:42|D:56'))
      const ax = w * (tall ? .18 : .23), ay = h * .66, aw = w * (tall ? .70 : .61), ah = h * .31
      text(title, ax, h * .21, .09, w * .74, ink, 'left')
      text(sub, ax, h * .80, .048, aw, ink, 'left')
      const max = Math.max(1, ...points.map(p => p.value))
      const min = Math.min(0, ...points.map(p => p.value))
      for (let i = 0; i <= 4; i++) {
        const y = ay - ah * i / 4
        fade(.29, () => line([[ax, y], [ax + aw, y]], ink, short * .0015))
        text(String(Number((min + (max - min) * i / 4).toFixed(2))), ax - short * .027, y, .03, w * .105, ink, 'right')
      }
      const map = points.map(({ value }, i): XY => [ax + aw * i / Math.max(1, points.length - 1), ay - ah * (value - min) / (max - min)])
      map.forEach(([x], i) => text(points[i]?.label, x, ay + short * .044, .034, aw / Math.max(2, points.length) * .89))
      const p = Math.max(0, map.length - 1) * ease
      const cursor = Math.floor(p)
      const a = map[cursor], b = map[cursor + 1]
      const traced = map.slice(0, cursor + 1)
      if (a && b) traced.push([a[0] + (b[0] - a[0]) * (p - cursor), a[1] + (b[1] - a[1]) * (p - cursor)])
      if (traced.length > 1) line(traced, color, short * n('lineWidth', .005))
      for (const [i, [x, y]] of map.entries()) {
        if (i > p) break
        c.beginPath()
        c.arc(x, y, short * .007, 0, Math.PI * 2)
        c.fillStyle = color
        c.fill()
      }
      return
    }
    case 'type': {
      paper(all)
      const lineHeight = h * Math.min(.19, .64 / Math.max(1, words.length))
      const left = w * (tall ? .10 : .22), top = h * .49 - lineHeight * (words.length - 1) / 2
      for (const [i, copy] of words.entries()) {
        const p = clamp(t * (words.length + .9) - i)
        fade(p, () => text(copy, left + short * (1 - p) * .04, top + i * lineHeight,
          i === words.length - 1 ? .145 : .114, w * (tall ? .80 : .62), i === words.length - 1 ? color : ink, 'left'))
      }
      slash(left, Math.min(h * .88, top + words.length * lineHeight - short * .029), w * .25, ease)
      return
    }
    case 'scan': {
      panel(all, bg)
      const split = h * n('split', .48)
      picture(host, box(0, 0, w, split), { x: fx })
      fade(.35 + ease * .65, () => picture(alt, box(0, split, w, h - split), { y: fy }))
      fade(.52, () => panel(box(0, 0, w, split), bg))
      fade(.26, () => panel(box(0, split, w, h - split), bg))
      line([[0, split], [w, split]], color, short * .007)
      const x0 = w * fx
      const y0 = split * .19
      const x1 = w * clamp(.32 + fx * .55)
      const y1 = split + (h - split) * fy
      if (t > .04) {
        line([[x0, y0], [x0 + (x1 - x0) * ease, y0 + (y1 - y0) * ease]], color, short * .006)
        fade(ease, () => {
          c.beginPath()
          c.arc(x1, y1, short * .03 * ease, 0, Math.PI * 2)
          c.strokeStyle = color
          c.lineWidth = short * .005
          c.stroke()
        })
      }
      panel(box(w * .06, h * .088, w * .36, short * .08), bg, short * .009)
      text(title, w * .09, h * .088 + short * .043, .049, w * .3, ink, 'left')
      fade((t - .32) * 2, () => {
        panel(box(w * .06, h * .80, w * .57, short * .095), bg, short * .009)
        text(sub, w * .09, h * .80 + short * .05, .053, w * .49, ink, 'left')
      })
      return
    }
    case 'portal': {
      panel(all, bg)
      picture(host, all, { zoom: 1 + (n('zoom', 1.52) - 1) * t, x: fx, y: fy })
      vignette()
      const width = w * n('wipeWidth', .31), move = E.io2(clamp(t * 1.8))
      const edge = w * move - width * .35
      if (move < 1) {
        fade(.88 * (1 - move), () => {
          panel(box(edge, 0, width, h), bg)
          panel(box(edge, 0, short * .012, h), color)
        })
      }
      fade((t - .35) * 1.54, () => titleBar(title, sub, h * .75, w * (tall ? .76 : .57)))
      return
    }
  }
}

export const E7_DOC_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries([...ids].map(([id, part]) => [
  id, ((work, c, sourceBox, item, v, tools) => {
    const src = strParam(v, 'img', '')
    const host = part.key === 'chart' || part.key === 'type' ? null : sourcePicture(tools.snapshot('eb7doc-host', work), sourceBox)
    const alt = src ? pictOf(tools.image(src)) : null
    c.setTransform(1, 0, 0, 1, 0, 0)
    draw(c, work.width, work.height, part, v, timeOf(item), item.duration ?? 3.6, host, alt)
  }) satisfies Eb3Painter
]))

export function paintE7DocThumb(c: Ctx, id: string, w: number, h: number): boolean {
  const part = ids.get(id)
  if (!part) return false
  const sample = document.createElement('canvas')
  sample.width = w
  sample.height = h
  const g = sample.getContext('2d')!
  const sky = g.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#746f53')
  sky.addColorStop(1, '#312923')
  g.fillStyle = sky
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#b88f66'
  g.fillRect(w * .12, h * .28, w * .76, h * .35)
  g.fillStyle = '#4a3a30'
  g.fillRect(w * .36, h * .36, w * .28, h * .35)
  const picture = { img: sample, iw: w, ih: h }
  c.save()
  draw(c, w, h, part, {}, .58, 3.6, picture, picture)
  c.restore()
  return true
}
