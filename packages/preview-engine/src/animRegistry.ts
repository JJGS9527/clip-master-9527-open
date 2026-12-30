/**
 * 手绘动画 → 动效面板「手绘动画」分类里的一个动效（kb-motion:<id>），时间线预览和导出都按它画。
 *
 * 片段时长和动画时长脱钩：动画按自己的 fps 播（不随片段拉长而变慢），
 * 片段比动画长时循环或停在最后一帧（片段参数「片段比动画长时」可改）。
 * 停帧期间画面不变：同一张画、同一组表演轨变体、同一个镜头位置时直接复用上一次画好的画布。
 */
import { animationPaint } from './animElements'
import type { ObjectState } from './objectLayers'
import { ProjectIndex } from './projectIndex'
import {
  animDurationSec,
  animFrameAtTick,
  animTickAtTime,
  animTrackVariantAt,
  parseAnimDoc,
  type AnimDoc
} from './animDoc'
import { animCameraAt, paintAnimFrame } from './animPaint'
import { registerAnimMotion, setAnimMotionAssets, unregisterAnimMotion, type MotionAssetDef } from './motion'
import type { MotionValues } from './motionParams'

const docs = new Map<string, AnimDoc>()
export const embeddedAnimations = new ProjectIndex<AnimDoc>()
let lastFrame = new WeakMap<AnimDoc,{doc:AnimDoc;key:string;canvas:HTMLCanvasElement}>()

export function animDocById(id: string): AnimDoc | undefined {
  return embeddedAnimations.get(id) ?? docs.get(id)
}

export function registeredAnimDocs(): AnimDoc[] {
  return [...docs.values()]
}

function drawAnimAsset(ctx: CanvasRenderingContext2D, doc: AnimDoc, p: number, w: number, h: number, values?: MotionValues): void {
  const clip = Number(values?.__clipSec)
  const clipSec = clip > 0 ? clip : animDurationSec(doc)
  const loop = values?.animLoop === 'hold' ? false : values?.animLoop === 'loop' ? true : doc.loop
  const tick = animTickAtTime(doc, Math.min(1, Math.max(0, p)) * clipSec, loop)
  const index = animFrameAtTick(doc, tick)
  const cover = values?.fit === 'cover'
  const s = cover ? Math.max(w / doc.width, h / doc.height) : Math.min(w / doc.width, h / doc.height)
  const dw = doc.width * s
  const dh = doc.height * s
  const m = ctx.getTransform()
  const dev = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1
  const pw = Math.max(1, Math.min(4096, Math.round(dw * dev)))
  const ph = Math.max(1, Math.min(4096, Math.round(dh * dev)))
  const boil = doc.boil.amp > 0 ? Math.floor((tick / Math.max(1, doc.fps)) * doc.boil.fps) % 3 : 0
  const cam = doc.camera.length ? animCameraAt(doc, tick) : null
  const tracks = doc.tracks.length ? doc.tracks.map((t) => animTrackVariantAt(doc, t.part, tick) ?? '').join(',') : ''
  const state=typeof values?.__objectState==='string'?values.__objectState:''
  const key = `${state}|${index}|${pw}x${ph}|${boil}|${cam ? `${cam.x.toFixed(1)},${cam.y.toFixed(1)},${cam.zoom.toFixed(4)},${cam.rot.toFixed(2)}` : ''}|${tracks}`
  let hit = lastFrame.get(doc)
  if (!hit || hit.doc !== doc || hit.key !== key) {
    const canvas = hit && hit.canvas.width === pw && hit.canvas.height === ph ? hit.canvas : document.createElement('canvas')
    canvas.width = pw
    canvas.height = ph
    const g = canvas.getContext('2d')
    if (!g) return
    g.setTransform(pw / doc.width, 0, 0, ph / doc.height, 0, 0)
    paintAnimFrame(g,doc,index,state?animationPaint(doc,JSON.parse(state) as ObjectState,tick,loop):{tick,camera:true,boil:true})
    hit = { doc, key, canvas }
    lastFrame.set(doc, hit)
  }
  ctx.drawImage(hit.canvas, (w - dw) / 2, (h - dh) / 2, dw, dh)
}

export function animDocToAsset(doc: AnimDoc): MotionAssetDef {
  const sec = animDurationSec(doc)
  return {
    id: doc.id,
    name: doc.name,
    category: 'anim',
    durationFrames: Math.max(1, Math.round(sec * 30)),
    transparent: !doc.bg,
    animated: true,
    ownsText: true,
    ownParams: [
      {
        key: 'fit',
        label: '铺放',
        type: 'select',
        group: 'look',
        default: 'contain',
        options: [
          { value: 'contain', label: '完整放进画面' },
          { value: 'cover', label: '铺满画面（裁掉多出来的边）' }
        ]
      },
      {
        key: 'animLoop',
        label: '片段比动画长时',
        type: 'select',
        group: 'anim',
        default: doc.loop ? 'loop' : 'hold',
        options: [
          { value: 'loop', label: '循环播放' },
          { value: 'hold', label: '停在最后一帧' }
        ]
      }
    ],
    note: `手绘动画：${doc.frames.length} 张画 · ${doc.fps} fps · ${sec.toFixed(1)} 秒${doc.bg ? '' : ' · 透明底'}`,
    draw: (ctx, p, w, h, values) => drawAnimAsset(ctx, doc, p, w, h, values)
  }
}

/** 注册（或替换）一份手绘动画 */
export function registerAnimDoc(doc: AnimDoc): { ok: boolean; message: string } {
  unregisterAnimMotion(doc.id)
  const result = registerAnimMotion(animDocToAsset(doc))
  if (result.ok) docs.set(doc.id, doc)
  lastFrame.delete(doc)
  return result
}

export function unregisterAnimDoc(id: string): void {
  unregisterAnimMotion(id)
  docs.delete(id)
}

/** 整批替换（启动 / 换工程时，从磁盘读出来的全部手绘动画） */
export function loadAnimDocs(list: unknown[]): { loaded: number; failed: Array<{ id?: string; message: string }> } {
  const failed: Array<{ id?: string; message: string }> = []
  const next: AnimDoc[] = []
  for (const raw of list) {
    const parsed = parseAnimDoc(raw)
    if (parsed.ok) next.push(parsed.doc)
    else failed.push({ id: raw && typeof raw === 'object' ? String((raw as { id?: unknown }).id ?? '') : undefined, message: parsed.message })
  }
  docs.clear()
  lastFrame=new WeakMap()
  for (const doc of next) docs.set(doc.id, doc)
  setAnimMotionAssets(next.map(animDocToAsset))
  return { loaded: next.length, failed }
}
