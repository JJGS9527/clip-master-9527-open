import { E10_LEGACY_STYLES, e10EffectId, type E10LegacyPart, type E10LegacyStyle } from '@kb/project-schema'
import type { Eb3Painter } from './fxEb3'
import type { EffectAssetDef } from './effects'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import { faceRect, pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'

const SLOTS = ['img', 'img2', 'img3'] as const
const timelineModes = new Set<E10LegacyPart['mode']>(['task', 'montage', 'timeline', 'formula', 'route'])
const square = new Set<E10LegacyPart['mode']>(['title', 'fade'])
const cutaway = new Set<E10LegacyPart['mode']>(['detail', 'result', 'screen', 'archive', 'postcard'])
const catalog = E10_LEGACY_STYLES.flatMap((style) => style.parts.map((part) => ({ style, part, id: e10EffectId(style.number, part.key) })))
const byId = new Map(catalog.map((entry) => [entry.id, entry]))

export const E10_REF_ASSETS: EffectAssetDef[] = catalog.map(({ style, part, id }) => ({
  id, name: style.name + ' · ' + part.name, category: 'editor10vlog', durationFrames: Math.round(style.defaultSec * 30),
  params: [
    ...SLOTS.slice(0, part.slots).map((slot, i) => P.image(slot, '素材 ' + (i + 1))),
    P.text('text', '文案（多项用 | 分隔）', part.copy),
    P.pick('font', '字体', style.number === 4 || style.number === 9 ? 'serif' : 'heavy', effectFontOptions()),
    P.num('textSize', '字号缩放', 1, .6, 1.7, .05),
    P.color('plate', '框和底板', style.palette[0]),
    P.color('ink', '文字颜色', style.palette[1]),
    P.color('accent', '强调色', style.palette[2]),
    ...(!square.has(part.mode) ? [P.num('radius', '圆角', .026, 0, .09, .002)] : []),
    ...(part.slots ? [P.pick('fit', '素材适配', 'contain', [['contain', '显示完整'], ['cover', '裁切铺满']])] : []),
    ...(cutaway.has(part.mode) ? [P.flag('fullscreen', '用素材作为满屏切镜', part.mode === 'result')] : []),
    ...(timelineModes.has(part.mode) ? [P.num('actionSec', '逐项强调时长', 2, .2, 12, .1, '秒', 'anim')] : []),
    ...(part.mode === 'pointer' ? [
      P.num('anchorX', '指示点横向位置', .48, .05, .95, .01), P.num('anchorY', '指示点纵向位置', .46, .05, .95, .01)
    ] : []),
    ...(part.mode === 'route' ? [P.text('route', '原图路线坐标（x,y|x,y）', '')] : []),
    ...(part.mode === 'fade' ? [P.num('darken', '暗场覆盖度', .78, .1, 1, .02)] : []),
    ...(part.mode === 'title' ? [P.num('gap', '字间隔（相对短边）', .014, 0, .045, .002)] : []),
    P.num('x', '左右偏移', 0, -.4, .4, .01), P.num('y', '上下偏移', 0, -.4, .4, .01),
    P.num('scale', '组件缩放', 1, .45, 1.5, .01),
    P.num('inSec', '入场时长', style.number === 4 ? .48 : .24, 0, 1.7, .02, '秒', 'anim'),
    P.num('outSec', '退场时长', .26, 0, 1.7, .02, '秒', 'anim')
  ]
}))
export const E10_REF_IDS = new Set(byId.keys())

const rect = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
type Point = [number, number]

function draw(c: Ctx, w: number, h: number, style: E10LegacyStyle, part: E10LegacyPart, v: MotionValues,
  t: number, duration: number, media: (Pict | null)[], face: Box | null): void {
  const short = Math.min(w, h)
  const isPortrait = h > w
  const n = (k: string, fallback: number) => numParam(v, k, fallback)
  const str = (k: string, fallback: string) => strParam(v, k, fallback)
  const plate = str('plate', style.palette[0]), ink = str('ink', style.palette[1]), accent = str('accent', style.palette[2])
  const text = str('text', part.copy).split(/[|\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 6)
  const radius = short * n('radius', .026)
  const fs = short * .049 * n('textSize', 1)
  const scale = n('scale', 1)
  const fade = clamp((duration - t) / Math.max(.001, n('outSec', .26)))
  const entry = E.out3(clamp(t / Math.max(.001, n('inSec', .24))))
  const progress = clamp(t / Math.max(.001, n('actionSec', 2)))
  const active = (count: number) => Math.min(count - 1, Math.floor(progress * count))
  const fit = str('fit', 'contain') === 'contain'
  const font = str('font', 'heavy')
  const safeW = isPortrait ? w * .9 : w * .48

  const path = (b: Box, r = radius): void => {
    c.beginPath()
    c.roundRect(b.x, b.y, b.w, b.h, Math.max(0, Math.min(r, b.w / 2, b.h / 2)))
  }
  const fill = (b: Box, color = plate, r = radius): void => {
    path(b, r)
    c.fillStyle = color
    c.fill()
  }
  const line = (points: Point[], color = accent, thick = short * .004): void => {
    c.beginPath()
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
    c.lineWidth = thick
    c.strokeStyle = color
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke()
  }
  const dot = (x: number, y: number, radius: number, color = accent): void => {
    c.beginPath()
    c.arc(x, y, radius, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  const write = (value: string | undefined, x: number, y: number, max: number, k = 1, color = ink, align: CanvasTextAlign = 'center'): void => {
    if (!value || max <= 0) return
    c.font = effectFont(font, fs * k)
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillStyle = color
    c.fillText(value, x, y, max)
  }
  const safe = (b: Box): Box => {
    if (!face || b.x >= face.x + face.w || b.x + b.w <= face.x || b.y + b.h <= face.y || b.y >= face.y + face.h) return b
    const margin = short * .03
    const left = face.x - margin * 2, right = w - face.x - face.w - margin * 2
    if (Math.max(left, right) >= b.w) return { ...b, x: left > right ? margin : w - margin - b.w }
    const top = face.y - b.h - margin
    const bottom = face.y + face.h + margin
    if (top >= margin || bottom + b.h <= h * .89) return { ...b, y: top >= margin ? top : bottom }
    const ratio = clamp(Math.max(left, right) / b.w, .28, 1)
    return rect(left >= right ? margin : w - margin - b.w * ratio, b.y, b.w * ratio, b.h * ratio)
  }
  const center = (k: number, y: number, height: number) => safe(rect((w - safeW * k) / 2, h * y, safeW * k, height))
  const side = (k: number, y: number, height: number) => {
    const right = !face || face.x + face.w * .5 <= w / 2
    return safe(rect(right ? w * .95 - safeW * k : w * .05, h * y, safeW * k, height))
  }
  const picture = (p: Pict | null | undefined, b: Box): Box | null => {
    if (!p || b.w <= 0 || b.h <= 0) return null
    c.save()
    path(b)
    c.clip()
    c.fillStyle = plate
    c.fillRect(b.x, b.y, b.w, b.h)
    coverAt(c, p.img, p.iw, p.ih, b.x, b.y, b.w, b.h, .5, .5, 1, fit)
    c.restore()
    const f = (fit ? Math.min : Math.max)(b.w / p.iw, b.h / p.ih)
    return rect(b.x + (b.w - p.iw * f) / 2, b.y + (b.h - p.ih * f) / 2, p.iw * f, p.ih * f)
  }
  const cap = (b: Box, value: string | undefined, selected = false): void => {
    fill(b)
    const y = b.y + b.h * .88
    line([[b.x + b.w * .08, y], [b.x + b.w * (selected ? .92 : .3), y]])
    write(value, b.x + b.w / 2, b.y + b.h * .5, b.w * .87, Math.min(1, b.h * .62 / fs))
  }
  const entries = (b: Box, rows: string[], k: 'values' | 'steps' | 'checks'): void => {
    fill(b)
    const height = b.h / Math.max(1, rows.length)
    rows.forEach((row, i) => {
      const y = b.y + height * i
      if (i) line([[b.x + b.w * .06, y], [b.x + b.w * .94, y]], accent, short * .0018)
      const hit = k !== 'values' && i === active(rows.length)
      if (hit) line([[b.x + b.w * .06, y + height * .15], [b.x + b.w * .06, y + height * .85]], accent, short * .008)
      const [label, value] = k === 'values' ? row.split(/[:：]/, 2) : [row, undefined]
      const typeScale = Math.min(.92, height * .62 / fs)
      write(label, b.x + b.w * (value ? .27 : .53), y + height * .55, b.w * (value ? .45 : .77), typeScale)
      if (value) write(value, b.x + b.w * .74, y + height * .55, b.w * .46, typeScale)
      if (k === 'steps') write(String(i + 1), b.x + b.w * .14, y + height * .55, b.w * .13, typeScale, accent)
    })
  }

  c.globalAlpha *= fade * entry
  const fullCutaway = cutaway.has(part.mode) && boolParam(v, 'fullscreen', part.mode === 'result') && Boolean(media[0])
  if (fullCutaway) {
    fill(rect(0, 0, w, h), plate, 0)
    picture(media[0], rect(0, 0, w, h))
  }
  if (part.mode === 'fade') {
    const hold = E.io2(clamp(t / Math.max(.2, duration * .45))) * n('darken', .78)
    c.save()
    c.globalAlpha *= hold
    fill(rect(0, 0, w, h), plate, 0)
    c.restore()
  }
  c.translate(w * (.5 + n('x', 0)), h * (.5 + n('y', 0)) + (1 - entry) * short * .035)
  c.scale(scale, scale)
  c.translate(-w / 2, -h / 2)
  const rh = short * .077

  switch (part.mode) {
    case 'chapter':
    case 'speaker': {
      const b = part.mode === 'speaker' ? side(.95, .72, rh * 1.52) : center(.94, style.number === 3 ? .09 : .68, rh * 1.45)
      fill(b)
      if (part.mode === 'speaker') {
        line([[b.x + b.w * .035, b.y + b.h * .12], [b.x + b.w * .035, b.y + b.h * .88]], accent, short * .009)
        write(text[0], b.x + b.w * .09, b.y + b.h * .32, b.w * .85, 1.02, ink, 'left')
        write(text[1], b.x + b.w * .09, b.y + b.h * .74, b.w * .84, .69, accent, 'left')
      } else {
        const divider = b.x + b.w * .34
        line([[divider, b.y + b.h * .18], [divider, b.y + b.h * .82]], accent, short * .006)
        write(text[0], b.x + b.w * .17, b.y + b.h * .5, b.w * .29, .81)
        write(text[1], b.x + b.w * .67, b.y + b.h * .5, b.w * .6, .98)
      }
      break
    }
    case 'task':
    case 'recipe':
    case 'formula': {
      const b = side(part.mode === 'formula' ? .82 : .56, .18, Math.min(h * .52, rh * text.length))
      entries(b, text, part.mode === 'recipe' ? 'values' : part.mode === 'formula' ? 'steps' : 'checks')
      break
    }
    case 'quote':
    case 'source': {
      const b = center(.88, .66, rh * 1.75)
      fill(b)
      line([[b.x + b.w * .08, b.y + b.h * .21], [b.x + b.w * .23, b.y + b.h * .21]])
      write(text[0], b.x + b.w * .06, b.y + b.h * .46, b.w * .9, 1.03, ink, 'left')
      write(text[1], b.x + b.w * .06, b.y + b.h * .77, b.w * .9, .68, part.mode === 'source' ? ink : accent, 'left')
      break
    }
    case 'route':
    case 'timeline': {
      const b = side(.92, .14, part.mode === 'route' ? short * .58 : rh * 1.35)
      fill(b)
      const isRoute = part.mode === 'route'
      if (isRoute) {
        const frame = rect(b.x + b.w * .04, b.y + b.h * .06, b.w * .92, b.h * .68)
        const visible = picture(media[0], frame)
        const coords = str('route', '').split('|').flatMap((pair): Point[] => {
          const match = /^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\s*$/.exec(pair)
          return match && Number(match[1]) <= 1 && Number(match[2]) <= 1 ? [[Number(match[1]), Number(match[2])]] : []
        })
        if (visible && coords.length >= 2) {
          c.save()
          path(frame)
          c.clip()
          const points = coords.slice(0, Math.min(coords.length, active(coords.length - 1) + 2)).map(([x, y]): Point => [visible.x + x * visible.w, visible.y + y * visible.h])
          line(points, accent, short * .007)
          points.forEach(([x, y]) => dot(x, y, short * .009))
          c.restore()
        }
      }
      const y = b.y + b.h * (isRoute ? .80 : .36)
      const x0 = b.x + b.w * .16, x1 = b.x + b.w * .84
      line([[x0, y], [x1, y]], ink, short * .003)
      text.slice(0, 4).forEach((value, i, list) => {
        const fraction = i / Math.max(1, list.length - 1)
        const x = x0 + (x1 - x0) * fraction
        dot(x, y, short * (i === active(list.length) ? .015 : .008), i === active(list.length) ? accent : ink)
        write(value, x, y + b.h * (isRoute ? .126 : .38), b.w / list.length * .91, .73)
      })
      break
    }
    case 'workbench':
    case 'compare':
    case 'montage': {
      const count = part.mode === 'montage' ? 3 : 2
      const b = center(1, .13, short * (part.mode === 'workbench' ? .68 : .48))
      fill(b)
      const pad = short * .012
      if (part.mode === 'workbench') {
        picture(media[0], rect(b.x + pad, b.y + pad, b.w - 2 * pad, b.h * .61))
        picture(media[1], rect(b.x + b.w * .56, b.y + b.h * .48, b.w * .4, b.h * .42))
        cap(rect(b.x + pad, b.y + b.h * .66, b.w * .49, b.h * .26), text[0])
        cap(rect(b.x + b.w * .59, b.y + b.h * .76, b.w * .34, b.h * .16), text[1], true)
        break
      }
      const width = (b.w - pad * (count + 1)) / count
      for (let i = 0; i < count; i++) {
        const x = b.x + pad + i * (width + pad)
        picture(media[i], rect(x, b.y + pad, width, b.h * .69))
        cap(rect(x, b.y + b.h * .73, width, b.h * .22), text[i], part.mode === 'montage' ? i === active(count) : i > 0)
      }
      break
    }
    case 'postcard':
    case 'detail':
    case 'process':
    case 'result':
    case 'screen':
    case 'metric':
    case 'archive': {
      if (fullCutaway) {
        const b = center(.9, .72, rh * (text[1] ? 1.35 : 1))
        if (text[1]) {
          fill(b)
          line([[b.x + b.w * .11, b.y + b.h * .54], [b.x + b.w * .89, b.y + b.h * .54]])
          write(text[0], b.x + b.w / 2, b.y + b.h * .31, b.w * .88, .88)
          write(text[1], b.x + b.w / 2, b.y + b.h * .76, b.w * .88, .58)
        } else cap(b, text[0])
        break
      }
      const full = part.mode === 'result' || part.mode === 'screen' || part.mode === 'archive'
      const h2 = short * (part.mode === 'detail' ? .31 : part.mode === 'metric' ? .46 : .61)
      const b = full ? center(1, .12, h2) : side(part.mode === 'postcard' ? .65 : .93, .16, h2)
      fill(b)
      const pad = short * (part.mode === 'archive' ? .023 : .013)
      const area = rect(b.x + pad, b.y + pad, b.w - 2 * pad, b.h * (part.mode === 'metric' ? .58 : .68))
      picture(media[0], area)
      const y = b.y + b.h * .74, bottom = b.y + b.h
      line([[b.x + pad, y], [b.x + b.w - pad, y]], accent, short * .003)
      if (part.mode === 'metric') {
        write(text[0], b.x + b.w * .23, (y + bottom) / 2, b.w * .43, .76)
        write(text[1], b.x + b.w * .71, (y + bottom) / 2, b.w * .48, 1.17, accent)
      } else {
        write(text[0], b.x + b.w / 2, y + (bottom - y) * (text[1] ? .32 : .5), b.w * .9, .86)
        write(text[1], b.x + b.w / 2, y + (bottom - y) * .75, b.w * .89, .62, part.mode === 'archive' ? ink : accent)
      }
      break
    }
    case 'title': {
      const b = center(1, .63, rh * 1.5)
      fill(b, plate, 0)
      c.font = effectFont(font, fs)
      const chars = Array.from(text[0] ?? '')
      const gap = short * n('gap', .014)
      const widths = chars.map((ch) => c.measureText(ch).width)
      const total = widths.reduce((sum, value) => sum + value, 0) + Math.max(0, chars.length - 1) * gap
      const k = Math.min(1, b.w * .91 / Math.max(1, total))
      let x = b.x + (b.w - total * k) / 2
      chars.forEach((char, i) => {
        const width = widths[i]! * k
        write(char, x + width / 2, b.y + b.h * .48, width, k)
        x += width + gap * k
      })
      line([[b.x + b.w * .36, b.y + b.h * .86], [b.x + b.w * .64, b.y + b.h * .86]])
      break
    }
    case 'pointer': {
      const b = side(.45, .26, rh)
      const x = w * n('anchorX', .48), y = h * n('anchorY', .46)
      const sx = b.x + b.w / 2
      line([[x, y], [sx, y], [sx, b.y + b.h]])
      dot(x, y, short * .012)
      cap(b, text[0])
      break
    }
    case 'fade':
    case 'sound': {
      const b = side(.67, .73, rh)
      fill(b, plate, part.mode === 'fade' ? 0 : radius)
      line([[b.x + b.w * .08, b.y + b.h * .31], [b.x + b.w * .08, b.y + b.h * .7]], accent, short * .008)
      write(text[0], b.x + b.w * .55, b.y + b.h * .5, b.w * .78, .9)
      break
    }
  }
}

export const E10_REF_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(catalog.map(({ style, part, id }) => [
  id, ((work, c, box, item, v, tools) => {
    const media = SLOTS.slice(0, part.slots).map((key) => {
      const src = strParam(v, key, '')
      return src ? pictOf(tools.image(src)) : null
    })
    c.setTransform(1, 0, 0, 1, 0, 0)
    draw(c, work.width, work.height, style, part, v, timeOf(item), item.duration ?? style.defaultSec, media, item.face ? faceRect(item, box) : null)
  }) satisfies Eb3Painter
]))

export function paintE10RefThumb(c: Ctx, id: string, w: number, h: number): boolean {
  const entry = byId.get(id)
  if (!entry) return false
  const asset = E10_REF_ASSETS.find((a) => a.id === id)!
  const img = document.createElement('canvas')
  img.width = w; img.height = h
  const g = img.getContext('2d')!
  g.fillStyle = '#79624F'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#96AB9E'
  g.fillRect(w * .53, 0, w * .28, h)
  c.save()
  c.drawImage(img, 0, 0)
  const v = Object.fromEntries(asset.params.map(({ key, default: value }) => [key, value]))
  draw(c, w, h, entry.style, entry.part, { ...v, route: '.15,.7|.4,.4|.76,.31' }, 1, 4,
    Array.from({ length: entry.part.slots }, () => ({ img, iw: w, ih: h })), null)
  c.restore()
  return true
}
