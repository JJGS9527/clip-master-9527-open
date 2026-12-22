/**
 * 封面模板：封面窗口的当前封面存成模板（**图片总是打包**，模板是跨工程、跨电脑用的），
 * 套用之后换图、改字（「模板填空」面板、画布双击 / 拖放 / 右键换图都走这里的 replaceCoverImage）。
 *
 * 旧版封面预设存在 localStorage（kb.presets.v1），图片只记了绝对路径：
 * 第一次打开封面模板页时自动迁移成文件模板（还在的图片复制进模板），迁移成功的从旧列表里拿掉。
 */
import {
  COVER_TEMPLATE_FORMAT,
  TEMPLATE_REF_PREFIX,
  TEMPLATE_VERSION,
  type CoverTemplateDoc,
  type TemplateSummary
} from '../../../shared/templates'
import { revealCoverTab } from '../layout/flexLayout'
import { useEditor } from '../store'
import { useCover } from '../store/coverStore'
import { usePresets, type CoverPreset } from '../store/presetStore'
import { useTemplates } from '../store/templateStore'
import { COVER_ASPECTS, coverSize, renderCoverSpec, type CoverImageLayer, type CoverSpec, type CoverTextLayer } from './coverDraw'
import { coverSourceFromPath, grabCoverFrame, type CoverFrameResult, type CoverFrameSource } from './coverFrames'
import { uiAction, uiWarn } from './uiLog'
import type { CoverCutoutMode } from '../../../shared/coverCutout'

const FILE_PATH = /^(?:[a-zA-Z]:[\\/]|\\\\[^\\]|\/[^/])/

/** 封面用到的本机图片（底图 + 图片图层；data: URL 本来就在配方里，不用打包） */
export function coverImagePaths(spec: CoverSpec): string[] {
  const out = new Set<string>()
  if (spec.bgSrc && FILE_PATH.test(spec.bgSrc)) out.add(spec.bgSrc)
  for (const layer of spec.layers) if (layer.kind === 'image' && FILE_PATH.test(layer.src)) out.add(layer.src)
  return [...out]
}

/** 贴纸 / 动效图层引用的自定义文档 id（自制贴纸、自制动效要跟着模板走） */
function coverDocIds(spec: CoverSpec): string[] {
  const out = new Set<string>()
  for (const layer of spec.layers) {
    if (layer.kind !== 'sticker' && layer.kind !== 'motion') continue
    out.add(layer.id.startsWith('fx-split-u-') ? layer.id.slice('fx-split-u-'.length) : layer.id)
  }
  return [...out]
}

function coverInfo(spec: CoverSpec): string {
  const images = spec.layers.filter((layer) => layer.kind === 'image' && !layer.deco).length + (spec.bgSrc || spec.bgDataUrl ? 1 : 0)
  const texts = spec.layers.filter((layer) => layer.kind === 'text').length
  const aspect = COVER_ASPECTS.find((item) => item.id === spec.aspect)?.label ?? spec.aspect
  return [aspect, images ? `${images} 张图` : '', texts ? `${texts} 段字` : '', `${spec.layers.length} 个图层`].filter(Boolean).join(' · ')
}

/** 存成封面模板（图片复制进模板） */
export async function saveCoverTemplate(
  name: string,
  spec: CoverSpec,
  options: { createdAt?: string } = {}
): Promise<{ ok: boolean; message: string; summary?: TemplateSummary }> {
  const project = useEditor.getState().project
  const { W, H } = coverSize(spec.aspect, project.width, project.height)
  const thumb = await renderCoverSpec(spec, W, H, { maxSide: 480, mime: 'image/jpeg', quality: 0.82 }).catch(() => null)
  const doc: CoverTemplateDoc = {
    format: COVER_TEMPLATE_FORMAT,
    version: TEMPLATE_VERSION,
    name: name.trim() || '封面模板',
    createdAt: options.createdAt || new Date().toISOString(),
    spec: spec as unknown as Record<string, unknown>
  }
  const files = coverImagePaths(spec)
  uiAction('cover', '保存封面模板', { name: doc.name, 图片: files.length, 图层: spec.layers.length })
  const result = await window.desktop.templatesSave({
    kind: 'cover',
    name: doc.name,
    doc,
    files,
    pack: true,
    docIds: coverDocIds(spec),
    thumbBase64: thumb?.data,
    info: coverInfo(spec)
  })
  if (result.ok) void useTemplates.getState().refresh('cover')
  return result.ok ? { ok: true, message: result.message, summary: result.summary } : { ok: false, message: result.message }
}

function rewriteStrings<T>(value: T, map: (text: string) => string | undefined): T {
  if (typeof value === 'string') return (map(value) ?? value) as T
  if (Array.isArray(value)) return value.map((item) => rewriteStrings(item, map)) as T
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = rewriteStrings(item, map)
    return out as T
  }
  return value
}

/** 读模板 → 图片复制进当前工程缓存「封面」→ 换好路径的配方 */
export async function loadCoverTemplateSpec(id: string): Promise<{ ok: true; spec: CoverSpec; name: string; missing: number } | { ok: false; message: string }> {
  const loaded = await window.desktop.templatesLoad('cover', id)
  if (!loaded.ok) return { ok: false, message: loaded.message }
  const doc = loaded.doc as CoverTemplateDoc
  if (doc.format !== COVER_TEMPLATE_FORMAT || !doc.spec || !Array.isArray((doc.spec as { layers?: unknown }).layers)) {
    return { ok: false, message: '封面模板内容不完整' }
  }
  const placed = await window.desktop.templatesMaterialize({ kind: 'cover', id })
  if (!placed.ok) return { ok: false, message: placed.message }
  const originals = new Map((doc.pack?.files ?? []).map((file) => [`${TEMPLATE_REF_PREFIX}${file.ref}`, file.original]))
  const spec = rewriteStrings(doc.spec as unknown as CoverSpec, (text) =>
    text.startsWith(TEMPLATE_REF_PREFIX) ? placed.paths[text] ?? originals.get(text) : undefined
  )
  return { ok: true, spec, name: doc.name, missing: placed.missing.length }
}

/** 套用封面模板：换掉当前封面（可撤销），切到封面页签，打开「模板填空」 */
export async function applyCoverTemplate(summary: Pick<TemplateSummary, 'id' | 'name'>): Promise<{ ok: boolean; message: string }> {
  const loaded = await loadCoverTemplateSpec(summary.id)
  if (!loaded.ok) return loaded
  // 记下从哪个模板套来的（模板本身是从内置预设改出来的也一样按这个模板填空）
  useCover.getState().loadSpec({ ...loaded.spec, origin: { kind: 'template', id: summary.id, name: loaded.name, style: loaded.spec.origin?.style } })
  useCover.getState().setTemplateFill({ name: loaded.name })
  revealCoverTab()
  uiAction('cover', '套用封面模板', { id: summary.id, name: loaded.name, 缺图: loaded.missing })
  return {
    ok: true,
    message: `已套用封面模板「${loaded.name}」：右侧「模板填空」里换图、改字${loaded.missing ? `（${loaded.missing} 张图模板里缺文件，显示为灰块，换一张即可）` : ''}`
  }
}

// ---------------------------------------------------------------------------
// 换图 / 填字
// ---------------------------------------------------------------------------

export type CoverImageSlot = { key: 'background' | string; label: string; src: string; layer?: CoverImageLayer }
export type CoverTextSlot = { key: string; label: string; layer: CoverTextLayer }

/** 封面里能换的图（底图在第一个）和能改的字，按图层从上到下。装饰图（deco：纹理、插画）不算 */
export function coverSlots(spec: CoverSpec): { images: CoverImageSlot[]; texts: CoverTextSlot[] } {
  const images: CoverImageSlot[] = []
  if (spec.bgSrc || spec.bgDataUrl) images.push({ key: 'background', label: '底图', src: spec.bgSrc || spec.bgDataUrl || '' })
  const top = [...spec.layers].reverse()
  for (const layer of top) if (layer.kind === 'image' && !layer.deco) images.push({ key: layer.key, label: layer.name || '图片', src: layer.src, layer })
  const texts: CoverTextSlot[] = top
    .filter((layer): layer is CoverTextLayer => layer.kind === 'text')
    .map((layer) => ({ key: layer.key, label: layer.name || '文字', layer }))
  return { images, texts }
}

/**
 * 把一张图换进某个图片图层（或底图）：**框不变**（位置、大小、旋转、圆角、描边、投影都留着），
 * 新图按「铺满裁切」填进框里，取景回到居中；原来是「完整显示」（抠好的透明人像常用）的保持完整显示。
 */
export function replaceCoverImage(target: string, result: CoverFrameResult): string {
  if (!result.ok) return result.message
  const cover = useCover.getState()
  if (target === 'background') {
    cover.setBackground({ src: result.src })
    return `底图已换成${result.label}`
  }
  const layer = cover.layers.find((item) => item.key === target)
  if (!layer || layer.kind !== 'image') return '这个图层已经不在了'
  cover.updateLayer(target, { src: result.src, fit: layer.fit === 'contain' ? 'contain' : 'cover', focusX: 0.5, focusY: 0.5, zoom: 1 })
  cover.select(target)
  return `「${layer.name || '图片'}」已换成${result.label}：框没动，在属性里可以调取景`
}

/** 选文件换图 */
export async function replaceCoverImageFromFile(target: string): Promise<string> {
  const path = await window.desktop.pickPath({
    type: 'file',
    title: target === 'background' ? '选一张图换掉底图' : '选一张图换掉这个图片',
    filters: [{ name: '图片和视频', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'mp4', 'mov', 'mkv', 'webm'] }]
  })
  if (!path) return ''
  uiAction('cover', '封面换图（文件）', { target })
  return replaceCoverImage(target, await coverSourceFromPath(path))
}

/** 用素材库里的素材换图（图片直接用原文件，视频取一帧） */
export async function replaceCoverImageFromAsset(target: string, assetId: string): Promise<string> {
  const asset = useEditor.getState().project.assets.find((item) => item.id === assetId)
  if (!asset || (asset.kind !== 'image' && asset.kind !== 'video')) return '只能用图片或视频素材换图'
  uiAction('cover', '封面换图（素材库）', { target, asset: asset.name })
  return replaceCoverImage(target, await coverSourceFromPath(asset.path))
}

/** 用当前画面（合成帧 / 片段帧 / 预览画面）换图 */
export async function replaceCoverImageFromFrame(target: string, source: CoverFrameSource): Promise<string> {
  uiAction('cover', '封面换图（当前画面）', { target, source })
  return replaceCoverImage(target, await grabCoverFrame(source))
}

/**
 * 这一格是不是「抠图格」：预设里换完图要抠成透明的格子，名字里写着「抠图」
 * （「人像（换图后点「抠图」）」「产品 1（换图后点「抠图」）」…，见 coverPresets/batch5.ts）
 */
export function coverSlotWantsCutout(label: string): boolean {
  return label.includes('抠图')
}

/** 这一格抠什么：名字里写着产品 / 物件 / 美食这类的抠主体，其余抠人像（模板填空的「抠图」按钮、AI 的 cutout 都按它） */
export function coverSlotCutoutMode(label: string): CoverCutoutMode {
  return /产品|物件|物品|主体|美食|食物|宠物|商品/.test(label) ? 'object' : 'person'
}

/**
 * 换图格该放什么（按格子名认）：AI 填空时每格的「填法」、存封面版本 / 导出前查示意图都按它。
 * icon = 工具 / 平台 / 品牌图标，screen = 软件界面、网页、手机屏幕截图 —— 这两类在口播视频里多半没有对应的画面，
 * 示意图本身是通用图形，留着也能交差；其余的格子不换就是没做完
 */
export type CoverSlotKind = 'background' | 'person' | 'object' | 'icon' | 'screen' | 'photo'

export function coverSlotKind(slot: Pick<CoverImageSlot, 'key' | 'label'>): CoverSlotKind {
  if (slot.key === 'background') return 'background'
  if (/图标|logo/i.test(slot.label)) return 'icon'
  if (/截图|界面|屏幕/.test(slot.label)) return 'screen'
  if (coverSlotWantsCutout(slot.label)) return coverSlotCutoutMode(slot.label) === 'object' ? 'object' : 'person'
  if (/产品|物件|物品|美食|食物|宠物|商品/.test(slot.label)) return 'object'
  return 'photo'
}

/** 这一类格子的示意图留着也行（图标格、界面截图格） */
export function coverSlotOptional(kind: CoverSlotKind): boolean {
  return kind === 'icon' || kind === 'screen'
}

/** 这一格还是预设 / 模板带的示意图（没换过） */
export function coverSlotIsPlaceholder(slot: Pick<CoverImageSlot, 'src'>): boolean {
  return !slot.src || slot.src.startsWith('data:')
}

/** 还是示意图的格子：required = 必须换掉的，optional = 图标 / 截图格（留着也行） */
export function coverPlaceholders(spec: CoverSpec): { required: CoverImageSlot[]; optional: CoverImageSlot[] } {
  const required: CoverImageSlot[] = []
  const optional: CoverImageSlot[] = []
  for (const slot of coverSlots(spec).images) {
    if (!coverSlotIsPlaceholder(slot)) continue
    if (coverSlotOptional(coverSlotKind(slot))) optional.push(slot)
    else required.push(slot)
  }
  return { required, optional }
}

/** 这张图是不是抠好的透明图（一键抠图 / 抠像窗口出的 cutout-<16 位>.png） */
export function coverSrcIsCutout(src: string): boolean {
  return /[\\/]cutout-[0-9a-f]{16}\.png$/i.test(src)
}

/** 这个图片图层能不能抠图（本机图片才行：预设里的示意图、网络图不行） */
export function coverLayerCutoutable(layer: Pick<CoverImageLayer, 'src'>): boolean {
  return FILE_PATH.test(layer.src)
}

/**
 * 一键抠图：把这个图片图层换成抠好的透明 PNG（和原图一样大，框和取景都不动），透明的地方露出下面的图层。
 * person = 抠人像，object = 抠主体（物件、食物、宠物）。模型在设置 → AI 抠像里下载（和视频 AI 抠像同一批）
 */
export async function cutoutCoverLayer(key: string, mode: CoverCutoutMode = 'person'): Promise<string> {
  const layer = useCover.getState().layers.find((item) => item.key === key)
  if (!layer || layer.kind !== 'image') return '这个图层已经不在了'
  if (!coverLayerCutoutable(layer)) return '这张是预设里的示意图，先换成自己的照片再抠'
  uiAction('cover', '封面一键抠图', { key, mode, 名称: layer.name })
  const result = await window.desktop.cutoutCoverImage({ path: layer.src, mode })
  // 没装模型：也可以不下载，点「抠像…」手动圈
  if (!result.ok) return result.reason === 'nomodel' ? `${result.message}；不下载模型也可以点「抠像…」用套索 / 魔棒 / 画笔手动抠` : result.message
  const now = useCover.getState().layers.find((item) => item.key === key)
  if (!now || now.kind !== 'image' || now.src !== layer.src) return '抠图期间这张图被换掉了，没有动它'
  useCover.getState().updateLayer(key, { src: result.path })
  useCover.getState().select(key)
  return `已抠出${mode === 'person' ? '人像' : '主体'}（${result.modelName}${result.cached ? '，用的上次的结果' : ''}）：要像贴纸那样包一圈边，在属性里勾「贴纸白边」`
}

// ---------------------------------------------------------------------------
// 旧版封面预设 → 文件模板
// ---------------------------------------------------------------------------

let migrating: Promise<number> | null = null

/** 把 localStorage 里的旧封面预设迁移成文件模板。返回迁移成功的个数（每次会话只跑一次） */
export function migrateLegacyCoverPresets(): Promise<number> {
  migrating ??= (async () => {
    const legacy = [...usePresets.getState().covers]
    if (!legacy.length) return 0
    let moved = 0
    for (const preset of legacy) {
      try {
        const result = await saveLegacyCover(preset)
        if (result) {
          usePresets.getState().removeCover(preset.id)
          moved += 1
        }
      } catch (error) {
        uiWarn('cover', '旧版封面预设迁移失败，留在旧列表里', { name: preset.name, detail: error instanceof Error ? error.message : String(error) })
      }
    }
    if (moved) {
      uiAction('cover', '旧版封面预设已迁移成模板', { 数量: moved, 剩下: usePresets.getState().covers.length })
      await useTemplates.getState().refresh('cover')
    }
    return moved
  })()
  return migrating
}

async function saveLegacyCover(preset: CoverPreset): Promise<boolean> {
  // 图片还在的复制进模板；不在了的照记原路径（底图另有一份缩小版 bgDataUrl 兜着）
  const result = await saveCoverTemplate(preset.name, preset.spec, { createdAt: preset.createdAt })
  return result.ok
}
