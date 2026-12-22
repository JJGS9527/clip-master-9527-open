import { E11_BEAT_EFFECT, E11_STYLES, e11Effect, e11Points, type E11Style } from '@kb/project-schema'
import { coverAt } from './fxAdHost'
import { effectFont, effectFontOptions } from './effectFonts'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { pictOf, timeOf, type Box, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'
import { E11_BEAT_ASSET, paintE11Beat, paintE11BeatThumb } from './fxE11Beat'
import { TRAILER_ASSETS, trailerPainters, trailerThumb } from './fxE11Trailers'
import { SCORE_ASSETS, scorePainters, scoreThumb } from './fxE11Scores'
import { MASK_ASSETS, maskPainters, maskThumb } from './fxE11Masks'

const ids = new Map(E11_STYLES.map(style => [e11Effect(style.mode), style]))
type Mode = E11Style['mode']
type Point = [number, number]
const countModes: Mode[] = ['shutter', 'mosaic', 'orbit', 'contact', 'diagonal', 'clone', 'grade', 'station']
const centeredModes: Mode[] = ['screen', 'mirror', 'cutcard', 'clone', 'pulse', 'memory']
const polygonModes: Mode[] = ['screen', 'mirror']
const optionalMatte: Mode[] = ['grade']
const plainModes: Mode[] = ['mosaic', 'orbit', 'screen', 'mirror', 'anchor', 'fill', 'clone', 'grade', 'memory', 'match', 'pulse']
const travelModes: Mode[] = ['mirror', 'screen', 'cutcard', 'clone', 'match']
const coloredModes: Mode[] = ['glyph', 'shutter', 'contact', 'diagonal', 'behind', 'cutcard', 'grade', 'ribbon', 'count', 'station', 'pulse']
const paperModes: Mode[] = ['glyph', 'contact', 'ribbon', 'count']
const otherImage = (style: E11Style): boolean => style.needs === 'alt' || style.needs === 'both'
const hasMatte = (style: E11Style): boolean => style.needs === 'matte' || style.needs === 'both' || optionalMatte.includes(style.mode)
const regularCopy = (style: E11Style): string => style.copy.replace('｜', '|')
const baseColor = (mode: Mode): string => mode === 'contact' ? '#f8f3e8' : '#0a0b10'
const textFont = (mode: Mode): string => ['shutter', 'behind', 'diagonal'].includes(mode) ? 'serif' : 'heavy'
const defaultSize = (mode: Mode): number => ['glyph', 'count', 'station', 'behind'].includes(mode) ? .15 : .060
const defaultCount = (mode: Mode): number => ({ mosaic: 7, shutter: 15, orbit: 5, contact: 4, diagonal: 4, clone: 5, grade: 8, station: 5 })[mode as string] ?? 5
const defaultY = (mode: Mode): number => ({ screen: .46, mirror: .46, cutcard: .48, memory: .43, pulse: .40, behind: .52 })[mode as string] ?? .5
const widthOf = (mode: Mode): number => ({ screen: .39, mirror: .43, memory: .46, cutcard: .59, clone: .78, pulse: .36, ribbon: .21, match: .41 })[mode as string] ?? .46
const canSize = (mode: Mode): boolean => centeredModes.includes(mode) || mode === 'ribbon' || mode === 'match'
const supportsBackground = (mode: Mode): boolean => paperModes.includes(mode) || ['mosaic', 'anchor', 'screen', 'mirror'].includes(mode)
const hasEdge = (mode: Mode): boolean => ['cutcard', 'screen', 'mirror', 'diagonal', 'contact', 'station'].includes(mode)
const paired = ['glyph', 'shutter', 'contact', 'diagonal', 'behind', 'cutcard']
const secondLine = { when: [{ key: 'flow', is: [true] }], whenAny: ['|', '｜', '\n'].map(has => ({ key: 'text', has })) }

export const E11_IDS = new Set([...ids.keys(), E11_BEAT_EFFECT, ...TRAILER_ASSETS.map(a => a.id), ...MASK_ASSETS.map(a => a.id), ...SCORE_ASSETS.map(a => a.id)])
const coreAssets: EffectAssetDef[] = [...ids].map(([id, style]) => {
  const { mode } = style
  const standardWindow = polygonModes.includes(mode) ? { when: [{ key: 'points', is: [''] }] } : {}
  const skipEnter = ({ fill: 'solidStart', ribbon: 'fixedBand', mirror: 'windowOnly' } as Partial<Record<Mode, string>>)[mode]
  return {
    id, name: style.component, category: 'editor11', durationFrames: 108,
    params: [
      ...(otherImage(style) ? [P.image('img', '第二镜头素材')] : []),
      ...(mode === 'contact' ? ['img2','img3'].map((key, i) => ({
        ...P.image(key, '印样角度 ' + (i + 3)), when: [{ key: 'holdSheet', is: [true] }]
      })) : []),
      ...(hasMatte(style) ? [P.image('matte', '透明前景素材（Alpha）')] : []),
      ...(!plainModes.includes(mode) ? [
        P.text('text', '标题|副行', regularCopy(style)),
        { ...P.pick('font', '标题字体', textFont(mode), effectFontOptions()), when: [{ key: 'text', not: [''] }] },
        { ...P.num('size', '标题字号／短边', defaultSize(mode), .025, .42, .005), when: [{ key: 'text', not: [''] }] },
        { ...P.num('textY', '标题纵向偏移', 0, -.25, .25, .01), when: [{ key: 'text', not: [''] }] },
        ...(['shutter','diagonal','cutcard','ribbon'].includes(mode) ? [
          { ...P.num('labelShade', '字后渐暗强度', 0, 0, .95, .01), when: [{ key: 'text', not: [''] }] },
          { ...P.color('shadeColor', '字后渐暗颜色', '#100e10'), when: [{ key: 'labelShade', not: [0] }, { key: 'text', not: [''] }] }
        ] : []),
        ...(mode !== 'ribbon' ? [{ ...P.flag('flow', mode === 'behind' ? '标题分列避让人物' :
          mode === 'count' ? '倒数章牌推进' : mode === 'station' ? '压暗底片突出站名' : '按字号排开主副行', false),
          when: [{ key: 'text', not: [''] }],
          ...(mode === 'cutcard' ? { whenAny: secondLine.whenAny } : {}) }] : []),
        ...(paired.includes(mode) ? [
          { ...P.num('subScale', '副行相对字号', .32, .14, .7, .01), ...secondLine },
          { ...P.num('lineGap', '两行净距／主字号', .16, .04, .65, .01), ...secondLine }
        ] : []),
        ...(mode === 'behind' ? [
          { ...P.num('subjectX', '人物中线／画宽', .5, .18, .82, .005), when: [{ key: 'flow', is: [true] }, { key: 'text', not: [''] }] },
          { ...P.num('subjectGap', '人物留空／画宽', .075, 0, .23, .005), when: [{ key: 'flow', is: [true] }, { key: 'text', not: [''] }] }
        ] : []),
      ] : []),
      ...(coloredModes.includes(mode) ? [P.color('ink', '文字或图形颜色', style.color)] : []),
      ...(supportsBackground(mode) ? [{ ...P.color('bg', '画布底色', baseColor(mode)),
        ...(mode === 'anchor' ? { when: [{ key: 'introDim', not: [0] }] } :
          mode === 'mirror' ? { when: [{ key: 'windowOnly', is: [false] }] } : {}) }] : []),
      { ...P.num('enter', '入场／变化时间', style.enter, .10, 4, .01, '秒', 'anim'),
        ...(skipEnter ? { when: [{ key: skipEnter, is: [false] }] } : {}) },
      P.num('exit', '结尾融回时间', .15, 0, mode === 'clone' || mode === 'grade' ? 2.4 : .85, .01, '秒', 'anim'),
      ...(countModes.includes(mode) ? [{ ...P.num('count', '格、条、复制体数量', defaultCount(mode), mode === 'clone' ? 1 : 2, mode === 'shutter' ? 24 : 12, 1),
        ...(mode === 'contact' ? { when: [{ key: 'holdSheet', is: [false] }] } : {}) }] : []),
      ...(centeredModes.includes(mode) ? [
        { ...P.num('x', '中心横向位置', .5, .12, .88, .01), ...standardWindow },
        { ...P.num('y', '中心纵向位置', defaultY(mode), .12, .88, .01), ...standardWindow },
      ] : []),
      ...(canSize(mode) ? [{ ...P.num('width', '窗口、主体或遮挡宽度', widthOf(mode), .10, .91, .01), ...standardWindow }] : []),
      ...(polygonModes.includes(mode) ? [P.text('points', '窗口顶点（x,y|x,y|…，0–1）', '')] : []),
      ...(polygonModes.includes(mode) ? [{ ...P.flag('matchedFov', '展开时匹配满幅取景', false),
        ...(mode === 'mirror' ? { when: [{ key: 'windowOnly', is: [false] }] } : {}) }] : []),
      ...(travelModes.includes(mode) ? [{ ...P.pick('direction', '运动方向', 'right', [['right', '向右'], ['left', '向左']]),
        ...(mode === 'mirror' ? { when: [{ key: 'windowOnly', is: [false] }] } : {}) }] : []),
      ...(hasEdge(mode) ? [P.num('edge', '框线或分隔线粗细／短边', .008, .001, .045, .001)] : []),
      ...(['memory', 'grade', 'pulse', 'behind'].includes(mode) ? [P.num('strength', '调色、辉光或压暗强度', .62, .06, 1, .02)] : []),
      ...(mode === 'mosaic' ? [P.flag('reverse', '反向散成方格', false)] : []),
      ...(mode === 'clone' ? [P.num('drift', '整队横向移动距离／画宽', 0, 0, .4, .01)] : []),
      ...(mode === 'grade' ? [P.num('hueBeat', '色栅并齐后换色周期（0 保持分色）', 0, 0, 2.4, .01, '秒', 'anim')] : []),
      ...(mode === 'ribbon' ? [P.flag('fixedBand', '固定窄幅（用于同段连切）', false)] : []),
      ...(mode === 'anchor' ? [P.num('introDim', '首帧背景压暗量', .25, 0, .8, .01)] : []),
      ...(mode === 'fill' ? [P.flag('solidStart', '首帧完整换景（用于轮廓内快切）', false)] : []),
      ...(mode === 'glyph' ? [P.flag('holdGlyph', '画面始终留在字内', false)] : []),
      ...(mode === 'contact' ? [P.flag('holdSheet', '留在整张相纸', false)] : []),
      ...(mode === 'mirror' ? [P.flag('windowOnly', '固定镜框，只换镜内', false)] : []),
      ...(mode === 'count' ? [P.flag('chapterOnly', '显示当前章节号', false)] : []),
      ...(mode === 'station' ? [P.flag('edgeLabels', '侧边路牌排版', false)] : []),
      ...(mode === 'pulse' ? [P.flag('localLight', '仅从光源周围亮起', false)] : []),
    ],
  }
})
export const E11_ASSETS = [...coreAssets, E11_BEAT_ASSET, ...TRAILER_ASSETS, ...MASK_ASSETS, ...SCORE_ASSETS]

function layer(source: HTMLCanvasElement | null, box: Box): Pict | null {
  if (!source) return null
  const x = Math.max(0, Math.ceil(box.x))
  const y = Math.max(0, Math.ceil(box.y))
  const w = Math.min(source.width, Math.floor(box.x + box.w)) - x
  const h = Math.min(source.height, Math.floor(box.y + box.h)) - y
  if (w <= 0 || h <= 0 || (x === 0 && y === 0 && w === source.width && h === source.height)) return pictOf(source)
  const crop = document.createElement('canvas')
  crop.width = w
  crop.height = h
  crop.getContext('2d')!.drawImage(source, x, y, w, h, 0, 0, w, h)
  return pictOf(crop)
}

let alphaCanvas: HTMLCanvasElement | undefined
let maskCanvas: HTMLCanvasElement | undefined
function compose(c: Ctx, w: number, h: number, style: E11Style, v: MotionValues, elapsed: number, duration: number,
  hero: Pict | null, second: Pict | null, matte: Pict | null, prints: Pict[] = []): void {
  const { mode } = style
  const alt = second ?? hero
  const short = Math.min(w, h), tall = h > w
  const n = (key: string, fallback: number) => numParam(v, key, fallback)
  const s = (key: string, fallback: string) => strParam(v, key, fallback)
  const p = clamp(elapsed / Math.min(Math.max(.10, n('enter', style.enter)), duration * .92))
  const ease = E.io2(p)
  const exit = Math.min(n('exit', .15), duration * .3)
  const opacity = exit > 0 ? clamp((duration - elapsed) / exit) : 1
  const bg = s('bg', baseColor(mode)), ink = s('ink', style.color), dir = s('direction', 'right') === 'right' ? 1 : -1
  const total = Math.round(n('count', defaultCount(mode)))
  const fw = n('width', widthOf(mode)), cx = w * n('x', .5), cy = h * n('y', defaultY(mode))
  const edge = short * n('edge', .008), strength = n('strength', .62)
  const [title, note] = s('text', regularCopy(style)).split(/[|｜\n]/, 2)
  const fontKey = s('font', textFont(mode)), fs = short * n('size', defaultSize(mode)), ty = h * n('textY', 0)
  const bounds = { x: 0, y: 0, w, h }
  const area = (x: number, y: number, ww: number, hh: number): Box => ({ x, y, w: ww, h: hh })
  const fill = (color: string, r = bounds): void => {
    c.fillStyle = color
    c.fillRect(r.x, r.y, r.w, r.h)
  }
  const fade = (value: number, draw: () => void): void => {
    c.save()
    c.globalAlpha *= clamp(value)
    draw()
    c.restore()
  }
  const clip = (shape: () => void, draw: () => void): void => {
    c.save()
    c.beginPath()
    shape()
    c.clip()
    draw()
    c.restore()
  }
  const rectangle = ({ x, y, w: ww, h: hh }: Box, radius = 0): void => {
    c.roundRect(x, y, ww, hh, Math.max(0, Math.min(radius, ww / 2, hh / 2)))
  }
  const poly = (points: Point[]): void => {
    points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y))
    c.closePath()
  }
  const picture = (asset: Pict | null, r = bounds, zoom = 1, contain = false, ctx: Ctx = c): void => {
    if (asset) coverAt(ctx, asset.img, asset.iw, asset.ih, r.x, r.y, r.w, r.h, .5, .5, zoom, contain)
  }
  const window = (asset: Pict | null, r: Box, radius = 0, fit = false): void => clip(() => rectangle(r, radius), () => picture(asset, r, 1, fit))
  const text = (word: string | undefined, x: number, y: number, size: number, width: number, color = ink,
    align: CanvasTextAlign = 'center', ctx: Ctx = c): void => {
    if (!word) return
    ctx.font = effectFont(fontKey, size)
    ctx.textBaseline = 'middle'
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.fillText(word, x, y + ty, width)
  }
  // 老工程沿用原字距。新排版测量完整文案后等比缩放，副行按实际字号排，字腔逐字打开时不重新居中。
  const fitText = (word: string, size: number, width: number) => {
    c.font = effectFont(fontKey, size)
    return size * Math.min(1, width / Math.max(1, c.measureText(word).width))
  }
  const subScale = n('subScale', .32), lineGap = n('lineGap', .16)
  const shade = (y: number, band?: number): void => {
    const amount = n('labelShade', 0)
    if ((!title && !note) || !amount) return
    const color = s('shadeColor', '#100e10')
    const middle = y * h + ty
    const depth = Math.max(short * .22, fs * 2.25)
    const g = band ? c.createLinearGradient(0, 0, w, 0) : c.createLinearGradient(0, middle - depth, 0, middle + depth)
    g.addColorStop(0, band ? color : '#0000')
    g.addColorStop(band ? .42 : .5, band ? '#0000' : color)
    if (band) g.addColorStop(.58, '#0000')
    g.addColorStop(1, band ? color : '#0000')
    fade(amount, () => {
      c.fillStyle = g
      c.fillRect(0, band ? (h - band) / 2 : 0, w, band ?? h)
    })
  }
  const caption = (y: number, color = ink): void => {
    shade(y)
    if (v.flow === true) {
      const center = mode === 'behind' ? w * n('subjectX', .5) : w * .5
      const pad = w * .065
      const gap = w * n('subjectGap', .075) * .5
      const words = (title || '').trim().split(/\s+/)
      const units = words.length > 1 ? words : Array.from(words[0])
      const split = mode === 'behind' && units.length > 1
      const mid = Math.ceil(units.length / 2)
      const joiner = words.length > 1 && /[a-z]/i.test(title) ? ' ' : ''
      const left = split ? units.slice(0, mid).join(joiner) : title
      const right = split ? units.slice(mid).join(joiner) : ''
      const roomL = split ? center - gap - pad : w - 2 * pad
      const roomR = w - center - gap - pad
      const maxH = h * (mode === 'contact' ? .136 : mode === 'diagonal' ? .17 : .64)
      const cap = Math.min(fs, maxH / (note ? 1 + subScale + lineGap : 1))
      const size = Math.min(fitText(left, cap, roomL), fitText(right, cap, roomR))
      c.font = effectFont(fontKey, size)
      const subWidth = split ? Math.max(1, c.measureText(left).width) : roomL
      const small = note ? fitText(note, size * subScale, subWidth) : 0
      const extra = note ? size * lineGap + small : 0
      const baseline = Math.max(h * .055 + size / 2, Math.min(h * .96 - size / 2 - extra,
        y * h + ty - (mode === 'behind' ? 0 : extra / 2))) - ty
      if (split) {
        text(left, center - gap, baseline, size, roomL, color, 'right')
        text(right, center + gap, baseline, size, roomR, color, 'left')
      } else text(left, w * .5, baseline, size, roomL, color)
      if (note) {
        const x = split ? center - gap - subWidth : w * .5
        text(note, x, baseline + (size + small) / 2 + size * lineGap, small,
          subWidth, color, split ? 'left' : 'center')
      }
      return
    }
    text(title, w / 2, h * y, fs, w * .84, color)
    text(note, w / 2, h * y + short * .057, fs * .53, w * .77, color)
  }
  const alpha = (paint: (g: Ctx) => void, mask: (g: Ctx) => void): void => {
    const buffer = alphaCanvas ??= document.createElement('canvas')
    const maskBuffer = maskCanvas ??= document.createElement('canvas')
    if (buffer.width !== w) buffer.width = w
    if (buffer.height !== h) buffer.height = h
    if (maskBuffer.width !== w) maskBuffer.width = w
    if (maskBuffer.height !== h) maskBuffer.height = h
    const g = buffer.getContext('2d')!
    const m = maskBuffer.getContext('2d')!
    m.clearRect(0, 0, w, h)
    m.save()
    mask(m)
    m.restore()
    g.clearRect(0, 0, w, h)
    g.save()
    paint(g)
    g.globalCompositeOperation = 'destination-in'
    g.drawImage(maskBuffer, 0, 0)
    g.restore()
    c.drawImage(buffer, 0, 0)
  }
  const glow = (x: number, y: number, radius: number, amount: number): void => fade(amount, () => {
    const g = c.createRadialGradient(x, y, 0, x, y, radius)
    g.addColorStop(0, ink)
    g.addColorStop(1, '#0000')
    c.fillStyle = g
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  })
  const stroke = (shape: () => void): void => {
    c.beginPath()
    shape()
    c.lineWidth = edge
    c.strokeStyle = coloredModes.includes(mode) ? ink : '#ece8d985'
    c.stroke()
  }

  fade(opacity, () => {
    switch (mode) {
      case 'glyph': {
        fill(bg)
        const chars = Array.from(title || '')
        const visible = Math.min(chars.length, 1 + Math.floor(p * 1.34 * chars.length))
        if (v.flow === true) {
          const size = fitText(title, Math.min(h * .43, fs * 1.42), w * .86)
          c.font = effectFont(fontKey, size)
          const width = c.measureText(title).width
          const small = size * subScale
          const y = Math.min(h * .94 - size * (.5 + lineGap) - small, h * .46 + ty) - ty
          alpha(g => picture(hero, bounds, 1.04, false, g), g =>
            text(chars.slice(0, visible).join(''), (w - width) / 2, y, size, w * .86, 'white', 'left', g))
          fade(clamp((p - .35) * 4), () => text(note, w * .5, y + (size + small) / 2 + size * lineGap, small, w * .76))
        } else {
          alpha(g => picture(hero, bounds, 1.04, false, g), g =>
            text(chars.slice(0, visible).join(''), w * .5, h * .48, fs * 1.42, w * .86, 'white', 'center', g))
          fade(clamp((p - .58) * 3), () => text(note, w * .5, h * .65, fs * .31, w * .76))
        }
        if (v.holdGlyph !== true) fade(clamp((p - .80) * 5), () => picture(hero))
        break
      }
      case 'shutter': {
        const cell = w / total
        for (let i = 0; i < total; i++) {
          const a = E.out3(clamp((p - (i % 2) * .14 - Math.abs(i - total / 2) / total * .43) * 2.2))
          if (!a) continue
          const gap = cell * (1 - p) * .13
          const r = area(i * cell + gap / 2, h * (.5 - a / 2), cell - gap + .7, h * a)
          clip(() => rectangle(r, cell * .39 * (1 - p)), () => picture(alt))
        }
        fade(v.flow === true ? clamp((1 - p) * 4) : clamp(1.5 - p * 1.5), () => caption(.47))
        break
      }
      case 'mosaic': {
        fade(.97, () => fill(bg))
        const phase = v.reverse === true ? 1 - p : p
        const cols = total, rows = Math.max(3, Math.round(total * h / w))
        const ww = w / cols, hh = h / rows
        for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
          const lag = ((col * 13 + row * 17 + 3) % 23) / 23 * .72
          const u = E.out3(clamp((phase - lag) * 3.6))
          if (u > 0) clip(() => rectangle(area((col + (1 - u) / 2) * ww, (row + (1 - u) / 2) * hh, ww * u + .6, hh * u + .6)),
            () => picture(alt))
        }
        fade(clamp((phase - .93) * 15), () => picture(alt))
        break
      }
      case 'orbit': {
        const radius = Math.min(w / (total + 1) * .49, h * .145)
        for (let i = 0; i < 3 * total; i++) {
          const x = w / 2 + (i % total - (total - 1) / 2) * radius * 2.14
          const y = h * .50 + (Math.floor(i / total) - 1) * radius * 2.14
          const rr = radius * E.out3(clamp((p - (i + 1) / (3 * total) * .62) * 4))
          if (rr > 1) clip(() => c.arc(x, y, rr, 0, Math.PI * 2), () => picture(alt, area(x - radius, y - radius, radius * 2, radius * 2)))
        }
        const open = Math.hypot(w, h) * .55 * E.io2(clamp((p - .72) / .28))
        clip(() => c.arc(w * .5, h * .50, open, 0, Math.PI * 2), () => picture(alt))
        break
      }
      case 'contact': {
        fill(bg)
        if (v.holdSheet === true) {
          const items = [hero, alt, ...prints].filter((item): item is Pict => Boolean(item))
          const gutter = Math.min(edge, w * .025)
          const split = w * .58
          const height = h * .73
          const stack = height / Math.max(1, items.length - 1)
          const left = w * .055
          const top = h * .08
          const paperFrame = (item: Pict, r: Box): void => {
            fill('#241d19', r)
            window(item, area(r.x + 1, r.y + 1, r.w - 2, r.h - 2))
          }
          items.forEach((item, i) => {
            const r = i === 0 ? area(left, top, split - left - gutter, height) :
              area(split, top + (i - 1) * stack, w * .945 - split, stack - gutter)
            fade(E.out3(clamp((p - i * .15) * 3.8)), () => paperFrame(item, r))
          })
          caption(.898)
          break
        }
        const rows = tall ? 5 : 3
        const ww = w * .91 / total, hh = h * .76 / rows
        for (let i = 0; i < rows * total; i++) {
          const box = area(w * .045 + (i % total) * ww, h * .055 + Math.floor(i / total) * hh, Math.max(1, ww - edge), Math.max(1, hh - edge))
          const a = clamp((p - i / (total * rows) * .72) * 5)
          fade(a, () => window(i % 3 === 0 ? hero : alt, box))
        }
        caption(.884)
        const k = E.io2(clamp((p - .74) / .26))
        if (k > 0) window(alt, area(w * .50 * (1 - k), h * .37 * (1 - k), ww + (w - ww) * k, hh + (h - hh) * k))
        break
      }
      case 'diagonal': {
        const step = h / total
        for (let i = 0; i < total; i++) {
          const a = E.out3(clamp((p - i / total * .54) * 3.1))
          if (!a) continue
          const y = i * step - h * .19
          const x = i % 2 ? w * (1 - a) : -w * (1 - a)
          const points: Point[] = [[x, y], [x + w, y + h * .38], [x + w, y + h * .38 + step], [x, y + step]]
          clip(() => poly(points), () => picture(alt))
        }
        fade(clamp((p - .52) * 4), () => {
          const center = area(w * .23, h * .20, w * .54, h * .58)
          window(alt, center, edge)
          stroke(() => rectangle(center, edge))
          caption(.86)
        })
        break
      }
      case 'screen':
      case 'mirror': {
        const shortWidth = w * fw
        const hh = Math.min(h * .63, shortWidth * (mode === 'screen' ? .60 : .72))
        const points = e11Points(s('points', ''))
        const defaultBox = area(cx - shortWidth / 2, cy - hh / 2, shortWidth, hh)
        const anchorX = points.length ? points.reduce((sum, point) => sum + point[0] * w, 0) / points.length : cx
        const anchorY = points.length ? points.reduce((sum, point) => sum + point[1] * h, 0) / points.length : cy
        const open = v.windowOnly === true ? 0 : E.io2(clamp((p - .45) / .55))
        const zoom = 1 + open * 4.6
        const dx = (w * .5 - anchorX + dir * short * .08 * Math.sin(Math.PI * open)) * open
        const dy = (h * .5 - anchorY) * open
        const matchWindow = v.matchedFov === true
        const originalXs = points.map(([x]) => x * w), originalYs = points.map(([, y]) => y * h)
        const initialX = points.length ? Math.min(...originalXs) : defaultBox.x
        const initialY = points.length ? Math.min(...originalYs) : defaultBox.y
        const initialW = points.length ? Math.max(...originalXs) - initialX : defaultBox.w
        const initialH = points.length ? Math.max(...originalYs) - initialY : defaultBox.h
        const shift = Math.sin(Math.PI * open) * dir * short * .05
        const matched = area(initialX * (1 - open) + shift, initialY * (1 - open),
          initialW * (1 - open) + w * open, initialH * (1 - open) + h * open)
        const mapped = points.map(([x, y]): Point => matchWindow
          ? [matched.x + (x * w - initialX) / initialW * matched.w, matched.y + (y * h - initialY) / initialH * matched.h]
          : [anchorX + (x * w - anchorX) * zoom + dx, anchorY + (y * h - anchorY) * zoom + dy])
        const xs = mapped.map(point => point[0]), ys = mapped.map(point => point[1])
        const windowArea = matchWindow ? matched : mapped.length
          ? area(Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
          : area(cx - defaultBox.w * zoom / 2 + dx, cy - defaultBox.h * zoom / 2 + dy, defaultBox.w * zoom, defaultBox.h * zoom)
        const shape = (): void => {
          if (mapped.length) poly(mapped)
          else rectangle(windowArea, short * (mode === 'screen' ? .012 : .12) * (matchWindow ? 1 - open : zoom))
        }
        fade(Math.sin(Math.PI * open) * .22, () => fill(bg))
        clip(shape, () => picture(alt, windowArea))
        fade(1 - open, () => stroke(shape))
        if (v.windowOnly !== true) fade(clamp((p - .89) * 9.1), () => picture(alt))
        break
      }
      case 'anchor': {
        fade((1 - ease) * n('introDim', .25), () => fill(bg))
        picture(matte)
        break
      }
      case 'fill': {
        fade(v.solidStart === true ? 1 : E.out3(p), () => alpha(g => picture(alt, bounds, 1, false, g), g => picture(matte, bounds, 1, false, g)))
        break
      }
      case 'behind': {
        fade(strength * .32 * ease, () => fill('#080a10'))
        fade(E.out3(p), () => caption(.52 + (1 - ease) * .065))
        picture(matte)
        break
      }
      case 'cutcard': {
        const ww = w * fw * (.62 + .38 * E.out3(p))
        const hh = h * .87 * (.62 + .38 * E.out3(p))
        const r = area(cx - ww / 2 - dir * w * (1 - ease) * .31, cy - hh / 2, ww, hh)
        fade(ease * 1.8, () => {
          alpha(g => {
            g.fillStyle = ink
            g.fillRect(0, 0, w, h)
          }, g => {
            for (const [x, y] of [[-1,0], [1,0], [0,-1], [0,1], [-.7,-.7], [.7,-.7], [-.7,.7], [.7,.7]]) {
              picture(matte, area(r.x + x * edge, r.y + y * edge, r.w, r.h), 1, true, g)
            }
          })
          picture(matte, r, 1, true)
        })
        fade(ease, () => caption(.84))
        break
      }
      case 'clone': {
        const ww = w * fw, hh = h * fw
        const drift = n('drift', 0)
        const travel = dir * w * drift * (elapsed / Math.max(.10, duration) - .5)
        for (let i = total - 1; i >= 0; i--) {
          const u = E.out3(clamp(Math.min(p, opacity) * total - i))
          const offset = (i - (total - 1) / 2) / total
          const move = dir * offset * w * fw
          fade(u, () => picture(matte, area(cx - ww / 2 + move * u + travel, cy - hh / 2 - Math.abs(offset) * h * .21, ww, hh), 1, true))
        }
        break
      }
      case 'grade': {
        const hueBeat = n('hueBeat', 0)
        if (hueBeat > 0 && p >= .88) {
          const openAt = Math.min(Math.max(.10, n('enter', style.enter)), duration * .92) * .88
          const palette = [162, 260, 37, 110, 315, 194]
          const hue = palette[Math.floor(Math.max(0, elapsed - openAt) / hueBeat) % palette.length]
          clip(() => rectangle(area(0, 0, w, h * (matte ? 1 : .74))), () => {
            c.filter = 'hue-rotate(' + hue + 'deg) saturate(' + (1 + strength * 1.75) + ')'
            picture(hero)
            c.filter = 'none'
          })
          picture(matte)
          break
        }
        for (let i = 0; i < total; i++) {
          const a = E.out3(clamp((p - i / total * .70) * 5))
          const r = area(i * w / total, 0, w / total * a + .5, h * (matte ? 1 : .74))
          if (!a) continue
          clip(() => rectangle(r), () => {
            c.filter = 'hue-rotate(' + ((i + 1) * 265 / total) + 'deg) saturate(' + (1 + strength * 1.75) + ')'
            picture(hero)
            c.filter = 'none'
            c.globalCompositeOperation = 'screen'
            fade(.18 * strength * a, () => fill(ink))
          })
        }
        picture(matte)
        break
      }
      case 'ribbon': {
        fill(bg)
        const squeeze = v.fixedBand === true ? 1 : E.out3(p)
        const hh = h * (1 - (1 - fw) * squeeze)
        clip(() => rectangle(area(0, (h - hh) / 2, w, hh)), () => picture(hero))
        fade(v.fixedBand === true ? 1 : ease, () => {
          shade(.5, hh)
          text(title, w * .06, h * .50, Math.min(fs, hh * .44), w * .41, ink, 'left')
          text(note, w * .94, h * .50, Math.min(fs, hh * .44), w * .41, ink, 'right')
        })
        break
      }
      case 'count': {
        fill(bg)
        if (v.flow === true) {
          fade(.23, () => picture(hero, bounds, 1 + .08 * ease))
        }
        if (v.chapterOnly === true) {
          const pull = v.flow === true ? (1 - E.out3(p)) * .10 : 0
          text(title, w * (.29 - pull), h * .49, fs * 1.65, w * .27)
          text(note, w * (.66 + pull), h * .51, fs * .63, w * .40)
          fade(clamp((p - .82) / .18), () => picture(hero))
        } else if (p < .76) {
          const active = Math.min(2, Math.floor(p / .25))
          for (let i = 0; i < 3; i++) text(String(3 - i), w * (.29 + i * .21), h * .51, fs * (active === i ? 1.65 : .65), w * .2, active === i ? ink : '#596168')
          text(title, w * .5, h * .27, fs * .50, w * .8)
        } else {
          text(note || title, w * .5, h * .50, fs * 1.36, w * .84)
          fade(clamp((p - .91) * 11.12), () => picture(hero))
        }
        break
      }
      case 'station': {
        fade(v.flow === true ? .44 + (1 - ease) * .2 : (1 - ease) * .48, () => fill('#130b0a'))
        for (let i = 1; i < total; i++) {
          const a = clamp((p - i / total * .44) * 2.8)
          const xx = i * w / total, yy = i * h / total
          fade(a * .64, () => {
            fill(ink, area(xx, 0, edge * .52, h))
            fill(ink, area(0, yy, w, edge * .52))
          })
          if (i % 2 && a > 0) clip(() => rectangle(area(xx, yy - h / total, w / total * a, h / total)), () => picture(alt))
        }
        if (v.edgeLabels === true) {
          fade(.84, () => fill('#130b0a', area(0, 0, w * .20, h)))
          text(title, w * .035, h * .30, fs * .63, w * .145, ink, 'left')
          text(note, w * .035, h * .68, fs * .40, w * .145, ink, 'left')
        } else {
          text(title, w / 2, h * (.47 - .31 * ease), fs * (1.2 - .55 * ease), w * .80)
          text(note, w * .91, h * .85, fs * .35, w * .42, ink, 'right')
        }
        break
      }
      case 'memory': {
        const rise = Math.min(n('enter', style.enter) * .44, duration * .54)
        const end = Math.min(n('enter', style.enter) * 1.65, duration)
        const release = Math.min(Math.max(.04, n('exit', .15)), end - rise)
        const pulse = E.out3(clamp(elapsed / rise)) * clamp((end - elapsed) / release)
        const ww = w * fw * (.85 + .15 * ease), hh = Math.min(h * .54, ww * .69)
        fade(pulse * .96, () => {
          const r = area(cx - ww / 2, cy - hh / 2 + short * (1 - ease) * .03, ww, hh)
          fill('#e8e4d8', area(r.x - short * .007, r.y - short * .007, r.w + short * .014, r.h + short * .014))
          c.filter = 'grayscale(' + strength + ') contrast(1.12)'
          window(alt, r)
        })
        break
      }
      case 'match': {
        const x = dir > 0 ? (w + short * fw) * ease - short * fw : w - (w + short * fw) * ease
        const reveal = dir > 0 ? area(0, 0, Math.max(0, x), h) : area(x + short * fw, 0, Math.max(0, w - x - short * fw), h)
        clip(() => rectangle(reveal), () => picture(alt))
        fade(Math.sin(p * Math.PI), () => {
          const g = c.createLinearGradient(x, 0, x + short * fw, 0)
          g.addColorStop(0, '#15151b00')
          g.addColorStop(.36, '#15151bed')
          g.addColorStop(.64, '#15151bfd')
          g.addColorStop(1, '#15151b00')
          c.fillStyle = g
          c.fillRect(x, 0, short * fw, h)
        })
        break
      }
      case 'pulse': {
        if (v.localLight === true) {
          const spread = short * fw + Math.hypot(w, h) * E.io2(clamp((p - .55) / .45))
          const boundary = short * .16
          const ratio = clamp(1 - boundary / spread)
          fade(E.out3(clamp((p - .18) / .37)), () =>
            alpha(g => picture(alt, bounds, 1, false, g), g => {
              const light = g.createRadialGradient(cx, cy, 0, cx, cy, spread)
              light.addColorStop(0, '#fff')
              light.addColorStop(ratio, '#fff')
              light.addColorStop(1, '#fff0')
              g.fillStyle = light
              g.fillRect(0, 0, w, h)
            }))
        } else fade(clamp((p - .37) * 2.15), () => picture(alt))
        const a = Math.sin(Math.PI * p) ** 8
        c.globalCompositeOperation = 'screen'
        glow(cx, cy, short * fw, a * strength)
        break
      }
    }
  })
}

const corePainters: Record<string, Eb3Painter> = Object.fromEntries([...ids].map(([id, style]) => [
  id, ((work, c, sourceBox, item, v, tools) => {
    const hero = layer(tools.snapshot('e11-host', work), sourceBox)
    const img = strParam(v, 'img', '')
    const foreground = strParam(v, 'matte', '')
    const second = img ? pictOf(tools.image(img)) : null
    const matte = foreground ? pictOf(tools.image(foreground)) : null
    const prints = style.mode === 'contact' ? ['img2','img3'].flatMap(key => {
      const value = strParam(v, key, '')
      const picture = value ? pictOf(tools.image(value)) : null
      return picture ? [picture] : []
    }) : []
    c.setTransform(1, 0, 0, 1, 0, 0)
    compose(c, work.width, work.height, style, v, timeOf(item), item.duration ?? 3.6, hero, second, matte, prints)
  }) satisfies Eb3Painter,
]))
export const E11_PAINTERS = { ...corePainters, [E11_BEAT_EFFECT]: paintE11Beat, ...trailerPainters(layer), ...maskPainters(layer), ...scorePainters(layer) }

export function paintE11Thumb(c: Ctx, id: string, w: number, h: number): boolean {
  if (trailerThumb(c, id, w, h) || maskThumb(c, id, w, h) || scoreThumb(c, id, w, h)) return true
  if (id === E11_BEAT_EFFECT) { paintE11BeatThumb(c, w, h); return true }
  const style = ids.get(id)
  if (!style) return false
  const scene = document.createElement('canvas')
  scene.width = w
  scene.height = h
  const g = scene.getContext('2d')!
  const gradient = g.createLinearGradient(w * .30, h, w * .66, 0)
  gradient.addColorStop(0, '#224d5b')
  gradient.addColorStop(.51, '#c37354')
  gradient.addColorStop(1, '#1c303f')
  g.fillStyle = gradient
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#163a46'
  g.beginPath()
  g.moveTo(0, h * .92)
  g.lineTo(w * .32, h * .54)
  g.lineTo(w * .70, h * .88)
  g.lineTo(w, h * .46)
  g.lineTo(w, h)
  g.lineTo(0, h)
  g.fill()
  const sample = { img: scene, iw: w, ih: h }
  const front = document.createElement('canvas')
  front.width = w
  front.height = h
  const foreground = front.getContext('2d')!
  foreground.fillStyle = '#272c34'
  foreground.beginPath()
  foreground.ellipse(w * .5, h * .39, h * .093, h * .133, 0, 0, Math.PI * 2)
  foreground.fill()
  foreground.fillRect(w * .5 - h * .15, h * .48, h * .30, h * .39)
  c.drawImage(scene, 0, 0)
  compose(c, w, h, style, {}, style.enter * .57, style.enter + style.hold, sample, sample, { img: front, iw: w, ih: h })
  return true
}
