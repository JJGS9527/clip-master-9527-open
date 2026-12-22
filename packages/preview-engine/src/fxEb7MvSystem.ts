/** 三维动效 风格9「动效卡片」· 系统界面 类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, avatar, backOut, c01, chip, circ, cursor, cursorPath, glowAt, glyph, lerp, line, markTile, measure, pane, person, pickGlyph, rr, screen, stage, text, tint, type MvArt, type Mx } from './fxEb7MvKit'

type C = CanvasRenderingContext2D
const plist = (x: Mx, key: string): string[] => x.s(key).split(/\s*\|\s*/).filter(Boolean)
/** 细线 / 浅底：深色卡面白、浅色卡面黑 */
const faint = (x: Mx, a: number): string => (x.pal.dark ? `rgba(255,255,255,${a})` : `rgba(20,18,28,${a})`)
/** 按卡面挑颜色：深色卡面用原来的颜色，浅色卡面换一套 */
const byLook = (x: Mx, dark: string, light: string): string => (x.pal.dark ? dark : light)
/** 窗口面：深色卡面深窗，浅色卡面亮窗 */
const win = (x: Mx): 'ink' | 'light' => (x.pal.dark ? 'ink' : 'light')
/** 字里的数字（「9,16,64,60」「9% 16%」都认） */
const numsIn = (s: string): number[] => (String(s ?? '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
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
function dots(x: Mx, px = 24, py = 26): void {
    ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(x.c, (px + i * 18) * x.U, py * x.U, 6 * x.U, col))
}
const APP_COL = ['#F5A524', '#8E8E96', '#3B82F6', '#22A06B', '#EC4899', '#7C5CFF', '#14B8A6', '#E5484D', '#0EA5E9']
/** 系统自带应用的图标（kit 的 pickGlyph 猜不到的这些先按名字认） */
const APP_GLYPH: Array<[RegExp, string]> = [
    [/相机|拍照/, 'camera'], [/备忘|便签/, 'notes'], [/时钟|闹钟/, 'alarm'], [/天气/, 'sun'], [/地图|导航/, 'map'], [/钱包/, 'wallet'], [/新闻|资讯/, 'news'],
    [/健康|运动/, 'heart'], [/图书|阅读/, 'book'], [/翻译/, 'language'], [/设置/, 'settings'], [/计算器/, 'calculator'], [/信息|短信/, 'message-circle'], [/评价|评分/, 'star']
]
const appGlyph = (name: string, i: number): string => APP_GLYPH.find(([re]) => re.test(name))?.[1] ?? pickGlyph(name, '', i)
/** 系统应用图标：圆角方块 + 图标（按名字猜） */
function appIcon(x: Mx, name: string, bx: number, by: number, s: number, i: number): void {
    const c = x.c
    const g = c.createLinearGradient(bx, by, bx, by + s)
    const col = APP_COL[i % APP_COL.length]
    g.addColorStop(0, col)
    g.addColorStop(1, al(col, 0.8))
    rr(c, bx, by, s, s, s * 0.24)
    c.fillStyle = g
    c.fill()
    glyph(c, appGlyph(name, i), bx + s / 2, by + s / 2, s * 0.46, '#FFFFFF', { lw: 2.2 })
}
/** 角标（红圆 / 胶囊，数字） */
function badge(x: Mx, s: string, cx: number, cy: number, r: number, k = 1): void {
    if (k <= 0) return
    const c = x.c
    const w = Math.max(r * 2, measure(c, s, { size: r * 1.1, weight: 900 }) + r)
    c.save()
    about(c, cx, cy, backOut(2.6)(c01(k)))
    rr(c, cx - w / 2, cy - r, w, r * 2, r)
    c.fillStyle = '#FF3B30'
    c.fill()
    c.strokeStyle = 'rgba(255,255,255,0.9)'
    c.lineWidth = r * 0.15
    c.stroke()
    text(c, s, cx, cy, { size: r * 1.1, weight: 900, color: '#FFFFFF', align: 'center' })
    c.restore()
}
/** 品牌域名 */
function domainOf(x: Mx): string {
    const b = x.brand.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
    return b ? `${b}.com` : 'example.com'
}

// ── 图标角标狂涨到99+ ────────────────────────────────────────────────

const appBadge: MvArt = {
    id: 'app-badge',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.6, sfx: 'notify-soft', gain: -18 },
        { at: 1.0, sfx: 'notify-soft', gain: -17 },
        { at: 1.4, sfx: 'notify-soft', gain: -16 },
        { at: 1.8, sfx: 'notify', gain: -14 },
        { at: 2.2, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U } = x
        const apps = x.list('apps')
        const cap = Math.max(1, Math.round(x.n('count', 99)))
        const others = [apps[0] ?? '备忘录', apps[1] ?? '设置', apps[2] ?? '翻译']
        const S = 110
        const W0 = 4 * S + 5 * 24
        const H0 = S + 76
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 34 * U)
            const ix = (i: number): number => (24 + i * (S + 24)) * U
            const iy = 24 * U
            appIcon(x, others[0], ix(0), iy, S * U, 0)
            // 品牌图标：每涨一档抖一下
            const vk = x.k(0.6, 1.8, (t) => t * t)
            const v = Math.round(cap * vk)
            const bump = v > 0 ? 1 + 0.08 * Math.sin(Math.PI * c01(((x.T - 0.6) % 0.4) / 0.2)) * (x.T < 2.4 ? 1 : 0) : 1
            c.save()
            about(c, ix(1) + S * U / 2, iy + S * U / 2, bump)
            markTile(x, ix(1), iy, S * U, { r: S * U * 0.24 })
            c.restore()
            appIcon(x, others[1], ix(2), iy, S * U, 1)
            appIcon(x, others[2], ix(3), iy, S * U, 2)
            if (v > 0) {
                const s = v >= 99 && cap >= 99 ? '99+' : String(v)
                badge(x, s, ix(1) + S * U - 6 * U, iy + 6 * U, 20 * U, x.k(0.6, 0.3))
            }
            const hot = x.k(2.2, 0.5)
            if (hot > 0 && hot < 1) {
                // 扩散圈只在卡片圆角框里
                c.save()
                rr(c, 0, 0, w, h, 34 * U)
                c.clip()
                c.beginPath()
                c.arc(ix(1) + S * U - 6 * U, iy + 6 * U, lerp(20, 60, hot) * U, 0, Math.PI * 2)
                c.strokeStyle = `rgba(255,59,48,${1 - hot})`
                c.lineWidth = 3 * U
                c.stroke()
                c.restore()
            }
            text(c, x.s('name') || x.brand, ix(1) + S * U / 2, iy + S * U + 26 * U, { size: 17 * U, weight: 800, color: x.pal.ink, align: 'center', maxW: (S + 20) * U })
        }
        c.restore()
    }
}

// ── 3D 应用图标登场 ──────────────────────────────────────────────────

const appIconHero: MvArt = {
    id: 'app-icon-hero',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.2,
    sounds: [
        { at: 0.05, sfx: 'whoosh-up', gain: -14 },
        { at: 0.7, sfx: 'pop', gain: -12 },
        { at: 1.2, sfx: 'notify', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const name = x.s('name') || x.brand
        const label = x.s('label')
        const n = Math.round(x.n('badge', 12))
        const W0 = 360
        const H0 = 360
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const s = 200 * U
            const k = x.k(0.05, 0.7, backOut(1.6))
            const spinA = (1 - c01(x.k(0.05, 0.9, E.p3))) * Math.PI * 1.2
            const cx = w / 2
            const cy = 120 * U
            const tk = x.k(0.7, 0.4)
            // 地面的影子：名字出来时淡掉（参考帧里名字下面没有影子；不淡的话浅色卡面的深色名字压在黑影上看不清）
            c.save()
            c.globalAlpha *= 0.4 * c01(k) * (1 - 0.75 * tk)
            c.beginPath()
            c.ellipse(cx, cy + s * 0.62, s * 0.5 * c01(k), s * 0.08, 0, 0, Math.PI * 2)
            c.fillStyle = '#000000'
            c.fill()
            c.restore()
            c.save()
            about(c, cx, cy, lerp(0.3, 1, c01(k)), 0, lerp(0.3, 1, c01(k)) * Math.abs(Math.cos(spinA)) + 0.02)
            c.translate(0, -Math.sin(x.t * 2) * 4 * U)
            // 厚度：往下错开几层画暗色
            for (let d = 10; d > 0; d -= 2) {
                rr(c, cx - s / 2, cy - s / 2 + d * U, s, s, s * 0.24)
                c.fillStyle = al(pal.accent2, 0.5)
                c.fill()
            }
            markTile(x, cx - s / 2, cy - s / 2, s, { r: s * 0.24 })
            // 高光
            const g = c.createLinearGradient(cx - s / 2, cy - s / 2, cx + s / 2, cy + s / 2)
            g.addColorStop(0, 'rgba(255,255,255,0.35)')
            g.addColorStop(0.45, 'rgba(255,255,255,0)')
            rr(c, cx - s / 2, cy - s / 2, s, s, s * 0.24)
            c.fillStyle = g
            c.fill()
            c.restore()
            if (n > 0) badge(x, String(Math.round(n * x.k(1.2, 0.5))), cx + s / 2 - 8 * U, cy - s / 2 + 8 * U, 22 * U, x.k(1.2, 0.35))
            text(c, name, cx, cy + s * 0.72, { size: 30 * U, weight: 900, color: pal.ink, align: 'center', a: tk, maxW: w - 20 * U })
            if (label) text(c, label, cx, cy + s * 0.72 + 38 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.65), align: 'center', a: x.k(0.9, 0.4) })
        }
        c.restore()
    }
}

// ── 多任务切换选中应用 ───────────────────────────────────────────────

const appSwitcher: MvArt = {
    id: 'app-switcher',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
        { at: 0.4, sfx: 'swipe', gain: -14 },
        { at: 1.6, sfx: 'mouse-click', gain: -12 },
        { at: 1.7, sfx: 'whoosh-up', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const apps = x.list('apps').slice(0, 4)
        const name = x.s('name') || x.brand
        const shot = Math.max(1, Math.round(x.n('shot', 2)))
        const pickAt = 1.6
        c.save()
        c.fillStyle = byLook(x, '#08070A', '#E6E4E0')
        c.fillRect(0, 0, W, H)
        const cw = Math.min(W * 0.62, H * 0.42)
        const ch = cw * 1.9
        const cy = H / 2
        // 卡片横着滑过，停在品牌卡片上
        const cards = [apps[0], apps[1], name, apps[2], apps[3]].filter((s) => s !== undefined)
        const hi = cards.indexOf(name)
        const scroll = lerp(-1.5, hi, x.k(0.2, 1.3, E.p3io))
        const zoom = x.k(pickAt, 0.6, E.p3io)
        cards.forEach((nm, i) => {
            const off = i - scroll
            const isHero = i === hi
            let px = W / 2 + off * cw * 0.72
            let s = 1 - Math.min(0.15, Math.abs(off) * 0.08)
            let ww = cw
            let hh = ch
            if (isHero && zoom > 0) {
                ww = lerp(cw, W, zoom)
                hh = lerp(ch, H, zoom)
                px = lerp(px, W / 2, zoom)
                s = lerp(s, 1, zoom)
            } else if (zoom > 0) {
                c.save()
                c.globalAlpha *= 1 - zoom
            }
            const bx = px - (ww * s) / 2
            const by = cy - (hh * s) / 2
            text(c, nm ?? '', bx + 40 * U, by - 24 * U, { size: 18 * U, weight: 800, color: byLook(x, '#FFFFFF', pal.ink), a: 1 - zoom })
            if (isHero) markTile(x, bx, by - 36 * U, 26 * U, { r: 7 * U, a: 1 - zoom })
            else appIcon(x, nm ?? '', bx, by - 36 * U, 26 * U, i)
            c.save()
            rr(c, bx, by, ww * s, hh * s, lerp(22, 0, zoom) * U)
            c.clip()
            if (isHero) screen(x, bx, by, ww * s, hh * s, shot)
            else {
                c.fillStyle = ['#F4EFE2', '#FFFFFF', '#1C1B22', '#2A1E3A'][i % 4]
                c.fillRect(bx, by, ww * s, hh * s)
                const ink = i % 4 < 2 ? 'rgba(23,22,28,0.15)' : 'rgba(255,255,255,0.15)'
                text(c, nm ?? '', bx + 24 * U, by + 46 * U, { size: 26 * U, weight: 900, color: i % 4 < 2 ? '#17161C' : '#FFFFFF' })
                for (let l = 0; l < 14; l++) {
                    rr(c, bx + 24 * U, by + 90 * U + l * 40 * U, (ww * s - 48 * U) * (0.5 + 0.5 * ((l * 7 + i) % 5) / 5), 10 * U, 5 * U)
                    c.fillStyle = ink
                    c.fill()
                }
            }
            c.restore()
            if (!isHero && zoom > 0) c.restore()
        })
        if (x.T < pickAt + 0.2) {
            const cp = cursorPath([[0.8, W * 0.7, H * 0.85], [pickAt - 0.1, W / 2, H / 2, true]], x.T)
            cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.8, 0.3) * (1 - x.k(pickAt + 0.05, 0.15)) })
        }
        c.restore()
    }
}

// ── 玻璃电池充满电 ───────────────────────────────────────────────────

const batteryCharge: MvArt = {
    id: 'battery-charge',
    uses: ['look'],
    still: 3.4,
    sounds: [
        { at: 0.3, sfx: 'electric-charge', gain: -18 },
        { at: 2.9, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const from = Math.max(0, Math.min(99, x.n('from', 8)))
        const fullAt = 2.9
        const W0 = 560
        const H0 = 200
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const bw = 300 * U
            const bh = 120 * U
            const bx = 0
            const by = 20 * U
            const k = x.k(0.5, fullAt - 0.5, E.p2io)
            const v = Math.round(lerp(from, 100, k))
            const full = v >= 100
            const col = v < 20 ? '#E5484D' : v < 60 ? '#F5A524' : pal.ok
            // 充电线从右边插进来
            // 线和插头都留在卡片的范围里（原来从区域外 80U 伸进来，16:9 右半边时伸到画面边上）
            const plug = x.k(0.05, 0.3, E.p3io)
            const px = lerp(W0 * U - 70 * U, bw + 24 * U, plug)
            line(c, px + 40 * U, by + bh / 2, W0 * U, by + bh / 2, '#1A1A1E', 8 * U)
            rr(c, px, by + bh / 2 - 14 * U, 46 * U, 28 * U, 5 * U)
            c.fillStyle = '#C9CCD2'
            c.fill()
            c.fillStyle = '#9AA0A8'
            c.fillRect(px - 16 * U, by + bh / 2 - 8 * U, 18 * U, 16 * U)
            // 电池壳
            if (full) glowAt(c, bx + bw / 2, by + bh / 2, bw * 0.8, pal.ok, 0.6 * x.k(fullAt, 0.4) * (1 - 0.5 * x.k(fullAt + 0.5, 0.5)))
            rr(c, bx, by, bw, bh, 26 * U)
            c.fillStyle = byLook(x, 'rgba(20,20,26,0.75)', 'rgba(255,255,255,0.9)')
            c.fill()
            c.strokeStyle = byLook(x, 'rgba(255,255,255,0.25)', 'rgba(20,18,28,0.18)')
            c.lineWidth = 3 * U
            c.stroke()
            rr(c, bx + bw + 4 * U, by + bh / 2 - 20 * U, 12 * U, 40 * U, 4 * U)
            c.fillStyle = byLook(x, 'rgba(255,255,255,0.3)', 'rgba(20,18,28,0.25)')
            c.fill()
            const m = 8 * U
            const fw = (bw - 2 * m) * (v / 100)
            rr(c, bx + m, by + m, Math.max(24 * U, fw), bh - 2 * m, 20 * U)
            const g = c.createLinearGradient(0, by, 0, by + bh)
            g.addColorStop(0, al(col, 0.95))
            g.addColorStop(1, al(col, 0.75))
            c.fillStyle = g
            c.fill()
            // 往右流的光
            if (!full) {
                const f = (x.t * 1.2) % 1
                c.save()
                rr(c, bx + m, by + m, Math.max(24 * U, fw), bh - 2 * m, 20 * U)
                c.clip()
                const sg = c.createLinearGradient(bx + fw * f - 60 * U, 0, bx + fw * f + 60 * U, 0)
                sg.addColorStop(0, 'rgba(255,255,255,0)')
                sg.addColorStop(0.5, 'rgba(255,255,255,0.35)')
                sg.addColorStop(1, 'rgba(255,255,255,0)')
                c.fillStyle = sg
                c.fillRect(bx, by, bw, bh)
                c.restore()
            }
            const s = `${v}%`
            const tw = measure(c, s, { size: 48 * U, weight: 900, kind: 'num' })
            const pct = (col: string): void => {
                glyph(c, 'bolt', bx + bw / 2 - tw / 2 - 18 * U, by + bh / 2, 34 * U, col, { fill: true })
                text(c, s, bx + bw / 2 + 10 * U, by + bh / 2, { size: 48 * U, weight: 900, kind: 'num', color: col, align: 'center' })
            }
            if (pal.dark) pct('#FFFFFF')
            else {
                // 浅色壳上：空的那段用深字，电量那段里用白字
                pct(pal.ink)
                c.save()
                rr(c, bx + m, by + m, Math.max(24 * U, fw), bh - 2 * m, 20 * U)
                c.clip()
                pct('#FFFFFF')
                c.restore()
            }
            const doneNow = full && x.T >= fullAt + 0.4
            c.save()
            about(c, bx + bw / 2, by + bh + 28 * U, full ? lerp(0.7, 1, x.k(fullAt + 0.4, 0.35, backOut(2.4))) : 1)
            chip(x, doneNow ? x.s('done') : x.s('label'), bx + bw / 2, by + bh + 28 * U, { size: 15 * U, align: 'center', icon: doneNow ? 'check' : undefined, bg: doneNow ? pal.ok : byLook(x, 'rgba(20,20,26,0.75)', 'rgba(255,255,255,0.92)'), fg: doneNow ? '#FFFFFF' : byLook(x, '#FFFFFF', pal.ink) })
            c.restore()
        }
        c.restore()
    }
}

// ── 剪贴板历史一键粘贴 ───────────────────────────────────────────────

const clipboardHistory: MvArt = {
    id: 'clipboard-history',
    uses: ['accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.4, sfx: 'pop', gain: -18 },
        { at: 0.8, sfx: 'pop', gain: -18 },
        { at: 1.2, sfx: 'pop', gain: -18 },
        { at: 2.2, sfx: 'mouse-click', gain: -12 },
        { at: 2.3, sfx: 'whoosh-down', gain: -14 },
        { at: 2.8, sfx: 'type', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = plist(x, 'items').slice(0, 3)
        const pick = Math.min(items.length, Math.max(1, Math.round(x.n('pick', 3))))
        const shot = Math.max(1, Math.round(x.n('shot', 1)))
        const kinds = x.list('kinds')
        const ago = x.list('ago')
        // 显示顺序：最新的在最上面（第 1 行是 items[0]，第 2 行是复制的截图）；依次复制：最旧的先进来，每条进来时那一行亮一下
        const order: Array<{ s: string; img: boolean }> = [...items.slice(0, 1).map((s) => ({ s, img: false })), { s: x.s('shotLabel'), img: true }, ...items.slice(1).map((s) => ({ s, img: false }))]
        const inAt = (i: number): number => 0.4 + (order.length - 1 - i) * 0.4
        const pasteAt = 2.3
        const want = items[pick - 1] ?? items[0]
        const pickRow = Math.max(0, order.findIndex((o) => !o.img && o.s === want))
        const RH = 62
        const W0 = 520
        const H0 = 56 + order.length * RH + 20 + 200
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const ph = (56 + order.length * RH + 16) * U
            pane(x, 0, 0, w, ph, 18 * U, { tone: win(x) })
            glyph(c, 'clipboard-check', 28 * U, 28 * U, 16 * U, al(pal.ink, 0.7))
            text(c, x.s('title'), 46 * U, 28 * U, { size: 16 * U, weight: 900, color: pal.ink, maxW: w - 110 * U })
            const nIn = order.filter((_, i) => x.T >= inAt(i)).length
            chip(x, String(nIn), w - 20 * U, 28 * U, { size: 12 * U, align: 'right', bg: faint(x, 0.1) })
            order.forEach(({ s, img: isImg }, i) => {
                const k = x.k(inAt(i), 0.35, backOut(1.4))
                if (k <= 0) return
                const y = 52 * U + i * RH * U
                const hot = i === pickRow && x.T >= pasteAt - 0.4
                const fresh = x.k(inAt(i), 0.2) * (1 - x.k(inAt(i) + 0.3, 0.3))
                c.save()
                c.globalAlpha *= c01(k * 2)
                c.translate(0, (1 - k) * -14 * U)
                if (hot || fresh > 0) {
                    rr(c, 10 * U, y + 4 * U, w - 20 * U, RH * U - 8 * U, 10 * U)
                    c.fillStyle = hot ? pal.accent : al(pal.accent, 0.8 * fresh)
                    c.fill()
                }
                const isLink = !isImg && /\.[a-z]{2,}\//i.test(s)
                const lit = hot || pal.dark
                if (isImg) screen(x, 22 * U, y + 14 * U, 36 * U, 34 * U, shot, { r: 6 * U })
                else {
                    rr(c, 22 * U, y + 14 * U, 34 * U, 34 * U, 8 * U)
                    c.fillStyle = isLink ? '#3B82F6' : faint(x, 0.12)
                    c.fill()
                    glyph(c, isLink ? 'link' : 'file-text', 39 * U, y + 31 * U, 16 * U, isLink || lit ? '#FFFFFF' : al(pal.ink, 0.75))
                }
                text(c, s, 70 * U, y + 24 * U, { size: 17 * U, weight: 800, color: lit ? '#FFFFFF' : pal.ink, maxW: w - 160 * U })
                const kind = isImg ? kinds[2] ?? '图片' : isLink ? kinds[1] ?? '链接' : kinds[0] ?? '文字'
                text(c, `${kind} · ${ago[i] ?? ''}`, 70 * U, y + 44 * U, { size: 12 * U, weight: 600, color: hot ? 'rgba(255,255,255,0.85)' : al(pal.ink, 0.5), maxW: w - 160 * U })
                if (hot) chip(x, x.s('pasteLabel'), w - 24 * U, y + RH * U / 2, { size: 12 * U, align: 'right', bg: 'rgba(255,255,255,0.25)', fg: '#FFFFFF', maxW: 90 * U })
                c.restore()
            })
            // 下面的文档：被选中的那条飞下去，打进文档里
            const dy = ph + 24 * U
            const dh = H0 * U - dy
            pane(x, 0, dy, w, dh, 16 * U, { tone: 'light' })
            text(c, x.s('doc'), 24 * U, dy + 36 * U, { size: 22 * U, weight: 900, color: '#17161C' })
            for (let i = 0; i < 2; i++) {
                rr(c, 24 * U, dy + 66 * U + i * 22 * U, (w - 48 * U) * (i ? 0.6 : 0.9), 8 * U, 4 * U)
                c.fillStyle = 'rgba(23,22,28,0.1)'
                c.fill()
            }
            const pasted = items[pick - 1] ?? ''
            const fly = x.k(pasteAt, 0.45, E.p3io)
            if (fly > 0 && fly < 1) {
                const fy = lerp(52 * U + pickRow * RH * U + RH * U / 2, dy + 140 * U, fly)
                chip(x, pasted, lerp(70 * U, 24 * U, fly), fy, { size: 14 * U, bg: pal.accent, fg: '#FFFFFF' })
            }
            if (fly >= 1) {
                const pw = measure(c, pasted, { size: 18 * U, weight: 800 }) + 12 * U
                rr(c, 20 * U, dy + 124 * U, pw, 32 * U, 6 * U)
                c.fillStyle = al(pal.accent, 0.2 * (1 - x.k(pasteAt + 1.2, 0.5)))
                c.fill()
                text(c, pasted, 26 * U, dy + 140 * U, { size: 18 * U, weight: 800, color: tint(pal.accent, -0.25) })
            } else if (x.T < pasteAt) caret(x, 26 * U, dy + 140 * U, 22 * U)
            if (x.T < pasteAt + 0.3) {
                const cp = cursorPath([[1.4, w * 0.7, H0 * U - 60 * U], [pasteAt - 0.1, w * 0.6, 52 * U + pickRow * RH * U + RH * U / 2 + 6 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(1.4, 0.3) * (1 - x.k(pasteAt + 0.1, 0.2)) })
            }
        }
        c.restore()
    }
}

// ── 右键菜单一键处理 ─────────────────────────────────────────────────

/** 桌面文件：视频（缩略图）/ 文档 / 文件夹 */
function deskFile(x: Mx, kind: number, cx: number, cy: number, s: number, shot: number): void {
    const c = x.c
    if (kind === 0) {
        screen(x, cx - s * 0.6, cy - s * 0.4, s * 1.2, s * 0.8, shot, { r: s * 0.08 })
        chip(x, x.s('videoTag'), cx - s * 0.55, cy + s * 0.3, { size: s * 0.12, bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF', maxW: s })
    } else if (kind === 1) {
        rr(c, cx - s * 0.36, cy - s * 0.46, s * 0.72, s * 0.92, s * 0.06)
        c.fillStyle = '#F4F3F0'
        c.fill()
        for (let i = 0; i < 4; i++) {
            rr(c, cx - s * 0.24, cy - s * 0.3 + i * s * 0.12, s * (i === 3 ? 0.3 : 0.48), s * 0.04, s * 0.02)
            c.fillStyle = 'rgba(23,22,28,0.15)'
            c.fill()
        }
        rr(c, cx - s * 0.36, cy + s * 0.14, s * 0.4, s * 0.16, s * 0.03)
        c.fillStyle = '#E5484D'
        c.fill()
        text(c, 'PDF', cx - s * 0.16, cy + s * 0.22, { size: s * 0.11, weight: 900, color: '#FFFFFF', align: 'center' })
    } else {
        rr(c, cx - s * 0.55, cy - s * 0.32, s * 0.4, s * 0.15, s * 0.04)
        c.fillStyle = '#4A6FA8'
        c.fill()
        rr(c, cx - s * 0.55, cy - s * 0.24, s * 1.1, s * 0.66, s * 0.06)
        c.fillStyle = '#5B83C2'
        c.fill()
    }
}
/** 右键菜单项的图标（按字认） */
const MENU_GLYPH: Array<[RegExp, string]> = [
    [/打开|open/i, 'arrow-up-right'], [/重命名|改名|rename/i, 'pencil'], [/复制|拷贝|copy|duplicate/i, 'files'], [/分享|发送|share/i, 'send'],
    [/删除|废纸篓|delete|trash/i, 'x'], [/移动|文件夹|move/i, 'folder'], [/压缩|zip/i, 'file'], [/信息|简介|info/i, 'info-circle']
]
const contextMenu: MvArt = {
    id: 'context-menu',
    uses: ['accent', 'accent2', 'look'],
    still: 4.0,
    sounds: [
        { at: 0.6, sfx: 'mouse-click', gain: -12 },
        { at: 0.7, sfx: 'popup', gain: -16 },
        { at: 1.6, sfx: 'mouse-click', gain: -12 },
        { at: 1.7, sfx: 'data', gain: -18 },
        { at: 2.9, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const others = x.list('others').slice(0, 2)
        const shot = Math.max(1, Math.round(x.n('shot', 1)))
        const openAt = 0.7
        const pickAt = 1.6
        const doneAt = 2.9
        const W0 = 480
        const H0 = 360
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0.1 }) > 0) {
            const fs = 90 * U
            const files = [x.s('file'), others[0] ?? '笔记.pdf', others[1] ?? '素材']
            const fx = (i: number): number => (66 + i * 140) * U
            const fy = 70 * U
            const work = x.T >= pickAt && x.T < doneAt
            files.forEach((f, i) => {
                c.save()
                if (i === 0 && x.T >= 0.5) {
                    rr(c, fx(0) - 64 * U, fy - 50 * U, 128 * U, 130 * U, 12 * U)
                    c.fillStyle = faint(x, 0.12)
                    c.fill()
                }
                deskFile(x, i, fx(i), fy, fs, shot)
                if (i === 0 && work) {
                    c.fillStyle = 'rgba(0,0,0,0.45)'
                    rr(c, fx(0) - fs * 0.6, fy - fs * 0.4, fs * 1.2, fs * 0.8, fs * 0.08)
                    c.fill()
                    spin(x, fx(0), fy, 16 * U, '#FFFFFF')
                }
                const sel = i === 0 && x.T >= 0.5
                chip(x, f, fx(i), fy + 66 * U, { size: 13 * U, align: 'center', bg: sel ? pal.accent : 'rgba(0,0,0,0)', fg: sel ? '#FFFFFF' : byLook(x, '#FFFFFF', pal.ink), maxW: 140 * U })
                c.restore()
            })
            // 菜单：前几项（参数 menu）+ 最后一项是要点的那个动作
            const mk = x.k(openAt, 0.25, E.p3io) * (1 - x.k(pickAt + 0.15, 0.2))
            const menu = x.list('menu').slice(0, 4)
            const items = [...menu, x.s('action')]
            const icons = [...menu.map((m, i) => MENU_GLYPH.find(([re]) => re.test(m))?.[1] ?? pickGlyph(m, '', i)), 'sparkles']
            const mx = fx(0) + 10 * U
            const my = fy + 10 * U
            const IH = 40 * U
            if (mk > 0) {
                c.save()
                c.beginPath()
                c.rect(mx - 10 * U, my - 10 * U, 300 * U, (items.length * 40 + 40) * U * mk)
                c.clip()
                pane(x, mx, my, 260 * U, (items.length * 40 + 24) * U, 12 * U, { tone: win(x) })
                const hov = x.T >= 1.0 ? Math.round(lerp(0, items.length - 1, x.k(1.0, 0.5, E.p2io))) : -1
                items.forEach((it, i) => {
                    const last = i === items.length - 1
                    const y = my + 12 * U + i * IH + (last ? 8 * U : 0)
                    if (last) line(c, mx + 12 * U, y - 4 * U, mx + 248 * U, y - 4 * U, faint(x, 0.1), 1 * U)
                    if (i === hov) {
                        rr(c, mx + 6 * U, y, 248 * U, IH - 4 * U, 8 * U)
                        c.fillStyle = last ? pal.accent : faint(x, 0.1)
                        c.fill()
                    }
                    // 浅色菜单上，点中的那一项（主色底）字换白
                    const ink = last && i === hov && !pal.dark ? '#FFFFFF' : pal.ink
                    glyph(c, icons[i], mx + 26 * U, y + IH / 2 - 2 * U, 14 * U, al(ink, 0.8))
                    text(c, it, mx + 46 * U, y + IH / 2 - 2 * U, { size: 16 * U, weight: 800, color: ink, maxW: 200 * U })
                })
                c.restore()
            }
            // 完成提示
            const dk = x.k(doneAt, 0.4, backOut(2))
            if (dk > 0) {
                c.save()
                about(c, fx(0) + 40 * U, fy + 130 * U, dk)
                const tw = measure(c, x.s('result'), { size: 17 * U, weight: 900 }) + 70 * U
                rr(c, fx(0) - 20 * U, fy + 104 * U, tw, 54 * U, 14 * U)
                c.fillStyle = byLook(x, '#1B1A21', '#FFFFFF')
                c.fill()
                if (!pal.dark) {
                    c.strokeStyle = 'rgba(20,18,28,0.12)'
                    c.lineWidth = 1.5 * U
                    c.stroke()
                }
                okDot(x, fx(0) + 4 * U, fy + 131 * U, 12 * U, x.k(doneAt + 0.1, 0.35))
                text(c, x.s('result'), fx(0) + 26 * U, fy + 123 * U, { size: 17 * U, weight: 900, color: byLook(x, '#FFFFFF', pal.ink) })
                text(c, x.s('file'), fx(0) + 26 * U, fy + 143 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.6) })
                c.restore()
            }
            const cp = cursorPath([[0.05, fx(0) + 30 * U, fy + 30 * U], [0.6, fx(0) + 10 * U, fy + 10 * U, true], [1.0, mx + 90 * U, my + 30 * U], [pickAt - 0.1, mx + 90 * U, my + 12 * U + (items.length - 1) * 40 * U + 26 * U, true], [2.6, mx + 200 * U, my + 240 * U]], x.T)
            cursor(x, cp.x, cp.y, { press: cp.press, a: 1 - x.k(2.4, 0.3) })
        }
        c.restore()
    }
}

// ── 控制中心切换模式 ─────────────────────────────────────────────────

const controlToggles: MvArt = {
    id: 'control-toggles',
    uses: ['accent', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.3, sfx: 'toggle', gain: -16 },
        { at: 0.5, sfx: 'toggle', gain: -16 },
        { at: 0.9, sfx: 'swipe', gain: -16 },
        { at: 1.6, sfx: 'tick', gain: -18 },
        { at: 2.2, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const modes = x.list('modes')
        const bright = Math.max(0, Math.min(100, x.n('bright', 85))) / 100
        const vol = Math.max(0, Math.min(100, x.n('volume', 55))) / 100
        const S = 90
        const G = 14
        const W0 = 4 * S + 3 * G
        const H0 = 4 * S + 3 * G
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const cell = (col: number, row: number, cw = 1, ch = 1): [number, number, number, number] => [col * (S + G) * U, row * (S + G) * U, (cw * S + (cw - 1) * G) * U, (ch * S + (ch - 1) * G) * U]
            // 深色卡面：深块白图标，开着的是白块深图标；浅色卡面反过来
            const offFill = byLook(x, 'rgba(28,27,33,0.85)', 'rgba(255,255,255,0.9)')
            const onFill = byLook(x, '#FFFFFF', '#17161C')
            const onInk = byLook(x, '#17161C', '#FFFFFF')
            const offInk = byLook(x, '#FFFFFF', '#17161C')
            const tile = (b: [number, number, number, number], r = 26): void => {
                rr(c, b[0], b[1], b[2], b[3], r * U)
                c.fillStyle = offFill
                c.fill()
            }
            // 连接块：四个圆按钮依次亮起
            const conn = cell(0, 0, 2, 2)
            tile(conn, 30)
            const cic = ['plane', 'wifi', 'bluetooth', 'antenna-bars-5']
            for (let i = 0; i < 4; i++) {
                const cx = conn[0] + conn[2] * (i % 2 ? 0.72 : 0.28)
                const cy = conn[1] + conn[3] * (i < 2 ? 0.28 : 0.72)
                const on = i > 0 && x.T >= 0.3 + (i - 1) * 0.1
                circ(c, cx, cy, 30 * U, on ? pal.accent : faint(x, pal.dark ? 0.15 : 0.08))
                glyph(c, cic[i], cx, cy, 24 * U, on ? '#FFFFFF' : offInk, { lw: 2.2 })
            }
            // 模式块：名字一个个翻过，最后停在目标模式并变白
            const md = cell(2, 0, 2, 1)
            const step = x.k(0.9, 1.0, E.lin) * (modes.length - 1)
            const mi = Math.min(modes.length - 1, Math.floor(step + 0.001))
            const done = x.T >= 2.2
            rr(c, md[0], md[1], md[2], md[3], 26 * U)
            c.fillStyle = done ? onFill : offFill
            c.fill()
            circ(c, md[0] + 40 * U, md[1] + md[3] / 2, 22 * U, done ? pal.accent : faint(x, pal.dark ? 0.15 : 0.08))
            glyph(c, 'moon', md[0] + 40 * U, md[1] + md[3] / 2, 20 * U, done ? '#FFFFFF' : offInk, { fill: true })
            c.save()
            c.beginPath()
            c.rect(md[0] + 70 * U, md[1], md[2] - 80 * U, md[3])
            c.clip()
            const f = step - mi
            const roll = mi < modes.length - 1 ? E.p2io(c01(f * 3 - 2)) : 0
            text(c, modes[mi] ?? '', md[0] + 74 * U, md[1] + md[3] / 2 - (done ? 10 : 0) * U - roll * 30 * U, { size: 20 * U, weight: 900, color: done ? onInk : pal.ink, a: 1 - roll, maxW: md[2] - 86 * U })
            if (roll > 0) text(c, modes[mi + 1] ?? '', md[0] + 74 * U, md[1] + md[3] / 2 + (1 - roll) * 30 * U, { size: 20 * U, weight: 900, color: pal.ink, a: roll, maxW: md[2] - 86 * U })
            if (done) text(c, x.s('sub'), md[0] + 74 * U, md[1] + md[3] / 2 + 16 * U, { size: 13 * U, weight: 700, color: byLook(x, 'rgba(23,22,28,0.55)', 'rgba(255,255,255,0.6)'), a: x.k(2.2, 0.3), maxW: md[2] - 86 * U })
            c.restore()
            // 两个竖滑块
            const slider = (b: [number, number, number, number], v: number, ic: string, at: number): void => {
                tile(b, 26)
                const k = x.k(at, 0.8, E.p3io)
                const fh = b[3] * v * k
                c.save()
                rr(c, b[0], b[1], b[2], b[3], 26 * U)
                c.clip()
                c.fillStyle = onFill
                c.fillRect(b[0], b[1] + b[3] - fh, b[2], fh)
                c.restore()
                glyph(c, ic, b[0] + b[2] / 2, b[1] + b[3] - 30 * U, 22 * U, fh > 40 * U ? onInk : offInk)
            }
            slider(cell(0, 2, 1, 2), bright, 'sun', 1.0)
            slider(cell(1, 2, 1, 2), vol, 'volume', 1.2)
            // 小按钮
            const small = [['bolt', 2, 1], ['lock', 3, 1], ['clock', 2, 2], ['camera', 3, 2], ['point', 2, 3], ['calculator', 3, 3]] as Array<[string, number, number]>
            small.forEach(([ic, col, row], i) => {
                const b = cell(col, row)
                const on = (i === 1 || i === 3 || i === 4) && x.T >= 1.6 + i * 0.05
                rr(c, b[0], b[1], b[2], b[3], 45 * U)
                c.fillStyle = on ? onFill : offFill
                c.fill()
                glyph(c, ic, b[0] + b[2] / 2, b[1] + b[3] / 2, 24 * U, on ? onInk : offInk)
            })
        }
        c.restore()
    }
}

// ── 手机功能三点标注 ─────────────────────────────────────────────────

/** 手机外框（深色边 + 圆角屏），返回屏幕区域 */
function phoneFrame(x: Mx, bx: number, by: number, w: number, h: number): [number, number, number, number] {
    const { c, U } = x
    rr(c, bx, by, w, h, w * 0.14)
    c.fillStyle = '#0E0E12'
    c.shadowColor = 'rgba(0,0,0,0.5)'
    c.shadowBlur = 30 * U
    c.fill()
    c.shadowColor = 'rgba(0,0,0,0)'
    c.strokeStyle = 'rgba(255,255,255,0.18)'
    c.lineWidth = 2 * U
    c.stroke()
    const m = w * 0.035
    return [bx + m, by + m, w - 2 * m, h - 2 * m]
}
const deviceCallouts: MvArt = {
    id: 'device-callouts',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'whoosh-up', gain: -14 },
        { at: 0.7, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'pop', gain: -16 },
        { at: 1.9, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const W0 = 640
        const H0 = 620
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const pw = 290 * U
            const ph = 600 * U
            const sc = phoneFrame(x, 0, 10 * U, pw, ph)
            c.save()
            rr(c, sc[0], sc[1], sc[2], sc[3], pw * 0.11)
            c.clip()
            c.fillStyle = byLook(x, '#121117', '#F4F3F0')
            c.fillRect(sc[0], sc[1], sc[2], sc[3])
            rr(c, sc[0] + 70 * U, sc[1] + 8 * U, sc[2] - 140 * U, 22 * U, 11 * U)
            c.fillStyle = '#000000'
            c.fill()
            markTile(x, sc[0] + 18 * U, sc[1] + 50 * U, 24 * U, { r: 6 * U })
            text(c, x.s('name') || x.brand, sc[0] + 52 * U, sc[1] + 62 * U, { size: 15 * U, weight: 900, color: pal.ink, maxW: sc[2] - 90 * U })
            screen(x, sc[0] + 14 * U, sc[1] + 92 * U, sc[2] - 28 * U, 240 * U, Math.max(1, Math.round(x.n('screen', 1))), { r: 12 * U })
            for (let i = 0; i < 3; i++) {
                rr(c, sc[0] + 14 * U, sc[1] + 350 * U + i * 46 * U, sc[2] - 28 * U, 36 * U, 10 * U)
                c.fillStyle = faint(x, 0.06)
                c.fill()
                circ(c, sc[0] + 32 * U, sc[1] + 368 * U + i * 46 * U, 7 * U, al(pal.accent, 0.8))
            }
            rr(c, sc[0] + 20 * U, sc[1] + sc[3] - 60 * U, sc[2] - 40 * U, 40 * U, 20 * U)
            c.fillStyle = pal.accent
            c.fill()
            c.restore()
            // 三个标注：圆点 → 线 → 标签
            const pts: Array<[number, number, string, number]> = [
                [sc[0] + sc[2] - 20 * U, sc[1] + 62 * U, x.s('f1'), 0.7],
                [sc[0] + sc[2] - 40 * U, sc[1] + 210 * U, x.s('f2'), 1.3],
                [sc[0] + sc[2] - 30 * U, sc[1] + sc[3] - 40 * U, x.s('f3'), 1.9]
            ]
            pts.forEach(([px, py, lab, at]) => {
                const dk = x.k(at, 0.3, backOut(2.4))
                if (dk <= 0) return
                const pulse = (x.t * 1.2) % 1
                c.beginPath()
                c.arc(px, py, lerp(8, 22, pulse) * U, 0, Math.PI * 2)
                c.strokeStyle = al(pal.accent, 0.7 * (1 - pulse))
                c.lineWidth = 2 * U
                c.stroke()
                c.save()
                about(c, px, py, dk)
                circ(c, px, py, 8 * U, pal.accent)
                circ(c, px, py, 3 * U, '#FFFFFF')
                c.restore()
                const lk = x.k(at + 0.1, 0.3, E.p2io)
                const lx = pw + 40 * U
                line(c, px + 8 * U, py, lerp(px + 8 * U, lx, lk), py, al(pal.ink, 0.6), 2 * U)
                const ck = x.k(at + 0.3, 0.35, backOut(1.8))
                if (ck > 0) {
                    c.save()
                    about(c, lx + 20 * U, py, ck)
                    chip(x, lab, lx, py, { size: 18 * U, dot: pal.accent, bg: byLook(x, 'rgba(20,20,26,0.85)', 'rgba(255,255,255,0.94)'), fg: byLook(x, '#FFFFFF', pal.ink), border: faint(x, 0.15) })
                    c.restore()
                }
            })
        }
        c.restore()
    }
}

// ── 程序坞图标弹跳打开 ───────────────────────────────────────────────

const dockBounce: MvArt = {
    id: 'dock-bounce',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.6, sfx: 'mouse-click', gain: -12 },
        { at: 0.75, sfx: 'pop', gain: -18 },
        { at: 1.15, sfx: 'pop', gain: -18 },
        { at: 1.55, sfx: 'whoosh-up', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const name = x.s('name') || x.brand
        const W0 = 640
        const H0 = 560
        const DOCK = ['folder', 'world', 'mail', 'BRAND', 'message-circle', 'music']
        const DCOL = ['#3B82F6', '#0EA5E9', '#5B8CFF', '', '#22A06B', '#E5484D']
        const clickAt = 0.6
        const openAt = 1.55
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0.8 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            const S = 64 * U
            const dw = DOCK.length * (S + 14 * U) + 20 * U
            const dx = (w - dw) / 2
            const dy = h - S - 34 * U
            // 窗口：从程序坞图标处放大出来
            const ok = x.k(openAt, 0.55, E.p3io)
            const bi = DOCK.indexOf('BRAND')
            const icx = dx + 10 * U + bi * (S + 14 * U) + S / 2
            if (ok > 0) {
                const ww = lerp(S, w * 0.96, ok)
                const wh = lerp(S, h - S - 90 * U, ok)
                const wx = lerp(icx - S / 2, (w - w * 0.96) / 2, ok)
                const wy = lerp(dy, 0, ok)
                c.save()
                c.globalAlpha *= c01(ok * 2)
                rr(c, wx, wy, ww, wh, 16 * U)
                c.fillStyle = byLook(x, '#1C1B22', '#FFFFFF')
                c.shadowColor = 'rgba(0,0,0,0.5)'
                c.shadowBlur = 30 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                if (ok > 0.5) {
                    dots(x, wx / U + 20, wy / U + 18)
                    text(c, name, wx + ww / 2, wy + 18 * U, { size: 14 * U, weight: 800, color: al(pal.ink, 0.75), align: 'center', maxW: ww - 160 * U })
                    screen(x, wx + 6 * U, wy + 36 * U, ww - 12 * U, wh - 42 * U, Math.max(1, Math.round(x.n('screen', 1))), { r: 10 * U })
                }
                c.restore()
            }
            pane(x, dx, dy - 10 * U, dw, S + 20 * U, 22 * U)
            DOCK.forEach((ic, i) => {
                const ix = dx + 10 * U + i * (S + 14 * U)
                let iy = dy
                let sc = 1
                if (ic === 'BRAND') {
                    const hov = x.k(0.2, 0.3) * (1 - x.k(openAt, 0.3))
                    sc = 1 + 0.3 * hov
                    // 点下去后弹跳两次
                    const b = x.T >= clickAt && x.T < openAt ? Math.abs(Math.sin(((x.T - clickAt) / (openAt - clickAt)) * Math.PI * 2)) : 0
                    iy -= b * 50 * U + hov * 10 * U
                    c.save()
                    about(c, ix + S / 2, iy + S, sc)
                    markTile(x, ix, iy, S, { r: S * 0.24 })
                    c.restore()
                    if (hov > 0.5 && x.T < clickAt + 0.2) chip(x, name, ix + S / 2, iy - 30 * U, { size: 13 * U, align: 'center', bg: 'rgba(20,20,26,0.85)', fg: '#FFFFFF' })
                    if (x.T >= openAt) circ(c, ix + S / 2, dy + S + 6 * U, 3 * U, al(pal.ink, 0.7))
                    return
                }
                rr(c, ix, iy, S, S, S * 0.24)
                c.fillStyle = DCOL[i]
                c.fill()
                glyph(c, ic, ix + S / 2, iy + S / 2, S * 0.48, '#FFFFFF', { lw: 2.2 })
            })
            if (x.T < clickAt + 0.3) {
                const cp = cursorPath([[0.05, icx + 120 * U, dy - 120 * U], [clickAt - 0.1, icx + 6 * U, dy + 20 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.05, 0.2) * (1 - x.k(clickAt + 0.1, 0.2)) })
            }
        }
        c.restore()
    }
}

// ── 来电滑动接听 ─────────────────────────────────────────────────────

const incomingCall: MvArt = {
    id: 'incoming-call',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.1, sfx: 'notify', gain: -12 },
        { at: 0.9, sfx: 'notify', gain: -12 },
        { at: 1.6, sfx: 'swipe', gain: -12 },
        { at: 2.2, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const caller = x.s('caller') || x.brand
        const ansAt = 2.2
        const W0 = 380
        const H0 = 560
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            rr(c, 0, 0, w, h, 50 * U)
            const g = c.createLinearGradient(0, 0, 0, h)
            g.addColorStop(0, pal.dark ? mixHexS(pal.accent2, '#1A1020', 0.55) : mixHexS(pal.accent2, '#FFFFFF', 0.78))
            g.addColorStop(1, byLook(x, '#1A0E14', '#F7F3F1'))
            c.fillStyle = g
            c.shadowColor = 'rgba(0,0,0,0.5)'
            c.shadowBlur = 30 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            const on = x.T >= ansAt
            const secs = on ? Math.floor(x.T - ansAt) : 0
            text(c, on ? `00:${String(secs).padStart(2, '0')}` : `● ${x.s('label')}`, w / 2, 44 * U, { size: 16 * U, weight: 800, color: on ? pal.ok : al(pal.ink, 0.8), align: 'center' })
            // 头像 + 响铃波纹
            const ay = 170 * U
            if (!on) for (let i = 0; i < 3; i++) {
                const f = ((x.t * 0.8) + i / 3) % 1
                c.beginPath()
                c.arc(w / 2, ay, lerp(80, 140, f) * U, 0, Math.PI * 2)
                c.strokeStyle = al(pal.accent, 0.5 * (1 - f))
                c.lineWidth = 2 * U
                c.stroke()
            }
            const shake = on ? 0 : Math.sin(x.t * 40) * 0.04 * (Math.floor(x.t * 1.4) % 2)
            c.save()
            about(c, w / 2, ay, 1, shake)
            avatar(x, w / 2, ay, 76 * U, 1, caller, { pic: x.pic('person1'), ring: on ? pal.ok : byLook(x, 'rgba(255,255,255,0.3)', 'rgba(20,18,28,0.2)'), ringW: 3 * U })
            c.restore()
            text(c, caller, w / 2, 310 * U, { size: 34 * U, weight: 900, color: byLook(x, '#FFFFFF', pal.ink), align: 'center', maxW: w - 40 * U })
            text(c, x.s('sub'), w / 2, 346 * U, { size: 16 * U, weight: 600, color: al(pal.ink, 0.6), align: 'center' })
            // 滑块
            const sy = h - 70 * U
            const sk = x.k(1.6, 0.6, E.p3io)
            rr(c, 28 * U, sy - 30 * U, w - 56 * U, 60 * U, 30 * U)
            c.fillStyle = on ? pal.ok : faint(x, pal.dark ? 0.15 : 0.08)
            c.fill()
            if (!on) text(c, x.s('slide'), w / 2 + 20 * U, sy, { size: 15 * U, weight: 700, color: al(pal.ink, 0.7 * (1 - sk)), align: 'center' })
            const kx = lerp(58 * U, w - 58 * U, sk)
            circ(c, kx, sy, 26 * U, on ? '#FFFFFF' : pal.ok)
            glyph(c, 'phone', kx, sy, 22 * U, on ? pal.ok : '#FFFFFF', { fill: true })
        }
        c.restore()
    }
}
function mixHexS(a: string, b: string, t: number): string {
    const ok = (s: string): boolean => /^#[0-9a-f]{6}$/i.test(s)
    if (!ok(a) || !ok(b)) return b
    const p = (s: string): number[] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
    const A = p(a)
    const B = p(b)
    return `#${A.map((v, i) => Math.round(lerp(v, B[i], t)).toString(16).padStart(2, '0')).join('')}`
}

// ── 键帽快捷键按下 ───────────────────────────────────────────────────

/** 一个键帽（down 0..1 按下去） */
function keycap(x: Mx, label: string, bx: number, by: number, w: number, h: number, down: number, hot: boolean): void {
    const { c, U, pal } = x
    const d = down * 6 * U
    rr(c, bx, by + 8 * U, w, h, 14 * U)
    c.fillStyle = hot ? mixHexS(pal.accent, '#000000', 0.45) : byLook(x, '#0B0B0E', '#B9B7B2')
    c.fill()
    rr(c, bx, by + d, w, h, 14 * U)
    const g = c.createLinearGradient(0, by, 0, by + h)
    g.addColorStop(0, hot ? mixHexS(pal.accent, '#FFFFFF', 0.15) : byLook(x, '#3A3A42', '#FFFFFF'))
    g.addColorStop(1, hot ? pal.accent : byLook(x, '#24242A', '#ECEBE8'))
    c.fillStyle = g
    c.fill()
    if (down > 0.3 && !hot) {
        c.save()
        c.globalAlpha *= 0.5 * down
        glowAt(c, bx + w / 2, by + h / 2 + d, w * 0.6, pal.accent, 0.6)
        c.restore()
    }
    const big = label.length <= 1
    const ink = hot ? '#FFFFFF' : byLook(x, '#FFFFFF', '#17161C')
    text(c, big ? label.toUpperCase() : label.toLowerCase(), big ? bx + w / 2 : bx + 16 * U, by + d + (big ? h / 2 : h - 22 * U), { size: (big ? 34 : 17) * U, weight: big ? 900 : 700, color: ink, align: big ? 'center' : 'left', maxW: w - 24 * U })
    if (/shift/i.test(label)) glyph(c, 'arrow-up', bx + w - 22 * U, by + d + 22 * U, 14 * U, al(ink, 0.7))
}
const keycapShortcut: MvArt = {
    id: 'keycap-shortcut',
    uses: ['accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.6, sfx: 'click', gain: -12 },
        { at: 0.85, sfx: 'click', gain: -12 },
        { at: 1.1, sfx: 'click', gain: -10 },
        { at: 1.3, sfx: 'whoosh-down', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const keys = x.list('keys').slice(0, 4)
        const n = Math.max(1, keys.length)
        const shot = Math.max(1, Math.round(x.n('shot', 2)))
        const at = (i: number): number => 0.6 + i * 0.25
        const fireAt = at(n - 1) + 0.2
        const W0 = 600
        const H0 = 520
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            // 窗口
            const wh = 320 * U
            pane(x, 0, 0, w, wh, 18 * U, { tone: win(x) })
            dots(x, 22, 22)
            c.save()
            rr(c, 4 * U, 42 * U, w - 8 * U, wh - 46 * U, 14 * U)
            c.clip()
            screen(x, 4 * U, 42 * U, w - 8 * U, wh - 46 * U, shot)
            const dk = x.k(fireAt, 0.3)
            c.fillStyle = pal.dark ? `rgba(0,0,0,${0.45 * dk})` : `rgba(20,18,28,${0.22 * dk})`
            c.fillRect(0, 42 * U, w, wh)
            c.restore()
            // 动作卡片：落到屏幕上
            const ak = x.k(fireAt, 0.45, backOut(1.6))
            if (ak > 0) {
                const cw = w - 80 * U
                // 从窗口顶上落下（原来从卡外 −40U 落进来）
                const cy = lerp(40 * U, 130 * U, c01(ak))
                c.save()
                about(c, w / 2, cy + 40 * U, lerp(0.8, 1, c01(ak)))
                pane(x, 40 * U, cy, cw, 90 * U, 18 * U, { rim: 0.6 })
                rr(c, 62 * U, cy + 22 * U, 46 * U, 46 * U, 12 * U)
                c.fillStyle = pal.accent
                c.fill()
                glyph(c, 'bolt', 85 * U, cy + 45 * U, 22 * U, '#FFFFFF', { fill: true })
                text(c, x.s('action'), 124 * U, cy + 36 * U, { size: 24 * U, weight: 900, color: pal.ink, maxW: cw - 110 * U })
                let kx = 124 * U
                keys.forEach((k) => {
                    kx += chip(x, k.toLowerCase(), kx, cy + 66 * U, { size: 11 * U, bg: faint(x, 0.12), fg: al(pal.ink, 0.8) }) + 6 * U
                })
                c.restore()
            }
            // 键帽：最后一个键是主色的大键
            const ky = wh + 40 * U
            const kh = 110 * U
            const widths = keys.map((k, i) => (i === n - 1 ? 110 : k.length <= 1 ? 110 : 170))
            const tot = widths.reduce((s, v) => s + v, 0) + (n - 1) * 16
            let kx = (W0 - tot) / 2 * U
            keys.forEach((k, i) => {
                const kw = widths[i] * U
                const down = x.T >= at(i) && x.T < fireAt + 0.6 ? 1 : x.k(at(i) - 0.08, 0.08)
                keycap(x, k, kx, ky, kw, kh, down * (x.T >= fireAt + 0.6 ? 0 : 1), i === n - 1)
                kx += kw + 16 * U
            })
        }
        c.restore()
    }
}

// ── 定位地点标签 ─────────────────────────────────────────────────────

const locationPin: MvArt = {
    id: 'location-pin-chip',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -14 },
        { at: 0.4, sfx: 'whoosh-soft', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const place = x.s('place')
        const sub = x.s('sub')
        const fs = 30 * U
        const tw = Math.max(measure(c, place, { size: fs, weight: 900 }), sub ? measure(c, sub, { size: 16 * U, weight: 600 }) : 0)
        const W0 = (tw / U) + 130
        const H0 = 140
        c.save()
        const align = x.s('align', 'center')
        if (stage(x, W0, H0, 0.02, { ax: align === 'left' ? 0.05 : align === 'right' ? 0.95 : 0.5, ay: 0.85 }) > 0) {
            const w = W0 * U
            const h = 80 * U
            const by = 50 * U
            // 胶囊从图钉处往右展开
            const ex = x.k(0.4, 0.45, E.p3io)
            c.save()
            rr(c, 0, by, lerp(h, w, ex), h, h / 2)
            c.fillStyle = byLook(x, 'rgba(24,23,29,0.9)', 'rgba(255,255,255,0.95)')
            c.shadowColor = 'rgba(0,0,0,0.35)'
            c.shadowBlur = 18 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            c.clip()
            text(c, place, 92 * U, by + h / 2 - (sub ? 10 : 0) * U, { size: fs, weight: 900, color: byLook(x, '#FFFFFF', pal.ink), a: x.k(0.6, 0.3) })
            if (sub) text(c, sub, 92 * U, by + h / 2 + 20 * U, { size: 16 * U, weight: 600, color: al(pal.ink, 0.65), a: x.k(0.7, 0.3) })
            c.restore()
            // 地图小圆 + 落下的图钉
            circ(c, h / 2, by + h / 2, h * 0.42, '#E8E4D8')
            line(c, h * 0.15, by + h * 0.6, h * 0.85, by + h * 0.4, '#C9B98A', 3 * U)
            line(c, h * 0.4, by + h * 0.1, h * 0.55, by + h * 0.9, '#9FC2D4', 3 * U)
            const pk = x.k(0.05, 0.4, E.p3i)
            const land = x.k(0.45, 0.3, backOut(3))
            // 图钉从卡片上沿落下、边落边显形（原来从卡外 −60U 掉进来）
            const py = lerp(32 * U, by + h * 0.42, pk)
            c.save()
            c.globalAlpha *= c01(pk * 3)
            about(c, h / 2, py + 12 * U, 1 + 0.15 * (1 - land) * (pk >= 1 ? 1 : 0), 0, 1 - 0.2 * Math.sin(Math.PI * land))
            const g = c.createRadialGradient(h / 2 - 6 * U, py - 22 * U, 2 * U, h / 2, py - 14 * U, 22 * U)
            g.addColorStop(0, '#FF8A70')
            g.addColorStop(1, pal.accent)
            c.beginPath()
            c.arc(h / 2, py - 14 * U, 18 * U, Math.PI * 0.85, Math.PI * 2.15)
            c.lineTo(h / 2, py + 12 * U)
            c.closePath()
            c.fillStyle = g
            c.fill()
            circ(c, h / 2, py - 14 * U, 6 * U, '#FFFFFF')
            c.restore()
        }
        c.restore()
    }
}

// ── 通知卡片堆（锁屏和三连弹共用） ───────────────────────────────────

/** 一条条通知从上面落下，新的压在最上面，旧的往下挤、变小变暗 */
function notifStack(x: Mx, bx: number, by: number, w: number, lines: string[], title: string, now: string, ago: string, at: (i: number) => number, o: { light?: boolean; nh?: number } = {}): void {
    const { c, U, pal } = x
    const nh = (o.nh ?? 76) * U
    const arrived = lines.filter((_, i) => x.T >= at(i)).length
    for (let i = 0; i < lines.length; i++) {
        const k = x.k(at(i), 0.45, backOut(1.4))
        if (k <= 0) continue
        // 第 i 条现在排第几（0 = 最上）
        // 后来的每一条把它往下挤一格（平滑）
        let s = 0
        for (let j = i + 1; j < lines.length; j++) s += x.k(at(j), 0.45, E.p3io)
        void arrived
        const y = by + s * (nh + 10 * U) * 0.9
        const sc = 1 - s * 0.04
        c.save()
        c.globalAlpha *= c01(k * 2) * (1 - s * 0.22)
        about(c, bx + w / 2, y + nh / 2, sc * lerp(0.9, 1, c01(k)))
        c.translate(0, (1 - c01(k)) * -40 * U)
        rr(c, bx, y, w, nh, 20 * U)
        // 深色卡面：玻璃 / 深色通知；浅色卡面：白色通知（锁屏上半透明一点，透出壁纸）
        c.fillStyle = pal.dark ? (o.light ? 'rgba(255,255,255,0.22)' : 'rgba(30,29,36,0.88)') : o.light ? 'rgba(255,255,255,0.8)' : 'rgba(255,255,255,0.94)'
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = 20 * U
        c.fill()
        c.shadowColor = 'rgba(0,0,0,0)'
        markTile(x, bx + 14 * U, y + nh / 2 - 18 * U, 36 * U, { r: 9 * U })
        text(c, title, bx + 62 * U, y + nh * 0.34, { size: 13 * U, weight: 700, color: al(pal.ink, 0.65) })
        text(c, s < 0.5 ? now : ago, bx + w - 16 * U, y + nh * 0.34, { size: 12 * U, weight: 600, color: al(pal.ink, 0.55), align: 'right' })
        text(c, lines[i], bx + 62 * U, y + nh * 0.66, { size: 17 * U, weight: 900, color: byLook(x, '#FFFFFF', pal.ink), maxW: w - 80 * U })
        c.restore()
    }
}
const lockScreen: MvArt = {
    id: 'lock-screen',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.8, sfx: 'notify', gain: -14 },
        { at: 1.6, sfx: 'notify', gain: -14 },
        { at: 2.4, sfx: 'notify', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        if (!x.alpha) {
            c.fillStyle = byLook(x, '#0B0A0E', '#E6E4E0')
            c.fillRect(0, 0, W, H)
        }
        const lines = [x.s('line1'), x.s('line2'), x.s('line3')].filter(Boolean)
        const title = x.s('title') || x.brand
        const photo = Math.round(x.n('photo', 1))
        const W0 = 440
        const H0 = 900
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.02 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            const sc = phoneFrame(x, 0, 0, w, h)
            c.save()
            rr(c, sc[0], sc[1], sc[2], sc[3], w * 0.11)
            c.clip()
            // 壁纸
            const pic = photo > 0 ? x.pic(`person${Math.min(2, photo)}`) : null
            const g = c.createLinearGradient(0, sc[1], 0, sc[1] + sc[3])
            g.addColorStop(0, mixHexS(pal.accent2, '#120A18', 0.4))
            g.addColorStop(0.55, mixHexS(pal.accent, '#1A0A08', 0.3))
            g.addColorStop(1, '#0A0608')
            c.fillStyle = g
            c.fillRect(sc[0], sc[1], sc[2], sc[3])
            if (pic) person(x, sc[0], sc[1] + sc[3] * 0.15, sc[2], sc[3] * 0.6, 1, { pic })
            else if (photo > 0) {
                const cx = sc[0] + sc[2] / 2
                const cy = sc[1] + sc[3] * 0.3
                const hg = c.createLinearGradient(0, cy - 60 * U, 0, cy + 260 * U)
                hg.addColorStop(0, pal.accent)
                hg.addColorStop(1, pal.accent2)
                c.fillStyle = hg
                circ(c, cx, cy, 60 * U, hg)
                c.beginPath()
                c.ellipse(cx, cy + 230 * U, 150 * U, 140 * U, 0, Math.PI, Math.PI * 2)
                c.fill()
            }
            // 时间日期
            const info = [x.s('date'), x.s('weather') ? `☀ ${x.s('weather')}` : '', x.s('battery') ? `▮ ${x.s('battery')}` : ''].filter(Boolean).join('  ')
            text(c, info, sc[0] + sc[2] / 2, sc[1] + 70 * U, { size: 15 * U, weight: 700, color: 'rgba(255,255,255,0.85)', align: 'center' })
            text(c, x.s('time'), sc[0] + sc[2] / 2, sc[1] + 140 * U, { size: 92 * U, weight: 900, kind: 'num', color: 'rgba(255,255,255,0.92)', align: 'center' })
            notifStack(x, sc[0] + 14 * U, sc[1] + sc[3] * 0.42, sc[2] - 28 * U, lines, title, x.s('now'), x.s('ago'), (i) => 0.8 + i * 0.8, { light: true })
                // 底部两个按钮 + 横条
                ;[['bolt', 0.15], ['camera', 0.85]].forEach(([ic, f]) => {
                    const bx = sc[0] + sc[2] * (f as number)
                    circ(c, bx, sc[1] + sc[3] - 70 * U, 24 * U, 'rgba(0,0,0,0.35)')
                    glyph(c, ic as string, bx, sc[1] + sc[3] - 70 * U, 18 * U, '#FFFFFF')
                })
            rr(c, sc[0] + sc[2] / 2 - 60 * U, sc[1] + sc[3] - 20 * U, 120 * U, 6 * U, 3 * U)
            c.fillStyle = 'rgba(255,255,255,0.8)'
            c.fill()
            c.restore()
        }
        c.restore()
    }
}

// ── 玻璃通知三连弹 ───────────────────────────────────────────────────

const notifyStack: MvArt = {
    id: 'notify-stack',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.2,
    sounds: [
        { at: 0.1, sfx: 'notify', gain: -14 },
        { at: 0.8, sfx: 'notify', gain: -14 },
        { at: 1.5, sfx: 'notify', gain: -12 }
    ],
    draw: (x) => {
        const { c } = x
        const lines = [x.s('line1'), x.s('line2'), x.s('line3')].filter(Boolean)
        const W0 = 520
        const H0 = 296
        c.save()
        // 每条从上面 40U 落下：第一条放在卡顶下 46U，落下的起点也在卡里
        if (stage(x, W0, H0, 0.02, { ay: 0.1 }) > 0) notifStack(x, 0, 46 * x.U, W0 * x.U, lines, x.s('title') || x.brand, x.s('now'), x.s('ago'), (i) => 0.1 + i * 0.7, { nh: 84 })
        c.restore()
    }
}

// ── 权限弹窗点允许 ───────────────────────────────────────────────────

const PERM_GLYPH: Record<string, string> = { calendar: 'calendar', files: 'folder', mail: 'mail', mic: 'microphone', camera: 'camera', photos: 'photo', contacts: 'users', location: 'map-pin' }
const permissionDialog: MvArt = {
    id: 'permission-dialog',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'popup', gain: -14 },
        { at: 1.6, sfx: 'mouse-click', gain: -12 },
        { at: 1.9, sfx: 'electric-charge', gain: -20 },
        { at: 2.3, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const app = x.s('app') || x.brand
        const shotN = Math.round(x.n('screen', 2))
        const clickAt = 1.6
        const okAt = 2.3
        const W0 = 480
        const H0 = 400
        // 后面压暗的截图比弹窗大一圈：算进卡片尺寸里，不伸出区域
        const PX = shotN > 0 ? 36 : 0
        const PY = shotN > 0 ? 28 : 0
        c.save()
        if (stage(x, W0 + 2 * PX, H0 + 2 * PY, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            c.translate(PX * U, PY * U)
            if (shotN > 0) {
                c.save()
                c.globalAlpha *= 0.35
                screen(x, -PX * U, -PY * U, w + 2 * PX * U, h + 2 * PY * U, shotN, { r: 20 * U })
                c.restore()
            }
            pane(x, 0, 0, w, h, 24 * U, { rim: x.k(okAt, 0.3) * 0.5 })
            // 两个图标之间连一条线：点允许后变实线 + 绿勾
            const ok = x.T >= okAt
            const lk = x.k(clickAt + 0.1, 0.5, E.p2io)
            const ay = 70 * U
            markTile(x, w / 2 - 120 * U, ay - 36 * U, 72 * U, { r: 18 * U })
            rr(c, w / 2 + 48 * U, ay - 36 * U, 72 * U, 72 * U, 18 * U)
            c.fillStyle = '#3B82F6'
            c.fill()
            glyph(c, PERM_GLYPH[x.s('glyph')] ?? 'calendar', w / 2 + 84 * U, ay, 34 * U, '#FFFFFF')
            if (lk > 0) line(c, w / 2 - 44 * U, ay, w / 2 - 44 * U + 88 * U * lk, ay, pal.ok, 4 * U)
            else for (let i = 0; i < 3; i++) circ(c, w / 2 - 24 * U + i * 24 * U, ay, 4 * U, al(pal.ink, 0.3 + 0.5 * (Math.floor(x.t * 3) % 3 === i ? 1 : 0)))
            if (ok) okDot(x, w / 2 + 116 * U, ay - 32 * U, 13 * U, x.k(okAt, 0.35))
            const aw = text(c, app, w / 2, 150 * U, { size: 16 * U, weight: 900, color: pal.ink, align: 'center' })
            void aw
            text(c, x.s('ask'), w / 2, 174 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.6), align: 'center' })
            text(c, x.s('resource'), w / 2, 216 * U, { size: 32 * U, weight: 900, color: pal.ink, align: 'center' })
            if (x.s('detail')) text(c, x.s('detail'), w / 2, 254 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.55), align: 'center' })
            const by = h - 56 * U
            if (!ok) {
                const bw = (w - 60 * U) / 2
                rr(c, 20 * U, by - 24 * U, bw, 48 * U, 12 * U)
                c.fillStyle = faint(x, pal.dark ? 0.1 : 0.07)
                c.fill()
                text(c, x.s('deny'), 20 * U + bw / 2, by, { size: 17 * U, weight: 800, color: al(pal.ink, 0.8), align: 'center', maxW: bw - 16 * U })
                const pr = pressAt(x, clickAt - 0.1)
                c.save()
                about(c, 40 * U + bw * 1.5, by, 1 - 0.06 * pr)
                rr(c, 40 * U + bw, by - 24 * U, bw, 48 * U, 12 * U)
                c.fillStyle = pal.accent
                c.fill()
                text(c, x.s('allow'), 40 * U + bw * 1.5, by, { size: 17 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
                // 光标从卡里（弹窗下沿）出发，不从卡外进来
                const cp = cursorPath([[0.6, w * 0.42, h - 60 * U], [clickAt - 0.1, 40 * U + bw * 1.5, by + 6 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.6, 0.3) })
            } else {
                const dk = x.k(okAt, 0.35, backOut(2))
                c.save()
                about(c, w / 2, by, lerp(0.8, 1, dk))
                rr(c, 20 * U, by - 24 * U, w - 40 * U, 48 * U, 12 * U)
                c.fillStyle = al(pal.ok, 0.18)
                c.fill()
                c.strokeStyle = al(pal.ok, 0.7)
                c.lineWidth = 1.5 * U
                c.stroke()
                okDot(x, w / 2 - 40 * U, by, 11 * U, dk)
                text(c, x.s('done'), w / 2 - 20 * U, by, { size: 17 * U, weight: 900, color: pal.ok })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 框选区域录屏 ─────────────────────────────────────────────────────

const screenRecord: MvArt = {
    id: 'screen-record',
    uses: ['accent', 'accent2', 'look'],
    still: 4.0,
    sounds: [
        { at: 0.3, sfx: 'click', gain: -14 },
        { at: 1.1, sfx: 'click', gain: -14 },
        { at: 1.15, sfx: 'notify-soft', gain: -16 },
        { at: 2.9, sfx: 'mouse-click', gain: -12 },
        { at: 3.2, sfx: 'whoosh-down', gain: -14 },
        { at: 3.5, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        // 框选区域 x,y,w,h（占屏幕的 %）：取字里的数字，少写的用默认补，框不出屏幕
        const a = numsIn(x.s('area'))
        const ax = Math.min(95, a[0] ?? 9)
        const ay = Math.min(95, a[1] ?? 16)
        const aw = Math.max(5, Math.min(100 - ax, a[2] ?? 64))
        const ah = Math.max(5, Math.min(100 - ay, a[3] ?? 60))
        const secs = x.n('seconds', 12)
        const shot = Math.max(1, Math.round(x.n('shot', 2)))
        const dragAt = 0.3
        const recAt = 1.1
        const stopAt = 2.9
        const saveAt = 3.2
        const W0 = 640
        const H0 = 520
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const wh = 400 * U
            pane(x, 0, 0, w, wh, 16 * U, { tone: win(x) })
            dots(x, 20, 20)
            const sx = 4 * U
            const sy = 38 * U
            const sw = w - 8 * U
            const sh = wh - 42 * U
            c.save()
            rr(c, sx, sy, sw, sh, 12 * U)
            c.clip()
            screen(x, sx, sy, sw, sh, shot)
            c.restore()
            // 框选：从左上拖到右下
            const dk = x.k(dragAt, recAt - dragAt - 0.15, E.p2io)
            const rx = sx + (sw * ax) / 100
            const ry = sy + (sh * ay) / 100
            const rw = (sw * aw) / 100 * dk
            const rh = (sh * ah) / 100 * dk
            const recording = x.T >= recAt && x.T < stopAt
            const saved = x.T >= saveAt
            if (x.T >= dragAt && !saved) {
                c.save()
                c.fillStyle = 'rgba(0,0,0,0.45)'
                c.beginPath()
                c.rect(sx, sy, sw, sh)
                c.rect(rx + rw, ry, -rw, rh)
                c.fill('evenodd')
                c.restore()
                // 拖框时白色虚线 + 尺寸，录制中红框，点了停止以后白色实线框（马上缩成右下角的片段）
                const dragging = x.T < recAt
                c.save()
                if (dragging) c.setLineDash([6 * U, 5 * U])
                c.strokeStyle = recording ? '#FF3B30' : '#FFFFFF'
                c.lineWidth = (recording ? 3 : dragging ? 1.5 : 2.5) * U
                c.strokeRect(rx, ry, rw, rh)
                c.restore()
                if (dragging && dk > 0.1) text(c, `${Math.round(1920 * aw / 100 * dk)} × ${Math.round(1080 * ah / 100 * dk)}`, rx + rw / 2, ry + rh + 16 * U, { size: 12 * U, weight: 700, kind: 'mono', color: '#FFFFFF', align: 'center' })
            }
            // 控制条
            if (x.T >= recAt - 0.4 && !saved) {
                const by = wh + 40 * U
                const bw = 300 * U
                const bx = (w - bw) / 2
                pane(x, bx, by - 24 * U, bw, 48 * U, 24 * U, { tone: win(x) })
                const blink = recording && Math.floor(x.t * 2) % 2 === 0
                circ(c, bx + 26 * U, by, 9 * U, blink ? '#FF3B30' : al('#FF3B30', 0.6))
                const tsec = recording ? secs * c01((x.T - recAt) / (stopAt - recAt)) : x.T >= stopAt ? secs : 0
                text(c, `00:${String(Math.floor(tsec)).padStart(2, '0')}`, bx + 46 * U, by, { size: 17 * U, weight: 900, kind: 'mono', color: byLook(x, '#FFFFFF', pal.ink) })
                if (recording) text(c, x.s('recLabel'), bx + 120 * U, by, { size: 13 * U, weight: 700, color: al(pal.ink, 0.6), maxW: bw - 170 * U })
                const pr = pressAt(x, stopAt - 0.1)
                c.save()
                about(c, bx + bw - 28 * U, by, 1 - 0.15 * pr)
                rr(c, bx + bw - 40 * U, by - 12 * U, 24 * U, 24 * U, 6 * U)
                c.fillStyle = byLook(x, 'rgba(255,255,255,0.85)', 'rgba(20,18,28,0.85)')
                c.fill()
                rr(c, bx + bw - 33 * U, by - 5 * U, 10 * U, 10 * U, 2 * U)
                c.fillStyle = byLook(x, '#17161C', '#FFFFFF')
                c.fill()
                c.restore()
                const cp = cursorPath([[0.05, rx, ry], [dragAt, rx, ry, true], [recAt - 0.15, rx + (sw * aw) / 100, ry + (sh * ah) / 100], [stopAt - 0.1, bx + bw - 26 * U, by + 4 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: x.T >= dragAt && x.T < recAt - 0.15 ? 1 : cp.press, a: 1 - x.k(stopAt + 0.1, 0.2) })
            } else if (x.T < recAt - 0.4) {
                const cp = cursorPath([[0.05, rx, ry], [dragAt, rx, ry, true], [recAt - 0.15, rx + (sw * aw) / 100, ry + (sh * ah) / 100]], x.T)
                cursor(x, cp.x, cp.y, { press: x.T >= dragAt ? 1 : 0 })
            }
            // 保存的片段缩到右下角
            const sk = x.k(saveAt, 0.5, E.p3io)
            if (sk > 0) {
                const tw = lerp((sw * aw) / 100, 170 * U, sk)
                const th = lerp((sh * ah) / 100, 110 * U, sk)
                const tx = lerp(rx, w - 190 * U, sk)
                const ty = lerp(ry, wh - 70 * U, sk)
                c.save()
                rr(c, tx, ty, tw, th, 10 * U)
                c.clip()
                screen(x, sx, sy, sw, sh, shot)
                c.restore()
                rr(c, tx, ty, tw, th, 10 * U)
                c.strokeStyle = byLook(x, '#FFFFFF', 'rgba(20,18,28,0.6)')
                c.lineWidth = 2.5 * U
                c.stroke()
                if (sk >= 1) {
                    circ(c, tx + tw / 2, ty + th / 2, 16 * U, 'rgba(0,0,0,0.6)')
                    glyph(c, 'player-play', tx + tw / 2 + 2 * U, ty + th / 2, 14 * U, '#FFFFFF', { fill: true })
                    chip(x, `0:${String(Math.round(secs)).padStart(2, '0')}`, tx + tw - 8 * U, ty + th - 14 * U, { size: 11 * U, align: 'right', bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF' })
                    const lk = x.k(saveAt + 0.5, 0.35, backOut(2))
                    c.save()
                    about(c, tx + tw / 2, ty + th + 26 * U, lk)
                    chip(x, x.s('label'), tx + tw / 2, ty + th + 26 * U, { size: 13 * U, align: 'center', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}

// ── 骨架屏加载成页面 ─────────────────────────────────────────────────

const skeletonLoad: MvArt = {
    id: 'skeleton-load',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.2, sfx: 'data', gain: -18 },
        { at: 2.0, sfx: 'whoosh-soft', gain: -16 },
        { at: 2.8, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const shot = Math.max(1, Math.round(x.n('screen', 2)))
        const heroLast = x.s('heroLast', 'yes') !== 'no'
        // 截图比页面宽 120U：0 = 对齐左边缘，100 = 对齐右边缘
        const focusX = Math.max(0, Math.min(100, x.n('focusX', 0))) / 100
        const W0 = 600
        const H0 = 560
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.03 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 18 * U, { tone: win(x) })
            const loaded = x.k(2.0, 0.6, E.p2io)
            markTile(x, 18 * U, 14 * U, 22 * U, { r: 6 * U, a: x.k(1.0, 0.3) })
            rr(c, 50 * U, 14 * U, w - 110 * U, 22 * U, 11 * U)
            c.fillStyle = faint(x, 0.07)
            c.fill()
            text(c, x.s('url') || domainOf(x), 64 * U, 25 * U, { size: 13 * U, weight: 600, color: al(pal.ink, 0.7), a: x.k(1.0, 0.3), maxW: w - 140 * U })
            if (x.T >= 2.8) okDot(x, w - 30 * U, 25 * U, 10 * U, x.k(2.8, 0.35))
            else spin(x, w - 30 * U, 25 * U, 8 * U, al(pal.ink, 0.6))
            if (loaded < 1) line(c, 0, 46 * U, w * x.k(0.5, 2.0, E.p2io), 46 * U, pal.accent, 3 * U)
            const ty = 52 * U
            const th = h - ty - 6 * U
            // 骨架块：带扫光，一块块被真实内容替换
            const blocks: Array<[number, number, number, number, number]> = [
                [0.04, 0.04, 0.6, 0.06, 1.4], [0.04, 0.13, 0.85, 0.04, 1.5], [0.04, 0.2, 0.7, 0.04, 1.55], [0.04, 0.28, 0.2, 0.05, 1.6],
                [0.04, 0.4, 0.44, 0.28, heroLast ? 2.0 : 1.3], [0.52, 0.4, 0.44, 0.28, 1.7], [0.04, 0.72, 0.44, 0.24, 1.8], [0.52, 0.72, 0.44, 0.24, 1.9]
            ]
            c.save()
            rr(c, 4 * U, ty, w - 8 * U, th, 12 * U)
            c.clip()
            c.fillStyle = byLook(x, '#16151B', '#EFEEEB')
            c.fillRect(0, ty, w, th)
            blocks.forEach(([bx, by, bw, bh, at], i) => {
                const k = x.k(at, 0.3)
                const X0 = 4 * U + bx * (w - 8 * U)
                const Y0 = ty + by * th
                const BW = bw * (w - 8 * U)
                const BH = bh * th
                rr(c, X0, Y0, BW, BH, 8 * U)
                // 骨架块亮一点（参考帧里灰块看得很清楚），带呼吸
                c.fillStyle = i === 3 ? al(pal.accent, 0.5) : faint(x, (pal.dark ? 0.12 : 0.09) + 0.05 * Math.sin(x.t * 5 - i * 0.5))
                c.fill()
                if (k > 0) {
                    c.save()
                    rr(c, X0, Y0, BW, BH, 8 * U)
                    c.clip()
                    c.globalAlpha *= k
                    screen(x, 4 * U - focusX * 120 * U, ty, w - 8 * U + 120 * U, th, shot)
                    c.restore()
                }
            })
            // 最后整页铺满
            if (loaded > 0) {
                c.save()
                c.globalAlpha *= loaded
                screen(x, 4 * U - focusX * 120 * U, ty, w - 8 * U + 120 * U, th, shot)
                c.restore()
            }
            c.restore()
        }
        c.restore()
    }
}

// ── 软件更新到新版本 ─────────────────────────────────────────────────

const softwareUpdate: MvArt = {
    id: 'software-update',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.6,
    sounds: [
        { at: 0.05, sfx: 'popup', gain: -14 },
        { at: 1.0, sfx: 'mouse-click', gain: -12 },
        { at: 1.3, sfx: 'data', gain: -18 },
        { at: 2.6, sfx: 'whoosh-down', gain: -16 },
        { at: 3.6, sfx: 'level-up-magic', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const app = x.s('app') || x.brand
        const notes = plist(x, 'notes').slice(0, 4)
        const clickAt = 1.0
        const instAt = 1.2
        const rebootAt = 2.6
        const doneAt = 3.5
        const W0 = 460
        const H0 = 360
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            const phase = x.T < instAt ? 0 : x.T < rebootAt ? 1 : x.T < doneAt ? 2 : 3
            if (phase === 2) {
                rr(c, 0, 0, w, h, 24 * U)
                c.fillStyle = '#000000'
                c.fill()
                const k = x.k(rebootAt + 0.3, doneAt - rebootAt - 0.4, E.p2io)
                markTile(x, w / 2 - 30 * U, h / 2 - 60 * U, 60 * U, { r: 15 * U, a: x.k(rebootAt + 0.2, 0.3) })
                rr(c, w / 2 - 80 * U, h / 2 + 30 * U, 160 * U, 5 * U, 3 * U)
                c.fillStyle = 'rgba(255,255,255,0.25)'
                c.fill()
                rr(c, w / 2 - 80 * U, h / 2 + 30 * U, 160 * U * k, 5 * U, 3 * U)
                c.fillStyle = '#FFFFFF'
                c.fill()
                text(c, x.s('restarting'), w / 2, h / 2 + 64 * U, { size: 14 * U, weight: 700, color: 'rgba(255,255,255,0.6)', align: 'center' })
            } else {
                pane(x, 0, 0, w, h, 24 * U, { rim: phase === 3 ? 0.6 : 0 })
                if (phase === 0) {
                    markTile(x, 26 * U, 26 * U, 52 * U, { r: 13 * U })
                    text(c, x.s('title'), 94 * U, 44 * U, { size: 22 * U, weight: 900, color: pal.ink })
                    text(c, `${app} ${x.s('version')}`, 94 * U, 70 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.6) })
                    notes.forEach((nt, i) => {
                        const y = 124 * U + i * 36 * U
                        circ(c, 36 * U, y, 4 * U, pal.accent)
                        text(c, nt, 52 * U, y, { size: 17 * U, weight: 700, color: al(pal.ink, 0.85), a: x.k(0.3 + i * 0.1, 0.3) })
                    })
                    const by = h - 46 * U
                    rr(c, w - 300 * U, by - 22 * U, 110 * U, 44 * U, 12 * U)
                    c.fillStyle = faint(x, pal.dark ? 0.1 : 0.07)
                    c.fill()
                    text(c, x.s('later'), w - 245 * U, by, { size: 16 * U, weight: 800, color: al(pal.ink, 0.8), align: 'center', maxW: 100 * U })
                    const pr = pressAt(x, clickAt - 0.1)
                    c.save()
                    about(c, w - 95 * U, by, 1 - 0.06 * pr)
                    rr(c, w - 176 * U, by - 22 * U, 156 * U, 44 * U, 12 * U)
                    c.fillStyle = pal.accent
                    c.fill()
                    text(c, x.s('action'), w - 98 * U, by, { size: 16 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                    c.restore()
                    // 光标从卡里出发，不从卡外进来
                    const cp = cursorPath([[0.3, w * 0.5, h - 60 * U], [clickAt - 0.1, w - 90 * U, by + 6 * U, true]], x.T)
                    cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.3, 0.3) })
                } else if (phase === 1) {
                    const k = x.k(instAt, rebootAt - instAt - 0.1, E.p2io)
                    const cx = w / 2
                    const cy = h / 2 - 20 * U
                    c.beginPath()
                    c.arc(cx, cy, 62 * U, 0, Math.PI * 2)
                    c.strokeStyle = faint(x, pal.dark ? 0.1 : 0.08)
                    c.lineWidth = 10 * U
                    c.stroke()
                    const g = c.createLinearGradient(cx - 62 * U, cy, cx + 62 * U, cy)
                    g.addColorStop(0, pal.accent2)
                    g.addColorStop(1, pal.accent)
                    c.beginPath()
                    c.arc(cx, cy, 62 * U, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k)
                    c.strokeStyle = g
                    c.lineCap = 'round'
                    c.stroke()
                    const s = String(Math.round(k * 100))
                    const sw = text(c, s, cx - 6 * U, cy, { size: 40 * U, weight: 900, kind: 'num', color: pal.ink, align: 'center' })
                    text(c, '%', cx + sw / 2 - 2 * U, cy + 8 * U, { size: 16 * U, weight: 800, color: al(pal.ink, 0.6) })
                    text(c, `${x.s('installing')} ${x.s('version')}`, cx, cy + 104 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.65), align: 'center' })
                } else {
                    const k = x.k(doneAt, 0.4, backOut(2))
                    const cx = w / 2
                    markTile(x, cx - 34 * U, 40 * U, 68 * U, { r: 17 * U })
                    text(c, app, cx, 134 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.7), align: 'center' })
                    c.save()
                    about(c, cx, 190 * U, lerp(0.6, 1, k))
                    chip(x, x.s('versionLabel').split('{v}').join(x.s('version')), cx, 190 * U, { size: 30 * U, align: 'center', bg: pal.accent, fg: '#FFFFFF', maxW: w - 60 * U })
                    c.restore()
                    const dk = x.k(doneAt + 0.4, 0.35, backOut(2.4))
                    c.save()
                    about(c, cx, 262 * U, dk)
                    chip(x, x.s('done'), cx, 262 * U, { size: 14 * U, align: 'center', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}

// ── 存储空间一键清理 ─────────────────────────────────────────────────

const STORE_COL = ['#8B5CF6', '#F5A524', '#3B82F6', '#EC4899', '#9CA3AF', '#14B8A6']
const storageBar: MvArt = {
    id: 'storage-bar',
    uses: ['accent', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'mouse-click', gain: -12 },
        { at: 1.0, sfx: 'whoosh-down', gain: -16 },
        { at: 1.1, sfx: 'number-roll', gain: -16 },
        { at: 2.6, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const cats = x.list('cats').slice(0, 6)
        const b0 = x.list('before').map(Number)
        const b1 = x.list('after').map(Number)
        const total = Math.max(1, x.n('total', 256))
        const unit = x.s('unit')
        const clickAt = 0.9
        const doneAt = 2.6
        const RH = 34
        const W0 = 480
        const H0 = 200 + cats.length * RH + 20
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const k = x.k(clickAt + 0.1, doneAt - clickAt - 0.2, E.p3io)
            const vals = cats.map((_, i) => lerp(b0[i] || 0, b1[i] ?? b0[i] ?? 0, k))
            const used = vals.reduce((s, v) => s + v, 0)
            const freed = b0.reduce((s, v) => s + (v || 0), 0) - b1.reduce((s, v) => s + (v || 0), 0)
            const done = x.T >= doneAt
            pane(x, 0, 0, w, H0 * U, 22 * U, { rim: done ? 0.5 * x.k(doneAt, 0.3) : 0 })
            glyph(c, 'database', 32 * U, 34 * U, 18 * U, al(pal.ink, 0.75))
            text(c, x.s('title'), 52 * U, 34 * U, { size: 18 * U, weight: 900, color: pal.ink })
            const run = x.T >= clickAt && !done
            const pr = pressAt(x, clickAt - 0.1)
            c.save()
            about(c, w - 70 * U, 34 * U, 1 - 0.08 * pr)
            chip(x, run ? x.s('working') : x.s('action'), w - 22 * U, 34 * U, { size: 14 * U, align: 'right', bg: done ? faint(x, 0.08) : pal.accent, fg: done ? byLook(x, '#FFFFFF', pal.ink) : '#FFFFFF', maxW: 150 * U })
            c.restore()
            const full = used / total > 0.85
            const uw = text(c, String(Math.round(used)), 24 * U, 92 * U, { size: 44 * U, weight: 900, kind: 'num', color: full ? byLook(x, '#FF6A6A', '#E5484D') : pal.ink })
            const usedLine = x.s('usedLine').split('{unit}').join(unit).split('{total}').join(String(Math.round(total)))
            text(c, usedLine, 30 * U + uw, 100 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.55), maxW: w - 54 * U - uw })
            if (done) chip(x, `${Math.round(freed)} ${unit} ${x.s('freed')}`, 24 * U, 128 * U, { size: 13 * U, icon: 'check', bg: al(pal.ok, 0.2), fg: pal.ok, a: x.k(doneAt, 0.3) })
            else if (full) chip(x, x.s('warn'), 24 * U, 128 * U, { size: 13 * U, dot: '#FF6A6A', bg: al('#E5484D', 0.2), fg: byLook(x, '#FF8A8A', '#C8323A') })
            // 条：清理前整条红，开始清理后按分类上色
            const by = 152 * U
            const bw = w - 48 * U
            rr(c, 24 * U, by, bw, 20 * U, 6 * U)
            c.fillStyle = faint(x, 0.08)
            c.fill()
            c.save()
            rr(c, 24 * U, by, bw, 20 * U, 6 * U)
            c.clip()
            if (x.T < clickAt + 0.1) {
                c.fillStyle = '#E5484D'
                c.fillRect(24 * U, by, (bw * used) / total, 20 * U)
            } else {
                let px = 24 * U
                vals.forEach((v, i) => {
                    const sw = (bw * v) / total
                    c.fillStyle = STORE_COL[i % STORE_COL.length]
                    c.fillRect(px, by, sw - 2 * U, 20 * U)
                    px += sw
                })
                // 释放出来的部分：绿色斜纹
                const gw = (bw * (b0.reduce((s, v) => s + (v || 0), 0) - used)) / total
                c.fillStyle = al(pal.ok, 0.6)
                c.fillRect(px, by, gw, 20 * U)
                if (gw > 1) {
                    c.save()
                    c.beginPath()
                    c.rect(px, by, gw, 20 * U)
                    c.clip()
                    for (let sx = px - 20 * U; sx < px + gw; sx += 9 * U) line(c, sx, by + 20 * U, sx + 20 * U, by, 'rgba(0,0,0,0.2)', 3 * U)
                    c.restore()
                }
            }
            c.restore()
            cats.forEach((ct, i) => {
                const y = 200 * U + i * RH * U
                rr(c, 24 * U, y - 5 * U, 10 * U, 10 * U, 3 * U)
                c.fillStyle = STORE_COL[i % STORE_COL.length]
                c.fill()
                text(c, ct, 44 * U, y, { size: 15 * U, weight: 700, color: al(pal.ink, 0.85) })
                text(c, `${Math.round(vals[i])} ${unit}`, w - 24 * U, y, { size: 15 * U, weight: 800, kind: 'num', color: pal.ink, align: 'right' })
            })
            if (x.T < clickAt + 0.3) {
                const cp = cursorPath([[0.3, w * 0.6, H0 * U - 60 * U], [clickAt - 0.1, w - 60 * U, 40 * U, true]], x.T)
                cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(0.3, 0.3) * (1 - x.k(clickAt + 0.1, 0.2)) })
            }
        }
        c.restore()
    }
}

// ── 标签页爆满一键收拢 ───────────────────────────────────────────────

const tabsMultiply: MvArt = {
    id: 'tabs-multiply',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.3, sfx: 'pop', gain: -20 },
        { at: 0.7, sfx: 'pop', gain: -18 },
        { at: 1.1, sfx: 'pop', gain: -16 },
        { at: 2.6, sfx: 'mouse-click', gain: -12 },
        { at: 2.75, sfx: 'whoosh-up', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const tabs = x.list('tabs')
        const name = x.s('name') || x.brand
        const cnt = Math.round(x.n('count', 0))
        const pickAt = 2.6
        if (!x.alpha) {
            c.fillStyle = byLook(x, '#0C0B10', '#E6E4E0')
            c.fillRect(0, 0, W, H)
            // 参考帧：窗口上方一团主色的光
            glowAt(c, W * 0.5, 0, W * 0.7, pal.accent, 0.35)
        }
        c.save()
        const ww = Math.min(W * 0.94, H * 0.9)
        const wh = Math.min(H * 0.55, ww * 0.85)
        const wx = (W - ww) / 2
        const wy = (H - wh) / 2
        const close = x.k(pickAt + 0.1, 0.5, E.p3io)
        rr(c, wx, wy, ww, wh, 18 * U)
        c.fillStyle = byLook(x, '#1C1B22', '#FFFFFF')
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = 30 * U
        c.fill()
        c.shadowColor = 'rgba(0,0,0,0)'
        // 标签越开越多（指数增长），每个越来越窄
        const max = cnt > 0 ? cnt : Math.floor(ww / (36 * U))
        const grow = x.k(0.2, pickAt - 0.3, (t) => t * t)
        const n = Math.max(1, Math.round(1 + (max - 1) * grow))
        const tn = Math.max(1, Math.round(lerp(n, 1, close)))
        const tabW = Math.min(220 * U, (ww - 90 * U) / tn)
        const hi = Math.floor(n * 0.62)
        for (let i = 0; i < tn; i++) {
            const isHi = close > 0 ? i === 0 : i === hi
            const tx = wx + 10 * U + i * tabW
            rr(c, tx, wy + 10 * U, tabW - 4 * U, 36 * U, 8 * U)
            c.fillStyle = faint(x, isHi ? 0.14 : pal.dark ? 0.05 : 0.04)
            c.fill()
            if (isHi) markTile(x, tx + 8 * U, wy + 18 * U, 20 * U, { r: 5 * U })
            else appIcon(x, tabs[i % Math.max(1, tabs.length)] ?? '', tx + Math.min(8 * U, (tabW - 24 * U) / 2), wy + 18 * U, 20 * U, i)
            if (tabW > 90 * U) text(c, isHi ? name : tabs[i % Math.max(1, tabs.length)] ?? '', tx + 34 * U, wy + 28 * U, { size: 13 * U, weight: 700, color: al(pal.ink, isHi ? 0.95 : 0.6), maxW: tabW - 44 * U })
        }
        const tc = String(tn)
        rr(c, wx + ww - 52 * U, wy + 14 * U, 40 * U, 28 * U, 7 * U)
        c.strokeStyle = al(pal.ink, 0.6)
        c.lineWidth = 2 * U
        c.stroke()
        text(c, tc, wx + ww - 32 * U, wy + 28 * U, { size: 15 * U, weight: 900, kind: 'num', color: pal.ink, align: 'center' })
        // 地址栏 + 页面
        rr(c, wx + 60 * U, wy + 56 * U, ww - 120 * U, 28 * U, 14 * U)
        c.fillStyle = faint(x, 0.06)
        c.fill()
        text(c, close > 0.5 ? x.s('url') || domainOf(x) : '', wx + 76 * U, wy + 70 * U, { size: 13 * U, weight: 600, color: al(pal.ink, 0.7), maxW: ww - 150 * U })
        c.save()
        rr(c, wx + 6 * U, wy + 92 * U, ww - 12 * U, wh - 98 * U, 12 * U)
        c.clip()
        const pg = c.createLinearGradient(wx, wy, wx + ww, wy)
        const hue = ['#5B3FD8', '#2E9C9D', '#B8456A'][Math.floor(grow * 3) % 3]
        pg.addColorStop(0, hue)
        pg.addColorStop(1, al(hue, 0.5))
        c.fillStyle = pg
        c.fillRect(wx + 20 * U, wy + 110 * U, ww - 40 * U, wh * 0.3)
        // 横幅下面的两行字和三张卡（参考帧里的页面骨架）
        const ly = wy + 110 * U + wh * 0.3 + 18 * U
            ;[[0.45, 0.1], [0.3, 0.07]].forEach(([f, a], i) => {
                rr(c, wx + 20 * U, ly + i * 20 * U, (ww - 40 * U) * f, 10 * U, 5 * U)
                c.fillStyle = faint(x, a)
                c.fill()
            })
        const cy0 = ly + 52 * U
        const cb = wy + wh - 16 * U
        if (cb - cy0 > 30 * U) {
            const cw = (ww - 40 * U - 2 * 14 * U) / 3
            for (let i = 0; i < 3; i++) {
                rr(c, wx + 20 * U + i * (cw + 14 * U), cy0, cw, cb - cy0, 10 * U)
                c.fillStyle = faint(x, 0.05)
                c.fill()
            }
        }
        if (close > 0) {
            c.globalAlpha *= close
            screen(x, wx + 6 * U, wy + 92 * U, ww - 12 * U, wh - 98 * U, Math.max(1, Math.round(x.n('screen', 1))))
        }
        c.restore()
        if (x.T < pickAt + 0.3) {
            const tx = wx + 10 * U + hi * tabW + tabW / 2
            const cp = cursorPath([[1.4, W * 0.6, wy + wh * 0.7], [pickAt - 0.1, tx, wy + 30 * U, true]], x.T)
            cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(1.4, 0.3) * (1 - x.k(pickAt + 0.1, 0.2)) })
        }
        c.restore()
    }
}

// ── 短信验证码自动填入 ───────────────────────────────────────────────

const twoFactor: MvArt = {
    id: 'two-factor-sms',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.8, sfx: 'message-in', gain: -12 },
        { at: 1.6, sfx: 'whoosh-up', gain: -16 },
        { at: 1.8, sfx: 'tick', gain: -16 },
        { at: 2.5, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const code = x.s('code').replace(/\D/g, '').slice(0, 8)
        const n = Math.max(4, code.length)
        const smsAt = 0.8
        const flyAt = 1.6
        const okAt = 2.5
        const W0 = 520
        const H0 = 400
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0.2 }) > 0) {
            const w = W0 * U
            const ok = x.T >= okAt
            const ch = 230 * U
            pane(x, 0, 0, w, ch, 22 * U, { rim: ok ? 0.6 * x.k(okAt, 0.3) : 0 })
            markTile(x, w / 2 - 70 * U, 24 * U, 22 * U, { r: 6 * U })
            text(c, `${x.s('signin')} ${x.s('app') || x.brand}`, w / 2 - 40 * U, 35 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.65) })
            text(c, x.s('title'), w / 2, 76 * U, { size: 26 * U, weight: 900, color: pal.ink, align: 'center' })
            const bw = 52 * U
            const gap = 10 * U
            const tot = n * bw + (n - 1) * gap + (n > 4 ? 16 * U : 0)
            let bx = (w - tot) / 2
            const fillAt = (i: number): number => flyAt + 0.2 + i * 0.08
            for (let i = 0; i < n; i++) {
                if (n > 4 && i === Math.floor(n / 2)) bx += 16 * U
                const filled = x.T >= fillAt(i)
                const act = !filled && (i === 0 ? true : x.T >= fillAt(i - 1))
                rr(c, bx, 110 * U, bw, 62 * U, 12 * U)
                c.fillStyle = faint(x, pal.dark ? 0.06 : 0.04)
                c.fill()
                c.strokeStyle = ok ? pal.ok : act ? pal.accent : faint(x, pal.dark ? 0.12 : 0.18)
                c.lineWidth = (ok || act ? 2.5 : 1.5) * U
                c.stroke()
                if (filled) {
                    const pk = x.k(fillAt(i), 0.25, backOut(2.4))
                    c.save()
                    about(c, bx + bw / 2, 141 * U, pk)
                    text(c, code[i] ?? '', bx + bw / 2, 141 * U, { size: 30 * U, weight: 900, kind: 'num', color: byLook(x, '#FFFFFF', pal.ink), align: 'center' })
                    c.restore()
                } else if (act && Math.floor(x.t * 3) % 2 === 0) line(c, bx + bw / 2, 126 * U, bx + bw / 2, 156 * U, pal.accent, 2.5 * U)
                bx += bw + gap
            }
            if (ok) {
                const dk = x.k(okAt, 0.35, backOut(2.2))
                c.save()
                about(c, w / 2, 202 * U, dk)
                chip(x, x.s('done'), w / 2, 202 * U, { size: 14 * U, align: 'center', icon: 'check', bg: al(pal.ok, 0.2), fg: pal.ok })
                c.restore()
            }
            // 短信通知：从下面弹出，数字飞进格子里
            const sk = x.k(smsAt, 0.4, backOut(1.6)) * (1 - x.k(flyAt + 0.6, 0.4))
            if (sk > 0) {
                const sy = ch + 40 * U + (1 - c01(sk)) * 40 * U
                c.save()
                c.globalAlpha *= c01(sk * 2)
                pane(x, 0, sy, w, 76 * U, 18 * U, { tone: win(x) })
                rr(c, 16 * U, sy + 18 * U, 40 * U, 40 * U, 10 * U)
                c.fillStyle = '#22C55E'
                c.fill()
                glyph(c, 'message-circle', 36 * U, sy + 38 * U, 20 * U, '#FFFFFF', { fill: true })
                text(c, x.s('sender'), 70 * U, sy + 26 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.55) })
                text(c, x.s('now'), w - 16 * U, sy + 26 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5), align: 'right' })
                const mw = text(c, x.s('msg'), 70 * U, sy + 52 * U, { size: 15 * U, weight: 800, color: byLook(x, '#FFFFFF', pal.ink), maxW: w - 200 * U })
                if (x.T < flyAt) text(c, code, 80 * U + mw, sy + 52 * U, { size: 16 * U, weight: 900, kind: 'num', color: pal.accent })
                c.restore()
                // 飞行中的数字
                if (x.T >= flyAt) {
                    let fx = (w - tot) / 2
                    for (let i = 0; i < n; i++) {
                        if (n > 4 && i === Math.floor(n / 2)) fx += 16 * U
                        const fk = x.k(flyAt + i * 0.08, 0.28, E.p3io)
                        if (fk > 0 && fk < 1) {
                            const sx0 = 80 * U + mw + i * 12 * U
                            text(c, code[i] ?? '', lerp(sx0, fx + bw / 2, fk), lerp(sy + 52 * U, 141 * U, fk), { size: lerp(16, 30, fk) * U, weight: 900, kind: 'num', color: pal.accent, align: 'center' })
                        }
                        fx += bw + gap
                    }
                }
            }
        }
        c.restore()
    }
}

// ── 乱窗口一键排整齐 ─────────────────────────────────────────────────

const windowTile: MvArt = {
    id: 'window-tile',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.5, sfx: 'snap', gain: -12 },
        { at: 2.7, sfx: 'mouse-click', gain: -12 },
        { at: 2.8, sfx: 'whoosh-up', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const apps = x.list('apps').slice(0, 5)
        const pick = Math.min(5, Math.max(0, Math.round(x.n('pick', 5)) - 1))
        const shot = Math.max(1, Math.round(x.n('screen', 2)))
        const tileAt = 1.5
        const maxAt = 2.7
        if (!x.alpha) {
            c.fillStyle = byLook(x, '#0D0B10', '#E6E4E0')
            c.fillRect(0, 0, W, H)
            glowAt(c, W * 0.5, 0, W * 0.8, pal.accent, 0.45)
        }
        const titles = apps.slice()
        titles.splice(pick, 0, '__brand')
        const n = Math.min(6, titles.length)
        const cols = W > H ? 3 : 2
        const rows = Math.ceil(n / cols)
        const m = Math.min(W, H) * 0.04
        const gw = (W - m * (cols + 1)) / cols
        const gh = Math.min((H * 0.86 - m * (rows + 1)) / rows, gw * 0.85)
        const top = (H - (rows * gh + (rows + 1) * m)) / 2
        const r = x.rand(11)
        const tk = x.k(tileAt, 0.6, E.p3io)
        const mk = x.k(maxAt + 0.1, 0.55, E.p3io)
        const heroI = titles.indexOf('__brand')
        const order = titles.map((_, i) => i).filter((i) => i !== heroI)
        order.push(heroI)
        c.save()
        for (const i of order.slice(0, n)) {
            const isHero = i === heroI
            const gx = m + (i % cols) * (gw + m)
            const gy = top + m + Math.floor(i / cols) * (gh + m)
            // 乱的时候：随机位置、大小、角度
            const mx0 = W * (0.05 + r() * 0.45)
            const my0 = H * (0.08 + r() * 0.5)
            const mw0 = gw * (1 + r() * 0.4)
            const mh0 = gh * (1 + r() * 0.3)
            const rot = (r() - 0.5) * 0.12
            let bx = lerp(mx0, gx, tk)
            let by = lerp(my0, gy, tk)
            let bw = lerp(mw0, gw, tk)
            let bh = lerp(mh0, gh, tk)
            if (isHero && mk > 0) {
                bx = lerp(bx, m, mk)
                by = lerp(by, H * 0.2, mk)
                bw = lerp(bw, W - 2 * m, mk)
                bh = lerp(bh, H * 0.6, mk)
            }
            c.save()
            if (!isHero && mk > 0) c.globalAlpha *= 1 - 0.5 * mk
            about(c, bx + bw / 2, by + bh / 2, 1, rot * (1 - tk))
            rr(c, bx, by, bw, bh, 14 * U)
            c.fillStyle = byLook(x, '#1C1B22', '#FFFFFF')
            c.shadowColor = byLook(x, 'rgba(0,0,0,0.5)', 'rgba(0,0,0,0.25)')
            c.shadowBlur = 24 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            if (isHero) {
                rr(c, bx, by, bw, bh, 14 * U)
                c.strokeStyle = al(pal.accent, 0.4 + 0.4 * mk)
                c.lineWidth = 2 * U
                c.stroke()
            }
            ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, j) => circ(c, bx + 18 * U + j * 14 * U, by + 16 * U, 4.5 * U, col))
            text(c, isHero ? x.s('heroTitle') || domainOf(x) : titles[i], bx + bw / 2, by + 16 * U, { size: 13 * U, weight: 800, color: al(pal.ink, 0.75), align: 'center', maxW: bw - 100 * U })
            c.save()
            rr(c, bx + 4 * U, by + 30 * U, bw - 8 * U, bh - 34 * U, 10 * U)
            c.clip()
            if (isHero) screen(x, bx + 4 * U, by + 30 * U, bw - 8 * U, bh - 34 * U, shot)
            else {
                const tone = i % 4
                for (let l = 0; l < 8; l++) {
                    rr(c, bx + 16 * U, by + 46 * U + l * 22 * U, (bw - 32 * U) * (0.4 + 0.6 * ((l * 3 + i) % 5) / 5), 8 * U, 4 * U)
                    c.fillStyle = tone === 1 && l % 3 === 0 ? pal.accent : tone === 3 && l % 2 ? pal.accent2 : faint(x, pal.dark ? 0.14 : 0.1)
                    c.fill()
                }
            }
            c.restore()
            c.restore()
        }
        if (x.T < maxAt + 0.3) {
            const hx = m + (heroI % cols) * (gw + m) + gw / 2
            const hy = top + m + Math.floor(heroI / cols) * (gh + m) + 16 * U
            const cp = cursorPath([[1.6, W * 0.7, H * 0.8], [maxAt - 0.1, hx, hy, true]], x.T)
            cursor(x, cp.x, cp.y, { press: cp.press, a: x.k(1.6, 0.3) * (1 - x.k(maxAt + 0.1, 0.2)) })
        }
        c.restore()
    }
}

// @@NEXT
export const SYSTEM_ART: MvArt[] = [appBadge, appIconHero, appSwitcher, batteryCharge, clipboardHistory, contextMenu, controlToggles, deviceCallouts, dockBounce, incomingCall, keycapShortcut, locationPin, lockScreen, notifyStack, permissionDialog, screenRecord, skeletonLoad, softwareUpdate, storageBar, tabsMultiply, twoFactor, windowTile]
