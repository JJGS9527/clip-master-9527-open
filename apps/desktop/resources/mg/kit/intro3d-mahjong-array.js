/**
 * intro3d-mahjong-array.js —— 麻将组里「很多张牌」的动作（导演）：
 * huarong 华容道、domino 多米诺、pushdown 推倒胡、mosaic 牌阵翻牌（斜着 / 涟漪 / 随机 / 一排排 / 螺旋）、shuffle 洗牌码牌、rain 落牌雨、
 * wall 牌墙开门（左右 / 上下 / 四角）、dice 掷骰开局、sweep 推牌转场、scatter 散牌揭幕。
 *
 * 拼图类（牌面 = 素材的一块）：每张牌的牌面嵌片取整幅素材里自己那一块（cover 子区域），所有牌共用素材那一张贴图；
 * 结尾铺满时先在牌阵上面盖一块整幅（接缝消失），再长到整屏。
 * 立着的牌（多米诺 / 推倒胡）= 平躺的牌绕自己格子下沿转 90°：牌面朝下方（朝打牌的人），往上（+y）倒下去正好平躺在格子里、牌面朝上。
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as K from './intro3d-kit.js'
import * as T from './intro3d-mahjong-tiles.js'
import { roundAt } from './intro3d-mahjong-solo.js'

const V3 = THREE.Vector3
/** 牌阵几列几行：[横屏, 竖屏] */
const GRID = { big: [[7, 3], [3, 4]], mid: [[9, 4], [4, 6]], fine: [[12, 5], [6, 8]] }

/** 网格：cols × rows 张牌放进画面（fill = 竖直方向占画面多少），gx / gy = 步距是牌宽 / 牌高的几倍（含缝） */
function gridLayout(J, cols, rows, gx, gy, fill) {
  const { A } = J
  const TH = Math.min((2 * fill) / (rows * gy), (2 * A * 0.86) / (cols * 0.75 * gx))
  const TW = TH * 0.75
  const px = TW * gx
  const py = TH * gy
  const cells = []
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) cells.push({ c, r, x: (c - (cols - 1) / 2) * px, y: ((rows - 1) / 2 - r) * py })
  }
  return { TH, TW, px, py, cells, cols, rows, bw: (cols - 1) * px + TW, bh: (rows - 1) * py + TH }
}

/** 翻牌的先后（0..1）：diag 左上到右下 / ripple 中心往外 / random / rows 一排排 / spiral 螺旋 */
function waveDelay(kind, cell, cols, rows, k, seed) {
  const cx = (cols - 1) / 2
  const cy = (rows - 1) / 2
  if (kind === 'ripple') return Math.hypot(cell.c - cx, (cell.r - cy) * 1.2) / Math.max(1e-6, Math.hypot(cx, cy * 1.2))
  if (kind === 'random') return K.hash(cell.c * 31 + cell.r * 7, k + 3, seed)
  if (kind === 'rows') return (cell.r / Math.max(1, rows - 1)) * 0.82 + (cell.c / Math.max(1, cols - 1)) * 0.18
  if (kind === 'spiral') {
    const a = (Math.atan2(cell.r - cy, cell.c - cx) + Math.PI) / (2 * Math.PI)
    const rr = Math.hypot(cell.c - cx, cell.r - cy) / Math.max(1e-6, Math.hypot(cx, cy))
    return K.clamp01(rr * 0.72 + a * 0.28)
  }
  return (cell.c + cell.r) / Math.max(1, cols + rows - 2)
}

// ── huarong：华容道 ────────────────────────────────────────────────

function dirHuarong(J) {
  const { scene, cfg, marks, mediaOf, portrait, rnd } = J
  const n = marks.length
  const [cols, rows] = portrait ? [3, 5] : [5, 3]
  const G = gridLayout(J, cols, rows, 1.06, 1.045, 0.8)
  const kit = T.makeKit(G.TH, cfg.back, J.seed)
  const count = cols * rows - 1
  let gls
  if (!cfg.glyph || cfg.glyph === 'mix') {
    gls = []
    for (let i = 1; i <= 9; i += 1) gls.push({ t: 'wan', n: i })
    for (let i = 0; i < 4; i += 1) gls.push({ t: 'feng', n: i })
    gls.push({ t: 'zhong' })
  } else gls = T.glyphList(String(cfg.glyph), count, rnd)
  const tiles = gls.slice(0, count).map((gl) => T.makeTile(kit, scene, gl))
  // 空位一步步挪：每次挑空位旁边一张（不走回头路）滑进空位
  const occ = []
  for (let i = 0; i < cols * rows; i += 1) occ.push(i < count ? i : -1)
  let gap = cols * rows - 1
  let prev = -1
  const moves = []
  for (let k = 0; k < n; k += 1) {
    const gc = gap % cols
    const gr = Math.floor(gap / cols)
    const nb = []
    if (gc > 0) nb.push(gap - 1)
    if (gc < cols - 1) nb.push(gap + 1)
    if (gr > 0) nb.push(gap - cols)
    if (gr < rows - 1) nb.push(gap + cols)
    const pool = nb.filter((x) => x !== prev)
    const from = pool[Math.floor(rnd() * pool.length) % pool.length]
    moves.push({ from, to: gap, tile: occ[from] })
    occ[gap] = occ[from]
    occ[from] = -1
    prev = gap
    gap = from
  }
  const wins = moves.map((mv, k) => T.makeWindow(scene, mediaOf(k), G.cells[mv.from].x, G.cells[mv.from].y, kit.TW * 0.93, kit.TH * 0.93))
  const out = T.pose()
  return {
    tiles,
    kit,
    pulses: moves.map((mv, k) => ({ t: marks[k].at + (marks[k].end - marks[k].at) * 0.6, x: G.cells[mv.from].x, y: G.cells[mv.from].y, amp: 0.1 })),
    final: { kind: 'window', win: wins[n - 1], m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      tiles.forEach((tl, i) => {
        let cell = i
        let x = G.cells[cell].x
        let y = G.cells[cell].y
        for (let k = 0; k < moves.length; k += 1) {
          const mv = moves[k]
          if (mv.tile !== i) continue
          const m = marks[k]
          if (t >= m.end) {
            cell = mv.to
            x = G.cells[cell].x
            y = G.cells[cell].y
          } else if (t > m.at) {
            const e = K.easeInOut((t - m.at) / (m.end - m.at))
            x = K.lerp(G.cells[mv.from].x, G.cells[mv.to].x, e)
            y = K.lerp(G.cells[mv.from].y, G.cells[mv.to].y, e)
          }
        }
        out.p.set(x, y, kit.TT / 2)
        out.q.identity()
        T.applyPose(tl, kit, out)
      })
      wins.forEach((w, k) => {
        const nx = marks[k + 1]
        w.visible = t >= marks[k].at && (!nx || t < nx.end)
      })
    }
  }
}

// ── 拼图类：domino / pushdown / mosaic / shuffle / rain ────────────

function dirGrid(J, mode) {
  const { scene, cfg, marks, mediaOf, portrait, rnd, seed, setupEnd, A } = J
  const n = marks.length
  const standing = mode === 'domino' || mode === 'pushdown'
  const [cols, rows] = mode === 'shuffle' ? (portrait ? [4, 7] : [7, 4]) : (GRID[cfg.grid] || GRID.mid)[portrait ? 1 : 0]
  const G = gridLayout(J, cols, rows, standing ? 1.04 : 1.03, standing ? 1.06 : 1.025, standing ? 0.74 : 0.84)
  // 立着的牌站在格子下沿下面一条（多占一个牌厚），整个牌阵往上挪半个牌厚居中
  const lift = standing ? G.TH * 0.26 : 0
  const kit = T.makeKit(G.TH, cfg.back, seed)
  const { TT, TH, capW, capH } = kit
  const cells = G.cells.map((c) => ({ ...c, y: c.y + lift }))
  const Gr = { x0: cells[0].x - capW / 2, y0: cells[cells.length - 1].y - capH / 2, w: (cols - 1) * G.px + capW, h: (rows - 1) * G.py + capH }
  Gr.x = Gr.x0 + Gr.w / 2
  Gr.y = Gr.y0 + Gr.h / 2
  const wave = String(cfg.wave || (standing ? 'rows' : 'diag'))
  const axis0 = wave === 'rows' ? T.AX : T.AY
  const QDn = T.qAxis(axis0, Math.PI)
  const tiles = cells.map((c) => {
    const tl = T.makeTile(kit, scene, { t: 'bai' })
    tl.addInlay(mediaOf(0), 'cap')
    tl.cell = c
    return tl
  })
  const subs = new Map()
  /** 第 i 张牌在第 k 个素材里是哪一块 */
  const subOf = (i, k) => {
    const key = `${i}|${k}`
    let v = subs.get(key)
    if (!v) {
      const c = cells[i]
      v = T.subCover(mediaOf(k), { x0: Gr.x0, y0: Gr.y0, w: Gr.w, h: Gr.h }, c.x - capW / 2, c.y - capH / 2, capW, capH)
      subs.set(key, v)
    }
    return v
  }
  // 多米诺：一条蛇形链（从最上一排开始，一排左到右、下一排右到左）
  const chain = new Array(cells.length)
  cells.forEach((c, i) => {
    chain[i] = c.r * cols + (c.r % 2 ? cols - 1 - c.c : c.c)
  })
  const delays = marks.map((_, k) => cells.map((c, i) => (mode === 'domino' && k === 0 ? chain[i] / Math.max(1, cells.length - 1) : waveDelay(k === 0 && standing ? 'rows' : wave, c, cols, rows, k, seed))))

  // 洗牌：四圈（两层错开）绕着中心搓，最后码成牌阵
  let swirl = null
  if (mode === 'shuffle') {
    const sc = portrait ? 0.48 : 1
    const ringsR = [0.35, 0.75, 1.15, 1.55].map((r) => r * sc)
    const ringsN = [3, 6, 9, 10]
    const list = []
    ringsN.forEach((cnt, ri) => {
      for (let j = 0; j < cnt; j += 1) list.push({ ri, a0: (j / cnt) * Math.PI * 2 + ri * 0.7, r: ringsR[ri], layer: ri % 2, w: (ri % 2 ? -1 : 1) * (1.7 - ri * 0.22) })
    })
    const sw = setupEnd * 0.66
    const posAt = (s, t) => {
      const te = Math.min(t, sw)
      const a = s.a0 + s.w * te * (1 - (0.22 * te) / Math.max(0.1, sw))
      return { x: Math.cos(a) * s.r * (portrait ? 1 : 1.15), y: Math.sin(a) * s.r * (portrait ? 1.35 : 0.62), a }
    }
    // 码牌时按角度配对格子（少交叉）
    const ang = (x, y) => Math.atan2(y, x)
    const order = list.map((s, i) => ({ i, a: ang(posAt(s, sw).x, posAt(s, sw).y) })).sort((p, q) => p.a - q.a)
    const cord = cells.map((c, i) => ({ i, a: ang(c.x, c.y) })).sort((p, q) => p.a - q.a)
    const cellOf = new Array(list.length)
    order.forEach((o, k) => {
      cellOf[o.i] = cord[k % cord.length].i
    })
    swirl = { list, sw, posAt, tileOf: new Array(cells.length) }
    cellOf.forEach((ci, si) => {
      swirl.tileOf[ci] = si
    })
  }

  // 落牌雨：每张牌在镜头外头的起点（越过画面边、比镜头低一点，落下来才进画）
  const sky = cells.map((c, i) => {
    const r0 = K.hash(i, seed, 61)
    let dx = c.x + (K.hash(i, seed, 62) - 0.5) * 0.3
    let dy = c.y + (K.hash(i, seed, 63) - 0.5) * 0.3
    const L = Math.hypot(dx, dy) || 1
    dx /= L
    dy /= L
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((K.hash(i, seed, 64) - 0.5) * 2.4, (K.hash(i, seed, 65) - 0.5) * 2.4, (K.hash(i, seed, 66) - 0.5) * 3))
    return { p: new V3(c.x + dx * (1.25 + r0), c.y + dy * (1.0 + r0), 2.3 + r0 * 0.5), q }
  })
  const rainWin = mode === 'rain' ? T.makeWindow(scene, mediaOf(Math.min(1, n - 1)), Gr.x, Gr.y, Gr.w, Gr.h, { r: Math.min(capW, capH) * 0.08 }) : null
  if (rainWin) rainWin.visible = false

  const out = T.pose()
  const lying = (i) => T.pose(cells[i].x, cells[i].y, TT / 2)
  const tmp = T.pose()
  /** 第 i 张在 t：返回 [姿态, 第几个素材, 看不看得见] */
  function tileAt(i, t) {
    const c = cells[i]
    const { k, u } = roundAt(marks, t)
    let mk = 0
    let vis = true
    T.copyPose(out, lying(i))
    if (mode === 'rain') {
      if (k < 0) return [out, 0, false]
      const kk = u > 1 ? k : k
      const local = u > 1 ? 1 : K.seg(u, delays[k][i] * 0.7, delays[k][i] * 0.7 + 0.3)
      if (kk % 2 === 0) {
        mk = kk
        if (local <= 0) return [out, mk, false]
        const e = local
        out.p.x = K.lerp(sky[i].p.x, c.x, K.easeOut(e))
        out.p.y = K.lerp(sky[i].p.y, c.y, K.easeOut(e))
        out.p.z = K.lerp(sky[i].p.z, TT / 2, K.easeIn(e)) + 0.05 * TH * K.bump(K.seg(e, 0.92, 1))
        out.q.slerpQuaternions(sky[i].q, T.Q0, K.easeOut(e))
        return [out, mk, true]
      }
      mk = kk - 1
      const fly = u > 1 ? 1 : K.seg(u, delays[k][i] * 0.5, delays[k][i] * 0.5 + 0.5)
      if (fly >= 1) return [out, mk, false]
      const e = K.easeIn(fly)
      const s = sky[(i * 7 + 3) % sky.length]
      out.p.x = K.lerp(c.x, c.x + (s.p.x - cells[(i * 7 + 3) % sky.length].x), e)
      out.p.y = K.lerp(c.y, c.y + (s.p.y - cells[(i * 7 + 3) % sky.length].y), e)
      out.p.z = K.lerp(TT / 2, s.p.z + 0.4, e)
      out.q.slerpQuaternions(T.Q0, s.q, e)
      return [out, mk, true]
    }
    if (mode === 'shuffle' && t < setupEnd) {
      const s = swirl.list[swirl.tileOf[i]]
      const p = swirl.posAt(s, t)
      const e = K.easeInOut(K.seg(t, swirl.sw, setupEnd - 0.05))
      const zs = TT / 2 + s.layer * TT * 1.02
      tmp.p.set(p.x, p.y, zs)
      tmp.q.copy(QDn).premultiply(T.qAxis(T.AZ, p.a + Math.PI / 2 + i * 0.37))
      const L = lying(i)
      L.q.copy(QDn)
      T.lerpPose(out, tmp, L, e)
      return [out, 0, true]
    }
    // 开场：立着（多米诺 / 推倒胡）或背面朝上
    const pivot = new V3(c.x, c.y - TH / 2, 0)
    if (k < 0) {
      if (standing) T.rotAbout(lying(i), T.AX, pivot, Math.PI / 2 - 0.012 * Math.sin(t * 3 + i), out)
      else out.q.copy(QDn)
      return [out, 0, true]
    }
    // 走到第 k 轮（之前的轮都做完了 → 牌面朝上，素材是上一轮换上的）
    mk = Math.max(0, k - 1)
    const d = delays[k][i]
    if (k === 0) {
      const local = u > 1 ? 1 : standing ? K.seg(u, d * (mode === 'domino' ? 0.78 : 0.6), d * (mode === 'domino' ? 0.78 : 0.6) + (mode === 'domino' ? 0.22 : 0.38)) : K.seg(u, d * 0.6, d * 0.6 + 0.4)
      mk = 0
      if (standing) {
        const fall = K.easeIn(K.seg(local, 0, 0.86))
        const reb = 0.07 * K.bump(K.seg(local, 0.86, 1))
        T.rotAbout(lying(i), T.AX, pivot, (Math.PI / 2) * (1 - fall) + reb, out)
      } else {
        out.q.setFromAxisAngle(axis0, Math.PI + Math.PI * K.easeInOut(local))
        out.p.z += 0.16 * TH * K.bump(local)
      }
      return [out, mk, true]
    }
    const local = u > 1 ? 1 : K.seg(u, d * 0.6, d * 0.6 + 0.4)
    const ax = standing || wave === 'rows' ? T.AX : T.AY
    out.q.setFromAxisAngle(ax, Math.PI * 2 * K.easeInOut(local))
    out.p.z += 0.16 * TH * K.bump(local)
    mk = local >= 0.5 ? k : k - 1
    return [out, mk, true]
  }
  const lastMosaic = mode !== 'rain' || (n - 1) % 2 === 0
  return {
    tiles,
    kit,
    pulses: marks.map((m) => ({ t: m.end - 0.05, x: Gr.x, y: Gr.y, amp: 0.07 })),
    final: lastMosaic ? { kind: 'mosaic', rect: Gr, z: TT + 0.004, m: mediaOf(n - 1) } : { kind: 'window', win: rainWin, m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      tiles.forEach((tl, i) => {
        const [P, mk, vis] = tileAt(i, t)
        tl.g.visible = vis
        if (!vis) return
        T.applyPose(tl, kit, P)
        tl.setInlay(mediaOf(mk), subOf(i, mk))
      })
      if (rainWin) {
        // 雨落满的那一刻底下换成下一轮（奇数轮）要露的素材
        let on = -1
        for (let k = 1; k < n; k += 2) if (t >= marks[k - 1].end) on = k
        rainWin.visible = on >= 0
        if (on >= 0 && rainWin.m !== mediaOf(on)) rainWin.setMedia(mediaOf(on))
      }
    }
  }
}

// ── wall / dice：牌墙开门（掷骰开局 = 先掷两颗骰子落到牌墙上，再带着骰子开门）─────────

const PIPS = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.25, 0.25], [0.5, 0.5], [0.75, 0.75]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  6: [[0.28, 0.22], [0.72, 0.22], [0.28, 0.5], [0.72, 0.5], [0.28, 0.78], [0.72, 0.78]]
}
function dieMaterials() {
  // BoxGeometry 的面顺序：+x −x +y −y +z −z；对面加起来是 7
  return [3, 4, 2, 5, 1, 6].map((v) => {
    const c = K.mkCanvas(160, 160)
    const g = K.ctx2d(c)
    g.fillStyle = '#f6f2e8'
    g.fillRect(0, 0, 160, 160)
    g.fillStyle = v === 1 || v === 4 ? '#c4161c' : '#1d1f2a'
    for (const [u, w] of PIPS[v]) {
      g.beginPath()
      g.arc(u * 160, w * 160, v === 1 ? 30 : 15, 0, K.TAU)
      g.fill()
    }
    return new THREE.MeshPhysicalMaterial({ map: K.canvasTex(c), roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 0.6 })
  })
}

function dirWall(J, dice) {
  const { scene, cfg, marks, mediaOf, portrait, rnd, A, setupEnd } = J
  const n = marks.length
  const split = ['h', 'v', 'quad'].includes(String(cfg.split)) ? String(cfg.split) : 'h'
  const [cols, rows] = portrait ? [4, 8] : [10, 4]
  const G = gridLayout(J, cols, rows, 1.012, 1.012, 0.8)
  const kit = T.makeKit(G.TH, cfg.back, J.seed)
  const { TT, TH } = kit
  const tiles = G.cells.map((c) => {
    const tl = T.makeTile(kit, scene, { t: 'bai' })
    const sx = c.c < cols / 2 ? -1 : 1
    const sy = c.r < rows / 2 ? 1 : -1
    tl.cell = c
    tl.side = split === 'h' ? [sx, 0] : split === 'v' ? [0, sy] : [sx, sy]
    tl.delay = split === 'h' ? (c.r / Math.max(1, rows - 1)) * 0.12 : split === 'v' ? (c.c / Math.max(1, cols - 1)) * 0.12 : ((c.r + c.c) / Math.max(1, rows + cols - 2)) * 0.12
    tl.jit = rnd() - 0.5
    return tl
  })
  const dist = [G.bw / 2 + 0.16, G.bh / 2 + 0.16]
  const win = T.makeWindow(scene, mediaOf(0), 0, 0, G.bw * 0.985, G.bh * 0.985, { r: Math.min(G.bw, G.bh) * 0.02 })
  const openOf = (t, delay) => {
    const { k, u } = roundAt(marks, t)
    if (k < 0) return 0
    if (u > 1) return 1
    if (k === 0) return K.easeInOut(K.seg(u, delay, delay + 0.86))
    if (u < 0.46) return 1 - K.easeInOut(K.seg(u, delay * 0.5, 0.42))
    return K.easeInOut(K.seg(u, 0.52 + delay * 0.5, 1))
  }
  const mediaAt = (t) => {
    const { k, u } = roundAt(marks, t)
    if (k <= 0) return 0
    return u >= 0.46 ? k : k - 1
  }

  // 骰子：从右上方掷下来落到牌墙上，再翻滚几下停稳
  const dies = []
  if (dice) {
    const ds = TH * 0.5
    const geo = new RoundedBoxGeometry(ds, ds, ds, 4, ds * 0.14)
    const mats = dieMaterials()
    const targets = split === 'v' ? [[-0.12 * G.bw, 0.22 * G.bh], [0.14 * G.bw, -0.2 * G.bh]] : split === 'quad' ? [[-0.22 * G.bw, 0.2 * G.bh], [0.22 * G.bw, -0.22 * G.bh]] : [[-0.2 * G.bw, 0.16 * G.bh], [0.18 * G.bw, -0.12 * G.bh]]
    targets.forEach(([tx, ty], j) => {
      const mesh = new THREE.Mesh(geo, mats)
      mesh.castShadow = true
      mesh.receiveShadow = true
      scene.add(mesh)
      const steps = 3 + j
      const zc = TT + ds / 2
      const land = T.pose(tx + steps * ds, ty, zc, new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.floor(rnd() * 4) * Math.PI) / 2, (Math.floor(rnd() * 4) * Math.PI) / 2, (Math.floor(rnd() * 4) * Math.PI) / 2)))
      const start = T.pose(tx + steps * ds + 0.9 + j * 0.2, ty + 0.35 - j * 0.6, 1.5, land.q.clone().multiply(T.qAxis(new V3(0.4, 1, 0.3).normalize(), 3.2 + j)))
      // 每一步绕着左下那条棱往左翻 90°
      const chain = [land]
      for (let s = 0; s < steps; s += 1) {
        const P = chain[s]
        const pv = new V3(P.p.x - ds / 2, P.p.y, TT)
        const nx = T.pose()
        T.rotAbout(P, new V3(0, -1, 0), pv, Math.PI / 2, nx)
        chain.push(nx)
      }
      dies.push({ mesh, ds, start, land, chain, steps, t0: 0.12 + j * 0.18, t1: Math.max(0.6, setupEnd - 0.15) })
    })
  }
  const out = T.pose()
  const tmp = T.pose()
  function dieAt(D, t) {
    const u = K.seg(t, D.t0, D.t1)
    if (u < 0.36) {
      const e = u / 0.36
      out.p.x = K.lerp(D.start.p.x, D.land.p.x, e)
      out.p.y = K.lerp(D.start.p.y, D.land.p.y, e)
      out.p.z = K.lerp(D.start.p.z, D.land.p.z, e * e)
      out.q.slerpQuaternions(D.start.q, D.land.q, K.easeOut(e))
      return out
    }
    // 落上去弹一下，再翻滚几步（越翻越慢）
    const w = []
    let sum = 0
    for (let s = 0; s < D.steps; s += 1) {
      w.push(1 + s * 0.45)
      sum += 1 + s * 0.45
    }
    let v = K.seg(u, 0.42, 1) * sum
    T.copyPose(out, D.land)
    out.p.z += D.ds * 0.35 * K.bump(K.seg(u, 0.36, 0.44))
    if (u < 0.42) return out
    for (let s = 0; s < D.steps; s += 1) {
      if (v <= w[s]) {
        const P = D.chain[s]
        const pv = new V3(P.p.x - D.ds / 2, P.p.y, TT)
        return T.rotAbout(P, new V3(0, -1, 0), pv, (Math.PI / 2) * K.smooth(v / w[s]), out)
      }
      v -= w[s]
    }
    return T.copyPose(out, D.chain[D.steps])
  }
  return {
    tiles,
    kit,
    pulses: marks.map((m, k) => ({ t: m.at + (m.end - m.at) * (k ? 0.8 : 0.55), x: 0, y: 0, amp: 0.08 })),
    final: { kind: 'window', win, m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      tiles.forEach((tl) => {
        const o = openOf(t, tl.delay)
        const c = tl.cell
        out.p.set(c.x + tl.side[0] * dist[0] * o, c.y + tl.side[1] * dist[1] * o, TT / 2)
        out.q.copy(T.QD).premultiply(T.qAxis(T.AZ, 0.05 * tl.jit * K.bump(o)))
        T.applyPose(tl, kit, out)
      })
      const mk = mediaAt(t)
      if (win.m !== mediaOf(mk)) win.setMedia(mediaOf(mk))
      for (const D of dies) {
        dieAt(D, t)
        // 骰子坐在哪半边就跟着那半边走
        const sx = split === 'v' ? 0 : out.p.x < 0 ? -1 : 1
        const sy = split === 'h' ? 0 : out.p.y > 0 ? 1 : -1
        const o = t > setupEnd ? openOf(t, 0) : 0
        tmp.p.set(out.p.x + sx * dist[0] * o, out.p.y + sy * dist[1] * o, out.p.z)
        D.mesh.position.copy(tmp.p)
        D.mesh.quaternion.copy(out.q)
      }
    }
  }
}

// ── sweep：一列牌推过去，扫过的地方换成下一个素材 ───────────────────

function dirSweep(J) {
  const { scene, cfg, marks, mediaOf, portrait, rnd, A } = J
  const n = marks.length
  const kit = T.makeKit(portrait ? 0.34 : 0.5, cfg.back, J.seed)
  const { TW, TH, TT } = kit
  const rows = Math.ceil(2.3 / (TH * 1.02))
  const gls = T.glyphList(String(cfg.glyph || 'mix'), rows, rnd)
  const tiles = gls.map((gl, j) => {
    const tl = T.makeTile(kit, scene, gl)
    tl.y = (j - (rows - 1) / 2) * TH * 1.02
    tl.jx = (rnd() - 0.5) * 0.05
    tl.jy = (rnd() - 0.5) * 0.08
    return tl
  })
  const X0 = A + TW
  const layers = marks.map((m, k) => {
    const plane = new THREE.Plane(new V3(-1, 0, 0), 0)
    const w = T.makeWindow(scene, mediaOf(k), 0, 0, 2 * A, 2, { r: 0, halo: false, z: 0.0006 + k * 0.0004, clip: plane })
    w.visible = false
    return { w, plane, dir: k % 2 ? -1 : 1 }
  })
  const edgeOf = (k, u) => {
    const d = layers[k].dir
    return K.lerp(-d * X0, d * X0, K.easeInOut(u))
  }
  const out = T.pose()
  return {
    tiles,
    kit,
    pulses: marks.map((m) => ({ t: m.at + (m.end - m.at) * 0.5, x: 0, y: 0, amp: 0.06 })),
    final: { kind: 'ground', m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      const { k, u } = roundAt(marks, t)
      let x = -X0
      let d = 1
      if (k >= 0) {
        d = layers[k].dir
        x = u > 1 ? d * X0 : edgeOf(k, u)
      }
      tiles.forEach((tl, j) => {
        // 一列牌被一把尺推着走：中间那几张略微领先（弯一点），每张有点小偏差
        const bow = 0.05 * (1 - Math.pow(tl.y / 1.3, 2)) * d * (k >= 0 && u <= 1 ? K.bump(u) : 0)
        out.p.set(x + tl.jx + bow, tl.y, TT / 2)
        out.q.setFromAxisAngle(T.AZ, tl.jy * (k >= 0 && u <= 1 ? 0.6 + 0.4 * Math.sin(u * 9 + j) : 1))
        T.applyPose(tl, kit, out)
      })
      layers.forEach((L, i) => {
        L.w.visible = k >= i
        if (k < i) return
        const e = i < k || u > 1 ? L.dir * (X0 + 10) : edgeOf(i, u)
        // 留下 x 在边线后面的那一侧：往右推（dir=1）留 x < e，往左推留 x > e
        L.plane.normal.set(-L.dir, 0, 0)
        L.plane.constant = L.dir * e
      })
    }
  }
}

// ── scatter：一堆乱牌散开 ──────────────────────────────────────────

function dirScatter(J) {
  const { scene, cfg, marks, mediaOf, portrait, rnd, A } = J
  const n = marks.length
  const kit = T.makeKit(portrait ? 0.3 : 0.36, cfg.back, J.seed)
  const { TT, TH } = kit
  const Rw = portrait ? 2 * A * 0.84 : 2 * A * 0.6
  const Rh = portrait ? 1.1 : 1.22
  const want = portrait ? 26 : 36
  // 先铺一层（互相不重叠），铺不下的放到上一层，最多三层
  const pts = []
  const minD = TH * 0.8
  for (let layer = 0; layer < 3 && pts.length < want; layer += 1) {
    const mine = []
    for (let a = 0; a < 500 && pts.length < want; a += 1) {
      const x = (rnd() - 0.5) * Rw * 1.04
      const y = (rnd() - 0.5) * Rh * 1.04
      if (mine.some((p) => Math.hypot(p.x - x, p.y - y) < minD)) continue
      const p = { x, y, layer, yaw: rnd() * Math.PI * 2, up: rnd() < 0.42, spin: (rnd() - 0.5) * 7, tilt: layer ? (rnd() - 0.5) * 0.16 : 0 }
      mine.push(p)
      pts.push(p)
    }
  }
  const gls = T.glyphList(String(cfg.glyph || 'mix'), pts.length, rnd)
  const tiles = pts.map((p, i) => {
    const tl = T.makeTile(kit, scene, gls[i])
    const L = Math.hypot(p.x, p.y) || 1
    tl.pt = p
    tl.dir = new V3((p.x / L) * 0.9 + (rnd() - 0.5) * 0.3, (p.y / L) * 0.9 + (rnd() - 0.5) * 0.3, 0).normalize()
    tl.far = (2 * A + 1.2) * (1.05 + rnd() * 0.35)
    tl.delay = (L / Math.hypot(Rw / 2, Rh / 2)) * 0.14
    return tl
  })
  const win = T.makeWindow(scene, mediaOf(0), 0, 0, Rw, Rh, { transparent: true })
  const out = T.pose()
  /** 0 = 在堆里，1 = 飞出画面 */
  const awayOf = (t, delay) => {
    const { k, u } = roundAt(marks, t)
    if (k < 0) return 0
    if (u > 1) return 1
    if (k === 0) return K.easeOut(K.seg(u, delay, delay + 0.86))
    if (u < 0.5) return 1 - K.easeOut(K.seg(u, 0.12 - delay * 0.5, 0.46))
    return K.easeOut(K.seg(u, 0.55 + delay * 0.5, 1))
  }
  return {
    tiles,
    kit,
    pulses: marks.map((m, k) => ({ t: m.at + (m.end - m.at) * (k ? 0.78 : 0.45), x: 0, y: 0, amp: 0.09 })),
    final: { kind: 'window', win, m: mediaOf(n - 1) },
    frame: () => ({ x: 0, y: 0, s: 1 }),
    update(t) {
      tiles.forEach((tl) => {
        const p = tl.pt
        const e = awayOf(t, tl.delay)
        out.p.set(p.x + tl.dir.x * tl.far * e, p.y + tl.dir.y * tl.far * e, TT / 2 + p.layer * TT * 0.92 * (1 - e) + 0.12 * TH * K.bump(e))
        out.q.setFromAxisAngle(T.AZ, p.yaw + p.spin * e)
        if (!p.up) out.q.multiply(T.QD)
        if (p.tilt) out.q.premultiply(T.qAxis(T.AX, p.tilt * (1 - e)))
        T.applyPose(tl, kit, out)
      })
      const { k, u } = roundAt(marks, t)
      // 第一轮散开时底下的素材才淡出来（之前缝里只看得到台呢）
      win.visible = k >= 0
      win.mat.opacity = k === 0 && u <= 1 ? K.seg(u, 0, 0.14) : 1
      const mk = k <= 0 ? 0 : u >= 0.5 ? k : k - 1
      if (win.m !== mediaOf(mk)) win.setMedia(mediaOf(mk))
    }
  }
}

export const ARRAY = {
  huarong: dirHuarong,
  domino: (J) => dirGrid(J, 'domino'),
  pushdown: (J) => dirGrid(J, 'pushdown'),
  mosaic: (J) => dirGrid(J, 'mosaic'),
  shuffle: (J) => dirGrid(J, 'shuffle'),
  rain: (J) => dirGrid(J, 'rain'),
  wall: (J) => dirWall(J, false),
  dice: (J) => dirWall(J, true),
  sweep: dirSweep,
  scatter: dirScatter
}
