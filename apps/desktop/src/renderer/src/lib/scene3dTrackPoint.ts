/**
 * 「加一个点」的几何（纯函数，不碰界面）：画面上点的一下 → 这一帧摄像机的视线；三维点 → 投回画面；
 * 两帧两条视线三角化（scene3dTrackFit 的 triangulateRays）；第一次点的视线投到另一帧上（核线，视口里画成虚线）。
 * 坐标都是跟踪数据的坐标（对齐之前，画面宽为单位）；画面像素是 3D合成画面的（左上角原点、y 朝下）。
 * 投影和渲染是同一个针孔模型：焦距像素 = 焦距 mm / 36 × 画面宽，主点在画面中心。
 */
import { trackFocalAt, trackedPoseAt, userPointFrom, type CameraTrackSolve } from '@kb/preview-engine'
import { triangulateRays, unit, type V3 } from './scene3dTrackFit'

/** 画面上点的一下：子时间线帧号 + 3D合成画面像素（左上角原点，y 朝下） */
export type TrackClick = { frame: number; u: number; v: number }

export type Size = { width: number; height: number }

/** 这一帧摄像机穿过画面上 (u, v) 的视线：起点 = 摄像机中心，单位方向（跟踪数据坐标、对齐之前，画面宽为单位） */
export function trackPixelRay(data: CameraTrackSolve, click: TrackClick, size: Size): { origin: V3; dir: V3; solved: boolean } {
  const pose = trackedPoseAt(data, click.frame, null)
  const M = pose.M
  // 变焦的跟踪按这一帧的焦距
  const f = (trackFocalAt(data, click.frame) / 36) * size.width
  const x = (click.u - size.width / 2) / f
  const y = -(click.v - size.height / 2) / f
  // 摄像机坐标里的方向 (x, y, −1)，转到世界：M 是摄像机 → 世界（按行）
  const dir = unit([
    (M[0] as number) * x + (M[1] as number) * y - (M[2] as number),
    (M[3] as number) * x + (M[4] as number) * y - (M[5] as number),
    (M[6] as number) * x + (M[7] as number) * y - (M[8] as number)
  ])
  return { origin: [pose.center[0], pose.center[1], pose.center[2]], dir, solved: pose.solved }
}

/** 一个点（跟踪数据坐标）投到这一帧的画面上（3D合成画面像素）；在摄像机背后返回 null */
export function projectTrackPoint(data: CameraTrackSolve, frame: number, point: V3, size: Size): { u: number; v: number; depth: number } | null {
  const pose = trackedPoseAt(data, frame, null)
  const M = pose.M
  const d: V3 = [point[0] - pose.center[0], point[1] - pose.center[1], point[2] - pose.center[2]]
  // 世界 → 摄像机 = Mᵀ
  const xc = (M[0] as number) * d[0] + (M[3] as number) * d[1] + (M[6] as number) * d[2]
  const yc = (M[1] as number) * d[0] + (M[4] as number) * d[1] + (M[7] as number) * d[2]
  const zc = (M[2] as number) * d[0] + (M[5] as number) * d[1] + (M[8] as number) * d[2]
  if (!(zc < -1e-9)) return null
  const f = (trackFocalAt(data, frame) / 36) * size.width
  return { u: size.width / 2 + (f * xc) / -zc, v: size.height / 2 - (f * yc) / -zc, depth: -zc }
}

export type TriangulateResult = { ok: true; point: V3; angle: number; errPx: number; note: string } | { ok: false; message: string }

/** 要点几下：摄像机挪过地方（完整跟踪）要两帧各点一下才有远近；只转不移 / 固定机位点一下就够（反正看不出远近） */
export function trackClicksNeeded(data: CameraTrackSolve): 1 | 2 {
  return data.mode === 'full' ? 2 : 1
}

/**
 * 点击 → 三维点（跟踪数据坐标）。
 * - 完整跟踪（两次点击，不同帧）：两条视线最近处的中点；
 * - 只转不移 / 固定机位（一次就够，给了第二次也一起用）：没有深度，方向取视线的平均，远近按点云离摄像机的中位距离
 *   （这种镜头远近本来就看不出来，贴上去的东西照样对得上）。
 * 投回点过的那几帧，离点的地方超过 max(12, 画面宽 2%) 像素的不收（两次点的不是同一个东西）。
 */
export function triangulateTrackPoint(data: CameraTrackSolve, a: TrackClick, b: TrackClick | null, size: Size): TriangulateResult {
  const clicks = b ? [a, b] : [a]
  const rays = clicks.map((click) => trackPixelRay(data, click, size))
  const unsolved = rays.findIndex((ray) => !ray.solved)
  if (unsolved >= 0) return { ok: false, message: `第 ${(clicks[unsolved] as TrackClick).frame} 帧的摄像机没解出来（是按前后帧补的），换一帧再点` }
  const limit = Math.max(12, 0.02 * size.width)
  const reproject = (point: V3): number | null => {
    let worst = 0
    for (const click of clicks) {
      const p = projectTrackPoint(data, click.frame, point, size)
      if (!p) return null
      worst = Math.max(worst, Math.hypot(p.u - click.u, p.v - click.v))
    }
    return worst
  }
  const notSame = (err: number): TriangulateResult => ({
    ok: false,
    message: `两次点的不像是同一个东西：投回画面差了 ${err.toFixed(0)} 像素。两帧上点同一处（墙角、斑点这种好认的地方）`
  })
  const ra = rays[0] as { origin: V3; dir: V3 }
  if (trackClicksNeeded(data) === 2) {
    const rb = rays[1]
    if (!b || !rb) return { ok: false, message: '摄像机挪过地方的镜头要在两帧上各点一下' }
    if (b.frame === a.frame) return { ok: false, message: '两次点在同一帧上：换一帧（摄像机挪开一段的）再点同一个东西' }
    const baseline = Math.hypot(ra.origin[0] - rb.origin[0], ra.origin[1] - rb.origin[1], ra.origin[2] - rb.origin[2])
    if (!(baseline > 1e-6)) return { ok: false, message: '这两帧摄像机几乎在同一个位置，看不出远近：换两帧摄像机挪得开一点的' }
    const hit = triangulateRays(ra.origin, ra.dir, rb.origin, rb.dir)
    if (!hit) return { ok: false, message: '两条视线对不上（平行或者交在摄像机背后）：两次点的不是同一个东西，或者换两帧摄像机挪得开一点的' }
    const err = reproject(hit.point)
    if (err === null) return { ok: false, message: '算出来的点在摄像机背后：两次点的不是同一个东西' }
    if (err > limit) return notSame(err)
    const note = hit.angle < 1 ? `两帧视角只差 ${hit.angle.toFixed(1)}°，这个点的远近不太准：隔远一点的两帧再加一次更准` : ''
    return { ok: true, point: hit.point, angle: hit.angle, errPx: err, note }
  }
  // 只转不移 / 固定机位：没有深度。方向取平均，远近按点云的中位距离（没有点就放在默认摄像机距离上）
  let sum: V3 = [0, 0, 0]
  for (const ray of rays) sum = [sum[0] + ray.dir[0], sum[1] + ray.dir[1], sum[2] + ray.dir[2]]
  const dir = unit(sum)
  const n = Math.floor(data.points.length / 3)
  const dists: number[] = []
  const stride = Math.max(1, Math.floor(n / 2000))
  for (let i = 0; i < n; i += stride) {
    const dd = Math.hypot((data.points[i * 3] as number) - ra.origin[0], (data.points[i * 3 + 1] as number) - ra.origin[1], (data.points[i * 3 + 2] as number) - ra.origin[2])
    if (Number.isFinite(dd) && dd > 0) dists.push(dd)
  }
  dists.sort((x, y) => x - y)
  const depth = dists.length ? (dists[Math.floor(dists.length / 2)] as number) : data.focalMm / 36
  const point: V3 = [ra.origin[0] + dir[0] * depth, ra.origin[1] + dir[1] * depth, ra.origin[2] + dir[2] * depth]
  const err = reproject(point)
  if (err === null) return { ok: false, message: '算出来的点在摄像机背后：两次点的不是同一个东西' }
  if (err > limit) return notSame(err)
  return {
    ok: true,
    point,
    angle: 0,
    errPx: err,
    note: '这段镜头摄像机没挪地方（只转不移 / 固定机位），看不出远近：点放在点云的中间距离上，贴上去的东西照样对得上'
  }
}

/** 第 index 个点（处理过的数据里的序号）是不是手动加的 */
export function isUserTrackPoint(data: CameraTrackSolve, index: number): boolean {
  return index >= userPointFrom(data) && index * 3 + 2 < data.points.length
}

/**
 * 第一次点的那条视线投到另一帧上（核线，3D合成画面像素的一串点）：第二次点在这条线上才对得上。
 * 视线上按距离取一串点（从摄像机附近到很远，等比取），投到这一帧画面上，摄像机背后的去掉。
 */
export function trackEpipolarLine(data: CameraTrackSolve, first: TrackClick, frame: number, size: Size): Array<{ u: number; v: number }> {
  const ray = trackPixelRay(data, first, size)
  const out: Array<{ u: number; v: number }> = []
  // 场景尺度：点云离第一帧摄像机的大致距离（没有点按默认摄像机距离）
  let scale = data.focalMm / 36
  const n = Math.floor(data.points.length / 3)
  if (n) {
    let sum = 0
    let cnt = 0
    const stride = Math.max(1, Math.floor(n / 500))
    for (let i = 0; i < n; i += stride) {
      const dd = Math.hypot((data.points[i * 3] as number) - ray.origin[0], (data.points[i * 3 + 1] as number) - ray.origin[1], (data.points[i * 3 + 2] as number) - ray.origin[2])
      if (Number.isFinite(dd)) {
        sum += dd
        cnt += 1
      }
    }
    if (cnt && sum > 0) scale = sum / cnt
  }
  for (let i = 0; i <= 64; i += 1) {
    const t = scale * 0.02 * Math.pow(5000, i / 64)
    const p: V3 = [ray.origin[0] + ray.dir[0] * t, ray.origin[1] + ray.dir[1] * t, ray.origin[2] + ray.dir[2] * t]
    const hit = projectTrackPoint(data, frame, p, size)
    if (hit && Math.abs(hit.u) < size.width * 20 && Math.abs(hit.v) < size.height * 20) out.push({ u: hit.u, v: hit.v })
  }
  return out
}
