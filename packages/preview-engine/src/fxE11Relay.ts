import { RELAY_MAPS, RELAY_PHASES, relayCells } from '@kb/project-schema'
import { coverAt } from './fxAdHost'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { effectFont, effectFontOptions } from './effectFonts'
import { fontFamilyOf } from './fontKit'
import { pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { P } from './motionLib/kit'
import { boolParam, numParam, strParam, type MotionValues } from './motionParams'

const id = 'fx-e11-relay'
const paths: [string, string][] = [
  ['ribbon', '中线折返'], ['diagonal', '斜向推进'], ['spiral', '方旋展开'],
  ['corners', '双角合流'], ['rise', '底部上涌']
]
const sequence = RELAY_PHASES.map<[string, string]>((name, k) => ['p' + k, '整片 · ' + name])
const solo = [{ key: 'phase', is: paths.map(p => p[0]) }]
const moving = [{ key: 'phase', not: ['p8'] }]
const band = [{ key: 'layout', is: ['band'] }]
const titled = [...band, { key: 'title', not: [''] }]
const twoLines = [...titled, { key: 'subtitle', not: [''] }]
const ruled = [{ key: 'grid', is: [true] }]

export const RELAY_ASSET: EffectAssetDef = {
  id, name: '精剪 · 格窗回环', category: 'editor11', durationFrames: 72,
  params: [
    P.pick('phase', '换格路径或整片段落', 'spiral', [...paths, ...sequence]),
    { ...P.image('img', '第二机位'), when: moving },
    { ...P.image('img2', '追入的第三机位'), when: [{ key: 'phase', is: ['p0', 'p1', 'p6'] }] },
    { ...P.pick('direction', '格位方向', 'normal', [
      ['normal', '原方向'], ['leftRight', '左右反向'], ['topBottom', '上下反向'], ['both', '双轴反向']
    ]), when: moving },
    { ...P.num('lead', '换格前停留比例', .08, 0, .42, .01, undefined, 'anim'), when: solo },
    { ...P.num('tail', '换格后停留比例', .08, 0, .42, .01, undefined, 'anim'), when: solo },
    { ...P.num('nudge', '首轮换格整体偏移', 0, -3, 3, 1, '帧', 'anim'), when: [{ key: 'phase', is: ['p0'] }] },
    P.num('cols', '格窗列数', 9, 3, 18, 1),
    P.num('rows', '格窗行数', 5, 2, 12, 1),
    P.flag('grid', '显示格线', true),
    { ...P.num('lineWidth', '格线宽度（画宽 1080）', 2, .5, 12, .25, 'px'), when: ruled },
    { ...P.num('lineAlpha', '格线不透明度', .75, .05, 1, .01), when: ruled },
    { ...P.color('lineInk', '格线颜色', '#000000'), when: ruled },
    P.pick('layout', '画面位置', 'fill', [['fill', '满屏'], ['band', '留白画带']]),
    { ...P.color('paper', '留白底色', '#000000'), when: band },
    { ...P.num('bandScale', '画带高度倍率', 1, .5, 1.26, .01), when: band },
    { ...P.num('bandY', '画带上下位置', .5, .06, .78, .01), when: band },
    { ...P.text('title', '下方片名', ''), when: band },
    { ...P.text('subtitle', '片名下方短句', ''), when: titled },
    { ...P.pick('titleFace', '题字字体', 'book', [
      ['book', '常规宋体'], ['plain', '常规黑体'], ...effectFontOptions()
    ]), when: titled },
    { ...P.color('titleInk', '题字颜色', '#ffffff'), when: titled },
    { ...P.num('titleSize', '片名字号（画宽 1080）', 44, 20, 88, 1, 'px', 'text'), when: titled },
    { ...P.num('titleGap', '片名距画带（画宽 1080）', 50, 0, 150, 1, 'px', 'text'), when: titled },
    { ...P.num('subScale', '副题字号比例', .82, .52, 1.15, .01, undefined, 'text'), when: twoLines },
    { ...P.num('lineGap', '两行间距（画宽 1080）', 8, 0, 48, 1, 'px', 'text'), when: twoLines }
  ]
}

function mask(v: MotionValues, frame: number, length: number) {
  const key = strParam(v, 'phase', 'spiral')
  const k = sequence.findIndex(p => p[0] === key)
  if (k >= 0) {
    const shift = k === 0 ? Math.round(numParam(v, 'nudge', 0)) : 0
    return relayCells(k, frame - shift, Math.max(1, length - shift))
  }
  // 将五种路径各自展开为可单独添加的双镜头转场。相同起始帧的格必须同时出现。
  const index = paths.findIndex(p => p[0] === key)
  const map = RELAY_MAPS[[0, 1, 3, 4, 5][index] ?? 3]
  const lead = numParam(v, 'lead', .08), tail = numParam(v, 'tail', .08)
  const t = (frame / Math.max(1, length - 1) - lead) / Math.max(.01, 1 - lead - tail)
  const lo = Math.min(...map), hi = Math.max(...map)
  return map.map(f => Number(t >= (f - lo) / (hi - lo)))
}

function caption(c: Ctx, w: number, h: number, bottom: number, v: MotionValues) {
  const title = strParam(v, 'title', '').trim()
  if (!title) return
  const sub = strParam(v, 'subtitle', '').trim()
  const family = strParam(v, 'titleFace', 'book')
  const px = w / 1080, a = numParam(v, 'titleSize', 44) * px
  const b = sub ? a * numParam(v, 'subScale', .82) : 0
  const gap = sub ? px * numParam(v, 'lineGap', 8) : 0
  const margin = px * numParam(v, 'titleGap', 50)
  const face = (size: number) => family === 'book' || family === 'plain'
    ? '400 ' + size + 'px ' + fontFamilyOf(family === 'book' ? 'serif' : 'sans')
    : effectFont(family, size)
  c.font = face(a)
  const first = c.measureText(title).width
  c.font = face(b || a)
  const second = c.measureText(sub).width
  const fit = Math.min(1, .88 * w / Math.max(1, first, second), (h - bottom) / (margin + 1.24 * (a + b) + gap))
  c.save()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = strParam(v, 'titleInk', '#ffffff')
  c.font = face(a * fit)
  c.fillText(title, w / 2, bottom + (margin + a * .62) * fit)
  if (sub) {
    c.globalAlpha *= .92
    c.font = face(b * fit)
    c.fillText(sub, w / 2, bottom + (margin + 1.15 * a + gap + b * .6) * fit)
  }
  c.restore()
}

function paint(c: Ctx, w: number, h: number, host: Pict, second: Pict | null, third: Pict | null,
  v: MotionValues, frame: number, length: number) {
  const strip = strParam(v, 'layout', 'fill') === 'band'
  const height = strip ? Math.round(Math.min(w * 9 / 16, h * .64) * numParam(v, 'bandScale', 1)) : h
  const top = Math.round((h - height) * numParam(v, 'bandY', .5))
  const intro = strParam(v, 'phase', 'spiral') === 'p0' && frame === 0
  c.fillStyle = intro ? '#000000' : strParam(v, 'paper', '#000000')
  c.fillRect(0, 0, w, h)
  if (intro) return
  const cols = Math.round(numParam(v, 'cols', 9)), rows = Math.round(numParam(v, 'rows', 5))
  const dir = strParam(v, 'direction', 'normal')
  const flipX = dir === 'leftRight' || dir === 'both', flipY = dir === 'topBottom' || dir === 'both'
  const panes = mask(v, frame, length)
  const x = Array.from({ length: cols + 1 }, (_, i) => Math.round(i * w / cols))
  const y = Array.from({ length: rows + 1 }, (_, i) => top + Math.round(i * height / rows))

  // 全幅裁切只做一次，格子仅限定可见区域。行内合并相邻格，避免透出下层或出现重复缩略图。
  const draw = (pic: Pict, zoom = 1) => coverAt(c, pic.img, pic.iw, pic.ih, 0, top, w, height, .5, .5, zoom)
  draw(host)
  const owner = (i: number, j: number) => {
    const u = Math.floor((i + .5) * 9 / cols), t = Math.floor((j + .5) * 5 / rows)
    return panes[(flipY ? 4 - t : t) * 9 + (flipX ? 8 - u : u)]
  }
  for (const slot of [1, 2]) {
    if (!panes.includes(slot)) continue
    c.save()
    c.beginPath()
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols;) {
        const start = i, group = owner(i++, j)
        while (i < cols && owner(i, j) === group) i++
        if (group === slot) c.rect(x[start], y[j], x[i] - x[start], y[j + 1] - y[j])
      }
    }
    c.clip()
    const pic = slot === 1 ? second : third
    if (pic) draw(pic)
    else if (!strParam(v, slot === 1 ? 'img' : 'img2', '')) {
      // 单独添加、还未绑定素材时，以本镜头的近景预演换格路线。
      draw(host, slot === 1 ? 1.56 : 1.18)
    }
    c.restore()
  }
  if (boolParam(v, 'grid', true)) {
    c.save()
    c.globalAlpha *= numParam(v, 'lineAlpha', .75)
    c.fillStyle = strParam(v, 'lineInk', '#000000')
    const line = numParam(v, 'lineWidth', 2) * w / 1080
    c.beginPath()
    for (let i = 1; i < cols; i++) c.rect(x[i] - line / 2, top, line, height)
    for (let j = 1; j < rows; j++) c.rect(0, y[j] - line / 2, w, line)
    c.fill()
    c.restore()
  }
  if (strip) caption(c, w, h, top + height, v)
}

export function relayPainter(layer: (src: HTMLCanvasElement | null, box: Box) => Pict | null): Eb3Painter {
  return (work, c, box, item, v, tools) => {
    // 竖屏装入 16:9 原片时上下边缘可能落在 656.25 / 1263.75。
    // 对同一像素边界就近取整，避免向内各缩一行，导致机位换轨时微跳。
    const x = Math.round(box.x), y = Math.round(box.y)
    const main = layer(tools.snapshot('e11-relay', work), {
      x, y, w: Math.round(box.x + box.w) - x, h: Math.round(box.y + box.h) - y
    })
    if (!main) return
    const take = (key: string) => {
      const token = strParam(v, key, '')
      return token ? pictOf(tools.image(token)) : null
    }
    const tick = item.frameSec || 1 / 30
    const length = Math.max(1, Math.round((item.duration ?? 2.4) / tick))
    const frame = Math.min(length - 1, Math.floor(timeOf(item) / tick + .00001))
    c.save()
    c.setTransform(1, 0, 0, 1, 0, 0)
    paint(c, work.width, work.height, main, take('img'), take('img2'), v, frame, length)
    c.restore()
  }
}

export function relayThumb(c: Ctx, key: string, w: number, h: number) {
  if (key !== id) return false
  const ridge = (sky: string, far: string, near: string, shift: number) => {
    const canvas = document.createElement('canvas')
    canvas.width = w; canvas.height = h
    const g = canvas.getContext('2d')!
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    g.fillStyle = '#ffefbf'
    g.beginPath(); g.arc(w * (.8 - shift), h * .28, h * .14, 0, Math.PI * 2); g.fill()
    for (const [i, col] of [far, near].entries()) {
      g.fillStyle = col
      g.beginPath(); g.moveTo(0, h)
      for (let k = 0; k <= 11; k++) {
        const dy = .18 * Math.sin(k * .92 + 5 * shift + i * 2.4) + .055 * Math.sin(k * 4 + i * 2)
        g.lineTo(w * k / 11, h * (.47 + i * .25 + dy))
      }
      g.lineTo(w, h); g.fill()
    }
    return pictOf(canvas)!
  }
  c.save()
  paint(c, w, h, ridge('#8cc6c9', '#387480', '#143549', 0),
    ridge('#ffe4a0', '#d97843', '#8d3525', .5), null, { lineWidth: 8, lineAlpha: .45 }, 41, 72)
  c.restore()
  return true
}
