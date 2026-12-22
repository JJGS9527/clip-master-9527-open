/**
 * 工程缩略图取哪一帧（开始页「最近项目」用）。纯函数，只依赖 project-schema，tmp-audit/project-thumb-check.cjs 离线跑。
 *
 * 取法：当前时间线（没有画面就换下一条）画面开始后约 20% 处，最晚第 6 秒，太短的片子取中间；
 * 那一刻最上层看得见的画面片段排第一，同一刻下面几层、最上层那段的中间、再往后按时间先后各段的中间做备选。
 * 主进程按顺序试：素材文件找不到、抽不出帧、抽出来几乎是纯色（MG 场景的底色、黑场）就换下一个。
 *
 * 「看得见的画面」和 check_cut_rhythm 同一套口径：画面轨、没隐藏、不是动效 / 效果 / 贴纸 / 字幕 / 转场片段，
 * 视频或图片素材（复合片段抽不了帧），不透明度 ≥ 0.5，上层轨的透明视频不算（抠像人像、透明 MG 叠在别的画面上）。
 */
import { clipEndFrame, clipIsPreviewHidden, getTimeline, trackGroup, type Asset, type Clip, type Project, type Timeline } from '@kb/project-schema'

export type ProjectPoster = {
  kind: 'video' | 'image'
  /** 素材原文件 */
  path: string
  /** 预览代理（有的话先用它：分辨率低、解码快，缩略图用不着原画） */
  proxyPath?: string
  /** 素材内的秒数（图片是 0） */
  sourceSec: number
  /** 取的是时间线上第几秒（日志用） */
  atSec: number
}

const MAX_CANDIDATES = 6
/** 最晚取到第几秒：开场钩子那几秒最能代表这条片子 */
const LATEST_SEC = 6

type Pic = { clip: Clip; asset: Asset; layer: number }

function pictureClips(timeline: Timeline, assets: Map<string, Asset>): Pic[] {
  const tracks = new Map(timeline.tracks.map((track, index) => [track.id, { track, index }]))
  const main = [...timeline.tracks].reverse().find((track) => trackGroup(track.kind) === 'video')
  const out: Pic[] = []
  for (const clip of timeline.clips) {
    const entry = tracks.get(clip.trackId)
    const asset = assets.get(clip.assetId)
    if (!entry || !asset || trackGroup(entry.track.kind) !== 'video') continue
    if (!clip.hasVideo || clip.motion || clip.effect || clip.sticker || clip.subtitle || clip.transition) continue
    if (asset.kind !== 'video' && asset.kind !== 'image') continue
    if (!asset.path || clipIsPreviewHidden(clip, entry.track, asset)) continue
    if (typeof clip.opacity === 'number' && clip.opacity < 0.5) continue
    if (asset.alpha && entry.track.id !== main?.id) continue
    if (clipEndFrame(clip) <= clip.startFrame) continue
    out.push({ clip, asset, layer: entry.index })
  }
  return out
}

function posterOf(pic: Pic, frame: number, fps: number): ProjectPoster {
  const local = Math.max(0, Math.min(frame, clipEndFrame(pic.clip) - 1) - pic.clip.startFrame)
  return {
    kind: pic.asset.kind === 'image' ? 'image' : 'video',
    path: pic.asset.path,
    ...(pic.asset.proxyPath ? { proxyPath: pic.asset.proxyPath } : {}),
    sourceSec: pic.asset.kind === 'image' ? 0 : Number(((pic.clip.inFrame + local) / fps).toFixed(3)),
    atSec: Number(((pic.clip.startFrame + local) / fps).toFixed(3))
  }
}

export function pickProjectPosters(project: Project): ProjectPoster[] {
  const fps = Math.max(1, project.fps)
  const assets = new Map(project.assets.map((asset) => [asset.id, asset]))
  const active = getTimeline(project)
  const order = [active, ...project.timelines.filter((timeline) => timeline.id !== active.id && !timeline.isCompound)]
  for (const timeline of order) {
    const pics = pictureClips(timeline, assets)
    if (!pics.length) continue
    const start = Math.min(...pics.map((pic) => pic.clip.startFrame))
    const end = Math.max(...pics.map((pic) => clipEndFrame(pic.clip)))
    const spanSec = (end - start) / fps
    const offsetSec = spanSec <= 2 ? spanSec / 2 : Math.min(LATEST_SEC, Math.max(1, spanSec * 0.2))
    const frame = Math.min(end - 1, start + Math.round(offsetSec * fps))
    // 那一刻从上往下数的几层，再加上别的画面片段（按时间先后，取各自开头后 1 秒）
    const covering = pics.filter((pic) => pic.clip.startFrame <= frame && frame < clipEndFrame(pic.clip)).sort((a, b) => a.layer - b.layer)
    const rest = pics.filter((pic) => !covering.includes(pic)).sort((a, b) => a.clip.startFrame - b.clip.startFrame || a.layer - b.layer)
    // 备选取每段的中间：开头那一两秒常常是淡入的黑场，MG 场景的字也还没进场
    const middle = (pic: Pic): number => pic.clip.startFrame + Math.floor((clipEndFrame(pic.clip) - pic.clip.startFrame) / 2)
    const out: ProjectPoster[] = covering.map((pic) => posterOf(pic, frame, fps))
    if (covering[0]) out.push(posterOf(covering[0], middle(covering[0]), fps))
    for (const pic of rest) out.push(posterOf(pic, middle(pic), fps))
    // 同一个文件同一秒只留一个（同一素材被切成很多段很常见）
    const seen = new Set<string>()
    return out
      .filter((poster) => {
        const key = `${poster.path}|${poster.kind === 'image' ? 0 : Math.round(poster.sourceSec)}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .slice(0, MAX_CANDIDATES)
  }
  return []
}
