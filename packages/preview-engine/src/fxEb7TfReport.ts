/**
 * 风格18「3D 科技金融卡」· 财报与营收（tf-report）12 张（FEAT-007）：
 * revenue-bars segment-donut margin-ring earnings-card yoy-arrow profit-waterfall cash-pile capex-bars guidance-dial eps-beat customer-share rd-spend。
 * 卡片定义照 fxEb7TfKit.ts 的 TfCard，这个数组已经在 fxEb7Tf.ts 的 CARDS 里并进去了。共用小件在 fxEb7TfFin.ts。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, C, R, Sel, T } from './fxWgKit'
import { TF_LOGOS } from './fxEb7TfLogo'
import { chain, mRotAt, mRx, mRz, mS, mT, numOf, txt, type Mat, type TfCard, type Tx, type V3 } from './fxEb7TfKit'
import { board, decParam, fmtAmt, unitHead, fmtText, floor, isDown, logoList, moneyParams, pairs, plate, plateBg, prism, sector, seriesCol, stamp, textPlate, triArrow, udCol, udPlate } from './fxEb7TfFin'

const PI = Math.PI
const c01 = (v: number): number => clamp(v, 0, 1)
const padOf = (x: Tx): number => Math.min(x.fw, x.fh) * 0.07

// ── revenue-bars 季度营收立体柱 ──────────────────────────────────────

function revenueBars(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const unit = x.s('unit', '亿美元')
    const yH = board(x, x.s('title', '2026 财年营收'), { unit: unitHead(x, unit, Math.max(1e-9, ...pairs(x, 'items').map((it) => Math.abs(it.v)))), logo: true })
    const items = pairs(x, 'items')
    if (!items.length) return
    const n = items.length
    const growSec = clamp(x.n('growSec', 1.2), 0.2, 4)
    const barK = clamp(x.n('barW', 0.55), 0.15, 0.95)
    const hiLast = x.b('highlightLast', true)
    const change = x.s('change', '+65%')
    const floorY = x.fh / 2 - Math.min(fw, fh) * 0.12
    const floorD = fh * 0.3
    floor(x, root, floorY, fw * 0.96, floorD, { z: -4 })
    const vmax = Math.max(...items.map((it) => it.v), 1e-9)
    const tagH = fh * 0.07
    const maxH = (floorY - yH) * 0.62
    const slot = (fw * 0.88) / Math.max(n, 2)
    const x0 = -(slot * n) / 2
    const bw = slot * barK
    const bd = Math.min(bw * 0.8, floorD * 0.6)
    const z = -floorD * 0.45 - 4
    items.forEach((it, i) => {
        const t0 = 0.3 + (i * growSec * 0.5) / n
        const kG = x.k(t0, growSec * 0.6, E.out3)
        const h = Math.max(1, maxH * (it.v / vmax) * kG)
        const cx = x0 + slot * (i + 0.5)
        const last = i === n - 1 && hiLast
        const col = last ? pal.acc : mixColor(pal.acc2, pal.dark ? '#0B1220' : '#FFFFFF', 0.3)
        const kLit = last ? x.k(t0 + growSec * 0.6, 0.4) : 0
        sc.box(root, cx, floorY - h / 2, z, bw, h, bd, {
            fill: mixColor(col, '#000000', 0.2),
            top: { fill: mixColor(col, '#FFFFFF', 0.15), glow: kLit > 0.01 ? pal.acc : undefined, glowA: kLit, glowBlur: 20 * x.U },
            front: { fill: col },
            layer: 2
        })
        textPlate(x, root, cx, floorY + tagH * 0.75, z - bd / 2 - 2, slot * 0.94, tagH, it.name, { layer: 3, fam: 'sans', size: tagH * 0.55 })
        if (kG > 0.05) textPlate(x, root, cx, floorY - h - tagH * 0.8, z, slot * 0.9, tagH * 1.05, fmtAmt(x, it.v, unit, kG, it.raw, vmax).num, { layer: 4, ink: last ? pal.accInk : pal.ink, edge: last ? pal.acc : undefined })
    })
    // 同比牌：最后一根顶上
    const kC = x.k(0.3 + growSec * 1.1, 0.45, E.outBack)
    if (change && kC > 0.01) {
        const down = isDown(change)
        const col = udPlate(x, down)
        const cx = x0 + slot * (n - 0.5)
        const h = maxH * (items[n - 1].v / vmax)
        const bw2 = Math.min(fw * 0.26, slot * 1.4)
        const by = Math.max(yH + tagH, floorY - h - tagH * 2.2)
        plate(x, chain(root, mT(Math.min(cx, fw / 2 - bw2 * 0.55), by, z - 8), mS(Math.max(0.01, kC))), 0, 0, 0, bw2, tagH * 1.2, 4, col, (g, gw, gh) => {
            triArrow(g, gh * 0.5, gh / 2, gh * 0.5, !down, '#FFFFFF')
            txt(g, `同比 ${fmtText(x, change)}`, gh * 0.9, gh / 2, { size: gh * 0.48, weight: 900, color: '#FFFFFF', maxW: gw - gh * 1.0, bg: col })
        }, { layer: 5, glow: col, glowA: 0.6 })
    }
}

// ── segment-donut 业务构成立体环 ─────────────────────────────────────

function segmentDonut(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '营收构成'))
    const items = pairs(x, 'items')
    if (!items.length) return
    const unit = x.s('unit', '%')
    const total = items.reduce((s, it) => s + Math.max(0, it.v), 0) || 1
    const vmax = Math.max(...items.map((it) => it.v), 1e-9)
    const wide = fw / fh > 1.25
    const areaH = fh / 2 - yH - pad * 0.5
    const r = wide ? Math.min(areaH * 0.47, fw * 0.22) : Math.min(areaH * 0.32, fw * 0.32)
    const cx = wide ? -fw * 0.2 : 0
    const cy = wide ? yH + areaH * 0.52 : yH + r * 1.2
    const ir = clamp(x.n('innerR', 0.58), 0.2, 0.9)
    const thick = clamp(x.n('thickness', 0.45), 0.05, 1.2)
    const explode = clamp(x.n('explode', 0.1), 0, 0.4)
    const tilt = clamp(x.n('tilt', 26), 0, 70)
    const riseSec = clamp(x.n('riseSec', 1), 0.2, 3)
    const mD: Mat = chain(root, mT(cx, cy, -r * 0.3), mRx(tilt))
    const lead = items.reduce((a, b) => (b.v > a.v ? b : a))
    let cum = 0
    items.forEach((it, i) => {
        const a0 = (cum / total) * PI * 2
        cum += Math.max(0, it.v)
        const a1 = (cum / total) * PI * 2
        const u = x.k(0.3 + (i * riseSec * 0.5) / items.length, riseSec * 0.6, E.out3)
        if (u <= 0.001) return
        const am = (a0 + a1) / 2
        const isLead = it === lead
        const kL = isLead ? x.k(0.3 + riseSec, 0.5, E.outBack) : 0
        const h = r * thick * (0.55 + (0.45 * it.v) / vmax) * (1 + 0.25 * kL)
        const off = explode * r * kL
        const col = seriesCol(x, i)
        sector(sc, chain(mD, mT(Math.sin(am) * off, -Math.cos(am) * off, -kL * r * 0.05)), a0 + 0.01, a0 + (a1 - a0) * u - 0.01, r * ir, r, -h, 0, { fill: mixColor(col, '#000000', 0.2), front: { fill: mixColor(col, '#FFFFFF', 0.1) }, layer: 2 })
    })
    // 中心：最大一块的占比
    const kC = x.k(0.3 + riseSec, 0.5, E.outBack)
    if (kC > 0.01) {
        const s = r * ir * 1.25
        plate(x, chain(root, mT(cx, cy, -r * 0.6), mS(Math.max(0.01, kC))), 0, 0, 0, s, s * 0.62, 3, plateBg(x), (g, gw, gh) => {
            txt(g, fmtAmt(x, lead.v, unit, kC, lead.raw).text, gw / 2, gh * 0.4, { size: gh * 0.42, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: gw * 0.92 })
            txt(g, lead.name, gw / 2, gh * 0.78, { size: gh * 0.22, weight: 700, color: pal.sub, align: 'center', maxW: gw * 0.9 })
        }, { layer: 4, edge: rgba(pal.acc, 0.8) })
    }
    const lx = wide ? fw * 0.08 : -fw * 0.42
    const lw = wide ? fw * 0.36 : fw * 0.84
    const ly0 = wide ? yH + pad * 0.6 : cy + r * 1.05
    const rowH = Math.min(fh * 0.12, (fh / 2 - pad * 0.5 - ly0) / Math.max(1, items.length))
    items.forEach((it, i) => {
        const kL = x.k(0.5 + i * 0.15, 0.4, E.outBack)
        if (kL <= 0.01) return
        const col = seriesCol(x, i)
        plate(x, chain(root, mT(lx + lw / 2, ly0 + rowH * (i + 0.5), -6), mRotAt(-lw / 2, 0, 0, 0, (1 - kL) * 70, 0)), 0, 0, 0, lw, rowH * 0.84, 3, plateBg(x), (g, gw, gh) => {
            g.fillStyle = col
            g.fillRect(gh * 0.2, gh * 0.25, gh * 0.5, gh * 0.5)
            txt(g, it.name, gh * 0.95, gh / 2, { size: gh * 0.4, weight: 700, color: pal.ink, maxW: gw * 0.5 })
            txt(g, fmtAmt(x, it.v, unit, 1, it.raw).text, gw - gh * 0.25, gh / 2, { size: gh * 0.42, weight: 900, fam: 'num', color: pal.ink, align: 'right', maxW: gw * 0.4 })
        }, { layer: 3 })
    })
}

// ── margin-ring 毛利率环 ─────────────────────────────────────────────

function marginRing(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '毛利率'), { sub: x.s('sub', '卖 100 元，毛利约 75 元') })
    const raw = x.s('value', '74.8')
    const val = numOf(raw, 0)
    const unit = x.s('unit', '%')
    const full = Math.max(1e-6, numOf(x.s('max', '100'), 100))
    const ringW = clamp(x.n('ringW', 0.2), 0.05, 0.5)
    const sweepSec = clamp(x.n('sweepSec', 1.4), 0.2, 4)
    const glowEnd = x.b('glowEnd', true)
    const tilt = clamp(x.n('tilt', 16), 0, 60)
    const areaH = fh / 2 - yH - pad * 0.5
    const r = Math.min(areaH * 0.46, fw * 0.36)
    const cy = yH + areaH / 2 + pad * 0.1
    const mR: Mat = chain(root, mT(0, cy, -r * 0.2), mRx(tilt))
    const d = r * 0.16
    const kIn = x.k(0.3, 0.4)
    sector(sc, mR, 0, PI * 2 - 1e-3, r * (1 - ringW), r, -d * 0.4, 0, { fill: pal.dark ? '#1E2C46' : '#D5DBE5', front: { fill: mixColor(pal.acc2, pal.dark ? '#22324F' : '#E3E8EF', 0.72) }, layer: 2, alpha: kIn })
    const u = x.k(0.45, sweepSec, E.io3)
    const frac = c01(val / full) * u
    if (frac > 0.002) {
        sector(sc, mR, 0, PI * 2 * frac, r * (1 - ringW) - 1, r + 1, -d, -d * 0.4, { fill: mixColor(pal.acc, '#000000', 0.25), front: { fill: pal.acc }, layer: 3 })
        if (glowEnd) {
            const a = PI * 2 * frac
            const rr = r * (1 - ringW / 2)
            const kG = 0.6 + 0.4 * Math.sin(x.T * 5)
            sc.cyl(mR, Math.sin(a) * rr, -Math.cos(a) * rr, -d - 2, r * ringW * 0.42, 2, { fill: mixColor(pal.acc, '#FFFFFF', 0.5), front: { fill: '#FFFFFF', glow: pal.acc, glowA: kG, glowBlur: 22 * x.U }, layer: 4 }, { axis: 'z', n: 14 })
        }
    }
    const s = r * (1 - ringW) * 1.45
    plate(x, chain(root, mT(0, cy, -r * 0.5), mS(Math.max(0.01, x.k(0.4, 0.5, E.outBack)))), 0, 0, 0, s, s * 0.5, 3, plateBg(x), (g, gw, gh) => {
        txt(g, fmtAmt(x, val, unit, u, raw).text, gw / 2, gh / 2, { size: gh * 0.62, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: gw * 0.94 })
    }, { layer: 5, edge: rgba(pal.acc, 0.7) })
}

// ── earnings-card 财报卡 ─────────────────────────────────────────────

function earningsCard(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', 'FY2027 Q3 财报'), { logo: true })
    const rows = x
        .list('rows', '')
        .slice(0, 6)
        .map((f) => ({ k: f[0] ?? '', v: f.slice(1).join(',') }))
    const rowSec = clamp(x.n('rowSec', 0.35), 0.1, 1.5)
    const n = Math.max(1, rows.length)
    const top = yH + pad * 0.3
    const bot = fh / 2 - pad * 0.7
    const rowH = Math.min((bot - top) / n, fh * 0.16)
    const w = fw - pad * 2
    const t0 = 0.4
    rows.forEach((r, i) => {
        const ts = t0 + i * rowSec
        const kF = x.k(ts, 0.45, E.outBack)
        if (kF <= 0.001) return
        const kN = x.k(ts + 0.1, rowSec + 0.5, E.out3)
        const y0 = top + rowH * i
        const signed = /^\s*[+\-−]/.test(r.v)
        const down = isDown(r.v)
        const vc = signed ? udCol(x, down) : pal.ink
        const mRow: Mat = chain(root, mRotAt(0, y0, -3, (1 - kF) * 80, 0, 0))
        sc.quad(mRow, -w / 2, y0, -3, w, rowH * 0.9, {
            layer: 2,
            flat: true,
            texBg: plateBg(x),
            tex: (g, tw, th) => {
                g.fillStyle = plateBg(x)
                g.fillRect(0, 0, tw, th)
                g.fillStyle = i % 2 ? rgba(pal.acc, 0.06) : rgba(pal.acc, 0.12)
                g.fillRect(0, 0, tw, th)
                g.fillStyle = pal.acc2
                g.fillRect(0, 0, Math.max(2, th * 0.06), th)
                txt(g, r.k, th * 0.35, th / 2, { size: th * 0.36, weight: 700, color: pal.sub, maxW: tw * 0.42 })
                txt(g, fmtText(x, r.v, kN), tw - th * 0.3, th / 2, { size: th * 0.46, weight: 900, fam: 'num', color: vc, align: 'right', maxW: tw * 0.55 })
            }
        })
    })
    const stText = x.s('stamp', '超预期')
    if (x.b('stampOn', true) && stText) {
        const tS = t0 + n * rowSec + 0.4
        const rr = Math.min(fw * 0.2, fh * 0.12)
        stamp(x, root, fw / 2 - pad - rr * 0.9, fh / 2 - pad - rr * 0.55, -8, rr, stText, udCol(x, false), tS, 0.3, clamp(x.n('shake', 0.5), 0, 1), { layer: 6, rot: -14 })
    }
}

// ── yoy-arrow 同比 3D 箭头 ───────────────────────────────────────────

function yoyArrow(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '同比增长'), {
        sub: x.s('sub', '一年翻了一倍还多'),
        extra: (g, w, h) => {
            g.save()
            g.strokeStyle = rgba(pal.acc2, 0.45)
            g.lineWidth = Math.max(1, h * 0.003)
            g.setLineDash([h * 0.012, h * 0.012])
            for (let j = 1; j <= 4; j += 1) {
                const yy = h * (0.35 + 0.15 * j)
                g.beginPath()
                g.moveTo(w * 0.06, yy)
                g.lineTo(w * 0.94, yy)
                g.stroke()
            }
            g.restore()
        }
    })
    const raw = x.s('value', '103')
    const val = numOf(raw, 0)
    const unit = x.s('unit', '%')
    const down = val < 0
    const col = udCol(x, down)
    const ang = clamp(x.n('angle', 35), 5, 80) * (down ? -1 : 1)
    const len = clamp(x.n('length', 0.78), 0.3, 1)
    // 冲出用时：原来的 key 是 speed，和动效外层通用的「速度」重名，动效版读到的一直是外层速度（拧不动，固定 1 秒），2026-12-11 换名
    const sp = clamp(x.n('rushSec', 0.9), 0.2, 3)
    const kS = x.k(0.35, sp, E.outExpo)
    const L0 = Math.min((fw * 0.78) / Math.cos((Math.abs(ang) * PI) / 180), ((fh / 2 - yH) * 0.78) / Math.max(0.15, Math.sin((Math.abs(ang) * PI) / 180)))
    const L = L0 * len
    const sx = -fw * 0.4
    const sy = down ? yH + (fh / 2 - yH) * 0.25 : fh / 2 - pad * 1.2
    const th = fh * 0.05
    const head = th * 2.4
    const l = Math.max(head * 1.1, L * kS)
    const mA: Mat = chain(root, mT(sx, sy, -10), mRz(-ang))
    // 箭头轮廓（沿 +x，顺时针）
    const poly: Array<[number, number]> = [[0, -th / 2], [l - head, -th / 2], [l - head, -head / 2], [l, 0], [l - head, head / 2], [l - head, th / 2], [0, th / 2]]
    prism(sc, mA, poly, -th * 0.9, 0, { fill: mixColor(col, '#000000', 0.35), front: { fill: col, glow: col, glowA: 0.5 * kS, glowBlur: 16 * x.U }, layer: 3 })
    // 尾迹
    sc.line(mA, [[-L * 0.2, 0, -th * 0.45], [0, 0, -th * 0.45]], rgba(col, 0.5), th * 0.5, { layer: 2, alpha: kS })
    const kV = x.k(0.35 + sp * 0.5, 0.5, E.outBack)
    if (kV > 0.01) {
        const pw = fw * 0.3
        const ph = fh * 0.15
        const tip: V3 = [l, 0, 0]
        const tx = sx + Math.cos((ang * PI) / 180) * tip[0]
        const ty = sy - Math.sin((ang * PI) / 180) * tip[0]
        const px = clamp(tx - pw * 0.3, -fw / 2 + pw / 2 + pad, fw / 2 - pw / 2 - pad)
        const py = clamp(ty + (down ? ph * 0.9 : -ph * 0.9), yH + ph / 2, fh / 2 - ph / 2 - pad * 0.4)
        const pc = udPlate(x, down)
        plate(x, chain(root, mT(px, py, -16), mS(Math.max(0.01, kV))), 0, 0, 0, pw, ph, 4, pc, (g, gw, gh) => {
            triArrow(g, gh * 0.45, gh / 2, gh * 0.42, !down, '#FFFFFF')
            txt(g, `${val > 0 ? '+' : ''}${fmtAmt(x, val, unit, kV, raw).text}`, gw / 2 + gh * 0.2, gh / 2, { size: gh * 0.56, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: gw - gh * 0.9, bg: pc })
        }, { layer: 5, glow: pc, glowA: 0.6 })
    }
}

// ── profit-waterfall 利润瀑布 ────────────────────────────────────────

function profitWaterfall(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const unit = x.s('unit', '亿美元')
    const yH = board(x, x.s('title', '一个季度的钱都去哪了'), { unit: unitHead(x, unit, Math.max(1e-9, ...pairs(x, 'items').map((it) => Math.abs(it.v)))) })
    const items = pairs(x, 'items')
    if (!items.length) return
    const n = items.length
    const lastTotal = x.b('lastTotal', true)
    const dropSec = clamp(x.n('dropSec', 0.35), 0.1, 1.5)
    const conn = x.b('connector', true)
    // 每块的起止（第一块从 0 起；中间按增减；最后一块是合计时从 0 画到它）
    let run = 0
    const blocks = items.map((it, i) => {
        let a: number
        let b: number
        if (i === 0 || (lastTotal && i === n - 1 && n > 1)) {
            a = 0
            b = it.v
            run = it.v
        } else {
            a = run
            b = run + it.v
            run = b
        }
        return { ...it, a, b, total: i === 0 || (lastTotal && i === n - 1 && n > 1) }
    })
    const hi = Math.max(...blocks.map((b) => Math.max(b.a, b.b)), 1e-9)
    const lo = Math.min(0, ...blocks.map((b) => Math.min(b.a, b.b)))
    const tagH = fh * 0.07
    const baseY = fh / 2 - Math.min(fw, fh) * 0.07 - tagH * 1.3
    const topY = yH + tagH * 1.6
    const Y = (v: number): number => baseY - ((v - lo) / (hi - lo)) * (baseY - topY)
    const slot = (fw * 0.9) / n
    const bw = slot * 0.62
    const bd = Math.min(bw * 0.6, fh * 0.12)
    const z = -bd / 2 - 4
    blocks.forEach((bk, i) => {
        const ts = 0.35 + i * dropSec
        const u = x.k(ts, dropSec * 1.4, E.outBounce)
        if (u <= 0.001) return
        const cx = -fw * 0.45 + slot * (i + 0.5)
        const y0 = Y(Math.max(bk.a, bk.b))
        const y1 = Y(Math.min(bk.a, bk.b))
        const h = Math.max(2, y1 - y0)
        const down = bk.b < bk.a
        const col = bk.total ? (i === n - 1 ? pal.acc : mixColor(pal.acc2, '#7A8AA6', 0.3)) : udCol(x, down)
        const fall = (1 - u) * Math.min(fh * 0.4, Math.max(0, y0 + fh / 2))
        const last = i === n - 1
        const kLit = last ? x.k(ts + dropSec * 1.4, 0.4) : 0
        sc.box(root, cx, y0 + h / 2 - fall, z, bw, h, bd, {
            fill: mixColor(col, '#000000', 0.25),
            top: { fill: mixColor(col, '#FFFFFF', 0.15) },
            front: { fill: col, glow: kLit > 0.01 ? col : undefined, glowA: kLit, glowBlur: 20 * x.U },
            layer: 2,
            noFit: u < 0.98
        })
        const kT = x.k(ts + dropSec, 0.3)
        if (kT > 0.01) {
            const s = bk.total ? fmtAmt(x, bk.v, unit, 1, bk.raw, hi).num : fmtText(x, `${bk.v >= 0 ? '+' : ''}${bk.raw.replace(/^\+/, '')}`)
            textPlate(x, root, cx, y0 - tagH * 0.7, z - bd / 2, slot * 0.94, tagH, s, { layer: 4, alpha: kT, ink: bk.total ? pal.ink : udCol(x, down) })
            textPlate(x, root, cx, baseY + tagH * 0.8, z - bd / 2, slot * 0.96, tagH, bk.name, { layer: 3, alpha: kT, fam: 'sans', size: tagH * 0.5 })
        }
        if (conn && i < n - 1) {
            const kC = x.k(ts + dropSec * 1.2, dropSec)
            if (kC > 0.01) {
                const yy = Y(bk.b)
                sc.line(root, [[cx + bw / 2, yy, z - bd / 2], [cx + slot - bw / 2, yy, z - bd / 2]], pal.sub, Math.max(1.5, fh * 0.004), { layer: 3, k: kC, dash: [6, 5] })
            }
        }
    })
}

// ── cash-pile 现金储备 ───────────────────────────────────────────────

function cashPile(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '返还股东'), { sub: x.s('sub', '回购 + 分红 · 一个季度') })
    const raw = x.s('value', '281')
    const unit = x.s('unit', '亿美元')
    const nB = Math.round(clamp(x.n('bricks', 28), 4, 80))
    const dropSec = clamp(x.n('dropSec', 1.4), 0.2, 4)
    const shape = x.s('pileShape', 'pyramid')
    const valH = fh * 0.15
    const baseY = fh / 2 - pad * 0.6
    const room = baseY - (yH + valH * 1.3)
    // 分层：金字塔每层少一块，方堆每层一样
    const layers: number[] = []
    if (shape === 'block') {
        const per = Math.max(1, Math.round(Math.sqrt(nB * 1.6)))
        let left = nB
        while (left > 0) {
            layers.push(Math.min(per, left))
            left -= per
        }
    } else {
        let k = 1
        while ((k * (k + 1)) / 2 < nB) k += 1
        let left = nB
        for (let w = k; w >= 1 && left > 0; w -= 1) {
            layers.push(Math.min(w, left))
            left -= w
        }
    }
    const wide = Math.max(...layers)
    const bw = Math.min((fw * 0.8) / wide, (room / layers.length) * 2.4)
    const bh = Math.min(bw * 0.42, room / layers.length)
    const bd = bw * 0.55
    const z = -bd / 2 - 4
    const green = pal.dark ? '#2F8F5B' : '#3FA46C'
    let idx = 0
    layers.forEach((cnt, li) => {
        for (let j = 0; j < cnt; j += 1) {
            const ts = 0.35 + (dropSec * idx) / nB
            idx += 1
            const u = c01((x.T - ts) / 0.22)
            if (u <= 0) continue
            const cx = (j - (cnt - 1) / 2) * bw * 1.02
            const cy = baseY - bh * (li + 0.5)
            sc.box(root, cx, cy - (1 - E.in2(u)) * Math.min(fh * 0.5, Math.max(0, cy + fh / 2 - bh)), z, bw * 0.98, bh * 0.94, bd, {
                fill: mixColor(green, '#000000', 0.25),
                top: { fill: mixColor(green, '#FFFFFF', 0.2) },
                front: {
                    texBg: green,
                    tex: (g, w, h) => {
                        g.fillStyle = green
                        g.fillRect(0, 0, w, h)
                        g.fillStyle = '#E9F7EE'
                        g.fillRect(w * 0.42, 0, w * 0.16, h)
                        g.strokeStyle = rgba('#FFFFFF', 0.35)
                        g.lineWidth = Math.max(1, h * 0.06)
                        g.strokeRect(h * 0.1, h * 0.1, w - h * 0.2, h - h * 0.2)
                    }
                },
                layer: 2,
                noFit: u < 1
            })
        }
    })
    const tEnd = 0.35 + dropSec + 0.25
    const kV = x.k(tEnd - 0.2, 0.5, E.outBack)
    if (kV > 0.01) {
        const topY = baseY - bh * layers.length
        plate(x, chain(root, mT(0, Math.max(yH + valH * 0.55, topY - valH * 0.7), z - 6), mS(Math.max(0.01, kV))), 0, 0, 0, fw * 0.5, valH, 4, plateBg(x), (g, gw, gh) => {
            txt(g, fmtAmt(x, numOf(raw, 0), unit, kV, raw).text, gw / 2, gh / 2, { size: gh * 0.5, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: gw * 0.92 })
        }, { layer: 5, edge: pal.acc2, glow: pal.acc, glowA: 0.4 })
    }
}

// ── capex-bars 资本开支柱 ────────────────────────────────────────────

function capexBars(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const yH = board(x, x.s('title', '四大云厂商 2026 资本开支'))
    const logos = logoList(x, 'logos', 'microsoft,google,amazon,meta').slice(0, 8)
    if (!logos.length) return
    const n = logos.length
    const growSec = clamp(x.n('growSec', 1.2), 0.2, 4)
    const barK = clamp(x.n('barW', 0.5), 0.15, 0.95)
    const showTotal = x.b('showTotal', true)
    const total = x.s('total', '7250 亿美元')
    const floorY = fh / 2 - Math.min(fw, fh) * 0.1
    const floorD = fh * 0.28
    floor(x, root, floorY, fw * 0.96, floorD, { z: -4 })
    const totalH = fh * 0.15
    const maxH = (floorY - yH - (showTotal ? totalH * 1.25 : 0)) * 0.66
    const slot = (fw * 0.88) / n
    const bw = slot * barK
    const bd = Math.min(bw * 0.8, floorD * 0.6)
    const z = -floorD * 0.45 - 4
    logos.forEach((id, i) => {
        const t0 = 0.3 + (i * growSec * 0.6) / n
        const kG = x.k(t0, growSec * 0.5, E.outBack)
        const h = Math.max(1, maxH * (0.8 + 0.2 * Math.sin(i * 1.9 + 0.6) ** 2) * kG)
        const cx = -fw * 0.44 + slot * (i + 0.5)
        const col = seriesCol(x, i)
        sc.box(root, cx, floorY - h / 2, z, bw, h, bd, { fill: mixColor(col, '#000000', 0.25), top: { fill: mixColor(col, '#FFFFFF', 0.15) }, front: { fill: col }, layer: 2 })
        if (kG > 0.05) {
            const lw = Math.min(slot * 0.9, bw * 1.5)
            const lh = lw * 0.46
            plate(x, chain(root, mT(cx, floorY - h - lh * 0.65, z), mS(Math.max(0.01, kG))), 0, 0, 0, lw, lh, lh * 0.2, plateBg(x), (g, gw, gh) => {
                if (TF_LOGOS[id]) x.logo(g, gw / 2, gh / 2, gh * 0.56, { id, align: 'center', maxW: gw * 0.84 })
                else txt(g, id, gw / 2, gh / 2, { size: gh * 0.4, weight: 800, color: pal.ink, align: 'center', maxW: gw * 0.9 })
            }, { layer: 4, edge: pal.line })
        }
    })
    if (showTotal) {
        const tD = 0.3 + growSec * 1.1
        const u = x.k(tD, 0.5, E.outBounce)
        if (u > 0.001) {
            plate(x, root, 0, lerp(-fh / 2 + totalH / 2, yH + totalH * 0.75, u), z, fw * 0.6, totalH, 6, mixColor(pal.acc, '#000000', 0.5), (g, gw, gh) => {
                txt(g, `合计 ${fmtText(x, total, x.k(tD, 0.9))}`, gw / 2, gh / 2, { size: gh * 0.5, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: gw * 0.92, bg: mixColor(pal.acc, '#000000', 0.5) })
            }, { layer: 6, noFit: u < 0.98, glow: pal.acc, glowA: 0.5 })
        }
    }
}

// ── guidance-dial 预期 vs 实际 ───────────────────────────────────────

function guidanceDial(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const unit = x.s('unit', '亿美元')
    const yH = board(x, x.s('title', '下季营收指引'), { unit: unitHead(x, unit, numOf(x.s('guide', '1300'), 1)) })
    const gRaw = x.s('guide', '1300')
    const pRaw = x.s('prev', '1158')
    const guide = numOf(gRaw, 0)
    const prev = numOf(pRaw, 0)
    const rng = Math.abs(numOf(x.s('range', '±3%'), 0)) / 100
    const sweepSec = clamp(x.n('sweepSec', 1.1), 0.2, 4)
    const showGap = x.b('showGap', true)
    const lo0 = Math.min(prev, guide * (1 - rng))
    const hi0 = Math.max(prev, guide * (1 + rng))
    const span = Math.max(1e-6, hi0 - lo0)
    const vmin = lo0 - span * 0.35
    const vmax = hi0 + span * 0.35
    const A = (v: number): number => -PI / 2 + (PI * c01((v - vmin) / (vmax - vmin)))
    const labH = fh * 0.13
    const r = Math.min(fw * 0.38, (fh / 2 - pad * 0.5 - labH * 1.2 - yH) * 0.95)
    const cy = fh / 2 - pad * 0.5 - labH * 1.2
    const mG: Mat = chain(root, mT(0, cy, -4))
    const kUp = x.k(0.3, 0.5, E.outBack)
    const d = r * 0.12 * Math.max(0.05, kUp)
    sector(sc, mG, -PI / 2, PI / 2, r * 0.25, r, -d, 0, { fill: pal.dark ? '#1B2943' : '#CBD3DE', front: { fill: pal.dark ? '#22324F' : '#E6EAF0' }, layer: 2 })
    // 指引区间
    sector(sc, mG, A(guide * (1 - rng)), A(guide * (1 + rng)), r * 0.72, r * 0.98, -d - 2, -d * 0.5, { fill: mixColor(pal.acc, '#000000', 0.3), front: { fill: rgba(pal.acc, 0.85) }, layer: 3 })
    for (let j = 0; j <= 12; j += 1) {
        const a = -PI / 2 + (PI * j) / 12
        sc.line(mG, [[Math.sin(a) * r * 0.62, -Math.cos(a) * r * 0.62, -d - 1], [Math.sin(a) * r * 0.7, -Math.cos(a) * r * 0.7, -d - 1]], pal.sub, Math.max(1.5, r * 0.012), { layer: 3, alpha: kUp })
    }
    const needle = (v: number, t0: number, col: string, len: number, layer: number): number => {
        const k = x.k(t0, sweepSec, E.outBack)
        if (k <= 0.001) return 0
        const ang = (A(vmin + (v - vmin) * k) * 180) / PI
        prism(sc, chain(mG, mT(0, 0, -d - 6 - layer), mRz(ang)), [[0, -r * len], [r * 0.04, 0], [0, r * 0.07], [-r * 0.04, 0]], -r * 0.03, 0, { fill: mixColor(col, '#000000', 0.35), front: { fill: col }, layer })
        return k
    }
    needle(prev, 0.6, pal.acc2, 0.8, 4)
    const kG = needle(guide, 0.6 + sweepSec * 0.6, pal.acc, 0.95, 5)
    sc.cyl(mG, 0, 0, -d - 14, r * 0.08, r * 0.05, { fill: pal.acc, front: { fill: mixColor(pal.acc, '#FFFFFF', 0.3) }, layer: 6 }, { axis: 'z', n: 16 })
    // 下面两块牌子：上季实际 / 本季指引
    const lw = fw * 0.4
    const items: Array<[string, string, number, string]> = [
        [x.s('prevLabel', '上季实际'), fmtAmt(x, prev, unit, 1, pRaw, guide).num, -fw * 0.22, pal.acc2],
        [x.s('guideLabel', '下季指引'), `${fmtAmt(x, guide, unit, 1, gRaw, guide).num} ${x.s('range', '±3%')}`, fw * 0.22, pal.acc]
    ]
    items.forEach(([lab, val, cx, col], i) => {
        const k = x.k(0.6 + i * sweepSec * 0.6, 0.4)
        if (k <= 0.01) return
        plate(x, root, cx, cy + labH * 0.68, -8, lw, labH, 3, plateBg(x), (g, gw, gh) => {
            g.fillStyle = col
            g.fillRect(0, 0, Math.max(2, gh * 0.08), gh)
            txt(g, lab, gw / 2, gh * 0.3, { size: gh * 0.26, weight: 700, color: pal.sub, align: 'center', maxW: gw * 0.9 })
            txt(g, val, gw / 2, gh * 0.68, { size: gh * 0.34, weight: 900, fam: 'num', color: pal.ink, align: 'center', maxW: gw * 0.92 })
        }, { layer: 4, alpha: k })
    })
    if (showGap && prev > 0 && kG >= 0.999) {
        const kP = x.k(0.6 + sweepSec * 1.6, 0.4, E.outBack)
        const pct = (guide / prev - 1) * 100
        const down = pct < 0
        const pc = udPlate(x, down)
        const dd = x.s('dec', 'auto')
        const ps = Math.abs(pct).toFixed(dd === 'auto' ? 1 : clamp(Number(dd) || 0, 0, 3))
        if (kP > 0.01) {
            plate(x, chain(root, mT(-r * 0.72, cy - r * 0.95, -d - 24), mS(Math.max(0.01, kP))), 0, 0, 0, r * 0.82, labH * 0.86, 4, pc, (g, gw, gh) => {
                triArrow(g, gh * 0.45, gh / 2, gh * 0.42, !down, '#FFFFFF')
                txt(g, `${down ? '-' : '+'}${ps}%`, gw / 2 + gh * 0.2, gh / 2, { size: gh * 0.52, weight: 900, fam: 'num', color: '#FFFFFF', align: 'center', maxW: gw - gh, bg: pc })
            }, { layer: 7, glow: pc, glowA: 0.5 })
        }
    }
}

// ── eps-beat 超预期印章 ──────────────────────────────────────────────

function epsBeat(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '营收 1158 亿美元'), {
        sub: x.s('sub', '市场预期约 1093 亿'),
        extra: (g, w, h) => {
            // 财报纸上的几行虚线
            g.save()
            g.strokeStyle = rgba(pal.acc2, 0.45)
            g.lineWidth = Math.max(1, h * 0.006)
            for (let j = 0; j < 5; j += 1) {
                const yy = h * (0.5 + 0.08 * j)
                g.beginPath()
                g.moveTo(w * 0.08, yy)
                g.lineTo(w * (j === 4 ? 0.5 : 0.62), yy)
                g.stroke()
            }
            g.restore()
        }
    })
    const beat = x.s('beat', 'beat') !== 'miss'
    const ink = x.s('inkMode', 'auto') === 'custom' ? x.s('ink', '#E5484D') : udCol(x, !beat)
    const text = x.s('stamp', beat ? '超预期' : '不及预期')
    const rr = Math.min(fw * 0.22, (fh / 2 - yH) * 0.42)
    stamp(x, root, fw * 0.18, yH + (fh / 2 - yH) * 0.5, -4, rr, text, ink, 0.6, clamp(x.n('stampSec', 0.35), 0.1, 1.5), clamp(x.n('shake', 0.5), 0, 1), { layer: 5, rot: -12 })
    void sc
    void pad
}

// ── customer-share 大客户占比 ────────────────────────────────────────

function customerShare(x: Tx): void {
    const { fw, fh, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '谁在买'), { sub: x.s('sub', '云计算巨头') })
    const logos = logoList(x, 'logos', 'microsoft,google,amazon,meta').slice(0, 8)
    if (!logos.length) return
    const n = logos.length
    const flySec = clamp(x.n('flySec', 0.35), 0.1, 1.5)
    const size = clamp(x.n('boxSize', 0.8), 0.4, 1)
    const slot = (fw * 0.88) / n
    const s = Math.min(slot * size, (fh / 2 - yH - pad) * 0.6)
    const baseY = fh / 2 - pad * 0.8 - s * 0.32
    logos.forEach((id, i) => {
        const ts = 0.35 + i * flySec
        const u = x.k(ts, 0.5, E.out3)
        if (u <= 0.001) return
        const cx = -fw * 0.44 + slot * (i + 0.5)
        const pop = x.k(ts + 0.5 + n * flySec * 0.2, 0.35, E.outBack) * Math.max(0, 1 - Math.max(0, x.T - (ts + 0.85 + n * flySec * 0.2)) * 2.5)
        const yy = baseY - s / 2 - pop * s * 0.25
        const fx = (1 - u) * Math.max(0, fw * 0.5 - s * 0.5 - cx)
        const m: Mat = chain(root, mT(cx + fx, yy, -s / 2 - 4), mRotAt(0, 0, 0, 0, (1 - u) * -120, 0))
        plate(x, m, 0, 0, 0, s, s * 0.7, s * 0.5, plateBg(x), (g, gw, gh) => {
            if (TF_LOGOS[id]) x.logo(g, gw / 2, gh * 0.42, gh * 0.42, { id, align: 'center', maxW: gw * 0.82 })
            txt(g, TF_LOGOS[id]?.cn ?? id, gw / 2, gh * 0.82, { size: gh * 0.22, weight: 700, color: pal.sub, align: 'center', maxW: gw * 0.9 })
        }, { layer: 3, edge: rgba(i % 2 ? pal.acc2 : pal.acc, 0.8), noFit: u < 0.98 })
    })
}

// ── rd-spend 研发投入 ────────────────────────────────────────────────

function rdSpend(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '为 CUDA 下的本'), { sub: x.s('sub', '2000 年代前中期') })
    const raw = x.s('value', '10')
    const unit = x.s('unit', '亿美元以上')
    const fillSec = clamp(x.n('fillSec', 1.6), 0.2, 5)
    const nb = Math.round(clamp(x.n('bubbles', 10), 0, 40))
    const level = clamp(x.n('fillLevel', 0.78), 0.1, 1)
    const liq = x.s('liquid', '') || pal.acc
    const bot = fh / 2 - pad * 1.3
    const hB = (bot - yH) * 0.86
    const r = Math.min(hB * 0.34, fw * 0.17)
    const cx = -fw * 0.18
    const z = -r - 6
    const u = x.k(0.4, fillSec, E.io2)
    const hl = hB * level * u
    if (hl > 1) sc.cyl(root, cx, bot - hl / 2, z, r * 0.92, hl, { fill: mixColor(liq, '#000000', 0.25), top: { fill: mixColor(liq, '#FFFFFF', 0.25) }, layer: 2, alpha: 0.9 }, { n: 22 })
    // 气泡（液面以下往上浮）
    if (nb > 0 && hl > 4) {
        const rand = x.rand(31)
        const bs: Array<[number, number, number, number]> = []
        for (let i = 0; i < nb; i += 1) bs.push([rand(), rand(), rand(), 0.6 + rand()])
        sc.custom(root, [cx, bot - hl / 2, z - r], (c, P) => {
            c.save()
            for (const [a, b, ph, sp] of bs) {
                const yy = bot - ((b + x.T * 0.25 * sp + ph) % 1) * hl
                const p = P([cx + (a - 0.5) * r * 1.4, yy, z - r * 0.5 * Math.sin(a * 6)])
                if (!p) continue
                c.strokeStyle = 'rgba(255,255,255,0.75)'
                c.lineWidth = Math.max(1, 1.2 * x.U)
                c.beginPath()
                c.arc(p.x, p.y, (2 + 4 * ph) * x.U * x.sc.kk(), 0, PI * 2)
                c.stroke()
            }
            c.restore()
        }, { layer: 3 })
    }
    // 玻璃杯
    sc.cyl(root, cx, bot - hB / 2, z, r, hB, { fill: rgba('#BFE6FF', 0.16), top: { fill: rgba('#BFE6FF', 0.1) }, edge: rgba('#FFFFFF', 0.25), edgeW: 0.6, layer: 4, cull: true }, { n: 22 })
    for (let j = 1; j <= 4; j += 1) {
        const yy = bot - (hB * j) / 5
        sc.line(root, [[cx - r * 0.7, yy, z - r * 1.01], [cx - r * 0.2, yy, z - r * 1.01]], rgba('#FFFFFF', 0.6), Math.max(1.5, fh * 0.004), { layer: 5 })
    }
    const kV = x.k(0.4 + fillSec * 0.6, 0.5, E.outBack)
    if (kV > 0.01) {
        const pw = fw * 0.42
        const ph = fh * 0.2
        const ly = bot - hl
        sc.line(root, [[cx + r, ly, z], [fw * 0.08, ly, z - 6]], pal.acc, Math.max(1.5, fh * 0.004), { layer: 5, k: kV, dash: [6, 5] })
        plate(x, chain(root, mT(fw * 0.08 + pw / 2, clamp(ly, yH + ph / 2, bot - ph / 2), -10), mS(Math.max(0.01, kV))), 0, 0, 0, pw, ph, 4, plateBg(x), (g, gw, gh) => {
            const a = fmtAmt(x, numOf(raw, 0), unit, u, raw)
            txt(g, a.num, gw / 2, gh * 0.38, { size: gh * 0.42, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: gw * 0.9 })
            txt(g, a.unit, gw / 2, gh * 0.76, { size: gh * 0.22, weight: 700, color: pal.sub, align: 'center', maxW: gw * 0.9 })
        }, { layer: 6, edge: pal.acc2 })
    }
}

const RISE = (a: number, b: number): Array<{ at: number; sfx: string; gain: number }> => [
    { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
    { at: a, sfx: 'riser', gain: -18 },
    { at: b, sfx: 'ding', gain: -12 }
]

export const REPORT_CARDS: TfCard[] = [
    {
        id: 'revenue-bars',
        cn: '季度营收立体柱',
        cat: 'tf-report',
        family: 'fin',
        sec: 6,
        still: 2.2,
        aspect: [0.9, 2.4],
        alpha: true,
        fit: 'wide',
        tags: ['营收', '收入', '财年', '季度', '同比', '增长', '亿美元', '业绩'],
        note: '口播说每年 / 每季营收多少、涨了多少时用：一排立体柱依次长高，最新一根突出发光，顶上弹出同比牌。每项写「名字,数值」。',
        uses: ['logo', 'updown'],
        defaults: { yaw: 14, pitch: 14, appear: 'swing', logo: 'nvidia' },
        layout: 'overlay-top',
        params: [
            T('title', '标题', '2026 财年营收'),
            T('items', '柱子（名字,数值 | 分隔）', 'FY2024,609|FY2025,1305|FY2026,2159'),
            T('unit', '单位', '亿美元'),
            T('change', '同比（- 开头 = 跌；空 = 不显示）', '+65%'),
            R('growSec', '长高用时', 'anim', 0.3, 3, 0.05, 1.2, '秒'),
            R('barW', '柱子粗细', 'look', 0.2, 0.9, 0.01, 0.55),
            B('highlightLast', '突出最后一根', 'look', true),
            ...moneyParams()
        ],
        sounds: RISE(0.3, 1.6),
        draw: revenueBars
    },
    {
        id: 'segment-donut',
        cn: '业务构成立体环',
        cat: 'tf-report',
        family: 'fin',
        sec: 6,
        still: 2.2,
        aspect: [0.9, 2.2],
        alpha: true,
        fit: 'any',
        tags: ['构成', '占比', '业务', '数据中心', '大头', '百分之', '营收构成', '环形图'],
        note: '口播说营收里哪块业务占大头时用：厚圆环一段段拉出，最大那段抬高外移，中心写它的占比。每项写「名字,数值」。',
        defaults: { yaw: 12, pitch: 14, appear: 'spin' },
        layout: 'glass-panel',
        params: [
            T('title', '标题', '营收构成'),
            T('items', '环段（名字,数值 | 分隔）', '数据中心,93|其他,7'),
            T('unit', '单位', '%'),
            R('thickness', '环的厚度', 'look', 0.05, 1.2, 0.01, 0.45),
            R('explode', '最大一段外移', 'look', 0, 0.4, 0.01, 0.1),
            R('innerR', '内径（占外径）', 'look', 0.2, 0.9, 0.01, 0.58),
            R('tilt', '环面俯视角', 'look', 0, 70, 1, 26, '°'),
            R('riseSec', '拉出用时', 'anim', 0.3, 3, 0.05, 1, '秒'),
            decParam()
        ],
        sounds: RISE(0.3, 1.35),
        draw: segmentDonut
    },
    {
        id: 'margin-ring',
        cn: '毛利率环',
        cat: 'tf-report',
        family: 'fin',
        sec: 5.5,
        still: 2.1,
        aspect: [0.9, 2.0],
        alpha: true,
        fit: 'any',
        tags: ['毛利率', '利润率', '赚多少', '百分之', '比例', '进度', '率'],
        note: '口播说毛利率 / 利润率 / 完成度这类百分比时用：立体进度环从 0 转到读数，末端发光，中心数字滚动停住。',
        defaults: { yaw: 10, pitch: 10, appear: 'tip' },
        layout: 'spotlight',
        params: [
            T('title', '标题', '毛利率'),
            T('value', '读数', '74.8'),
            T('unit', '单位', '%'),
            T('max', '满一圈是多少', '100'),
            T('sub', '副标题', '卖 100 元，毛利约 75 元'),
            R('ringW', '环宽', 'look', 0.05, 0.5, 0.01, 0.2),
            R('sweepSec', '转动用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
            B('glowEnd', '末端发光', 'look', true),
            R('tilt', '环面俯视角', 'look', 0, 60, 1, 16, '°'),
            decParam()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.45, sfx: 'electric-charge', gain: -16 },
            { at: 1.85, sfx: 'ding', gain: -12 }
        ],
        draw: marginRing
    },
    {
        id: 'earnings-card',
        cn: '财报卡',
        cat: 'tf-report',
        family: 'fin',
        sec: 6,
        still: 2.4,
        aspect: [0.6, 1.4],
        alpha: true,
        fit: 'tall',
        tags: ['财报', '季度', '营收', '同比', '预期', '业绩', '超预期', '公布'],
        note: '口播念一季财报的几个数时用：厚财报卡上一行行翻下来，数字滚出（带 +/- 的按涨跌配色），最后右上角盖章。每行写「名字,数值」。',
        uses: ['logo', 'updown'],
        defaults: { yaw: 12, pitch: 8, appear: 'flip', logo: 'nvidia' },
        layout: 'split-book',
        params: [
            T('title', '标题', 'FY2027 Q3 财报'),
            T('rows', '行（名字,数值 | 分隔）', '营收,1158 亿美元|同比,+103%|数据中心,1076 亿美元'),
            R('rowSec', '每行用时', 'anim', 0.1, 1.2, 0.05, 0.35, '秒'),
            B('stampOn', '最后盖章', 'look', true),
            { ...T('stamp', '印章文字', '超预期'), when: [{ key: 'stampOn', is: [true] }] },
            { ...R('shake', '盖章震动', 'anim', 0, 1, 0.05, 0.5), when: [{ key: 'stampOn', is: [true] }] },
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.4, sfx: 'scroll', gain: -16 },
            { at: 1.9, sfx: 'stamp', gain: -10 }
        ],
        draw: earningsCard
    },
    {
        id: 'yoy-arrow',
        cn: '同比 3D 箭头',
        cat: 'tf-report',
        family: 'fin',
        sec: 5.5,
        still: 1.9,
        aspect: [0.9, 2.2],
        alpha: true,
        fit: 'any',
        tags: ['同比', '增长', '翻倍', '百分之', '涨幅', '下滑', '一年'],
        note: '口播说同比涨 / 跌了百分之多少时用：一根挤出立体箭头沿斜线冲出（跌就往下冲），冲过刻度线，百分比牌弹出。',
        uses: ['updown'],
        defaults: { yaw: 14, pitch: 10, appear: 'fly' },
        layout: 'overlay-side',
        params: [
            T('title', '标题', '同比增长'),
            T('value', '百分比（负数 = 跌）', '103'),
            T('unit', '单位', '%'),
            T('sub', '副标题', '一年翻了一倍还多'),
            R('angle', '冲出角度', 'look', 10, 70, 1, 35, '°'),
            R('length', '箭头长度', 'look', 0.4, 1, 0.01, 0.78),
            R('rushSec', '箭头冲出用时', 'anim', 0.3, 3, 0.05, 0.9, '秒'),
            decParam()
        ],
        sounds: [
            { at: 0.3, sfx: 'whoosh-soft', gain: -10 },
            { at: 0.85, sfx: 'thud', gain: -12 }
        ],
        draw: yoyArrow
    },
    {
        id: 'profit-waterfall',
        cn: '利润瀑布',
        cat: 'tf-report',
        family: 'fin',
        sec: 6.5,
        still: 2.6,
        aspect: [1.1, 2.6],
        alpha: true,
        fit: 'wide',
        tags: ['利润', '净利润', '成本', '费用', '钱去哪了', '扣掉', '剩下', '瀑布'],
        note: '口播拆一笔钱怎么从营收一路扣到利润时用：一串悬空立体块依次落位（增 = 涨色、减 = 跌色），最后一块利润发亮。第一项是起点，最后一项是合计。',
        uses: ['updown'],
        defaults: { yaw: 14, pitch: 10, appear: 'tip' },
        layout: 'host-fold',
        params: [
            T('title', '标题', '一个季度的钱都去哪了'),
            T('items', '各项（名字,数值 | 分隔，减项写负数）', '营收,1158|成本,-291|运营费用,-92|税和其他,-122|净利润,653'),
            T('unit', '单位', '亿美元'),
            B('lastTotal', '最后一项是合计（从 0 画起）', 'look', true),
            R('dropSec', '每块用时', 'anim', 0.1, 1, 0.05, 0.35, '秒'),
            B('connector', '块之间的连线', 'look', true),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.45, sfx: 'thud', gain: -16 },
            { at: 1.1, sfx: 'thud', gain: -16 },
            { at: 2.0, sfx: 'cash', gain: -12 }
        ],
        draw: profitWaterfall
    },
    {
        id: 'cash-pile',
        cn: '现金储备',
        cat: 'tf-report',
        family: 'fin',
        sec: 6,
        still: 2.3,
        aspect: [0.9, 2.0],
        alpha: true,
        fit: 'any',
        tags: ['现金', '返还', '回购', '分红', '储备', '一大笔钱', '钞票'],
        note: '口播说一大笔现金（返还股东、现金储备）时用：一摞摞钞票砖一层层落下堆起，堆顶弹出金额牌。',
        defaults: { yaw: 14, pitch: 14, appear: 'tip' },
        layout: 'pip-tilt',
        params: [
            T('title', '标题', '返还股东'),
            T('value', '金额', '281'),
            T('unit', '单位', '亿美元'),
            T('sub', '副标题', '回购 + 分红 · 一个季度'),
            R('bricks', '钞票砖块数', 'look', 4, 80, 1, 28),
            R('dropSec', '堆起用时', 'anim', 0.3, 4, 0.05, 1.4, '秒'),
            Sel('pileShape', '堆的形状', 'look', 'pyramid', [
                ['pyramid', '金字塔'],
                ['block', '方堆']
            ]),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.4, sfx: 'coin-rain', gain: -16 },
            { at: 1.8, sfx: 'cash', gain: -10 }
        ],
        draw: cashPile
    },
    {
        id: 'capex-bars',
        cn: '资本开支柱',
        cat: 'tf-report',
        family: 'fin',
        sec: 6,
        still: 2.4,
        aspect: [1.0, 2.4],
        alpha: true,
        fit: 'wide',
        tags: ['资本开支', '花钱', '投入', '云厂商', '数据中心', '合计', '买卡', '建机房'],
        note: '口播说几家公司一共砸了多少钱（资本开支合计）时用：几根立体柱依次长高、顶上各家 logo，合计金额从上面落下。logos 用「,」分隔。',
        defaults: { yaw: 14, pitch: 14, appear: 'swing' },
        layout: 'split-half',
        params: [
            T('title', '标题', '四大云厂商 2026 资本开支'),
            T('logos', '各家 logo（「,」分隔）', 'microsoft,google,amazon,meta'),
            T('total', '合计', '7250 亿美元'),
            R('growSec', '长高用时', 'anim', 0.3, 3, 0.05, 1.2, '秒'),
            R('barW', '柱子粗细', 'look', 0.2, 0.9, 0.01, 0.5),
            B('showTotal', '显示合计', 'look', true),
            ...moneyParams().map((p) => ({ ...p, when: [...(p.when ?? []), { key: 'showTotal', is: [true] as Array<string | number | boolean> }] }))
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.3, sfx: 'riser', gain: -18 },
            { at: 1.65, sfx: 'thud', gain: -10 }
        ],
        draw: capexBars
    },
    {
        id: 'guidance-dial',
        cn: '预期 vs 实际',
        cat: 'tf-report',
        family: 'fin',
        sec: 6,
        still: 2.6,
        aspect: [1.0, 2.2],
        alpha: true,
        fit: 'any',
        tags: ['指引', '预期', '下季', '预计', '目标', '实际', '上季', '区间'],
        note: '口播说公司给的下季指引（和上季实际比）时用：双指针刻度板，上季实际针先到，指引针冲过去停在指引区间里，弹出差多少。',
        uses: ['updown'],
        defaults: { yaw: 12, pitch: 12, appear: 'swing' },
        layout: 'overlay-corner',
        params: [
            T('title', '标题', '下季营收指引'),
            T('guide', '指引数值', '1300'),
            T('range', '指引区间（±百分比）', '±3%'),
            T('unit', '单位', '亿美元'),
            T('prev', '对比的实际值', '1158'),
            T('prevLabel', '实际值的名字', '上季实际'),
            T('guideLabel', '指引的名字', '下季指引'),
            R('sweepSec', '扫针用时', 'anim', 0.3, 3, 0.05, 1.1, '秒'),
            B('showGap', '显示差多少', 'look', true),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.6, sfx: 'tick', gain: -14 },
            { at: 1.3, sfx: 'tick', gain: -12 },
            { at: 2.4, sfx: 'ding', gain: -12 }
        ],
        draw: guidanceDial
    },
    {
        id: 'eps-beat',
        cn: '超预期印章',
        cat: 'tf-report',
        family: 'fin',
        sec: 5,
        still: 1.6,
        aspect: [0.9, 2.0],
        alpha: true,
        fit: 'any',
        tags: ['超预期', '不及预期', '预期', '财报', '打败', '盖章', '好于'],
        note: '口播说财报超出 / 不及市场预期时用：一张财报纸摊开，立体印章从镜头这边砸下（震一下），留下印文。',
        uses: ['updown'],
        defaults: { yaw: 10, pitch: 10, appear: 'tip' },
        layout: 'pip-corner',
        params: [
            T('title', '标题', '营收 1158 亿美元'),
            T('sub', '副标题', '市场预期约 1093 亿'),
            Sel('beat', '结果', 'look', 'beat', [
                ['beat', '超预期（涨色）'],
                ['miss', '不及预期（跌色）']
            ]),
            T('stamp', '印章文字', '超预期'),
            R('stampSec', '砸下用时', 'anim', 0.1, 1.2, 0.05, 0.35, '秒'),
            R('shake', '砸下震动', 'anim', 0, 1, 0.05, 0.5),
            Sel('inkMode', '印泥颜色', 'look', 'auto', [
                ['auto', '按涨跌配色'],
                ['custom', '自己选']
            ]),
            { ...C('ink', '印泥色', '#E5484D'), when: [{ key: 'inkMode', is: ['custom'] }] }
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.92, sfx: 'stamp', gain: -8 }
        ],
        draw: epsBeat
    },
    {
        id: 'customer-share',
        cn: '大客户占比',
        cat: 'tf-report',
        family: 'fin',
        sec: 5.5,
        still: 2.2,
        aspect: [1.1, 2.6],
        alpha: true,
        fit: 'wide',
        tags: ['客户', '谁在买', '买家', '大客户', '云计算', '巨头', '下游'],
        note: '口播说谁是大客户、谁在买时用：一排客户 logo 方块从右边转着飞入排好，依次顶起一下。logos 用「,」分隔。',
        defaults: { yaw: 14, pitch: 10, appear: 'swing' },
        layout: 'pip-monitor',
        params: [
            T('title', '标题', '谁在买'),
            T('logos', '客户 logo（「,」分隔）', 'microsoft,google,amazon,meta'),
            T('sub', '副标题', '云计算巨头'),
            R('flySec', '每个飞入间隔', 'anim', 0.1, 1, 0.05, 0.35, '秒'),
            R('boxSize', '方块大小', 'look', 0.4, 1, 0.01, 0.8)
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.4, sfx: 'data', gain: -16 },
            { at: 1.9, sfx: 'reveal', gain: -14 }
        ],
        draw: customerShare
    },
    {
        id: 'rd-spend',
        cn: '研发投入',
        cat: 'tf-report',
        family: 'fin',
        sec: 6,
        still: 2.4,
        aspect: [0.9, 2.0],
        alpha: true,
        fit: 'any',
        tags: ['研发', '投入', '下本', '烧钱', '押注', '砸钱', '实验'],
        note: '口播说在研发上砸了多少钱时用：透明烧杯里液面慢慢升起、气泡上浮，旁边金额牌按液面高度弹出。',
        defaults: { yaw: 14, pitch: 10, appear: 'tip' },
        layout: 'split-third',
        params: [
            T('title', '标题', '为 CUDA 下的本'),
            T('value', '金额', '10'),
            T('unit', '单位', '亿美元以上'),
            T('sub', '副标题', '2000 年代前中期'),
            R('fillSec', '液面上升用时', 'anim', 0.3, 5, 0.05, 1.6, '秒'),
            R('bubbles', '气泡数', 'look', 0, 40, 1, 10),
            R('fillLevel', '液面最后多高', 'look', 0.1, 1, 0.01, 0.78),
            C('liquid', '液体颜色', '#F2C14E'),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.4, sfx: 'electric-charge', gain: -18 },
            { at: 1.6, sfx: 'reveal', gain: -14 }
        ],
        draw: rdSpend
    }
]
