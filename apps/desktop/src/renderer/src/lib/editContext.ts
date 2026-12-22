import { clipDurationFrames, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'
import type { AgentToolResult } from './agentTools'
import { cvDetectFaces } from './cv/cvClient'
import { type Raw } from './windowBeatKit'

export type Host = { trackId: string; clips: Clip[] }

const assetOf = (project: Project, c: Clip): Asset | undefined => project.assets.find((a) => a.id === c.assetId)

export function isCaption(project: Project, c: Clip): boolean {
  const a = assetOf(project, c)
  return Boolean(a && (a.kind === 'subtitle' || a.path.startsWith('kb-caption:')))
}

function isTalk(project: Project, c: Clip): boolean {
  const a = assetOf(project, c)
  // 透明素材：抠像做出来的人像层（没声音、没转写）不是口播；本身就是透明背景的口播（Blender 导出的透明角色、预先抠好的人像，带声音或带转写）是
  const alphaTalk = !a?.alpha || Boolean(a.transcript?.words?.length) || c.hasAudio
  return Boolean(a && c.hasVideo && (a.kind === 'video' || a.kind === 'image') && alphaTalk && !c.effect && !c.motion && !c.sticker && !c.subtitle && !c.hidden)
}

export function resolveHost(project: Project, tl: Timeline, clipId: string): Host | { error: string } {
  let trackId = ''
  if (clipId) {
    const seed = tl.clips.find((c) => c.id === clipId)
    if (!seed) return { error: `时间线上没有片段「${clipId}」（read_timeline 查 id）` }
    if (!isTalk(project, seed)) return { error: `片段「${clipId}」不是口播画面（要视频 / 图片片段）` }
    trackId = seed.trackId
  } else {
    const byTrack = new Map<string, number>()
    for (const c of tl.clips) {
      if (!isTalk(project, c) || !(assetOf(project, c)?.transcript?.words?.length ?? 0)) continue
      byTrack.set(c.trackId, (byTrack.get(c.trackId) ?? 0) + clipDurationFrames(c))
    }
    trackId = [...byTrack.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
    if (!trackId) return { error: '时间线上没有带转写的口播片段：先把口播视频放上时间线并 transcribe_media（或者 clipId 点名）' }
  }
  const clips = tl.clips.filter((c) => c.trackId === trackId && isTalk(project, c)).sort((a, b) => a.startFrame - b.startFrame)
  return { trackId, clips }
}

const median = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? 0

const r4 = (v: number): number => Math.round(v * 10000) / 10000

export async function detectFace(asset: Asset, clip: Clip, fps: number): Promise<Clip['face'] | null> {
  try {
    if (asset.kind === 'image') {
      const r = await window.desktop.detectFaces(asset.path)
      if (!r.ok || !r.faces.length) return null
      const f = [...r.faces].sort((a, b) => b.w * b.h - a.w * a.h)[0]
      return f ? { x: r4(f.x), y: r4(f.y), w: r4(f.w), h: r4(f.h) } : null
    }
    const url = window.desktop.toMediaUrl(asset.path)
    const span = Math.max(1, clip.outFrame - clip.inFrame)
    const boxes: Array<{ x: number; y: number; w: number; h: number }> = []
    for (const p of [0.25, 0.5, 0.75]) {
      const faces = await cvDetectFaces(url, (clip.inFrame + span * p) / fps).catch(() => [])
      const f = faces.find((x) => x.score >= 0.6)
      if (f) boxes.push(f)
    }
    if (!boxes.length) return null
    return { x: r4(median(boxes.map((b) => b.x))), y: r4(median(boxes.map((b) => b.y))), w: r4(median(boxes.map((b) => b.w))), h: r4(median(boxes.map((b) => b.h))) }
  } catch {
    return null
  }
}

export const parse = (res: AgentToolResult): Raw => {
  try {
    return JSON.parse(res.content) as Raw
  } catch {
    return {}
  }
}
