import { mvPostValue, registerMvPost, traceGlow as glows, tracePasses } from './mv18Post'
import { inspectingObjects, registerPaintNode, withPaintObjects } from './paintObjects'
import type { ObjectState } from './objectLayers'
import { inflateSync, strFromU8 } from 'fflate'
import { MV18_CUTS, MV18_PRESETS, mv18Photo, mv18ScoreId } from '@kb/project-schema'
import { effectFont, effectFontOptions } from './effectFonts'
import { P } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'
import type { EffectAssetDef } from './effects'
import { tracks } from './mv18TrackData'
import type { Pict } from './fxWgKit'
import { paintRecast } from './mv18Recast'
import { framePass, disposeMvFramePass } from './mv18FramePass'

type Layer = [number, number, number, number, number, number, string]
type Score = {
  w: number
  h: number
  sec: number
  ts: number[]
  frames: [number, number, Layer[]][]
  light?: number[][]
}
const cache = new Map<number, Score>()
export function scoreFor(n: number): Score {
  let score = cache.get(n)
  if (!score) {
    score = JSON.parse(strFromU8(inflateSync(Uint8Array.from(atob(tracks[n]), (c) => c.charCodeAt(0))))) as Score
    if (cache.size >= 3) cache.delete(cache.keys().next().value!)
    cache.set(n, score)
  }
  return score
}
export const scoreIndex = new Map(
  Object.keys(MV18_CUTS)
    .map(Number)
    .map((n) => [mv18ScoreId(n), n])
)
export const scoreAssets: EffectAssetDef[] = Array.from(scoreIndex, ([id, n]) => {
  const [, name, , , , , , font] = MV18_PRESETS[n - 1],
    count = MV18_CUTS[n].at(-1)!
  const edited = [{ key: 'text', not: [''] }]
  return {
    id,
    name: '18 · ' + n + ' ' + name + ' · 逐帧',
    category: 'editor8mv',
    durationFrames: count,
    params: [
      ...(mv18Photo(n) ? [P.image('img', '替换底片的照片')] : []),
      P.text('text', '换词（留空用原字形）', ''),
      { ...P.text('wordTimes', '词起点（秒，用 | 分隔）', ''), when: [{ key: 'text', has: '|' }] },
      {
        ...P.pick('performance', '编排', 'trace', [
          ['trace', '逐帧换词'],
          ['studio', '全新编排']
        ]),
        when: edited
      },
      { ...P.pick('font', '换词字体', font, effectFontOptions()), when: edited },
      P.num('first', '起始帧', 0, 0, count - 1, 1, '帧', 'anim'),
      P.num('last', '结束帧（含）', count - 1, 0, count - 1, 1, '帧', 'anim'),
      P.num('size', '前景缩放', 1, 0.1, 3, 0.01),
      P.num('x', '横向锚点', 0.5, 0, 1, 0.005),
      P.num('y', '纵向锚点', 0.5, 0, 1, 0.005),
      P.num('angle', '前景旋转', 0, -180, 180, 1, '°'),
      P.color('tint', '前景染色', '#ffffff'),
      ...(glows(n) ? [P.num('glow', '辉光', 1, 0, 3, 0.02)] : []),
      P.num('grain', '胶片磨损', glows(n) ? 0.83 : 0, 0, 3, 0.02),
      ...(!mv18Photo(n) ? [P.num('backgroundOpacity', '场景不透明度', 1, 0, 1, 0.01)] : [])
    ]
  }
})
function color(c: number, t: number) {
  return 'rgb(' + [16, 8, 0].map((s) => Math.round((((c >> s) & 255) * ((t >> s) & 255)) / 255)).join(',') + ')'
}
function frameAt(s: Score, values: MotionValues, time: number, duration: number) {
  let a = Math.max(0, Math.min(s.ts.length - 1, Math.round(numParam(values, 'first', 0))))
  let b = Math.max(a, Math.min(s.ts.length - 1, Math.round(numParam(values, 'last', s.ts.length - 1))))
  const start = s.ts[a],
    len = (s.ts[b + 1] ?? s.sec) - start
  const stamp = start + len * Math.min(1, Math.max(0, time / Math.max(1e-6, duration)))
  while (a < b) {
    const m = (a + b + 1) >> 1
    if (stamp + 0.0002 >= s.ts[m]) a = m
    else b = m - 1
  }
  return a
}
let layer: HTMLCanvasElement
export function disposeMvScore() {
  if (layer) layer.width = layer.height = 0
  disposeMvFramePass()
}
/** Keep the silhouette's original centre and baseline on retyping. Roll is in
 * screen space and is interpolated through the camera moves, not tied to BPM. */
function replace(
  c: CanvasRenderingContext2D,
  n: number,
  frame: number,
  s: Score,
  layers: Layer[],
  tint: number,
  values: MotionValues,
  text: string,
  time: number
) {
  const words = text.split(/[|\n]/).filter(Boolean),
    starts = strParam(values, 'wordTimes', '').split('|').map(Number)
  const visible = starts.length === words.length ? words.filter((_, i) => time >= starts[i]) : words
  if (!visible.length) return
  const sorted = layers.slice().sort((a, b) => b[3] * b[4] - a[3] * a[4])
  const main = sorted.filter((l) => l[3] * l[4] >= sorted[0][3] * sorted[0][4] * 0.12)
  const x = Math.min(...main.map((l) => l[1])),
    y = Math.min(...main.map((l) => l[2]))
  const w = Math.max(...main.map((l) => l[1] + l[3])) - x,
    h = Math.max(...main.map((l) => l[2] + l[4])) - y
  const roll =
    n === 13
      ? [
          [0, 0],
          [44, -7],
          [70, 10],
          [102, -9],
          [118, -39],
          [137, 2],
          [172, 12],
          [194, 180],
          [217, 111],
          [240, -15]
        ]
      : n === 18
        ? [
            [0, 0],
            [40, -6],
            [70, 12],
            [92, 8],
            [110, -47],
            [134, 1],
            [156, 45],
            [182, 178],
            [197, 181],
            [216, 78],
            [245, -14]
          ]
        : []
  let ang = 0
  for (let j = 1; j < roll.length; j++) {
    const [a, u] = roll[j - 1],
      [b, v] = roll[j]
    if (frame >= a) ang = u + (v - u) * Math.min(1, (frame - a) / (b - a))
  }
  c.save()
  c.translate(x + w / 2, y + h / 2)
  c.rotate((ang * Math.PI) / 180)
  c.font = effectFont(strParam(values, 'font', MV18_PRESETS[n - 1][7]), 140)
  c.textAlign = 'center'
  c.textBaseline = 'alphabetic'
  const rows = Math.max(1, Math.min(visible.length, Math.round((h / Math.max(1, w)) * 2.6), 6))
  const step = Math.min(h / rows, s.w * 0.4)
  for (let i = 0; i < rows; i++) {
    const word = visible
      .slice(Math.round((i * visible.length) / rows), Math.round(((i + 1) * visible.length) / rows))
      .join(' ')
    const m = c.measureText(word),
      t = m.actualBoundingBoxAscent,
      b = m.actualBoundingBoxDescent
    const sx = Math.min(Math.max(w, s.w * 0.14) / Math.max(1, m.width), step / 55)
    c.save()
    c.translate(0, (i - (rows - 1) * 0.5) * step)
    c.scale(sx, Math.min((step * 0.94) / Math.max(1, t + b), sx * 2.7))
    c.fillStyle = color(main[i % main.length][5], tint)
    c.fillText(word, 0, (t - b) / 2)
    c.restore()
  }
  c.restore()
}
export function paintScore(
  ctx: CanvasRenderingContext2D,
  n: number,
  width: number,
  height: number,
  values: MotionValues,
  time: number,
  duration: number,
  pic?: Pict | null
) {
  if (strParam(values, 'performance', 'trace') === 'studio' && strParam(values, 'text', '').trim())
    return paintRecast(ctx, n, width, height, values, time, duration, pic)
  const s = scoreFor(n),
    f = frameAt(s, values, time, duration)
  const timeNow=time
  const [bg] = s.frames[f],
    mixed = mv18Photo(n)
  layer ??= document.createElement('canvas')
  // Rasterise small gallery and inspector previews at twice the target size.
  const ratio = Math.min(1, 2 * Math.min(width / s.w, height / s.h))
  const lw = Math.max(1, Math.round(s.w * ratio)),
    lh = Math.max(1, Math.round(s.h * ratio))
  if (layer.width !== lw || layer.height !== lh) {
    layer.width = lw
    layer.height = lh
  }
  const context = layer.getContext('2d', { willReadFrequently: true })!
  context.clearRect(0, 0, lw, lh)
  const scale = numParam(values, 'size', 1)
  const tint = parseInt(strParam(values, 'tint', '#ffffff').slice(1), 16)
  const text = strParam(values, 'text', '').trim()
  // The video track contains paths and subtitles. Discover them on the layer
  // before framePass rasterizes them together with the background.
  if(inspectingObjects()&&!mixed)registerPaintNode({key:'mv_base',kind:'shape',name:'背景',color:'#'+(bg & 0xffffff).toString(16).padStart(6,'0'),children:[]})
  withPaintObjects(context,values,(c,timeAt)=>{
    const time=timeAt??timeNow
    const f=frameAt(s,values,time,duration)
    const layers=s.frames[f][2]
    c.save()
    c.scale(lw / s.w, lh / s.h)
    c.translate(numParam(values, 'x', 0.5) * s.w, numParam(values, 'y', 0.5) * s.h)
    c.rotate((numParam(values, 'angle', 0) * Math.PI) / 180)
    c.scale(scale, scale)
    c.translate(-s.w / 2, -s.h / 2)
    let words = text ? layers.filter((l) => l[0] !== 9) : layers
    // Photo montages can have stretches without a detached glyph. Keep custom
    // captions readable there rather than dropping the requested line entirely.
    if (text && mixed && !words.length) words = [[0, s.w * 0.16, s.h * 0.42, s.w * 0.68, s.h * 0.16, 0xffffff, '']]
    if (text && words.length) replace(c, n, f, s, words, tint, values, text, time)
    {
      c.lineJoin = 'round'
      c.lineWidth = 0.98
      for (const [code, x, y, , , rgb, d] of layers) {
        if (text && code !== 9) continue
        if (code === 9) {
          c.save()
          c.setTransform(lw / s.w, 0, 0, lh / s.h, 0, 0)
        }
        const path = new Path2D(d)
        c.translate(x + 0.5, y + 0.5)
        c.fillStyle = c.strokeStyle = color(rgb, code === 9 ? 0xffffff : tint)
        c.fill(path, 'evenodd')
        c.stroke(path)
        c.translate(-x - 0.5, -y - 0.5)
        if (code === 9) c.restore()
      }
    }
    c.restore()
  },time)
  const passes=tracePasses(n,values)
  if(inspectingObjects()){
    registerMvPost(passes)
    return
  }
  const state: ObjectState|undefined=typeof values.__objectState==='string'?JSON.parse(values.__objectState):undefined
  const pass=(key:keyof typeof passes)=>mvPostValue(state,key,()=>passes[key])
  const base=state?.items.find(e=>e.key==='mv_base')
  const opacity = mixed ? 0 : numParam(values, 'backgroundOpacity', 1)*(state?.keys.includes('mv_base')&&!base?0:base?.alpha??1)
  const ground=base?.tint?parseInt(base.tint.slice(1),16):bg
  const out = framePass(
    layer,
    n,
    f,
    ground,
    s.light?.[f] ?? [],
    pass('glow'),
    opacity,
    pass('grain'),
    { rgb:pass('rgb'), grid:pass('grid'), blur:pass('blur'), flecks:pass('flecks') },
    !text &&
      tint === 0xffffff &&
      scale === 1 &&
      numParam(values, 'x', 0.5) === 0.5 &&
      numParam(values, 'y', 0.5) === 0.5 &&
      numParam(values, 'angle', 0) === 0
  )
  const r = Math.min(width / s.w, height / s.h),
    w = Math.round(s.w * r),
    h = Math.round(s.h * r)
  ctx.save()
  if (mixed && pic) {
    const scale = Math.max(w / pic.iw, h / pic.ih)
    ctx.drawImage(
      pic.img,
      (pic.iw - w / scale) / 2,
      (pic.ih - h / scale) / 2,
      w / scale,
      h / scale,
      (width - w) / 2,
      (height - h) / 2,
      w,
      h
    )
  }
  if (!mixed && (w < width || h < height)) {
    ctx.fillStyle = color(ground, 0xffffff)
    ctx.globalAlpha *= opacity
    ctx.fillRect(0, 0, width, height)
  }
  ctx.drawImage(out, (width - w) / 2, (height - h) / 2, w, h)
  ctx.restore()
}
