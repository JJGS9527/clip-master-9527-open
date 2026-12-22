/**
 * 摄像机跟踪的遮罩（纯函数，主进程的 COLMAP 和渲染进程的内置跟踪器共用）：
 * 遮住的地方不取跟踪点 —— 走动的人、车、反光不是静止场景，跟着它们的点会把摄像机带偏。
 *
 * 遮罩一律是 w × h 的 Uint8Array，1 = 遮住（不取点）、0 = 可用。两种来源，取并集：
 * - 人物：人脸框往下到画面底、三个脸宽的一条（和内置跟踪器「避开人物」同一个范围，见 cv/featureTracks.ts 的 peopleMask）；
 * - 智能抠像：SAM 2.1 跟踪出来的主体（.kbroto 里那一帧的 alpha，按比例拉到跟踪画面上，alpha ≥ 一半算主体）。
 * 最后往外扩一圈（dilateMask）：主体边缘上的点一半在人身上、一半在背景上，留着最容易带偏。
 */

/** 人脸框（画面比例 0–1，左上角 + 宽高） */
export type NormBox = { x: number; y: number; w: number; h: number }

/** 遮罩往外扩多少：长边的 1.5%（1280 长边约 19 像素） */
export const MASK_GROW = 0.015

/** 人脸 → 人身上那一条：横向从脸左边再往左一个脸宽到脸右边再往右一个脸宽，纵向从脸顶往上半个脸高一直到画面底 */
export function paintPeople(faces: readonly NormBox[], mask: Uint8Array, w: number, h: number): number {
  let painted = 0
  for (const f of faces) {
    const x0 = Math.max(0, Math.floor((f.x - f.w) * w))
    const x1 = Math.min(w, Math.ceil((f.x + f.w * 2) * w))
    const y0 = Math.max(0, Math.floor((f.y - f.h * 0.5) * h))
    if (x1 <= x0 || y0 >= h) continue
    for (let y = y0; y < h; y += 1) mask.fill(1, y * w + x0, y * w + x1)
    painted += 1
  }
  return painted
}

/**
 * 一帧抠像 alpha（aw × ah，0–255，255 = 主体）按比例最近邻拉到 w × h，alpha ≥ threshold 的地方遮住。
 * 返回遮住了多少个像素（这一帧主体不在画面里就是 0）。
 */
export function paintAlpha(alpha: ArrayLike<number>, aw: number, ah: number, mask: Uint8Array, w: number, h: number, threshold = 128): number {
  if (aw <= 0 || ah <= 0) return 0
  const xs = new Int32Array(w)
  for (let x = 0; x < w; x += 1) xs[x] = Math.min(aw - 1, Math.floor(((x + 0.5) * aw) / w))
  let painted = 0
  for (let y = 0; y < h; y += 1) {
    const row = Math.min(ah - 1, Math.floor(((y + 0.5) * ah) / h)) * aw
    const o = y * w
    for (let x = 0; x < w; x += 1) {
      if ((alpha[row + (xs[x] as number)] as number) >= threshold) {
        if (!mask[o + x]) painted += 1
        mask[o + x] = 1
      }
    }
  }
  return painted
}

/** 往外扩 r 像素（方形结构元：先横向、再纵向，各用一遍前缀和，和 r 无关地 O(w·h)） */
export function dilateMask(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const rr = Math.max(0, Math.round(r))
  if (rr === 0) return mask
  const tmp = new Uint8Array(w * h)
  const pre = new Int32Array(Math.max(w, h) + 1)
  for (let y = 0; y < h; y += 1) {
    const o = y * w
    pre[0] = 0
    for (let x = 0; x < w; x += 1) pre[x + 1] = (pre[x] as number) + (mask[o + x] as number)
    for (let x = 0; x < w; x += 1) {
      const a = Math.max(0, x - rr)
      const b = Math.min(w, x + rr + 1)
      tmp[o + x] = (pre[b] as number) - (pre[a] as number) > 0 ? 1 : 0
    }
  }
  const out = new Uint8Array(w * h)
  for (let x = 0; x < w; x += 1) {
    pre[0] = 0
    for (let y = 0; y < h; y += 1) pre[y + 1] = (pre[y] as number) + (tmp[y * w + x] as number)
    for (let y = 0; y < h; y += 1) {
      const a = Math.max(0, y - rr)
      const b = Math.min(h, y + rr + 1)
      out[y * w + x] = (pre[b] as number) - (pre[a] as number) > 0 ? 1 : 0
    }
  }
  return out
}

/** 遮住的比例 */
export function maskCoverage(mask: Uint8Array): number {
  let n = 0
  for (let i = 0; i < mask.length; i += 1) n += mask[i] as number
  return mask.length ? n / mask.length : 0
}
