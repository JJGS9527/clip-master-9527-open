/**
 * 视频模板：把一条时间线存成模板、把模板套用成一条新时间线。
 *
 * 模板里存的是**完整的**时间线：轨道、片段（入出点、音量、关键帧、转场、包装参数…原样）、
 * 复合片段背后的子时间线（含嵌套）、用到的素材（整条素材信息，含转写、镜头切分、出处）。
 * 打包时素材文件复制进模板；MG 场景源码（时间线上的动效代码）和自定义效果文档总是一起带上。
 * 磁盘上的事都在主进程（main/templateLibrary.ts），格式见 shared/templates.ts。
 *
 * 套用 = **新建一条时间线**，不动当前时间线：
 * 1. 读模板 → 整份过一遍工程 schema（parseProjectWithReport）：导入的模板文件也是外来数据，形状不对的挡在门外；
 * 2. 所有 id 换新（素材、时间线、轨道、片段、复合素材路径、分离音频的指向、子时间线的宿主片段）；
 *    素材按原路径能在库里找到同一个文件的直接复用，不重复入库；
 * 3. 主进程把打包的文件复制进当前工程缓存「模板素材」，MG 场景 / 自定义文档复制进工程缓存，换掉 `tpl:` 引用；
 * 4. 帧率和当前工程不同就 conform；一步撤销插入（store.insertTemplateContent），开页签切过去。
 *
 * 没打包的模板 / 模板里缺的文件：素材保留原路径 —— 片段是真实的，只是离线，可以重新链接；
 * 绝不造占位的假片段。
 */
import {
  PROJECT_VERSION,
  clipEndFrame,
  compoundPath,
  compoundTimelineIdFromPath,
  conformProjectFps,
  createId,
  getTimeline,
  parseProjectWithReport,
  type Asset,
  type Clip,
  type Project,
  type Timeline
} from '@kb/project-schema'
import { looksLikeFilePath, projectFileRefs } from '../../../shared/projectMediaPaths'
import {
  TEMPLATE_REF_PREFIX,
  TEMPLATE_URL_REF_PREFIX,
  TEMPLATE_VERSION,
  VIDEO_TEMPLATE_FORMAT,
  type TemplateSummary,
  type VideoTemplateDoc
} from '../../../shared/templates'
import { addTimelineTab, bindUnboundTimelineTabs } from '../layout/flexLayout'
import { playheadOf, useEditor } from '../store'
import type { VideoTemplate } from '../store/presetStore'
import { completeAssets } from './completeAsset'
import { captureCompositeFrame } from './compositeFrame'
import { loadCustomAssets } from './customAssets'
import { refreshMissingAssets } from './projectFile'
import { ensureProxiesFor } from './proxyQueue'
import { homeTimeline } from './timelineNav'
import { formatTimecode } from './time'
import { uiAction, uiFail, uiWarn } from './uiLog'

/** 自定义分屏的效果 id 带 fx-split-u- 前缀，文档 id 不带 */
function docIdOf(id: string): string {
  return id.startsWith('fx-split-u-') ? id.slice('fx-split-u-'.length) : id
}

const DOC_PATH_PREFIXES = ['kb-motion:', 'kb-sticker:', 'kb-effect:']

/** 这条时间线 + 它（递归）用到的复合片段子时间线，主时间线在第一个 */
function collectTimelines(project: Project, rootId: string): Timeline[] {
  const assetById = new Map(project.assets.map((asset) => [asset.id, asset]))
  const out: Timeline[] = []
  const seen = new Set<string>()
  const queue = [rootId]
  while (queue.length) {
    const id = queue.shift() as string
    if (seen.has(id)) continue
    seen.add(id)
    const timeline = project.timelines.find((item) => item.id === id)
    if (!timeline) continue
    out.push(timeline)
    for (const clip of timeline.clips) {
      const asset = assetById.get(clip.assetId)
      const child = asset?.kind === 'compound' ? compoundTimelineIdFromPath(asset.path) : null
      if (child && !seen.has(child)) queue.push(child)
    }
  }
  return out
}

export type BuiltVideoTemplate = {
  doc: VideoTemplateDoc
  files: string[]
  scenes: string[]
  docIds: string[]
  info: string
  clipCount: number
  thumbBase64?: string
}

/** 当前（或指定）时间线 → 模板文档 + 要打包的文件清单 */
export async function buildVideoTemplate(name: string, timelineId?: string): Promise<BuiltVideoTemplate | { error: string }> {
  const state = useEditor.getState()
  const project = state.project
  const main = getTimeline(project, timelineId ?? project.activeTimelineId)
  if (!main.clips.length) return { error: '这条时间线没有片段，先剪点东西再存模板' }
  const timelines = collectTimelines(project, main.id)
  const used = new Set(timelines.flatMap((timeline) => timeline.clips.map((clip) => clip.assetId)))

  // MG 场景（时间线上的动效代码）：带上源码；场景参数里引用的素材（回忆录的照片、图文片的配图）也带上，换电脑后还能改、能重渲染
  const scenes = new Set<string>()
  for (const asset of project.assets) if (used.has(asset.id) && asset.mgScene?.id) scenes.add(asset.mgScene.id)
  for (const sceneId of scenes) {
    const read = await window.desktop.mgSceneRead(sceneId).catch(() => null)
    const refs = read && read.ok ? (read.meta.params as Record<string, unknown> | undefined)?.__assetIds : undefined
    if (refs && typeof refs === 'object') {
      for (const value of Object.values(refs as Record<string, unknown>)) if (typeof value === 'string') used.add(value)
    }
  }

  // 素材原样带上（转写、镜头切分、出处都在），只去掉本机的东西：代理（换台电脑重建）、文件夹归属
  const assets = project.assets
    .filter((asset) => used.has(asset.id))
    .map((asset) => {
      const { proxyPath: _proxy, folderId: _folder, ...rest } = asset
      return rest as Asset
    })
  const mini: Project = { ...project, assets, timelines }
  // 配乐适配的原曲只是「再适配一次」用的，不跟着打包（整首歌很大），原路径照记
  const fitSources = new Set(assets.map((asset) => asset.musicFit?.sourcePath).filter((path): path is string => Boolean(path)))
  const files = projectFileRefs(mini).filter((path) => looksLikeFilePath(path) && !fitSources.has(path))

  const docIds = new Set<string>()
  for (const asset of assets) {
    const prefix = DOC_PATH_PREFIXES.find((item) => asset.path.startsWith(item))
    if (prefix) docIds.add(docIdOf(asset.path.slice(prefix.length)))
  }
  for (const timeline of timelines) {
    for (const clip of timeline.clips) {
      for (const payload of [clip.motion, clip.effect, clip.sticker]) if (payload?.id) docIds.add(docIdOf(payload.id))
    }
  }

  const durationFrames = main.clips.reduce((max, clip) => Math.max(max, clipEndFrame(clip)), 0)
  const fps = Math.max(1, project.fps)
  const { isCompound: _compound, parentClipId: _parent, ...mainRest } = main
  const doc: VideoTemplateDoc = {
    format: VIDEO_TEMPLATE_FORMAT,
    version: TEMPLATE_VERSION,
    name: name.trim() || main.name,
    createdAt: new Date().toISOString(),
    fps,
    width: project.width,
    height: project.height,
    durationFrames,
    timeline: mainRest as unknown as Record<string, unknown>,
    subTimelines: timelines.slice(1) as unknown as Array<Record<string, unknown>>,
    assets: assets as unknown as Array<Record<string, unknown>>
  }
  const clipCount = timelines.reduce((sum, timeline) => sum + timeline.clips.length, 0)
  const info = `${main.clips.length} 个片段${timelines.length > 1 ? `（含 ${timelines.length - 1} 个复合片段）` : ''} · ${project.width}×${project.height} · ${fps}fps · ${formatTimecode(durationFrames, fps)}`

  // 缩略图：播放头在内容里就取播放头那一帧，否则取三分之一处
  let thumbBase64: string | undefined
  const playhead = playheadOf(state, main.id)
  const frame = playhead > 0 && playhead < durationFrames ? playhead : Math.floor(durationFrames / 3)
  try {
    const shot = await captureCompositeFrame({ timelineId: main.id, frame, maxSide: 480, mime: 'image/jpeg', quality: 0.8 })
    if (shot.ok) thumbBase64 = shot.data
    else uiWarn('template', '视频模板缩略图没取到', { message: shot.message })
  } catch (error) {
    uiWarn('template', '视频模板缩略图取帧异常', { detail: error instanceof Error ? error.message : String(error) })
  }
  return { doc, files, scenes: [...scenes], docIds: [...docIds], info, clipCount, thumbBase64 }
}

/** 存成模板（pack = 把素材文件复制进模板） */
export async function saveVideoTemplate(name: string, pack: boolean): Promise<{ ok: boolean; message: string; summary?: TemplateSummary }> {
  const built = await buildVideoTemplate(name)
  if ('error' in built) return { ok: false, message: built.error }
  uiAction('template', '保存视频模板', {
    name: built.doc.name,
    打包素材: pack,
    文件: built.files.length,
    场景: built.scenes.length,
    文档候选: built.docIds.length,
    片段: built.clipCount
  })
  const result = await window.desktop.templatesSave({
    kind: 'video',
    name: built.doc.name,
    doc: built.doc,
    files: built.files,
    pack,
    scenes: built.scenes,
    docIds: built.docIds,
    thumbBase64: built.thumbBase64,
    info: built.info
  })
  return result.ok ? { ok: true, message: result.message, summary: result.summary } : { ok: false, message: result.message }
}

/** 深度改写字符串值 */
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

function nextTimelineName(project: Project, base: string): string {
  const taken = new Set(project.timelines.map((timeline) => timeline.name))
  if (!taken.has(base)) return base
  for (let n = 2; ; n += 1) if (!taken.has(`${base} (${n})`)) return `${base} (${n})`
}

export type ApplyVideoTemplateResult = { ok: boolean; message: string; timelineId?: string }

/** 套用：新建一条时间线（连同子时间线、素材、MG 场景、自定义效果） */
export async function applyVideoTemplate(summary: Pick<TemplateSummary, 'id' | 'name'>): Promise<ApplyVideoTemplateResult> {
  const loaded = await window.desktop.templatesLoad('video', summary.id)
  if (!loaded.ok) return { ok: false, message: loaded.message }
  const doc = loaded.doc as VideoTemplateDoc
  if (doc.format !== VIDEO_TEMPLATE_FORMAT || !doc.timeline || !Array.isArray(doc.assets)) {
    return { ok: false, message: '模板内容不完整，套用不了' }
  }
  const project = useEditor.getState().project
  const fromFps = Number(doc.fps) > 0 ? Number(doc.fps) : project.fps

  // 1. 整份过一遍工程 schema：外来的模板文件形状不对就挡掉，老字段照常迁移，复合片段归属照常修
  let parsed: Project
  try {
    const subs = Array.isArray(doc.subTimelines) ? doc.subTimelines : []
    const mainId = String((doc.timeline as { id?: unknown }).id ?? '')
    parsed = parseProjectWithReport({
      version: PROJECT_VERSION,
      name: doc.name,
      fps: fromFps,
      width: Number(doc.width) || project.width,
      height: Number(doc.height) || project.height,
      assets: doc.assets,
      timelines: [doc.timeline, ...subs],
      activeTimelineId: mainId
    }).project
  } catch (error) {
    return { ok: false, message: uiFail('template', '模板内容校验没通过，套用不了', error, { id: summary.id }) }
  }
  const mainOld = parsed.timelines.find((timeline) => timeline.id === parsed.activeTimelineId) ?? parsed.timelines[0]
  if (!mainOld) return { ok: false, message: '模板里没有时间线' }

  // 2. id 对照。原路径是真实文件、库里已经有同一个文件的素材直接复用（打包的素材是新复制的文件，不会撞上）
  const existingByPath = new Map<string, Asset>()
  for (const asset of project.assets) if (looksLikeFilePath(asset.path)) existingByPath.set(asset.path.toLowerCase(), asset)
  const assetMap = new Map<string, string>()
  const reused = new Set<string>()
  for (const asset of parsed.assets) {
    const hit = looksLikeFilePath(asset.path) ? existingByPath.get(asset.path.toLowerCase()) : undefined
    if (hit && hit.kind === asset.kind) {
      assetMap.set(asset.id, hit.id)
      reused.add(asset.id)
    } else assetMap.set(asset.id, createId('asset'))
  }
  const timelineMap = new Map(parsed.timelines.map((timeline) => [timeline.id, createId('tl')]))
  const clipMap = new Map<string, string>()
  for (const timeline of parsed.timelines) for (const clip of timeline.clips) clipMap.set(clip.id, createId('clip'))

  // 3. 主进程复制打包的文件、MG 场景、自定义文档
  const placed = await window.desktop.templatesMaterialize({ kind: 'video', id: summary.id, assetIdMap: Object.fromEntries(assetMap) })
  if (!placed.ok) return { ok: false, message: placed.message }
  // 模板里缺的打包文件：退回原路径（真实片段，离线，可以重新链接）
  const originals = new Map((doc.pack?.files ?? []).map((file) => [`${TEMPLATE_REF_PREFIX}${file.ref}`, file.original]))
  const resolveRef = (text: string): string | undefined => {
    if (text.startsWith(TEMPLATE_URL_REF_PREFIX)) {
      const ref = `${TEMPLATE_REF_PREFIX}${text.slice(TEMPLATE_URL_REF_PREFIX.length)}`
      const path = placed.paths[ref] ?? originals.get(ref)
      return path ? window.desktop.toMediaUrl(path) : undefined
    }
    if (text.startsWith(TEMPLATE_REF_PREFIX)) return placed.paths[text] ?? originals.get(text)
    return undefined
  }
  const resolved = rewriteStrings({ assets: parsed.assets, timelines: parsed.timelines }, resolveRef)

  // 4. 换 id，拼出新素材和新时间线
  const captionIds = new Map<string, string>()
  const assets: Asset[] = resolved.assets
    .filter((asset) => !reused.has(asset.id))
    .map((asset) => {
      let path = asset.path
      const child = asset.kind === 'compound' ? compoundTimelineIdFromPath(asset.path) : null
      if (child) path = compoundPath(timelineMap.get(child) ?? child)
      else if (path.startsWith('kb-caption:')) {
        // 字幕素材的路径是唯一标识，再套一次模板不能和上次那份撞上
        const next = captionIds.get(path) ?? `kb-caption:${createId('cap')}`
        captionIds.set(asset.path, next)
        path = next
      }
      const { proxyPath: _proxy, folderId: _folder, ...rest } = asset
      return {
        ...rest,
        id: assetMap.get(asset.id) as string,
        path,
        ...(asset.mgScene ? { mgScene: { ...asset.mgScene, id: placed.sceneIds[asset.mgScene.id] ?? asset.mgScene.id } } : {}),
        ...(asset.musicFit ? { musicFit: { ...asset.musicFit, sourceAssetId: assetMap.get(asset.musicFit.sourceAssetId) ?? asset.musicFit.sourceAssetId } } : {})
      } as Asset
    })
  const reusedAssets = project.assets.filter((asset) => [...reused].some((id) => assetMap.get(id) === asset.id))
  const remapClip = (clip: Clip, trackMap: Map<string, string>): Clip => ({
    ...clip,
    id: clipMap.get(clip.id) as string,
    trackId: trackMap.get(clip.trackId) ?? clip.trackId,
    assetId: assetMap.get(clip.assetId) ?? clip.assetId,
    ...(clip.detachedFromClipId ? { detachedFromClipId: clipMap.get(clip.detachedFromClipId) } : {})
  })
  const mainName = nextTimelineName(project, cleanTimelineName(doc.name || summary.name))
  const timelines: Timeline[] = resolved.timelines.map((timeline) => {
    const trackMap = new Map(timeline.tracks.map((track) => [track.id, createId('track')]))
    const isMain = timeline.id === mainOld.id
    const { isCompound: _compound, parentClipId: _parent, ...rest } = timeline
    return {
      ...rest,
      id: timelineMap.get(timeline.id) as string,
      name: isMain ? mainName : timeline.name,
      tracks: timeline.tracks.map((track) => ({ ...track, id: trackMap.get(track.id) as string })),
      clips: timeline.clips.map((clip) => remapClip(clip, trackMap)),
      ...(isMain
        ? {}
        : { isCompound: true, ...(timeline.parentClipId && clipMap.get(timeline.parentClipId) ? { parentClipId: clipMap.get(timeline.parentClipId) } : {}) })
    } as Timeline
  })

  // 5. 帧率不同就 conform（复用的素材也放进来算：片段要按它们的长度收边界）
  let finalAssets = assets
  let finalTimelines = timelines
  if (Math.abs(fromFps - project.fps) > 1e-6) {
    const conformed = conformProjectFps(
      { ...project, fps: fromFps, assets: [...assets, ...reusedAssets], timelines, activeTimelineId: timelines[0].id },
      project.fps
    )
    const fresh = new Set(assets.map((asset) => asset.id))
    finalAssets = conformed.assets.filter((asset) => fresh.has(asset.id))
    finalTimelines = conformed.timelines
  }
  const mainNew = finalTimelines.find((timeline) => timeline.id === timelineMap.get(mainOld.id)) as Timeline

  // 6. 一步撤销插入，开页签切过去
  const placedPaths = new Set(Object.values(placed.paths))
  // 没从模板里复制出来的文件素材：原路径，在这台电脑上可能不存在
  const offline = finalAssets.filter((asset) => looksLikeFilePath(asset.path) && !placedPaths.has(asset.path))
  bindUnboundTimelineTabs(homeTimeline(useEditor.getState().project))
  const inserted = useEditor.getState().insertTemplateContent({
    assets: finalAssets,
    timelines: finalTimelines,
    mainTimelineId: mainNew.id,
    folderName: `模板：${cleanTimelineName(doc.name || summary.name)}`,
    status: `已套用视频模板「${doc.name}」：新建时间线「${mainName}」`
  })
  if (useEditor.getState().project.activeTimelineId !== mainNew.id) {
    return { ok: false, message: `套用失败（时间线 id 冲突，${inserted.added} 个素材没加进去），请重试` }
  }
  addTimelineTab({ id: mainNew.id, name: mainNew.name })

  if (placed.docsCopied) void loadCustomAssets().catch(() => undefined)
  void ensureProxiesFor(finalAssets).catch(() => undefined)
  // 离线素材（没打包 / 模板里缺文件、原路径在这台电脑上不存在）：刷新失链提示，用户可以指个文件夹重新链接
  let missing = 0
  if (offline.length) {
    const exists = await window.desktop.storageExists(offline.map((asset) => asset.path)).catch(() => offline.map(() => true))
    missing = exists.filter((ok) => !ok).length
    if (missing) void refreshMissingAssets()
  }
  const clipCount = finalTimelines.reduce((sum, timeline) => sum + timeline.clips.length, 0)
  const parts = [
    `${clipCount} 个片段`,
    finalAssets.length ? `${finalAssets.length} 个素材放进素材页「模板：${cleanTimelineName(doc.name || summary.name)}」` : '',
    reused.size ? `${reused.size} 个素材库里本来就有` : '',
    Object.keys(placed.sceneIds).length ? `${Object.keys(placed.sceneIds).length} 个 MG 场景` : '',
    placed.docsCopied ? `${placed.docsCopied} 份自定义效果` : '',
    missing ? `${missing} 个素材文件在这台电脑上找不到（片段是真实的，重新链接即可）` : ''
  ].filter(Boolean)
  uiAction('template', '视频模板已套用', {
    id: summary.id,
    时间线: mainNew.name,
    片段: clipCount,
    新素材: finalAssets.length,
    复用素材: reused.size,
    离线: missing,
    换帧率: Math.abs(fromFps - project.fps) > 1e-6 ? `${fromFps} → ${project.fps}` : undefined
  })
  return { ok: true, message: `已套用「${doc.name}」，新建时间线「${mainName}」：${parts.join('，')}`, timelineId: mainNew.id }
}

function cleanTimelineName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, 60) || '模板'
}

// ---------------------------------------------------------------------------
// 旧版模板（v1，存在 localStorage 里，只记了片段时间和素材路径）
// ---------------------------------------------------------------------------

/**
 * 套用旧版模板：按路径匹配素材（缺失就按原路径导入），放到当前时间线对应类型的轨道上。
 * 旧模板没有记轨道、包装、转场，只能做到这一步；新存的模板走 applyVideoTemplate。
 */
export async function applyLegacyVideoTemplate(template: VideoTemplate): Promise<ApplyVideoTemplateResult> {
  const editor = useEditor.getState()
  const fps = Math.max(1, editor.project.fps)
  uiAction('template', '套用旧版视频模板', { name: template.name, 片段数: template.clips.length, 模板fps: template.fps, 当前fps: fps })
  const missing: string[] = []
  let placed = 0
  for (const item of template.clips) {
    let asset = useEditor.getState().project.assets.find((entry) => entry.path === item.assetPath)
    if (!asset) {
      const raw = await window.desktop.importMediaPaths([item.assetPath], fps).catch((error: unknown) => {
        uiFail('template', '旧版模板素材导入失败', error, { path: item.assetPath })
        return null
      })
      if (raw && raw.assets.length > 0) {
        const added = await completeAssets(raw.assets, fps)
        if (added.length > 0) {
          useEditor.getState().addAssets(added)
          asset = added[0]
        }
      }
    }
    if (!asset) {
      missing.push(item.assetPath)
      continue
    }
    let timeline = getTimeline(useEditor.getState().project)
    let track = timeline.tracks.find((entry) => (item.trackKind === 'audio' ? entry.kind === 'audio' : entry.kind === 'video' || entry.kind === 'mixed'))
    if (!track) {
      useEditor.getState().addTrack(item.trackKind)
      timeline = getTimeline(useEditor.getState().project)
      track = [...timeline.tracks].reverse().find((entry) => (item.trackKind === 'audio' ? entry.kind === 'audio' : entry.kind === 'video' || entry.kind === 'mixed'))
    }
    if (!track) continue
    const before = new Set(getTimeline(useEditor.getState().project).clips.map((clip) => clip.id))
    useEditor.getState().addAssetToTrack(asset.id, track.id, item.startFrame)
    // 落点可能被避让挪开：按「新出现的片段」找，而不是按原起点找
    const created = getTimeline(useEditor.getState().project).clips.find((clip) => !before.has(clip.id) && clip.assetId === asset?.id)
    if (created) {
      useEditor.getState().patchClip(created.id, { inFrame: item.inFrame, outFrame: item.outFrame })
      placed += 1
    }
  }
  if (missing.length) uiWarn('template', `旧版模板有 ${missing.length} 个素材找不到`, { 缺失路径: missing.slice(0, 8) })
  return {
    ok: placed > 0,
    message: `旧版模板套用完成：放入 ${placed} 个片段${missing.length ? `，${missing.length} 个素材找不到（旧模板只记了路径）` : ''}`
  }
}
