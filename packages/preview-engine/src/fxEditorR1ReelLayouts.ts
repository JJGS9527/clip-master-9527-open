import { EDITOR_R1_REEL_LAYOUTS, editorR1ReelId, type EditorR1ReelLayout } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import { faceRect, pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'

const imageKeys = ['img', 'img2', 'img3'] as const
const animated = new Set(['a1', 'a3', 'a6', 'a7', 'a8', 'b9', 'c3', 'c4', 'c5', 'c6'])
const withRadius = new Set(['a1', 'a3', 'a4', 'a7', 'a9', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b8', 'b9', 'c1', 'c2', 'c3', 'c4', 'c5', 'c7', 'c8', 'c9'])
const measureDefaults = [
  { key: 'width', name: '净宽', points: [.14, .38, .86, .38] },
  { key: 'depth', name: '进深', points: [.14, .73, .86, .87] }
] as const
const target = new Set(['a9', 'b5', 'b7'])
const data = new Set(['c1', 'c2', 'c7'])
const noBase = new Set(['a2', 'a4', 'a5', 'a6', 'a8'])
const hasTitle = new Set(['c1', 'c2', 'c5'])
const accentDefault = (key: string): string => key === 'a1' || key === 'c1' || key === 'c2' ? '#245CCB' :
  key === 'a6' || key === 'a4' ? '#FF7940' : '#FFD641'

export const REEL_LAYOUT_ASSETS: EffectAssetDef[] = EDITOR_R1_REEL_LAYOUTS.map(([key, name, slots, text]) => ({
  id: editorR1ReelId(key), name: key.toUpperCase() + ' · ' + name, category: 'er1reels', durationFrames: 120,
  params: [
    ...imageKeys.slice(0, slots).map((slot, i) => P.image(slot, '素材 ' + (i + 1))),
    P.text('text', key === 'c2' ? '各行用 |，三列用 : 分隔' : key === 'c7' ? '分区:面积或比例（用 | 分隔）' : data.has(key) ? '项目:数值（多项用 | 分隔）' :
      key === 'a1' || key === 'a4' ? '前半句|强调词|后半句' : '文字（多项用 | 分隔）', text),
    ...(hasTitle.has(key) ? [P.text('title', '标题', name)] : []),
    P.pick('font', '字体', key === 'a2' || key === 'a5' ? 'serif' : key === 'a6' || key === 'a9' ? 'marker' : 'heavy', effectFontOptions()),
    P.num('textSize', '文字大小', 1, .55, 1.6, .05),
    P.color('ink', '文字颜色', '#FFFFFF'),
    P.color('accent', '强调色', accentDefault(key)),
    ...(!noBase.has(key) ? [P.color('plate', '底板和边框颜色', '#202631')] : []),
    ...(withRadius.has(key) ? [P.num('radius', '底板圆角', .024, 0, .09, .002)] : []),
    ...(slots && key !== 'b7' && key !== 'b4' ? [P.pick('fit', '素材适配', 'cover', [['cover', '裁切填满'], ['contain', '完整显示']])] : []),
    ...(target.has(key) ? [
      P.num('focusX', key === 'a9' ? '引线锚点横向位置' : '细节横向位置', .55, 0, 1, .01),
      P.num('focusY', key === 'a9' ? '引线锚点纵向位置' : '细节纵向位置', .55, 0, 1, .01)
    ] : []),
    ...(key === 'b7' ? [P.num('zoom', '细节放大倍数', 2.2, 1, 5, .1)] : []),
    ...(key === 'b6' ? [
      P.num('split', '素材窗区域宽度', .47, .30, .65, .01),
      P.num('hostZoom', '口播画面放大倍数', 1, 1, 1.6, .02)
    ] : []),
    ...(key === 'c8' ? [
      P.num('floorCount', '立面楼层数', 8, 2, 50, 1),
      P.num('floor', '高亮层（由下往上）', 5, 1, 50, 1),
      P.num('floorTop', '楼层区域上沿', 0, 0, .45, .01),
      P.num('floorBottom', '楼层区域下沿', 1, .55, 1, .01)
    ] : []),
    ...(key === 'c9' ? measureDefaults.flatMap(({ key, name, points }) =>
      ['起点横向', '起点纵向', '终点横向', '终点纵向'].map((axis, i) => P.num(key + i, name + ' ' + axis, points[i]!, 0, 1, .01))
    ) : []),
    ...(animated.has(key) ? [P.num('actionSec', '强调动作持续时间', 1.75, .25, 8, .05, '秒', 'anim')] : []),
    P.num('x', '左右偏移', 0, -.4, .4, .01),
    P.num('y', '上下偏移', 0, -.4, .4, .01),
    P.num('scale', '组件缩放', 1, .45, 1.5, .01),
    P.num('inSec', '入场时长', .24, 0, 1.25, .02, '秒', 'anim'),
    P.num('outSec', '退场时长', .22, 0, 1.25, .02, '秒', 'anim')
  ]
}))

const assetById = new Map(REEL_LAYOUT_ASSETS.map((asset) => [asset.id, asset]))
const layoutById = new Map(EDITOR_R1_REEL_LAYOUTS.map((layout) => [editorR1ReelId(layout[0]), layout]))

function draw(layout: EditorR1ReelLayout, c: Ctx, w: number, h: number, v: MotionValues, t: number, duration: number,
  pictures: (Pict | null)[], host: Pict | null, face: Box): void {
  const [key, , , sample] = layout
  const s = Math.min(w, h)
  const tall = h > w
  const n = (k: string, fallback: number) => numParam(v, k, fallback)
  const str = (k: string, fallback: string) => strParam(v, k, fallback)
  const words = str('text', sample).split(/[|\n]/).map((line) => line.trim()).slice(0, 10)
  const font = str('font', 'heavy')
  const ink = str('ink', '#FFFFFF')
  const accent = str('accent', accentDefault(key))
  const base = str('plate', '#202631')
  const radius = s * n('radius', .024)
  const size = n('textSize', 1)
  const progress = clamp(t / Math.max(.01, n('actionSec', 1.75)))
  const enter = E.out3(clamp(t / Math.max(.001, n('inSec', .24))))
  const exit = clamp((duration - t) / Math.max(.001, n('outSec', .22)))
  const fit = str('fit', 'cover') === 'contain'
  const focusX = n('focusX', .55)
  const focusY = n('focusY', .55)
  const active = (count: number) => Math.min(count - 1, Math.floor(progress * count))
  const rect = (x: number, y: number, width: number, height: number): Box => ({ x, y, w: width, h: height })
  const path = (b: Box, r = radius): void => {
    c.beginPath()
    c.roundRect(b.x, b.y, b.w, b.h, Math.min(r, b.w / 2, b.h / 2))
  }
  const fill = (b: Box, color = base, r = radius): void => {
    c.fillStyle = color
    path(b, r)
    c.fill()
  }
  const label = (value: string | undefined, x: number, y: number, fs: number, max: number, color = ink, outline = false): void => {
    if (!value || max <= 0) return
    c.font = effectFont(font, fs * size)
    c.textBaseline = 'middle'
    c.textAlign = 'center'
    if (outline) {
      c.lineWidth = Math.max(1, fs * .13)
      c.lineJoin = 'round'
      c.strokeStyle = '#19181C'
      c.strokeText(value, x, y, max)
    }
    c.fillStyle = color
    c.fillText(value, x, y, max)
  }
  const line = (points: [number, number][], color = accent, width = s * .006): void => {
    c.beginPath()
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
    c.strokeStyle = color
    c.lineWidth = width
    c.lineCap = c.lineJoin = 'round'
    c.stroke()
  }
  const dot = (x: number, y: number, radius: number, color = accent): void => {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, radius, 0, Math.PI * 2)
    c.fill()
  }
  const leader = (from: [number, number], to: [number, number]): void => {
    const pad = s * .027
    const left = Math.max(pad, face.x - pad)
    const right = Math.min(w - pad, face.x + face.w + pad)
    const x = to[0] < face.x + face.w / 2 ? left : right
    const avoid = ([px, py]: [number, number]): [number, number] =>
      px > left && px < right && py > face.y - pad && py < face.y + face.h + pad ? [x, py] : [px, py]
    const start = avoid(from)
    const end = avoid(to)
    line([start, [x, start[1]], [x, end[1]], end])
    dot(...start, s * .012)
  }
  const photo = (pic: Pict | null | undefined, b: Box, options: { circle?: boolean; framed?: boolean; contain?: boolean; zoom?: number; fx?: number; fy?: number } = {}): void => {
    if (!pic) return
    c.save()
    const border = options.framed ? s * .005 : 0
    if (options.circle) {
      c.beginPath()
      c.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, 0, Math.PI * 2)
    } else path(b, options.framed ? radius : 0)
    c.clip()
    if (options.framed) {
      c.fillStyle = base
      c.fillRect(b.x, b.y, b.w, b.h)
    }
    coverAt(c, pic.img, pic.iw, pic.ih, b.x + border, b.y + border, b.w - border * 2, b.h - border * 2,
      options.fx ?? .5, options.fy ?? .5, options.zoom ?? 1, options.contain ?? fit)
    if (options.circle && options.framed) {
      c.beginPath()
      c.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 - s * .006, 0, Math.PI * 2)
      c.strokeStyle = accent
      c.lineWidth = s * .012
      c.stroke()
    }
    c.restore()
  }
  const safe = (width: number, height: number, y: number, side = false): Box => {
    const gutter = s * .027
    const leftRoom = Math.max(0, face.x - 2 * gutter)
    const rightRoom = Math.max(0, w - face.x - face.w - 2 * gutter)
    const x = side ? (leftRoom >= rightRoom ? gutter : w - gutter - width) : (w - width) / 2
    if (x >= face.x + face.w + gutter || x + width <= face.x - gutter ||
      y >= face.y + face.h + gutter || y + height <= face.y - gutter) return rect(x, y, width, height)
    const below = face.y + face.h + gutter
    const options = [
      { room: Math.max(0, (face.y - 2 * gutter) / height), x: (ratio: number) => (w - width * ratio) / 2, y: gutter },
      { room: Math.max(0, (h * .77 - below) / height), x: (ratio: number) => (w - width * ratio) / 2, y: below },
      { room: leftRoom / width, x: () => gutter, y },
      { room: rightRoom / width, x: (ratio: number) => w - gutter - width * ratio, y }
    ]
    const best = options.reduce((a, b) => b.room > a.room ? b : a)
    const ratio = clamp(best.room, .15, 1)
    return rect(best.x(ratio), Math.min(best.y, h * .77 - height * ratio), width * ratio, height * ratio)
  }
  const tag = (value: string | undefined, b: Box, atTop = false): void => {
    if (!value) return
    const height = Math.min(s * .055, b.h * .27)
    const width = Math.min(b.w * .96, s * .44)
    const badge = rect(b.x + (b.w - width) / 2, atTop ? b.y : b.y + b.h - height, width, height)
    fill(badge)
    label(value, badge.x + width / 2, badge.y + height / 2, Math.min(s * .034, height * .64), width * .9)
    if (key === 'b3' || key === 'b8') {
      const y = badge.y + height * .9
      line([[badge.x + width * .15, y], [badge.x + width * .85, y]], accent, height * .10)
    }
  }
  const tagged = (pic: Pict | null | undefined, b: Box, i: number, atTop = false): void => {
    if (!pic) return
    photo(pic, b, { framed: true })
    tag(words[i], b, atTop)
  }

  c.globalAlpha *= enter * exit
  if ((key === 'b4' || key === 'b7') && pictures[0]) photo(pictures[0], rect(0, 0, w, h), { contain: false })
  const divider = w * n('split', .47)
  if (key === 'b6' && pictures[0] && host) {
    fill(rect(0, 0, w, h), base, 0)
    photo(host, rect(divider, 0, w - divider, h), {
      contain: false, fx: (face.x + face.w / 2) / w, fy: (face.y + face.h / 2) / h,
      zoom: n('hostZoom', 1)
    })
  }
  const scale = n('scale', 1)
  c.translate(w * (.5 + n('x', 0)), h * (.5 + n('y', 0)) + (1 - enter) * s * .06)
  c.scale(scale, scale)
  c.translate(-w / 2, -h / 2)
  const panel = (height: number, y: number, ratio = .88) => safe(w * (tall ? ratio : Math.min(ratio, .54)), s * height, h * y, !tall)
  const side = (width: number, height: number) => safe(s * width, s * height, h * .15, true)
  const rowH = s * .072

  switch (key) {
    case 'a1':
    case 'a4': {
      const phrase = words.slice(0, 5)
      const b = panel(.15, .67, .88)
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2
      const fs = s * .061
      c.font = effectFont(font, fs * size)
      const widths = phrase.map((word) => c.measureText(word).width + s * .025)
      const factor = Math.min(1, b.w / Math.max(1, widths.reduce((sum, width) => sum + width, 0)))
      let x = cx - widths.reduce((sum, width) => sum + width, 0) * factor / 2
      phrase.forEach((word, i) => {
        const width = widths[i]! * factor
        const hit = key === 'a1' ? i === active(phrase.length) : i === 1
        if (hit || key === 'a1') fill(rect(x, cy - fs * .66, width, fs * 1.32), hit ? accent : base)
        label(word, x + width / 2, cy, fs, width * .94, ink, key === 'a4' && !hit)
        x += width
      })
      break
    }
    case 'a2': {
      const b = side(.26, .62)
      const columns = words.slice(0, 2)
      columns.forEach((value, i) => {
        const chars = Array.from(value)
        const step = Math.min(s * .072, b.h / Math.max(1, chars.length))
        chars.forEach((ch, j) => label(ch, b.x + b.w * (.75 - .5 * i), b.y + step * (j + .5), step * .9, b.w * .45, ink, true))
      })
      line([[b.x + b.w * .98, b.y], [b.x + b.w * .98, b.y + b.h * .55]])
      break
    }
    case 'a3':
    case 'a7': {
      const b = side(.53, .44)
      const list = words.slice(0, 3)
      const step = b.h / Math.max(1, list.length)
      list.forEach((word, i) => {
        const hit = i === active(list.length)
        const item = rect(b.x + (key === 'a3' ? b.w * i * .055 : 0), b.y + step * i, b.w * .88, step * .85)
        if (key === 'a7' || hit) fill(item, hit ? accent : base)
        else line([[item.x, item.y + item.h], [item.x + item.w, item.y + item.h]], base)
        label(key === 'a7' ? (i + 1) + '  ' + word : word, item.x + item.w / 2, item.y + item.h / 2,
          Math.min(s * .085, step * .62), item.w * .92, hit && key === 'a7' ? '#202631' : ink, key === 'a3')
      })
      break
    }
    case 'a5':
    case 'a8': {
      const b = panel(.32, .57)
      const x = b.x + b.w / 2
      const fs = Math.min(s * .14, b.h * .53)
      label(words[0], x, b.y + b.h * .43, fs, b.w * .87, ink, true)
      if (key === 'a5') {
        label(words[1], x, b.y + b.h * .76, fs * .38, b.w * .8, accent)
        line([[b.x + b.w * .36, b.y + b.h * .94], [b.x + b.w * .64, b.y + b.h * .94]])
      } else {
        for (let i = 1; i <= 3; i++) {
          c.save()
          c.globalAlpha *= (.6 - i * .12) * progress
          label(words[0], b.x + b.w * .82, b.y + b.h * (.45 + i * .15), fs * .44, b.w * .34, accent, true)
          c.restore()
        }
      }
      break
    }
    case 'a6': {
      const b = side(.51, .37)
      const x = b.x + b.w / 2
      label(words[0], x, b.y + b.h * .24, s * .055, b.w, ink, true)
      line([[b.x, b.y + b.h * .30], [b.x + b.w * progress, b.y + b.h * .13]])
      if (progress > .28) label(words[1], x, b.y + b.h * .72, s * .062, b.w, accent, true)
      break
    }
    case 'a9': {
      const b = side(.44, .12)
      const anchor: [number, number] = [w * focusX, h * focusY]
      const x = b.x + b.w * .5
      leader(anchor, [x, b.y + b.h])
      fill(b)
      label(words[0], x, b.y + b.h / 2, s * .053, b.w * .92)
      break
    }
    case 'b1':
    case 'b3':
    case 'b8': {
      const b = panel(key === 'b1' ? .28 : .51, .05, .91)
      if (key === 'b1') {
        fill(b)
        const cellW = b.w / 3
        for (let i = 0; i < 3; i++) tagged(pictures[i], rect(b.x + cellW * i + b.w * .012, b.y + b.h * .16, cellW - b.w * .024, b.h * .69), i)
        for (let i = 0; i < 15; i++) {
          const x = b.x + b.w * (i + .5) / 15
          dot(x, b.y + b.h * .08, Math.min(s * .009, b.h * .04))
          dot(x, b.y + b.h * .92, Math.min(s * .009, b.h * .04))
        }
      } else if (key === 'b3') {
        tagged(pictures[0], rect(b.x, b.y, b.w * .68, b.h * .59), 0, true)
        tagged(pictures[1], rect(b.x + b.w * .32, b.y + b.h * .41, b.w * .68, b.h * .59), 1)
      } else {
        tagged(pictures[0], rect(b.x, b.y, b.w, b.h * .55), 0)
        tagged(pictures[1], rect(b.x, b.y + b.h * .57, b.w * .49, b.h * .43), 1)
        tagged(pictures[2], rect(b.x + b.w * .51, b.y + b.h * .57, b.w * .49, b.h * .43), 2)
      }
      break
    }
    case 'b2':
    case 'b5':
    case 'b6': {
      const b = key === 'b2' ? side(.36, .78) : key === 'b5' ? side(.51, .55) :
        rect(s * .034, h * .11, divider - s * .068, h * .66)
      if (!pictures[0]) break
      photo(pictures[0], b, { framed: true, fx: focusX, fy: focusY })
      tag(words[0], b, true)
      if (key === 'b5') {
        const x = w * focusX, y = h * focusY
        leader([x, y], [b.x + b.w * .5, b.y + b.h * .55])
      } else {
        const x = b.x + b.w * .12, y = b.y + b.h - s * .035
        line([[x, y], [x + b.w * .31, y]])
      }
      break
    }
    case 'b4':
    case 'b7': {
      if (!pictures[0]) break
      const diameter = s * (key === 'b4' ? .3 : .48)
      const b = rect(w * .055, h * .57, diameter, diameter)
      if (key === 'b4') {
        photo(host, b, { circle: true, framed: true, contain: false, fx: (face.x + face.w / 2) / w, fy: (face.y + face.h / 2) / h })
        words.slice(0, 3).forEach((word, i) => {
          const badge = rect(w * .07, h * .10 + i * rowH * 1.13, s * .38, rowH)
          fill(badge)
          label('✓ ' + word, badge.x + badge.w / 2, badge.y + rowH / 2, rowH * .53, badge.w * .90)
        })
      } else {
        const lens = rect(w - diameter - w * .055, h * .15, diameter, diameter)
        photo(pictures[0], lens, { circle: true, framed: true, contain: false, zoom: n('zoom', 2.2), fx: focusX, fy: focusY })
        photo(host, b, { circle: true, framed: true, contain: false, fx: (face.x + face.w / 2) / w, fy: (face.y + face.h / 2) / h })
        label(words[0], lens.x + diameter * .5, lens.y - s * .026, s * .047, diameter, ink, true)
      }
      break
    }
    case 'b9':
    case 'c4': {
      const b = panel(.52, .058, .90)
      if (key === 'b9' && pictures[0] && pictures[1]) {
        photo(pictures[0], b, { framed: true })
        const split = b.x + b.w * (.12 + .76 * E.io2(progress))
        c.save()
        c.beginPath()
        c.rect(split, b.y, b.x + b.w - split, b.h)
        c.clip()
        photo(pictures[1], b, { framed: true })
        c.restore()
        line([[split, b.y], [split, b.y + b.h]], accent, s * .009)
        dot(split, b.y + b.h / 2, s * .02)
        tag(words[0], rect(b.x, b.y, b.w * .43, b.h), true)
        tag(words[1], rect(b.x + b.w * .57, b.y, b.w * .43, b.h), true)
      } else {
        pictures.forEach((pic, i) => {
          if (!pic) return
          const cell = rect(b.x + b.w * .51 * i, b.y, b.w * .49, b.h)
          c.save()
          if (key === 'c4' && i !== active(2)) c.globalAlpha *= .53
          tagged(pic, cell, i)
          c.restore()
          if (key === 'c4' && i === active(2)) {
            path(cell)
            c.strokeStyle = accent
            c.lineWidth = s * .01
            c.stroke()
          }
        })
      }
      break
    }
    case 'c1':
    case 'c2':
    case 'c5': {
      const list = words.slice(0, 7)
      const b = panel(.114 * (list.length + 1), .46)
      fill(b)
      const step = b.h / (list.length + 1)
      label(str('title', layout[1]), b.x + b.w / 2, b.y + step / 2, Math.min(s * .055, step * .75), b.w * .92, accent)
      list.forEach((word, i) => {
        const y = b.y + step * (i + 1)
        const hit = key === 'c5' ? i <= active(list.length) : key === 'c1' ? i === list.length - 1 : i === 0
        const height = step * .84
        if (hit) fill(rect(b.x + b.w * .035, y, b.w * .93, height), accent)
        else line([[b.x + b.w * .06, y], [b.x + b.w * .94, y]], '#FFFFFF55', s * .002)
        const values = key === 'c5' ? [(hit ? '✓ ' : '□ ') + word] : word.split(/[:：]/).slice(0, key === 'c1' ? 2 : 3)
        values.forEach((value, col) => label(value, b.x + b.w * (col + .5) / values.length, y + height / 2,
          Math.min(s * .051, step * .66), b.w * .91 / values.length, hit ? '#15191F' : ink))
      })
      break
    }
    case 'c3':
    case 'c6': {
      if (key === 'c3' && pictures[0]) photo(pictures[0], side(.54, .34), { framed: true })
      const b = panel(.19, .64)
      const list = words.slice(0, 5)
      const first = b.x + b.w * .11, last = b.x + b.w * .89, y = b.y + b.h * .31
      line([[first, y], [last, y]], base, s * .012)
      line([[first, y], [first + (last - first) * progress, y]])
      list.forEach((word, i) => {
        const x = first + (last - first) * i / Math.max(1, list.length - 1)
        dot(x, y, s * .018, i <= active(list.length) ? accent : base)
        label(word, x, b.y + b.h * .73, s * .046, b.w / Math.max(1, list.length) * .97, ink, true)
      })
      break
    }
    case 'c7': {
      const series = words.map((word) => {
        const match = /^(.+?)[:：]\s*(\d+(?:\.\d+)?)\s*%?$/.exec(word)
        return match ? { label: match[1]!, value: Number(match[2]) } : null
      }).filter((item) => item && Number.isFinite(item.value) && item.value > 0).slice(0, 6)
      const total = series.reduce((sum, item) => sum + item!.value, 0)
      if (total <= 0) break
      const b = panel(.18, .66), height = b.h * .54
      fill(b)
      const colors = [accent, '#6BBAD8', '#7BC77B', '#D990B9', '#658DE4', '#FFAB73']
      let x = b.x
      series.forEach((item, i) => {
        const width = b.w * item!.value / total
        c.fillStyle = colors[i]!
        c.fillRect(x, b.y, width, height)
        label(Math.round(100 * width / b.w) + '%', x + width / 2, b.y + height / 2, s * .053, width * .91, '#181A20')
        label(item!.label, x + width / 2, b.y + b.h * .78, s * .041, width * .95)
        x += width
      })
      break
    }
    case 'c8':
    case 'c9': {
      if (!pictures[0]) break
      const b = key === 'c8' ? side(.49, .77) : panel(.59, .06)
      photo(pictures[0], b, { framed: true })
      if (key === 'c8') {
        const floors = Math.max(1, Math.round(n('floorCount', 8)))
        const floor = clamp(Math.round(n('floor', 5)), 1, floors)
        const top = n('floorTop', 0)
        const step = b.h * (n('floorBottom', 1) - top) / floors
        const y = b.y + b.h * top + (floors - floor) * step
        c.save()
        c.globalAlpha *= .69
        fill(rect(b.x, y, b.w, step), accent, 0)
        c.restore()
        label(floor + 'F', b.x + b.w * .84, y + step / 2, Math.min(s * .047, step * .69), b.w * .28, '#181818')
        tag(words[0], b)
      } else {
        measureDefaults.forEach(({ key, points }, i) => {
          const start: [number, number] = [b.x + b.w * n(key + '0', points[0]), b.y + b.h * n(key + '1', points[1])]
          const end: [number, number] = [b.x + b.w * n(key + '2', points[2]), b.y + b.h * n(key + '3', points[3])]
          line([start, end])
          dot(...start, s * .009)
          dot(...end, s * .009)
          label(words[i], (start[0] + end[0]) / 2, (start[1] + end[1]) / 2 - s * .04, s * .049, b.w * .86, ink, true)
        })
      }
      break
    }
  }
}

export const REEL_LAYOUT_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(EDITOR_R1_REEL_LAYOUTS.map((layout) => [
  editorR1ReelId(layout[0]), ((work, c, box, item, values, tools) => {
    const key = layout[0]
    const pictures = imageKeys.slice(0, layout[2]).map((slot) => {
      const src = strParam(values, slot, '')
      return src ? pictOf(tools.image(src)) : null
    })
    const host = key === 'b4' || key === 'b6' || key === 'b7' ? pictOf(tools.snapshot('er1-reel-layout-host', work)) : null
    c.setTransform(1, 0, 0, 1, 0, 0)
    draw(layout, c, work.width, work.height, values, timeOf(item), item.duration ?? 4, pictures, host, faceRect(item, box))
  }) satisfies Eb3Painter
]))

export function paintReelLayoutThumb(c: Ctx, id: string, w: number, h: number, host: Pict, pictures: Pict[]): boolean {
  const layout = layoutById.get(id)
  const asset = assetById.get(id)
  if (!layout || !asset) return false
  const values = Object.fromEntries(asset.params.map(({ key, default: value }) => [key, value]))
  c.save()
  c.drawImage(host.img, 0, 0, w, h)
  draw(layout, c, w, h, values, 1, 4, pictures.slice(0, layout[2]), host, { x: w * .35, y: h * .21, w: w * .29, h: h * .30 })
  c.restore()
  return true
}
