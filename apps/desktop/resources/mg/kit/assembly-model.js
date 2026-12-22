// Solid construction kit. One draw call per moving subassembly. Vertex colours retain the joinery after GLB export.
import * as T from 'three'
const V = (...a) => new T.Vector3(...a)
const unit = new T.BoxGeometry(),
  round = new T.CylinderGeometry(0.5, 0.5, 1, 20),
  orb = new T.SphereGeometry(0.5, 16, 12)
const shade = (c, f) => new T.Color(c).multiplyScalar(f)
const rad = Math.PI / 180
export function buildModel(P, plaque) {
  const model = new T.Group(),
    units = [],
    cfg = P.cfg
  model.name = P.title
  const { wood, beam, tile, stone } = cfg
  const gilt = '#ffc568',
    jade = '#285950',
    hard = '#4d3027',
    dark = '#2a2221',
    pane = '#dca568'
  let pieces = 0
  function part(step, name, order, offset = [0, 3, 0]) {
    const node = new T.Group()
    node.name = name + ' · ' + (units.length + 1)
    const pos = [],
      normal = [],
      color = [],
      idx = []
    const u = { node, step, order, offset, finish }
    units.push(u)
    model.add(node)
    function add(g, c, p, s, rot) {
      const q = rot?.isQuaternion ? rot : new T.Quaternion().setFromEuler(new T.Euler(...(rot || [0, 0, 0])))
      const m = new T.Matrix4().compose(V(...p), q, V(...s)),
        nm = new T.Matrix3().getNormalMatrix(m)
      const base = pos.length / 3,
        tmp = V(),
        col = new T.Color(c)
      const a = g.attributes
      for (let i = 0; i < a.position.count; i++) {
        tmp.fromBufferAttribute(a.position, i).applyMatrix4(m)
        pos.push(tmp.x, tmp.y, tmp.z)
        tmp.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize()
        normal.push(tmp.x, tmp.y, tmp.z)
        color.push(col.r, col.g, col.b)
      }
      if (g.index) for (const i of g.index.array) idx.push(base + i)
      else for (let i = 0; i < a.position.count; i++) idx.push(base + i)
      pieces++
    }
    function finish() {
      if (!pos.length) return
      const g = new T.BufferGeometry()
      for (const [k, v] of [
        ['position', pos],
        ['normal', normal],
        ['color', color]
      ])
        g.setAttribute(k, new T.Float32BufferAttribute(v, 3))
      g.setIndex(idx)
      const m = new T.MeshPhongMaterial({
        vertexColors: true,
        side: T.DoubleSide,
        shininess: 21,
        specular: 0x211a0e,
        forceSinglePass: true
      })
      const mesh = new T.Mesh(g, m)
      mesh.name = node.name
      mesh.castShadow = mesh.receiveShadow = true
      node.add(mesh)
      pos.length = normal.length = color.length = idx.length = 0
    }
    function box(c, x, y, z, w, h, d, r) {
      add(unit, c, [x, y, z], [w, h, d], r)
    }
    function cyl(c, x, y, z, w, h, d = w, r) {
      add(round, c, [x, y, z], [w, h, d], r)
    }
    function ball(c, x, y, z, w, h = w, d = w) {
      add(orb, c, [x, y, z], [w, h, d])
    }
    function bar(c, a, b, w, d = w, circular = false) {
      const v = V(...a),
        end = V(...b),
        dp = end.clone().sub(v)
      add(
        circular ? round : unit,
        c,
        v.lerp(end, 0.5).toArray(),
        [w, dp.length(), d],
        new T.Quaternion().setFromUnitVectors(V(0, 1, 0), dp.normalize())
      )
    }
    function sweep(c, pts, r, segments = pts.length * 2) {
      const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), segments, r, 7, false)
      add(g, c, [0, 0, 0], [1, 1, 1])
      g.dispose()
    }
    function surface(c, at, n, m) {
      const v = [],
        indices = []
      for (let j = 0; j <= m; j++)
        for (let i = 0; i <= n; i++) {
          v.push(...at(i / n, j / m))
          const a = (n + 1) * j + i
          if (j && i) indices.push(a - n - 2, a - n - 1, a, a - n - 2, a, a - 1)
        }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(v, 3))
      g.setIndex(indices)
      g.computeVertexNormals()
      add(g, c, [0, 0, 0], [1, 1, 1])
      g.dispose()
    }
    return { node, box, cyl, ball, bar, sweep, surface, add }
  }
  const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i))
  // Consecutive sides share a corner. Positive z faces the viewer.
  function ring(x, z, n, fn) {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < n; j++) {
        const t = (2 * j) / n - 1
        const [a, b] = [
          [x * t, z],
          [x, -z * t],
          [-x * t, -z],
          [-x, z * t]
        ][i]
        fn(a, b, i * n + j, i, j)
      }
  }
  function sides(x, z, fn) {
    for (const k of [-1, 1])
      for (const flip of [false, true]) {
        const L = flip ? z : x,
          R = flip ? x : z
        const xyz = (a, y, b = 0) => (flip ? [k * (R + b), y, a] : [a, y, k * (R + b)])
        const rect = (g, c, a, y, b, w, h, d) => g.box(c, ...xyz(a, y, b), flip ? d : w, h, flip ? w : d)
        fn(L, xyz, rect, k, flip)
      }
  }
  function foundation() {
    const pad = part(0, '基座', 0, [0, 0.42, 0])
    pad.box(shade(stone, 0.47), 0, 0.13, 0, 19.2, 0.26, 16.9)
    pad.box(shade(stone, 1.04), 0, 0.305, 0, 19.38, 0.09, 17)
    range(6, (k) => {
      const g = part(0, '花岗石', 0.05 + k * 0.09, [0, 1.1, 0])
      range(7, (j) =>
        g.box(shade(stone, 0.83 + 0.06 * ((k + j * 2) % 4)), (k - 2.5) * 3.15, 0.685, (j - 3) * 2.37, 3.134, 0.67, 2.355)
      )
      g.box(shade(stone, 1.25), (k - 2.5) * 3.21, 1.105, 0, 3.19, 0.17, 16.9)
    })
    const g = part(0, '压边与踏步', 0.7, [0, 1.5, 0.74])
    for (const sign of [-1, 1])
      range(6, (i) =>
        g.box(shade(stone, 1.2 - 0.04 * i), 0, 0.099 * (6 - i), sign * (8.59 + i * 0.32), 5, 0.198 * (6 - i), 0.332)
      )
    for (let i = 0; i < 4; i++) {
      const x = i % 2 ? 2.12 : -2.12,
        z = i < 2 ? 1.88 : -1.88
      g.box(stone, x, 1.27, z, 1.08, 0.16, 1.08)
      g.cyl(shade(stone, 0.8), x, 1.45, z, 0.98, 0.2)
    }
  }
  function post(g, x, z, b, h, w, main = false) {
    const y = b + h
    g.cyl(shade(stone, 0.8), x, b + 0.11, z, w * 1.58, 0.22)
    g.cyl(shade(stone, 1.24), x, b + 0.245, z, w * 1.31, 0.05)
    g.cyl(main ? shade(wood, 1.25) : wood, x, b + 0.27 + (h - 0.27) / 2, z, w, h - 0.27)
    for (const level of [b + 0.42, y - 0.26]) {
      g.cyl(hard, x, level, z, w * 1.1, 0.23)
      g.cyl(gilt, x, level + 0.08, z, w * 1.13, 0.038)
    }
  }
  function beams(g, x, z, y, h) {
    sides(x, z, (L, xyz, rect) => {
      rect(g, beam, 0, y, 0, L * 2 + 0.48, h, 0.39)
      rect(g, gilt, 0, y + 0.28 * h, 0.203, L * 2 + 0.42, h * 0.064, 0.021)
      rect(g, wood, 0, y - 0.41 * h, 0.02, L * 2 + 0.56, h * 0.17, 0.44)
    })
  }
  function doors(level, x, z, y, h, order, rangeT, open) {
    sides(x, z, (L, xyz, rect, k, side) => {
      const N = side ? 8 : 10,
        w = (2 * L) / N
      range(N, (i) => {
        const a = -L + w * (i + 0.5),
          v = xyz(a, y, 0)
        const g = part(level, '隔扇', order + rangeT * (side ? 0.45 : 0) + (rangeT * 0.5 * i) / N, [
          v[0] * 0.14,
          1.1,
          v[2] * 0.14
        ])
        rect(g, shade(wood, 0.68), a, y + h * 0.185, 0, w - 0.03, h * 0.37, 0.16)
        rect(g, wood, a, y + h * 0.185, 0.11, w * 0.77, h * 0.27, 0.07)
        rect(
          g,
          open && i >= N / 2 - 1 && i <= N / 2 ? hard : shade(pane, 0.9 + 0.13 * (i % 3)),
          a,
          y + h * 0.68,
          0,
          w - 0.04,
          h * 0.6,
          0.09
        )
        for (const s of [-1, 1]) rect(g, beam, a + s * w * 0.46, y + h * 0.5, 0.08, w * 0.085, h, 0.13)
        for (const t of [0.04, 0.36, 0.95, 0.99]) rect(g, beam, a, y + h * t, 0.105, w, 0.09, 0.115)
        range(3, (j) => rect(g, wood, a + w * (j - 1) * 0.227, y + h * 0.66, 0.1, 0.046, h * 0.58, 0.08))
        range(6, (j) => rect(g, wood, a, y + h * (0.425 + 0.093 * j), 0.106, w, 0.047, 0.086))
        rect(g, gilt, a, y + h * 0.32, 0.127, w * 0.62, 0.032, 0.04)
      })
    })
  }
  function brackets(g, x, z, y, scale = 1) {
    const b = (c, a, u, v, w, h, d) => g.box(c, x + a * scale, y + u * scale, z + v * scale, w * scale, h * scale, d * scale)
    b(hard, 0, 0, 0, 0.47, 0.17, 0.47)
    for (const k of [-1, 1])
      for (const side of [0, 1]) {
        const p = (v, h) => [x + v * k * side * scale, y + h * scale, z + v * k * (1 - side) * scale]
        g.bar(wood, p(0.08, 0.05), p(0.67, 0.47), 0.19 * scale, 0.2 * scale)
        g.bar(beam, p(0.52, 0.43), p(0.98, 0.62), 0.15 * scale, 0.16 * scale)
        b(jade, 0.67 * k * side, 0.51, 0.67 * k * (1 - side), 0.26, 0.19, 0.26)
        b(gilt, 0.69 * k * side, 0.62, 0.69 * k * (1 - side), 0.28, 0.045, 0.28)
      }
    b(wood, 0, 0.71, 0, 2.1, 0.18, 0.27)
    b(wood, 0, 0.82, 0, 0.27, 0.17, 2.1)
  }
  function railing(g, x, z, y, stoneRail = false) {
    const col = stoneRail ? shade(stone, 1.22) : wood
    sides(x, z, (L, xyz, rect, k, side) => {
      const n = stoneRail ? 10 : 8,
        w = (2 * L) / n
      for (let i = 0; i < n; i++) {
        if (stoneRail && !side && [4, 5].includes(i)) continue
        const a = -L + (i + 0.5) * w
        for (const yy of [0.13, 0.77, 0.93]) rect(g, col, a, y + yy, 0, w, 0.115, 0.14)
        for (const t of [-1, 1]) {
          g.bar(col, xyz(a - t * w * 0.42, y + 0.19), xyz(a + t * w * 0.42, y + 0.71), 0.065, 0.074)
          rect(g, col, a + t * w * 0.48, y + 0.54, 0, 0.1, 1.08, 0.13)
        }
        rect(g, stoneRail ? stone : beam, a, y + 0.45, 0, 0.16, 0.64, 0.13)
        if (i % 2 === 0) g.ball(stoneRail ? stone : gilt, ...xyz(a - w * 0.48, y + 1.11), 0.19)
      }
    })
  }
  // Each slope is ruled from a curved eave into its own ridge. Neighbouring corners share the exact same seam.
  function roof(step, level, x, z, y, h, ix, iz, start, period) {
    const crown = level === 3
    const high = crown ? cfg.roofRise * h : h
    const corners = 1.61 * cfg.wing
    const dome = (a) => (crown ? 0.46 * Math.sin(Math.PI * a) ** 2 : 0)
    const front = (u, t) => {
      const a = Math.abs(u)
      return [
        u * (x + (ix - x) * t),
        y +
          high * (crown ? 0.16 * t + 0.84 * t * t * (2.45 - 1.45 * t) : 0.4 * t + 0.6 * t * t) +
          corners * a ** 5 * (1 - t) ** 2.6 +
          dome(a) * t,
        z + (iz - z) * t
      ]
    }
    for (const k of [-1, 1])
      for (const flip of [false, true]) {
        const f = (u, t, dy = 0) => {
          const p = front(flip ? 1 : u, t)
          return flip ? [k * p[0], p[1] + dy, u * p[2]] : [p[0], p[1] + dy, k * p[2]]
        }
        const n = Math.round((cfg.tileCount * (flip ? z : x)) / 10)
        const count = 6
        for (let i = 0; i < count; i++) {
          const order = start + period * (0.06 + (k === 1 ? 0.19 : 0) + (flip ? 0.26 : 0) + (0.32 * i) / count)
          const offset = [flip ? 1.2 * k : 0, 2.9, flip ? 0 : 1.2 * k]
          const g = part(step, level + '重檐 · 瓦面', order, offset)
          const j0 = Math.round((i * n) / count),
            j1 = Math.round(((i + 1) * n) / count)
          const u = (a) => -1 + (2 * (j0 + a * (j1 - j0))) / n
          g.surface(shade(tile, 0.82), (a, t) => f(u(a), t), 12, 16)
          g.surface(beam, (a, t) => f(u(a), t, -0.185), 12, 14)
          g.surface(wood, (a, t) => f(u(a), 0, -0.185 * t), 12, 1)
          for (const [dy, r, c] of [
            [-0.18, 0.064, beam],
            [-0.012, 0.045, gilt]
          ])
            g.sweep(
              c,
              range(8, (j) => f(u(j / 7), 0, dy)),
              r
            )
          for (let j = j0; j < j1; j++) {
            const a = -1 + (2 * (j + 0.5)) / n
            const sample = range(13, (b) => f(a, b / 12, 0.018))
            g.sweep(shade(tile, 1.1 + 0.08 * (j % 3)), sample, 0.082, 16)
            g.ball(gilt, ...f(a, 0, 0.012), 0.175, 0.172, 0.175)
            g.sweep(
              wood,
              range(8, (b) => f(a, b / 7, -0.2)),
              0.066,
              9
            )
          }
        }
        if (!flip)
          for (const sign of [-1, 1]) {
            const g = part(step, '翼角与垂脊', start + 0.93 * period, [0, 2.5, 0])
            const curve = range(17, (b) => f(sign, b / 16, 0.137))
            const pt = curve[0]
            const tip = (d, h) => [pt[0] + d * sign, pt[1] + h, pt[2] + k * d * 0.84]
            curve.unshift(tip(0.36, 0.72), tip(0.28, 0.3))
            g.sweep(hard, curve, 0.114, 36)
            g.sweep(
              shade(gilt, 0.86),
              curve.map(([x, y, z]) => [x, y + 0.1, z]),
              0.052,
              36
            )
            g.sweep(beam, [tip(-0.57, -0.15), tip(-0.31, 0.13), tip(0.06, 0.25), tip(0.24, 0.47)], 0.092)
            g.ball(gilt, ...tip(0.33, 0.7), 0.165)
            const p = tip(-0.09, -0.29)
            g.cyl(hard, p[0], p[1] - 0.26, p[2], 0.035, 0.54)
            g.cyl(gilt, p[0], p[1] - 0.62, p[2], 0.19, 0.2)
            g.ball(hard, p[0], p[1] - 0.78, p[2], 0.1)
          }
      }
    if (crown) {
      const g = part(8, '合脊', 0.86, [0, 2.8, 0])
      const path = range(41, (j) => front(j / 20 - 1, 1))
      for (const [dy, c, r] of [
        [0.06, beam, 0.18],
        [0.24, gilt, 0.081],
        [0.33, hard, 0.06]
      ])
        g.sweep(
          c,
          path.map(([a, b, d]) => [a, b + dy, d]),
          r,
          56
        )
      const b = y + high
      const cap = part(8, '宝顶', 1, [0, 3.2, 0])
      cap.cyl(beam, 0, b + 1.08, 0, 0.15, 1.9)
      ;[0.62, 0.88, 1.22, 1.51, 1.8, 2.1].forEach((dy, i) => {
        const w = [0.76, 0.42, 0.53, 0.36, 0.29, 0.14][i]
        cap.ball(i % 2 ? gilt : hard, 0, b + dy, 0, w, w * 0.85)
      })
    }
  }
  function tower() {
    foundation()
    for (let i = 0; i < 4; i++)
      post(part(1, '通高金柱', i / 3, [0, 5, 0]), i % 2 ? 2.12 : -2.12, i < 2 ? 1.88 : -1.88, 1.55, 12.84, 0.665, true)
    for (const [x, z, n, h] of [
      [5.37, 4.37, 3, 8.46],
      [7.72, 6.49, 5, 3.28]
    ]) {
      ring(x, z, n, (a, b, i) =>
        post(
          part(2, n === 3 ? '廊柱' : '檐柱', i / (n * 9) + (n === 5 ? 0.53 : 0), [0, 3.6, 0]),
          a,
          b,
          1.19,
          h,
          n === 3 ? 0.46 : 0.425
        )
      )
    }
    for (let i = 0; i < 3; i++) {
      const g = part(3, '梁枋', i * 0.17, [0, 1.5, 0])
      beams(g, [2.12, 5.37, 7.72][i], [1.88, 4.37, 6.49][i], 4.34, 0.39)
    }
    doors(3, 5.16, 4.14, 1.2, 2.96, 0.39, 0.58, true)
    ring(7.72, 6.49, 5, (a, b, i) => brackets(part(4, '斗拱', i / 22, [0, 1.5, 0]), a, b, 4.56))
    const lower = part(4, '承檐枋', 0.97, [0, 1.4, 0])
    beams(lower, 8.42, 7.18, 5.33, 0.25)
    const ground = part(3, '石栏杆', 0.94, [0, 1.25, 0])
    railing(ground, 9.33, 8.0, 1.19, true)
    roof(5, 1, 10.06, 8.52, 5.62, 1.55, 6.02, 5.01, 0.01, 0.99)
    const mid = part(6, '明廊楼板', 0, [0, 1.48, 0])
    mid.box(beam, 0, 7.17, 0, 12.3, 0.3, 10.3)
    beams(mid, 5.97, 4.95, 7.26, 0.26)
    doors(6, 3.87, 3.25, 7.32, 2.25, 0.08, 0.36, false)
    const rail = part(6, '明廊栏杆', 0.44, [0, 1.28, 0])
    railing(rail, 5.97, 4.94, 7.35)
    const mb = part(6, '二层梁', 0.55, [0, 1.1, 0])
    beams(mb, 5.37, 4.37, 9.55, 0.31)
    ring(5.37, 4.37, 3, (a, b, i) => brackets(part(6, '二层斗拱', 0.62 + i * 0.032, [0, 1.25, 0]), a, b, 9.72, 0.77))
    roof(7, 2, 8.14, 7.03, 10.54, 1.38, 4.06, 3.45, 0, 0.46)
    const top = part(7, '上层楼板', 0.51, [0, 1.2, 0])
    top.box(beam, 0, 11.87, 0, 8.32, 0.25, 7.02)
    ring(3.95, 3.27, 3, (a, b, i) => post(part(7, '上层柱', 0.54 + 0.01 * i, [0, 1.6, 0]), a, b, 11.99, 2.28, 0.32))
    doors(7, 3.8, 3.13, 12.0, 2.12, 0.67, 0.17, false)
    const tb = part(7, '上层枋', 0.86, [0, 1.0, 0])
    beams(tb, 3.95, 3.27, 14.19, 0.34)
    ring(3.95, 3.27, 3, (a, b, i) => brackets(part(7, '上层斗拱', 0.87 + i * 0.011, [0, 1.1, 0]), a, b, 14.38, 0.76))
    roof(8, 3, 6.72, 5.89, 15.08, 2.88, 4.27, 0, 0.0, 0.84)
    const board = part(9, '岳阳楼匾', 0.05, [0, 0.38, 3.3])
    board.box(beam, 0, 13.09, 3.67, 4.93, 1.65, 0.26)
    board.box(gilt, 0, 13.09, 3.81, 4.81, 1.56, 0.07)
    const sign = new T.Mesh(new T.PlaneGeometry(4.7, 1.46), new T.MeshBasicMaterial({ map: plaque }))
    sign.position.set(0, 13.09, 3.853)
    sign.name = '金字'
    board.node.add(sign)
  }
  if (P.model === 'yueyang') tower()
  else {
    P.steps.forEach(({ parts }, i) =>
      parts.forEach((p, j) => {
        const g = part(i, P.steps[i].name, j / Math.max(1, parts.length - 1), p.from ?? [0, 3, 0])
        const geom =
          p.shape === 'sphere'
            ? orb
            : p.shape === 'cylinder'
              ? round
              : p.shape === 'cone'
                ? new T.CylinderGeometry(p.top * 0.5, 0.5, 1, 32)
                : unit
        g.add(
          geom,
          p.color,
          p.at,
          p.size,
          p.rotation.map((a) => a * rad)
        )
        if (p.shape === 'cone') geom.dispose()
      })
    )
  }
  for (const u of units) u.finish()
  if (P.model !== 'yueyang') {
    const b = new T.Box3().setFromObject(model),
      mid = b.getCenter(V()),
      size = b.getSize(V())
    const s = 16 / Math.max(size.x, size.y, size.z)
    model.scale.setScalar(s)
    model.position.set(-mid.x * s, -b.min.y * s, -mid.z * s)
  }
  return { model, units, pieces }
}
