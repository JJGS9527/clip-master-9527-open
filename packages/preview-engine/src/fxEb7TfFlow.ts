/**
 * 风格18「3D 科技金融卡」· 资金与投资（tf-flow）前 6 张：funding-rounds valuation-climb money-flow investor-cards deal-stamp buyback（FEAT-007）。后 6 张在 fxEb7TfFlow2.ts。
 * 卡片定义照 fxEb7TfKit.ts 的 TfCard，这个数组已经在 fxEb7Tf.ts 的 CARDS 里并进去了。共用小件在 fxEb7TfFin.ts。
 */
import { E, clamp, lerp, mixColor, rgba } from './motionLib/kit'
import { B, C, R, Sel, T } from './fxWgKit'
import { TF_LOGOS, TF_LOGO_OPTIONS } from './fxEb7TfLogo'
import { chain, fmtDate, mRotAt, mRy, mRz, mS, mT, numOf, slab, txt, type Mat, type TfCard, type Tx } from './fxEb7TfKit'
import { board, fmtAmt, unitHead, fmtText, logoList, moneyParams, pairs, plate, plateBg, stamp, textPlate, udPlate } from './fxEb7TfFin'

const c01 = (v: number): number => clamp(v, 0, 1)
const padOf = (x: Tx): number => Math.min(x.fw, x.fh) * 0.07
const LOGO_PICK = TF_LOGO_OPTIONS.filter(([id]) => id !== 'custom')

// ── funding-rounds 融资轮次时间轴 ────────────────────────────────────

function fundingRounds(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const unit = x.s('unit', '亿美元')
    const yH = board(x, x.s('title', '史上最大私募融资'), { unit: unitHead(x, unit, Math.max(1e-9, ...pairs(x, 'items').map((it) => Math.abs(it.v)))), logo: true })
    const items = pairs(x, 'items')
    if (!items.length) return
    const n = items.length
    const byV = x.b('heightByValue', true)
    const riseSec = clamp(x.n('riseSec', 0.4), 0.1, 1.5)
    const spread = clamp(x.n('spacing', 0.9), 0.4, 1)
    const ang = clamp(x.n('trackAngle', 16), 0, 40)
    const vmax = Math.max(...items.map((it) => it.v), 1e-9)
    const baseY = fh / 2 - pad * 0.9
    const maxH = (baseY - yH) * 0.82
    const span = fw * 0.82 * spread
    const slot = span / n
    const pw = Math.min(slot * 0.86, fw * 0.24)
    const z = -fh * 0.12
    // 时间轨：斜放的长梁（右边往里转）
    const mG: Mat = chain(root, mT(0, 0, z), mRy(-ang))
    const kT = x.k(0.3, 0.5, E.out3)
    sc.box(mG, -span / 2 + (span * kT) / 2, baseY + fh * 0.02, 0, Math.max(1, span * kT + pw * 0.4), fh * 0.04, fh * 0.08, { fill: pal.dark ? '#2A3A58' : '#AEB8C8', top: { fill: pal.acc }, layer: 1 })
    const lead = items.reduce((a, b) => (b.v > a.v ? b : a))
    items.forEach((it, i) => {
        const ts = 0.5 + i * riseSec
        const k = x.k(ts, riseSec * 1.3, E.outBack)
        if (k <= 0.001) return
        const h = byV ? maxH * (0.45 + (0.55 * it.v) / vmax) : maxH * 0.6
        const cx = -span / 2 + slot * (i + 0.5)
        const big = it === lead
        const col = big ? mixColor(pal.acc, '#000000', 0.45) : plateBg(x)
        const kG = big ? x.k(0.5 + n * riseSec + 0.2, 0.4) : 0
        const mP: Mat = chain(mG, mRotAt(cx, baseY, 0, (1 - k) * 88, 0, 0))
        plate(x, mP, cx, baseY - h / 2, -fh * 0.03, pw, h, pw * 0.12, col, (g, gw, gh) => {
            const fs = Math.min(gw * 0.2, fh * 0.06)
            txt(g, fmtDate(it.name), gw / 2, fs * 1.1, { size: fs, weight: 700, fam: 'num', color: big ? '#FFFFFF' : pal.sub, align: 'center', maxW: gw * 0.92, bg: col })
            txt(g, fmtAmt(x, it.v, unit, k, it.raw, vmax).num, gw / 2, gh - fs * 1.6, { size: fs * 1.5, weight: 900, fam: 'num', color: big ? '#FFFFFF' : pal.ink, align: 'center', maxW: gw * 0.92, bg: col })
        }, { layer: 3, edge: big ? pal.acc : pal.acc2, glow: kG > 0.01 ? pal.acc : undefined, glowA: kG })
    })
}

// ── valuation-climb 估值台阶 ─────────────────────────────────────────

function valuationClimb(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const unit = x.s('unit', '亿美元')
    const yH = board(x, x.s('title', 'OpenAI 估值'), { unit: unitHead(x, unit, Math.max(1e-9, ...pairs(x, 'items').map((it) => Math.abs(it.v)))), logo: true })
    const items = pairs(x, 'items')
    if (!items.length) return
    const n = items.length
    const jumpSec = clamp(x.n('jumpSec', 0.45), 0.1, 1.5)
    const stepK = clamp(x.n('stepH', 1), 0.4, 1.6)
    const glowTop = x.b('glowTop', true)
    const growth = x.b('showGrowth', true)
    const baseY = fh / 2 - pad * 0.5
    const tagH = Math.min(fh * 0.1, fw * 0.06)
    const maxH = Math.min((baseY - yH - tagH * 2.6) * stepK, (baseY - yH) * 0.85)
    const sw = (fw * 0.88) / n
    const d = fh * 0.26
    const hOf = (i: number): number => maxH * (n > 1 ? 0.22 + (0.78 * i) / (n - 1) : 1)
    const sx = (i: number): number => -fw * 0.44 + sw * (i + 0.5)
    const t0 = 0.4
    let reached = 0
    for (let j = 0; j < n; j += 1) if (x.T >= t0 + j * jumpSec) reached = j + 1
    for (let i = 0; i < n; i += 1) {
        const on = i < reached
        const h = hOf(i)
        const top = i === n - 1
        const kG = top && glowTop && on ? x.k(t0 + i * jumpSec, 0.4) : 0
        sc.box(root, sx(i), baseY - h / 2, -d / 2, sw * 0.96, h, d, {
            fill: pal.dark ? '#1A2842' : '#C8D0DB',
            top: { fill: on ? pal.acc : pal.dark ? '#24365A' : '#E2E7EE', glow: kG > 0.01 ? pal.acc : undefined, glowA: kG, glowBlur: 20 * x.U },
            front: {
                texBg: pal.dark ? '#13203A' : '#F2F4F8',
                tex: (g, w, hh) => {
                    g.fillStyle = pal.dark ? '#13203A' : '#F2F4F8'
                    g.fillRect(0, 0, w, hh)
                    g.fillStyle = on ? pal.acc2 : pal.line
                    g.fillRect(0, 0, w, Math.max(2, hh * 0.05))
                    const fs = Math.min(w * 0.2, fh * 0.055)
                    txt(g, fmtDate(items[i].name), w / 2, Math.min(hh - fs, fs * 1.3), { size: fs, weight: 700, fam: 'num', color: on ? pal.ink : pal.mute, align: 'center', maxW: w * 0.92 })
                }
            },
            layer: 1
        })
        // 每级上面的估值牌：到了才亮
        const kP = on ? x.k(t0 + i * jumpSec, 0.35, E.outBack) : 0
        if (kP > 0.01) {
            const s = top ? 1 + 0.25 * x.k(t0 + i * jumpSec + 0.2, 0.4, E.outBack) : 1
            textPlate(x, chain(root, mT(sx(i), baseY - h - tagH * 0.75, -d * 0.55), mS(Math.max(0.01, kP * s))), 0, 0, 0, sw * 0.92, tagH, fmtAmt(x, items[i].v, unit, 1, items[i].raw, Math.max(...items.map((q) => q.v))).num, { layer: 3, col: top ? mixColor(pal.acc, '#000000', 0.45) : plateBg(x), ink: top ? '#FFFFFF' : pal.ink, glow: top && glowTop ? pal.acc : undefined, glowA: 0.9 * kP })
        }
        if (growth && i > 0 && on && items[i - 1].v > 0) {
            const kq = x.k(t0 + i * jumpSec + 0.15, 0.3)
            const pct = (items[i].v / items[i - 1].v - 1) * 100
            const down = pct < 0
            const yy = baseY - (hOf(i - 1) + hOf(i)) / 2 - tagH * 2.1
            textPlate(x, root, (sx(i - 1) + sx(i)) / 2, yy, -d * 0.6, sw * 0.7, tagH * 0.72, `${down ? '' : '+'}${pct.toFixed(0)}%`, { col: udPlate(x, down), ink: '#FFFFFF', layer: 4, alpha: kq })
        }
    }
    // 跳上去的光点
    const j = Math.min(n - 1, Math.max(0, reached - 1))
    const u = reached ? c01((x.T - (t0 + j * jumpSec)) / (jumpSec * 0.8)) : 0
    const from = j > 0 ? j - 1 : 0
    const bx = lerp(sx(from), sx(j), E.io2(u))
    const by = lerp(baseY - hOf(from), baseY - hOf(j), u) - Math.sin(u * Math.PI) * fh * 0.1
    // 跳到最高一级后光点散掉
    const fade = 1 - x.k(t0 + (n - 1) * jumpSec + jumpSec * 0.8, 0.35)
    if (reached && fade > 0.01) {
        const r = Math.min(sw * 0.12, fh * 0.05)
        sc.cyl(root, bx, by - r * 0.7, -d * 0.6, r, r * 0.6, { fill: mixColor(pal.acc, '#FFFFFF', 0.2), front: { fill: '#FFFFFF', glow: pal.acc, glowA: 0.9, glowBlur: 18 * x.U }, layer: 5, noFit: true, alpha: fade }, { axis: 'z', n: 14 })
    }
}

// ── money-flow 资金流向带宽 ──────────────────────────────────────────

function moneyFlow(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '微软 → OpenAI'), { sub: x.s('sub', '2023 年 1 月') })
    const ids = [x.s('fromLogo', 'microsoft'), x.s('toLogo', 'openai')]
    const names = [x.s('from', '微软'), x.s('to', 'OpenAI')]
    const value = x.s('value', '约 100 亿美元')
    const wk = clamp(x.n('width', 0.5), 0.1, 1)
    const np = Math.round(clamp(x.n('particles', 14), 0, 40))
    const curve = clamp(x.n('curve', 0.5), -1, 1)
    const speed = clamp(x.n('flowSpeed', 1), 0.1, 4)
    const areaTop = yH + pad * 0.3
    const bot = fh / 2 - pad * 0.6
    const ns = Math.min((bot - areaTop) * 0.42, fw * 0.18)
    const nodeY = bot - ns * 0.5 - fh * 0.08
    const nx = fw * 0.5 - pad - ns / 2
    const z = -ns / 2 - 4
        ;[-1, 1].forEach((sd, i) => {
            const k = x.k(0.3 + i * 0.25, 0.45, E.outBack)
            if (k <= 0.01) return
            plate(x, chain(root, mT(sd * nx, nodeY, z), mS(Math.max(0.01, k))), 0, 0, 0, ns, ns, ns * 0.6, plateBg(x), (g, gw, gh) => {
                if (TF_LOGOS[ids[i]]) x.logo(g, gw / 2, gh * 0.42, gh * 0.4, { id: ids[i], align: 'center', maxW: gw * 0.82 })
                txt(g, names[i], gw / 2, gh * 0.82, { size: gh * 0.16, weight: 800, color: pal.ink, align: 'center', maxW: gw * 0.9 })
            }, { layer: 3, edge: i === 0 ? pal.acc2 : pal.acc })
        })
    // 流带：两节点之间往上拱的贝塞尔，宽度 = width
    const P0: [number, number] = [-nx + ns / 2, nodeY]
    const P3: [number, number] = [nx - ns / 2, nodeY]
    const lift = -curve * (nodeY - areaTop) * 0.9
    const P1: [number, number] = [lerp(P0[0], P3[0], 0.3), nodeY + lift]
    const P2: [number, number] = [lerp(P0[0], P3[0], 0.7), nodeY + lift]
    const bez = (t: number): [number, number] => {
        const a = 1 - t
        return [a * a * a * P0[0] + 3 * a * a * t * P1[0] + 3 * a * t * t * P2[0] + t * t * t * P3[0], a * a * a * P0[1] + 3 * a * a * t * P1[1] + 3 * a * t * t * P2[1] + t * t * t * P3[1]]
    }
    const kF = x.k(0.7, 0.8, E.io2)
    const bw = ns * 0.55 * wk
    const N = 28
    const segs = Math.max(1, Math.round(N * kF))
    for (let s = 0; s < segs; s += 1) {
        const a = bez(s / N)
        const b = bez((s + 1) / N)
        const col = mixColor(pal.acc2, pal.acc, s / N)
        sc.face(root, [[a[0], a[1] - bw / 2, z], [b[0], b[1] - bw / 2, z], [b[0], b[1] + bw / 2, z], [a[0], a[1] + bw / 2, z]], [0, 0, -1], { fill: rgba(col, 0.55), flat: true, cull: false, layer: 2 })
        sc.face(root, [[a[0], a[1] - bw / 2, z], [b[0], b[1] - bw / 2, z], [b[0], b[1] - bw / 2, z + bw * 0.6], [a[0], a[1] - bw / 2, z + bw * 0.6]], [0, -1, 0], { fill: rgba(mixColor(col, '#FFFFFF', 0.3), 0.6), cull: false, layer: 2 })
    }
    if (np > 0 && kF > 0.05) {
        sc.custom(root, [0, nodeY + lift, z - 2], (c, P) => {
            c.save()
            c.fillStyle = '#FFFFFF'
            c.shadowColor = pal.acc
            c.shadowBlur = 10 * x.U * sc.kk()
            for (let i = 0; i < np; i += 1) {
                const t = ((i / np + x.T * 0.35 * speed) % 1) * kF
                const p = bez(t)
                const q = P([p[0], p[1] + ((i * 37) % 7 - 3) * bw * 0.1, z - 2])
                if (!q) continue
                c.beginPath()
                c.arc(q.x, q.y, (2.2 + (i % 3)) * x.U * sc.kk(), 0, Math.PI * 2)
                c.fill()
            }
            c.restore()
        }, { layer: 3 })
    }
    const kV = x.k(1.3, 0.5, E.outBack)
    if (kV > 0.01) {
        const m = bez(0.5)
        const vh = Math.min(fh * 0.13, fw * 0.08)
        textPlate(x, chain(root, mT(m[0], m[1] - bw / 2 - vh * 0.75, z - 6), mS(Math.max(0.01, kV))), 0, 0, 0, fw * 0.4, vh, fmtText(x, value, kV), { col: mixColor(pal.acc, '#000000', 0.45), ink: '#FFFFFF', layer: 5, glow: pal.acc, glowA: 0.4 })
    }
}

// ── investor-cards 投资人列表 ────────────────────────────────────────

function investorCards(x: Tx): void {
    const { fw, fh, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '押注 OpenAI 的人'), { sub: x.s('sub', '10 亿美元 · 2019') })
    const ids = logoList(x, 'logos', 'microsoft,nvidia,softbank,amazon').slice(0, 8)
    if (!ids.length) return
    const n = ids.length
    const fan = clamp(x.n('fan', 40), 0, 90)
    const cwK = clamp(x.n('cardW', 0.6), 0.3, 1)
    const dealSec = clamp(x.n('dealSec', 0.3), 0.05, 1)
    const bot = fh / 2 - pad * 0.5
    const ch = Math.min((bot - yH) * 0.78, fw * 0.32)
    const pivotY = bot + ch * 1.6
    const rad = pivotY - (bot - ch * 0.55)
    const chord = n > 1 ? 2 * rad * Math.sin(((fan / (n - 1)) * Math.PI) / 360) : fw
    const cw = Math.min(ch * 0.72, Math.max(chord * 1.1, (fw * 0.5) / n) * cwK * 1.4)
    const deckY = bot - ch / 2
    ids.forEach((id, i) => {
        const ts = 0.35 + i * dealSec
        const k = x.k(ts, 0.5, E.outBack)
        const a = n > 1 ? fan * (i / (n - 1) - 0.5) : 0
        const tx = Math.sin((a * Math.PI) / 180) * rad
        const ty = pivotY - Math.cos((a * Math.PI) / 180) * rad
        const px = lerp(0, tx, k)
        const py = lerp(deckY + i * -2, ty, k)
        const m: Mat = chain(root, mT(px, py, -8 - i * 3), mRz(a * k), mRotAt(0, 0, 0, 0, (1 - c01(k)) * 180, 0))
        slab(x, m, cw, ch, (g, w, h) => {
            g.fillStyle = plateBg(x)
            g.fillRect(w * 0.06, h * 0.06, w * 0.88, h * 0.88)
            if (TF_LOGOS[id]) x.logo(g, w / 2, h * 0.4, Math.min(h * 0.26, w * 0.4), { id, align: 'center', maxW: w * 0.8 })
            txt(g, TF_LOGOS[id]?.cn ?? id, w / 2, h * 0.78, { size: Math.min(h * 0.1, w * 0.16), weight: 800, color: pal.ink, align: 'center', maxW: w * 0.86, bg: plateBg(x) })
        }, { rim: i % 2 ? pal.acc2 : pal.acc, d: Math.max(2, ch * 0.03), layer: 2 + i, shadow: 0.3, grid: 0, glow: 0.4 })
    })
}

// ── deal-stamp 交易盖章 ──────────────────────────────────────────────

function dealStamp(x: Tx): void {
    const { fw, fh, pal, root } = x
    const pad = padOf(x)
    const amount = x.s('title', '10 亿美元')
    const sub = x.s('sub', '创办方承诺出资 · 2015')
    const head = x.s('head', '出资协议')
    const stampSec = clamp(x.n('stampSec', 0.35), 0.1, 1.5)
    const kRoll = x.k(0.5, 1.0, E.out3)
    const kSig = x.k(1.3, 0.7, E.io2)
    slab(x, root, fw, fh, (g, w, h) => {
        const u = Math.min(w, h)
        txt(g, head, pad, pad + u * 0.06, { size: u * 0.075, weight: 800, color: pal.sub, maxW: w * 0.6 })
        g.fillStyle = pal.acc
        g.fillRect(pad, pad + u * 0.13, u * 0.12, Math.max(2, u * 0.01))
        txt(g, fmtText(x, amount, kRoll), w / 2, h * 0.42, { size: u * 0.2, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: w * 0.86 })
        txt(g, sub, w / 2, h * 0.6, { size: u * 0.07, weight: 600, color: pal.sub, align: 'center', maxW: w * 0.86 })
        // 签名线 + 签名
        const sy = h * 0.82
        g.strokeStyle = rgba(pal.acc2, 0.6)
        g.lineWidth = Math.max(1, u * 0.006)
        g.beginPath()
        g.moveTo(pad, sy)
        g.lineTo(w * 0.48, sy)
        g.stroke()
        if (kSig > 0.001) {
            g.save()
            g.strokeStyle = pal.dark ? '#DCE7FF' : '#1B2A4A'
            g.lineWidth = Math.max(1.5, u * 0.008)
            g.beginPath()
            const N = 40
            const sw = (w * 0.48 - pad * 1.4) * kSig
            for (let i = 0; i <= N; i += 1) {
                const t = i / N
                const xx = pad * 1.2 + sw * t
                const yy = sy - u * 0.05 - Math.sin(t * Math.PI * 5) * u * 0.035 * (1 - t * 0.5)
                if (i === 0) g.moveTo(xx, yy)
                else g.lineTo(xx, yy)
            }
            g.stroke()
            g.restore()
        }
    })
    const rr = Math.min(fw * 0.17, fh * 0.2)
    stamp(x, root, fw * 0.28, fh * 0.26, -4, rr, x.s('stamp', '非营利'), x.s('ink', '#E5484D'), 1.9, stampSec, clamp(x.n('shake', 0.5), 0, 1), { layer: 5, rot: -10 })
}

// ── buyback 回购 ─────────────────────────────────────────────────────

function buyback(x: Tx): void {
    const { fw, fh, sc, pal, root } = x
    const pad = padOf(x)
    const yH = board(x, x.s('title', '回购 + 分红'), { sub: x.s('sub', '一个季度') })
    const raw = x.s('value', '281')
    const unit = x.s('unit', '亿美元')
    const nB = Math.round(clamp(x.n('blocks', 16), 4, 40))
    const suckSec = clamp(x.n('suckSec', 1.6), 0.3, 5)
    const share = clamp(x.n('share', 0.4), 0.1, 0.9)
    const nS = Math.max(1, Math.round(nB * share))
    const bot = fh / 2 - pad * 0.6
    const valH = fh * 0.15
    const areaH = bot - yH - valH * 1.2
    const cols = Math.ceil(Math.sqrt(nB * 1.4))
    const rows = Math.ceil(nB / cols)
    const cs = Math.min((fw * 0.46) / cols, areaH / rows) * 0.72
    const gx0 = -fw * 0.44 + cs / 2
    const gy0 = bot - rows * cs * 1.3 + cs / 2
    const vs = Math.min(fw * 0.3, areaH * 0.9)
    const vx = fw * 0.26
    const vy = bot - vs / 2
    const z = -vs / 2 - 4
    // 金库
    sc.box(root, vx, vy, z, vs, vs, vs, {
        fill: pal.dark ? '#2A3A58' : '#AEB8C8',
        top: { fill: pal.dark ? '#33476B' : '#C6CEDA' },
        front: {
            texBg: pal.dark ? '#1D2B45' : '#DDE3EB',
            tex: (g, w, h) => {
                g.fillStyle = pal.dark ? '#1D2B45' : '#DDE3EB'
                g.fillRect(0, 0, w, h)
                g.strokeStyle = pal.acc
                g.lineWidth = Math.max(2, w * 0.03)
                g.strokeRect(w * 0.08, h * 0.08, w * 0.84, h * 0.84)
                g.beginPath()
                g.arc(w / 2, h / 2, w * 0.2, 0, Math.PI * 2)
                g.stroke()
                const a = x.T * 2
                for (let i = 0; i < 4; i += 1) {
                    g.beginPath()
                    g.moveTo(w / 2, h / 2)
                    g.lineTo(w / 2 + Math.cos(a + (i * Math.PI) / 2) * w * 0.2, h / 2 + Math.sin(a + (i * Math.PI) / 2) * w * 0.2)
                    g.stroke()
                }
            }
        },
        layer: 2
    })
    const kGrow = x.k(0.4 + suckSec, 0.5, E.outBack)
    for (let i = 0; i < nB; i += 1) {
        const r = Math.floor(i / cols)
        const c = i % cols
        const hx = gx0 + c * cs * 1.3
        const hy = gy0 + r * cs * 1.3
        const sucked = i < nS
        let px = hx
        let py = hy
        let s = 1
        const z0 = -cs / 2 - 4
        let pz = z0
        if (sucked) {
            const ts = 0.4 + (suckSec * i) / nS
            const u = x.k(ts, 0.45, E.in2)
            if (u >= 1) continue
            px = lerp(hx, vx, u)
            py = lerp(hy, vy, u) - Math.sin(u * Math.PI) * fh * 0.15
            pz = lerp(z0, z - vs * 0.5, u)
            s = 1 - u * 0.7
        } else s = 1 + 0.12 * kGrow
        sc.box(root, px, py, pz, cs * s, cs * s, cs * s, { fill: mixColor(pal.acc2, '#000000', 0.25), top: { fill: mixColor(pal.acc2, '#FFFFFF', 0.25) }, front: { fill: pal.acc2 }, layer: 3, noFit: sucked })
    }
    const kV = x.k(0.4 + suckSec * 0.8, 0.5, E.outBack)
    if (kV > 0.01) {
        plate(x, chain(root, mT(0, yH + valH * 0.6, -vs * 0.4), mS(Math.max(0.01, kV))), 0, 0, 0, fw * 0.5, valH, 4, plateBg(x), (g, gw, gh) => {
            txt(g, fmtAmt(x, numOf(raw, 0), unit, kV, raw).text, gw / 2, gh / 2, { size: gh * 0.5, weight: 900, fam: 'num', color: pal.accInk, align: 'center', maxW: gw * 0.92 })
        }, { layer: 6, edge: pal.acc })
    }
}

export const FLOW_CARDS: TfCard[] = [
    {
        id: 'funding-rounds',
        cn: '融资轮次时间轴',
        cat: 'tf-flow',
        family: 'fin',
        sec: 6,
        still: 2.4,
        aspect: [1.1, 2.6],
        alpha: true,
        fit: 'wide',
        tags: ['融资', '一轮', '募资', '私募', '投资', '时间轴', '最大一轮'],
        note: '口播按时间说几轮融资各多少时用：斜放的时间轨伸出，每轮一块金额牌依次立起（牌高按金额），最大一轮发光。每项写「日期,金额」。',
        uses: ['logo'],
        defaults: { yaw: 12, pitch: 12, appear: 'swing', logo: 'openai' },
        layout: 'pip-strip',
        params: [
            T('title', '标题', '史上最大私募融资'),
            T('items', '各轮（日期,金额 | 分隔）', '2019-07,10|2023-01,100|2026-02,1100|2026-03,1220'),
            T('unit', '单位', '亿美元'),
            B('heightByValue', '牌高随金额', 'look', true),
            R('riseSec', '每块立起用时', 'anim', 0.1, 1.2, 0.05, 0.4, '秒'),
            R('spacing', '牌子铺开宽度', 'look', 0.4, 1, 0.01, 0.9),
            R('trackAngle', '时间轨斜角', 'look', 0, 40, 1, 16, '°'),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.5, sfx: 'tick', gain: -14 },
            { at: 1.3, sfx: 'tick', gain: -12 },
            { at: 2.2, sfx: 'cash', gain: -12 }
        ],
        draw: fundingRounds
    },
    {
        id: 'valuation-climb',
        cn: '估值台阶',
        cat: 'tf-flow',
        family: 'fin',
        sec: 6,
        still: 2.4,
        aspect: [1.0, 2.6],
        alpha: true,
        fit: 'wide',
        tags: ['估值', '涨到', '一路', '翻倍', '台阶', '越来越高', '上涨'],
        note: '口播说估值一步步涨上去时用：一级比一级高的立体台阶，光点一级级往上跳，每级亮出估值、台阶之间标涨了百分之几（按涨跌配色）。每项写「日期,估值」。',
        uses: ['logo', 'updown'],
        defaults: { yaw: 16, pitch: 14, appear: 'swing', logo: 'openai' },
        layout: 'host-cube',
        params: [
            T('title', '标题', 'OpenAI 估值'),
            T('items', '各级（日期,估值 | 分隔）', '2025-10,5000|2026-02,7300|2026-03,8520|2026-11,12500'),
            T('unit', '单位', '亿美元'),
            R('stepH', '台阶高度', 'look', 0.5, 1.5, 0.05, 1),
            R('jumpSec', '每跳一级用时', 'anim', 0.15, 1.2, 0.05, 0.45, '秒'),
            B('glowTop', '最高一级发光', 'look', true),
            B('showGrowth', '台阶间标涨幅', 'look', true),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.4, sfx: 'tick', gain: -14 },
            { at: 0.85, sfx: 'tick', gain: -13 },
            { at: 1.3, sfx: 'tick', gain: -12 },
            { at: 1.8, sfx: 'sci-powerup', gain: -12 }
        ],
        draw: valuationClimb
    },
    {
        id: 'money-flow',
        cn: '资金流向带宽',
        cat: 'tf-flow',
        family: 'fin',
        sec: 6,
        still: 2.0,
        aspect: [1.2, 2.6],
        alpha: true,
        fit: 'wide',
        tags: ['投资', '注资', '给了', '砸了', '流向', '资金', '入股', '合作'],
        note: '口播说谁给谁投了多少钱时用：左右两个立体 logo 节点之间拱起一条带宽按金额的流带，光点沿带流动，金额牌在带上。',
        defaults: { yaw: 10, pitch: 12, appear: 'unfold' },
        layout: 'split-push',
        params: [
            T('title', '标题', '微软 → OpenAI'),
            T('from', '出钱的一方', '微软'),
            Sel('fromLogo', '出钱方 logo', 'look', 'microsoft', LOGO_PICK),
            T('to', '收钱的一方', 'OpenAI'),
            Sel('toLogo', '收钱方 logo', 'look', 'openai', LOGO_PICK),
            T('value', '金额', '约 100 亿美元'),
            T('sub', '副标题', '2023 年 1 月'),
            R('width', '流带宽度', 'look', 0.1, 1, 0.01, 0.5),
            R('particles', '流动光点数', 'look', 0, 40, 1, 14),
            R('curve', '流带拱起（负 = 往下弯）', 'look', -1, 1, 0.05, 0.5),
            R('flowSpeed', '流动速度', 'anim', 0.2, 3, 0.05, 1),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.7, sfx: 'data-transfer', gain: -14 },
            { at: 1.35, sfx: 'cash', gain: -12 }
        ],
        draw: moneyFlow
    },
    {
        id: 'investor-cards',
        cn: '投资人列表',
        cat: 'tf-flow',
        family: 'fin',
        sec: 5.5,
        still: 2.1,
        aspect: [1.0, 2.4],
        alpha: true,
        fit: 'wide',
        tags: ['投资人', '金主', '谁投了', '股东', '押注', '支持', '背后'],
        note: '口播点名几家投资人时用：一叠投资人卡从牌堆里一张张翻飞出来，扇形展开，每张一个 logo。logos 用「,」分隔。',
        defaults: { yaw: 10, pitch: 10, appear: 'tip' },
        layout: 'pip-circle',
        params: [
            T('title', '标题', '押注 OpenAI 的人'),
            T('logos', '投资人 logo（「,」分隔）', 'microsoft,nvidia,softbank,amazon'),
            T('sub', '副标题', '10 亿美元 · 2019'),
            R('fan', '扇形张开角度', 'look', 0, 90, 1, 60, '°'),
            R('cardW', '卡片宽度', 'look', 0.3, 1, 0.01, 0.6),
            R('dealSec', '发牌间隔', 'anim', 0.05, 1, 0.05, 0.3, '秒')
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.35, sfx: 'scroll', gain: -16 },
            { at: 1.4, sfx: 'reveal', gain: -14 }
        ],
        draw: investorCards
    },
    {
        id: 'deal-stamp',
        cn: '交易盖章',
        cat: 'tf-flow',
        family: 'fin',
        sec: 6,
        still: 2.4,
        aspect: [0.9, 2.0],
        alpha: true,
        fit: 'any',
        tags: ['承诺', '出资', '签约', '协议', '交易', '成立', '盖章', '合同'],
        note: '口播说一笔交易 / 出资承诺定下来时用：合同纸翻正，金额滚出、签名写上，立体印章砸下留下印文。title 写金额。',
        defaults: { yaw: 10, pitch: 10, appear: 'flip' },
        layout: 'pip-tilt',
        params: [
            T('head', '合同抬头', '出资协议'),
            T('title', '金额', '10 亿美元'),
            T('sub', '说明', '创办方承诺出资 · 2015'),
            T('stamp', '印章文字', '非营利'),
            R('stampSec', '砸下用时', 'anim', 0.1, 1.2, 0.05, 0.35, '秒'),
            R('shake', '砸下震动', 'anim', 0, 1, 0.05, 0.5),
            C('ink', '印泥色', '#E5484D'),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.5, sfx: 'scroll', gain: -16 },
            { at: 2.25, sfx: 'stamp', gain: -8 }
        ],
        draw: dealStamp
    },
    {
        id: 'buyback',
        cn: '回购',
        cat: 'tf-flow',
        family: 'fin',
        sec: 6,
        still: 2.4,
        aspect: [1.0, 2.4],
        alpha: true,
        fit: 'any',
        tags: ['回购', '买回', '分红', '返还', '股东', '股票'],
        note: '口播说公司回购股票时用：一堆股票方块一个个飞进金库，剩下的方块变大（每股更值钱），弹出回购金额。',
        defaults: { yaw: 14, pitch: 12, appear: 'swing' },
        layout: 'pip-corner',
        params: [
            T('title', '标题', '回购 + 分红'),
            T('value', '金额', '281'),
            T('unit', '单位', '亿美元'),
            T('sub', '副标题', '一个季度'),
            R('blocks', '股票方块数', 'look', 4, 40, 1, 16),
            R('share', '收进金库的比例', 'look', 0.1, 0.9, 0.01, 0.4),
            R('suckSec', '收进用时', 'anim', 0.3, 5, 0.05, 1.6, '秒'),
            ...moneyParams()
        ],
        sounds: [
            { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
            { at: 0.4, sfx: 'data-transfer', gain: -16 },
            { at: 1.8, sfx: 'cash', gain: -12 }
        ],
        draw: buyback
    }
]
