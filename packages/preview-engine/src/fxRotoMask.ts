/**
 * 逐帧遮罩（fx-roto-mask）：把一个或几个 .kbroto 逐帧遮罩（SAM 2.1 跟踪 / AI 抠像的产物，格式见 rotoCodec.ts）
 * 按作用目标这一帧的素材时间贴到这一层上 —— 只留遮罩里的主体，或者反选：把主体挖掉、留下其余。
 *
 * 和「自定义抠像」fx-brush-matte 的区别：不需要参考帧上的智能遮罩、提示签名那一套，遮罩文件是对话里的工具算好直接写进来的；
 * 能同时用好几个文件（几个人各跟一次，合起来挖掉）。
 *
 * 用在「人物显隐」上（make_person_vanish）：原画面的一份复制上挂它（反选 = 挖掉要去掉的人），下面垫一张算好的空景图，
 * 挖空的地方透出空景 —— 人就从画面里没了，其余部分照常在动。
 *
 * 遮罩按素材时间存：片段挪位置、裁入点、变速都对得上；换了素材（参数 asset 和作用目标的素材对不上）就不生效。
 * id / 参数名会存进工程，发布后不能改。
 */
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { paintSourceAlpha, type SrcMap } from './fxTrack'
import { rotoFrameAt } from './rotoMasks'
import { B, R, T, clamp, type Ctx, type FxItem } from './fxWgKit'
import { previewLog } from './previewLog'

export const ROTO_MASK_ID = 'fx-roto-mask'
export const ROTO_MASK_IDS: ReadonlySet<string> = new Set([ROTO_MASK_ID])

export type RotoMaskEffectDef = { id: string; name: string; category: 'key'; durationFrames: number; params: MotionParamDef[] }

const ROTO_MASK_PARAMS: MotionParamDef[] = [
  { ...T('rotos', '逐帧遮罩文件（对话里的工具写入，多个用 | 分开）', ''), hidden: true },
  { ...T('asset', '遮罩对应的素材 id（换了素材就不生效）', ''), hidden: true },
  B('invert', '反选（挖掉遮罩里的主体、留下其余）', 'look', false),
  R('choke', '边缘收缩 / 扩展（负=往里收、正=往外扩）', 'look', -1, 1, 0.05, 0),
  R('soften', '羽化', 'look', 0, 1, 0.01, 0.5)
]

export const ROTO_MASK_ASSETS: RotoMaskEffectDef[] = [
  { id: ROTO_MASK_ID, name: '逐帧遮罩（AI 跟踪出的主体：只留 / 挖掉）', category: 'key', durationFrames: 150, params: ROTO_MASK_PARAMS }
]

/** 参数里的遮罩文件路径（引擎的准备遍据此先读文件，导出等它们读完） */
export function rotoMaskPaths(values: MotionValues | undefined): string[] {
  const raw = strParam(values, 'rotos', '')
  return raw
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean)
}

type RotoItem = FxItem & { srcTime?: number; targetAssetId?: string }

export type RotoMaskTools = {
  values: (item: FxItem) => MotionValues
  map: SrcMap
  scratch: (slot: string, width: number, height: number) => { canvas: HTMLCanvasElement; ctx: Ctx } | null
}

export function applyRotoMaskWork(work: HTMLCanvasElement, ctx: Ctx, effects: FxItem[], tools: RotoMaskTools): void {
  let item: RotoItem | undefined
  for (const e of effects) if (e.id === ROTO_MASK_ID) item = e as RotoItem
  if (!item) return
  const W = work.width
  const H = work.height
  if (W < 2 || H < 2) return
  const v = tools.values(item)
  const paths = rotoMaskPaths(v)
  if (!paths.length) return
  const asset = strParam(v, 'asset', '')
  if (asset && item.targetAssetId && asset !== item.targetAssetId) {
    previewLog.warnOnce(`roto-mask-asset:${item.clipId ?? ''}`, 'roto', '逐帧遮罩是对别的素材算的，这一层换了素材，遮罩不生效', { 遮罩素材: asset, 当前素材: item.targetAssetId })
    return
  }
  const time = item.srcTime
  if (typeof time !== 'number' || !Number.isFinite(time)) return
  const invert = boolParam(v, 'invert', false)
  const choke = clamp(numParam(v, 'choke', 0), -1, 1)
  const blurPx = clamp(numParam(v, 'soften', 0.5), 0, 1) * Math.min(W, H) * 0.004
  const union = tools.scratch('roto-mask-union', W, H)
  const one = tools.scratch('roto-mask-one', W, H)
  if (!union || !one) return
  let painted = 0
  for (const path of paths) {
    const frame = rotoFrameAt(path, time, choke)
    if (!frame || frame === 'pending' || !frame.present) continue
    one.ctx.setTransform(1, 0, 0, 1, 0, 0)
    one.ctx.clearRect(0, 0, W, H)
    paintSourceAlpha(one.ctx, { key: frame.key, w: frame.w, h: frame.h, rect: [0, 0, 1, 1], alpha: frame.alpha }, tools.map, blurPx)
    union.ctx.drawImage(one.canvas, 0, 0)
    painted += 1
  }
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = 'none'
  ctx.globalAlpha = 1
  if (!painted) {
    // 这一帧主体不在（或遮罩还没读进来）：反选 = 什么都不挖；只留主体 = 这一层整个不显示
    if (!invert) ctx.clearRect(0, 0, W, H)
    ctx.restore()
    return
  }
  ctx.globalCompositeOperation = invert ? 'destination-out' : 'destination-in'
  ctx.drawImage(union.canvas, 0, 0)
  ctx.restore()
}

export function paintRotoMaskThumb(ctx: Ctx, id: string, width: number, height: number): boolean {
  if (!ROTO_MASK_IDS.has(id)) return false
  ctx.save()
  const g = ctx.createLinearGradient(0, 0, 0, height)
  g.addColorStop(0, '#8EC5FF')
  g.addColorStop(1, '#E7D3A8')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)
  // 一个实人 + 一个被挖掉的虚线轮廓
  const fig = (cx: number, dashed: boolean): void => {
    const h = height * 0.6
    const p = new Path2D()
    p.arc(cx, height - h + h * 0.13, h * 0.13, 0, Math.PI * 2)
    p.moveTo(cx - h * 0.2, height)
    p.quadraticCurveTo(cx - h * 0.22, height - h * 0.62, cx, height - h * 0.7)
    p.quadraticCurveTo(cx + h * 0.22, height - h * 0.62, cx + h * 0.2, height)
    p.closePath()
    if (dashed) {
      ctx.setLineDash([Math.max(2, height * 0.04), Math.max(2, height * 0.03)])
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'
      ctx.lineWidth = Math.max(1.5, height * 0.02)
      ctx.stroke(p)
      ctx.setLineDash([])
    } else {
      ctx.fillStyle = '#26303B'
      ctx.fill(p)
    }
  }
  fig(width * 0.34, false)
  fig(width * 0.66, true)
  ctx.restore()
  return true
}
