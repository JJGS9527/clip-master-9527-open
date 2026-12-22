/** 三维动效 风格9「动效卡片」· 商业电商 类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, avatar, backOut, c01, chip, circ, cursor, cursorPath, glowAt, glyph, lerp, line, markTile, measure, onColor, pane, pickGlyph, rr, screen, stage, text, valueList, type MvArt, type Mx } from './fxEb7MvKit'
import { hasIcon } from './motionLib/kit'
import { motionPicture, type MotionPicture } from './motionImages'

type C = CanvasRenderingContext2D
const plist = (x: Mx, key: string): string[] => x.s(key).split(/\s*\|\s*/).filter(Boolean)
/** 卡里的浅底 / 细线 / 轨道：深色卡面用白、浅色卡面用黑（透明度 a） */
const faint = (x: Mx, a: number): string => (x.pal.dark ? `rgba(255,255,255,${a})` : `rgba(20,18,28,${a})`)
/** 按卡面挑颜色（深色卡面上提亮的字色，浅色卡面换深一档） */
const byLook = (x: Mx, dark: string, light: string): string => (x.pal.dark ? dark : light)
/** 只在整屏插入时才拼「卡面」：卡面本来就是白卡 / 纸面的，卡面参数只换整屏的底 */
const LOOK_FULL: ['look', Array<{ key: string; is: string[] }>] = ['look', [{ key: 'bg', is: ['look'] }]]
/** 直接叠在口播画面上的字：透明叠加时垫一层软投影（深色卡面黑影、浅色卡面白光），亮画面暗画面都看得清 */
function lift(x: Mx, draw: () => void): void {
    if (!x.alpha) return draw()
    const { c, U } = x
    c.save()
    c.shadowColor = x.pal.dark ? 'rgba(0,0,0,0.78)' : 'rgba(255,255,255,0.92)'
    c.shadowBlur = 9 * U
    c.shadowOffsetY = 1.5 * U
    draw()
    c.restore()
}
/**
 * 图标参数：认得的简写（map）或图标名就用；填的不是图标名，先按 guess 猜、再按常用词猜，猜不中画问号（提示认不出来）；没填用 fallback。
 */
function iconOf(explicit: string | undefined, map: Record<string, string>, fallback: string, guess?: (s: string) => string): string {
    const e = String(explicit ?? '').trim()
    if (!e) return fallback
    const k = e.toLowerCase()
    if (map[k]) return map[k]
    if (hasIcon(k)) return k
    const g = guess?.(e) ?? ''
    if (g) return g
    const p = pickGlyph(e, '', 0)
    return p === pickGlyph(e, '', 1) ? p : 'question-mark'
}
/** 「名称: 价格; 名称: 价格」→ [名称, 数字][] */
const priced = (s: string): Array<[string, number]> =>
    s.split(/\s*;\s*/).filter(Boolean).map((p) => {
        const i = p.lastIndexOf(':')
        return [i < 0 ? p : p.slice(0, i).trim(), Number((i < 0 ? '0' : p.slice(i + 1)).replace(/[^\d.]/g, '')) || 0]
    })
/** 千分位金额 */
const money = (cur: string, v: number, dec = 0): string => `${cur}${v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`
const typed = (s: string, k: number): string => {
    const a = Array.from(s)
    return a.slice(0, Math.round(a.length * c01(k))).join('')
}
function caret(x: Mx, px: number, py: number, h: number, color?: string): void {
    if (Math.floor(x.t * 3) % 2 === 0) line(x.c, px, py - h / 2, px, py + h / 2, color ?? x.pal.accent, 2.5 * x.U)
}
function spin(x: Mx, cx: number, cy: number, r: number, color: string): void {
    const c = x.c
    c.beginPath()
    c.arc(cx, cy, r, x.t * 7, x.t * 7 + 4.4)
    c.strokeStyle = color
    c.lineWidth = Math.max(2, r * 0.28)
    c.lineCap = 'round'
    c.stroke()
}
function tick(c: C, cx: number, cy: number, r: number, color: string, k = 1): void {
    c.beginPath()
    const p = [[cx - r * 0.42, cy + r * 0.02], [cx - r * 0.1, cy + r * 0.34], [cx + r * 0.45, cy - r * 0.3]]
    c.moveTo(p[0][0], p[0][1])
    if (k < 0.4) c.lineTo(lerp(p[0][0], p[1][0], k / 0.4), lerp(p[0][1], p[1][1], k / 0.4))
    else {
        c.lineTo(p[1][0], p[1][1])
        c.lineTo(lerp(p[1][0], p[2][0], (k - 0.4) / 0.6), lerp(p[1][1], p[2][1], (k - 0.4) / 0.6))
    }
    c.strokeStyle = color
    c.lineWidth = r * 0.26
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke()
}
function okDot(x: Mx, cx: number, cy: number, r: number, k: number, color?: string): void {
    if (k <= 0) return
    const c = x.c
    c.save()
    about(c, cx, cy, backOut(2.2)(c01(k)))
    circ(c, cx, cy, r, color ?? x.pal.ok)
    tick(c, cx, cy, r, '#FFFFFF')
    c.restore()
}
const pressAt = (x: Mx, at: number): number => Math.max(0, Math.sin(c01((x.T - at) / 0.22) * Math.PI))
/** 店铺头：品牌小方块 + 名字，右边购物车（可带角标） */
function storeHead(x: Mx, w: number, name: string, badge = '', bk = 0): void {
    const { c, U, pal } = x
    markTile(x, 20 * U, 18 * U, 26 * U, { r: 7 * U })
    text(c, name, 56 * U, 31 * U, { size: 16 * U, weight: 900, color: pal.ink })
    circ(c, w - 34 * U, 31 * U, 16 * U, faint(x, 0.08))
    glyph(c, 'shopping-cart', w - 34 * U, 31 * U, 16 * U, al(pal.ink, 0.8))
    if (badge && bk > 0) {
        c.save()
        about(c, w - 22 * U, 19 * U, backOut(2.6)(c01(bk)))
        circ(c, w - 22 * U, 19 * U, 9 * U, pal.accent)
        text(c, badge, w - 22 * U, 19 * U, { size: 11 * U, weight: 900, color: '#FFFFFF', align: 'center' })
        c.restore()
    }
}

// ── 自带的产品插画（没给抠图时用） ───────────────────────────────────

/** 头戴耳机（白色，三分之二侧面） */
function headphones(c: C, cx: number, cy: number, s: number, dim = 0): void {
    c.save()
    const body = dim ? `rgba(${200 - dim * 90},${200 - dim * 90},${205 - dim * 90},1)` : '#E9E9EC'
    const g = (x0: number, y0: number, r: number): CanvasGradient => {
        const gg = c.createRadialGradient(x0 - r * 0.3, y0 - r * 0.4, r * 0.1, x0, y0, r)
        gg.addColorStop(0, '#FFFFFF')
        gg.addColorStop(1, body)
        return gg
    }
    // 头梁
    c.beginPath()
    c.arc(cx, cy + s * 0.08, s * 0.34, Math.PI * 1.02, Math.PI * 1.98)
    c.strokeStyle = body
    c.lineWidth = s * 0.11
    c.lineCap = 'round'
    c.stroke()
        // 两个耳罩
        ;[[-1, 0.92], [1, 1]].forEach(([d, sc]) => {
            const ex = cx + d * s * 0.27
            const ey = cy + s * 0.2
            c.save()
            c.translate(ex, ey)
            c.scale(sc * 0.82, sc)
            c.beginPath()
            c.ellipse(0, 0, s * 0.2, s * 0.26, 0, 0, Math.PI * 2)
            c.fillStyle = g(0, 0, s * 0.22)
            c.shadowColor = 'rgba(0,0,0,0.35)'
            c.shadowBlur = s * 0.08
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            c.beginPath()
            c.ellipse(d * -s * 0.04, 0, s * 0.12, s * 0.18, 0, 0, Math.PI * 2)
            c.fillStyle = 'rgba(0,0,0,0.12)'
            c.fill()
            c.restore()
        })
    c.restore()
}
/** 金属配色：0 铜 · 1 银 · 2 金 */
const METAL = [
    ['#F2B48A', '#C97A4A', '#8E4F2A', '#6B3418'],
    ['#FFFFFF', '#C9CDD4', '#8E949E', '#5E636B'],
    ['#FFE08A', '#E8B23E', '#B9821F', '#9A6A1E']
]
/** 一枚硬币（正面朝前，带厚度）；metal 0 铜 · 1 银 · 2 金 */
function coin(c: C, cx: number, cy: number, r: number, label = '', tilt = 1, metal = 2): void {
    const m = METAL[metal] ?? METAL[2]
    c.save()
    c.translate(cx, cy)
    c.scale(1, tilt)
    c.beginPath()
    c.ellipse(0, r * 0.12, r, r, 0, 0, Math.PI * 2)
    c.fillStyle = m[3]
    c.fill()
    const g = c.createLinearGradient(-r, -r, r, r)
    g.addColorStop(0, m[0])
    g.addColorStop(0.5, m[1])
    g.addColorStop(1, m[2])
    c.beginPath()
    c.ellipse(0, 0, r, r, 0, 0, Math.PI * 2)
    c.fillStyle = g
    c.fill()
    c.beginPath()
    c.ellipse(0, 0, r * 0.8, r * 0.8, 0, 0, Math.PI * 2)
    c.strokeStyle = 'rgba(120,80,20,0.45)'
    c.lineWidth = r * 0.06
    c.stroke()
    c.restore()
    if (label) text(c, label, cx, cy, { size: r * (Array.from(label).length > 3 ? 0.42 : 0.55), weight: 900, kind: 'num', color: metal === 1 ? '#4A4F57' : metal === 0 ? '#5A2C12' : '#6B4510', align: 'center', maxW: r * 1.5 })
}

// ── 玻璃加入购物车 ───────────────────────────────────────────────────

/** 产品图：给了抠图就画抠图（contain），否则画自带的插画 */
function productPic(x: Mx, key: string, cx: number, cy: number, s: number, fallback: (c: C, cx: number, cy: number, s: number) => void): void {
    drawPic(x, x.pic(key), cx, cy, s, fallback)
}
/** 画一张抠图（等比放进 s × s，居中）；没有图画 fallback */
function drawPic(x: Mx, pic: MotionPicture | null, cx: number, cy: number, s: number, fallback: (c: C, cx: number, cy: number, s: number) => void): void {
    if (pic) {
        const pw = Math.max(1, pic.width)
        const ph = Math.max(1, pic.height)
        const k = Math.min(s / pw, s / ph)
        x.c.drawImage(pic.image, cx - (pw * k) / 2, cy - (ph * k) / 2, pw * k, ph * k)
    } else fallback(x.c, cx, cy, s)
}
const addToCart: MvArt = {
    id: 'add-to-cart',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 2.1, sfx: 'mouse-click', gain: -12 },
        { at: 2.2, sfx: 'whoosh-up', gain: -16 },
        { at: 2.85, sfx: 'pop', gain: -12 },
        { at: 2.9, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const cur = x.s('currency')
        const pressT = 2.1
        const addT = 2.85
        const W0 = 440
        const H0 = 470
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            storeHead(x, w, x.s('store') || x.brand, x.s('count'), x.k(addT, 0.4))
            // 商品图
            const iy = 58 * U
            const ih = 250 * U
            rr(c, 16 * U, iy, w - 32 * U, ih, 16 * U)
            const g = c.createRadialGradient(w / 2, iy + ih * 0.45, 0, w / 2, iy + ih / 2, ih * 0.8)
            g.addColorStop(0, '#3A3942')
            g.addColorStop(1, '#141318')
            c.fillStyle = g
            c.fill()
            const fly = x.k(pressT + 0.1, 0.55, E.p3i)
            const dim = x.T >= pressT + 0.1 && x.T < addT + 0.3 ? 0.6 : 0
            productPic(x, 'img', w / 2, iy + ih / 2 - 6 * U, 200 * U, (cc, a, b, s) => headphones(cc, a, b, s, dim))
            if (fly > 0 && fly < 1) {
                // 缩小的商品飞进购物车
                const fx = lerp(w / 2, w - 34 * U, fly)
                const size = lerp(200, 40, fly) * U
                // 抛物线顶点夹住：商品上沿始终在卡顶下面 8U（原来半路顶出卡外）
                const fy = Math.max(lerp(iy + ih / 2, 31 * U, fly) - Math.sin(Math.PI * fly) * 60 * U, size / 2 + 8 * U)
                c.save()
                c.globalAlpha *= 1 - fly * 0.3
                productPic(x, 'img', fx, fy, size, (cc, a, b, s) => headphones(cc, a, b, s))
                c.restore()
            }
            text(c, x.s('product'), 22 * U, iy + ih + 30 * U, { size: 20 * U, weight: 900, color: pal.ink })
            text(c, x.s('variant'), 22 * U, iy + ih + 54 * U, { size: 13 * U, weight: 600, color: al(pal.ink, 0.5) })
            text(c, money(cur, Number(x.s('price')) || 0), w - 22 * U, iy + ih + 34 * U, { size: 24 * U, weight: 900, kind: 'num', color: pal.ink, align: 'right' })
            // 按钮
            const done = x.T >= addT
            const bk = x.k(0.7, 0.4)
            const by = h - 50 * U
            const pr = pressAt(x, pressT - 0.1)
            c.save()
            about(c, w / 2, by, (1 - 0.06 * pr) * (done ? lerp(0.9, 1, x.k(addT, 0.35, backOut(2.4))) : 1))
            c.globalAlpha *= bk
            rr(c, 16 * U, by - 24 * U, w - 32 * U, 48 * U, 12 * U)
            c.fillStyle = done ? pal.ok : pal.accent
            c.fill()
            const bt = done ? x.s('added') : x.s('cta')
            const tw = measure(c, bt, { size: 17 * U, weight: 900 })
            glyph(c, done ? 'check' : 'shopping-cart', w / 2 - tw / 2 - 4 * U, by, 16 * U, '#FFFFFF', { lw: 2.6 })
            text(c, bt, w / 2 + 12 * U, by, { size: 17 * U, weight: 900, color: '#FFFFFF', align: 'center' })
            c.restore()
            // 光标在卡里走：从价格下方进来按下按钮，再往右上退开（不出卡）
            const cp = cursorPath([[0.8, w * 0.82, h - 112 * U], [pressT - 0.1, w * 0.55, by - 4 * U, true], [3.4, w * 0.8, h - 104 * U]], x.T)
            cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.8, 0.3) * (1 - x.k(3.0, 0.3)), size: 48 })
        }
        c.restore()
    }
}

// ── 推广佣金面板 ─────────────────────────────────────────────────────

const affiliateStats: MvArt = {
    id: 'affiliate-stats',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.4, sfx: 'number-roll', gain: -16 },
        { at: 3.2, sfx: 'cash', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const cur = x.s('currency')
        const link = x.s('link') || `${/^[\x00-\x7f]+$/.test(x.brand) ? x.brand.toLowerCase().replace(/\s+/g, '') : 'example'}.com/ref`
        const ck = x.k(0.4, 2.4, E.p3)
        const payAt = 3.2
        const W0 = 520
        const H0 = 330
        const earn = x.n('earnings', 2480)
        c.save()
        if (stage(x, W0, H0 + 40, 0.02, { ay: 0.3 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            markTile(x, 20 * U, 18 * U, 36 * U, { r: 10 * U })
            text(c, x.s('title'), 68 * U, 30 * U, { size: 18 * U, weight: 900, color: pal.ink })
            glyph(c, 'link', 74 * U, 50 * U, 11 * U, al(pal.ink, 0.5))
            text(c, link, 84 * U, 50 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.55) })
            // 两个小数字
            const box = (bx: number, ic: string, lab: string, v: number): void => {
                rr(c, bx, 74 * U, (w - 52 * U) / 2, 76 * U, 12 * U)
                c.fillStyle = faint(x, 0.05)
                c.fill()
                glyph(c, ic, bx + 20 * U, 94 * U, 12 * U, al(pal.ink, 0.5))
                text(c, lab, bx + 34 * U, 94 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.5) })
                text(c, Math.round(v).toLocaleString('en-US'), bx + 16 * U, 126 * U, { size: 24 * U, weight: 900, kind: 'num', color: pal.ink })
            }
            box(18 * U, 'pointer', x.s('clicksLabel'), x.n('clicks', 4812) * ck)
            box(34 * U + (w - 52 * U) / 2, 'user', x.s('signupsLabel'), x.n('signups', 312) * x.k(0.6, 2.2, E.p3))
            // 收益卡：大数字 + 往上走的曲线
            const ey = 164 * U
            const eh = h - ey - 16 * U
            rr(c, 18 * U, ey, w - 36 * U, eh, 14 * U)
            const g = c.createLinearGradient(0, ey, 0, ey + eh)
            g.addColorStop(0, al(pal.accent, 0.28))
            g.addColorStop(1, faint(x, 0.03))
            c.fillStyle = g
            c.fill()
            text(c, x.s('earnLabel'), 36 * U, ey + 22 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.6) })
            text(c, x.s('period'), w - 36 * U, ey + 22 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.6), align: 'right' })
            const ek = x.k(0.6, 2.4, E.p3)
            text(c, money(cur, earn * ek), 34 * U, ey + 64 * U, { size: 40 * U, weight: 900, kind: 'num', color: pal.ink })
            const r = x.rand(9)
            const pts: Array<[number, number]> = []
            for (let i = 0; i <= 20; i++) {
                const f = i / 20
                pts.push([36 * U + f * (w - 72 * U), ey + eh - 12 * U - (Math.pow(f, 1.8) * 0.8 + r() * 0.12) * 60 * U])
            }
            const shown = Math.max(1, Math.round(20 * ek))
            c.beginPath()
            pts.slice(0, shown + 1).forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
            c.strokeStyle = pal.accent
            c.lineWidth = 3 * U
            c.lineJoin = 'round'
            c.stroke()
            const tip = pts[Math.min(20, shown)]
            circ(c, tip[0], tip[1], 5 * U, byLook(x, '#FFFFFF', pal.accent))
            // 已打款标签
            const pk = x.k(payAt, 0.4, backOut(2.4))
            if (pk > 0) {
                c.save()
                about(c, w / 2, h + 4 * U, pk)
                chip(x, `${x.s('payout')} ${money(cur, earn)}`, w / 2, h + 4 * U, { size: 15 * U, align: 'center', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 债券按期派息 ─────────────────────────────────────────────────────

const bondCoupon: MvArt = {
    id: 'bond-coupon-drip',
    uses: ['accent', 'look'],
    still: 4.6,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -16 },
        { at: 1.2, sfx: 'cash', gain: -16 },
        { at: 1.95, sfx: 'cash', gain: -16 },
        { at: 2.7, sfx: 'cash', gain: -16 },
        { at: 3.45, sfx: 'cash', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const periods = x.list('periods').slice(0, 5)
        const n = Math.max(1, periods.length)
        const cp = x.s('coupon')
        const unit = Number(cp.replace(/[^\d.]/g, '')) || 0
        const cur = cp.replace(/[\d.,\s]/g, '') || '¥'
        const dropAt = (i: number): number => 1.2 + i * 0.75
        const W0 = 720
        const H0 = 330
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            // 证书
            const cw = 480 * U
            const ch = 300 * U
            const ink = '#7A4B2A'
            rr(c, 0, 10 * U, cw, ch, 8 * U)
            c.fillStyle = '#F3E9D6'
            c.shadowColor = 'rgba(0,0,0,0.35)'
            c.shadowBlur = 20 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            for (const [m, lw] of [[12, 2.5], [20, 1]] as Array<[number, number]>) {
                rr(c, m * U, (10 + m) * U, cw - 2 * m * U, ch - 2 * m * U, 4 * U)
                c.strokeStyle = al(ink, 0.7)
                c.lineWidth = lw * U
                c.stroke()
            }
            text(c, x.s('title'), cw / 2, 58 * U, { size: 30 * U, weight: 900, kind: 'serif', color: ink, align: 'center', ls: 0.3 })
            // 中间的徽章（齿边圆）
            const sx = cw / 2
            const sy = 140 * U
            c.beginPath()
            for (let i = 0; i <= 48; i++) {
                const a = (i / 48) * Math.PI * 2
                const rr2 = (i % 2 ? 46 : 52) * U
                const px = sx + Math.cos(a) * rr2
                const py = sy + Math.sin(a) * rr2
                if (i) c.lineTo(px, py)
                else c.moveTo(px, py)
            }
            c.fillStyle = al(pal.accent, 0.25)
            c.fill()
            c.strokeStyle = al(ink, 0.6)
            c.lineWidth = 1.5 * U
            c.stroke()
            circ(c, sx, sy, 36 * U, '#F3E9D6')
            text(c, x.s('rate'), sx, sy, { size: 26 * U, weight: 900, kind: 'num', color: pal.accent, align: 'center' })
            // 下面一排息票：每派一期就撕掉一张
            const stubW = (cw - 60 * U) / n
            periods.forEach((p, i) => {
                const bx = 30 * U + i * stubW
                const by = 214 * U
                const gone = x.k(dropAt(i) - 0.15, 0.3)
                c.save()
                c.globalAlpha *= 1 - 0.6 * gone
                c.setLineDash([4 * U, 3 * U])
                rr(c, bx + 4 * U, by, stubW - 8 * U, 70 * U, 4 * U)
                c.strokeStyle = al(ink, 0.6)
                c.lineWidth = 1.2 * U
                c.stroke()
                c.setLineDash([])
                text(c, p, bx + stubW / 2, by + 22 * U, { size: 13 * U, weight: 800, color: ink, align: 'center', maxW: stubW - 14 * U })
                text(c, cp, bx + stubW / 2, by + 48 * U, { size: 15 * U, weight: 900, kind: 'num', color: ink, align: 'center' })
                c.restore()
            })
            // 右边：金币一枚枚落下叠起来
            const stx = cw + 110 * U
            const sty = 250 * U
            let paid = 0
            periods.forEach((_, i) => {
                const k = x.k(dropAt(i), 0.4, E.p3i)
                if (k <= 0) return
                if (k >= 1) paid++
                const fx = lerp(30 * U + (i + 0.5) * stubW, stx, k)
                const fy = lerp(240 * U, sty - i * 14 * U, k) - Math.sin(Math.PI * k) * 80 * U
                coin(c, fx, fy, 34 * U, '', 0.45)
            })
            const total = paid * unit
            if (paid > 0) {
                const bump = 1 + 0.12 * Math.sin(Math.PI * x.k(dropAt(paid - 1) + 0.4, 0.3))
                c.save()
                about(c, stx, 90 * U, bump)
                lift(x, () => {
                    text(c, money(cur, total), stx, 80 * U, { size: 30 * U, weight: 900, kind: 'num', color: pal.ink, align: 'center' })
                    if (x.s('totalLabel')) text(c, x.s('totalLabel'), stx, 108 * U, { size: 14 * U, weight: 800, color: al(pal.ink, 0.8), align: 'center' })
                })
                c.restore()
                const fk = x.k(dropAt(paid - 1) + 0.4, 0.6)
                if (fk < 1) chip(x, `+${cp}`, stx + 70 * U, sty - paid * 14 * U - (fk * 20) * U, { size: 12 * U, align: 'center', bg: pal.ok, fg: '#FFFFFF', a: 1 - fk })
            }
        }
        c.restore()
    }
}

// ── 预约时段选择 ─────────────────────────────────────────────────────

const bookingSlots: MvArt = {
    id: 'booking-slots',
    uses: ['brand', 'accent', LOOK_FULL],
    still: 4.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.25, sfx: 'mouse-click', gain: -12 },
        { at: 2.05, sfx: 'mouse-click', gain: -12 },
        { at: 2.7, sfx: 'mouse-click', gain: -12 },
        { at: 3.0, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const days = x.list('days').slice(0, 5).map((d) => d.split(/\s+/))
        const times = x.list('times').slice(0, 6)
        const pd = Math.min(days.length - 1, Math.max(0, Math.round(x.n('pickDay', 4)) - 1))
        const pt = Math.min(times.length - 1, Math.max(0, Math.round(x.n('pickTime', 5)) - 1))
        const host = x.s('host') || x.brand
        const dayAt = 1.25
        const timeAt = 2.05
        const okAt = 2.7
        const doneAt = 3.0
        const W0 = 480
        const rowsT = Math.ceil(times.length / 2)
        const H0 = 150 + 80 + rowsT * 52 + 80
        const ink = '#17161C'
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 20 * U, { tone: 'light' })
            avatar(x, 40 * U, 40 * U, 20 * U, 1, host, { pic: x.pic('person1') })
            text(c, host, 70 * U, 30 * U, { size: 13 * U, weight: 700, color: 'rgba(23,22,28,0.5)' })
            text(c, x.s('meeting'), 70 * U, 52 * U, { size: 19 * U, weight: 900, color: ink })
            chip(x, x.s('mins'), w - 20 * U, 40 * U, { size: 12 * U, align: 'right', icon: 'clock', bg: 'rgba(23,22,28,0.06)', fg: ink })
            const done = x.k(doneAt, 0.45, E.p2io)
            c.save()
            c.globalAlpha *= 1 - done
            text(c, x.s('month'), 22 * U, 96 * U, { size: 15 * U, weight: 900, color: ink })
            const dw = (w - 44 * U - (days.length - 1) * 8 * U) / days.length
            days.forEach(([wd, dn], i) => {
                const bx = 22 * U + i * (dw + 8 * U)
                const sel = i === pd && x.T >= dayAt
                const sk = sel ? x.k(dayAt, 0.3, backOut(2.4)) : 0
                c.save()
                about(c, bx + dw / 2, 140 * U, sel ? lerp(0.85, 1.05, sk) : 1)
                rr(c, bx, 114 * U, dw, 54 * U, 10 * U)
                c.fillStyle = sel ? pal.accent : 'rgba(23,22,28,0.05)'
                c.fill()
                text(c, wd ?? '', bx + dw / 2, 130 * U, { size: 11 * U, weight: 700, color: sel ? 'rgba(255,255,255,0.85)' : 'rgba(23,22,28,0.5)', align: 'center' })
                text(c, dn ?? '', bx + dw / 2, 152 * U, { size: 18 * U, weight: 900, kind: 'num', color: sel ? '#FFFFFF' : ink, align: 'center' })
                c.restore()
            })
            // 时段：选了日期才亮起来
            const tOn = x.k(dayAt + 0.1, 0.35)
            const tw = (w - 44 * U - 12 * U) / 2
            times.forEach((tm, i) => {
                const bx = 22 * U + (i % 2) * (tw + 12 * U)
                const by = 186 * U + Math.floor(i / 2) * 52 * U
                const sel = i === pt && x.T >= timeAt
                rr(c, bx, by, tw, 40 * U, 10 * U)
                c.fillStyle = sel ? pal.accent : '#FFFFFF'
                c.fill()
                c.strokeStyle = sel ? pal.accent : al(pal.accent, 0.2 + 0.4 * tOn)
                c.lineWidth = 1.5 * U
                c.stroke()
                text(c, tm, bx + tw / 2, by + 20 * U, { size: 16 * U, weight: 800, kind: 'num', color: sel ? '#FFFFFF' : al(pal.accent, 0.35 + 0.65 * tOn), align: 'center' })
            })
            const by = h - 46 * U
            const ready = x.T >= timeAt
            const pr = pressAt(x, okAt - 0.1)
            c.save()
            about(c, w / 2, by, 1 - 0.05 * pr)
            rr(c, 22 * U, by - 22 * U, w - 44 * U, 44 * U, 12 * U)
            c.fillStyle = ready ? '#17161C' : 'rgba(23,22,28,0.15)'
            c.fill()
            text(c, x.s('cta'), w / 2, by, { size: 17 * U, weight: 900, color: ready ? '#FFFFFF' : 'rgba(23,22,28,0.45)', align: 'center' })
            c.restore()
            c.restore()
            // 成功面板
            if (done > 0) {
                c.save()
                c.globalAlpha *= done
                rr(c, 18 * U, 80 * U, w - 36 * U, h - 98 * U, 16 * U)
                c.fillStyle = '#E9F8EF'
                c.fill()
                c.strokeStyle = al(pal.ok, 0.4)
                c.lineWidth = 1.5 * U
                c.stroke()
                const cy = 80 * U + (h - 98 * U) * 0.38
                okDot(x, w / 2, cy, 28 * U, x.k(doneAt + 0.15, 0.4))
                text(c, x.s('done'), w / 2, cy + 56 * U, { size: 26 * U, weight: 900, color: ink, align: 'center' })
                const d = days[pd] ?? []
                const when = x.s('doneLine').split('{wd}').join(d[0] ?? '').split('{month}').join(x.s('month')).split('{day}').join(d[1] ?? '').split('{time}').join(times[pt] ?? '')
                text(c, when, w / 2, cy + 90 * U, { size: 15 * U, weight: 800, color: '#16A34A', align: 'center', maxW: w - 70 * U })
                text(c, `${x.s('meeting')} · ${host}`, w / 2, cy + 116 * U, { size: 13 * U, weight: 600, color: 'rgba(23,22,28,0.5)', align: 'center' })
                c.restore()
            }
            const dx = 22 * U + pd * (dw + 8 * U) + dw / 2
            const tx = 22 * U + (pt % 2) * (tw + 12 * U) + tw / 2
            const ty = 186 * U + Math.floor(pt / 2) * 52 * U + 20 * U
            // 光标在卡里走：从右下的时段区进来，依次点日期、时段、确认（按在按钮上半截，身子不出卡）
            const cp = cursorPath([[0.5, w * 0.8, by - 70 * U], [dayAt - 0.1, dx, 146 * U, true], [timeAt - 0.1, tx, ty + 4 * U, true], [okAt - 0.1, w * 0.6, by - 6 * U, true], [3.6, w * 0.82, by - 64 * U]], x.T)
            cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.5, 0.3) * (1 - x.k(3.2, 0.3)), size: 46 })
        }
        c.restore()
    }
}

// ── 退订挽留弹窗 ─────────────────────────────────────────────────────

const cancelFlow: MvArt = {
    id: 'cancel-flow',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'mouse-click', gain: -12 },
        { at: 1.45, sfx: 'whoosh-up', gain: -14 },
        { at: 2.6, sfx: 'mouse-click', gain: -12 },
        { at: 2.7, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const lose = plist(x, 'lose').slice(0, 3)
        const cancelAt = 1.3
        const offerAt = 1.45
        const keepAt = 2.7
        const W0 = 480
        const H0 = 420
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            text(c, x.s('title'), 24 * U, 40 * U, { size: 24 * U, weight: 900, color: pal.ink })
            text(c, x.s('sub'), 24 * U, 70 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.55) })
            rr(c, 18 * U, 92 * U, w - 36 * U, 64 * U, 12 * U)
            c.fillStyle = faint(x, 0.06)
            c.fill()
            markTile(x, 32 * U, 104 * U, 40 * U, { r: 10 * U })
            text(c, x.s('plan') || x.brand, 86 * U, 114 * U, { size: 18 * U, weight: 900, color: pal.ink })
            text(c, x.s('price'), 86 * U, 136 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.55) })
            lose.forEach((l, i) => {
                const y = 184 * U + i * 34 * U
                circ(c, 34 * U, y, 9 * U, al(pal.bad, 0.2))
                line(c, 30 * U, y - 4 * U, 38 * U, y + 4 * U, pal.bad, 2 * U)
                line(c, 38 * U, y - 4 * U, 30 * U, y + 4 * U, pal.bad, 2 * U)
                text(c, l, 54 * U, y, { size: 16 * U, weight: 700, color: al(pal.ink, 0.8) })
            })
            const cy = h - 46 * U
            const pr = pressAt(x, cancelAt - 0.1)
            c.save()
            about(c, w / 2, cy, 1 - 0.05 * pr)
            rr(c, 18 * U, cy - 22 * U, w - 36 * U, 44 * U, 12 * U)
            c.fillStyle = al(pal.bad, 0.12 + 0.2 * pr)
            c.fill()
            c.strokeStyle = al(pal.bad, 0.7)
            c.lineWidth = 1.5 * U
            c.stroke()
            text(c, x.s('cancelLabel'), w / 2, cy, { size: 16 * U, weight: 900, color: byLook(x, '#FF8A8A', '#D93C42'), align: 'center', maxW: w - 60 * U })
            c.restore()
            // 挽留优惠：从下面升上来盖住
            const ok = x.k(offerAt, 0.55, E.p3io)
            if (ok > 0) {
                const oy = lerp(h + 20 * U, 70 * U, ok)
                c.save()
                c.beginPath()
                c.rect(-40 * U, -40 * U, w + 80 * U, h + 40 * U)
                c.clip()
                const g = c.createLinearGradient(0, oy, 0, oy + h - 80 * U)
                g.addColorStop(0, mixHex(pal.accent2, '#1B1A21', 0.45))
                g.addColorStop(1, '#1B1A21')
                rr(c, 10 * U, oy, w - 20 * U, h - 80 * U, 20 * U)
                c.fillStyle = g
                c.shadowColor = 'rgba(0,0,0,0.5)'
                c.shadowBlur = 30 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.strokeStyle = al(pal.accent2, 0.5)
                c.lineWidth = 1.5 * U
                c.stroke()
                chip(x, x.s('eyebrow'), w / 2, oy + 40 * U, { size: 13 * U, align: 'center', icon: 'gift', bg: al(pal.accent2, 0.35), fg: '#FFFFFF' })
                text(c, x.s('offer'), w / 2, oy + 110 * U, { size: 62 * U, weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center', maxW: w - 60 * U })
                text(c, x.s('offerSub'), w / 2, oy + 156 * U, { size: 16 * U, weight: 700, color: byLook(x, al(pal.ink, 0.7), 'rgba(255,255,255,0.72)'), align: 'center', maxW: w - 60 * U })
                const done = x.T >= keepAt
                const ky = oy + h - 80 * U - 50 * U
                const kp = pressAt(x, keepAt - 0.12)
                c.save()
                about(c, w / 2, ky, (1 - 0.05 * kp) * (done ? lerp(0.9, 1, x.k(keepAt, 0.35, backOut(2.4))) : 1))
                rr(c, 28 * U, ky - 24 * U, w - 56 * U, 48 * U, 12 * U)
                c.fillStyle = done ? pal.ok : pal.accent
                c.fill()
                const bt = done ? x.s('kept') : x.s('keep')
                const bw = measure(c, bt, { size: 17 * U, weight: 900 })
                if (done) glyph(c, 'check', w / 2 - bw / 2 - 8 * U, ky, 16 * U, '#FFFFFF', { lw: 2.8 })
                text(c, bt, w / 2 + (done ? 10 * U : 0), ky, { size: 17 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
                c.restore()
            }
            // 光标在卡里走：从权益列表右边下来按「仍要退订」，再按优惠卡上的「保留」，最后往右上退开（不出卡）
            const cp = cursorPath([[0.5, w * 0.8, cy - 110 * U], [cancelAt - 0.1, w * 0.55, cy - 8 * U, true], [keepAt - 0.12, w * 0.58, 70 * U + h - 130 * U - 6 * U, true], [3.8, w * 0.82, cy - 120 * U]], x.T)
            cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.5, 0.3) * (1 - x.k(3.4, 0.3)), size: 46 })
        }
        c.restore()
    }
}
/** 两个 #rrggbb 按 t 混合（不是 hex 就返回 a） */
function mixHex(a: string, b: string, t: number): string {
    const ok = (s: string): boolean => /^#[0-9a-f]{6}$/i.test(s)
    if (!ok(a) || !ok(b)) return a
    const p = (s: string): number[] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
    const A = p(a)
    const B = p(b)
    return `#${A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('')}`
}

// ── 购物车结账 ───────────────────────────────────────────────────────

const cartCheckout: MvArt = {
    id: 'cart-checkout',
    uses: ['accent', 'accent2', 'look'],
    still: 4.0,
    sounds: [
        { at: 0.4, sfx: 'pop', gain: -18 },
        { at: 0.85, sfx: 'pop', gain: -18 },
        { at: 1.3, sfx: 'pop', gain: -18 },
        { at: 2.6, sfx: 'mouse-click', gain: -12 },
        { at: 2.95, sfx: 'cash', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = priced(x.s('items')).slice(0, 4)
        const cur = x.s('currency')
        const inAt = (i: number): number => 0.4 + i * 0.45
        const payAt = 2.6
        const doneAt = 2.95
        const RH = 62
        const W0 = 460
        const H0 = 64 + items.length * RH + 140 + 70
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            const done = x.T >= doneAt
            const dk = x.k(doneAt, 0.35, backOut(2.4))
            pane(x, 0, 0, w, h, 22 * U, { rim: done ? 0.5 * dk : 0 })
            text(c, done ? x.s('order') : x.s('title'), 22 * U, 34 * U, { size: 19 * U, weight: 900, color: pal.ink })
            const nIn = items.filter((_, i) => x.T >= inAt(i)).length
            if (done) chip(x, x.s('paid'), w - 20 * U, 34 * U, { size: 12 * U, align: 'right', icon: 'check', bg: pal.ok, fg: '#FFFFFF', a: dk })
            else chip(x, `${nIn} ${x.s('unit')}`, w - 20 * U, 34 * U, { size: 12 * U, align: 'right', bg: faint(x, 0.1) })
            let sub = 0
            items.forEach(([nm, v], i) => {
                const k = x.k(inAt(i), 0.4, backOut(1.6))
                if (k <= 0) return
                if (x.T >= inAt(i) + 0.2) sub += v
                const y = 60 * U + i * RH * U
                c.save()
                c.globalAlpha *= c01(k * 2)
                c.translate((1 - k) * 40 * U, 0)
                screen(x, 20 * U, y + 8 * U, 46 * U, 46 * U, (i % 2) + 1, { r: 8 * U })
                text(c, nm, 80 * U, y + 22 * U, { size: 16 * U, weight: 900, color: pal.ink, maxW: w - 200 * U })
                text(c, x.s('qty'), 80 * U, y + 42 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5) })
                text(c, money(cur, v), w - 22 * U, y + 30 * U, { size: 16 * U, weight: 800, kind: 'num', color: pal.ink, align: 'right' })
                c.restore()
            })
            const sy = 60 * U + items.length * RH * U + 18 * U
            line(c, 20 * U, sy - 8 * U, w - 20 * U, sy - 8 * U, faint(x, 0.07), 1 * U)
            text(c, x.s('subLabel'), 22 * U, sy + 14 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.55) })
            text(c, money(cur, sub), w - 22 * U, sy + 14 * U, { size: 13 * U, weight: 800, kind: 'num', color: al(pal.ink, 0.8), align: 'right' })
            text(c, x.s('shipLabel'), 22 * U, sy + 40 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.55) })
            text(c, x.s('ship'), w - 22 * U, sy + 40 * U, { size: 13 * U, weight: 800, color: al(pal.ink, 0.8), align: 'right' })
            text(c, x.s('totalLabel'), 22 * U, sy + 84 * U, { size: 17 * U, weight: 900, color: pal.ink })
            const bump = 1 + 0.1 * Math.sin(Math.PI * x.k(inAt(Math.max(0, nIn - 1)) + 0.2, 0.3))
            c.save()
            about(c, w - 60 * U, sy + 84 * U, bump)
            text(c, money(cur, sub), w - 22 * U, sy + 84 * U, { size: 28 * U, weight: 900, kind: 'num', color: done ? pal.ok : pal.ink, align: 'right' })
            c.restore()
            const by = h - 44 * U
            const pr = pressAt(x, payAt - 0.1)
            const busy = x.T >= payAt && !done
            c.save()
            about(c, w / 2, by, (1 - 0.05 * pr) * (done ? lerp(0.9, 1, dk) : 1))
            rr(c, 18 * U, by - 24 * U, w - 36 * U, 48 * U, 12 * U)
            c.fillStyle = done ? pal.ok : al(pal.accent, busy ? 0.7 : 1)
            c.fill()
            const bt = done ? x.s('done') : x.s('cta')
            const bw = measure(c, bt, { size: 17 * U, weight: 900 })
            if (busy) spin(x, w / 2, by, 10 * U, '#FFFFFF')
            else {
                text(c, bt, w / 2 + (done ? 10 * U : -8 * U), by, { size: 17 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                glyph(c, done ? 'check' : 'arrow-right', done ? w / 2 - bw / 2 - 8 * U : w / 2 + bw / 2 + 4 * U, by, 15 * U, '#FFFFFF', { lw: 2.6 })
            }
            c.restore()
            // 光标在卡里走：从合计那行中间下来按「去结算」，再往上退开（不出卡）
            const cp = cursorPath([[1.6, w * 0.6, by - 96 * U], [payAt - 0.1, w * 0.56, by - 6 * U, true], [3.8, w * 0.62, by - 90 * U]], x.T)
            cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(1.6, 0.3) * (1 - x.k(3.2, 0.3)), size: 46 })
        }
        c.restore()
    }
}

// ── 合同签字盖章 ─────────────────────────────────────────────────────

const contractSign: MvArt = {
    id: 'contract-sign',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.6,
    sounds: [
        { at: 0.1, sfx: 'page', gain: -14 },
        { at: 2.3, sfx: 'type', gain: -18 },
        { at: 3.3, sfx: 'type', gain: -18 },
        { at: 3.7, sfx: 'stamp', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const signer = x.s('signer') || x.brand
        const clauses = plist(x, 'clauses').slice(0, 6).map((cl) => {
            const i = cl.indexOf(':')
            return [i < 0 ? cl : cl.slice(0, i).trim(), i < 0 ? '' : cl.slice(i + 1).trim()]
        })
        // 合同纸铺满画面宽、字照参考放大（正文约纸宽的 4.3%），镜头从标题往下移到签名处
        const W0 = 600
        const VIS = 980
        const signAt = 2.3
        const dateAt = 3.3
        const stampAt = 3.7
        c.save()
        if (stage(x, W0, VIS, 0.02, { rot: -0.03 }) > 0) {
            const w = W0 * U
            const ink = '#2B2722'
            const M = 44 * U
            const tw0 = w - M * 2
            const LH = 40 * U
            const intro = x.s('between').split('{a}').join(signer).split('{b}').join(x.s('party'))
            const introL = wrapLines(x, intro, tw0, 26 * U)
            const bodyL = clauses.map(([, b]) => wrapLines(x, b, tw0, 26 * U))
            let endY = 196 * U + introL.length * LH + 34 * U
            for (const l of bodyL) endY += 48 * U + l.length * LH + 24 * U
            const sy = endY + 150 * U
            const PH = sy + 112 * U
            const pan = x.k(0.6, 1.5, E.p2io) * Math.max(0, PH - VIS * U)
            c.save()
            // 整屏插入：纸不裁，镜头下移时纸从画面上边出去（参考就是这样）。
            // 透明叠加：只露卡这一块（不出 R），被窗口上下沿切到的正文渐隐（见末尾），不露半行字
            if (x.alpha) {
                c.beginPath()
                c.rect(-60 * U, 0, w + 120 * U, VIS * U)
                c.clip()
            }
            c.translate(0, -pan)
            rr(c, 0, 0, w, PH, 6 * U)
            c.fillStyle = '#F7F5F0'
            c.shadowColor = 'rgba(0,0,0,0.45)'
            c.shadowBlur = 40 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            text(c, x.s('kicker'), M, 66 * U, { size: 22 * U, weight: 700, kind: 'serif', color: al(ink, 0.6), maxW: tw0 })
            text(c, x.s('title'), M, 124 * U, { size: 64 * U, weight: 900, kind: 'serif', color: ink, maxW: tw0 })
            introL.forEach((l, i) => text(c, l, M, 196 * U + i * LH, { size: 26 * U, weight: 600, kind: 'serif', color: al(ink, 0.8) }))
            let y = 196 * U + introL.length * LH + 34 * U
            clauses.forEach(([t], i) => {
                text(c, `${i + 1}. ${t}`, M, y, { size: 30 * U, weight: 900, kind: 'serif', color: ink, maxW: tw0 })
                y += 48 * U
                bodyL[i].forEach((l, j) => text(c, l, M, y + j * LH, { size: 26 * U, weight: 600, kind: 'serif', color: al(ink, 0.72) }))
                y += bodyL[i].length * LH + 24 * U
            })
            // 签名区
            line(c, M, sy, w * 0.56, sy, al(ink, 0.5), 2 * U)
            line(c, w * 0.64, sy, w - M, sy, al(ink, 0.5), 2 * U)
            text(c, x.s('sigLabel'), M, sy + 28 * U, { size: 17 * U, weight: 700, color: al(ink, 0.5), maxW: w * 0.56 - M })
            text(c, x.s('dateLabel'), w * 0.64, sy + 28 * U, { size: 17 * U, weight: 700, color: al(ink, 0.5), maxW: w * 0.36 - M })
            text(c, signer, M, sy + 62 * U, { size: 22 * U, weight: 900, color: ink, maxW: w * 0.56 - M })
            // 「在此签名」小旗，签上去后消失
            const fk = x.k(1.6, 0.35, backOut(2)) * (1 - x.k(signAt, 0.25))
            if (fk > 0) chip(x, x.s('flag'), 18 * U, sy - 30 * U, { size: 17 * U, bg: al(pal.accent2, 0.85), fg: '#FFFFFF', a: fk, icon: 'pencil' })
            const sg = typed(signer, x.k(signAt, 0.9, E.lin))
            text(c, sg, M + 8 * U, sy - 36 * U, { size: 58 * U, weight: 500, kind: /[\u4e00-\u9fff]/.test(sg) ? 'kai' : 'hand', color: '#1F3A8A', maxW: w * 0.56 - M - 8 * U })
            const dt = typed(x.s('date'), x.k(dateAt, 0.35, E.lin))
            text(c, dt, w * 0.66, sy - 32 * U, { size: 44 * U, weight: 500, kind: /[\u4e00-\u9fff]/.test(dt) ? 'kai' : 'hand', color: '#1F3A8A', maxW: w * 0.34 - M })
            // 绿色印章
            const sk = x.k(stampAt, 0.4)
            if (sk > 0) {
                const scx = w * 0.62
                const scy = sy - 86 * U
                c.save()
                about(c, scx, scy, lerp(1.8, 1, E.p3(c01(sk * 1.3))), -0.12)
                c.globalAlpha *= c01(sk * 3) * 0.85
                const word = x.s('word')
                const ws = Math.min(52 * U, (w - 2 * M - 60 * U) / Math.max(1, Array.from(word).length))
                const tw = measure(c, word, { size: ws, weight: 900, kind: 'kai' }) + 54 * U
                rr(c, scx - tw / 2, scy - 46 * U, tw, 92 * U, 10 * U)
                c.strokeStyle = '#1E9E5A'
                c.lineWidth = 5.5 * U
                c.stroke()
                rr(c, scx - tw / 2 + 9 * U, scy - 37 * U, tw - 18 * U, 74 * U, 6 * U)
                c.lineWidth = 1.5 * U
                c.stroke()
                text(c, word, scx, scy, { size: ws, weight: 900, kind: 'kai', color: '#1E9E5A', align: 'center' })
                c.restore()
            }
            // 透明叠加的窗口上下沿：纸还伸在窗口外面时，沿口 70U 盖一层纸色渐变，切到的半行字淡掉
            if (x.alpha) {
                const F = 70 * U
                const band = (y0: number, y1: number, k: number): void => {
                    if (k <= 0.003) return
                    const g = c.createLinearGradient(0, y0, 0, y1)
                    g.addColorStop(0, al('#F7F5F0', k))
                    g.addColorStop(1, al('#F7F5F0', 0))
                    c.fillStyle = g
                    c.fillRect(0, Math.min(y0, y1), w, F)
                }
                band(pan, pan + F, c01(pan / F))
                band(pan + VIS * U, pan + VIS * U - F, c01((PH - pan - VIS * U) / F))
            }
            c.restore()
        }
        c.restore()
    }
}
/** 逐字折行（衬线正文） */
function wrapLines(x: Mx, s: string, maxW: number, size: number): string[] {
    const out: string[] = []
    let cur = ''
    for (const ch of Array.from(s)) {
        if (measure(x.c, cur + ch, { size, weight: 600, kind: 'serif' }) > maxW && cur) {
            // 句末标点不放到行首：挂在上一行
            if (/^[，。！？；：、,.!?;:)）」』]$/.test(ch)) {
                cur += ch
                continue
            }
            out.push(cur)
            cur = ch
        } else cur += ch
    }
    if (cur) out.push(cur)
    return out
}
// ── 优惠码徽章 ───────────────────────────────────────────────────────

const couponBadge: MvArt = {
    id: 'coupon-code-badge',
    uses: ['accent', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -12 },
        { at: 0.9, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.3, sfx: 'type', gain: -18 },
        { at: 2.6, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const code = x.s('code')
        const copied = x.s('copied')
        const outAt = 0.9
        const copyAt = 2.6
        const W0 = 640
        const H0 = 240
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const R = 105 * U
            const bx = R + 10 * U
            const by = H0 * U / 2
            // 券：从徽章后面往右抽出来
            const ok = x.k(outAt, 0.6, E.p3io)
            if (ok > 0) {
                const tw = 440 * U
                const tx = lerp(bx - tw + 40 * U, bx + 40 * U, ok)
                c.save()
                c.beginPath()
                c.rect(bx, 0, W0 * U, H0 * U)
                c.clip()
                rr(c, tx, by - 46 * U, tw, 92 * U, 14 * U)
                c.fillStyle = byLook(x, '#1B1A21', '#FFFFFF')
                c.shadowColor = `rgba(0,0,0,${pal.dark ? 0.4 : 0.25})`
                c.shadowBlur = 20 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.setLineDash([6 * U, 5 * U])
                line(c, tx + tw - 120 * U, by - 36 * U, tx + tw - 120 * U, by + 36 * U, faint(x, 0.2), 1.5 * U)
                c.setLineDash([])
                text(c, x.s('caption'), tx + 90 * U, by - 18 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.5) })
                const cs = typed(code, x.k(outAt + 0.4, 0.8, E.lin))
                const cw = text(c, cs, tx + 90 * U, by + 12 * U, { size: 30 * U, weight: 900, kind: 'mono', color: pal.ink, ls: 0.08 })
                if (x.T < copyAt - 0.3) caret(x, tx + 94 * U + cw, by + 12 * U, 30 * U)
                if (copied) {
                    const done = x.T >= copyAt
                    const dk = x.k(copyAt, 0.35, backOut(2.4))
                    const cx = tx + tw - 60 * U
                    c.save()
                    about(c, cx, by, done ? lerp(0.7, 1, dk) : 1 - 0.1 * pressAt(x, copyAt - 0.1))
                    if (done) chip(x, copied, cx, by, { size: 14 * U, align: 'center', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                    else {
                        circ(c, cx, by, 20 * U, faint(x, 0.1))
                        glyph(c, 'files', cx, by, 16 * U, al(pal.ink, 0.8))
                    }
                    c.restore()
                }
                c.restore()
            }
            // 徽章：齿边圆，砸下来
            const k = x.k(0.05, 0.5, backOut(2.2))
            c.save()
            about(c, bx, by, lerp(0.3, 1, k), (1 - c01(k)) * -0.5 + Math.sin(x.t * 1.5) * 0.03)
            glowAt(c, bx, by, R * 1.5, pal.accent, 0.5)
            c.beginPath()
            for (let i = 0; i <= 64; i++) {
                const a = (i / 64) * Math.PI * 2
                const rr2 = R * (i % 2 ? 0.94 : 1)
                if (i) c.lineTo(bx + Math.cos(a) * rr2, by + Math.sin(a) * rr2)
                else c.moveTo(bx + Math.cos(a) * rr2, by + Math.sin(a) * rr2)
            }
            const g = c.createRadialGradient(bx - R * 0.3, by - R * 0.4, R * 0.1, bx, by, R)
            g.addColorStop(0, mixHex(pal.accent, '#FFFFFF', 0.3))
            g.addColorStop(1, mixHex(pal.accent, '#000000', 0.2))
            c.fillStyle = g
            c.fill()
            c.beginPath()
            c.arc(bx, by, R * 0.8, 0, Math.PI * 2)
            c.strokeStyle = 'rgba(255,255,255,0.45)'
            c.setLineDash([4 * U, 4 * U])
            c.lineWidth = 2 * U
            c.stroke()
            c.setLineDash([])
            text(c, x.s('amount'), bx, by - 18 * U, { size: 52 * U, weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center', maxW: R * 1.5 })
            text(c, x.s('off'), bx, by + 26 * U, { size: 24 * U, weight: 900, color: '#FFFFFF', align: 'center' })
            if (x.s('detail')) text(c, x.s('detail'), bx, by + 54 * U, { size: 13 * U, weight: 700, color: 'rgba(255,255,255,0.8)', align: 'center' })
            c.restore()
        }
        c.restore()
    }
}

// ── 销售管道成交卡 ───────────────────────────────────────────────────

const crmDeal: MvArt = {
    id: 'crm-deal-card',
    uses: ['brand', 'accent', 'accent2', LOOK_FULL],
    still: 4.2,
    sounds: [
        { at: 0.3, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'swipe', gain: -16 },
        { at: 2.0, sfx: 'swipe', gain: -16 },
        { at: 2.7, sfx: 'swipe', gain: -16 },
        { at: 3.0, sfx: 'stamp', gain: -12 },
        { at: 3.2, sfx: 'cash', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const stages = x.list('stages').slice(0, 5)
        const n = Math.max(2, stages.length)
        const cur = x.s('currency')
        const value = x.n('value', 24000)
        const before = x.n('before', 72000)
        const mvAt = (i: number): number => 1.1 + i * 0.7
        const wonAt = mvAt(n - 2) + 0.45
        const RH = 76
        const W0 = 520
        const H0 = 70 + n * RH + 16
        const ink = '#17161C'
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 20 * U, { tone: 'light' })
            markTile(x, 20 * U, 18 * U, 24 * U, { r: 6 * U })
            text(c, x.s('board') || x.brand, 54 * U, 30 * U, { size: 17 * U, weight: 900, color: ink })
            const tk = x.k(wonAt + 0.2, 0.7, E.p2)
            const bump = 1 + 0.1 * Math.sin(Math.PI * x.k(wonAt + 0.2, 0.4))
            c.save()
            about(c, w - 80 * U, 30 * U, bump)
            chip(x, `${x.s('wonLabel')} ${money(cur, before + value * tk)}`, w - 20 * U, 30 * U, { size: 12 * U, align: 'right', dot: pal.ok, bg: al(pal.ok, 0.14), fg: '#16A34A' })
            c.restore()
            const sy = (i: number): number => 60 * U + i * RH * U
            stages.forEach((s, i) => {
                const won = i === n - 1
                const y = sy(i)
                rr(c, 14 * U, y + 4 * U, w - 28 * U, RH * U - 8 * U, 12 * U)
                c.fillStyle = won && x.T >= wonAt ? al(pal.ok, 0.12) : 'rgba(23,22,28,0.03)'
                c.fill()
                circ(c, 30 * U, y + RH * U / 2, 4 * U, won ? pal.ok : 'rgba(23,22,28,0.3)')
                text(c, s, 42 * U, y + RH * U / 2, { size: 14 * U, weight: 800, color: won ? '#16A34A' : 'rgba(23,22,28,0.6)' })
                // 占位卡片（灰）
                rr(c, 130 * U, y + 14 * U, w - 160 * U, RH * U - 28 * U, 10 * U)
                c.fillStyle = 'rgba(23,22,28,0.05)'
                c.fill()
            })
            // 这一单：一格格往下走
            let pos = 0
            for (let i = 0; i < n - 1; i++) pos += x.k(mvAt(i), 0.45, E.p3io)
            const k0 = x.k(0.3, 0.4, backOut(1.6))
            if (k0 > 0) {
                const moving = stages.some((_, i) => i < n - 1 && x.T >= mvAt(i) && x.T < mvAt(i) + 0.45)
                const y = sy(0) + pos * RH * U + 10 * U
                const cw = 250 * U
                const cx = 150 * U
                c.save()
                about(c, cx + cw / 2, y + 28 * U, lerp(0.7, 1, k0) * (moving ? 1.04 : 1), moving ? 0.03 : 0)
                rr(c, cx, y, cw, RH * U - 20 * U, 12 * U)
                c.fillStyle = '#FFFFFF'
                c.shadowColor = `rgba(0,0,0,${moving ? 0.3 : 0.15})`
                c.shadowBlur = (moving ? 24 : 10) * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                const won = x.T >= wonAt
                c.strokeStyle = won ? pal.ok : al(pal.accent, 0.8)
                c.lineWidth = 2 * U
                c.stroke()
                markTile(x, cx + 12 * U, y + 14 * U, 28 * U, { r: 7 * U })
                text(c, x.s('company'), cx + 50 * U, y + 20 * U, { size: 14 * U, weight: 900, color: ink })
                text(c, money(cur, value * x.k(0.3, 1.0, E.p3)), cx + 50 * U, y + 40 * U, { size: 17 * U, weight: 900, kind: 'num', color: ink })
                c.restore()
                const sk = x.k(wonAt, 0.4)
                if (sk > 0) {
                    c.save()
                    about(c, cx + cw - 10 * U, y + RH * U - 26 * U, lerp(1.8, 1, E.p3(c01(sk * 1.3))), -0.15)
                    c.globalAlpha *= c01(sk * 3)
                    chip(x, x.s('stamp'), cx + cw - 10 * U, y + RH * U - 26 * U, { size: 13 * U, align: 'center', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}

// ── 注册表单翻转 ─────────────────────────────────────────────────────

const formSignup: MvArt = {
    id: 'form-signup',
    uses: ['brand', 'accent', 'accent2', LOOK_FULL],
    still: 4.8,
    sounds: [
        { at: 0.4, sfx: 'keyboard', gain: -18 },
        { at: 1.3, sfx: 'keyboard', gain: -18 },
        { at: 2.4, sfx: 'keyboard', gain: -18 },
        { at: 3.2, sfx: 'mouse-click', gain: -12 },
        { at: 3.7, sfx: 'whoosh-soft', gain: -14 },
        { at: 4.0, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const name = x.s('name')
        const email = x.s('email')
        const nameAt = [0.4, 0.9]
        const mailAt = [1.2, 2.1]
        const passAt = [2.3, 2.95]
        const subAt = 3.2
        const flipAt = 3.6
        const W0 = 440
        const H0 = 470
        const ink = '#17161C'
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            const fl = x.k(flipAt, 0.5, E.p2io)
            c.save()
            about(c, w / 2, h / 2, 1, 0, 1)
            c.translate(w / 2, 0)
            c.scale(Math.max(0.02, Math.abs(Math.cos(Math.PI * fl))), 1)
            c.translate(-w / 2, 0)
            pane(x, 0, 0, w, h, 22 * U, { tone: 'light' })
            if (fl < 0.5) {
                markTile(x, 22 * U, 22 * U, 26 * U, { r: 7 * U })
                text(c, x.s('heading'), 58 * U, 35 * U, { size: 20 * U, weight: 900, color: ink })
                const field = (i: number, lab: string, val: string, at: number[], dots = false): void => {
                    const y = 78 * U + i * 88 * U
                    text(c, lab, 24 * U, y, { size: 13 * U, weight: 700, color: 'rgba(23,22,28,0.55)' })
                    const act = x.T >= at[0] - 0.1 && x.T < at[1] + 0.1
                    const ok = x.T >= at[1] + 0.1
                    rr(c, 20 * U, y + 14 * U, w - 40 * U, 46 * U, 10 * U)
                    c.fillStyle = 'rgba(23,22,28,0.04)'
                    c.fill()
                    c.strokeStyle = act ? pal.accent : 'rgba(23,22,28,0.1)'
                    c.lineWidth = (act ? 2 : 1) * U
                    c.stroke()
                    const k = x.k(at[0], at[1] - at[0], E.lin)
                    const s = dots ? '•'.repeat(Math.round(10 * k)) : typed(val, k)
                    const tw = text(c, s, 36 * U, y + 37 * U, { size: dots ? 20 * U : 17 * U, weight: 800, color: ink, ls: dots ? 0.15 : 0 })
                    if (act) caret(x, 39 * U + tw, y + 37 * U, 20 * U)
                    if (ok) okDot(x, w - 42 * U, y + 37 * U, 10 * U, x.k(at[1] + 0.1, 0.35))
                }
                field(0, x.s('nameLabel'), name, nameAt)
                field(1, x.s('emailLabel'), email, mailAt)
                field(2, x.s('passLabel'), '', passAt, true)
                // 密码强度
                const sk = x.k(passAt[0], passAt[1] - passAt[0], E.lin)
                const segs = Math.ceil(sk * 3)
                for (let i = 0; i < 3; i++) {
                    rr(c, 22 * U + i * 56 * U, 78 * U + 2 * 88 * U + 70 * U, 50 * U, 5 * U, 3 * U)
                    c.fillStyle = i < segs ? [pal.bad, pal.warn, pal.ok][Math.max(0, segs - 1)] : 'rgba(23,22,28,0.1)'
                    c.fill()
                }
                if (segs >= 3) text(c, x.s('strength'), 200 * U, 78 * U + 2 * 88 * U + 72 * U, { size: 13 * U, weight: 900, color: '#16A34A' })
                const by = h - 46 * U
                const pr = pressAt(x, subAt - 0.1)
                c.save()
                about(c, w / 2, by, 1 - 0.05 * pr)
                rr(c, 20 * U, by - 24 * U, w - 40 * U, 48 * U, 12 * U)
                c.fillStyle = pal.accent
                c.fill()
                if (x.T >= subAt) spin(x, w / 2, by, 10 * U, '#FFFFFF')
                else text(c, `${x.s('cta')} →`, w / 2, by, { size: 17 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
            } else {
                // 背面：欢迎
                const cy = h * 0.4
                markTile(x, w / 2 - 50 * U, cy - 50 * U, 100 * U, { r: 50 * U })
                okDot(x, w / 2 + 36 * U, cy + 36 * U, 16 * U, x.k(flipAt + 0.35, 0.35))
                const first = name.split(/\s+/)[0] ?? name
                text(c, `${x.s('welcome')} ${first}`, w / 2, cy + 96 * U, { size: 28 * U, weight: 900, color: ink, align: 'center', a: x.k(flipAt + 0.3, 0.3) })
                text(c, x.s('doneSub'), w / 2, cy + 130 * U, { size: 15 * U, weight: 600, color: 'rgba(23,22,28,0.55)', align: 'center', a: x.k(flipAt + 0.4, 0.3) })
            }
            c.restore()
            if (x.T < subAt + 0.3) {
                // 光标从密码强度那行右边进来按「立即注册」（按在按钮上半截，不出卡）
                const cp = cursorPath([[2.5, w * 0.82, h - 112 * U], [subAt - 0.1, w * 0.56, h - 52 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(2.5, 0.3) * (1 - x.k(subAt + 0.1, 0.2)), size: 46 })
            }
        }
        c.restore()
    }
}

// ── 金币阶梯变大 ─────────────────────────────────────────────────────

const growingCoins: MvArt = {
    id: 'growing-coin-row',
    uses: ['look'],
    still: 3.6,
    sounds: [
        { at: 0.15, sfx: 'cash', gain: -18 },
        { at: 0.8, sfx: 'cash', gain: -17 },
        { at: 1.45, sfx: 'cash', gain: -16 },
        { at: 2.1, sfx: 'cash', gain: -14 },
        { at: 2.3, sfx: 'sparkle', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const vals = valueList(x.s('values')).slice(0, 5)
        const labs = x.list('labels')
        const n = Math.max(1, vals.length)
        const at = (i: number): number => 0.15 + i * 0.65
        const settle = x.k(at(n - 1) + 0.5, 0.6, E.p3io)
        const radius = (i: number): number => 30 * Math.pow(1.32, i)
        const W0 = 720
        const H0 = 300
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            // 排开：每枚硬币都按自己的半径占位，整排居中
            const gap = 18
            const tot = vals.reduce((s, _, i) => s + radius(i) * 2 + (i ? gap : 0), 0)
            let px = (W0 - tot) / 2
            const base = 190 * U
            vals.forEach((v, i) => {
                const r = radius(i)
                const cx = (px + r) * U
                px += r * 2 + gap
                const k = x.k(at(i), 0.5, backOut(2))
                if (k <= 0) return
                const cy = base - r * U
                const metal = i === 0 ? 0 : i === 1 ? 1 : 2
                const newest = Math.max(0, vals.findIndex((_, j) => x.T < at(j + 1) || j === n - 1))
                const hero = i === newest && settle < 1 ? 1 - settle : 0
                c.save()
                about(c, cx, cy, lerp(0.2, 1, c01(k)) * (1 + 0.15 * hero))
                if (hero > 0) glowAt(c, cx, cy, r * U * 1.8, '#FFC53D', 0.5 * hero)
                coin(c, cx, cy, r * U, v, 1, metal)
                c.restore()
                // 新到的那枚：下面一个大标签；落定后每枚都有小标签
                const l = labs[i] ?? ''
                if (l) {
                    const big = hero * c01(k)
                    lift(x, () => text(c, l, cx, base + lerp(22, 30, big) * U, { size: lerp(15, 24, big) * U, weight: 900, color: al(pal.ink, lerp(0.85, 1, big)), align: 'center', a: c01(k * 2) * (hero > 0 ? 1 : settle) }))
                }
            })
        }
        c.restore()
    }
}

// ── 纸质账单已付清 ───────────────────────────────────────────────────

const invoicePaid: MvArt = {
    id: 'invoice-paid',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.6,
    sounds: [
        { at: 0.1, sfx: 'page', gain: -14 },
        { at: 0.9, sfx: 'number-roll', gain: -18 },
        { at: 2.7, sfx: 'swipe', gain: -12 },
        { at: 2.85, sfx: 'cash', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = priced(x.s('items')).slice(0, 4)
        const cur = x.s('currency')
        const sum = items.reduce((s, r) => s + r[1], 0)
        const total = Number(x.s('total').replace(/[^\d.]/g, '')) || sum
        const paidAt = 2.7
        const W0 = 640
        const H0 = 640
        const ink = '#24222B'
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.05, dy: 80 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            rr(c, 0, 0, w, h, 6 * U)
            c.fillStyle = '#FAF9F6'
            c.shadowColor = 'rgba(0,0,0,0.5)'
            c.shadowBlur = 40 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            markTile(x, 40 * U, 40 * U, 40 * U, { r: 10 * U })
            text(c, x.s('sender') || x.brand, 94 * U, 60 * U, { size: 20 * U, weight: 900, color: ink })
            line(c, 40 * U, 104 * U, w - 40 * U, 104 * U, 'rgba(36,34,43,0.12)', 1 * U)
            text(c, x.s('billLabel'), 40 * U, 132 * U, { size: 17 * U, weight: 700, color: 'rgba(36,34,43,0.45)', maxW: w * 0.55 - 56 * U })
            text(c, x.s('client'), 40 * U, 160 * U, { size: 24 * U, weight: 800, color: ink, maxW: w * 0.55 - 56 * U })
            text(c, x.s('numLabel'), w * 0.55, 132 * U, { size: 17 * U, weight: 700, color: 'rgba(36,34,43,0.45)', maxW: w * 0.45 - 40 * U })
            text(c, x.s('number'), w * 0.55, 160 * U, { size: 24 * U, weight: 800, kind: 'num', color: ink, maxW: w * 0.45 - 40 * U })
            text(c, x.s('itemCol'), 40 * U, 204 * U, { size: 17 * U, weight: 800, color: 'rgba(36,34,43,0.45)', maxW: w * 0.5 })
            text(c, x.s('amountCol'), w - 40 * U, 204 * U, { size: 17 * U, weight: 800, color: 'rgba(36,34,43,0.45)', align: 'right', maxW: w * 0.3 })
            items.forEach(([nm, v], i) => {
                const k = x.k(0.5 + i * 0.25, 0.35)
                const y = 240 * U + i * 40 * U
                c.save()
                c.globalAlpha *= k
                text(c, nm, 40 * U, y, { size: 24 * U, weight: 800, color: ink, maxW: w * 0.55 })
                text(c, money(cur, v, 2), w - 40 * U, y, { size: 24 * U, weight: 800, kind: 'num', color: ink, align: 'right', maxW: w * 0.35 })
                line(c, 40 * U, y + 20 * U, w - 40 * U, y + 20 * U, 'rgba(36,34,43,0.07)', 1 * U)
                c.restore()
            })
            const paid = x.T >= paidAt + 0.15
            const ty = 240 * U + items.length * 40 * U + 50 * U
            text(c, paid ? x.s('paidTotalLabel') : x.s('totalLabel'), 40 * U, ty, { size: 22 * U, weight: 900, color: ink, maxW: w * 0.3 })
            const tk = x.k(0.9, 1.4, E.p3)
            text(c, money(cur, total * tk, 2), w - 40 * U, ty, { size: 38 * U, weight: 900, kind: 'num', color: paid ? '#16A34A' : ink, align: 'right' })
            c.save()
            about(c, 100 * U, ty + 44 * U, paid ? lerp(0.7, 1, x.k(paidAt + 0.15, 0.35, backOut(2.4))) : 1)
            chip(x, paid ? x.s('paidLabel') : x.s('dueLabel'), 40 * U, ty + 44 * U, { size: 18 * U, maxW: w * 0.6, icon: paid ? 'check' : 'clock', bg: paid ? pal.ok : al(pal.warn, 0.25), fg: paid ? '#FFFFFF' : '#B7791F' })
            c.restore()
            line(c, 40 * U, h - 60 * U, w - 40 * U, h - 60 * U, 'rgba(36,34,43,0.1)', 1 * U)
            text(c, domainOfBrand(x), 40 * U, h - 34 * U, { size: 18 * U, weight: 600, color: 'rgba(36,34,43,0.45)', maxW: w * 0.45 - 40 * U })
            text(c, x.s('footer'), w - 40 * U, h - 34 * U, { size: 18 * U, weight: 600, color: 'rgba(36,34,43,0.45)', align: 'right', maxW: w * 0.45 - 40 * U })
            // 绿色角缎带
            const rk = x.k(paidAt, 0.4, E.p3io)
            if (rk > 0) {
                c.save()
                c.beginPath()
                c.rect(0, 0, w, h)
                c.clip()
                c.translate(w - 70 * U, 70 * U)
                c.rotate(Math.PI / 4)
                c.translate(lerp(260, 0, rk) * U, 0)
                c.fillStyle = '#1E9E5A'
                c.shadowColor = 'rgba(0,0,0,0.25)'
                c.shadowBlur = 10 * U
                c.fillRect(-160 * U, -24 * U, 320 * U, 48 * U)
                c.shadowColor = 'rgba(0,0,0,0)'
                text(c, x.s('ribbon'), 0, 0, { size: 20 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
            }
        }
        c.restore()
    }
}
/** 品牌域名：英文品牌名 + .com，否则 example.com */
function domainOfBrand(x: Mx): string {
    const b = x.brand.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
    return b ? `${b}.com` : 'example.com'
}

// ── 招聘帖投递飙升 ───────────────────────────────────────────────────

const jobPost: MvArt = {
    id: 'job-post',
    uses: ['brand', 'accent', 'accent2', LOOK_FULL],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'number-roll', gain: -14 },
        { at: 3.0, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const chips = x.list('chips').slice(0, 3)
        const count = Math.round(x.n('count', 248))
        const ck = x.k(0.9, 1.9, E.p3)
        const W0 = 520
        const H0 = 300
        const ink = '#17161C'
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 20 * U, { tone: 'light' })
            c.save()
            rr(c, 0, 0, w, 74 * U, 20 * U)
            c.clip()
            const g = c.createLinearGradient(0, 0, w, 0)
            g.addColorStop(0, al(pal.accent, 0.18))
            g.addColorStop(1, al(pal.accent2, 0.18))
            c.fillStyle = g
            c.fillRect(0, 0, w, 74 * U)
            c.restore()
            markTile(x, 20 * U, 20 * U, 34 * U, { r: 9 * U })
            text(c, x.s('company') || x.brand, 66 * U, 30 * U, { size: 15 * U, weight: 900, color: ink })
            text(c, x.s('posted'), 66 * U, 50 * U, { size: 12 * U, weight: 600, color: 'rgba(23,22,28,0.5)' })
            chip(x, x.s('status'), w - 20 * U, 36 * U, { size: 12 * U, align: 'right', dot: '#16A34A', bg: al(pal.ok, 0.16), fg: '#16A34A' })
            text(c, x.s('role'), 22 * U, 112 * U, { size: 32 * U, weight: 900, color: ink, maxW: w - 44 * U })
            let cx = 22 * U
            chips.forEach((ch) => {
                cx += chip(x, ch, cx, 148 * U, { size: 12 * U, dot: 'rgba(23,22,28,0.35)', bg: 'rgba(23,22,28,0.06)', fg: ink }) + 8 * U
            })
            text(c, x.s('countLabel'), 22 * U, 196 * U, { size: 12 * U, weight: 700, color: 'rgba(23,22,28,0.5)' })
            const v = Math.round(count * ck)
            text(c, String(v), 22 * U, 240 * U, { size: 58 * U, weight: 900, kind: 'num', color: ink, maxW: w - 220 * U })
            // 投递人头像：越来越多叠在一起
            const ini = ['AK', 'JM', 'RL', 'SP', 'TW', 'YH']
            const nAv = Math.min(4, Math.floor(ck * 5))
            for (let i = 0; i < nAv; i++) avatar(x, w - 170 * U + i * 26 * U, 238 * U, 16 * U, i + 1, ini[i], { ring: '#FFFFFF', ringW: 2 * U })
            if (ck > 0.8) {
                circ(c, w - 170 * U + 4 * 26 * U, 238 * U, 17 * U, '#17161C')
                text(c, `+${Math.max(0, v - 4)}`, w - 170 * U + 4 * 26 * U, 238 * U, { size: 10 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: 30 * U })
            }
            const tk = x.k(3.0, 0.4, backOut(2.4))
            if (tk > 0 && x.s('today')) {
                c.save()
                about(c, w - 60 * U, 200 * U, tk)
                chip(x, x.s('today'), w - 20 * U, 200 * U, { size: 12 * U, align: 'right', icon: 'trending-up', bg: pal.ok, fg: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 资金流向路径 ─────────────────────────────────────────────────────

const MONEY_GLYPH: Record<string, string> = { bank: 'building-bank', wallet: 'wallet', user: 'user', home: 'home', car: 'car', cart: 'shopping-cart', card: 'credit-card', coin: 'coin', gift: 'gift', rocket: 'rocket', code: 'code', chart: 'chart-bar' }
const moneyFlow: MvArt = {
    id: 'money-flow-path',
    uses: ['accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -18 },
        { at: 0.8, sfx: 'whoosh-down', gain: -16 },
        { at: 1.5, sfx: 'whoosh-down', gain: -16 },
        { at: 2.3, sfx: 'whoosh-up', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const nodes = x.list('nodes').slice(0, 4)
        const gl = x.list('glyphs')
        const flows = x.list('flows')
        const n = Math.max(2, nodes.length)
        const bf = Math.min(n, Math.max(1, Math.round(Number(x.s('backFrom')) || 2))) - 1
        const bt = Math.min(n, Math.max(1, Math.round(Number(x.s('backTo')) || 1))) - 1
        const back = x.s('back')
        const at = (i: number): number => 0.1 + i * 0.7
        const backAt = at(n - 1) + 0.3
        const GAP = 170
        const W0 = 420
        const H0 = 60 + (n - 1) * GAP + 60
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const nx = 190 * U
            const ny = (i: number): number => (60 + i * GAP) * U
            // 箭头 + 流动的光点
            for (let i = 0; i < n - 1; i++) {
                const k = x.k(at(i) + 0.35, 0.4, E.p2io)
                if (k <= 0) continue
                const y0 = ny(i) + 50 * U
                const y1 = ny(i + 1) - 50 * U
                line(c, nx, y0, nx, lerp(y0, y1, k), al(pal.ink, 0.5), 2.5 * U)
                if (k >= 1) {
                    c.beginPath()
                    c.moveTo(nx - 7 * U, y1 - 8 * U)
                    c.lineTo(nx, y1)
                    c.lineTo(nx + 7 * U, y1 - 8 * U)
                    c.strokeStyle = al(pal.ink, 0.5)
                    c.lineWidth = 2.5 * U
                    c.stroke()
                    const f = (x.t * 0.8 + i * 0.3) % 1
                    glowAt(c, nx, lerp(y0, y1, f), 14 * U, pal.accent, 1)
                }
                lift(x, () => text(c, flows[i] ?? '', nx + 22 * U, (y0 + y1) / 2, { size: 18 * U, weight: 800, color: al(pal.ink, 0.85), a: k, maxW: 200 * U }))
            }
            // 回流弧线（左边）
            if (back && bf !== bt) {
                const bk = x.k(backAt, 0.7, E.p2io)
                if (bk > 0) {
                    const ya = ny(bf)
                    const yb = ny(bt)
                    const pts: Array<[number, number]> = []
                    for (let s = 0; s <= 30; s++) {
                        const f = (s / 30) * bk
                        const yy = lerp(ya, yb, f)
                        pts.push([nx - 44 * U - Math.sin(Math.PI * f) * 90 * U, yy])
                    }
                    c.beginPath()
                    pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
                    c.strokeStyle = pal.accent
                    c.lineWidth = 3.5 * U
                    c.shadowColor = al(pal.accent, 0.8)
                    c.shadowBlur = 14 * U
                    c.stroke()
                    c.shadowColor = 'rgba(0,0,0,0)'
                    const tip = pts[pts.length - 1]
                    circ(c, tip[0], tip[1], 5 * U, '#FFFFFF')
                    const lk = x.k(backAt + 0.5, 0.4, backOut(2))
                    if (lk > 0) {
                        const lx = nx - 134 * U
                        const ly = (ya + yb) / 2
                        c.save()
                        about(c, lx, ly, lk)
                        const lw = measure(c, back, { size: 15 * U, weight: 900 })
                        rr(c, lx - 18 * U, ly - lw / 2 - 14 * U, 36 * U, lw + 28 * U, 18 * U)
                        c.fillStyle = pal.accent
                        c.fill()
                        Array.from(back).forEach((ch, i) => text(c, ch, lx, ly - lw / 2 + (i + 0.5) * (lw / Array.from(back).length), { size: 15 * U, weight: 900, color: '#FFFFFF', align: 'center' }))
                        c.restore()
                    }
                }
            }
            // 节点
            nodes.forEach((nd, i) => {
                const k = x.k(at(i), 0.45, backOut(2))
                if (k <= 0) return
                const y = ny(i)
                const g = iconOf(gl[i], MONEY_GLYPH, pickMoney(nd), (s) => (pickMoney(s) !== 'coin' || /币|钱|金|coin/i.test(s) ? pickMoney(s) : ''))
                c.save()
                about(c, nx, y, lerp(0.4, 1, k))
                rr(c, nx - 46 * U, y - 46 * U, 92 * U, 92 * U, 24 * U)
                c.fillStyle = byLook(x, '#26252D', '#FFFFFF')
                c.shadowColor = al(pal.accent2, 0.5)
                c.shadowBlur = 20 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.strokeStyle = faint(x, 0.15)
                c.lineWidth = 1.5 * U
                c.stroke()
                glyph(c, g, nx, y, 40 * U, pal.ink)
                c.restore()
                lift(x, () => text(c, nd, nx + 64 * U, y, { size: 26 * U, weight: 900, color: pal.ink, a: c01(k * 2), maxW: 170 * U }))
            })
        }
        c.restore()
    }
}
function pickMoney(s: string): string {
    if (/银行|贷/.test(s)) return 'building-bank'
    if (/你|我|人/.test(s)) return 'wallet'
    if (/买|消费|购/.test(s)) return 'shopping-cart'
    if (/房|家/.test(s)) return 'home'
    if (/车/.test(s)) return 'car'
    return 'coin'
}

// ── 物件线稿成本拆解 ─────────────────────────────────────────────────

/** 线稿物件：laptop / phone / camera，返回「屏幕」或主体框（给颜色填充用） */
function outline(c: C, kind: string, cx: number, cy: number, s: number, k: number, color: string, lw: number): { x: number; y: number; w: number; h: number } {
    c.save()
    c.strokeStyle = color
    c.lineWidth = lw
    c.lineJoin = 'round'
    c.lineCap = 'round'
    const len = 4000
    c.setLineDash([len * k, len])
    let box = { x: 0, y: 0, w: 0, h: 0 }
    if (kind === 'phone') {
        const w = s * 0.5
        const h = s * 0.95
        c.beginPath()
        c.roundRect(cx - w / 2, cy - h / 2, w, h, s * 0.07)
        c.stroke()
        box = { x: cx - w / 2 + s * 0.03, y: cy - h / 2 + s * 0.08, w: w - s * 0.06, h: h - s * 0.16 }
    } else if (kind === 'camera') {
        const w = s
        const h = s * 0.62
        c.beginPath()
        c.roundRect(cx - w / 2, cy - h / 2 + s * 0.06, w, h, s * 0.06)
        c.moveTo(cx - w * 0.2, cy - h / 2 + s * 0.06)
        c.lineTo(cx - w * 0.12, cy - h / 2 - s * 0.04)
        c.lineTo(cx + w * 0.12, cy - h / 2 - s * 0.04)
        c.lineTo(cx + w * 0.2, cy - h / 2 + s * 0.06)
        c.stroke()
        c.beginPath()
        c.arc(cx, cy + s * 0.06, s * 0.2, 0, Math.PI * 2)
        c.stroke()
        box = { x: cx - w / 2 + s * 0.03, y: cy - h / 2 + s * 0.09, w: w - s * 0.06, h: h - s * 0.06 }
    } else {
        const w = s
        const h = s * 0.6
        c.beginPath()
        c.roundRect(cx - w / 2, cy - h / 2 - s * 0.05, w, h, s * 0.03)
        c.moveTo(cx - w * 0.62, cy + h / 2)
        c.lineTo(cx + w * 0.62, cy + h / 2)
        c.lineTo(cx + w * 0.56, cy + h / 2 + s * 0.06)
        c.lineTo(cx - w * 0.56, cy + h / 2 + s * 0.06)
        c.closePath()
        c.stroke()
        box = { x: cx - w / 2 + s * 0.035, y: cy - h / 2 - s * 0.015, w: w - s * 0.07, h: h - s * 0.07 }
    }
    c.restore()
    return box
}
/** 每段的颜色：第 1 段主色、第 2 段辅色（默认就是原来的橙 / 紫），后两段固定青、黄 */
const partCols = (x: Mx): string[] => [x.pal.accent, x.pal.accent2, '#22B8CF', '#F5A524']
const objectOutline: MvArt = {
    id: 'object-outline-fill',
    uses: ['accent', 'accent2', 'look'],
    still: 4.6,
    sounds: [
        { at: 0.15, sfx: 'swipe-text', gain: -18 },
        { at: 1.4, sfx: 'pop', gain: -18 },
        { at: 1.9, sfx: 'pop', gain: -18 },
        { at: 2.4, sfx: 'pop', gain: -18 },
        { at: 3.0, sfx: 'cash', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const parts = x.list('parts').slice(0, 4)
        const sh = x.list('shares').map(Number)
        const am = plist(x, 'amounts')
        const sum = parts.reduce((s, _, i) => s + (sh[i] || 1), 0)
        const partAt = (i: number): number => 1.4 + i * 0.5
        const totAt = partAt(parts.length) + 0.1
        const W0 = 620
        const H0 = 520
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const cx = w / 2
            const cy = 270 * U
            const s = 380 * U
            const draw = x.k(0.15, 1.1, E.p2io)
            // 线稿：深色卡面白线，浅色卡面（亮画面上用）深线
            const box = outline(c, x.s('object'), cx, cy, s, draw, byLook(x, '#FFFFFF', pal.ink), 4 * U)
            const cols = partCols(x)
            // 按比例一段段填色，每段上方标名字和金额
            let acc = 0
            parts.forEach((p, i) => {
                const k = x.k(partAt(i), 0.4, E.p2io)
                const share = (sh[i] || 1) / sum
                const bx = box.x + box.w * acc
                const bw = box.w * share
                acc += share
                if (k <= 0) return
                const col = cols[i % 4]
                c.save()
                glowAt(c, bx + bw / 2, box.y + box.h / 2, bw, col, 0.3 * k)
                c.fillStyle = al(col, 0.85)
                c.fillRect(bx, box.y + box.h * (1 - k), bw, box.h * k)
                c.restore()
                const ly = 40 * U + (i % 2) * 40 * U
                c.save()
                c.globalAlpha *= k
                line(c, bx + bw / 2, ly + 16 * U, bx + bw / 2, box.y, al(col, 0.8), 1.5 * U)
                lift(x, () => {
                    text(c, p, bx + bw / 2, ly - 10 * U, { size: 15 * U, weight: 900, color: pal.ink, align: 'center', maxW: Math.max(90 * U, bw) })
                    // 金额画在这段颜色的小胶囊里，字按底色挑黑 / 白
                    if (am[i]) chip(x, am[i], bx + bw / 2, ly + 10 * U, { size: 15 * U, weight: 900, align: 'center', bg: col, fg: onColor(col), maxW: Math.max(90 * U, bw) })
                })
                c.restore()
            })
            // 尺寸线 + 总价
            const tk = x.k(totAt, 0.5, E.p2io)
            if (tk > 0) {
                const y = cy + s * 0.42
                const x0 = cx - s * 0.62
                const x1 = cx + s * 0.62
                line(c, cx - (cx - x0) * tk, y, cx + (x1 - cx) * tk, y, al(pal.ink, 0.6), 2 * U)
                line(c, x0, y - 10 * U, x0, y + 10 * U, al(pal.ink, 0.6 * tk), 2 * U)
                line(c, x1, y - 10 * U, x1, y + 10 * U, al(pal.ink, 0.6 * tk), 2 * U)
                const lab = `${x.s('totalLabel')} ${x.s('total')}`
                const lw = measure(c, lab, { size: 20 * U, weight: 900 }) + 30 * U
                c.save()
                about(c, cx, y, lerp(0.6, 1, x.k(totAt + 0.2, 0.35, backOut(2.4))))
                c.globalAlpha *= x.k(totAt + 0.2, 0.3)
                rr(c, cx - lw / 2, y - 20 * U, lw, 40 * U, 20 * U)
                c.fillStyle = '#1B1A21'
                c.fill()
                text(c, lab, cx, y, { size: 20 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃物流追踪 ─────────────────────────────────────────────────────

/** 小货车（车头朝右）；dark = 深色车身（浅色卡面上用） */
function truck(c: C, cx: number, cy: number, s: number, dark = false): void {
    c.save()
    c.fillStyle = dark ? '#4A4952' : '#F4F4F6'
    c.beginPath()
    c.roundRect(cx - s * 0.6, cy - s * 0.5, s * 0.8, s * 0.6, s * 0.06)
    c.fill()
    c.beginPath()
    c.moveTo(cx + s * 0.24, cy - s * 0.32)
    c.lineTo(cx + s * 0.46, cy - s * 0.32)
    c.lineTo(cx + s * 0.62, cy - s * 0.1)
    c.lineTo(cx + s * 0.62, cy + s * 0.1)
    c.lineTo(cx + s * 0.24, cy + s * 0.1)
    c.closePath()
    c.fillStyle = dark ? '#3A3942' : '#E2E2E6'
    c.fill()
    c.fillStyle = '#7CC6FF'
    c.fillRect(cx + s * 0.32, cy - s * 0.26, s * 0.14, s * 0.12)
    c.fillStyle = '#E5484D'
    c.fillRect(cx - s * 0.6, cy - s * 0.04, s * 0.8, s * 0.06)
        ;[-0.36, 0.42].forEach((d) => {
            circ(c, cx + s * d, cy + s * 0.14, s * 0.12, '#26252D')
            circ(c, cx + s * d, cy + s * 0.14, s * 0.05, '#BDBDC4')
        })
    c.restore()
}
const orderTracker: MvArt = {
    id: 'order-tracker',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.8, sfx: 'tick', gain: -16 },
        { at: 1.55, sfx: 'tick', gain: -16 },
        { at: 2.3, sfx: 'tick', gain: -16 },
        { at: 3.0, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const steps = x.list('steps').slice(0, 4)
        const n = Math.max(2, steps.length)
        const stepAt = (i: number): number => 0.8 + i * 0.73
        const doneAt = stepAt(n - 1)
        const W0 = 460
        const H0 = 300
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const done = x.T >= doneAt
            const dk = x.k(doneAt, 0.4, backOut(2.4))
            pane(x, 0, 0, w, H0 * U, 22 * U, { rim: done ? 0.4 * dk : 0 })
            markTile(x, 20 * U, 18 * U, 26 * U, { r: 7 * U })
            text(c, x.s('title') || x.brand, 56 * U, 26 * U, { size: 15 * U, weight: 900, color: pal.ink })
            text(c, x.s('sub'), 56 * U, 44 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5) })
            text(c, done ? x.s('doneLabel') : x.s('etaLabel'), 24 * U, 86 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.55) })
            const eta = done ? x.s('done') : x.T >= stepAt(n - 2) ? x.s('eta2') : x.s('eta1')
            const sw = x.T >= stepAt(n - 2) ? x.k(stepAt(n - 2), 0.35, backOut(2)) : 1
            c.save()
            about(c, 70 * U, 130 * U, done ? lerp(0.7, 1, dk) : lerp(0.8, 1, sw))
            text(c, eta, 24 * U, 132 * U, { size: 60 * U, weight: 900, color: done ? pal.ok : pal.ink })
            c.restore()
            // 进度线 + 货车
            const lx0 = 40 * U
            const lx1 = w - 40 * U
            const ly = 230 * U
            const sx = (i: number): number => lerp(lx0, lx1, i / (n - 1))
            let prog = 0
            for (let i = 1; i < n; i++) prog += x.k(stepAt(i - 1), stepAt(i) - stepAt(i - 1), E.p2io)
            prog = prog / (n - 1)
            line(c, lx0, ly, lx1, ly, faint(x, 0.12), 4 * U)
            line(c, lx0, ly, lerp(lx0, lx1, prog), ly, done ? pal.ok : pal.accent, 4 * U)
            steps.forEach((s, i) => {
                const on = x.T >= stepAt(i) - (i === 0 ? 0.6 : 0)
                if (on && i <= Math.round(prog * (n - 1))) okDot(x, sx(i), ly, 10 * U, x.k(stepAt(i) - (i === 0 ? 0.6 : 0), 0.3), done ? pal.ok : pal.accent)
                else circ(c, sx(i), ly, 7 * U, byLook(x, '#3A3942', '#CFCDC8'))
                text(c, s, sx(i), ly + 28 * U, { size: 13 * U, weight: 800, color: i === n - 1 && done ? pal.ok : al(pal.ink, on ? 0.85 : 0.45), align: 'center' })
            })
            const bob = Math.sin(x.t * 18) * 1.2 * U * (done ? 0 : 1)
            // 车头（cx + 0.62 s）离卡片右边描边至少 14U（原来送达时压在描边上）
            truck(c, Math.min(lerp(lx0, lx1, prog) + 6 * U, w - 14 * U - 0.62 * 52 * U), ly - 30 * U + bob, 52 * U, !pal.dark)
        }
        c.restore()
    }
}

// ── 组织架构新成员 ───────────────────────────────────────────────────

const orgChart: MvArt = {
    id: 'org-chart',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'pop', gain: -18 },
        { at: 1.6, sfx: 'whoosh-down', gain: -14 },
        { at: 2.6, sfx: 'thud', gain: -14 },
        { at: 3.0, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const teams = x.list('teams').slice(0, 3)
        const n = Math.max(1, teams.length)
        const under = Math.min(n, Math.max(1, Math.round(x.n('under', 1)))) - 1
        const W0 = 560
        const H0 = 400
        const TW = 150
        const TH = 110
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const lx = w / 2
            const lk = x.k(0.05, 0.4, backOut(2))
            c.save()
            about(c, lx, 44 * U, lerp(0.5, 1, lk))
            pane(x, lx - 130 * U, 14 * U, 260 * U, 60 * U, 16 * U)
            markTile(x, lx - 114 * U, 26 * U, 36 * U, { r: 18 * U })
            text(c, x.s('lead') || x.brand, lx - 66 * U, 36 * U, { size: 17 * U, weight: 900, color: pal.ink })
            text(c, x.s('leadRole'), lx - 66 * U, 56 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.55) })
            c.restore()
            const tx = (i: number): number => w / 2 + (i - (n - 1) / 2) * (TW + 30) * U
            const ty = 140 * U
            const ck = x.k(0.5, 0.4, E.p2io)
            if (ck > 0) {
                line(c, lx, 74 * U, lx, 74 * U + 30 * U * ck, faint(x, 0.25), 2 * U)
                line(c, tx(0), 104 * U, tx(n - 1), 104 * U, faint(x, 0.25 * ck), 2 * U)
            }
            teams.forEach((tm, i) => {
                const k = x.k(0.6 + i * 0.1, 0.4, backOut(1.8))
                if (k <= 0) return
                const cx = tx(i)
                line(c, cx, 104 * U, cx, ty, faint(x, 0.25), 2 * U)
                c.save()
                about(c, cx, ty + TH * U / 2, lerp(0.5, 1, k))
                pane(x, cx - TW * U / 2, ty, TW * U, TH * U, 16 * U)
                circ(c, cx, ty + 28 * U, 16 * U, faint(x, 0.08))
                glyph(c, ['pencil', 'layout-grid', 'trending-up'][i % 3], cx, ty + 28 * U, 15 * U, al(pal.ink, 0.8))
                text(c, tm, cx, ty + 62 * U, { size: 17 * U, weight: 900, color: pal.ink, align: 'center' })
                for (let a = 0; a < 3; a++) circ(c, cx - 14 * U + a * 14 * U, ty + 88 * U, 7 * U, ['#7C5CFF', '#14B8A6', '#F59E0B'][(a + i) % 3])
                c.restore()
                // 新成员格子位置（其他团队是灰色空位）
                const sy = ty + TH * U + 30 * U
                if (i !== under) {
                    c.save()
                    c.globalAlpha *= x.k(1.2, 0.4) * 0.6
                    rr(c, cx - TW * U / 2 + 10 * U, sy, TW * U - 20 * U, TH * U, 14 * U)
                    c.fillStyle = faint(x, 0.05)
                    c.fill()
                    circ(c, cx, sy + 36 * U, 14 * U, faint(x, 0.08))
                    c.restore()
                }
            })
            // 新成员：从上面落进来，落定后亮绿边
            const hk = x.k(1.6, 0.6, E.p3io)
            if (hk > 0) {
                const cx = tx(under)
                const sy = ty + TH * U + 30 * U
                const land = x.k(2.6, 0.35)
                line(c, cx, ty + TH * U, cx, ty + TH * U + 30 * U * c01(land * 2), al(pal.ok, 0.8), 2 * U)
                const y = lerp(sy - 120 * U, sy, hk) - (1 - land) * 10 * U
                c.save()
                about(c, cx, y + TH * U / 2, 1 + 0.06 * (1 - land), (1 - land) * -0.05)
                c.globalAlpha *= c01(hk * 2)
                pane(x, cx - TW * U / 2 + 10 * U, y, TW * U - 20 * U, TH * U, 14 * U, { halo: 0.5 * (1 - land) })
                if (land > 0) {
                    rr(c, cx - TW * U / 2 + 10 * U, y, TW * U - 20 * U, TH * U, 14 * U)
                    c.strokeStyle = al(pal.ok, land)
                    c.lineWidth = 2.5 * U
                    c.stroke()
                }
                circ(c, cx, y + 34 * U, 16 * U, pal.accent)
                glyph(c, 'user', cx, y + 34 * U, 16 * U, '#FFFFFF')
                text(c, x.s('hire'), cx, y + 68 * U, { size: 15 * U, weight: 900, color: pal.ink, align: 'center', maxW: TW * U - 36 * U })
                const gk = x.k(3.0, 0.35, backOut(2.4))
                if (gk > 0) {
                    c.save()
                    about(c, cx, y + 92 * U, gk)
                    chip(x, x.s('hireTag'), cx, y + 92 * U, { size: 11 * U, align: 'center', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                    c.restore()
                }
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃支付成功 ─────────────────────────────────────────────────────

const paymentSuccess: MvArt = {
    id: 'payment-success',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.4, sfx: 'keyboard', gain: -18 },
        { at: 1.4, sfx: 'keyboard', gain: -18 },
        { at: 2.3, sfx: 'mouse-click', gain: -12 },
        { at: 2.9, sfx: 'success', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const cur = x.s('currency')
        const amt = `${cur}${x.s('amount')}`
        const numAt = [0.4, 1.3]
        const expAt = [1.4, 1.8]
        const cvcAt = [1.85, 2.15]
        const payAt = 2.3
        const okAt = 2.9
        const W0 = 480
        const H0 = 400
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            markTile(x, 20 * U, 18 * U, 30 * U, { r: 8 * U })
            text(c, x.s('merchant') || x.brand, 62 * U, 28 * U, { size: 16 * U, weight: 900, color: pal.ink })
            text(c, x.s('item'), 62 * U, 48 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5) })
            text(c, amt, w - 22 * U, 36 * U, { size: 20 * U, weight: 900, kind: 'num', color: pal.ink, align: 'right' })
            const ok = x.k(okAt, 0.45, E.p2io)
            c.save()
            c.globalAlpha *= 1 - ok
            const field = (lab: string, val: string, bx: number, by: number, bw: number, at: number[], dots = false): void => {
                text(c, lab, bx, by, { size: 12 * U, weight: 700, color: al(pal.ink, 0.5) })
                const act = x.T >= at[0] - 0.1 && x.T < at[1] + 0.1
                rr(c, bx, by + 12 * U, bw, 44 * U, 10 * U)
                c.fillStyle = faint(x, 0.05)
                c.fill()
                c.strokeStyle = act ? pal.accent : faint(x, 0.1)
                c.lineWidth = (act ? 2 : 1) * U
                c.stroke()
                const k = x.k(at[0], at[1] - at[0], E.lin)
                const s = dots ? '•'.repeat(Math.round(3 * k)) : typed(val, k)
                const tw = text(c, s, bx + 14 * U, by + 34 * U, { size: 16 * U, weight: 800, kind: 'mono', color: pal.ink })
                if (act) caret(x, bx + 17 * U + tw, by + 34 * U, 18 * U)
            }
            field(x.s('cardLabel'), x.s('number'), 20 * U, 86 * U, w - 40 * U, numAt)
            rr(c, w - 64 * U, 106 * U, 32 * U, 22 * U, 4 * U)
            c.fillStyle = faint(x, 0.15)
            c.fill()
            const hw = (w - 52 * U) / 2
            field(x.s('expiryLabel'), x.s('expiry'), 20 * U, 166 * U, hw, expAt)
            field(x.s('cvcLabel'), '', 32 * U + hw, 166 * U, hw, cvcAt, true)
            const by = h - 50 * U
            const pr = pressAt(x, payAt - 0.1)
            const busy = x.T >= payAt
            c.save()
            about(c, w / 2, by, 1 - 0.05 * pr)
            rr(c, 20 * U, by - 24 * U, w - 40 * U, 48 * U, 12 * U)
            c.fillStyle = pal.accent
            c.fill()
            if (busy) spin(x, w / 2, by, 10 * U, '#FFFFFF')
            else {
                glyph(c, 'lock', w / 2 - 70 * U, by, 14 * U, '#FFFFFF')
                text(c, `${x.s('pay')} ${amt}`, w / 2 + 8 * U, by, { size: 17 * U, weight: 900, color: '#FFFFFF', align: 'center' })
            }
            c.restore()
            c.restore()
            if (ok > 0) {
                const cy = h * 0.46
                const rk = x.k(okAt, 0.8)
                if (rk < 1) {
                    c.beginPath()
                    c.arc(w / 2, cy, lerp(44, 100, rk) * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.ok, 1 - rk)
                    c.lineWidth = 3 * U
                    c.stroke()
                }
                glowAt(c, w / 2, cy, 110 * U, pal.ok, 0.5 * ok)
                okDot(x, w / 2, cy, 44 * U, x.k(okAt + 0.05, 0.4))
                text(c, x.s('success'), w / 2, cy + 74 * U, { size: 17 * U, weight: 900, color: pal.ok, align: 'center', a: ok })
                text(c, amt, w / 2, cy + 118 * U, { size: 40 * U, weight: 900, kind: 'num', color: pal.ink, align: 'center', a: x.k(okAt + 0.3, 0.4) })
            }
            if (x.T < payAt + 0.3) {
                // 光标从有效期那行下面进来按「支付」（按在按钮上半截，不出卡）
                const cp = cursorPath([[1.6, w * 0.82, by - 62 * U], [payAt - 0.1, w * 0.58, by - 6 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(1.6, 0.3) * (1 - x.k(payAt + 0.1, 0.2)), size: 46 })
            }
        }
        c.restore()
    }
}

// ── 玻璃降价提醒 ─────────────────────────────────────────────────────

const priceDrop: MvArt = {
    id: 'price-drop-alert',
    uses: ['accent', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'swipe-text', gain: -18 },
        { at: 1.9, sfx: 'whoosh-down', gain: -14 },
        { at: 2.6, sfx: 'notify', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const cur = x.s('currency')
        const was = Number(x.s('was')) || 899
        const now = Number(x.s('now')) || 599
        const pct = Math.round((1 - now / was) * 100)
        const dropAt = 1.9
        const alertAt = 2.6
        const W0 = 520
        const H0 = 400
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0.7 }) > 0) {
            const w = W0 * U
            const top = 90 * U
            const h = H0 * U - top
            pane(x, 0, top, w, h, 22 * U)
            c.save()
            about(c, 46 * U, top + 40 * U, 1)
            // 浅色卡面：白耳机垫一块深色小方块（不然白卡上看不见）
            if (!pal.dark && !x.pic('img')) {
                rr(c, 22 * U, top + 16 * U, 48 * U, 48 * U, 12 * U)
                c.fillStyle = '#2A2930'
                c.fill()
            }
            productPic(x, 'img', 46 * U, top + 40 * U, 44 * U, (cc, a, b, s) => headphones(cc, a, b, s))
            c.restore()
            text(c, x.s('product'), 82 * U, top + 32 * U, { size: 17 * U, weight: 900, color: pal.ink })
            text(c, x.s('chartLabel'), 82 * U, top + 52 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5) })
            const dk = x.k(dropAt, 0.5, E.p3io)
            const pv = lerp(was, now, dk)
            if (dk > 0) text(c, money(cur, was), w - 22 * U, top + 24 * U, { size: 12 * U, weight: 700, kind: 'num', color: al(pal.ink, 0.45), align: 'right' })
            text(c, money(cur, pv), w - 22 * U, top + 48 * U, { size: 24 * U, weight: 900, kind: 'num', color: dk > 0.5 ? pal.ok : pal.ink, align: 'right' })
            // 30 天走势：一路平着，最后一下掉下去
            const gx0 = 22 * U
            const gx1 = w - 30 * U
            const gy0 = top + 100 * U
            const gy1 = top + h - 24 * U
            const r = x.rand(13)
            const pts: Array<[number, number]> = []
            const N = 30
            for (let i = 0; i <= N; i++) {
                const v = i < N ? 0.15 + r() * 0.1 : lerp(0.15, 0.85, dk)
                pts.push([lerp(gx0, gx1, i / N), lerp(gy0, gy1, v)])
            }
            const grow = x.k(0.5, 1.2, E.p2io)
            const shown = Math.max(1, Math.round((N - 1) * grow)) + (dk > 0 ? 1 : 0)
            text(c, money(cur, was), gx0, gy0 - 14 * U, { size: 11 * U, weight: 700, kind: 'num', color: al(pal.ink, 0.4) })
            c.setLineDash([4 * U, 4 * U])
            line(c, gx0, pts[0][1], gx1, pts[0][1], faint(x, 0.12), 1 * U)
            c.setLineDash([])
            const seg = pts.slice(0, shown + 1)
            c.beginPath()
            c.moveTo(seg[0][0], gy1)
            seg.forEach(([px, py]) => c.lineTo(px, py))
            c.lineTo(seg[seg.length - 1][0], gy1)
            c.closePath()
            const g = c.createLinearGradient(0, gy0, 0, gy1)
            g.addColorStop(0, al(pal.accent, 0.45))
            g.addColorStop(1, al(pal.accent, 0.05))
            c.fillStyle = g
            c.fill()
            c.beginPath()
            seg.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
            c.strokeStyle = pal.accent
            c.lineWidth = 2.5 * U
            c.stroke()
            const tip = seg[seg.length - 1]
            circ(c, tip[0], tip[1], 5 * U, dk > 0.5 ? pal.ok : byLook(x, '#FFFFFF', pal.accent))
            if (dk > 0.6) chip(x, `↓ ${pct}%`, tip[0] - 12 * U, tip[1], { size: 12 * U, align: 'right', bg: pal.ok, fg: '#FFFFFF', a: x.k(dropAt + 0.3, 0.3) })
            // 通知：从上面滑下来
            const ak = x.k(alertAt, 0.45, backOut(1.6))
            if (ak > 0) {
                const ay = lerp(-40 * U, 6 * U, ak)
                c.save()
                c.globalAlpha *= c01(ak * 2)
                pane(x, 0, ay, w, 72 * U, 18 * U, { tone: pal.dark ? 'ink' : 'light' })
                rr(c, 16 * U, ay + 16 * U, 40 * U, 40 * U, 10 * U)
                c.fillStyle = pal.accent
                c.fill()
                glyph(c, 'tag', 36 * U, ay + 36 * U, 18 * U, '#FFFFFF')
                text(c, x.s('alertTitle'), 68 * U, ay + 26 * U, { size: 16 * U, weight: 900, color: pal.ink })
                text(c, x.s('alertTime'), w - 18 * U, ay + 26 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5), align: 'right' })
                const body = x.s('alertBody') || `${x.s('product')}现在只要 ${money(cur, now)}`
                text(c, body, 68 * U, ay + 50 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.8), maxW: w - 90 * U })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 降价价签卡 ───────────────────────────────────────────────────────

const priceTag: MvArt = {
    id: 'price-tag',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'number-roll', gain: -16 },
        { at: 1.7, sfx: 'stamp', gain: -14 },
        { at: 2.2, sfx: 'pop', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const cur = x.s('currency')
        const was = x.n('was', 49)
        const now = x.n('now', 19)
        const feats = plist(x, 'features').slice(0, 3)
        const save = x.s('save') || `省 ${Math.round((1 - now / Math.max(1, was)) * 100)}%`
        const W0 = 460
        const H0 = 170 + feats.length * 34 + 20
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 22 * U)
            markTile(x, 22 * U, 20 * U, 26 * U, { r: 7 * U })
            text(c, x.s('plan'), 58 * U, 26 * U, { size: 21 * U, weight: 900, color: pal.ink, maxW: w - 58 * U - 170 * U })
            text(c, x.brand, 58 * U, 48 * U, { size: 15 * U, weight: 600, color: al(pal.ink, 0.5), maxW: w - 58 * U - 170 * U })
            const dk = x.k(0.5, 1.1, E.p3io)
            const v = Math.round(lerp(was, now, dk))
            const hot = dk >= 1
            const cw = text(c, cur, 24 * U, 112 * U, { size: 30 * U, weight: 900, kind: 'num', color: hot ? pal.accent : pal.ink })
            const vw = text(c, String(v), 26 * U + cw, 112 * U, { size: 72 * U, weight: 900, kind: 'num', color: hot ? pal.accent : pal.ink })
            const ox = 40 * U + cw + vw
            const ow = text(c, `${cur}${Math.round(was)}`, ox, 98 * U, { size: 18 * U, weight: 800, kind: 'num', color: al(pal.ink, 0.5) })
            const sk = x.k(1.2, 0.3, E.p2io)
            if (sk > 0) line(c, ox - 2 * U, 98 * U, ox - 2 * U + (ow + 4 * U) * sk, 98 * U, '#FF6A6A', 2.5 * U)
            text(c, x.s('period'), ox, 124 * U, { size: 17 * U, weight: 600, color: al(pal.ink, 0.5), maxW: Math.max(60 * U, w - ox - 16 * U) })
            const bk = x.k(1.7, 0.4, backOut(2.4))
            if (bk > 0) {
                c.save()
                about(c, w - 70 * U, 34 * U, lerp(1.6, 1, c01(bk)), (1 - c01(bk)) * 0.3)
                c.globalAlpha *= c01(bk * 2)
                chip(x, save, w - 20 * U, 34 * U, { size: 20 * U, align: 'right', bg: pal.accent, fg: '#FFFFFF', maxW: 160 * U })
                c.restore()
            }
            feats.forEach((f, i) => {
                const fk = x.k(2.2 + i * 0.15, 0.3)
                if (fk <= 0) return
                const y = 170 * U + i * 34 * U
                c.save()
                c.globalAlpha *= fk
                okDot(x, 34 * U, y, 9 * U, fk, pal.accent)
                text(c, f, 52 * U, y, { size: 21 * U, weight: 700, color: al(pal.ink, 0.85), maxW: w - 72 * U })
                c.restore()
            })
        }
        c.restore()
    }
}

// ── 价格月付年付切换 ─────────────────────────────────────────────────

const pricingToggle: MvArt = {
    id: 'pricing-toggle',
    uses: ['accent', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'toggle', gain: -12 },
        { at: 1.05, sfx: 'number-roll', gain: -18 },
        { at: 1.9, sfx: 'whoosh-up', gain: -16 },
        { at: 2.2, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const plans = x.list('plans').slice(0, 3)
        const notes = x.list('notes')
        const mo = x.list('monthly').map(Number)
        const yr = x.list('yearly').map(Number)
        const cur = x.s('currency')
        const pick = Math.min(plans.length - 1, Math.max(0, Math.round(x.n('pick', 2)) - 1))
        const togAt = 1.0
        const liftAt = 1.9
        const wide = !x.P
        const RH = 92
        const W0 = wide ? 520 : 420
        const H0 = 70 + plans.length * (RH + 12)
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            // 开关
            const tk = x.k(togAt, 0.35, E.p2io)
            const lw = measure(c, x.s('leftLabel'), { size: 14 * U, weight: 900 }) + 36 * U
            const rw = measure(c, x.s('rightLabel'), { size: 14 * U, weight: 900 }) + 36 * U
            rr(c, 0, 8 * U, lw + rw + 8 * U, 42 * U, 21 * U)
            c.fillStyle = '#1B1A21'
            c.fill()
            rr(c, 4 * U + lerp(0, lw, tk), 12 * U, lerp(lw, rw, tk), 34 * U, 17 * U)
            c.fillStyle = '#FFFFFF'
            c.fill()
            // 开关底一直是深色：没选中的那边用浅字
            const offInk = byLook(x, al(pal.ink, 0.7), 'rgba(255,255,255,0.72)')
            text(c, x.s('leftLabel'), 4 * U + lw / 2, 29 * U, { size: 14 * U, weight: 900, color: tk < 0.5 ? '#17161C' : offInk, align: 'center' })
            text(c, x.s('rightLabel'), 4 * U + lw + rw / 2, 29 * U, { size: 14 * U, weight: 900, color: tk >= 0.5 ? '#17161C' : offInk, align: 'center' })
            const sk = x.k(togAt + 0.3, 0.35, backOut(2.4))
            if (sk > 0) {
                c.save()
                about(c, lw + rw + 60 * U, 29 * U, sk)
                chip(x, x.s('save'), lw + rw + 20 * U, 29 * U, { size: 13 * U, icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                c.restore()
            }
            const nk = x.k(togAt, 0.6, E.p2)
            plans.forEach((p, i) => {
                const y = 70 * U + i * (RH + 12) * U
                const hero = i === pick
                const lk = hero ? x.k(liftAt, 0.45, backOut(1.6)) : 0
                const dim = !hero && x.T >= liftAt ? 0.4 * x.k(liftAt, 0.4) : 0
                c.save()
                // 没选中的两档压暗。深色卡面：整档连卡面一起压透明（原样）。
                // 浅色卡面：半透明的白面盖不住 pane 底下的投影黑块，所以卡面照常不透明、投影跟着变淡，只压卡里的字、圆点、价格
                if (pal.dark) c.globalAlpha *= 1 - dim
                about(c, w / 2, y + RH * U / 2, 1 + 0.04 * lk)
                pane(x, 0, y, w, RH * U, 18 * U, { rim: lk, halo: 0.6 * lk, shadow: pal.dark ? 1 : 1 - dim })
                if (!pal.dark) c.globalAlpha *= 1 - dim * 0.75
                if (lk > 0) {
                    rr(c, 0, y, w, RH * U, 18 * U)
                    c.strokeStyle = al(pal.accent, lk)
                    c.lineWidth = 2.5 * U
                    c.stroke()
                }
                circ(c, 32 * U, y + RH * U / 2, 10 * U, lk > 0.5 ? pal.accent : faint(x, 0.1))
                if (lk > 0.5) circ(c, 32 * U, y + RH * U / 2, 4 * U, '#FFFFFF')
                text(c, p, 54 * U, y + 36 * U, { size: 20 * U, weight: 900, color: pal.ink })
                text(c, notes[i] ?? '', 54 * U, y + 60 * U, { size: 13 * U, weight: 600, color: al(pal.ink, 0.5) })
                const v = Math.round(lerp(mo[i] || 0, yr[i] || 0, nk))
                const right = wide ? w - 110 * U : w - 24 * U
                const pw = text(c, x.s('per'), right, y + 42 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.55), align: 'right' })
                const vw = text(c, String(v), right - pw - 4 * U, y + 38 * U, { size: 36 * U, weight: 900, kind: 'num', color: pal.ink, align: 'right' })
                text(c, cur, right - pw - vw - 6 * U, y + 32 * U, { size: 18 * U, weight: 900, kind: 'num', color: pal.ink, align: 'right' })
                text(c, tk >= 0.5 ? x.s('billedYearly') : x.s('billedMonthly'), right, y + 68 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5), align: 'right' })
                if (wide) chip(x, x.s('cta'), w - 20 * U, y + RH * U / 2, { size: 13 * U, align: 'right', bg: hero ? pal.accent : faint(x, 0.1), fg: hero ? '#FFFFFF' : byLook(x, '#FFFFFF', pal.ink), maxW: 90 * U })
                c.restore()
                if (hero && lk > 0) {
                    c.save()
                    about(c, 80 * U, y, lk)
                    chip(x, x.s('badge'), 40 * U, y, { size: 12 * U, icon: 'star', bg: pal.accent, fg: '#FFFFFF' })
                    c.restore()
                }
            })
            if (x.T < togAt + 0.3) {
                const cp = cursorPath([[0.3, w * 0.6, H0 * U * 0.6], [togAt - 0.1, 4 * U + lw + rw / 2, 34 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.3, 0.3) * (1 - x.k(togAt + 0.1, 0.2)) })
            }
        }
        c.restore()
    }
}

// ── 更多自带产品插画 ─────────────────────────────────────────────────

function cameraArt(c: C, cx: number, cy: number, s: number): void {
    c.save()
    c.fillStyle = '#1E1E22'
    c.beginPath()
    c.roundRect(cx - s * 0.42, cy - s * 0.2, s * 0.84, s * 0.48, s * 0.06)
    c.fill()
    c.beginPath()
    c.roundRect(cx - s * 0.16, cy - s * 0.3, s * 0.28, s * 0.12, s * 0.03)
    c.fill()
    const g = c.createRadialGradient(cx + s * 0.06, cy + s * 0.02, s * 0.02, cx + s * 0.06, cy + s * 0.04, s * 0.22)
    g.addColorStop(0, '#5A6B8C')
    g.addColorStop(0.5, '#16161A')
    g.addColorStop(1, '#2A2A30')
    circ(c, cx + s * 0.06, cy + s * 0.04, s * 0.22, '#3A3A42')
    circ(c, cx + s * 0.06, cy + s * 0.04, s * 0.17, g)
    c.fillStyle = '#E5484D'
    c.fillRect(cx - s * 0.34, cy - s * 0.14, s * 0.06, s * 0.03)
    c.restore()
}
function micArt(c: C, cx: number, cy: number, s: number): void {
    c.save()
    const g = c.createLinearGradient(cx - s * 0.14, 0, cx + s * 0.14, 0)
    g.addColorStop(0, '#6E6E78')
    g.addColorStop(0.5, '#D8D8DE')
    g.addColorStop(1, '#5A5A63')
    c.fillStyle = g
    c.beginPath()
    c.roundRect(cx - s * 0.14, cy - s * 0.42, s * 0.28, s * 0.46, s * 0.14)
    c.fill()
    c.strokeStyle = 'rgba(0,0,0,0.25)'
    c.lineWidth = s * 0.012
    for (let i = 0; i < 6; i++) line(c, cx - s * 0.12, cy - s * 0.34 + i * s * 0.05, cx + s * 0.12, cy - s * 0.34 + i * s * 0.05, 'rgba(0,0,0,0.25)', s * 0.012)
    c.fillStyle = '#2A2A30'
    c.fillRect(cx - s * 0.03, cy + s * 0.04, s * 0.06, s * 0.3)
    c.beginPath()
    c.ellipse(cx, cy + s * 0.36, s * 0.18, s * 0.05, 0, 0, Math.PI * 2)
    c.fill()
    c.restore()
}
function keyboardArt(c: C, cx: number, cy: number, s: number): void {
    c.save()
    c.fillStyle = '#1C1C21'
    c.beginPath()
    c.roundRect(cx - s * 0.46, cy - s * 0.16, s * 0.92, s * 0.32, s * 0.04)
    c.fill()
    for (let r = 0; r < 3; r++) for (let k = 0; k < 10; k++) {
        c.fillStyle = r === 2 && k > 2 && k < 7 ? '#3A3A44' : '#2E2E36'
        c.fillRect(cx - s * 0.42 + k * s * 0.084, cy - s * 0.12 + r * s * 0.085, s * 0.07, s * 0.07)
    }
    c.restore()
}
function bulbArt(c: C, cx: number, cy: number, s: number, lit: number): void {
    c.save()
    if (lit > 0) glowAt(c, cx, cy - s * 0.1, s * 0.9, '#FFC46B', 0.8 * lit)
    const g = c.createRadialGradient(cx - s * 0.08, cy - s * 0.18, s * 0.02, cx, cy - s * 0.08, s * 0.34)
    g.addColorStop(0, lit > 0 ? `rgba(255,250,220,${0.6 + 0.4 * lit})` : 'rgba(120,130,150,0.7)')
    g.addColorStop(1, lit > 0 ? `rgba(255,170,60,${0.5 + 0.5 * lit})` : 'rgba(40,44,54,0.9)')
    c.beginPath()
    c.arc(cx, cy - s * 0.1, s * 0.3, Math.PI * 0.8, Math.PI * 2.2)
    c.lineTo(cx + s * 0.12, cy + s * 0.22)
    c.lineTo(cx - s * 0.12, cy + s * 0.22)
    c.closePath()
    c.fillStyle = g
    c.fill()
    c.strokeStyle = 'rgba(255,255,255,0.35)'
    c.lineWidth = s * 0.012
    c.stroke()
    c.beginPath()
    c.moveTo(cx - s * 0.06, cy + s * 0.16)
    c.lineTo(cx - s * 0.04, cy - s * 0.06)
    c.lineTo(cx + s * 0.04, cy - s * 0.06)
    c.lineTo(cx + s * 0.06, cy + s * 0.16)
    c.strokeStyle = lit > 0 ? '#FFF3C4' : 'rgba(200,200,210,0.5)'
    c.lineWidth = s * 0.015
    c.stroke()
    for (let i = 0; i < 4; i++) {
        c.fillStyle = i % 2 ? '#8E8E96' : '#B8B8C0'
        c.fillRect(cx - s * 0.12, cy + s * 0.22 + i * s * 0.04, s * 0.24, s * 0.04)
    }
    c.fillStyle = '#4A4A52'
    c.beginPath()
    c.roundRect(cx - s * 0.06, cy + s * 0.38, s * 0.12, s * 0.06, s * 0.03)
    c.fill()
    c.restore()
}
function vaseArt(c: C, cx: number, cy: number, s: number, brass: boolean): void {
    c.save()
    const g = c.createLinearGradient(cx - s * 0.25, 0, cx + s * 0.25, 0)
    if (brass) {
        g.addColorStop(0, '#6B3A14')
        g.addColorStop(0.45, '#E0A060')
        g.addColorStop(1, '#5A2E10')
    } else {
        g.addColorStop(0, '#D8D8D4')
        g.addColorStop(0.45, '#FFFFFF')
        g.addColorStop(1, '#CFCFCB')
    }
    c.beginPath()
    if (brass) {
        c.moveTo(cx - s * 0.08, cy - s * 0.42)
        c.lineTo(cx + s * 0.08, cy - s * 0.42)
        c.bezierCurveTo(cx + s * 0.05, cy - s * 0.2, cx + s * 0.24, cy - s * 0.05, cx + s * 0.18, cy + s * 0.2)
        c.bezierCurveTo(cx + s * 0.14, cy + s * 0.34, cx + s * 0.08, cy + s * 0.36, cx + s * 0.12, cy + s * 0.42)
        c.lineTo(cx - s * 0.12, cy + s * 0.42)
        c.bezierCurveTo(cx - s * 0.08, cy + s * 0.36, cx - s * 0.14, cy + s * 0.34, cx - s * 0.18, cy + s * 0.2)
        c.bezierCurveTo(cx - s * 0.24, cy - s * 0.05, cx - s * 0.05, cy - s * 0.2, cx - s * 0.08, cy - s * 0.42)
    } else {
        c.moveTo(cx - s * 0.12, cy - s * 0.36)
        c.lineTo(cx + s * 0.12, cy - s * 0.36)
        c.bezierCurveTo(cx + s * 0.14, cy - s * 0.24, cx + s * 0.3, cy - s * 0.2, cx + s * 0.28, cy + s * 0.08)
        c.bezierCurveTo(cx + s * 0.26, cy + s * 0.3, cx + s * 0.2, cy + s * 0.38, cx + s * 0.16, cy + s * 0.4)
        c.lineTo(cx - s * 0.16, cy + s * 0.4)
        c.bezierCurveTo(cx - s * 0.2, cy + s * 0.38, cx - s * 0.26, cy + s * 0.3, cx - s * 0.28, cy + s * 0.08)
        c.bezierCurveTo(cx - s * 0.3, cy - s * 0.2, cx - s * 0.14, cy - s * 0.24, cx - s * 0.12, cy - s * 0.36)
    }
    c.closePath()
    c.fillStyle = g
    c.shadowColor = 'rgba(0,0,0,0.3)'
    c.shadowBlur = s * 0.08
    c.fill()
    c.restore()
}
const BUILTIN: Array<(c: C, cx: number, cy: number, s: number) => void> = [cameraArt, (c, a, b, s) => headphones(c, a, b, s), micArt, keyboardArt]

// ── 产品抠图依次落位 ─────────────────────────────────────────────────

const cutoutDrop: MvArt = {
    id: 'product-cutout-drop',
    uses: ['accent', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.6,
    sounds: [
        { at: 0.1, sfx: 'thud', gain: -14 },
        { at: 0.7, sfx: 'pop', gain: -16 },
        { at: 1.1, sfx: 'pop', gain: -16 },
        { at: 1.5, sfx: 'pop', gain: -16 },
        { at: 2.0, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = x.list('items')
        const pics = items.map((p) => motionPicture(p))
        const labs = x.list('labels')
        const n = Math.min(5, Math.max(2, items.length || labs.length || 4))
        const at = (i: number): number => (i === 0 ? 0.1 : 0.7 + (i - 1) * 0.4)
        const W0 = 640
        const H0 = 420
        // 主角在中间大格，其余围在左右上下
        const slots: Array<[number, number, number]> = [[320, 210, 200], [130, 120, 120], [510, 110, 120], [510, 300, 120], [130, 310, 120]]
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            for (let i = 0; i < n; i++) {
                const [sx, sy, ss] = slots[i]
                const k = x.k(at(i), 0.45, E.p3i)
                if (k <= 0) continue
                const land = x.k(at(i) + 0.45, 0.3, backOut(2.4))
                const cx = sx * U
                // 从格子上方 80U 落下（原来从卡外 -200U 掉进来，横屏时会从画面顶上外面出现）：边落边显形、从大一点缩到原大
                // 上排格子落下的距离按离卡顶的空间收（算上 1.18 倍起始放大），落下时上沿不出卡顶；主角格还是 80U
                const drop = Math.min(80, sy - ss * 0.59 - 6)
                const cy = lerp(sy - drop, sy, k) * U
                const s = ss * U
                c.save()
                c.globalAlpha *= c01(k * 2.5)
                about(c, cx, cy, (1 + 0.08 * Math.sin(Math.PI * land) * (k >= 1 ? 1 : 0)) * lerp(1.18, 1, k), (1 - k) * (i % 2 ? 0.2 : -0.2))
                rr(c, cx - s / 2, cy - s / 2, s, s, 22 * U)
                c.fillStyle = '#F6F5F2'
                c.shadowColor = 'rgba(0,0,0,0.35)'
                c.shadowBlur = 24 * U
                c.shadowOffsetY = 8 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.shadowOffsetY = 0
                // 给了抠图路径就画抠图（读不到的那格照旧画自带插画）
                drawPic(x, pics[i] ?? null, cx, cy, s * 0.78, BUILTIN[i % BUILTIN.length])
                if (i === 0 && x.s('heroTag')) chip(x, x.s('heroTag'), cx - s / 2 + 12 * U, cy - s / 2 + 18 * U, { size: 12 * U, bg: pal.accent, fg: '#FFFFFF', a: land })
                c.restore()
                const lab = labs[i]
                if (lab && land > 0) chip(x, lab, cx, sy * U + s / 2 + 18 * U, { size: 13 * U, align: 'center', dot: pal.accent, bg: '#FFFFFF', fg: '#17161C', a: land })
            }
        }
        c.restore()
    }
}

// ── 产品光环大数字 ───────────────────────────────────────────────────

const productHalo: MvArt = {
    id: 'product-halo',
    uses: ['accent', 'look'],
    still: 4.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.8, sfx: 'swipe-text', gain: -16 },
        { at: 1.6, sfx: 'number-roll', gain: -14 },
        { at: 3.4, sfx: 'electric-charge', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const raw = x.s('value')
        const num = Number(raw.replace(/[^\d.]/g, '')) || 0
        const pre = (/^[^\d]*/.exec(raw)?.[0]) ?? ''
        const litAt = 3.4
        const W0 = 720
        const H0 = 300
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const cx = 150 * U
            const cy = 150 * U
            const R = 120 * U
            const rk = x.k(0.05, 1.0, E.p2io)
            c.beginPath()
            c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * rk)
            c.strokeStyle = pal.accent
            c.lineWidth = 6 * U
            c.shadowColor = al(pal.accent, 0.9)
            c.shadowBlur = 20 * U
            c.stroke()
            c.shadowColor = 'rgba(0,0,0,0)'
            circ(c, cx, cy, R - 8 * U, 'rgba(20,20,26,0.55)')
            const lit = x.k(litAt, 0.4)
            const flick = lit > 0 && lit < 1 ? (Math.sin(x.t * 60) > 0 ? 1 : 0.4) : lit
            c.save()
            c.beginPath()
            c.arc(cx, cy, R - 8 * U, 0, Math.PI * 2)
            c.clip()
            const pic = x.pic('image')
            if (pic) productPic(x, 'image', cx, cy, R * 1.5, () => { })
            else bulbArt(c, cx, cy, R * 1.5, flick)
            c.restore()
            const tx = 300 * U
            lift(x, () => {
                text(c, x.s('kicker'), tx, 70 * U, { size: 17 * U, weight: 700, color: al(pal.ink, 0.8), a: x.k(0.5, 0.4), maxW: 410 * U })
                text(c, typed(x.s('name'), x.k(0.8, 0.6, E.lin)), tx, 120 * U, { size: 44 * U, weight: 900, color: pal.ink, maxW: 410 * U })
            })
            const vk = x.k(1.6, 1.7, E.p3)
            if (x.T >= 1.5) {
                const v = `${pre}${Math.round(num * vk).toLocaleString('en-US')}`
                const vw = measure(c, v, { size: 40 * U, weight: 900, kind: 'num' }) + 36 * U
                c.save()
                about(c, tx + vw / 2, 186 * U, lerp(0.7, 1, x.k(1.5, 0.35, backOut(2))) * (1 + 0.05 * Math.sin(Math.PI * x.k(litAt, 0.4))))
                rr(c, tx, 158 * U, vw, 58 * U, 16 * U)
                c.fillStyle = pal.accent
                c.shadowColor = al(pal.accent, 0.6)
                c.shadowBlur = 22 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                text(c, v, tx + 18 * U, 188 * U, { size: 40 * U, weight: 900, kind: 'num', color: '#FFFFFF' })
                c.restore()
            }
            if (x.s('valueLabel')) lift(x, () => text(c, x.s('valueLabel'), tx + 6 * U, 240 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.8), a: x.k(2.0, 0.4), maxW: 400 * U }))
        }
        c.restore()
    }
}

// ── 产品档位阶梯 ─────────────────────────────────────────────────────

const LADDER_GLYPH: Record<string, string> = { cup: 'coffee', gift: 'gift', card: 'credit-card', bolt: 'bolt', rocket: 'rocket', crown: 'crown', star: 'star', trophy: 'trophy', code: 'code', spark: 'sparkles' }
const productLadder: MvArt = {
    id: 'product-ladder-row',
    uses: ['accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -18 },
        { at: 0.5, sfx: 'pop', gain: -17 },
        { at: 0.9, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'pop', gain: -15 },
        { at: 1.9, sfx: 'level-up-magic', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const labs = x.list('labels').slice(0, 5)
        // 数值里的千分位（¥9,999）不拆开
        const vals = valueList(x.s('values'))
        const gl = x.list('glyphs')
        const n = Math.max(1, labs.length)
        const at = (i: number): number => 0.1 + i * 0.4
        const topAt = at(n - 1) + 0.5
        const CW = 120
        const W0 = n * (CW + 8)
        const H0 = 360
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const base = H0 * U - 10 * U
            labs.forEach((l, i) => {
                const k = x.k(at(i), 0.5, E.p3io)
                if (k <= 0) return
                const top = i === n - 1
                const hl = top ? x.k(topAt, 0.4) : 0
                const bh = (90 + i * 50) * U * k
                const bx = i * (CW + 8) * U
                const bw = CW * U
                // 台阶：深色卡面深色块，浅色卡面白块（字都用 pal.ink）
                const g = c.createLinearGradient(0, base - bh, 0, base)
                const top0 = byLook(x, '#3A3942', '#FFFFFF')
                g.addColorStop(0, hl > 0 ? mixHex(pal.accent, byLook(x, '#3A2A2A', '#FFF4EE'), 1 - 0.6 * hl) : top0)
                g.addColorStop(1, byLook(x, '#1B1A21', '#E6E4E0'))
                rr(c, bx, base - bh, bw, bh, 10 * U)
                c.fillStyle = g
                c.fill()
                if (!pal.dark) {
                    c.strokeStyle = faint(x, 0.1)
                    c.lineWidth = 1.5 * U
                    c.stroke()
                }
                text(c, l, bx + bw / 2, base - bh + 26 * U, { size: 24 * U, weight: 900, color: pal.ink, align: 'center', a: k, maxW: bw - 12 * U })
                if (vals[i]) text(c, vals[i], bx + bw / 2, base - bh + 52 * U, { size: 18 * U, weight: 900, kind: 'num', color: al(pal.ink, 0.85), align: 'center', a: k })
                // 图标块站在台阶上
                const ik = x.k(at(i) + 0.3, 0.35, backOut(2.4))
                if (ik > 0) {
                    const ix = bx + bw / 2
                    const iy = base - bh - 34 * U
                    c.save()
                    about(c, ix, iy, ik * (1 + 0.15 * Math.sin(Math.PI * hl)))
                    if (hl > 0) glowAt(c, ix, iy, 60 * U, pal.accent, 0.7 * hl)
                    rr(c, ix - 24 * U, iy - 24 * U, 48 * U, 48 * U, 12 * U)
                    c.fillStyle = hl > 0.5 ? pal.accent : byLook(x, '#26252D', '#FFFFFF')
                    c.fill()
                    c.strokeStyle = faint(x, 0.15)
                    c.lineWidth = 1.5 * U
                    c.stroke()
                    const gn = iconOf(gl[i], LADDER_GLYPH, ['gift', 'bolt', 'rocket', 'crown', 'star'][i % 5])
                    glyph(c, gn, ix, iy, 22 * U, hl > 0.5 ? '#FFFFFF' : byLook(x, '#FFFFFF', pal.ink))
                    c.restore()
                }
            })
            // 一个小光点沿台阶往上跳
            const hop = x.k(0.3, topAt - 0.3, E.lin) * (n - 1)
            const hi = Math.min(n - 1, Math.floor(hop))
            if (x.T < topAt + 0.3) {
                const f = hop - hi
                const ax = lerp(hi, Math.min(n - 1, hi + 1), f) * (CW + 8) * U + CW * U / 2
                const ay = base - (90 + lerp(hi, Math.min(n - 1, hi + 1), f) * 50) * U - 70 * U - Math.sin(Math.PI * f) * 30 * U
                glowAt(c, ax, ay, 16 * U, pal.accent2, 1)
            }
        }
        c.restore()
    }
}

// ── 商品价格对比圈 ───────────────────────────────────────────────────

const productTilePrice: MvArt = {
    id: 'product-tile-price',
    uses: ['accent2', LOOK_FULL],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'pop', gain: -16 },
        { at: 1.6, sfx: 'swipe-text', gain: -16 },
        { at: 2.3, sfx: 'swipe-text', gain: -16 },
        { at: 3.0, sfx: 'stamp', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const p1 = x.s('price1')
        const p2 = x.s('price2')
        const n1 = Number(p1.replace(/[^\d.]/g, '')) || 1
        const n2 = Number(p2.replace(/[^\d.]/g, '')) || 1
        const ratioS = x.s('ratio')
        const ratio = ratioS === 'none' ? '' : ratioS || `${Math.round(n2 / n1)}x`
        const W0 = 560
        const H0 = 400
        const TW = 250
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const tile = (i: number, at: number, ringAt: number, name: string, price: string, col: string): void => {
                const k = x.k(at, 0.45, backOut(1.6))
                if (k <= 0) return
                const bx = i * (TW + 30) * U + 10 * U
                const by = 60 * U
                const w = TW * U
                const h = 320 * U
                const win = i === 1 && x.T >= 3.0
                c.save()
                about(c, bx + w / 2, by + h / 2, lerp(0.7, 1, k))
                c.globalAlpha *= c01(k * 2)
                rr(c, bx, by, w, h, 18 * U)
                c.fillStyle = '#FAFAF8'
                c.shadowColor = 'rgba(0,0,0,0.3)'
                c.shadowBlur = 20 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                if (win) {
                    rr(c, bx, by, w, h, 18 * U)
                    c.strokeStyle = al(pal.ok, x.k(3.0, 0.3))
                    c.lineWidth = 4 * U
                    c.stroke()
                }
                rr(c, bx + 12 * U, by + 12 * U, w - 24 * U, 200 * U, 12 * U)
                c.fillStyle = '#EDECE8'
                c.fill()
                const pic = x.pic(i ? 'img2' : 'img1')
                if (pic) productPic(x, i ? 'img2' : 'img1', bx + w / 2, by + 112 * U, 170 * U, () => { })
                else vaseArt(c, bx + w / 2, by + 112 * U, 180 * U, i === 1)
                text(c, name, bx + 18 * U, by + 240 * U, { size: 17 * U, weight: 900, color: '#17161C' })
                const pw = measure(c, price, { size: 18 * U, weight: 900, kind: 'num' }) + 30 * U
                const cx = bx + w / 2
                const cy = by + 286 * U
                rr(c, cx - pw / 2, cy - 17 * U, pw, 34 * U, 17 * U)
                c.fillStyle = al(pal.accent2, 0.15)
                c.fill()
                text(c, price, cx, cy, { size: 18 * U, weight: 900, kind: 'num', color: '#17161C', align: 'center' })
                // 手画的圈把价格圈出来
                const rk = x.k(ringAt, 0.5, E.p2io)
                if (rk > 0) {
                    c.beginPath()
                    for (let s = 0; s <= 40 * rk; s++) {
                        const a = -Math.PI / 2 + (s / 40) * Math.PI * 2.15
                        const px = cx + Math.cos(a) * (pw / 2 + 10 * U) * (1 + 0.03 * Math.sin(s))
                        const py = cy + Math.sin(a) * 26 * U
                        if (s) c.lineTo(px, py)
                        else c.moveTo(px, py)
                    }
                    c.strokeStyle = col
                    c.lineWidth = 3 * U
                    c.lineCap = 'round'
                    c.stroke()
                }
                c.restore()
            }
            tile(0, 0.05, 1.6, x.s('name1'), p1, pal.bad)
            tile(1, 0.9, 2.3, x.s('name2'), p2, pal.ok)
            const rk = x.k(3.0, 0.45, backOut(2.4))
            if (rk > 0 && ratio) {
                const cx = (TW + 30 + TW / 2) * U + 10 * U
                c.save()
                about(c, cx, 40 * U, lerp(1.6, 1, c01(rk)), (1 - c01(rk)) * 0.3)
                c.globalAlpha *= c01(rk * 2)
                chip(x, ratio, cx, 40 * U, { size: 22 * U, align: 'center', bg: pal.ok, fg: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃评分弹窗 ─────────────────────────────────────────────────────

/** 五角星（填满 fill 0..1） */
function star(c: C, cx: number, cy: number, r: number, fill: number, empty: string): void {
    c.beginPath()
    for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const rr2 = i % 2 ? r * 0.45 : r
        if (i) c.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2)
        else c.moveTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2)
    }
    c.closePath()
    if (fill > 0) {
        c.fillStyle = `rgba(255,190,40,${c01(fill)})`
        c.fill()
    }
    if (fill < 1) {
        c.strokeStyle = empty
        c.lineWidth = r * 0.12
        c.lineJoin = 'round'
        c.stroke()
    }
}
const ratingPrompt: MvArt = {
    id: 'rating-prompt',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'tick', gain: -18 },
        { at: 1.15, sfx: 'tick', gain: -18 },
        { at: 1.3, sfx: 'tick', gain: -18 },
        { at: 1.45, sfx: 'tick', gain: -18 },
        { at: 1.6, sfx: 'sparkle', gain: -14 },
        { at: 2.3, sfx: 'mouse-click', gain: -12 },
        { at: 2.5, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const nStar = Math.min(5, Math.max(1, Math.round(Number(x.s('rating')) || 5)))
        const sAt = (i: number): number => 1.0 + i * 0.15
        const subAt = 2.3
        const okAt = 2.5
        const W0 = 460
        const H0 = 300
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            const ok = x.k(okAt, 0.45, E.p2io)
            if (ok < 1) {
                c.save()
                c.globalAlpha *= 1 - ok
                markTile(x, w / 2 - 28 * U, 22 * U, 56 * U, { r: 15 * U })
                text(c, x.s('title'), w / 2, 106 * U, { size: 21 * U, weight: 900, color: pal.ink, align: 'center' })
                text(c, x.s('sub'), w / 2, 132 * U, { size: 13 * U, weight: 600, color: al(pal.ink, 0.55), align: 'center' })
                c.restore()
            } else {
                okDot(x, w / 2, 56 * U, 28 * U, x.k(okAt + 0.05, 0.4))
                text(c, x.s('thanks'), w / 2, 112 * U, { size: 21 * U, weight: 900, color: pal.ink, align: 'center' })
                text(c, x.s('thanksSub'), w / 2, 138 * U, { size: 13 * U, weight: 600, color: al(pal.ink, 0.55), align: 'center' })
            }
            const sy = lerp(186 * U, 200 * U, ok)
            for (let i = 0; i < 5; i++) {
                const sx = w / 2 + (i - 2) * 66 * U
                const f = i < nStar ? x.k(sAt(i), 0.25) : 0
                c.save()
                about(c, sx, sy, 1 + 0.3 * Math.sin(Math.PI * f) * (f < 1 ? 1 : 0))
                star(c, sx, sy, 26 * U, f, al(pal.ink, 0.4))
                c.restore()
            }
            if (ok < 1) {
                c.save()
                c.globalAlpha *= 1 - ok
                const by = h - 30 * U
                line(c, 0, by - 26 * U, w, by - 26 * U, faint(x, 0.07), 1 * U)
                line(c, w / 2, by - 26 * U, w / 2, h, faint(x, 0.07), 1 * U)
                text(c, x.s('later'), w / 4, by, { size: 15 * U, weight: 700, color: al(pal.ink, 0.55), align: 'center' })
                const ready = x.T >= sAt(nStar - 1)
                c.save()
                about(c, w * 0.75, by, 1 - 0.1 * pressAt(x, subAt - 0.1))
                text(c, x.s('submit'), w * 0.75, by, { size: 15 * U, weight: 900, color: ready ? pal.accent : al(pal.ink, 0.4), align: 'center' })
                c.restore()
                c.restore()
                const lastX = w / 2 + (nStar - 1 - 2) * 66 * U
                // 光标从左下（「以后再说」上方）进来，划过星星，再按「提交」（按在字上半截，不出卡）
                const cp = cursorPath([[0.4, w * 0.2, by - 52 * U], [sAt(0), w / 2 - 132 * U, sy + 10 * U], [sAt(nStar - 1), lastX, sy + 10 * U, true], [subAt - 0.1, w * 0.76, by - 12 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.4, 0.3) * (1 - x.k(subAt + 0.1, 0.2)), size: 40 })
            }
        }
        c.restore()
    }
}

// ── 收据扫描自动记账 ─────────────────────────────────────────────────

const receiptScan: MvArt = {
    id: 'receipt-scan',
    uses: ['accent', 'accent2', 'look'],
    still: 4.6,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.9, sfx: 'click', gain: -12 },
        { at: 1.0, sfx: 'data', gain: -18 },
        { at: 1.9, sfx: 'whoosh-up', gain: -14 },
        { at: 3.0, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = priced(x.s('items')).slice(0, 4)
        const cur = x.s('currency')
        const total = items.reduce((s, r) => s + r[1], 0)
        const snapAt = 0.9
        const cardAt = 1.9
        const okAt = 3.0
        const W0 = 640
        const H0 = 760
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            // 手机
            const pw = 340 * U
            const ph = 600 * U
            const px = (w - pw) / 2
            const py = 0
            const up = x.k(cardAt, 0.5, E.p3io)
            c.save()
            c.translate(0, -up * 40 * U)
            rr(c, px, py, pw, ph, 46 * U)
            c.fillStyle = '#0E0E12'
            c.shadowColor = 'rgba(0,0,0,0.5)'
            c.shadowBlur = 30 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            rr(c, px + 12 * U, py + 12 * U, pw - 24 * U, ph - 24 * U, 36 * U)
            c.fillStyle = '#26252B'
            c.fill()
            text(c, x.s('scanLabel'), w / 2, py + 44 * U, { size: 20 * U, weight: 800, color: '#FFFFFF', align: 'center', maxW: pw - 80 * U })
            // 收据
            const rx = px + 50 * U
            const ry = py + 70 * U
            const rw = pw - 100 * U
            const rh = 380 * U
            c.fillStyle = '#FBFAF6'
            c.fillRect(rx, ry, rw, rh)
            const ink = '#3A3530'
            text(c, x.s('merchant'), rx + rw / 2, ry + 32 * U, { size: 24 * U, weight: 900, kind: 'serif', color: ink, align: 'center', maxW: rw - 24 * U })
            text(c, x.s('receiptTitle'), rx + rw / 2, ry + 58 * U, { size: 15 * U, weight: 600, color: al(ink, 0.5), align: 'center', maxW: rw - 24 * U })
            text(c, x.s('dateLabel'), rx + 16 * U, ry + 90 * U, { size: 15 * U, weight: 600, kind: 'mono', color: al(ink, 0.6), maxW: rw * 0.45 })
            text(c, x.s('date'), rx + rw - 16 * U, ry + 90 * U, { size: 15 * U, weight: 600, kind: 'mono', color: al(ink, 0.8), align: 'right', maxW: rw * 0.5 - 24 * U })
            items.forEach(([nm, v], i) => {
                const y = ry + 130 * U + i * 24 * U
                text(c, nm, rx + 16 * U, y, { size: 17 * U, weight: 600, kind: 'mono', color: al(ink, 0.75), maxW: rw * 0.62 - 16 * U })
                text(c, v.toFixed(2), rx + rw - 16 * U, y, { size: 17 * U, weight: 600, kind: 'mono', color: al(ink, 0.75), align: 'right', maxW: rw * 0.38 - 16 * U })
            })
            const ty = ry + 150 * U + items.length * 24 * U
            c.setLineDash([3 * U, 3 * U])
            line(c, rx + 12 * U, ty - 14 * U, rx + rw - 12 * U, ty - 14 * U, al(ink, 0.4), 1 * U)
            c.setLineDash([])
            text(c, x.s('receiptTotal'), rx + 16 * U, ty + 6 * U, { size: 20 * U, weight: 900, kind: 'mono', color: ink, maxW: rw * 0.4 })
            text(c, money(cur, total, 2), rx + rw - 16 * U, ty + 6 * U, { size: 20 * U, weight: 900, kind: 'mono', color: ink, align: 'right', maxW: rw * 0.55 - 16 * U })
            for (let i = 0; i < 34; i++) c.fillRect(rx + 24 * U + i * (rw - 48 * U) / 34, ry + rh - 50 * U, (i % 3 === 0 ? 3 : 1.5) * U, 30 * U)
            // 扫描线 + 取景框角
            const scan = x.k(0.15, 0.7, E.p2io)
            if (scan < 1) line(c, rx - 6 * U, ry + rh * scan, rx + rw + 6 * U, ry + rh * scan, pal.accent, 3 * U)
            const fk = x.T >= snapAt ? 1 : 0
            const corner = (cx: number, cy: number, dx: number, dy: number): void => {
                c.beginPath()
                c.moveTo(cx, cy + dy * 24 * U)
                c.lineTo(cx, cy)
                c.lineTo(cx + dx * 24 * U, cy)
                c.strokeStyle = fk ? pal.ok : '#FFFFFF'
                c.lineWidth = 3.5 * U
                c.stroke()
            }
            corner(rx - 10 * U, ry - 10 * U, 1, 1)
            corner(rx + rw + 10 * U, ry - 10 * U, -1, 1)
            corner(rx - 10 * U, ry + rh + 10 * U, 1, -1)
            corner(rx + rw + 10 * U, ry + rh + 10 * U, -1, -1)
            // 识别出的字段：橙色描框
            const hk = x.k(snapAt + 0.15, 0.3) * (1 - x.k(cardAt + 0.6, 0.3))
            if (hk > 0) {
                c.strokeStyle = al(pal.accent, hk)
                c.lineWidth = 2 * U
                c.strokeRect(rx + rw / 2 - 70 * U, ry + 20 * U, 140 * U, 26 * U)
                c.strokeRect(rx + rw - 90 * U, ry + 80 * U, 80 * U, 20 * U)
                c.strokeRect(rx + rw - 100 * U, ty - 6 * U, 90 * U, 24 * U)
            }
            const flash = x.k(snapAt, 0.1) * (1 - x.k(snapAt + 0.1, 0.25))
            if (flash > 0) {
                rr(c, px + 12 * U, py + 12 * U, pw - 24 * U, ph - 24 * U, 36 * U)
                c.fillStyle = `rgba(255,255,255,${0.6 * flash})`
                c.fill()
            }
            circ(c, w / 2, py + ph - 56 * U, 26 * U, '#FFFFFF')
            c.beginPath()
            c.arc(w / 2, py + ph - 56 * U, 31 * U, 0, Math.PI * 2)
            c.strokeStyle = 'rgba(255,255,255,0.5)'
            c.lineWidth = 3 * U
            c.stroke()
            c.restore()
            // 报销卡：从手机下面升上来
            if (up > 0) {
                const cw = 480 * U
                const ch = 280 * U
                const cx0 = (w - cw) / 2
                const cy0 = lerp(H0 * U, H0 * U - ch, up)
                pane(x, cx0, cy0, cw, ch, 20 * U, { rim: x.k(okAt, 0.4) * 0.6 })
                rr(c, cx0 + 20 * U, cy0 + 20 * U, 34 * U, 34 * U, 9 * U)
                c.fillStyle = pal.accent
                c.fill()
                glyph(c, 'file-text', cx0 + 37 * U, cy0 + 37 * U, 17 * U, '#FFFFFF')
                text(c, x.s('cardTitle'), cx0 + 66 * U, cy0 + 30 * U, { size: 18 * U, weight: 900, color: pal.ink, maxW: cw - 88 * U })
                const okd = x.T >= okAt
                if (okd) chip(x, x.s('status'), cx0 + 66 * U, cy0 + 56 * U, { size: 15 * U, maxW: cw - 88 * U, icon: 'check', bg: pal.ok, fg: '#FFFFFF', a: x.k(okAt, 0.3) })
                else text(c, x.s('cardSub'), cx0 + 66 * U, cy0 + 56 * U, { size: 17 * U, weight: 600, color: al(pal.ink, 0.5), maxW: cw - 88 * U })
                const rowsF: Array<[string, string, number]> = [[x.s('merchantLabel'), x.s('merchant'), cardAt + 0.4], [x.s('dateLabel'), x.s('date'), cardAt + 0.6], [x.s('categoryLabel'), x.s('category'), cardAt + 0.8]]
                rowsF.forEach(([l, v, at], i) => {
                    const y = cy0 + 92 * U + i * 36 * U
                    text(c, l, cx0 + 22 * U, y, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5), maxW: cw * 0.4 - 22 * U })
                    if (x.T >= at) {
                        if (i === 2) chip(x, v, cx0 + cw - 22 * U, y, { size: 17 * U, maxW: cw * 0.6 - 22 * U, align: 'right', icon: 'tag', bg: al(pal.accent, 0.25), fg: byLook(x, '#FFB49A', '#B8431F'), a: x.k(at, 0.3) })
                        else text(c, typed(v, x.k(at, 0.3, E.lin)), cx0 + cw - 22 * U, y, { size: 21 * U, weight: 800, color: pal.ink, align: 'right', maxW: cw * 0.6 - 22 * U })
                    } else {
                        rr(c, cx0 + cw - 160 * U, y - 9 * U, 138 * U, 18 * U, 9 * U)
                        c.fillStyle = faint(x, 0.06)
                        c.fill()
                    }
                })
                const ay = cy0 + ch - 36 * U
                text(c, x.s('amountLabel'), cx0 + 22 * U, ay, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5), maxW: cw * 0.35 })
                const ak = x.k(cardAt + 1.0, 0.6, E.p3)
                if (ak > 0) text(c, money(cur, total * ak, 2), cx0 + cw - 22 * U, ay, { size: 30 * U, weight: 900, kind: 'num', color: pal.ink, align: 'right' })
            }
        }
        c.restore()
    }
}

// ── 玻璃库存告急 ─────────────────────────────────────────────────────

const stockLeft: MvArt = {
    id: 'stock-left',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.8, sfx: 'tick', gain: -18 },
        { at: 1.4, sfx: 'tick', gain: -16 },
        { at: 1.9, sfx: 'tick', gain: -14 },
        { at: 2.3, sfx: 'stamp', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const units = Math.max(1, Math.round(Number(x.s('units')) || 12))
        const cur = x.s('currency')
        const outAt = 2.3
        const W0 = 420
        const H0 = 480
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            markTile(x, 20 * U, 18 * U, 26 * U, { r: 7 * U })
            text(c, x.s('store') || x.brand, 56 * U, 31 * U, { size: 21 * U, weight: 900, color: pal.ink, maxW: w - 56 * U - 180 * U })
            chip(x, x.s('hot'), w - 20 * U, 31 * U, { size: 17 * U, align: 'right', icon: 'flame', bg: al('#F59E0B', 0.2), fg: byLook(x, '#F5A524', '#B7791F'), maxW: 150 * U })
            const iy = 58 * U
            const ih = 230 * U
            rr(c, 16 * U, iy, w - 32 * U, ih, 16 * U)
            const g = c.createRadialGradient(w / 2, iy + ih * 0.45, 0, w / 2, iy + ih / 2, ih * 0.8)
            g.addColorStop(0, '#3A3942')
            g.addColorStop(1, '#141318')
            c.fillStyle = g
            c.fill()
            const out = x.T >= outAt
            c.save()
            if (out) c.globalAlpha *= 0.45
            if (x.pic('img')) productPic(x, 'img', w / 2, iy + ih / 2, 200 * U, () => { })
            else vaseArt(c, w / 2, iy + ih / 2, 210 * U, true)
            c.restore()
            const sk = x.k(outAt, 0.4)
            if (sk > 0) {
                c.save()
                about(c, w / 2, iy + ih / 2, lerp(1.8, 1, E.p3(c01(sk * 1.3))), -0.15)
                c.globalAlpha *= c01(sk * 3) * 0.9
                const word = x.s('soldOut')
                const tw = measure(c, word, { size: 40 * U, weight: 900, kind: 'kai' }) + 40 * U
                rr(c, w / 2 - tw / 2, iy + ih / 2 - 34 * U, tw, 68 * U, 8 * U)
                c.strokeStyle = '#E5484D'
                c.lineWidth = 5 * U
                c.stroke()
                text(c, word, w / 2, iy + ih / 2, { size: 40 * U, weight: 900, kind: 'kai', color: '#E5484D', align: 'center' })
                c.restore()
            }
            text(c, x.s('product'), 22 * U, iy + ih + 28 * U, { size: 18 * U, weight: 900, color: pal.ink })
            text(c, money(cur, Number(x.s('price')) || 0), w - 22 * U, iy + ih + 28 * U, { size: 20 * U, weight: 900, kind: 'num', color: out ? al(pal.ink, 0.5) : pal.ink, align: 'right' })
            // 倒数：加速往下掉
            const dk = x.k(0.6, outAt - 0.6, E.p2i)
            const left = Math.max(0, Math.round(units * (1 - dk)))
            const col = left === 0 ? pal.bad : left <= 3 ? pal.bad : '#F5A524'
            const ny = iy + ih + 72 * U
            c.save()
            about(c, 40 * U, ny, 1 + 0.15 * Math.sin(x.t * 20) * (left > 0 && left <= 3 ? 1 : 0))
            const nw = text(c, String(left), 22 * U, ny, { size: 36 * U, weight: 900, kind: 'num', color: col })
            c.restore()
            text(c, x.s('leftWord'), 30 * U + nw, ny + 6 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.6), maxW: Math.max(60 * U, w - 52 * U - nw) })
            const segs = Math.min(units, 24)
            const sw = (w - 44 * U) / segs
            for (let i = 0; i < segs; i++) {
                rr(c, 22 * U + i * sw, ny + 28 * U, sw - 3 * U, 6 * U, 3 * U)
                c.fillStyle = i < Math.round((left / units) * segs) ? col : faint(x, 0.1)
                c.fill()
            }
            const by = h - 34 * U
            rr(c, 16 * U, by - 22 * U, w - 32 * U, 44 * U, 12 * U)
            c.fillStyle = out ? 'rgba(229,72,77,0.25)' : pal.accent
            c.fill()
            text(c, out ? x.s('soldOut') : x.s('cta'), w / 2, by, { size: 22 * U, weight: 900, color: out ? al(pal.ink, 0.6) : '#FFFFFF', align: 'center', maxW: w - 64 * U })
        }
        c.restore()
    }
}

// ── 玻璃订阅续费 ─────────────────────────────────────────────────────

const subRenew: MvArt = {
    id: 'subscription-renew',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.2, sfx: 'toggle', gain: -12 },
        { at: 1.5, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.9, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const togAt = 1.2
        const W0 = 460
        const H0 = 290
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0 }) > 0) {
            const w = W0 * U
            const on = x.T >= togAt
            const ek = x.k(togAt + 0.3, 0.45, E.p3io)
            const h = (220 + 70 * ek) * U
            pane(x, 0, 0, w, h, 22 * U, { rim: on ? 0.4 * x.k(togAt, 0.3) : 0 })
            markTile(x, 20 * U, 18 * U, 30 * U, { r: 8 * U })
            text(c, x.s('plan') || x.brand, 62 * U, 28 * U, { size: 16 * U, weight: 900, color: pal.ink })
            text(c, x.s('price'), 62 * U, 48 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5) })
            const ck = on ? x.k(togAt + 0.1, 0.35, backOut(2.4)) : 1
            c.save()
            about(c, w - 70 * U, 34 * U, lerp(0.7, 1, ck))
            chip(x, on ? x.s('chipAfter') : x.s('chipBefore'), w - 20 * U, 34 * U, { size: 12 * U, align: 'right', icon: on ? 'check' : 'clock', bg: on ? pal.ok : al('#F59E0B', 0.2), fg: on ? '#FFFFFF' : byLook(x, '#F5A524', '#B7791F'), maxW: 160 * U })
            c.restore()
            text(c, on ? x.s('renewLabel') : x.s('endLabel'), 22 * U, 92 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.5) })
            text(c, x.s('date'), 22 * U, 130 * U, { size: 40 * U, weight: 900, color: on ? pal.ink : al(pal.ink, 0.6) })
            const ty = 186 * U
            rr(c, 16 * U, ty - 22 * U, w - 32 * U, 44 * U, 12 * U)
            c.fillStyle = faint(x, 0.05)
            c.fill()
            text(c, x.s('toggleLabel'), 30 * U, ty, { size: 15 * U, weight: 800, color: pal.ink, maxW: w - 140 * U })
            const tk = x.k(togAt, 0.3, E.p2io)
            const sx = w - 84 * U
            rr(c, sx, ty - 14 * U, 56 * U, 28 * U, 14 * U)
            c.fillStyle = tk > 0.5 ? pal.ok : faint(x, 0.15)
            c.fill()
            circ(c, lerp(sx + 14 * U, sx + 42 * U, tk), ty, 11 * U, '#FFFFFF')
            if (ek > 0) {
                c.save()
                c.beginPath()
                c.rect(0, 212 * U, w, 70 * U * ek)
                c.clip()
                const ny = 248 * U
                rr(c, 16 * U, ny - 24 * U, w - 32 * U, 48 * U, 12 * U)
                c.fillStyle = al(pal.ok, 0.12)
                c.fill()
                text(c, x.s('nextLabel'), 30 * U, ny - 9 * U, { size: 11 * U, weight: 700, color: al(pal.ink, 0.55) })
                text(c, x.s('next'), 30 * U, ny + 10 * U, { size: 15 * U, weight: 900, kind: 'num', color: pal.ink })
                okDot(x, w - 40 * U, ny, 12 * U, x.k(togAt + 0.6, 0.35))
                c.restore()
            }
            if (x.T < togAt + 0.3) {
                // 光标从日期右边进来点开关（卡这时只有 220U 高，光标身子落在卡里）
                const cp = cursorPath([[0.3, w * 0.62, 104 * U], [togAt - 0.1, sx + 32 * U, ty - 8 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.3, 0.3) * (1 - x.k(togAt + 0.1, 0.2)), size: 36 })
            }
        }
        c.restore()
    }
}

// ── 候补名单排位 ─────────────────────────────────────────────────────

const waitlistSpot: MvArt = {
    id: 'waitlist-spot',
    uses: ['brand', 'accent', 'accent2', LOOK_FULL],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'number-roll', gain: -14 },
        { at: 2.9, sfx: 'level-up-magic', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const from = x.n('from', 1284)
        const to = x.n('to', 12)
        const doneAt = 2.9
        const W0 = 460
        const H0 = 372
        const ink = '#17161C'
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U, { tone: 'light' })
            markTile(x, 20 * U, 18 * U, 30 * U, { r: 8 * U })
            text(c, x.s('product') || x.brand, 62 * U, 28 * U, { size: 15 * U, weight: 900, color: ink, maxW: w - 84 * U })
            text(c, x.s('kicker'), 62 * U, 48 * U, { size: 12 * U, weight: 600, color: 'rgba(23,22,28,0.5)', maxW: w - 84 * U })
            text(c, x.s('heading'), 22 * U, 92 * U, { size: 22 * U, weight: 900, color: ink, maxW: w - 150 * U })
            text(c, x.s('spotLabel'), 22 * U, 126 * U, { size: 12 * U, weight: 700, color: 'rgba(23,22,28,0.5)', maxW: w - 44 * U })
            const pk = x.k(0.6, 2.2, E.p3io)
            const v = Math.round(lerp(from, to, pk))
            const done = x.T >= doneAt
            // 排位大数字（照参考约占卡宽一半），停在 to 上时变绿弹一下
            const NS = 92 * U
            const bump = 1 + 0.08 * Math.sin(Math.PI * x.k(doneAt, 0.35))
            c.save()
            about(c, 22 * U, 188 * U, bump)
            const hw = text(c, '#', 22 * U, 188 * U, { size: NS * 0.7, weight: 900, kind: 'num', color: 'rgba(23,22,28,0.3)' })
            text(c, v.toLocaleString('en-US'), 26 * U + hw, 190 * U, { size: NS, weight: 900, kind: 'num', color: done ? '#16A34A' : ink, maxW: w - 52 * U - hw })
            c.restore()
            // 队伍：你的标记一路往左挪
            const qy = 270 * U
            const qx0 = 40 * U
            const qx1 = w - 30 * U
            line(c, qx0, qy, qx1, qy, 'rgba(23,22,28,0.1)', 4 * U)
            okDot(x, qx0, qy, 14 * U, 1)
            const ahead = Math.max(0, v - 1)
            const yx = lerp(qx1 - 30 * U, qx0 + 110 * U, pk)
            for (let i = 0; i < 12; i++) {
                const dx = qx0 + 30 * U + i * 16 * U
                if (dx > yx - 18 * U) break
                circ(c, dx, qy, 4 * U, 'rgba(23,22,28,0.3)')
            }
            c.save()
            about(c, yx, qy, 1 + 0.15 * Math.sin(Math.PI * x.k(doneAt, 0.4)))
            circ(c, yx, qy, 14 * U, pal.accent)
            glyph(c, 'user', yx, qy, 14 * U, '#FFFFFF')
            c.restore()
            text(c, x.s('you'), yx, qy + 26 * U, { size: 12 * U, weight: 800, color: ink, align: 'center' })
            text(c, `${ahead.toLocaleString('en-US')} ${x.s('ahead')}`, 22 * U, h - 26 * U, { size: 13 * U, weight: 700, color: 'rgba(23,22,28,0.55)' })
            const dk = x.k(doneAt, 0.4, backOut(2.4))
            if (dk > 0 && x.s('done')) {
                c.save()
                about(c, w - 70 * U, 92 * U, dk)
                chip(x, x.s('done'), w - 20 * U, 92 * U, { size: 12 * U, align: 'right', icon: 'trending-up', bg: pal.ok, fg: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}

// @@NEXT
export const BUSINESS_ART: MvArt[] = [addToCart, affiliateStats, bondCoupon, bookingSlots, cancelFlow, cartCheckout, contractSign, couponBadge, crmDeal, formSignup, growingCoins, invoicePaid, jobPost, moneyFlow, objectOutline, orderTracker, orgChart, paymentSuccess, priceDrop, priceTag, pricingToggle, cutoutDrop, productHalo, productLadder, productTilePrice, ratingPrompt, receiptScan, stockLeft, subRenew, waitlistSpot]
