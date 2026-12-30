/**
 * 「跟踪」分类的效果：平面跟踪 / 人脸跟踪，以及自定义抠像「跟着跟踪走」的那部分绘制。
 *
 * 跟踪本身不在这里算（那是 OpenCV Worker 的事，见 apps/desktop/src/renderer/src/lib/cv）。
 * 这里只做两件事：按当帧的素材时间从跟踪数据里取出区域，然后对区域打码 / 模糊 / 贴图 / 遮挡 /
 * 压暗 / 抠留 / 抠掉。预览和导出走同一条管线（导出的离屏引擎跑的就是这份代码）。
 *
 * ## 区域和跟踪数据是分开存的
 *
 * - `region`：参考帧（`refTime`）上的区域四角，源画面归一化；
 * - `track`：逐帧四角（tracking.ts 的 encodeTrack），描述的是**平面怎么动**。
 *
 * 当帧区域 = H(参考帧 → 当帧) · region，H 由跟踪数据里参考帧和当帧的四角算出。
 * 所以跟踪完再调区域（扩一点、挪一点）不用重跟 —— 和 Mocha 的「跟踪平面、再调表面」一个思路。
 */
import { motionPicture } from './motionImages'
import { boolParam, numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { effectFontOptions } from './effectFonts'
import {
  applyMat3,
  decodeTrack,
  mapQuad,
  mat3Invert,
  parseQuad,
  quadEllipsePoints,
  quadToQuadMat,
  rectQuad,
  scaleQuad,
  trackQuadOf,
  trackSampleAt,
  type Mat3,
  type Quad,
  type TrackData
} from './tracking'

type Box = { x: number; y: number; w: number; h: number }

export type TrackFxItem = {
  id: string
  params?: MotionValues
  clipId?: string
  srcTime?: number
  targetAssetId?: string
  face?: { x: number; y: number; w: number; h: number }
}

type EffectDef = { id: string; name: string; category: 'track'; durationFrames: number; params: MotionParamDef[] }

// ── 参数小工具 ──────────────────────────────────────────────────────
const R = (key: string, label: string, group: MotionParamDef['group'], min: number, max: number, step: number, def: number, unit?: string): MotionParamDef => ({
  key,
  label,
  type: 'range',
  group,
  min,
  max,
  step,
  default: def,
  ...(unit ? { unit } : {})
})
const C = (key: string, label: string, def: string): MotionParamDef => ({ key, label, type: 'color', group: 'look', default: def })
const B = (key: string, label: string, group: MotionParamDef['group'], def: boolean): MotionParamDef => ({ key, label, type: 'toggle', group, default: def })
const S = (key: string, label: string, group: MotionParamDef['group'], def: string, options: Array<[string, string]>): MotionParamDef => ({
  key,
  label,
  type: 'select',
  group,
  default: def,
  options: options.map(([value, name]) => ({ value, label: name }))
})
/** 内部数据（预览里框选 / 「开始跟踪」生成的）：面板不显示、不算画面文字 */
const HT = (key: string, label: string): MotionParamDef => ({ key, label, type: 'text', group: 'text', default: '', hidden: true })

export const TRACKER_OPTIONS: Array<[string, string]> = [
  ['perspective', '平面 · 透视（屏幕 / 纸面 / 墙面，四角各自动）'],
  ['affine', '平面 · 仿射（不含透视）'],
  ['similarity', '平面 · 位移 + 缩放 + 旋转'],
  ['translation', '平面 · 只跟位移'],
  ['face', '人脸（自动识别，逐帧检测）']
]

/** 跟踪相关的内部参数（自定义抠像也带这一套） */
export function trackDataParams(): MotionParamDef[] {
  return [
    HT('region', '跟踪区域（预览里框选，参考帧上的四角）'),
    // 参考帧（素材时间，秒）；-1 = 还没定。数值参数，面板里藏起来
    { key: 'refTime', label: '参考帧（素材秒）', type: 'range', group: 'transform', min: -1, max: 36000, step: 0.001, default: -1, hidden: true },
    HT('track', '跟踪数据（「开始跟踪」生成）'),
    HT('trackAsset', '跟踪数据对应的素材'),
    HT('face', '人脸跟踪：参考帧上选中的那张脸')
  ]
}

function trackParams(kind: 'plane' | 'face'): MotionParamDef[] {
  return [
    S('apply', '跟踪后做什么', 'look', 'mosaic', [
      ['mosaic', '马赛克（打码）'],
      ['blur', '模糊'],
      ['image', '贴图（替换屏幕 / 跟着走的贴纸）'],
      ['color', '纯色遮挡'],
      ['spotlight', '聚光（区域外压暗）'],
      ['keep', '只留区域（区域外透明）'],
      ['cut', '挖掉区域（区域内透明）'],
      ['none', '只显示跟踪框（不改画面）']
    ]),
    S('tracker', '跟踪方式', 'look', kind === 'face' ? 'face' : 'perspective', TRACKER_OPTIONS),
    S('shape', '区域形状', 'look', kind === 'face' ? 'ellipse' : 'quad', [
      ['quad', '四边形（跟着透视）'],
      ['ellipse', '椭圆（内切于四边形）']
    ]),
    R('mosaic', '马赛克格数（横向）', 'look', 3, 60, 1, 12),
    R('blurAmt', '模糊强度', 'look', 0, 1, 0.01, 0.55),
    // 贴图从素材库选（不是素材位：素材位会把同时段 V2 上的 B-roll 收走，打码时 B-roll 莫名消失）
    { key: 'image', label: '贴图（从素材库选图片）', type: 'image', group: 'image', default: '', material: false },
    S('fit', '贴图铺法', 'look', 'stretch', [
      ['stretch', '拉伸铺满四角（屏幕替换）'],
      ['contain', '完整放进去（留边）'],
      ['cover', '铺满裁切']
    ]),
    C('fill', '遮挡颜色', '#111111'),
    R('dim', '聚光：区域外压暗', 'look', 0, 1, 0.01, 0.65),
    R('expand', '区域扩边（相对区域大小）', 'transform', -0.5, 1, 0.01, kind === 'face' ? 0.1 : 0),
    R('feather', '边缘羽化', 'look', 0, 1, 0.01, kind === 'face' ? 0.2 : 0.1),
    R('opacity', '不透明度', 'look', 0, 1, 0.01, 1),
    R('smooth', '平滑（前后各几帧）', 'look', 0, 12, 1, kind === 'face' ? 2 : 0),
    B('show', '预览里显示跟踪框（导出不带）', 'look', true),
    ...trackDataParams()
  ]
}

// ── 跟踪完做别的事（fxTrackPlus.ts 画）：屏幕放视频、绑定贴纸、标注、放大镜、稳定、光效 ──────────

const SIDE_OPTIONS: Array<[string, string]> = [
  ['auto', '自动（往画面中间那边）'],
  ['left', '左边'],
  ['right', '右边'],
  ['up', '上边'],
  ['down', '下边']
]

/** 这几款共用的跟踪参数（和平面跟踪同一套：框选区域、开始跟踪、平滑、跟踪框） */
function plusTrackParams(o: { tracker: string; smooth?: number; show?: boolean; shape?: boolean }): MotionParamDef[] {
  return [
    S('tracker', '跟踪方式', 'look', o.tracker, TRACKER_OPTIONS),
    ...(o.shape
      ? [
        S('shape', '区域形状', 'look', 'quad', [
          ['quad', '四边形（跟着透视）'],
          ['ellipse', '椭圆（内切于四边形）']
        ])
      ]
      : []),
    R('expand', '区域扩边（相对区域大小）', 'transform', -0.5, 1, 0.01, 0),
    R('smooth', o.smooth===0?'跟踪点去抖（前后各几帧）':'平滑（前后各几帧）', 'look', 0, 12, 1, o.smooth ?? 2),
    B('show', '预览里显示跟踪框（导出不带）', 'look', o.show ?? true),
    ...trackDataParams()
  ]
}

function calloutParams(style: 'label' | 'circle' | 'arrow', text: string): MotionParamDef[] {
  return [
    { key: 'text', label: '标注文字（留空只画线 / 圈）', type: 'text', group: 'text', default: text },
    S('style', '样式', 'look', style, [
      ['label', '圆点 + 引线 + 文字卡'],
      ['circle', '手绘圈（圈住物体）'],
      ['arrow', '箭头指过去'],
      ['box', '四角对焦框']
    ]),
    S('side', '文字放哪边', 'look', 'auto', SIDE_OPTIONS),
    C('color', '线 / 圈颜色', '#FFD43B'),
    C('card', '文字卡底色', '#FFFFFF'),
    C('ink', '文字颜色', '#111111'),
    S('font', '字体', 'look', 'heavy', effectFontOptions()),
    R('size', '字号（画面短边比例）', 'look', 0.02, 0.12, 0.002, 0.042),
    R('dist', '引线长度（画面短边比例）', 'transform', 0.03, 0.5, 0.005, 0.16),
    R('lineW', '线宽', 'look', 0.4, 4, 0.05, 1.4),
    R('inSec', '画出来用时', 'anim', 0, 2, 0.05, 0.5, '秒')
  ]
}

function magnifierParams(): MotionParamDef[] {
  return [
    R('zoom', '放大倍数', 'look', 1.2, 5, 0.05, 2.2),
    R('lens', '镜片大小（画面短边比例）', 'look', 0.06, 0.45, 0.005, 0.17),
    S('place', '镜片放哪', 'look', 'side', [
      ['side', '旁边（连一条线过去）'],
      ['on', '就盖在物体上']
    ]),
    S('side', '放在哪边', 'look', 'auto', SIDE_OPTIONS),
    R('dist', '离开多远（画面短边比例）', 'transform', 0.05, 0.6, 0.005, 0.26),
    C('ring', '镜框颜色', '#FFFFFF'),
    R('ringW', '镜框粗细', 'look', 0, 3, 0.05, 1),
    B('handle', '画镜柄', 'look', false),
    R('inSec', '弹出用时', 'anim', 0, 2, 0.05, 0.35, '秒')
  ]
}

function stabilizeParams(mode: 'smooth' | 'lock'): MotionParamDef[] {
  return [
    S('mode', '稳定方式', 'look', mode, [
      ['smooth', '平滑防抖（保留慢慢的运镜，去掉手抖）'],
      ['lock', '锁定机位（和参考帧一样一动不动）']
    ]),
    { ...R('strength', '运镜平滑范围（前后各几帧）', 'look', 3, 60, 1, 20), when:[{key:'mode',is:['smooth']}] },
    R('zoom', '放大裁边（0 = 自动，刚好看不到黑边）', 'transform', 0, 1.6, 0.01, 0),
    B('rotate', '修正旋转', 'look', true),
    B('scale', '修正远近（推拉）', 'look', false)
  ]
}

function glowParams(style: 'flare' | 'sparkle'): MotionParamDef[] {
  return [
    S('style', '光效', 'look', style, [
      ['flare', '镜头光晕'],
      ['sparkle', '星光闪烁'],
      ['beam', '十字星芒'],
      ['halo', '光环描边']
    ]),
    C('color', '光的颜色', style === 'sparkle' ? '#FFFFFF' : '#FFE29A'),
    R('size', '大小（画面短边比例）', 'look', 0.04, 0.8, 0.005, style === 'sparkle' ? 0.16 : 0.24),
    R('power', '强度', 'look', 0, 2, 0.01, 1),
    R('twinkle', '闪烁速度', 'anim', 0, 3, 0.05, 1),
    R('count', '星星数量（星光闪烁用）', 'look', 3, 18, 1, 8),
    S('anchor', '光放在', 'look', 'center', [
      ['center', '区域中心'],
      ['corner', '区域右上角'],
      ['edge', '沿着区域边缘转圈']
    ])
  ]
}

export const TRACK_PLUS_ASSETS: EffectDef[] = [
  {
    id: 'fx-track-screen',
    name: '屏幕替换·视频（上方轨道的画面放进屏幕）',
    category: 'track',
    durationFrames: 150,
    params: [
      // 素材位：和效果条重叠的上方轨道视频 / 图片收进来，放进跟踪的屏幕四角里（那条视频本身不再铺满画面）
      { key: 'video', label: '屏幕里放的画面（上方轨道、和效果条重叠的视频 / 图片）', type: 'image', group: 'image', default: '' },
      S('fit', '铺法', 'look', 'cover', [
        ['cover', '铺满裁切（不变形）'],
        ['stretch', '拉伸铺满四角'],
        ['contain', '完整放进去（留边）']
      ]),
      R('radius', '屏幕圆角', 'look', 0, 0.3, 0.005, 0.04),
      R('reflect', '保留屏幕反光', 'look', 0, 1, 0.01, 0.28),
      R('light', '亮度（暗 ← → 亮）', 'look', -0.5, 0.5, 0.01, 0),
      R('feather', '边缘羽化', 'look', 0, 1, 0.01, 0.02),
      R('opacity', '不透明度', 'look', 0, 1, 0.01, 1),
      ...plusTrackParams({ tracker: 'perspective', smooth: 1 })
    ]
  },
  {
    id: 'fx-track-bind',
    name: '跟踪绑定（上方的贴纸 / 文字 / 动效跟着走）',
    category: 'track',
    durationFrames: 150,
    params: [
      B('carryRotate', '跟着旋转', 'look', true),
      B('carryScale', '跟着远近缩放', 'look', true),
      B('carryCaptions', '字幕也跟着走', 'look', false),
      ...plusTrackParams({ tracker: 'similarity', smooth: 2 })
    ]
  },
  { id: 'fx-track-label', name: '跟踪标注·引线文字', category: 'track', durationFrames: 150, params: [...calloutParams('label', '就是这里'), ...plusTrackParams({ tracker: 'similarity', show: false })] },
  { id: 'fx-track-circle', name: '跟踪标注·手绘圈', category: 'track', durationFrames: 150, params: [...calloutParams('circle', ''), ...plusTrackParams({ tracker: 'similarity', show: false })] },
  { id: 'fx-track-arrow', name: '跟踪标注·箭头', category: 'track', durationFrames: 150, params: [...calloutParams('arrow', '看这里'), ...plusTrackParams({ tracker: 'similarity', show: false })] },
  { id: 'fx-track-magnifier', name: '跟踪放大镜', category: 'track', durationFrames: 150, params: [...magnifierParams(), ...plusTrackParams({ tracker: 'similarity', show: false })] },
  { id: 'fx-track-stabilize', name: '画面稳定·平滑防抖', category: 'track', durationFrames: 150, params: [...stabilizeParams('smooth'), ...plusTrackParams({ tracker: 'similarity', smooth: 0 })] },
  { id: 'fx-track-lock', name: '画面稳定·锁定机位', category: 'track', durationFrames: 150, params: [...stabilizeParams('lock'), ...plusTrackParams({ tracker: 'similarity', smooth: 0 })] },
  { id: 'fx-track-flare', name: '跟踪光效·光晕', category: 'track', durationFrames: 150, params: [...glowParams('flare'), ...plusTrackParams({ tracker: 'similarity', show: false })] },
  { id: 'fx-track-sparkle', name: '跟踪光效·星光闪烁', category: 'track', durationFrames: 150, params: [...glowParams('sparkle'), ...plusTrackParams({ tracker: 'similarity', show: false })] }
]

/** 由 fxTrackPlus.ts 画的那几款（applyTrackWork 跳过它们） */
export const TRACK_PLUS_IDS: ReadonlySet<string> = new Set(TRACK_PLUS_ASSETS.map((item) => item.id))

/** 画面稳定：作用在整层的变换上（effects.ts foldTransform 里算），work 阶段只画跟踪框 */
export const STABILIZE_IDS: ReadonlySet<string> = new Set(['fx-track-stabilize', 'fx-track-lock'])

/** 跟踪绑定：上方轨道的贴纸 / 动效 / 字幕跟着它走（engine.ts 合成时套变换） */
export const CARRY_IDS: ReadonlySet<string> = new Set(['fx-track-bind'])

export const TRACK_EFFECT_ASSETS: EffectDef[] = [
  { id: 'fx-planar-track', name: '平面跟踪（框选平面 · 打码 / 贴图）', category: 'track', durationFrames: 150, params: trackParams('plane') },
  { id: 'fx-face-track', name: '人脸跟踪（自动识别 · 打码）', category: 'track', durationFrames: 150, params: trackParams('face') },
  ...TRACK_PLUS_ASSETS
]

export const TRACK_IDS: ReadonlySet<string> = new Set(TRACK_EFFECT_ASSETS.map((item) => item.id))

/** 在预览里要换算坐标（框选区域 / 画抠像笔迹）的效果：引擎每帧给它们记一份摆放（见 fxGeometryOf） */
export const GEOMETRY_FX_IDS: ReadonlySet<string> = new Set([...TRACK_IDS, 'fx-brush-matte'])

// ── 源画面 ↔ work 画布 ─────────────────────────────────────────────

/** 源画面归一化坐标怎么落到 work 画布上：画面画在 box 里，镜像效果再整张翻一下 */
export type SrcMap = { box: Box; W: number; H: number; flipX: boolean; flipY: boolean }

export function srcToWork(m: SrcMap, u: number, v: number): [number, number] {
  let x = m.box.x + u * m.box.w
  let y = m.box.y + v * m.box.h
  if (m.flipX) x = m.W - x
  if (m.flipY) y = m.H - y
  return [x, y]
}

export function workToSrc(m: SrcMap, x: number, y: number): [number, number] {
  const px = m.flipX ? m.W - x : x
  const py = m.flipY ? m.H - y : y
  return [(px - m.box.x) / Math.max(1e-6, m.box.w), (py - m.box.y) / Math.max(1e-6, m.box.h)]
}

export function quadToWork(m: SrcMap, q: Quad): number[] {
  const out: number[] = []
  for (let i = 0; i < 4; i += 1) out.push(...srcToWork(m, q[i * 2], q[i * 2 + 1]))
  return out
}

// ── 每帧的摆放记录（给预览里的编辑层用） ───────────────────────────

/**
 * 某个效果片段这一帧在画面上的摆放：源画面归一化 → 输出画布像素 的换算要的全部东西。
 * 编辑层（框选区域、画抠像笔迹）按它把鼠标位置换回源画面坐标 —— 片段被缩放 / 挪位 / 镜像 /
 * 放进比例不同的工程时，框照样框在画面内容上。
 */
export type FxGeometry = {
  map: SrcMap
  /** work 像素 → 目标画布像素（DOMMatrix 的 a b c d e f） */
  m: [number, number, number, number, number, number]
  destW: number
  destH: number
  srcTime?: number
  targetClipId?: string
  targetAssetId?: string
  at: number
  /** 记下时是第几次合成（engine 每帧加一，见 setFxGeometryEpoch）：跟踪绑定只认这一帧记的 */
  epoch?: number
}

const geometry = new Map<string, FxGeometry>()
let geometryEpoch = 0

/** 引擎每合成一帧调一次（跟踪绑定据此判断摆放记录是不是这一帧的，不会拿到上一帧 / 别处的） */
export function setFxGeometryEpoch(epoch: number): void {
  geometryEpoch = epoch
}

export function fxGeometryEpoch(): number {
  return geometryEpoch
}

export function recordFxGeometry(clipId: string, g: FxGeometry): void {
  geometry.set(clipId, g)
  if (geometry.size > 64) geometry.delete(geometry.keys().next().value as string)
}

/** 最近一次渲染里这个效果片段的摆放（没渲染过返回 null：播放头不在片段上） */
export function fxGeometryOf(clipId: string): FxGeometry | null {
  return geometry.get(clipId) ?? null
}

/** 输出画布归一化坐标（0..1）→ 源画面归一化坐标 */
export function outputToSource(g: FxGeometry, nx: number, ny: number): [number, number] | null {
  const [a, b, c, d, e, f] = g.m
  const det = a * d - b * c
  if (Math.abs(det) < 1e-12) return null
  const x = nx * g.destW - e
  const y = ny * g.destH - f
  const wx = (d * x - c * y) / det
  const wy = (-b * x + a * y) / det
  return workToSrc(g.map, wx, wy)
}

/** 源画面归一化坐标 → 输出画布归一化坐标（0..1） */
export function sourceToOutput(g: FxGeometry, u: number, v: number): [number, number] {
  const [wx, wy] = srcToWork(g.map, u, v)
  const [a, b, c, d, e, f] = g.m
  return [(a * wx + c * wy + e) / Math.max(1, g.destW), (b * wx + d * wy + f) / Math.max(1, g.destH)]
}

// ── 跟踪取样 ──────────────────────────────────────────────────────

/** none = 没有跟踪数据；mismatch = 跟踪数据是对别的素材算的（效果条挪到了另一段画面上） */
export type TrackState = 'none' | 'tracked' | 'lost' | 'outside' | 'mismatch'

export type TrackMotion = {
  /** 参考帧区域 → 当帧区域的单应（源画面归一化）；没有跟踪时为 null（= 不动） */
  H: Mat3 | null
  state: TrackState
  data: TrackData | null
}

/** 当帧的跟踪运动。srcTime 没有（缩略图 / 复合效果链里）就当没跟踪。 */
export function trackMotionOf(item: TrackFxItem, values: MotionValues): TrackMotion {
  const data = decodeTrack(strParam(values, 'track', ''))
  if (!data) return { H: null, state: 'none', data: null }
  const asset = strParam(values, 'trackAsset', '')
  if (asset && item.targetAssetId && asset !== item.targetAssetId) return { H: null, state: 'mismatch', data }
  if (typeof item.srcTime !== 'number' || !Number.isFinite(item.srcTime)) return { H: null, state: 'none', data }
  const sample = trackSampleAt(data, item.srcTime, numParam(values, 'smooth', 0))
  const H = quadToQuadMat(trackQuadOf(data, data.ref - data.first), sample.quad)
  return { H, state: sample.lost ? 'lost' : sample.outside ? 'outside' : 'tracked', data }
}

/** 没框选过时的默认区域：人脸跟踪优先用片段记下的人脸框，否则口播常见的脸位置；平面跟踪取画面中间 */
export function defaultRegion(item: TrackFxItem): Quad {
  if (item.id === 'fx-face-track') {
    const f = item.face
    if (f && f.w > 0 && f.h > 0) return rectQuad(f.x, f.y, f.w, f.h)
    return rectQuad(0.36, 0.2, 0.28, 0.24)
  }
  return rectQuad(0.35, 0.35, 0.3, 0.3)
}

/** 参考帧上的区域（参数里的，或默认的） */
export function regionOf(item: TrackFxItem, values: MotionValues): Quad {
  return parseQuad(strParam(values, 'region', '')) ?? defaultRegion(item)
}

/** 当帧区域（源画面归一化，已按扩边缩放） */
export function currentRegionOf(item: TrackFxItem, values: MotionValues): { quad: Quad; motion: TrackMotion } {
  const motion = trackMotionOf(item, values)
  const base = regionOf(item, values)
  const moved = motion.H ? mapQuad(motion.H, base) : base
  const expand = Math.max(-0.5, Math.min(1, numParam(values, 'expand', 0)))
  return { quad: Math.abs(expand) > 1e-4 ? scaleQuad(moved, 1 + expand) : moved, motion }
}

// ── 绘制小工具 ────────────────────────────────────────────────────

type Scratch = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }
const scratches = new Map<string, Scratch>()

/** 复用的离屏画布（每帧都要，别反复建）。尺寸只增不减地复用，用之前清空。 */
export function trackScratch(slot: string, w: number, h: number): Scratch | null {
  return scratch(slot, w, h)
}

function scratch(slot: string, w: number, h: number): Scratch | null {
  const W = Math.max(1, Math.ceil(w))
  const H = Math.max(1, Math.ceil(h))
  let hit = scratches.get(slot)
  if (!hit) {
    if (typeof document === 'undefined') return null
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    hit = { canvas, ctx }
    scratches.set(slot, hit)
  }
  if (hit.canvas.width !== W || hit.canvas.height !== H) {
    hit.canvas.width = W
    hit.canvas.height = H
  }
  hit.ctx.setTransform(1, 0, 0, 1, 0, 0)
  hit.ctx.globalCompositeOperation = 'source-over'
  hit.ctx.globalAlpha = 1
  hit.ctx.filter = 'none'
  hit.ctx.clearRect(0, 0, W, H)
  return hit
}

export function polyPath(points: Array<[number, number]>): Path2D {
  const path = new Path2D()
  points.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)))
  path.closePath()
  return path
}

function quadPoints(q: number[]): Array<[number, number]> {
  return [
    [q[0], q[1]],
    [q[2], q[3]],
    [q[4], q[5]],
    [q[6], q[7]]
  ]
}

export function regionPath(qWork: number[], shape: string, dx = 0, dy = 0): Path2D {
  const local = qWork.map((v, i) => v - (i % 2 === 0 ? dx : dy)) as Quad
  return polyPath(shape === 'ellipse' ? quadEllipsePoints(local, 72) : quadPoints(local))
}

/** 区域的外框（work 像素，向外留 pad，裁到画布内） */
export function boundsOf(qWork: number[], pad: number, W: number, H: number): Box | null {
  const xs = [qWork[0], qWork[2], qWork[4], qWork[6]]
  const ys = [qWork[1], qWork[3], qWork[5], qWork[7]]
  const x0 = Math.max(0, Math.floor(Math.min(...xs) - pad))
  const y0 = Math.max(0, Math.floor(Math.min(...ys) - pad))
  const x1 = Math.min(W, Math.ceil(Math.max(...xs) + pad))
  const y1 = Math.min(H, Math.ceil(Math.max(...ys) + pad))
  if (!(x1 - x0 >= 1 && y1 - y0 >= 1)) return null
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** 区域的「宽」「高」（上下边、左右边的平均长度，work 像素） */
export function regionSize(q: number[]): { w: number; h: number } {
  const d = (a: number, b: number): number => Math.hypot(q[b * 2] - q[a * 2], q[b * 2 + 1] - q[a * 2 + 1])
  return { w: (d(0, 1) + d(3, 2)) / 2, h: (d(0, 3) + d(1, 2)) / 2 }
}

/** 羽化过的区域遮罩（白色 + alpha），画在 b 这块局部坐标上 */
export function featheredMask(slot: string, b: Box, qWork: number[], shape: string, featherPx: number): Scratch | null {
  const m = scratch(slot, b.w, b.h)
  if (!m) return null
  m.ctx.fillStyle = '#ffffff'
  if (featherPx > 0.5) m.ctx.filter = `blur(${featherPx.toFixed(2)}px)`
  m.ctx.fill(regionPath(qWork, shape, b.x, b.y))
  m.ctx.filter = 'none'
  return m
}

/** 分三角形仿射贴图（源图三角 → 目标三角），边缘外扩 0.7 像素防缝 */
function warpTriangle(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  s0: [number, number],
  s1: [number, number],
  s2: [number, number],
  d0: [number, number],
  d1: [number, number],
  d2: [number, number]
): void {
  const det = (s1[0] - s0[0]) * (s2[1] - s0[1]) - (s2[0] - s0[0]) * (s1[1] - s0[1])
  if (Math.abs(det) < 1e-9) return
  const a = ((d1[0] - d0[0]) * (s2[1] - s0[1]) - (d2[0] - d0[0]) * (s1[1] - s0[1])) / det
  const b = ((d1[1] - d0[1]) * (s2[1] - s0[1]) - (d2[1] - d0[1]) * (s1[1] - s0[1])) / det
  const c = ((d2[0] - d0[0]) * (s1[0] - s0[0]) - (d1[0] - d0[0]) * (s2[0] - s0[0])) / det
  const d = ((d2[1] - d0[1]) * (s1[0] - s0[0]) - (d1[1] - d0[1]) * (s2[0] - s0[0])) / det
  const e = d0[0] - a * s0[0] - c * s0[1]
  const f = d0[1] - b * s0[0] - d * s0[1]
  const cx = (d0[0] + d1[0] + d2[0]) / 3
  const cy = (d0[1] + d1[1] + d2[1]) / 3
  const grow = (p: [number, number]): [number, number] => {
    const gx = p[0] - cx
    const gy = p[1] - cy
    const len = Math.hypot(gx, gy) || 1
    const k = (len + 0.7) / len
    return [cx + gx * k, cy + gy * k]
  }
  const g0 = grow(d0)
  const g1 = grow(d1)
  const g2 = grow(d2)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(g0[0], g0[1])
  ctx.lineTo(g1[0], g1[1])
  ctx.lineTo(g2[0], g2[1])
  ctx.closePath()
  ctx.clip()
  ctx.transform(a, b, c, d, e, f)
  ctx.drawImage(source, 0, 0)
  ctx.restore()
}

/**
 * 把一张图按「单位正方形 → 四边形」贴上去（角点钉住）。
 * 透视贴图 Canvas 2D 画不了，切成 n×n 个小格、每格两个三角形各自仿射近似；n 越大越准。
 */
export function pinImage(
  ctx: CanvasRenderingContext2D,
  pic: { image: CanvasImageSource; width: number; height: number },
  qLocal: number[],
  src: { x: number; y: number; w: number; h: number },
  dst: { u0: number; v0: number; u1: number; v1: number }
): void {
  const H = quadToQuadMat([0, 0, 1, 0, 1, 1, 0, 1], qLocal as Quad)
  if (!H) return
  const n = 10
  for (let j = 0; j < n; j += 1) {
    for (let i = 0; i < n; i += 1) {
      const ua = i / n
      const ub = (i + 1) / n
      const va = j / n
      const vb = (j + 1) / n
      const s = (u: number, v: number): [number, number] => [src.x + u * src.w, src.y + v * src.h]
      const d = (u: number, v: number): [number, number] => applyMat3(H, dst.u0 + u * (dst.u1 - dst.u0), dst.v0 + v * (dst.v1 - dst.v0))
      warpTriangle(ctx, pic.image, s(ua, va), s(ub, va), s(ub, vb), d(ua, va), d(ub, va), d(ub, vb))
      warpTriangle(ctx, pic.image, s(ua, va), s(ub, vb), s(ua, vb), d(ua, va), d(ub, vb), d(ua, vb))
    }
  }
}

// ── 跟踪效果 ──────────────────────────────────────────────────────

export type TrackTools = {
  values: (item: TrackFxItem) => MotionValues
  map: SrcMap
  /** 预览里画辅助框（导出不画） */
  guides: boolean
}

const STATE_COLOR: Record<TrackState, string> = {
  none: 'rgba(56,189,248,0.95)',
  tracked: 'rgba(56,189,248,0.95)',
  lost: 'rgba(245,158,11,0.95)',
  outside: 'rgba(148,163,184,0.95)',
  mismatch: 'rgba(239,68,68,0.95)'
}

/** 跟踪框（预览专用）：区域轮廓 + 四角，跟丢 / 超出跟踪范围 / 素材对不上用不同颜色，没跟踪时是虚线 */
export function paintTrackGuide(ctx: CanvasRenderingContext2D, qWork: number[], shape: string, state: TrackState, W: number, H: number): void {
  const lw = Math.max(1.5, Math.min(W, H) / 420)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  ctx.filter = 'none'
  ctx.lineWidth = lw
  ctx.strokeStyle = STATE_COLOR[state]
  if (state === 'none' || state === 'outside' || state === 'mismatch') ctx.setLineDash([lw * 5, lw * 4])
  ctx.stroke(regionPath(qWork, shape))
  if (shape === 'ellipse') {
    ctx.globalAlpha = 0.45
    ctx.setLineDash([lw * 2, lw * 3])
    ctx.stroke(regionPath(qWork, 'quad'))
    ctx.globalAlpha = 1
  }
  ctx.setLineDash([])
  ctx.fillStyle = STATE_COLOR[state]
  const r = lw * 2.2
  for (let i = 0; i < 4; i += 1) ctx.fillRect(qWork[i * 2] - r, qWork[i * 2 + 1] - r, r * 2, r * 2)
  ctx.restore()
}

function applyOne(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, item: TrackFxItem, tools: TrackTools): void {
  const values = tools.values(item)
  const W = work.width
  const H = work.height
  const { quad, motion } = currentRegionOf(item, values)
  const qWork = quadToWork(tools.map, quad)
  const shape = strParam(values, 'shape', item.id === 'fx-face-track' ? 'ellipse' : 'quad')
  const apply = strParam(values, 'apply', 'mosaic')
  const size = regionSize(qWork)
  const short = Math.max(1, Math.min(size.w, size.h))
  const featherPx = Math.max(0, Math.min(1, numParam(values, 'feather', 0.1))) * short * 0.3
  const opacity = Math.max(0, Math.min(1, numParam(values, 'opacity', 1)))
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.filter = 'none'
  try {
    if (opacity <= 0.001 || apply === 'none') return
    if (apply === 'mosaic' || apply === 'blur') {
      const blurPx = apply === 'blur' ? Math.max(1, Math.max(0, Math.min(1, numParam(values, 'blurAmt', 0.55))) * short * 0.25) : 0
      const b = boundsOf(qWork, featherPx * 2 + blurPx * 2 + 2, W, H)
      if (!b) return
      const layer = scratch('track-layer', b.w, b.h)
      if (!layer) return
      if (apply === 'mosaic') {
        const cols = Math.max(2, Math.min(80, Math.round(numParam(values, 'mosaic', 12))))
        const cell = Math.max(2, size.w / cols)
        const sw = Math.max(1, Math.round(b.w / cell))
        const sh = Math.max(1, Math.round(b.h / cell))
        const small = scratch('track-small', sw, sh)
        if (!small) return
        small.ctx.imageSmoothingEnabled = true
        small.ctx.imageSmoothingQuality = 'medium'
        small.ctx.drawImage(work, b.x, b.y, b.w, b.h, 0, 0, sw, sh)
        layer.ctx.imageSmoothingEnabled = false
        layer.ctx.drawImage(small.canvas, 0, 0, sw, sh, 0, 0, b.w, b.h)
      } else {
        layer.ctx.filter = `blur(${blurPx.toFixed(2)}px)`
        layer.ctx.drawImage(work, b.x, b.y, b.w, b.h, 0, 0, b.w, b.h)
        layer.ctx.filter = 'none'
      }
      const mask = featheredMask('track-mask', b, qWork, shape, featherPx)
      if (!mask) return
      layer.ctx.globalCompositeOperation = 'destination-in'
      layer.ctx.drawImage(mask.canvas, 0, 0)
      layer.ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = opacity
      ctx.drawImage(layer.canvas, 0, 0, b.w, b.h, b.x, b.y, b.w, b.h)
      return
    }
    if (apply === 'image') {
      const pic = motionPicture(strParam(values, 'image', '').trim())
      if (!pic || pic.width <= 0 || pic.height <= 0) return
      const b = boundsOf(qWork, featherPx * 2 + 2, W, H)
      if (!b) return
      const layer = scratch('track-layer', b.w, b.h)
      if (!layer) return
      const qLocal = qWork.map((v, i) => v - (i % 2 === 0 ? b.x : b.y))
      const fit = strParam(values, 'fit', 'stretch')
      const aspectImg = pic.width / pic.height
      const aspectQuad = size.w / Math.max(1e-6, size.h)
      let src = { x: 0, y: 0, w: pic.width, h: pic.height }
      let dst = { u0: 0, v0: 0, u1: 1, v1: 1 }
      if (fit === 'contain') {
        if (aspectImg > aspectQuad) {
          const k = aspectQuad / aspectImg
          dst = { u0: 0, v0: (1 - k) / 2, u1: 1, v1: (1 + k) / 2 }
        } else {
          const k = aspectImg / aspectQuad
          dst = { u0: (1 - k) / 2, v0: 0, u1: (1 + k) / 2, v1: 1 }
        }
      } else if (fit === 'cover') {
        if (aspectImg > aspectQuad) {
          const w = pic.height * aspectQuad
          src = { x: (pic.width - w) / 2, y: 0, w, h: pic.height }
        } else {
          const h = pic.width / aspectQuad
          src = { x: 0, y: (pic.height - h) / 2, w: pic.width, h }
        }
      }
      layer.ctx.imageSmoothingEnabled = true
      layer.ctx.imageSmoothingQuality = 'high'
      pinImage(layer.ctx, pic, qLocal, src, dst)
      if (shape === 'ellipse' || featherPx > 0.5) {
        const mask = featheredMask('track-mask', b, qWork, shape, featherPx)
        if (mask) {
          layer.ctx.globalCompositeOperation = 'destination-in'
          layer.ctx.drawImage(mask.canvas, 0, 0)
          layer.ctx.globalCompositeOperation = 'source-over'
        }
      }
      ctx.globalAlpha = opacity
      ctx.drawImage(layer.canvas, 0, 0, b.w, b.h, b.x, b.y, b.w, b.h)
      return
    }
    if (apply === 'color') {
      const b = boundsOf(qWork, featherPx * 2 + 2, W, H)
      if (!b) return
      const mask = featheredMask('track-mask', b, qWork, shape, featherPx)
      if (!mask) return
      mask.ctx.globalCompositeOperation = 'source-in'
      mask.ctx.fillStyle = strParam(values, 'fill', '#111111')
      mask.ctx.fillRect(0, 0, b.w, b.h)
      mask.ctx.globalCompositeOperation = 'source-over'
      ctx.globalAlpha = opacity
      ctx.drawImage(mask.canvas, 0, 0, b.w, b.h, b.x, b.y, b.w, b.h)
      return
    }
    // 下面三种作用在整张画面上：遮罩画满整个 work
    const full: Box = { x: 0, y: 0, w: W, h: H }
    const mask = featheredMask('track-mask', full, qWork, shape, featherPx)
    if (!mask) return
    if (apply === 'spotlight') {
      const dim = Math.max(0, Math.min(1, numParam(values, 'dim', 0.65))) * opacity
      const layer = scratch('track-layer', W, H)
      if (!layer) return
      layer.ctx.fillStyle = `rgba(0,0,0,${dim.toFixed(3)})`
      layer.ctx.fillRect(0, 0, W, H)
      layer.ctx.globalCompositeOperation = 'destination-out'
      layer.ctx.drawImage(mask.canvas, 0, 0)
      layer.ctx.globalCompositeOperation = 'source-over'
      ctx.globalCompositeOperation = 'source-atop'
      ctx.drawImage(layer.canvas, 0, 0)
      return
    }
    if (apply === 'keep' || apply === 'cut') {
      // 乘到画面 alpha 上的系数：只留 = 1 − o·(1 − m)，挖掉 = 1 − o·m（o = 不透明度，m = 区域遮罩）
      const layer = scratch('track-layer', W, H)
      if (!layer) return
      if (apply === 'keep') {
        layer.ctx.fillStyle = `rgba(255,255,255,${(1 - opacity).toFixed(3)})`
        layer.ctx.fillRect(0, 0, W, H)
        layer.ctx.drawImage(mask.canvas, 0, 0)
      } else {
        layer.ctx.fillStyle = '#ffffff'
        layer.ctx.fillRect(0, 0, W, H)
        layer.ctx.globalAlpha = opacity
        layer.ctx.globalCompositeOperation = 'destination-out'
        layer.ctx.drawImage(mask.canvas, 0, 0)
      }
      ctx.globalCompositeOperation = 'destination-in'
      ctx.drawImage(layer.canvas, 0, 0)
    }
  } finally {
    ctx.restore()
    if (tools.guides && boolParam(values, 'show', true)) paintTrackGuide(ctx, qWork, shape, motion.state, W, H)
  }
}

/** 平面跟踪 / 人脸跟踪：按效果顺序逐个作用（一段画面上可以叠好几个，各打各的码） */
export function applyTrackWork(work: HTMLCanvasElement, ctx: CanvasRenderingContext2D, effects: TrackFxItem[], tools: TrackTools): void {
  for (const item of effects) {
    // 屏幕放视频 / 绑定 / 标注 / 放大镜 / 稳定 / 光效由 fxTrackPlus.ts 画
    if (TRACK_IDS.has(item.id) && !TRACK_PLUS_IDS.has(item.id)) applyOne(work, ctx, item, tools)
  }
}

// ── 自定义抠像：参考帧上的遮罩跟着跟踪画到当帧 ────────────────────

/** 参考帧上的一块遮罩：源画面归一化的 rect 上铺 w×h 的 alpha（0~255） */
export type RefAlpha = { key: string; w: number; h: number; rect: [number, number, number, number]; alpha: Uint8ClampedArray }

function sampleAlpha(a: RefAlpha, mx: number, my: number): number {
  if (mx < 0 || my < 0 || mx > a.w || my > a.h) return 0
  const x = Math.min(a.w - 1, Math.max(0, mx - 0.5))
  const y = Math.min(a.h - 1, Math.max(0, my - 0.5))
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const x1 = Math.min(a.w - 1, x0 + 1)
  const y1 = Math.min(a.h - 1, y0 + 1)
  const fx = x - x0
  const fy = y - y0
  const d = a.alpha
  const top = d[y0 * a.w + x0] * (1 - fx) + d[y0 * a.w + x1] * fx
  const bottom = d[y1 * a.w + x0] * (1 - fx) + d[y1 * a.w + x1] * fx
  return top * (1 - fy) + bottom * fy
}

let lastWarp: { key: string; canvas: HTMLCanvasElement; box: Box; step: number } | null = null

/**
 * 把参考帧上的遮罩按「参考帧 → 当帧」的单应画到 target（work 坐标、已清空）上。
 *
 * 不正着贴图，而是**逐点反查**：当帧 work 上每个（低分辨率）格子，换算回源画面坐标、
 * 再用单应的逆换回参考帧坐标，去遮罩里双线性取值。任意透视都精确，也不会有三角剖分的接缝。
 * 格子按区域外框的长边最多 640 个，算完放大画上去（放大本身就带一点柔边），一帧几毫秒；
 * 画面不动时（暂停、没跟踪）按 key 直接复用上一帧的结果。
 */
export function paintTrackedAlpha(
  target: CanvasRenderingContext2D,
  ref: RefAlpha,
  Hrel: Mat3 | null,
  map: SrcMap,
  blurPx: number
): void {
  const [rx0, ry0, rx1, ry1] = ref.rect
  const corners = rectQuad(rx0, ry0, rx1 - rx0, ry1 - ry0)
  const moved = Hrel ? mapQuad(Hrel, corners) : corners
  const pad = Math.ceil(blurPx * 2 + 2)
  const b = boundsOf(quadToWork(map, moved), pad, map.W, map.H)
  if (!b) return
  const key = `${ref.key}|${Hrel ? Hrel.map((v) => v.toFixed(6)).join(',') : 'id'}|${map.box.x.toFixed(1)},${map.box.y.toFixed(1)},${map.box.w.toFixed(1)},${map.box.h.toFixed(1)}|${map.W}x${map.H}|${map.flipX}${map.flipY}`
  let warp = lastWarp && lastWarp.key === key ? lastWarp : null
  if (!warp) {
    const inv = Hrel ? mat3Invert(Hrel) : null
    if (Hrel && !inv) return
    const step = Math.max(1, Math.max(b.w, b.h) / 640)
    const gw = Math.max(1, Math.ceil(b.w / step))
    const gh = Math.max(1, Math.ceil(b.h / step))
    if (typeof document === 'undefined') return
    const canvas = lastWarp?.canvas ?? document.createElement('canvas')
    canvas.width = gw
    canvas.height = gh
    const gctx = canvas.getContext('2d')
    if (!gctx) return
    const img = gctx.createImageData(gw, gh)
    const data = img.data
    const sx = ref.w / Math.max(1e-9, rx1 - rx0)
    const sy = ref.h / Math.max(1e-9, ry1 - ry0)
    for (let gy = 0; gy < gh; gy += 1) {
      const wy = b.y + (gy + 0.5) * step
      for (let gx = 0; gx < gw; gx += 1) {
        const wx = b.x + (gx + 0.5) * step
        let [u, v] = workToSrc(map, wx, wy)
        if (inv) [u, v] = applyMat3(inv, u, v)
        const a = sampleAlpha(ref, (u - rx0) * sx, (v - ry0) * sy)
        const o = (gy * gw + gx) * 4
        data[o] = 255
        data[o + 1] = 255
        data[o + 2] = 255
        data[o + 3] = a
      }
    }
    gctx.putImageData(img, 0, 0)
    warp = { key, canvas, box: b, step }
    lastWarp = warp
  }
  target.save()
  target.setTransform(1, 0, 0, 1, 0, 0)
  target.imageSmoothingEnabled = true
  target.imageSmoothingQuality = 'high'
  if (blurPx > 0.5) target.filter = `blur(${blurPx.toFixed(2)}px)`
  target.drawImage(warp.canvas, 0, 0, warp.canvas.width, warp.canvas.height, warp.box.x, warp.box.y, warp.canvas.width * warp.step, warp.canvas.height * warp.step)
  target.restore()
}

let sourceLayer: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; img: ImageData | null; key: string } | null = null

/**
 * 不带单应地把一块源画面坐标的遮罩画到 target（work 坐标、已清空）上：遮罩整张放进一块小画布，
 * 再按 srcToWork 缩放 / 镜像贴过去（双线性放大）。SAM 的逐帧遮罩、没跟踪过的智能遮罩走这里 ——
 * 比 paintTrackedAlpha 的逐点反查快，也不会被它 640 格的网格降分辨率。
 */
export function paintSourceAlpha(target: CanvasRenderingContext2D, ref: RefAlpha, map: SrcMap, blurPx: number): void {
  if (typeof document === 'undefined' || ref.w < 1 || ref.h < 1) return
  if (!sourceLayer) {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    sourceLayer = { canvas, ctx, img: null, key: '' }
  }
  const layer = sourceLayer
  if (layer.key !== ref.key) {
    if (layer.canvas.width !== ref.w || layer.canvas.height !== ref.h) {
      layer.canvas.width = ref.w
      layer.canvas.height = ref.h
    }
    if (!layer.img || layer.img.width !== ref.w || layer.img.height !== ref.h) {
      layer.img = layer.ctx.createImageData(ref.w, ref.h)
      layer.img.data.fill(255)
    }
    const data = layer.img.data
    const a = ref.alpha
    for (let i = 0, o = 3; i < a.length; i += 1, o += 4) data[o] = a[i]
    layer.ctx.putImageData(layer.img, 0, 0)
    layer.key = ref.key
  }
  const [rx0, ry0, rx1, ry1] = ref.rect
  const [x0, y0] = srcToWork(map, rx0, ry0)
  const [x1, y1] = srcToWork(map, rx1, ry1)
  target.save()
  target.setTransform(1, 0, 0, 1, 0, 0)
  target.imageSmoothingEnabled = true
  target.imageSmoothingQuality = 'high'
  if (blurPx > 0.5) target.filter = `blur(${blurPx.toFixed(2)}px)`
  // 镜像时 x1 < x0：负的缩放正好把遮罩翻过来
  target.translate(x0, y0)
  target.scale((x1 - x0) / ref.w, (y1 - y0) / ref.h)
  target.drawImage(layer.canvas, 0, 0)
  target.restore()
}

/** 智能跟踪（SAM 逐帧遮罩）的预览框：当帧主体外框；主体不在画面里时画面四周一圈橙色虚线 */
export function paintRotoGuide(ctx: CanvasRenderingContext2D, box: [number, number, number, number] | null, present: boolean, map: SrcMap): void {
  if (present && box) {
    paintTrackGuide(ctx, quadToWork(map, rectQuad(box[0], box[1], box[2] - box[0], box[3] - box[1])), 'quad', 'tracked', map.W, map.H)
    return
  }
  const inset = 0.01
  paintTrackGuide(ctx, quadToWork(map, rectQuad(inset, inset, 1 - inset * 2, 1 - inset * 2)), 'quad', 'outside', map.W, map.H)
}

/** 自定义抠像的跟踪框（预览专用）：参考帧区域跟着跟踪走 */
export function paintMatteTrackGuide(ctx: CanvasRenderingContext2D, item: TrackFxItem, values: MotionValues, motion: TrackMotion, map: SrcMap): void {
  const region = parseQuad(strParam(values, 'region', ''))
  if (!region || motion.state === 'none') return
  const q = motion.H ? mapQuad(motion.H, region) : region
  paintTrackGuide(ctx, quadToWork(map, q), 'quad', motion.state, map.W, map.H)
  void item
}

// ── 缩略图 ────────────────────────────────────────────────────────

export function paintTrackThumb(ctx: CanvasRenderingContext2D, id: string, width: number, height: number): boolean {
  if (!TRACK_IDS.has(id)) return false
  ctx.save()
  ctx.fillStyle = '#15171c'
  ctx.fillRect(0, 0, width, height)
  const s = Math.min(width, height)
  const lw = Math.max(1, s * 0.022)
  const face = id === 'fx-face-track'
  // 运动轨迹：三个渐淡的框
  const frames = [
    [0.18, 0.62, 0.42],
    [0.38, 0.5, 0.7],
    [0.6, 0.4, 1]
  ]
  for (const [cx, cy, alpha] of frames) {
    const w = s * 0.34
    const h = s * (face ? 0.4 : 0.26)
    const x = width * cx - w / 2
    const y = height * cy - h / 2
    const tilt = face ? 0 : s * 0.05
    const q: Quad = [x + tilt, y, x + w, y + tilt * 0.4, x + w - tilt * 0.3, y + h, x, y + h - tilt * 0.5]
    ctx.globalAlpha = alpha
    if (alpha === 1) {
      // 最后一帧：区域里是马赛克
      ctx.save()
      ctx.clip(polyPath(face ? quadEllipsePoints(q, 40) : quadPoints(q)))
      const cell = Math.max(2, s * 0.045)
      for (let yy = y - cell; yy < y + h + cell; yy += cell) {
        for (let xx = x - cell; xx < x + w + cell; xx += cell) {
          const k = (Math.sin(xx * 12.9898 + yy * 78.233) * 43758.5453) % 1
          const tone = 120 + Math.round(Math.abs(k) * 90)
          ctx.fillStyle = `rgb(${tone},${Math.round(tone * 0.86)},${Math.round(tone * 0.78)})`
          ctx.fillRect(xx, yy, cell + 0.5, cell + 0.5)
        }
      }
      ctx.restore()
    }
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = lw
    ctx.stroke(polyPath(face ? quadEllipsePoints(q, 40) : quadPoints(q)))
    ctx.fillStyle = '#38bdf8'
    for (let i = 0; i < 4; i += 1) ctx.fillRect(q[i * 2] - lw * 1.5, q[i * 2 + 1] - lw * 1.5, lw * 3, lw * 3)
  }
  ctx.restore()
  return true
}
