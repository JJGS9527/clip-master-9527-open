/**
 * intro3d-mahjong-solo.js —— 麻将组里「一张 / 几张牌」的动作（导演）：
 * walk 单牌走格（平移 / 翻滚 / 跳格 / 旋转 / 弹出 / 提起 / 抛起，一排 / 一列 / 蛇形 / 之字 / 斜下 / 绕圈 / 长廊）、train 推牌前进、stamp 盖章、
 * trail 拖影、dragon 一条龙、flip / spin / air 翻牌 / 陀螺 / 空翻换面、shell 三张猜牌、circle 圆阵翻牌、pong 碰杠、wind 四风开门。
 *
 * 每个导演只由时间决定（update(t) 随便跳着画），接口见 intro3d-mahjong.js 文件头。
 * 「走一格露出一个素材」的规矩：素材格在牌离开那一格的那一刻才出现（那一刻它正好被牌盖着），所以看起来就是牌底下的地面变成了素材。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'
import * as T from './intro3d-mahjong-tiles.js'

const V3 = THREE.Vector3
const MOVES = new Set(['slide', 'roll', 'hop', 'spin', 'flick', 'lift', 'coin'])
/** 牌高（[横屏, 竖屏]），画面高 = 2 */
const WALK_SIZE = { big: [0.86, 0.62], mid: [0.64, 0.48], small: [0.48, 0.36] }
const TURN_SIZE = { big: [1.25, 0.8], mid: [1.0, 0.64], small: [0.76, 0.5] }
const RING = { 4: [2, 2], 6: [3, 2], 8: [3, 3], 10: [4, 3], 12: [4, 4] }

export function sizeOf(J, tbl, fallback = 'mid') {
  const row = tbl[J.cfg.size] || tbl[fallback]
  return J.portrait ? row[1] : row[0]
}

/** 第 k 轮在 t 走到哪（-1 = 还没开始；0..1 = 动作中；>1 = 做完了） */
export function roundAt(marks, t) {
  for (let k = marks.length - 1; k >= 0; k -= 1) {
    const m = marks[k]
    if (t >= m.at) return { k, u: t >= m.end ? 2 : (t - m.at) / Math.max(1e-6, m.end - m.at) }
  }
  return { k: -1, u: 0 }
}

/** 格子坐标（以「一步」为单位）：row / col / snake / zigzag / diag / ring / track；竖屏时横排换竖排 */
export function slotGrid(path, S, vert) {
  const out = []
  if (path === 'snake') {
    const c = Math.ceil(S / 2)
    for (let i = 0; i < S; i += 1) {
      const r = Math.floor(i / c)
      const j = i % c
      const cc = r % 2 ? c - 1 - j : j
      out.push(vert ? [r, -cc] : [cc, -r])
    }
  } else if (path === 'zigzag') {
    for (let i = 0; i < S; i += 1) out.push(vert ? [i % 2 ? 0.5 : -0.5, -i * 0.82] : [i * 0.82, i % 2 ? -0.5 : 0.5])
  } else if (path === 'diag') {
    for (let i = 0; i < S; i += 1) out.push(vert ? [i * 0.55, -i] : [i, -i * 0.55])
  } else if (path === 'ring') {
    const [c0, r0] = RING[S] || [3, 3]
    const c = vert ? r0 : c0
    const r = vert ? c0 : r0
    const cells = []
    for (let x = 0; x < c; x += 1) cells.push([x, 0])
    for (let y = 1; y < r; y += 1) cells.push([c - 1, -y])
    for (let x = c - 2; x >= 0; x -= 1) cells.push([x, -(r - 1)])
    for (let y = r - 2; y >= 1; y -= 1) cells.push([0, -y])
    for (let i = 0; i < S; i += 1) out.push(cells[i % cells.length])
  } else if (path === 'col' || vert) {
    for (let i = 0; i < S; i += 1) out.push([0, -i])
  } else {
    for (let i = 0; i < S; i += 1) out.push([i, 0])
  }
  return out
}

const spanOf = (g, k) => Math.max(...g.map((c) => c[k])) - Math.min(...g.map((c) => c[k]))
const midOf = (g, k) => (Math.max(...g.map((c) => c[k])) + Math.min(...g.map((c) => c[k]))) / 2

/**
 * 一串格子的排法：先按牌高算步距，整条路线放不进画面就缩牌（缩到 0.6 以下就不缩了，改成镜头跟着走）。
 * unit(th) → { px, py }（x / y 方向一步多远）。返回 { TH, P（格子中心）, track, bbox }
 */
export function layoutSlots(J, grid, TH0, unit, forceTrack) {
  const { A } = J
  let TH = TH0
  let u = unit(TH)
  const bw = spanOf(grid, 0) * u.px + TH * 0.75
  const bh = spanOf(grid, 1) * u.py + TH
  const fit = Math.min(1, (2 * A * 0.86) / bw, 1.62 / bh)
  const track = forceTrack || fit < 0.6
  if (!track) {
    TH *= fit
    u = unit(TH)
  } else {
    // 跟拍：沿着走的方向画面里至少放得下「刚露出来的那格 + 牌 + 一点余量」（竖着走的横屏要缩牌）
    const vert = spanOf(grid, 1) * u.py > spanOf(grid, 0) * u.px
    const f2 = vert ? Math.min(1, 1.56 / (1.3 * u.py + TH)) : Math.min(1, (2 * A * 0.9) / (1.3 * u.px + TH * 0.75))
    TH *= f2
    u = unit(TH)
  }
  const cx = midOf(grid, 0)
  const cy = midOf(grid, 1)
  const P = grid.map(([ix, iy]) => new V3((ix - cx) * u.px, (iy - cy) * u.py, 0))
  const xs = P.map((p) => p.x)
  const ys = P.map((p) => p.y)
  const bbox = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  return { TH, P, track, bbox, u }
}

/**
 * 镜头跟着走：第 k 轮的落点 anchors[k]（刚露出来的素材格和牌的中间），每一轮动作时跟着牌一起挪过去（稍微晚一点、停得软一点），
 * 刚露出来的素材和牌都在画面里；两头夹住别露出路线外的空台呢。
 */
export function trackFrame(J, anchors, marks, bbox, TW, TH) {
  const { A } = J
  return (t) => {
    let x = anchors[0].x
    let y = anchors[0].y
    for (let k = 1; k < anchors.length; k += 1) {
      const m = marks[k]
      if (!m || t <= m.at) break
      const e = K.easeInOut(K.seg(t, m.at + 0.04, m.end + (m.hold - m.end) * 0.35))
      x = K.lerp(anchors[k - 1].x, anchors[k].x, e)
      y = K.lerp(anchors[k - 1].y, anchors[k].y, e)
    }
    // 余量要算上透视（牌面比台呢高一个牌厚，看起来更大）和推近的那一下
    const m = 0.42
    if (bbox.x1 - bbox.x0 + TW > 2 * A - 2 * m) x = K.clamp(x, bbox.x0 - TW / 2 - m + A, bbox.x1 + TW / 2 + m - A)
    else x = (bbox.x0 + bbox.x1) / 2
    if (bbox.y1 - bbox.y0 + TH > 2 - 2 * m) y = K.clamp(y, bbox.y0 - TH / 2 - m + 1, bbox.y1 + TH / 2 + m - 1)
    else y = (bbox.y0 + bbox.y1) / 2
    return { x, y, s: 1 }
  }
}

// ── walk：单牌走格 ─────────────────────────────────────────────────

function dirWalk(J) {
  const { scene, portrait, cfg, marks, mediaOf } = J
  const move = MOVES.has(String(cfg.move)) ? String(cfg.move) : 'slide'
  let path = String(cfg.path || 'row')
  const roll = move === 'roll'
  if (roll && !['row', 'col', 'snake', 'track'].includes(path)) path = 'row'
  const n = marks.length
  const S = n + 1
  const grid = slotGrid(path === 'track' ? 'row' : path, S, portrait)
  // 翻滚一步正好是「牌宽 + 牌厚」（沿着棱翻两下：先立起来，再倒下去）；其余一步 = 牌宽 + 一点缝
  const unit = (th) => {
    const tw = th * 0.75
    const tt = th * 0.52
    return roll ? { px: tw + tt, py: th + tt } : { px: tw * 1.14, py: th + tw * 0.14 }
  }
  const L = layoutSlots(J, grid, sizeOf(J, WALK_SIZE, 'big'), unit, path === 'track' || cfg.cam === 'track')
  const kit = T.makeKit(L.TH, cfg.back, J.seed)
  const { TT, TH } = kit
  const P = L.P
  const dirs = []
  const Qr = [T.Q0.clone()]
  for (let i = 0; i < n; i += 1) {
    const d = new V3().subVectors(P[i + 1], P[i])
    d.z = 0
    d.normalize()
    dirs.push(d)
    const axis = new V3(-d.y, d.x, 0)
    Qr.push(roll ? T.qAxis(axis, Math.PI).multiply(Qr[i]) : Qr[i].clone())
  }
  const rest = P.map((p, i) => T.pose(p.x, p.y, TT / 2, Qr[i]))
  const tile = T.makeTile(kit, scene, T.singleGlyph(String(cfg.glyph)))
  tile.exitDir = dirs[n - 1] || new V3(1, 0, 0)
  const wins = []
  for (let k = 0; k < n; k += 1) wins.push(T.makeWindow(scene, mediaOf(k), P[k].x, P[k].y, kit.TW * 0.93, kit.TH * 0.93))

  const tmp = T.pose()
  const pv = new V3()
  function movePose(k, u, out) {
    const a = rest[k]
    const b = rest[k + 1]
    const d = dirs[k]
    const axis = new V3(-d.y, d.x, 0)
    const sg = k % 2 ? -1 : 1
    if (move === 'roll') {
      const th = Math.PI * K.easeInOut(u)
      const ext = T.extentAlong(kit, a.q, d)
      pv.set(a.p.x + d.x * ext, a.p.y + d.y * ext, 0)
      if (th <= Math.PI / 2) T.rotAbout(a, axis, pv, th, out)
      else {
        T.rotAbout(a, axis, pv, Math.PI / 2, tmp)
        pv.x += d.x * TT
        pv.y += d.y * TT
        T.rotAbout(tmp, axis, pv, th - Math.PI / 2, out)
      }
      return out
    }
    if (move === 'hop') {
      out.p.lerpVectors(a.p, b.p, K.smooth(u))
      out.p.z = TT / 2 + 0.55 * TH * 4 * u * (1 - u)
      // 转角用 smooth（峰值角速度低一些，30 帧下不会一帧转过去一大截）
      out.q.copy(a.q).premultiply(T.qAxis(axis, Math.PI * 2 * K.smooth(u)))
      return out
    }
    if (move === 'spin') {
      out.p.lerpVectors(a.p, b.p, K.easeInOut(u))
      out.p.z = TT / 2 + 0.03 * TH * K.bump(u)
      out.q.copy(a.q).premultiply(T.qAxis(T.AZ, Math.PI * 2 * K.smooth(u) * sg))
      return out
    }
    if (move === 'flick') {
      const e = K.easeOutBack(K.seg(u, 0, 0.92), 2.2)
      out.p.lerpVectors(a.p, b.p, e)
      out.p.z = TT / 2
      out.q.copy(a.q).premultiply(T.qAxis(T.AZ, 0.2 * sg * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (1 - u)))
      return out
    }
    if (move === 'lift') {
      const H = 0.42 * TH
      const up = K.easeOut(K.seg(u, 0, 0.3))
      const fall = K.seg(u, 0.66, 1)
      const e = K.seg(u, 0.14, 0.74)
      out.p.lerpVectors(a.p, b.p, K.easeInOut(e))
      out.p.z = TT / 2 + H * (u < 0.66 ? up : 1 - K.easeOutBounce(fall))
      out.q.copy(a.q).premultiply(T.qAxis(axis, -0.16 * K.bump(e)))
      return out
    }
    if (move === 'coin') {
      const Hc = portrait ? 0.95 : 1.3
      out.p.lerpVectors(a.p, b.p, K.easeInOut(u))
      out.p.z = TT / 2 + Hc * 4 * u * (1 - u)
      out.q.copy(a.q).premultiply(T.qAxis(d, Math.PI * 2 * K.smooth(u)))
      return out
    }
    // slide：推过去（中间轻轻偏一点角度，像手推的）
    out.p.lerpVectors(a.p, b.p, K.easeInOut(u))
    out.p.z = TT / 2
    out.q.copy(a.q).premultiply(T.qAxis(T.AZ, 0.035 * Math.sin(Math.PI * u) * sg))
    return out
  }
  const out = T.pose()
  function poseAt(t, o = out) {
    const { k, u } = roundAt(marks, t)
    if (k < 0) return T.copyPose(o, rest[0])
    if (u > 1) return T.copyPose(o, rest[k + 1])
    return movePose(k, u, o)
  }
  const anchors = marks.map((_, k) => new V3().addVectors(P[k], P[k + 1]).multiplyScalar(0.5))
  const frame = L.track ? trackFrame(J, anchors, marks, L.bbox, kit.TW, kit.TH) : () => ({ x: 0, y: 0, s: 1 })
  return {
    tiles: [tile],
    kit,
    // 跟拍时镜头底座已经对着刚露出来的格子，推近只推、不再往格子那边偏（偏了牌会出画）
    pulses: marks.map((m, k) => ({ t: m.at + (m.end - m.at) * 0.55, x: P[k].x, y: P[k].y, amp: L.track ? 0.07 : 0.1, shift: L.track ? 0 : 0.3 })),
    final: { kind: 'window', win: wins[n - 1], m: mediaOf(n - 1) },
    frame,
    update(t) {
      poseAt(t)
      T.applyPose(tile, kit, out)
      for (let k = 0; k < n; k += 1) wins[k].visible = t >= marks[k].at
    }
  }
}

// ── train：一串牌推着走 ────────────────────────────────────────────

function dirTrain(J) {
  const { scene, portrait, cfg, marks, mediaOf, rnd } = J
  const Lc = 3
  const n = marks.length
  const S = n + Lc
  const path = portrait || cfg.path === 'col' ? 'col' : 'row'
  const grid = slotGrid(path, S, portrait)
  const unit = (th) => ({ px: th * 0.75 * 1.1, py: th + th * 0.075 })
  const L = layoutSlots(J, grid, sizeOf(J, WALK_SIZE, 'mid'), unit, cfg.cam === 'track')
  const kit = T.makeKit(L.TH, cfg.back, J.seed)
  const P = L.P
  const d = new V3().subVectors(P[1], P[0]).normalize()
  const gls = T.glyphList(String(cfg.glyph || 'wan'), Lc, rnd)
  const tiles = gls.map((gl) => {
    const tl = T.makeTile(kit, scene, gl)
    tl.exitDir = d
    return tl
  })
  const wins = []
  for (let k = 0; k < n; k += 1) wins.push(T.makeWindow(scene, mediaOf(k), P[k].x, P[k].y, kit.TW * 0.93, kit.TH * 0.93))
  const tmp = T.pose()
  function posOf(j, t, o) {
    const { k, u } = roundAt(marks, t)
    const done = k < 0 ? 0 : u > 1 ? k + 1 : k
    let a = P[j + done]
    let p = a
    if (k >= 0 && u <= 1) {
      // 车头先动、车尾跟上（不会穿进前一张）
      const lag = (Lc - 1 - j) * 0.06
      const e = K.easeInOut(K.seg(u, lag, 0.82 + lag))
      a = P[j + k]
      p = new V3().lerpVectors(a, P[j + k + 1], e)
      o.q.copy(T.qAxis(T.AZ, 0.03 * K.bump(e) * (j % 2 ? 1 : -1)))
    } else o.q.identity()
    o.p.set(p.x, p.y, kit.TT / 2)
    return o
  }
  // 跟拍：刚露出来的素材格和车尾那张的中间
  const anchors = marks.map((_, k) => new V3().addVectors(P[k], P[k + 1]).multiplyScalar(0.5))
  const frame = L.track ? trackFrame(J, anchors, marks, L.bbox, kit.TW, kit.TH) : () => ({ x: 0, y: 0, s: 1 })
  return {
    tiles,
    kit,
    pulses: marks.map((m, k) => ({ t: m.at + (m.end - m.at) * 0.6, x: P[k].x, y: P[k].y, amp: L.track ? 0.07 : 0.09, shift: L.track ? 0 : 0.3 })),
    final: { kind: 'window', win: wins[n - 1], m: mediaOf(n - 1) },
    frame,
    update(t) {
      tiles.forEach((tl, j) => T.applyPose(tl, kit, posOf(j, t, tmp)))
      for (let k = 0; k < n; k += 1) wins[k].visible = t >= marks[k].at
    }
  }
}

// ── stamp：盖章 ────────────────────────────────────────────────────

function dirStamp(J) {
  const { scene, portrait, cfg, marks, mediaOf } = J
  const n = marks.length
  const c = portrait ? Math.min(n, 2) : Math.min(n, 3)
  const grid = []
  for (let i = 0; i < n; i += 1) {
    const r = Math.floor(i / c)
    const j = i % c
    grid.push([r % 2 ? c - 1 - j : j, -r])
  }
  const unit = (th) => ({ px: th * 0.75 * 1.34, py: th * 1.2 })
  const L = layoutSlots(J, grid, sizeOf(J, WALK_SIZE, 'mid'), unit, false)
  const kit = T.makeKit(L.TH, cfg.back, J.seed)
  const { TT, TH } = kit
  const P = L.P
  const Hs = 0.55 * TH
  const start = new V3(P[0].x - L.u.px * 0.7, P[0].y + L.u.py * 0.4, 0)
  const tile = T.makeTile(kit, scene, T.singleGlyph(String(cfg.glyph)))
  tile.exitDir = new V3(0.55, 0.85, 0).normalize()
  const wins = []
  for (let k = 0; k < n; k += 1) wins.push(T.makeWindow(scene, mediaOf(k), P[k].x, P[k].y, kit.TW * 0.93, kit.TH * 0.93))
  const pressAt = marks.map((m) => m.at + (m.end - m.at) * 0.68)
  const out = T.pose()
  function poseAt(t) {
    const { k, u } = roundAt(marks, t)
    const bob = 0.012 * Math.sin(t * 2.2)
    out.q.copy(T.QD)
    if (k < 0) {
      out.p.set(start.x, start.y, TT / 2 + Hs + bob)
      return out
    }
    const to = P[k]
    if (u > 1) {
      out.p.set(to.x, to.y, TT / 2 + Hs + bob)
      return out
    }
    const from = k ? P[k - 1] : start
    if (u < 0.55) {
      const e = K.easeInOut(u / 0.55)
      out.p.lerpVectors(from, to, e)
      out.p.z = TT / 2 + Hs + 0.1 * TH * K.bump(e)
      const d = new V3().subVectors(to, from)
      d.z = 0
      if (d.lengthSq() > 1e-8) {
        d.normalize()
        out.q.premultiply(T.qAxis(new V3(-d.y, d.x, 0), 0.14 * K.bump(e)))
      }
      return out
    }
    out.p.set(to.x, to.y, 0)
    if (u < 0.68) out.p.z = TT / 2 + Hs * (1 - K.easeIn((u - 0.55) / 0.13))
    else if (u < 0.74) out.p.z = TT / 2
    else out.p.z = TT / 2 + Hs * K.easeOut((u - 0.74) / 0.26)
    return out
  }
  return {
    tiles: [tile],
    kit,
    pulses: pressAt.map((t, k) => ({ t, x: P[k].x, y: P[k].y, amp: 0.11 })),
    final: { kind: 'window', win: wins[n - 1], m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      T.applyPose(tile, kit, poseAt(t))
      for (let k = 0; k < n; k += 1) {
        const on = t >= pressAt[k]
        wins[k].visible = on
        // 盖下去那一下：素材格微微一胀再收回
        const s = on ? 1 + 0.06 * (1 - K.easeOut(K.seg(t, pressAt[k], pressAt[k] + 0.22))) : 1
        wins[k].mesh.scale.set(s, s, 1)
      }
    }
  }
}

// ── trail / dragon：扫过的地方露出整屏素材 ──────────────────────────

/** 来回扫的几条横带：偶数轮从上往下、奇数轮从下往上，每条方向交替（上一轮在哪结束，下一轮就从哪接着走） */
function passes(rows, k) {
  const lastDir0 = (rows - 1) % 2 === 0 ? 1 : -1
  const out = []
  for (let i = 0; i < rows; i += 1) {
    if (k % 2 === 0) out.push({ r: i, d: i % 2 === 0 ? 1 : -1 })
    else out.push({ r: rows - 1 - i, d: i % 2 === 0 ? -lastDir0 : lastDir0 })
  }
  return out
}

/** 路线：横着的直线段 + 拐弯（turn = 'line' 竖直下移 / 'arc' 半圆掉头，都在画面外），按弧长取位置和切线，两头可以往外延长 */
function sweepPath(rows, k, X0, band, turn) {
  const yOf = (r) => 1 - band * (r + 0.5)
  const ps = passes(rows, k)
  const segs = []
  ps.forEach((p, i) => {
    const y = yOf(p.r)
    segs.push({ type: 'line', x0: -p.d * X0, y0: y, x1: p.d * X0, y1: y, len: 2 * X0, pass: i, d: p.d, row: p.r })
    if (i < ps.length - 1) {
      const y2 = yOf(ps[i + 1].r)
      if (turn === 'arc') {
        const cy = (y + y2) / 2
        const a0 = y > y2 ? Math.PI / 2 : -Math.PI / 2
        const da = p.d > 0 ? (a0 > 0 ? -Math.PI : Math.PI) : a0 > 0 ? Math.PI : -Math.PI
        segs.push({ type: 'arc', cx: p.d * X0, cy, r: band / 2, a0, da, len: (Math.PI * band) / 2, pass: -1 })
      } else segs.push({ type: 'line', x0: p.d * X0, y0: y, x1: p.d * X0, y1: y2, len: band, pass: -1 })
    }
  })
  let total = 0
  for (const s of segs) {
    s.s0 = total
    total += s.len
  }
  const lineAt = (s, u) => ({ x: K.lerp(s.x0, s.x1, u), y: K.lerp(s.y0, s.y1, u), tx: (s.x1 - s.x0) / s.len, ty: (s.y1 - s.y0) / s.len })
  function at(sv) {
    if (sv <= 0) {
      const s = segs[0]
      const q = lineAt(s, 0)
      return { x: q.x + q.tx * sv, y: q.y + q.ty * sv, tx: q.tx, ty: q.ty, seg: -1 }
    }
    if (sv >= total) {
      const s = segs[segs.length - 1]
      const q = lineAt(s, 1)
      return { x: q.x + q.tx * (sv - total), y: q.y + q.ty * (sv - total), tx: q.tx, ty: q.ty, seg: segs.length }
    }
    for (let i = 0; i < segs.length; i += 1) {
      const s = segs[i]
      if (sv <= s.s0 + s.len) {
        const u = (sv - s.s0) / s.len
        if (s.type === 'line') return { ...lineAt(s, u), seg: i }
        const a = s.a0 + s.da * u
        const sg = Math.sign(s.da)
        return { x: s.cx + s.r * Math.cos(a), y: s.cy + s.r * Math.sin(a), tx: -Math.sin(a) * sg, ty: Math.cos(a) * sg, seg: i }
      }
    }
    return at(total)
  }
  return { segs, total, at, yOf }
}

/** 遮罩：头走到 sv 时，走过的横带（从这条带的起点到头的位置）涂白；start0 = 第一条带从哪儿开始算（拖影开场牌在画面里） */
function drawMask(g, MW, MH, A, band, path, sv, start0, fillK) {
  g.filter = 'none'
  g.fillStyle = '#000'
  g.fillRect(0, 0, MW, MH)
  g.filter = 'blur(2px)'
  g.fillStyle = '#fff'
  const X = (x) => ((x + A) / (2 * A)) * MW
  const Y = (y) => ((1 - y) / 2) * MH
  for (const s of path.segs) {
    if (s.type !== 'line' || s.pass < 0) continue
    if (sv <= s.s0) break
    const u = Math.min(1, (sv - s.s0) / s.len)
    let xa = s.x0
    if (s.pass === 0 && start0 !== null) xa = start0
    const xb = K.lerp(s.x0, s.x1, u)
    const lo = Math.max(-A - 0.05, Math.min(xa, xb))
    const hi = Math.min(A + 0.05, Math.max(xa, xb))
    if (hi <= lo) continue
    g.fillRect(X(lo), Y(s.y0 + band / 2) - 1, X(hi) - X(lo), Y(s.y0 - band / 2) - Y(s.y0 + band / 2) + 2)
  }
  if (fillK > 0) {
    g.filter = 'none'
    g.globalAlpha = fillK
    g.fillRect(0, 0, MW, MH)
    g.globalAlpha = 1
  }
}

function sweepLayers(J, n) {
  const { scene, A, portrait, mediaOf } = J
  const MW = portrait ? 360 : 640
  const MH = portrait ? 640 : 360
  const layers = []
  for (let k = 0; k < n; k += 1) {
    const c = K.mkCanvas(MW, MH)
    const g = c.getContext('2d')
    g.fillStyle = '#000'
    g.fillRect(0, 0, MW, MH)
    const tex = K.canvasTex(c, { color: false, mip: false })
    const win = T.makeWindow(scene, mediaOf(k), 0, 0, 2 * A, 2, { r: 0, halo: false, z: 0.0006 + k * 0.0004, alphaMap: tex })
    win.mesh.renderOrder = k
    win.visible = false
    layers.push({ c, g, tex, win, state: '' })
  }
  return { layers, MW, MH }
}

function dirSweepMask(J, dragon) {
  const { scene, A, portrait, cfg, marks, mediaOf } = J
  const n = marks.length
  const rows = portrait ? 4 : 3
  const band = 2 / rows
  const kit = T.makeKit(band * (dragon ? 0.9 : 0.94), cfg.back, J.seed)
  const N = dragon ? 9 : 1
  const spacing = kit.TW * 1.06
  const X0 = A + (dragon ? kit.TH * 0.75 : kit.TW * 0.75)
  const paths = marks.map((_, k) => sweepPath(rows, k, X0, band, dragon ? 'arc' : 'line'))
  const gls = dragon ? T.glyphList(String(cfg.glyph || 'tiao'), N, J.rnd) : [T.singleGlyph(String(cfg.glyph))]
  const tiles = gls.map((gl) => T.makeTile(kit, scene, gl))
  const { layers, MW, MH } = sweepLayers(J, n)
  // 拖影开场：牌一开始就在画面里（左上角），不是从画面外进来
  const s0 = dragon ? 0 : X0 - (A - kit.TW * 0.62)
  const headOf = (k, u) => {
    const P = paths[k]
    if (dragon) {
      const ue = u - (Math.sin(2 * Math.PI * u) / (2 * Math.PI)) * 0.5
      return -0.05 + (P.total + N * spacing + 0.3) * ue
    }
    const from = k === 0 ? s0 : 0
    return from + (P.total - from) * (0.5 - 0.5 * Math.cos(Math.PI * u))
  }
  const tmp = T.pose()
  function placeChain(k, sh, t) {
    const P = paths[k]
    tiles.forEach((tl, j) => {
      const sj = sh - j * spacing
      const q = P.at(sj)
      let x = q.x
      let y = q.y
      if (dragon) {
        const w = 0.03 * Math.sin(sj * 4.2 - t * 5)
        x += -q.ty * w
        y += q.tx * w
        tmp.q.setFromAxisAngle(T.AZ, Math.atan2(q.ty, q.tx))
      } else tmp.q.setFromAxisAngle(T.AZ, 0.03 * Math.sin(sj * 2.5))
      tmp.p.set(x, y, kit.TT / 2)
      T.applyPose(tl, kit, tmp)
    })
  }
  return {
    tiles,
    kit,
    pulses: marks.map((m) => ({ t: m.end - 0.1, x: 0, y: 0, amp: 0.06 })),
    final: { kind: 'ground', m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      const { k, u } = roundAt(marks, t)
      if (k < 0) placeChain(0, headOf(0, 0), t)
      else placeChain(k, headOf(k, Math.min(1, u)), t)
      layers.forEach((L, i) => {
        const on = k >= i
        L.win.visible = on
        if (!on) return
        const uu = i < k || u > 1 ? 1 : u
        const state = uu >= 1 ? 'full' : `p${uu.toFixed(4)}`
        if (state === L.state) return
        L.state = state
        const sv = uu >= 1 ? paths[i].total + 99 : headOf(i, uu)
        const fillK = dragon ? K.seg(uu, 0.86, 1) : K.seg(uu, 0.9, 1)
        drawMask(L.g, MW, MH, A, band, paths[i], sv, !dragon && i === 0 ? -(A - kit.TW * 0.62) - kit.TW / 2 : null, uu >= 1 ? 1 : fillK)
        L.tex.needsUpdate = true
      })
    }
  }
}

// ── flip / spin / air：一张大牌，牌面中间嵌素材，翻 / 转 / 抛一下换下一个 ───────────

/** 转得快的时候身后拖几张半透明的影子（30 帧下不至于一帧转过去一大截看着跳） */
function makeGhosts(J, kit, count, glyphs, m0) {
  const out = []
  const tr = (mat) => {
    const c = mat.clone()
    c.transparent = true
    c.depthWrite = false
    return c
  }
  for (let i = 0; i < count; i += 1) {
    const faces = glyphs.map((gl) => tr(kit.faceMat(gl)))
    // 牌身材质的分色在 onBeforeCompile 里，克隆带不过去：新建一份半透明的
    const bd = kit.newBodyMat({ transparent: true, depthWrite: false })
    const cover = new THREE.Vector4(1, 1, 0, 0)
    const im = T.mediaMaterial(m0, cover, { transparent: true })
    im.depthWrite = false
    const body = new THREE.Mesh(kit.geo, [faces[0], bd, bd])
    const inl = new THREE.Mesh(kit.inlayGeo, im)
    inl.position.z = kit.TT / 2 + 0.0012
    const g = new THREE.Group()
    g.add(body, inl)
    g.visible = false
    J.scene.add(g)
    out.push({
      g, body, faces, bd, im, cover, inl, setOpacity(a) {
        for (const m of [...faces, bd, im]) m.opacity = a
      }
    })
  }
  return out
}

function dirTurn(J, mode) {
  const { scene, cfg, marks, mediaOf, portrait } = J
  const n = marks.length
  const kit = T.makeKit(sizeOf(J, TURN_SIZE, 'big'), cfg.back, J.seed)
  const { TT, TH } = kit
  const g0 = T.singleGlyph(String(cfg.glyph))
  const tile = T.makeTile(kit, scene, g0)
  tile.addInlay(mediaOf(0), 'inlay')
  const FRAME = { t: 'frame' }
  const swapAt = marks.map((m) => m.at + (m.end - m.at) * 0.5)
  const ghosts = mode === 'spin' ? makeGhosts(J, kit, 4, [g0, FRAME], mediaOf(0)) : []
  const out = T.pose()
  const spinOf = (t) => {
    let phi = 0
    let w = 0
    marks.forEach((m, k) => {
      const d = m.end - m.at
      const u = K.clamp01((t - m.at) / d)
      phi += Math.PI * 4 * K.smooth(u) * (k % 2 ? -1 : 1)
      if (t > m.at && t < m.end) w = (Math.PI * 4 * 6 * u * (1 - u)) / d
    })
    return { phi, w }
  }
  function poseAt(t) {
    const { k, u } = roundAt(marks, t)
    const live = k >= 0 && u <= 1
    out.p.set(0, 0, TT / 2)
    if (mode === 'flip') {
      if (k < 0) out.q.copy(T.QD)
      else if (k === 0 && live) out.q.setFromAxisAngle(T.AY, Math.PI + Math.PI * K.easeInOut(u))
      else if (live) out.q.setFromAxisAngle(k % 2 ? T.AX : T.AY, Math.PI * 2 * K.easeInOut(u))
      else out.q.identity()
      if (live) out.p.z += 0.16 * TH * K.bump(u)
    } else if (mode === 'spin') {
      out.q.setFromAxisAngle(T.AZ, spinOf(t).phi)
      if (live) out.p.z += 0.05 * TH * K.bump(u)
    } else {
      // air：抛向镜头，在空中翻一圈（最高点那一刻背面朝镜头 → 换素材）
      if (live) {
        const Ha = portrait ? 0.75 : 1.05
        out.p.x = 0.1 * Math.sin(Math.PI * u) * (k % 2 ? -1 : 1)
        out.p.z = TT / 2 + Ha * 4 * u * (1 - u)
        out.q.setFromAxisAngle(T.AX, Math.PI * 2 * K.smooth(u)).multiply(T.qAxis(T.AY, 0.6 * Math.sin(2 * Math.PI * u)))
      } else out.q.identity()
    }
    return out
  }
  function mediaIdx(t) {
    let idx = mode === 'flip' ? 0 : -1
    for (let k = mode === 'flip' ? 1 : 0; k < n; k += 1) if (t >= swapAt[k]) idx = k
    return idx
  }
  return {
    tiles: [tile],
    kit,
    pulses: marks.map((m) => ({ t: m.end - 0.05, x: 0, y: 0, amp: 0.1 })),
    final: { kind: 'inlay', tile, kit, m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      T.applyPose(tile, kit, poseAt(t))
      const idx = mediaIdx(t)
      tile.setGlyph(idx < 0 ? g0 : FRAME)
      tile.showInlay(idx >= 0)
      if (idx >= 0) tile.setInlay(mediaOf(idx))
      if (ghosts.length) {
        const { phi, w } = spinOf(t)
        const speed = K.clamp01((w - 6) / 14)
        ghosts.forEach((gh, i) => {
          gh.g.visible = speed > 0.02
          if (!gh.g.visible) return
          gh.g.position.copy(tile.g.position)
          gh.g.position.z -= 0.001
          gh.g.quaternion.setFromAxisAngle(T.AZ, phi - Math.sign(w || 1) * (i + 1) * w * 0.006)
          gh.body.material = [gh.faces[idx < 0 ? 0 : 1], gh.bd, gh.bd]
          gh.inl.visible = idx >= 0
          if (idx >= 0) {
            T.setMediaOf(gh.im, tile.inlay.m)
            gh.cover.copy(tile.inlay.cover)
          }
          gh.setOpacity(0.32 * speed * (1 - i / ghosts.length))
        })
      }
    }
  }
}

// ── shell：三张牌猜牌 ──────────────────────────────────────────────

function dirShell(J) {
  const { scene, cfg, marks, mediaOf, rnd } = J
  const n = marks.length
  const kit = T.makeKit(sizeOf(J, { big: [0.95, 0.48], mid: [0.78, 0.4], small: [0.6, 0.32] }), cfg.back, J.seed)
  const { TT, TH, TW } = kit
  // 横屏三张横着排、竖屏竖着排（换位时从旁边绕过去）
  const vert = J.portrait
  const pitch = vert ? TH * 1.25 : TW * 1.5
  const xs = vert ? [pitch, 0, -pitch] : [-pitch, 0, pitch]
  const tiles = [0, 1, 2].map(() => {
    const tl = T.makeTile(kit, scene, { t: 'zhong' })
    tl.addInlay(mediaOf(0), 'inlay')
    return tl
  })
  const swaps = []
  const reveal = []
  const unflip = []
  const occ = [0, 1, 2]
  const pairs = [[0, 1], [1, 2], [0, 2]]
  marks.forEach((m, k) => {
    const d = m.end - m.at
    const sh0 = m.at + d * (k === 0 ? 0.02 : 0.18)
    const sh1 = m.at + d * 0.64
    for (let j = 0; j < 3; j += 1) {
      const t0 = sh0 + ((sh1 - sh0) * j) / 3
      const pr = pairs[Math.floor(rnd() * 3) % 3]
      swaps.push({ t0, t1: t0 + ((sh1 - sh0) / 3) * 0.94, a: pr[0], b: pr[1], ta: occ[pr[0]], tb: occ[pr[1]] })
      const x = occ[pr[0]]
      occ[pr[0]] = occ[pr[1]]
      occ[pr[1]] = x
    }
    const slot = Math.floor(rnd() * 3) % 3
    reveal.push({ k, t0: m.at + d * 0.7, t1: m.at + d * 0.94, slot, tile: occ[slot], assign: k > 0 ? m.at + d * 0.15 : -1 })
    if (k > 0) unflip.push({ t0: m.at, t1: m.at + d * 0.15, tile: reveal[k - 1].tile })
  })
  const out = T.pose()
  function poseOf(i, t) {
    let slot = i
    let x = xs[i]
    let y = 0
    for (const s of swaps) {
      if (s.ta !== i && s.tb !== i) continue
      if (t >= s.t1) {
        slot = s.ta === i ? s.b : s.a
        x = xs[slot]
        y = 0
        continue
      }
      if (t > s.t0) {
        const e = K.easeInOut((t - s.t0) / (s.t1 - s.t0))
        const to = s.ta === i ? s.b : s.a
        x = K.lerp(xs[slot], xs[to], e)
        y = (s.ta === i ? 1 : -1) * (vert ? 0.62 * TW : 0.42 * TH) * K.bump(e)
      }
      break
    }
    if (vert) out.p.set(y, x, TT / 2)
    else out.p.set(x, y, TT / 2)
    out.q.copy(T.QD)
    for (const r of reveal) {
      if (r.tile !== i || t < r.t0) continue
      const un = unflip.find((u) => u.tile === i && u.t0 >= r.t1 - 1e-6)
      if (t < r.t1) {
        const e = K.easeInOut((t - r.t0) / (r.t1 - r.t0))
        out.q.setFromAxisAngle(T.AY, Math.PI + Math.PI * e)
        out.p.z += 0.22 * TH * K.bump(e)
      } else if (!un || t < un.t0) out.q.identity()
      else if (t < un.t1) out.q.setFromAxisAngle(T.AY, Math.PI * K.easeInOut((t - un.t0) / (un.t1 - un.t0)))
    }
    return out
  }
  return {
    tiles,
    kit,
    pulses: reveal.map((r) => ({ t: r.t1 - 0.05, x: vert ? 0 : xs[r.slot], y: vert ? xs[r.slot] : 0, amp: 0.12 })),
    final: { kind: 'inlay', tile: tiles[reveal[n - 1].tile], kit, m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      tiles.forEach((tl, i) => {
        T.applyPose(tl, kit, poseOf(i, t))
        let mk = 0
        for (const r of reveal) if (r.tile === i && t >= r.assign) mk = r.k
        tl.setInlay(mediaOf(mk))
      })
    }
  }
}

// ── circle：一圈牌轮流翻开 ─────────────────────────────────────────

function dirCircle(J) {
  const { scene, cfg, marks, mediaOf, rnd, portrait, setupEnd, fin } = J
  const n = marks.length
  const N = K.clamp(Math.max(n, 6), 6, 12)
  const kit = T.makeKit(sizeOf(J, { big: [0.56, 0.36], mid: [0.46, 0.3], small: [0.36, 0.24] }), cfg.back, J.seed)
  const { TT, TH } = kit
  const R0 = Math.max(portrait ? 0.36 : 0.58, (N * kit.TW * 1.5) / (2 * Math.PI))
  const Rx = portrait ? R0 : R0 * 1.28
  const Ry = portrait ? R0 * 1.25 : R0
  const extra = T.glyphList('mix', N, rnd)
  const tiles = []
  for (let i = 0; i < N; i += 1) {
    const tl = T.makeTile(kit, scene, extra[i])
    if (i < n) tl.addInlay(mediaOf(i), 'inlay')
    tl.pile = { x: (rnd() - 0.5) * 0.22, y: (rnd() - 0.5) * 0.22, z: TT / 2 + (i % 3) * TT, yaw: (rnd() - 0.5) * 2.4 }
    tiles.push(tl)
  }
  const span = Math.max(0.3, setupEnd - 0.12)
  const ringAt = (i, t) => {
    const a = Math.PI / 2 - (i * 2 * Math.PI) / N - 0.14 * Math.min(t, fin.at)
    return { x: Rx * Math.cos(a), y: Ry * Math.sin(a) }
  }
  const out = T.pose()
  function poseOf(i, t) {
    const tl = tiles[i]
    const s0 = 0.06 + span * 0.35 * (i / N)
    const e = K.easeInOut(K.seg(t, s0, s0 + span * 0.65))
    const r = ringAt(i, t)
    out.p.set(K.lerp(tl.pile.x, r.x, e), K.lerp(tl.pile.y, r.y, e), K.lerp(tl.pile.z, TT / 2, e))
    out.q.copy(T.QD).premultiply(T.qAxis(T.AZ, tl.pile.yaw * (1 - e)))
    if (i < n) {
      const m = marks[i]
      if (t >= m.at) {
        const u = K.clamp01((t - m.at) / (m.end - m.at))
        out.q.setFromAxisAngle(T.AY, Math.PI + Math.PI * K.easeInOut(u))
        out.p.z += 0.25 * TH * K.bump(u)
      }
    }
    return out
  }
  return {
    tiles,
    kit,
    pulses: marks.map((m, k) => {
      const r = ringAt(k, m.end)
      return { t: m.end - 0.08, x: r.x, y: r.y, amp: 0.12 }
    }),
    final: { kind: 'inlay', tile: tiles[n - 1], kit, m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      tiles.forEach((tl, i) => T.applyPose(tl, kit, poseOf(i, t)))
    }
  }
}

// ── pong：碰（三张）/ 杠（四张） ────────────────────────────────────

function dirPong(J) {
  const { scene, cfg, marks, mediaOf, A } = J
  const n = marks.length
  const kit = T.makeKit(sizeOf(J, { big: [0.84, 0.32], mid: [0.72, 0.28], small: [0.56, 0.24] }), cfg.back, J.seed)
  const { TW, TH, TT } = kit
  const sets = [0, 1].map((si) => [0, 1, 2, 3].map(() => T.makeTile(kit, scene, si === 0 ? { t: 'zhong' } : { t: 'fa' })))
  const Nof = (k) => (k % 2 ? 4 : 3)
  const rowX = (N, j) => (j - (N - 1) / 2) * TW * 1.02
  const entry = (N, j) => (j === 0 ? [-1, 0] : j === N - 1 ? [1, 0] : j === 1 ? [0, -1] : [0, 1])
  const split = (N, j) => [(j - (N - 1) / 2) * TW * 0.12, (j % 2 ? -1 : 1) * TH * 1.18]
  const far = 2 * A + 1.4
  // 下一组牌进来时上一块素材淡出：材质一直开着透明（中途切 transparent 要重新编译）
  const wins = marks.map((m, k) => T.makeWindow(scene, mediaOf(k), 0, 0, Nof(k) * TW * 1.02 - TW * 0.05, TH * 0.95, { transparent: true }))
  const out = T.pose()
  function poseOf(si, j, t) {
    let k = -1
    for (let i = marks.length - 1; i >= 0; i -= 1) {
      if (i % 2 === si && t >= marks[i].at) {
        k = i
        break
      }
    }
    if (k < 0) return null
    const N = Nof(k)
    if (j >= N) return null
    const m = marks[k]
    const d = m.end - m.at
    const u = (t - m.at) / d
    const tx = rowX(N, j)
    const [ex, ey] = entry(N, j)
    const [sx, sy] = split(N, j)
    let x = tx
    let y = 0
    if (u < 0.38) {
      const e = 1 - K.easeOut5(u / 0.38)
      x += ex * far * e
      y += ey * far * e
    } else if (u >= 0.55) {
      const e = K.easeInOut(K.seg(u, 0.55, 0.95))
      x += sx * e
      y += sy * e
    }
    const nx = marks[k + 1]
    if (nx && t >= nx.at) {
      const v = K.easeIn(K.seg(t, nx.at, nx.at + (nx.end - nx.at) * 0.32))
      y += Math.sign(sy) * far * v
    }
    out.p.set(x, y, TT / 2)
    out.q.identity()
    return out
  }
  return {
    tiles: sets.flat(),
    kit,
    pulses: marks.map((m) => ({ t: m.at + (m.end - m.at) * 0.75, x: 0, y: 0, amp: 0.1 })),
    final: { kind: 'window', win: wins[n - 1], m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      sets.forEach((set, si) =>
        set.forEach((tl, j) => {
          const P = poseOf(si, j, t)
          tl.g.visible = Boolean(P)
          if (P) T.applyPose(tl, kit, P)
        })
      )
      wins.forEach((w, k) => {
        const m = marks[k]
        const on = t >= m.at + (m.end - m.at) * 0.38
        const nx = marks[k + 1]
        let op = 1
        if (nx) op = 1 - K.seg(t, nx.at + (nx.end - nx.at) * 0.2, nx.at + (nx.end - nx.at) * 0.38)
        w.visible = on && op > 0.001
        w.mat.opacity = op
      })
    }
  }
}

// ── wind：东南西北四张推开 ─────────────────────────────────────────

function dirWind(J) {
  const { scene, cfg, marks, mediaOf } = J
  const n = marks.length
  const kit = T.makeKit(sizeOf(J, { big: [0.82, 0.5], mid: [0.66, 0.42], small: [0.5, 0.32] }, 'big'), cfg.back, J.seed)
  const { TW, TH, TT } = kit
  const gp = TW * 0.04
  const cx = (TW + gp) / 2
  const cy = (TH + gp) / 2
  // 上北下南左西右东；按东南西北的顺序推开
  const cells = [
    { x: cx, y: cy, dx: 1, dy: 0, n: 0 },
    { x: cx, y: -cy, dx: 0, dy: -1, n: 1 },
    { x: -cx, y: -cy, dx: -1, dy: 0, n: 2 },
    { x: -cx, y: cy, dx: 0, dy: 1, n: 3 }
  ]
  const tiles = cells.map((c) => {
    const tl = T.makeTile(kit, scene, { t: 'feng', n: c.n })
    tl.exitDir = new V3(c.dx, c.dy, 0)
    return tl
  })
  const wins = cells.slice(0, n).map((c, k) => T.makeWindow(scene, mediaOf(k), c.x, c.y, TW * 0.93, TH * 0.93))
  const out = T.pose()
  return {
    tiles,
    kit,
    pulses: marks.map((m, k) => ({ t: m.at + (m.end - m.at) * 0.55, x: cells[k % 4].x, y: cells[k % 4].y, amp: 0.1 })),
    final: { kind: 'window', win: wins[n - 1], m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      cells.forEach((c, i) => {
        const m = marks[i]
        const dist = c.dx ? TW * 1.14 : TH * 1.12
        const e = m ? K.easeOutBack(K.seg(t, m.at, m.end), 1.2) : 0
        out.p.set(c.x + c.dx * dist * e, c.y + c.dy * dist * e, TT / 2)
        out.q.setFromAxisAngle(T.AZ, 0.04 * K.bump(K.seg(t, m ? m.at : 0, m ? m.end : 1)) * (i % 2 ? 1 : -1))
        T.applyPose(tiles[i], kit, out)
      })
      wins.forEach((w, k) => (w.visible = t >= marks[k].at))
    }
  }
}

export const SOLO = {
  walk: dirWalk,
  train: dirTrain,
  stamp: dirStamp,
  trail: (J) => dirSweepMask(J, false),
  dragon: (J) => dirSweepMask(J, true),
  flip: (J) => dirTurn(J, 'flip'),
  spin: (J) => dirTurn(J, 'spin'),
  air: (J) => dirTurn(J, 'air'),
  shell: dirShell,
  circle: dirCircle,
  pong: dirPong,
  wind: dirWind
}
