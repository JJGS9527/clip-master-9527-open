/**
 * 层叠结构 layer-11…20 的画法（前 10 款见 fxAdLayer.ts）。
 */
import { clamp, E, mixColor, rgba } from './motionLib/kit'
import { numParam, strParam } from './motionParams'
import { write } from './fxAdKit'
import { card, pose, shown } from './fxAdScene'
import { tower, type LayerCtx } from './fxAdLayerKit'

/** 塔旁边的注释卡（左注释塔 / 右注释塔） */
function notes(L: LayerCtx, rows: Array<{ x: number; y: number; w: number; h: number }>, x0: number, x1: number, flip: boolean): void {
  const { s } = L
  const c = s.c
  rows.forEach((r, k) => {
    const it = L.items[k]!
    if (!it.note) return
    const cw = Math.abs(x1 - x0)
    const cx = (x0 + x1) / 2
    const ch = r.h * 0.78
    const ok = card(s, k + 10, pose(s, cx, r.y, cw, ch, { yaw: flip ? 0.5 : -0.5, depth: 0.6, pitch: 0.3 }), (g, w, h) => {
      g.fillStyle = s.sk.accent
      g.fillRect(flip ? 0 : w - w * 0.02, 0, w * 0.02, h)
      write(g, it.note, flip ? w * 0.08 : w * 0.92, h / 2, h * 0.38, w * 0.84, s.sk.ink, 650, flip ? 'left' : 'right', s.sk.font)
    }, { delay: 0.3 + k * s.stagger, face: mixColor(s.sk.face, s.sk.accent2, 0.22) })
    const a = shown(s, 0.45 + k * s.stagger)
    if (!ok || a <= 0.01) return
    c.save()
    c.globalAlpha *= a
    c.strokeStyle = rgba(s.sk.accent, 0.75)
    c.lineWidth = Math.max(1, s.S * 0.0028)
    const from = flip ? x0 : x1
    const to = r.x + (flip ? 1 : -1) * r.w * 0.5
    c.beginPath(); c.moveTo(from, r.y); c.lineTo(to, r.y); c.stroke()
    c.fillStyle = s.sk.accent
    c.beginPath(); c.arc(to, r.y, s.S * 0.006, 0, Math.PI * 2); c.fill()
    c.restore()
  })
}

export function drawLayerB(L: LayerCtx, i: number): void {
  const { s, n } = L
  const b = s.box
  switch (i) {
    case 10:
      tower(L, { width: () => 0.8, shift: (k) => (k % 2 ? 0.08 : -0.08), gap: 0.1 })
      return
    case 11: {
      const room = L.bottom - L.top
      const W0 = L.W * 0.96
      const H0 = room * 0.97
      const mt = Math.min(H0 / (n + 1.6), W0 * 0.12)
      const mx = Math.min(W0 * 0.06, mt * 0.7)
      const Y0 = L.top + room * 0.015
      for (let k = 0; k < n; k += 1) {
        const top = Y0 + k * mt
        const bottom = Y0 + H0 - k * mt * 0.35
        const w = W0 - k * 2 * mx
        const it = L.items[k]!
        const inner = k === n - 1
        const lit = k === L.hot ? 1 : 0
        card(s, k + 1, pose(s, L.cx, (top + bottom) / 2, w, bottom - top, { yaw: s.F * 0.4, depth: 0.5, z: k * L.W * 0.012 }), (g, cw, chh) => {
          const strip = inner ? chh : mt
          const size = inner ? Math.min(strip * 0.3, cw * 0.1) : strip * 0.46
          write(g, it.name, inner ? cw / 2 : mx * 0.6, strip / 2, size * s.sk.titleScale, cw * 0.6, lit ? s.sk.accent : s.sk.ink, 800, inner ? 'center' : 'left', s.sk.font)
          if (it.note && !inner) write(g, it.note, cw - mx * 0.6, strip / 2, strip * 0.28, cw * 0.36, s.sk.sub, 650, 'right', s.sk.font)
          if (it.note && inner) write(g, it.note, cw / 2, strip / 2 + size * 1.1, size * 0.5, cw * 0.8, s.sk.sub, 650, 'center', s.sk.font)
        }, { delay: 0.1 + k * s.stagger, face: mixColor(s.sk.face, s.sk.accent2, 0.1 + 0.5 * (k / Math.max(1, n - 1)) * 0.4), lit, still: k > 0 })
      }
      return
    }
    case 12: {
      const start = 0.12 + n * s.stagger + s.inSec
      const hold = Math.max(0.2, numParam(s.v, 'holdSec', 0.9))
      const phase = Math.max(0, s.T - start) / hold
      const active = Math.floor(phase) % n
      const pop = E.out3(clamp((phase % 1) * 3)) * clamp((s.T - start) * 4)
      const rows = tower(L, { width: (k) => 1 - k * 0.05, gap: 0.14, lit: (k) => (k === active ? pop : 0), z: (k) => (k === active ? pop * L.W * 0.04 : 0) })
      const r = rows[active]
      const a = shown(s, start) * pop
      if (r && a > 0.01) {
        const c = s.c
        const x = r.x - s.F * (r.w * 0.5 + s.S * 0.03)
        c.save()
        c.globalAlpha *= a
        c.fillStyle = s.sk.accent
        c.beginPath()
        const d = s.S * 0.025 * -s.F
        c.moveTo(x, r.y); c.lineTo(x - d, r.y - Math.abs(d) * 0.7); c.lineTo(x - d, r.y + Math.abs(d) * 0.7)
        c.closePath(); c.fill()
        c.restore()
      }
      return
    }
    case 13: {
      const period = Math.max(0.3, numParam(s.v, 'pulseSec', 1.8))
      const room = L.bottom - L.top
      const sh = room / (n + (n - 1) * 0.22 + 0.45)
      const q = (s.t / period) % 1
      const py = L.bottom - sh * 0.5 - q * sh * (n - 1) * 1.22
      const rows = tower(L, { width: (k) => 0.88 - k * 0.04, gap: 0.22, lit: (k) => clamp(1 - Math.abs(py - (L.bottom - sh * (0.5 + k * 1.22))) / (sh * 0.9)) })
      const a = shown(s, 0.3 + n * s.stagger)
      if (a > 0.01 && rows.length) {
        const c = s.c
        const x = rows[0]!.x - s.F * (rows[0]!.w * 0.5 + s.S * 0.035)
        c.save()
        c.globalAlpha *= a
        c.strokeStyle = rgba(s.sk.accent, 0.4)
        c.lineWidth = Math.max(2, s.S * 0.006)
        c.beginPath(); c.moveTo(x, rows[0]!.y); c.lineTo(x, rows[n - 1]!.y); c.stroke()
        const glow = c.createRadialGradient(x, py, 0, x, py, s.S * 0.04)
        glow.addColorStop(0, rgba(s.sk.accent2, 1))
        glow.addColorStop(1, rgba(s.sk.accent2, 0))
        c.fillStyle = glow
        c.fillRect(x - s.S * 0.04, py - s.S * 0.04, s.S * 0.08, s.S * 0.08)
        c.fillStyle = s.sk.accent
        c.beginPath(); c.arc(x, py, s.S * 0.009, 0, Math.PI * 2); c.fill()
        c.restore()
      }
      return
    }
    case 14:
    case 15: {
      const left = i === 14
      const towerX = b.x + b.w * (left ? 0.68 : 0.32)
      const rows = tower(L, { width: (k) => 0.5 - k * 0.025, gap: 0.16, cx: towerX, bare: true, yaw: 0.4 })
      const x0 = left ? b.x + b.w * 0.02 : b.x + b.w * 0.6
      const x1 = left ? b.x + b.w * 0.4 : b.x + b.w * 0.98
      notes(L, rows, left ? x0 : x1, left ? x1 : x0, !left)
      return
    }
    case 16: {
      const gap = numParam(s.v, 'gapK', 0.45)
      tower(L, { width: (k) => 0.92 - k * 0.04, gap, lift: (k) => Math.sin(s.t * 1.4 + k * 1.1) * (L.bottom - L.top) * 0.012 * s.sway })
      return
    }
    case 17: {
      const close = Math.max(0.1, numParam(s.v, 'closeSec', 1.2))
      const k0 = E.io3(clamp((s.T - 0.3 - n * s.stagger * 0.6) / close))
      const open = 1 - k0
      tower(L, {
        width: () => 0.9, gap: 0.03 + 0.9 * open, depth: 10,
        shift: (k) => open * (k % 2 ? 0.12 : -0.12), roll: (k) => open * (k % 2 ? 0.14 : -0.14),
        lit: (k) => (k0 > 0.98 ? 0.25 + 0.25 * Math.sin(s.t * 3 - k) : 0)
      })
      return
    }
    case 18: {
      const pull = E.out3(clamp((s.T - 0.5 - n * s.stagger) / 0.6))
      const hot = clamp(L.hot, 0, n - 1)
      tower(L, {
        width: (k) => (k === hot ? 0.86 + 0.18 * pull : 0.86), gap: 0.12,
        shift: (k) => (k === hot ? 0.12 * pull : -0.03 * pull), lit: (k) => (k === hot ? pull : 0), z: (k) => (k === hot ? pull * L.W * 0.08 : 0)
      })
      return
    }
    default: {
      const split = Math.round(clamp(numParam(s.v, 'split', 3), 1, n - 1))
      const heads = [strParam(s.v, 'leftHead', '硬件'), strParam(s.v, 'rightHead', '软件')]
      const room = L.bottom - L.top
      const headH = room * 0.14
      const sub: LayerCtx = { ...L, top: L.top + headH * 1.3 }
      const colW = L.W * 0.48
      const cols = [L.cx - L.W * 0.255, L.cx + L.W * 0.255]
      ;[L.items.slice(0, split), L.items.slice(split)].forEach((list, col) => {
        if (heads[col]) card(s, 20 + col, pose(s, cols[col]!, L.top + headH * 0.6, colW * 0.8, headH, { depth: 0.6, yaw: s.F * 0.4 }), (g, w, h) => {
          write(g, heads[col]!, w / 2, h / 2, h * 0.5 * s.sk.titleScale, w * 0.86, s.sk.face, 800, 'center', s.sk.font)
        }, { face: col ? s.sk.accent2 : s.sk.accent, delay: 0.05 })
        tower(sub, { items: list, slots: Math.max(split, n - split), numFrom: col ? split : 0, width: () => 1, W: colW, cx: cols[col], gap: 0.12, yaw: 0.5 })
      })
    }
  }
}
