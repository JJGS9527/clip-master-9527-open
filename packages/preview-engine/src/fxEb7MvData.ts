/** 三维动效 风格9「动效卡片」· 数据图表类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import {
    E,
    about,
    al,
    area,
    backOut,
    c01,
    check,
    chip,
    clamp,
    okBadge,
    delta,
    enter,
    fitSize,
    fmtNum,
    glowAt,
    glyph,
    glyphTile,
    lerp,
    line,
    markTile,
    measure,
    mix,
    pane,
    parseNum,
    pickGlyph,
    roomShift,
    rr,
    scribbleRing,
    shake,
    smooth,
    stroke,
    sweep,
    text,
    tint,
    upTo,
    withBrand,
    valueList,
    wan,
    type Box,
    type MvArt,
    type Mx,
    type Pt
} from './fxEb7MvKit'
import { LAND, LAND_LAT0, LAND_STEP } from './fxEb7MvLand'

/** 地板上的一道亮线（整屏插入时，图表站在上面） */
function baseLine(x: Mx, x0: number, x1: number, y: number, k: number): void {
    if (k <= 0.002) return
    const { c, U } = x
    const cx = (x0 + x1) / 2
    const hw = ((x1 - x0) / 2) * lerp(0.3, 1, k)
    const g = c.createLinearGradient(cx - hw, 0, cx + hw, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.1, `rgba(255,255,255,${0.55 * k})`)
    g.addColorStop(0.9, `rgba(255,255,255,${0.55 * k})`)
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.save()
    c.shadowColor = 'rgba(255,255,255,0.35)'
    c.shadowBlur = 18 * U
    c.fillStyle = g
    c.fillRect(cx - hw, y - 1.5 * U, hw * 2, 3 * U)
    c.restore()
}
/** 数字 / 标签列表（逗号分开，{brand} 换成品牌名） */
const labelsOf = (x: Mx, key: string): string[] => x.list(key).map((s) => withBrand(s, x.brand))
/** 填了的图标：认得出（图标名 / 简写 / 中英文词）就用它，认不出画问号（提示填的认不出）；没填照旧按标签猜 */
const glyphOr = (label: string, g: string | undefined, i: number, used: Set<string>): string => {
    const e = String(g ?? '').trim()
    if (!e) return pickGlyph(label, '', i, used)
    const p = pickGlyph(e, e, 0)
    if (p !== pickGlyph(e, e, 1)) return 'question-mark'
    used.add(p)
    return p
}

// ── KPI 数据卡片 ─────────────────────────────────────────────────────

const kpiTiles: MvArt = {
    id: 'kpi-tiles',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.06, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.45, sfx: 'pop', gain: -20 },
        { at: 0.7, sfx: 'number-roll', gain: -18 },
        { at: 2.45, sfx: 'ding', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        let labels = labelsOf(x, 'labels').slice(0, 4)
        while (labels.length < 2) labels.push(['营收', '粉丝'][labels.length])
        const N = labels.length
        const vals = valueList(x.s('values'))
        const dels = x.list('deltas')
        const gls = x.list('glyphs')
        const HERO = Math.round(x.n('hero', 1)) - 1
        const row = R.w > R.h * 1.45
        const cols = row ? N : N <= 2 ? N : 2
        const rows = Math.ceil(N / cols)
        const GAP = 28 * U
        const TW0 = (R.w - GAP * (cols - 1)) / cols
        const TH = Math.min((R.h - GAP * (rows - 1)) / rows, TW0 * 1.08, 460 * U)
        const TW = Math.min(TW0, TH * 1.5)
        const gw = cols * TW + (cols - 1) * GAP
        const gh = rows * TH + (rows - 1) * GAP
        const gx0 = R.x + (R.w - gw) / 2
        const gy0 = R.y + (R.h - gh) / 2
        const gcx = gx0 + gw / 2
        const gcy = gy0 + gh / 2
        const rad = Math.min(40 * U, TW * 0.1)
        const M = 0.62 + (N - 1) * 0.14 + 1.55 * 0.9
        const used = new Set<string>()
        const lift = HERO >= 0 && HERO < N ? x.k(M, 0.8, backOut(1.8)) : 0
        if (!x.alpha) baseLine(x, gx0 - 50 * U, gx0 + gw + 50 * U, gy0 + gh + 6 * U, x.k(0.02, 0.7))
        // 先画别的卡，重点卡最后画（升起来盖在上面）
        const order = [...labels.keys()].sort((a, b) => (a === HERO ? 1 : 0) - (b === HERO ? 1 : 0))
        for (const i of order) {
            const col = i % cols
            const r = Math.floor(i / cols)
            const bx = gx0 + col * (TW + GAP)
            const by = gy0 + r * (TH + GAP)
            const at = 0.08 + i * 0.1
            const sxs = bx + TW / 2 < gcx ? -1 : 1
            const sys = by + TH / 2 < gcy ? -1 : 1
            const t = c01((x.T - at) / 0.95)
            if (t <= 0) continue
            const kk = backOut(1.25)(t)
            const isHero = i === HERO
            c.save()
            c.globalAlpha *= E.p2(c01((x.T - at) / 0.4))
            const bl = 12 * U * (1 - E.p2(c01((x.T - at) / 0.4)))
            const dim = !isHero && HERO >= 0 ? x.k(M, 0.6, E.p2io) : 0
            const filt = [bl > 0.3 ? `blur(${bl.toFixed(1)}px)` : '', dim > 0.01 ? `brightness(${(1 - 0.45 * dim).toFixed(3)})` : ''].filter(Boolean).join(' ')
            if (filt) c.filter = filt
            c.translate(sxs * 260 * U * (1 - kk), (sys * 160 + 60) * U * (1 - kk))
            const sc = lerp(0.6, 1, kk) * (isHero ? 1 + 0.07 * lift : 1)
            about(c, bx + TW / 2, by + TH / 2, sc, sxs * 0.35 * (1 - kk))
            if (isHero) c.translate(0, -18 * U * lift)
            const pad = Math.min(34 * U, TW * 0.085)
            const cnt = c01((x.T - (0.62 + i * 0.14)) / 1.55)
            pane(x, bx, by, TW, TH, rad, { wash: isHero ? lift : 0, rim: isHero ? c01(lift * 3) : 0, halo: isHero ? lift * 0.9 : 0, sheen: x.T < M ? sweep(x, at + 0.15, 0.8) : isHero ? sweep(x, M + 0.2, 0.85) : undefined })
            // 图标方块
            const gs = Math.min(TH * 0.21, 96 * U)
            c.save()
            const gk = x.k(at + 0.32, 0.6, backOut(2.4))
            if (gk > 0.002) {
                about(c, bx + pad + gs / 2, by + pad + gs / 2, lerp(0.4, 1, gk), -0.42 * (1 - gk))
                glyphTile(x, pickGlyph(labels[i], gls[i], i, used), bx + pad, by + pad, gs, { accent: isHero ? x.k(M + 0.04, 0.25) : 0 })
            }
            c.restore()
            // 涨跌胶囊
            const dtxt = dels[i] ?? ''
            if (dtxt) {
                const dk = x.k(0.62 + i * 0.14 + 1.55 * 0.62, 0.5, backOut(2.6))
                if (dk > 0.002) {
                    const ds = Math.min(36 * U, TW * 0.09)
                    c.save()
                    const dw = measure(c, dtxt, { size: ds, weight: 800, kind: 'num' }) + ds * 1.5
                    about(c, bx + TW - pad - dw / 2, by + pad + gs / 2, lerp(0.5, 1, dk))
                    delta(x, dtxt, bx + TW - pad, by + pad + gs / 2, ds, { align: 'right', a: c01(dk * 2) })
                    c.restore()
                }
            }
            // 数字 + 标签
            const raw = vals[i] !== undefined && vals[i] !== '' ? vals[i] : '0'
            const p = parseNum(raw)
            const numS = Math.min(TH * 0.25, 124 * U)
            const shown = fmtNum(p, p.n * E.expo(cnt))
            const nsz = fitSize(c, fmtNum(p, p.n), { size: numS, weight: 900, kind: 'disp', maxW: TW - pad * 2, min: 0.3 })
            const ny = by + pad + gs + TH * 0.07 + nsz * 0.5
            c.save()
            if (isHero) {
                const pk = x.T - (M + 0.06)
                const bump = pk > 0 && pk < 0.12 ? 0.1 * (pk / 0.12) : pk >= 0.12 ? 0.1 * (1 - backOut(3)(c01((pk - 0.12) / 0.55))) : 0
                about(c, bx + pad, ny, 1 + bump)
            }
            text(c, shown, bx + pad, ny, { size: nsz, weight: 900, kind: 'disp', color: pal.ink, ls: -0.02 })
            c.restore()
            const lk = x.k(at + 0.4, 0.5)
            const ls = Math.max(30 * U, Math.min(TH * 0.088, 42 * U))
            const ly = ny + nsz * 0.62 + TH * 0.035 + ls * 0.5
            text(c, labels[i], bx + pad - 14 * U * (1 - lk), ly, { size: ls, weight: 700, color: al(pal.ink, 0.66), maxW: TW - pad * 2, a: lk })
            // 折线（填满卡片下沿）
            const sy0 = ly + ls * 0.6 + TH * 0.06
            const sh = by + TH - pad * 0.7 - sy0
            if (sh > 20 * U) {
                const rnd = x.rand(31 + i * 977)
                const down = /^\s*[-−]/.test(dtxt)
                const K = 13
                const vs: number[] = []
                for (let q = 0; q < K; q++) vs.push((q / (K - 1)) * (down ? -1 : 1) + (rnd() - 0.5) * 0.5)
                vs[K - 1] = down ? -1.15 : 1.15
                const lo = Math.min(...vs)
                const hi = Math.max(...vs)
                const pts: Pt[] = vs.map((v, q) => [bx + pad * 0.6 + (q / (K - 1)) * (TW - pad * 1.2 - 14 * U), sy0 + 10 * U + (1 - (v - lo) / (hi - lo || 1)) * (sh - 22 * U)])
                const sk = E.p3io(c01((x.T - (0.67 + i * 0.14)) / (1.55 * 0.85)))
                const lineCol = isHero && lift > 0 ? mix(pal.ink, tint(pal.accent, 0.4), c01(lift * 3)) : al(pal.ink, 0.85)
                const sm = smooth(pts, 8)
                c.save()
                rr(c, bx, by, TW, TH, rad)
                c.clip()
                const ak = x.k(0.62 + i * 0.14 + 1.55 * 0.45, 0.8, E.p2)
                if (ak > 0) area(c, sm, by + TH, isHero && lift > 0 ? tint(pal.accent, 0.4) : pal.ink, 0.34 * ak)
                c.restore()
                const part = upTo(sm, sk)
                stroke(c, part.pts, lineCol, 5 * U)
                if (sk > 0.001) {
                    c.beginPath()
                    c.arc(part.end[0], part.end[1], 9 * U, 0, Math.PI * 2)
                    c.fillStyle = pal.ink
                    c.fill()
                    const rgAt = 0.62 + i * 0.14 + 1.55 * 0.85
                    const rk = c01((x.T - rgAt) / 0.7)
                    if (rk > 0 && rk < 1) {
                        c.beginPath()
                        c.arc(part.end[0], part.end[1], lerp(9, 34, E.expo(rk)) * U, 0, Math.PI * 2)
                        c.strokeStyle = al(pal.ink, 0.9 * (1 - rk))
                        c.lineWidth = 3 * U
                        c.stroke()
                    }
                }
            }
            // 重点卡的一圈外扩
            if (isHero) {
                const rk = c01((x.T - (M + 0.06)) / 0.75)
                if (rk > 0 && rk < 1) {
                    const e = E.expo(rk) * 0.16
                    rr(c, bx - TW * e * 0.5, by - TH * e * 0.5, TW * (1 + e), TH * (1 + e), rad * (1 + e))
                    c.strokeStyle = al(tint(pal.accent, 0.45), 0.9 * (1 - rk))
                    c.lineWidth = 3 * U
                    c.stroke()
                }
            }
            c.restore()
        }
    }
}

// ── 玻璃柱状图比拼 ───────────────────────────────────────────────────

const barRace: MvArt = {
    id: 'bar-race',
    uses: ['brand', 'accent', 'look'],
    still: 2.2,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.25, sfx: 'number-roll', gain: -18 },
        { at: 1.55, sfx: 'stamp', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        let labels = labelsOf(x, 'labels')
        let values = x.list('values').map(Number).filter((n) => Number.isFinite(n))
        const N = Math.max(3, Math.min(5, Math.min(labels.length, values.length)))
        while (labels.length < N) labels.push('')
        while (values.length < N) values.push(0)
        labels = labels.slice(0, N)
        values = values.slice(0, N)
        const dec = Math.max(0, Math.round(x.n('decimals', 0)))
        const fmt = (v: number): string => (dec ? v.toFixed(dec) : Math.round(v).toLocaleString('en-US'))
        const max = Math.max(...values, 1e-9)
        const win = values.indexOf(Math.max(...values))
        const left = R.x + 22 * U
        const right = R.x + R.w - 22 * U
        const labFS = Math.round((x.P ? 30 : 32) * U)
        const baseY = R.y + R.h - labFS * 2.6
        const topY = R.y + 110 * U
        const maxH = baseY - topY
        const gap = (right - left) * (N >= 5 ? 0.075 : 0.1)
        const colW = Math.round((right - left - gap * (N - 1)) / N)
        const valFS = Math.round(Math.min((x.P ? 62 : 70) * U * (N >= 5 ? 0.86 : 1), colW * 0.5))
        if (!x.alpha) baseLine(x, left - 50 * U, right + 50 * U, baseY, x.k(0.02, 0.7))
        else baseLine(x, left - 20 * U, right + 20 * U, baseY, x.k(0.02, 0.7) * 0.7)
        const T0 = 0.1
        const ST = 0.13
        const landOf = (i: number): number => T0 + i * ST + (i === win ? 0.08 : 0) + (i === win ? 1.55 : 1.25) * 0.62
        const land = landOf(win)
        const S = land + 0.1
        const [shx, shy] = shake(x, S + 0.3, 5, 0.35)
        c.save()
        c.translate(shx, shy)
        for (let i = 0; i < N; i++) {
            const isW = i === win
            const at = T0 + i * ST + (isW ? 0.08 : 0)
            const p = x.k(at, isW ? 1.55 : 1.25, isW ? E.p4 : E.expo)
            const bx = Math.round(left + i * (colW + gap))
            const h = Math.max(14 * U, (values[i] / max) * maxH) * p
            const dim = !isW ? x.k(land, 0.6, E.p2io) : 0
            c.save()
            c.globalAlpha *= 1 - 0.38 * dim
            // 胜者背后的光
            if (isW && h > 1) {
                const gr = colW * 1.1
                c.save()
                c.translate(bx + colW / 2, baseY - h * 0.5)
                c.scale(1, Math.max(0.6, (h * 0.62) / gr))
                glowAt(c, 0, 0, gr, pal.accent, 0.8 * x.k(land - 0.25, 0.5, E.p2))
                c.restore()
            }
            if (h > 1) {
                const r = Math.min(30 * U, colW / 2)
                c.save()
                c.beginPath()
                c.roundRect(bx, baseY - h, colW, h, [r, r, 6 * U, 6 * U])
                c.save()
                c.shadowColor = 'rgba(0,0,0,0.55)'
                c.shadowBlur = 50 * U
                c.shadowOffsetY = 26 * U
                const g = c.createLinearGradient(0, baseY - h, 0, baseY)
                if (isW) {
                    g.addColorStop(0, mix(pal.accent, '#ffffff', 0.45))
                    g.addColorStop(0.38, pal.accent)
                    g.addColorStop(1, mix(pal.accent, '#000000', 0.3))
                } else {
                    g.addColorStop(0, mix(pal.surface, '#ffffff', 0.16))
                    g.addColorStop(1, mix(pal.surface, '#000000', 0.05))
                }
                c.fillStyle = g
                c.fill()
                c.restore()
                c.clip()
                // 左边一道竖光 + 顶边高光 + 掠过的光
                const lg = c.createLinearGradient(bx, 0, bx + colW * 0.4, 0)
                lg.addColorStop(0, `rgba(255,255,255,${isW ? 0.32 : 0.2})`)
                lg.addColorStop(1, 'rgba(255,255,255,0)')
                c.fillStyle = lg
                c.fillRect(bx, baseY - h, colW * 0.4, h)
                c.fillStyle = `rgba(255,255,255,${isW ? 0.85 : 0.6})`
                c.fillRect(bx, baseY - h, colW, 2 * U)
                const sp = sweep(x, S + 0.4 + i * 0.07, 0.9)
                const sg = c.createLinearGradient(bx, baseY - h, bx + colW, baseY - h + colW * 0.5)
                const sc = c01(sp)
                sg.addColorStop(c01(sc - 0.18), 'rgba(255,255,255,0)')
                sg.addColorStop(sc, sp > -0.3 && sp < 1.3 ? 'rgba(255,255,255,0.38)' : 'rgba(255,255,255,0)')
                sg.addColorStop(c01(sc + 0.18), 'rgba(255,255,255,0)')
                c.fillStyle = sg
                c.fillRect(bx, baseY - h, colW, h)
                c.restore()
                c.strokeStyle = isW ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.16)'
                c.lineWidth = 1.5 * U
                c.beginPath()
                c.roundRect(bx + 0.75 * U, baseY - h + 0.75 * U, colW - 1.5 * U, h - 1.5 * U, [r, r, 6 * U, 6 * U])
                c.stroke()
            }
            // 数值骑在柱顶
            const va = c01((x.T - at - 0.02) / 0.2)
            if (va > 0) {
                const pre = x.s('prefix')
                const suf = x.s('suffix')
                const nStr = fmt(values[i] * p)
                const fs = fitSize(c, pre + fmt(values[i]) + suf, { size: valFS, weight: 900, kind: 'disp', maxW: colW + gap * 0.7, min: 0.35 })
                const wN = measure(c, nStr, { size: fs, weight: 900, kind: 'disp' })
                const wP = measure(c, pre, { size: fs * 0.62, weight: 800 })
                const wS = measure(c, suf, { size: fs * 0.62, weight: 800 })
                let tx = bx + colW / 2 - (wN + wP + wS) / 2
                const ty = baseY - h - 16 * U - fs * 0.45
                const vc = isW ? mix(pal.accent, '#ffffff', 0.65) : al(pal.ink, 0.88)
                const fx = isW ? mix(pal.accent, '#ffffff', 0.4) : al(pal.ink, 0.62)
                c.save()
                c.globalAlpha *= va
                c.shadowColor = isW ? al(pal.accent, 0.85) : 'rgba(0,0,0,0.45)'
                c.shadowBlur = (isW ? 34 : 18) * U
                tx += text(c, pre, tx, ty + fs * 0.12, { size: fs * 0.62, weight: 800, color: fx })
                tx += text(c, nStr, tx, ty, { size: fs, weight: 900, kind: 'disp', color: vc, ls: -0.02 })
                text(c, suf, tx + fs * 0.04, ty + fs * 0.12, { size: fs * 0.62, weight: 800, color: fx })
                c.restore()
            }
            // 标签
            const lk = x.k(0.12 + i * 0.06, 0.55, E.p3)
            c.save()
            if (lk < 0.98) c.filter = `blur(${(8 * U * (1 - lk)).toFixed(1)}px)`
            text(c, labels[i], bx + colW / 2, baseY + 22 * U + labFS * 0.6 + 16 * U * (1 - lk), { size: labFS, weight: isW ? 800 : 600, color: isW ? pal.ink : al(pal.ink, 0.7), align: 'center', maxW: colW + gap * 0.8, a: lk })
            c.restore()
            c.restore()
        }
        // 印章：压在胜者柱子上
        const st = x.s('stamp')
        if (st) {
            const sd = Math.round(Math.min(colW * 0.86, (x.P ? 150 : 170) * U))
            const hW = Math.max(14 * U, (values[win] / max) * maxH)
            const cx = Math.round(left + win * (colW + gap) + colW / 2)
            const cy = Math.round(baseY - hW + sd * 0.5 + 34 * U)
            const t = c01((x.T - S) / 0.3)
            if (t > 0) {
                // 透明底卡：砸下来的起始倍数收到印章不伸出区域（胜者在最边上时原来的 2.6 倍会出区域）；停稳后是 1，画面不变
                const room = Math.min(cx - R.x, R.x + R.w - cx, cy - R.y, R.y + R.h - cy)
                const big = x.alpha ? Math.min(2.6, Math.max(1.1, room / (sd * 0.5))) : 2.6
                const sc = t < 1 ? lerp(big, 1, E.p4i(t)) : x.T < S + 0.36 ? 1 + 0.08 * c01((x.T - S - 0.3) / 0.06) : 1 + 0.08 * (1 - backOut(3)(c01((x.T - S - 0.36) / 0.4)))
                c.save()
                c.globalAlpha *= c01(t * 1.5)
                if (t < 1) c.filter = `blur(${(10 * U * (1 - t)).toFixed(1)}px)`
                about(c, cx, cy, sc, lerp(-38, -12, E.p4i(t)) * (Math.PI / 180))
                c.shadowColor = 'rgba(0,0,0,0.35)'
                c.shadowBlur = 30 * U
                c.shadowOffsetY = 14 * U
                const g = c.createRadialGradient(cx - sd * 0.1, cy - sd * 0.15, 0, cx, cy, sd * 0.6)
                g.addColorStop(0, mix(pal.accent, '#ffffff', 0.3))
                g.addColorStop(1, mix(pal.accent, '#000000', 0.15))
                c.beginPath()
                c.arc(cx, cy, sd / 2, 0, Math.PI * 2)
                c.fillStyle = g
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.lineWidth = 4 * U
                c.strokeStyle = 'rgba(255,255,255,0.95)'
                c.stroke()
                c.beginPath()
                c.arc(cx, cy, sd / 2 - 6 * U, 0, Math.PI * 2)
                c.lineWidth = 2 * U
                c.strokeStyle = 'rgba(255,255,255,0.6)'
                c.stroke()
                text(c, st, cx, cy + sd * 0.02, { size: sd * 0.36, weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center', maxW: sd * 0.72 })
                c.restore()
            }
            const rk = c01((x.T - S - 0.3) / 0.7)
            if (rk > 0 && rk < 1) {
                c.beginPath()
                c.arc(cx, cy, (sd / 2) * lerp(1, 2.6, E.expo(rk)), 0, Math.PI * 2)
                c.strokeStyle = al(mix(pal.accent, '#ffffff', 0.5), 0.9 * (1 - rk))
                c.lineWidth = 3 * U
                c.stroke()
            }
        }
        c.restore()
    }
}

// ── 百颗点阵占比 ─────────────────────────────────────────────────────

const unitDots: MvArt = {
    id: 'unit-dots',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'data', gain: -18 },
        { at: 2.9, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const N = Math.max(1, Math.min(100, Math.round(x.n('count', 37))))
        const suffix = x.s('suffix')
        const label = x.s('label')
        const side = !x.P
        // 板子和读数的位置
        let G: number
        let gx: number
        let gy: number
        let rx: number
        let ry: number
        let align: CanvasTextAlign
        let fsN: number
        if (side) {
            G = Math.min(R.h * 0.92, R.w * 0.52, 520 * U)
            gx = R.x + R.w - G - 10 * U
            gy = R.y + (R.h - G) / 2
            rx = gx - 60 * U
            ry = gy + G / 2
            align = 'right'
            fsN = Math.min(200 * U, (rx - R.x) * 0.42)
        } else {
            fsN = Math.min(190 * U, R.w * 0.22)
            G = Math.min(R.w * 0.86, R.h - fsN * 1.3 - 40 * U, 720 * U)
            gx = R.x + (R.w - G) / 2
            gy = R.y + R.h - G
            rx = gx
            ry = gy - 40 * U - fsN * 0.5
            align = 'left'
        }
        const pad = G * 0.06
        const pitch = (G - 2 * pad) / 10
        const bs = pitch * 0.78
        const T0 = 0.55
        const TD = 2.35
        // 第 k 颗亮起的时刻：计数按 power2.inOut 走
        const tOf = (k: number): number => {
            for (let i = 0; i <= 300; i++) if (E.p1io(i / 300) * N >= k - 1e-6) return T0 + (i / 300) * TD
            return T0 + TD
        }
        const litAt: number[] = []
        for (let k = 0; k < N; k++) litAt.push(tOf(k + 1))
        const Eend = litAt[N - 1]
        let lit = 0
        for (const t of litAt) if (x.T >= t) lit++
        // 板子立起来
        const bk = enter(x, 0.02, { x: gx, y: gy, w: G, h: G }, { dur: 0.9, dy: 60, from: 0.92, blur: 12 })
        if (bk > 0) {
            c.save()
            pane(x, gx, gy, G, G, 34 * U, { sheen: sweep(x, Eend + 0.35, 1.0) })
            for (let r = 0; r < 10; r++)
                for (let col = 0; col < 10; col++) {
                    // 从最下面一行往上、从左往右亮
                    const k = (9 - r) * 10 + col
                    const on = k < N && x.T >= litAt[k]
                    const a = on ? x.T - litAt[k] : 0
                    const s = on ? 1 + 0.32 * Math.exp(-a * 8) * Math.cos(a * 20) : 1
                    const bx = gx + pad + col * pitch + pitch / 2
                    const by = gy + pad + r * pitch + pitch / 2
                    const pulse = on && x.T > Eend + 0.25 ? Math.max(0, 1 - Math.abs(x.T - (Eend + 0.31 + (N - k) * 0.004)) / 0.25) : 0
                    c.save()
                    about(c, bx, by, s)
                    if (on) {
                        const g = c.createRadialGradient(bx - bs * 0.15, by - bs * 0.2, 0, bx, by, bs * 0.6)
                        g.addColorStop(0, mix(pal.accent, '#ffffff', 0.45 + 0.3 * pulse))
                        g.addColorStop(1, mix(pal.accent, '#000000', 0.12))
                        c.shadowColor = al(pal.accent, 0.6)
                        c.shadowBlur = 12 * U
                        c.beginPath()
                        c.arc(bx, by, bs / 2, 0, Math.PI * 2)
                        c.fillStyle = g
                        c.fill()
                    } else {
                        c.beginPath()
                        c.arc(bx, by, bs / 2, 0, Math.PI * 2)
                        c.fillStyle = pal.dark ? 'rgba(255,255,255,0.08)' : 'rgba(20,18,28,0.07)'
                        c.fill()
                        c.lineWidth = 1.2 * U
                        c.strokeStyle = pal.dark ? 'rgba(255,255,255,0.10)' : 'rgba(20,18,28,0.08)'
                        c.stroke()
                    }
                    c.restore()
                }
            // 最后一颗落下的那一圈
            const lastK = N - 1
            const lr = 9 - Math.floor(lastK / 10)
            const lc = lastK % 10
            const rk = c01((x.T - Eend) / 0.8)
            if (rk > 0 && rk < 1) {
                c.beginPath()
                c.arc(gx + pad + lc * pitch + pitch / 2, gy + pad + lr * pitch + pitch / 2, bs * 0.6 * lerp(1, 3.2, E.expo(rk)), 0, Math.PI * 2)
                c.strokeStyle = al(mix(pal.accent, '#ffffff', 0.4), 0.95 * (1 - rk))
                c.lineWidth = 3 * U
                c.stroke()
            }
            c.restore()
        }
        // 读数：大数字（跟着亮起的颗数走）+ 一行小字
        const rk = x.k(0.2, 0.6, E.p3)
        if (rk > 0) {
            c.save()
            c.globalAlpha *= rk
            if (rk < 0.98) c.filter = `blur(${(10 * U * (1 - rk)).toFixed(1)}px)`
            c.translate(0, 20 * U * (1 - rk))
            const pk = x.T - Eend
            const bump = pk > 0 && pk < 0.09 ? 0.12 * (pk / 0.09) : pk >= 0.09 ? 0.12 * (1 - backOut(3)(c01((pk - 0.09) / 0.5))) : 0
            const maxW = side ? rx - R.x : R.w
            const fs = fitSize(c, `${'8'.repeat(String(N).length)}${suffix}`, { size: fsN, weight: 900, kind: 'disp', maxW, min: 0.3 })
            c.save()
            about(c, rx, ry - (side && label ? fs * 0.25 : 0), 1 + bump)
            const nStr = String(lit)
            const wS = suffix ? measure(c, suffix, { size: fs * 0.55, weight: 900, kind: 'disp' }) : 0
            const wN = measure(c, '8'.repeat(String(N).length), { size: fs, weight: 900, kind: 'disp' })
            const ny = ry - (side && label ? fs * 0.25 : 0)
            const x0 = align === 'right' ? rx - wN - wS : rx
            text(c, nStr, x0 + wN, ny, { size: fs, weight: 900, kind: 'disp', color: pal.ink, align: 'right', ls: -0.02 })
            if (suffix) text(c, suffix, x0 + wN + 6 * U, ny + fs * 0.12, { size: fs * 0.55, weight: 900, kind: 'disp', color: pal.accent })
            c.restore()
            if (label) {
                const ls = Math.min((side ? 42 : 48) * U, fs * 0.26)
                if (side) text(c, label, rx, ry + fs * 0.42, { size: ls, weight: 700, color: al(pal.ink, 0.7), align: 'right', maxW })
                else text(c, label, rx + wN + wS + 26 * U, ry + fs * 0.12, { size: ls, weight: 700, color: al(pal.ink, 0.7), maxW: R.w - wN - wS - 26 * U })
            }
            c.restore()
        }
    }
}

// ── 仪表指针爆表 ─────────────────────────────────────────────────────

const HOT: [number, number, number] = [255, 59, 48]
const gaugeNeedle: MvArt = {
    id: 'gauge-needle',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.1, sfx: 'riser', gain: -18 },
        { at: 2.23, sfx: 'impact', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const max = Math.max(1e-9, x.n('max', 100) > 0 ? x.n('max', 100) : 100)
        const val = Math.max(0, Math.min(max, x.n('value', 92)))
        const F = val / max
        const RED = Math.max(0.3, Math.min(0.95, x.n('red', 75) / 100))
        const dec = max < 10 && Math.round(val) !== val ? 1 : 0
        const fmt = (v: number): string => (dec ? v.toFixed(1) : Math.round(v).toLocaleString('en-US'))
        const DS = Math.min(R.w * 0.92, R.h * 0.96, 640 * U)
        const cx = R.x + R.w / 2
        const cy = R.y + R.h / 2
        const k = DS / 1000
        const A0 = -120
        const A1 = 120
        const ang = (f: number): number => A0 + (A1 - A0) * f
        const pt = (a: number, r: number): Pt => [cx + r * k * Math.sin((a * Math.PI) / 180), cy - r * k * Math.cos((a * Math.PI) / 180)]
        const STOPS: Array<[number, [number, number, number]]> = [[0, [62, 224, 138]], [0.42, [160, 226, 90]], [Math.min(RED - 0.04, 0.68), [255, 176, 32]], [RED, [255, 112, 40]], [1, HOT]]
        const colAt = (f: number): [number, number, number] => {
            for (let i = 1; i < STOPS.length; i++)
                if (f <= STOPS[i][0]) {
                    const [a, ca] = STOPS[i - 1]
                    const [b, cb] = STOPS[i]
                    const t = (f - a) / Math.max(1e-6, b - a)
                    return [0, 1, 2].map((j) => Math.round(ca[j] + (cb[j] - ca[j]) * t)) as [number, number, number]
                }
            return HOT
        }
        const rgb = (q: number[], o = 1): string => `rgba(${q[0]},${q[1]},${q[2]},${o})`
        // 指针的角度：先犹豫一下，再冲过目标，打一下，来回两下停住
        const target = ang(F)
        const over = Math.min(A1 + 6, target + 7)
        const T0 = 0.55
        const HIT = T0 + 0.53 + 1.15
        const seg = (a: number, d: number, e: (t: number) => number): number => e(c01((x.T - a) / d))
        let a = A0
        if (x.T < T0 + 0.35) a = lerp(A0, A0 + (target - A0) * 0.18, seg(T0, 0.35, E.p1))
        else if (x.T < T0 + 0.53) a = lerp(A0 + (target - A0) * 0.18, A0 + (target - A0) * 0.12, seg(T0 + 0.35, 0.18, E.sine))
        else if (x.T < HIT) a = lerp(A0 + (target - A0) * 0.12, over, seg(T0 + 0.53, 1.15, E.p2io))
        else if (x.T < HIT + 0.22) a = lerp(over, target - 2.4, seg(HIT, 0.22, E.sine))
        else if (x.T < HIT + 0.42) a = lerp(target - 2.4, target + 1, seg(HIT + 0.22, 0.2, E.sine))
        else a = lerp(target + 1, target, seg(HIT + 0.42, 0.35, E.sineO))
        if (F >= RED && x.T > HIT + 0.4) a += Math.sin((x.T - HIT) * 90) * 0.5 * c01((x.T - HIT - 0.4) * 6)
        const f = c01((a - A0) / (A1 - A0))
        // 什么时候进红区
        let tRed = HIT
        for (let i = 0; i <= 120; i++) {
            const aa = A0 + (target - A0) * 0.12 + (over - A0 - (target - A0) * 0.12) * E.p2io(i / 120)
            if (aa >= ang(RED)) {
                tRed = T0 + 0.53 + (i / 120) * 1.15
                break
            }
        }
        const red = F >= RED ? x.k(tRed, 0.3, E.p2) : 0
        const [shx, shy] = F >= RED ? shake(x, HIT, 9, 0.42) : [0, 0]
        const dk = enter(x, 0.02, { x: cx - DS / 2, y: cy - DS / 2, w: DS, h: DS }, { dur: 0.9, dy: 40, from: 0.86, blur: 12 })
        if (dk <= 0) return
        c.save()
        c.translate(shx, shy)
        if (red > 0) glowAt(c, cx, cy, DS * 0.7, rgb(HOT), red * 0.32)
        // 表盘：圆形玻璃面
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.6)'
        c.shadowBlur = 60 * U
        c.shadowOffsetY = 28 * U
        const g = c.createLinearGradient(cx - DS / 2, cy - DS / 2, cx + DS / 3, cy + DS / 2)
        g.addColorStop(0, mix(pal.surface, '#ffffff', 0.16))
        g.addColorStop(1, mix(pal.surface, '#000000', 0.1))
        c.beginPath()
        c.arc(cx, cy, DS / 2, 0, Math.PI * 2)
        c.fillStyle = g
        c.fill()
        c.restore()
        // 金属外圈
        const bz = c.createLinearGradient(cx - DS / 2, cy - DS / 2, cx + DS / 2, cy + DS / 2)
        bz.addColorStop(0, '#E9ECF1')
        bz.addColorStop(0.35, '#7D838D')
        bz.addColorStop(0.62, '#D5D9DF')
        bz.addColorStop(1, '#4A4E55')
        c.beginPath()
        c.arc(cx, cy, DS / 2 - 7 * k, 0, Math.PI * 2)
        c.strokeStyle = bz
        c.lineWidth = 14 * k
        c.stroke()
        c.beginPath()
        c.arc(cx, cy, DS / 2 - 14 * k, Math.PI * 1.1, Math.PI * 1.9)
        c.strokeStyle = 'rgba(255,255,255,0.22)'
        c.lineWidth = 4 * k
        c.stroke()
        // 红区色带
        const arcP = (r: number, f0: number, f1: number): void => {
            c.beginPath()
            c.arc(cx, cy, r * k, ((ang(f0) - 90) * Math.PI) / 180, ((ang(f1) - 90) * Math.PI) / 180)
        }
        arcP(318, RED, 1)
        c.strokeStyle = rgb(HOT, 0.35 + 0.65 * red)
        c.lineWidth = 16 * k
        c.stroke()
        if (red > 0) {
            c.save()
            c.shadowColor = rgb(HOT, 0.9)
            c.shadowBlur = 40 * k
            arcP(318, RED, 1)
            c.strokeStyle = rgb(HOT, 0.6 * red)
            c.lineWidth = 26 * k
            c.stroke()
            c.restore()
        }
        // 刻度：走过的亮成对应的颜色
        const NT = 49
        for (let i = 0; i < NT; i++) {
            const tf = i / (NT - 1)
            const ta = c01((x.T - (0.15 + i * 0.008)) / 0.25)
            if (ta <= 0) continue
            const major = i % 4 === 0
            const [x0, y0] = pt(ang(tf), major ? 352 : 372)
            const [x1, y1] = pt(ang(tf), 428)
            line(c, x0, y0, x1, y1, tf <= f + 1e-6 && x.T > T0 ? rgb(colAt(tf), ta) : `rgba(255,255,255,${0.2 * ta})`, (major ? 13 : 8) * k)
        }
        // 两端标签、读数、名称
        const tk = x.k(0.3, 0.5, E.p3)
        const ends: Array<[string, number]> = [
            [x.s('minLabel') || '0', A0],
            [x.s('maxLabel') || fmt(max), A1]
        ]
        for (const [s, ea] of ends) {
            const [ex, ey] = pt(ea, 300)
            text(c, s, ex, ey + 34 * k + 12 * U * (1 - tk), { size: Math.max(30 * U, 44 * k), weight: 700, color: al(pal.ink, 0.55), align: 'center', maxW: 180 * k, a: tk })
        }
        const shown = Math.min(val, max * Math.max(0, (a - A0) / (A1 - A0)))
        const nc = f > 0.02 ? mix(rgb(colAt(f)), '#ffffff', 0.3) : pal.ink
        const pk = x.T - HIT
        const bump = pk > 0 && pk < 0.09 ? 0.14 * (pk / 0.09) : pk >= 0.09 ? 0.14 * (1 - backOut(3)(c01((pk - 0.09) / 0.5))) : 0
        const unit = x.s('unit')
        const nfs = fitSize(c, fmt(max) + unit, { size: 190 * k, weight: 900, kind: 'disp', maxW: 520 * k, min: 0.3 })
        const wn = measure(c, fmt(shown), { size: nfs, weight: 900, kind: 'disp' })
        const wu = unit ? measure(c, unit, { size: nfs * 0.5, weight: 900, kind: 'disp' }) : 0
        const ny = cy + 190 * k
        c.save()
        about(c, cx, ny, 1 + bump)
        const na = x.k(0.45, 0.3, E.lin)
        text(c, fmt(shown), cx - (wn + wu) / 2, ny, { size: nfs, weight: 900, kind: 'disp', color: nc, ls: -0.02, a: na })
        if (unit) text(c, unit, cx - (wn + wu) / 2 + wn + 4 * U, ny + nfs * 0.14, { size: nfs * 0.5, weight: 900, kind: 'disp', color: nc, a: na })
        c.restore()
        text(c, x.s('label'), cx, cy + 330 * k + 12 * U * (1 - tk), { size: Math.max(32 * U, 46 * k), weight: 800, color: red > 0 ? mix(pal.ink, rgb(HOT), red) : al(pal.ink, 0.7), align: 'center', maxW: 520 * k, a: tk })
        // 指针：细长的梭形，一半白一半主色，带个短尾
        if (x.T > 0.2) {
            c.save()
            c.translate(cx, cy)
            c.rotate((a * Math.PI) / 180)
            c.shadowColor = al(pal.accent, 0.7)
            c.shadowBlur = 20 * k
            c.beginPath()
            c.moveTo(0, -408 * k)
            c.lineTo(22 * k, 0)
            c.lineTo(12 * k, 80 * k)
            c.lineTo(-12 * k, 80 * k)
            c.lineTo(-22 * k, 0)
            c.closePath()
            const ng = c.createLinearGradient(-22 * k, 0, 22 * k, 0)
            ng.addColorStop(0, '#FFFFFF')
            ng.addColorStop(0.5, '#FFFFFF')
            ng.addColorStop(0.5, mix(pal.accent, '#ffffff', 0.3))
            ng.addColorStop(1, pal.accent)
            c.fillStyle = ng
            c.fill()
            c.restore()
            c.beginPath()
            c.arc(cx, cy, 44 * k, 0, Math.PI * 2)
            c.fillStyle = mix(pal.surface, '#ffffff', 0.25)
            c.fill()
            c.beginPath()
            c.arc(cx, cy, 18 * k, 0, Math.PI * 2)
            c.fillStyle = pal.accent
            c.fill()
        }
        c.restore()
    }
}

/** prefix + 数（decimals 位小数，千分位）+ suffix */
function fmtD(x: Mx, v: number): string {
    const d = Math.max(0, Math.min(3, Math.round(x.n('decimals', 0))))
    return x.s('prefix') + (d ? v.toFixed(d) : Math.round(v).toLocaleString('en-US')) + x.s('suffix')
}
/** 一张小数值卡：圆点 + 名字（小字）+ 数值（大字），(px, py) 是左上角；返回宽高 */
function valueTag(x: Mx, name: string, value: string, px: number, py: number, o: { hot?: boolean; a?: number; size?: number; dot?: string } = {}): { w: number; h: number } {
    const { c, U, pal } = x
    const vs = o.size ?? 54 * U
    const ns = vs * 0.5
    const w = Math.max(measure(c, value, { size: vs, weight: 900, kind: 'disp' }), measure(c, name, { size: ns, weight: 700 }) + ns * 1.4) + vs * 0.8
    const h = vs * 2.1
    if ((o.a ?? 1) > 0.003) {
        c.save()
        c.globalAlpha *= o.a ?? 1
        pane(x, px, py, w, h, vs * 0.32, { rim: o.hot ? 0.7 : 0, halo: o.hot ? 0.35 : 0, shadow: 0.7 })
        c.beginPath()
        c.arc(px + vs * 0.48, py + vs * 0.55, ns * 0.32, 0, Math.PI * 2)
        c.fillStyle = o.dot ?? (o.hot ? pal.accent : al(pal.ink, 0.5))
        c.fill()
        text(c, name, px + vs * 0.48 + ns * 0.7, py + vs * 0.55, { size: ns, weight: 700, color: al(pal.ink, 0.65) })
        text(c, value, px + vs * 0.4, py + vs * 1.35, { size: vs, weight: 900, kind: 'disp', color: pal.ink, ls: -0.02 })
        c.restore()
    }
    return { w, h }
}

// ── 手撕日历天数 ─────────────────────────────────────────────────────

const dayCounter: MvArt = {
    id: 'day-counter',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.7, sfx: 'page', gain: -16 },
        { at: 1.4, sfx: 'page', gain: -16 },
        { at: 2.1, sfx: 'swipe', gain: -16 },
        { at: 3.0, sfx: 'pop', gain: -12 },
        { at: 3.3, sfx: 'reveal', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const day = Math.max(1, Math.round(x.n('day', 100)))
        const from = Math.min(day, Math.max(0, Math.round(x.n('from', 1))))
        const unit = x.s('unit')
        const cap = x.s('caption')
        const circle = !/^(no|否|不|false|0)$/i.test(x.s('circle', 'yes').trim())
        const w = Math.min(R.w * 0.62, R.h * 0.72, 440 * U)
        const h = w * 1.24
        const side = x.s('side', 'center').trim()
        const bx = side === 'left' ? R.x + R.w * 0.04 : side === 'right' ? R.x + R.w * 0.96 - w : R.x + (R.w - w) / 2
        const by = R.y + (R.h - h) / 2
        const band = h * 0.13
        // 翻页时刻：先慢后快（最后几页呼呼地翻）
        const K = Math.min(day - from, 14)
        const T0 = 0.6
        const T1 = 2.9
        const flips: number[] = []
        for (let i = 1; i <= K; i++) flips.push(T0 + (T1 - T0) * Math.pow(i / K, 0.55))
        const valAt = (i: number): number => (i <= 0 ? from : i >= K ? day : Math.round(from + (day - from) * Math.pow(i / K, 2.4)))
        let cur = 0
        for (const ft of flips) if (x.T >= ft) cur++
        const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.8, dy: 50, from: 0.9 })
        if (ek <= 0) return
        // 底板（深色硬纸板）
        pane(x, bx - 10 * U, by - 6 * U, w + 20 * U, h + 18 * U, 22 * U, { tone: 'ink' })
        const pageY = by + band
        const pageH = h - band - 8 * U
        const page = (v: number, alpha = 1): void => {
            c.save()
            c.globalAlpha *= alpha
            const g = c.createLinearGradient(0, pageY, 0, pageY + pageH)
            g.addColorStop(0, '#FFFFFF')
            g.addColorStop(1, '#ECE8E0')
            rr(c, bx + 6 * U, pageY, w - 12 * U, pageH, 6 * U)
            c.fillStyle = g
            c.fill()
            if (unit) text(c, unit, bx + w / 2, pageY + pageH * 0.13, { size: Math.min(34 * U, w * 0.08), weight: 900, color: pal.accent, align: 'center' })
            const ns = fitSize(c, String(day), { size: pageH * 0.46, weight: 900, kind: 'disp', maxW: w * 0.78 })
            text(c, String(v), bx + w / 2, pageY + pageH * 0.52, { size: ns, weight: 900, kind: 'disp', color: '#1B1A1F', align: 'center', ls: -0.02 })
            if (cap) text(c, cap, bx + w / 2, pageY + pageH * 0.86, { size: Math.min(28 * U, w * 0.065), weight: 700, color: 'rgba(30,28,34,0.55)', align: 'center', maxW: w * 0.8 })
            line(c, bx + w * 0.3, pageY + pageH * 0.93, bx + w * 0.7, pageY + pageH * 0.93, 'rgba(30,28,34,0.12)', 2 * U)
            c.restore()
        }
        // 下面露出的厚度
        for (let i = 3; i >= 1; i--) {
            rr(c, bx + 6 * U, pageY + i * 3 * U, w - 12 * U, pageH, 6 * U)
            c.fillStyle = `rgba(225,220,210,${0.9 - i * 0.2})`
            c.fill()
        }
        page(valAt(cur))
        // 正在翻走的那页：绕上沿往上掀，带一点卷角
        if (cur < K || (K && x.T - flips[K - 1] < 0.35)) {
            const last = cur > 0 ? flips[cur - 1] : -1
            const dt = x.T - last
            if (cur > 0 && dt < 0.35) {
                const f = E.p2(dt / 0.35)
                c.save()
                c.translate(bx + w / 2, pageY)
                c.rotate(0.35 * f)
                c.scale(1, Math.max(0.02, 1 - f * 1.1))
                c.translate(-(bx + w / 2), -pageY)
                c.translate(w * 0.2 * f, -h * 0.1 * f)
                page(valAt(cur - 1), 1 - f * 0.6)
                c.restore()
            }
        }
        // 卷角（下一页要翻之前的小预告）
        if (cur < K) {
            const s = w * 0.22
            const px = bx + w - 6 * U
            const py = pageY + pageH
            c.beginPath()
            c.moveTo(px - s, py)
            c.lineTo(px, py - s)
            c.lineTo(px - s * 0.9, py - s * 0.9)
            c.closePath()
            const g = c.createLinearGradient(px - s, py - s, px, py)
            g.addColorStop(0, '#F7F4EE')
            g.addColorStop(1, '#C9C3B8')
            c.fillStyle = g
            c.fill()
        }
        // 顶部装订条 + 品牌
        fillBand(x, bx - 4 * U, by - 2 * U, w + 8 * U, band, pal)
        const ms = band * 0.5
        markTile(x, bx + w / 2 - ms / 2 - measure(c, x.brand, { size: ms * 0.62, weight: 800 }) / 2 - ms * 0.1, by + band / 2 - ms / 2, ms, { r: ms / 2 })
        text(c, x.brand, bx + w / 2 + ms * 0.55, by + band / 2, { size: ms * 0.62, weight: 800, color: '#F4F2EE', align: 'center', maxW: w * 0.6 })
        // 最后一页落定：一下放大 + 马克笔圈
        if (K && circle) {
            const ns = pageH * 0.46
            scribbleRing(x, bx + w / 2, pageY + pageH * 0.52, w * 0.36, ns * 0.62, x.k(flips[K - 1] + 0.25, 0.6, E.p2io), { lw: 7, seed: 5 })
        }
    }
}
function fillBand(x: Mx, bx: number, by: number, w: number, h: number, pal: Mx['pal']): void {
    const { c, U } = x
    const g = c.createLinearGradient(0, by, 0, by + h)
    g.addColorStop(0, mix(pal.surface, '#ffffff', 0.12))
    g.addColorStop(1, mix(pal.surface, '#000000', 0.2))
    c.beginPath()
    c.roundRect(bx, by, w, h, [10 * U, 10 * U, 2 * U, 2 * U])
    c.fillStyle = g
    c.fill()
    for (let i = 0; i < 6; i++) {
        const rx = bx + w * (0.14 + i * 0.144)
        c.beginPath()
        c.arc(rx, by + h - 2 * U, 4 * U, 0, Math.PI * 2)
        c.fillStyle = '#C8CBD2'
        c.fill()
    }
}

// ── 正态分布曲线 ─────────────────────────────────────────────────────

/** 标准正态分布上尾 p 对应的 z（Acklam 近似） */
function zOfTail(p: number): number {
    const q = 1 - Math.min(0.4999, Math.max(1e-4, p))
    const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924]
    const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857]
    const r = q - 0.5
    const s = r * r
    return ((((((a[0] * s + a[1]) * s + a[2]) * s + a[3]) * s + a[4]) * s + a[5]) * r) / (((((b[0] * s + b[1]) * s + b[2]) * s + b[3]) * s + b[4]) * s + 1)
}
const distributionCurve: MvArt = {
    id: 'distribution-curve',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.9,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.4, sfx: 'swipe', gain: -16 },
        { at: 2.15, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const pct = Math.max(0.1, Math.min(49, x.n('percent', 3)))
        const w = Math.min(R.w * 0.94, 940 * U)
        const hh = Math.min(R.h * 0.62, w * 0.56)
        const x0 = R.x + (R.w - w) / 2
        const base = R.y + R.h * 0.5 + hh * 0.55
        const cx = x0 + w / 2
        const sig = w / 6.4
        const yAt = (px: number): number => base - hh * Math.exp(-0.5 * Math.pow((px - cx) / sig, 2))
        const pts: Pt[] = []
        for (let i = 0; i <= 80; i++) {
            const px = x0 + (w * i) / 80
            pts.push([px, yAt(px)])
        }
        const dk = x.k(0.1, 1.0, E.p2io)
        if (dk <= 0) return
        const mx = Math.min(x0 + w - 10 * U, cx + zOfTail(pct / 100) * sig)
        // 面积（先白后主色的尾巴）
        const ak = x.k(0.6, 0.7, E.p2)
        if (ak > 0) {
            area(c, pts, base, '#FFFFFF', 0.16 * ak)
            const tk = x.k(2.1, 0.6, E.p2)
            if (tk > 0) {
                const tail = pts.filter((p) => p[0] >= mx)
                tail.unshift([mx, yAt(mx)])
                area(c, tail, base, pal.accent, 0.7 * tk)
                stroke(c, tail, pal.accent, 7 * U)
            }
        }
        c.save()
        c.shadowColor = 'rgba(255,255,255,0.6)'
        c.shadowBlur = 16 * U
        stroke(c, upTo(pts, dk).pts, 'rgba(255,255,255,0.95)', 5 * U)
        c.restore()
        line(c, x0, base, x0 + w * dk, base, 'rgba(255,255,255,0.25)', 2 * U)
        const mid = x.s('mid')
        if (mid) text(c, mid, cx, base + 36 * U, { size: 34 * U, weight: 700, color: al(pal.ink, 0.6), align: 'center', a: x.k(0.7, 0.5) })
        // 标记：从峰顶沿曲线滑到尾巴
        const sk = x.k(1.3, 0.85, E.p3io)
        if (sk > 0) {
            const px = lerp(cx, mx, sk)
            const py = yAt(px)
            const r = 46 * U
            c.save()
            about(c, px, py, backOut(2)(c01((x.T - 1.3) / 0.4)))
            c.shadowColor = al(pal.accent, 0.7)
            c.shadowBlur = 22 * U
            c.beginPath()
            c.arc(px, py, r + 4 * U, 0, Math.PI * 2)
            c.fillStyle = '#FFFFFF'
            c.fill()
            c.restore()
            if (c01((x.T - 1.3) / 0.4) > 0.05) markTile(x, px - r, py - r, r * 2, { r })
            const rk = c01((x.T - 2.15) / 0.7)
            if (rk > 0 && rk < 1) {
                c.beginPath()
                c.arc(px, py, r * lerp(1.2, 2.6, E.expo(rk)), 0, Math.PI * 2)
                c.strokeStyle = al(pal.accent, 0.9 * (1 - rk))
                c.lineWidth = 3 * U
                c.stroke()
            }
        }
        // 读数卡：「前 3%」
        const ck = x.k(1.5, 0.5, backOut(2))
        if (ck > 0) {
            const lead = x.s('lead', '前')
            const d = Math.max(0, Math.min(2, Math.round(x.n('decimals', 0))))
            const v = lerp(Math.max(pct, 10), pct, E.expo(c01((x.T - 1.5) / 0.9)))
            const val = v.toFixed(d)
            const vs = 84 * U
            const sub = x.s('sub')
            const wv = measure(c, val + '%', { size: vs, weight: 900, kind: 'disp' }) + measure(c, lead, { size: vs * 0.5, weight: 800 })
            const cw = Math.max(wv, sub ? measure(c, sub, { size: vs * 0.36, weight: 700 }) : 0) + vs * 0.9
            const ch = vs * (sub ? 1.95 : 1.4)
            const cxp = Math.min(R.x + R.w - cw - 10 * U, mx - cw * 0.3)
            const cyp = base - hh - ch * 0.3
            c.save()
            about(c, cxp + cw / 2, cyp + ch, lerp(0.6, 1, ck))
            c.globalAlpha *= c01(ck * 2)
            pane(x, cxp, cyp, cw, ch, vs * 0.3, { rim: 0.5, shadow: 0.8 })
            let tx = cxp + vs * 0.45
            tx += text(c, lead, tx, cyp + vs * 0.72, { size: vs * 0.5, weight: 800, color: al(pal.ink, 0.8) }) + 4 * U
            tx += text(c, val, tx, cyp + vs * 0.66, { size: vs, weight: 900, kind: 'disp', color: pal.ink })
            text(c, '%', tx + 2 * U, cyp + vs * 0.75, { size: vs * 0.55, weight: 900, color: pal.accent })
            if (sub) text(c, sub, cxp + cw / 2, cyp + vs * 1.5, { size: vs * 0.36, weight: 700, color: al(pal.ink, 0.6), align: 'center' })
            c.restore()
        }
    }
}

// ── 折线交叉反超 ─────────────────────────────────────────────────────

const lineCross: MvArt = {
    id: 'line-cross',
    uses: ['brand', 'accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'data', gain: -20 },
        { at: 1.75, sfx: 'pop', gain: -12 },
        { at: 2.5, sfx: 'ding', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const nums = (k: string): number[] => x.list(k).map(Number).filter((n) => Number.isFinite(n))
        let A = nums('dataA')
        let B = nums('dataB')
        const n = Math.max(2, Math.min(A.length, B.length))
        if (A.length < 2 || B.length < 2) {
            A = [48, 52, 55, 57, 59, 61, 62, 63, 64, 65]
            B = [6, 10, 15, 22, 31, 42, 55, 68, 82, 96]
        }
        A = A.slice(0, n)
        B = B.slice(0, n)
        const nameA = withBrand(x.s('nameA', '其他人'), x.brand)
        const nameB = withBrand(x.s('nameB', '{brand}'), x.brand)
        const lo = Math.min(...A, ...B)
        const hi = Math.max(...A, ...B)
        const tagW = 220 * U
        const x0 = R.x + 20 * U
        const x1 = R.x + R.w - tagW - 30 * U
        const y0 = R.y + R.h * 0.28
        const y1 = R.y + R.h * 0.86
        const P = (arr: number[]): Pt[] => arr.map((v, i) => [x0 + ((x1 - x0) * i) / (n - 1), y1 - ((v - lo) / (hi - lo || 1)) * (y1 - y0)])
        const pa = smooth(P(A), 8)
        const pb = smooth(P(B), 8)
        // 交叉点：B 第一次追上 A 的那一段
        let ci = -1
        for (let i = 1; i < n; i++) if (B[i - 1] < A[i - 1] && B[i] >= A[i]) ci = i
        const draw = x.k(0.3, 2.0, E.p2io)
        const cross = ci > 0 ? ((ci - 1) + (A[ci - 1] - B[ci - 1]) / (B[ci] - B[ci - 1] - (A[ci] - A[ci - 1]) || 1)) / (n - 1) : 0.7
        const tCross = 0.3 + 2.0 * crossT(cross)
        const bk = x.k(0.05, 0.6)
        if (bk <= 0) return
        // 网格线和底线
        c.save()
        c.globalAlpha *= bk
        for (let i = 0; i < 4; i++) {
            const y = y0 + ((y1 - y0) * i) / 3
            line(c, x0, y, x1, y, `rgba(255,255,255,${i === 3 ? 0.3 : 0.07})`, (i === 3 ? 2 : 1.5) * U)
        }
        c.restore()
        const ea = upTo(pa, draw)
        const eb = upTo(pb, draw)
        // B 的面积 + 两条线
        c.save()
        area(c, eb.pts, y1, pal.accent, 0.28 * draw)
        stroke(c, ea.pts, 'rgba(255,255,255,0.7)', 4 * U)
        c.shadowColor = al(pal.accent, 0.8)
        c.shadowBlur = 18 * U
        const g = c.createLinearGradient(x0, 0, x1, 0)
        g.addColorStop(0, mix(pal.accent, '#000000', 0.2))
        g.addColorStop(1, mix(pal.accent, '#ffffff', 0.25))
        stroke(c, eb.pts, g, 7 * U)
        c.restore()
        for (const [e, hot] of [[ea, false], [eb, true]] as const) {
            c.beginPath()
            c.arc(e.end[0], e.end[1], (hot ? 11 : 8) * U, 0, Math.PI * 2)
            c.fillStyle = hot ? '#FFFFFF' : 'rgba(255,255,255,0.85)'
            c.fill()
            if (hot) glowAt(c, e.end[0], e.end[1], 40 * U, pal.accent, 0.8)
        }
        // 交叉点的竖线和标签
        const kk = x.k(tCross, 0.5, backOut(2))
        if (ci > 0 && kk > 0) {
            const cx = x0 + (x1 - x0) * cross
            const cy = y1 - ((A[ci - 1] + (A[ci] - A[ci - 1]) * (cross * (n - 1) - (ci - 1)) - lo) / (hi - lo || 1)) * (y1 - y0)
            line(c, cx, cy, cx, y1, `rgba(255,255,255,${0.35 * c01(kk)})`, 2 * U, [6 * U, 6 * U])
            c.beginPath()
            c.arc(cx, cy, 9 * U * c01(kk * 2), 0, Math.PI * 2)
            c.fillStyle = '#FFFFFF'
            c.fill()
            const lab = x.s('crossLabel') || `${x.s('unit', '月份')} ${Math.round(cross * (n - 1)) + 1}`
            const sub = x.s('crossSub')
            const ls = 64 * U
            const lw = Math.max(measure(c, lab, { size: ls, weight: 900, kind: 'disp' }), sub ? measure(c, sub, { size: ls * 0.42, weight: 700 }) : 0) + ls * 0.9
            const lh = ls * (sub ? 1.85 : 1.35)
            const lx = Math.max(R.x, cx - lw - 24 * U)
            const ly = cy - lh - 30 * U
            c.save()
            about(c, lx + lw, ly + lh, lerp(0.5, 1, kk))
            c.globalAlpha *= c01(kk * 2)
            pane(x, lx, ly, lw, lh, ls * 0.3, { shadow: 0.8 })
            text(c, lab, lx + ls * 0.45, ly + ls * 0.68, { size: ls, weight: 900, kind: 'disp', color: pal.ink })
            if (sub) text(c, sub, lx + ls * 0.45, ly + ls * 1.45, { size: ls * 0.42, weight: 700, color: pal.accent })
            c.restore()
        }
        // 两条线末端的数值卡
        const tk = x.k(2.35, 0.5, backOut(1.8))
        if (tk > 0) {
            const va = valueTag(x, nameA, fmtD(x, A[n - 1]), x1 + 26 * U, ea.end[1] - 20 * U, { a: tk })
            void va
            valueTag(x, nameB, fmtD(x, B[n - 1]), x1 + 26 * U, eb.end[1] - 90 * U, { hot: true, a: tk })
        } else if (draw > 0.05) {
            valueTag(x, nameA, fmtD(x, lerpArr(A, draw)), ea.end[0] + 22 * U, ea.end[1] - 50 * U, { a: c01(draw * 6) * (1 - tk) })
            valueTag(x, nameB, fmtD(x, lerpArr(B, draw)), eb.end[0] + 22 * U, eb.end[1] - 20 * U, { hot: true, a: c01(draw * 6) * (1 - tk) })
        }
    }
}
/** 画线进度（p2io）到第几成时走到 f 处 */
function crossT(f: number): number {
    for (let i = 0; i <= 100; i++) if (E.p2io(i / 100) >= f) return i / 100
    return 1
}
const lerpArr = (a: number[], f: number): number => {
    const p = c01(f) * (a.length - 1)
    const i = Math.floor(p)
    return a[Math.min(a.length - 1, i)] + ((a[Math.min(a.length - 1, i + 1)] ?? a[i]) - a[Math.min(a.length - 1, i)]) * (p - i)
}

// ── 斜率前后对比 ─────────────────────────────────────────────────────

const slopeChart: MvArt = {
    id: 'slope-chart',
    uses: ['brand', 'accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.9, sfx: 'swipe', gain: -18 },
        { at: 1.9, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labels = labelsOf(x, 'labels').slice(0, 5)
        const bf = x.list('before').map(Number)
        const af = x.list('after').map(Number)
        const n = Math.min(labels.length, bf.length, af.length)
        if (n < 2) return
        const raw = x.s('labels')
        const hot = Math.max(0, raw.split(/[,，、|]/).findIndex((s) => s.includes('{brand}')))
        const lo = Math.min(...bf.slice(0, n), ...af.slice(0, n))
        const hi = Math.max(...bf.slice(0, n), ...af.slice(0, n))
        const top = R.y + R.h * 0.14
        const bot = R.y + R.h * 0.9
        const xl = R.x + R.w * 0.16
        const xr = R.x + R.w * 0.56
        const yOf = (v: number): number => bot - ((v - lo) / (hi - lo || 1)) * (bot - top)
        const ak = x.k(0.05, 0.6)
        if (ak <= 0) return
        // 两根竖轴 + 标题
        for (const [px, lab] of [[xl, x.s('thenLabel', '以前')], [xr, x.s('nowLabel', '现在')]] as Array<[number, string]>) {
            const g = c.createLinearGradient(0, top, 0, bot)
            g.addColorStop(0, `rgba(255,255,255,${0.05 * ak})`)
            g.addColorStop(1, `rgba(255,255,255,${0.3 * ak})`)
            c.fillStyle = g
            c.fillRect(px - 3 * U, top, 6 * U, (bot - top) * ak)
            text(c, lab, px, top - 40 * U, { size: 38 * U, weight: 700, color: al(pal.ink, 0.6), align: 'center', a: ak })
        }
        for (let i = 0; i < n; i++) {
            const isH = i === hot
            const at = isH ? 0.9 : 0.5 + i * 0.12
            const k = x.k(at, isH ? 0.9 : 0.7, E.p3io)
            const ya = yOf(bf[i])
            const yb = yOf(af[i])
            text(c, fmtD(x, bf[i]), xl - 22 * U, ya, { size: 44 * U, weight: 800, color: isH ? pal.ink : al(pal.ink, 0.7), align: 'right', a: x.k(0.3 + i * 0.06, 0.4) })
            c.beginPath()
            c.arc(xl, ya, (isH ? 9 : 7) * U, 0, Math.PI * 2)
            c.fillStyle = isH ? pal.accent : 'rgba(255,255,255,0.8)'
            c.fill()
            if (k <= 0) continue
            const ex = lerp(xl, xr, k)
            const ey = lerp(ya, yb, k)
            c.save()
            if (isH) {
                c.shadowColor = al(pal.accent, 0.9)
                c.shadowBlur = 20 * U
            }
            line(c, xl, ya, ex, ey, isH ? pal.accent : 'rgba(255,255,255,0.45)', (isH ? 7 : 3) * U)
            c.restore()
            c.beginPath()
            c.arc(ex, ey, (isH ? 10 : 7) * U, 0, Math.PI * 2)
            c.fillStyle = isH ? '#FFFFFF' : 'rgba(255,255,255,0.85)'
            c.fill()
            if (k >= 1) {
                if (isH) {
                    const tk = x.k(at + 0.95, 0.5, backOut(2))
                    c.save()
                    about(c, xr + 20 * U, yb, lerp(0.5, 1, tk))
                    valueTag(x, labels[i], fmtD(x, af[i]), xr + 20 * U, yb - 60 * U, { hot: true, a: tk, size: 72 * U })
                    c.restore()
                } else {
                    const lk = x.k(at + 0.7, 0.4)
                    let tx = xr + 20 * U
                    tx += text(c, fmtD(x, af[i]), tx, yb, { size: 44 * U, weight: 800, color: al(pal.ink, 0.75), a: lk })
                    text(c, labels[i], tx + 8 * U, yb + 2 * U, { size: 30 * U, weight: 600, color: al(pal.ink, 0.5), a: lk, maxW: R.x + R.w - tx - 10 * U })
                }
            }
        }
    }
}

// ── 领奖台前三名 ─────────────────────────────────────────────────────

/** 一块立体的台子（正面 + 顶面），hot = 主色 */
function block(x: Mx, bx: number, by: number, w: number, h: number, hot: boolean, a = 1): void {
    const { c, U, pal } = x
    if (a <= 0.003 || h <= 0) return
    c.save()
    c.globalAlpha *= a
    const top = Math.min(18 * U, w * 0.12)
    c.shadowColor = 'rgba(0,0,0,0.5)'
    c.shadowBlur = 40 * U
    c.shadowOffsetY = 20 * U
    const g = c.createLinearGradient(bx, 0, bx + w, 0)
    if (hot) {
        g.addColorStop(0, mix(pal.accent, '#ffffff', 0.15))
        g.addColorStop(1, mix(pal.accent, '#000000', 0.22))
    } else {
        g.addColorStop(0, mix(pal.surface, '#ffffff', 0.22))
        g.addColorStop(1, mix(pal.surface, '#000000', 0.1))
    }
    c.fillStyle = g
    c.fillRect(bx, by, w, h)
    c.shadowColor = 'rgba(0,0,0,0)'
    c.beginPath()
    c.moveTo(bx, by)
    c.lineTo(bx + top, by - top * 0.8)
    c.lineTo(bx + w + top, by - top * 0.8)
    c.lineTo(bx + w, by)
    c.closePath()
    c.fillStyle = hot ? mix(pal.accent, '#ffffff', 0.4) : mix(pal.surface, '#ffffff', 0.35)
    c.fill()
    c.beginPath()
    c.moveTo(bx + w, by)
    c.lineTo(bx + w + top, by - top * 0.8)
    c.lineTo(bx + w + top, by + h - top * 0.8)
    c.lineTo(bx + w, by + h)
    c.closePath()
    c.fillStyle = hot ? mix(pal.accent, '#000000', 0.4) : mix(pal.surface, '#000000', 0.35)
    c.fill()
    c.fillStyle = 'rgba(255,255,255,0.35)'
    c.fillRect(bx, by, w, 2 * U)
    c.restore()
}
const podiumRank: MvArt = {
    id: 'podium-rank',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.1, sfx: 'whoosh-up', gain: -16 },
        { at: 0.6, sfx: 'pop', gain: -18 },
        { at: 1.0, sfx: 'pop', gain: -18 },
        { at: 1.6, sfx: 'ta-da', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        let labels = labelsOf(x, 'labels').slice(0, 3)
        while (labels.length < 3) labels.push('')
        const vals = x.list('values')
        // 台子：左 2、中 1、右 3
        const slots = [1, 0, 2]
        const bw = Math.min(R.w * 0.27, 300 * U)
        const gap = bw * 0.06
        const total = bw * 3 + gap * 2
        const x0 = R.x + (R.w - total) / 2
        const floor = R.y + R.h * 0.92
        const hs = [R.h * 0.5, R.h * 0.36, R.h * 0.27]
        const order = [2, 1, 0]
        for (const rank of order) {
            const pos = slots.indexOf(rank)
            const at = rank === 0 ? 1.0 : rank === 1 ? 0.55 : 0.25
            const k = x.k(at, 0.8, backOut(1.4))
            const bx = x0 + pos * (bw + gap)
            const h = hs[rank] * k
            const hot = rank === 0 && x.T > at + 0.3
            if (rank === 0) {
                const sk = x.k(at + 0.4, 0.6, E.p2)
                if (sk > 0) {
                    // 顶上打下来的光束
                    c.save()
                    const g = c.createLinearGradient(0, R.y, 0, floor - h)
                    g.addColorStop(0, al(pal.accent, 0))
                    g.addColorStop(1, al(pal.accent, 0.35 * sk))
                    c.beginPath()
                    c.moveTo(bx + bw * 0.42, R.y)
                    c.lineTo(bx + bw * 0.58, R.y)
                    c.lineTo(bx + bw * 1.05, floor - h)
                    c.lineTo(bx - bw * 0.05, floor - h)
                    c.closePath()
                    c.fillStyle = g
                    c.fill()
                    c.restore()
                }
            }
            block(x, bx, floor - h, bw, h, hot, c01(k * 2))
            if (k <= 0.05) continue
            const ns = Math.min(bw * 0.42, 110 * U)
            text(c, String(rank + 1), bx + bw / 2, floor - h + ns * 0.8, { size: ns, weight: 900, kind: 'disp', color: hot ? '#FFFFFF' : al(pal.ink, 0.9), align: 'center', a: c01(k) })
            const v = vals[rank]
            if (v !== undefined && v !== '') {
                const p0 = parseNum(v)
                const p = { ...p0, dec: Math.max(p0.dec, Math.min(3, Math.round(x.n('decimals', 0)))) }
                const shown = x.s('prefix') + fmtNum(p, p.n * x.k(at + 0.2, 1.0)) + x.s('suffix')
                text(c, shown, bx + bw / 2, floor - h + ns * 1.55, { size: ns * 0.34, weight: 800, color: hot ? 'rgba(255,255,255,0.9)' : al(pal.ink, 0.6), align: 'center', a: c01(k) })
            }
            // 名字 / 头像 落在台子上面
            const lk = x.k(at + 0.45, 0.5, backOut(2))
            if (lk > 0) {
                const ay = floor - hs[rank] - 30 * U
                c.save()
                about(c, bx + bw / 2, ay, lerp(0.4, 1, lk))
                c.globalAlpha *= c01(lk * 2)
                const r = rank === 0 ? 40 * U : 32 * U
                if (rank === 0) markTile(x, bx + bw / 2 - r, ay - r, r * 2, { r })
                else {
                    c.beginPath()
                    c.arc(bx + bw / 2, ay, r, 0, Math.PI * 2)
                    c.fillStyle = mix(pal.surface, '#ffffff', 0.25)
                    c.fill()
                    text(c, String(rank + 1), bx + bw / 2, ay, { size: r, weight: 900, color: pal.ink, align: 'center' })
                }
                text(c, labels[rank], bx + bw / 2, ay - r - 26 * U, { size: (rank === 0 ? 36 : 30) * U, weight: rank === 0 ? 800 : 600, color: rank === 0 ? pal.ink : al(pal.ink, 0.7), align: 'center', maxW: bw * 1.1 })
                c.restore()
            }
        }
    }
}

// ── 玻璃进度条 ───────────────────────────────────────────────────────

const progressBar: MvArt = {
    id: 'progress-bar',
    uses: ['accent', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'riser', gain: -20 },
        { at: 2.5, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const ms = x.list('milestones').slice(0, 5)
        const n = Math.max(2, ms.length)
        // 每项里取数字：有 % 取 % 前面那个数（「第2步 30%」= 30），没有 % 取最后一个数（「第 30」= 30）；取不出数的那一项照旧均匀分布
        // 紧跟在数字后面的「-」是区间连字符不是负号（「30-60%」= 60，不是 -60）
        const ats = x.list('at').map((s) => {
            const pct = s.match(/((?:(?<![\d.])-)?\d+(?:\.\d+)?)\s*%/)
            const all = s.match(/(?:(?<![\d.])-)?\d+(?:\.\d+)?/g)
            return parseFloat(pct ? pct[1] : all ? all[all.length - 1] : '')
        })
        const pos = ms.map((_, i) => (Number.isFinite(ats[i]) ? c01(ats[i] / 100) : (i + 0.5) / n))
        const value = Math.max(0, Math.min(100, x.n('value', 100)))
        const bw = Math.min(R.w * 0.94, 1000 * U)
        const bh = Math.min(64 * U, bw * 0.08)
        const bx = R.x + (R.w - bw) / 2
        const by = R.y + R.h * 0.55
        const ek = enter(x, 0.02, { x: bx, y: by, w: bw, h: bh }, { dur: 0.7, dy: 30 })
        if (ek <= 0) return
        // 槽
        rr(c, bx, by, bw, bh, bh / 2)
        c.fillStyle = mix(pal.surface, '#000000', 0.2)
        c.fill()
        rr(c, bx + 1.5 * U, by + 1.5 * U, bw - 3 * U, bh - 3 * U, bh / 2)
        c.strokeStyle = 'rgba(255,255,255,0.12)'
        c.lineWidth = 2 * U
        c.stroke()
        const fk = x.k(0.45, 2.0, E.p3io)
        const fv = (value / 100) * fk
        const fw = Math.max(bh, bw * fv)
        if (fv > 0.001) {
            c.save()
            c.shadowColor = al(pal.accent, 0.7)
            c.shadowBlur = 26 * U
            const g = c.createLinearGradient(bx, 0, bx + fw, 0)
            g.addColorStop(0, mix(pal.accent, '#000000', 0.15))
            g.addColorStop(1, mix(pal.accent, '#ffffff', 0.2))
            rr(c, bx, by, fw, bh, bh / 2)
            c.fillStyle = g
            c.fill()
            c.restore()
            c.save()
            rr(c, bx, by, fw, bh, bh / 2)
            c.clip()
            c.fillStyle = 'rgba(255,255,255,0.35)'
            c.fillRect(bx, by + 2 * U, fw, bh * 0.28)
            c.restore()
        }
        // 里程碑：标签在上面，过了就亮
        ms.forEach((m, i) => {
            const px = bx + bw * pos[i]
            const on = fv >= pos[i] - 0.001
            const lk = x.k(0.15 + i * 0.08, 0.5)
            c.beginPath()
            c.arc(px, by + bh / 2, 6 * U, 0, Math.PI * 2)
            c.fillStyle = on ? '#FFFFFF' : 'rgba(255,255,255,0.3)'
            c.fill()
            const cs = 30 * U
            c.save()
            if (on) {
                const since = x.T - (0.45 + 2.0 * crossT((pos[i] * 100) / Math.max(1, value)))
                if (since > 0 && since < 0.4) about(c, px, by - cs * 1.4, 1 + 0.18 * Math.sin((since / 0.4) * Math.PI))
            }
            chip(x, m, px, by - cs * 1.4, { size: cs, align: 'center', bg: on ? pal.accent : mix(pal.surface, '#ffffff', 0.12), fg: on ? '#FFFFFF' : al(pal.ink, 0.65), a: lk })
            c.restore()
        })
        // 跟着走的数字 + 到 100 时的对勾
        const num = `${Math.round(value * fk)}${x.s('suffix', '%')}`
        const tx = bx + fw - bh * 0.3
        text(c, num, tx, by + bh / 2, { size: bh * 0.52, weight: 900, kind: 'disp', color: '#FFFFFF', align: 'right', a: c01(fv * 8) })
        if (value >= 100) {
            const dk = x.k(2.5, 0.6)
            if (dk > 0) {
                okBadge(x, bx + bw - bh / 2, by + bh / 2, bh * 0.62, dk, '#FFFFFF')
                check(c, bx + bw - bh / 2, by + bh / 2 + bh * 0.02, bh * 0.62, c01((dk - 0.3) / 0.6), pal.accent, bh * 0.12)
            }
        }
    }
}

// ── 雷达图全面碾压 ───────────────────────────────────────────────────

const radarChart: MvArt = {
    id: 'radar-chart',
    uses: ['brand', 'accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.7, sfx: 'data', gain: -20 },
        { at: 1.6, sfx: 'reveal', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const axes = x.list('axes').slice(0, 8)
        const n = Math.max(3, axes.length)
        const max = Math.max(1e-6, x.n('max', 100))
        const A = x.list('dataA').map(Number)
        const B = x.list('dataB').map(Number)
        const S = Math.min(R.w * 0.62, R.h * 0.72, 560 * U)
        const cx = R.x + R.w / 2
        const cy = R.y + R.h * 0.46
        const r0 = S / 2
        const ek = enter(x, 0.02, { x: cx - r0, y: cy - r0, w: S, h: S }, { dur: 0.8, dy: 30, from: 0.85 })
        if (ek <= 0) return
        const ptOf = (i: number, f: number): Pt => {
            const a = -Math.PI / 2 + (i / n) * Math.PI * 2
            return [cx + Math.cos(a) * r0 * 0.82 * f, cy + Math.sin(a) * r0 * 0.82 * f]
        }
        // 圆盘底
        c.save()
        c.shadowColor = 'rgba(0,0,0,0.55)'
        c.shadowBlur = 50 * U
        c.shadowOffsetY = 24 * U
        const g = c.createRadialGradient(cx - r0 * 0.3, cy - r0 * 0.3, 0, cx, cy, r0)
        g.addColorStop(0, mix(pal.surface, '#ffffff', 0.18))
        g.addColorStop(1, mix(pal.surface, '#000000', 0.15))
        c.beginPath()
        c.arc(cx, cy, r0, 0, Math.PI * 2)
        c.fillStyle = g
        c.fill()
        c.restore()
        // 网格
        for (let ring = 1; ring <= 4; ring++) {
            const pts: Pt[] = []
            for (let i = 0; i < n; i++) pts.push(ptOf(i, ring / 4))
            stroke(c, pts, 'rgba(255,255,255,0.10)', 1.5 * U, { close: true })
        }
        for (let i = 0; i < n; i++) {
            const [px, py] = ptOf(i, 1)
            line(c, cx, cy, px, py, 'rgba(255,255,255,0.10)', 1.5 * U)
            const [lx, ly] = ptOf(i, 1.22)
            text(c, axes[i] ?? '', lx, ly, { size: 30 * U, weight: 700, color: al(pal.ink, 0.75), align: 'center', a: x.k(0.3 + i * 0.05, 0.4) })
        }
        const shape = (vals: number[], k: number): Pt[] => vals.slice(0, n).map((v, i) => ptOf(i, (c01(v / max) || 0) * k))
        // A：灰色
        const ka = x.k(0.45, 0.8, backOut(1.3))
        if (ka > 0 && A.length >= n) {
            const pa = shape(A, ka)
            c.beginPath()
            pa.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
            c.closePath()
            c.fillStyle = 'rgba(255,255,255,0.16)'
            c.fill()
            stroke(c, pa, 'rgba(255,255,255,0.6)', 3 * U, { close: true })
        }
        // B：主色，从中心炸开盖过 A
        const kb = x.k(1.3, 0.9, backOut(1.5))
        if (kb > 0 && B.length >= n) {
            const pb = shape(B, kb)
            c.save()
            c.shadowColor = al(pal.accent, 0.9)
            c.shadowBlur = 30 * U
            c.beginPath()
            pb.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
            c.closePath()
            c.fillStyle = al(pal.accent, 0.32)
            c.fill()
            c.restore()
            stroke(c, pb, mix(pal.accent, '#ffffff', 0.25), 5 * U, { close: true })
            for (const p of pb) {
                c.beginPath()
                c.arc(p[0], p[1], 7 * U, 0, Math.PI * 2)
                c.fillStyle = '#FFFFFF'
                c.fill()
            }
        }
        // 图例
        const lg = x.k(0.5, 0.5)
        const ly = cy + r0 + 56 * U
        const nA = withBrand(x.s('nameA', '其他人'), x.brand)
        const nB = withBrand(x.s('nameB', '{brand}'), x.brand)
        const wA = measure(c, nA, { size: 28 * U, weight: 800 }) + 28 * U * 2.6
        const wB = measure(c, nB, { size: 28 * U, weight: 800 }) + 28 * U * 2.6
        const lx = cx - (wA + wB + 16 * U) / 2
        chip(x, nA, lx, ly, { size: 28 * U, dot: 'rgba(255,255,255,0.7)', a: lg, bg: mix(pal.surface, '#ffffff', 0.1) })
        chip(x, nB, lx + wA + 16 * U, ly, { size: 28 * U, dot: '#FFFFFF', bg: pal.accent, fg: '#FFFFFF', a: x.k(1.4, 0.5) })
    }
}

// ── 矩形树图占比 ─────────────────────────────────────────────────────

/** 按面积切矩形（squarify 的简化版：每次切下最大的一块，横竖交替） */
function slice(vals: number[], b: Box): Box[] {
    const out: Box[] = []
    let rest = { ...b }
    let sum = vals.reduce((a, v) => a + v, 0)
    vals.forEach((v, i) => {
        if (i === vals.length - 1) {
            out.push(rest)
            return
        }
        const f = sum > 0 ? v / sum : 0
        if (rest.w >= rest.h) {
            const w = rest.w * f
            out.push({ x: rest.x, y: rest.y, w, h: rest.h })
            rest = { x: rest.x + w, y: rest.y, w: rest.w - w, h: rest.h }
        } else {
            const h = rest.h * f
            out.push({ x: rest.x, y: rest.y, w: rest.w, h })
            rest = { x: rest.x, y: rest.y + h, w: rest.w, h: rest.h - h }
        }
        sum -= v
    })
    return out
}
const treemap: MvArt = {
    id: 'treemap',
    uses: ['accent', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'tick', gain: -18 },
        { at: 1.5, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labels = labelsOf(x, 'labels').slice(0, 6)
        const vals = x.list('values').map(Number).slice(0, labels.length)
        const n = Math.min(labels.length, vals.length)
        if (n < 2) return
        const idx = [...Array(n).keys()].sort((a, b) => vals[b] - vals[a])
        const total = vals.slice(0, n).reduce((a, v) => a + v, 0) || 1
        const title = x.s('title')
        const top = title ? 70 * U : 0
        const w = Math.min(R.w, (R.h - top) * 1.25)
        const h = Math.min(R.h - top, w * 0.86)
        const b: Box = { x: R.x + (R.w - w) / 2, y: R.y + top + (R.h - top - h) / 2, w, h }
        if (title) chip(x, title, b.x, b.y - 40 * U, { size: 28 * U, dot: pal.accent, a: x.k(0.1, 0.5), bg: mix(pal.surface, '#ffffff', 0.08) })
        // 第一刀把最大的一块切出来放在上面（横条），其余在下面
        const first: Box = { x: b.x, y: b.y, w: b.w, h: b.h * Math.max(0.3, Math.min(0.55, vals[idx[0]] / total)) }
        const restB: Box = { x: b.x, y: first.y + first.h + 10 * U, w: b.w, h: b.h - first.h - 10 * U }
        const boxes = [first, ...slice(idx.slice(1).map((i) => vals[i]), restB)]
        const gap = 10 * U
        idx.forEach((vi, j) => {
            const bb = boxes[j]
            const at = 0.15 + j * 0.12
            const ek = x.k(at, 0.7, backOut(1.3))
            if (ek <= 0) return
            const g = j === 0 ? 0 : gap / 2
            const cell = { x: bb.x + g, y: bb.y, w: bb.w - g * 2, h: bb.h }
            const hot = j === 0 && x.T > 1.4
            c.save()
            // 透明底卡：占满整行的第一格弹出时不过冲（不出区域）；停稳后 ek = 1，画面不变
            about(c, cell.x + cell.w / 2, cell.y + cell.h / 2, lerp(0.6, 1, x.alpha && j === 0 ? Math.min(1, ek) : ek))
            c.globalAlpha *= c01(ek * 2)
            pane(x, cell.x, cell.y, cell.w, cell.h, 20 * U, { tone: hot ? 'accent' : 'surface', halo: hot ? x.k(1.4, 0.5) * 0.6 : 0, sheen: hot ? sweep(x, 1.5, 0.8) : undefined })
            const pad = Math.min(22 * U, cell.w * 0.1)
            const ls = Math.min(28 * U, cell.w * 0.14)
            text(c, labels[vi], cell.x + pad, cell.y + pad + ls * 0.5, { size: ls, weight: 700, color: hot ? '#FFFFFF' : al(pal.ink, 0.7), maxW: cell.w - pad * 2 })
            const ns = Math.min(cell.h * 0.34, cell.w * 0.3, j === 0 ? 110 * U : 80 * U)
            const pct = (vals[vi] / total) * 100
            const d = Math.max(0, Math.min(2, Math.round(x.n('decimals', 0))))
            const shown = x.s('prefix') + (pct * x.k(at + 0.2, 1.0)).toFixed(d)
            const nw = text(c, shown, cell.x + pad, cell.y + cell.h - pad - ns * 0.5, { size: ns, weight: 900, kind: 'disp', color: hot ? '#FFFFFF' : pal.ink, ls: -0.02 })
            text(c, x.s('suffix', '%'), cell.x + pad + nw + 3 * U, cell.y + cell.h - pad - ns * 0.38, { size: ns * 0.5, weight: 900, color: hot ? 'rgba(255,255,255,0.85)' : al(pal.ink, 0.6) })
            c.restore()
        })
    }
}

// ── 韦恩图交集 ───────────────────────────────────────────────────────

const vennOverlap: MvArt = {
    id: 'venn-overlap',
    // 品牌名只在圆的名称或交集标签里写了 {brand} 时用得上
    uses: [['brand', [], [{ key: 'labels', has: '{brand}' }, { key: 'sweet', has: '{brand}' }]], 'accent', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -18 },
        { at: 0.35, sfx: 'pop', gain: -18 },
        { at: 0.6, sfx: 'pop', gain: -18 },
        { at: 1.4, sfx: 'reveal', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labels = labelsOf(x, 'labels').slice(0, 3)
        const n = Math.max(2, labels.length)
        const S = Math.min(R.w * 0.8, R.h * 0.9, 640 * U)
        const r = S * (n === 2 ? 0.3 : 0.27)
        const cx = R.x + R.w / 2
        const cy = R.y + R.h / 2
        const d = r * 0.62
        const centers: Pt[] =
            n === 2
                ? [
                    [cx - d, cy],
                    [cx + d, cy]
                ]
                : [
                    [cx - d, cy - d * 0.55],
                    [cx + d, cy - d * 0.55],
                    [cx, cy + d * 0.62]
                ]
        centers.forEach(([px, py], i) => {
            const k = x.k(0.1 + i * 0.25, 0.7, backOut(1.6))
            if (k <= 0) return
            // 先从各自的方向飞过来
            const ox = (px - cx) * 1.4 * (1 - k)
            const oy = (py - cy) * 1.4 * (1 - k)
            c.save()
            c.globalAlpha *= c01(k * 2)
            c.shadowColor = 'rgba(0,0,0,0.45)'
            c.shadowBlur = 40 * U
            c.shadowOffsetY = 20 * U
            const g = c.createRadialGradient(px + ox - r * 0.35, py + oy - r * 0.4, 0, px + ox, py + oy, r)
            g.addColorStop(0, 'rgba(120,118,128,0.75)')
            g.addColorStop(1, 'rgba(40,38,46,0.78)')
            c.beginPath()
            c.arc(px + ox, py + oy, r * lerp(0.6, 1, k), 0, Math.PI * 2)
            c.fillStyle = g
            c.fill()
            c.restore()
            c.beginPath()
            c.arc(px + ox, py + oy, r * lerp(0.6, 1, k), 0, Math.PI * 2)
            c.strokeStyle = 'rgba(255,255,255,0.22)'
            c.lineWidth = 2 * U
            c.stroke()
            const lx = px + (px - cx) * 0.55
            const ly = py + (py - cy) * 0.55
            text(c, labels[i] ?? '', lx + ox, ly + oy, { size: 34 * U, weight: 800, color: pal.ink, align: 'center', maxW: r * 1.1, a: c01(k * 2) })
        })
        // 交集：主色亮起 + 甜蜜点标签
        const hk = x.k(1.3, 0.6, E.p2)
        if (hk > 0) {
            c.save()
            c.beginPath()
            c.arc(centers[0][0], centers[0][1], r, 0, Math.PI * 2)
            c.clip()
            c.beginPath()
            c.arc(centers[1][0], centers[1][1], r, 0, Math.PI * 2)
            c.clip()
            if (n === 3) {
                c.beginPath()
                c.arc(centers[2][0], centers[2][1], r, 0, Math.PI * 2)
                c.clip()
            }
            const g = c.createRadialGradient(cx, cy, 0, cx, cy, r)
            g.addColorStop(0, al(mix(pal.accent, '#ffffff', 0.25), hk))
            g.addColorStop(1, al(pal.accent, hk))
            c.fillStyle = g
            c.fillRect(cx - r * 2, cy - r * 2, r * 4, r * 4)
            c.restore()
            glowAt(c, cx, cy, r * 0.9, pal.accent, hk * 0.6)
        }
        const sk = x.k(1.45, 0.5, backOut(2.2))
        if (sk > 0) {
            c.save()
            about(c, cx, cy, lerp(0.4, 1, sk))
            chip(x, withBrand(x.s('sweet', '甜蜜点'), x.brand), cx, cy, { size: 30 * U, align: 'center', bg: mix(pal.accent, '#000000', 0.1), fg: '#FFFFFF', a: c01(sk * 2), border: 'rgba(255,255,255,0.5)' })
            c.restore()
        }
    }
}

// ── 瀑布图增减 ───────────────────────────────────────────────────────

const waterfallChart: MvArt = {
    id: 'waterfall-chart',
    uses: ['accent', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'tick', gain: -18 },
        { at: 1.0, sfx: 'tick', gain: -18 },
        { at: 1.4, sfx: 'tick', gain: -18 },
        { at: 2.0, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labels = x.list('labels')
        const raw = x.list('values')
        const start = Number(raw[0] ?? 0) || 0
        const ch = raw.slice(1).map(Number).filter((v) => Number.isFinite(v))
        const end = ch.reduce((a, v) => a + v, start)
        const cols = [start, ...ch, end]
        const n = cols.length
        const levels: Array<[number, number]> = []
        let acc = start
        levels.push([0, start])
        for (const v of ch) {
            levels.push([acc, acc + v])
            acc += v
        }
        levels.push([0, end])
        const hi = Math.max(...levels.flat())
        const left = R.x + 30 * U
        const right = R.x + R.w - 30 * U
        const base = R.y + R.h * 0.86
        const top = R.y + R.h * 0.16
        const gap = (right - left) / n
        const bw = gap * 0.56
        const yOf = (v: number): number => base - (v / (hi || 1)) * (base - top)
        if (!x.alpha) baseLine(x, left - 40 * U, right + 40 * U, base, x.k(0.02, 0.7))
        else line(c, left, base, left + (right - left) * x.k(0.02, 0.7), base, 'rgba(255,255,255,0.3)', 2 * U)
        for (let i = 0; i < n; i++) {
            const at = 0.25 + i * 0.35
            const k = x.k(at, 0.6, E.p4)
            const bx = left + gap * i + (gap - bw) / 2
            const [a, b] = levels[i]
            const isEnd = i === n - 1
            const isStart = i === 0
            const up = b >= a
            const y0 = yOf(Math.min(a, b))
            const y1 = yOf(Math.max(a, b))
            const hh = (y0 - y1) * k
            const yTop = isStart || isEnd || up ? y0 - hh : y1
            const col = isEnd ? pal.accent : isStart ? mix(pal.surface, '#ffffff', 0.2) : up ? pal.ok : mix(pal.surface, '#ffffff', 0.12)
            text(c, labels[i] ?? '', bx + bw / 2, base + 30 * U, { size: 26 * U, weight: isEnd ? 800 : 600, color: isEnd ? pal.ink : al(pal.ink, 0.65), align: 'center', maxW: gap, a: x.k(0.15 + i * 0.05, 0.4) })
            if (k <= 0) continue
            c.save()
            if (isEnd) {
                c.shadowColor = al(pal.accent, 0.8)
                c.shadowBlur = 34 * U
            }
            const g = c.createLinearGradient(bx, 0, bx + bw, 0)
            g.addColorStop(0, mix(col, '#ffffff', 0.18))
            g.addColorStop(1, mix(col, '#000000', 0.15))
            rr(c, bx, yTop, bw, Math.max(4 * U, hh), 6 * U)
            c.fillStyle = g
            c.fill()
            c.restore()
            c.fillStyle = 'rgba(255,255,255,0.4)'
            c.fillRect(bx, yTop, bw, 2 * U)
            // 连接虚线
            if (i < n - 1 && k >= 1) {
                const ly = yOf(levels[i][1])
                line(c, bx + bw, ly, bx + gap, ly, 'rgba(255,255,255,0.25)', 2 * U, [5 * U, 5 * U])
            }
            const vs = isEnd ? 52 * U : 32 * U
            const vtxt = isStart || isEnd ? fmtD(x, (isEnd ? end : start) * k) : `${up ? '+' : '-'}${fmtD(x, Math.abs(b - a))}`
            text(c, vtxt, bx + bw / 2, yTop - vs * 0.75, { size: vs, weight: 900, kind: 'disp', color: isEnd ? pal.ink : isStart ? al(pal.ink, 0.85) : up ? pal.ok : al(pal.ink, 0.7), align: 'center', a: c01(k * 2) })
        }
    }
}

// ── 括号汇总求和 ─────────────────────────────────────────────────────

const bracketSum: MvArt = {
    id: 'bracket-sum',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -18 },
        { at: 0.25, sfx: 'pop', gain: -18 },
        { at: 0.45, sfx: 'pop', gain: -18 },
        { at: 1.0, sfx: 'number-roll', gain: -18 },
        { at: 1.9, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labels = x.list('labels').slice(0, 4)
        const vals = x.list('values').map((s) => Number(s.replace(/[^\d.\-]/g, ''))).slice(0, labels.length)
        const n = Math.min(labels.length, vals.length)
        if (n < 2) return
        const gls = x.list('glyphs')
        const pre = x.s('prefix')
        const suf = x.s('suffix')
        const total = vals.slice(0, n).reduce((a, v) => a + v, 0)
        const gap = 22 * U
        const tw = Math.min((R.w - gap * (n - 1)) / n, 300 * U)
        const th = tw * 0.92
        const rowW = tw * n + gap * (n - 1)
        const x0 = R.x + (R.w - rowW) / 2
        const y0 = R.y + R.h * 0.08
        const used = new Set<string>()
        for (let i = 0; i < n; i++) {
            const bx = x0 + i * (tw + gap)
            const at = 0.05 + i * 0.2
            const k = enter(x, at, { x: bx, y: y0, w: tw, h: th }, { dur: 0.7, dy: -40 })
            c.save()
            if (k > 0) {
                pane(x, bx, y0, tw, th, 26 * U, { sheen: sweep(x, at + 0.3, 0.8) })
                const gs = th * 0.28
                glyphTile(x, glyphOr(labels[i], gls[i], i, used), bx + tw / 2 - gs / 2, y0 + th * 0.12, gs)
                const v = pre + Math.round(vals[i] * x.k(at + 0.2, 0.9)).toLocaleString('en-US') + suf
                text(c, v, bx + tw / 2, y0 + th * 0.62, { size: Math.min(58 * U, tw * 0.2), weight: 900, kind: 'disp', color: pal.ink, align: 'center', maxW: tw * 0.9 })
                text(c, labels[i], bx + tw / 2, y0 + th * 0.84, { size: Math.min(30 * U, tw * 0.11), weight: 700, color: al(pal.ink, 0.6), align: 'center', maxW: tw * 0.9 })
            }
            c.restore()
        }
        // 括号：从每块底下伸下来，汇到中间
        const by0 = y0 + th + 24 * U
        const by1 = by0 + 60 * U
        const bk = x.k(0.85, 0.6, E.p2io)
        if (bk > 0) {
            const cx = x0 + rowW / 2
            c.save()
            c.strokeStyle = 'rgba(255,255,255,0.75)'
            c.lineWidth = 4 * U
            c.lineCap = 'round'
            c.beginPath()
            const l = lerp(cx, x0 + tw / 2, bk)
            const r = lerp(cx, x0 + rowW - tw / 2, bk)
            c.moveTo(l, by0)
            c.lineTo(l, by0 + 30 * U)
            c.lineTo(r, by0 + 30 * U)
            c.lineTo(r, by0)
            for (let i = 1; i < n - 1; i++) {
                const mx = x0 + i * (tw + gap) + tw / 2
                if (Math.abs(mx - cx) <= Math.abs(l - cx) + 1) {
                    c.moveTo(mx, by0)
                    c.lineTo(mx, by0 + 30 * U)
                }
            }
            c.moveTo(cx, by0 + 30 * U)
            c.lineTo(cx, by0 + 30 * U + 30 * U * bk)
            c.stroke()
            c.restore()
            // 合计胶囊
            const tk = x.k(1.0, 0.6, backOut(1.8))
            if (tk > 0) {
                const lk = x.k(1.85, 0.5)
                const tv = pre + Math.round(total * E.expo(c01((x.T - 1.0) / 0.9))).toLocaleString('en-US') + suf
                const ns = Math.min(84 * U, rowW * 0.16)
                const pw = Math.max(measure(c, pre + total.toLocaleString('en-US') + suf, { size: ns, weight: 900, kind: 'disp' }) + ns * 1.2, 260 * U)
                const ph = ns * 1.75
                const px = cx - pw / 2
                const py = by1 + 10 * U
                c.save()
                about(c, cx, py + ph / 2, lerp(0.6, 1, tk) * (1 + 0.06 * Math.sin(c01((x.T - 1.85) / 0.3) * Math.PI)))
                c.globalAlpha *= c01(tk * 2)
                pane(x, px, py, pw, ph, ph * 0.28, { tone: lk > 0.05 ? 'accent' : 'surface', halo: lk * 0.7 })
                const tl = x.s('totalLabel')
                if (tl) text(c, tl, cx, py + ph * 0.24, { size: ns * 0.28, weight: 800, color: 'rgba(255,255,255,0.8)', align: 'center' })
                text(c, tv, cx, py + ph * (tl ? 0.6 : 0.52), { size: ns, weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center', ls: -0.02 })
                c.restore()
            }
        }
    }
}

// ── 气泡占比聚合 ─────────────────────────────────────────────────────

const bubblePack: MvArt = {
    id: 'bubble-pack',
    uses: ['accent', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'pop', gain: -18 },
        { at: 0.8, sfx: 'pop', gain: -18 },
        { at: 1.2, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labels = labelsOf(x, 'labels').slice(0, 9)
        const vals = x.list('values').map(Number).slice(0, labels.length)
        const n = Math.min(labels.length, vals.length)
        if (n < 2) return
        const idx = [...Array(n).keys()].sort((a, b) => vals[b] - vals[a])
        const vmax = vals[idx[0]] || 1
        const S = Math.min(R.w, R.h) * 0.9
        const cx = R.x + R.w / 2
        const cy = R.y + R.h / 2
        const r0 = S * 0.24
        const rOf = (v: number): number => r0 * Math.pow(Math.max(0.02, v / vmax), 0.8)
        // 其余的绕着中心排一圈
        const pos: Pt[] = [[cx, cy]]
        for (let j = 1; j < n; j++) {
            const a = -Math.PI / 2 + ((j - 1) / (n - 1)) * Math.PI * 2
            const d = r0 + rOf(vals[idx[j]]) + 8 * U
            pos.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d])
        }
        const d = Math.max(0, Math.min(2, Math.round(x.n('decimals', 0))))
        idx.forEach((vi, j) => {
            const isC = j === 0
            const at = isC ? 0.9 : 0.15 + j * 0.08
            const k = x.k(at, 0.8, backOut(isC ? 2 : 1.6))
            if (k <= 0) return
            const [tx, ty] = pos[j]
            // 先散在外面，聚拢过来（散开的起点收在区域里，入场不出区域）
            const r = rOf(vals[vi]) * (isC ? lerp(0.3, 1, k) : 1)
            const sx = x.alpha ? clamp(cx + (tx - cx) * 2.2, Math.min(tx, R.x + r), Math.max(tx, R.x + R.w - r)) : cx + (tx - cx) * 2.2
            const sy = x.alpha ? clamp(cy + (ty - cy) * 2.2, Math.min(ty, R.y + r), Math.max(ty, R.y + R.h - r)) : cy + (ty - cy) * 2.2
            const fx = lerp(sx, tx, k)
            const fy = lerp(sy, ty, k)
            c.save()
            c.globalAlpha *= c01(k * 2)
            c.shadowColor = isC ? al(pal.accent, 0.7) : 'rgba(0,0,0,0.5)'
            c.shadowBlur = (isC ? 50 : 24) * U
            c.shadowOffsetY = isC ? 0 : 12 * U
            const g = c.createRadialGradient(fx - r * 0.35, fy - r * 0.4, 0, fx, fy, r)
            if (isC) {
                g.addColorStop(0, mix(pal.accent, '#ffffff', 0.45))
                g.addColorStop(1, mix(pal.accent, '#000000', 0.15))
            } else {
                g.addColorStop(0, mix(pal.surface, '#ffffff', 0.35))
                g.addColorStop(1, mix(pal.surface, '#000000', 0.2))
            }
            c.beginPath()
            c.arc(fx, fy, r, 0, Math.PI * 2)
            c.fillStyle = g
            c.fill()
            c.restore()
            const vs = Math.min(r * 0.62, 90 * U)
            const v = x.s('prefix') + (vals[vi] * (isC ? x.k(at, 1.0) : 1)).toFixed(d)
            const ls = Math.max(18 * U, vs * 0.4)
            text(c, labels[vi], fx, fy - vs * 0.42, { size: ls, weight: 700, color: isC ? 'rgba(255,255,255,0.85)' : al(pal.ink, 0.75), align: 'center', maxW: r * 1.7, a: c01(k * 2) })
            const nw = measure(c, v, { size: vs, weight: 900, kind: 'disp' })
            text(c, v, fx - (nw + vs * 0.4) / 2, fy + vs * 0.32, { size: vs, weight: 900, kind: 'disp', color: '#FFFFFF', a: c01(k * 2) })
            text(c, x.s('suffix'), fx - (nw + vs * 0.4) / 2 + nw + 2 * U, fy + vs * 0.42, { size: vs * 0.45, weight: 900, color: isC ? 'rgba(255,255,255,0.85)' : al(pal.ink, 0.6), a: c01(k * 2) })
            if (isC) {
                const rk = c01((x.T - at - 0.3) / 0.7)
                if (rk > 0 && rk < 1) {
                    c.beginPath()
                    c.arc(fx, fy, r * lerp(1, 1.5, E.expo(rk)), 0, Math.PI * 2)
                    c.strokeStyle = al(pal.accent, 0.8 * (1 - rk))
                    c.lineWidth = 3 * U
                    c.stroke()
                }
            }
        })
    }
}

// ── 用户留存网格 ─────────────────────────────────────────────────────

const cohortGrid: MvArt = {
    id: 'cohort-grid',
    uses: ['accent', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'data', gain: -20 },
        { at: 2.0, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const rowsL = x.list('cohorts')
        const data = x
            .s('data')
            .split(/\s*;\s*/)
            .map((r) => r.split(/\s*,\s*/).map(Number).filter((v) => Number.isFinite(v)))
            .filter((r) => r.length)
        const nr = Math.min(rowsL.length || data.length, data.length, 8)
        if (!nr) return
        const nc = Math.max(...data.slice(0, nr).map((r) => r.length))
        const hero = Math.round(x.n('hero', 3)) - 1
        const col = /green|绿/i.test(x.s('colorBy', 'accent')) ? pal.ok : pal.accent
        const w = Math.min(R.w, R.h * 1.1, 780 * U)
        const h = Math.min(R.h, w * 0.95)
        const bx = R.x + (R.w - w) / 2
        const by = R.y + (R.h - h) / 2
        const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.8, dy: 40 })
        if (ek <= 0) return
        pane(x, bx, by, w, h, 28 * U)
        const pad = 28 * U
        text(c, x.s('title'), bx + pad, by + pad + 18 * U, { size: 34 * U, weight: 800, color: pal.ink, maxW: w - pad * 2 })
        text(c, x.s('caption'), bx + pad, by + pad + 56 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.55), maxW: w - pad * 2 })
        const gx = bx + pad + 70 * U
        const gy = by + pad + 110 * U
        const cw = (bx + w - pad - gx) / nc
        const ch = Math.min(cw, (by + h - pad - gy) / nr)
        for (let j = 0; j < nc; j++) text(c, String(j), gx + cw * (j + 0.5), gy - 18 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.5), align: 'center' })
        const lit = x.k(2.0, 0.5, E.p2)
        for (let i = 0; i < nr; i++) {
            const isH = i === hero
            const dim = !isH && hero >= 0 ? lit : 0
            text(c, rowsL[i] ?? '', gx - 16 * U, gy + ch * (i + 0.5), { size: 24 * U, weight: 800, color: isH && lit > 0 ? pal.ink : al(pal.ink, 0.7 - dim * 0.3), align: 'right' })
            data[i].forEach((v, j) => {
                const at = 0.35 + (i + j) * 0.06
                const k = x.k(at, 0.4, backOut(1.6))
                if (k <= 0) return
                const cx0 = gx + cw * j + 3 * U
                const cy0 = gy + ch * i + 3 * U
                const a = 0.18 + 0.82 * c01(v / 100)
                c.save()
                about(c, cx0 + (cw - 6 * U) / 2, cy0 + (ch - 6 * U) / 2, lerp(0.4, 1, k))
                c.globalAlpha *= c01(k * 2) * (1 - dim * 0.55)
                rr(c, cx0, cy0, cw - 6 * U, ch - 6 * U, 6 * U)
                c.fillStyle = al(col, a)
                c.fill()
                text(c, String(Math.round(v)), cx0 + (cw - 6 * U) / 2, cy0 + (ch - 6 * U) / 2, { size: Math.min(24 * U, cw * 0.36), weight: 800, color: a > 0.55 ? '#FFFFFF' : al(pal.ink, 0.8), align: 'center' })
                c.restore()
            })
        }
        // 亮起的那一行：框起来 + 标签
        if (hero >= 0 && hero < nr && lit > 0) {
            const ry = gy + ch * hero
            const rw = cw * data[hero].length
            c.save()
            c.globalAlpha *= lit
            rr(c, gx - 4 * U, ry, rw + 2 * U, ch, 10 * U)
            c.strokeStyle = mix(col, '#ffffff', 0.4)
            c.lineWidth = 3 * U
            c.stroke()
            c.restore()
            const tk = x.k(2.1, 0.5, backOut(2))
            const hl = x.s('heroLabel')
            if (hl && tk > 0) {
                c.save()
                about(c, gx + rw + 16 * U, ry + ch / 2, lerp(0.5, 1, tk))
                chip(x, hl, gx + rw + 14 * U, ry + ch / 2, { size: 22 * U, bg: col, fg: '#FFFFFF', icon: 'trending-up', a: c01(tk * 2), maxW: bx + w - pad - gx - rw - 14 * U })
                c.restore()
            }
        }
    }
}

// ── 功能对比表 ───────────────────────────────────────────────────────

const compareTable: MvArt = {
    id: 'compare-table',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'tick', gain: -18 },
        { at: 1.4, sfx: 'correct', gain: -16 },
        { at: 2.4, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const colsRaw = x.list('columns').slice(0, 4)
        const cols = colsRaw.map((s) => withBrand(s, x.brand))
        const rows = x.list('rows').slice(0, 6)
        const marks = x
            .s('marks')
            .split(/\s*;\s*/)
            .map((r) => r.split(/\s*,\s*/).map((v) => /^(1|y|yes|是|有|✓)$/i.test(v)))
        const nc = cols.length
        const nr = rows.length
        if (nc < 2 || !nr) return
        let hot = colsRaw.findIndex((s) => s.includes('{brand}'))
        if (hot < 0) hot = nc - 1
        const w = Math.min(R.w, 860 * U)
        const rh = Math.min(124 * U, (R.h - 160 * U) / (nr + 1))
        const h = rh * (nr + 1) + 70 * U
        const bx = R.x + (R.w - w) / 2
        const by = R.y + (R.h - h) / 2
        const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.8, dy: 40 })
        if (ek <= 0) return
        pane(x, bx, by, w, h, 28 * U)
        const labW = w * 0.42
        const cw = (w - labW - 24 * U) / nc
        const cx0 = bx + labW
        // 品牌那一列：主色竖条从下往上升起
        const lift = x.k(1.2, 0.7, backOut(1.5))
        const hx = cx0 + cw * hot
        if (lift > 0) {
            c.save()
            c.shadowColor = al(pal.accent, 0.6 * lift)
            c.shadowBlur = 40 * U
            rr(c, hx + 6 * U, by - 18 * U * lift, cw - 12 * U, h + 36 * U * lift, 22 * U)
            const g = c.createLinearGradient(0, by, 0, by + h)
            g.addColorStop(0, al(mix(pal.accent, '#ffffff', 0.1), 0.95 * lift))
            g.addColorStop(1, al(mix(pal.accent, '#000000', 0.3), 0.85 * lift))
            c.fillStyle = g
            c.fill()
            c.restore()
        }
        const hy = by + 40 * U + rh / 2
        cols.forEach((s, j) => {
            const cx = cx0 + cw * (j + 0.5)
            if (j === hot) {
                const ms = rh * 0.55
                markTile(x, cx - ms / 2, hy - ms * 0.85, ms, { r: ms / 2, a: c01(lift * 2) })
                text(c, s, cx, hy + ms * 0.45, { size: 22 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: cw - 10 * U, a: c01(lift * 2) })
            } else text(c, s, cx, hy, { size: 24 * U, weight: 700, color: al(pal.ink, 0.6), align: 'center', maxW: cw - 8 * U, a: x.k(0.3, 0.4) })
        })
        rows.forEach((r, i) => {
            const y = by + 40 * U + rh * (i + 1.5)
            const rk = x.k(0.4 + i * 0.12, 0.5)
            line(c, bx + 24 * U, y - rh / 2, bx + w - 24 * U, y - rh / 2, `rgba(255,255,255,${0.07 * rk})`, 1.5 * U)
            text(c, r, bx + 30 * U, y, { size: 36 * U, weight: 700, color: pal.ink, maxW: labW - 40 * U, a: rk })
            for (let j = 0; j < nc; j++) {
                const cx = cx0 + cw * (j + 0.5)
                const yes = Boolean(marks[i]?.[j])
                const at = j === hot ? 1.5 + i * 0.18 : 0.6 + i * 0.1 + j * 0.05
                const k = x.k(at, 0.45)
                if (k <= 0) continue
                if (yes) okBadge(x, cx, y, rh * 0.26, k, j === hot ? pal.ok : mix(pal.ok, pal.surface, 0.35))
                else {
                    c.save()
                    c.globalAlpha *= k
                    c.beginPath()
                    c.arc(cx, y, rh * 0.24, 0, Math.PI * 2)
                    c.fillStyle = 'rgba(255,255,255,0.08)'
                    c.fill()
                    const d = rh * 0.08
                    line(c, cx - d, y - d, cx + d, y + d, 'rgba(255,255,255,0.45)', 3 * U)
                    line(c, cx + d, y - d, cx - d, y + d, 'rgba(255,255,255,0.45)', 3 * U)
                    c.restore()
                }
            }
        })
        // 底部得分：每列几个勾
        const sk = x.k(2.3, 0.5, backOut(2))
        if (sk > 0)
            for (let j = 0; j < nc; j++) {
                const n = rows.reduce((a, _, i) => a + (marks[i]?.[j] ? 1 : 0), 0)
                text(c, `${n}/${nr}`, cx0 + cw * (j + 0.5), by + h - 24 * U, { size: (j === hot ? 34 : 26) * U, weight: 900, kind: 'disp', color: j === hot ? '#FFFFFF' : al(pal.ink, 0.6), align: 'center', a: sk })
            }
    }
}

// ── 打卡贡献热力图 ───────────────────────────────────────────────────

const contributionHeatmap: MvArt = {
    id: 'contribution-heatmap',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.3, sfx: 'data', gain: -20 },
        { at: 2.2, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const col = /accent|品牌/i.test(x.s('colorBy', 'green')) ? pal.accent : '#39D353'
        const cellS = Math.max(22 * U, Math.min(46 * U, (R.w - 60 * U) / 15 - 6 * U))
        const gap = cellS * 0.2
        const weeksMax = Math.floor((R.w - 60 * U) / (cellS + gap))
        const weeks = Math.max(8, Math.min(weeksMax, Math.round(x.n('weeks', 0)) || weeksMax))
        const gw = weeks * (cellS + gap) - gap
        const gh = 7 * (cellS + gap) - gap
        const pw = gw + 48 * U
        const ph = gh + 48 * U
        const bx = R.x + (R.w - pw) / 2
        const by = R.y + (R.h - ph) / 2 + 40 * U
        const ek = enter(x, 0.02, { x: bx, y: by, w: pw, h: ph }, { dur: 0.8, dy: 40 })
        if (ek <= 0) return
        pane(x, bx, by, pw, ph, 22 * U, { sheen: sweep(x, 2.3, 0.9) })
        const rnd = x.rand(Math.round(x.n('seed', 7)) * 131 + 3)
        const lv: number[] = []
        for (let i = 0; i < weeks * 7; i++) {
            const trend = i / (weeks * 7)
            const r = rnd()
            lv.push(r < 0.25 - trend * 0.15 ? 0 : Math.min(4, Math.floor(r * 3 + trend * 2.5)))
        }
        const T0 = 0.3
        const TD = 1.8
        for (let wk = 0; wk < weeks; wk++)
            for (let d = 0; d < 7; d++) {
                const i = wk * 7 + d
                const at = T0 + (wk / weeks) * TD + d * 0.01
                const on = x.T >= at
                const px = bx + 24 * U + wk * (cellS + gap)
                const py = by + 24 * U + d * (cellS + gap)
                const l = on ? lv[i] : 0
                const pop = on ? 1 + 0.3 * Math.exp(-(x.T - at) * 10) : 1
                c.save()
                about(c, px + cellS / 2, py + cellS / 2, pop)
                rr(c, px, py, cellS, cellS, 4 * U)
                c.fillStyle = l === 0 ? 'rgba(255,255,255,0.07)' : al(col, [0, 0.35, 0.55, 0.78, 1][l])
                c.fill()
                c.restore()
            }
        // 计数胶囊
        const total = Math.max(0, Math.round(x.n('total', 1284)))
        const ck = x.k(0.2, 0.5, backOut(1.6))
        if (ck > 0) {
            const v = Math.round(total * E.p2io(c01((x.T - T0) / TD))).toLocaleString('en-US')
            const ns = 72 * U
            const lab = x.s('label')
            const cw = measure(c, total.toLocaleString('en-US'), { size: ns, weight: 900, kind: 'disp' }) + measure(c, lab, { size: ns * 0.4, weight: 700 }) + ns * 1.2
            const ch = ns * 1.5
            const px = bx
            const py = by - ch - 18 * U
            const end = x.T > T0 + TD
            c.save()
            about(c, px + cw / 2, py + ch / 2, lerp(0.6, 1, ck) * (end ? 1 + 0.06 * Math.max(0, Math.sin(c01((x.T - T0 - TD) / 0.3) * Math.PI)) : 1))
            c.globalAlpha *= c01(ck * 2)
            pane(x, px, py, cw, ch, ch * 0.3, { rim: end ? 0.6 : 0, shadow: 0.8 })
            const nw = text(c, v, px + ns * 0.45, py + ch / 2, { size: ns, weight: 900, kind: 'disp', color: pal.ink })
            text(c, lab, px + ns * 0.45 + nw + ns * 0.25, py + ch / 2 + ns * 0.1, { size: ns * 0.4, weight: 700, color: al(pal.ink, 0.65) })
            c.restore()
        }
    }
}

// ── 甘特图项目排期 ───────────────────────────────────────────────────

const ganttBars: MvArt = {
    id: 'gantt-bars',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'pop', gain: -20 },
        { at: 2.6, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const tasks = labelsOf(x, 'tasks').slice(0, 6)
        const spans = x
            .s('spans')
            .split(/\s*;\s*/)
            .map((s) => s.split(/\s*,\s*/).map(Number))
        const cols = x.list('columns')
        const nc = Math.max(2, cols.length)
        const hero = Math.round(x.n('hero', 4)) - 1
        const w = Math.min(R.w, 900 * U)
        const rh = Math.min(118 * U, (R.h - 120 * U) / Math.max(1, tasks.length))
        const h = rh * tasks.length + 110 * U
        const bx = R.x + (R.w - w) / 2
        const by = R.y + (R.h - h) / 2
        const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.8, dy: 40 })
        if (ek <= 0) return
        pane(x, bx, by, w, h, 26 * U)
        const gx = bx + 24 * U
        const gw = w - 48 * U
        const cw = gw / nc
        const gy = by + 30 * U
        for (let j = 0; j <= nc; j++) line(c, gx + cw * j, gy, gx + cw * j, gy + rh * tasks.length, 'rgba(255,255,255,0.05)', 1.5 * U)
        // 今天线：从左走到右
        const tk = x.k(0.4, 2.2, E.p2io)
        const todayX = gx + gw * lerp(0.02, 0.86, tk)
        const done = x.k(2.6, 0.4)
        tasks.forEach((t, i) => {
            const sp = spans[i] ?? [i, i + 2]
            const s0 = Math.max(0, sp[0] ?? 0)
            const s1 = Math.max(s0 + 0.5, sp[1] ?? s0 + 1)
            const k = x.k(0.3 + i * 0.14, 0.6, E.expo)
            if (k <= 0) return
            const x0 = gx + cw * s0 + 4 * U
            const x1 = gx + cw * s1 - 4 * U
            const y = gy + rh * i + rh * 0.18
            const bh = rh * 0.64
            const isH = i === hero
            const prog = isH ? c01((todayX - x0) / (x1 - x0)) : 0
            const green = isH && done > 0
            c.save()
            if (green) {
                c.shadowColor = al(pal.ok, 0.6)
                c.shadowBlur = 24 * U
            }
            rr(c, x0, y, (x1 - x0) * k, bh, bh * 0.3)
            c.fillStyle = green ? mix(pal.surface2, pal.ok, done) : mix(pal.surface, '#ffffff', 0.18)
            c.fill()
            c.restore()
            if (isH && prog > 0 && !green) {
                rr(c, x0, y, (x1 - x0) * prog * k, bh, bh * 0.3)
                c.fillStyle = al(pal.ok, 0.55)
                c.fill()
            }
            const passed = !isH && todayX > x1
            text(c, t, x0 + 14 * U, y + bh / 2, { size: Math.min(26 * U, bh * 0.45), weight: 700, color: passed ? al(pal.ink, 0.45) : pal.ink, maxW: (x1 - x0) - 28 * U, a: c01(k * 2) })
            if (isH && !green && prog > 0) text(c, `${Math.round(prog * 100)}%`, x1 - 12 * U, y + bh / 2, { size: 22 * U, weight: 800, color: pal.ink, align: 'right' })
            if (green) okBadge(x, x1 - bh * 0.5, y + bh / 2, bh * 0.32, done, '#FFFFFF')
        })
        // 底部列标题
        cols.forEach((s, j) => text(c, s, gx + cw * (j + 0.5), by + h - 30 * U, { size: 20 * U, weight: 800, color: Math.floor((todayX - gx) / cw) === j ? pal.ink : al(pal.ink, 0.45), align: 'center' }))
        // 今天线
        if (tk > 0) {
            line(c, todayX, gy - 8 * U, todayX, gy + rh * tasks.length + 6 * U, pal.accent, 3 * U)
            // 透明底卡：刚出发时胶囊不伸出卡的左边（窄区域里卡贴着区域边）；走远以后照旧居中在线上
            const thw = (measure(c, x.s('today', '今天'), { size: 18 * U, weight: 800 }) + 50 * U) / 2
            chip(x, x.s('today', '今天'), x.alpha ? Math.max(todayX, bx + thw) : todayX, gy - 10 * U, { size: 18 * U, align: 'center', bg: pal.accent, fg: '#FFFFFF', dot: '#FFFFFF' })
        }
    }
}

// ── 点阵世界地图 ─────────────────────────────────────────────────────

/** 地区（中英文都认）→ 区块 */
const REG: Record<string, { c: [number, number]; test: (lo: number, la: number) => boolean }> = {
    na: { c: [-100, 46], test: (lo, la) => lo < -30 && la > 12 },
    sa: { c: [-60, -14], test: (lo, la) => lo < -30 && la <= 12 },
    me: { c: [45, 26], test: (lo, la) => lo >= 34 && lo < 62 && la > 12 && la < 40 },
    eu: { c: [16, 52], test: (lo, la) => lo >= -30 && lo < 60 && la >= 36 },
    af: { c: [20, 4], test: (lo, la) => lo >= -30 && lo < 55 && la < 36 },
    oc: { c: [134, -25], test: (lo, la) => lo >= 110 && la <= -11 },
    as: { c: [96, 42], test: (lo, la) => lo >= 60 || (lo >= 45 && la >= 36) }
}
const REG_ALIAS: Array<[RegExp, string]> = [
    [/south|latin|brazil|南美|拉美|巴西|阿根廷|智利/i, 'sa'],
    [/middle|gulf|arab|中东|海湾|阿拉伯|迪拜|沙特/i, 'me'],
    [/north|usa|\bus\b|canada|america|北美|美国|加拿大|美洲|墨西哥/i, 'na'],
    [/europe|\beu\b|\buk\b|欧洲|欧盟|英国|德国|法国|意大利|西班牙/i, 'eu'],
    [/africa|非洲|埃及|南非|尼日利亚/i, 'af'],
    [/oceania|australia|pacific|大洋洲|澳洲|澳大利亚|新西兰/i, 'oc'],
    [/asia|india|china|japan|亚洲|中国|日本|韩国|印度|东南亚|新加坡|泰国|越南/i, 'as']
]
const REG_ZH: Record<string, string> = { na: '北美', sa: '南美', me: '中东', eu: '欧洲', af: '非洲', oc: '大洋洲', as: '亚洲' }
const regKey = (name: string): string | null => {
    for (const [re, k] of REG_ALIAS) if (re.test(name)) return k
    return null
}
const dotMap: MvArt = {
    id: 'dot-map',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'data', gain: -20 },
        { at: 1.0, sfx: 'pop', gain: -18 },
        { at: 2.4, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const seen = new Set<string>()
        let rs = x
            .list('regions')
            .map((s) => {
                const i = Math.max(s.lastIndexOf(':'), s.lastIndexOf('：'))
                return i < 0 ? null : { name: s.slice(0, i).trim(), val: Number(s.slice(i + 1).trim().replace(/,/g, '')) }
            })
            .filter((r): r is { name: string; val: number } => Boolean(r && r.name && Number.isFinite(r.val) && regKey(r.name)))
            .map((r) => ({ ...r, k: regKey(r.name) as string }))
            .filter((r) => (seen.has(r.k) ? false : (seen.add(r.k), true)))
            .slice(0, 6)
        if (!rs.length) rs = [{ name: '北美', val: 4200, k: 'na' }, { name: '欧洲', val: 3100, k: 'eu' }, { name: '亚洲', val: 2600, k: 'as' }]
        const hero = Math.max(0, Math.min(rs.length - 1, Math.round(x.n('hero', 1)) - 1))
        const nRows = LAND.length
        const nCols = LAND[0].length
        const mw = Math.min(R.w, R.h * 2.3)
        const pitch = mw / nCols
        const mh = pitch * nRows
        const mx = R.x + (R.w - mw) / 2
        const my = R.y + (R.h - mh) / 2
        const ek = enter(x, 0.02, { x: mx - 20 * U, y: my - 20 * U, w: mw + 40 * U, h: mh + 40 * U }, { dur: 0.8, dy: 30 })
        if (ek <= 0) return
        pane(x, mx - 20 * U, my - 20 * U, mw + 40 * U, mh + 40 * U, 24 * U)
        const keys = new Set(rs.map((r) => r.k))
        const lonOf = (ci: number): number => -180 + (ci + 0.5) * LAND_STEP
        const latOf = (ri: number): number => LAND_LAT0 - (ri + 0.5) * LAND_STEP
        for (let ri = 0; ri < nRows; ri++)
            for (let ci = 0; ci < nCols; ci++) {
                if (!LAND[ri][ci]) continue
                const lo = lonOf(ci)
                const la = latOf(ri)
                let rk = ''
                for (const k of keys) if (REG[k].test(lo, la)) rk = k
                const ri2 = rs.findIndex((r) => r.k === rk)
                const lit = ri2 >= 0 ? x.k(0.9 + ri2 * 0.3 + (ci / nCols) * 0.3, 0.3) : 0
                const px = mx + (ci + 0.5) * pitch
                const py = my + (ri + 0.5) * pitch
                const a = x.k(0.2 + (ci / nCols) * 0.5, 0.3)
                c.beginPath()
                c.arc(px, py, pitch * 0.34, 0, Math.PI * 2)
                c.fillStyle = lit > 0 ? mix('rgba(255,255,255,0.25)', ri2 === hero ? pal.accent : mix(pal.accent, '#888888', 0.55), lit) : `rgba(255,255,255,${0.22 * a})`
                c.fill()
            }
        // 每个地区的数值标签
        rs.forEach((r, i) => {
            const at = 1.0 + i * 0.3
            const k = x.k(at, 0.5, backOut(1.8))
            if (k <= 0) return
            const [lo, la] = REG[r.k].c
            const px = mx + ((lo + 180) / 360) * mw
            const py = my + ((LAND_LAT0 - la) / (nRows * LAND_STEP)) * mh
            const isH = i === hero
            const v = x.s('prefix') + Math.round(r.val * x.k(at, 1.2)).toLocaleString('en-US') + x.s('suffix')
            const name = /[\u4e00-\u9fff]/.test(r.name) ? r.name : REG_ZH[r.k]
            c.save()
            about(c, px, py, lerp(0.5, 1, k))
            c.globalAlpha *= c01(k * 2)
            const vs = (isH ? 40 : 30) * U
            valueTag(x, name, v, px - 20 * U, py - vs * 1.2, { hot: isH, size: vs })
            c.restore()
            if (isH) {
                const pk = ((x.T - at - 0.3) % 1.1) / 1.1
                if (x.T > at + 0.3) {
                    c.beginPath()
                    c.arc(px, py, pitch * lerp(1, 5, E.expo(pk)), 0, Math.PI * 2)
                    c.strokeStyle = al(pal.accent, 0.8 * (1 - pk))
                    c.lineWidth = 3 * U
                    c.stroke()
                }
            }
        })
    }
}

/** x,y（0–100，y 向上）列表，; 分隔 */
const xyList = (raw: string): Pt[] =>
    String(raw ?? '')
        .split(/\s*;\s*/)
        .map((s) => s.split(/\s*,\s*/).map(Number))
        .filter((p) => p.length >= 2 && p.every((v) => Number.isFinite(v)))
        .map((p) => [p[0], p[1]] as Pt)
/** 带箭头的坐标轴面板（象限图用），返回绘图区 */
function axesPanel(x: Mx, b: Box, xl: string, yl: string, k: number): Box {
    const { c, U, pal } = x
    pane(x, b.x, b.y, b.w, b.h, 26 * U)
    const pad = 46 * U
    const g: Box = { x: b.x + pad, y: b.y + pad, w: b.w - pad * 2, h: b.h - pad * 2 }
    const kk = E.p2io(k)
    line(c, g.x, g.y + g.h, g.x + g.w * kk, g.y + g.h, 'rgba(255,255,255,0.6)', 3 * U)
    line(c, g.x, g.y + g.h, g.x, g.y + g.h - g.h * kk, 'rgba(255,255,255,0.6)', 3 * U)
    line(c, g.x + g.w / 2, g.y, g.x + g.w / 2, g.y + g.h, `rgba(255,255,255,${0.12 * kk})`, 2 * U, [8 * U, 8 * U])
    line(c, g.x, g.y + g.h / 2, g.x + g.w, g.y + g.h / 2, `rgba(255,255,255,${0.12 * kk})`, 2 * U, [8 * U, 8 * U])
    text(c, `${xl} →`, g.x + g.w, g.y + g.h + 24 * U, { size: 26 * U, weight: 800, color: al(pal.ink, 0.75), align: 'right', a: kk })
    text(c, `${yl} ↑`, g.x - 10 * U, g.y - 22 * U, { size: 26 * U, weight: 800, color: al(pal.ink, 0.75), a: kk })
    return g
}

// ── 四象限矩阵 ───────────────────────────────────────────────────────

const matrix2x2: MvArt = {
    id: 'matrix-2x2',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.7, sfx: 'pop', gain: -20 },
        { at: 1.0, sfx: 'pop', gain: -20 },
        { at: 1.3, sfx: 'pop', gain: -20 },
        { at: 2.2, sfx: 'snap', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const S = Math.min(R.w, R.h, 820 * U)
        const b: Box = { x: R.x + (R.w - S) / 2, y: R.y + (R.h - S) / 2, w: S, h: S * 0.9 }
        const ek = enter(x, 0.02, b, { dur: 0.8, dy: 40 })
        if (ek <= 0) return
        const g = axesPanel(x, b, x.s('xAxis', '投入'), x.s('yAxis', '效果'), x.k(0.2, 0.7))
        const qs = x.list('quadrants')
        const items = labelsOf(x, 'items').slice(0, 6)
        const pos = xyList(x.s('positions'))
        const gls = x.list('glyphs')
        const hero = Math.round(x.n('hero', items.length)) - 1
        const hp = pos[hero]
        const hq = hp ? (hp[1] >= 50 ? 0 : 2) + (hp[0] >= 50 ? 1 : 0) : -1
        const lit = x.k(2.2, 0.5, E.p2)
        // 象限名称 + 点亮的象限
        const qb = (q: number): Box => ({ x: g.x + (q % 2) * (g.w / 2), y: g.y + Math.floor(q / 2) * (g.h / 2), w: g.w / 2, h: g.h / 2 })
        if (hq >= 0 && lit > 0) {
            const bb = qb(hq)
            rr(c, bb.x + 6 * U, bb.y + 6 * U, bb.w - 12 * U, bb.h - 12 * U, 14 * U)
            c.fillStyle = al(pal.accent, 0.22 * lit)
            c.fill()
            c.strokeStyle = al(pal.accent, 0.7 * lit)
            c.lineWidth = 2 * U
            c.stroke()
        }
        qs.slice(0, 4).forEach((q, i) => {
            const bb = qb(i)
            const right = i % 2 === 1
            text(c, q, right ? bb.x + bb.w - 16 * U : bb.x + 16 * U, bb.y + 26 * U, { size: 24 * U, weight: 800, color: i === hq && lit > 0 ? mix(al(pal.ink, 0.55), '#FFFFFF', lit) : al(pal.ink, 0.5), align: right ? 'right' : 'left', a: x.k(0.4, 0.4) })
        })
        const used = new Set<string>()
        items.forEach((it, i) => {
            const p = pos[i] ?? [20 + i * 15, 30 + i * 10]
            const isH = i === hero
            const at = isH ? 1.8 : 0.6 + i * 0.25
            const k = x.k(at, 0.6, backOut(1.8))
            if (k <= 0) return
            const px = g.x + (p[0] / 100) * g.w
            const py = g.y + g.h - (p[1] / 100) * g.h
            c.save()
            // 透明底卡：飞进来的起点按胶囊（约略的宽高）到区域边的空隙收小，入场不出区域；停稳在 (px, py)，画面不变
            const hw = (measure(c, it, { size: 36 * U, weight: 800 }) + 110 * U) / 2
            const [ox, oy] = roomShift(x, { x: px - hw, y: py - 36 * U, w: hw * 2, h: 72 * U }, (i % 2 ? 1 : -1) * 200, -120, 0.5)
            const fx = lerp(px + ox * U, px, k)
            const fy = lerp(py + oy * U, py, k)
            about(c, fx, fy, lerp(0.5, 1, k))
            c.globalAlpha *= c01(k * 2)
            chip(x, it, fx, fy, { size: 36 * U, align: 'center', icon: pickGlyph(it, gls[i], i, used), bg: isH ? pal.accent : mix(pal.surface, '#ffffff', 0.2), fg: isH ? '#FFFFFF' : pal.ink, border: 'rgba(255,255,255,0.18)' })
            c.restore()
        })
    }
}

// ── 散点象限突围 ─────────────────────────────────────────────────────

const scatterQuadrant: MvArt = {
    id: 'scatter-quadrant',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'data', gain: -20 },
        { at: 1.8, sfx: 'pop', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const S = Math.min(R.w, R.h, 820 * U)
        const b: Box = { x: R.x + (R.w - S) / 2, y: R.y + (R.h - S * 0.92) / 2, w: S, h: S * 0.92 }
        const ek = enter(x, 0.02, b, { dur: 0.8, dy: 40 })
        if (ek <= 0) return
        const g = axesPanel(x, b, x.s('xAxis', '速度'), x.s('yAxis', '质量'), x.k(0.2, 0.7))
        const n = Math.max(4, Math.min(24, Math.round(x.n('count', 13))))
        const rnd = x.rand(41)
        for (let i = 0; i < n; i++) {
            // 其他点都在左上 / 右下 / 左下（取舍）
            const q = i % 3
            const px = q === 1 ? 55 + rnd() * 40 : 5 + rnd() * 40
            const py = q === 0 ? 55 + rnd() * 40 : 5 + rnd() * 40
            const at = 0.4 + i * 0.05
            const k = x.k(at, 0.5, backOut(2))
            if (k <= 0) continue
            const cx = g.x + (px / 100) * g.w
            const cy = g.y + g.h - (py / 100) * g.h
            const r = (20 + rnd() * 16) * U
            const dim = x.k(1.8, 0.5)
            c.save()
            c.globalAlpha *= c01(k * 2) * (1 - 0.4 * dim)
            const gr = c.createRadialGradient(cx - r * 0.3, cy - r * 0.35, 0, cx, cy, r)
            gr.addColorStop(0, '#9A98A2')
            gr.addColorStop(1, '#2A2830')
            c.beginPath()
            c.arc(cx, cy, r * k, 0, Math.PI * 2)
            c.fillStyle = gr
            c.fill()
            c.restore()
        }
        const quad = x.s('quad')
        const hk = x.k(1.6, 0.5, E.p2)
        if (hk > 0) {
            rr(c, g.x + g.w / 2 + 8 * U, g.y + 8 * U, g.w / 2 - 16 * U, g.h / 2 - 16 * U, 14 * U)
            c.fillStyle = al(pal.accent, 0.2 * hk)
            c.fill()
            c.strokeStyle = al(pal.accent, 0.75 * hk)
            c.lineWidth = 2 * U
            c.stroke()
            if (quad) text(c, quad, g.x + g.w - 22 * U, g.y + 34 * U, { size: 24 * U, weight: 800, color: pal.ink, align: 'right', a: hk })
        }
        const sp = xyList(x.s('spot', '80,78'))[0] ?? [80, 78]
        const sk = x.k(1.8, 0.6, backOut(2.4))
        if (sk > 0) {
            const cx = g.x + (sp[0] / 100) * g.w
            const cy = g.y + g.h - (sp[1] / 100) * g.h
            const r = 40 * U
            glowAt(c, cx, cy, r * 3, pal.accent, sk)
            c.save()
            about(c, cx, cy, lerp(0.3, 1, sk))
            markTile(x, cx - r, cy - r, r * 2, { r })
            c.restore()
            text(c, withBrand(x.s('label', '{brand}'), x.brand), cx, cy + r + 26 * U, { size: 26 * U, weight: 800, color: pal.ink, align: 'center', a: c01(sk * 2) })
            const rk = c01((x.T - 2.0) / 0.7)
            if (rk > 0 && rk < 1) {
                c.beginPath()
                c.arc(cx, cy, r * lerp(1, 2.4, E.expo(rk)), 0, Math.PI * 2)
                c.strokeStyle = al(pal.accent, 0.9 * (1 - rk))
                c.lineWidth = 3 * U
                c.stroke()
            }
        }
    }
}

// ── 实时走势列表 ─────────────────────────────────────────────────────

const sparklineList: MvArt = {
    id: 'sparkline-list',
    uses: ['look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'data', gain: -20 },
        { at: 2.1, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labels = labelsOf(x, 'labels').slice(0, 5)
        const vals = x.list('values').map(Number)
        const chs = x.list('changes').map((s) => Number(s.replace(/[^\d.\-]/g, '')))
        const n = labels.length
        if (!n) return
        let hero = Math.round(x.n('hero', 0)) - 1
        if (hero < 0) hero = chs.reduce((bi, v, i) => (Math.abs(v) > Math.abs(chs[bi] ?? 0) ? i : bi), 0)
        const w = Math.min(R.w, 760 * U)
        const rh = Math.min(120 * U, (R.h - 110 * U) / n)
        const h = rh * n + 100 * U
        const bx = R.x + (R.w - w) / 2
        const by = R.y + (R.h - h) / 2
        const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.8, dy: 40 })
        if (ek <= 0) return
        pane(x, bx, by, w, h, 26 * U)
        text(c, x.s('title'), bx + 28 * U, by + 44 * U, { size: 32 * U, weight: 800, color: pal.ink, maxW: w * 0.6 })
        chip(x, '直播中', bx + w - 28 * U, by + 44 * U, { size: 20 * U, align: 'right', dot: pal.bad, bg: al(pal.bad, 0.15), fg: pal.bad })
        const lift = x.k(2.0, 0.6, backOut(1.6))
        labels.forEach((l, i) => {
            const isH = i === hero
            const y = by + 86 * U + rh * i
            const k = x.k(0.3 + i * 0.1, 0.5)
            if (k <= 0) return
            c.save()
            c.globalAlpha *= k
            if (isH && lift > 0) {
                c.translate(0, -8 * U * lift)
                pane(x, bx + 10 * U, y, w - 20 * U, rh - 8 * U, 18 * U, { tone: 'ok', a: lift, shadow: lift })
            } else line(c, bx + 24 * U, y + rh - 4 * U, bx + w - 24 * U, y + rh - 4 * U, 'rgba(255,255,255,0.06)', 1.5 * U)
            const on = isH && lift > 0.5
            text(c, l, bx + 30 * U, y + rh * 0.32, { size: 22 * U, weight: 700, color: on ? 'rgba(255,255,255,0.85)' : al(pal.ink, 0.55) })
            const live = (vals[i] ?? 0) * (0.92 + 0.08 * x.k(0.3, 2.4, E.lin))
            text(c, x.s('prefix') + wan(live), bx + 30 * U, y + rh * 0.66, { size: 38 * U, weight: 900, kind: 'disp', color: on ? '#FFFFFF' : pal.ink })
            // 走势线（随时间往右滚）
            const sx0 = bx + w * 0.42
            const sw = w * 0.3
            const rnd = x.rand(13 + i * 71)
            const up = (chs[i] ?? 0) >= 0
            const pts: Pt[] = []
            for (let q = 0; q <= 16; q++) {
                const f = q / 16
                const v = (up ? f : 1 - f) * (isH ? 1.6 : 0.6) + Math.sin(q * 1.3 + i + x.t * 2) * 0.12 + (rnd() - 0.5) * 0.2
                pts.push([sx0 + sw * f, y + rh * 0.75 - v * rh * 0.32])
            }
            const lk = x.k(0.5 + i * 0.1, 1.2, E.p2io)
            const pp = upTo(smooth(pts, 4), lk)
            stroke(c, pp.pts, on ? '#FFFFFF' : al(pal.ink, 0.7), 3 * U)
            c.beginPath()
            c.arc(pp.end[0], pp.end[1], 5 * U, 0, Math.PI * 2)
            c.fillStyle = on ? '#FFFFFF' : pal.ink
            c.fill()
            const cv = chs[i] ?? 0
            delta(x, `${cv >= 0 ? '+' : ''}${cv}%`, bx + w - 30 * U, y + rh * 0.5, 22 * U, { align: 'right' })
            c.restore()
        })
    }
}

// ── 玻璃堆叠柱状图 ───────────────────────────────────────────────────

const stackedBars: MvArt = {
    id: 'stacked-bars',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'pop', gain: -20 },
        { at: 0.8, sfx: 'pop', gain: -20 },
        { at: 1.2, sfx: 'pop', gain: -20 },
        { at: 2.0, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labels = x.list('labels').slice(0, 5)
        const series = x.list('series').slice(0, 3)
        const cols = x
            .s('values')
            .split(/\s*\|\s*/)
            .map((s) => s.split(/\s*,\s*/).map(Number).filter((v) => Number.isFinite(v)))
        const n = Math.min(labels.length, cols.length)
        if (!n) return
        const ns = series.length || cols[0].length
        let hl = Math.round(x.n('highlight', 0)) - 1
        if (hl < 0) hl = ns - 1
        const totals = cols.slice(0, n).map((cc) => cc.reduce((a, v) => a + v, 0))
        const max = Math.max(...totals, 1)
        const left = R.x + 30 * U
        const right = R.x + R.w - 30 * U
        const base = R.y + R.h * 0.86
        const top = R.y + R.h * 0.24
        const gap = (right - left) / n
        const bw = gap * 0.56
        if (!x.alpha) baseLine(x, left - 40 * U, right + 40 * U, base, x.k(0.02, 0.7))
        // 图例
        const lk = x.k(0.1, 0.5)
        let lx = R.x + R.w / 2 - series.length * 70 * U
        series.forEach((s, j) => {
            lx += chip(x, s, lx, top - 50 * U, { size: 22 * U, dot: j === hl ? pal.accent : `rgba(255,255,255,${0.35 + j * 0.2})`, a: lk, bg: mix(pal.surface, '#ffffff', 0.08) }) + 10 * U
        })
        for (let i = 0; i < n; i++) {
            const bx = left + gap * i + (gap - bw) / 2
            let y = base
            const isLast = i === n - 1
            for (let j = 0; j < ns; j++) {
                const at = 0.3 + i * 0.3 + j * 0.12
                const k = x.k(at, 0.5, E.expo)
                const h = ((cols[i][j] ?? 0) / max) * (base - top) * k
                if (h <= 0.5) continue
                const hot = j === hl
                const col = hot ? pal.accent : mix(pal.surface, '#ffffff', 0.12 + j * 0.12)
                const g = c.createLinearGradient(bx, 0, bx + bw, 0)
                g.addColorStop(0, mix(col, '#ffffff', 0.15))
                g.addColorStop(1, mix(col, '#000000', 0.18))
                c.save()
                if (hot && isLast) {
                    c.shadowColor = al(pal.accent, 0.7)
                    c.shadowBlur = 30 * U
                }
                rr(c, bx, y - h + 2 * U, bw, h - 3 * U, 8 * U)
                c.fillStyle = g
                c.fill()
                c.restore()
                c.fillStyle = 'rgba(255,255,255,0.35)'
                c.fillRect(bx + 4 * U, y - h + 2 * U, bw - 8 * U, 2 * U)
                y -= h
            }
            const tk = x.k(0.6 + i * 0.3, 0.5)
            text(c, x.s('prefix') + totals[i] + x.s('suffix'), bx + bw / 2, y - 28 * U, { size: (isLast ? 46 : 32) * U, weight: 900, kind: 'disp', color: isLast ? pal.accent : al(pal.ink, 0.85), align: 'center', a: tk })
            text(c, labels[i], bx + bw / 2, base + 30 * U, { size: 24 * U, weight: isLast ? 800 : 600, color: isLast ? pal.ink : al(pal.ink, 0.6), align: 'center', maxW: gap, a: lk })
        }
    }
}

// ── 玻璃阶梯金字塔 ───────────────────────────────────────────────────

const tierPyramid: MvArt = {
    id: 'tier-pyramid',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.1, sfx: 'thud', gain: -18 },
        { at: 0.5, sfx: 'thud', gain: -18 },
        { at: 0.9, sfx: 'thud', gain: -18 },
        { at: 1.5, sfx: 'sparkle', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const vals = valueList(x.s('values')).slice(0, 5)
        const labs = x.list('labels')
        const n = Math.max(2, vals.length)
        const W0 = Math.min(R.w * 0.9, 760 * U)
        const th = Math.min((R.h - 160 * U) / (n + 0.6), 120 * U)
        const cx = R.x + R.w / 2
        const base = R.y + R.h - 20 * U
        for (let i = 0; i < n; i++) {
            // 从底往上落
            const at = 0.1 + i * 0.35
            const k = x.k(at, 0.55, E.p4)
            if (k <= 0) continue
            const wB = W0 * (1 - i / (n + 0.6))
            const wT = W0 * (1 - (i + 1) / (n + 0.6))
            const yb = base - th * i
            const yt = yb - th
            const drop = (1 - k) * -160 * U
            const top = i === n - 1
            c.save()
            c.translate(0, drop)
            c.globalAlpha *= c01(k * 2)
            c.beginPath()
            c.moveTo(cx - wB / 2, yb)
            c.lineTo(cx - wT / 2, yt + 4 * U)
            c.lineTo(cx + wT / 2, yt + 4 * U)
            c.lineTo(cx + wB / 2, yb)
            c.closePath()
            const g = c.createLinearGradient(cx - wB / 2, 0, cx + wB / 2, 0)
            const col = top ? pal.accent : mix(pal.surface, '#ffffff', 0.12 + i * 0.05)
            g.addColorStop(0, mix(col, '#ffffff', 0.2))
            g.addColorStop(0.5, col)
            g.addColorStop(1, mix(col, '#000000', 0.3))
            c.shadowColor = top ? al(pal.accent, 0.6) : 'rgba(0,0,0,0.4)'
            c.shadowBlur = 30 * U
            c.shadowOffsetY = top ? 0 : 12 * U
            c.fillStyle = g
            c.fill()
            c.restore()
            c.save()
            c.translate(0, drop)
            c.fillStyle = 'rgba(255,255,255,0.4)'
            c.fillRect(cx - wT / 2, yt + 4 * U, wT, 2 * U)
            const lab = labs[i]
            text(c, vals[i] ?? '', cx, yt + th * (lab ? 0.42 : 0.55), { size: Math.min(th * 0.42, wT * 0.22 + 20 * U), weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center', maxW: (wT + wB) / 2 - 20 * U, a: c01(k * 2) })
            if (lab) text(c, lab, cx, yt + th * 0.78, { size: th * 0.2, weight: 700, color: 'rgba(255,255,255,0.7)', align: 'center', a: c01(k * 2) })
            c.restore()
        }
        // 塔尖：图标 + 顶层价格放大
        const gk = x.k(0.1 + n * 0.35 + 0.1, 0.6, backOut(2.4))
        if (gk > 0) {
            const gy = base - th * n - 50 * U
            glowAt(c, cx, gy, 90 * U, pal.accent, gk * 0.8)
            c.save()
            about(c, cx, gy, lerp(0.3, 1, gk))
            const gn = x.s('glyph', 'crown').trim() || 'crown'
            glyph(c, { spark: 'sparkles', coin: 'coin' }[gn] ?? gn, cx, gy, 70 * U, mix(pal.accent, '#ffffff', 0.5), { lw: 2.4 })
            c.restore()
        }
    }
}

// @@NEXT
export const DATA_ART: MvArt[] = [kpiTiles, barRace, unitDots, gaugeNeedle, dayCounter, distributionCurve, lineCross, slopeChart, podiumRank, progressBar, radarChart, treemap, vennOverlap, waterfallChart, bracketSum, bubblePack, cohortGrid, compareTable, contributionHeatmap, ganttBars, dotMap, matrix2x2, scatterQuadrant, sparklineList, stackedBars, tierPyramid]
