/** 三维动效 风格9「动效卡片」· 数据图表类（第二部分：整屏插入的大图表、看板）的画法 */
import { E, about, al, area, backOut, c01, chip, delta, enter, glowAt, glyph, glyphTile, lerp, line, markTile, measure, mix, pane, parseNum, fmtNum, pickGlyph, rr, screen, smooth, stroke, sweep, text, upTo, valueList, withBrand, avatar, phone, windowBox, circ, type MvArt, type Pt } from './fxEb7MvKit'
import { LAND, LAND_LAT0, LAND_STEP } from './fxEb7MvLand'

// ── 玻璃转化漏斗 ─────────────────────────────────────────────────────

const funnelStages: MvArt = {
  id: 'funnel-stages',
  uses: ['accent', 'accent2', 'look'],
  still: 2.8,
  sounds: [
    { at: 0.1, sfx: 'whoosh-down', gain: -16 },
    { at: 0.5, sfx: 'tick', gain: -18 },
    { at: 0.9, sfx: 'tick', gain: -18 },
    { at: 1.3, sfx: 'tick', gain: -18 },
    { at: 2.1, sfx: 'stamp', gain: -10 }
  ],
  draw: (x) => {
    const { c, U, R, pal } = x
    const labels = x.list('labels').slice(0, 4)
    const vals = valueList(x.s('values')).map((s) => Number(s.replace(/[^\d.]/g, '')))
    const n = Math.min(labels.length, vals.length)
    if (n < 2) return
    const W0 = Math.min(R.w * 0.86, 860 * U)
    const lh = Math.min((R.h * 0.78) / n, 200 * U)
    const cx = R.x + R.w / 2
    const y0 = R.y + R.h * 0.04
    for (let i = 0; i < n; i++) {
      const at = 0.1 + i * 0.4
      const k = x.k(at, 0.6, backOut(1.4))
      if (k <= 0) continue
      const wT = W0 * (1 - i * 0.16)
      const wB = W0 * (1 - (i + 1) * 0.16)
      const yt = y0 + i * (lh + 12 * U)
      const last = i === n - 1
      c.save()
      c.translate(0, (1 - k) * -80 * U)
      c.globalAlpha *= c01(k * 2)
      c.beginPath()
      c.moveTo(cx - wT / 2, yt)
      c.lineTo(cx + wT / 2, yt)
      c.lineTo(cx + wB / 2, yt + lh)
      c.lineTo(cx - wB / 2, yt + lh)
      c.closePath()
      const g = c.createLinearGradient(0, yt, 0, yt + lh)
      const col = last ? pal.accent : mix(pal.surface, '#ffffff', 0.16)
      g.addColorStop(0, mix(col, '#ffffff', 0.18))
      g.addColorStop(1, mix(col, '#000000', 0.2))
      c.shadowColor = last ? al(pal.accent, 0.6) : 'rgba(0,0,0,0.5)'
      c.shadowBlur = 40 * U
      c.shadowOffsetY = last ? 0 : 18 * U
      c.fillStyle = g
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.fillStyle = 'rgba(255,255,255,0.4)'
      c.fillRect(cx - wT / 2 + 6 * U, yt, wT - 12 * U, 2 * U)
      text(c, labels[i], cx, yt + lh * 0.3, { size: Math.min(28 * U, lh * 0.18), weight: 700, color: last ? 'rgba(255,255,255,0.85)' : al(pal.ink, 0.6), align: 'center' })
      const v = x.s('prefix') + Math.round(vals[i] * x.k(at + 0.1, 0.9)).toLocaleString('en-US') + x.s('suffix')
      text(c, v, cx, yt + lh * 0.64, { size: Math.min(80 * U, lh * 0.42), weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center', maxW: wB * 0.9 })
      c.restore()
    }
    // 印章：转化率
    const sk = c01((x.T - 2.1) / 0.32)
    if (sk > 0) {
      const res = x.s('result') || `${((vals[n - 1] / (vals[0] || 1)) * 100).toFixed(1)}%`
      const r = 96 * U
      const sy = y0 + n * (lh + 12 * U) + r * 0.6
      const sc = sk < 1 ? lerp(2.4, 1, E.p4i(sk)) : 1
      c.save()
      about(c, cx, sy, sc, -0.12)
      c.globalAlpha *= c01(sk * 2)
      c.shadowColor = al(pal.accent, 0.6)
      c.shadowBlur = 30 * U
      c.beginPath()
      c.arc(cx, sy, r, 0, Math.PI * 2)
      c.fillStyle = pal.accent
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.lineWidth = 4 * U
      c.strokeStyle = 'rgba(255,255,255,0.9)'
      c.stroke()
      text(c, res, cx, sy - r * 0.1, { size: r * 0.5, weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center', maxW: r * 1.6 })
      text(c, x.s('resultLabel'), cx, sy + r * 0.42, { size: r * 0.2, weight: 800, color: 'rgba(255,255,255,0.85)', align: 'center' })
      c.restore()
    }
  }
}

// ── 玻璃排行榜逆袭 ───────────────────────────────────────────────────

const leaderboard: MvArt = {
  id: 'leaderboard',
  uses: ['brand', 'accent', 'accent2', 'look'],
  still: 3.2,
  sounds: [
    { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
    { at: 0.8, sfx: 'swipe', gain: -16 },
    { at: 1.6, sfx: 'swipe', gain: -16 },
    { at: 2.6, sfx: 'achievement', gain: -10 }
  ],
  draw: (x) => {
    const { c, U, R, pal } = x
    const raw = x.list('labels').slice(0, 5)
    const labels = raw.map((s) => withBrand(s, x.brand))
    const vals = x.list('values').map(Number).slice(0, labels.length)
    const n = Math.min(labels.length, vals.length)
    if (n < 3) return
    let me = raw.findIndex((s) => s.includes('{brand}'))
    if (me < 0) me = n - 1
    const others = [...Array(n).keys()].filter((i) => i !== me).sort((a, b) => vals[b] - vals[a])
    // 品牌这一行：从最后一名爬到最终名次
    const final = [...Array(n).keys()].sort((a, b) => vals[b] - vals[a])
    const finalRank = final.indexOf(me)
    const climb = x.k(0.8, 1.8, E.p3io)
    const meRank = lerp(n - 1, finalRank, climb)
    const meVal = lerp(Math.min(...others.map((i) => vals[i])) * 0.6, vals[me], climb)
    const w = Math.min(R.w, 900 * U)
    const rh = Math.min(150 * U, (R.h - 120 * U) / n)
    const bx = R.x + (R.w - w) / 2
    const by = R.y + (R.h - rh * n - 60 * U) / 2 + 60 * U
    const title = x.s('title')
    if (title) text(c, title, bx, by - 36 * U, { size: 28 * U, weight: 700, color: al(pal.ink, 0.7), a: x.k(0.1, 0.4) })
    const max = Math.max(...vals.slice(0, n))
    const row = (i: number, rank: number, v: number, isMe: boolean, a: number): void => {
      const y = by + rank * rh
      c.save()
      c.globalAlpha *= a
      if (isMe) pane(x, bx, y + 6 * U, w, rh - 12 * U, 18 * U, { tone: climb > 0.98 ? 'accent' : 'surface', rim: 1, halo: climb > 0.98 ? 0.5 : 0.25 })
      else pane(x, bx, y + 6 * U, w, rh - 12 * U, 18 * U, { shadow: 0.5 })
      const cy = y + rh / 2
      const shownRank = Math.round(rank) + 1
      text(c, String(shownRank), bx + 34 * U, cy, { size: 34 * U, weight: 900, kind: 'disp', color: isMe ? '#FFFFFF' : al(pal.ink, 0.6), align: 'center' })
      if (isMe) markTile(x, bx + 66 * U, cy - 24 * U, 48 * U, { r: 24 * U })
      else avatar(x, bx + 90 * U, cy, 24 * U, i + 2, labels[i])
      text(c, labels[i], bx + 130 * U, cy - 10 * U, { size: 28 * U, weight: 800, color: isMe ? '#FFFFFF' : pal.ink, maxW: w * 0.4 })
      const barW = (w - 330 * U) * (v / max)
      rr(c, bx + 130 * U, cy + 16 * U, barW, 8 * U, 4 * U)
      c.fillStyle = isMe ? 'rgba(255,255,255,0.85)' : al(pal.ink, 0.35)
      c.fill()
      const d = Math.max(0, Math.min(2, Math.round(x.n('decimals', 0))))
      text(c, x.s('prefix') + (d ? v.toFixed(d) : Math.round(v).toLocaleString('en-US')) + x.s('suffix'), bx + w - 28 * U, cy, { size: 34 * U, weight: 900, kind: 'disp', color: isMe ? '#FFFFFF' : pal.ink, align: 'right' })
      c.restore()
    }
    // 别的行：被品牌这行挤下去
    others.forEach((i, j) => {
      const k = x.k(0.1 + j * 0.08, 0.5)
      if (k <= 0) return
      const pushed = j >= meRank ? j + 1 : j + c01(j + 1 - meRank)
      const rank = Math.min(j + 1, Math.max(j, pushed))
      row(i, rank, vals[i], false, k)
    })
    const mk = x.k(0.3, 0.5)
    if (mk > 0) row(me, meRank, meVal, true, mk)
    // 登顶：皇冠
    if (finalRank === 0) {
      const ck = x.k(2.6, 0.5, backOut(2.4))
      if (ck > 0) {
        c.save()
        about(c, bx + 8 * U, by + 10 * U, lerp(0.3, 1, ck), -0.4)
        c.globalAlpha *= c01(ck * 2)
        glyph(c, 'crown', bx + 8 * U, by + 10 * U, 52 * U, '#FFC94D', { lw: 2.6 })
        c.restore()
      }
    }
  }
}

// ── 折线增长揭示 ─────────────────────────────────────────────────────

const lineReveal: MvArt = {
  id: 'line-reveal',
  uses: ['accent', 'accent2', 'look'],
  still: 2.6,
  sounds: [
    { at: 0.1, sfx: 'riser', gain: -20 },
    { at: 2.0, sfx: 'pop', gain: -10 }
  ],
  draw: (x) => {
    const { c, U, R, pal } = x
    let data = x.list('data').map(Number).filter((v) => Number.isFinite(v))
    // 少于 3 个数画自带的增长曲线；填了数的，末端标签显示填的最后一个数
    let endVal: number | undefined
    if (data.length < 3) {
      const got = (x.s('data').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
      if (got.length) endVal = got[got.length - 1]
      data = [8, 12, 10, 18, 16, 26, 24, 38, 44, 58, 72, 100]
    }
    const n = data.length
    const lo = Math.min(...data)
    const hi = Math.max(...data)
    const x0 = R.x + 30 * U
    const x1 = R.x + R.w - 60 * U
    const y0 = R.y + R.h * 0.22
    const y1 = R.y + R.h * 0.86
    const pts: Pt[] = data.map((v, i) => [x0 + ((x1 - x0) * i) / (n - 1), y1 - ((v - lo) / (hi - lo || 1)) * (y1 - y0)])
    const sm = smooth(pts, 8)
    const k = x.k(0.2, 1.9, E.p2io)
    line(c, x0, y1 + 10 * U, x1, y1 + 10 * U, 'rgba(255,255,255,0.2)', 2 * U)
    const part = upTo(sm, k)
    area(c, part.pts, y1 + 10 * U, pal.accent, 0.35)
    c.save()
    c.shadowColor = al(pal.accent, 0.9)
    c.shadowBlur = 24 * U
    const g = c.createLinearGradient(x0, 0, x1, 0)
    g.addColorStop(0, pal.accent2)
    g.addColorStop(1, mix(pal.accent, '#ffffff', 0.2))
    stroke(c, part.pts, g, 8 * U)
    c.restore()
    pts.forEach((p, i) => {
      if (i / (n - 1) > k) return
      c.beginPath()
      c.arc(p[0], p[1], 6 * U, 0, Math.PI * 2)
      c.fillStyle = 'rgba(255,255,255,0.8)'
      c.fill()
    })
    if (k > 0) {
      glowAt(c, part.end[0], part.end[1], 70 * U, pal.accent, 1)
      c.beginPath()
      c.arc(part.end[0], part.end[1], 12 * U, 0, Math.PI * 2)
      c.fillStyle = '#FFFFFF'
      c.fill()
    }
    const vk = x.k(2.0, 0.5, backOut(2))
    if (vk > 0) {
      const d = Math.max(0, Math.min(2, Math.round(x.n('decimals', 0))))
      const last = endVal ?? data[n - 1]
      const val = x.s('value') || x.s('prefix') + (d ? last.toFixed(d) : Math.round(last).toLocaleString('en-US')) + x.s('suffix')
      const vs = 84 * U
      const vw = measure(c, val, { size: vs, weight: 900, kind: 'disp' }) + vs * 0.7
      const [ex, ey] = pts[n - 1]
      c.save()
      about(c, ex, ey - 30 * U, lerp(0.4, 1, vk))
      c.globalAlpha *= c01(vk * 2)
      pane(x, Math.min(ex - vw / 2, R.x + R.w - vw), ey - vs * 1.9, vw, vs * 1.3, vs * 0.3, { shadow: 0.8 })
      text(c, val, Math.min(ex, R.x + R.w - vw / 2), ey - vs * 1.25, { size: vs, weight: 900, kind: 'disp', color: pal.ink, align: 'center' })
      c.restore()
      const lab = x.s('label')
      if (lab) text(c, lab, x0, y0 - 30 * U, { size: 34 * U, weight: 800, color: al(pal.ink, 0.75), a: vk })
    }
  }
}

// ── 收入看板卡片（浅色卡） ───────────────────────────────────────────

const revenueDashboard: MvArt = {
  id: 'revenue-dashboard',
  uses: ['brand', 'accent', 'accent2', 'look'],
  still: 2.8,
  sounds: [
    { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
    { at: 0.4, sfx: 'number-roll', gain: -18 },
    { at: 1.6, sfx: 'cash', gain: -12 },
    { at: 2.0, sfx: 'notify-soft', gain: -18 }
  ],
  draw: (x) => {
    const { c, U, R } = x
    const w = Math.min(R.w * 0.9, 760 * U)
    const h = Math.min(R.h * 0.92, w * 1.05)
    const bx = R.x + (R.w - w) / 2
    const by = R.y + (R.h - h) / 2
    const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.9, dy: 50, from: 0.92 })
    if (ek <= 0) return
    pane(x, bx, by, w, h, 34 * U, { tone: 'light', sheen: sweep(x, 1.7, 0.9) })
    const ink = '#17161C'
    const pad = 40 * U
    markTile(x, bx + pad, by + pad, 44 * U, { r: 12 * U })
    text(c, x.s('label'), bx + pad + 58 * U, by + pad + 22 * U, { size: 26 * U, weight: 700, color: 'rgba(23,22,28,0.55)' })
    chip(x, x.s('period'), bx + w - pad, by + pad + 22 * U, { size: 20 * U, align: 'right', bg: 'rgba(23,22,28,0.06)', fg: 'rgba(23,22,28,0.6)' })
    const v = x.n('value', 48920)
    const from = x.n('from', 0)
    const nk = x.k(0.3, 1.4, E.expo)
    const shown = x.s('currency', '¥') + Math.round(lerp(from, v, nk)).toLocaleString('en-US')
    const ns = Math.min(110 * U, w * 0.15)
    const nw = text(c, shown, bx + pad, by + pad + 110 * U, { size: ns, weight: 900, kind: 'disp', color: ink, ls: -0.02 })
    const pk = x.k(1.6, 0.4, backOut(2.4))
    if (pk > 0) {
      c.save()
      about(c, bx + pad + nw + 20 * U, by + pad + 110 * U, lerp(1.8, 1, E.p3(c01((x.T - 1.6) / 0.25))))
      chip(x, x.s('pill'), bx + pad + nw + 20 * U, by + pad + 110 * U, { size: 24 * U, bg: '#16B862', fg: '#FFFFFF', icon: 'trending-up', a: c01(pk * 2) })
      c.restore()
    }
    // 走势
    const cy0 = by + pad + 180 * U
    const ch = h * 0.3
    const pts: Pt[] = []
    for (let i = 0; i <= 14; i++) pts.push([bx + pad + ((w - pad * 2) * i) / 14, cy0 + ch - ch * (0.15 + 0.75 * (i / 14) + 0.08 * Math.sin(i * 1.9))])
    const sm = smooth(pts, 6)
    const part = upTo(sm, x.k(0.4, 1.4, E.p2io))
    area(c, part.pts, cy0 + ch, x.pal.accent, 0.25)
    stroke(c, part.pts, x.pal.accent, 5 * U)
    // 最近收款
    const ty = cy0 + ch + 40 * U
    text(c, x.s('title'), bx + pad, ty, { size: 22 * U, weight: 800, color: 'rgba(23,22,28,0.5)' })
    x.s('payments')
      .split(/\s*\|\s*/)
      .slice(0, 3)
      .forEach((p, i) => {
        const [nm, amt] = p.split(/[:：]/)
        const at = 1.0 + i * 0.3
        const k = x.k(at, 0.5, backOut(1.6))
        if (k <= 0) return
        const ry = ty + 40 * U + i * 74 * U
        c.save()
        c.translate(40 * U * (1 - k), 0)
        c.globalAlpha *= c01(k * 2)
        avatar(x, bx + pad + 26 * U, ry + 26 * U, 26 * U, i + 1, nm ?? '', { pic: x.pic(i ? 'person2' : 'person1') })
        text(c, nm ?? '', bx + pad + 70 * U, ry + 16 * U, { size: 26 * U, weight: 800, color: ink })
        text(c, x.s('plan'), bx + pad + 70 * U, ry + 44 * U, { size: 20 * U, weight: 600, color: 'rgba(23,22,28,0.45)' })
        chip(x, '已付', bx + w - pad - 150 * U, ry + 26 * U, { size: 18 * U, align: 'right', bg: 'rgba(22,184,98,0.14)', fg: '#16B862' })
        text(c, `+${x.s('currency', '¥')}${amt ?? ''}`, bx + w - pad, ry + 26 * U, { size: 28 * U, weight: 900, kind: 'disp', color: ink, align: 'right' })
        c.restore()
      })
  }
}

// ── 数据看板组装 ─────────────────────────────────────────────────────

const dashboardAssembly: MvArt = {
  id: 'dashboard-assembly',
  uses: ['brand', 'accent', 'accent2', 'look'],
  still: 3.2,
  sounds: [
    { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
    { at: 0.5, sfx: 'pop', gain: -20 },
    { at: 0.8, sfx: 'pop', gain: -20 },
    { at: 1.1, sfx: 'pop', gain: -20 },
    { at: 1.6, sfx: 'data', gain: -18 },
    { at: 2.9, sfx: 'success', gain: -14 }
  ],
  draw: (x) => {
    const { c, U, R, pal } = x
    const w = Math.min(R.w, 900 * U)
    const h = Math.min(R.h, w * 1.02)
    const bx = R.x + (R.w - w) / 2
    const by = R.y + (R.h - h) / 2
    const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.8, dy: 40 })
    if (ek <= 0) return
    pane(x, bx, by, w, h, 30 * U, { tone: 'ink' })
    const pad = 24 * U
    markTile(x, bx + pad, by + pad, 40 * U, { r: 10 * U })
    text(c, x.s('title'), bx + pad + 54 * U, by + pad + 20 * U, { size: 28 * U, weight: 800, color: pal.ink })
    const lk = x.k(2.9, 0.4, backOut(2))
    if (lk > 0) chip(x, x.s('live'), bx + w - pad, by + pad + 20 * U, { size: 20 * U, align: 'right', dot: pal.ok, bg: al(pal.ok, 0.15), fg: pal.ok, a: lk })
    const labels = x.list('labels').map((s) => withBrand(s, x.brand)).slice(0, 3)
    const vals = valueList(x.s('values'))
    const dels = x.list('deltas')
    const gls = x.list('glyphs')
    const used = new Set<string>()
    const gw = (w - pad * 4) / 3
    const ty = by + pad + 64 * U
    const th = h * 0.2
    labels.forEach((l, i) => {
      const at = 0.4 + i * 0.3
      const k = enter(x, at, { x: bx + pad + i * (gw + pad), y: ty, w: gw, h: th }, { dur: 0.6, dy: 30, from: 0.8 })
      c.save()
      if (k > 0) {
        const tx = bx + pad + i * (gw + pad)
        pane(x, tx, ty, gw, th, 18 * U, { shadow: 0.5 })
        glyphTile(x, pickGlyph(l, gls[i], i, used), tx + 16 * U, ty + 16 * U, 40 * U)
        if (dels[i]) delta(x, dels[i], tx + gw - 14 * U, ty + 36 * U, 18 * U, { align: 'right' })
        const p = parseNum(vals[i] ?? '0')
        text(c, fmtNum(p, p.n * x.k(at + 0.2, 1.0)), tx + 16 * U, ty + th * 0.62, { size: Math.min(48 * U, gw * 0.22), weight: 900, kind: 'disp', color: pal.ink, maxW: gw - 32 * U })
        text(c, l, tx + 16 * U, ty + th * 0.85, { size: 20 * U, weight: 700, color: al(pal.ink, 0.55), maxW: gw - 32 * U })
      }
      c.restore()
    })
    // 大图表
    const cy = ty + th + pad
    const chH = h * 0.32
    const ck = enter(x, 1.3, { x: bx + pad, y: cy, w: w - pad * 2, h: chH }, { dur: 0.6, dy: 30 })
    c.save()
    if (ck > 0) {
      pane(x, bx + pad, cy, w - pad * 2, chH, 18 * U, { shadow: 0.5 })
      const [cl, cv, cd] = x.s('chart').split('|')
      text(c, cl ?? '', bx + pad * 2, cy + 30 * U, { size: 22 * U, weight: 700, color: al(pal.ink, 0.55) })
      const vw = text(c, cv ?? '', bx + pad * 2, cy + 74 * U, { size: 48 * U, weight: 900, kind: 'disp', color: pal.ink })
      if (cd) delta(x, cd, bx + pad * 2 + vw + 14 * U, cy + 74 * U, 20 * U)
      const pts: Pt[] = []
      for (let i = 0; i <= 16; i++) pts.push([bx + pad * 2 + ((w - pad * 4) * i) / 16, cy + chH - 20 * U - (chH - 120 * U) * (0.1 + 0.8 * (i / 16) + 0.1 * Math.sin(i * 2.1))])
      const part = upTo(smooth(pts, 5), x.k(1.6, 1.2, E.p2io))
      area(c, part.pts, cy + chH - 10 * U, pal.accent, 0.3)
      stroke(c, part.pts, pal.accent, 4 * U)
    }
    c.restore()
    // 下面一行：周柱状 + 热门列表
    const ry = cy + chH + pad
    const rh = by + h - pad - ry
    const hw = (w - pad * 3) / 2
    const bk = enter(x, 1.9, { x: bx + pad, y: ry, w: hw, h: rh }, { dur: 0.6, dy: 30 })
    c.save()
    if (bk > 0) {
      pane(x, bx + pad, ry, hw, rh, 18 * U, { shadow: 0.5 })
      text(c, x.s('bars'), bx + pad * 2, ry + 26 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.55) })
      for (let i = 0; i < 7; i++) {
        const bh = (rh - 70 * U) * (0.3 + 0.6 * Math.abs(Math.sin(i * 1.3 + 0.5))) * x.k(2.0 + i * 0.05, 0.5)
        const bw = (hw - pad * 2) / 7
        rr(c, bx + pad * 2 + i * bw + bw * 0.2, ry + rh - 16 * U - bh, bw * 0.6, bh, 4 * U)
        c.fillStyle = i === 5 ? pal.accent : al(pal.ink, 0.3)
        c.fill()
      }
    }
    c.restore()
    const lx = bx + pad * 2 + hw
    const lk2 = enter(x, 2.2, { x: lx, y: ry, w: hw, h: rh }, { dur: 0.6, dy: 30 })
    c.save()
    if (lk2 > 0) {
      pane(x, lx, ry, hw, rh, 18 * U, { shadow: 0.5 })
      text(c, x.s('list'), lx + pad, ry + 26 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.55) })
      for (let i = 0; i < 3; i++) {
        const yy = ry + 56 * U + i * ((rh - 70 * U) / 3)
        screen(x, lx + pad, yy, 56 * U, 36 * U, i + 1, { r: 6 * U })
        rr(c, lx + pad + 70 * U, yy + 10 * U, (hw - 140 * U) * (0.9 - i * 0.2), 10 * U, 5 * U)
        c.fillStyle = al(pal.ink, 0.4)
        c.fill()
      }
    }
    c.restore()
  }
}

// ── 时间轴层层放大 ───────────────────────────────────────────────────

const timeZoom: MvArt = {
  id: 'time-zoom',
  uses: ['accent', 'accent2', 'look'],
  still: 4.6,
  sounds: [
    { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
    { at: 1.2, sfx: 'zoom', gain: -16 },
    { at: 2.3, sfx: 'zoom', gain: -16 },
    { at: 3.3, sfx: 'zoom', gain: -16 },
    { at: 4.2, sfx: 'ding', gain: -10 }
  ],
  draw: (x) => {
    const { c, U, R, pal } = x
    const y0 = Math.round(x.n('start', 2016))
    const ny = Math.max(2, Math.round(x.n('years', 10)))
    const [yy, mm, dd] = x.s('date', '2024-03-14').split('-').map(Number)
    const [hh, mi] = x.s('time', '21:40').split(':').map(Number)
    const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(yy, (mm || 1) - 1, dd || 1).getDay()]
    // 四层：十年 → 一年 → 一周 → 一天；每层：刻度、标签、选中的那一段
    const levels = [
      { head: `${y0}–${y0 + ny - 1}`, kicker: ny === 10 ? '十年' : `${ny} 年`, n: ny, lab: (i: number) => String(y0 + i), hot: (yy || y0) - y0 },
      { head: `${yy}年`, kicker: '一年', n: 12, lab: (i: number) => `${i + 1}月`, hot: (mm || 1) - 1 },
      { head: `${mm}月${dd}日这一周`, kicker: '一周', n: 7, lab: (i: number) => ['一', '二', '三', '四', '五', '六', '日'][i], hot: (new Date(yy, mm - 1, dd).getDay() + 6) % 7 },
      { head: `${mm}月${dd}日 ${wd}`, kicker: '一天', n: 8, lab: (i: number) => `${i * 3}:00`, hot: Math.floor((hh || 0) / 3) }
    ]
    const at = [0.1, 1.2, 2.3, 3.3]
    let L = 0
    for (let i = 0; i < 4; i++) if (x.T >= at[i]) L = i
    const lv = levels[L]
    const lk = x.k(at[L], 0.6)
    const nextK = L < 3 ? c01((x.T - (at[L + 1] - 0.45)) / 0.45) : 0
    const cx = R.x + R.w / 2
    // 标题
    c.save()
    c.globalAlpha *= lk * (1 - nextK)
    if (lk < 0.98) c.filter = `blur(${(8 * U * (1 - lk)).toFixed(1)}px)`
    text(c, lv.kicker, cx, R.y + R.h * 0.22, { size: 26 * U, weight: 800, color: pal.accent, align: 'center', ls: 0.2 })
    text(c, lv.head, cx, R.y + R.h * 0.33, { size: Math.min(90 * U, R.w * 0.09), weight: 900, kind: 'disp', color: pal.ink, align: 'center', maxW: R.w * 0.95 })
    c.restore()
    // 刻度条
    const bx = R.x + 20 * U
    const bw = R.w - 40 * U
    const by = R.y + R.h * 0.62
    const bh = R.h * 0.16
    c.save()
    c.globalAlpha *= x.k(0.05, 0.5)
    pane(x, bx, by, bw, bh, 16 * U, { tone: 'ink', shadow: 0.6 })
    c.restore()
    const cw = bw / lv.n
    const hot = Math.max(0, Math.min(lv.n - 1, lv.hot))
    // 选中段：放大到铺满（下一层的开场）
    const sx = lerp(bx + cw * hot, bx, E.p3io(nextK))
    const sw = lerp(cw, bw, E.p3io(nextK))
    c.save()
    c.globalAlpha *= lk
    rr(c, sx + 3 * U, by + 3 * U, sw - 6 * U, bh - 6 * U, 12 * U)
    c.fillStyle = al(pal.accent, 0.45)
    c.fill()
    for (let i = 0; i <= lv.n; i++) line(c, bx + cw * i, by + bh - 14 * U, bx + cw * i, by + bh, 'rgba(255,255,255,0.35)', 2 * U)
    for (let i = 0; i < lv.n; i++) text(c, lv.lab(i), bx + cw * (i + 0.5), by + bh + 30 * U, { size: Math.min(24 * U, cw * 0.4), weight: i === hot ? 900 : 600, color: i === hot ? pal.ink : al(pal.ink, 0.55), align: 'center', a: 1 - nextK })
    // 一点一点的「事件」散点
    const rnd = x.rand(L * 17 + 3)
    for (let i = 0; i < 40; i++) {
      c.beginPath()
      c.arc(bx + rnd() * bw, by + 14 * U + rnd() * (bh - 40 * U), 3 * U, 0, Math.PI * 2)
      c.fillStyle = 'rgba(255,255,255,0.3)'
      c.fill()
    }
    c.restore()
    // 最后：那一刻
    if (L === 3) {
      const mk = x.k(4.2, 0.6, backOut(2))
      if (mk > 0) {
        const px = bx + bw * (((hh || 0) + (mi || 0) / 60) / 24)
        line(c, px, by - 30 * U, px, by + bh, pal.accent, 4 * U)
        glowAt(c, px, by + bh / 2, 60 * U, pal.accent, mk)
        const lab = x.s('label')
        const sub = `${String(hh).padStart(2, '0')}:${String(mi || 0).padStart(2, '0')} · ${yy}年${mm}月${dd}日`
        const ls = 40 * U
        const lw = Math.max(measure(c, lab, { size: ls, weight: 900 }), measure(c, sub, { size: ls * 0.5, weight: 700 })) + ls
        c.save()
        about(c, px, by - 40 * U, lerp(0.5, 1, mk))
        c.globalAlpha *= c01(mk * 2)
        const lx = Math.max(R.x, Math.min(R.x + R.w - lw, px - lw / 2))
        pane(x, lx, by - 40 * U - ls * 2.2, lw, ls * 2, ls * 0.3, { rim: 0.6, shadow: 0.8 })
        text(c, lab, lx + lw / 2, by - 40 * U - ls * 1.55, { size: ls, weight: 900, color: pal.ink, align: 'center' })
        text(c, sub, lx + lw / 2, by - 40 * U - ls * 0.75, { size: ls * 0.5, weight: 700, color: al(pal.ink, 0.6), align: 'center' })
        c.restore()
      }
    }
  }
}

// ── 地球俯冲定位 ─────────────────────────────────────────────────────

const RAD = Math.PI / 180
const globeZoom: MvArt = {
  id: 'globe-zoom',
  uses: ['accent', 'accent2', 'look'],
  still: 3.4,
  sounds: [
    { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
    { at: 1.3, sfx: 'whoosh-heavy', gain: -14 },
    { at: 2.5, sfx: 'pop', gain: -10 },
    { at: 2.9, sfx: 'reveal', gain: -16 }
  ],
  draw: (x) => {
    const { c, U, R, W, H, pal } = x
    const lat = x.n('lat', 40.71)
    const lon = x.n('lon', -74.01)
    const depth = Math.max(1.5, Math.min(5, x.n('depth', 3.6)))
    const rot = x.k(0.2, 1.8, E.p3io)
    const zoom = x.k(1.3, 1.4, E.p3io)
    const lam0 = (lon + lerp(110, 0, rot)) * RAD
    const phi0 = lerp(10, lat, rot) * RAD
    const cx = R.x + R.w / 2
    const cy = R.y + R.h / 2
    const r0 = Math.min(R.w, R.h) * 0.42
    const r = r0 * lerp(1, depth * 1.25, zoom)
    const ek = x.k(0.02, 0.8)
    if (ek <= 0) return
    c.save()
    c.globalAlpha *= ek
    // 大气辉光 + 海洋
    if (r < Math.max(W, H) * 1.5) glowAt(c, cx, cy, r * 1.35, pal.accent2, 0.5)
    const sea = c.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r)
    sea.addColorStop(0, '#1C2B4A')
    sea.addColorStop(1, '#070B16')
    c.beginPath()
    c.arc(cx, cy, r, 0, Math.PI * 2)
    c.fillStyle = sea
    c.fill()
    c.save()
    c.beginPath()
    c.arc(cx, cy, r, 0, Math.PI * 2)
    c.clip()
    const sub = r / r0 > 2.6 ? 4 : r / r0 > 1.4 ? 2 : 1
    const step = LAND_STEP / sub
    const dotR = Math.max(1.2 * U, ((r * step * RAD) / 2) * 0.62)
    const sp0 = Math.sin(phi0)
    const cp0 = Math.cos(phi0)
    for (let ri = 0; ri < LAND.length; ri++)
      for (let ci = 0; ci < LAND[0].length; ci++) {
        if (!LAND[ri][ci]) continue
        for (let a = 0; a < sub; a++)
          for (let b = 0; b < sub; b++) {
            const la = (LAND_LAT0 - ri * LAND_STEP - (a + 0.5) * step) * RAD
            const lo = (-180 + ci * LAND_STEP + (b + 0.5) * step) * RAD
            const cosc = sp0 * Math.sin(la) + cp0 * Math.cos(la) * Math.cos(lo - lam0)
            if (cosc < 0) continue
            const px = cx + r * Math.cos(la) * Math.sin(lo - lam0)
            const py = cy - r * (cp0 * Math.sin(la) - sp0 * Math.cos(la) * Math.cos(lo - lam0))
            if (px < -dotR || py < -dotR || px > W + dotR || py > H + dotR) continue
            c.beginPath()
            c.arc(px, py, dotR, 0, Math.PI * 2)
            c.fillStyle = `rgba(150,190,255,${(0.25 + 0.55 * cosc).toFixed(3)})`
            c.fill()
          }
      }
    // 明暗：边缘压暗
    const sh = c.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.4, cx, cy, r)
    sh.addColorStop(0, 'rgba(0,0,0,0)')
    sh.addColorStop(1, 'rgba(0,0,0,0.55)')
    c.fillStyle = sh
    c.fillRect(cx - r, cy - r, r * 2, r * 2)
    c.restore()
    c.restore()
    // 图钉落下 + 地点卡
    const pk = c01((x.T - 2.5) / 0.4)
    if (pk > 0) {
      const ps = 60 * U
      const py = cy - (1 - E.p3(pk)) * 260 * U
      c.save()
      c.globalAlpha *= c01(pk * 3)
      c.shadowColor = al(pal.accent, 0.8)
      c.shadowBlur = 30 * U
      c.beginPath()
      c.arc(cx, py - ps * 0.9, ps * 0.55, Math.PI * 0.85, Math.PI * 2.15)
      c.lineTo(cx, py)
      c.closePath()
      c.fillStyle = pal.accent
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.beginPath()
      c.arc(cx, py - ps * 0.95, ps * 0.2, 0, Math.PI * 2)
      c.fillStyle = '#FFFFFF'
      c.fill()
      c.restore()
      const rk = c01((x.T - 2.9) / 0.8)
      if (rk > 0 && rk < 1) {
        c.beginPath()
        c.ellipse(cx, cy, ps * lerp(0.3, 2, E.expo(rk)), ps * lerp(0.1, 0.7, E.expo(rk)), 0, 0, Math.PI * 2)
        c.strokeStyle = al(pal.accent, 0.9 * (1 - rk))
        c.lineWidth = 3 * U
        c.stroke()
      }
    }
    const ck = x.k(2.9, 0.6, backOut(1.8))
    if (ck > 0) {
      const place = x.s('place')
      const subT = x.s('sub')
      const coords = /^(yes|是|1|true)$/i.test(x.s('coords', 'yes').trim()) ? `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}  ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}` : ''
      const ps = 76 * U
      const cw = Math.max(measure(c, place, { size: ps, weight: 900 }), subT ? measure(c, subT, { size: ps * 0.36, weight: 700 }) + 30 * U : 0) + ps * 0.9
      const ch = ps * (1.5 + (subT ? 0.5 : 0) + (coords ? 0.4 : 0))
      const bx = cx - cw / 2
      const by = cy - 130 * U - ch
      c.save()
      about(c, cx, by + ch, lerp(0.5, 1, ck))
      c.globalAlpha *= c01(ck * 2)
      pane(x, bx, by, cw, ch, ps * 0.25, { shadow: 0.9 })
      text(c, place, cx, by + ps * 0.8, { size: ps, weight: 900, kind: 'disp', color: pal.ink, align: 'center' })
      if (subT) chip(x, subT, cx, by + ps * 1.6, { size: ps * 0.3, align: 'center', dot: pal.accent, bg: 'rgba(0,0,0,0)' })
      if (coords) text(c, coords, cx, by + ch - ps * 0.35, { size: ps * 0.24, weight: 700, kind: 'mono', color: al(pal.ink, 0.5), align: 'center' })
      c.restore()
    }
  }
}

// ── 手机屏幕使用时间 ─────────────────────────────────────────────────

const hm = (min: number): string => `${Math.floor(min / 60)}小时${String(Math.round(min % 60)).padStart(2, '0')}分`
const screenTimeReport: MvArt = {
  id: 'screen-time-report',
  uses: ['accent', 'accent2', 'look'],
  still: 2.8,
  sounds: [
    { at: 0.05, sfx: 'whoosh-up', gain: -16 },
    { at: 0.5, sfx: 'number-roll', gain: -18 },
    { at: 2.0, sfx: 'whoosh-soft', gain: -14 },
    { at: 2.3, sfx: 'pop', gain: -10 }
  ],
  draw: (x) => {
    const { c, U, R, pal } = x
    const minutes = Math.max(0, x.n('minutes', 405))
    const week = x.list('week').map(Number).slice(0, 7)
    const cats = x.list('cats').map((s) => s.split(/[:：]/)).map(([n, v]) => ({ n, v: Number(v) || 0 }))
    const apps = x.list('apps').map((s) => s.split(/[:：]/)).map(([n, v]) => ({ n, v: Number(v) || 0 }))
    const ph = Math.min(R.h * 0.98, 900 * U)
    const pw = ph * 0.49
    const bx = R.x + R.w * 0.42 - pw / 2
    const by = R.y + (R.h - ph) / 2
    const ek = enter(x, 0.02, { x: bx, y: by, w: pw, h: ph }, { dur: 0.8, dy: 80, from: 0.9 })
    if (ek <= 0) return
    const ph1 = phone(x, bx, by, pw, ph)
    const s = ph1.s
    const p = 22 * U
    const catCol = [pal.accent2, pal.accent, '#2BB5FF']
    text(c, '屏幕使用时间', s.x + p, s.y + 80 * U, { size: 26 * U, weight: 800, color: '#FFFFFF' })
    text(c, x.s('label'), s.x + p, s.y + 112 * U, { size: 18 * U, weight: 600, color: 'rgba(255,255,255,0.5)' })
    text(c, hm(minutes * x.k(0.4, 1.4, E.expo)), s.x + p, s.y + 152 * U, { size: 44 * U, weight: 900, kind: 'disp', color: '#FFFFFF' })
    const chartY = s.y + 190 * U
    const chartH = s.h * 0.28
    const maxW = Math.max(...week, 1)
    const bw = (s.w - p * 2) / 7
    week.forEach((v, i) => {
      const k = x.k(0.5 + i * 0.07, 0.5, E.expo)
      let yb = chartY + chartH
      const h = (v / maxW) * chartH * k
      cats.forEach((ct, j) => {
        const hh = h * ct.v
        rr(c, s.x + p + bw * i + bw * 0.2, yb - hh, bw * 0.6, hh, 3 * U)
        c.fillStyle = catCol[j % 3]
        c.fill()
        yb -= hh
      })
      text(c, ['一', '二', '三', '四', '五', '六', '日'][i], s.x + p + bw * (i + 0.5), chartY + chartH + 20 * U, { size: 15 * U, weight: 700, color: 'rgba(255,255,255,0.45)', align: 'center' })
    })
    let ly = chartY + chartH + 60 * U
    cats.forEach((ct, j) => {
      circ(c, s.x + p + 6 * U, ly, 6 * U, catCol[j % 3])
      text(c, `${ct.n} ${Math.round(ct.v * 100)}%`, s.x + p + 20 * U, ly, { size: 17 * U, weight: 700, color: 'rgba(255,255,255,0.75)' })
      ly += 28 * U
    })
    text(c, '最常使用', s.x + p, ly + 18 * U, { size: 18 * U, weight: 800, color: 'rgba(255,255,255,0.55)' })
    apps.forEach((a, i) => {
      const yy = ly + 56 * U + i * 56 * U
      const k = x.k(1.0 + i * 0.12, 0.5)
      rr(c, s.x + p, yy - 18 * U, 36 * U, 36 * U, 9 * U)
      c.fillStyle = catCol[i % 3]
      c.fill()
      text(c, a.n, s.x + p + 50 * U, yy - 6 * U, { size: 18 * U, weight: 700, color: '#FFFFFF', a: k })
      rr(c, s.x + p + 50 * U, yy + 8 * U, (s.w - p * 2 - 120 * U) * (a.v / (apps[0]?.v || 1)) * k, 6 * U, 3 * U)
      c.fillStyle = catCol[i % 3]
      c.fill()
      text(c, hm(a.v), s.x + s.w - p, yy, { size: 16 * U, weight: 700, color: 'rgba(255,255,255,0.55)', align: 'right', a: k })
    })
    ph1.done()
    // 弹出的大数字卡
    const ck = x.k(2.0, 0.6, backOut(1.6))
    if (ck > 0) {
      const cw = Math.min(R.w * 0.72, 640 * U)
      const chh = cw * 0.48
      const cxp = Math.min(R.x + R.w - cw, bx + pw * 0.55)
      const cyp = by + ph * 0.5
      c.save()
      c.translate(60 * U * (1 - ck), 0)
      about(c, cxp + cw / 2, cyp + chh / 2, lerp(0.7, 1, ck))
      c.globalAlpha *= c01(ck * 2)
      pane(x, cxp, cyp, cw, chh, 26 * U, { rim: 0.5, halo: 0.3 })
      text(c, x.s('label'), cxp + 30 * U, cyp + 40 * U, { size: 22 * U, weight: 700, color: al(pal.ink, 0.6) })
      const hh = Math.floor(minutes / 60)
      const mm = Math.round(minutes % 60)
      let tx = cxp + 30 * U
      const ns = chh * 0.4
      tx += text(c, String(hh), tx, cyp + chh * 0.55, { size: ns, weight: 900, kind: 'disp', color: pal.ink })
      tx += text(c, '小时', tx + 4 * U, cyp + chh * 0.6, { size: ns * 0.38, weight: 900, color: pal.accent }) + 18 * U
      tx += text(c, String(mm), tx, cyp + chh * 0.55, { size: ns, weight: 900, kind: 'disp', color: pal.ink })
      text(c, '分', tx + 4 * U, cyp + chh * 0.6, { size: ns * 0.38, weight: 900, color: pal.accent })
      text(c, x.s('per'), cxp + 30 * U, cyp + chh * 0.84, { size: 20 * U, weight: 700, color: al(pal.ink, 0.55) })
      c.restore()
    }
  }
}

// ── 截图数字圈注 ─────────────────────────────────────────────────────

const ringLink: MvArt = {
  id: 'ui-metric-ring-link',
  uses: ['accent', 'accent2', 'look'],
  still: 2.8,
  sounds: [
    { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
    { at: 1.0, sfx: 'swipe', gain: -16 },
    { at: 2.0, sfx: 'pop', gain: -12 }
  ],
  draw: (x) => {
    const { c, U, R, pal } = x
    const w = Math.min(R.w, R.h * 1.5)
    const h = w / 1.5
    const bx = R.x + (R.w - w) / 2
    const by = R.y + (R.h - h) / 2
    const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.8, dy: 40 })
    if (ek <= 0) return
    const rings = x
      .s('rings')
      .split(/\s*;\s*/)
      .map((s) => s.split(/\s*,\s*/).map(Number))
      .filter((r) => r.length >= 4 && r.every((v) => Number.isFinite(v)))
      .slice(0, 2)
    const zoom = 1 + (Math.max(1, Math.min(2.2, x.n('zoom', 1.6))) - 1) * x.k(0.6, 1.6, E.p2io)
    const focus = rings.length ? rings.reduce((a, r) => [a[0] + (r[0] + r[2] / 2) / rings.length, a[1] + (r[1] + r[3] / 2) / rings.length], [0, 0]) : [50, 50]
    const win = windowBox(x, bx, by, w, h, { url: 'example.com' })
    const s = win.s
    const fx = s.x + (focus[0] / 100) * s.w
    const fy = s.y + (focus[1] / 100) * s.h
    c.save()
    about(c, fx, fy, zoom)
    const pic = x.pic('image') ?? undefined
    screen(x, s.x, s.y, s.w, s.h, 1, { pic })
    // 圈
    rings.forEach((r, i) => {
      const k = x.k(1.0 + i * 0.25, 0.6, E.p2io)
      if (k <= 0) return
      const rx = s.x + ((r[0] + r[2] / 2) / 100) * s.w
      const ry = s.y + ((r[1] + r[3] / 2) / 100) * s.h
      const ew = ((r[2] / 100) * s.w) / 2 + 10 * U
      const eh = ((r[3] / 100) * s.h) / 2 + 8 * U
      c.beginPath()
      c.ellipse(rx, ry, ew, eh, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k)
      c.strokeStyle = pal.accent2
      c.lineWidth = 4 * U / zoom
      c.shadowColor = al(pal.accent2, 0.8)
      c.shadowBlur = 14 * U
      c.stroke()
    })
    c.restore()
    win.done()
    // 连线 + 说明卡
    const ck = x.k(2.0, 0.5, backOut(1.8))
    if (ck > 0 && rings.length) {
      const title = x.s('title')
      const sub = x.s('sub')
      const ts = 34 * U
      const cw = Math.max(measure(c, title, { size: ts, weight: 800 }), sub ? measure(c, sub, { size: ts * 0.6, weight: 600 }) : 0) + ts * 3
      const ch = ts * (sub ? 2.4 : 1.8)
      const cx0 = Math.max(bx + 20 * U, Math.min(bx + w - cw - 20 * U, fx - cw / 2))
      const cy0 = Math.min(by + h - ch - 20 * U, fy + 120 * U)
      line(c, fx, fy + 20 * U, cx0 + cw / 2, cy0, al(pal.accent2, 0.8 * c01(ck * 2)), 3 * U)
      c.save()
      about(c, cx0 + cw / 2, cy0, lerp(0.5, 1, ck))
      c.globalAlpha *= c01(ck * 2)
      pane(x, cx0, cy0, cw, ch, 18 * U, { rim: 0.6 })
      glyphTile(x, 'trending-up', cx0 + ts * 0.5, cy0 + ch / 2 - ts * 0.7, ts * 1.4, { accent: 1 })
      text(c, title, cx0 + ts * 2.3, cy0 + (sub ? ch * 0.38 : ch / 2), { size: ts, weight: 800, color: pal.ink })
      if (sub) text(c, sub, cx0 + ts * 2.3, cy0 + ch * 0.72, { size: ts * 0.6, weight: 600, color: al(pal.ink, 0.6) })
      c.restore()
    }
  }
}

export const DATA2_ART: MvArt[] = [funnelStages, leaderboard, lineReveal, revenueDashboard, dashboardAssembly, timeZoom, globeZoom, screenTimeReport, ringLink]
