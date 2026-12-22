/**
 * intro3d-glass-cast.js —— 玻璃球组的摆法工具（导演在 intro3d-glass-acts.js 里用）：
 * - settle：平面类摆法（一层地面 / 一个竖直面 / 穹顶）在画面上不叠 —— 候选位置按顺序一个个收，
 *   在底座镜头和 cfg.cam 小动作两头的几个镜头位置上，这颗和已经收下的不叠（留缝）、不压到别的细杆，可选不挡人 / 片段面板；放不下先缩一点，还不行就不要；
 * - pack3d：空间里不穿插（星环、容器、行走两侧这些立体摆法：画面上前后挡是自然的，但两颗球不会穿进对方）；
 * - gravity：放进看不见的容器里的球一颗颗往下落，落在下面的球或地面上（堆起来）；
 * - dropY：从上面掉下来（硬地上的玻璃球：弹得很低）。
 */
import * as K from './intro3d-kit.js'

export const rr = (J, a, b) => a + (b - a) * J.rnd()

// ── 画面上不叠 ─────────────────────────────────────────────────────

/** 一颗球在画面上占的地方：圆 + 细杆那一段 + 底座 */
function footprint(J, it, pose) {
  const c = J.proj(it.x, it.y, it.z, pose)
  // dy：球会上下动 ±dy（波浪）—— 画面上占的是一条竖着的胶囊（球心上下 dy 那一段 + 半径）
  const f = { cx: c.sx, cy: c.sy, rad: it.r * c.k * 1.04, dy: (it.dy || 0) * c.k, seg: null, foot: null }
  if (it.mount === 'rod') {
    const a = J.proj(it.x, it.y - it.r, it.z, pose)
    const b = J.proj(it.x, J.floorY, it.z, pose)
    f.seg = { ax: a.sx, ay: a.sy, bx: b.sx, by: b.sy, w: Math.max(0.005, 0.012 * b.k) }
    if (J.floorOn) f.foot = { cx: b.sx, cy: b.sy, rad: K.clamp(it.r * 0.32, 0.045, 0.15) * b.k * 0.8 }
  }
  return f
}
function segDist(px, py, s) {
  const vx = s.bx - s.ax
  const vy = s.by - s.ay
  const L2 = vx * vx + vy * vy
  const t = L2 > 1e-12 ? K.clamp01(((px - s.ax) * vx + (py - s.ay) * vy) / L2) : 0
  return Math.hypot(px - (s.ax + vx * t), py - (s.ay + vy * t))
}
function clash(fa, fb, m) {
  const gy = Math.max(0, Math.abs(fa.cy - fb.cy) - fa.dy - fb.dy)
  if (Math.hypot(fa.cx - fb.cx, gy) < fa.rad + fb.rad + m) return true
  if (fb.seg && segDist(fa.cx, fa.cy, fb.seg) < fa.rad + fb.seg.w + m * 0.6) return true
  if (fa.seg && segDist(fb.cx, fb.cy, fa.seg) < fb.rad + fa.seg.w + m * 0.6) return true
  if (fb.foot && Math.hypot(fa.cx - fb.foot.cx, fa.cy - fb.foot.cy) < fa.rad + fb.foot.rad + m * 0.5) return true
  if (fa.foot && Math.hypot(fb.cx - fa.foot.cx, fb.cy - fa.foot.cy) < fb.rad + fa.foot.rad + m * 0.5) return true
  return false
}
/** 人 / 片段面板投到画面上（一组矩形） */
function midRects(J, pose) {
  if (!J.mid.on) return []
  const z = J.mid.rect.z
  return J.mid.worldBands().map((b) => {
    const p0 = J.proj(b.x0, b.y0, z, pose)
    const p1 = J.proj(b.x1, b.y1, z, pose)
    return { x0: Math.min(p0.sx, p1.sx), x1: Math.max(p0.sx, p1.sx), y0: Math.min(p0.sy, p1.sy), y1: Math.max(p0.sy, p1.sy) }
  })
}
const rectDist = (cx, cy, r) => Math.hypot(Math.max(r.x0 - cx, 0, cx - r.x1), Math.max(r.y0 - cy, 0, cy - r.y1))
function outOfFrame(J, f, m) {
  return Math.abs(f.cx) + f.rad > J.A - m || f.cy + f.dy + f.rad > 1 - m || f.cy - f.dy - f.rad < -1 + m
}
function resize(J, it, k) {
  const r = it.r * k
  const out = { ...it, r }
  if (it.mount === 'floor') out.y = J.restY('floor', r)
  return out
}
/**
 * 候选按顺序一个个收（into = 已经收下的，会接着往里加）。o：max 这一批最多几颗、margin 缝（画面高 = 2）、
 * avoidMid 不碰人 / 片段面板、frame:false 不管出不出画（单颗 it.edge 也不管）、shrink 放不下缩几次、poses 指定镜头位置
 */
export function settle(J, cands, o = {}) {
  const poses = o.poses || J.checkPoses()
  const m = o.margin ?? 0.03
  const out = o.into || []
  const fps = out.map((it) => poses.map((p) => footprint(J, it, p)))
  const prs = o.avoidMid && J.mid.on ? poses.map((p) => midRects(J, p)) : null
  let added = 0
  for (const c of cands) {
    if (o.max !== undefined && added >= o.max) break
    let it = { ...c }
    for (let k = 0; k <= (o.shrink ?? 1); k += 1) {
      const f = poses.map((p) => footprint(J, it, p))
      let bad = false
      for (let pi = 0; pi < poses.length && !bad; pi += 1) {
        const fa = f[pi]
        if (o.frame !== false && !it.edge && outOfFrame(J, fa, 0.02)) bad = true
        if (!bad && prs) for (const r of prs[pi]) if (rectDist(fa.cx, fa.cy, r) < fa.rad + m) bad = true
        for (let j = 0; j < fps.length && !bad; j += 1) if (clash(fa, fps[j][pi], m)) bad = true
      }
      if (!bad) {
        out.push(it)
        fps.push(f)
        added += 1
        break
      }
      it = resize(J, it, 0.86)
    }
  }
  return out
}

// ── 空间里不穿插 ─────────────────────────────────────────────────────

/** 候选（{ x, y, z, r }，在同一个坐标系里）按顺序收：和已经收下的球心距离 ≥ 两个半径之和 × (1 + gap) */
export function pack3d(cands, o = {}) {
  const gap = o.gap ?? 0.06
  const out = o.into ? o.into.slice() : []
  const base = out.length
  for (const c of cands) {
    if (o.max !== undefined && out.length - base >= o.max) break
    let ok = true
    for (const p of out) {
      const need = (p.r + c.r) * (1 + gap)
      const dx = p.x - c.x
      const dy = p.y - c.y
      const dz = p.z - c.z
      if (dx * dx + dy * dy + dz * dz < need * need) {
        ok = false
        break
      }
    }
    if (ok) out.push(c)
  }
  return out.slice(base)
}

/**
 * 堆起来：按高度从下往上，每颗竖着往下落，落在已经落好的球（或 floor）上；inside(x, z, r) 管水平范围（容器的形状）
 * 返回落好的（落完超过 top 的不要）
 */
export function gravity(items, floor, top, gap = 0.02) {
  const sorted = items.slice().sort((a, b) => a.y - b.y)
  const done = []
  for (const it of sorted) {
    let y = floor + it.r
    for (const p of done) {
      const dx = p.x - it.x
      const dz = p.z - it.z
      const R = (p.r + it.r) * (1 + gap)
      const h2 = R * R - dx * dx - dz * dz
      if (h2 > 0) y = Math.max(y, p.y + Math.sqrt(h2))
    }
    if (y + it.r > top + 1e-3) continue
    done.push({ ...it, y })
  }
  return done
}

/** 落下来的高度：前 72% 加速落下，再弹两下（硬地上的玻璃球：弹得很低） */
export function dropY(e, H = 1.8) {
  if (e <= 0) return H
  if (e < 0.72) {
    const u = e / 0.72
    return H * (1 - u * u)
  }
  if (e < 0.88) return 0.06 * Math.sin(((e - 0.72) / 0.16) * Math.PI)
  if (e < 0.97) return 0.018 * Math.sin(((e - 0.88) / 0.09) * Math.PI)
  return 0
}

/** 球上的素材：one 每颗同一段 / multi 每颗一段（轮着用）/ mosaic 拼成一整幅 / eyes 同一段只取 focus 附近 / local 折射自己身后一整张（倒着） */
export function dress(J, balls, mode, o = {}) {
  const list = J.ballClips
  if (!list.length || !mode || mode === 'none') return
  balls.forEach((b, i) => {
    const m = list[mode === 'multi' ? i % list.length : 0]
    if (mode === 'local') b.setLocal(m, 1.45, Number(J.cfg.zoom) || 0.72)
    else b.setMask(m, { mosaic: mode === 'mosaic', zoom: mode === 'eyes' ? Number(J.cfg.zoom) || 0.6 : Number(J.cfg.zoom) || 1, rad: o.rad, feather: o.feather })
  })
}
