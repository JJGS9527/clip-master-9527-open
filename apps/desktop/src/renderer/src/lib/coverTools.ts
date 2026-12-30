/**
 * AI 对话里设计封面：get_cover / edit_cover / render_cover / export_cover。
 *
 * 改的是封面窗口同一份 coverStore —— AI 每改一步，用户在封面窗口里立刻看得到，
 * 也可以接着手动改；手动改完再让 AI 看（render_cover）它看到的也是最新的。
 *
 * ## 为什么只有一个 edit_cover
 *
 * 一张封面通常是「底图 + 标题 + 副标题 + 两三个装饰」一口气摆好。拆成
 * add/update/remove 各一个工具的话，模型要跑五六轮才摆完，每轮都要重新读一遍全部 schema。
 * 所以做成一个批量工具：ops 数组按顺序执行，前面 add 时给个 ref，后面的 op 用 ref 指它。
 *
 * ## 坐标口径（和封面窗口一致，见 coverDraw.ts）
 *
 * 所有图层的 x/y 都是**画布比例 0..1、图层中心**；w/h 相对画布宽 / 高；
 * 字号、描边、圆角、笔宽、投影是「以短边 1080 为基准的像素」。
 * 贴纸 / 动效在内部存的是「相对中心的偏移」，这里统一换算，模型不用知道两套坐标。
 */

import { fontOptions, motionAssetById, motionControls, stickerAssetById, stickerControls } from '@kb/preview-engine'
import type { MotionValues } from '@kb/preview-engine'
import { toolEditor as useEditor } from '../store'
import { useCover, type CoverLayer, type CoverLayerInput, type CoverLayerPatch } from '../store/coverStore'
import { useSettings } from '../store/settingsStore'
import type { AgentToolResult } from './agentTools'
import { pickCloudCapability } from './capabilityPick'
import { COVER_ASPECTS, COVER_BLENDS, COVER_KIND_LABEL, coverSize, renderCoverSpec, type CoverBlend } from './coverDraw'
import { exportCoverImage } from './coverExport'
import { coverSourceFromPath, fitImageBox, grabCoverFrame, imageSize, type CoverFrameResult } from './coverFrames'
import {
  COVER_PRESETS,
  COVER_PRESET_RATIOS,
  COVER_PRESET_TAGS,
  nativeRatio,
  nearestPresetRatio,
  type CoverPresetDef,
  type CoverPresetRatio,
  type CoverPresetTag
} from './coverPresets'
import { applyCoverPreset } from './coverPresetUse'
import {
  coverPlaceholders,
  coverSlotCutoutMode,
  coverSlotIsPlaceholder,
  coverSlotKind,
  coverSlotOptional,
  coverSlots,
  coverSlotWantsCutout,
  coverSrcIsCutout,
  cutoutCoverLayer,
  type CoverSlotKind
} from './coverTemplates'
import { openWindow } from './windowOpeners'

export const COVER_TOOL_NAMES = new Set(['get_cover', 'edit_cover', 'render_cover', 'export_cover', 'place_cover_layers'])

function reply(payload: Record<string, unknown>): AgentToolResult {
  return { content: JSON.stringify(payload) }
}

type Raw = Record<string, unknown>

function isObject(value: unknown): value is Raw {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function num(value: unknown): number | undefined {
  const parsed = typeof value === 'string' ? Number(value) : value
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : undefined
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** 数值字段：给了就夹到范围里（夹过要记一笔），没给返回 undefined */
function ranged(raw: Raw, key: string, min: number, max: number, notes: string[]): number | undefined {
  const value = num(raw[key])
  if (value === undefined) return undefined
  const kept = clamp(value, min, max)
  if (kept !== value) notes.push(`${key}=${value} 超出范围，已按 ${kept}`)
  return kept
}

const COLOR_RE = /^(#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|(rgb|rgba|hsl|hsla)\([^)]*\)|transparent)$/i

/** 颜色：合法就原样返回，空串 = 关掉这一层（描边 / 底板 / 渐变），非法记一笔并忽略 */
function colorOf(raw: Raw, key: string, notes: string[]): string | undefined {
  if (!(key in raw)) return undefined
  const value = raw[key]
  if (value === '' || value === null || value === false) return ''
  if (typeof value === 'string' && COLOR_RE.test(value.trim())) return value.trim()
  notes.push(`${key}=${JSON.stringify(value)} 不是合法颜色（用 #rrggbb 或 rgba()），已忽略`)
  return undefined
}

function bool(raw: Raw, key: string): boolean | undefined {
  return typeof raw[key] === 'boolean' ? (raw[key] as boolean) : undefined
}

function str(raw: Raw, key: string, max = 200): string | undefined {
  const value = raw[key]
  return typeof value === 'string' ? value.slice(0, max) : undefined
}

/** 去掉 undefined 字段（合进图层时 undefined 会把已有值盖掉） */
function compact(record: Raw): Raw {
  const out: Raw = {}
  for (const [key, value] of Object.entries(record)) if (value !== undefined) out[key] = value
  return out
}

const FONT_KEYS = new Set(fontOptions().map((item) => item.value))
const BLEND_IDS = new Set<string>(COVER_BLENDS.map((item) => item.id))
const SHAPES = new Set(['rect', 'ellipse', 'line', 'arrow'])

/** 所有图层通用的字段 */
function commonFields(raw: Raw, notes: string[]): Raw {
  let opacity = num(raw.opacity)
  // 模型经常把不透明度写成百分数
  if (opacity !== undefined && opacity > 1) opacity = opacity / 100
  const blend = str(raw, 'blend')
  if (blend !== undefined && !BLEND_IDS.has(blend)) notes.push(`blend=${blend} 不认识，可选：${[...BLEND_IDS].join(' / ')}`)
  return compact({
    name: str(raw, 'name', 40),
    visible: bool(raw, 'visible'),
    locked: bool(raw, 'locked'),
    opacity: opacity === undefined ? undefined : clamp(opacity, 0, 1),
    blend: blend && BLEND_IDS.has(blend) ? (blend as CoverBlend) : undefined
  })
}

function textFields(raw: Raw, notes: string[]): Raw {
  const font = str(raw, 'font')
  if (font !== undefined && !FONT_KEYS.has(font)) notes.push(`font=${font} 不认识，可选：${[...FONT_KEYS].join(' / ')}`)
  const align = str(raw, 'align')
  const lineHeight = num(raw.lineHeight)
  return compact({
    text: str(raw, 'text', 300),
    x: ranged(raw, 'x', -0.5, 1.5, notes),
    y: ranged(raw, 'y', -0.5, 1.5, notes),
    size: ranged(raw, 'size', 12, 600, notes),
    color: colorOf(raw, 'color', notes) || undefined,
    color2: colorOf(raw, 'color2', notes),
    font: font && FONT_KEYS.has(font) ? font : undefined,
    weight: ranged(raw, 'weight', 100, 900, notes),
    italic: bool(raw, 'italic'),
    align: align === 'left' || align === 'center' || align === 'right' ? align : undefined,
    stroke: colorOf(raw, 'stroke', notes),
    strokeWidth: ranged(raw, 'strokeWidth', 0, 60, notes),
    stroke2: colorOf(raw, 'stroke2', notes),
    strokeWidth2: ranged(raw, 'strokeWidth2', 0, 60, notes),
    shadow: ranged(raw, 'shadow', 0, 80, notes),
    shadowColor: colorOf(raw, 'shadowColor', notes) || undefined,
    bg: colorOf(raw, 'bg', notes),
    bgPad: ranged(raw, 'bgPad', 0, 160, notes),
    bgRadius: ranged(raw, 'bgRadius', 0, 200, notes),
    rotate: ranged(raw, 'rotate', -180, 180, notes),
    arc: ranged(raw, 'arc', -180, 180, notes),
    // 行高也常被写成百分数
    lineHeight: lineHeight === undefined ? undefined : clamp(lineHeight > 5 ? lineHeight / 100 : lineHeight, 0.7, 2.5),
    letterSpacing: ranged(raw, 'letterSpacing', -20, 120, notes)
  })
}

function boxFields(raw: Raw, notes: string[]): Raw {
  return compact({
    x: ranged(raw, 'x', -0.5, 1.5, notes),
    y: ranged(raw, 'y', -0.5, 1.5, notes),
    w: ranged(raw, 'w', 0.002, 3, notes),
    h: ranged(raw, 'h', 0.002, 3, notes),
    rotate: ranged(raw, 'rotate', -180, 180, notes)
  })
}

function shapeFields(raw: Raw, notes: string[]): Raw {
  const shape = str(raw, 'shape')
  if (shape !== undefined && !SHAPES.has(shape)) notes.push(`shape=${shape} 不认识，可选 rect / ellipse / line / arrow`)
  return compact({
    ...boxFields(raw, notes),
    shape: shape && SHAPES.has(shape) ? shape : undefined,
    fill: colorOf(raw, 'fill', notes),
    stroke: colorOf(raw, 'stroke', notes),
    strokeWidth: ranged(raw, 'strokeWidth', 0, 120, notes),
    radius: ranged(raw, 'radius', 0, 400, notes)
  })
}

/** 只给了贴纸白边的颜色没给宽：按这个宽（短边 1080 基准像素，横屏约等于版面 0.8%） */
const EDGE_WIDTH_DEFAULT = 14

function imageFields(raw: Raw, notes: string[], current?: number): Raw {
  const fit = str(raw, 'fit')
  const edge = colorOf(raw, 'edge', notes)
  const edgeWidth = ranged(raw, 'edgeWidth', 0, 80, notes)
  return compact({
    ...boxFields(raw, notes),
    fit: fit === 'cover' || fit === 'contain' || fit === 'stretch' ? fit : undefined,
    radius: ranged(raw, 'radius', 0, 400, notes),
    stroke: colorOf(raw, 'stroke', notes),
    strokeWidth: ranged(raw, 'strokeWidth', 0, 80, notes),
    shadow: ranged(raw, 'shadow', 0, 120, notes),
    flipX: bool(raw, 'flipX'),
    edge,
    // 白边宽是 0 时什么都不画：只开了颜色就补一个默认宽
    edgeWidth: edgeWidth ?? (edge && !current ? EDGE_WIDTH_DEFAULT : undefined)
  })
}

function brushFields(raw: Raw, notes: string[]): Raw {
  let points: Array<[number, number]> | undefined
  if (Array.isArray(raw.points)) {
    points = raw.points
      .map((item) => (Array.isArray(item) ? [num(item[0]), num(item[1])] : isObject(item) ? [num(item.x), num(item.y)] : [undefined, undefined]))
      .filter((pair): pair is [number, number] => pair[0] !== undefined && pair[1] !== undefined)
      .slice(0, 2000)
      .map(([x, y]) => [clamp(x, -0.5, 1.5), clamp(y, -0.5, 1.5)] as [number, number])
    if (!points.length) notes.push('points 为空或格式不对（要 [[x,y],…]，画布比例 0..1）')
  }
  return compact({
    points: points?.length ? points : undefined,
    color: colorOf(raw, 'color', notes) || undefined,
    width: ranged(raw, 'width', 1, 200, notes)
  })
}

/** 贴纸 / 动效的默认参数 */
function assetDefaults(kind: 'sticker' | 'motion', id: string): MotionValues | null {
  const out: MotionValues = {}
  if (kind === 'sticker') {
    const def = stickerAssetById(id)
    if (!def) return null
    for (const spec of stickerControls(def)) out[spec.key] = spec.default
    return out
  }
  const def = motionAssetById(id)
  if (!def) return null
  for (const spec of motionControls(def)) out[spec.key] = spec.default
  return out
}

/**
 * 贴纸 / 动效的位置换算：对外是画布比例 x/y（中心），内部 params.x/y 是相对画面中心的偏移。
 * 偏移夹在 ±0.46，和手动拖动的边界一致。
 */
function assetParamsPatch(raw: Raw, base: MotionValues, notes: string[]): MotionValues {
  const params: MotionValues = { ...base }
  if (isObject(raw.params)) {
    for (const [key, value] of Object.entries(raw.params)) {
      if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') params[key] = value
    }
  }
  const x = num(raw.x)
  const y = num(raw.y)
  if (x !== undefined) params.x = clamp(x - 0.5, -0.46, 0.46)
  if (y !== undefined) params.y = clamp(y - 0.5, -0.46, 0.46)
  const scale = ranged(raw, 'scale', 0.2, 3, notes)
  if (scale !== undefined) params.scale = scale
  const rotate = ranged(raw, 'rotate', -180, 180, notes)
  if (rotate !== undefined) params.rotate = rotate
  return params
}

function aiImageSize(W: number, H: number): { width: number; height: number } {
  // 出图引擎要 64 的倍数；长边 1024 够当封面底图，再大太慢
  const long = 1024
  const ratio = W / Math.max(1, H)
  const width = ratio >= 1 ? long : Math.round((long * ratio) / 64) * 64
  const height = ratio >= 1 ? Math.round(long / ratio / 64) * 64 : long
  return { width: Math.max(256, width), height: Math.max(256, height) }
}

/** 图片来源 → 可用的 src（取帧 / 素材 / 文件 / AI 出图） */
async function resolveImageSource(raw: Raw, W: number, H: number): Promise<CoverFrameResult> {
  const editor = useEditor.getState()
  const fps = Math.max(1, editor.project.fps)
  const source = str(raw, 'source') ?? (raw.assetId || raw.assetName ? 'asset' : raw.path ? 'file' : raw.prompt ? 'generate' : '')
  const timeSec = num(raw.timeSec)
  const frame = timeSec === undefined ? undefined : Math.max(0, Math.round(timeSec * fps))
  switch (source) {
    case 'composite':
      return grabCoverFrame('composite', { frame, project: editor.project })
    case 'clip':
      return grabCoverFrame('clip', { frame, project: editor.project, clipId: str(raw, 'clipId') })
    case 'preview':
      return grabCoverFrame('preview', { frame, project: editor.project })
    case 'asset': {
      const id = str(raw, 'assetId')
      const name = str(raw, 'assetName')?.trim()
      const assets = editor.project.assets.filter((asset) => asset.kind === 'image' || asset.kind === 'video')
      const asset =
        (id ? assets.find((item) => item.id === id) : undefined) ??
        (name ? assets.find((item) => item.name === name) ?? assets.find((item) => item.name.includes(name)) : undefined)
      if (!asset) return { ok: false, message: `素材库里找不到这个图片 / 视频素材（${id ?? name ?? '没给 assetId / assetName'}）` }
      return coverSourceFromPath(asset.path)
    }
    case 'file': {
      const path = str(raw, 'path', 500)
      if (!path) return { ok: false, message: 'source=file 要给 path' }
      return coverSourceFromPath(path)
    }
    case 'generate': {
      const prompt = str(raw, 'prompt', 1200)?.trim()
      if (!prompt) return { ok: false, message: 'source=generate 要给 prompt（画面描述）' }
      const size = aiImageSize(W, H)
      /**
       * 出图通道跟「设置 → AI 剪辑 → 缺素材时自动生成」走：选了「云模型生成」就在云端出图模型里挑
       * （千问 qwen-image 文字渲染强，适合封面大字；豆包 Seedream；MiniMax image-01），
       * 也可以在 op 里直接写 engine:"cloud" / modelId。没有可用的云端模型就说清楚，不悄悄改走本地。
       */
      const wantModel = str(raw, 'modelId', 120)?.trim()
      const wantProvider = str(raw, 'providerId', 40)?.trim()
      const wantCloud =
        str(raw, 'engine') === 'cloud' ||
        Boolean(wantProvider) ||
        (str(raw, 'engine') !== 'local' && useSettings.getState().ai.assetGenerateMode === 'cloud')
      let cloud: { providerId: string; modelId: string } | null = null
      if (wantCloud) {
        const picked = await pickCloudCapability('image', { providerId: wantProvider, modelId: wantModel })
        if (!picked.ok) {
          return {
            ok: false,
            message: `${picked.message}（封面底图走的是云端出图：要么去「API 配置」填 Key，要么在这个 op 里写 engine:"local" 用本地引擎）`
          }
        }
        cloud = { providerId: picked.providerId, modelId: picked.modelId }
      }
      const result = await window.desktop.generateImage({
        prompt,
        negative: str(raw, 'negative', 600),
        width: size.width,
        height: size.height,
        storageCategory: 'cover',
        ...(cloud
          ? { engine: 'cloud' as const, providerId: cloud.providerId, modelId: cloud.modelId, batchCount: 1 }
          : wantModel
            ? { modelId: wantModel }
            : {})
      })
      if (!result.ok || !result.path) {
        return { ok: false, message: [result.message || 'AI 出图失败', result.hint].filter(Boolean).join('｜') }
      }
      const dims = (await imageSize(result.path)) ?? size
      return {
        ok: true,
        src: result.path,
        width: dims.width,
        height: dims.height,
        label: cloud ? `AI 生成图（云端 ${cloud.modelId}）` : 'AI 生成图'
      }
    }
    default:
      return {
        ok: false,
        message: '图片来源 source 要写：composite（合成帧）/ clip（片段帧）/ preview（预览画面）/ asset（素材库）/ file（文件路径）/ generate（AI 出图）'
      }
  }
}

/** 给模型看的图层摘要（统一成画布比例坐标） */
function describeLayer(layer: CoverLayer, index: number): Raw {
  const base: Raw = {
    index,
    key: layer.key,
    kind: layer.kind,
    name: layer.name || COVER_KIND_LABEL[layer.kind],
    ...(layer.visible === false ? { visible: false } : {}),
    ...(layer.locked ? { locked: true } : {}),
    ...(layer.opacity !== undefined && layer.opacity !== 1 ? { opacity: Number(layer.opacity.toFixed(2)) } : {}),
    ...(layer.blend && layer.blend !== 'normal' ? { blend: layer.blend } : {})
  }
  const r = (value: number | undefined, digits = 3): number | undefined =>
    value === undefined ? undefined : Number(value.toFixed(digits))
  switch (layer.kind) {
    case 'sticker':
    case 'motion': {
      const px = Number(layer.params.x ?? 0)
      const py = Number(layer.params.y ?? 0)
      const def = layer.kind === 'sticker' ? stickerAssetById(layer.id) : motionAssetById(layer.id)
      return {
        ...base,
        id: layer.id,
        素材名: def?.name ?? '(已不存在)',
        x: r(0.5 + (Number.isFinite(px) ? px : 0)),
        y: r(0.5 + (Number.isFinite(py) ? py : 0)),
        scale: r(Number(layer.params.scale ?? 1), 2),
        rotate: r(Number(layer.params.rotate ?? 0), 1),
        params: Object.fromEntries(
          Object.entries(layer.params).filter(([key]) => !['x', 'y', 'scale', 'rotate'].includes(key) && !key.startsWith('__'))
        )
      }
    }
    case 'text':
      return compact({
        ...base,
        text: layer.text,
        x: r(layer.x),
        y: r(layer.y),
        size: Math.round(layer.size),
        color: layer.color,
        color2: layer.color2,
        font: layer.font,
        weight: layer.weight,
        stroke: layer.stroke,
        strokeWidth: layer.strokeWidth,
        stroke2: layer.stroke2,
        strokeWidth2: layer.strokeWidth2,
        shadow: layer.shadow,
        bg: layer.bg,
        rotate: layer.rotate,
        arc: layer.arc
      })
    case 'image':
      return compact({
        ...base,
        src: layer.src.startsWith('data:') ? '(内存图片)' : layer.src.split(/[\\/]/).pop(),
        x: r(layer.x),
        y: r(layer.y),
        w: r(layer.w),
        h: r(layer.h),
        fit: layer.fit,
        radius: layer.radius,
        rotate: layer.rotate,
        edge: layer.edge || undefined,
        edgeWidth: layer.edge ? layer.edgeWidth : undefined,
        // 预设里的示意图（data URL）不能抠图，换成自己的照片才行
        ...(layer.src.startsWith('data:') && !layer.deco ? { 示意图: true } : {})
      })
    case 'shape':
      return compact({
        ...base,
        shape: layer.shape,
        x: r(layer.x),
        y: r(layer.y),
        w: r(layer.w),
        h: r(layer.h),
        fill: layer.fill,
        stroke: layer.stroke,
        strokeWidth: layer.strokeWidth,
        radius: layer.radius,
        rotate: layer.rotate
      })
    case 'brush':
      return { ...base, 点数: layer.points.length, color: layer.color, width: layer.width }
  }
}

/** 每类换图格放什么（模板清单里每格的「填法」） */
const SLOT_FILL: Record<CoverSlotKind, string> = {
  background: '这条视频里干净、画面上字少的一帧（{op:"background", source:"clip", timeSec}）',
  person: '主讲人表情好、眼睛睁开的一帧（source:"clip"；拿不准先 extract_clip_frames 看几张再定 timeSec）',
  object: '视频里拍到这件东西的那一帧，或素材库 / 用户给的产品图（source:"asset" / "file"）',
  icon: '工具 / 平台 / 品牌的图标：素材库或用户给的图标文件（source:"asset" / "file"）；没有就保留示意图（通用图形），不要塞视频画面',
  screen: '软件界面 / 网页 / 手机屏幕的截图：素材库或用户给的文件，或视频里正好拍到屏幕的那一帧；都没有就保留示意图，汇报时告诉用户可以换成自己的截图',
  photo: '这条视频里和这一格内容对得上的一帧（各格用不同时刻、不同景别）；视频里没有合适的就用素材库的图'
}

/** 按模板做封面的做法（get_cover / edit_cover 的「模板」里给模型看） */
const TEMPLATE_HOWTO =
  '这张封面是套模板来的：用户让做 / 设计封面时**按这个模板填空**，不要另套预设、不要 clear、不要挪版面。' +
  '1) 换图格按清单里每格的「填法」逐格 {op:"update", key, patch:{source…}} 换图（底图那格用 {op:"background", source…}）：' +
  '人像格、底图、照片格、产品格都要换掉示意图（存封面版本 / export_cover 时还有示意图会被拦下）；' +
  '图标格、界面截图格在视频里多半没有对应画面，没有合适的图就留着示意图（这两类留着**不会**被拦），不要拿视频画面硬塞；格子是横是竖看「框比例」挑画面。' +
  '2) 抠图格换完图紧接着 {op:"cutout", key}（按格子名自动抠人像 / 主体；没装模型就告诉用户可以在格子上点「抠像…」手动抠）。' +
  '3) 文字格按这条视频的内容改写（get_transcript 提炼）：行数、每行字数尽量贴着原文（版面是按原文排的），只改 text，字体颜色描边都不动。' +
  '4) 色块、贴纸、装饰图不动。5) render_cover 看一眼：脸有没有被框裁掉（update 调 focusX / focusY / zoom）、字有没有溢出。'

/** 套过模板时：模板是哪款 + 逐格填空清单（换图格的 key / 类型 / 状态 / 框，文字格的原文和字数） */
function templateBrief(W: number, H: number): Raw | null {
  const state = useCover.getState()
  const origin = state.origin
  if (!origin) return null
  const { images, texts } = coverSlots(state.spec())
  const r = (value: number, digits = 3): number => Number(value.toFixed(digits))
  const 换图格 = images.map((slot) => {
    const layer = slot.layer
    const cut = Boolean(layer) && coverSlotWantsCutout(slot.label)
    const kind = coverSlotKind(slot)
    const placeholder = coverSlotIsPlaceholder(slot)
    const status = placeholder
      ? coverSlotOptional(kind) ? '示意图（没合适的图可以留着）' : '示意图（还没换）'
      : coverSrcIsCutout(slot.src) ? '已抠图' : cut ? '已换图，还没抠' : '已换图'
    const ratio = layer ? (layer.w * W) / Math.max(1, layer.h * H) : W / Math.max(1, H)
    return compact({
      key: slot.key,
      名称: slot.label,
      类型: !layer
        ? '底图'
        : cut
          ? `抠图格（${coverSlotCutoutMode(slot.label) === 'object' ? '抠主体' : '抠人像'}）`
          : kind === 'icon' ? '图标格' : kind === 'screen' ? '界面截图格' : '照片格',
      状态: status,
      填法: SLOT_FILL[kind],
      框: layer ? { x: r(layer.x), y: r(layer.y), w: r(layer.w), h: r(layer.h), ...(layer.rotate ? { rotate: r(layer.rotate, 1) } : {}) } : undefined,
      框比例: `${r(ratio, 2)}（${ratio > 1.15 ? '横' : ratio < 0.87 ? '竖' : '方'}）`
    })
  })
  const 文字格 = texts.map((slot) => {
    const lines = slot.layer.text.split('\n')
    return { key: slot.key, 名称: slot.label, 原文: slot.layer.text, 行数: lines.length, 每行字数: lines.map((line) => [...line].length) }
  })
  return compact({
    来源: origin.kind === 'preset' ? '内置封面预设' : '封面模板',
    id: origin.id,
    名字: origin.name,
    风格: origin.style,
    比例: origin.ratio,
    还没换的示意图: 换图格.filter((slot) => slot.状态 === '示意图（还没换）').length,
    可以留着的示意图: 换图格.filter((slot) => slot.状态 === '示意图（没合适的图可以留着）').length,
    换图格,
    文字格,
    做法: TEMPLATE_HOWTO
  })
}

/**
 * 每轮附在对话末尾的一行封面状态（agentRun 的 tailContext）：套过模板时提醒模型按模板填空，没套过返回空串。
 * 只有一行，不列格子（格子清单在 get_cover 里）
 */
export function coverTailLine(): string {
  const origin = useCover.getState().origin
  if (!origin) return ''
  const state = useCover.getState()
  // 只数必须换的：图标格、界面截图格的示意图留着也行，不催
  const left = coverPlaceholders(state.spec()).required.length
  return (
    `<cover_state>封面已套用${origin.kind === 'preset' ? '内置预设' : '封面模板'}「${origin.name}」（${origin.id}）` +
    `${left ? `，还有 ${left} 格示意图没换` : ''}：用户说做封面 / 设计封面时按这个模板填空（get_cover 的「模板」），不要换版</cover_state>`
  )
}

/**
 * 存封面版本 / export_cover 前查示意图：套过模板、还有必须换的格子（人像、底图、照片、产品）是示意图时拦一次，列出是哪几格。
 * keep = 用户明确说这几格保留示意图（工具参数 keepPlaceholders:true）。图标格、界面截图格的示意图不拦，只提一句。
 * 返回 null = 放行
 */
export function coverPlaceholderGate(keep: boolean, action: string): { ok: false; message: string; 还是示意图: string[] } | null {
  const state = useCover.getState()
  if (!state.origin || keep) return null
  const { required, optional } = coverPlaceholders(state.spec())
  if (!required.length) return null
  const list = required.map((slot) => `${slot.label}（key ${slot.key}）`)
  return {
    ok: false,
    message:
      `还有 ${required.length} 格是模板自带的示意图（剪影 / 示意插画），${action}会把它们原样带进成品：` +
      '先按 get_cover「模板」清单里每格的「填法」换成这条视频的画面（edit_cover update，底图用 background）。' +
      '用户明确说这几格保留示意图时，再带 keepPlaceholders:true 重试' +
      (optional.length ? `（另有 ${optional.length} 格图标 / 界面截图格是示意图，这类可以留着）` : ''),
    还是示意图: list
  }
}

function coverOverview(): Raw {
  const state = useCover.getState()
  const project = useEditor.getState().project
  const { W, H } = coverSize(state.aspect, project.width, project.height)
  const template = templateBrief(W, H)
  return {
    ...(template ? { 模板: template } : {}),
    canvas: { aspect: state.aspect, width: W, height: H },
    background: {
      color: state.bgColor,
      image: state.bgSrc ? (state.bgSrc.startsWith('data:') ? '(内存图片)' : state.bgSrc.split(/[\\/]/).pop()) : state.bgDataUrl ? '(预设里的缩小图)' : null,
      fit: state.bgFit
    },
    layers: state.layers.map((layer, index) => describeLayer(layer, index)),
    selected: state.selectedKey
  }
}

/** 构造一个新图层。image 要先解析来源（可能要取帧 / 出图，所以是异步的） */
async function buildLayer(raw: Raw, W: number, H: number, notes: string[]): Promise<{ ok: true; input: CoverLayerInput } | { ok: false; message: string }> {
  const kind = str(raw, 'kind')
  const common = commonFields(raw, notes)
  switch (kind) {
    case 'text': {
      const fields = textFields(raw, notes)
      if (!fields.text || !String(fields.text).trim()) return { ok: false, message: 'text 图层要给 text（文字内容）' }
      return {
        ok: true,
        input: {
          kind: 'text',
          x: 0.5,
          y: 0.5,
          size: 110,
          color: '#ffffff',
          weight: 900,
          font: 'sans',
          stroke: '#000000',
          strokeWidth: 6,
          ...common,
          ...fields
        } as CoverLayerInput
      }
    }
    case 'shape': {
      const fields = shapeFields(raw, notes)
      const shape = (fields.shape as string | undefined) ?? 'rect'
      const isLine = shape === 'line' || shape === 'arrow'
      return {
        ok: true,
        input: {
          kind: 'shape',
          shape,
          x: 0.5,
          y: 0.5,
          w: 0.3,
          h: isLine ? 0.01 : 0.12,
          ...(isLine ? { stroke: '#ffffff', strokeWidth: 10 } : { fill: '#e11d48' }),
          ...common,
          ...fields
        } as CoverLayerInput
      }
    }
    case 'brush': {
      const fields = brushFields(raw, notes)
      if (!fields.points) return { ok: false, message: 'brush 图层要给 points：[[x,y],…]（画布比例 0..1）' }
      return { ok: true, input: { kind: 'brush', color: '#ffffff', width: 12, ...common, ...fields } as CoverLayerInput }
    }
    case 'image': {
      const src = await resolveImageSource(raw, W, H)
      if (!src.ok) return { ok: false, message: src.message }
      const fields = imageFields(raw, notes)
      const fitted = fitImageBox(src.width, src.height, W, H)
      // 只给了宽没给高：按图片原比例补高，别把图拉变形
      const w = (fields.w as number | undefined) ?? fitted.w
      const h =
        (fields.h as number | undefined) ??
        (fields.w !== undefined ? ((fields.w as number) * W) / (src.width / Math.max(1, src.height)) / H : fitted.h)
      return {
        ok: true,
        input: {
          kind: 'image',
          src: src.src,
          x: 0.5,
          y: 0.5,
          name: src.label,
          ...common,
          ...fields,
          w,
          h
        } as CoverLayerInput
      }
    }
    case 'sticker':
    case 'motion': {
      const id = str(raw, 'id')
      const defaults = id ? assetDefaults(kind, id) : null
      if (!id || !defaults) {
        return {
          ok: false,
          message: `${kind === 'sticker' ? '贴纸' : '动效'} id「${id ?? ''}」不存在。先用 list_packaging 查真实 id`
        }
      }
      return { ok: true, input: { kind, id, params: assetParamsPatch(raw, defaults, notes), ...common } as CoverLayerInput }
    }
    default:
      return { ok: false, message: 'kind 要写 text / image / shape / brush / sticker / motion' }
  }
}

/** 改已有图层：按它的种类挑能改的字段 */
function buildPatch(layer: CoverLayer, raw: Raw, notes: string[]): CoverLayerPatch {
  const common = commonFields(raw, notes)
  switch (layer.kind) {
    case 'text':
      return { ...common, ...textFields(raw, notes) }
    case 'shape':
      return { ...common, ...shapeFields(raw, notes) }
    case 'image':
      return { ...common, ...imageFields(raw, notes, layer.edgeWidth) }
    case 'brush':
      return { ...common, ...brushFields(raw, notes) }
    case 'sticker':
    case 'motion':
      return { ...common, params: assetParamsPatch(raw, layer.params, notes) }
  }
}

function revealCover(): void {
  // 让用户看得见 AI 在改哪儿；封面页签被关了会按固定归属挂回去
  openWindow('cover')
}

/** 内置封面预设：按 id 找，找不到再按名字（模型有时只记得卡片上的名字） */
function presetOf(value: string): CoverPresetDef | undefined {
  const want = value.trim()
  return COVER_PRESETS.find((def) => def.id === want) ?? COVER_PRESETS.find((def) => def.name === want)
}

/** 预设出哪种比例：给了就用；没给按当前封面画布的比例（9:16 / 3:4 / 4:3 / 16:9 里最接近的） */
function presetRatioOf(raw: Raw): CoverPresetRatio {
  const want = str(raw, 'ratio')
  const hit = COVER_PRESET_RATIOS.find((item) => item === want)
  if (hit) return hit
  const project = useEditor.getState().project
  const { W, H } = coverSize(useCover.getState().aspect, project.width, project.height)
  return nearestPresetRatio(W, H)
}

/** 给模型看的内置预设清单。filter = 标签 id 或面板上的标签名，空 = 全部 */
function presetList(filter: string): Raw[] {
  const tag = COVER_PRESET_TAGS.find((item) => item.id === filter || item.label === filter)?.id
  const label = new Map<CoverPresetTag, string>(COVER_PRESET_TAGS.map((item) => [item.id, item.label]))
  return COVER_PRESETS.filter((def) => !tag || def.tags.includes(tag)).map((def) => ({
    id: def.id,
    name: def.name,
    style: def.style,
    tags: def.tags.map((item) => label.get(item) ?? item),
    // 四种比例都能出；原稿比例下是原样，别的比例按版面规则换算（竖版出横屏左右铺底、横版出竖屏上下铺底）
    原稿比例: nativeRatio(def)
  }))
}

async function editCover(args: Raw): Promise<AgentToolResult> {
  const ops = Array.isArray(args.ops) ? args.ops.slice(0, 40) : []
  if (!ops.length) return reply({ ok: false, message: 'ops 为空：要一个操作数组，例如 [{"op":"background","source":"clip"},{"op":"add","layer":{"kind":"text","text":"标题"}}]' })
  const project = useEditor.getState().project
  const refs = new Map<string, string>()
  const results: Raw[] = []
  let failed = 0

  const resolveKey = (value: unknown): string | null => {
    if (typeof value === 'number') return useCover.getState().layers[Math.round(value)]?.key ?? null
    if (typeof value !== 'string' || !value) return null
    const byRef = refs.get(value)
    if (byRef) return byRef
    const layers = useCover.getState().layers
    return layers.find((layer) => layer.key === value)?.key ?? layers.find((layer) => layer.name === value)?.key ?? null
  }

  // 一次 edit_cover 算一步撤销：用户按一下 Ctrl+Z 就回到 AI 动手之前
  useCover.getState().beginBatch()
  try {
    await runOps()
  } finally {
    useCover.getState().endBatch()
  }

  revealCover()
  return reply({
    ok: failed === 0,
    message:
      failed === 0
        ? `封面已更新（${results.length} 步）。**接着调 render_cover 看一眼成品**：标题够不够大、有没有压住人脸、对比度够不够。`
        : `${results.length} 步里有 ${failed} 步没做成，看下面逐条原因改完再试（成功的步骤已经生效）。`,
    结果: results,
    封面: coverOverview()
  })

  async function runOps(): Promise<void> {
    for (const [index, rawOp] of ops.entries()) {
      const op: Raw = isObject(rawOp) ? rawOp : {}
      const kind = str(op, 'op') ?? ''
      const notes: string[] = []
      const done = (ok: boolean, message: string, extra: Raw = {}): void => {
        if (!ok) failed += 1
        results.push({ 序号: index, op: kind, ok, message, ...extra, ...(notes.length ? { 说明: notes } : {}) })
      }
      // 画布尺寸可能被前面的 aspect 操作改过，每一步现算
      const { W, H } = coverSize(useCover.getState().aspect, project.width, project.height)
      try {
        switch (kind) {
          case 'aspect': {
            const aspect = str(op, 'aspect') ?? ''
            if (!COVER_ASPECTS.some((item) => item.id === aspect)) {
              done(false, `aspect 可选：${COVER_ASPECTS.map((item) => item.id).join(' / ')}`)
              break
            }
            useCover.getState().setAspect(aspect)
            const size = coverSize(aspect, project.width, project.height)
            done(true, `画布比例改为 ${aspect}（${size.W}×${size.H}）`)
            break
          }
          case 'background': {
            const source = str(op, 'source') ?? (op.color && !op.assetId && !op.path && !op.prompt ? 'color' : '')
            const fit = str(op, 'fit')
            const fitPatch: { fit?: 'cover' | 'contain' } = fit === 'contain' || fit === 'cover' ? { fit } : {}
            const color = colorOf(op, 'color', notes)
            if (source === 'color') {
              if (!color) {
                done(false, 'source=color 要给 color（#rrggbb）')
                break
              }
              useCover.getState().setBackground({ color, src: '' })
              done(true, `底图清掉，纯色底 ${color}`)
              break
            }
            if (source === 'none') {
              useCover.getState().setBackground({ src: '', ...(color ? { color } : {}) })
              done(true, '已清除底图')
              break
            }
            const resolved = await resolveImageSource(op, W, H)
            if (!resolved.ok) {
              done(false, resolved.message)
              break
            }
            useCover.getState().setBackground({ src: resolved.src, ...(color ? { color } : {}), ...fitPatch })
            done(true, `底图换为${resolved.label}（${resolved.width}×${resolved.height}）`)
            break
          }
          case 'add': {
            const layerRaw = isObject(op.layer) ? { ...op, ...op.layer } : op
            const built = await buildLayer(layerRaw, W, H, notes)
            if (!built.ok) {
              done(false, built.message)
              break
            }
            const at = num(op.index)
            const key = useCover.getState().addLayer(built.input, at === undefined ? {} : { index: at })
            const ref = str(op, 'ref') ?? str(layerRaw, 'ref')
            if (ref) refs.set(ref, key)
            const layer = useCover.getState().layers.find((item) => item.key === key)
            done(true, `已加${COVER_KIND_LABEL[built.input.kind]}图层「${layer?.name ?? key}」`, { key, ...(ref ? { ref } : {}) })
            break
          }
          case 'update': {
            const patchRaw = isObject(op.patch) ? op.patch : op
            // 模板填空清单里底图那一格的 key 是 background：照 background 换底图
            if (op.key === 'background' || op.key === '底图') {
              if (!(patchRaw.source || patchRaw.assetId || patchRaw.path || patchRaw.prompt)) {
                done(false, '换底图要在 patch 里给图片来源（source / assetId / path / prompt）')
                break
              }
              const resolved = await resolveImageSource(patchRaw, W, H)
              if (!resolved.ok) {
                done(false, resolved.message)
                break
              }
              useCover.getState().setBackground({ src: resolved.src })
              done(true, `底图换为${resolved.label}（${resolved.width}×${resolved.height}）`, { key: 'background' })
              break
            }
            const key = resolveKey(op.key ?? op.ref ?? op.index)
            const layer = key ? useCover.getState().layers.find((item) => item.key === key) : undefined
            if (!key || !layer) {
              done(false, `找不到要改的图层（${JSON.stringify(op.key ?? op.ref ?? op.index)}）；用 get_cover 看现有图层的 key`)
              break
            }
            if (layer.kind === 'image' && (patchRaw.source || patchRaw.assetId || patchRaw.path || patchRaw.prompt)) {
              // 换图：框不动，取景回到居中（和模板填空的换图一样；原来是完整显示的保持完整显示），patch 里给了取景再按给的改
              const resolved = await resolveImageSource(patchRaw, W, H)
              if (!resolved.ok) {
                done(false, resolved.message)
                break
              }
              useCover.getState().updateLayer(key, { src: resolved.src, fit: layer.fit === 'contain' ? 'contain' : 'cover', focusX: 0.5, focusY: 0.5, zoom: 1 })
            }
            const patch = buildPatch(layer, patchRaw, notes)
            if (Object.keys(patch).length) useCover.getState().updateLayer(key, patch)
            done(true, `已改图层「${layer.name ?? key}」`, { key, 改了: Object.keys(patch) })
            break
          }
          case 'remove': {
            const key = resolveKey(op.key ?? op.ref ?? op.index)
            if (!key) {
              done(false, '找不到要删的图层')
              break
            }
            useCover.getState().remove(key)
            done(true, '已删除', { key })
            break
          }
          case 'reorder': {
            const key = resolveKey(op.key ?? op.ref)
            const to = op.to
            const target =
              to === 'up' || to === 'down' || to === 'top' || to === 'bottom' ? to : num(to)
            if (!key || target === undefined) {
              done(false, 'reorder 要给 key 和 to（up / down / top / bottom / 目标下标）')
              break
            }
            useCover.getState().reorder(key, target)
            done(true, '已调整叠放次序', { key })
            break
          }
          case 'clear': {
            const origin = useCover.getState().origin
            if (origin && op.replace !== true) {
              done(false, `当前封面是套「${origin.name}」来的：按模板做只填空（update 换图 / 改字），不要清空版面。用户明确要从零重排时再加 replace:true`)
              break
            }
            useCover.getState().clear()
            done(true, '已清空全部图层（底图保留）')
            break
          }
          case 'preset': {
            const def = presetOf(str(op, 'id') ?? str(op, 'name') ?? '')
            if (!def) {
              done(false, `没有这个内置封面预设（${JSON.stringify(op.id ?? op.name ?? '')}）：get_cover 带 presets:"all" 或一个标签列出可用的 id`)
              break
            }
            const origin = useCover.getState().origin
            if (origin && origin.id !== def.id && op.replace !== true) {
              done(
                false,
                `当前封面已经套用了「${origin.name}」：用户让做封面时按这个模板填空（get_cover 的「模板」），不要换成别的预设。` +
                '用户明确说要换一款时再加 replace:true'
              )
              break
            }
            // 整张换掉（还在这次 edit_cover 的同一步撤销里）
            const message = await applyCoverPreset(def, presetRatioOf(op))
            const slots = coverSlots(useCover.getState().spec())
            done(true, `${message}。接着按返回里「封面.模板」的清单逐格填空：update（key 用清单里的 key）换成这条视频的画面、抠图格 cutout、改成这条视频的字`, {
              换图格: slots.images.map((slot) => `${slot.label}（key ${slot.key}）`),
              文字格: slots.texts.map((slot) => `${slot.label}（key ${slot.key}）：${slot.layer.text.replace(/\n/g, ' / ')}`)
            })
            break
          }
          case 'cutout': {
            const key = resolveKey(op.key ?? op.ref ?? op.index)
            const layer = key ? useCover.getState().layers.find((item) => item.key === key) : undefined
            if (!key || !layer || layer.kind !== 'image') {
              done(false, 'cutout 要指向一个图片图层（key / ref / 图层名）；底图不能直接抠，先 add 一个 image 图层放同一张画面')
              break
            }
            // 没写 mode 按格子名定（「产品 / 美食 / 物件…」抠主体，其余抠人像），和模板填空的「抠图」按钮一样
            const wanted = str(op, 'mode')
            const mode = wanted === 'object' || wanted === 'person' ? wanted : coverSlotCutoutMode(layer.name ?? '')
            const before = layer.src
            const message = await cutoutCoverLayer(key, mode)
            const now = useCover.getState().layers.find((item) => item.key === key)
            const ok = Boolean(now && now.kind === 'image' && now.src !== before)
            done(
              ok,
              ok
                ? `${message}（模板的抠图格本来就带着白边 / 描边设置；自己加的图要像贴纸那样包一圈白边：update 这一层 edge:"#ffffff"）`
                : `${message}（AI 一键抠图没成：可以请用户在这一格上点「抠像…」手动圈出来，套索 / 魔棒 / 画笔都不用模型）`,
              { key, mode }
            )
            break
          }
          default:
            done(false, 'op 可选：aspect / background / add / update / remove / reorder / clear / preset / cutout')
        }
      } catch (error) {
        done(false, error instanceof Error ? error.message : String(error))
      }
    }
  }
}

export async function runCoverTool(name: string, args: Raw): Promise<AgentToolResult | null> {
  if (!COVER_TOOL_NAMES.has(name)) return null

  if (name === 'get_cover') {
    // presets：all / true = 全部内置预设，写标签只列那一类；不给就不列（五十多条，平时不占上下文）
    const presets = args.presets === true ? 'all' : (str(args, 'presets', 40) ?? '').trim()
    return reply({
      ok: true,
      ...coverOverview(),
      ...(presets
        ? {
          内置预设: presetList(presets === 'all' ? '' : presets),
          预设标签: COVER_PRESET_TAGS.map((item) => `${item.id}（${item.label}）`),
          预设用法:
            'edit_cover 的 {op:"preset", id} 整张套用，返回里「封面.模板」是逐格填空清单；再用 update（key 用清单里的）换图、改字、cutout 抠图格。' +
            '已经套用了模板（get_cover 有「模板」）时不要换成别的预设，除非用户明确要换（加 replace:true）'
        }
        : {}),
      单位:
        'x/y = 图层中心的画布比例 0..1（左上 0,0）；w/h 相对画布宽 / 高；size、strokeWidth、radius、shadow、width 以短边 1080 为基准的像素。' +
        '图层按数组顺序从下往上叠（index 大的在上面）。',
      字体: fontOptions(),
      混合模式: COVER_BLENDS.map((item) => item.id),
      画布比例: COVER_ASPECTS.map((item) => item.id)
    })
  }

  if (name === 'place_cover_layers') {
    const { placeCoverLayers } = await import('./coverTimeline')
    try { return reply(await placeCoverLayers(args)) }
    catch(error) { return reply({ok:false,message:error instanceof Error ? error.message : String(error)}) }
  }

  if (name === 'edit_cover') return editCover(args)

  if (name === 'render_cover') {
    const state = useCover.getState()
    const project = useEditor.getState().project
    const { W, H } = coverSize(state.aspect, project.width, project.height)
    const rendered = await renderCoverSpec(state.spec(), W, H, { maxSide: 1024, mime: 'image/jpeg', quality: 0.85 })
    if (!rendered) return reply({ ok: false, message: '封面渲染失败（画布不可用）' })
    return {
      visionPrompt: '这是封面成品。核对：标题一眼读不读得清、有没有压住人脸、配色是否统一、留白是否舒服；有问题用 edit_cover 改完再 render_cover 看。',
      content: JSON.stringify({
        ok: true,
        message:
          `这是当前封面（${W}×${H}，发给你的是缩小到 ${rendered.width}×${rendered.height} 的预览）。请逐项核对：` +
          '1) 标题在手机小图下还读得清吗（字够大、描边 / 底板让它和底图分得开）；2) 有没有压住人脸或关键物体；' +
          '3) 视觉重心和留白；4) 颜色是否统一。有问题用 edit_cover 改完再看。',
        图层数: state.layers.length
      }),
      images: [{ mime: rendered.mime, data: rendered.data }]
    }
  }

  // export_cover
  const gate = coverPlaceholderGate(args.keepPlaceholders === true, '导出封面')
  if (gate) return reply(gate)
  const result = await exportCoverImage(args.asAsset === true ? 'asset' : 'cache', str(args, 'name', 40))
  if (result.ok) revealCover()
  return reply({
    ok: result.ok,
    message: result.message,
    ...(result.assetId ? { assetId: result.assetId } : {}),
    ...(result.width ? { 尺寸: `${result.width}×${result.height}` } : {})
  })
}
