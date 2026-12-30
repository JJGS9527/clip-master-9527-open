import { withPaintObjects } from './paintObjects'
import { scoreIndex, scoreAssets, paintScore } from './mv18Tracked'
import { EDITOR8_MV, editor8MvEffectId } from '@kb/project-schema'
import { mv18Assets, mv18Index, paintMv18 } from './fxMv18'
import type { Eb3Painter } from './fxEb3'
import type { EffectAssetDef } from './effects'
import { effectFont, effectFontOptions } from './effectFonts'
import { pictOf, timeOf, type Ctx, type Pict } from './fxWgKit'
import { clamp, E, P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'

type Style = (typeof EDITOR8_MV)[number]
const glowModes = ['neon', 'pulse', 'arc']
const mediaModes = ['prop', 'plaid', 'paper', 'orbit', 'rays', 'city']
const cameraModes = ['grid', 'fold', 'camera', 'city']
const sample = '听见|城市|正在|醒来'
const entries = EDITOR8_MV.map((style) => [editor8MvEffectId(style.number), style] as const)
const byId = new Map<string, Style>(entries)
export const EB8_MV_IDS = new Set([...byId.keys(), ...mv18Index.keys(), ...scoreIndex.keys()])

const legacyAssets: EffectAssetDef[] = entries.map(([id, s]) => ({
  id, name: s.name + "（旧版）", category: 'editor8mv', durationFrames: 120,
  params: [
    P.text('text', '歌词（用 | 分隔词或短句）', sample),
    P.text('wordTimes', '词起点（片段内秒数，用 | 分隔）', ''),
    P.pick('font', '字体', 'heavy', effectFontOptions()),
    P.color('background', '背景色', s.colors[0]),
    P.color('ink', '主文字色', s.colors[1]),
    P.color('accent', '强调色', s.colors[2]),
    P.num('backgroundOpacity', '背景不透明度', 1, 0, 1, .01),
    P.num('size', '字号（相对短边）', .12, .03, .3, .005),
    P.num('x', '文字横向锚点', .5, .1, .9, .01),
    P.num('y', '文字纵向锚点', .5, .1, .9, .01),
    P.num('motion', '运动幅度', 1, 0, 2, .05),
    P.num('inSec', '入场时长', .23, 0, 1.5, .01, '秒', 'anim'),
    P.num('outSec', '退场时长', .22, 0, 1.5, .01, '秒', 'anim'),
    ...(s.mode !== 'pulse' ? [P.num('gap', '字组行距', 1.1, .65, 1.9, .05)] : []),
    ...(glowModes.includes(s.mode) ? [P.num('glow', '文字发光半径', .045, 0, .16, .005)] : []),
    ...(cameraModes.includes(s.mode) ? [P.num('angle', '转面幅度', 32, 0, 75, 1, '°')] : []),
    ...(['stack', 'grid', 'fold', 'camera', 'plaid'].includes(s.mode) ? [P.color('accent2', '第二强调色', s.mode === 'stack' ? '#69e6dd' : '#eabb59')] : []),
    ...(mediaModes.includes(s.mode) ? [P.num('detail', '拼贴图形密度', 8, 2, 16, 1), P.image('img', '拼贴图像')] : [])
  ]
}))

export const EB8_MV_ASSETS = [...scoreAssets, ...mv18Assets, ...legacyAssets]
function draw(c: Ctx, w: number, h: number, s: Style, v: MotionValues, t: number, duration: number, picture?: Pict | null): void {
  const n = (key: string, fallback: number) => numParam(v, key, fallback)
  const short = Math.min(w, h)
  const bg = strParam(v, 'background', s.colors[0])
  const ink = strParam(v, 'ink', s.colors[1])
  const accent = strParam(v, 'accent', s.colors[2])
  const accent2 = strParam(v, 'accent2', s.mode === 'stack' ? '#69e6dd' : '#eabb59')
  const words = strParam(v, 'text', sample).split(/[|\n]/).map((word) => word.trim()).filter(Boolean)
  const timeText = strParam(v, 'wordTimes', '')
  const times = timeText ? timeText.split('|').map(Number) : []
  const gap = n('gap', 1.1)
  const inSec = n('inSec', .23)
  const outSec = n('outSec', .22)
  const motion = n('motion', 1)
  const size = short * n('size', .12)
  const x = w * n('x', .5), y = h * n('y', .5)
  const progress = clamp(t / Math.max(.001, duration))
  const angle = n('angle', 32) * Math.PI / 180
  const segment = (i: number): number => Number.isFinite(times[i]) ? Math.max(0, times[i]!) : i * duration / Math.max(1, words.length + .5)
  let active = -1
  for (let i = 0; i < words.length; i++) if (t >= segment(i)) active = i
  const entry = (i: number): number => inSec ? E.out3(clamp((t - segment(i)) / inSec)) : 1
  const mode = s.mode
  const write = (word: string, px: number, py: number, scale: number, color: string, rotation = 0, stretch = 1, alternate = false): void => {
    c.save()
    c.translate(px, py)
    c.rotate(rotation)
    c.scale(stretch, 1)
    c.font = effectFont(alternate ? 'serif' : strParam(v, 'font', 'heavy'), Math.max(1, size * scale))
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillStyle = color
    if (glowModes.includes(mode)) {
      c.shadowColor = accent
      c.shadowBlur = short * n('glow', .045)
    }
    c.fillText(word, 0, 0, w * .86)
    c.restore()
  }
  const circle = (px: number, py: number, radius: number): void => {
    c.beginPath()
    c.arc(px, py, radius, 0, Math.PI * 2)
    c.fill()
  }
  const face = (word: string, originX: number, originY: number, scale: number, color: string, yaw: number, roll: number): void => {
    c.save()
    c.font = effectFont(strParam(v, 'font', 'heavy'), size * scale)
    const glyphs = Array.from(word)
    const naturalWidth = c.measureText(word).width
    const fit = Math.min(1, w * .69 / Math.max(1, naturalWidth))
    let cursor = -naturalWidth * fit / 2
    const distance = short * .91
    for (const glyph of glyphs) {
      const advance = c.measureText(glyph).width * fit
      const localX = cursor + advance / 2
      const depth = localX * Math.sin(yaw)
      const perspective = distance / Math.max(distance * .55, distance + depth)
      const px = localX * Math.cos(yaw) * perspective
      write(glyph, originX + px * Math.cos(roll), originY + px * Math.sin(roll), scale * perspective, color, roll,
        Math.max(.13, Math.abs(Math.cos(yaw)) * fit))
      cursor += advance
    }
    c.restore()
  }

  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = n('backgroundOpacity', 1)
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)
  c.globalAlpha = outSec ? clamp((duration - t) / outSec) : 1
  if (mode === 'neon' || mode === 'pulse' || mode === 'orbit') {
    c.save()
    const intensity = mode === 'orbit' ? .15 : .32 * (.35 + .65 * progress)
    c.globalAlpha *= n('backgroundOpacity', 1) * intensity
    const pool = c.createRadialGradient(x, y, 0, x, y, short * (mode === 'neon' ? .51 : .32))
    pool.addColorStop(0, accent)
    pool.addColorStop(1, 'transparent')
    c.fillStyle = pool
    c.fillRect(0, 0, w, h)
    c.restore()
  }
  if (mode === 'grid' || mode === 'plaid') {
    c.save()
    c.translate(w / 2, h / 2)
    c.rotate(mode === 'plaid' ? -.37 + .13 * progress * motion : .035 * Math.sin(t * 2) * motion)
    c.strokeStyle = accent
    c.globalAlpha *= mode === 'plaid' ? .55 : .16
    for (let i = -12; i <= 12; i++) {
      const d = i * short / (mode === 'plaid' ? n('detail', 8) : 9)
      const bend = motion * short * .13 * Math.sin(t + i * .16)
      c.lineWidth = short * (mode === 'plaid' && i % 3 === 0 ? .019 : .003)
      c.beginPath()
      c.moveTo(-w, d)
      c.quadraticCurveTo(0, d + bend, w, d)
      c.moveTo(d, -h)
      c.quadraticCurveTo(d - bend, 0, d, h)
      c.stroke()
    }
    c.restore()
  }
  if (mediaModes.includes(mode) && mode !== 'plaid') {
    const count = Math.round(n('detail', 8))
    c.save()
    c.fillStyle = accent
    for (let i = 0; i < count; i++) {
      const theta = i * Math.PI * 2 / count + progress * motion
      c.globalAlpha = .18 + .055 * (i % 4)
      if (mode === 'rays') {
        c.beginPath()
        c.moveTo(w * .78, h * .62)
        c.lineTo(0, h * i / count)
        c.lineTo(0, h * (i + .56) / count)
        c.fill()
      } else if (mode === 'orbit') {
        const radius = short * (.023 + .008 * (i % 3))
        const scatter = 1 + Math.sin(progress * Math.PI * 2) * .21 * motion
        const px = w * .5 + Math.cos(theta) * short * .48 * scatter
        const py = h * .48 + Math.sin(theta) * short * .34 * scatter
        if (i % 3 === 0) circle(px, py, radius)
        else if (i % 3 === 1) c.fillRect(px, py, radius * 2, radius * 1.4)
        else {
          c.beginPath()
          c.moveTo(px - radius, py + radius)
          c.lineTo(px, py - radius * 1.6)
          c.lineTo(px + radius, py + radius)
          c.fill()
        }
      } else if (mode === 'prop') {
        c.beginPath()
        c.moveTo(0, h * .9)
        c.lineTo(w * (i + .3 * progress * motion) / count, h * (.54 + .05 * (i % 4)))
        c.lineTo(w * (i + 2) / count, h)
        c.fill()
      } else {
        const wide = mode === 'paper' ? short * .16 : w / count
        c.fillRect(w * (i + .3 * progress * motion) / count, h * (.85 - .055 * (i % 5)), wide, h * .18)
      }
    }
    c.restore()
  }
  if (mode === 'city') {
    c.save()
    c.strokeStyle = ink
    c.fillStyle = accent
    c.globalAlpha *= .38
    c.lineWidth = short * .004
    const left = w * .09, right = w * .91
    const route = [[left, h * .72], [w * .29, h * .62], [w * .58, h * .75], [right, h * .32]]
    c.setLineDash([short * .024, short * .012])
    c.beginPath()
    route.forEach(([px, py], i) => i ? c.lineTo(px, py) : c.moveTo(px, py))
    c.stroke()
    const cursor = clamp(progress * motion) * (route.length - 1)
    const a = route[Math.min(route.length - 2, Math.floor(cursor))]!
    const b = route[Math.min(route.length - 1, Math.floor(cursor) + 1)]!
    const blend = cursor % 1 || (cursor === route.length - 1 ? 1 : 0)
    circle(a[0] + (b[0] - a[0]) * blend, a[1] + (b[1] - a[1]) * blend, short * .018)
    c.restore()
  }
  if (picture) {
    const dw = short * (mode === 'paper' ? .48 : .4)
    const dh = Math.min(short * .52, dw * picture.ih / picture.iw)
    c.save()
    c.translate(w * (.25 + .12 * progress * motion), h * .49)
    c.rotate(-.08 + .16 * progress)
    if (mode === 'orbit' || mode === 'rays') {
      c.beginPath()
      c.arc(0, 0, Math.min(dw, dh) / 2, 0, Math.PI * 2)
      c.clip()
    }
    if (mode === 'paper' || mode === 'plaid') {
      c.fillStyle = mode === 'paper' ? ink : '#fff4dc'
      c.fillRect(-dw * .53, -dh * .54, dw * 1.06, dh * 1.08)
    }
    c.drawImage(picture.img, -dw / 2, -dh / 2, dw, dh)
    c.restore()
  }
  if (active < 0) { c.restore(); return }
  if (mode === 'pulse') {
    const p = entry(active)
    const untilNext = active + 1 < words.length ? segment(active + 1) - t : duration - t
    const release = outSec ? clamp(untilNext / outSec) : 1
    const squash = (1 - Math.min(p, release)) * motion
    c.save()
    c.translate(x, y)
    c.scale(1 + squash * .26, Math.max(.07, 1 - squash * .93))
    write(words[active]!, 0, 0, .65, ink)
    c.restore()
    c.restore()
    return
  }
  if (mode === 'neon') write(words[active]!, x, y, 2.15, accent, 0, 1, true)
  const first = Math.max(0, active - (mode === 'fold' || mode === 'camera' ? 4 : 3))
  for (let i = first; i <= active; i++) {
    const p = entry(i)
    const row = i - first
    const baseline = y + (row - 1.35) * size * gap
    const pop = 1 + (1 - p) * .24 * motion
    const alternating = ['stack', 'grid', 'fold', 'camera', 'plaid'].includes(mode)
    const color = i === active || (mode === 'arc' && row % 2 === 0) ? accent : alternating && row % 2 === 1 ? accent2 : ink
    if (mode === 'camera' || mode === 'fold') {
      const yaw = angle * motion * Math.sin((mode === 'camera' ? progress * 5 : p * 1.55) + row * .87)
      face(words[i]!, x + Math.sin(yaw) * short * .29, baseline, pop, color, yaw, yaw * (mode === 'fold' ? .74 : .45))
    } else if (mode === 'arc') {
      const chars = Array.from(words[i]!)
      const step = Math.min(size * .49, w * .79 / Math.max(1, chars.length))
      chars.forEach((char, index) => {
        const d = index - (chars.length - 1) / 2
        const bend = row % 2 ? 0 : d * step / (w * .46)
        write(char, x + d * step, baseline + bend * bend * size * motion, pop * .83, color, bend * .46 * motion, 1, row % 2 === 0)
      })
    } else {
      const drift = (1 - p) * motion * short
      const tilt = mode === 'grid' || mode === 'city' ? angle * .32 * Math.sin(progress * 9 + row) * motion
        : mode === 'plaid' ? (row % 2 ? .11 : -.09) * motion
        : mode === 'prop' ? -.16 * motion : 0
      const px = x + (mode === 'plaid' || mode === 'grid' ? (row % 2 ? .09 : -.09) * short : 0)
      if (mode === 'plaid') {
        c.save()
        c.translate(px + drift * .24, baseline + drift * .14)
        c.rotate(tilt)
        c.fillStyle = bg
        c.globalAlpha *= .74
        c.fillRect(-Math.min(w * .36, size * (words[i]!.length + .65) / 2), -size * .53,
          Math.min(w * .72, size * (words[i]!.length + .65)), size * 1.06)
        c.restore()
      }
      write(words[i]!, px + (mode === 'paper' || mode === 'city' ? 0 : drift * .24), baseline + drift * .14,
        pop * (mode === 'neon' ? .57 : mode === 'orbit' || mode === 'rays' ? .74 : 1), color, tilt, 1, mode === 'paper' && i === active)
    }
  }
  c.restore()
}

export const EB8_MV_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(entries.map(([id, style]) => [id,
  ((work, ctx, _box, item, values, tools) => {
    const src = strParam(values, 'img', '')
    draw(ctx, work.width, work.height, style, values, timeOf(item), item.duration ?? 4, src ? pictOf(tools.image(src)) : null)
  }) satisfies Eb3Painter
]))

for (const [id, n] of scoreIndex) {
  EB8_MV_PAINTERS[id] = (work, ctx, _box, item, values, tools) => {
    const src = strParam(values,'img','')
    paintScore(ctx, n, work.width, work.height, values, timeOf(item), item.duration ?? 4,src ? pictOf(tools.image(src)) : null)
  }
}

for (const [id, number] of mv18Index) {
  EB8_MV_PAINTERS[id] = (work, ctx, _box, item, values, tools) => {
    const src = strParam(values, 'img', '')
    paintMv18(ctx, number, work.width, work.height, values, timeOf(item), item.duration ?? 4, src ? pictOf(tools.image(src)) : null)
  }
}

export function paintEb8MvThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  const tracked = scoreIndex.get(id)
  if (tracked) {
    paintScore(ctx, tracked, width, height, {}, .36, 1)
    return true
  }
  const number = mv18Index.get(id)
  if (number) {
    paintMv18(ctx, number, width, height, {}, 2.76, 4)
    return true
  }
  const style = byId.get(id)
  if (!style) return false
  draw(ctx, width, height, style, {}, 2.76, 4)
  return true
}

export function paintEditor8Mv(ctx: Ctx, id: string, width: number, height: number, values: MotionValues, time: number, duration: number, image: CanvasImageSource | null): void {
  if(scoreIndex.has(id)||mv18Index.has(id))return paintMvLayer(ctx,id,width,height,values,time,duration,image)
  withPaintObjects(ctx,values,(surface,at)=>paintMvLayer(surface,id,width,height,values,at??time,duration,image),time)
}
function paintMvLayer(ctx:Ctx,id:string,width:number,height:number,values:MotionValues,time:number,duration:number,image:CanvasImageSource|null){
  const tracked = scoreIndex.get(id)
  if (tracked) return paintScore(ctx, tracked, width, height, values, time, duration, pictOf(image))
  const style = byId.get(id)
  const number = mv18Index.get(id)
  if (number) return paintMv18(ctx, number, width, height, values, time, duration, pictOf(image))
  if (style) draw(ctx, width, height, style, values, time, duration, pictOf(image))
}
