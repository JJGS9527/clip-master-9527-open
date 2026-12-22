import { EDITOR10_VLOG_LAYOUTS, vlogEffectId, type VlogLayout } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import { faceRect, pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'

const SLOTS = ['img', 'img2', 'img3'] as const
const progressKeys = new Set(['b2', 'c2', 'c4', 'c8', 'c9', 'd2', 'd3', 'd4', 'd5', 'd7', 'd8', 'e1', 'e2', 'e4', 'e5', 'e8', 'e9',
  'f1', 'f2', 'f4', 'f5', 'f7', 'f9', 'g1', 'g5', 'g6', 'g7', 'g8', 'g9',
  'h5', 'h7', 'h9', 'i5', 'i8', 'i9'])
const lineKeys = new Set(['a6', 'a8', 'b7', 'b8', 'e3', 'e4'])
const noPlate = new Set(['a8', 'd7', 'e3', 'e5', 'e6'])
const fullMedia = new Set(['a4', 'a9', 'c2', 'd1', 'd2', 'd5', 'd6', 'd9', 'f5'])
const squarePlate = new Set(['a7', 'b3', 'c6', 'c9', 'd5', 'd9'])
const darkPlate = new Set(['b9', 'd9', 'e1', 'e8', 'e9', 'f5', 'g2', 'g8', 'i3', 'i6', 'i9'])
const inkFor = (key: string): string => noPlate.has(key) || darkPlate.has(key) ? '#FFFAF1' : '#282117'
const plateFor = (key: string): string => darkPlate.has(key) ? '#342B26' : '#F3E8D7'
const fontFor = (key: string): string => ['a5', 'a8', 'b7', 'c6', 'c9', 'f4', 'f6', 'f9'].includes(key) ? 'marker' : 'heavy'

export const VLOG_ASSETS: EffectAssetDef[] = EDITOR10_VLOG_LAYOUTS.map(([key, name, slots, copy]) => ({
  id: vlogEffectId(key), name: key.toUpperCase() + ' · ' + name, category: 'editor10vlog', durationFrames: 120,
  params: [
    ...SLOTS.slice(0, slots).map((slot, i) => P.image(slot, key === 'd9' ? '定格图片' : '素材 ' + (i + 1))),
    ...(copy ? [
      P.text('text', key === 'd4' ? '起始时间|跳时结果（分:秒）' : '文案（用 | 分行或分项）', copy),
      P.pick('font', '字体', fontFor(key), effectFontOptions()),
      P.color('ink', '文字颜色', inkFor(key)),
      P.num('textSize', '文字大小', 1, .6, 1.7, .05)
    ] : []),
    ...(!['a3', 'a7', 'a9', 'b5', 'c1', 'c3', 'c7', 'd3', 'd7', 'd9'].includes(key)
      ? [P.color('accent', '强调色', '#EDB87C')] : []),
    ...(!noPlate.has(key) ? [P.color('plate', '纸面、标签或卡框颜色', plateFor(key))] : []),
    ...(!noPlate.has(key) && !squarePlate.has(key) && key !== 'd2' && key !== 'd6'
      ? [P.num('radius', '圆角', .028, 0, .09, .002)] : []),
    ...(slots && key !== 'd2' && key !== 'a6' ? [P.pick('fit', '素材适配', 'cover', [['cover', '裁切填满'], ['contain', '完整显示']])] : []),
    ...(progressKeys.has(key) ? [P.num('actionSec', '变化时长', 1.8, .18, 10, .02, '秒', 'anim')] : []),
    ...(lineKeys.has(key) && key !== 'a6' ? [
      P.num('anchorX', '引线起点横向', .65, 0, 1, .01), P.num('anchorY', '引线起点纵向', .53, 0, 1, .01)
    ] : []),
    ...(key === 'a6' ? [P.text('route', '原图路线坐标（x,y|x,y）', '')] : []),
    ...(key === 'b4' ? [P.num('level', '口味等级', 2, 1, 3, 1)] : []),
    ...(key === 'b6' ? [P.num('step', '当前步骤', 2, 1, 30, 1), P.num('steps', '总步骤', 4, 1, 30, 1)] : []),
    ...(key === 'e1' ? [P.text('samples', '波形幅度（0–1，用 | 分开，可留空作示意）', '')] : []),
    ...(key === 'e2' ? [P.num('pan', '声像位置（负值左，正值右）', 0, -1, 1, .05)] : []),
    ...(key === 'e5' ? [P.num('beats', '节拍数', 4, 2, 12, 1)] : []),
    ...(key === 'g1' ? [
      P.num('distance', '本段距离', 1.4, 0, 99, .1),
      P.num('goal', '圆环满值距离', 3, .1, 100, .1),
      P.num('ringWidth', '圆环线宽（相对短边）', .009, .002, .025, .001)
    ] : []),
    ...(key === 'g2' ? [P.num('heading', '指向角度（上方为 0°）', 64, 0, 359, 1, '°')] : []),
    ...(key === 'g6' ? [P.num('opening', '窗宽占比', .72, .24, 1, .01)] : []),
    ...(key === 'g9' ? [P.num('wash', '留白覆盖幅度', .83, .12, 1, .01)] : []),
    ...(key === 'h1' ? [P.text('title', '称量单标题', '备料称量')] : []),
    ...(key === 'h2' || key === 'h4' ? [P.num('timer', key === 'h2' ? '左锅剩余秒数' : '焖煮剩余秒数', 18, 1, 3600, 1, '秒')] : []),
    ...(key === 'h2' ? [P.num('otherTimer', '右锅剩余秒数', 35, 1, 3600, 1, '秒')] : []),
    ...(key === 'h3' ? [
      P.num('amount', '当前用量', 240, 0, 3000, 5),
      P.num('capacity', '最大刻度', 400, 20, 4000, 10)
    ] : []),
    ...(key === 'h8' ? [
      P.num('separation', '两张标签间距', .27, .12, .65, .01),
      P.num('shelfOffset', '第二张标签高低', .09, -.24, .27, .01)
    ] : []),
    ...(key === 'i1' ? [P.num('bracket', '取景框角线长度', .08, .025, .2, .005)] : []),
    ...(key === 'i2' ? [P.num('elapsed', '进入镜头前已等候秒数', 5, 0, 3600, 1, '秒')] : []),
    ...(key === 'i5' ? [P.num('zoom', '素材推近倍数', 1.32, 1, 2.5, .02)] : []),
    ...(key === 'i7' ? [
      P.num('sampleY', '取色横线的高度', .48, .05, .95, .01),
      P.num('sampleSpan', '三个取色点的横向间隔', .23, .06, .46, .01)
    ] : []),
    ...(key === 'i9' ? [P.num('shade', '暮色最大遮光', .58, 0, .96, .01)] : []),
    P.num('x', '左右偏移', 0, -.4, .4, .01),
    P.num('y', '上下偏移', 0, -.4, .4, .01),
    P.num('scale', '组件缩放', 1, .45, 1.55, .01),
    P.num('inSec', '入场时长', .22, 0, 1.5, .02, '秒', 'anim'),
    P.num('outSec', '退场时长', .24, 0, 1.5, .02, '秒', 'anim')
  ]
}))

const layouts = new Map(EDITOR10_VLOG_LAYOUTS.map((layout) => [vlogEffectId(layout[0]), layout]))
const assets = new Map(VLOG_ASSETS.map((asset) => [asset.id, asset]))
export const VLOG_IDS = new Set(assets.keys())

type Point = [number, number]
const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })
const wordsOf = (text: string) => text.split(/[|\n]/).map((word) => word.trim()).slice(0, 10)
const seconds = (value: string | undefined): number | null => {
  const match = /^(\d{1,3}):([0-5]\d)$/.exec(value ?? '')
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}
const clock = (time: number): string => String(Math.floor(time / 60)).padStart(2, '0') + ':' + String(time % 60).padStart(2, '0')

function paint(layout: VlogLayout, c: Ctx, w: number, h: number, v: MotionValues, t: number, duration: number,
  media: (Pict | null)[], host: Pict | null, face: Box): void {
  const [key, , , sample] = layout
  const short = Math.min(w, h)
  const portrait = h > w
  const n = (id: string, fallback: number) => numParam(v, id, fallback)
  const str = (id: string, fallback: string) => strParam(v, id, fallback)
  const words = wordsOf(str('text', sample))
  const ink = str('ink', inkFor(key))
  const plate = str('plate', plateFor(key))
  const accent = str('accent', '#EDB87C')
  const font = str('font', fontFor(key))
  const size = n('textSize', 1)
  const radius = short * n('radius', .028)
  const fit = str('fit', 'cover') === 'contain'
  const entry = E.out3(clamp(t / Math.max(.001, n('inSec', .22))))
  const exit = E.out3(clamp((duration - t) / Math.max(.001, n('outSec', .24))))
  const progress = clamp(t / Math.max(.001, n('actionSec', 1.8)))
  const active = (count: number) => Math.min(count - 1, Math.floor(progress * count))
  const speed = E.io2(progress)
  const width = portrait ? w : w * .55
  const fs = short * .052
  const lineH = short * .084
  const all = box(0, 0, w, h)
  const anchor: Point = [w * n('anchorX', .65), h * n('anchorY', .53)]

  const shape = (b: Box, r = radius): void => {
    c.beginPath()
    c.roundRect(b.x, b.y, b.w, b.h, Math.max(0, Math.min(r, b.w / 2, b.h / 2)))
  }
  const panel = (b: Box, color = plate, r = radius): void => {
    shape(b, r)
    c.fillStyle = color
    c.fill()
  }
  const stroke = (points: Point[], color = accent, line = short * .004): void => {
    c.beginPath()
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
    c.strokeStyle = color
    c.lineWidth = line
    c.lineCap = c.lineJoin = 'round'
    c.stroke()
  }
  const point = ([x, y]: Point, r: number, color = accent): void => {
    c.beginPath()
    c.arc(x, y, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  const text = (word: string | undefined, x: number, y: number, max: number, scale = 1, color = ink, shadow = false): void => {
    if (!word || max <= 0) return
    c.save()
    c.font = effectFont(font, fs * size * scale)
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    if (shadow) {
      c.shadowColor = '#171211'
      c.shadowBlur = short * .015
    }
    c.fillStyle = color
    c.fillText(word, x, y, max)
    c.restore()
  }
  const tag = (word: string | undefined, b: Box, color = plate, textColor = ink, r = radius): void => {
    if (!word) return
    panel(b, color, r)
    text(word, b.x + b.w / 2, b.y + b.h / 2, b.w * .87, Math.min(1, b.h / lineH), textColor)
  }
  const photo = (pic: Pict | null | undefined, b: Box, frame = true, contain = fit, focus: Point = [.5, .5], r = radius, zoom = 1): void => {
    if (!pic) return
    c.save()
    shape(b, frame ? r : 0)
    c.clip()
    if (frame || contain) panel(b)
    const inset = frame ? Math.min(short * .005, b.w * .04, b.h * .04) : 0
    coverAt(c, pic.img, pic.iw, pic.ih, b.x + inset, b.y + inset, b.w - 2 * inset, b.h - 2 * inset, ...focus, zoom, contain)
    c.restore()
  }
  const avoid = (b: Box): Box => {
    const margin = short * .018
    const overlaps = b.x + b.w > face.x - margin && b.x < face.x + face.w + margin &&
      b.y + b.h > face.y - margin && b.y < face.y + face.h + margin
    if (!overlaps) return b
    const above = face.y - b.h - margin
    const below = face.y + face.h + margin
    if (above > margin || below + b.h < h * .88) return { ...b, y: above > margin ? above : below }
    const left = face.x - margin * 2
    const right = w - face.x - face.w - margin * 2
    const room = Math.max(margin, left, right)
    const ratio = Math.min(1, room / b.w)
    return box(left >= right ? margin : w - margin - b.w * ratio, b.y, b.w * ratio, b.h * ratio)
  }
  const lower = (ratio: number, y = .72, ht = lineH): Box => avoid(box((w - width * ratio) / 2, h * y, width * ratio, ht))
  const side = (ratio: number, y = .12, ht = width * .44): Box => {
    const left = face.x + face.w / 2 > w * .55
    return avoid(box(left ? w * .045 : w * .955 - width * ratio, h * y, width * ratio, ht))
  }
  const tabs = (b: Box, list: string[], highlighted = -1, ticks = false, dark = false): void => {
    const row = b.h / Math.max(1, list.length)
    panel(b, plate, squarePlate.has(key) ? 0 : radius)
    list.forEach((label, i) => {
      const x = b.x + b.w / 2, y = b.y + row * (i + .5)
      if (highlighted === i) panel(box(b.x + b.w * .04, b.y + i * row + row * .06, b.w * .92, row * .88), accent, row * .13)
      if (i > 0 && highlighted < 0) stroke([[b.x + b.w * .1, y - row * .5], [b.x + b.w * .9, y - row * .5]], accent, short * .0025)
      text((ticks ? (i <= highlighted ? '✓  ' : '□  ') : '') + label, x, y, b.w * .86, Math.min(.95, row / lineH), highlighted === i && dark ? '#2E241B' : ink)
    })
  }
  const leader = (to: Point): void => {
    const pad = short * .02
    if (face.w <= 0 || face.h <= 0) {
      stroke([anchor, [to[0], anchor[1]], to])
      point(anchor, short * .008)
      return
    }
    const left = Math.max(pad, face.x - pad), right = Math.min(w - pad, face.x + face.w + pad)
    const edge = to[0] < face.x + face.w / 2 ? left : right
    const detour = ([x, y]: Point): Point =>
      x > left && x < right && y > face.y - pad && y < face.y + face.h + pad ? [edge, y] : [x, y]
    const a = detour(anchor), b = detour(to)
    stroke([a, [edge, a[1]], [edge, b[1]], b])
    point(a, short * .008)
  }
  const pair = (b: Box, gap: number, vertical: boolean): Box[] => vertical ? [
    box(b.x, b.y, b.w, (b.h - gap) / 2), box(b.x, b.y + (b.h + gap) / 2, b.w, (b.h - gap) / 2)
  ] : [
    box(b.x, b.y, (b.w - gap) / 2, b.h), box(b.x + (b.w + gap) / 2, b.y, (b.w - gap) / 2, b.h)
  ]
  const strip = (b: Box, count: number, labels = false, pick = -1): void => {
    const gap = short * .013
    const cell = (b.w - (count - 1) * gap) / count
    media.slice(0, count).forEach((pic, i) => {
      const r = box(b.x + i * (cell + gap), b.y, cell, b.h)
      photo(pic, r, true, fit, [.5, .5], key === 'a7' ? 0 : radius)
      if (labels) tag(words[i], box(r.x, r.y + r.h, r.w, lineH * .76))
      if (i === pick) stroke([[r.x + r.w * .17, r.y + r.h + lineH * .86], [r.x + r.w * .83, r.y + r.h + lineH * .86]])
    })
  }
  const timeline = (b: Box, count: number, vertical: boolean, labels: string[]): void => {
    const base: Point = [b.x + b.w * (vertical ? .1 : .09), b.y + b.h * (vertical ? .1 : .43)]
    const end: Point = [vertical ? base[0] : b.x + b.w * .91, vertical ? b.y + b.h * .9 : base[1]]
    stroke([base, end], plate)
    stroke([base, [base[0] + (end[0] - base[0]) * speed, base[1] + (end[1] - base[1]) * speed]])
    for (let i = 0; i < count; i++) {
      const fraction = i / Math.max(1, count - 1)
      const px = base[0] + (end[0] - base[0]) * fraction, py = base[1] + (end[1] - base[1]) * fraction
      point([px, py], short * (i === active(count) ? .018 : .011), i === active(count) ? accent : plate)
      if (vertical) tag(labels[i], box(px + short * .037, py - lineH * .45, b.w * .82, lineH * .9), i === active(count) ? accent : plate)
      else if (labels[i]) tag(labels[i], box(clamp(px - b.w * .19, b.x, b.x + b.w * .62), py - lineH * 1.16, b.w * .38, lineH * .72), i === active(count) ? accent : plate)
    }
  }
  const opacity = entry * exit
  if (fullMedia.has(key) && media[0]) {
    c.save()
    c.globalAlpha *= opacity
    if (key === 'a9') photo(media[0], all, false)
    if (key === 'f5') {
      c.globalAlpha *= Math.sin(Math.PI * speed)
      photo(media[0], all, false)
    }
    if (key === 'a4' || key === 'd1' || key === 'd6') {
      const vertical = key === 'a4' || key === 'd1'
      pair(all, short * .008, vertical).forEach((b, i) => photo(media[i], b, false))
    }
    if (key === 'c2' && media[1]) {
      photo(media[0], all, false)
      c.save()
      c.beginPath()
      c.rect(w * (.18 + .64 * speed), 0, w, h)
      c.clip()
      photo(media[1], all, false)
      c.restore()
    }
    if (key === 'd2') {
      c.save()
      c.beginPath()
      c.rect(0, 0, w * speed, h)
      c.clip()
      photo(media[0], all, false, false)
      c.restore()
    }
    if (key === 'd5') media.forEach((pic, i) => {
      const height = h / 3
      if (i <= active(media.length)) photo(pic, box(0, i * height, w, height - short * .006), false)
    })
    if (key === 'd9') {
      panel(all)
      photo(media[0], box(w * .035, h * .055, w * .93, h * .89), false)
    }
    c.restore()
  }

  c.globalAlpha *= opacity
  c.translate(w * (.5 + n('x', 0)), h * (.5 + n('y', 0)) + (1 - entry) * short * .033)
  c.scale(n('scale', 1), n('scale', 1))
  c.translate(-w / 2, -h / 2)

  switch (key) {
    case 'a1':
      tag(words[0], box(w * .055, h * .07, width * .26, lineH), plate)
      tag(words[1], lower(.59), accent)
      break
    case 'a2': {
      const b = lower(.78, .67, lineH * 2)
      tag(words[0], box(b.x + b.w * .16, b.y, b.w * .68, lineH * .86))
      const left = box(b.x, b.y + lineH, b.w * .58, lineH)
      tag(words[1], left)
      tag(words[2], box(b.x + b.w * .59, left.y, b.w * .41, lineH), accent)
      break
    }
    case 'a3':
    case 'b1':
    case 'b7':
    case 'c5': {
      const b = side(key === 'a3' ? .66 : .42, key === 'a3' ? .20 : .12, short * (key === 'a3' ? .54 : .31))
      photo(media[0], b)
      const cap = box(b.x, Math.max(short * .01, b.y - lineH * 1.03), b.w, lineH * .78)
      tag(key === 'c5' ? words.filter(Boolean).join(' → ') : words[0], cap)
      if (key === 'b7') leader([b.x, b.y + b.h * .45])
      if (key === 'b1' || key === 'c5') stroke([[b.x + b.w * .12, b.y + b.h - short * .026], [b.x + b.w * .49, b.y + b.h - short * .026]])
      break
    }
    case 'a4':
    case 'd1':
    case 'd6': {
      const vertical = key !== 'd6'
      pair(all, short * .008, vertical).forEach((b, i) => tag(words[i], box(b.x + short * .035, b.y + h * .045, Math.min(width * .28, b.w * .78), lineH), i ? accent : plate))
      stroke(vertical ? [[0, h / 2], [w, h / 2]] : [[w / 2, 0], [w / 2, h]], accent, short * .004)
      break
    }
    case 'a5':
    case 'b3':
    case 'c9':
    case 'e9': {
      const list = words.filter(Boolean).slice(0, 6)
      const b = side(.42, .13, (list.length + .28) * lineH)
      tabs(b, list, key === 'c9' || key === 'e9' ? active(list.length) : -1, key !== 'b3', key === 'e9')
      if (key === 'a5' || key === 'c9') panel(box(b.x + b.w * .34, b.y - lineH * .22, b.w * .31, lineH * .3), accent, 0)
      break
    }
    case 'a6': {
      const b = side(.42, .16, short * .47)
      photo(media[0], b, true, true)
      tag(words[0], box(b.x, b.y, b.w, lineH * .78))
      const points = str('route', '').split('|').flatMap((part): Point[] => {
        const match = /^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\s*$/.exec(part)
        return match && Number(match[1]) <= 1 && Number(match[2]) <= 1 ? [[Number(match[1]), Number(match[2])]] : []
      })
      if (media[0] && points.length >= 2) {
        const inset = short * .005
        const pic = media[0]
        const factor = Math.min((b.w - inset * 2) / pic.iw, (b.h - inset * 2) / pic.ih)
        const dw = pic.iw * factor, dh = pic.ih * factor
        const positions = points.map(([rx, ry]): Point => [b.x + (b.w - dw) / 2 + dw * rx, b.y + (b.h - dh) / 2 + dh * ry])
        stroke(positions, accent, short * .009)
        point(positions[0]!, short * .013)
        point(positions[positions.length - 1]!, short * .013)
      }
      break
    }
    case 'a7':
    case 'c8':
    case 'd8': {
      const b = lower(key === 'a7' ? .92 : .87, key === 'a7' ? .08 : key === 'd8' ? .79 : .69, short * .22)
      if (key === 'd8') {
        panel(box(b.x - short * .019, b.y - short * .019, b.w + short * .038, b.h + short * .038))
        tag(words[0], box(b.x + b.w * .22, b.y - lineH, b.w * .56, lineH * .8))
      }
      strip(b, key === 'd8' ? 2 : 3, key === 'c8', key === 'c8' ? active(3) : -1)
      if (key === 'd8') stroke([[b.x, b.y + b.h], [b.x + b.w * progress, b.y + b.h]])
      break
    }
    case 'a8':
    case 'e3': {
      const b = side(.43, .20, lineH)
      leader([b.x + b.w * .5, b.y + lineH * .77])
      text(words[0], b.x + b.w / 2, b.y + lineH * .37, b.w, 1, ink, true)
      break
    }
    case 'a9': {
      const b = box(w * .94 - width * .35, h * .11, width * .35, short * .34)
      if (media[0]) photo(host, b, true, false, [(face.x + face.w / 2) / w, (face.y + face.h / 2) / h])
      tag(words[0], lower(.55))
      break
    }
    case 'b2': {
      const b = lower(.84, .75, lineH * 1.12)
      panel(b, '#3A332C')
      timeline(box(b.x, b.y, b.w * .68, b.h), 3, false, ['', words[0] ?? '', ''])
      text(words[1], b.x + b.w * .84, b.y + b.h / 2, b.w * .3, .86, '#FFFFFF')
      break
    }
    case 'b4': {
      const b = side(.25, .42, lineH * 3.7)
      panel(b)
      tag(words[0], box(b.x, b.y - lineH * .81, b.w, lineH * .77), accent)
      const mark = Math.round(n('level', 2))
      for (let i = 0; i < 3; i++) {
        const r = box(b.x + b.w * .12, b.y + b.h * (.15 + i * .29), b.w * .76, b.h * .17)
        panel(r, i + 1 === mark ? accent : '#CFC1B1')
      }
      break
    }
    case 'b5':
    case 'c3':
    case 'c7':
    case 'e7': {
      const wide = key === 'e7' || key === 'c3'
      const vertical = key === 'c7' || key === 'e7'
      const b = wide ? lower(.89, key === 'e7' ? .57 : .18, short * (key === 'c3' ? .92 : .47)) :
        side(key === 'b5' ? .72 : .31, .14, short * (key === 'b5' ? .33 : .77))
      pair(b, short * .022, vertical).forEach((r, i) => {
        photo(media[i], r)
        if (key === 'b5') stroke([[r.x + r.w * .12, r.y + r.h + short * .02], [r.x + r.w * .88, r.y + r.h + short * .02]], plate)
        if (key === 'e7' || key === 'c7') tag(words[i], box(r.x + r.w * .04, r.y + r.h - lineH * .74, r.w * .53, lineH * .6), key === 'e7' ? accent : plate)
      })
      if (key === 'c3') tag(words[0], box(b.x + b.w * .19, b.y - lineH, b.w * .62, lineH * .8))
      break
    }
    case 'b6': {
      const b = lower(.69)
      panel(b)
      const total = Math.round(n('steps', 4))
      tag(Math.min(total, Math.round(n('step', 2))) + ' / ' + total, box(b.x, b.y, b.w * .43, b.h), accent)
      text(words[0], b.x + b.w * .71, b.y + b.h / 2, b.w * .52)
      break
    }
    case 'b8': {
      const b = lower(.90, .11, short * .65)
      photo(media[0], b)
      const small = box(b.x + b.w * .58, b.y + b.h * .75, b.w * .38, short * .48)
      photo(media[1], small)
      const note = box(b.x, small.y + small.h * .55, b.w * .47, lineH)
      tag(words[0], note)
      leader([note.x + note.w, note.y + note.h / 2])
      break
    }
    case 'b9':
    case 'c1':
    case 'c6':
    case 'e8': {
      const list = words.filter(Boolean).slice(0, key === 'c1' ? 1 : 2)
      const b = lower(key === 'c1' ? .51 : .74, .68, lineH * list.length * 1.04)
      list.forEach((word, i) => {
        if (key === 'e8' && i > active(list.length)) return
        const item = box(b.x, b.y + i * lineH * 1.04, b.w * (key === 'c6' && i ? .48 : 1), lineH)
        tag(word, item, key === 'c1' || i === 0 ? plate : accent, key === 'e8' && i ? '#261C16' : ink, key === 'c6' ? 0 : radius)
      })
      break
    }
    case 'c2': {
      const split = w * (.18 + .64 * speed)
      stroke([[split, 0], [split, h]])
      point([split, h * .52], short * .022)
      tag(words[0], box(w * .06, h * .09, width * .32, lineH))
      tag(words[1], box(w * .94 - width * .32, h * .09, width * .32, lineH))
      break
    }
    case 'c4': {
      const list = words.filter(Boolean).slice(0, 5)
      if (list.length) timeline(side(.32, .24, short * .53), list.length, true, list)
      break
    }
    case 'd2': {
      const x = w * speed
      stroke([[x, 0], [x, h]], accent)
      tag(words[0], box(w * .09, h * .12, width * .36, lineH), plate, ink, 0)
      break
    }
    case 'd3': {
      const b = side(.53, .40, short * .26)
      c.save()
      c.beginPath()
      c.rect(b.x, b.y, b.w * speed, b.h)
      c.clip()
      photo(media[0], b)
      c.restore()
      break
    }
    case 'd4': {
      const elapsed = seconds(words[0]), end = seconds(words[1])
      const values = elapsed !== null && end !== null ? [clock(elapsed), clock(Math.round(elapsed + (end - elapsed) * speed))] : words.slice(0, 2)
      tag(values.join(' → '), side(.48, .08, lineH), speed > .9 ? accent : plate)
      break
    }
    case 'd5':
      tag(words[0], box(w * .055, h * .06, width * .41, lineH), speed > .68 ? accent : plate, ink, 0)
      break
    case 'd7': {
      const chars = Array.from(words[0] ?? '')
      const b = lower(.88, .73)
      const shown = chars.slice(0, Math.ceil(progress * chars.length)).join('')
      text(shown + (Math.floor(t * 3) % 2 ? '│' : ''), b.x + b.w / 2, b.y + b.h / 2, b.w, 1, ink, true)
      break
    }
    case 'd9': {
      tag(words[0], box(w * .1, h * .10, width * .39, lineH), plate, ink, 0)
      for (let i = 0; i < 12; i++) {
        const y = h * (.07 + i * .077)
        panel(box(w * .007, y, w * .012, h * .016), ink, 0)
        panel(box(w * .981, y, w * .012, h * .016), ink, 0)
      }
      break
    }
    case 'e1': {
      const b = lower(.84, .76, lineH * 1.22)
      panel(b)
      text(words[0], b.x + b.w * .17, b.y + b.h / 2, b.w * .28)
      const supplied = str('samples', '').split('|').filter((word) => word.trim()).map(Number).filter(Number.isFinite).slice(0, 72)
      const values = supplied.length > 1 ? supplied.map((value) => clamp(value)) :
        Array.from({ length: 35 }, (_, i) => .08 + Math.abs(Math.sin(i * .91) * Math.sin(i * .17)) * .75)
      values.forEach((value, i) => {
        const x = b.x + b.w * (.36 + i / Math.max(1, values.length - 1) * .58)
        const mid = b.y + b.h / 2, amp = b.h * value * .41
        stroke([[x, mid - amp], [x, mid + amp]], i / values.length <= progress ? accent : ink, short * .002)
      })
      break
    }
    case 'e2': {
      const b = lower(.68, .62, lineH * 1.4)
      tag(words[0], box(b.x + b.w * .23, b.y + lineH * .46, b.w * .54, lineH))
      const pan = n('pan', 0)
      ;[-1, 1].forEach((dir, i) => {
        const x = b.x + b.w * (dir < 0 ? .1 : .9), y = b.y + b.h * .4
        const power = clamp((1 + dir * pan) / 2)
        c.save()
        c.globalAlpha *= .38 + power * .62
        point([x, y], short * (.025 + progress * .012 * power), accent)
        text(words[i + 1], x, y, short * .067, .82)
        c.restore()
      })
      break
    }
    case 'e4': {
      const b = side(.40, .15, short * .31)
      photo(media[0], b)
      c.save()
      c.globalAlpha *= .74
      for (let i = 0; i < 3; i++) {
        const r = short * (.022 + i * .021 + speed * .026)
        c.beginPath()
        c.arc(...anchor, r, 0, Math.PI * 2)
        c.strokeStyle = accent
        c.lineWidth = short * .003
        c.stroke()
      }
      c.restore()
      const note = box(b.x, b.y + b.h, b.w, lineH)
      tag(words[0], note)
      leader([note.x + note.w * .52, note.y + note.h])
      break
    }
    case 'e5': {
      const b = lower(.84, .76)
      text(words[0], b.x + b.w * .15, b.y + b.h / 2, b.w * .32, 1, ink, true)
      const count = Math.round(n('beats', 4))
      for (let i = 0; i < count; i++) {
        const x = b.x + b.w * (.35 + .60 * i / (count - 1))
        point([x, b.y + b.h / 2], short * (active(count) === i ? .015 : .007), active(count) === i ? accent : ink)
      }
      break
    }
    case 'e6': {
      const b = side(.15, .15, short * .32)
      stroke([[b.x, b.y], [b.x, b.y + b.h]])
      words.slice(0, 2).forEach((word, i) => text(word, b.x + b.w * .55, b.y + b.h * (.3 + i * .42), b.w * .88, .76, ink, true))
      break
    }
    case 'f1': {
      const b = lower(.77, .60, lineH * 1.7)
      panel(b)
      const y = b.y + b.h - short * .015
      stroke([[b.x + short * .02, y], [b.x + short * .02 + (b.w - short * .04) * speed, y]])
      const section = box(b.x + b.w * .03, b.y + b.h * .18, b.w * .28, b.h * .57)
      tag(words[0], section, accent)
      text(words[1], b.x + b.w * .65, b.y + b.h * .48, b.w * .62, 1.06)
      break
    }
    case 'f2': {
      const b = side(.28, .11, short * .25)
      panel(b)
      const top = box(b.x, b.y, b.w, b.h * .28)
      tag(words[0] ? words[0] + ' 月' : '', top, accent)
      c.save()
      c.globalAlpha *= .35 + .65 * speed
      text(words[1], b.x + b.w * .5, b.y + b.h * .56, b.w * .86, Math.min(2.4, b.h / fs * .45))
      c.restore()
      text(words[2], b.x + b.w * .5, b.y + b.h * .86, b.w * .86, .65)
      break
    }
    case 'f3': {
      const b = side(.56, .15, short * .56)
      panel(b)
      const gap = Math.min(short * .014, b.w * .05)
      photo(media[0], box(b.x + gap, b.y + gap, b.w - gap * 2, b.h * .74 - gap), true)
      const y = b.y + b.h * .79
      stroke([[b.x + b.w * .17, y], [b.x + b.w * .83, y]])
      text(words[0], b.x + b.w / 2, b.y + b.h * .89, b.w * .91, Math.min(.83, b.h * .19 / fs))
      break
    }
    case 'f4': {
      const b = lower(.84, .64, lineH * 2)
      panel(b)
      text(words[0], b.x + b.w / 2, b.y + b.h * .27, b.w * .9, .78)
      c.save()
      c.globalAlpha *= .72
      panel(box(b.x + b.w * .08, b.y + b.h * .59, b.w * .84 * speed, b.h * .25), accent)
      c.restore()
      text(words[1], b.x + b.w / 2, b.y + b.h * .69, b.w * .88, 1.1)
      break
    }
    case 'f5': {
      const b = lower(.71, .72)
      tag(words[0], b)
      point([b.x + b.w * .13, b.y + b.h * .5], short * (.006 + .009 * Math.sin(Math.PI * speed)))
      break
    }
    case 'f6': {
      const b = side(.35, .12, lineH * 1.48)
      panel(b)
      const x = b.x + b.w / 2
      const sep = b.y + b.h * .55
      stroke([[b.x + b.w * .1, sep], [b.x + b.w * .9, sep]])
      text(words[0], x, b.y + b.h * .28, b.w * .86, 1.16)
      text(words[1], x, b.y + b.h * .78, b.w * .86, .76)
      break
    }
    case 'f7': {
      const b = lower(.91, .13, short * .55)
      panel(b)
      const trim = short * .02
      pair(box(b.x + trim, b.y + trim, b.w - trim * 2, b.h - trim * 2), trim, false).forEach((cell, i) => {
        const selected = i === active(2)
        c.save()
        if (i === 1) {
          const reveal = E.io2(clamp((progress - .32) / .44))
          c.beginPath()
          c.rect(cell.x, cell.y, cell.w * reveal, cell.h)
          c.clip()
        }
        photo(media[i], box(cell.x, cell.y, cell.w, cell.h * .75))
        tag(words[i], box(cell.x, cell.y + cell.h * .78, cell.w, cell.h * .22), selected ? accent : plate)
        if (selected) stroke([[cell.x, cell.y], [cell.x + cell.w, cell.y]], accent, short * .007)
        c.restore()
      })
      break
    }
    case 'f8':
    case 'g4': {
      const list = words.filter(Boolean).slice(0, key === 'f8' ? 5 : 2)
      const b = key === 'f8' ? side(.46, .24, lineH * (list.length + .5)) : lower(.77, .69, lineH * 1.7)
      panel(b)
      const columns = key === 'g4'
      list.forEach((line, i) => {
        const [label, value] = line.split(/[:：]/, 2)
        const r = columns ? box(b.x + i * b.w * .5, b.y, b.w * .5, b.h) : box(b.x, b.y + i * b.h / list.length, b.w, b.h / list.length)
        const color = i === 0 ? accent : plate
        if (columns) {
          tag(label, box(r.x + r.w * .1, r.y + r.h * .08, r.w * .8, r.h * .37), color)
          text(value, r.x + r.w * .5, r.y + r.h * .71, r.w * .84, .98)
        } else {
          if (i > 0) stroke([[r.x + r.w * .08, r.y], [r.x + r.w * .92, r.y]])
          text(label, r.x + r.w * .29, r.y + r.h * .5, r.w * .42, .86)
          text(value, r.x + r.w * .73, r.y + r.h * .5, r.w * .42, .86)
        }
      })
      break
    }
    case 'f9': {
      const list = words.slice(1, 4)
      const b = side(.53, .21, lineH * (list.length + 1))
      panel(b)
      text(words[0], b.x + b.w / 2, b.y + lineH * .43, b.w * .89, .95)
      list.forEach((entry, i) => {
        if (i > active(list.length)) return
        const y = b.y + b.h * (i + 1.5) / (list.length + 1)
        point([b.x + b.w * .1, y], short * .009)
        text(entry, b.x + b.w * .56, y, b.w * .76, .88)
      })
      break
    }
    case 'g1': {
      const b = side(.34, .16, short * .35)
      panel(b)
      const x = b.x + b.w / 2, y = b.y + b.h * .47
      const rr = Math.min(b.w, b.h) * .33
      const distance = n('distance', 1.4), goal = n('goal', 3)
      const thickness = short * n('ringWidth', .009)
      const ring = (steps: number, color: string) => {
        c.beginPath()
        c.arc(x, y, rr, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * steps)
        c.strokeStyle = color
        c.lineWidth = thickness
        c.stroke()
      }
      ring(1, '#9E8A7344')
      ring(clamp(distance / Math.max(.1, goal)) * speed, accent)
      text(String(Math.round(distance * 10) / 10) + ' ' + (words[1] || ''), x, y, rr * 1.71, .84)
      text(words[0], x, b.y + b.h * .9, b.w * .87, .74)
      break
    }
    case 'g2': {
      const b = side(.37, .13, short * .21)
      panel(b)
      const x = b.x + b.w * .24, y = b.y + b.h * .48
      const rr = Math.min(b.w * .17, b.h * .35)
      const theta = n('heading', 64) * Math.PI / 180
      c.beginPath()
      c.arc(x, y, rr, 0, 2 * Math.PI)
      c.strokeStyle = ink
      c.lineWidth = short * .003
      c.stroke()
      stroke([[x, y], [x + Math.sin(theta) * rr * .77, y - Math.cos(theta) * rr * .77]], accent, short * .008)
      text(words[0], b.x + b.w * .67, y, b.w * .57, .87)
      break
    }
    case 'g3': {
      const b = lower(.86, .67, lineH * 1.68)
      panel(b)
      const lineY = b.y + b.h * .73
      for (let i = 0; i < 14; i++) point([b.x + b.w * (.065 + .87 * i / 13), lineY], short * .003)
      text(words[0], b.x + b.w * .26, b.y + b.h * .32, b.w * .37)
      text('→', b.x + b.w * .5, b.y + b.h * .32, b.w * .11, 1, '#5B4633')
      text(words[1], b.x + b.w * .74, b.y + b.h * .32, b.w * .37)
      text(words[2], b.x + b.w / 2, b.y + b.h * .87, b.w * .81, .61)
      break
    }
    case 'g5': {
      const shot = side(.48, .15, short * .314)
      photo(media[0], shot)
      const b = lower(.82, .69, lineH * 1.2)
      panel(b)
      const x1 = b.x + b.w * .14, x2 = b.x + b.w * .86, y = b.y + b.h * .33
      stroke([[x1, y], [x2, y]], '#9F8C77')
      stroke([[x1, y], [x1 + (x2 - x1) * speed, y]], accent, short * .008)
      point([x1, y], short * .01)
      point([x2, y], short * .01, speed > .88 ? accent : '#9F8C77')
      text(words[0], b.x + b.w * .21, b.y + b.h * .74, b.w * .39, .72)
      text(words[1], b.x + b.w * .79, b.y + b.h * .74, b.w * .39, .72)
      break
    }
    case 'g6': {
      const b = lower(n('opening', .72), .25, h * .45)
      c.save()
      const open = b.w * speed
      c.beginPath()
      c.rect(b.x + (b.w - open) / 2, b.y, open, b.h)
      c.clip()
      photo(media[0], b)
      c.restore()
      if (media[0]) stroke([[b.x + (b.w + open) / 2, b.y], [b.x + (b.w + open) / 2, b.y + b.h]])
      break
    }
    case 'g7': {
      const b = side(.53, .18, short * .44)
      const pick = active(2)
      photo(media[pick], b)
      tag(words[pick], box(b.x, b.y + b.h, b.w, lineH * .82))
      for (let i = 0; i < 2; i++) point([b.x + b.w * (.42 + i * .16), b.y + b.h + lineH], short * .009, i === pick ? accent : plate)
      break
    }
    case 'g8': {
      const list = words.filter(Boolean).slice(0, 6)
      const b = lower(.82, .75, lineH * 1.13)
      const i = active(list.length)
      tag(list[i], b)
      const y = b.y + b.h * .91
      stroke([[b.x + b.w * .05, y], [b.x + b.w * (.05 + .9 * progress), y]])
      break
    }
    case 'g9': {
      const center = lower(.58, .45, lineH)
      c.save()
      c.globalAlpha *= speed * n('wash', .83)
      panel(all, plate, 0)
      c.restore()
      c.save()
      c.globalAlpha *= speed
      tag(words[0], center, accent)
      c.restore()
      break
    }
    case 'h1': {
      const list = words.slice(0, 5)
      const b = side(.51, .18, Math.min(h * .48, lineH * (list.length + 1)))
      panel(b)
      const row = b.h / (list.length + 1)
      stroke([[b.x + b.w * .09, b.y + row * .83], [b.x + b.w * .91, b.y + row * .83]])
      text(str('title', '备料称量'), b.x + b.w * .5, b.y + row * .41, b.w * .88, .85)
      list.forEach((line, i) => {
        const [label, value] = line.split(/[:：]/, 2)
        const y = b.y + row * (i + 1.5)
        point([b.x + b.w * .11, y], short * .009)
        text(label, b.x + b.w * .35, y, b.w * .39, .8)
        text(value, b.x + b.w * .75, y, b.w * .4, .8)
      })
      break
    }
    case 'h2':
    case 'h4':
    case 'i2': {
      const b = key === 'h2' ? lower(.78, .66, lineH * 1.75) : side(.45, key === 'i2' ? .12 : .66, lineH * 1.49)
      panel(b)
      const counters = key === 'h2' ? [n('timer', 18), n('otherTimer', 35)] : [key === 'i2' ? n('elapsed', 5) : n('timer', 18)]
      const cell = b.w / counters.length
      counters.forEach((value, i) => {
        const x = b.x + cell * i
        const display = key === 'i2' ? value + t : Math.max(0, value - t)
        const fraction = key === 'i2' ? (display % 60) / 60 : display / Math.max(1, value)
        const y = b.y + b.h * .88
        stroke([[x + cell * .09, y], [x + cell * (.09 + .82 * fraction), y]], accent, short * .006)
        text(words[i], x + cell / 2, b.y + b.h * .24, cell * .9, .69)
        text(clock(Math.ceil(display)), x + cell / 2, b.y + b.h * .6, cell * .94, 1.03)
      })
      break
    }
    case 'h3': {
      const b = side(.27, .24, short * .52)
      panel(b)
      const max = n('capacity', 400)
      const value = n('amount', 240)
      const tube = box(b.x + b.w * .1, b.y + b.h * .14, b.w * .32, b.h * .65)
      panel(tube, '#BDA99066')
      const liquid = clamp(value / Math.max(1, max))
      panel(box(tube.x, tube.y + tube.h * (1 - liquid), tube.w, tube.h * liquid), accent)
      for (let i = 0; i <= 4; i++) {
        const y = tube.y + tube.h * i / 4
        stroke([[tube.x + tube.w * .6, y], [tube.x + tube.w * 1.2, y]], ink, short * .002)
      }
      text(String(Math.round(value)), b.x + b.w * .71, b.y + b.h * .43, b.w * .48, 1)
      text(words[1], b.x + b.w * .71, b.y + b.h * .61, b.w * .48, .74)
      text(words[0], b.x + b.w * .5, b.y + b.h * .91, b.w * .86, .76)
      break
    }
    case 'h5': {
      const b = lower(.93, .12, short * .27)
      const gap = short * .016
      const cell = (b.w - gap * 2) / 3
      media.forEach((pic, i) => {
        const frame = box(b.x + (cell + gap) * i, b.y, cell, b.h)
        photo(pic, frame)
        tag(words[i], box(frame.x, frame.y + frame.h, frame.w, lineH * .78), active(3) === i ? accent : plate)
      })
      break
    }
    case 'h6':
    case 'i4': {
      const b = lower(.91, key === 'h6' ? .18 : .12, short * (key === 'h6' ? .63 : .48))
      const gap = short * .017
      pair(b, gap, false).forEach((r, i) => {
        photo(media[i], r)
        tag(words[i], box(r.x + gap * .5, r.y + r.h - lineH * .75, r.w - gap, lineH * .66), i ? accent : plate)
      })
      break
    }
    case 'h7': {
      const b = side(.44, .15, short * .39)
      photo(media[0], b)
      const cap = box(b.x, b.y + b.h + short * .014, b.w, lineH)
      tag(words[active(2)], cap)
      const lineY = cap.y + cap.h * .88
      stroke([[cap.x + cap.w * .09, lineY], [cap.x + cap.w * (.09 + .82 * speed), lineY]], accent, short * .006)
      break
    }
    case 'h8': {
      const b = lower(.82, .64, lineH)
      const gap = width * n('separation', .27)
      const first = box(b.x + b.w * .04, b.y, b.w * .44, lineH)
      const second = box(first.x + gap, first.y + h * n('shelfOffset', .09), first.w, lineH)
      tag(words[0], first)
      tag(words[1], second, accent)
      break
    }
    case 'h9':
    case 'i8': {
      const items = words.filter(Boolean).slice(0, 6)
      const b = side(.42, key === 'h9' ? .54 : .15, Math.min(h * .32, Math.max(1, items.length) * lineH))
      panel(b)
      const row = b.h / Math.max(1, items.length)
      items.forEach((item, i) => {
        const y = b.y + i * row
        const hit = i === active(items.length)
        if (hit) panel(box(b.x + b.w * .04, y + row * .06, b.w * .92, row * .88), accent)
        if (key === 'h9') point([b.x + b.w * .15, y + row * .5], short * .008, hit ? ink : accent)
        text((key === 'i8' ? String(i + 1).padStart(2, '0') + '  ' : '') + item, b.x + b.w * .57, y + row * .51, b.w * .76, Math.min(.9, row / lineH))
      })
      break
    }
    case 'i1': {
      const b = box(w * .095, h * .14, w * .81, h * .59)
      const mark = short * n('bracket', .08)
      for (const [x, dx] of [[b.x, 1], [b.x + b.w, -1]] as const) {
        for (const [y, dy] of [[b.y, 1], [b.y + b.h, -1]] as const) stroke([[x + dx * mark, y], [x, y], [x, y + dy * mark]])
      }
      tag(words[0], box(b.x + b.w * .15, b.y + b.h + short * .02, b.w * .7, lineH))
      break
    }
    case 'i3':
    case 'i6': {
      const b = key === 'i3' ? side(.47, .18, lineH * 1.62) : lower(.77, .70, lineH * 1.58)
      panel(b)
      const y = b.y + b.h * .51
      stroke([[b.x + b.w * .11, y], [b.x + b.w * .89, y]], accent, short * .003)
      text(words[0], b.x + b.w / 2, b.y + b.h * .26, b.w * .9, .88, accent)
      text(words[1], b.x + b.w / 2, b.y + b.h * .76, b.w * .9, .84)
      break
    }
    case 'i5': {
      const b = side(.53, .17, short * .49)
      photo(media[0], b, true, fit, [.5, .5], radius, 1 + (n('zoom', 1.32) - 1) * speed)
      const cap = box(b.x, b.y + b.h, b.w, lineH * .84)
      tag(words[0], cap)
      point([cap.x + cap.w * .095, cap.y + cap.h * .5], short * .01)
      break
    }
    case 'i7': {
      const b = lower(.84, .63, short * .37)
      const pic = media[0]
      panel(b)
      if (pic) {
        photo(pic, box(b.x + b.w * .05, b.y + b.h * .055, b.w * .9, b.h * .49))
        const y = Math.floor((pic.ih - 1) * n('sampleY', .48))
        for (let i = 0; i < 3; i++) {
          const x = Math.floor((pic.iw - 1) * (.5 + (i - 1) * n('sampleSpan', .23)))
          const tile = box(b.x + b.w * (.065 + i * .3), b.y + b.h * .59, b.w * .27, b.h * .17)
          c.save()
          shape(tile)
          c.clip()
          c.drawImage(pic.img, x, y, 1, 1, tile.x, tile.y, tile.w, tile.h)
          c.restore()
          stroke([[tile.x + tile.w * .16, tile.y + tile.h], [tile.x + tile.w * .84, tile.y + tile.h]], accent)
        }
      }
      text(words[0], b.x + b.w / 2, b.y + b.h * .89, b.w * .89, .77)
      break
    }
    case 'i9': {
      c.save()
      c.globalAlpha *= speed * n('shade', .58)
      const gradient = c.createLinearGradient(0, 0, 0, h)
      gradient.addColorStop(0, plate)
      gradient.addColorStop(.75, '#19273B')
      gradient.addColorStop(1, '#0C1422')
      c.fillStyle = gradient
      c.fillRect(-w, -h, w * 3, h * 3)
      c.restore()
      const b = lower(.61, .70)
      tag(words[0], b)
      point([b.x + b.w * .1, b.y + b.h / 2], short * (.005 + .007 * speed))
      break
    }
  }
}

export const VLOG_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(EDITOR10_VLOG_LAYOUTS.map((layout) => [
  vlogEffectId(layout[0]), ((work, c, b, item, v, tools) => {
    const slots = SLOTS.slice(0, layout[2]).map((slot) => {
      const src = strParam(v, slot, '')
      return src ? pictOf(tools.image(src)) : null
    })
    const host = layout[0] === 'a9' && slots[0] ? pictOf(tools.snapshot('vlog-host', work)) : null
    c.setTransform(1, 0, 0, 1, 0, 0)
    const face = item.face || host ? faceRect(item, b) : box(-work.width, -work.height, 0, 0)
    paint(layout, c, work.width, work.height, v, timeOf(item), item.duration ?? 4, slots, host, face)
  }) satisfies Eb3Painter
]))

export function paintVlogThumb(c: Ctx, id: string, w: number, h: number): boolean {
  const layout = layouts.get(id), asset = assets.get(id)
  if (!layout || !asset) return false
  const sample = (background: string, foreground: string): Pict => {
    const img = document.createElement('canvas')
    img.width = w; img.height = h
    const ctx = img.getContext('2d')!
    const grad = ctx.createLinearGradient(0, 0, w, h)
    grad.addColorStop(0, background); grad.addColorStop(1, foreground)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#FFEDCE44'
    ctx.fillRect(w * .18, h * .14, w * .68, h * .48)
    ctx.fillStyle = '#4B3B3899'
    ctx.fillRect(0, h * .67, w, h * .33)
    return { img, iw: w, ih: h }
  }
  const host = sample('#C09B73', '#796455')
  const sources = [sample('#AA947D', '#534738'), sample('#EBC2A0', '#755745'), sample('#8A9A86', '#4D6051')]
  const defaults = Object.fromEntries(asset.params.map(({ key, default: value }) => [key, value]))
  c.save()
  c.drawImage(host.img, 0, 0, w, h)
  paint(layout, c, w, h, { ...defaults, route: '.15,.78|.39,.54|.70,.24' }, 1.2, 4, sources.slice(0, layout[2]), host, box(w * .36, h * .22, w * .28, h * .26))
  c.restore()
  return true
}
