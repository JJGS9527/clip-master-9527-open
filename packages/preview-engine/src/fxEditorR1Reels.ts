import { EDITOR_R1_REELS, editorR1ReelId, type EditorR1Reel } from '@kb/project-schema'
import { REEL_LAYOUT_ASSETS, REEL_LAYOUT_PAINTERS, paintReelLayoutThumb } from './fxEditorR1ReelLayouts'
import type { EffectAssetDef } from './effects'
import { originalFrame, type Eb3Painter } from './fxEb3'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import { faceRect, isMatted, pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'

export const R1_REELS_BEHIND_ID = editorR1ReelId('behind')

const SLOT_KEYS = ['img', 'img2'] as const
const hasText = [{ key: 'text', not: [''] }]
const COPY = {
  highlight: '先看现金流', quote: '先想清楚需求', behind: '先问为什么', fact: '89 m²'
}
const isCopy = (key: EditorR1Reel['key']): key is keyof typeof COPY => key in COPY
const hasFrame = (key: EditorR1Reel['key']): boolean => !isCopy(key) || key === 'fact'

const BASE_REEL_ASSETS: EffectAssetDef[] = EDITOR_R1_REELS.map(({ key, name, slots }) => ({
  id: editorR1ReelId(key), name, category: 'er1reels', durationFrames: 120,
  params: [
    ...SLOT_KEYS.slice(0, slots).map((slot, i) => P.image(slot, ({
      insert: ['实拍素材'], reaction: ['全屏实拍'], floorplan: ['户型图'],
      compare: ['改造前素材', '改造后素材'], map: ['全屏街景', '地图']
    }[key as 'insert' | 'reaction' | 'floorplan' | 'compare' | 'map']?.[i] ?? '素材'))),
    ...(isCopy(key) ? [
      P.text('text', key === 'fact' ? '数值' : '文案（换行拆成两行）', COPY[key]),
      P.pick('font', '字体', key === 'quote' ? 'serif' : 'heavy', effectFontOptions()),
      P.num('textSize', '字号（相对于画面短边）', key === 'behind' ? .17 : key === 'fact' ? .083 : .075, .024, .25, .002),
      P.color('ink', '文字颜色', key === 'fact' ? '#243A22' : '#FFF5DF')
    ] : []),
    ...(key === 'highlight' ? [
      { ...P.text('keyword', '强调词（须在文案中）', '现金流'), when: hasText },
      { ...P.num('hitSec', '强调词点亮时间', .35, 0, 3, .05, '秒', 'anim'), when: [{ key: 'keyword', not: [''] }] },
      P.color('accent', '强调色', '#FFDA36')
    ] : []),
    ...(key === 'quote' ? [
      P.color('accent', '手绘线颜色', '#EF852F'),
      P.num('lineWidth', '手绘线粗细', .014, .002, .035, .001)
    ] : []),
    ...(key === 'behind' ? [P.flag('behind', '抠像人物挡住大字', true)] : []),
    ...(key === 'fact' ? [P.text('label', '数据标签', '建面')] : []),
    ...(key === 'compare' ? [P.text('label', '左图标签', '改造前'), P.text('label2', '右图标签', '改造后'), P.color('ink', '标签字色', '#25201B')] : []),
    ...(key === 'map' || key === 'floorplan' ? [
      P.text('route', '动线坐标（0–1，格式 x,y|x,y）', ''),
      { ...P.color('accent', '动线颜色', '#E93D2F'), when: [{ key: 'route', not: [''] }] },
      { ...P.num('lineWidth', '动线粗细', .012, .003, .035, .001), when: [{ key: 'route', not: [''] }] }
    ] : []),
    ...(slots ? [P.pick('fit', '卡片素材适配', 'contain', [['contain', '完整显示'], ['cover', '裁切铺满']])]
      .filter(() => key !== 'reaction') : []),
    ...(hasFrame(key) ? [
      P.color('frameColor', '卡框颜色', key === 'fact' ? '#D4E7BC' : '#FFF7E6'),
      P.num('radius', '圆角', .028, 0, .09, .002),
      ...(key !== 'fact' ? [P.num('border', '边框厚度', .007, 0, .025, .001)] : [])
    ] : []),
    P.num('x', '左右偏移', 0, -.35, .35, .005),
    P.num('y', '上下偏移', 0, -.35, .35, .005),
    P.num('scale', '组件尺寸', 1, .45, 1.55, .01),
    P.num('inSec', '入场时间', .25, 0, 1.5, .02, '秒', 'anim'),
    P.num('outSec', '退场时间', .22, 0, 1.5, .02, '秒', 'anim')
  ]
}))

function drawPhoto(c: Ctx, p: Pict, box: Box, contain: boolean, focus = .5): void {
  coverAt(c, p.img, p.iw, p.ih, box.x, box.y, box.w, box.h, .5, focus, 1, contain)
}

function round(c: Ctx, b: Box, r: number): void {
  c.beginPath()
  c.roundRect(b.x, b.y, b.w, b.h, Math.min(r, b.w / 2, b.h / 2))
}

function drawRoute(c: Ctx, b: Box, s: number, v: MotionValues, p: number, dashed: boolean): void {
  const points = strParam(v, 'route', '').split('|').map((entry) => entry.split(',').map((value) => Number(value.trim())))
    .filter((xy) => xy.length === 2 && xy.every((n) => Number.isFinite(n) && n >= 0 && n <= 1))
    .map(([x, y]) => ({ x: b.x + x! * b.w, y: b.y + y! * b.h }))
  if (points.length < 2) return
  const width = s * numParam(v, 'lineWidth', .012)
  c.save()
  c.lineWidth = width
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.strokeStyle = c.fillStyle = strParam(v, 'accent', '#E93D2F')
  if (dashed) c.setLineDash([width, width * 2])
  c.beginPath()
  c.moveTo(points[0]!.x, points[0]!.y)
  const progress = (points.length - 1) * p
  let end = points[0]!
  for (let i = 1; i < points.length && i - 1 < progress; i++) {
    const a = points[i - 1]!
    const b = points[i]!
    const f = Math.min(1, progress - i + 1)
    end = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
    c.lineTo(end.x, end.y)
  }
  c.stroke()
  c.beginPath()
  c.arc(end.x, end.y, width * 1.55, 0, Math.PI * 2)
  c.fill()
  c.restore()
}

function paint(key: EditorR1Reel['key'], c: Ctx, w: number, h: number, v: MotionValues, t: number, d: number,
  pictures: Array<Pict | null>, host: Pict | null, face: Box, behind: boolean): void {
  const s = Math.min(w, h)
  const tall = h > w
  const entry = E.out3(clamp(t / Math.max(.001, numParam(v, 'inSec', .25))))
  const alpha = entry * E.out3(clamp((d - t) / Math.max(.001, numParam(v, 'outSec', .22))))
  const scale = numParam(v, 'scale', 1)
  const ink = strParam(v, 'ink', '#FFF5DF')
  const accent = strParam(v, 'accent', '#EF852F')
  const frame = strParam(v, 'frameColor', '#FFF7E6')
  const radius = s * numParam(v, 'radius', .028)
  const edge = s * numParam(v, 'border', .007)
  const fit = strParam(v, 'fit', 'contain') === 'contain'
  const offsetX = w * numParam(v, 'x', 0)
  const offsetY = h * numParam(v, 'y', 0) + (1 - entry) * s * .05
  const bg = key === 'reaction' || key === 'map' ? pictures[0] : null
  if (bg) {
    c.save()
    c.globalAlpha *= alpha
    drawPhoto(c, bg, { x: 0, y: 0, w, h }, false)
    c.restore()
  }
  const card = (b: Box, photo: Pict, contain: boolean, route?: boolean, focus?: number): void => {
    c.save()
    round(c, b, radius)
    c.clip()
    c.fillStyle = frame
    c.fillRect(b.x, b.y, b.w, b.h)
    const inner = { x: b.x + edge, y: b.y + edge, w: b.w - 2 * edge, h: b.h - 2 * edge }
    drawPhoto(c, photo, inner, contain, focus)
    if (route) {
      const factor = (contain ? Math.min : Math.max)(inner.w / photo.iw, inner.h / photo.ih)
      const rw = photo.iw * factor, rh = photo.ih * factor
      drawRoute(c, { x: inner.x + (inner.w - rw) / 2, y: inner.y + (inner.h - rh) / 2, w: rw, h: rh }, s, v, entry, key === 'map')
    }
    c.restore()
  }
  const safe = (width: number, height: number, top: number, side = false): Box => {
    const left = face.x + face.w / 2 > w / 2
    const x = side || !tall ? (left ? w * .045 : w * .955 - width) : (w - width) / 2
    const overlaps = x < face.x + face.w && x + width > face.x && top + height > face.y && top < face.y + face.h
    if (!overlaps) return { x, y: top, w: width, h: height }
    const above = face.y - height - s * .025
    const below = face.y + face.h + s * .025
    if (above >= h * .035 || below + height <= h * .76) {
      return { x, y: above >= h * .035 ? above : below, w: width, h: height }
    }
    if (key === 'fact') return { x, y: Math.max(h * .035, Math.min(h * .76 - height, below)), w: width, h: height }
    const roomAbove = Math.max(0, face.y - s * .025 - h * .035)
    const roomBelow = Math.max(0, h * .76 - below)
    const ratio = Math.min(1, Math.max(.28, Math.max(roomAbove, roomBelow) / height))
    return { x: x + width * (1 - ratio) / 2, y: roomAbove >= roomBelow ? h * .035 : Math.min(below, h * .76 - height * ratio), w: width * ratio, h: height * ratio }
  }
  const around = (b: Box, draw: () => void): void => {
    c.save()
    c.translate(b.x + b.w / 2 + offsetX, b.y + b.h / 2 + offsetY)
    c.scale(scale, scale)
    c.translate(-b.x - b.w / 2, -b.y - b.h / 2)
    draw()
    c.restore()
  }
  c.globalAlpha *= alpha
  c.textBaseline = 'middle'
  c.textAlign = 'center'
  if (isCopy(key)) {
    const text = strParam(v, 'text', COPY[key]).trim()
    const label = key === 'fact' ? strParam(v, 'label', '建面') : ''
    if (!text && !label) return
    const fs = s * numParam(v, 'textSize', .075)
    const lines = text.split(/\n|\|/).slice(0, 2)
    const width = key === 'fact' ? (tall ? w * .40 : w * .28) : w * .87
    const height = key === 'fact' ? s * .31 : fs * (lines.length + .4)
    const b = key === 'fact' ? safe(width, height, h * .26, true) :
      { x: (w - width) / 2, y: key === 'behind' ? (behind ? Math.min(h * .23, Math.max(h * .055, face.y - fs * .55)) : h * .07) : h * .68 - height / 2, w: width, h: height }
    around(b, () => {
      if (key === 'fact') {
        c.fillStyle = frame
        round(c, b, radius)
        c.fill()
        c.font = effectFont(strParam(v, 'font', 'heavy'), fs * .52)
        c.fillStyle = ink
        c.fillText(label, b.x + width / 2, b.y + height * .25, width * .82)
      }
      c.font = effectFont(strParam(v, 'font', 'bold'), fs)
      const keyword = key === 'highlight' && t >= numParam(v, 'hitSec', .35) ? strParam(v, 'keyword', '') : ''
      lines.forEach((line, i) => {
        const y = key === 'fact' ? b.y + height * (.59 + i * .23) : b.y + fs * (.62 + i)
        const limit = width * .92
        const cx = b.x + width / 2
        c.fillStyle = ink
        if (key === 'highlight' || key === 'quote') {
          c.lineWidth = fs * .085
          c.lineJoin = 'round'
          c.strokeStyle = '#222321'
          c.strokeText(line, cx, y, limit)
        }
        c.fillText(line, cx, y, limit)
        const at = keyword ? line.indexOf(keyword) : -1
        if (at < 0) return
        const measured = c.measureText(line).width
        const shrink = Math.min(1, limit / measured)
        const start = (c.measureText(line.slice(0, at)).width - measured / 2) * shrink
        c.save()
        c.translate(cx + start, y)
        c.scale(shrink, 1)
        c.textAlign = 'left'
        c.fillStyle = strParam(v, 'accent', '#FFDA36')
        c.fillText(keyword, 0, 0)
        c.restore()
      })
      if (key === 'quote') {
        c.strokeStyle = accent
        c.lineCap = 'round'
        c.lineWidth = s * numParam(v, 'lineWidth', .014)
        c.beginPath()
        c.moveTo(b.x + width * .25, b.y + height)
        c.quadraticCurveTo(b.x + width * .51, b.y + height - fs * .4, b.x + width * (.25 + entry * .51), b.y + height - fs * .22)
        c.stroke()
      }
    })
    return
  }
  const inset = { x: w * .065, y: h * .50, w: s * .30, h: s * .37 }
  if (bg && host) around(inset, () => card(inset, host, false, false, (face.y + face.h / 2) / h))
  if (key === 'reaction') return
  if (key === 'compare') {
    const b = safe(w * (tall ? .87 : .46), s * .26, h * .075)
    around(b, () => pictures.forEach((picture, i) => {
      if (!picture) return
      const cell = { ...b, x: b.x + i * b.w * .52, w: b.w * .48 }
      card(cell, picture, fit)
      const text = strParam(v, i ? 'label2' : 'label', i ? '改造后' : '改造前')
      if (!text) return
      const label = { x: cell.x + cell.w * .1, y: cell.y + cell.h - s * .036, w: cell.w * .8, h: s * .068 }
      c.fillStyle = frame
      round(c, label, radius)
      c.fill()
      c.font = effectFont('heavy', s * .037)
      c.fillStyle = strParam(v, 'ink', '#25201B')
      c.fillText(text, label.x + label.w / 2, label.y + label.h / 2, label.w * .9)
    }))
    return
  }
  const pic = pictures[key === 'map' ? 1 : 0]
  if (!pic) return
  const b = key === 'map' ? { x: w * .53, y: h * .08, w: w * .40, h: s * .37 } :
    key === 'floorplan' ? safe(w * (tall ? .44 : .33), s * .56, h * .15, true) :
    safe(w * (tall ? .81 : .43), s * .47, h * .075)
  around(b, () => card(b, pic, fit, key === 'floorplan' || key === 'map'))
}

export const R1_REELS_ASSETS = [...BASE_REEL_ASSETS, ...REEL_LAYOUT_ASSETS]
export const R1_REELS_IDS = new Set(R1_REELS_ASSETS.map((asset) => asset.id))
export const R1_REELS_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(EDITOR_R1_REELS.map(({ key, slots }) => [
  editorR1ReelId(key), ((work, c, box, item, v, tools) => {
    const { width: w, height: h } = work
    const t = timeOf(item)
    const sources = SLOT_KEYS.slice(0, slots).map((slot) => {
      const src = strParam(v, slot, '')
      return src ? pictOf(tools.image(src)) : null
    })
    const behind = key === 'behind' && boolParam(v, 'behind', true) &&
      (Boolean(strParam(v, '__orig', '')) || isMatted(work, c, box, item))
    const snap = behind || key === 'map' || key === 'reaction' ? tools.snapshot('er1-reels-host', work) : null
    c.setTransform(1, 0, 0, 1, 0, 0)
    if (behind && snap) {
      c.clearRect(0, 0, w, h)
      const original = originalFrame(tools, v, box, w, h)
      if (original) c.drawImage(original, 0, 0)
    }
    c.save()
    paint(key, c, w, h, v, t, item.duration ?? 4, sources, pictOf(snap), faceRect(item, box), behind)
    c.restore()
    if (behind && snap) c.drawImage(snap, 0, 0)
  }) satisfies Eb3Painter
]).concat(Object.entries(REEL_LAYOUT_PAINTERS)))

export function paintR1ReelsThumb(c: Ctx, id: string, w: number, h: number): boolean {
  const i = EDITOR_R1_REELS.findIndex(({ key }) => editorR1ReelId(key) === id)
  if (!R1_REELS_IDS.has(id)) return false
  const make = (bg: string, fg: string, person: boolean): Pict => {
    const img = document.createElement('canvas')
    img.width = w
    img.height = h
    const g = img.getContext('2d')!
    g.fillStyle = bg
    g.fillRect(0, 0, w, h)
    g.fillStyle = fg
    g.beginPath()
    if (person) {
      g.ellipse(w * .48, h * .37, Math.min(w, h) * .14, h * .17, 0, 0, Math.PI * 2)
      g.fill()
      g.beginPath()
      g.ellipse(w * .48, h * .88, w * .30, h * .35, 0, 0, Math.PI * 2)
    } else {
      g.moveTo(0, h)
      g.lineTo(w * .4, h * .29)
      g.lineTo(w * .65, h * .62)
      g.lineTo(w, h * .35)
      g.lineTo(w, h)
    }
    g.fill()
    return { img, iw: w, ih: h }
  }
  const host = make('#26364B', '#A78773', true)
  const pictures = [make('#C2B9A8', '#827765', false), make('#9BAFA5', '#435D57', false), make('#98A9CA', '#516888', false)]
  if (i < 0) return paintReelLayoutThumb(c, id, w, h, host, pictures)
  const { key, slots } = EDITOR_R1_REELS[i]!
  const v = Object.fromEntries(BASE_REEL_ASSETS[i]!.params.map(({ key, default: value }) => [key, value]))
  c.save()
  c.drawImage(host.img, 0, 0)
  paint(key, c, w, h, { ...v, route: '.18,.81|.4,.5|.75,.28' }, 1, 4, pictures.slice(0, slots), host, { x: w * .34, y: h * .2, w: w * .28, h: h * .32 }, false)
  c.restore()
  return true
}
