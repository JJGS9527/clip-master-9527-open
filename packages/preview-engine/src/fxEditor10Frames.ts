import { E10_REFERENCE_STYLES, e10FrameEffectId, type E10Part, type E10ReferenceStyle } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import { pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'

type Mode = E10Part['mode']
const catalog = E10_REFERENCE_STYLES.flatMap(style => style.parts.map(part => ({
  style, part, id: e10FrameEffectId(style.number, part.key)
})))
const byId = new Map(catalog.map(entry => [entry.id, entry]))
const back = new Set<Mode>(['hard', 'hard-caption', 'ticket', 'black-in', 'dissolve', 'interview', 'dish', 'prices', 'loading', 'wrap', 'grid', 'archive-full', 'map-zoom', 'map-ring', 'ingredients', 'prompt'])
const accents = new Set<Mode>(['date', 'ticket', 'tracking', 'cook', 'prices', 'side-price', 'wrap', 'grid', 'prompt', 'tip', 'map-ring'])
const moving = new Set<Mode>(['date', 'ticket', 'black-in', 'tracking', 'cook', 'dissolve', 'prices', 'wrap', 'grid', 'prompt', 'tip', 'map-zoom', 'map-ring'])
const full = new Set<Mode>(['hard', 'hard-caption', 'dissolve', 'dish', 'archive-full', 'map-zoom', 'map-ring'])
const preservesWholeFrame = (part: E10Part): boolean => part.key === 'room' || ['dissolve', 'archive-full', 'map-zoom', 'map-ring'].includes(part.mode)
const fontOptions = (): [string, string][] => [...effectFontOptions(), ['mono', '等宽数字']]
const fontDefault = (mode: Mode): string => {
  if (['travel-title', 'ingredients', 'dish', 'archive-full', 'map-ring', 'map-year'].includes(mode)) return 'serif'
  if (['clock', 'loading'].includes(mode)) return 'mono'
  if (['cook', 'ticket', 'tip'].includes(mode)) return 'marker'
  return 'heavy'
}
const base = (style: E10ReferenceStyle, mode: Mode): string => mode === 'prompt' ? '#fffefa' : mode === 'loading' ? '#141014' : mode === 'ticket' ? '#fff6dc' : mode === 'dissolve' || mode === 'hard' ? '#111517' : style.palette[0]
const inkDefault = (style: E10ReferenceStyle, mode: Mode): string => ['side-price', 'dish'].includes(mode) ? '#fff6ec'
  : mode === 'prompt' ? '#1c1b18' : mode === 'ticket' ? '#372b21' : mode === 'loading' ? '#e17c8b' : mode === 'tip' ? '#ffe055' : style.palette[1]
const enterDefault = (mode: Mode): number => mode === 'grid' ? 2.2 : mode === 'wrap' ? 2.4 : mode === 'map-zoom' ? 1.4 : mode === 'prompt' ? .76 : .34
const exitDefault = (mode: Mode): number => ['dissolve', 'prompt', 'date', 'tracking', 'tip', 'ticket', 'cook'].includes(mode) ? .23 : 0

export const E10_FRAME_ASSETS: EffectAssetDef[] = catalog.map(({ style, part, id }) => {
  const { mode } = part
  return {
    id, name: style.name + ' · ' + part.name, category: 'editor10vlog', durationFrames: Math.round(part.sec * 30),
    params: [
      ...(part.slots ? [P.image('img', mode === 'wrap' ? '人物抠像（透明 PNG 或视频）' : '对应实拍或图版')] : []),
      ...(part.copy ? [
        P.text('text', '文案（多行用 | 分隔）', part.copy),
        P.pick('font', '字体', fontDefault(mode), fontOptions()),
        P.num('textSize', '文字字号', 1, .65, 1.45, .01),
        P.color('ink', '文字颜色', inkDefault(style, mode)),
        ...(mode !== 'map-ring' ? [P.num('x', '文字或组件横向偏移', 0, -.34, .34, .01), P.num('y', '文字或组件纵向偏移', 0, -.4, .4, .01)] : [])
      ] : []),
      ...(back.has(mode) ? [{ ...P.color('plate', '底色', base(style, mode)), ...(full.has(mode) ? { when: [{ key: 'fit', is: ['contain'] }] } : {}) }] : []),
      ...(accents.has(mode) ? [P.color('accent', '强调色', mode === 'prompt' ? '#e65b52' : mode === 'tip' ? '#fff3bd' : style.palette[2])] : []),
      ...(moving.has(mode) ? [P.num('inSec', '入场或动作时长', enterDefault(mode), .04, 5, .02, '秒', 'anim')] : []),
      ...(exitDefault(mode) ? [P.num('outSec', '退场时长', exitDefault(mode), .04, 1.5, .02, '秒', 'anim')] : []),
      ...(full.has(mode) ? [P.pick('fit', '全屏素材适配', preservesWholeFrame(part) ? 'contain' : 'cover', [['cover', '铺满'], ['contain', '保留全图']])] : []),
      ...(['archive-full', 'map-zoom', 'map-ring'].includes(mode) ? [
        P.num('anchorX', '原图焦点横坐标', .5, .05, .95, .01),
        P.num('anchorY', '原图焦点纵坐标', .49, .05, .95, .01),
        ...(mode === 'map-ring' ? [
          P.num('ringSize', '地点圈尺寸', .19, .055, .45, .005),
          P.num('ringWidth', '地点圈线宽', .004, .002, .02, .001)
        ] : [P.num('zoom', '目标推近倍数', mode === 'map-zoom' ? 1.65 : 1.2, 1, 3, .05)])
      ] : []),
      ...(mode === 'ingredients' ? [P.pick('corner', '食材纸笺位置', 'upper', [['upper', '左上'], ['lower', '右下']])] : []),
      ...(mode === 'tracking' ? [P.num('spacing', '片名字间距', .022, 0, .08, .002)] : []),
      ...(['interview', 'side-price'].includes(mode) ? [P.num('split', '左半画面占比', .47, .31, .66, .01)] : []),
      ...(mode === 'wrap' ? [
        P.num('arc', '弧形范围（度）', 225, 120, 275, 1, '°'), P.num('subjectScale', '透明人物尺寸', .56, .25, .76, .01)
      ] : []),
      ...(mode === 'grid' ? [P.num('gridCount', '辅助线列数', 12, 5, 21, 1)] : []),
      ...(mode === 'prompt' ? [P.text('icon', '圆标文字', 'i'), P.num('rounding', '提示条圆角', .042, 0, .1, .002)] : [])
    ]
  }
})

const block = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })

function paint(c: Ctx, w: number, h: number, style: E10ReferenceStyle, part: E10Part, v: MotionValues,
  elapsed: number, duration: number, media: Pict | null, host: Pict | null): void {
  const { mode } = part
  const t = Math.max(0, elapsed)
  const short = Math.min(w, h), portrait = h > w
  const n = (k: string, value: number) => numParam(v, k, value)
  const s = (k: string, value: string) => strParam(v, k, value)
  const words = s('text', part.copy).split(/[|\n]/).map(value => value.trim()).filter(Boolean).slice(0, 7)
  const [a, b] = words
  const ink = s('ink', inkDefault(style, mode)), plate = s('plate', base(style, mode))
  const accent = s('accent', mode === 'prompt' ? '#e65b52' : mode === 'tip' ? '#fff3bd' : style.palette[2])
  const x = w * n('x', 0), y = h * n('y', 0)
  const sz = n('textSize', 1)
  const font = s('font', fontDefault(mode))
  const rawEntry = clamp(t / Math.min(n('inSec', enterDefault(mode)), duration * .78))
  const enter = E.out3(rawEntry)
  const exit = exitDefault(mode) ? clamp((duration - t) / n('outSec', exitDefault(mode))) : 1
  const all = block(0, 0, w, h)
  const rect = ({ x, y, w, h }: Box, color: string, radius = 0): void => {
    if (w <= 0 || h <= 0) return
    c.beginPath()
    c.roundRect(x, y, w, h, Math.min(radius, w / 2, h / 2))
    c.fillStyle = color
    c.fill()
  }
  const line = (x0: number, y0: number, x1: number, y1: number, color: string, width: number): void => {
    c.beginPath()
    c.moveTo(x0, y0)
    c.lineTo(x1, y1)
    c.lineCap = 'round'
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  const label = (text: string | undefined, px: number, py: number, size: number, maxW: number,
    color = ink, align: CanvasTextAlign = 'center', shadow = false): void => {
    if (!text || maxW <= 0) return
    c.save()
    c.font = font === 'mono' ? '600 '+ (short * size * sz) +'px Consolas, monospace' : effectFont(font, short * size * sz)
    c.textAlign = align
    c.textBaseline = 'middle'
    c.fillStyle = color
    if (shadow) {
      c.shadowColor = '#000b'
      c.shadowBlur = short * .008
    }
    c.fillText(text, px, py, maxW)
    c.restore()
  }
  const image = (img: Pict | null, area: Box, contain: boolean, fx = .5, fy = .5, zoom = 1): Box | null => {
    if (!img) return null
    c.save()
    c.beginPath()
    c.rect(area.x, area.y, area.w, area.h)
    c.clip()
    coverAt(c, img.img, img.iw, img.ih, area.x, area.y, area.w, area.h, fx, fy, zoom, contain)
    c.restore()
    const scale = (contain ? Math.min : Math.max)(area.w / img.iw, area.h / img.ih) * zoom
    const iw = img.iw * scale, ih = img.ih * scale
    const cropX = clamp(iw * fx - area.w / 2, 0, Math.max(0, iw - area.w))
    const cropY = clamp(ih * fy - area.h / 2, 0, Math.max(0, ih - area.h))
    return block(area.x + Math.max(0, area.w - iw) / 2 - cropX, area.y + Math.max(0, area.h - ih) / 2 - cropY, iw, ih)
  }
  const contain = s('fit', preservesWholeFrame(part) ? 'contain' : 'cover') === 'contain'
  const cutaway = (fx = .5, fy = .5, zoom = 1) => {
    if (!media) return null
    if (contain) rect(all, plate)
    return image(media, all, contain, fx, fy, zoom)
  }
  const menu = (bounds: Box, side: boolean) => {
    rect(bounds, side ? accent : plate)
    const rowH = Math.min(short * .1, bounds.h * .62 / Math.max(1, words.length))
    const mid = bounds.y + bounds.h * .5 + y
    const left = bounds.x + bounds.w * .11 + x
    words.forEach((word, i) => {
      const shown = side ? 1 : clamp(rawEntry * (words.length + 1) - i)
      const [model, ...value] = word.split(/[:：]/)
      const py = mid + (i - (words.length - 1) / 2) * rowH + (1 - shown) * short * .015
      c.save()
      c.globalAlpha *= shown
      label(model, left, py, side ? .038 : .063, bounds.w * .32, side ? '#181314' : accent, 'left')
      label(value.join(':'), left + bounds.w * .34, py, side ? .043 : .071, bounds.w * .48, ink, 'left')
      c.restore()
    })
  }

  switch (mode) {
    case 'hard':
      cutaway()
      break
    case 'dissolve':
      c.globalAlpha *= enter * exit
      cutaway()
      break
    case 'black-in':
      c.globalAlpha *= 1 - rawEntry
      rect(all, plate)
      break
    case 'hard-caption':
    case 'dish':
      cutaway()
      label(a, (mode === 'dish' ? w * .08 : w * .5) + x, h * (mode === 'dish' ? .74 : .85) + y, .038, w * .84,
        ink, mode === 'dish' ? 'left' : 'center', true)
      if (mode === 'dish') label(b, w * .08 + x, h * .74 + short * .044 + y, .028, w * .8, ink, 'left', true)
      break
    case 'date': {
      const width = short * .27 * sz
      const px = w / 2 + x, py = h * .47 + y
      c.globalAlpha *= enter * exit
      rect(block(px - width / 2, py - short * .024, width * (.35 + enter * .65), short * .048), accent, short * .007)
      rect(block(px + width * .46, py + short * .03, short * .026, short * .019), ink, short * .004)
      rect(block(px + width * .46 + short * .008, py + short * .036, short * .01, short * .007), plate)
      label(a, px, py, .026, width * .86)
      break
    }
    case 'clock':
      label(a, w / 2 + x, h * .47 + y, style.number === 7 || style.number === 3 ? .085 : .04, w * .83, ink, 'center', true)
      break
    case 'plain-lower':
    case 'map-year':
      label(a, w * .08 + x, h * .76 + y, .045, w * .8, ink, 'left', true)
      label(b, w * .08 + x, h * .76 + short * .049 + y, .026, w * .8, ink, 'left', true)
      break
    case 'travel-title':
      label(a, w * .5 + x, h * .43 + y, .033, w * .86, ink, 'center', true)
      label(b, w * .5 + x, h * .43 + short * .08 + y, .101, w * .86, ink, 'center', true)
      break
    case 'ticket': {
      const px = w * .075 + x, py = h * .72 + y + (1 - enter) * short * .035
      const width = short * .55
      c.globalAlpha *= enter * exit
      rect(block(px, py, width, short * .106), plate, short * .008)
      rect(block(px + width * .04, py - short * .013, width * .13, short * .049), accent, short * .013)
      label(a, px + width * .23, py + short * .058, .034, width * .36, ink)
      label(b, px + width * .67, py + short * .058, .043, width * .54, ink)
      break
    }
    case 'tracking': {
      c.globalAlpha *= enter * exit
      const chars = Array.from(a?.replace(/ /g, '') ?? '')
      const gap = short * n('spacing', .022)
      c.font = effectFont(font, short * .055 * sz)
      const width = chars.map(ch => c.measureText(ch).width)
      const total = width.reduce((sum, value) => sum + value, 0) + Math.max(0, chars.length - 1) * gap
      const scale = Math.min(1, w * .86 / Math.max(1, total))
      let px = w * .5 + x - total * scale / 2
      chars.forEach((ch, i) => {
        const charW = width[i]! * scale
        label(ch, px + charW / 2, h * .8 + y, .055 * scale, charW + .01, i === 0 ? accent : ink, 'center', true)
        px += charW + gap * scale
      })
      break
    }
    case 'ingredients': {
      const rows = words.slice(1)
      const width = short * .42, height = short * (.09 + .043 * Math.max(1, rows.length))
      const lower = s('corner', 'upper') === 'lower'
      const px = (lower ? w * .94 - width : w * .06) + x, py = (lower ? h * .78 - height : h * .12) + y
      rect(block(px, py, width, height), plate, short * .007)
      label(a, px + width * .12, py + short * .053, .045, width * .76, ink, 'left')
      rows.forEach((row, i) => label(row, px + width * .12, py + short * (.098 + .042 * i), .027, width * .76, ink, 'left'))
      break
    }
    case 'cook': {
      if (!a) break
      // Measure the actual ink box so the text and ellipse share the same visual centre.
      c.font = effectFont(font, short * .046 * sz)
      c.textAlign = 'center'
      c.textBaseline = 'alphabetic'
      const metrics = c.measureText(a)
      const left = metrics.actualBoundingBoxLeft
      const right = metrics.actualBoundingBoxRight
      const ascent = metrics.actualBoundingBoxAscent
      const descent = metrics.actualBoundingBoxDescent
      const textWidth = Math.max(metrics.width, left + right)
      const textHeight = Math.max(1, ascent + descent)
      const textScale = Math.min(1, short * .32 / Math.max(1, textWidth))
      const rx = Math.max(short * .135, (textWidth * textScale * .5 + short * .023) / .72)
      const ry = Math.max(short * .088, (textHeight * textScale * .5 + short * .017) / .68)
      const margin = short * .025
      const cx = clamp(w * .19 + x, rx + margin, w - rx - margin)
      const cy = clamp(h * .73 + y, ry + margin, h - ry - margin)
      c.save()
      c.globalAlpha *= enter * exit
      c.translate(cx, cy)
      const badgeScale = .86 + enter * .14
      c.scale(badgeScale, badgeScale)
      c.beginPath()
      c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2)
      c.fillStyle = accent
      c.fill()
      c.scale(textScale, textScale)
      c.fillStyle = ink
      c.fillText(a, (left - right) / 2, (ascent - descent) / 2)
      c.restore()
      break
    }
    case 'interview':
    case 'side-price': {
      const divider = w * n('split', .47)
      if (mode === 'interview' && !media) break
      const left = block(0, 0, divider, h)
      const right = block(divider, 0, w - divider, h)
      if (host) image(host, right, false)
      if (mode === 'interview') {
        rect(left, plate)
        image(media, left, true)
      } else menu(left, true)
      break
    }
    case 'prices':
      menu(all, false)
      break
    case 'loading':
      rect(all, plate)
      c.globalAlpha *= Math.floor(t * 9) % 3 === 1 ? .52 : 1
      label(a, w * .5 + x, h * .51 + y, .047, w * .85, ink)
      break
    case 'wrap': {
      rect(all, plate)
      const cx = w / 2 + x, cy = h * (portrait ? .51 : .55) + y
      const side = short * n('subjectScale', .56) * (1.19 - enter * .19)
      words.forEach((word, i) => {
        const fraction = i / Math.max(1, words.length - 1) - .5
        const angle = fraction * n('arc', 225) * Math.PI / 180
        const radius = side * (.65 + (i % 2) * .12)
        const local = clamp(rawEntry * (words.length + 1) - i)
        c.save()
        c.globalAlpha *= local
        c.translate(cx + Math.sin(angle) * radius, cy - Math.cos(angle) * radius + short * .035 * (1 - local))
        c.rotate(angle)
        label(word, 0, 0, i % 2 ? .075 : .096, short * .36, i % 3 === 2 ? accent : ink)
        c.restore()
      })
      image(media, block(cx - side / 2, cy - side * .48, side, side * 1.16), true)
      break
    }
    case 'grid': {
      rect(all, plate)
      const cx = w * .5 + x, cy = h * .49 + y
      const cols = Math.round(n('gridCount', 12)), step = short * .65 / cols
      const left = cx - step * cols / 2, height = short * .27
      c.save()
      c.globalAlpha *= Math.min(1, rawEntry * 5) * (1 - clamp((rawEntry - .72) / .25))
      for (let i = 0; i <= cols; i++) {
        const px = left + i * step
        line(px, cy - height / 2, px, cy - height / 2 + height * clamp(rawEntry * 4 - i / cols), accent, short * .0014)
      }
      for (let i = 0; i < 5; i++) {
        const py = cy + (i / 4 - .5) * height
        line(left, py, left + step * cols * clamp(rawEntry * 3), py, ink, short * .001)
      }
      c.restore()
      ;[a, b].forEach((word, i) => {
        c.save()
        const reveal = clamp((rawEntry - .18 - i * .13) / .56)
        c.beginPath()
        c.rect(left, cy - short * .2, step * cols * reveal, short * .4)
        c.clip()
        label(word, cx, cy + short * (i * .105 - .054), .092, step * cols, ink)
        c.restore()
      })
      break
    }
    case 'prompt': {
      const cx = w * .5 + x, cy = h * .49 + y, width = short * .62, height = short * .115
      c.globalAlpha *= exit
      const open = E.out3(clamp(rawEntry / .52))
      const px = cx - width * .5
      rect(block(px + height * .39, cy - height * .46, width * open, height * .92), plate, short * n('rounding', .042))
      const r = height * .56 * E.out3(clamp((rawEntry - .16) / .52))
      rect(block(px - r / 2, cy - r, r * 2, r * 2), accent, r)
      c.globalAlpha *= clamp((rawEntry - .5) / .38)
      label(s('icon', 'i'), px + r / 2, cy, .054, height, '#ffffff')
      label(a, px + width * .24, cy - height * .14, .038, width * .7, ink, 'left')
      label(b, px + width * .24, cy + height * .22, .025, width * .7, ink, 'left')
      break
    }
    case 'tip':
      c.globalAlpha *= enter * exit
      label(a, w * .73 + x, h * .67 + y, .036, w * .45, accent, 'center', true)
      label(b, w * .73 + x, h * .67 + short * .062 + y, .058, w * .48, ink, 'center', true)
      break
    case 'archive-full':
    case 'map-zoom':
    case 'map-ring': {
      const ax = n('anchorX', .5), ay = n('anchorY', .49)
      const zoom = mode === 'map-ring' ? 1 : 1 + (n('zoom', mode === 'map-zoom' ? 1.65 : 1.2) - 1) *
        (mode === 'map-zoom' ? E.io2(rawEntry) : clamp(t / duration))
      const visible = cutaway(ax, ay, zoom)
      if (mode === 'archive-full') {
        label(a, w * .075 + x, h * .8 + y, .037, w * .86, ink, 'left', true)
        label(b, w * .075 + x, h * .8 + short * .042 + y, .024, w * .86, ink, 'left', true)
      } else if (mode === 'map-ring' && visible) {
        const cx = visible.x + ax * visible.w, cy = visible.y + ay * visible.h
        const r = short * n('ringSize', .19)
        c.beginPath()
        c.ellipse(cx, cy, r * .72, r, -.34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * enter)
        c.strokeStyle = accent
        c.lineWidth = short * n('ringWidth', .004)
        c.stroke()
        c.globalAlpha *= enter
        const top = Math.max(short * .08, cy - r - short * .093)
        line(cx, top + short * .025, cx - r * .16, cy - r * .79, accent, c.lineWidth)
        line(cx - r * .16, cy - r * .79, cx - r * .26, cy - r * .98, accent, c.lineWidth)
        label(a, cx, top, .045, w * .52, ink, 'center', true)
      }
      break
    }
  }
}

export const E10_FRAME_IDS = new Set(byId.keys())
export const E10_FRAME_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(catalog.map(({ style, part, id }) => [
  id, ((work, c, _box, item, v, tools) => {
    const src = strParam(v, 'img', '')
    const media = src ? pictOf(tools.image(src)) : null
    const host = ['interview', 'side-price'].includes(part.mode) ? pictOf(tools.snapshot('e10-frame-host', work)) : null
    c.setTransform(1, 0, 0, 1, 0, 0)
    paint(c, work.width, work.height, style, part, v, timeOf(item), item.duration ?? part.sec, media, host)
  }) satisfies Eb3Painter
]))

export function paintE10FrameThumb(c: Ctx, id: string, w: number, h: number): boolean {
  const entry = byId.get(id)
  if (!entry) return false
  const img = document.createElement('canvas')
  img.width = w
  img.height = h
  const g = img.getContext('2d')!
  g.fillStyle = '#444d46'
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#9ba995'
  g.fillRect(w * .41, h * .18, w * .26, h * .73)
  c.save()
  c.drawImage(img, 0, 0)
  const demo = { img, iw: w, ih: h }
  const distinct = document.createElement('canvas')
  distinct.width = w
  distinct.height = h
  const d = distinct.getContext('2d')!
  d.fillStyle = '#a27859'
  d.fillRect(0, 0, w, h)
  d.fillStyle = '#e1c4a2'
  d.fillRect(w * .1, h * .23, w * .7, h * .45)
  const media = { img: distinct, iw: w, ih: h }
  paint(c, w, h, entry.style, entry.part, {}, entry.part.mode === 'black-in' ? .16 : entry.part.sec * .53, entry.part.sec, media, demo)
  c.restore()
  return true
}
