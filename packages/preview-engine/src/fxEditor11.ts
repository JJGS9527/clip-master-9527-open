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
import { STORY_ASSETS, storyPainters, storyThumb } from './fxFrameStories'
import { RELAY_ASSET, relayPainter, relayThumb } from './fxE11Relay'
import { developLayer, sceneTone } from './fxE11Palette'
import { contactLayout } from './fxE11Contact'
import { castTitle, driveGlass } from './fxE11Phrases'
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
const contactKeys = Array.from({ length: 10 }, (_, i) => 'img' + (i + 2))
const sideWindows = { when: [{ key: 'treatment', not: ['classic'] }], whenAny: ['img2', 'img3'].map(key => ({ key, not: [''] })) }
const paired = ['glyph', 'shutter', 'contact', 'diagonal', 'behind', 'cutcard']
const secondLine = { when: [{ key: 'flow', is: [true] }], whenAny: ['|', '｜', '\n'].map(has => ({ key: 'text', has })) }

export const E11_IDS = new Set([...ids.keys(), ...STORY_ASSETS.map(s=>s.id), RELAY_ASSET.id, E11_BEAT_EFFECT, ...TRAILER_ASSETS.map(a => a.id), ...MASK_ASSETS.map(a => a.id), ...SCORE_ASSETS.map(a => a.id)])
const coreAssets: EffectAssetDef[] = [...ids].map(([id, style]) => {
  const { mode } = style
  const standardWindow = polygonModes.includes(mode) ? { when: [{ key: 'points', is: [''] }] } : {}
  const skipEnter = ({ fill: 'solidStart', ribbon: 'fixedBand', mirror: 'windowOnly' } as Partial<Record<Mode, string>>)[mode]
  return {
    id, name: style.component, category: 'editor11', durationFrames: 108,
    params: [
      sceneTone(),
      ...(otherImage(style) ? [P.image('img', '第二镜头素材')] : []),
      ...(mode === 'contact' ? contactKeys.map((key, i) => ({
        ...P.image(key, '印样角度 ' + (i + 3)), ...(i < 2
          ? { whenAny: [{ key: 'holdSheet', is: [true] }, { key: 'treatment', not: ['classic'] }] }
          : { when: [{ key: 'holdSheet', is: [false] }, { key: 'treatment', not: ['classic'] }] })
      })) : []),
      ...(mode === 'ribbon' ? [
        { ...P.num('bandTravel', '中幅横移速度／画宽每秒', 0, -.2, .2, .001), when: [{ key: 'treatment', not: ['classic'] }] },
        { ...P.image('img2', '上侧连续风景'), when: [{ key: 'treatment', not: ['classic'] }] },
        { ...P.image('img3', '下侧连续风景'), when: [{ key: 'treatment', not: ['classic'] }] },
        { ...P.num('sideLight', '上下副窗亮度', .72, .12, 1, .01), ...sideWindows },
        { ...P.num('sideGap', '副窗间距／画高', .012, 0, .065, .001), ...sideWindows },
        { ...P.num('upperY', '上窗取景纵轴', .46, 0, 1, .01), when: [{ key: 'treatment', not: ['classic'] }, { key: 'img2', not: [''] }] },
        { ...P.num('lowerY', '下窗取景纵轴', .58, 0, 1, .01), when: [{ key: 'treatment', not: ['classic'] }, { key: 'img3', not: [''] }] }
      ] : []),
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
          { ...P.num('subjectGap', '人物留空／画宽', .075, 0, .52, .005), when: [{ key: 'flow', is: [true] }, { key: 'text', not: [''] }] }
        ] : []),
      ] : []),
      ...(coloredModes.includes(mode) ? [P.color('ink', '文字或图形颜色', style.color)] : []),
      ...(supportsBackground(mode) ? [{ ...P.color('bg', '画布底色', baseColor(mode)),
        ...(mode === 'anchor' ? { when: [{ key: 'introDim', not: [0] }] } :
          mode === 'mirror' ? { when: [{ key: 'windowOnly', is: [false] }] } : {}) }] : []),
      { ...P.num('enter', '入场／变化时间', style.enter, .10, 4, .01, '秒', 'anim'),
        ...(skipEnter ? { when: [{ key: skipEnter, is: [false] }] } : {}) },
      P.num('exit', '结尾融回时间', .15, 0, mode === 'clone' || mode === 'grade' ? 2.4 : .85, .01, '秒', 'anim'),
      ...(countModes.includes(mode) ? [{ ...P.num('count', mode === 'contact' ? '长边格数上限' : '格、条、复制体数量', defaultCount(mode), mode === 'clone' ? 1 : 2, mode === 'shutter' ? 24 : 12, 1),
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
export const E11_ASSETS = [...coreAssets, E11_BEAT_ASSET, ...TRAILER_ASSETS, ...MASK_ASSETS, ...SCORE_ASSETS, RELAY_ASSET, ...STORY_ASSETS]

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
  const tone = strParam(v, 'treatment', 'classic'), modern = tone !== 'classic'
  if (modern) {
    if (hero) hero = developLayer(hero, 0, w, h, tone)
    if (second) second = developLayer(second, 1, w, h, tone)
    if (matte) matte = developLayer(matte, 4, w, h, tone)
    prints = prints.map((item, i) => developLayer(item, i + 2, w, h, tone))
  }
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
  const shade = (y: number, band?: number, ends?: readonly [number, number]): void => {
    const amount = n('labelShade', 0)
    if ((!title && !note) || !amount) return
    const color = s('shadeColor', '#100e10')
    const middle = y * h + ty
    const depth = Math.max(short * .22, fs * 2.25)
    const g = band ? c.createLinearGradient(0, 0, w, 0) : c.createLinearGradient(0, middle - depth, 0, middle + depth)
    if (ends) {
      // 长副行有时占到近四成画宽。按排完字后的实际边缘留底，即使镜头切到亮天也不丢首字。
      // 中间未占字的区域保持透明。缺副行时同侧不加暗角。
      const [left, right] = ends.map(extent => extent > 0 ? Math.min(.45, .065 + extent / w) : 0)
      if (left) {
        g.addColorStop(0, color)
        g.addColorStop(left, color)
        g.addColorStop(Math.min(.5, left + .16), '#0000')
      } else g.addColorStop(0, '#0000')
      if (right) {
        g.addColorStop(Math.max(.5, 1 - right - .16), '#0000')
        g.addColorStop(1 - right, color)
        g.addColorStop(1, color)
      } else g.addColorStop(1, '#0000')
    } else {
      g.addColorStop(0, band ? color : '#0000')
      g.addColorStop(band ? .42 : .5, band ? '#0000' : color)
      if (band) g.addColorStop(.58, '#0000')
      g.addColorStop(1, band ? color : '#0000')
    }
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
    // 调色、投影的透明度只作用于内容本身。轮廓要用完整的 alpha，避免字腔和人物填充二次变暗。
    g.save()
    paint(g)
    g.restore()
    g.save()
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

  if (modern) picture(hero)
  fade(opacity, () => {
    switch (mode) {
      case 'glyph': {
        if (modern) {
          if (!title) break
          const flow = v.flow === true
          const chars = Array.from(title.trim())
          const units = chars.filter(ch => ch.trim())
          const stop = Math.min(units.length, 1 + Math.floor(p * 1.94 * units.length))
          let j = 0
          const opened = chars.filter(ch => !ch.trim() || ++j <= stop).join('')
          const size = fitText(title, Math.min(h * .58, fs * 1.77), w * .874)
          c.font = effectFont(fontKey, size)
          const left = (w - c.measureText(title).width) / 2
          const scale = flow ? subScale : .29
          const small = note ? fitText(note, Math.min(h * .09, size * scale), w * .74) : 0
          const gap = note ? size * (flow ? lineGap : .14) : 0
          const y = clamp((h - small - gap) * .5 + ty, h * .06 + size / 2, h * .94 - size / 2 - gap - small) - ty
          fill(bg)
          fade(.092, () => picture(hero, bounds, 1 + .065 * (1 - p)))
          alpha(g => {
            picture(hero, bounds, 1.19 - .19 * ease, false, g)
            g.globalAlpha = .32
            g.fillStyle = ink
            g.fillRect(0, 0, w, h)
          }, g => text(opened, left, y, size, w * .88, 'white', 'left', g))
          if (note) fade(E.out3(clamp((p - .19) * 4.3)), () =>
            text(note, w * .5, y + (size + small) * .5 + gap, small, w * .74))
          if (v.holdGlyph !== true) {
            const swing = E.io2(clamp((p - .75) * 4))
            fade(swing, () => picture(hero, bounds, 1.09 - .09 * swing))
          }
          break
        }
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
        if (modern) {
          const cell = w / total
          // 先露出两边的暖光，竖栅交替升降。最后一段在原构图上关掉缝隙。
          for (let i = 0; i < total; i++) {
            const lag = .29 * (1 - Math.abs((i + .5) * 2 / total - 1)) + .084 * (i % 2)
            const a = E.io2(clamp((p - lag) * 1.61))
            if (!a) continue
            const gap = cell * .113 * (1 - a)
            const pad = (1 - a) * h
            const r = area(i * cell + gap * .5, i % 2 ? pad : 0, cell - gap + .7, h * a)
            clip(() => rectangle(r, cell * .19 * (1 - a)), () => {
              picture(alt, bounds, 1.12 - .12 * a)
              fade(.23 * Math.sin(Math.PI * a), () => fill('#ffbd6d'))
            })
          }
          fade(clamp((1 - p) * 5), () => caption(.49))
          if (p > .92) fade((p - .92) * 13, () => picture(alt))
          break
        }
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
        if (modern) {
          const phase = v.reverse === true ? 1 - p : p
          const cols = total, rows = Math.max(3, Math.round(cols * h / w))
          const ww = w / cols, hh = h / rows
          fade(.58 * (1 - phase), () => fill(bg))
          if (phase > .965) { picture(alt); break }
          // 从高亮的局部爆开，近处大格先亮，相邻小格随后补齐。
          const spots: Box[] = [], flares: Box[] = []
          for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
            const seed = ((col * 13 + row * 17 + 3) % 23) / 23
            const radius = Math.hypot((col + .5) / cols - .42, (row + .5) / rows - .43)
            const a = E.out3(clamp((phase + .13 - .69 * radius - .179 * seed) * 2.94))
            if (a <= 0) continue
            const r = area((col + .5 - a / 2) * ww, (row + .5 - a / 2) * hh, ww * a + .7, hh * a + .7)
            spots.push(r)
            if (a < .82 && seed > .51) flares.push(r)
          }
          clip(() => { for (const r of spots) rectangle(r) }, () => picture(alt, bounds, 1.087 - .087 * ease))
          fade(.44, () => { for (const r of flares) fill('#ffd992', r) })
          break
        }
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
        if (modern) {
          const radius = Math.min(w / (total + .42), h * .339) * .56
          for (let i = 0; i < 3 * total; i++) {
            const row = Math.floor(i / total), col = i % total
            const lag = (Math.abs(col - (total - 1) / 2) / total + Math.abs(1 - row) * .2) * .59
            const k = E.out3(clamp((p - lag + .06) * 3.54))
            const x = w * (.5 + (col - (total - 1) / 2 + (row - 1) * .21) / (total + .69))
            const y = h * (.5 + (row - 1) * .285 + Math.sin(col * 1.73) * .047 + (1 - k) * .135)
            const rr = radius * (.59 + .47 * ((i * 5 + 1) % 7) / 6) * k
            if (rr < 1) continue
            const zoom = 1 + (1 - ease) * (.18 + (i % 4) * .088)
            clip(() => c.arc(x, y, rr, 0, 2 * Math.PI), () =>
              picture(alt, area(x * (1 - zoom), y * (1 - zoom), w * zoom, h * zoom)))
            fade(.42 * (1 - ease), () => {
              c.beginPath(); c.arc(x, y, rr, 0, 2 * Math.PI)
              c.strokeStyle = '#fffbe4'; c.lineWidth = short * .003; c.stroke()
            })
          }
          const open = Math.hypot(w, h) * .52 * E.io2(clamp((p - .56) / .44))
          if (open > 0) clip(() => c.arc(w * .5, h * .5, open, 0, 2 * Math.PI), () => picture(alt))
          break
        }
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
        if (modern) {
          const items = [hero, second, ...prints].filter((item): item is Pict => Boolean(item))
          if (!items.length) break
          const pad = short * .051, gutter = Math.min(edge, short * .027)
          const height = h * (title ? .755 : .89)
          const sheet = v.holdSheet === true
          const count = items.length
          const { cells, focus: key } = contactLayout(count, total, tall)
          const split = w * (tall ? .53 : .593)
          const takeover = sheet || !second ? 0 : E.io2(clamp((p - .719) / .281))
          fill(bg)
          let pick: Box | undefined
          for (let i = 0; i < count; i++) {
            const { col, row, cols, rows } = cells[i]
            const cw = (w - pad * 2 + gutter) / cols
            const ch = (height + gutter) / (sheet ? Math.max(1, count - 1) : rows)
            const box = sheet ? i === 0 ? area(pad, pad, split - pad - gutter, height) :
              area(split, pad + (i - 1) * ch, w - pad - split, ch - gutter) :
              area(pad + cw * col, pad + ch * row, cw - gutter, ch - gutter)
            const lag = i / count * (sheet ? .68 : .59)
            const a = E.out3(clamp((p + .09 - lag) * (sheet ? 4.15 : 6.1)))
            // 第二路要从焦点格连续接管全屏，交换两个槽位以免丢掉原来的焦点格素材。
            const slot = sheet || count < 2 ? i : i === key ? 1 : i === 1 ? key : i
            const item = items[slot]
            const z = sheet ? 1.08 - .08 * a : 1 + ((i * 11) % 7) / 72
            if (i === key) pick = box
            const opened = area(box.x, box.y + box.h * (1 - a), box.w, box.h * a)
            fade(.22, () => picture(item, box, z))
            if (a > 0) clip(() => rectangle(opened), () => picture(item, box, z))
          }
          // 推满前整行收字，不能让放大的画格先盖住一半主标题，留下孤立的副行。
          if (title) fade(clamp(1 - takeover / .48), () => caption(.89))
          if (pick && takeover) {
            const z = 1 + (key * 11 % 7) / 72 * (1 - takeover)
            picture(alt, area(pick.x * (1 - takeover), pick.y * (1 - takeover),
              pick.w + (w - pick.w) * takeover, pick.h + (h - pick.h) * takeover), z)
          }
          break
        }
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
        if (modern) {
          const step = h / total, tilt = h * (total % 2 ? .37 : -.31)
          for (let i = -2; i <= total + 1; i++) {
            const a = E.out3(clamp((p - clamp(i / total) * .42) * 2.45))
            if (!a) continue
            const y = i * step - tilt * .5
            const x = (i % 2 ? 1 : -1) * w * (1 - a)
            const corners: Point[] = [[x, y], [x + w, y + tilt], [x + w, y + tilt + step + 1], [x, y + step + 1]]
            clip(() => poly(corners), () => {
              picture(alt, bounds, 1.07 + .23 * (1 - a))
              fade(.16 + .12 * Math.abs(i % 2), () => fill('#241611'))
            })
          }
          const pop = E.out3(clamp((p - .26) * 2.14))
          const scale = .55 + .45 * pop
          const center = area(w * (.5 - .31 * scale), h * (.44 - .318 * scale), w * .62 * scale, h * .636 * scale)
          fade(pop, () => {
            c.shadowColor = '#1c1510a6'; c.shadowBlur = short * .046; c.shadowOffsetY = short * .013
            fill(ink, center)
            c.shadowColor = '#0000'
            window(alt, center)
            stroke(() => rectangle(center))
            caption(.866)
          })
          break
        }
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
        if (modern && mode === 'mirror' && !points.length && alt) {
          fade(Math.sin(Math.PI * open) * .27, () => fill(bg))
          driveGlass(c, w, h, alt, cx, cy, shortWidth, edge, open, dir, v.matchedFov === true)
          break
        }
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
        clip(shape, () => {
          picture(alt, windowArea)
          if (modern && open < 1) {
            const g = c.createLinearGradient(windowArea.x, 0, windowArea.x + windowArea.w, windowArea.h)
            g.addColorStop(0, '#fffcee63'); g.addColorStop(.42, '#fae5b300'); g.addColorStop(1, '#10332d62')
            fade(1 - open, () => { c.fillStyle = g; c.fillRect(0, 0, w, h) })
          }
        })
        fade(1 - open, () => stroke(shape))
        if (v.windowOnly !== true) fade(clamp((p - .89) * 9.1), () => picture(alt))
        break
      }
      case 'anchor': {
        if (modern) {
          fade((1 - ease) * n('introDim', .25), () => fill(bg))
          c.shadowColor = '#141b1e69'
          c.shadowOffsetX = short * .003
          c.shadowOffsetY = short * .007
          c.shadowBlur = short * .013
          picture(matte)
          break
        }
        fade((1 - ease) * n('introDim', .25), () => fill(bg))
        picture(matte)
        break
      }
      case 'fill': {
        if (modern) {
          const k = v.solidStart === true ? 1 : E.out3(p)
          fade(k, () => alpha(g => {
            picture(alt, bounds, 1.04 - .04 * k, false, g)
            // 保留原镜高光与衣料明暗，在轮廓内部保有体积感。
            g.globalCompositeOperation = 'soft-light'
            g.globalAlpha = .28
            picture(hero, bounds, 1, false, g)
          }, g => picture(matte, bounds, 1, false, g)))
          break
        }
        fade(v.solidStart === true ? 1 : E.out3(p), () => alpha(g => picture(alt, bounds, 1, false, g), g => picture(matte, bounds, 1, false, g)))
        break
      }
      case 'behind': {
        if (modern && v.flow === true) {
          const k = E.out3(p)
          fade(strength * .38 * k, () => fill('#080a10'))
          fade(k, () => castTitle(c, w, h, matte, {
            title, note, center: n('subjectX', .5), gap: n('subjectGap', .075),
            y: .423 * h + ty, font: fontKey, size: fs, subScale, lineGap, color: ink, reveal: k
          }))
          picture(matte)
          break
        }
        fade(strength * .32 * ease, () => fill('#080a10'))
        fade(E.out3(p), () => caption(.52 + (1 - ease) * .065))
        picture(matte)
        break
      }
      case 'cutcard': {
        const land = E.out3(p) + (modern ? .106 * Math.sin(Math.PI * p ** 1.45) : 0)
        const ww = w * fw * (.62 + .38 * land)
        const hh = h * .87 * (.62 + .38 * land)
        const r = area(cx - ww / 2 - dir * w * (1 - ease) * .31, cy - hh / 2, ww, hh)
        fade(ease * 1.8, () => {
          if (modern) {
            c.translate(cx, cy); c.rotate(dir * (.16 * (ease - 1) + .021 * Math.sin(Math.PI * p)))
            c.translate(-cx, -cy)
            c.shadowColor = '#130e13bf'; c.shadowBlur = short * .031; c.shadowOffsetY = short * .018
          }
          alpha(g => {
            g.fillStyle = ink
            g.fillRect(0, 0, w, h)
          }, g => {
            for (const [x, y] of [[-1,0], [1,0], [0,-1], [0,1], [-.7,-.7], [.7,-.7], [-.7,.7], [.7,.7]]) {
              picture(matte, area(r.x + x * edge, r.y + y * edge, r.w, r.h), 1, true, g)
            }
          })
          c.shadowColor = '#0000'
          picture(matte, r, 1, true)
        })
        fade(ease, () => caption(modern ? .861 : .84))
        break
      }
      case 'clone': {
        if (modern) {
          // 第一层始终与原镜同帧同尺寸，残影按出场顺序撤回，脚下共用同一条地面。
          const leave = n('exit', .15)
          const k = leave > 0 ? clamp((duration - elapsed) / Math.min(duration * .48, leave * 2)) : 1
          const travel = n('drift', 0) * w * (elapsed / Math.max(.10, duration) - .5)
          const foot = cy + h * .405
          const spread = fw * w / Math.max(2, total)
          for (let i = total - 1; i >= 1; i--) {
            const rise = (i - 1) / Math.max(1, total - 1)
            const phase = E.out3(clamp((Math.min(p, k) - rise * .53) * 1.94))
            if (!phase) continue
            const sign = dir * (i % 2 ? -1 : 1)
            const dist = Math.ceil(i * .5)
            const z = 1 - .042 * dist
            const x = cx + (sign * dist * spread + dir * travel) * phase
            fade(phase * (.82 - .39 * rise), () => {
              c.filter = i % 2 ? 'saturate(.36) sepia(.28)' : 'saturate(1.16) brightness(1.08)'
              picture(matte, area(x - w * z / 2, foot - .905 * h * z, w * z, h * z), 1, true)
            })
          }
          const move = total === 1 ? travel * dir * fw * ease : 0
          picture(matte, area(cx - w / 2 + move, cy - h / 2, w, h), 1, true)
          break
        }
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
        if (modern) {
          const hueBeat = n('hueBeat', 0)
          const palette = ['#e47951', '#aa71ae', '#477abc', '#348c98', '#f19b66', '#e4b568']
          const wash = (g: Ctx, color: string, intensity: number) => {
            const light = g.createLinearGradient(0, 0, 0, h)
            light.addColorStop(0, color)
            light.addColorStop(matte ? 1 : .32, color)
            if (!matte) light.addColorStop(.765, '#0000')
            g.fillStyle = light
            g.globalAlpha *= intensity
            g.fillRect(0, 0, w, h)
          }
          const openAt = Math.min(Math.max(.1, n('enter', style.enter)), duration * .92) * .88
          if (hueBeat > 0 && elapsed >= openAt) {
            const clock = (elapsed - openAt) / hueBeat
            const i = Math.floor(clock)
            const change = E.io2(clamp((clock - i) * 5))
            const hue = [ink, ...palette]
            c.save()
            c.globalCompositeOperation = 'color'
            fade(1 - change, () => wash(c, hue[i % hue.length], strength))
            fade(change, () => wash(c, hue[(i + 1) % hue.length], strength))
            c.restore()
          } else {
            for (let i = 0; i < total; i++) {
              const a = E.out3(clamp((p - i / total * .62) * 3.8))
              if (!a) continue
              clip(() => rectangle(area(i * w / total, 0, w / total * a + .45, h)), () => {
                c.globalCompositeOperation = 'color'
                wash(c, i % 5 ? palette[(i + total) % palette.length] : ink, strength * a)
              })
            }
          }
          picture(matte)
          break
        }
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
        if (modern) {
          fill(bg)
          const fixed = v.fixedBand === true, reveal = fixed ? 1 : E.io2(p)
          const hh = h * (1 - (1 - fw) * reveal)
          const y = (h - hh) / 2
          // 收窄中幅时沿上下边缘揭开两路长镜，组内只切中间的画带。
          // 对齐到展开后的最终窗口，避免揭开过程中画面不断缩放或拉伸。
          const margin = h * (1 - fw) * .5
          const slot = margin - Math.min(margin * .34, h * n('sideGap', .012))
          if (slot > .5 && y > .5) {
            const pane = (item: Pict | null, upper: boolean): void => {
              if (!item) return
              const visible = Math.min(y, slot)
              const box = area(0, upper ? 0 : h - visible, w, visible)
              clip(() => rectangle(box), () => fade(n('sideLight', .72), () => {
                coverAt(c, item.img, item.iw, item.ih, 0, upper ? 0 : h - slot, w, slot, .5,
                  upper ? n('upperY', .46) : n('lowerY', .58), 1, false)
              }))
            }
            pane(second, true)
            pane(prints[0] ?? null, false)
          }
          // 慢镜也沿这一组的方向走。只平移中间的实拍，不带动两端排字和上下长镜。
          const distance = n('bandTravel', 0) * Math.min(1, duration)
          const phase = clamp(elapsed / Math.max(.001, duration)) - .5
          const centerPlate = (slide: number): void => {
            const zoom = 1 + Math.abs(distance) + Math.abs(slide) * 2.1
            picture(hero, area(phase * distance * w, slide * h, w, h), zoom)
          }
          if (reveal < 1) {
            const cell = w / 5
            for (let i = 0; i < 5; i++) {
              const slide = (1 - reveal) * (i % 2 ? -.103 : .103)
              const r = area(cell * (i + .058 * (1 - reveal)), y, cell * (1 - .116 * (1 - reveal)) + .6, hh)
              clip(() => rectangle(r), () => centerPlate(slide))
            }
          } else clip(() => rectangle(area(0, y, w, hh)), () => centerPlate(0))
          fade(reveal, () => {
            const main = fitText(title, Math.min(fs, hh * .37), w * .39)
            const sub = note ? fitText(note, Math.min(fs * .71, hh * .33), w * .38) : 0
            const extent = (word: string | undefined, size: number): number => {
              if (!word) return 0
              c.font = effectFont(fontKey, size)
              return c.measureText(word).width
            }
            shade(.5, hh, [extent(title, main), extent(note, sub)])
            const axis = clamp(h * .5 + ty, y + main * .65, h - y - main * .65) - ty
            c.shadowColor = '#080709d9'; c.shadowBlur = short * .012
            text(title, w * .06, axis, main, w * .4, ink, 'left')
            text(note, w * .94, axis, sub, w * .4, ink, 'right')
          })
          break
        }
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
        if (modern) {
          fill(bg)
          if (v.flow === true) fade(.39, () => picture(hero, bounds, 1 + .09 * ease))
          const chapter = v.chapterOnly === true
          const y = clamp(h * .52 + ty, h * .32, h * .69) - ty
          c.shadowColor = '#0509098c'; c.shadowBlur = short * .014; c.shadowOffsetY = short * .007
          if (chapter) {
            const progress = E.out3(p)
            const em = fitText(title, fs * 1.82, w * .33)
            const tag = note ? fitText(note, fs * .74, w * .387) : 0
            text(title, w * (.281 - (1 - progress) * .052), y, em, w * .33)
            text(note, w * (.676 + (1 - progress) * .054), y, tag, w * .39)
          } else if (p < .78) {
            const at = p / .26, active = Math.floor(at)
            for (let i = 0; i < 3; i++) {
              const on = i === active
              const size = Math.min(w * .254, h * .35, fs * (on ? 1.87 + .2 * (1 - (at - active)) : .86))
              fade(on ? 1 : .5, () => text(String(3 - i), w * (.28 + i * .22), y, size, w * .195))
            }
            text(title, w * .5, Math.max(h * .108 - ty, y - short * .262),
              fitText(title, Math.min(fs * .55, h * .128), w * .78), w * .79)
          } else {
            const label = note || title
            const kick = 1 + .22 * (1 - E.out3(clamp((p - .78) / .117)))
            text(label, w * .5, y, fitText(label, Math.min(fs * 1.18 * kick, h * .4), w * .86), w * .87)
          }
          if (p > .92) fade(E.io2(clamp((p - .92) / .08)), () => picture(hero))
          break
        }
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
        if (modern) {
          const side = v.edgeLabels === true
          const lock = E.io2(clamp((p - .37) / .63))
          const start = side ? w * .265 : 0
          const step = (w - start) / total
          const thick = Math.min(short * .009, edge * .49)
          fade(v.flow === true ? .57 - .13 * ease : .28 * (1 - ease), () => fill('#130b0a'))
          for (let i = 0; i < total; i++) {
            const a = E.out3(clamp((p - i / total * .5) * 2.11))
            const x = start + step * i
            const y = h * ((total - 1 - i) % total) / total
            if (i % 2 === 0 && a > 0) clip(() => rectangle(area(x, y, step * a, h / total)), () => {
              picture(alt)
              fade(.18, () => fill('#180801'))
            })
            fade(.32 * a, () => {
              if (i) fill(ink, area(x, 0, thick, h))
              fill(ink, area(start, y, w - start, thick))
            })
          }
          const cap = fitText(title, Math.min(fs * (side ? .93 : 1.47 - .67 * lock), h * .34), w * (side ? .19 : .83))
          const sub = note ? fitText(note, Math.min(fs * .42, h * .136), w * (side ? .19 : .39)) : 0
          if (side) fade(.89, () => fill('#130b0a', area(0, 0, start, h)))
          const y = clamp((side ? .463 : .497 - .282 * lock) * h + ty, .055 * h + cap / 2, .82 * h - cap / 2) - ty
          c.shadowColor = '#1e0605e0'; c.shadowBlur = short * .016; c.shadowOffsetY = short * .007
          c.font = effectFont(fontKey, cap)
          const room = w * .056 + c.measureText(title).width * .5
          text(title, side ? start / 2 : Math.max(room, w * (.5 - .252 * lock)),
            y, cap, w * (side ? .19 : .83))
          const subY = clamp((side ? .658 : .825) * h + ty, h * .18 + sub / 2, h * .921 - sub / 2) - ty
          text(note, side ? start / 2 : .928 * w, subY, sub, w * (side ? .19 : .39), '#fff1cc', side ? 'center' : 'right')
          break
        }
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
        if (modern) {
          const rise = Math.max(.02, Math.min(duration * .24, n('enter', .67) * .46))
          const wait = Math.min(duration * .12, .1)
          const close = Math.min(duration * .9, Math.max(wait + rise * 1.8, n('enter', .67) * 1.31))
          const release = clamp(n('exit', .15), .054, Math.max(.054, duration * .29))
          const show = E.out3(clamp((elapsed - wait) / rise)) * E.io2(clamp((close - elapsed) / release))
          if (!show) break
          const W = w * fw * (.888 + .112 * show), H = Math.min(h * .59, W * .686)
          const mat = .014 * short
          fade(show, () => {
            c.translate(cx, cy + short * (1 - show) * .09)
            c.rotate((cx < w / 2 ? -1 : 1) * (.043 + .12 * (1 - show)))
            c.shadowColor = '#0b0809c9'; c.shadowBlur = .05 * short; c.shadowOffsetY = .014 * short
            fill('#f6ecda', area(-W / 2 - mat, -H / 2 - mat, W + 2 * mat, H + 3.4 * mat))
            c.shadowColor = '#0000'
            c.filter = 'grayscale(' + strength + ') sepia(.19) contrast(1.13)'
            picture(alt, area(-W / 2, -H / 2, W, H))
          })
          break
        }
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
        if (modern) {
          const width = fw * short
          const tip = (dir > 0 ? .121 : -.061) * h * Math.sin(Math.PI * p)
          const x = -width + (w + 2 * width) * (dir > 0 ? ease : 1 - ease)
          const edgeX = dir > 0 ? 0 : w
          clip(() => poly([[edgeX,0],[x - tip,0],[x + tip,h],[edgeX,h]]), () => picture(alt))
          fade(Math.sin(Math.PI * p), () => {
            c.transform(1, 0, tip * 2 / h, 1, x - tip, 0)
            const g = c.createLinearGradient(-width * .64, 0, width * .52, 0)
            g.addColorStop(0, '#18212b00'); g.addColorStop(.21, '#44555cbd')
            g.addColorStop(.32, '#080d15f3'); g.addColorStop(.66, '#0a0e13ff')
            g.addColorStop(.714, dir > 0 ? '#f4b470ab' : '#c6e2d2b2'); g.addColorStop(.8, '#192930ac')
            g.addColorStop(1, '#15151b00')
            c.fillStyle = g; c.fillRect(-width * .64, 0, width * 1.16, h)
          })
          break
        }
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
        const a = modern ? Math.sin(Math.PI * p ** 1.59) ** 4 : Math.sin(Math.PI * p) ** 8
        c.globalCompositeOperation = 'screen'
        glow(cx, cy, short * fw, a * strength)
        if (modern && a > .002) {
          c.translate(cx, cy); c.rotate(-.056)
          c.scale(1.96, .125)
          glow(0, 0, short * fw, a * .53 * strength)
        }
        break
      }
    }
  })
}

const corePainters: Record<string, Eb3Painter> = Object.fromEntries([...ids].map(([id, style]) => [
  id, ((work, c, sourceBox, item, v, tools) => {
    const hero = layer(tools.snapshot('e11-host', work), sourceBox)
    const img = strParam(v, style.mode === 'ribbon' ? 'img2' : 'img', '')
    const foreground = strParam(v, 'matte', '')
    const second = img ? pictOf(tools.image(img)) : null
    const matte = foreground ? pictOf(tools.image(foreground)) : null
    const keys = style.mode === 'contact' ? contactKeys : style.mode === 'ribbon' ? ['img3'] : []
    const prints = keys.flatMap(key => {
      const value = strParam(v, key, '')
      const picture = value ? pictOf(tools.image(value)) : null
      return picture ? [picture] : []
    })
    c.setTransform(1, 0, 0, 1, 0, 0)
    compose(c, work.width, work.height, style, v, timeOf(item), item.duration ?? 3.6, hero, second, matte, prints)
  }) satisfies Eb3Painter,
]))
export const E11_PAINTERS = { ...corePainters, ...storyPainters(layer), [E11_BEAT_EFFECT]: paintE11Beat, ...trailerPainters(layer), ...maskPainters(layer), ...scorePainters(layer), [RELAY_ASSET.id]: relayPainter(layer) }

export function paintE11Thumb(c: Ctx, id: string, w: number, h: number): boolean {
  if (storyThumb(c, id, w, h) || relayThumb(c, id, w, h) || trailerThumb(c, id, w, h) || maskThumb(c, id, w, h) || scoreThumb(c, id, w, h)) return true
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
