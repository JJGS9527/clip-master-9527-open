/**
 * 分段人脸框（Clip.faceSpans）：主画面缩成小窗 / 装进框的那一段里抽三帧取平均，按素材秒记下。
 * 所有带小窗或主画面框的剪辑风格共用：引擎给效果的人脸框按当前素材时间取这里的那一段，没有就退回 Clip.face。
 */
import type { Clip } from './schema'

export type FaceBox = { x: number; y: number; w: number; h: number }
export type FaceSpan = FaceBox & { from: number; to: number; headMeasured?: boolean; sampleMode?: 'mean3'; track?: Array<FaceBox & { at: number }> }

/** 这条片段在素材第 srcSec 秒的人脸框：落在哪一段用哪一段，落在两段中间（量的时候没覆盖到）用最近的一段（1.5 秒以内），都没有用 Clip.face */
export function clipFaceAt(clip: Pick<Clip, 'face' | 'faceSpans'>, srcSec: number | undefined): FaceBox | undefined {
  const base = clip.face ?? undefined
  const spans = clip.faceSpans
  // 不是真人的角色（带 body）按整只取景，分段人脸框不适用
  if (!spans?.length || typeof srcSec !== 'number' || !Number.isFinite(srcSec) || base?.body) return base
  let best: FaceSpan | null = null
  let bd = 1.5
  for (const s of spans) {
    if (srcSec >= s.from && srcSec < s.to) {
      best = s
      break
    }
    const d = srcSec < s.from ? s.from - srcSec : srcSec - s.to
    if (d < bd) {
      bd = d
      best = s
    }
  }
  // 兼容旧工程。旧版本记录的位置仅用于计算一个静止平均框，绝不按播放时刻插值。
  const saved = best?.track
  if (saved?.length) {
    const pts = saved.length === 5 ? saved.slice(1,4) : saved
    const avg = (key: keyof FaceBox) => pts.reduce((sum,p) => sum+p[key],0)/pts.length
    return { x:avg('x'), y:avg('y'), w:avg('w'), h:avg('h') }
  }
  return best ? { x: best.x, y: best.y, w: best.w, h: best.h } : base
}

/** [a, b) 这段素材秒有没有被 faceSpans 盖住（量过了就不用再量） */
export function faceSpansCover(spans: readonly FaceSpan[] | undefined, a: number, b: number): boolean {
  if (!spans?.length) return false
  const sorted = [...spans].sort((m, n) => m.from - n.from)
  let at = a
  for (const s of sorted) {
    if (s.from > at + .001) return false
    at = Math.max(at, s.to)
    if (at >= b - .001) return true
  }
  return at >= b - .001
}
