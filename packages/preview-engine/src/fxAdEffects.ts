/**
 * 蓝阶实验室新一批视频效果（冰蓝演示台 / 人像展台 / 立体素材卡 / 蓝光过场，各 20 款）：资源表、画法分发、缩略图。
 * 由 fxAiDepth.ts 并进 AI_DEPTH_FX_ASSETS / AI_DEPTH_PAINTERS，effects.ts 不用另外登记。
 */
import { AD_GROUPS, AD_PRESETS, type AdPreset } from '@kb/project-schema'
import type { EffectAssetDef } from './effects'
import type { Eb3Painter } from './fxEb3'
import { faceRect, pictOf, timeOf } from './fxWgKit'
import { strParam, type MotionValues } from './motionParams'
import { clamp } from './motionLib/kit'
import { paintStage, stageFade, stageParams } from './fxAdStage'
import { hostParams } from './fxAdHostKit'
import { paintHost } from './fxAdHost'
import { mediaParams, SLOT_KEYS, type Pic } from './fxAdMediaKit'
import { paintMedia } from './fxAdMedia'
import { transParams } from './fxAdTransKit'
import { paintTrans } from './fxAdTrans'

const EFFECT_GROUPS = ['stage', 'host', 'media', 'trans'] as const
type FxGroup = (typeof EFFECT_GROUPS)[number]
const isFx = (p: AdPreset): p is AdPreset & { group: FxGroup } => (EFFECT_GROUPS as readonly string[]).includes(p.group)
const presets = AD_PRESETS.filter(isFx)

const PARAMS: Record<FxGroup, (p: AdPreset) => EffectAssetDef['params']> = { stage: stageParams, host: hostParams, media: mediaParams, trans: transParams }

export const AD_FX_ASSETS: EffectAssetDef[] = presets.map((p) => ({
  id: p.id,
  name: p.name,
  category: 'aidepth',
  durationFrames: Math.round(AD_GROUPS[p.group].sec * 30),
  params: PARAMS[p.group](p)
}))
export const AD_FX_IDS = new Set(presets.map((p) => p.id))

type Run = { c: CanvasRenderingContext2D; w: number; h: number; t: number; D: number; v: MotionValues; snap: HTMLCanvasElement | null; pics: Pic[]; face: { x: number; y: number; w: number; h: number } }

function run(p: AdPreset & { group: FxGroup }, r: Run): void {
  const { c, w, h, t, D, v } = r
  if (p.group === 'stage') paintStage(c, w, h, p.index, v, t, stageFade(t, D, v))
  else if (p.group === 'host') paintHost(p, { c, w, h, t, D, v, snap: r.snap, face: r.face })
  else if (p.group === 'media') paintMedia(p, { c, w, h, t, D, v, pics: r.pics, face: r.face })
  else paintTrans(c, w, h, p.index, clamp(t / Math.max(0.05, D)), t, v)
}

export const AD_FX_PAINTERS: Record<string, Eb3Painter> = Object.fromEntries(presets.map((p) => [p.id, ((work, c, box, item, v, tools) => {
  const w = work.width
  const h = work.height
  const t = timeOf(item)
  const D = Math.max(0.1, item.duration ?? AD_GROUPS[p.group].sec)
  const snap = p.group === 'host' ? tools.snapshot('er1-s9-host', work) : null
  const pics: Pic[] = p.group === 'media' ? SLOT_KEYS.slice(0, p.slots ?? 1).map((key) => {
    const path = strParam(v, key, '')
    return path ? pictOf(tools.image(path)) : null
  }) : []
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  run(p, { c, w, h, t, D, v, snap, pics, face: faceRect(item, box) })
  c.restore()
}) satisfies Eb3Painter]))

/** 缩略图：假口播画面（人形剪影）+ 这一款停稳时的样子 */
export function paintAdThumb(c: CanvasRenderingContext2D, id: string, w: number, h: number): boolean {
  const p = presets.find((x) => x.id === id)
  if (!p) return false
  const v: MotionValues = Object.fromEntries(PARAMS[p.group](p).map((d) => [d.key, d.default]))
  const fake = document.createElement('canvas')
  fake.width = w
  fake.height = h
  const g = fake.getContext('2d')!
  const bg = g.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#5B6F86')
  bg.addColorStop(1, '#2B3442')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#C9D3DE'
  g.beginPath(); g.ellipse(w * 0.5, h * 0.38, h * 0.12, h * 0.15, 0, 0, Math.PI * 2); g.fill()
  g.beginPath(); g.ellipse(w * 0.5, h * 0.95, h * 0.32, h * 0.36, 0, 0, Math.PI * 2); g.fill()
  c.save()
  if (p.group !== 'host' && p.group !== 'stage') c.drawImage(fake, 0, 0)
  const D = AD_GROUPS[p.group].sec
  const t = p.group === 'trans' ? D * 0.4 : D * 0.55
  run(p, { c, w, h, t, D, v, snap: fake, pics: [], face: { x: w * 0.42, y: h * 0.24, w: w * 0.16, h: h * 0.3 } })
  c.restore()
  return true
}
