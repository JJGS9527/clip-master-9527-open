/**
 * intro3d-puzzle.js —— 拼图：真拼图块（凸凹榫头、纸板厚度、正面印图 + 纸纹、背面灰纸板、侧面纸芯），桌面阴影。
 *
 * 世界：桌面在 z = 0（朝镜头），拼好的整幅图在 [−A, A] × [−1, 1]，块的正面在 z = T。镜头在 (0, 0, T + D) 时整幅正好铺满一屏。
 * 榫头曲线照 Draradech 的拼图生成器（三段三次贝塞尔 + 抖动），每条公共边只算一次，两边的块共用（严丝合缝）。
 *
 * 入场：fly 带弧线飞来 / drop 落下弹两下 / slide 贴着桌面滑进来 / scatter 散在桌上滑回去（可翻面）/ explode 三维散开再收拢 /
 * depth 从镜头后面飞过来 / tornado 绕着中心旋进来 / stack 从桌角一摞发出来 / flip 背面朝上原地翻过来 / none 一开始就拼好。
 * 顺序：ltr rtl ttb btt spiral outside diagonal random center。镜头：track 跟着拼的地方移 / push / pull / tiltup / drift / orbit / roll / tilt / crane。
 * 结尾：fill 接缝消失 → 铺满 / wave 波浪 / last 最后一块砸下去 / hero（一图一块）推进其中一块。
 */
import * as THREE from 'three'
import * as K from './intro3d-kit.js'

/** 一条边的点（canonical：从 a 到 b，榫头鼓向左手法线那一侧 × sign） */
function edgePoints(ax, ay, bx, by, sign, r) {
  const dx = bx - ax
  const dy = by - ay
  const nx = -dy
  const ny = dx
  const t = 0.1 * (0.9 + r() * 0.25)
  const j = 0.035
  const a = (r() * 2 - 1) * j
  const b = (r() * 2 - 1) * j
  const c = (r() * 2 - 1) * j
  const d = (r() * 2 - 1) * j
  const e = (r() * 2 - 1) * j
  const P = (u, v) => [ax + dx * u + nx * v * sign, ay + dy * u + ny * v * sign]
  const ctrl = [
    [P(0, 0), P(0.2, a), P(0.5 + b + d, -t + c), P(0.5 - t + b, t + c)],
    [P(0.5 - t + b, t + c), P(0.5 - 2 * t + b - d, 3 * t + c), P(0.5 + 2 * t + b - d, 3 * t + c), P(0.5 + t + b, t + c)],
    [P(0.5 + t + b, t + c), P(0.5 + b + d, -t + c), P(0.8, e), P(1, 0)]
  ]
  const out = []
  for (const [p0, p1, p2, p3] of ctrl) {
    const n = 12
    for (let i = out.length ? 1 : 0; i <= n; i += 1) {
      const u = i / n
      const v = 1 - u
      out.push([
        v * v * v * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u * u * u * p3[0],
        v * v * v * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u * u * u * p3[1]
      ])
    }
  }
  return out
}

/** cols × rows 的整幅拼图（世界坐标，[−A, A] × [−1, 1]，r = 0 在最下面）→ 每块的轮廓点（逆时针） */
function cutPuzzle(A, cols, rows, seed) {
  const r = K.rng(seed)
  const pw = (2 * A) / cols
  const ph = 2 / rows
  const X = (c) => -A + c * pw
  const Y = (rr) => -1 + rr * ph
  // 竖边 v[rr][c]：第 c 列和 c+1 列之间（从下往上，鼓向 +x × sign）；横边 h[rr][c]：第 rr 行和 rr+1 行之间（从左往右，鼓向 +y × sign）
  const v = []
  const h = []
  for (let rr = 0; rr < rows; rr += 1) {
    v.push([])
    for (let c = 0; c < cols - 1; c += 1) v[rr].push(edgePoints(X(c + 1), Y(rr), X(c + 1), Y(rr + 1), r() > 0.5 ? -1 : 1, r))
  }
  for (let rr = 0; rr < rows - 1; rr += 1) {
    h.push([])
    for (let c = 0; c < cols; c += 1) h[rr].push(edgePoints(X(c), Y(rr + 1), X(c + 1), Y(rr + 1), r() > 0.5 ? 1 : -1, r))
  }
  // 竖边从下往上时左手法线是 −x：上面 sign 取反让「sign = 1 鼓向 +x」
  const pieces = []
  for (let rr = 0; rr < rows; rr += 1) {
    for (let c = 0; c < cols; c += 1) {
      const pts = []
      const add = (list) => {
        for (let i = pts.length ? 1 : 0; i < list.length; i += 1) pts.push(list[i])
      }
      add(rr > 0 ? h[rr - 1][c] : [[X(c), Y(rr)], [X(c + 1), Y(rr)]])
      add(c < cols - 1 ? v[rr][c] : [[X(c + 1), Y(rr)], [X(c + 1), Y(rr + 1)]])
      add(rr < rows - 1 ? h[rr][c].slice().reverse() : [[X(c + 1), Y(rr + 1)], [X(c), Y(rr + 1)]])
      add(c > 0 ? v[rr][c - 1].slice().reverse() : [[X(c), Y(rr + 1)], [X(c), Y(rr)]])
      pts.pop()
      pieces.push({ r: rr, c, pts, cx: X(c) + pw / 2, cy: Y(rr) + ph / 2 })
    }
  }
  return { pieces, pw, ph }
}

function paperNormal() {
  const s = K.makeSurface('linen', 5)
  return K.canvasTex(s.normal, { color: false, repeat: [9, 9] })
}

const GRID = { big: 2, mid: 5, fine: 7, wall: 3 }

export async function buildPuzzle(ctx) {
  const { A, plan, media, seed, env, fov, D } = ctx
  const cfg = ctx.cfg
  const portrait = A < 1
  ctx.titleMode = 'rise'
  ctx.titlePos = 'lower'
  const multi = String(cfg.multi || '')
  const order = String(cfg.order || 'ltr')
  const entry = String(cfg.entry || 'fly')
  const camMode = String(cfg.cam || 'push')
  const finale = String(cfg.finale || 'fill')
  let rows = GRID[String(cfg.grid || 'mid')] || 5
  if (multi === 'chain') rows = 4
  let cols = Math.max(2, Math.round(rows * A))
  if (cfg.grid === 'big') cols = Math.max(2, Math.round(rows * A * 0.85))
  if (portrait) {
    cols = Math.max(2, Math.round(rows * A * 1.1))
    if (cfg.grid === 'wall') {
      cols = 3
      rows = 4
    }
  } else if (cfg.grid === 'wall') cols = 4
  const build = plan.beats.build
  const reveal = plan.beats.reveal
  const fill = plan.beats.fill
  const fin = plan.beats.finale || null

  const scene = new THREE.Scene()
  scene.environment = env
  scene.environmentIntensity = 0.22
  const camera = new THREE.PerspectiveCamera(fov, A, 0.02, 80)
  scene.add(camera)
  const key = new THREE.DirectionalLight('#fff3e4', 2.3)
  key.position.set(-2.4, 3.2, 6)
  key.castShadow = true
  key.shadow.mapSize.set(4096, 4096)
  const sc = key.shadow.camera
  sc.left = -A * 2.4
  sc.right = A * 2.4
  sc.top = 2.8
  sc.bottom = -2.8
  sc.near = 1
  sc.far = 20
  key.shadow.bias = -0.0003
  key.shadow.normalBias = 0.01
  scene.add(key, key.target)
  scene.add(new THREE.HemisphereLight('#fff8ee', '#3a3026', 0.38))

  // 桌面
  const tableKey = String(cfg.table || 'wood')
  const TS = 16
  const tableMat = K.surfaceMaterial(tableKey, seed % 89, { uvScale: TS })
  const table = new THREE.Mesh(new THREE.PlaneGeometry(TS, TS), tableMat)
  table.receiveShadow = true
  scene.add(table)
  scene.background = new THREE.Color('#0d0c0b')

  const { pieces: cut, pw, ph } = cutPuzzle(A, cols, rows, seed + 17)
  const T = Math.min(pw, ph) * 0.06
  const bev = T * 0.22
  // 拼图底板：浅灰纸板 + 一层淡淡的图（照着拼）+ 一圈凸起的框
  const board = new THREE.Group()
  scene.add(board)
  const rim = 0.07
  const frameShape = K.roundRectShape(-A - rim, -1 - rim, A + rim, 1 + rim, 0.04)
  frameShape.holes.push(K.roundRectHole(-A - 0.004, -1 - 0.004, A + 0.004, 1 + 0.004, 0.004))
  const cardboard = new THREE.MeshStandardMaterial({ color: '#cfc7b7', roughness: 0.92, metalness: 0 })
  const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(frameShape, { depth: T * 0.9, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 6 }), cardboard)
  frame.position.z = bev
  frame.castShadow = true
  frame.receiveShadow = true
  board.add(frame)

  const imgA = media[0]
  const frontNormal = paperNormal()
  const sideMat = new THREE.MeshStandardMaterial({ color: '#8a8478', roughness: 0.95, metalness: 0 })
  const backMat = new THREE.MeshStandardMaterial({ color: '#7d786e', roughness: 0.95, metalness: 0, normalMap: frontNormal })
  const frontMatOf = (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.72, metalness: 0, normalMap: frontNormal, normalScale: new THREE.Vector2(0.22, 0.22), envMapIntensity: 0.3 })

  /** 做一套拼图块（单张图 = 整幅一张贴图；wall = 每块一张素材） */
  function makeSet(imgIndex, wall) {
    const m = media[imgIndex % media.length]
    const shared = wall ? null : frontMatOf(K.mediaTex(m, A))
    return cut.map((pc, i) => {
      const shape = new THREE.Shape()
      pc.pts.forEach(([x, y], k) => (k ? shape.lineTo(x, y) : shape.moveTo(x, y)))
      let bx0 = Infinity
      let by0 = Infinity
      let bx1 = -Infinity
      let by1 = -Infinity
      for (const [x, y] of pc.pts) {
        bx0 = Math.min(bx0, x)
        by0 = Math.min(by0, y)
        bx1 = Math.max(bx1, x)
        by1 = Math.max(by1, y)
      }
      const raw = new THREE.ExtrudeGeometry(shape, { depth: T - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.8, bevelSegments: 2, curveSegments: 4 })
      raw.translate(0, 0, bev)
      const uv = wall ? (x, y) => [(x - bx0) / (bx1 - bx0), (y - by0) / (by1 - by0)] : (x, y) => [(x + A) / (2 * A), (y + 1) / 2]
      const geo = K.splitCaps(raw, uv)
      geo.translate(-pc.cx, -pc.cy, 0)
      const mm = wall ? media[i % media.length] : m
      const front = wall ? frontMatOf(K.mediaTex(mm, (bx1 - bx0) / (by1 - by0))) : shared
      const mesh = new THREE.Mesh(geo, [front, backMat, sideMat])
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.position.set(pc.cx, pc.cy, 0)
      scene.add(mesh)
      return { mesh, pc, i, media: mm, bw: bx1 - bx0, bh: by1 - by0 }
    })
  }

  const wall = multi === 'wall'
  const sets = []
  const chainN = multi === 'chain' ? Math.min(3, Math.max(2, media.length)) : multi === 'break' ? 2 : 1
  for (let k = 0; k < chainN; k += 1) sets.push(makeSet(k, wall))
  const finalSet = sets[sets.length - 1]
  const finalMedia = wall ? null : media[(chainN - 1) % media.length]

  // 底板上的淡图（照着拼），一图一块的没有
  if (!wall) {
    // 去色、压暗的淡图，像拼图底板上印的参考图
    const gc = K.mkCanvas(512, Math.round(512 / A))
    const gg = K.ctx2d(gc)
    gg.fillStyle = '#d8d1c2'
    gg.fillRect(0, 0, gc.width, gc.height)
    gg.globalAlpha = 0.22
    gg.filter = 'grayscale(1) contrast(0.8)'
    K.drawCover(gg, finalMedia.still, 0, 0, gc.width, gc.height, finalMedia.focus)
    gg.filter = 'none'
    gg.globalAlpha = 1
    const ghostTex = K.canvasTex(gc)
    const ghost = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2), new THREE.MeshStandardMaterial({ map: ghostTex, color: '#8d877c', roughness: 0.92 }))
    ghost.position.z = 0.0015
    ghost.receiveShadow = true
    board.add(ghost)
  } else {
    const base = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2), new THREE.MeshStandardMaterial({ color: '#2a2724', roughness: 0.9 }))
    base.position.z = 0.0015
    base.receiveShadow = true
    board.add(base)
  }

  // ── 每块的时间和起点 ──
  const maxR = Math.hypot(A, 1)
  function orderKey(pc, r) {
    const nx = (pc.cx + A) / (2 * A)
    const ny = (pc.cy + 1) / 2
    const dist = Math.hypot(pc.cx, pc.cy) / maxR
    if (order === 'ltr') return nx + r * 0.08
    if (order === 'rtl') return 1 - nx + r * 0.08
    if (order === 'ttb') return 1 - ny + r * 0.06
    if (order === 'btt') return ny + r * 0.06
    if (order === 'spiral') return dist * 0.8 + ((Math.atan2(pc.cy, pc.cx) + Math.PI) / K.TAU) * 0.2
    if (order === 'outside') return 1 - dist + r * 0.05
    if (order === 'diagonal') return (nx + 1 - ny) / 2 + r * 0.05
    if (order === 'center') return dist + r * 0.1
    return r
  }
  const lastIdx = finale === 'last' ? finalSet.reduce((best, p) => (Math.abs(p.pc.cx - A * 0.25) + Math.abs(p.pc.cy - 0.1) < Math.abs(best.pc.cx - A * 0.25) + Math.abs(best.pc.cy - 0.1) ? p : best), finalSet[0]).i : -1
  const heroIdx = wall ? finalSet.reduce((best, p) => (Math.hypot(p.pc.cx, p.pc.cy) < Math.hypot(best.pc.cx, best.pc.cy) ? p : best), finalSet[0]).i : -1

  const tmpQ = new THREE.Quaternion()
  const tmpE = new THREE.Euler()
  const ID = new THREE.Quaternion()
  /** 一套块在 [a, b] 里拼好：每块一个开始时间、飞多久、起点姿态 */
  function schedule(set, a, b, setSeed) {
    const R = K.rng(seed * 7 + setSeed * 131)
    const keys = set.map((p) => orderKey(p.pc, R()))
    const lo = Math.min(...keys)
    const hi = Math.max(...keys)
    const span = b - a
    const simult = entry === 'explode' || entry === 'tornado'
    const fly = K.clamp(span * (simult ? 0.62 : entry === 'scatter' ? 0.32 : 0.26), 0.35, simult ? 2.2 : 1.0)
    for (const p of set) {
      const k0 = (orderKey(p.pc, R()) * 0 + keys[p.i] - lo) / Math.max(1e-6, hi - lo)
      // 随机落块越来越快：前面的块间隔大
      const k = order === 'random' ? Math.pow(k0, 0.8) : k0
      p.start = a + k * Math.max(0.01, span - fly)
      p.dur = fly
      const rx = (R() - 0.5) * 2.4
      const ry = (R() - 0.5) * 2.4
      const rz = (R() - 0.5) * Math.PI * 2
      const { cx, cy } = p.pc
      let sx = cx
      let sy = cy
      let sz = 1.4
      let q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz))
      if (entry === 'fly') {
        let dx = order === 'rtl' ? -1 : order === 'ltr' ? 1 : 0
        let dy = order === 'ttb' ? 1 : order === 'btt' ? -1 : 0
        if (!dx && !dy) {
          const l = Math.hypot(cx, cy) || 1
          dx = cx / l
          dy = cy / l
        }
        sx = cx + dx * (2.6 + R() * 1.2) + (R() - 0.5) * 0.8
        sy = cy + dy * (2.0 + R()) + (R() - 0.5) * 1.2
        sz = 1.0 + R() * 1.4
      } else if (entry === 'drop') {
        sx = cx + (R() - 0.5) * 0.3
        sy = cy + (R() - 0.5) * 0.3
        sz = 2.4 + R() * 1.0
        q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * 0.25, ry * 0.25, rz * 0.4))
      } else if (entry === 'slide') {
        const fromBelow = order === 'btt' || order === 'ttb'
        sx = fromBelow ? cx + (R() - 0.5) * 0.5 : cx + (order === 'rtl' ? -1 : 1) * (2.4 + R())
        sy = fromBelow ? cy - 2.4 - R() * 0.6 : cy + (R() - 0.5) * 0.6
        sz = 0.0
        q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz * 0.5))
      } else if (entry === 'scatter') {
        sx = (R() * 2 - 1) * A * 1.75
        sy = (R() * 2 - 1) * 1.7
        sz = 0
        const flip = cfg.flip && R() > 0.45
        q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, flip ? Math.PI : 0, rz))
        p.flip = flip
      } else if (entry === 'explode') {
        const th = R() * K.TAU
        const ph2 = Math.acos(R() * 1.6 - 0.8)
        const rad = 2.2 + R() * 1.6
        sx = cx + Math.cos(th) * Math.sin(ph2) * rad * A * 0.6
        sy = cy + Math.sin(th) * Math.sin(ph2) * rad * 0.6
        sz = 0.8 + Math.abs(Math.cos(ph2)) * rad
      } else if (entry === 'depth') {
        sx = cx * 0.25 + (R() - 0.5) * 1.6
        sy = cy * 0.25 + (R() - 0.5) * 1.2
        sz = D + 0.8 + R() * 2.2
      } else if (entry === 'tornado') {
        p.th0 = Math.atan2(cy, cx)
        p.r0 = 2.6 + R() * 1.4
        p.spin = 2 + R() * 1.2
      } else if (entry === 'stack') {
        sx = A + 0.55
        sy = -1.25
        sz = T * (set.length - p.i) * 1.05
        q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz * 0.15))
      } else if (entry === 'flip') {
        sx = cx
        sy = cy
        sz = 0
        q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0))
      } else if (entry === 'none') {
        sx = cx
        sy = cy
        sz = 0
        q = ID.clone()
      }
      p.S = new THREE.Vector3(sx, sy, sz)
      p.Sq = q
    }
  }
  const nSets = sets.length
  if (multi === 'chain') {
    const segLen = (build.end - build.at) / nSets
    sets.forEach((set, k) => {
      schedule(set, build.at + segLen * k, build.at + segLen * k + segLen * 0.62, k)
      set.breakAt = k < nSets - 1 ? build.at + segLen * (k + 0.78) : Infinity
    })
  } else if (multi === 'break') {
    // 第一张一开始就拼好，到点碎开飞走；第二张早就拼好在底下
    sets[0].forEach((p) => {
      p.start = -1
      p.dur = 0.01
      p.S = new THREE.Vector3(p.pc.cx, p.pc.cy, 0)
      p.Sq = ID.clone()
    })
    sets[0].breakAt = build.at
    sets[1].forEach((p) => {
      p.start = -1
      p.dur = 0.01
      p.S = new THREE.Vector3(p.pc.cx, p.pc.cy, 0)
      p.Sq = ID.clone()
    })
    sets[1].breakAt = Infinity
  } else {
    schedule(sets[0], build.at, build.end, 0)
    sets[0].breakAt = Infinity
    if (lastIdx >= 0 && fin) {
      const p = sets[0][lastIdx]
      p.start = fin.at
      p.dur = 0.75
      p.S = new THREE.Vector3(p.pc.cx * 0.4, p.pc.cy * 0.4 - 0.3, D + 0.3)
      p.Sq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.6, -0.5, 0.9))
      p.slam = true
    }
  }
  // 碎开：每块一个往外 + 朝镜头的速度、转速
  for (const set of sets) {
    const R = K.rng(seed + 991 + sets.indexOf(set))
    for (const p of set) {
      const l = Math.hypot(p.pc.cx, p.pc.cy) + 0.3
      p.V = new THREE.Vector3((p.pc.cx / l) * (1.6 + R() * 1.6), (p.pc.cy / l) * (1.4 + R() * 1.4) + 0.4, 2.6 + R() * 3.2)
      p.W = new THREE.Vector3((R() - 0.5) * 9, (R() - 0.5) * 9, (R() - 0.5) * 6)
    }
  }

  /** 一块在 t 时刻的姿态 */
  const P0 = new THREE.Vector3()
  const C = new THREE.Vector3()
  function placePiece(p, t, set) {
    const { mesh, pc } = p
    const u = (t - p.start) / p.dur
    if (t >= set.breakAt) {
      const s = t - set.breakAt
      const e = s * (1 + s * 0.6)
      mesh.position.set(pc.cx + p.V.x * e, pc.cy + p.V.y * e - 0.6 * s * s, p.V.z * e)
      tmpE.set(p.W.x * s, p.W.y * s, p.W.z * s)
      mesh.quaternion.setFromEuler(tmpE)
      mesh.visible = mesh.position.z < D + 2
      return
    }
    if (u <= 0) {
      mesh.visible = entry === 'scatter' || entry === 'stack' || entry === 'flip' || entry === 'none' || p.start < 0
      mesh.position.copy(p.S)
      mesh.quaternion.copy(p.Sq)
      if (p.slam || entry === 'depth') mesh.visible = false
      return
    }
    mesh.visible = true
    if (u >= 1) {
      mesh.position.set(pc.cx, pc.cy, 0)
      mesh.quaternion.identity()
      return
    }
    const T0 = mesh.position
    if (entry === 'tornado' && !p.slam) {
      const e = K.easeInOut(u)
      const r0 = p.r0
      const r1 = Math.hypot(pc.cx, pc.cy)
      const ang = p.th0 + (1 - e) * p.spin * Math.PI
      const rad = K.lerp(r0, r1, e)
      T0.set(Math.cos(ang) * rad * (r1 > 0.001 ? 1 : 1), Math.sin(ang) * rad, 1.4 * Math.pow(1 - e, 1.4))
      tmpE.set((1 - e) * 1.2, (1 - e) * 0.8, (1 - e) * p.spin * 2)
      mesh.quaternion.setFromEuler(tmpE)
      return
    }
    if (entry === 'flip' && !p.slam) {
      const e = K.easeInOut(u)
      T0.set(pc.cx, pc.cy, 0.22 * K.bump(u))
      tmpQ.setFromEuler(tmpE.set(0, Math.PI * (1 - e), 0))
      mesh.quaternion.copy(tmpQ)
      return
    }
    if (entry === 'scatter' && !p.slam) {
      // 抬起 → 平移 + 转正（翻面的在空中翻过来）→ 放下
      const e = K.easeInOut(u)
      T0.set(K.lerp(p.S.x, pc.cx, e), K.lerp(p.S.y, pc.cy, e), 0.16 * K.bump(u) + (p.flip ? 0.12 * K.bump(u) : 0))
      mesh.quaternion.slerpQuaternions(p.Sq, ID, K.easeInOut(K.seg(u, 0.05, 0.9)))
      return
    }
    if (entry === 'drop' && !p.slam) {
      const zf = 1 - K.easeOutBounce(u)
      T0.set(K.lerp(p.S.x, pc.cx, K.easeOut(u)), K.lerp(p.S.y, pc.cy, K.easeOut(u)), p.S.z * zf)
      mesh.quaternion.slerpQuaternions(p.Sq, ID, K.easeOut(Math.min(1, u * 1.3)))
      return
    }
    if (entry === 'slide' && !p.slam) {
      const e = K.easeOut5(u)
      T0.set(K.lerp(p.S.x, pc.cx, e), K.lerp(p.S.y, pc.cy, e), 0.05 * K.bump(u))
      mesh.quaternion.slerpQuaternions(p.Sq, ID, e)
      return
    }
    // fly / explode / depth / stack / 最后一块：二次贝塞尔弧线，落地前减速
    const e = p.slam ? K.easeIn(u) : entry === 'explode' ? K.easeInOut(u) : K.easeOut(u)
    P0.copy(p.S)
    C.set((p.S.x + pc.cx) / 2, (p.S.y + pc.cy) / 2, Math.max(p.S.z, 0) * 0.5 + (entry === 'stack' ? 0.9 : 0.5))
    if (entry === 'depth' || p.slam) C.set(pc.cx, pc.cy, Math.max(0.6, p.S.z * 0.3))
    const v = 1 - e
    T0.set(v * v * P0.x + 2 * v * e * C.x + e * e * pc.cx, v * v * P0.y + 2 * v * e * C.y + e * e * pc.cy, v * v * P0.z + 2 * v * e * C.z)
    mesh.quaternion.slerpQuaternions(p.Sq, ID, p.slam ? K.easeOut(u) : K.easeOut(Math.min(1, u * 1.15)))
    // 落地时轻轻一颤
    if (!p.slam && u > 0.82) mesh.rotateZ(Math.sin((u - 0.82) * 40) * 0.025 * (1 - u) * 5)
  }

  // ── 收尾：接缝消失的整张图 + 镜头前的交接层 ──
  const seam = new THREE.Mesh(new THREE.PlaneGeometry(2 * A, 2), new THREE.MeshBasicMaterial({ map: wall ? null : K.mediaTex(finalMedia, A), transparent: true, opacity: 0, depthWrite: false, toneMapped: false }))
  seam.position.z = T + 0.002
  seam.renderOrder = 10
  if (!wall) scene.add(seam)
  const hH = 2 * Math.tan((fov * Math.PI) / 360)
  const heroMedia = wall ? finalSet[heroIdx].media : finalMedia
  const hand = K.fullscreenPlane(hH * A, hH, K.mediaTex(heroMedia, A))
  hand.position.set(0, 0, -1)
  hand.material.depthTest = false
  camera.add(hand)

  // ── 镜头 ──
  const fillPos = new THREE.Vector3(0, 0, T + D)
  const fillLook = new THREE.Vector3(0, 0, T)
  const look = new THREE.Vector3()
  const pos = new THREE.Vector3()
  const settle = reveal.at
  const camEnd = Math.max(build.end + 0.05, settle - 0.05)
  /** 拼到哪了（0..1）：按已经落下的块的平均位置 */
  function frontAt(t) {
    let sx = 0
    let sy = 0
    let n = 0
    const set = sets[sets.length - 1]
    for (const p of set) {
      if (p.start < 0) continue
      const w = K.seg(t, p.start - 0.4, p.start + p.dur * 0.5) * (1 - K.seg(t, p.start + p.dur * 0.6, p.start + p.dur * 2.5))
      sx += p.pc.cx * w
      sy += p.pc.cy * w
      n += w
    }
    return n > 0.01 ? [sx / n, sy / n] : null
  }
  let fx = order === 'rtl' ? A * 0.4 : -A * 0.4
  let fy = 0
  function camPose(t) {
    const bk = K.seg(t, build.at, build.end)
    const toFill = K.easeInOut(K.seg(t, build.end, camEnd))
    const roll0 = (deg) => deg * K.DEG
    let p
    let l
    let roll = 0
    if (camMode === 'track') {
      const f = frontAt(t)
      const z = T + D * 0.66
      const lim = A * 0.36
      const tx = f ? K.clamp(f[0], -lim, lim) : fx
      const ty = f ? K.clamp(f[1], -0.34, 0.34) : fy
      // 平滑跟随（只取决于 t：同一时刻永远同一个位置）
      fx = tx
      fy = ty
      const sm = (k) => {
        let acc = 0
        let w = 0
        for (let i = -6; i <= 6; i += 1) {
          const tt = t + i * 0.06
          const ff = frontAt(tt)
          const val = ff ? K.clamp(ff[k], k ? -0.34 : -lim, k ? 0.34 : lim) : k ? 0 : order === 'rtl' ? lim : -lim
          const ww = 1 - Math.abs(i) / 7
          acc += val * ww
          w += ww
        }
        return acc / w
      }
      const x = sm(0)
      const y = sm(1)
      p = new THREE.Vector3(x, y - 0.55, z)
      l = new THREE.Vector3(x, y + 0.05, T)
    } else if (camMode === 'push') {
      const k = K.easeOut(bk)
      p = new THREE.Vector3(K.lerp(0.25, 0, k), K.lerp(-0.6, 0, k), T + D * K.lerp(1.4, 1.08, k))
      l = new THREE.Vector3(0, 0, T)
      roll = roll0(K.lerp(-3, 0, k))
    } else if (camMode === 'pull') {
      const k = K.easeInOut(bk)
      p = new THREE.Vector3(0, K.lerp(-0.2, -0.3, k), T + D * K.lerp(0.5, 1.12, k))
      l = new THREE.Vector3(0, 0, T)
    } else if (camMode === 'tiltup') {
      const k = K.easeInOut(bk)
      p = new THREE.Vector3(0, K.lerp(-2.2, -0.6, k), T + D * K.lerp(0.78, 1.0, k))
      l = new THREE.Vector3(0, K.lerp(-0.8, 0, k), T)
    } else if (camMode === 'drift') {
      const k = K.easeInOut(bk)
      const wide = entry === 'scatter' ? 1.9 : 1.45
      p = new THREE.Vector3(K.lerp(-0.45, 0.1, k), K.lerp(-0.5, -0.15, k), T + D * K.lerp(wide, 1.1, k))
      l = new THREE.Vector3(K.lerp(-0.2, 0, k), 0, T)
      roll = roll0(K.lerp(-6, 1, k))
    } else if (camMode === 'orbit') {
      const k = K.easeInOut(bk)
      const yaw = K.lerp(42, 6, k) * K.DEG
      const pitch = K.lerp(-28, -6, k) * K.DEG
      const R = D * K.lerp(1.5, 1.12, k)
      p = new THREE.Vector3(R * Math.sin(yaw) * Math.cos(pitch), R * Math.sin(pitch), T + R * Math.cos(yaw) * Math.cos(pitch))
      l = new THREE.Vector3(0, 0, T)
    } else if (camMode === 'roll') {
      const k = K.easeInOut(bk)
      p = new THREE.Vector3(0, K.lerp(-0.4, 0, k), T + D * K.lerp(1.6, 1.08, k))
      l = new THREE.Vector3(0, 0, T)
      roll = roll0(K.lerp(32, 0, k))
    } else if (camMode === 'tilt') {
      const k = K.easeInOut(bk)
      p = new THREE.Vector3(K.lerp(-0.4, 0, k), K.lerp(-2.4, -1.6, k), T + D * 0.62)
      l = new THREE.Vector3(K.lerp(-0.2, 0, k), 0.15, T)
    } else {
      // crane：贴着桌面低低地掠过，再升起来
      const k = K.easeInOut(bk)
      const dirX = order === 'rtl' ? 1 : -1
      p = new THREE.Vector3(dirX * K.lerp(A * 0.75, -A * 0.1, k), K.lerp(-1.75, -0.9, k), T + K.lerp(0.32, D * 0.75, K.easeIn(k)))
      l = new THREE.Vector3(dirX * K.lerp(A * 0.35, -A * 0.05, k), K.lerp(0.1, 0, k), T)
    }
    // 收尾：回到正对整幅的位置（一图一块：推进中间那块）
    let endPos = fillPos
    let endLook = fillLook
    if (wall) {
      const hp = finalSet[heroIdx]
      const d = Math.max(hp.bh, hp.bw / A) / 2 / Math.tan((fov * Math.PI) / 360)
      const heroK = K.easeInOut5(K.seg(t, reveal.at, fill.end))
      endPos = fillPos.clone().lerp(new THREE.Vector3(hp.pc.cx, hp.pc.cy, T + d * 0.92), heroK)
      endLook = fillLook.clone().lerp(new THREE.Vector3(hp.pc.cx, hp.pc.cy, T), heroK)
    }
    pos.copy(p).lerp(endPos, toFill)
    look.copy(l).lerp(endLook, toFill)
    return roll * (1 - toFill)
  }

  function update(t) {
    for (const set of sets) for (const p of set) placePiece(p, t, set)
    // 波浪：拼好以后从中心一圈圈弹起
    if (finale === 'wave' && fin) {
      for (const p of finalSet) {
        const d = Math.hypot(p.pc.cx, p.pc.cy) / maxR
        const w = K.bump(K.seg(t, fin.at + d * 0.5, fin.at + d * 0.5 + 0.42))
        if (w > 0) {
          p.mesh.position.z += 0.14 * w
          p.mesh.rotateX(-0.25 * w * (p.pc.cy / maxR))
          p.mesh.rotateY(0.25 * w * (p.pc.cx / maxR))
        }
      }
    }
    const roll = camPose(t)
    // 最后一块砸下去：镜头震一下
    let shake = 0
    let flash = 0
    if (lastIdx >= 0 && fin) {
      const hit = fin.at + 0.75
      const s = K.seg(t, hit, hit + 0.35)
      if (t >= hit) {
        shake = (1 - s) * 0.02
        flash = (1 - K.seg(t, hit, hit + 0.22)) * 0.4
      }
    }
    camera.position.copy(pos)
    if (shake) camera.position.add(new THREE.Vector3(K.noise1(t * 40, 3) * shake, K.noise1(t * 40, 9) * shake, 0))
    camera.up.set(Math.sin(roll), Math.cos(roll), 0)
    camera.lookAt(look)
    camera.updateMatrixWorld()
    // 接缝消失 → 交接
    seam.material.opacity = K.easeInOut(K.seg(t, reveal.at, reveal.end))
    seam.visible = seam.material.opacity > 0.001
    const handK = K.seg(t, fill.end - (wall ? 0.35 : 0.2), fill.end)
    hand.material.opacity = handK
    hand.visible = handK > 0.001
    const end = K.seg(t, fill.at, fill.end)
    return { vignette: 0.42 * (1 - end), grain: 0.02 * (1 - end), flash, flashColor: null }
  }
  return { scene, camera, update }
}
