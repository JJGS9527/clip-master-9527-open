/**
 * 效果定义文档（EffectDoc）：**分屏 / 排版 / 文字 / 花字**的数据化定义。
 *
 * ## 为什么要有这一层
 *
 * 内置的分屏、排版、花字都是编译期写死的：分屏是 split.ts 里按布局名分派的 if 链，
 * 排版是 layouts*.ts 里的绘制闭包，花字是 artCompose 的组合预设按 id 登记进贴纸表。
 * AI 在对话里只能「挑一个现成的再调参数」，用户说「做一个左一右二、右边两格是圆角卡片的分屏」
 * 就没有办法。
 *
 * 这里把四类效果抽成**同一种 JSON 文档**：zod 校验 → 包装成普通资产 → 进自定义注册表。
 * 渲染器只读数据、不执行任何代码（与 MotionDoc 同一条安全边界）。包装之后下游全部复用：
 *
 * | kind       | 注册进              | 放到时间线用   | 复用的渲染                                   |
 * |------------|---------------------|---------------|----------------------------------------------|
 * | split      | 效果表 + 分屏格子表  | add_effect    | paintSplitLayout 的通用路径（入场/裁形/淡边/标题）|
 * | layout     | 动效表（自定义）     | add_motion    | paintMotionDoc（含 image 图片位）             |
 * | text       | 动效表（自定义）     | add_motion    | paintMotionDoc                               |
 * | fancyText  | 贴纸表（自定义）     | add_sticker   | artCompose.compose（排版×字面×装饰）          |
 *
 * 文档落盘在「自定义效果」分类（工程缓存或资产，见 shared/storage.ts），启动 / 换工程时
 * 由 `loadEffectDocs` 整批装回。
 */

import { projectSplitLayouts } from './split'
import { projectEffects } from './effects'
import { projectStickers } from './stickers'
import { attachGsMotion } from './motion'
import { z } from 'zod'
import {
  ART_DECORS,
  ART_FACES,
  ART_LAYOUTS,
  ART_PRESETS,
  compose,
  presetParts,
  type ComposeOptions,
  type Preset
} from './artCompose'
import { customSplitEffectParams, registerCustomEffect, SPLIT_ANIM_OPTIONS, unregisterCustomEffect, type EffectAssetDef } from './effects'
import { registerCustomMotion, unregisterCustomMotion, type MotionAssetDef } from './motion'
import {
  MOTION_DOC_SCHEMA,
  motionDocLayerSchema,
  motionDocParams,
  motionDocParamSchema,
  paintMotionDoc,
  parseMotionDoc,
  type MotionDoc,
  type MotionDocLayer
} from './motionDoc'
import { numParam, strParam, type MotionParamDef, type MotionValues } from './motionParams'
import { previewLog } from './previewLog'
import { registerCustomSplitLayout, unregisterCustomSplitLayout, type CustomSplitCell, type SplitClip } from './split'
import { artCtx } from './stickerArt'
import { registerCustomSticker, unregisterCustomSticker, type StickerAssetDef } from './stickers'

export const EFFECT_DOC_KINDS = ['split', 'layout', 'text', 'fancyText'] as const
export type EffectDocKind = (typeof EFFECT_DOC_KINDS)[number]

export const EFFECT_DOC_KIND_LABEL: Record<EffectDocKind, string> = {
  split: '分屏',
  layout: '排版',
  text: '文字',
  fancyText: '花字'
}

/** 分屏格子的裁形（与 split.ts 的 SplitClip 一致） */
export const SPLIT_CLIPS: readonly SplitClip[] = [
  'rect',
  'diag-a',
  'diag-b',
  'circle',
  'poly',
  'slash-a',
  'slash-b',
  'capsule',
  'diamond',
  'hex',
  'arch'
]

/** 花字的入场 / 出场 / 循环动作 */
export const FANCY_ENTERS = ['none', 'pop', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'zoomIn', 'drop', 'spin'] as const
export const FANCY_EXITS = ['none', 'fade', 'pop', 'slideUp', 'slideDown', 'zoomOut'] as const
export const FANCY_LOOPS = ['none', 'pulse', 'float', 'swing', 'shake', 'breathe'] as const

const idSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[A-Za-z0-9_-]+$/, 'id 只能用字母、数字、短横线和下划线')

const baseShape = {
  schema: z.literal(MOTION_DOC_SCHEMA).default(MOTION_DOC_SCHEMA),
  id: idSchema,
  name: z.string().min(1).max(40),
  durationFrames: z.number().int().positive().max(3600).default(150),
  note: z.string().max(400).optional(),
  params: z.array(motionDocParamSchema).default([])
}

const boxSchema = z
  .object({
    x: z.number().min(-2).max(3),
    y: z.number().min(-2).max(3),
    w: z.number().min(0.005).max(3),
    h: z.number().min(0.005).max(3)
  })
  .strict()

const animValues = SPLIT_ANIM_OPTIONS.map((item) => item.value) as [string, ...string[]]

const cellSchema = z
  .object({
    x: z.number().min(-0.5).max(1.5),
    y: z.number().min(-0.5).max(1.5),
    w: z.number().min(0.02).max(1.5),
    h: z.number().min(0.02).max(1.5),
    clip: z.enum(SPLIT_CLIPS as unknown as [SplitClip, ...SplitClip[]]).optional(),
    rotate: z.number().min(-180).max(180).optional(),
    poly: z.array(z.tuple([z.number(), z.number()])).min(3).max(24).optional(),
    mat: z.enum(['polaroid', 'card']).optional(),
    role: z.literal('face').optional(),
    fade: z.enum(['top', 'bottom', 'left', 'right', 'radial']).optional(),
    anim: z.enum(animValues).optional(),
    delay: z.number().min(0).max(24).optional(),
    solid: z.boolean().optional(),
    from: boxSchema.optional(),
    away: boxSchema.optional(),
    caption: boxSchema.optional(),
    tag: z.enum(['in', 'above', 'below', 'left', 'right']).optional()
  })
  .strict()

const valueDefaults = z.record(z.string(), z.union([z.number(), z.string(), z.boolean()]))

const splitDocSchema = z
  .object({
    ...baseShape,
    kind: z.literal('split'),
    cells: z.array(cellSchema).min(1).max(12),
    /** 通用分屏参数的默认值覆盖：gap / round / fit / anim / inSec / holdSec / outSec / stagger / showTitle … */
    defaults: valueDefaults.optional(),
    /** 叠在格子上面的装饰层（标题条、边框、编号），写法同 MotionDoc 的 layers */
    overlay: z.array(motionDocLayerSchema).max(40).optional()
  })
  .strict()

const layersDocSchema = z
  .object({
    ...baseShape,
    kind: z.enum(['layout', 'text']),
    layers: z.array(motionDocLayerSchema).min(1).max(60)
  })
  .strict()

const fancyDocSchema = z
  .object({
    ...baseShape,
    kind: z.literal('fancyText'),
    text: z.string().min(1).max(40),
    text2: z.string().max(40).optional(),
    preset: z.enum(ART_PRESETS as unknown as [string, ...string[]]).optional(),
    layout: z.enum(ART_LAYOUTS as unknown as [string, ...string[]]).optional(),
    face: z.enum(ART_FACES as unknown as [string, ...string[]]).optional(),
    decor: z.enum(ART_DECORS as unknown as [string, ...string[]]).optional(),
    color: z.string().max(40).optional(),
    paper: z.string().max(40).optional(),
    ink: z.string().max(40).optional(),
    size: z.number().min(0.1).max(0.8).optional(),
    tilt: z.number().min(-0.6).max(0.6).optional(),
    orbit: z.string().max(40).optional(),
    badge: z.string().max(40).optional(),
    enter: z.enum(FANCY_ENTERS).default('pop'),
    exit: z.enum(FANCY_EXITS).default('fade'),
    loop: z.enum(FANCY_LOOPS).default('none'),
    /** 默认摆放：相对画面中心的偏移（-0.5..0.5）与缩放 */
    x: z.number().min(-0.5).max(0.5).default(0),
    y: z.number().min(-0.5).max(0.5).default(0.28),
    scale: z.number().min(0.2).max(3).default(1)
  })
  .strict()

export type SplitEffectDoc = z.infer<typeof splitDocSchema>
export type LayersEffectDoc = z.infer<typeof layersDocSchema>
export type FancyTextEffectDoc = z.infer<typeof fancyDocSchema>
export type EffectDoc = SplitEffectDoc | LayersEffectDoc | FancyTextEffectDoc

export type EffectDocParsed =
  | { ok: true; doc: EffectDoc; fixes?: string[] }
  | { ok: false; message: string; issues: string[] }

function issuesOf(error: z.ZodError): string[] {
  return error.issues.slice(0, 20).map((item) => `${item.path.join('.') || '(根)'}：${item.message}`)
}

/** 把排版 / 文字文档当成一份 MotionDoc（渲染与参数都复用 MotionDoc 那一套）。 */
function asMotionDoc(doc: { id: string; name: string; durationFrames: number; note?: string; params: MotionDoc['params'] }, layers: MotionDocLayer[]): MotionDoc {
  return {
    schema: MOTION_DOC_SCHEMA,
    id: doc.id,
    name: doc.name,
    kind: 'motion',
    durationFrames: doc.durationFrames,
    note: doc.note,
    params: doc.params,
    layers
  } as MotionDoc
}

/**
 * 校验一份效果定义文档。和 parseMotionDoc 一样：**校验不过就不注册**，原因逐条交回。
 */
export function parseEffectDoc(input: unknown): EffectDocParsed {
  if (!input || typeof input !== 'object') return { ok: false, message: '文档必须是 JSON 对象', issues: [] }
  const raw = input as Record<string, unknown>
  const kind = raw.kind
  if (!EFFECT_DOC_KINDS.includes(kind as EffectDocKind)) {
    return {
      ok: false,
      message: `kind 必须是 ${EFFECT_DOC_KINDS.join(' / ')} 之一`,
      issues: [`kind：收到「${String(kind)}」`]
    }
  }
  if (kind === 'split') {
    const result = splitDocSchema.safeParse(raw)
    if (!result.success) return { ok: false, message: '分屏文档不合法', issues: issuesOf(result.error) }
    const doc = result.data
    const faces = doc.cells.filter((cell) => cell.role === 'face').length
    if (faces > 1) return { ok: false, message: '分屏文档不合法', issues: ['cells：最多只能有一个 role:"face" 的人脸格'] }
    const polyless = doc.cells.findIndex((cell) => cell.clip === 'poly' && !cell.poly?.length)
    if (polyless >= 0) {
      return { ok: false, message: '分屏文档不合法', issues: [`cells[${polyless}]：clip 是 poly 就必须给 poly 顶点（画面比例 0..1）`] }
    }
    if (doc.overlay?.length) {
      // 装饰层走 MotionDoc 的完整校验（绑定参数是否声明、ease 是否认识…）
      const check = parseMotionDoc(asMotionDoc(doc, doc.overlay))
      if (!check.ok) return { ok: false, message: '分屏的装饰层不合法', issues: check.issues }
      return { ok: true, doc: { ...doc, overlay: check.doc.layers, params: check.doc.params }, ...(check.fixes ? { fixes: check.fixes } : {}) }
    }
    return { ok: true, doc }
  }
  if (kind === 'layout' || kind === 'text') {
    const result = layersDocSchema.safeParse(raw)
    if (!result.success) {
      return { ok: false, message: `${EFFECT_DOC_KIND_LABEL[kind]}文档不合法`, issues: issuesOf(result.error) }
    }
    const check = parseMotionDoc(asMotionDoc(result.data, result.data.layers))
    if (!check.ok) return { ok: false, message: `${EFFECT_DOC_KIND_LABEL[kind]}文档不合法`, issues: check.issues }
    return {
      ok: true,
      doc: { ...result.data, layers: check.doc.layers, params: check.doc.params },
      ...(check.fixes ? { fixes: check.fixes } : {})
    }
  }
  const result = fancyDocSchema.safeParse(raw)
  if (!result.success) return { ok: false, message: '花字文档不合法', issues: issuesOf(result.error) }
  return { ok: true, doc: result.data }
}

/** 放到时间线上要用的 id（分屏是加了前缀的效果 id，其余就是文档 id）。 */
export function effectDocTargetId(doc: Pick<EffectDoc, 'id' | 'kind'>): string {
  return doc.kind === 'split' ? `fx-split-u-${doc.id}` : doc.id
}

/** 放到时间线用哪个工具 / 面板。 */
export function effectDocPlacement(kind: EffectDocKind): { tool: 'add_effect' | 'add_motion' | 'add_sticker'; panel: string } {
  if (kind === 'split') return { tool: 'add_effect', panel: '效果 → 自定义' }
  if (kind === 'fancyText') return { tool: 'add_sticker', panel: '贴纸动画 → 自定义' }
  return { tool: 'add_motion', panel: '动效 → 自定义' }
}

// ---------------------------------------------------------------------------
// 包装成资产
// ---------------------------------------------------------------------------

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value))
}

function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  const p = clamp01(t) - 1
  return 1 + c3 * p * p * p + c1 * p * p
}

function easeOut(t: number): number {
  const p = clamp01(t)
  return 1 - (1 - p) * (1 - p) * (1 - p)
}

function splitAsset(doc: SplitEffectDoc): EffectAssetDef {
  const overlayParams = doc.overlay?.length ? motionDocParams(asMotionDoc(doc, doc.overlay)) : motionDocParams(asMotionDoc(doc, []))
  return {
    id: effectDocTargetId(doc),
    name: doc.name,
    category: 'custom',
    durationFrames: doc.durationFrames,
    params: customSplitEffectParams(doc.cells.length, (doc.defaults ?? {}) as MotionValues, overlayParams)
  }
}

function layersAsset(doc: LayersEffectDoc): MotionAssetDef {
  const motion = asMotionDoc(doc, doc.layers)
  const images = doc.layers.length ? motionDocParams(motion).filter((item) => item.type === 'image').length : 0
  return {
    id: doc.id,
    name: doc.name,
    category: 'custom',
    durationFrames: doc.durationFrames,
    transparent: true,
    animated: true,
    ownsText: true,
    images: images || undefined,
    ownParams: motionDocParams(motion),
    note: doc.note ? `${EFFECT_DOC_KIND_LABEL[doc.kind]} · ${doc.note}` : EFFECT_DOC_KIND_LABEL[doc.kind],
    draw: (ctx, p, w, h, values) => paintMotionDoc(ctx, motion, p, w, h, values)
  }
}

/** 花字的外层动作：入场 / 出场 / 循环（内置花字的节奏在 poseOf 里，自定义的在这里）。 */
function fancyPose(
  doc: FancyTextEffectDoc,
  p: number,
  values: MotionValues
): { alpha: number; scale: number; dx: number; dy: number; rot: number } {
  const enterName = strParam(values, 'enter', doc.enter)
  const exitName = strParam(values, 'exit', doc.exit)
  const loopName = strParam(values, 'loop', doc.loop)
  const inT = clamp01(p / 0.14)
  const outT = clamp01((p - 0.88) / 0.12)
  let alpha = 1
  let scale = 1
  let dx = 0
  let dy = 0
  let rot = 0
  switch (enterName) {
    case 'pop':
      scale *= 0.35 + 0.65 * easeOutBack(inT)
      alpha *= clamp01(inT * 3)
      break
    case 'fade':
      alpha *= easeOut(inT)
      break
    case 'slideUp':
      dy += (1 - easeOut(inT)) * 0.12
      alpha *= easeOut(inT)
      break
    case 'slideDown':
      dy -= (1 - easeOut(inT)) * 0.12
      alpha *= easeOut(inT)
      break
    case 'slideLeft':
      dx += (1 - easeOut(inT)) * 0.2
      alpha *= easeOut(inT)
      break
    case 'slideRight':
      dx -= (1 - easeOut(inT)) * 0.2
      alpha *= easeOut(inT)
      break
    case 'zoomIn':
      scale *= 1.8 - 0.8 * easeOut(inT)
      alpha *= easeOut(inT)
      break
    case 'drop':
      dy -= (1 - easeOutBack(inT)) * 0.3
      alpha *= clamp01(inT * 4)
      break
    case 'spin':
      rot += (1 - easeOut(inT)) * -180
      scale *= 0.3 + 0.7 * easeOut(inT)
      alpha *= clamp01(inT * 3)
      break
    default:
      break
  }
  switch (exitName) {
    case 'fade':
      alpha *= 1 - outT
      break
    case 'pop':
      scale *= 1 + outT * 0.3
      alpha *= 1 - outT
      break
    case 'slideUp':
      dy -= easeOut(outT) * 0.12
      alpha *= 1 - outT
      break
    case 'slideDown':
      dy += easeOut(outT) * 0.12
      alpha *= 1 - outT
      break
    case 'zoomOut':
      scale *= 1 - outT * 0.7
      alpha *= 1 - outT
      break
    default:
      break
  }
  // 循环动作在入场到位后才开始，免得和入场打架
  const live = p > 0.14 && p < 0.88 ? (p - 0.14) / 0.74 : 0
  const cycle = live * 6
  switch (loopName) {
    case 'pulse':
      scale *= 1 + Math.sin(cycle * Math.PI * 2) * 0.045
      break
    case 'breathe':
      scale *= 1 + Math.sin(cycle * Math.PI) * 0.03
      break
    case 'float':
      dy += Math.sin(cycle * Math.PI) * 0.012
      break
    case 'swing':
      rot += Math.sin(cycle * Math.PI * 2) * 5
      break
    case 'shake':
      dx += Math.sin(cycle * Math.PI * 8) * 0.004
      break
    default:
      break
  }
  return { alpha, scale, dx, dy, rot }
}

function fancyParams(doc: FancyTextEffectDoc): MotionParamDef[] {
  const option = (items: readonly string[]): Array<{ value: string; label: string }> =>
    items.map((value) => ({ value, label: value }))
  const parts = doc.preset ? presetParts(doc.preset as Preset) : null
  const base: MotionParamDef[] = [
    { key: 'text', label: '文案', type: 'text', group: 'text', default: doc.text },
    { key: 'text2', label: '副文案', type: 'text', group: 'text', default: doc.text2 ?? '' },
    { key: 'color', label: '主色', type: 'color', group: 'look', default: doc.color ?? '#ffcc00' },
    { key: 'x', label: '水平位置', type: 'range', group: 'transform', min: -0.5, max: 0.5, step: 0.01, default: doc.x },
    { key: 'y', label: '垂直位置', type: 'range', group: 'transform', min: -0.5, max: 0.5, step: 0.01, default: doc.y },
    { key: 'scale', label: '大小', type: 'range', group: 'transform', min: 0.2, max: 3, step: 0.01, default: doc.scale },
    { key: 'rotate', label: '旋转', type: 'range', group: 'transform', min: -180, max: 180, step: 1, unit: '°', default: 0 },
    {
      key: 'layout',
      label: '排版',
      type: 'select',
      group: 'look',
      default: doc.layout ?? parts?.layout ?? 'row',
      options: option(ART_LAYOUTS)
    },
    {
      key: 'face',
      label: '字面',
      type: 'select',
      group: 'look',
      default: doc.face ?? parts?.face ?? 'solid',
      options: option(ART_FACES)
    },
    {
      key: 'decor',
      label: '装饰',
      type: 'select',
      group: 'look',
      default: doc.decor ?? parts?.decor ?? 'none',
      options: option(ART_DECORS)
    },
    { key: 'enter', label: '入场', type: 'select', group: 'anim', default: doc.enter, options: option(FANCY_ENTERS) },
    { key: 'exit', label: '出场', type: 'select', group: 'anim', default: doc.exit, options: option(FANCY_EXITS) },
    { key: 'loop', label: '循环动作', type: 'select', group: 'anim', default: doc.loop, options: option(FANCY_LOOPS) }
  ]
  const own = new Set(base.map((item) => item.key))
  const extra = motionDocParams(asMotionDoc(doc, [])).filter((item) => !own.has(item.key))
  return [...base, ...extra]
}

function fancyAsset(doc: FancyTextEffectDoc): StickerAssetDef {
  return {
    id: doc.id,
    name: doc.name,
    category: 'custom',
    format: 'motion',
    durationFrames: doc.durationFrames,
    style: 'icon',
    text: doc.text,
    text2: doc.text2 ?? '',
    colors: [doc.paper ?? '#fff7e0', doc.color ?? '#ffcc00', doc.ink ?? '#1f1300'],
    x: doc.x,
    y: doc.y,
    note: doc.note ? `花字 · ${doc.note}` : '花字',
    params: fancyParams(doc),
    draw: (ctx, p, w, h, values = {}) => {
      const label = strParam(values, 'text', doc.text)
      if (!label.trim()) return
      const pose = fancyPose(doc, p, values)
      if (pose.alpha <= 0.002) return
      const short = Math.min(w, h)
      const u = short * 0.34 * numParam(values, 'scale', doc.scale) * pose.scale
      const color = strParam(values, 'color', doc.color ?? '#ffcc00') || '#ffcc00'
      const opts: ComposeOptions = {
        layout: strParam(values, 'layout', doc.layout ?? 'row') as ComposeOptions['layout'],
        face: strParam(values, 'face', doc.face ?? 'solid') as ComposeOptions['face'],
        decor: strParam(values, 'decor', doc.decor ?? 'none') as ComposeOptions['decor'],
        color,
        size: doc.size,
        tilt: doc.tilt,
        orbit: doc.orbit,
        badge: doc.badge
      }
      const clipSec = Math.max(0.3, numParam(values, '__clipSec', doc.durationFrames / 30))
      ctx.save()
      ctx.globalAlpha *= clamp01(pose.alpha)
      ctx.translate(w * (0.5 + numParam(values, 'x', doc.x) + pose.dx), h * (0.5 + numParam(values, 'y', doc.y)) + short * pose.dy)
      ctx.rotate(((numParam(values, 'rotate', 0) + pose.rot) * Math.PI) / 180)
      compose(opts)(
        artCtx(
          ctx,
          u,
          { fill: color, paper: doc.paper ?? '#fff7e0', ink: doc.ink ?? '#1f1300' },
          { text: label, text2: strParam(values, 'text2', doc.text2 ?? '') },
          { time: p * clipSec, pulse: 0, progress: p, amount: 1, enter: clamp01(p / 0.14), exit: clamp01((p - 0.88) / 0.12) }
        )
      )
      ctx.restore()
    }
  }
}

// ---------------------------------------------------------------------------
// 注册表
// ---------------------------------------------------------------------------

/** 文档 id → 已装载的文档。list / 删除 / 重载都靠它知道「当初注册了什么」。 */
export function attachProjectEffect(asset:object,doc:EffectDoc){
  if(doc.kind==='split'){
    const overlay=doc.overlay?.length?asMotionDoc(doc,doc.overlay):null
    projectSplitLayouts.attach(asset,'u-'+doc.id,()=>({
      cells:doc.cells as CustomSplitCell[],
      paintOverlay:overlay?(ctx,width,height,progress,_time,_duration,params)=>paintMotionDoc(ctx,overlay,progress,width,height,params):undefined
    }))
    projectEffects.attach(asset,effectDocTargetId(doc),()=>splitAsset(doc))
  }else if(doc.kind==='fancyText')projectStickers.attach(asset,doc.id,()=>fancyAsset(doc))
  else attachGsMotion(asset,doc.id,()=>layersAsset(doc))
}

const loaded = new Map<string, EffectDoc>()

export function customEffectDocs(): EffectDoc[] {
  return [...loaded.values()]
}

export function customEffectDoc(id: string): EffectDoc | undefined {
  return loaded.get(id)
}

/** 撤掉一份文档注册过的全部东西（分屏要撤效果和格子两处）。 */
export function unregisterEffectDoc(id: string): boolean {
  const doc = loaded.get(id)
  if (!doc) {
    // 可能是别的注册表里的同名资产（动效文档），这里不认识就不动
    return false
  }
  loaded.delete(id)
  if (doc.kind === 'split') {
    unregisterCustomEffect(effectDocTargetId(doc))
    unregisterCustomSplitLayout(`u-${doc.id}`)
  } else if (doc.kind === 'fancyText') {
    unregisterCustomSticker(doc.id)
  } else {
    unregisterCustomMotion(doc.id)
  }
  return true
}

export type EffectDocRegisterResult = {
  ok: boolean
  message: string
  kind?: EffectDocKind
  /** 放到时间线上用的 id */
  targetId?: string
}

/** 注册（或替换）一份已校验过的文档。 */
export function registerEffectDoc(doc: EffectDoc): EffectDocRegisterResult {
  // 同 id 旧文档先撤：kind 可能变了（分屏改成花字），旧注册不撤就会两边都有
  if (loaded.has(doc.id)) unregisterEffectDoc(doc.id)
  let result: { ok: boolean; message: string }
  if (doc.kind === 'split') {
    const layout = `u-${doc.id}`
    const overlay = doc.overlay?.length ? asMotionDoc(doc, doc.overlay) : null
    registerCustomSplitLayout(layout, {
      cells: doc.cells as CustomSplitCell[],
      paintOverlay: overlay
        ? (ctx, width, height, progress, _time, _duration, params) => paintMotionDoc(ctx, overlay, progress, width, height, params)
        : undefined
    })
    result = registerCustomEffect(splitAsset(doc))
    if (!result.ok) unregisterCustomSplitLayout(layout)
  } else if (doc.kind === 'fancyText') {
    result = registerCustomSticker(fancyAsset(doc))
  } else {
    result = registerCustomMotion(layersAsset(doc))
  }
  if (!result.ok) return { ok: false, message: result.message }
  loaded.set(doc.id, doc)
  return {
    ok: true,
    message: `已装载${EFFECT_DOC_KIND_LABEL[doc.kind]}「${doc.name}」`,
    kind: doc.kind,
    targetId: effectDocTargetId(doc)
  }
}

export type EffectDocLoadResult = {
  loaded: number
  failed: Array<{ id?: string; message: string; issues: string[] }>
}

/**
 * 整批装载（启动 / 换工程）。先撤掉上一批（换工程后上一个工程缓存里的效果不该还在面板上），
 * 再逐条校验注册，坏的隔离。
 *
 * 注意调用顺序：`loadMotionDocs` 会整表替换动效 / 贴纸的自定义注册表，
 * 所以要**先** loadMotionDocs **再** loadEffectDocs，否则这里注册进去的排版 / 花字会被冲掉。
 */
export function loadEffectDocs(inputs: unknown[]): EffectDocLoadResult {
  for (const id of [...loaded.keys()]) unregisterEffectDoc(id)
  const failed: EffectDocLoadResult['failed'] = []
  let count = 0
  for (const input of inputs) {
    const parsed = parseEffectDoc(input)
    if (!parsed.ok) {
      const id = input && typeof input === 'object' ? String((input as { id?: unknown }).id ?? '') : ''
      failed.push({ id: id || undefined, message: parsed.message, issues: parsed.issues })
      continue
    }
    const result = registerEffectDoc(parsed.doc)
    if (result.ok) count += 1
    else failed.push({ id: parsed.doc.id, message: result.message, issues: [] })
  }
  if (count || failed.length) {
    previewLog.info('effect', '已装载自定义效果文档', { 数量: count, 失败: failed.length })
  }
  return { loaded: count, failed }
}
