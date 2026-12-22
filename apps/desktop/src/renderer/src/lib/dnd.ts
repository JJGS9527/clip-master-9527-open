import { uiDebug, uiFail, uiWarn } from './uiLog'

export const ASSET_DND = 'text/kb-asset'
export const ASSET_PREFIX = 'kb-asset:'
export const MOTION_DND = 'text/kb-motion'
export const MOTION_PREFIX = 'kb-motion:'
export const EFFECT_DND = 'text/kb-effect'
export const EFFECT_PREFIX = 'kb-effect:'
export const STICKER_DND = 'text/kb-sticker'
export const STICKER_PREFIX = 'kb-sticker:'
export const TRANSITION_DND = 'text/kb-transition'
export const TRANSITION_PREFIX = 'kb-transition:'
export const SFX_DND = 'text/kb-sfx'
export const SFX_PREFIX = 'kb-sfx:'
/** 3D合成页素材库「文字」页签的预设：只在 3D 页里拖（视口 / 节点区），不写 text/plain，免得被当成动效拖进时间线 */
export const S3D_TEXT_DND = 'text/kb-s3d-text'

export function writeS3dTextDrag(data: DataTransfer, presetId: string): void {
  data.setData(S3D_TEXT_DND, presetId)
  data.effectAllowed = 'copy'
}

export function writeMotionDrag(data: DataTransfer, motionId: string): void {
  data.setData(MOTION_DND, motionId)
  data.setData('text/plain', `${MOTION_PREFIX}${motionId}`)
  data.effectAllowed = 'copy'
}

export function writeEffectDrag(data: DataTransfer, effectId: string): void {
  data.setData(EFFECT_DND, effectId)
  data.setData('text/plain', `${EFFECT_PREFIX}${effectId}`)
  data.effectAllowed = 'copy'
}

export function writeStickerDrag(data: DataTransfer, stickerId: string): void {
  data.setData(STICKER_DND, stickerId)
  data.setData('text/plain', `${STICKER_PREFIX}${stickerId}`)
  data.effectAllowed = 'copy'
}

export function writeTransitionDrag(data: DataTransfer, transitionId: string): void {
  data.setData(TRANSITION_DND, transitionId)
  data.setData('text/plain', `${TRANSITION_PREFIX}${transitionId}`)
  data.effectAllowed = 'copy'
}

export function writeAssetDrag(data: DataTransfer, assetId: string): void {
  data.setData(ASSET_DND, assetId)
  data.setData('text/plain', `${ASSET_PREFIX}${assetId}`)
  data.effectAllowed = 'copy'
}

/**
 * 素材的一段（素材预览里的「标记片段」）：素材 id + 入点 + 长度（帧）。
 * 同时写一份普通的素材拖动，只认单个素材的地方（AI 对话附件）照常能用，只是拿到整条素材。
 * 时间线先读这一种，读到就按这段放（见 Timeline 的 dropOnTrack）。
 */
export const ASSET_RANGE_DND = 'text/kb-asset-range'
export type AssetRangeDrag = { assetId: string; inFrame: number; durationFrames: number }

export function writeAssetRangeDrag(data: DataTransfer, range: AssetRangeDrag): void {
  writeAssetDrag(data, range.assetId)
  data.setData(ASSET_RANGE_DND, JSON.stringify(range))
}

export function readAssetRangeDrag(data: DataTransfer): AssetRangeDrag | null {
  const raw = data.getData(ASSET_RANGE_DND)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<AssetRangeDrag>
    if (typeof parsed.assetId !== 'string' || !parsed.assetId) return null
    const inFrame = Math.max(0, Math.round(Number(parsed.inFrame) || 0))
    const durationFrames = Math.max(1, Math.round(Number(parsed.durationFrames) || 0))
    return { assetId: parsed.assetId, inFrame, durationFrames }
  } catch (error) {
    uiWarn('dnd', '素材片段拖动的数据读不出来', { 错误: String(error), 原文: raw.slice(0, 120) })
    return null
  }
}

/**
 * 素材页的拖动：一次可以拖多个。用在两处 ——
 * - 素材页内部（把素材 / 文件夹拖进别的文件夹）：assets + folders 一起移动；
 * - 拖到时间线：assets 不止一个时，时间线按这里的顺序（素材页卡片顺序）首尾相接放一批，见 Timeline 的 placeAssetBatch。
 *
 * 素材卡片同时也写 writeAssetDrag（按住的那一张）：只认单个素材的地方（AI 对话附件、封面）照常用它，
 * 只拖了一个时时间线也走它。文件夹只写这一种，不写 text/plain —— 否则会被 isMotionDrag 当成动效拖进时间线。
 */
export const LIBRARY_DND = 'text/kb-library'
export type LibraryDragPayload = { assets: string[]; folders: string[] }

export function writeLibraryDrag(data: DataTransfer, payload: LibraryDragPayload, allowCopy: boolean): void {
  data.setData(LIBRARY_DND, JSON.stringify(payload))
  // 素材卡片还要能拖到时间线（copy）；纯文件夹只能移动
  data.effectAllowed = allowCopy ? 'copyMove' : 'move'
}

/** dragover 里读不到数据（浏览器保护），只能看类型 */
export function isLibraryDrag(data: DataTransfer): boolean {
  return Array.from(data.types).includes(LIBRARY_DND)
}

export function readLibraryDrag(data: DataTransfer): LibraryDragPayload | null {
  const raw = data.getData(LIBRARY_DND)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<LibraryDragPayload>
    const assets = Array.isArray(parsed.assets) ? parsed.assets.filter((id): id is string => typeof id === 'string') : []
    const folders = Array.isArray(parsed.folders) ? parsed.folders.filter((id): id is string => typeof id === 'string') : []
    return assets.length || folders.length ? { assets, folders } : null
  } catch (error) {
    uiWarn('dnd', '素材页拖动的数据读不出来', { 错误: String(error), 原文: raw.slice(0, 120) })
    return null
  }
}

/**
 * 外部资产窗口的卡片：写文件的绝对路径（JSON 数组）。和文件夹一样不写 text/plain —— 否则会被 isMotionDrag 当成动效。
 * 时间线放下时先把文件作为项目素材导入（同一路径导入过的直接复用），再放到落点，见 lib/externalAssets.ts。
 */
export const EXTERNAL_DND = 'text/kb-external'

export function writeExternalDrag(data: DataTransfer, paths: string[]): void {
  data.setData(EXTERNAL_DND, JSON.stringify(paths))
  data.effectAllowed = 'copy'
}

export function readExternalDrag(data: DataTransfer): string[] {
  const raw = data.getData(EXTERNAL_DND)
  if (!raw) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string' && item.length > 0) : []
  } catch (error) {
    uiWarn('dnd', '外部资产拖动的数据读不出来', { 错误: String(error), 原文: raw.slice(0, 120) })
    return []
  }
}

/** 拖进来的是不是系统文件（资源管理器拖进来的文件 / 文件夹） */
export function isFileDrag(data: DataTransfer): boolean {
  return Array.from(data.types).includes('Files')
}

/**
 * 音效拖拽。
 *
 * 拖的是**音效 id**，不是音频文件 —— 内置音效压根还不存在文件，
 * 要等落到轨道上才离线渲染并落盘（见 lib/sfxPlace.ts）。
 * 自定义音效虽然本来就是 wav，也走同一条通道，这样时间线那边只有一个分支。
 */
export function writeSfxDrag(data: DataTransfer, sfxId: string): void {
  data.setData(SFX_DND, sfxId)
  data.setData('text/plain', `${SFX_PREFIX}${sfxId}`)
  data.effectAllowed = 'copy'
}

export function readMotionId(data: DataTransfer): string | null {
  const typed = data.getData(MOTION_DND).trim()
  if (typed) return typed
  const plain = data.getData('text/plain').trim()
  if (plain.startsWith(MOTION_PREFIX)) return plain.slice(MOTION_PREFIX.length)
  return null
}

export function readEffectId(data: DataTransfer): string | null {
  const typed = data.getData(EFFECT_DND).trim()
  if (typed) return typed
  const plain = data.getData('text/plain').trim()
  if (plain.startsWith(EFFECT_PREFIX)) return plain.slice(EFFECT_PREFIX.length)
  return null
}

export function readStickerId(data: DataTransfer): string | null {
  const typed = data.getData(STICKER_DND).trim()
  if (typed) return typed
  const plain = data.getData('text/plain').trim()
  if (plain.startsWith(STICKER_PREFIX)) return plain.slice(STICKER_PREFIX.length)
  return null
}

export function readTransitionId(data: DataTransfer): string | null {
  const typed = data.getData(TRANSITION_DND).trim()
  if (typed) return typed
  const plain = data.getData('text/plain').trim()
  if (plain.startsWith(TRANSITION_PREFIX)) return plain.slice(TRANSITION_PREFIX.length)
  return null
}

export function readAssetId(data: DataTransfer): string | null {
  const typed = data.getData(ASSET_DND).trim()
  if (typed) return typed
  const plain = data.getData('text/plain').trim()
  if (plain.startsWith(ASSET_PREFIX)) return plain.slice(ASSET_PREFIX.length)
  return null
}

export function readSfxId(data: DataTransfer): string | null {
  const typed = data.getData(SFX_DND).trim()
  if (typed) return typed
  const plain = data.getData('text/plain').trim()
  if (plain.startsWith(SFX_PREFIX)) return plain.slice(SFX_PREFIX.length)
  return null
}

export function isMotionDrag(data: DataTransfer): boolean {
  return Array.from(data.types).some(
    (type) => type === MOTION_DND || type === 'text/plain' || type === 'text/plain;charset=utf-8'
  )
}

/**
 * 拖放里的目录数量。
 *
 * 用 `items[].webkitGetAsEntry().isDirectory` 只为了**判断**，不用它去遍历内容：
 * 那条路拿到的是沙箱里的 File 对象，取不到真实磁盘路径，几 GB 的视频得整个读进内存才能用。
 * 目录的真实路径由下面的 `pathFromFile` 拿到，展开交给主进程递归（见 media.expandMediaInputs）。
 */
function countDroppedDirs(data: DataTransfer): number {
  try {
    return Array.from(data.items ?? []).filter((item) => {
      if (item.kind !== 'file') return false
      const entry = item.webkitGetAsEntry?.()
      return Boolean(entry?.isDirectory)
    }).length
  } catch {
    // webkitGetAsEntry 在某些时序下会抛，判断失败就当没有目录
    return 0
  }
}

export function droppedFilePaths(data: DataTransfer): string[] {
  // 注意顺序：items 在读过 files 之后可能失效，所以先数目录
  const dirCount = countDroppedDirs(data)
  const files = Array.from(data.files ?? [])
  if (!files.length) {
    // 拖进来的东西不是文件（可能是浏览器里的图片/文本），拖放会静默无效
    uiDebug('dnd', '拖放里没有文件', { 类型: Array.from(data.types) })
    return []
  }
  const paths = files.map((file) => {
    try {
      return window.desktop.pathFromFile(file).trim()
    } catch (error) {
      uiFail('dnd', '取文件真实路径失败', error, { name: file.name, size: file.size, type: file.type })
      return ''
    }
  })
  const ok = paths.filter(Boolean)
  if (ok.length !== files.length) {
    // 取不到路径的文件会被静默丢掉，用户会觉得「有几个没拖进来」
    uiWarn('dnd', '部分拖放文件拿不到真实路径，已忽略', {
      文件数: files.length,
      可用: ok.length,
      含目录数: dirCount,
      忽略的文件: files.filter((_item, index) => !paths[index]).map((item) => item.name).slice(0, 8)
    })
  } else {
    uiDebug('dnd', '拖放文件路径已解析', { 数量: ok.length, 含目录数: dirCount })
  }
  return ok
}
