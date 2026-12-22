/**
 * 依赖接力 flow-11…20 的画法（前 10 款见 fxAdFlow.ts）。
 */
import { clamp, E, mixColor, rgba } from './motionLib/kit'
import { numParam, strParam } from './motionParams'
import { write } from './fxAdKit'
import { card, entry, pose, shown } from './fxAdScene'
import { dotAt, link, relay, rowXs, stepFace, type FlowCtx, type Pt } from './fxAdFlowKit'

export function drawFlowB(F: FlowCtx, i: number): void {
  const { s, items, n, top, room, cx, W } = F
  const midY = top + room / 2
  const c = s.c
  switch (i) {
    case 10: {
      const period = Math.max(1, numParam(s.v, 'spinSec', 16))
      const center = strParam(s.v, 'center', 'GPU')
      const rx = W * 0.38
      const ry = room * 0.34
      const cw = Math.min(W * 0.22, rx * 0.7)
      const ch = Math.min(room * 0.24, cw * 0.6)
      const spin = (s.t / period) * Math.PI * 2
      const list = items.map((it, k) => {
        const a = (k / n) * Math.PI * 2 + spin
        return { it, k, a, x: cx + Math.cos(a) * rx, y: midY + Math.sin(a) * ry, z: Math.sin(a) }
      }).sort((p, q) => p.z - q.z)
      const back = list.filter((o) => o.z < 0)
      const front = list.filter((o) => o.z >= 0)
      const orbit = (o: typeof list[number]): void => {
        link(s, cx, midY, o.x, o.y, 0.3 + o.k * s.stagger, { dot: dotAt(s, o.k / n), head: false, dashed: true, width: 0.6 })
        card(s, o.k + 1, pose(s, o.x, o.y, cw * (0.85 + 0.15 * o.z), ch * (0.85 + 0.15 * o.z), { yaw: Math.cos(o.a) * 0.6 }), stepFace(F, o.it, o.k, { size: 0.34 }),
          { delay: 0.2 + o.k * s.stagger, alpha: 0.6 + 0.4 * (o.z + 1) / 2, still: true })
      }
      back.forEach(orbit)
      card(s, 0, pose(s, cx, midY, Math.min(W * 0.26, room * 0.6), Math.min(room * 0.36, W * 0.16), { depth: 2.6 }), (g, w, h) =>
        write(g, center, w / 2, h / 2, h * 0.4 * s.sk.titleScale, w * 0.86, s.sk.face, 900, 'center', s.sk.font), { face: s.sk.accent, delay: 0.05, lit: 0.5 })
      front.forEach(orbit)
      return
    }
    case 11: {
      const half = Math.ceil(n / 2)
      const lanes = [items.slice(0, half), items.slice(half)]
      const names = [strParam(s.v, 'laneA', '训练'), strParam(s.v, 'laneB', '推理')]
      const labelW = W * 0.14
      const rowW = W - labelW - W * 0.03
      const cols = Math.max(half, n - half)
      lanes.forEach((lane, li) => {
        const y = top + room * (li ? 0.74 : 0.26)
        const lx = cx - W / 2 + labelW / 2
        if (names[li]) card(s, 20 + li, pose(s, lx, y, labelW, room * 0.2, { depth: 1.6, yaw: 0.4 }), (g, w, h) =>
          write(g, names[li]!, w / 2, h / 2, Math.min(h * 0.36, w * 0.28) * s.sk.titleScale, w * 0.86, s.sk.face, 800, 'center', s.sk.font), { face: li ? s.sk.accent2 : s.sk.accent, delay: 0.05 })
        const gap = rowW * 0.05
        const cw = (rowW - gap * (cols - 1)) / cols
        const ch = Math.min(room * 0.34, cw * 0.72)
        const pts: Pt[] = lane.map((_, k) => ({ x: cx - W / 2 + labelW + W * 0.03 + cw / 2 + k * (cw + gap), y, w: cw, h: ch }))
        pts.forEach((r, k) => card(s, li * half + k, pose(s, r.x, r.y, cw, ch, { yaw: 0.4 * s.F }), stepFace(F, lane[k]!, li * half + k, { size: 0.3 }), { delay: 0.15 + (li * half + k) * s.stagger }))
        relay({ ...F, items: lane, n: lane.length }, pts)
      })
      return
    }
    case 12: {
      const outcome = strParam(s.v, 'outcome', '一个回答')
      const rows = n + 1
      const ch = room / (rows + (rows - 1) * 0.22)
      const pts: Pt[] = []
      for (let k = 0; k < n; k += 1) {
        const w = W * (0.94 - (k * 0.5) / Math.max(1, n))
        pts.push({ x: cx, y: top + ch / 2 + k * ch * 1.22, w, h: ch })
      }
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, r.w, ch, { pitch: 0.8, depth: 1.6 }), (g, w, h) => {
        write(g, items[k]!.name, w * 0.06, h / 2, h * 0.44 * s.sk.titleScale, w * 0.5, s.sk.ink, 800, 'left', s.sk.font)
        if (items[k]!.note) write(g, items[k]!.note, w * 0.94, h / 2, h * 0.3, w * 0.4, s.sk.sub, 650, 'right', s.sk.font)
      }, { delay: 0.1 + k * s.stagger }))
      const oy = top + ch / 2 + n * ch * 1.22
      const ow = W * 0.36
      card(s, n, pose(s, cx, oy, ow, ch, { depth: 2.4 }), (g, w, h) => write(g, outcome, w / 2, h / 2, h * 0.46 * s.sk.titleScale, w * 0.86, s.sk.face, 800, 'center', s.sk.font),
        { face: s.sk.accent, delay: 0.1 + n * s.stagger, lit: 0.4 })
      relay(F, [...pts, { x: cx, y: oy, w: ow, h: ch }], { vertical: true })
      return
    }
    case 13: {
      const hold = Math.max(0.15, numParam(s.v, 'holdSec', 0.8))
      const start = 0.1 + n * s.stagger + s.inSec * 0.6
      const on = s.T < start ? -1 : Math.floor((s.T - start) / hold) % n
      const { xs, cw } = rowXs(F, n, W, 0.05)
      const ch = Math.min(room * 0.62, cw * 1.1)
      const pts = xs.map((x) => ({ x, y: midY, w: cw, h: ch }))
      pts.forEach((r, k) => {
        const lit = k === on ? 1 : 0
        card(s, k, pose(s, r.x, r.y - lit * room * 0.03, cw, ch, { yaw: 0.4 * s.F, z: lit * W * 0.03 }), stepFace(F, items[k]!, k, { lit }),
          { delay: 0.1 + k * s.stagger, lit, face: lit ? mixColor(s.sk.face, s.sk.accent2, 0.35) : s.sk.face })
      })
      relay(F, pts)
      return
    }
    case 14: {
      const beamSec = Math.max(0.2, numParam(s.v, 'beamSec', 1.6))
      const { xs, cw } = rowXs(F, n, W, 0.08)
      const ch = Math.min(room * 0.44, cw * 0.9)
      const pts = xs.map((x, k) => ({ x, y: midY + (k % 2 ? 1 : -1) * room * 0.2, w: cw, h: ch }))
      const start = 0.2 + s.inSec * 0.5
      const prog = clamp((s.T - start) / beamSec) * (n - 1)
      const a = shown(s, start)
      if (a > 0.01) {
        c.save()
        c.globalAlpha *= a
        c.lineCap = 'round'
        for (const [wd, col] of [[0.024, rgba(s.sk.accent2, 0.35)], [0.008, s.sk.accent]] as const) {
          c.strokeStyle = col
          c.lineWidth = Math.max(2, s.S * wd)
          c.beginPath()
          c.moveTo(pts[0]!.x, pts[0]!.y)
          for (let k = 1; k < n; k += 1) {
            const f = clamp(prog - (k - 1))
            if (f <= 0) break
            c.lineTo(pts[k - 1]!.x + (pts[k]!.x - pts[k - 1]!.x) * f, pts[k - 1]!.y + (pts[k]!.y - pts[k - 1]!.y) * f)
          }
          c.stroke()
        }
        if (prog >= n - 1) {
          const q = dotAt(s) * (n - 1)
          const k = Math.min(n - 2, Math.floor(q))
          const f = q - k
          const x = pts[k]!.x + (pts[k + 1]!.x - pts[k]!.x) * f
          const y = pts[k]!.y + (pts[k + 1]!.y - pts[k]!.y) * f
          c.fillStyle = s.sk.face
          c.beginPath(); c.arc(x, y, s.S * 0.008, 0, Math.PI * 2); c.fill()
        }
        c.restore()
      }
      pts.forEach((r, k) => {
        const lit = clamp(prog - k + 1) * (k <= prog + 0.01 ? 1 : 0)
        card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: 0.4 * s.F }), stepFace(F, items[k]!, k, { lit, size: 0.28 }), { delay: 0.1 + k * s.stagger, lit: lit * 0.5 })
      })
      return
    }
    case 15: {
      const pts: Pt[] = items.map((_, k) => {
        const f = n > 1 ? k / (n - 1) : 1
        const sc = 0.55 + 0.45 * f
        const cw = W * 0.4 * sc
        const ch = Math.min(room * 0.7, W * 0.3) * sc
        return { x: cx - W * 0.3 + W * 0.6 * f, y: top + room * (0.42 + 0.12 * f), w: cw, h: ch }
      })
      const q = dotAt(s) * (n - 1)
      const a = shown(s, 0.2)
      if (a > 0.01 && n > 1) {
        c.save()
        c.globalAlpha *= a
        c.strokeStyle = rgba(s.sk.accent, 0.5)
        c.setLineDash([s.S * 0.01, s.S * 0.008])
        c.lineWidth = Math.max(1, s.S * 0.003)
        c.beginPath(); c.moveTo(pts[0]!.x, pts[0]!.y + pts[0]!.h * 0.62); c.lineTo(pts[n - 1]!.x, pts[n - 1]!.y + pts[n - 1]!.h * 0.62); c.stroke()
        c.setLineDash([])
        const k = Math.min(n - 2, Math.floor(q))
        const f = q - k
        c.fillStyle = s.sk.accent
        c.beginPath()
        c.arc(pts[k]!.x + (pts[k + 1]!.x - pts[k]!.x) * f, pts[k]!.y + pts[k]!.h * 0.62 + (pts[k + 1]!.y + pts[k + 1]!.h * 0.62 - pts[k]!.y - pts[k]!.h * 0.62) * f, s.S * 0.009, 0, Math.PI * 2)
        c.fill()
        c.restore()
      }
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, r.w, r.h, { yaw: -0.7 * (1 - k / Math.max(1, n - 1)) + 0.2, z: k * W * 0.03 }), stepFace(F, items[k]!, k, { size: 0.26, align: k === n - 1 ? 'center' : 'left' }),
        { delay: 0.1 + k * s.stagger, lit: k === n - 1 ? 0.35 : 0 }))
      return
    }
    case 16: {
      const R = Math.min(W * 0.62, room * 1.8)
      const cyArc = top + room * 0.1 - R * 0.3
      const span = Math.min(1.35, (W * 0.95) / R)
      const cw = Math.min((W / n) * 0.95, room * 0.5)
      const ch = Math.min(room * 0.42, cw * 0.85)
      const pts: Pt[] = items.map((_, k) => {
        const a = (n > 1 ? k / (n - 1) - 0.5 : 0) * span
        return { x: cx + Math.sin(a) * R, y: Math.min(top + room - ch / 2, cyArc + Math.cos(a) * R * 0.62), w: cw, h: ch }
      })
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: ((r.x - cx) / (W * 0.5)) * -0.9 }), stepFace(F, items[k]!, k, { size: 0.28 }), { delay: 0.1 + k * s.stagger }))
      relay(F, pts, { bend: -0.12 })
      return
    }
    case 17: {
      const cols = Math.ceil(n / 2)
      const { xs, cw } = rowXs(F, cols, W, 0.14)
      const ch = Math.min(room * 0.32, cw * 0.62)
      const pts: Pt[] = items.map((_, k) => ({ x: xs[k % cols]!, y: top + room * (k < cols ? 0.26 : 0.74), w: cw, h: ch }))
      let li = 0
      for (let k = 0; k < n; k += 1) {
        const r = pts[k]!
        const right = k % cols < cols - 1 && pts[k + 1] && Math.floor((k + 1) / cols) === Math.floor(k / cols) ? pts[k + 1] : undefined
        const down = k < cols && pts[k + cols] ? pts[k + cols] : undefined
        if (right) link(s, r.x + cw / 2, r.y, right.x - cw / 2, right.y, 0.3 + li * 0.06, { dot: dotAt(s, li * 0.17), head: false })
        if (right) li += 1
        if (down) link(s, r.x, r.y + ch / 2, down.x, down.y - ch / 2, 0.3 + li * 0.06, { dot: dotAt(s, li * 0.17), head: false })
        if (down) li += 1
      }
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: 0.4 * s.F, pitch: 0.8, depth: 2 }), stepFace(F, items[k]!, k, { size: 0.34 }), { delay: 0.1 + k * s.stagger }))
      return
    }
    case 18: {
      const ch = room / (n + (n - 1) * 0.36)
      const cw = Math.min(W * 0.66, ch * 5)
      const pts: Pt[] = items.map((_, k) => ({ x: cx + (k % 2 ? 1 : -1) * W * 0.06, y: top + room - ch / 2 - k * ch * 1.36, w: cw, h: ch }))
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: 0.5 * s.F, depth: 1.6 }), (g, w, h) => {
        const pulse = E.out3(clamp(1 - Math.abs(dotAt(s) * (n - 1) - k)))
        g.fillStyle = mixColor(rgba(s.sk.accent2, 0.3), s.sk.accent, pulse)
        g.fillRect(0, 0, h * 0.16, h)
        write(g, items[k]!.name, h * 0.4, h / 2, h * 0.44 * s.sk.titleScale, w * 0.5, s.sk.ink, 800, 'left', s.sk.font)
        if (items[k]!.note) write(g, items[k]!.note, w * 0.95, h / 2, h * 0.28, w * 0.4, s.sk.sub, 650, 'right', s.sk.font)
        if (F.numbered) write(g, String(k + 1).padStart(2, '0'), w * 0.6, h / 2, h * 0.24, w * 0.08, s.sk.accent, 800, 'center', 'num')
      }, { delay: 0.1 + k * s.stagger }))
      relay(F, pts, { vertical: true })
      return
    }
    default: {
      const { xs, cw } = rowXs(F, n, W, 0.07)
      const ch = Math.min(room * 0.5, cw * 0.95)
      const y = top + room * 0.38
      const pts = xs.map((x) => ({ x, y, w: cw, h: ch }))
      pts.forEach((r, k) => card(s, k, pose(s, r.x, r.y, cw, ch, { yaw: 0.4 * s.F }), stepFace(F, items[k]!, k, { size: 0.28 }), { delay: 0.1 + k * s.stagger }))
      relay(F, pts)
      const last = pts[n - 1]!
      const first = pts[0]!
      const back = entry(s, 0.3 + n * s.stagger)
      if (back > 0) link(s, last.x, last.y + ch / 2, first.x, first.y + ch / 2, 0.3 + n * s.stagger, { bend: -0.35, dot: dotAt(s, 0.5), dashed: true })
    }
  }
}
