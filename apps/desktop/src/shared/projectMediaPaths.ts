import { cardImages, hasCardImages } from '@kb/project-schema'
import type { Clip, Project } from '@kb/project-schema'

/**
 * 工程里所有「指向文件」的地方，以及按「旧路径 → 新路径」改写它们。
 *
 * 主进程保存时把素材收进工程文件夹（main/projectMedia.ts）后用它改存档；渲染进程拿到 mediaPaths 后
 * 用同一份逻辑改内存里的工程 —— 两边口径必须一致，否则下次保存又按旧路径写回去。
 *
 * 指向文件的地方：
 * - 素材路径 `asset.path`、配乐适配的原曲 `asset.musicFit.sourcePath`；
 * - 动效 / 贴纸自带的声音 `clip.sound.path`；
 * - 片段载荷（动效、效果、贴纸、字幕、转场）里的图片参数：网页截图卡、配图卡的 `img` 存的是图片的绝对路径
 *   （罗斯福、希特勒那几份里都有，指向 web-media）。参数表只有字符串，这里按「像绝对路径」认，
 *   要不要收由调用方按目录判断（main/projectMedia.collectTarget）。
 *
 * 代理 `asset.proxyPath` 不算：代理在 userData 的代理目录里，随时能重建，也不进工程文件夹。
 */

/** 片段上带参数表的载荷 */
const PAYLOAD_KEYS = ['motion', 'effect', 'sticker', 'subtitle', 'transition', 'transitionOut', 'transitionIn'] as const

type Payload = { id?: string; params?: Record<string, string | number | boolean> }

/** 像本机文件的绝对路径（盘符、UNC、POSIX 绝对路径）；kb-xxx: 伪路径、网址、普通文字都不算 */
export function looksLikeFilePath(value: string): boolean {
  return /^(?:[a-zA-Z]:[\\/]|\\\\[^\\]|\/[^/])/.test(value)
}

/** Only inspect structured media fields. In particular an ordinary caption,
 * a drawing program or a model's source code is never parsed as project data. */
function mapMediaParam(name: string, value: string, visit: (path: string) => string, id?:string): string {
  if (name==='images' && hasCardImages(id)) {
    const original=cardImages(value)
    const mapped=original.map(path=>looksLikeFilePath(path)?visit(path):path)
    if (mapped.every((item,i)=>item===original[i]))return value
    return mapped.join(mapped.some(item=>item.includes(','))||value.includes('|')?'|':',')
  }
  if (looksLikeFilePath(value)) return visit(value)
  const depth = name === 'plan' && value.includes('"ph"')
  const masks = /mesh|roto/i.test(name) && /\.kb(?:face|roto)/i.test(value)
  if (!depth && !masks) return value
  try {
    const data = JSON.parse(value)
    const rows = depth ? data?.ph : Array.isArray(data) ? data : [data]
    if (!Array.isArray(rows)) return value
    let touched = false
    const key = depth ? 'm' : 'f'
    for (const row of rows) {
      const ref = row?.[key]
      if (typeof ref !== 'string' || !looksLikeFilePath(ref)) continue
      if (depth ? !/\.png$/i.test(ref) : !/\.kb(?:face|roto)$/i.test(ref)) continue
      const next = visit(ref)
      if (next === ref) continue
      row[key] = next
      touched = true
    }
    return touched ? JSON.stringify(data) : value
  } catch {
    return value
  }
}

function replacement(moved: Record<string, string>, value: string): string {
  return Object.hasOwn(moved, value) && typeof moved[value] === 'string' && moved[value] ? moved[value] : value
}

function payloadsOf(clip: Clip): Payload[] {
  const out: Payload[] = []
  for (const key of PAYLOAD_KEYS) {
    const payload = (clip as Record<string, unknown>)[key] as Payload | undefined
    if (payload?.params) out.push(payload)
  }
  return out
}

/** 工程里所有指向文件的路径（去重；片段参数里只收像绝对路径的字符串） */
export function projectFileRefs(project: Project): string[] {
  const out = new Set<string>()
  const collect = (ref: string) => { out.add(ref); return ref }
  for (const asset of project.assets) {
    if (asset.path) out.add(asset.path)
    if (asset.musicFit?.sourcePath) out.add(asset.musicFit.sourcePath)
  }
  for (const timeline of project.timelines) {
    for (const clip of timeline.clips) {
      if (clip.sound?.path) out.add(clip.sound.path)
      for (const payload of payloadsOf(clip)) {
        for (const [name, value] of Object.entries(payload.params ?? {})) {
          if (typeof value === 'string' && value) mapMediaParam(name, value, collect, payload.id)
        }
      }
    }
  }
  return [...out]
}

/** 改一条片段：声音、各载荷里等于旧路径的参数值。一处都没命中返回原片段（引用不变） */
function rewriteClip(clip: Clip, moved: Record<string, string>): Clip {
  let next: Clip | null = null
  const soundPath = clip.sound?.path
  if (soundPath && replacement(moved, soundPath) !== soundPath && clip.sound) {
    next = { ...clip, sound: { ...clip.sound, path: moved[soundPath] } }
  }
  for (const key of PAYLOAD_KEYS) {
    const payload = (clip as Record<string, unknown>)[key] as Payload | undefined
    const params = payload?.params
    if (!params) continue
    let changedParams: Record<string, string | number | boolean> | null = null
    for (const [name, value] of Object.entries(params)) {
      if (typeof value !== 'string') continue
      const nextValue = mapMediaParam(name, value, ref => replacement(moved, ref), payload?.id)
      if (nextValue === value) continue
      changedParams ??= { ...params }
      changedParams[name] = nextValue
    }
    if (!changedParams) continue
    next = { ...(next ?? clip), [key]: { ...payload, params: changedParams } } as Clip
  }
  return next ?? clip
}

/**
 * 按「旧路径 → 新路径」改写工程里所有指向文件的地方（见文件头）。
 * 没命中的对象原样复用（引用不变），一处都没改就返回原工程。
 */
export function rewriteMediaPaths(project: Project, moved: Record<string, string>): Project {
  if (!Object.keys(moved).length) return project
  const swap = (path: string | undefined): string | undefined => (path ? replacement(moved, path) : path)
  let changed = false
  const assets = project.assets.map((asset) => {
    const path = swap(asset.path) ?? asset.path
    const sourcePath = swap(asset.musicFit?.sourcePath)
    if (path === asset.path && sourcePath === asset.musicFit?.sourcePath) return asset
    changed = true
    return {
      ...asset,
      path,
      ...(asset.musicFit && sourcePath ? { musicFit: { ...asset.musicFit, sourcePath } } : {})
    }
  })
  const timelines = project.timelines.map((timeline) => {
    let clipsChanged = false
    const clips = timeline.clips.map((clip) => {
      const next = rewriteClip(clip, moved)
      if (next !== clip) clipsChanged = true
      return next
    })
    if (!clipsChanged) return timeline
    changed = true
    return { ...timeline, clips }
  })
  return changed ? { ...project, assets, timelines } : project
}
