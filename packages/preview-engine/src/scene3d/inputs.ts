/**
 * 3D合成的「素材输入」怎么对到子时间线上：一个输入 = 一层画面。
 *
 * 一层 = 它自己那条画面轨，加上紧挨着它上面、只放视频效果的轨 —— 这些效果在 2D 里就是作用在它身上的，
 * 单独渲染这一层时要一起带上，否则「给口播镜头加了调色，进了 3D 调色就没了」。
 */
import { clipEndFrame, isEffectChainAsset, type Asset, type Scene3d, type Scene3dLink, type Scene3dNode, type Timeline } from '@kb/project-schema'

function isEffectOnlyTrack(timeline: Timeline, assets: Asset[], trackId: string): boolean {
  const clips = timeline.clips.filter((clip) => clip.trackId === trackId)
  if (!clips.length) return false
  return clips.every((clip) => {
    const asset = assets.find((item) => item.id === clip.assetId)
    return Boolean(asset && (asset.kind === 'effect' || isEffectChainAsset(asset)))
  })
}

/** 这个素材输入要画哪几条轨；轨道不在了返回 null */
export function inputTracks(timeline: Timeline, assets: Asset[], trackId: string): Set<string> | null {
  const index = timeline.tracks.findIndex((track) => track.id === trackId)
  if (index < 0) return null
  const out = new Set([trackId])
  // 轨道数组里越靠前越在上面
  for (let i = index - 1; i >= 0; i -= 1) {
    const track = timeline.tracks[i]
    if (!track || track.kind === 'audio' || !isEffectOnlyTrack(timeline, assets, track.id)) break
    out.add(track.id)
  }
  return out
}

/** 子时间线里能当「一层画面」的轨：有片段的画面轨、字幕轨（只放效果的轨归到它下面那层） */
export function layerTracks(timeline: Timeline, assets: Asset[]): string[] {
  return timeline.tracks
    .filter((track) => track.kind !== 'audio')
    .filter((track) => timeline.clips.some((clip) => clip.trackId === track.id) && !isEffectOnlyTrack(timeline, assets, track.id))
    .map((track) => track.id)
}

export function inputTrackOf(node: Scene3dNode | undefined): string | null {
  const value = node?.params?.trackId
  return typeof value === 'string' && value ? value : null
}

/**
 * 素材输入选了「只要素材本身」时取哪一块：这一层（这一帧上的那个片段，没有就取第一个）是视频 / 图片时，
 * 就是它按长宽比放进画面后的那个框（和 2D 里一样居中）。动效、贴纸、字幕没有固定的框，返回 null = 整幅。
 * 片段上加了缩放 / 移动类的效果时，超出这个框的部分会被裁掉（属性面板里有说明）。
 */
export function inputMediaRect(
  timeline: Timeline,
  assets: Asset[],
  trackId: string,
  frame: number,
  width: number,
  height: number
): { x: number; y: number; w: number; h: number } | null {
  const clips = timeline.clips.filter((clip) => clip.trackId === trackId)
  const clip = clips.find((item) => frame >= item.startFrame && frame < clipEndFrame(item)) ?? clips[0]
  const asset = clip ? assets.find((item) => item.id === clip.assetId) : undefined
  if (!asset || (asset.kind !== 'video' && asset.kind !== 'image')) return null
  const sw = asset.width ?? 0
  const sh = asset.height ?? 0
  if (!(sw > 0 && sh > 0)) return null
  const scale = Math.min(width / sw, height / sh)
  const w = Math.max(1, Math.min(width, Math.round(sw * scale)))
  const h = Math.max(1, Math.min(height, Math.round(sh * scale)))
  return { x: Math.floor((width - w) / 2), y: Math.floor((height - h) / 2), w, h }
}

/**
 * 新建 3D合成时的默认节点图：每层画面一个「素材输入 → 平面」，全部接进「合并3D」，加一个默认摄像机，
 * 再「渲染3D → 输出」。平面都在 z=0、摄像机在默认位置，所以画面和原来的 2D 叠加一模一样。
 * 节点位置按从左往右排好（节点区里的坐标，像素）。
 */
export function buildDefaultScene3d(timeline: Timeline, assets: Asset[]): Scene3d {
  const tracks = layerTracks(timeline, assets)
  const nodes: Scene3dNode[] = []
  const links: Scene3dLink[] = []
  const ROW = 80
  const COL = 180
  tracks.forEach((trackId, i) => {
    const n = i + 1
    // 节点上显示这一层的素材名（「口播主镜头.mp4」比「V2」好认）
    const first = timeline.clips.find((clip) => clip.trackId === trackId)
    const name =
      assets.find((asset) => asset.id === first?.assetId)?.name ??
      timeline.tracks.find((track) => track.id === trackId)?.name ??
      `第 ${n} 层`
    nodes.push({ id: `in${n}`, type: 'input', name, x: 0, y: i * ROW, params: { trackId } })
    nodes.push({ id: `pl${n}`, type: 'plane', name: `平面 ${n}`, x: COL, y: i * ROW })
    links.push({ from: [`in${n}`, 'image'], to: [`pl${n}`, 'image'] })
    links.push({ from: [`pl${n}`, 'scene'], to: ['merge', `in${n}`] })
  })
  const mid = Math.max(0, ((tracks.length - 1) * ROW) / 2)
  nodes.push({ id: 'merge', type: 'merge3d', name: '合并3D', x: COL * 2, y: mid })
  nodes.push({ id: 'camera', type: 'camera', name: '摄像机', x: COL * 2, y: mid + ROW * 1.5 })
  nodes.push({ id: 'render', type: 'render3d', name: '渲染3D', x: COL * 3, y: mid + ROW * 0.5 })
  nodes.push({ id: 'output', type: 'output', name: '输出', x: COL * 4, y: mid + ROW * 0.5 })
  links.push({ from: ['merge', 'scene'], to: ['render', 'scene'] })
  links.push({ from: ['camera', 'camera'], to: ['render', 'camera'] })
  links.push({ from: ['render', 'image'], to: ['output', 'image'] })
  return { version: 1, nodes, links }
}
