/** 三维动效 风格9「动效卡片」· 讲解图示 类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, backOut, c01, chip, circ, coverImg, fillR, glowAt, glyph, glyphTile, lerp, line, markTile, measure, okBadge, pane, person, pickGlyph, roomShift, rr, rrAdd, scribbleRing, screen, shadowOff, shadowOn, sheenBand, stage, stamp, strokeR, sweep, text, tint, wan, windowBox, withBrand, type MvArt, type Mx } from './fxEb7MvKit'
import { motionPicture } from './motionImages'

type C = CanvasRenderingContext2D
const plist = (x: Mx, key: string): string[] => x.s(key).split(/\s*\|\s*/).filter(Boolean)
/** 细线 / 浅底：深色卡面白、浅色卡面黑 */
const faint = (x: Mx, a: number): string => (x.pal.dark ? `rgba(255,255,255,${a})` : `rgba(20,18,28,${a})`)
/** 按卡面挑色（深色卡面 = 原来写死的颜色） */
const byLook = (x: Mx, dark: string, light: string): string => (x.pal.dark ? dark : light)
/** 窗口面：深色卡面是原来的深色窗，浅色卡面换亮窗 */
const winTone = (x: Mx): 'dark' | 'light' => (x.pal.dark ? 'dark' : 'light')
/** 取字里的数字（「27,4,46,66」「3 秒」都认） */
const numsIn = (s: string): number[] => (String(s ?? '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
/**
 * 退到后面的卡：深色卡面整块压透明（原来的画法）；浅色卡面压透明会透出卡底下的投影、成了灰框，
 * 所以浅色卡面卡照常不透明（这里返回 1），画完用 fadeOver 盖一层卡面色，只把卡里的东西压淡。
 */
const recede = (x: Mx, d: number): number => (x.pal.dark ? 1 - d : 1)
function fadeOver(x: Mx, bx: number, by: number, w: number, h: number, r: number, d: number): void {
    if (x.pal.dark || d <= 0.003) return
    fillR(x.c, bx, by, w, h, r, al(x.pal.surface, d))
}
const typed = (s: string, k: number): string => {
    const a = Array.from(s)
    return a.slice(0, Math.round(a.length * c01(k))).join('')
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
/** 红叉（k 0..1 两笔画出） */
function cross(c: C, cx: number, cy: number, r: number, k: number, color: string, lw: number): void {
    const a = c01(k * 2)
    const b = c01(k * 2 - 1)
    c.strokeStyle = color
    c.lineWidth = lw
    c.lineCap = 'round'
    if (a > 0) {
        c.beginPath()
        c.moveTo(cx - r, cy - r)
        c.lineTo(cx - r + 2 * r * a, cy - r + 2 * r * a)
        c.stroke()
    }
    if (b > 0) {
        c.beginPath()
        c.moveTo(cx + r, cy - r)
        c.lineTo(cx + r - 2 * r * b, cy - r + 2 * r * b)
        c.stroke()
    }
}
/** 百分比矩形「x,y,w,h」→ 数组：取字里的数字，少写的用 def 补（def 为空时要写满 4 个数）；框不出图片 */
function pctRect(s: string, def: number[]): number[] {
    const a = numsIn(s)
    const r = def.length >= 4 ? def.map((d, i) => a[i] ?? d) : a.slice(0, 4)
    if (r.length < 4) return def
    const rx = Math.min(95, r[0])
    const ry = Math.min(95, r[1])
    return [rx, ry, Math.max(5, Math.min(100 - rx, r[2])), Math.max(5, Math.min(100 - ry, r[3]))]
}
const handKind = (s: string): 'kai' | 'hand' => (/[\u4e00-\u9fff]/.test(s) ? 'kai' : 'hand')
/** 色调名 → 颜色 */
function toneCol(x: Mx, t: string): string {
    if (t === 'green') return x.pal.ok
    if (t === 'red') return '#E5484D'
    if (t === 'accent2') return x.pal.accent2
    if (t === 'yellow') return '#FFD23F'
    if (t === 'white') return '#FFFFFF'
    return x.pal.accent
}
/** 人物剪影 */
function silhouette(c: C, cx: number, cy: number, s: number, a: string, b: string): void {
    const g = c.createLinearGradient(0, cy - s * 0.3, 0, cy + s * 0.9)
    g.addColorStop(0, a)
    g.addColorStop(1, b)
    c.fillStyle = g
    c.beginPath()
    c.arc(cx, cy, s * 0.24, 0, Math.PI * 2)
    c.fill()
    c.beginPath()
    c.ellipse(cx, cy + s * 0.92, s * 0.52, s * 0.56, 0, Math.PI, Math.PI * 2)
    c.fill()
}
/** 品牌图（人物优先，没有用截图，再没有画剪影） */
function brandPhoto(x: Mx, bx: number, by: number, w: number, h: number): void {
    const { c, pal } = x
    const pic = x.pic('person1')
    if (pic) {
        person(x, bx, by, w, h, 1, { pic })
        return
    }
    const g = c.createLinearGradient(0, by, 0, by + h)
    g.addColorStop(0, '#2A1A1E')
    g.addColorStop(1, '#3A2420')
    c.fillStyle = g
    c.fillRect(bx, by, w, h)
    silhouette(c, bx + w / 2, by + h * 0.36, Math.min(w, h) * 0.9, pal.accent, pal.accent2)
}

// ── 便当格功能拼图 ───────────────────────────────────────────────────

const ITEM_GLYPH: Record<string, string> = { pen: 'pencil', cut: 'scissors', send: 'send', spark: 'sparkles', video: 'video', chart: 'chart-bar', mail: 'mail', doc: 'file-text', chat: 'message-circle', code: 'code', search: 'search', image: 'photo', text: 'file-text', calendar: 'calendar', mic: 'microphone', flag: 'flag', check: 'check', user: 'user', star: 'star', bolt: 'bolt', x: 'x', alert: 'alert-triangle', copy: 'files', db: 'database', target: 'target', cart: 'shopping-cart', phone: 'phone', bank: 'building-bank' }
/** 「标签:图标」的图标名 → Tabler 名：简写、图标名、中英文词都认，认不出画问号（提示填的认不出）；留空按标签猜 */
const gname = (label: string, g = '', i = 0): string => {
    const e = String(g ?? '').trim()
    if (!e) return pickGlyph(label, '', i)
    const k = ITEM_GLYPH[e.toLowerCase()]
    if (k) return k
    const p = pickGlyph(e, e, 0)
    return p === pickGlyph(e, e, 1) ? p : 'question-mark'
}
const bentoReveal: MvArt = {
    id: 'bento-reveal',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'pop', gain: -18 },
        { at: 0.8, sfx: 'pop', gain: -18 },
        { at: 1.1, sfx: 'pop', gain: -18 },
        { at: 1.4, sfx: 'number-roll', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = x.list('items').slice(0, 3).map((s) => s.split(':'))
        const val = x.s('value') || '10x'
        const cap = x.s('caption') || '更快'
        const W0 = 640
        const H0 = 660
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const G = 14 * U
            const cell = (bx: number, by: number, bw: number, bh: number, at: number, fn: () => void): void => {
                const k = x.k(at, 0.45, backOut(1.6))
                if (k <= 0) return
                c.save()
                about(c, bx + bw / 2, by + bh / 2, lerp(0.85, 1, c01(k)))
                c.globalAlpha *= c01(k * 2)
                pane(x, bx, by, bw, bh, 20 * U)
                fn()
                c.restore()
            }
            // 主格：品牌截图
            const hh = 260 * U
            cell(0, 0, w, hh, 0.05, () => {
                c.save()
                rr(c, 8 * U, 8 * U, w - 16 * U, hh - 16 * U, 14 * U)
                c.clip()
                screen(x, 8 * U, 8 * U, w - 16 * U, hh - 16 * U, Math.max(1, Math.round(x.n('screen', 2))))
                c.restore()
                chip(x, x.s('heroLabel') || 'example.com', 22 * U, hh - 34 * U, { size: 13 * U, icon: 'world', bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF' })
            })
            const y2 = hh + G
            const lw = (w - G) * 0.46
            const rw = w - G - lw
            // 人物格
            cell(0, y2, lw, 240 * U, 0.4, () => {
                c.save()
                rr(c, 0, y2, lw, 240 * U, 20 * U)
                c.clip()
                brandPhoto(x, 0, y2, lw, 240 * U)
                c.restore()
                chip(x, `@${x.brand}`, lw / 2, y2 + 214 * U, { size: 13 * U, align: 'center', bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF' })
            })
            // 数据格
            cell(0, y2 + 254 * U, lw, H0 * U - y2 - 254 * U, 1.3, () => {
                const vk = x.k(1.4, 0.7, E.p3)
                const num = Number(val.replace(/[^\d.]/g, ''))
                const shown = num ? val.replace(/[\d.]+/, String(Math.round(num * vk))) : val
                text(c, shown, 22 * U, y2 + 300 * U, { size: 48 * U, weight: 900, kind: 'num', color: pal.ink })
                text(c, cap, 22 * U, y2 + 340 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.6) })
                c.beginPath()
                for (let i = 0; i <= 20 * vk; i++) {
                    const f = i / 20
                    const px = lw * 0.55 + f * lw * 0.38
                    const py = y2 + 340 * U - Math.pow(f, 2) * 50 * U
                    if (i) c.lineTo(px, py)
                    else c.moveTo(px, py)
                }
                c.strokeStyle = pal.accent
                c.lineWidth = 3 * U
                c.stroke()
            })
            // 功能格
            const fh = (H0 * U - y2 - 2 * G) / 3
            items.forEach(([l, g], i) => {
                const by = y2 + i * (fh + G)
                cell(lw + G, by, rw, fh, 0.5 + i * 0.3, () => {
                    rr(c, lw + G + 20 * U, by + fh / 2 - 22 * U, 44 * U, 44 * U, 12 * U)
                    c.fillStyle = pal.accent
                    c.fill()
                    glyph(c, gname(l, g, i), lw + G + 42 * U, by + fh / 2, 22 * U, '#FFFFFF')
                    text(c, l, lw + G + 80 * U, by + fh / 2, { size: 24 * U, weight: 900, color: pal.ink })
                })
            })
        }
        c.restore()
    }
}

// ── 桌面卡牌挑一张 ───────────────────────────────────────────────────

const cardFanPick: MvArt = {
    id: 'card-fan-pick',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -16 },
        { at: 0.3, sfx: 'page', gain: -16 },
        { at: 0.55, sfx: 'page', gain: -16 },
        { at: 1.5, sfx: 'whoosh-up', gain: -12 },
        { at: 1.9, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        // 下拉 auto / 3–6；旧工程存的是数字，照样认
        const cntRaw = Math.round(Number(x.s('count', 'auto')) || x.n('count', 0))
        const n = cntRaw > 0 ? Math.max(3, Math.min(6, cntRaw)) : x.P || x.SQ ? 4 : 5
        const pickRaw = Math.round(x.n('pick', 0))
        const pick = pickRaw > 0 ? Math.min(n, pickRaw) - 1 : Math.floor((n - 1) / 2)
        const col = toneCol(x, x.s('tone', 'accent'))
        const liftAt = 1.5
        const cols = n <= 4 ? 2 : 3
        const CW = 230
        const CH = 260
        const W0 = cols * CW + (cols - 1) * 20
        const H0 = Math.ceil(n / cols) * CH + 20
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const lift = x.k(liftAt, 0.5, E.p3io)
            const order = [...Array(n).keys()].filter((i) => i !== pick)
            order.push(pick)
            order.forEach((i) => {
                const k = x.k(0.05 + i * 0.25, 0.4, E.p3i)
                if (k <= 0) return
                const gx = (i % cols) * (CW + 20) * U
                const gy = Math.floor(i / cols) * (CH + 20) * U
                const isP = i === pick
                const rot = (((i * 37) % 7) - 3) * 0.03
                c.save()
                let cx = gx + CW * U / 2
                let cy = gy + CH * U / 2
                let sc = 1
                if (isP && lift > 0) {
                    cx = lerp(cx, W0 * U / 2, lift)
                    cy = lerp(cy, H0 * U / 2, lift)
                    sc = lerp(1, 1.6, lift)
                } else c.globalAlpha *= recede(x, 0.5 * lift)
                c.translate(0, (1 - k) * -120 * U)
                about(c, cx, cy, sc * lerp(1.2, 1, k), rot * (1 - lift * (isP ? 1 : 0)))
                const bx = cx - CW * U / 2
                const by = cy - CH * U / 2
                pane(x, bx, by, CW * U, CH * U, 16 * U, { halo: isP ? 0.8 * lift : 0 })
                if (isP && lift > 0) {
                    rr(c, bx, by, CW * U, CH * U, 16 * U)
                    c.strokeStyle = al(col, lift)
                    c.lineWidth = 2.5 * U
                    c.stroke()
                }
                c.save()
                rr(c, bx + 10 * U, by + 10 * U, CW * U - 20 * U, 110 * U, 10 * U)
                c.clip()
                screen(x, bx + 10 * U, by + 10 * U, CW * U - 20 * U, 110 * U, (i % 2) + 1)
                c.restore()
                markTile(x, bx + 14 * U, by + 132 * U, 22 * U, { r: 11 * U })
                rr(c, bx + 44 * U, by + 138 * U, CW * U - 60 * U, 9 * U, 5 * U)
                c.fillStyle = faint(x, 0.12)
                c.fill()
                const stats = ['6.5万', '3.1%', '57%']
                stats.forEach((s, j) => {
                    const y = by + 176 * U + j * 26 * U
                    rr(c, bx + 14 * U, y - 4 * U, 70 * U, 8 * U, 4 * U)
                    c.fillStyle = faint(x, 0.08)
                    c.fill()
                    text(c, s, bx + CW * U - 14 * U, y, { size: 13 * U, weight: 900, kind: 'num', color: isP ? col : al(pal.ink, 0.7), align: 'right' })
                })
                if (!isP) fadeOver(x, bx, by, CW * U, CH * U, 16 * U, 0.5 * lift)
                c.restore()
            })
            const lk = x.k(liftAt + 0.4, 0.35, backOut(2.4))
            if (lk > 0 && x.s('label')) {
                c.save()
                about(c, W0 * U / 2, H0 * U / 2 - CH * U * 0.8, lk)
                chip(x, x.s('label'), W0 * U / 2, H0 * U / 2 - CH * U * 0.8, { size: 18 * U, align: 'center', icon: 'star', bg: col, fg: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 作品卡片铺满网格 ─────────────────────────────────────────────────
/** 小作品卡：缩略图 + 头像点 + 一道标题条 */
function miniCard(x: Mx, bx: number, by: number, w: number, h: number, seed: number): void {
    const { c, U, pal } = x
    pane(x, bx, by, w, h, 12 * U)
    screen(x, bx + 8 * U, by + 8 * U, w - 16 * U, h * 0.64, seed, { r: 8 * U })
    circ(c, bx + 18 * U, by + h - 20 * U, 7 * U, pal.accent2)
    rr(c, bx + 32 * U, by + h - 24 * U, w * 0.46, 8 * U, 4 * U)
    c.fillStyle = al(pal.ink, 0.18)
    c.fill()
}
const cardGridFill: MvArt = {
    id: 'card-grid-fill',
    uses: ['accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.3, sfx: 'pop', gain: -18 },
        { at: 0.85, sfx: 'pop', gain: -18 },
        { at: 1.4, sfx: 'pop', gain: -18 },
        { at: 1.95, sfx: 'pop', gain: -18 },
        { at: 2.8, sfx: 'magic-shimmer', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const raw = Math.round(x.n('count', 0))
        const n = raw > 0 ? Math.min(18, raw) : x.P ? 9 : 12
        const cols = x.P ? 3 : n <= 4 ? n : n <= 9 ? 3 : n <= 12 ? 4 : 6
        const rows = Math.ceil(n / cols)
        const CW = 200
        const CH = 160
        const G = 18
        const unit = x.s('unit', '条视频').trim()
        const totRaw = Math.round(x.n('total', 0))
        const total = totRaw > 0 ? totRaw : n
        const W0 = cols * CW + (cols - 1) * G
        const top = unit ? 56 : 0
        const H0 = top + rows * CH + (rows - 1) * G
        const step = Math.min(0.27, 2 / n)
        const at0 = 0.3
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            let shown = 0
            for (let i = 0; i < n; i++) {
                const at = at0 + i * step
                const k = x.k(at, 0.4, backOut(1.5))
                if (x.T >= at + 0.12) shown++
                if (k <= 0) continue
                const bx = (i % cols) * (CW + G) * U
                const by = (top + Math.floor(i / cols) * (CH + G)) * U
                c.save()
                c.globalAlpha *= c01(k * 2.5)
                about(c, bx + (CW * U) / 2, by + (CH * U) / 2, lerp(0.7, 1, k))
                miniCard(x, bx, by, CW * U, CH * U, (i % 2) + 1)
                sheenBand(c, bx, by, CW * U, CH * U, sweep(x, 2.6 + (i % cols) * 0.06, 0.9), 0.28)
                c.restore()
            }
            if (unit && shown > 0) {
                const endAt = at0 + n * step + 0.1
                const num = total > n && x.T > endAt ? Math.round(lerp(n, total, x.k(endAt, 0.8, E.p2))) : Math.min(shown, total)
                const pk = x.k(at0, 0.35, backOut(2.2))
                c.save()
                // 透明底卡：计数胶囊贴着卡的左上角，弹出不过冲（不出区域）
                about(c, 0, 20 * U, x.alpha ? Math.min(1, pk) : pk)
                chip(x, `${wan(num)} ${unit}`, 0, 22 * U, { size: 28 * U, bg: pal.accent, fg: '#FFFFFF', weight: 800 })
                c.restore()
            }
        }
        c.restore()
    }
}
// ── 铁链环环相扣 ─────────────────────────────────────────────────────
/** 一段竖直铁链：从 y0 画到 y1（k 0..1 长出来） */
function chainRun(c: C, cx: number, y0: number, y1: number, k: number, U: number, col: string): void {
    const L = (y1 - y0) * c01(k)
    if (L <= 0) return
    const step = 17 * U
    c.lineCap = 'round'
    for (let i = 0; i * step < L; i++) {
        const y = y0 + i * step + step / 2
        if (i % 2 === 0) {
            c.beginPath()
            c.ellipse(cx, y, 6.5 * U, 11 * U, 0, 0, Math.PI * 2)
            c.strokeStyle = 'rgba(0,0,0,0.45)'
            c.lineWidth = 5 * U
            c.stroke()
            c.strokeStyle = col
            c.lineWidth = 3 * U
            c.stroke()
        } else {
            line(c, cx, y - 10 * U, cx, y + 10 * U, 'rgba(0,0,0,0.45)', 6 * U)
            line(c, cx, y - 10 * U, cx, y + 10 * U, col, 3.6 * U)
        }
    }
}
const chainLinks: MvArt = {
    id: 'chain-links',
    uses: ['accent', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.15, sfx: 'pop', gain: -18 },
        { at: 0.65, sfx: 'snap', gain: -18 },
        { at: 1.15, sfx: 'snap', gain: -18 },
        { at: 1.65, sfx: 'snap', gain: -18 },
        { at: 2.45, sfx: 'electric-charge', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const labels = x.list('labels', '选题,脚本,剪辑,发布').slice(0, 6)
        if (labels.length < 2) labels.push('下一步')
        const gl = x.list('glyphs')
        const N = labels.length
        const weakRaw = Math.round(x.n('weak', 0))
        const weak = weakRaw >= 1 && weakRaw < N ? weakRaw : 0
        const PW = 400
        const PH = 64
        const GAP = 44
        const W0 = PW
        const H0 = N * PH + (N - 1) * GAP + (weak ? 70 : 0)
        const beat = 0.5
        const tL = 0.15 + N * beat + 0.2
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const light = x.k(tL, 0.5, E.p2)
            const snap = weak ? x.k(tL, 0.7, E.p2i) : 0
            const py = (i: number): number => (i * (PH + GAP) + (weak && i >= weak ? snap * 60 : 0)) * U
            const cx = 16 * U
            const silver = '#C9CCD3'
            for (let i = 0; i < N; i++) {
                const k = x.k(0.15 + i * beat, 0.45, E.p3)
                if (k <= 0) continue
                const fallen = weak && i >= weak
                const lit = weak ? (i < weak ? light : 0) : light
                const y = py(i)
                c.save()
                c.globalAlpha *= c01(k * 1.6) * (fallen ? 1 - 0.6 * snap : 1)
                c.translate((1 - k) * roomShift(x, { x: 0, y, w: PW * U, h: PH * U }, -40, 0)[0] * U, 0)
                if (fallen) about(c, PW * U * 0.5, y + (PH * U) / 2, 1, snap * 0.05 * (i - weak + 1))
                pane(x, 0, y, PW * U, PH * U, 14 * U, { rim: lit, wash: lit * 0.7, halo: lit * 0.35 })
                glyphTile(x, gname(labels[i], gl[i] ?? '', i), 44 * U, y + 13 * U, 38 * U, { accent: lit })
                text(c, labels[i], 98 * U, y + (PH * U) / 2, { size: 24 * U, weight: 800, color: pal.ink, maxW: PW * U - 180 * U })
                text(c, String(i + 1).padStart(2, '0'), PW * U - 22 * U, y + (PH * U) / 2, { size: 14 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.4), align: 'right' })
                c.restore()
            }
            // 链条：第 i 块到第 i+1 块
            for (let i = 0; i < N - 1; i++) {
                const nextAt = 0.15 + (i + 1) * beat
                const k = x.k(nextAt - 0.3, 0.4, E.p2)
                if (k <= 0) continue
                const y0 = py(i) + (PH * U) / 2
                const y1 = py(i + 1) + (PH * U) / 2
                if (weak && i === weak - 1 && snap > 0) {
                    const mid = (i * (PH + GAP) + PH + GAP / 2) * U
                    chainRun(c, cx, y0, mid - 6 * U, 1, U, silver)
                    c.save()
                    c.globalAlpha *= 1 - 0.6 * snap
                    chainRun(c, cx, mid + 6 * U + snap * 60 * U, y1, 1, U, silver)
                    c.restore()
                    const fk = x.k(tL, 0.5, E.p2)
                    if (fk < 1) glowAt(c, cx, mid, 60 * U, pal.bad, 1 - fk)
                    cross(c, cx + 34 * U, mid + snap * 30 * U, 10 * U, x.k(tL + 0.2, 0.35, E.p2), pal.bad, 4 * U)
                } else chainRun(c, cx, y0, y1, k, U, silver)
            }
        }
        c.restore()
    }
}
// ── 拍立得红笔圈人 ───────────────────────────────────────────────────
const circleScribble: MvArt = {
    id: 'circle-scribble',
    uses: ['brand', 'handle', 'accent', 'accent2', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'swipe', gain: -14 },
        { at: 1.6, sfx: 'swipe-text', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const W0 = 520
        const H0 = 620
        const col = toneCol(x, x.s('marker', 'red'))
        const lbRaw = x.s('label').trim()
        const label = lbRaw === 'none' ? '' : lbRaw || x.handle
        const r = pctRect(x.s('rect', '27,4,46,66'), [27, 4, 46, 66])
        c.save()
        if (stage(x, W0, H0, 0.02, { max: 1.3 }) > 0) {
            const k = x.k(0.02, 0.6, E.p3)
            about(c, (W0 * U) / 2, (H0 * U) / 2, lerp(0.92, 1, k), lerp(-0.09, -0.03, k))
            c.save()
            shadowOn(c, 'rgba(0,0,0,0.45)', 40 * U, 16 * U)
            fillR(c, 0, 0, W0 * U, H0 * U, 6 * U, '#F4F2EE')
            shadowOff(c)
            c.restore()
            const px = 30 * U
            const py = 30 * U
            const pw = W0 * U - 60 * U
            const ph = 470 * U
            const pic = x.pic('image') ?? x.pic('person1') ?? x.pic('screen1')
            c.save()
            c.beginPath()
            c.rect(px, py, pw, ph)
            c.clip()
            if (pic) coverImg(c, pic, px, py, pw, ph, 0)
            else {
                const g = c.createLinearGradient(0, py, 0, py + ph)
                g.addColorStop(0, '#2A1A1E')
                g.addColorStop(1, '#1E1620')
                c.fillStyle = g
                c.fillRect(px, py, pw, ph)
                silhouette(c, px + pw / 2, py + ph * 0.3, pw * 0.82, pal.accent, pal.accent2)
            }
            c.restore()
            const cx = px + ((r[0] + r[2] / 2) / 100) * pw
            const cy = py + ((r[1] + r[3] / 2) / 100) * ph
            scribbleRing(x, cx, cy, ((r[2] / 100) * pw) / 2 * 1.08, ((r[3] / 100) * ph) / 2 * 1.04, x.k(0.5, 1.0, E.p2io), { color: col, lw: 8, turns: 1.15, seed: 5 })
            if (label) {
                const lk = x.k(1.6, 0.6, E.lin)
                if (lk > 0) text(c, typed(label, lk), (W0 * U) / 2, py + ph + 60 * U, { size: 34 * U, weight: 700, kind: handKind(label), color: col, align: 'center', maxW: pw })
            }
        }
        c.restore()
    }
}
// ── 左右角落对比笔记 ─────────────────────────────────────────────────
const cornerLedger: MvArt = {
    id: 'corner-ledger',
    uses: ['accent', 'look'],
    still: 4.6,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -18 },
        { at: 1.8, sfx: 'pop', gain: -18 },
        { at: 4.1, sfx: 'correct', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const A = plist(x, 'a').slice(0, 4)
        const B = plist(x, 'b').slice(0, 4)
        if (!A.length) A.push('方案一')
        const two = B.length > 0
        const pick = x.s('pick', 'a').trim().toLowerCase()
        const beat = Math.max(0.15, x.n('beat', 0.55))
        const CW = 380
        const rowH = 58
        const H0 = 90 + 3 * rowH
        const W0 = two ? CW * 2 + 20 : CW
        const aAt = 0.1
        const bAt = aAt + A.length * beat + 0.3
        const pAt = (two ? bAt + B.length * beat : aAt + A.length * beat) + 0.6
        c.save()
        if (stage(x, W0, H0, 0.02, { ax: 0, ay: 0 }) > 0) {
            const pk = pick === 'a' || pick === 'b' ? x.k(pAt, 0.5, E.p2) : 0
            const card = (items: string[], bx: number, at: number, me: string): void => {
                const k = x.k(at, 0.45, E.p3)
                if (k <= 0) return
                const ch = (90 + (items.length - 1) * rowH) * U
                const loser = pick && pick !== me && (pick === 'a' || pick === 'b')
                c.save()
                c.globalAlpha *= c01(k * 1.5) * (loser ? recede(x, 0.55 * pk) : 1)
                c.translate(0, (1 - k) * -16 * U)
                pane(x, bx, 0, CW * U, ch, 14 * U, { rim: loser ? 0 : pk * 0.6 })
                text(c, items[0], bx + 24 * U, 46 * U, { size: 42 * U, weight: 900, color: pal.ink, maxW: CW * U - 90 * U })
                items.slice(1).forEach((s, j) => {
                    const rk = x.k(at + (j + 1) * beat, 0.35, E.p3)
                    if (rk <= 0) return
                    const y = 46 * U + (j + 1) * rowH * U
                    c.save()
                    c.globalAlpha *= rk
                    c.translate((1 - rk) * 12 * U, 0)
                    text(c, '›', bx + 24 * U, y, { size: 32 * U, weight: 800, color: pal.accent })
                    text(c, s, bx + 56 * U, y, { size: 30 * U, weight: 600, color: al(pal.ink, 0.82), maxW: CW * U - 70 * U })
                    c.restore()
                })
                if (!loser && pk > 0) okDot(x, bx + CW * U - 34 * U, 46 * U, 18 * U, pk)
                if (loser) fadeOver(x, bx, 0, CW * U, ch, 14 * U, 0.55 * pk)
                c.restore()
            }
            card(A, 0, aAt, 'a')
            if (two) card(B, (CW + 20) * U, bAt, 'b')
        }
        c.restore()
    }
}
// ── 拆解卡片逐块搭建 ─────────────────────────────────────────────────
const explainerBuild: MvArt = {
    id: 'explainer-build',
    uses: ['accent', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.45, sfx: 'pop', gain: -18 },
        { at: 0.8, sfx: 'pop', gain: -18 },
        { at: 1.15, sfx: 'pop', gain: -18 },
        { at: 1.5, sfx: 'pop', gain: -18 },
        { at: 2.1, sfx: 'tick', gain: -16 },
        { at: 3.2, sfx: 'whoosh-up', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const blocks = x.list('blocks', '搜索,代码,记忆,目标').slice(0, 5)
        while (blocks.length < 3) blocks.push(`部分 ${blocks.length + 1}`)
        const gl = x.list('glyphs')
        const n = blocks.length
        const cues = numsIn(x.s('cues'))
        const cueOf = (i: number): number => (isFinite(cues[i]) && cues[i] >= 0 ? cues[i] : 0.45 + i * 0.35)
        const cols = n === 5 || (n === 3 && !x.P) ? 3 : 2
        const rows = Math.ceil(n / cols)
        const BW = 200
        const BH = 180
        const G = 18
        const PAD = 26
        const TOP = 84
        const W0 = PAD * 2 + cols * BW + (cols - 1) * G
        const H0 = TOP + PAD + rows * BH + (rows - 1) * G
        const gm = x.s('group', '1-2').trim()
        let grp: number[] = []
        const rg = gm.match(/^(\d+)\s*-\s*(\d+)$/)
        if (rg) for (let i = +rg[1]; i <= +rg[2]; i++) grp.push(i - 1)
        else grp = gm.split(/\s*,\s*/).filter(Boolean).map((s) => Number(s) - 1)
        grp = grp.filter((i) => i >= 0 && i < n)
        const lift = Math.round(x.n('lift', 4)) - 1
        const lastCue = Math.max(...blocks.map((_, i) => cueOf(i)))
        const gAt = lastCue + 0.55
        const lAt = gAt + 1.0
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            pane(x, 0, 0, W0 * U, H0 * U, 24 * U, { sheen: sweep(x, 0.05, 1.1) })
            text(c, x.s('title', 'AI 智能体'), PAD * U, 46 * U, { size: 32 * U, weight: 900, color: pal.ink, maxW: W0 * U - PAD * 2 * U })
            const lk = lift >= 0 && lift < n ? x.k(lAt, 0.6, E.p3io) : 0
            const pos = (i: number): [number, number] => [(PAD + (i % cols) * (BW + G)) * U, (TOP + Math.floor(i / cols) * (BH + G)) * U]
            blocks.forEach((b, i) => {
                if (i === lift) return
                const k = x.k(cueOf(i), 0.45, backOut(1.6))
                if (k <= 0) return
                const [bx, by] = pos(i)
                c.save()
                c.globalAlpha *= c01(k * 2) * recede(x, 0.6 * lk)
                about(c, bx + (BW * U) / 2, by + (BH * U) / 2, lerp(0.8, 1, k))
                pane(x, bx, by, BW * U, BH * U, 16 * U, { fill: pal.surface2, shadow: 0.3 })
                glyphTile(x, gname(b, gl[i] ?? '', i), bx + 22 * U, by + 22 * U, 56 * U, { accent: 1 })
                text(c, b, bx + 24 * U, by + BH * U - 34 * U, { size: 22 * U, weight: 800, color: pal.ink, maxW: BW * U - 40 * U })
                fadeOver(x, bx, by, BW * U, BH * U, 16 * U, 0.6 * lk)
                c.restore()
            })
            // 框线圈住一组
            if (grp.length) {
                const k = x.k(gAt, 0.5, E.p3)
                if (k > 0) {
                    const ps = grp.map(pos)
                    const x0 = Math.min(...ps.map((p) => p[0])) - 8 * U
                    const y0 = Math.min(...ps.map((p) => p[1])) - 8 * U
                    const x1 = Math.max(...ps.map((p) => p[0])) + BW * U + 8 * U
                    const y1 = Math.max(...ps.map((p) => p[1])) + BH * U + 8 * U
                    c.save()
                    c.globalAlpha *= k * (1 - 0.6 * lk)
                    strokeR(c, x0, y0, x1 - x0, y1 - y0, 20 * U, pal.accent, 3 * U)
                    const name = x.s('groupName', '工具')
                    if (name) chip(x, name, x0 + 14 * U, y0, { size: 14 * U, bg: pal.accent, fg: '#FFFFFF', weight: 800 })
                    c.restore()
                }
            }
            if (lift >= 0 && lift < n) {
                const k = x.k(cueOf(lift), 0.45, backOut(1.6))
                if (k > 0) {
                    const [bx, by] = pos(lift)
                    c.save()
                    c.globalAlpha *= c01(k * 2)
                    about(c, bx + (BW * U) / 2, by + (BH * U) / 2, lerp(0.8, 1, k) * (1 + 0.1 * lk))
                    c.translate(0, -12 * U * lk)
                    pane(x, bx, by, BW * U, BH * U, 16 * U, { fill: pal.surface2, shadow: 0.3 + 0.7 * lk, rim: lk, halo: lk * 0.8, sheen: lk > 0 ? sweep(x, lAt + 0.2, 0.9) : undefined })
                    glyphTile(x, gname(blocks[lift], gl[lift] ?? '', lift), bx + 22 * U, by + 22 * U, 56 * U, { accent: 1 })
                    text(c, blocks[lift], bx + 24 * U, by + BH * U - 34 * U, { size: 22 * U, weight: 800, color: pal.ink, maxW: BW * U - 40 * U })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}
// ── 网页界面分层爆炸 ─────────────────────────────────────────────────
type Layer = { r: number[]; label: string }
function parseLayers(s: string): Layer[] {
    return s
        .split(/\s*;\s*/)
        .map((seg) => seg.split(/\s*,\s*/))
        .filter((a) => a.length >= 4 && a.slice(0, 4).every((v) => v !== '' && !isNaN(Number(v))))
        .slice(0, 4)
        .map((a) => ({ r: a.slice(0, 4).map(Number), label: a.slice(4).join(',') }))
}
const explodedUi: MvArt = {
    id: 'exploded-ui',
    uses: ['accent', 'accent2', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.6, sfx: 'whoosh-up', gain: -14 },
        { at: 1.4, sfx: 'pop', gain: -18 },
        { at: 1.7, sfx: 'pop', gain: -18 },
        { at: 2.0, sfx: 'pop', gain: -18 },
        { at: 3.4, sfx: 'whoosh-down', gain: -14 },
        { at: 4.0, sfx: 'thud', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const layers = parseLayers(x.s('layers', '0,0,100,9,导航栏;9,17,48,26,主标题;9,50,34,11,注册入口;56,22,36,38,配图'))
        const nums = x.s('numbers', 'yes').trim().toLowerCase() !== 'no'
        const title = x.s('title').trim() || 'example.com'
        const pic = x.pic('screen') ?? undefined
        const WW = 760
        const WH = 480
        const W0 = 980
        const H0 = 700
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const ck = x.k(3.4, 0.7, E.p3io)
            const e = x.k(0.6, 0.8, E.p3io) * (1 - ck)
            // 平面 → 斜放的变换（以窗口中心为原点）
            const m = [lerp(1, 0.8, e), lerp(0, -0.1, e), lerp(0, 0.42, e), lerp(1, 0.34, e)]
            const ox = lerp(WW / 2 + 20, 400, e) * U
            const oy = lerp(H0 / 2, 600, e) * U
            const tf = (px: number, py: number, lift: number): [number, number] => {
                const lx = px - (WW * U) / 2
                const ly = py - (WH * U) / 2
                return [ox + m[0] * lx + m[2] * ly, oy + m[1] * lx + m[3] * ly - lift]
            }
            const apply = (lift: number): void => c.transform(m[0], m[1], m[2], m[3], ox - (m[0] * WW * U) / 2 - (m[2] * WH * U) / 2, oy - (m[1] * WW * U) / 2 - (m[3] * WH * U) / 2 - lift)
            // 底层：整窗，被拆走的部分压暗
            c.save()
            apply(0)
            const win = windowBox(x, 0, 0, WW * U, WH * U, { url: title, tone: winTone(x) })
            const S = win.s
            screen(x, S.x, S.y, S.w, S.h, 1, { pic })
            layers.forEach((L) => {
                fillR(c, S.x + (L.r[0] / 100) * S.w, S.y + (L.r[1] / 100) * S.h, (L.r[2] / 100) * S.w, (L.r[3] / 100) * S.h, 6 * U, `rgba(0,0,0,${(0.6 * e).toFixed(3)})`)
            })
            win.done()
            if (e > 0) sheenBand(c, 0, 0, WW * U, WH * U, sweep(x, 0.7, 1.0), 0.22)
            c.restore()
            // 浮起的各层
            const gap = 125 * U
            layers.forEach((L, i) => {
                const lk = x.k(0.75 + i * 0.12, 0.75, E.p3io) * (1 - ck)
                if (lk <= 0.001) return
                const lift = lk * (i + 1) * gap
                const rx = S.x + (L.r[0] / 100) * S.w
                const ry = S.y + (L.r[1] / 100) * S.h
                const rw = (L.r[2] / 100) * S.w
                const rh = (L.r[3] / 100) * S.h
                c.save()
                apply(lift)
                c.save()
                shadowOn(c, 'rgba(0,0,0,0.5)', 30 * U, 18 * U)
                fillR(c, rx, ry, rw, rh, 6 * U, '#121117')
                shadowOff(c)
                c.restore()
                c.save()
                rr(c, rx, ry, rw, rh, 6 * U)
                c.clip()
                screen(x, S.x, S.y, S.w, S.h, 1, { pic })
                c.restore()
                strokeR(c, rx, ry, rw, rh, 6 * U, al(pal.accent, 0.5 * lk), 1.5 * U)
                c.restore()
                // 标签：从这层右边拉一根线到右侧
                const tk = x.k(1.4 + i * 0.3, 0.4, E.p3) * (1 - ck)
                if (tk > 0 && L.label) {
                    const [ax, ay] = tf(rx + rw, ry + rh / 2, lift)
                    const lx = (W0 - 190) * U
                    c.save()
                    c.globalAlpha *= tk
                    line(c, ax, ay, lerp(ax, lx, tk), ay, al(pal.ink, 0.45), 1.5 * U)
                    circ(c, ax, ay, 4 * U, pal.accent)
                    chip(x, nums ? `${String(i + 1).padStart(2, '0')}  ${L.label}` : L.label, lx, ay, { size: 20 * U, bg: pal.accent, fg: '#FFFFFF', weight: 800 })
                    c.restore()
                }
            })
        }
        c.restore()
    }
}
// ── 聚焦圈逐点跳转 ───────────────────────────────────────────────────
const focusRingHop: MvArt = {
    id: 'focus-ring-hop',
    uses: ['accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 1.0, sfx: 'tick', gain: -14 },
        { at: 2.05, sfx: 'swipe', gain: -16 },
        { at: 3.1, sfx: 'swipe', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const stops = x
            .s('stops', '9.4,21,44.6,18.4;9.4,51.3,31.4,8.2;57.3,24.7,33.2,33.2')
            .split(/\s*;\s*/)
            .map((s) => pctRect(s, []))
            .filter((r) => r.length === 4)
            .slice(0, 3)
        if (!stops.length) stops.push([30, 30, 40, 30])
        const labels = x.list('labels', '钩子,卖点,背书')
        const zoom = Math.max(1, Math.min(1.9, x.n('zoom', 1.6)))
        const pic = x.pic('image') ?? x.pic('screen1') ?? undefined
        const WW = x.P ? 600 : 800
        const WH = x.P ? 640 : 500
        c.save()
        if (stage(x, WW, WH, 0.02) > 0) {
            const win = windowBox(x, 0, 0, WW * U, WH * U, { url: x.s('title').trim() || 'example.com', tone: winTone(x) })
            const S = win.s
            const hop = (i: number): number => 1.0 + i * 1.05
            // 当前聚焦框（百分比 → 截图坐标）
            let cur = stops[0]
            for (let i = 1; i < stops.length; i++) {
                const k = x.k(hop(i), 0.55, E.p3io)
                if (k > 0) cur = cur.map((v, j) => lerp(v, stops[i][j], k))
            }
            const idx = stops.reduce((a, _, i) => (x.T >= hop(i) + 0.3 ? i : a), 0)
            const rx = S.x + (cur[0] / 100) * S.w
            const ry = S.y + (cur[1] / 100) * S.h
            const rw = (cur[2] / 100) * S.w
            const rh = (cur[3] / 100) * S.h
            const zk = x.k(1.6, 0.8, E.p3io)
            const sc = lerp(1, Math.min(zoom, (S.w * 0.92) / Math.max(rw, 1), (S.h * 0.8) / Math.max(rh, 1)), zk)
            const half = (v: number, len: number, o: number): number => Math.max(o + len / (2 * sc), Math.min(o + len - len / (2 * sc), v))
            const fx = half(lerp(S.x + S.w / 2, rx + rw / 2, zk), S.w, S.x)
            const fy = half(lerp(S.y + S.h / 2, ry + rh / 2, zk), S.h, S.y)
            const cam = (px: number, py: number): [number, number] => [S.x + S.w / 2 + (px - fx) * sc, S.y + S.h / 2 + (py - fy) * sc]
            c.save()
            c.translate(S.x + S.w / 2, S.y + S.h / 2)
            c.scale(sc, sc)
            c.translate(-fx, -fy)
            screen(x, S.x, S.y, S.w, S.h, 1, { pic })
            c.restore()
            const rk = x.k(1.0, 0.45, backOut(1.8))
            if (rk > 0) {
                const [ax, ay] = cam(rx, ry)
                const [bx, by] = cam(rx + rw, ry + rh)
                const pad = 8 * U
                c.save()
                c.globalAlpha *= c01(rk * 2)
                about(c, (ax + bx) / 2, (ay + by) / 2, lerp(1.25, 1, rk))
                shadowOn(c, al(pal.accent2, 0.8), 18 * U)
                strokeR(c, ax - pad, ay - pad, bx - ax + pad * 2, by - ay + pad * 2, 12 * U, pal.accent2, 4 * U)
                shadowOff(c)
                c.restore()
                const lb = labels[idx] ?? ''
                if (lb) {
                    const lk = x.k(hop(idx) + 0.35, 0.35, backOut(2))
                    const cx = (ax + bx) / 2
                    const cy = Math.min(by + pad + 30 * U, S.y + S.h - 24 * U)
                    c.save()
                    about(c, cx, cy, lk)
                    const w = measure(c, lb, { size: 17 * U, weight: 800 }) + 64 * U
                    fillR(c, cx - w / 2, cy - 18 * U, w, 36 * U, 18 * U, 'rgba(10,10,14,0.85)')
                    circ(c, cx - w / 2 + 18 * U, cy, 12 * U, pal.accent2)
                    text(c, String(idx + 1), cx - w / 2 + 18 * U, cy, { size: 14 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                    text(c, lb, cx - w / 2 + 40 * U, cy, { size: 17 * U, weight: 800, color: '#FFFFFF' })
                    c.restore()
                }
            }
            win.done()
        }
        c.restore()
    }
}
// ── 玻璃白板手写要点 ─────────────────────────────────────────────────
/** 记号笔（笔尖在 px, py） */
function marker(c: C, px: number, py: number, U: number, col: string, a = 1): void {
    if (a <= 0) return
    c.save()
    c.globalAlpha *= a
    c.translate(px, py)
    c.rotate(0.75)
    shadowOn(c, 'rgba(0,0,0,0.35)', 14 * U, 8 * U)
    const g = c.createLinearGradient(0, -9 * U, 0, 9 * U)
    g.addColorStop(0, '#E8EAEE')
    g.addColorStop(0.5, '#9EA3AD')
    g.addColorStop(1, '#5C616B')
    fillR(c, 18 * U, -9 * U, 170 * U, 18 * U, 6 * U, g)
    shadowOff(c)
    fillR(c, 150 * U, -10 * U, 40 * U, 20 * U, 6 * U, col)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(20 * U, -7 * U)
    c.lineTo(20 * U, 7 * U)
    c.closePath()
    c.fillStyle = '#2A2D33'
    c.fill()
    c.restore()
}
const glassWhiteboardWrite: MvArt = {
    id: 'glass-whiteboard-write',
    uses: ['accent', 'look'],
    still: 4.4,
    sounds: [
        { at: 0.15, sfx: 'swipe-text', gain: -16 },
        { at: 1.3, sfx: 'swipe-text', gain: -18 },
        { at: 2.0, sfx: 'swipe-text', gain: -18 },
        { at: 2.7, sfx: 'swipe-text', gain: -18 },
        { at: 3.5, sfx: 'swipe', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const title = x.s('title', '整套系统')
        const lines = plist(x, 'lines').slice(0, 4)
        const word = x.s('circle', '收费').trim()
        const side = x.s('side', 'right').trim().toLowerCase() === 'left' ? 0 : 1
        const W0 = 460
        const LH = 46
        const H0 = 96 + Math.max(1, lines.length) * LH + 24
        // 浅色卡面（亮的画面上 / 浅色整屏底）：白字压不住，换深色记号笔、磨砂白玻璃
        const ink = byLook(x, '#F4F5F8', '#25272D')
        const tAt = 0.15
        const tDur = 0.8
        const lAt = (i: number): number => 1.3 + i * 0.7
        const endW = lines.length ? lAt(lines.length - 1) + 0.55 : tAt + tDur + 0.3
        const cAt = endW + 0.2
        c.save()
        if (stage(x, W0, H0, 0.02, { ax: x.P ? 0.5 : side, ay: x.P ? 0.75 : 0.5 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            // 玻璃板
            c.save()
            shadowOn(c, 'rgba(0,0,0,0.3)', 30 * U, 14 * U)
            fillR(c, 0, 0, w, h, 10 * U, byLook(x, 'rgba(225,232,240,0.16)', 'rgba(255,255,255,0.42)'))
            shadowOff(c)
            c.restore()
            c.save()
            rr(c, 0, 0, w, h, 10 * U)
            c.clip()
                ;[0.2, 0.45, 0.62].forEach((f, i) => {
                    const gx = w * f
                    const g = c.createLinearGradient(gx, 0, gx + w * 0.1, 0)
                    g.addColorStop(0, 'rgba(255,255,255,0)')
                    g.addColorStop(0.5, `rgba(255,255,255,${i === 1 ? 0.16 : 0.09})`)
                    g.addColorStop(1, 'rgba(255,255,255,0)')
                    c.fillStyle = g
                    c.beginPath()
                    c.moveTo(gx + h * 0.4, 0)
                    c.lineTo(gx + h * 0.4 + w * 0.1, 0)
                    c.lineTo(gx + w * 0.1 - h * 0.1, h)
                    c.lineTo(gx - h * 0.1, h)
                    c.fill()
                })
            c.restore()
            strokeR(c, 0.5 * U, 0.5 * U, w - U, h - U, 10 * U, byLook(x, 'rgba(255,255,255,0.55)', 'rgba(30,34,44,0.22)'), 1.5 * U)
                ;[[16, 16], [W0 - 16, 16], [16, H0 - 16], [W0 - 16, H0 - 16]].forEach(([sx, sy]) => {
                    const g = c.createRadialGradient(sx * U - 2 * U, sy * U - 2 * U, 0, sx * U, sy * U, 7 * U)
                    g.addColorStop(0, '#FFFFFF')
                    g.addColorStop(1, '#8D939D')
                    circ(c, sx * U, sy * U, 6 * U, g)
                })
            // 手写
            const o = { size: 40 * U, weight: 700, kind: handKind(title) as 'kai' | 'hand', color: ink }
            c.save()
            shadowOn(c, byLook(x, 'rgba(0,0,0,0.35)', 'rgba(255,255,255,0.5)'), 4 * U, 1 * U)
            let tip: [number, number] | null = null
            const tk = x.k(tAt, tDur, E.lin)
            const tx = 34 * U
            const ty = 50 * U
            if (tk > 0) {
                const s = typed(title, tk)
                const tw = text(c, s, tx, ty, o)
                tip = [tx + tw, ty + 10 * U]
            }
            const fullW = measure(c, title, o)
            const uk = x.k(tAt + tDur + 0.05, 0.3, E.p2)
            if (uk > 0) {
                line(c, tx, ty + 24 * U, tx + fullW * uk, ty + 24 * U, ink, 3.5 * U)
                tip = [tx + fullW * uk, ty + 24 * U]
            }
            const lo = { size: 32 * U, weight: 600, kind: 'kai' as const, color: ink }
            lines.forEach((ln, i) => {
                const k = x.k(lAt(i), 0.55, E.lin)
                if (k <= 0) return
                const y = 100 * U + i * LH * U
                const s = typed(`- ${ln}`, k)
                const lw = text(c, s, tx + 6 * U, y, lo)
                tip = [tx + 6 * U + lw, y + 10 * U]
            })
            c.restore()
            // 红圈圈词
            if (word) {
                const li = lines.findIndex((l) => l.includes(word))
                if (li >= 0) {
                    const pre = `- ${lines[li].slice(0, lines[li].indexOf(word))}`
                    const wx = tx + 6 * U + measure(c, pre, lo)
                    const ww = measure(c, word, lo)
                    const y = 100 * U + li * LH * U
                    const ck = x.k(cAt, 0.6, E.p2io)
                    scribbleRing(x, wx + ww / 2, y, ww / 2 + 14 * U, 22 * U, ck, { color: '#E5484D', lw: 4, seed: 3 })
                    if (ck > 0) tip = [wx + ww / 2, y - 22 * U]
                }
            }
            // 记号笔跟着笔尖走，写完离开
            const leave = x.k(word ? cAt + 0.65 : endW + 0.1, 0.5, E.p2i)
            const pen: [number, number] = tip ?? [tx + fullW, ty + 24 * U]
            if (x.T >= tAt) marker(c, pen[0] + leave * 120 * U, pen[1] + leave * 90 * U, U, pal.accent, 1 - leave)
        }
        c.restore()
    }
}
// ── 冰山水下真相 ─────────────────────────────────────────────────────
/** 低多边形：按顶点和三角面填色 */
function facets(c: C, pts: number[][], tris: number[][], cols: string[]): void {
    tris.forEach((t, i) => {
        c.beginPath()
        c.moveTo(pts[t[0]][0], pts[t[0]][1])
        c.lineTo(pts[t[1]][0], pts[t[1]][1])
        c.lineTo(pts[t[2]][0], pts[t[2]][1])
        c.closePath()
        c.fillStyle = cols[i % cols.length]
        c.fill()
        c.strokeStyle = cols[i % cols.length]
        c.lineWidth = 1
        c.stroke()
    })
}
const icebergReveal: MvArt = {
    id: 'iceberg-reveal',
    uses: ['look'],
    still: 3.4,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -18 },
        { at: 1.7, sfx: 'whoosh-down', gain: -12 },
        { at: 3.1, sfx: 'title-hit', gain: -12 }
    ],
    draw: (x) => {
        const { c, U } = x
        const W0 = 440
        const H0 = 460
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0.15 }) > 0) {
            const cx = (W0 * U) / 2
            const wl = 170 * U
            const S = U
            // 冰山尖
            const tk = x.k(0.1, 0.6, E.p3)
            if (tk > 0) {
                c.save()
                c.translate(0, (1 - tk) * 40 * U)
                c.globalAlpha *= c01(tk * 1.5)
                const p = [[cx, wl - 90 * S], [cx - 18 * S, wl - 52 * S], [cx + 14 * S, wl - 58 * S], [cx - 48 * S, wl], [cx - 6 * S, wl - 14 * S], [cx + 46 * S, wl], [cx + 26 * S, wl - 30 * S]]
                facets(c, p, [[0, 1, 2], [1, 3, 4], [1, 4, 2], [2, 4, 6], [4, 5, 6], [2, 6, 0], [3, 4, 5]], ['#DCEAF6', '#9FBCD6', '#BFD5EA', '#7E9FBF', '#AFC8E0', '#CFE1F1', '#8DADC9'])
                c.restore()
                // 水面上的字：浅色卡面（亮的画面上 / 浅色整屏底）白字看不见，换深色字；水下的字压在深色冰体上，照旧白字
                text(c, x.s('topLabel', '你看到的'), cx, wl - 156 * U, { size: 20 * U, weight: 700, color: byLook(x, 'rgba(255,255,255,0.75)', al(x.pal.ink, 0.7)), align: 'center', a: c01(tk * 2) })
                text(c, x.s('topValue', '¥99/月'), cx, wl - 120 * U, { size: 38 * U, weight: 900, kind: 'num', color: byLook(x, '#FFFFFF', x.pal.ink), align: 'center', a: c01(tk * 2), maxW: W0 * U })
            }
            // 水面
            const wk = x.k(1.6, 0.5, E.p2)
            if (wk > 0) {
                const g = c.createLinearGradient(0, 0, W0 * U, 0)
                g.addColorStop(0, 'rgba(255,255,255,0)')
                g.addColorStop(0.5, `rgba(${byLook(x, '200,225,245', '60,95,130')},${(0.7 * wk).toFixed(3)})`)
                g.addColorStop(1, 'rgba(255,255,255,0)')
                line(c, cx - (W0 * U * wk) / 2, wl, cx + (W0 * U * wk) / 2, wl, g, 2 * U)
            }
            // 水下冰体（从水面往下长出来）
            const mk = x.k(1.7, 0.6, E.p3)
            if (mk > 0) {
                c.save()
                c.beginPath()
                c.rect(0, wl + 2 * U, W0 * U, (H0 * U - wl) * mk)
                c.clip()
                c.globalAlpha *= c01(mk * 1.4)
                const p = [[cx - 60 * S, wl], [cx + 60 * S, wl], [cx - 140 * S, wl + 80 * S], [cx - 20 * S, wl + 50 * S], [cx + 120 * S, wl + 60 * S], [cx - 110 * S, wl + 190 * S], [cx + 10 * S, wl + 150 * S], [cx + 150 * S, wl + 170 * S], [cx - 30 * S, wl + 260 * S], [cx + 80 * S, wl + 250 * S]]
                facets(c, p, [[0, 2, 3], [0, 3, 1], [1, 3, 4], [2, 5, 3], [3, 5, 6], [3, 6, 4], [4, 6, 7], [5, 8, 6], [6, 8, 9], [6, 9, 7]], ['#1E3446', '#2B4A63', '#173041', '#35587A', '#22405A', '#14283A', '#2E5270', '#1A3347', '#264662', '#132536'])
                c.restore()
            }
            const bk = x.k(2.6, 0.45, backOut(2))
            if (bk > 0) {
                c.save()
                about(c, cx, wl + 125 * U, bk)
                text(c, x.s('bottomLabel', '真实成本'), cx, wl + 88 * U, { size: 16 * U, weight: 800, color: 'rgba(255,255,255,0.8)', align: 'center' })
                shadowOn(c, 'rgba(0,0,0,0.5)', 14 * U, 4 * U)
                text(c, x.s('bottomValue', '¥2.4万'), cx, wl + 128 * U, { a: x.k(3.1, 0.3, E.p2), size: 50 * U, weight: 900, kind: 'num', color: '#FFFFFF', align: 'center', maxW: 300 * U })
                shadowOff(c)
                c.restore()
            }
        }
        c.restore()
    }
}
// ── 工具全家桶盖章免费 ───────────────────────────────────────────────
const APP_COLS = ['#3B82F6', '#F97316', '#A855F7', '#EC4899', '#EAB308', '#6366F1', '#10B981', '#EF4444', '#06B6D4']
/** 一格应用：深色格子 + 彩色图标 + 名字 */
function appTile(x: Mx, bx: number, by: number, s: number, label: string, g: string, i: number): void {
    const { c, pal } = x
    pane(x, bx, by, s, s, s * 0.2)
    const isz = s * 0.46
    const ix = bx + (s - isz) / 2
    const iy = by + s * 0.14
    const col = APP_COLS[i % APP_COLS.length]
    const gr = c.createLinearGradient(ix, iy, ix, iy + isz)
    gr.addColorStop(0, tint(col, 0.25))
    gr.addColorStop(1, tint(col, -0.15))
    fillR(c, ix, iy, isz, isz, isz * 0.26, gr)
    glyph(c, g, ix + isz / 2, iy + isz / 2, isz * 0.52, '#FFFFFF')
    text(c, label, bx + s / 2, by + s * 0.8, { size: s * 0.14, weight: 800, color: pal.ink, align: 'center', maxW: s * 0.9 })
}
const iconGridStamp: MvArt = {
    id: 'icon-grid-stamp',
    // 主色只在印泥选「主色」时用
    uses: [['accent', [{ key: 'tone', is: ['accent'] }]], 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -18 },
        { at: 0.9, sfx: 'cash', gain: -18 },
        { at: 1.85, sfx: 'stamp', gain: -10 }
    ],
    draw: (x) => {
        const { c, U } = x
        const labels = x.list('labels', '剪辑,写作,设计,排期,数据,字幕').slice(0, 9)
        while (labels.length < 4) labels.push(`工具 ${labels.length + 1}`)
        const gl = x.list('glyphs')
        const prices = x.list('prices')
        const n = labels.length
        const cols = x.P ? (n > 6 ? 3 : 2) : n === 4 ? 2 : n <= 6 ? 3 : n === 8 ? 4 : 3
        const rows = Math.ceil(n / cols)
        const S = 150
        const G = 18
        const W0 = cols * S + (cols - 1) * G
        const H0 = rows * S + (rows - 1) * G
        const sAt = 1.85
        const col = x.s('tone', 'green').trim() === 'green' ? '#22C55E' : toneCol(x, x.s('tone', 'green').trim())
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const hit = x.k(sAt, 0.25, E.p2)
            labels.forEach((l, i) => {
                const k = x.k(0.05 + i * 0.06, 0.4, backOut(1.6))
                if (k <= 0) return
                const bx = (i % cols) * (S + G) * U
                const by = Math.floor(i / cols) * (S + G) * U
                c.save()
                c.globalAlpha *= c01(k * 2)
                about(c, bx + (S * U) / 2, by + (S * U) / 2, lerp(0.7, 1, k) * (1 - 0.04 * Math.sin(Math.PI * hit)))
                appTile(x, bx, by, S * U, l, gname(l, gl[i] ?? '', i), i)
                if (prices.length) {
                    const pk = x.k(0.9 + i * 0.05, 0.3, backOut(2)) * (1 - x.k(sAt, 0.3, E.p2))
                    if (pk > 0) {
                        c.save()
                        // 透明底卡：价签骑在卡片上沿，弹出不过冲（不出区域）
                        about(c, bx + S * U - 10 * U, by + 8 * U, x.alpha ? Math.min(1, pk) : pk)
                        chip(x, prices[i % prices.length], bx + S * U - 10 * U, by + 8 * U, { size: 12 * U, align: 'right', bg: '#FFFFFF', fg: '#17161C', weight: 800 })
                        c.restore()
                    }
                }
                c.restore()
            })
            const sk = x.k(sAt - 0.15, 0.4, E.lin)
            const st = x.s('stamp', '免费')
            if (st) stamp(x, st, (W0 * U) / 2, (H0 * U) / 2, sk, { size: W0 * 0.28, color: col, rot: -0.14 })
        }
        c.restore()
    }
}
// ── 两组工具新旧交替 ─────────────────────────────────────────────────
const iconTrays: MvArt = {
    id: 'icon-trays',
    uses: ['accent', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -18 },
        { at: 0.9, sfx: 'whoosh-soft', gain: -16 },
        { at: 2.4, sfx: 'level-up-magic', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const A = x.list('itemsA', '聊天,搜索,文档').slice(0, 4)
        const B = x.list('itemsB', '邮件,日程,调研').slice(0, 4)
        const gA = x.list('glyphsA')
        const gB = x.list('glyphsB')
        const IS = 64
        const STEP = 96
        const tw = (n: number): number => 40 + Math.max(1, n) * STEP - (STEP - IS)
        const TW = Math.max(tw(A.length), tw(B.length))
        const TH = 120
        const W0 = TW
        const H0 = 40 + TH + 36 + 40 + TH
        const swap = 2.4
        c.save()
        if (stage(x, W0, H0, 0.02, { max: 2.4 }) > 0) {
            const sw = x.k(swap, 0.5, E.p2)
            const tray = (items: string[], gl: string[], title: string, y: number, at: number, isB: boolean): void => {
                const k = x.k(at, 0.45, E.p3)
                if (k <= 0) return
                c.save()
                c.globalAlpha *= c01(k * 1.6) * (isB ? 1 : recede(x, 0.55 * sw))
                c.translate(0, (1 - k) * roomShift(x, { x: 0, y, w: TW * U, h: (40 + TH) * U }, 0, 20)[1] * U)
                if (title) chip(x, title, 0, y + 16 * U, { size: 14 * U, weight: 800, dot: isB && sw > 0.5 ? pal.ok : undefined, bg: isB ? (sw > 0.5 ? pal.accent : 'rgba(10,10,14,0.8)') : 'rgba(10,10,14,0.8)', fg: '#FFFFFF', a: isB || pal.dark ? 1 : 1 - 0.55 * sw })
                const ty = y + 40 * U
                pane(x, 0, ty, TW * U, TH * U, 18 * U, { rim: isB ? sw : 0, halo: isB ? sw * 0.6 : 0 })
                items.forEach((it, i) => {
                    const ik = x.k(at + 0.25 + i * 0.22, 0.35, backOut(1.8))
                    if (ik <= 0) return
                    const ix = (20 + i * STEP) * U
                    const lit = isB ? x.k(swap + i * 0.15, 0.35, E.p2) : 0
                    c.save()
                    about(c, ix + (IS * U) / 2, ty + 18 * U + (IS * U) / 2, lerp(0.6, 1, ik) * (1 + 0.08 * Math.sin(Math.PI * lit)))
                    glyphTile(x, gname(it, gl[i] ?? '', i), ix, ty + 14 * U, IS * U, { accent: lit })
                    text(c, it, ix + (IS * U) / 2, ty + 98 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.8), align: 'center', maxW: STEP * U })
                    c.restore()
                })
                if (!isB) fadeOver(x, 0, ty, TW * U, TH * U, 18 * U, 0.55 * sw)
                c.restore()
            }
            tray(A, gA, x.s('titleA', '应用'), 0, 0.1, false)
            tray(B, gB, x.s('titleB', '智能体'), (TH + 76) * U, 0.9, true)
        }
        c.restore()
    }
}
// ── 包装配料表圈重点 ─────────────────────────────────────────────────
/** 沿矩形边描出来（k 0..1，从左上角顺时针） */
function traceRect(c: C, bx: number, by: number, w: number, h: number, k: number, color: string, lw: number): void {
    if (k <= 0) return
    const P = 2 * (w + h)
    let L = P * c01(k)
    const pts: Array<[number, number]> = [[bx + w, by], [bx + w, by + h], [bx, by + h], [bx, by]]
    const seg = [w, h, w, h]
    c.beginPath()
    c.moveTo(bx, by)
    let px = bx
    let py = by
    for (let i = 0; i < 4 && L > 0; i++) {
        const f = Math.min(1, L / seg[i])
        const [qx, qy] = pts[i]
        c.lineTo(lerp(px, qx, f), lerp(py, qy, f))
        L -= seg[i]
        px = qx
        py = qy
    }
    c.strokeStyle = color
    c.lineWidth = lw
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke()
}
const labelBoxCallout: MvArt = {
    id: 'label-box-callout',
    uses: [['look', [{ key: 'bg', is: ['look'] }]]],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -16 },
        { at: 1.0, sfx: 'swipe', gain: -14 },
        { at: 1.6, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U } = x
        const lines = plist(x, 'lines').slice(0, 7)
        if (!lines.length) lines.push('（配料）')
        const pick = Math.max(1, Math.min(lines.length, Math.round(x.n('pick', 3)))) - 1
        const note = x.s('note', '看这行').trim()
        const amount = x.s('amount', '250 ml').trim()
        const W0 = 560
        const LH = 34
        const H0 = 120 + lines.length * LH + 230
        const ink = '#2A2620'
        const red = '#E5484D'
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const k = x.k(0.02, 0.55, E.p3)
            about(c, (W0 * U) / 2, (H0 * U) / 2, lerp(0.94, 1, k), lerp(-0.06, -0.02, k))
            c.save()
            shadowOn(c, 'rgba(0,0,0,0.4)', 36 * U, 14 * U)
            fillR(c, 0, 0, W0 * U, H0 * U, 6 * U, '#F3EFE6')
            shadowOff(c)
            c.restore()
            const px = 34 * U
            text(c, x.s('title', '配料表'), px, 56 * U, { size: 36 * U, weight: 500, kind: 'serif', color: ink, maxW: W0 * U * 0.6 })
            if (amount) text(c, amount, W0 * U - px, 52 * U, { size: 20 * U, weight: 800, kind: 'serif', color: ink, align: 'right' })
            line(c, px, 84 * U, W0 * U - px, 84 * U, al(ink, 0.5), 1.5 * U)
            const y0 = 112 * U
            lines.forEach((l, i) => {
                text(c, l, px, y0 + i * LH * U, { size: 19 * U, weight: i === pick ? 800 : 600, color: ink, maxW: W0 * U - px * 2 })
            })
            // 下半张：使用说明（灰条）+ 条码 + 小字
            const yb = y0 + lines.length * LH * U + 10 * U
            line(c, px, yb, W0 * U - px, yb, al(ink, 0.3), 1 * U)
            text(c, x.s('usage', '贮存方法'), px, yb + 28 * U, { size: 15 * U, weight: 800, color: ink, maxW: 70 * U })
            for (let i = 0; i < 3; i++) fillR(c, px + (i ? 0 : 76 * U), yb + 22 * U + i * 22 * U, (W0 * U - px * 2 - (i ? 0 : 76 * U)) * (i === 2 ? 0.55 : 1), 7 * U, 3 * U, al(ink, 0.22))
            const r = x.rand(41)
            let bxx = px
            const bTop = yb + 100 * U
            while (bxx < px + 220 * U) {
                const bw = (1 + Math.floor(r() * 3)) * 1.6 * U
                c.fillStyle = ink
                c.fillRect(bxx, bTop, bw, 70 * U)
                bxx += bw + (1 + Math.floor(r() * 2)) * 1.8 * U
            }
            text(c, '6 912345 678906', px, bTop + 86 * U, { size: 12 * U, weight: 600, kind: 'mono', color: ink })
            x.s('fine', '生产日期：见瓶身|保质期：12 个月|产地：中国')
                .split(/\s*\|\s*/)
                .filter(Boolean)
                .slice(0, 3)
                .forEach((s, i) => text(c, s, W0 * U - px, bTop + 14 * U + i * 22 * U, { size: 12 * U, weight: 600, color: al(ink, 0.7), align: 'right', maxW: W0 * U - px * 2 - 240 * U }))
            // 红框
            const lw = measure(c, lines[pick], { size: 19 * U, weight: 800 })
            const ry = y0 + pick * LH * U
            traceRect(c, px - 8 * U, ry - 17 * U, Math.min(lw, W0 * U - px * 2) + 16 * U, 34 * U, x.k(1.0, 0.55, E.p2io), red, 3.5 * U)
            if (note) {
                const nk = x.k(1.6, 0.4, backOut(2.2))
                if (nk > 0) {
                    c.save()
                    about(c, W0 * U - 40 * U, 4 * U, nk, 0.12)
                    chip(x, note, W0 * U - 40 * U, 4 * U, { size: 16 * U, align: 'right', bg: red, fg: '#FFFFFF', weight: 800 })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}
// ── 清单上锁步骤揭晓 ─────────────────────────────────────────────────
const lockedListReveal: MvArt = {
    id: 'locked-list-reveal',
    uses: ['accent', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -18 },
        { at: 0.35, sfx: 'type', gain: -18 },
        { at: 2.75, sfx: 'tick', gain: -14 },
        { at: 3.35, sfx: 'reveal', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = x.list('items', '调研,写稿,录制,隐藏步骤,发布').slice(0, 6)
        while (items.length < 3) items.push(`步骤 ${items.length + 1}`)
        const n = items.length
        const lr = Math.round(x.n('locked', 4))
        const locked = lr >= 1 && lr <= n ? lr - 1 : -1
        const unlock = x.b('unlock', true)
        const RW = 360
        const RH = 60
        const G = 12
        const W0 = RW
        const H0 = n * RH + (n - 1) * G
        const typeAt = (i: number): number => 0.35 + i * 0.3
        const fAt = typeAt(n) + 0.9
        const uAt = fAt + 0.6
        c.save()
        if (stage(x, W0, H0, 0.02, { max: 2.4 }) > 0) {
            const fk = locked >= 0 ? x.k(fAt, 0.4, E.p2) : 0
            const uk = locked >= 0 && unlock ? x.k(uAt, 0.45, E.p3) : 0
            items.forEach((it, i) => {
                const k = x.k(0.05 + i * 0.06, 0.4, E.p3)
                if (k <= 0) return
                const y = i * (RH + G) * U
                const isL = i === locked
                c.save()
                c.globalAlpha *= c01(k * 1.6) * (isL ? 1 : recede(x, 0.5 * fk))
                c.translate((1 - k) * roomShift(x, { x: 0, y, w: RW * U, h: RH * U }, -30, 0)[0] * U, 0)
                let shx = 0
                if (isL && !unlock && fk > 0) shx = Math.sin(x.T * 40) * 4 * U * x.k(fAt + 0.3, 0.1, E.lin) * (1 - x.k(fAt + 0.7, 0.2, E.lin))
                c.translate(shx, 0)
                // 编号格
                const hot = isL ? Math.max(uk, unlock ? 0 : fk * 0.3) : 0
                fillR(c, 0, y, RH * U, RH * U, 12 * U, hot > 0.5 ? pal.accent : pal.surface2)
                text(c, String(i + 1), (RH * U) / 2, y + (RH * U) / 2, { size: 22 * U, weight: 900, color: hot > 0.5 ? byLook(x, pal.ink, '#FFFFFF') : pal.ink, align: 'center' })
                const bx = RH * U + 10 * U
                const bw = RW * U - bx
                pane(x, bx, y, bw, RH * U, 12 * U, { rim: isL ? fk : 0, halo: isL ? uk * 0.8 : 0 })
                if (isL && uk > 0) {
                    c.save()
                    c.globalAlpha *= uk
                    const g = c.createLinearGradient(bx, 0, bx + bw, 0)
                    g.addColorStop(0, pal.accent)
                    g.addColorStop(1, tint(pal.accent, -0.2))
                    fillR(c, bx, y, bw, RH * U, 12 * U, g)
                    c.restore()
                }
                if (isL) {
                    const open = uk
                    // 浅色卡面：还没打开时锁在白卡上，换深色锁；打开后压在主色上，照旧白色
                    const onLit = pal.dark || uk > 0.5
                    fillR(c, bx + 14 * U, y + 12 * U, 32 * U, 32 * U, 8 * U, onLit ? 'rgba(255,255,255,0.12)' : faint(x, 0.08))
                    glyph(c, open > 0.5 ? 'lock-open' : 'lock', bx + 30 * U, y + (RH * U) / 2, 18 * U, onLit ? '#FFFFFF' : pal.ink)
                    if (uk > 0) {
                        const s = typed(it, x.k(uAt + 0.15, 0.5, E.lin))
                        const w = text(c, s, bx + 58 * U, y + (RH * U) / 2, { size: 22 * U, weight: 800, color: '#FFFFFF', maxW: bw - 80 * U })
                        if (x.k(uAt + 0.15, 0.5, E.lin) < 1) fillR(c, bx + 60 * U + w, y + 16 * U, 3 * U, 24 * U, 1, '#FFFFFF')
                    } else fillR(c, bx + 58 * U, y + 23 * U, bw * 0.4, 10 * U, 5 * U, faint(x, 0.14))
                } else {
                    const tk = x.k(typeAt(i), 0.3, E.lin)
                    if (tk <= 0) fillR(c, bx + 18 * U, y + 23 * U, bw * 0.3, 10 * U, 5 * U, faint(x, 0.12))
                    else {
                        const w = text(c, typed(it, tk), bx + 18 * U, y + (RH * U) / 2, { size: 22 * U, weight: 800, color: pal.ink, maxW: bw - 40 * U })
                        if (tk < 1) fillR(c, bx + 20 * U + w, y + 16 * U, 3 * U, 24 * U, 1, pal.accent)
                    }
                    fadeOver(x, 0, y, RH * U, RH * U, 12 * U, 0.5 * fk)
                    fadeOver(x, bx, y, bw, RH * U, 12 * U, 0.5 * fk)
                }
                c.restore()
            })
        }
        c.restore()
    }
}
// ── 工具图标一字排开 ─────────────────────────────────────────────────
const TILE_LOOK: Array<[string, string, string]> = [
    ['#B57BFF', '#7C3AED', 'message-circle'],
    ['#34E0C4', '#0D9488', 'bolt'],
    ['#60A5FA', '#2563EB', 'sparkles'],
    ['#FDBA74', '#EA580C', 'code']
]
const logoRow: MvArt = {
    id: 'logo-row',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.2,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const eq = x.s('mode', 'row').trim() === 'equation'
        const paths = x.list('tiles')
        const cnt = Math.max(2, Math.min(4, Math.round(x.n('count', 3))))
        const n = paths.length ? Math.min(6, paths.length) : cnt
        const labels = x.list('labels')
        const title = x.s('title', '我的工具').trim()
        const res = x.s('result').trim()
        const showRes = eq && !!res
        const beat = Math.max(0.1, x.n('beat', 0.4))
        const S = 110
        const G = eq ? 74 : 26
        const resPic = showRes && /[\\/.]/.test(res) ? motionPicture(res) : null
        const total = n + (showRes ? 1 : 0)
        const W0 = total * S + (total - 1) * G
        const top = title ? 44 : 0
        const H0 = top + S + (labels.length ? 40 : 0)
        const side = x.s('side', 'left').trim() === 'right' ? 1 : 0
        c.save()
        if (stage(x, W0, H0, 0.02, { ax: x.P ? 0 : side, ay: 0, max: 2 }) > 0) {
            if (title) {
                const tk = x.k(0.05, 0.4, E.p3)
                const tw = text(c, title, 0, 16 * U, { size: 18 * U, weight: 800, color: pal.ink, a: tk })
                line(c, 0, 32 * U, tw * tk, 32 * U, pal.accent, 2.5 * U)
            }
            const tileAt = (i: number): number => 0.1 + i * beat
            const drawTile = (i: number, bx: number, by: number): void => {
                const s = S * U
                c.save()
                shadowOn(c, 'rgba(0,0,0,0.35)', 18 * U, 8 * U)
                const p = paths[i] ? motionPicture(paths[i]) : null
                if (p) {
                    c.save()
                    rr(c, bx, by, s, s, s * 0.26)
                    c.clip()
                    coverImg(c, p, bx, by, s, s, 0)
                    c.restore()
                } else if (i === 0 && !paths.length) markTile(x, bx, by, s, { r: s * 0.26 })
                else {
                    const [a, b, g] = TILE_LOOK[(i - (paths.length ? 0 : 1) + TILE_LOOK.length) % TILE_LOOK.length]
                    const gr = c.createLinearGradient(bx, by, bx, by + s)
                    gr.addColorStop(0, a)
                    gr.addColorStop(1, b)
                    fillR(c, bx, by, s, s, s * 0.26, gr)
                    shadowOff(c)
                    glyph(c, g, bx + s / 2, by + s / 2, s * 0.46, '#FFFFFF', { fill: g === 'bolt' })
                }
                c.restore()
            }
            for (let i = 0; i < total; i++) {
                const k = x.k(tileAt(i), 0.45, backOut(2))
                if (k <= 0) continue
                const bx = i * (S + G) * U
                const by = top * U
                c.save()
                c.globalAlpha *= c01(k * 2)
                // 透明底卡：一排两头的图标贴着区域边，弹出时不过冲（不出区域）；停稳后 k = 1，画面不变
                about(c, bx + (S * U) / 2, by + (S * U) / 2, lerp(0.4, 1, x.alpha && (i === 0 || i === total - 1) ? Math.min(1, k) : k))
                if (i < n) drawTile(i, bx, by)
                else if (resPic) {
                    c.save()
                    rr(c, bx, by, S * U, S * U, S * U * 0.26)
                    c.clip()
                    coverImg(c, resPic, bx, by, S * U, S * U, 0)
                    c.restore()
                } else {
                    pane(x, bx, by, S * U, S * U, S * U * 0.26, { tone: 'accent' })
                    text(c, res, bx + (S * U) / 2, by + (S * U) / 2, { size: 26 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: S * U - 16 * U })
                }
                if (labels[i]) text(c, labels[i], bx + (S * U) / 2, by + S * U + 22 * U, { size: 16 * U, weight: 700, color: al(pal.ink, 0.8), align: 'center', maxW: S * U + G * U })
                c.restore()
                // 等式符号
                if (eq && i > 0) {
                    const ok = x.k(tileAt(i) - beat / 2, 0.3, backOut(2))
                    if (ok > 0) text(c, i === n && showRes ? '=' : '+', bx - (G * U) / 2, by + (S * U) / 2, { size: 44 * U, weight: 900, color: pal.ink, align: 'center', a: ok })
                }
            }
        }
        c.restore()
    }
}
// ── 放大镜看细节 ─────────────────────────────────────────────────────
const magnifierLoupe: MvArt = {
    id: 'magnifier-loupe',
    uses: ['accent', 'accent2', 'look'],
    still: 1.6,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -14 },
        { at: 0.9, sfx: 'zoom', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const tg = x.s('target', '40.2,49.7').split(/\s*,\s*/).map(Number)
        const tx = isFinite(tg[0]) ? tg[0] : 50
        const ty = isFinite(tg[1]) ? tg[1] : 50
        const zoom = Math.max(1.5, Math.min(3.5, x.n('zoom', 2.3)))
        const pic = x.pic('image') ?? x.pic('screen1') ?? undefined
        const WW = 760
        const WH = 560
        c.save()
        if (stage(x, WW, WH, 0.02) > 0) {
            const win = windowBox(x, 0, 0, WW * U, WH * U, { url: x.s('title').trim() || 'example.com', tone: winTone(x) })
            const S = win.s
            screen(x, S.x, S.y, S.w, S.h, 1, { pic })
            win.done()
            const k = x.k(0.1, 0.9, E.p3io)
            const px = S.x + (tx / 100) * S.w
            const py = S.y + (ty / 100) * S.h
            // 透明底卡：镜子的起点收到镜片和镜柄（右下伸出约 275U）不伸出窗口，入场不出区域；停稳在 (px, py)，画面不变
            const lx0 = x.alpha ? Math.max(Math.min(px, S.x + S.w * 0.95), Math.min(S.x + S.w * 0.95, S.x + S.w - 275 * U)) : S.x + S.w * 0.95
            const ly0 = x.alpha ? Math.max(Math.min(py, S.y + S.h * 0.72), Math.min(S.y + S.h * 0.72, S.y + S.h - 275 * U)) : S.y + S.h * 0.72
            const lx = lerp(lx0, px, k)
            const ly = lerp(ly0, py, k)
            const R = lerp(210, 185, k) * U
            const zk = lerp(1.3, zoom, x.k(0.6, 0.7, E.p3))
            // 镜柄
            c.save()
            c.translate(lx, ly)
            c.rotate(-0.78)
            shadowOn(c, 'rgba(0,0,0,0.5)', 24 * U, 10 * U)
            const hg = c.createLinearGradient(-12 * U, 0, 12 * U, 0)
            hg.addColorStop(0, '#2B2B31')
            hg.addColorStop(0.5, '#4A4A52')
            hg.addColorStop(1, '#18181C')
            fillR(c, -13 * U, R + 8 * U, 26 * U, 150 * U, 12 * U, hg)
            shadowOff(c)
            fillR(c, -15 * U, R + 2 * U, 30 * U, 20 * U, 4 * U, pal.accent)
            c.restore()
            // 镜片：放大的画面
            c.save()
            c.beginPath()
            c.arc(lx, ly, R, 0, Math.PI * 2)
            c.clip()
            c.fillStyle = '#121117'
            c.fillRect(lx - R, ly - R, R * 2, R * 2)
            c.translate(lx, ly)
            c.scale(zk, zk)
            c.translate(-lx, -ly)
            screen(x, S.x, S.y, S.w, S.h, 1, { pic })
            const gl = c.createRadialGradient(lx - R * 0.4, ly - R * 0.5, 0, lx, ly, R)
            gl.addColorStop(0, 'rgba(255,255,255,0.18)')
            gl.addColorStop(1, 'rgba(255,255,255,0)')
            c.restore()
            c.save()
            c.beginPath()
            c.arc(lx, ly, R, 0, Math.PI * 2)
            c.fillStyle = gl
            c.fill()
            const rg = c.createLinearGradient(lx - R, ly - R, lx + R, ly + R)
            rg.addColorStop(0, '#F4F5F8')
            rg.addColorStop(0.5, '#8C9099')
            rg.addColorStop(1, '#E1E3E8')
            c.lineWidth = 9 * U
            c.strokeStyle = rg
            c.stroke()
            c.restore()
            const lb = x.s('label').trim()
            if (lb) {
                const bk = x.k(1.1, 0.35, backOut(2))
                if (bk > 0) {
                    c.save()
                    about(c, lx, ly + R + 30 * U, bk)
                    chip(x, lb, lx, ly + R + 30 * U, { size: 17 * U, align: 'center', bg: pal.accent, fg: '#FFFFFF', weight: 800 })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}
// ── 一生多发散导图 ───────────────────────────────────────────────────
const mindMap: MvArt = {
    id: 'mind-map',
    // 品牌名只在中心节点写了 {brand} 时用
    uses: [['brand', [{ key: 'centre', has: '{brand}' }]], 'accent', 'look'],
    still: 3.2,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -14 },
        { at: 0.6, sfx: 'whoosh-soft', gain: -18 },
        { at: 0.8, sfx: 'pop', gain: -20 },
        { at: 1.1, sfx: 'pop', gain: -20 },
        { at: 2.5, sfx: 'electric-charge', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const br = x.list('branches', '短视频切片,邮件简报,博客文章,播客,图文帖,课程').slice(0, 6)
        while (br.length < 3) br.push(`分支 ${br.length + 1}`)
        const gl = x.list('glyphs')
        const n = br.length
        const heroRaw = Math.round(x.n('hero', 0))
        const hero = heroRaw >= 1 && heroRaw <= n ? heroRaw - 1 : -1
        const centre = withBrand(x.s('centre', '一条视频'), x.brand)
        const W0 = x.P ? 440 : 620
        const H0 = 420
        const cx = (W0 * U) / 2
        const cy = (H0 * U) / 2
        const rx = (W0 / 2 - 70) * U
        const ry = (H0 / 2 - 70) * U
        const flash = 2.5
        c.save()
        if (stage(x, W0, H0, 0.02, { max: 2.3 }) > 0) {
            const NS = 58 * U
            br.forEach((b, i) => {
                const at = 0.6 + i * 0.12
                const lk = x.k(at, 0.4, E.p3)
                if (lk <= 0) return
                const a = ((-150 + (i * 360) / n) * Math.PI) / 180
                const nx = cx + Math.cos(a) * rx
                const ny = cy + Math.sin(a) * ry
                const f = x.k(flash + i * 0.05, 0.25, E.p2)
                const off = hero === i ? 0 : x.k(flash + 0.5 + i * 0.05, 0.4, E.p2)
                const lit = f * (1 - off)
                line(c, cx, cy, lerp(cx, nx, lk), lerp(cy, ny, lk), al(lit > 0.3 ? pal.accent : pal.ink, 0.35 + 0.4 * lit), 2 * U)
                const k = x.k(at + 0.25, 0.4, backOut(2))
                if (k <= 0) return
                c.save()
                about(c, nx, ny, lerp(0.4, 1, k) * (1 + 0.08 * lit))
                if (lit > 0) glowAt(c, nx, ny, NS * 1.2, pal.accent, 0.5 * lit)
                glyphTile(x, gname(b, gl[i] ?? '', i), nx - NS / 2, ny - NS / 2, NS, { accent: lit })
                const up = Math.sin(a) < -0.2
                chip(x, b, nx, up ? ny - NS / 2 - 18 * U : ny + NS / 2 + 18 * U, { size: 14 * U, align: 'center', bg: 'rgba(10,10,14,0.85)', fg: '#FFFFFF', weight: 800 })
                c.restore()
            })
            const k = x.k(0.1, 0.45, backOut(2))
            if (k > 0) {
                c.save()
                about(c, cx, cy, k)
                glowAt(c, cx, cy, 140 * U, pal.accent, 0.4)
                const w = measure(c, centre, { size: 22 * U, weight: 900 }) + 84 * U
                c.save()
                shadowOn(c, 'rgba(0,0,0,0.4)', 20 * U, 8 * U)
                fillR(c, cx - w / 2, cy - 28 * U, w, 56 * U, 28 * U, '#1A1820')
                shadowOff(c)
                c.restore()
                strokeR(c, cx - w / 2, cy - 28 * U, w, 56 * U, 28 * U, al(pal.accent, 0.6), 1.5 * U)
                circ(c, cx - w / 2 + 28 * U, cy, 18 * U, pal.accent)
                glyph(c, gname('', x.s('centreGlyph', 'spark')), cx - w / 2 + 28 * U, cy, 18 * U, '#FFFFFF')
                text(c, centre, cx - w / 2 + 56 * U, cy, { size: 22 * U, weight: 900, color: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}
// ── 一众同款挑出异类 ─────────────────────────────────────────────────
const oddOneOutHighlight: MvArt = {
    id: 'odd-one-out-highlight',
    uses: ['accent', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -18 },
        { at: 1.7, sfx: 'swipe', gain: -14 },
        { at: 2.05, sfx: 'ding', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const n = Math.max(4, Math.min(8, Math.round(x.n('count', 6))))
        const cols = x.P ? 2 : n <= 4 ? n : Math.ceil(n / 2)
        const rows = Math.ceil(n / cols)
        const S = 150
        const G = 18
        const W0 = cols * S + (cols - 1) * G
        const H0 = rows * S + (rows - 1) * G
        const oddRaw = Math.round(x.n('odd', 0))
        // 超过格子数取最后一块（原来退回中间那块，拧到头和默认一样）
        let odd = oddRaw >= 1 ? Math.min(n, oddRaw) - 1 : 0
        if (oddRaw < 1) {
            let best = Infinity
            for (let i = 0; i < n; i++) {
                const d = Math.hypot((i % cols) * (S + G) + S / 2 - W0 / 2, Math.floor(i / cols) * (S + G) + S / 2 - H0 / 2)
                if (d < best - 0.5) {
                    best = d
                    odd = i
                }
            }
        }
        const lab = x.s('label', '跟风')
        const oddLab = x.s('oddLabel', '原创')
        const g0 = gname(lab, x.s('glyph'), 0)
        const g1 = gname(oddLab, x.s('oddGlyph'), 1)
        const col = toneCol(x, x.s('tone', 'accent'))
        const fAt = 1.7
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const flip = x.k(fAt, 0.45, E.p2io)
            const dim = x.k(fAt + 0.2, 0.4, E.p2)
            for (let i = 0; i < n; i++) {
                const k = x.k(0.05 + i * 0.05, 0.4, backOut(1.5))
                if (k <= 0) continue
                const bx = (i % cols) * (S + G) * U
                const by = Math.floor(i / cols) * (S + G) * U
                const s = S * U
                const isO = i === odd
                const turned = isO && flip >= 0.5
                c.save()
                c.globalAlpha *= c01(k * 2) * (isO ? 1 : recede(x, 0.5 * dim))
                const sx = isO ? Math.abs(Math.cos(Math.PI * flip)) : 1
                about(c, bx + s / 2, by + s / 2, lerp(0.7, 1, k) * (turned ? 1 + 0.08 * dim : 1), 0, lerp(0.7, 1, k) * (turned ? 1 + 0.08 * dim : 1))
                c.translate(bx + s / 2, 0)
                c.scale(Math.max(0.02, sx), 1)
                c.translate(-(bx + s / 2), 0)
                if (turned) pane(x, bx, by, s, s, 20 * U, { fill: col, halo: dim * 0.8 })
                else pane(x, bx, by, s, s, 20 * U, { sheen: sweep(x, 0.5 + (i % cols) * 0.08, 0.9) })
                fillR(c, bx + s / 2 - 24 * U, by + s * 0.22, 48 * U, 48 * U, 12 * U, turned ? 'rgba(255,255,255,0.22)' : faint(x, 0.1))
                glyph(c, turned ? g1 : g0, bx + s / 2, by + s * 0.22 + 24 * U, 24 * U, turned ? '#FFFFFF' : byLook(x, '#FFFFFF', pal.ink))
                text(c, turned ? oddLab : lab, bx + s / 2, by + s * 0.76, { size: 20 * U, weight: 800, color: turned ? '#FFFFFF' : pal.ink, align: 'center', maxW: s - 16 * U })
                if (!isO) fadeOver(x, bx, by, s, s, 20 * U, 0.5 * dim)
                c.restore()
            }
        }
        c.restore()
    }
}
// ── 界面面板浮出讲解 ─────────────────────────────────────────────────
const panelLiftOut: MvArt = {
    id: 'panel-lift-out',
    uses: ['accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.9, sfx: 'whoosh-up', gain: -14 },
        { at: 1.5, sfx: 'type', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const r = pctRect(x.s('rect', '9.5,51.5,31,11.5'), [9.5, 51.5, 31, 11.5])
        const pic = x.pic('image') ?? x.pic('screen1') ?? undefined
        const WW = x.P ? 600 : 800
        const WH = x.P ? 640 : 500
        c.save()
        if (stage(x, WW, WH, 0.02) > 0) {
            const lk = x.k(0.9, 0.6, E.p3io)
            const win = windowBox(x, 0, 0, WW * U, WH * U, { url: x.s('title').trim() || 'example.com', tone: winTone(x) })
            const S = win.s
            screen(x, S.x, S.y, S.w, S.h, 1, { pic })
            if (lk > 0) {
                c.fillStyle = `rgba(0,0,0,${(0.55 * lk).toFixed(3)})`
                c.fillRect(S.x, S.y, S.w, S.h)
            }
            win.done()
            const rx = S.x + (r[0] / 100) * S.w
            const ry = S.y + (r[1] / 100) * S.h
            const rw = (r[2] / 100) * S.w
            const rh = (r[3] / 100) * S.h
            if (lk > 0) {
                const sc = lerp(1, Math.min(3.6, (WW * U * 1.08) / Math.max(rw, 1)), lk)
                const ccx = lerp(rx + rw / 2, (WW * U) / 2, lk)
                const ccy = lerp(ry + rh / 2, S.y + S.h * 0.4, lk)
                const w = rw * sc
                const h = rh * sc
                c.save()
                shadowOn(c, 'rgba(0,0,0,0.55)', 40 * U * lk, 20 * U * lk)
                fillR(c, ccx - w / 2, ccy - h / 2, w, h, 10 * U, '#121117')
                shadowOff(c)
                c.restore()
                c.save()
                rr(c, ccx - w / 2, ccy - h / 2, w, h, 10 * U)
                c.clip()
                c.translate(ccx, ccy)
                c.scale(sc, sc)
                c.translate(-(rx + rw / 2), -(ry + rh / 2))
                screen(x, S.x, S.y, S.w, S.h, 1, { pic })
                c.restore()
                c.save()
                shadowOn(c, al(pal.accent2, 0.8 * lk), 16 * U)
                strokeR(c, ccx - w / 2, ccy - h / 2, w, h, 10 * U, al(pal.accent2, lk), 3 * U)
                shadowOff(c)
                c.restore()
                const lb = x.s('label', '在这里输入').trim()
                if (lb) {
                    const bk = x.k(1.45, 0.3, backOut(2))
                    const tk = x.k(1.5, 0.6, E.lin)
                    if (bk > 0) {
                        const ly = ccy + h / 2 + 34 * U
                        c.save()
                        about(c, ccx, ly, bk)
                        const s = typed(lb, tk)
                        const bw = measure(c, lb, { size: 17 * U, weight: 800 }) + 50 * U
                        fillR(c, ccx - bw / 2, ly - 18 * U, bw, 36 * U, 10 * U, '#FFFFFF')
                        circ(c, ccx - bw / 2 + 16 * U, ly, 4 * U, pal.accent)
                        const tw = text(c, s, ccx - bw / 2 + 28 * U, ly, { size: 17 * U, weight: 800, color: '#17161C' })
                        if (Math.floor(x.T * 2.5) % 2 === 0 || tk < 1) fillR(c, ccx - bw / 2 + 30 * U + tw, ly - 11 * U, 2.5 * U, 22 * U, 1, '#17161C')
                        c.restore()
                    }
                }
            }
        }
        c.restore()
    }
}
// ── 优缺点双卡对比 ───────────────────────────────────────────────────
const prosCons: MvArt = {
    id: 'pros-cons',
    uses: ['look'],
    still: 3.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -18 },
        { at: 0.6, sfx: 'tick', gain: -18 },
        { at: 1.0, sfx: 'tick', gain: -18 },
        { at: 1.4, sfx: 'tick', gain: -18 },
        { at: 2.6, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const pros = x.list('pros', '省下几小时,全天不停工,几乎零成本').slice(0, 4)
        const cons = x.list('cons', '搭建要一天,需要人工核对').slice(0, 4)
        const wRaw = x.s('winner', 'auto').trim().toLowerCase()
        const winner = wRaw === 'pros' || wRaw === 'cons' ? wRaw : wRaw === 'none' ? '' : pros.length >= cons.length ? 'pros' : 'cons'
        const CW = 440
        const RH = 52
        const HH = 66
        const rows = Math.max(pros.length, cons.length, 1)
        const CH = HH + rows * RH + 14
        const side = !x.P
        const W0 = side ? CW * 2 + 24 : CW
        const H0 = side ? CH : CH * 2 + 20
        const rowAt = (isPro: boolean, i: number): number => 0.6 + i * 0.4 + (isPro ? 0 : 0.2)
        const last = Math.max(...pros.map((_, i) => rowAt(true, i)), ...cons.map((_, i) => rowAt(false, i)), 0.6)
        const wAt = last + 0.6
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const wk = winner ? x.k(wAt, 0.5, E.p2) : 0
            const card = (items: string[], title: string, isPro: boolean, bx: number, by: number, at: number): void => {
                const k = x.k(at, 0.45, E.p3)
                if (k <= 0) return
                const me = isPro ? 'pros' : 'cons'
                const win = winner === me
                const lose = !!winner && !win
                const col = isPro ? pal.ok : pal.bad
                c.save()
                c.globalAlpha *= c01(k * 1.5) * (lose ? recede(x, 0.5 * wk) : 1)
                c.translate(0, (1 - k) * 20 * U)
                if (win && wk > 0) glowAt(c, bx + (CW * U) / 2, by + CH * U * 0.5, CW * U * 0.6, pal.ok, 0.35 * wk)
                pane(x, bx, by, CW * U, CH * U, 16 * U)
                if (win && wk > 0) strokeR(c, bx, by, CW * U, CH * U, 16 * U, al(pal.ok, wk), 2.5 * U)
                circ(c, bx + 30 * U, by + 32 * U, 16 * U, col)
                if (isPro) tick(c, bx + 30 * U, by + 32 * U, 17 * U, '#FFFFFF')
                else cross(c, bx + 30 * U, by + 32 * U, 6 * U, 1, '#FFFFFF', 3.5 * U)
                text(c, title, bx + 58 * U, by + 32 * U, { size: 30 * U, weight: 900, color: pal.ink, maxW: CW * U - 120 * U })
                const shown = items.filter((_, i) => x.T >= rowAt(isPro, i)).length
                text(c, String(shown), bx + CW * U - 22 * U, by + 32 * U, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.5), align: 'right' })
                items.forEach((it, i) => {
                    const rk = x.k(rowAt(isPro, i), 0.35, E.p3)
                    if (rk <= 0) return
                    const y = by + (HH + i * RH) * U
                    c.save()
                    c.globalAlpha *= rk
                    c.translate((1 - rk) * 16 * U, 0)
                    fillR(c, bx + 12 * U, y, CW * U - 24 * U, (RH - 6) * U, 9 * U, faint(x, 0.05))
                    circ(c, bx + 32 * U, y + ((RH - 6) * U) / 2, 9 * U, al(col, 0.25))
                    if (isPro) tick(c, bx + 32 * U, y + ((RH - 6) * U) / 2, 10 * U, col)
                    else cross(c, bx + 32 * U, y + ((RH - 6) * U) / 2, 3.5 * U, 1, col, 2.2 * U)
                    text(c, it, bx + 56 * U, y + ((RH - 6) * U) / 2, { size: 24 * U, weight: 700, color: pal.ink, maxW: CW * U - 80 * U })
                    c.restore()
                })
                if (lose) fadeOver(x, bx, by, CW * U, CH * U, 16 * U, 0.5 * wk)
                c.restore()
            }
            card(pros, x.s('prosTitle', '优点'), true, 0, 0, 0.05)
            card(cons, x.s('consTitle', '缺点'), false, side ? (CW + 24) * U : 0, side ? 0 : (CH + 20) * U, 0.15)
        }
        c.restore()
    }
}
// ── 旋钮调参看连锁反应 ───────────────────────────────────────────────
const rateDialKnob: MvArt = {
    id: 'rate-dial-knob',
    uses: ['accent', 'accent2', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.5, sfx: 'number-roll', gain: -14 },
        { at: 2.2, sfx: 'notify-soft', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const lo = x.n('min', 0)
        const hi0 = x.n('max', 10)
        const hi = hi0 > lo ? hi0 : lo + 1
        const from = x.n('from', 2)
        const to = x.n('to', 7)
        const unit = x.s('unit', '%')
        const eff = x.list('effects', '+月供,-存款,-消费').slice(0, 3)
        const R = 120
        const W0 = R * 2 + 40 + 180
        const H0 = R * 2 + 30 + (eff.length ? 70 : 0)
        c.save()
        if (stage(x, W0, H0, 0.02, { max: 2.2 }) > 0) {
            const cx = (R + 10) * U
            const cy = (R + 10) * U
            const tk = x.k(1.5, 0.7, E.p3io)
            const v = lerp(from, to, tk)
            const f = c01((v - lo) / (hi - lo))
            const a0 = Math.PI * 0.75
            const span = Math.PI * 1.5
            // 表盘
            c.save()
            shadowOn(c, 'rgba(0,0,0,0.5)', 30 * U, 12 * U)
            circ(c, cx, cy, R * U, '#16151B')
            shadowOff(c)
            c.restore()
            c.beginPath()
            c.arc(cx, cy, (R - 10) * U, a0, a0 + span)
            c.strokeStyle = 'rgba(255,255,255,0.1)'
            c.lineWidth = 6 * U
            c.stroke()
            c.beginPath()
            c.arc(cx, cy, (R - 10) * U, a0, a0 + span * f)
            c.strokeStyle = pal.accent
            c.lineWidth = 6 * U
            c.stroke()
            for (let i = 0; i <= 40; i++) {
                const a = a0 + (span * i) / 40
                const r1 = (R - 22) * U
                const r2 = (R - (i % 5 ? 28 : 34)) * U
                line(c, cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * r2, cy + Math.sin(a) * r2, i / 40 <= f ? al(pal.accent, 0.9) : 'rgba(255,255,255,0.25)', 1.5 * U)
            }
            // 刻度两头的数字压在表盘上（表盘两种卡面都是深色），固定浅色字
            text(c, String(lo), cx + Math.cos(a0) * (R - 46) * U, cy + Math.sin(a0) * (R - 46) * U, { size: 12 * U, weight: 700, color: al('#F4F2EE', 0.6), align: 'center' })
            text(c, String(hi), cx + Math.cos(a0 + span) * (R - 46) * U, cy + Math.sin(a0 + span) * (R - 46) * U, { size: 12 * U, weight: 700, color: al('#F4F2EE', 0.6), align: 'center' })
            // 旋钮
            const kr = (R - 50) * U
            const kg = c.createRadialGradient(cx - kr * 0.3, cy - kr * 0.3, 0, cx, cy, kr)
            kg.addColorStop(0, '#3A3940')
            kg.addColorStop(1, '#0E0E12')
            c.save()
            shadowOn(c, 'rgba(0,0,0,0.6)', 20 * U, 8 * U)
            circ(c, cx, cy, kr, kg)
            shadowOff(c)
            c.restore()
            if (tk > 0 && tk < 1) glowAt(c, cx, cy, R * U, pal.accent, 0.25 * Math.sin(Math.PI * tk))
            const ia = a0 + span * f
            line(c, cx + Math.cos(ia) * kr * 0.35, cy + Math.sin(ia) * kr * 0.35, cx + Math.cos(ia) * kr * 0.9, cy + Math.sin(ia) * kr * 0.9, pal.accent, 5 * U)
            // 数字
            const dec = Math.abs(to - Math.round(to)) > 1e-6 || Math.abs(from - Math.round(from)) > 1e-6 ? 1 : 0
            const nx = cx + R * U + 30 * U
            const nw = text(c, v.toFixed(dec), nx, cy - 6 * U, { size: 64 * U, weight: 900, kind: 'num', color: pal.ink })
            if (unit) text(c, unit, nx + nw + 4 * U, cy - 22 * U, { size: 24 * U, weight: 800, color: pal.accent })
            text(c, x.s('label', '利率'), nx, cy + 36 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.6) })
            // 连带影响
            eff.forEach((e, i) => {
                const ek = x.k(2.2 + i * 0.2, 0.35, backOut(2))
                if (ek <= 0) return
                const up = !e.startsWith('-')
                const lb = e.replace(/^[+-]\s*/, '')
                const ex = (10 + i * 150) * U
                const ey = (R * 2 + 50) * U
                c.save()
                about(c, ex + 60 * U, ey, ek)
                chip(x, `${up ? '↑' : '↓'} ${lb}`, ex, ey, { size: 21 * U, bg: up ? pal.accent : pal.accent2, fg: '#FFFFFF', weight: 800 })
                c.restore()
            })
        }
        c.restore()
    }
}
// ── 聚光灯只看这里 ───────────────────────────────────────────────────
const spotlightDim: MvArt = {
    id: 'spotlight-dim',
    uses: ['accent', 'accent2', 'look'],
    still: 1.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'reveal', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const r = pctRect(x.s('rect', '57.4,21.4,33,36'), [57.4, 21.4, 33, 36])
        const dim = Math.max(0.4, Math.min(0.9, x.n('dim', 78) / 100))
        const pic = x.pic('image') ?? x.pic('screen1') ?? undefined
        const WW = 760
        const WH = 560
        c.save()
        if (stage(x, WW, WH, 0.02) > 0) {
            const k = x.k(0.6, 0.6, E.p2io)
            const win = windowBox(x, 0, 0, WW * U, WH * U, { url: x.s('title').trim() || 'example.com', tone: winTone(x) })
            const S = win.s
            screen(x, S.x, S.y, S.w, S.h, 1, { pic })
            const rx = S.x + (r[0] / 100) * S.w
            const ry = S.y + (r[1] / 100) * S.h
            const rw = (r[2] / 100) * S.w
            const rh = (r[3] / 100) * S.h
            if (k > 0) {
                const pad = 10 * U
                c.save()
                c.beginPath()
                c.rect(S.x, S.y, S.w, S.h)
                // 挖洞要往同一条路径里加（rr 会清路径，原来只把亮区涂黑了，正好反过来）
                rrAdd(c, rx - pad, ry - pad, rw + pad * 2, rh + pad * 2, 12 * U)
                c.fillStyle = `rgba(4,4,8,${(dim * k).toFixed(3)})`
                c.fill('evenodd')
                c.restore()
                strokeR(c, rx - pad, ry - pad, rw + pad * 2, rh + pad * 2, 12 * U, `rgba(255,255,255,${(0.35 * k).toFixed(3)})`, 1.5 * U)
            }
            win.done()
            const lb = x.s('label').trim()
            if (lb) {
                const bk = x.k(1.0, 0.35, backOut(2))
                if (bk > 0) {
                    const ly = Math.max(ry - 34 * U, S.y + 20 * U)
                    c.save()
                    about(c, rx + rw / 2, ly, bk)
                    chip(x, lb, rx + rw / 2, ly, { size: 17 * U, align: 'center', bg: pal.accent, fg: '#FFFFFF', weight: 800 })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}
// ── 步骤括起来命名 ───────────────────────────────────────────────────
const stepBracketLabel: MvArt = {
    id: 'step-bracket-label',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -18 },
        { at: 0.45, sfx: 'pop', gain: -18 },
        { at: 0.8, sfx: 'pop', gain: -18 },
        { at: 1.25, sfx: 'swipe', gain: -16 },
        { at: 1.8, sfx: 'ding', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const steps = x.list('steps', '发布,看数据,优化').slice(0, 5)
        while (steps.length < 2) steps.push(`步骤 ${steps.length + 1}`)
        const gl = x.list('glyphs')
        const n = steps.length
        const grp = x.s('group', '整套系统').trim()
        const PW = 250
        const PH = 60
        const G = 16
        const LW = 130
        const W0 = LW + 40 + PW
        const H0 = n * PH + (n - 1) * G
        const bAt = 0.1 + n * 0.35 + 0.15
        c.save()
        if (stage(x, W0, H0, 0.02, { max: 2.4 }) > 0) {
            const lit = x.k(bAt + 0.5, 0.4, E.p2)
            const px = (LW + 40) * U
            steps.forEach((s, i) => {
                const k = x.k(0.1 + i * 0.35, 0.4, E.p3)
                if (k <= 0) return
                const y = i * (PH + G) * U
                c.save()
                c.globalAlpha *= c01(k * 1.6)
                c.translate((1 - k) * roomShift(x, { x: px, y, w: PW * U, h: PH * U }, 30, 0)[0] * U, 0)
                pane(x, px, y, PW * U, PH * U, 14 * U, { sheen: sweep(x, bAt + 0.5 + i * 0.08, 0.8) })
                glyphTile(x, gname(s, gl[i] ?? '', i), px + 12 * U, y + 12 * U, 36 * U, { accent: x.k(bAt + 0.5 + i * 0.1, 0.3, E.p2) })
                text(c, s, px + 62 * U, y + (PH * U) / 2, { size: 22 * U, weight: 800, color: pal.ink, maxW: PW * U - 80 * U })
                c.restore()
            })
            // 左边的括号
            const bk = x.k(bAt, 0.5, E.p3io)
            if (bk > 0) {
                const bx = px - 18 * U
                const top = 6 * U
                const bot = H0 * U - 6 * U
                const mid = (top + bot) / 2
                const half = ((bot - top) / 2) * bk
                c.beginPath()
                c.moveTo(bx + 10 * U, mid - half)
                c.lineTo(bx, mid - half)
                c.lineTo(bx, mid + half)
                c.lineTo(bx + 10 * U, mid + half)
                c.strokeStyle = (lit > 0.5 ? pal.accent : al(pal.ink, 0.5))
                c.lineWidth = 2.5 * U
                c.lineJoin = 'round'
                c.stroke()
                line(c, bx - 14 * U * bk, mid, bx, mid, (lit > 0.5 ? pal.accent : al(pal.ink, 0.5)), 2.5 * U)
            }
            if (grp) {
                const gk = x.k(bAt + 0.5, 0.4, backOut(2))
                if (gk > 0) {
                    const gx = px - 40 * U
                    c.save()
                    about(c, gx, (H0 * U) / 2, gk)
                    chip(x, grp, gx, (H0 * U) / 2, { size: 17 * U, align: 'right', bg: pal.accent, fg: '#FFFFFF', weight: 800, maxW: LW * U })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}
// ── 发光时间线历程 ───────────────────────────────────────────────────
const timelineTrack: MvArt = {
    id: 'timeline-track',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.3, sfx: 'pop', gain: -16 },
        { at: 1.1, sfx: 'pop', gain: -16 },
        { at: 1.9, sfx: 'pop', gain: -16 },
        { at: 2.7, sfx: 'achievement', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const dates = x.list('dates', '2019,2021,2023,现在').slice(0, 6)
        const labs = x.list('labels', '第一个原型,十个团队,走向全球,{brand} 无处不在').map((s) => withBrand(s, x.brand))
        const n = Math.max(1, dates.length)
        if (!dates.length) dates.push('现在')
        const CW = 520
        const CH = 116
        const G = 20
        const LX = 30
        const W0 = LX + 30 + CW
        const H0 = n * CH + (n - 1) * G
        const at = (i: number): number => 0.3 + i * 0.8
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            let vis = 0
            for (let i = 0; i < n; i++) vis += x.k(at(i), 0.6, E.p3io)
            const visH = Math.max(1, vis) * (CH + G) - G
            const dy = ((H0 - visH) / 2) * U
            c.translate(0, dy)
            // 竖线（上下都伸出去）
            const lx = LX * U
            const g = c.createLinearGradient(0, -400 * U, 0, H0 * U + 400 * U)
            g.addColorStop(0, al(pal.accent2, 0))
            g.addColorStop(0.3, al(pal.accent2, 0.8))
            g.addColorStop(0.7, al(pal.accent, 0.8))
            g.addColorStop(1, al(pal.accent, 0))
            line(c, lx, -400 * U - dy, lx, H0 * U + 400 * U - dy, g, 2.5 * U)
            for (let i = 0; i < n; i++) {
                const k = x.k(at(i), 0.5, E.p3)
                const y = i * (CH + G) * U
                const cy = y + (CH * U) / 2
                const now = i === n - 1
                const lit = now ? x.k(at(i) + 0.2, 0.5, E.p2) : 0
                if (lit > 0) glowAt(c, lx, cy, 60 * U, pal.accent, lit)
                circ(c, lx, cy, (now ? 8 : 6) * U, k > 0 ? (now ? pal.accent : byLook(x, '#FFFFFF', pal.muted)) : al(pal.ink, 0.25))
                if (k <= 0) continue
                const bx = (LX + 30) * U
                c.save()
                c.globalAlpha *= c01(k * 1.6)
                c.translate((1 - k) * 40 * U, 0)
                pane(x, bx, y, CW * U, CH * U, 16 * U, { rim: lit, wash: lit * 0.8, halo: lit * 0.6 })
                text(c, dates[i], bx + 24 * U, y + 44 * U, { size: 46 * U, weight: 900, kind: 'num', color: now ? mixAccent(x, lit) : pal.ink, maxW: CW * U - 40 * U })
                if (labs[i]) text(c, labs[i], bx + 24 * U, y + 88 * U, { size: 22 * U, weight: 700, color: al(pal.ink, 0.65), maxW: CW * U - 40 * U })
                c.restore()
            }
        }
        c.restore()
    }
}
const mixAccent = (x: Mx, k: number): string => (k > 0.5 ? x.pal.accent : x.pal.ink)
// ── 判定卡打叉打勾 ───────────────────────────────────────────────────
const verdictCard: MvArt = {
    id: 'verdict-card',
    uses: ['accent', 'accent2', 'look'],
    still: 1.8,
    sounds: [
        { at: 0.02, sfx: 'whoosh', gain: -12 },
        { at: 1.0, sfx: 'error', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const st = x.s('stamp', 'x').trim().toLowerCase()
        const whip = x.s('entry', 'whip').trim() !== 'dot'
        const dir = x.s('from', 'left').trim() === 'right' ? 1 : -1
        const sAt = Math.max(0.2, x.n('stampAt', 1))
        const pic = x.pic('image') ?? x.pic('screen1') ?? undefined
        const WW = 460
        const WH = 300
        c.save()
        if (stage(x, WW, WH, 0.02, { max: 1.2 }) > 0) {
            const k = x.k(0.02, 0.4, E.p3)
            const hit = st === 'x' || st === 'check' ? x.k(sAt, 0.3, E.p2) : 0
            const col = st === 'check' ? pal.ok : pal.bad
            const card = (a: number): void => {
                c.save()
                c.globalAlpha *= a
                const win = windowBox(x, 0, 0, WW * U, WH * U, { url: x.s('title').trim() || 'example.com', tone: winTone(x) })
                screen(x, win.s.x, win.s.y, win.s.w, win.s.h, 1, { pic })
                if (hit > 0) {
                    c.fillStyle = `rgba(0,0,0,${(0.35 * hit).toFixed(3)})`
                    c.fillRect(win.s.x, win.s.y, win.s.w, win.s.h)
                }
                win.done()
                if (hit > 0) {
                    shadowOn(c, al(col, 0.8 * hit), 24 * U)
                    strokeR(c, 0, 0, WW * U, WH * U, 20 * U, al(col, 0.8 * hit), 2.5 * U)
                    shadowOff(c)
                }
                c.restore()
            }
            if (whip) {
                // 甩进来的距离收在区域里（透明底卡不出区域），拖影跟着同比例收
                const run = Math.abs(roomShift(x, { x: 0, y: 0, w: WW * U, h: WH * U }, 700 * dir, 0)[0]) / 700
                const off = (1 - k) * 700 * U * dir * run
                if (k < 1) for (let j = 3; j >= 1; j--) {
                    c.save()
                    c.translate(off + j * 60 * U * dir * (1 - k) * run, 0)
                    card(0.12 * (1 - k))
                    c.restore()
                }
                c.save()
                c.translate(off, 0)
                about(c, (WW * U) / 2, (WH * U) / 2, 1, (1 - k) * 0.12 * -dir)
                card(1)
                c.restore()
            } else {
                const s = backOut(1.6)(c01(k))
                c.save()
                about(c, (WW * U) / 2, (WH * U) / 2, lerp(0.05, 1, s))
                card(c01(k * 3))
                c.restore()
            }
            const sk = x.k(sAt, 0.45, E.p2)
            if (st === 'x' && sk > 0) {
                const sh = Math.sin(x.T * 60) * 4 * U * (1 - x.k(sAt + 0.1, 0.3, E.lin)) * c01(sk * 3)
                c.save()
                c.translate(sh, 0)
                shadowOn(c, al(pal.bad, 0.9), 24 * U)
                cross(c, (WW * U) / 2, (WH * U) / 2 + 20 * U, 62 * U, sk, pal.bad, 16 * U)
                shadowOff(c)
                c.restore()
            } else if (st === 'check' && sk > 0) okBadge(x, (WW * U) / 2, (WH * U) / 2 + 20 * U, 62 * U, sk)
        }
        c.restore()
    }
}
// @@NEXT
export const EXPLAIN_ART: MvArt[] = [bentoReveal, cardFanPick, cardGridFill, chainLinks, circleScribble, cornerLedger, explainerBuild, explodedUi, focusRingHop, glassWhiteboardWrite, icebergReveal, iconGridStamp, iconTrays, labelBoxCallout, lockedListReveal, logoRow, magnifierLoupe, mindMap, oddOneOutHighlight, panelLiftOut, prosCons, rateDialKnob, spotlightDim, stepBracketLabel, timelineTrack, verdictCard]
