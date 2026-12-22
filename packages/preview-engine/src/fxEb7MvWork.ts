/** 三维动效 风格9「动效卡片」· 效率办公 类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, avatar, backOut, c01, chip, circ, cursor, cursorPath, glowAt, glyph, lerp, line, markTile, measure, pane, person, roomShift, rr, screen, screenPic, stage, text, tint, type MvArt, type Mx } from './fxEb7MvKit'

/** 逐字打出 */
const typed = (s: string, k: number): string => {
    const a = Array.from(s)
    return a.slice(0, Math.round(a.length * c01(k))).join('')
}
/** 闪烁的光标竖线 */
function caret(x: Mx, px: number, py: number, h: number, color?: string): void {
    if (Math.floor(x.t * 3) % 2 === 0) line(x.c, px, py - h / 2, px, py + h / 2, color ?? x.pal.accent, 2.5 * x.U)
}
/** 转圈 */
function spin(x: Mx, cx: number, cy: number, r: number, color: string): void {
    const c = x.c
    c.beginPath()
    c.arc(cx, cy, r, x.t * 7, x.t * 7 + 4.4)
    c.strokeStyle = color
    c.lineWidth = Math.max(2, r * 0.28)
    c.lineCap = 'round'
    c.stroke()
}
/** 绿勾圆点（k 0..1 弹出来） */
function okDot(x: Mx, cx: number, cy: number, r: number, k: number, color?: string): void {
    if (k <= 0) return
    const c = x.c
    c.save()
    about(c, cx, cy, backOut(2.2)(c01(k)))
    circ(c, cx, cy, r, color ?? x.pal.ok)
    tick(c, cx, cy, r, '#FFFFFF')
    c.restore()
}
/** 对勾线 */
function tick(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string, k = 1): void {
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
/** 按下的弹一下（at 秒按下） */
const pressAt = (x: Mx, at: number): number => Math.max(0, Math.sin(c01((x.T - at) / 0.22) * Math.PI))
/** 三个圆点的窗口头 */
function dots(x: Mx, px = 24, py = 26): void {
    ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(x.c, (px + i * 18) * x.U, py * x.U, 6 * x.U, col))
}
/** 深色卡面白、浅色卡面黑的细线 / 浅底 */
const faint = (x: Mx, a: number): string => (x.pal.dark ? `rgba(255,255,255,${a})` : `rgba(20,18,28,${a})`)
/** 卡里不透明的一行 / 小卡（滑走时要盖住下面的底）：深色卡面 dark，浅色卡面 light */
const solid = (x: Mx, dark = '#26252D', light = '#F0EFEC'): string => (x.pal.dark ? dark : light)
/** 窗口面：深色卡面深窗，浅色卡面亮窗 */
const winTone = (x: Mx): 'ink' | 'light' => (x.pal.dark ? 'ink' : 'light')
/** 按卡面挑颜色（深色卡面上提亮的字色，浅色卡面换深一档） */
const byLook = (x: Mx, dark: string, light: string): string => (x.pal.dark ? dark : light)
/** 字里的数字（「04:52.36」「4分52秒」「27.8,52.5」都认） */
const numsIn = (s: string): number[] => (String(s ?? '').match(/\d+(?:\.\d+)?/g) ?? []).map(Number)
/** 24 小时制的整点 → 「14:00」 */
const hh = (h: number): string => `${String(((Math.round(h) % 24) + 24) % 24).padStart(2, '0')}:00`
/** 日历小图标：上面一条红，下面日期数字 */
function calIcon(x: Mx, bx: number, by: number, s: number, day: string): void {
    const { c } = x
    rr(c, bx, by, s, s, s * 0.22)
    c.fillStyle = '#FFFFFF'
    c.fill()
    c.save()
    rr(c, bx, by, s, s, s * 0.22)
    c.clip()
    c.fillStyle = x.pal.accent
    c.fillRect(bx, by, s, s * 0.32)
    c.restore()
    text(c, day, bx + s / 2, by + s * 0.66, { size: s * 0.46, weight: 900, kind: 'num', color: '#17161C', align: 'center' })
}

// ── 日历预约成功 ─────────────────────────────────────────────────────

/** 一天的日历卡：头部（图标、星期、日期、翻页箭头）+ 整点格子，返回 y(小时) 换算 */
function dayCard(x: Mx, w: number, h: number, h0: number, nh: number, weekday: string, date: string, rowH: number): (hr: number) => number {
    const { c, U, pal } = x
    pane(x, 0, 0, w, h, 22 * U)
    const day = (/(\d+)\s*日/.exec(date)?.[1]) ?? '10'
    calIcon(x, 22 * U, 18 * U, 40 * U, day)
    text(c, weekday, 76 * U, 30 * U, { size: 20 * U, weight: 900, color: pal.ink })
    text(c, date, 76 * U, 52 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.5) })
        ;[0, 1].forEach((i) => {
            const ax = w - 58 * U + i * 30 * U
            circ(c, ax, 38 * U, 12 * U, faint(x, 0.08))
            glyph(c, i ? 'arrow-right' : 'arrow-left', ax, 38 * U, 13 * U, al(pal.ink, 0.6))
        })
    const top = 80 * U
    const yOf = (hr: number): number => top + (hr - h0) * rowH * U
    for (let i = 0; i <= nh; i++) {
        const y = yOf(h0 + i)
        text(c, hh(h0 + i), 20 * U, y, { size: 14 * U, weight: 700, kind: 'num', color: al(pal.ink, 0.5), maxW: 58 * U })
        line(c, 80 * U, y, w - 20 * U, y, faint(x, 0.06), 1 * U)
        if (i < nh) {
            rr(c, 84 * U, y + 6 * U, w - 108 * U, rowH * U - 12 * U, 8 * U)
            c.fillStyle = faint(x, 0.035)
            c.fill()
        }
    }
    return yOf
}
/** 日程块（主色 / 白色），带标题和时间 */
function eventBlock(x: Mx, bx: number, by: number, w: number, h: number, title: string, when: string, o: { white?: boolean; a?: number } = {}): void {
    const { c, U, pal } = x
    c.save()
    c.globalAlpha *= o.a ?? 1
    const g = c.createLinearGradient(bx, by, bx + w, by + h)
    g.addColorStop(0, o.white ? '#FFFFFF' : pal.accent)
    g.addColorStop(1, o.white ? '#ECEBF0' : mixC(pal.accent, '#FF9A5A'))
    rr(c, bx, by, w, h, 10 * U)
    c.fillStyle = g
    c.shadowColor = o.white ? 'rgba(0,0,0,0.3)' : al(pal.accent, 0.5)
    c.shadowBlur = 18 * U
    c.fill()
    c.shadowColor = 'rgba(0,0,0,0)'
    rr(c, bx, by, 5 * U, h, 3 * U)
    c.fillStyle = o.white ? pal.accent : 'rgba(255,255,255,0.7)'
    c.fill()
    const ink = o.white ? '#17161C' : '#FFFFFF'
    text(c, title, bx + 16 * U, by + Math.min(h / 2 - 9 * U, 22 * U), { size: 18 * U, weight: 900, color: ink, maxW: w - 30 * U })
    if (h > 44 * U) text(c, when, bx + 16 * U, by + Math.min(h / 2 + 12 * U, 44 * U), { size: 13 * U, weight: 700, kind: 'num', color: o.white ? 'rgba(23,22,28,0.6)' : 'rgba(255,255,255,0.8)', maxW: w - 30 * U })
    c.restore()
}
const mixC = (a: string, b: string): string => {
    const p = (s: string): number[] => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16))
    if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a
    const A = p(a)
    const B = p(b)
    return `#${A.map((v, i) => Math.round(v * 0.6 + B[i] * 0.4).toString(16).padStart(2, '0')).join('')}`
}
const calendarEvent: MvArt = {
    id: 'calendar-event',
    uses: ['accent', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.1, sfx: 'whoosh-down', gain: -14 },
        { at: 1.5, sfx: 'thud', gain: -14 },
        { at: 2.6, sfx: 'stamp', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const hour = Math.round(x.n('hour', 14))
        // 卡里只画三格（开始前 1 小时 + 2 小时），日程最长 2 小时，不出卡底
        const len = Math.min(120, Math.max(15, x.n('length', 60)))
        const h0 = hour - 1
        const W0 = 520
        const RH = 84
        const H0 = 80 + 3 * RH + 24
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const yOf = dayCard(x, w, H0 * U, h0, 3, x.s('weekday'), x.s('date'), RH)
            // 当前时间红线
            const ny = yOf(h0 + 2.6)
            circ(c, 80 * U, ny, 4 * U, pal.bad)
            line(c, 80 * U, ny, w - 20 * U, ny, al(pal.bad, 0.8), 2 * U)
            // 日程块：从上面放大落下来
            const dk = x.k(1.1, 0.45, E.p3i)
            if (dk > 0) {
                const by = yOf(hour) + 4 * U
                const bh = (len / 60) * RH * U - 8 * U
                const end = hour + len / 60
                const when = `${hh(hour)} – ${String(Math.floor(end)).padStart(2, '0')}:${String(Math.round((end % 1) * 60)).padStart(2, '0')}`
                const land = x.k(1.55, 0.35, backOut(2))
                c.save()
                about(c, w / 2, by + bh / 2, lerp(1.12, 1, dk) * (dk >= 1 ? 1 + 0.04 * Math.sin(Math.PI * land) : 1))
                c.translate(0, (1 - dk) * -70 * U)
                eventBlock(x, 84 * U, by, w - 108 * U, bh, x.s('title'), when, { a: c01(dk * 2) })
                c.restore()
                // 参会人头像（前两个给了人物照片就用照片，没给画剪影）
                const ak = x.k(2.0, 0.4)
                const pics = [x.pic('person1'), x.pic('person2'), null]
                for (let i = 0; i < 3; i++) avatar(x, w - 90 * U + i * 20 * U, by + bh / 2 + 4 * U, 13 * U, i + 1, '', { pic: pics[i], ring: pal.accent, ringW: 2 * U, a: x.k(2.2 + i * 0.08, 0.3) })
                void ak
                // 盖章
                const sk = x.k(2.6, 0.45)
                if (sk > 0) {
                    c.save()
                    about(c, w - 80 * U, by - 6 * U, lerp(1.6, 1, E.p3(c01(sk * 1.4))))
                    c.globalAlpha *= c01(sk * 3)
                    chip(x, x.s('status'), w - 30 * U, by - 6 * U, { size: 15 * U, align: 'right', icon: 'check', bg: '#FFFFFF', fg: '#16A34A' })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}

// ── 日程冲突自动改期 ─────────────────────────────────────────────────

const calendarReschedule: MvArt = {
    id: 'calendar-reschedule',
    uses: ['accent', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'error', gain: -18 },
        { at: 2.3, sfx: 'whoosh-down', gain: -14 },
        { at: 3.2, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const at = Math.round(x.n('at', 11))
        const to = Math.round(x.n('to', 14))
        const h0 = Math.min(at, to) - 1
        const nh = Math.abs(to - at) + 3
        const RH = 62
        const W0 = 540
        const H0 = 80 + nh * RH + 20
        const clashAt = 1.0
        const moveAt = 2.3
        const okAt = 3.2
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const yOf = dayCard(x, w, H0 * U, h0, nh, x.s('weekday'), x.s('date'), RH)
            const fixed = x.T >= okAt
            // 右上角状态
            if (x.T >= clashAt) {
                const ck = fixed ? x.k(okAt, 0.35, backOut(2.4)) : x.k(clashAt, 0.35, backOut(2.4))
                c.save()
                about(c, w - 120 * U, 38 * U, lerp(0.6, 1, ck))
                chip(x, fixed ? x.s('clear') : x.s('clash'), w - 84 * U, 38 * U, { size: 14 * U, align: 'right', icon: fixed ? 'check' : 'alert-triangle', bg: fixed ? pal.ok : al(pal.bad, 0.85), fg: '#FFFFFF' })
                c.restore()
            }
            const gx = 84 * U
            const gw = w - 108 * U
            const half = (gw - 8 * U) / 2
            // 空闲时段：提前亮一下绿
            const fk = x.k(1.7, 0.3) * (1 - x.k(moveAt + 0.5, 0.3))
            if (fk > 0) {
                rr(c, gx, yOf(to) + 4 * U, gw, RH * U - 8 * U, 10 * U)
                c.fillStyle = al(pal.ok, 0.18 * fk)
                c.fill()
                c.strokeStyle = al(pal.ok, 0.7 * fk)
                c.lineWidth = 2 * U
                c.stroke()
            }
            // 留下的日程：冲突时让出半边，解决后铺满
            const share = x.k(clashAt, 0.35, E.p2io) * (1 - x.k(okAt - 0.3, 0.4, E.p2io))
            eventBlock(x, gx, yOf(at) + 4 * U, lerp(gw, half, share), RH * U - 8 * U, x.s('stays'), `${hh(at)} – ${hh(at + 1)}`)
            // 被挪走的日程
            const ak = x.k(clashAt, 0.35, backOut(1.6))
            if (ak > 0) {
                const mk = x.k(moveAt, 0.7, E.p3io)
                const bx = lerp(gx + half + 8 * U, gx, mk)
                const by = lerp(yOf(at), yOf(to), mk) + 4 * U
                const bw = lerp(half, gw, mk)
                const shake = x.T >= clashAt && x.T < moveAt ? Math.sin(x.t * 40) * 2 * U * (1 - x.k(clashAt + 0.4, 0.4)) : 0
                c.save()
                c.translate(shake, 0)
                about(c, bx + bw / 2, by + RH * U / 2, lerp(0.7, 1, ak) * (1 + 0.06 * Math.sin(Math.PI * mk)))
                eventBlock(x, bx, by, bw, RH * U - 8 * U, x.s('moves'), mk >= 0.5 ? `${hh(to)} – ${hh(to + 1)}` : `${hh(at)} – ${hh(at + 1)}`, { white: true, a: c01(ak * 2) })
                if (x.T < moveAt) {
                    rr(c, bx, by, bw, RH * U - 8 * U, 10 * U)
                    c.strokeStyle = al(pal.bad, 0.9)
                    c.lineWidth = 2.5 * U
                    c.stroke()
                }
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 一周日程排满 ─────────────────────────────────────────────────────

const WEEK_COL = ['#3B6FD8', '#2E9C6A', '#7C5CFF', '#C8862A', '#6A5ACD', '#2F8F9D']
/** 每块：[第几天, 开始(小时偏移), 时长(小时)] */
const WEEK_SLOTS: Array<[number, number, number]> = [
    [0, 0.3, 1], [3, 0.5, 1], [4, 1.1, 1.1], [1, 1.2, 1.4], [2, 0.2, 0.8], [3, 2.2, 1.2], [0, 3.6, 0.9], [2, 3.4, 1.1],
    [4, 4.2, 1.2], [1, 4.4, 1.2], [3, 5.1, 0.8], [0, 5.6, 0.8]
]
const calendarWeek: MvArt = {
    id: 'calendar-week',
    uses: [['brand', [{ key: 'hero', is: [''] }]], 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'pop', gain: -20 },
        { at: 1.2, sfx: 'pop', gain: -20 },
        { at: 2.3, sfx: 'whoosh-down', gain: -12 },
        { at: 2.6, sfx: 'thud', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const days = x.list('days').slice(0, 5)
        const evs = x.list('events')
        const hero = x.s('hero') || x.brand
        const start = Math.round(x.n('start', 9))
        const W0 = 820
        const H0 = 780
        const heroAt = 2.3
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.04, from: 0.9 }) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 26 * U)
            text(c, x.s('title'), 32 * U, 42 * U, { size: 30 * U, weight: 900, color: pal.ink })
                ;[0, 1].forEach((i) => {
                    const ax = w - 70 * U + i * 34 * U
                    circ(c, ax, 42 * U, 14 * U, faint(x, 0.08))
                    glyph(c, i ? 'arrow-right' : 'arrow-left', ax, 42 * U, 14 * U, al(pal.ink, 0.6))
                })
            const gx = 90 * U
            const gy = 120 * U
            const gw = w - gx - 30 * U
            const gh = H0 * U - gy - 30 * U
            const cw = gw / Math.max(1, days.length)
            const hrs = 7
            const rh = gh / hrs
            days.forEach((d, i) => text(c, d, gx + cw * (i + 0.5), 92 * U, { size: 17 * U, weight: 800, color: al(pal.ink, 0.7), align: 'center' }))
            for (let i = 0; i <= hrs; i++) {
                line(c, gx, gy + rh * i, gx + gw, gy + rh * i, faint(x, 0.06), 1 * U)
                if (i % 2 === 0 && i < hrs) text(c, hh(start + i), 24 * U, gy + rh * i + 4 * U, { size: 16 * U, weight: 700, kind: 'num', color: al(pal.ink, 0.5), maxW: 62 * U })
            }
            for (let i = 0; i <= days.length; i++) line(c, gx + cw * i, gy, gx + cw * i, gy + gh, faint(x, 0.05), 1 * U)
            const dim = x.k(heroAt, 0.4)
            WEEK_SLOTS.forEach(([d, s, l], i) => {
                if (d >= days.length) return
                const k = x.k(0.3 + i * 0.13, 0.4, backOut(2))
                if (k <= 0) return
                const bx = gx + cw * d + 6 * U
                const by = gy + rh * s + 3 * U
                const bw = cw - 12 * U
                const bh = rh * l - 6 * U
                c.save()
                about(c, bx + bw / 2, by + bh / 2, lerp(0.4, 1, k))
                c.globalAlpha *= c01(k * 2) * (1 - 0.45 * dim)
                const col = WEEK_COL[i % WEEK_COL.length]
                rr(c, bx, by, bw, bh, 10 * U)
                c.fillStyle = col
                c.fill()
                rr(c, bx, by, bw, bh, 10 * U)
                c.strokeStyle = 'rgba(255,255,255,0.25)'
                c.lineWidth = 1.5 * U
                c.stroke()
                text(c, evs[i % Math.max(1, evs.length)] ?? '', bx + 10 * U, by + 22 * U, { size: 22 * U, weight: 900, color: '#FFFFFF', maxW: bw - 20 * U })
                c.restore()
            })
            // 最后落下的大块：主色、发光
            const hk = x.k(heroAt, 0.45, E.p3i)
            if (hk > 0) {
                const d = Math.min(days.length - 1, 2)
                const bx = gx + cw * d + 4 * U
                const by = gy + rh * 1.6
                const bw = cw - 8 * U
                const bh = rh * 2.4
                const land = x.k(heroAt + 0.45, 0.4, backOut(2))
                c.save()
                about(c, bx + bw / 2, by + bh / 2, lerp(1.6, 1, hk) * (hk >= 1 ? 1 + 0.05 * Math.sin(Math.PI * land) : 1))
                c.globalAlpha *= c01(hk * 2)
                glowAt(c, bx + bw / 2, by + bh / 2, bw * 1.4, pal.accent, 0.7)
                const g = c.createLinearGradient(bx, by, bx, by + bh)
                g.addColorStop(0, mixC(pal.accent, '#FFB27A'))
                g.addColorStop(1, pal.accent)
                rr(c, bx, by, bw, bh, 14 * U)
                c.fillStyle = g
                c.fill()
                text(c, hero, bx + bw / 2, by + 30 * U, { size: 24 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: bw - 16 * U })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃清单逐项打勾 ─────────────────────────────────────────────────

const checklist: MvArt = {
    id: 'checklist',
    uses: ['accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.95, sfx: 'tick', gain: -14 },
        { at: 1.63, sfx: 'tick', gain: -14 },
        { at: 2.31, sfx: 'tick', gain: -14 },
        { at: 2.99, sfx: 'tick', gain: -14 },
        { at: 3.45, sfx: 'stamp', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = x.list('items').slice(0, 5)
        const n = Math.max(1, items.length)
        const title = x.s('title')
        const at = (i: number): number => 0.95 + i * 0.68
        const done = items.filter((_, i) => x.T >= at(i)).length
        const LH = 78
        const top = title ? 104 : 30
        const W0 = 500
        const H0 = top + n * LH + 24
        const stampAt = at(n - 1) + 0.45
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 22 * U)
            if (title) {
                text(c, title, 26 * U, 42 * U, { size: 28 * U, weight: 900, color: pal.ink, maxW: w - 140 * U })
                const bump = done > 0 ? 1 + 0.3 * (1 - x.k(at(done - 1), 0.3)) : 1
                c.save()
                about(c, w - 44 * U, 40 * U, bump)
                // 印章砸下来时计数让位（不和印章叠在一起）
                const ca = x.s('stamp') ? 1 - x.k(stampAt, 0.2, E.lin) : 1
                text(c, `${done}/${n}`, w - 26 * U, 40 * U, { size: 20 * U, weight: 900, kind: 'num', color: done ? pal.accent : al(pal.ink, 0.5), align: 'right', a: ca })
                c.restore()
                rr(c, 26 * U, 72 * U, w - 52 * U, 5 * U, 3 * U)
                c.fillStyle = faint(x, 0.08)
                c.fill()
                const pk = done > 0 ? lerp(done - 1, done, x.k(at(done - 1), 0.4, E.p2io)) / n : 0
                rr(c, 26 * U, 72 * U, (w - 52 * U) * pk, 5 * U, 3 * U)
                const g = c.createLinearGradient(26 * U, 0, w - 26 * U, 0)
                g.addColorStop(0, pal.accent2)
                g.addColorStop(1, pal.accent)
                c.fillStyle = g
                c.fill()
            }
            items.forEach((s, i) => {
                const cy = (top + i * LH + LH / 2) * U
                const k = x.k(at(i), 0.35)
                const box = 34 * U
                c.save()
                about(c, 40 * U, cy, k > 0 ? 1 + 0.2 * Math.sin(Math.PI * c01(k * 1.5)) : 1)
                rr(c, 25 * U, cy - box / 2, box, box, 8 * U)
                c.fillStyle = k > 0 ? pal.accent : faint(x, 0.06)
                c.fill()
                if (k <= 0) {
                    c.strokeStyle = faint(x, 0.25)
                    c.lineWidth = 2 * U
                    c.stroke()
                } else tick(c, 40 * U, cy, box * 0.5, '#FFFFFF', c01(k * 1.4))
                c.restore()
                const tw = text(c, s, 76 * U, cy, { size: 26 * U, weight: 800, color: k > 0 ? al(pal.ink, 0.55) : pal.ink, maxW: w - 110 * U })
                if (k > 0) line(c, 74 * U, cy + 1 * U, 74 * U + (tw + 6 * U) * E.p2io(c01(k * 1.3)), cy + 1 * U, al(pal.ink, 0.6), 2.5 * U)
            })
            const sk = x.k(stampAt, 0.45)
            if (sk > 0 && x.s('stamp')) {
                // 主色圆章砸下来
                const sx = w - 74 * U
                const sy = 44 * U
                c.save()
                about(c, sx, sy, lerp(1.8, 1, E.p3(c01(sk * 1.3))) * (1 + 0.06 * Math.sin(Math.PI * x.k(stampAt + 0.3, 0.3))), -0.2)
                c.globalAlpha *= c01(sk * 3)
                glowAt(c, sx, sy, 70 * U, pal.accent, 0.5)
                circ(c, sx, sy, 36 * U, pal.accent)
                c.beginPath()
                c.arc(sx, sy, 31 * U, 0, Math.PI * 2)
                c.strokeStyle = 'rgba(255,255,255,0.6)'
                c.lineWidth = 2 * U
                c.stroke()
                text(c, x.s('stamp'), sx, sy, { size: 20 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: 60 * U })
                c.restore()
                const rk = x.k(stampAt + 0.15, 0.5)
                if (rk > 0 && rk < 1) {
                    c.beginPath()
                    c.arc(sx, sy, lerp(36, 70, rk) * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.accent, 1 - rk)
                    c.lineWidth = 2 * U
                    c.stroke()
                }
            }
        }
        c.restore()
    }
}

// ── 文件云端同步 ─────────────────────────────────────────────────────

/** 一朵云（中心 cx, cy，宽 w） */
function cloudPath(c: CanvasRenderingContext2D, cx: number, cy: number, w: number): void {
    const r = w / 4
    c.beginPath()
    c.arc(cx - r * 1.1, cy + r * 0.25, r * 0.85, Math.PI * 0.5, Math.PI * 1.5)
    c.arc(cx - r * 0.2, cy - r * 0.35, r * 1.15, Math.PI * 1.05, Math.PI * 1.85)
    c.arc(cx + r * 1.05, cy + r * 0.15, r * 0.95, Math.PI * 1.4, Math.PI * 0.5)
    c.closePath()
}
const cloudSync: MvArt = {
    id: 'cloud-sync',
    uses: ['accent', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.8, sfx: 'whoosh-up', gain: -18 },
        { at: 1.6, sfx: 'tick', gain: -20 },
        { at: 2.4, sfx: 'tick', gain: -20 },
        { at: 3.2, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const files = x.list('files').slice(0, 5)
        const sizes = x.list('sizes')
        const n = Math.max(1, files.length)
        const startAt = 0.8
        const doneAt = 3.2
        const okAt = (i: number): number => startAt + 0.5 + ((doneAt - startAt - 0.5) * (i + 1)) / n
        const prog = x.k(startAt, doneAt - startAt, E.p1io)
        const done = x.T >= doneAt
        const LH = 62
        const W0 = 500
        const top = 170
        const H0 = top + 60 + n * LH + 20
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            // 云：灰 → 从下往上灌成主色 → 变绿打勾
            const cx = w / 2
            const cy = 84 * U
            const cw = 210 * U
            const ok = x.k(doneAt, 0.4, backOut(2.4))
            c.save()
            about(c, cx, cy, done ? lerp(0.85, 1, ok) : 1 + 0.03 * Math.sin(x.t * 6) * prog)
            if (done) glowAt(c, cx, cy, 120 * U, pal.ok, 0.6 * ok)
            cloudPath(c, cx, cy, cw)
            c.fillStyle = done ? pal.ok : '#5A5966'
            c.fill()
            if (!done && prog > 0) {
                c.save()
                cloudPath(c, cx, cy, cw)
                c.clip()
                const fy = cy + 50 * U - 110 * U * prog
                c.fillStyle = pal.accent
                c.beginPath()
                c.moveTo(cx - cw, cy + 80 * U)
                for (let q = -cw; q <= cw; q += 6 * U) c.lineTo(cx + q, fy + Math.sin(q / (14 * U) + x.t * 6) * 4 * U)
                c.lineTo(cx + cw, cy + 80 * U)
                c.closePath()
                c.fill()
                c.restore()
            }
            if (done) tick(c, cx, cy + 6 * U, 30 * U, '#FFFFFF', c01(ok * 1.3))
            else {
                const ay = cy + 6 * U - ((x.t * 30) % 10) * U * c01(prog * 4)
                line(c, cx, ay + 22 * U, cx, ay - 16 * U, '#FFFFFF', 6 * U)
                c.beginPath()
                c.moveTo(cx - 14 * U, ay - 2 * U)
                c.lineTo(cx, ay - 17 * U)
                c.lineTo(cx + 14 * U, ay - 2 * U)
                c.strokeStyle = '#FFFFFF'
                c.lineWidth = 6 * U
                c.lineCap = 'round'
                c.lineJoin = 'round'
                c.stroke()
            }
            c.restore()
            // 窗口
            const py = top * U
            pane(x, 0, py, w, H0 * U - py, 20 * U, { rim: done ? 0.5 * ok : 0 })
            glyph(c, 'folder', 32 * U, py + 32 * U, 18 * U, '#5B8CFF', { fill: true })
            text(c, x.s('title'), 52 * U, py + 32 * U, { size: 19 * U, weight: 900, color: pal.ink })
            const st = done ? x.s('synced') : x.s('syncing')
            c.save()
            about(c, w - 70 * U, py + 32 * U, done ? lerp(0.6, 1, ok) : 1)
            chip(x, st, w - 22 * U, py + 32 * U, { size: 13 * U, align: 'right', icon: done ? 'check' : undefined, dot: done ? undefined : pal.accent, bg: done ? pal.ok : faint(x, 0.08), fg: done ? '#FFFFFF' : pal.ink })
            c.restore()
            rr(c, 20 * U, py + 56 * U, w - 40 * U, 4 * U, 2 * U)
            c.fillStyle = faint(x, 0.08)
            c.fill()
            rr(c, 20 * U, py + 56 * U, (w - 40 * U) * prog, 4 * U, 2 * U)
            c.fillStyle = done ? pal.ok : pal.accent
            c.fill()
            files.forEach((f, i) => {
                const y = py + 64 * U + (i + 0.5) * LH * U
                const ok2 = x.T >= okAt(i)
                const run = !ok2 && x.T >= okAt(i) - (doneAt - startAt - 0.5) / n
                if (run) {
                    rr(c, 12 * U, y - LH * U / 2 + 4 * U, w - 24 * U, LH * U - 8 * U, 8 * U)
                    c.fillStyle = al(pal.accent, 0.1)
                    c.fill()
                }
                glyph(c, 'file-text', 34 * U, y, 18 * U, al(pal.ink, 0.6))
                text(c, f, 56 * U, y - 9 * U, { size: 20 * U, weight: 800, color: pal.ink, maxW: w - 140 * U })
                text(c, sizes[i] ?? '', 56 * U, y + 14 * U, { size: 14 * U, weight: 600, kind: 'num', color: al(pal.ink, 0.45) })
                const sx = w - 38 * U
                if (ok2) okDot(x, sx, y, 11 * U, x.k(okAt(i), 0.35))
                else if (run) spin(x, sx, y, 9 * U, pal.accent)
                else glyph(c, 'cloud', sx, y, 17 * U, al(pal.ink, 0.35))
            })
        }
        c.restore()
    }
}

// ── 截图上的光标点击 ─────────────────────────────────────────────────

const cursorClick: MvArt = {
    id: 'cursor-click-screenshot',
    uses: ['accent', 'accent2', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -18 },
        { at: 1.85, sfx: 'mouse-click', gain: -10 },
        { at: 2.0, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        // 按钮位置（占图片的 %）：少填的项用默认值补
        const b = numsIn(x.s('button'))
        const [bxp, byp, bwp, bhp] = [27.8, 52.5, 12.2, 6.3].map((d, i) => (b[i] === undefined ? d : i < 2 ? Math.min(98, b[i]) : Math.max(1, Math.min(100, b[i]))))
        const zoom = Math.max(1, Math.min(1.8, x.n('zoom', 1.35)))
        const W0 = 900
        const H0 = 600
        const clickAt = 1.85
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 18 * U, { tone: winTone(x) })
            dots(x, 22, 20)
            text(c, x.s('url') || 'example.com', w / 2, 20 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.45), align: 'center', maxW: w - 200 * U })
            const sx = 2 * U
            const sy = 40 * U
            const sw = w - 4 * U
            const sh = h - 42 * U
            // 截图慢慢推近按钮
            const zk = lerp(1, zoom, x.k(0.2, 2.2, E.p2io))
            const fx = sx + (sw * (bxp + bwp / 2)) / 100
            const fy = sy + (sh * (byp + bhp / 2)) / 100
            c.save()
            c.beginPath()
            c.roundRect(sx, sy, sw, sh, [0, 0, 16 * U, 16 * U])
            c.clip()
            c.translate(fx, fy)
            c.scale(zk, zk)
            c.translate(-fx, -fy)
            screen(x, sx, sy, sw, sh, 1, { pic: x.pic('image') ?? undefined })
            // 按钮：点下去时亮一圈
            const bx = sx + (sw * bxp) / 100
            const by = sy + (sh * byp) / 100
            const bw = (sw * bwp) / 100
            const bh = (sh * bhp) / 100
            const rk = x.k(clickAt, 0.3)
            if (rk > 0) {
                glowAt(c, bx + bw / 2, by + bh / 2, bw, pal.accent2, 0.5 * rk)
                rr(c, bx - 4 * U, by - 4 * U, bw + 8 * U, bh + 8 * U, 10 * U)
                c.strokeStyle = al(pal.accent2, 0.9 * rk)
                c.lineWidth = 3 * U / zk
                c.stroke()
            }
            const pr = pressAt(x, clickAt - 0.1)
            if (pr > 0) {
                rr(c, bx, by, bw, bh, 8 * U)
                c.fillStyle = `rgba(255,255,255,${0.15 * pr})`
                c.fill()
            }
            c.restore()
            // 标签：在按钮右边弹出来（按缩放后的位置）
            const bxs = fx + (sx + (sw * (bxp + bwp)) / 100 - fx) * zk
            const bys = fy + (sy + (sh * (byp + bhp / 2)) / 100 - fy) * zk
            const lk = x.k(clickAt + 0.15, 0.4, backOut(2.2))
            if (lk > 0 && x.s('label')) {
                // 标签放按钮右边；右边放不下就放左边（chip 的 maxW 管字宽，外框再多约 1 个字号）
                const LS = 21 * U
                const right = w - bxs - 24 * U
                const left = bxs - (bwp * sw * zk) / 100 - 24 * U
                const onRight = right >= 200 * U || right >= left
                const room = Math.max(100 * U, (onRight ? right : left) - LS)
                const lx = onRight ? bxs + 14 * U : bxs - (bwp * sw * zk) / 100 - 14 * U
                c.save()
                about(c, onRight ? lx + 6 * U : lx - 6 * U, bys, lk)
                chip(x, x.s('label'), lx, bys, { size: LS, align: onRight ? 'left' : 'right', dot: pal.accent, bg: '#1B1A21', fg: '#FFFFFF', border: 'rgba(255,255,255,0.15)', maxW: room })
                c.restore()
            }
            const cur = cursorPath([[0.6, w * 0.62, h - 100 * U], [clickAt - 0.1, bxs - (bwp * sw * zk) / 200 + 6 * U, bys + 6 * U, true], [3.6, bxs - 10 * U, bys + 20 * U]], x.T)
            cursor(x, cur.x, cur.y, { size: 86, press: cur.press, a: x.k(0.6, 0.3) })
        }
        c.restore()
    }
}

// ── 文档批注逐条解决 ─────────────────────────────────────────────────

type Mark = { s: string; color: string; a: number }
/** 逐字排的段落，标记的短语底下垫一层色块；返回每个标记第一个字的位置 */
function markedPara(x: Mx, s: string, px: number, py: number, maxW: number, size: number, lh: number, color: string, marks: Mark[], shown = 1): Array<[number, number] | null> {
    const c = x.c
    const chars = Array.from(s)
    const ranges = marks.map((m) => {
        const i = m.s ? s.indexOf(m.s) : -1
        return i < 0 ? null : [Array.from(s.slice(0, i)).length, Array.from(s.slice(0, i)).length + Array.from(m.s).length]
    })
    const pos: Array<[number, number] | null> = marks.map(() => null)
    let cx = px
    let cy = py
    const n = Math.round(chars.length * c01(shown))
    chars.forEach((ch, i) => {
        const cw = measure(c, ch, { size, weight: 700 })
        if (cx + cw > px + maxW) {
            cx = px
            cy += lh
        }
        if (i >= n) return
        ranges.forEach((r, j) => {
            if (!r || i < r[0] || i >= r[1]) return
            if (i === r[0]) pos[j] = [cx, cy]
            if (marks[j].a > 0) {
                c.fillStyle = al(marks[j].color, 0.35 * marks[j].a)
                c.fillRect(cx - 0.5, cy - lh * 0.42, cw + 1, lh * 0.84)
                c.fillStyle = al(marks[j].color, 0.9 * marks[j].a)
                c.fillRect(cx - 0.5, cy + lh * 0.38, cw + 1, 2 * x.U)
            }
        })
        text(c, ch, cx, cy, { size, weight: 700, color })
        cx += cw
    })
    return pos
}
/** markedPara 排出来有几行（同样的逐字折行） */
function paraLines(x: Mx, s: string, maxW: number, size: number): number {
    let n = 1
    let cx = 0
    for (const ch of Array.from(s)) {
        const cw = measure(x.c, ch, { size, weight: 700 })
        if (cx + cw > maxW) {
            n++
            cx = 0
        }
        cx += cw
    }
    return n
}
const docComments: MvArt = {
    id: 'doc-comments',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'message-in', gain: -16 },
        { at: 1.9, sfx: 'message-in', gain: -16 },
        { at: 3.3, sfx: 'mouse-click', gain: -12 },
        { at: 3.4, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const res = x.s('resolve') === '2' ? 1 : 0
        const at = [0.9, 1.9]
        const okAt = 3.4
        const W0 = 700
        const H0 = 440
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const dw = 420 * U
            const dh = H0 * U
            pane(x, 0, 0, dw, dh, 16 * U, { tone: 'paper' })
            const ink = '#24222B'
            rr(c, 22 * U, 20 * U, 20 * U, 20 * U, 5 * U)
            c.fillStyle = pal.accent
            c.fill()
            text(c, x.s('docName'), 52 * U, 30 * U, { size: 15 * U, weight: 700, color: 'rgba(36,34,43,0.6)' })
            const open = [0, 1].filter((i) => x.T >= at[i] && !(i === res && x.T >= okAt)).length
            chip(x, String(open), dw - 22 * U, 30 * U, { size: 13 * U, align: 'right', icon: 'message-circle', bg: 'rgba(36,34,43,0.08)', fg: ink })
            text(c, x.s('title'), 26 * U, 84 * U, { size: 30 * U, weight: 900, color: ink, maxW: dw - 52 * U })
            const resK = x.k(okAt, 0.4)
            const cols = [pal.accent2, pal.accent]
            const marks: Mark[] = [x.s('mark1'), x.s('mark2')].map((s, i) => ({ s, color: cols[i], a: x.k(at[i], 0.4) * (i === res ? 1 - resK : 1) }))
            // 正文只排到批注卡左边（批注卡从 dw − 60U 起，不压字）
            const pos = markedPara(x, x.s('body'), 26 * U, 140 * U, dw - 100 * U, 22 * U, 38 * U, ink, marks)
            for (let i = 0; i < 3; i++) {
                rr(c, 26 * U, dh - 90 * U + i * 22 * U, (dw - 52 * U) * (i === 2 ? 0.5 : 1), 8 * U, 4 * U)
                c.fillStyle = 'rgba(36,34,43,0.08)'
                c.fill()
            }
            // 右边两条批注
            const who = [x.s('who1'), x.s('who2') || x.brand]
            const cs = [x.s('c1'), x.s('c2')]
                ;[0, 1].forEach((i) => {
                    const k = x.k(at[i], 0.45, backOut(1.6))
                    if (k <= 0) return
                    const p = pos[i]
                    const cy = Math.max(60 * U, Math.min(dh - 100 * U, (p ? p[1] : 160 * U) - 30 * U + i * 30 * U))
                    const bx = dw - 60 * U
                    const bw = W0 * U - bx - 4 * U
                    const bh = 96 * U
                    const done = i === res && x.T >= okAt
                    if (p) {
                        c.save()
                        c.globalAlpha *= c01(k) * (done ? 1 - resK : 1)
                        c.setLineDash([4 * U, 4 * U])
                        line(c, p[0], p[1] + 14 * U, bx, cy + bh / 2, al(cols[i], 0.7), 1.5 * U)
                        c.setLineDash([])
                        c.restore()
                    }
                    c.save()
                    c.translate((1 - k) * roomShift(x, { x: bx, y: cy, w: bw, h: bh }, 60, 0)[0] * U, 0)
                    c.globalAlpha *= c01(k * 2) * (done ? lerp(1, 0.75, resK) : 1)
                    pane(x, bx, cy, bw, bh, 14 * U, { tone: 'paper' })
                    if (done) {
                        rr(c, bx, cy, bw, bh, 14 * U)
                        c.strokeStyle = al(pal.ok, 0.8 * resK)
                        c.lineWidth = 2 * U
                        c.stroke()
                    }
                    avatar(x, bx + 30 * U, cy + 30 * U, 15 * U, i + 3, who[i], i === 1 && !x.s('who2') ? { pic: x.pic('person1') } : {})
                    text(c, who[i], bx + 54 * U, cy + 24 * U, { size: 15 * U, weight: 900, color: ink, maxW: bw - 110 * U })
                    text(c, done ? x.s('done') : x.s('time'), bx + 54 * U, cy + 42 * U, { size: 12 * U, weight: 700, color: done ? '#16A34A' : 'rgba(36,34,43,0.5)' })
                    text(c, cs[i], bx + 18 * U, cy + 74 * U, { size: 16 * U, weight: 700, color: ink, maxW: bw - 36 * U })
                    // 解决按钮（圆圈 → 绿勾）
                    const rx = bx + bw - 26 * U
                    const ry = cy + 30 * U
                    if (done) okDot(x, rx, ry, 12 * U, resK)
                    else {
                        c.beginPath()
                        c.arc(rx, ry, 11 * U, 0, Math.PI * 2)
                        c.strokeStyle = 'rgba(36,34,43,0.3)'
                        c.lineWidth = 1.6 * U
                        c.stroke()
                        tick(c, rx, ry, 11 * U, 'rgba(36,34,43,0.3)')
                    }
                    c.restore()
                    if (i === res) {
                        const cur = cursorPath([[2.5, rx - 40 * U, Math.min(ry + 110 * U, dh - 70 * U)], [okAt - 0.1, rx + 2 * U, ry + 4 * U, true], [4.6, rx - 24 * U, Math.min(ry + 70 * U, dh - 70 * U)]], x.T)
                        cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(2.5, 0.3) * (1 - x.k(4.3, 0.3)) })
                    }
                })
        }
        c.restore()
    }
}

// ── 文档自动写成 ─────────────────────────────────────────────────────

const docPage: MvArt = {
    id: 'doc-page',
    uses: ['accent', 'accent2', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 4.5,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.25, sfx: 'keyboard', gain: -16 },
        { at: 1.2, sfx: 'keyboard', gain: -18 },
        { at: 2.0, sfx: 'keyboard', gain: -18 },
        { at: 2.8, sfx: 'keyboard', gain: -18 },
        { at: 3.6, sfx: 'swipe-text', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const bullets = [x.s('b1'), x.s('b2'), x.s('b3')].filter(Boolean)
        const pick = Math.round(Number(x.s('pick'))) - 1
        const tAt = [0.25, 0.9]
        const bAt = (i: number): number => 1.2 + i * 0.8
        const hiAt = bAt(bullets.length) + 0.3
        const W0 = 520
        const H0 = 470
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const ink = '#24222B'
            pane(x, 0, 0, w, H0 * U, 16 * U, { tone: 'paper' })
            rr(c, 22 * U, 20 * U, 20 * U, 20 * U, 5 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'file-text', 32 * U, 30 * U, 12 * U, '#FFFFFF')
            text(c, x.s('docName'), 52 * U, 30 * U, { size: 15 * U, weight: 700, color: 'rgba(36,34,43,0.6)' })
            let tx = w - 30 * U
            if (x.s('share')) {
                const sw = chip(x, x.s('share'), tx, 30 * U, { size: 13 * U, align: 'right', bg: pal.accent, fg: '#FFFFFF' })
                tx -= sw + 14 * U
            }
            ;['B', 'I', 'U'].forEach((t, i) => text(c, t, tx - (2 - i) * 26 * U - 26 * U, 30 * U, { size: 15 * U, weight: 900, color: 'rgba(36,34,43,0.5)', align: 'center', italic: t === 'I' }))
            line(c, 0, 52 * U, w, 52 * U, 'rgba(36,34,43,0.08)', 1 * U)
            const title = typed(x.s('title'), x.k(tAt[0], tAt[1] - tAt[0], E.lin))
            const tw = text(c, title, 34 * U, 100 * U, { size: 40 * U, weight: 900, color: ink, maxW: w - 68 * U })
            const curLine = x.T < tAt[1] ? -1 : bullets.findIndex((_, i) => x.T < bAt(i) + 0.7)
            if (x.T < tAt[1] + 0.1) caret(x, 38 * U + tw, 100 * U, 36 * U, pal.accent)
            text(c, x.s('edited'), 34 * U, 136 * U, { size: 13 * U, weight: 600, color: 'rgba(36,34,43,0.45)', a: x.k(1.0, 0.3) })
            bullets.forEach((b, i) => {
                if (x.T < bAt(i)) return
                const y = 184 * U + i * 46 * U
                circ(c, 42 * U, y, 4 * U, ink)
                const s = typed(b, x.k(bAt(i), 0.65, E.lin))
                const sw = measure(c, b, { size: 23 * U, weight: 800 })
                if (i === pick) {
                    const hk = x.k(hiAt, 0.45, E.p2io)
                    if (hk > 0) {
                        rr(c, 54 * U, y - 15 * U, (sw + 12 * U) * hk, 30 * U, 5 * U)
                        c.fillStyle = al(pal.accent2, 0.45)
                        c.fill()
                    }
                }
                const bw = text(c, s, 60 * U, y, { size: 23 * U, weight: 800, color: ink, maxW: w - 90 * U })
                if (i === curLine) caret(x, 63 * U + bw, y, 22 * U, pal.accent)
            })
            const ly = 184 * U + bullets.length * 46 * U + 20 * U
            for (let i = 0; i < 3; i++) {
                const lk = x.k(bAt(bullets.length) + i * 0.1, 0.4)
                rr(c, 34 * U, ly + i * 24 * U, (w - 68 * U) * (i === 2 ? 0.55 : 1) * lk, 9 * U, 5 * U)
                c.fillStyle = 'rgba(36,34,43,0.08)'
                c.fill()
            }
        }
        c.restore()
    }
}

// ── 打开新邮件划重点 ─────────────────────────────────────────────────

const emailOpen: MvArt = {
    id: 'email-open',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.4,
    sounds: [
        { at: 0.6, sfx: 'notify', gain: -14 },
        { at: 1.75, sfx: 'mouse-click', gain: -12 },
        { at: 1.9, sfx: 'whoosh-up', gain: -14 },
        { at: 3.3, sfx: 'swipe-text', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const from = x.s('from') || x.brand
        const l1 = x.s('line1')
        const l2 = x.s('line2')
        const ph = x.s('phrase') || l2
        const openAt = 1.9
        const hiAt = 3.3
        const W0 = 640
        const H0 = 520
        c.save()
        if (stage(x, W0, H0, 0.02, { from: 0.92 }) > 0) {
            const w = W0 * U
            const ok = x.k(openAt, 0.55, E.p3io)
            // 收件箱：一封新邮件滑进第一行，被点开后往后退
            c.save()
            c.globalAlpha *= 1 - 0.75 * ok
            about(c, w / 2, H0 * U / 2, lerp(1, 0.92, ok))
            pane(x, 0, 0, w, H0 * U, 24 * U)
            const ibw = text(c, x.s('inbox', '收件箱'), 32 * U, 44 * U, { size: 26 * U, weight: 900, color: pal.ink, maxW: w - 120 * U })
            const nx = Math.max(140 * U, 32 * U + ibw + 30 * U)
            const nk = x.k(0.6, 0.4, backOut(2))
            if (nk > 0) {
                c.save()
                about(c, nx, 44 * U, nk)
                circ(c, nx, 44 * U, 11 * U, pal.accent)
                text(c, '1', nx, 44 * U, { size: 13 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
            }
            const rk = x.k(0.6, 0.45, E.p3)
            for (let i = 0; i < 5; i++) {
                const y = 90 * U + i * 90 * U + (i > 0 ? 0 : 0) + rk * (i > 0 ? 0 : 0)
                const yy = i === 0 ? y : y - (1 - rk) * 90 * U + 0 * U
                if (i === 0) {
                    if (rk <= 0) continue
                    c.save()
                    c.globalAlpha *= rk
                    c.translate((1 - rk) * -40 * U, 0)
                    rr(c, 16 * U, yy, w - 32 * U, 80 * U, 14 * U)
                    c.fillStyle = al(pal.accent, 0.14 + 0.1 * pressAt(x, 1.7))
                    c.fill()
                    markTile(x, 32 * U, yy + 18 * U, 44 * U, { r: 12 * U })
                    text(c, from, 92 * U, yy + 28 * U, { size: 18 * U, weight: 900, color: pal.ink })
                    text(c, x.s('subject'), 92 * U, yy + 54 * U, { size: 16 * U, weight: 700, color: al(pal.ink, 0.75), maxW: w - 220 * U })
                    text(c, x.s('time'), w - 36 * U, yy + 28 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.5), align: 'right' })
                    circ(c, w - 40 * U, yy + 56 * U, 5 * U, pal.accent)
                    c.restore()
                } else {
                    const y2 = 90 * U + i * 90 * U - (1 - rk) * 90 * U
                    circ(c, 54 * U, y2 + 40 * U, 20 * U, faint(x, 0.07))
                    rr(c, 92 * U, y2 + 22 * U, 200 * U, 12 * U, 6 * U)
                    c.fillStyle = faint(x, 0.08)
                    c.fill()
                    rr(c, 92 * U, y2 + 46 * U, w * 0.5, 10 * U, 5 * U)
                    c.fillStyle = faint(x, 0.05)
                    c.fill()
                }
            }
            c.restore()
            if (x.T < openAt + 0.2) {
                const cur = cursorPath([[0.9, w * 0.7, H0 * U * 0.9], [1.7, w * 0.55, 140 * U, true], [2.3, w * 0.6, 200 * U]], x.T)
                cursor(x, cur.x, cur.y, { size: 81, press: cur.press, a: x.k(0.9, 0.3) * (1 - x.k(openAt, 0.2)) })
            }
            // 打开的邮件：从第一行放大成大卡
            if (ok > 0) {
                const bw = lerp(w - 32 * U, w * 0.92, ok)
                const bh = lerp(80 * U, 380 * U, ok)
                const bx = (w - bw) / 2
                const by = lerp(90 * U, (H0 * U - 380 * U) / 2, ok)
                c.save()
                pane(x, bx, by, bw, bh, 20 * U, { rim: 0.5 * ok })
                c.beginPath()
                c.rect(bx, by, bw, bh)
                c.clip()
                c.globalAlpha *= c01(ok * 1.5)
                markTile(x, bx + 28 * U, by + 26 * U, 52 * U, { r: 14 * U })
                text(c, from, bx + 96 * U, by + 42 * U, { size: 20 * U, weight: 900, color: pal.ink })
                text(c, x.s('toMe', '发给我'), bx + 96 * U, by + 66 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.5), maxW: bw - 200 * U })
                text(c, x.s('time'), bx + bw - 28 * U, by + 42 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.5), align: 'right' })
                text(c, x.s('subject'), bx + 28 * U, by + 130 * U, { size: 36 * U, weight: 900, color: pal.ink, maxW: bw - 56 * U })
                const marks: Mark[] = [{ s: ph, color: pal.accent, a: x.k(hiAt, 0.5, E.p2io) }]
                const tk = x.k(openAt + 0.4, 0.8, E.lin)
                const BS = 24 * U
                const BL = 40 * U
                const bmw = bw - 56 * U
                markedPara(x, l1, bx + 28 * U, by + 200 * U, bmw, BS, BL, al(pal.ink, 0.85), l1.includes(ph) ? marks : [], tk * 2)
                markedPara(x, l2, bx + 28 * U, by + 200 * U + BL * paraLines(x, l1, bmw, BS), bmw, BS, BL, pal.ink, l2.includes(ph) ? marks : [], tk * 2 - 1)
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 写好邮件一键发送 ─────────────────────────────────────────────────

const emailSend: MvArt = {
    id: 'email-send',
    uses: ['accent', 'accent2', 'look'],
    still: 4.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'keyboard', gain: -16 },
        { at: 2.5, sfx: 'mouse-click', gain: -12 },
        { at: 2.6, sfx: 'send', gain: -12 },
        { at: 3.15, sfx: 'notify', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const sendAt = 2.6
        const toastAt = 3.15
        const W0 = 620
        const H0 = 360
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            // 发出去：窗口缩成一条，往上飞走
            const fly = x.k(sendAt, 0.6, E.p3i)
            if (fly < 1) {
                c.save()
                const sx = lerp(1, 0.25, fly)
                const sy = lerp(1, 0.12, E.p2(c01(fly * 1.4)))
                about(c, w / 2, h / 2, sx, 0, sy)
                c.translate(0, -fly * fly * 500 * U)
                c.globalAlpha *= 1 - c01((fly - 0.6) / 0.4)
                pane(x, 0, 0, w, h, 18 * U, { tone: winTone(x) })
                dots(x, 22, 22)
                text(c, x.s('winTitle'), 88 * U, 22 * U, { size: 15 * U, weight: 800, color: al(pal.ink, 0.7), maxW: w - 110 * U })
                const tlw = text(c, x.s('toLabel', '收件人'), 24 * U, 66 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.5), maxW: 120 * U })
                chip(x, x.s('to'), Math.max(80 * U, 24 * U + tlw + 12 * U), 66 * U, { size: 15 * U, icon: 'user', bg: al(pal.accent2, pal.dark ? 0.35 : 0.16), fg: pal.dark ? '#FFFFFF' : pal.ink })
                line(c, 20 * U, 88 * U, w - 20 * U, 88 * U, faint(x, 0.07), 1 * U)
                text(c, x.s('subject'), 24 * U, 112 * U, { size: 21 * U, weight: 900, color: pal.ink, maxW: w - 48 * U })
                line(c, 20 * U, 134 * U, w - 20 * U, 134 * U, faint(x, 0.07), 1 * U)
                const body = typed(x.s('body'), x.k(0.6, 1.6, E.lin))
                const BS = 19 * U
                const BL = 32 * U
                const lines = wrapCJK(x, body, w - 48 * U, BS)
                lines.slice(0, 4).forEach((l, i) => text(c, l, 24 * U, 164 * U + i * BL, { size: BS, weight: 600, color: al(pal.ink, 0.85) }))
                if (x.T < 2.25 && lines.length) caret(x, 26 * U + measure(c, lines[Math.min(3, lines.length - 1)], { size: BS, weight: 600 }), 164 * U + Math.min(3, lines.length - 1) * BL, 20 * U, pal.accent)
                // 底栏：发送按钮 + 附件图标
                const pr = pressAt(x, sendAt - 0.12)
                c.save()
                about(c, 70 * U, h - 40 * U, 1 - 0.1 * pr)
                chip(x, x.s('sendLabel'), 24 * U, h - 40 * U, { size: 16 * U, h: 38 * U, padX: 18 * U, icon: 'send', bg: pal.accent, fg: '#FFFFFF' })
                c.restore()
                glyph(c, 'paperclip', 150 * U, h - 40 * U, 16 * U, al(pal.ink, 0.5))
                glyph(c, 'photo', 180 * U, h - 40 * U, 16 * U, al(pal.ink, 0.5))
                // 光标停在按钮上半截，身子不出窗口底
                const cur = cursorPath([[1.6, w * 0.62, h - 110 * U], [sendAt - 0.12, 64 * U, h - 52 * U, true]], x.T)
                cursor(x, cur.x, cur.y, { size: 48, press: cur.press, a: x.k(1.6, 0.3) })
                c.restore()
            }
            // 提示：已发送 + 撤销
            const tk = x.k(toastAt, 0.45, backOut(1.8))
            if (tk > 0) {
                c.save()
                about(c, w / 2, h / 2, lerp(0.7, 1, tk))
                c.globalAlpha *= c01(tk * 2)
                const msg = x.s('toast')
                const undo = x.s('undo')
                const tw = measure(c, msg, { size: 26 * U, weight: 900 }) + (undo ? measure(c, undo, { size: 22 * U, weight: 800 }) + 34 * U : 0) + 104 * U
                rr(c, w / 2 - tw / 2, h / 2 - 38 * U, tw, 76 * U, 38 * U)
                c.fillStyle = '#1B1A21'
                c.shadowColor = 'rgba(0,0,0,0.4)'
                c.shadowBlur = 24 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                okDot(x, w / 2 - tw / 2 + 40 * U, h / 2, 18 * U, x.k(toastAt + 0.1, 0.35))
                const mw = text(c, msg, w / 2 - tw / 2 + 70 * U, h / 2, { size: 26 * U, weight: 900, color: '#FFFFFF' })
                if (undo) text(c, undo, w / 2 - tw / 2 + 104 * U + mw, h / 2, { size: 22 * U, weight: 800, color: pal.accent })
                c.restore()
            }
        }
        c.restore()
    }
}
/** 按宽度逐字折行 */
function wrapCJK(x: Mx, s: string, maxW: number, size: number): string[] {
    const out: string[] = []
    let cur = ''
    for (const ch of Array.from(s)) {
        if (measure(x.c, cur + ch, { size, weight: 600 }) > maxW && cur) {
            out.push(cur)
            cur = ch
        } else cur += ch
    }
    if (cur) out.push(cur)
    return out
}

// ── 拖入文件上传 ─────────────────────────────────────────────────────

/** 文件图标（白纸 + 折角 + 扩展名角标） */
function fileIcon(x: Mx, cx: number, cy: number, s: number, ext: string, rot = 0): void {
    const { c, pal } = x
    c.save()
    about(c, cx, cy, 1, rot)
    const w = s * 0.78
    const h = s
    const bx = cx - w / 2
    const by = cy - h / 2
    c.beginPath()
    c.moveTo(bx + 6, by)
    c.lineTo(bx + w * 0.68, by)
    c.lineTo(bx + w, by + h * 0.24)
    c.lineTo(bx + w, by + h - 6)
    c.quadraticCurveTo(bx + w, by + h, bx + w - 6, by + h)
    c.lineTo(bx + 6, by + h)
    c.quadraticCurveTo(bx, by + h, bx, by + h - 6)
    c.lineTo(bx, by + 6)
    c.quadraticCurveTo(bx, by, bx + 6, by)
    c.fillStyle = '#FAFAF8'
    c.shadowColor = 'rgba(0,0,0,0.35)'
    c.shadowBlur = s * 0.2
    c.fill()
    c.shadowColor = 'rgba(0,0,0,0)'
    for (let i = 0; i < 3; i++) {
        rr(c, bx + w * 0.16, by + h * (0.36 + i * 0.12), w * (i === 2 ? 0.4 : 0.6), h * 0.04, h * 0.02)
        c.fillStyle = 'rgba(23,22,28,0.15)'
        c.fill()
    }
    rr(c, bx - w * 0.08, by + h * 0.66, w * 0.62, h * 0.2, h * 0.04)
    c.fillStyle = pal.bad
    c.fill()
    text(c, ext, bx - w * 0.08 + w * 0.31, by + h * 0.76, { size: h * 0.13, weight: 900, color: '#FFFFFF', align: 'center' })
    c.restore()
}
const extOf = (f: string): string => (/\.([a-z0-9]+)$/i.exec(f)?.[1] ?? 'file').toUpperCase()
const fileUpload: MvArt = {
    id: 'file-upload',
    uses: ['accent', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.9, sfx: 'thud', gain: -14 },
        { at: 2.0, sfx: 'data', gain: -18 },
        { at: 3.5, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const dropAt = 1.9
        const doneAt = 3.5
        const W0 = 560
        const H0 = 400
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            rr(c, 22 * U, 20 * U, 20 * U, 20 * U, 5 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'cloud-upload', 32 * U, 30 * U, 12 * U, '#FFFFFF')
            text(c, x.s('title'), 52 * U, 30 * U, { size: 17 * U, weight: 900, color: pal.ink })
            const zx = 22 * U
            const zy = 58 * U
            const zw = w - 44 * U
            const zh = h - 80 * U
            const hover = x.k(1.0, 0.3) * (1 - x.k(dropAt + 0.1, 0.3))
            const done = x.T >= doneAt
            const dk = x.k(doneAt, 0.4, backOut(2.4))
            rr(c, zx, zy, zw, zh, 16 * U)
            const g = c.createRadialGradient(w / 2, zy + zh / 2, 0, w / 2, zy + zh / 2, zw * 0.6)
            g.addColorStop(0, al(done ? pal.ok : pal.accent, 0.3 * Math.max(hover, done ? dk : x.T >= dropAt ? 0.4 : 0)))
            g.addColorStop(1, byLook(x, 'rgba(0,0,0,0.2)', 'rgba(20,18,28,0.04)'))
            c.fillStyle = g
            c.fill()
            c.setLineDash([9 * U, 7 * U])
            c.lineDashOffset = -x.t * 30 * U
            c.strokeStyle = hover > 0.3 || x.T >= dropAt ? al(done ? pal.ok : pal.accent, 0.85) : faint(x, 0.25)
            c.lineWidth = 2 * U
            c.stroke()
            c.setLineDash([])
            const cx = w / 2
            const cy = zy + zh * 0.4
            // 拖放区里的图标和字整体放大 1.25 倍（以下面这点为心）
            const CS = 1.25
            const ccy = cy + 40 * U
            if (x.T < dropAt) {
                // 提示 + 拖进来的文件
                c.save()
                about(c, cx, ccy, CS)
                circ(c, cx, cy, 26 * U, faint(x, 0.1))
                glyph(c, 'cloud-upload', cx, cy, 22 * U, al(pal.ink, 0.8))
                text(c, hover > 0.5 ? x.s('release') : x.s('hint'), cx, cy + 60 * U, { size: 19 * U, weight: 900, color: hover > 0.5 ? byLook(x, '#FFB49A', pal.accent) : pal.ink, align: 'center', maxW: (zw - 40 * U) / CS })
                if (x.s('sub')) text(c, x.s('sub'), cx, cy + 86 * U, { size: 13 * U, weight: 600, color: al(pal.ink, 0.5), align: 'center', maxW: (zw - 40 * U) / CS })
                c.restore()
                // 文件从拖放区右上角被光标拎进来（不出卡）
                const fk = x.k(0.5, 0.8, E.p3io)
                if (fk > 0) {
                    const fx = lerp(w - 84 * U, cx, fk)
                    const fy = lerp(zy + 58 * U, cy - 6 * U, fk) + Math.sin(x.t * 5) * 3 * U * c01(fk)
                    c.save()
                    c.globalAlpha *= c01(fk * 4)
                    fileIcon(x, fx, fy, 96 * U, extOf(x.s('file')), lerp(0.3, -0.08, fk))
                    // 光标捏在文件右上角，不挡下面的提示字
                    cursor(x, fx + 22 * U, fy - 14 * U, { a: 1 })
                    c.restore()
                }
            } else {
                // 进度环 → 绿勾
                c.save()
                about(c, cx, ccy, CS)
                const pk = x.k(dropAt + 0.1, doneAt - dropAt - 0.2, E.p2io)
                if (!done) {
                    c.beginPath()
                    c.arc(cx, cy, 40 * U, 0, Math.PI * 2)
                    c.strokeStyle = faint(x, 0.1)
                    c.lineWidth = 6 * U
                    c.stroke()
                    c.beginPath()
                    c.arc(cx, cy, 40 * U, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pk)
                    c.strokeStyle = pal.accent
                    c.lineCap = 'round'
                    c.stroke()
                    text(c, `${Math.round(pk * 100)}%`, cx, cy, { size: 22 * U, weight: 900, kind: 'num', color: pal.ink, align: 'center' })
                } else {
                    glowAt(c, cx, cy, 90 * U, pal.ok, 0.6 * dk)
                    okDot(x, cx, cy, 40 * U, dk)
                }
                text(c, x.s('file'), cx, cy + 66 * U, { size: 19 * U, weight: 900, color: pal.ink, align: 'center', maxW: (zw - 40 * U) / CS })
                text(c, done ? x.s('done') : x.s('size'), cx, cy + 90 * U, { size: 14 * U, weight: 700, color: done ? pal.ok : al(pal.ink, 0.5), align: 'center', maxW: (zw - 40 * U) / CS })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 文件夹窗口打开 ───────────────────────────────────────────────────

const finderWindow: MvArt = {
    id: 'finder-window',
    uses: ['accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'tick', gain: -20 },
        { at: 1.9, sfx: 'mouse-click', gain: -12 },
        { at: 2.0, sfx: 'whoosh-soft', gain: -18 },
        { at: 3.1, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const folders = x.list('folders').slice(0, 8)
        const files = x.list('files').slice(0, 5)
        const ti = Math.max(0, folders.indexOf(x.s('target')))
        const wide = !x.P
        const places = wide ? x.list('places').slice(0, 5) : []
        const LH = 40
        const sideW = wide ? 170 : 0
        const colW = 260
        const W0 = sideW + colW * 2 + 20
        const H0 = 52 + folders.length * LH + 30
        const selAt = 1.9
        const filesAt = 2.0
        const boxAt = 2.6
        const labAt = 3.1
        c.save()
        if (stage(x, W0, H0 + 70, 0.02, { ay: 0.3 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 16 * U, { tone: winTone(x) })
            dots(x, 22, 24)
            glyph(c, 'arrow-left', 96 * U, 24 * U, 13 * U, al(pal.ink, 0.5))
            glyph(c, 'arrow-right', 118 * U, 24 * U, 13 * U, al(pal.ink, 0.5))
            if (x.T >= selAt) {
                glyph(c, 'folder', 144 * U, 24 * U, 15 * U, '#5B8CFF', { fill: true })
                text(c, folders[ti] ?? '', 160 * U, 24 * U, { size: 15 * U, weight: 800, color: pal.ink, maxW: w - 180 * U })
            }
            line(c, 0, 48 * U, w, 48 * U, faint(x, 0.07), 1 * U)
            if (wide) {
                c.fillStyle = faint(x, 0.03)
                c.fillRect(0, 49 * U, sideW * U, h - 49 * U)
                text(c, x.s('placesLabel', '位置'), 20 * U, 74 * U, { size: 12 * U, weight: 800, color: al(pal.ink, 0.45), maxW: sideW * U - 30 * U })
                places.forEach((p, i) => {
                    glyph(c, ['clock', 'device-desktop', 'file-text', 'folder', 'folder'][i % 5], 30 * U, 104 * U + i * 34 * U, 14 * U, al(pal.ink, 0.6))
                    text(c, p, 46 * U, 104 * U + i * 34 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.75) })
                })
            }
            // 第一栏：文件夹，高亮一路往下扫到目标
            const c1 = sideW * U + 8 * U
            const hovK = x.k(0.8, selAt - 0.8, E.p2io)
            const hov = lerp(0, ti, hovK)
            if (x.T >= 0.8) {
                const hy = 56 * U + hov * LH * U
                rr(c, c1, hy, colW * U - 16 * U, LH * U - 4 * U, 8 * U)
                c.fillStyle = x.T >= selAt ? pal.accent : faint(x, 0.08)
                c.fill()
            }
            folders.forEach((f, i) => {
                const y = 56 * U + i * LH * U + LH * U / 2 - 2 * U
                const rk = x.k(0.1 + i * 0.05, 0.3)
                const sel = x.T >= selAt && i === ti
                glyph(c, 'folder', c1 + 18 * U, y, 16 * U, sel ? '#FFFFFF' : '#5B8CFF', { fill: true, a: rk })
                text(c, f, c1 + 36 * U, y, { size: 16 * U, weight: 700, color: sel ? '#FFFFFF' : al(pal.ink, 0.85), a: rk })
                glyph(c, 'arrow-right', c1 + colW * U - 30 * U, y, 11 * U, sel ? '#FFFFFF' : al(pal.ink, 0.35), { a: rk })
            })
            // 第二栏：里面的文件
            const c2 = c1 + colW * U
            line(c, c2 - 4 * U, 49 * U, c2 - 4 * U, h, faint(x, 0.06), 1 * U)
            files.forEach((f, i) => {
                const fk = x.k(filesAt + i * 0.1, 0.3)
                if (fk <= 0) return
                const y = 56 * U + i * LH * U + LH * U / 2 - 2 * U
                c.save()
                c.globalAlpha *= fk
                c.translate((1 - fk) * -16 * U, 0)
                glyph(c, 'file-text', c2 + 18 * U, y, 16 * U, al(pal.ink, 0.75))
                text(c, f, c2 + 36 * U, y, { size: 16 * U, weight: 700, color: pal.ink, maxW: colW * U - 60 * U })
                c.restore()
            })
            const bk = x.k(boxAt, 0.4, E.p2io)
            const bh = files.length * LH * U + 8 * U
            if (bk > 0) {
                rr(c, c2 + 4 * U, 52 * U, colW * U - 16 * U, bh, 10 * U)
                c.fillStyle = al(pal.accent2, 0.12 * bk)
                c.fill()
                c.strokeStyle = al(pal.accent2, 0.9 * bk)
                c.lineWidth = 2 * U
                c.stroke()
            }
            // 说明卡：从文件框牵一条线下来
            const lk = x.k(labAt, 0.45, backOut(1.8))
            if (lk > 0) {
                const lx = c2 + colW * U / 2 - 4 * U
                const ly = h + 36 * U
                line(c, lx, 52 * U + bh, lx, lerp(52 * U + bh, ly - 22 * U, c01(lk)), al(pal.accent2, 0.9), 2 * U)
                const label = x.s('label')
                const cnt = x.s('count', '{n} 个文件').split('{n}').join(String(files.length))
                const cw = cnt ? chip(x, cnt, 0, 0, { size: 12 * U, a: 0 }) : 0
                const tw = Math.min(measure(c, label, { size: 17 * U, weight: 900 }), w - cw - 50 * U)
                const lw = 10 * U + cw + (cw ? 12 * U : 0) + tw + 18 * U
                // 说明卡居中在线下面，太宽时往里挪，不出窗口
                const mx = Math.max(lw / 2, Math.min(w - lw / 2, lx))
                c.save()
                about(c, mx, ly, lerp(0.6, 1, lk))
                c.globalAlpha *= c01(lk * 2)
                rr(c, mx - lw / 2, ly - 22 * U, lw, 44 * U, 12 * U)
                c.fillStyle = '#FFFFFF'
                c.shadowColor = 'rgba(0,0,0,0.3)'
                c.shadowBlur = 16 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                if (cnt) chip(x, cnt, mx - lw / 2 + 10 * U, ly, { size: 12 * U, bg: '#17161C', fg: '#FFFFFF' })
                text(c, label, mx - lw / 2 + 10 * U + cw + (cw ? 12 * U : 0), ly, { size: 17 * U, weight: 900, color: '#17161C', maxW: tw })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 专注模式一键静音 ─────────────────────────────────────────────────

const APP_COL = ['#7C5CFF', '#E5484D', '#F5A524', '#2E9C6A', '#3B82F6', '#EC4899', '#14B8A6']
const focusMode: MvArt = {
    id: 'focus-mode',
    uses: ['accent', 'look'],
    still: 4.4,
    sounds: [
        { at: 0.2, sfx: 'notify-soft', gain: -18 },
        { at: 0.5, sfx: 'notify-soft', gain: -18 },
        { at: 0.8, sfx: 'notify-soft', gain: -18 },
        { at: 1.1, sfx: 'notify-soft', gain: -18 },
        { at: 2.1, sfx: 'toggle', gain: -12 },
        { at: 2.4, sfx: 'whoosh-up', gain: -16 },
        { at: 3.9, sfx: 'pop', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const lines = x.list('lines').slice(0, 7)
        const apps = x.list('apps')
        const n = lines.length
        const pre = Math.max(1, n - 1)
        const shown = Math.min(4, pre)
        // 通知右上角的时间：最新一条 / 更早的（只填一项 = 每条都用它）
        const ago = x.list('ago')
        const nowS = ago[0] ?? '刚刚'
        const agoS = ago[1] ?? ago[0] ?? '{n} 分钟前'
        const onAt = 2.1
        const sukAt = 2.35
        const lastAt = 3.7
        const W0 = 560
        const NH = 66
        const H0 = shown * (NH + 10) + 120
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const on = x.T >= onAt
            const suck = x.k(sukAt, 0.55, E.p3i)
            const pillY = 40 * U
            // 通知：一条条从上面掉进来，最新的在最上面，开启后全部吸进静音胶囊
            for (let i = 0; i < pre; i++) {
                const at = 0.2 + i * 0.3
                const k = x.k(at, 0.4, backOut(1.4))
                if (k <= 0) continue
                // 最新的在最上面：已到的条数 − 1 − 自己的序号
                const arrived = Math.min(pre, Math.floor((x.T - 0.2) / 0.3) + 1)
                const slot = arrived - 1 - i
                if (slot >= shown || slot < 0) continue
                const y0 = 20 * U + slot * (NH + 10) * U
                const y = lerp(y0, pillY - NH * U / 2, suck)
                c.save()
                c.globalAlpha *= c01(k * 2) * (1 - c01(suck * 1.3))
                about(c, w / 2, y + NH * U / 2, lerp(0.9, 1, k) * lerp(1, 0.3, suck))
                c.translate(0, (1 - k) * -30 * U)
                pane(x, 0, y, w, NH * U, 16 * U)
                const col = APP_COL[i % APP_COL.length]
                rr(c, 16 * U, y + 15 * U, 36 * U, 36 * U, 10 * U)
                c.fillStyle = col
                c.fill()
                glyph(c, pickApp(apps[i] ?? ''), 34 * U, y + 33 * U, 18 * U, '#FFFFFF')
                text(c, apps[i] ?? '', 66 * U, y + 22 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.5) })
                text(c, lines[i], 66 * U, y + 44 * U, { size: 18 * U, weight: 800, color: pal.ink, maxW: w - 140 * U })
                text(c, i === pre - 1 ? nowS : agoS.split('{n}').join(String(pre - 1 - i)), w - 18 * U, y + 22 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.45), align: 'right', maxW: 110 * U })
                c.restore()
            }
            // 静音胶囊：收进来的条数，最后一条到达时 +1
            const pk = x.k(sukAt + 0.35, 0.4, backOut(2.4))
            if (pk > 0) {
                const lk = x.k(lastAt, 0.4, E.p3i)
                const cnt = pre + (x.T >= lastAt + 0.4 ? 1 : 0)
                const bump = 1 + 0.15 * Math.sin(Math.PI * x.k(lastAt + 0.4, 0.3))
                c.save()
                about(c, w / 2, pillY, lerp(0.5, 1, pk) * bump)
                const s = `${cnt} ${x.s('quiet')}`
                const pw = measure(c, s, { size: 16 * U, weight: 800 }) + 60 * U
                rr(c, w / 2 - pw / 2, pillY - 19 * U, pw, 38 * U, 19 * U)
                c.fillStyle = '#1B1A21'
                c.fill()
                circ(c, w / 2 - pw / 2 + 20 * U, pillY, 9 * U, pal.accent)
                glyph(c, 'moon', w / 2 - pw / 2 + 20 * U, pillY, 11 * U, '#FFFFFF', { fill: true })
                // 胶囊在两种卡面上都是深色，字固定浅色
                text(c, s, w / 2 - pw / 2 + 38 * U, pillY, { size: 16 * U, weight: 800, color: 'rgba(255,255,255,0.88)' })
                c.restore()
                // 最后一条：从下面冒上来就被吸走（不出卡）
                if (n > pre && lk > 0 && lk < 1) {
                    const y = lerp(pillY + 120 * U, pillY, lk)
                    c.save()
                    c.globalAlpha *= 1 - lk * 0.7
                    about(c, w / 2, y, lerp(1, 0.3, lk))
                    pane(x, 0, y - NH * U / 2, w, NH * U, 16 * U)
                    text(c, lines[n - 1], 66 * U, y, { size: 18 * U, weight: 800, color: pal.ink, maxW: w - 100 * U })
                    c.restore()
                }
            }
            // 开关卡：开启后升到胶囊下面
            const rise = x.k(sukAt + 0.2, 0.55, E.p3io)
            const ty = lerp(H0 * U - 80 * U, pillY + 40 * U, rise)
            pane(x, 0, ty, w, 72 * U, 20 * U, { rim: on ? 0.4 : 0 })
            const tk = x.k(onAt, 0.3, E.p2io)
            circ(c, 40 * U, ty + 36 * U, 20 * U, on ? pal.accent : byLook(x, 'rgba(255,255,255,0.1)', '#B9B7C0'))
            glyph(c, 'moon', 40 * U, ty + 36 * U, 18 * U, '#FFFFFF', { fill: true })
            text(c, x.s('mode'), 72 * U, ty + 26 * U, { size: 19 * U, weight: 900, color: pal.ink })
            text(c, on ? x.s('on') : x.s('off'), 72 * U, ty + 50 * U, { size: 13 * U, weight: 700, color: on ? pal.accent : al(pal.ink, 0.5) })
            const sx = w - 80 * U
            rr(c, sx, ty + 22 * U, 56 * U, 28 * U, 14 * U)
            c.fillStyle = tk > 0.5 ? pal.accent : byLook(x, 'rgba(255,255,255,0.15)', '#CFCDD4')
            c.fill()
            circ(c, lerp(sx + 14 * U, sx + 42 * U, tk), ty + 36 * U, 11 * U, '#FFFFFF')
            if (x.T < onAt + 0.3) {
                // 光标在开关卡里从左边移到开关上（身子不出卡底）
                const cur = cursorPath([[1.2, w * 0.5, ty + 14 * U], [onAt - 0.05, sx + 30 * U, ty + 28 * U, true], [3.0, sx + 40 * U, ty + 30 * U]], x.T)
                cursor(x, cur.x, cur.y, { size: 46, press: cur.press, a: x.k(1.2, 0.3) * (1 - x.k(onAt + 0.1, 0.2)) })
            }
        }
        c.restore()
    }
}
/** 应用名 → 图标 */
function pickApp(s: string): string {
    if (/日历|会议/.test(s)) return 'calendar'
    if (/购物|订单|特价|秒杀/.test(s)) return 'shopping-cart'
    if (/群|团队|消息/.test(s)) return 'message-circle'
    if (/邮件/.test(s)) return 'mail'
    return 'bell'
}

// ── 收件箱清零 ───────────────────────────────────────────────────────

const inboxZero: MvArt = {
    id: 'inbox-zero',
    uses: ['accent', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'swipe', gain: -16 },
        { at: 1.4, sfx: 'swipe', gain: -16 },
        { at: 1.8, sfx: 'swipe', gain: -16 },
        { at: 2.2, sfx: 'swipe', gain: -16 },
        { at: 2.6, sfx: 'swipe', gain: -16 },
        { at: 3.1, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const snd = x.list('senders').slice(0, 5)
        const subs = x.list('subjects')
        const times = x.list('times')
        const n = Math.max(1, snd.length)
        const swAt = (i: number): number => 1.0 + i * 0.4
        const emptyAt = swAt(n - 1) + 0.5
        const RH = 76
        const W0 = 520
        const H0 = 70 + n * RH + 20
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            rr(c, 22 * U, 22 * U, 24 * U, 24 * U, 6 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'mail', 34 * U, 34 * U, 14 * U, '#FFFFFF')
            text(c, x.s('title'), 58 * U, 34 * U, { size: 20 * U, weight: 900, color: pal.ink })
            const left = snd.filter((_, i) => x.T < swAt(i) + 0.3).length
            circ(c, w - 34 * U, 34 * U, 13 * U, left ? pal.accent : pal.ok)
            text(c, String(left), w - 34 * U, 34 * U, { size: 14 * U, weight: 900, color: '#FFFFFF', align: 'center' })
            // 邮件行：往右滑走，下面露出绿色「归档」，然后收起来
            let y = 64 * U
            snd.forEach((s, i) => {
                const swipe = x.k(swAt(i), 0.35, E.p2i)
                const col = x.k(swAt(i) + 0.3, 0.3, E.p2io)
                const rh = RH * U * (1 - col)
                if (rh < 0.5) return
                c.save()
                c.beginPath()
                c.rect(0, y, w, rh)
                c.clip()
                if (swipe > 0) {
                    rr(c, 14 * U, y + 4 * U, w - 28 * U, RH * U - 8 * U, 12 * U)
                    c.fillStyle = pal.ok
                    c.fill()
                    glyph(c, 'check', 40 * U, y + RH * U / 2, 18 * U, '#FFFFFF')
                    text(c, x.s('action'), 60 * U, y + RH * U / 2, { size: 16 * U, weight: 900, color: '#FFFFFF' })
                }
                c.translate(swipe * w, 0)
                rr(c, 14 * U, y + 4 * U, w - 28 * U, RH * U - 8 * U, 12 * U)
                c.fillStyle = solid(x, mixC('#1F1E25', '#2A2932'), '#F1F0ED')
                c.fill()
                if (!pal.dark) {
                    c.strokeStyle = faint(x, 0.07)
                    c.lineWidth = 1 * U
                    c.stroke()
                }
                avatar(x, 44 * U, y + RH * U / 2, 17 * U, i + 1, s)
                text(c, s, 72 * U, y + RH * U / 2 - 11 * U, { size: 17 * U, weight: 900, color: pal.ink, maxW: w - 170 * U })
                text(c, subs[i] ?? '', 72 * U, y + RH * U / 2 + 12 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.6), maxW: w - 130 * U })
                text(c, times[i] ?? '', w - 30 * U, y + RH * U / 2 - 11 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.45), align: 'right' })
                c.restore()
                y += rh
            })
            // 空状态
            const ek = x.k(emptyAt, 0.5, backOut(1.8))
            if (ek > 0) {
                const cy = h / 2 + 10 * U
                c.save()
                c.globalAlpha *= c01(ek * 2)
                const rk = x.k(emptyAt, 0.8)
                if (rk < 1) {
                    c.beginPath()
                    c.arc(w / 2, cy - 30 * U, lerp(30, 80, rk) * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.ok, 1 - rk)
                    c.lineWidth = 2 * U
                    c.stroke()
                }
                glowAt(c, w / 2, cy - 30 * U, 90 * U, pal.ok, 0.5)
                okDot(x, w / 2, cy - 30 * U, 32 * U, ek)
                text(c, x.s('empty'), w / 2, cy + 34 * U, { size: 30 * U, weight: 900, color: pal.ink, align: 'center' })
                text(c, x.s('sub'), w / 2, cy + 68 * U, { size: 15 * U, weight: 600, color: al(pal.ink, 0.55), align: 'center' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 看板任务拖到完成 ─────────────────────────────────────────────────

/** 看板小卡：两条色条 + 标题 + 头像和评论数 */
function kCard(x: Mx, bx: number, by: number, w: number, h: number, title: string, seed: number, o: { lift?: number; done?: number; pic?: string } = {}): void {
    const { c, U, pal } = x
    const lift = o.lift ?? 0
    c.save()
    c.shadowColor = `rgba(0,0,0,${0.25 + 0.3 * lift})`
    c.shadowBlur = (8 + 24 * lift) * U
    c.shadowOffsetY = (2 + 10 * lift) * U
    rr(c, bx, by, w, h, 12 * U)
    c.fillStyle = solid(x, '#2A2932', '#FFFFFF')
    c.fill()
    c.restore()
    if (lift > 0) {
        rr(c, bx, by, w, h, 12 * U)
        c.strokeStyle = al(pal.accent, 0.8 * lift)
        c.lineWidth = 2 * U
        c.stroke()
    }
    rr(c, bx + 14 * U, by + 14 * U, 34 * U, 6 * U, 3 * U)
    c.fillStyle = [pal.accent, '#3B82F6', '#2E9C6A'][seed % 3]
    c.fill()
    rr(c, bx + 54 * U, by + 14 * U, 24 * U, 6 * U, 3 * U)
    c.fillStyle = pal.accent2
    c.fill()
    text(c, title, bx + 14 * U, by + 44 * U, { size: 18 * U, weight: 900, color: pal.ink, maxW: w - 28 * U })
    avatar(x, bx + 26 * U, by + h - 22 * U, 11 * U, seed + 2, '', { pic: o.pic ? x.pic(o.pic) : null })
    glyph(c, 'message-circle', bx + 52 * U, by + h - 22 * U, 13 * U, al(pal.ink, 0.5))
    text(c, String(1 + (seed * 2) % 5), bx + 64 * U, by + h - 22 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.5) })
    if ((o.done ?? 0) > 0) okDot(x, bx + w - 22 * U, by + h - 22 * U, 12 * U, o.done ?? 0)
}
const kanbanMove: MvArt = {
    id: 'kanban-move',
    uses: [['brand', [{ key: 'board', is: [''] }]], 'accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'mouse-click', gain: -14 },
        { at: 1.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 2.1, sfx: 'thud', gain: -14 },
        { at: 2.3, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const three = !x.P
        const cols = three ? [x.s('colTodo'), x.s('colDoing'), x.s('colDone')] : [x.s('colTodo'), x.s('colDone')]
        const nc = cols.length
        const CW = 230
        const W0 = 24 + nc * (CW + 14) + 10
        const H0 = 400
        const liftAt = 1.0
        const dropAt = 2.1
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 22 * U)
            rr(c, 22 * U, 20 * U, 22 * U, 22 * U, 6 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'layout-kanban', 33 * U, 31 * U, 13 * U, '#FFFFFF')
            text(c, x.s('board') || x.brand, 54 * U, 31 * U, { size: 18 * U, weight: 900, color: pal.ink })
            const colX = (i: number): number => (24 + i * (CW + 14)) * U
            const moved = x.T >= dropAt
            const di = nc - 1
            cols.forEach((cn, i) => {
                const cx = colX(i)
                rr(c, cx, 58 * U, CW * U, h - 76 * U, 14 * U)
                c.fillStyle = byLook(x, 'rgba(0,0,0,0.2)', 'rgba(20,18,28,0.06)')
                c.fill()
                circ(c, cx + 16 * U, 80 * U, 4 * U, i === di ? pal.ok : i === 0 ? al(pal.ink, 0.5) : pal.accent)
                text(c, cn, cx + 28 * U, 80 * U, { size: 15 * U, weight: 900, color: pal.ink })
                const cnt = i === 0 ? (moved ? 1 : 2) : i === di ? (moved ? 2 : 1) : 1
                const bump = (i === 0 || i === di) ? 1 + 0.3 * Math.sin(Math.PI * x.k(dropAt, 0.3)) : 1
                c.save()
                about(c, cx + CW * U - 22 * U, 80 * U, bump)
                circ(c, cx + CW * U - 22 * U, 80 * U, 11 * U, i === di && moved ? pal.ok : faint(x, 0.1))
                text(c, String(cnt), cx + CW * U - 22 * U, 80 * U, { size: 12 * U, weight: 900, color: (i === di && moved) || pal.dark ? '#FFFFFF' : pal.ink, align: 'center' })
                c.restore()
            })
            const KH = 112
            const cardW = CW * U - 20 * U
            const slotY = (k: number): number => (102 + k * (KH + 12)) * U
            // 待办里留下的那张：被拖走后往上补位
            const fill = x.k(liftAt + 0.3, 0.4, E.p2io)
            kCard(x, colX(0) + 10 * U, lerp(slotY(1), slotY(0), fill), cardW, KH * U, x.s('todo'), 1, { pic: 'person2' })
            if (three) kCard(x, colX(1) + 10 * U, slotY(0), cardW, KH * U, x.s('doing'), 2)
            // 已完成里原有的那张：让出第一格
            const make = x.k(dropAt - 0.4, 0.4, E.p2io)
            kCard(x, colX(di) + 10 * U, lerp(slotY(0), slotY(1), make), cardW, KH * U, x.s('done'), 3, { done: 1 })
            // 被拖的那张
            const lift = x.k(liftAt, 0.25) * (1 - x.k(dropAt, 0.25))
            const mv = x.k(liftAt + 0.15, dropAt - liftAt - 0.15, E.p3io)
            const bx = lerp(colX(0) + 10 * U, colX(di) + 10 * U, mv)
            const by = slotY(0) - Math.sin(Math.PI * mv) * 40 * U - lift * 6 * U
            c.save()
            about(c, bx + cardW / 2, by + KH * U / 2, 1 + 0.05 * lift, (lift * 0.06) * (mv < 1 ? 1 : 0))
            kCard(x, bx, by, cardW, KH * U, x.s('card'), 0, { lift, done: x.k(dropAt + 0.2, 0.35), pic: 'person1' })
            c.restore()
            const cur = cursorPath([[0.4, w * 0.45, h - 80 * U], [liftAt, colX(0) + cardW * 0.6, slotY(0) + 50 * U, true], [dropAt, colX(di) + cardW * 0.6, slotY(0) + 50 * U, true], [3.2, w * 0.72, h - 80 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: x.T >= liftAt && x.T < dropAt ? 1 : cur.press, a: x.k(0.4, 0.3) * (1 - x.k(3.0, 0.3)) })
        }
        c.restore()
    }
}

// ── AI 会议纪要 ──────────────────────────────────────────────────────

const meetingNotes: MvArt = {
    id: 'meeting-notes',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'keyboard', gain: -18 },
        { at: 2.2, sfx: 'keyboard', gain: -18 },
        { at: 3.9, sfx: 'tick', gain: -12 },
        { at: 4.0, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const ds = [x.s('d1'), x.s('d2')].filter(Boolean)
        const as = [x.s('a1'), x.s('a2'), x.s('a3')].filter(Boolean).map((a) => {
            const [t, o] = a.split('|')
            return [t ?? '', (o ?? '').trim()]
        })
        const ck = Math.min(as.length - 1, Math.max(0, Math.round(Number(x.s('check'))) - 1))
        const dAt = (i: number): number => 0.9 + i * 0.55
        const aAt = (i: number): number => 2.2 + i * 0.5
        const checkAt = 3.9
        const W0 = 560
        const H0 = 120 + 40 + ds.length * 40 + 46 + as.length * 50 + 20
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 22 * U)
            rr(c, 22 * U, 22 * U, 28 * U, 28 * U, 8 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'sparkles', 36 * U, 36 * U, 16 * U, '#FFFFFF')
            text(c, x.s('title'), 62 * U, 36 * U, { size: 21 * U, weight: 900, color: pal.ink })
            const mw = text(c, x.s('meeting'), 24 * U, 72 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.6) })
            chip(x, x.s('length'), 34 * U + mw, 72 * U, { size: 12 * U, icon: 'clock', bg: faint(x, 0.08), fg: al(pal.ink, 0.75) })
            let y = 112 * U
            text(c, x.s('dlabel'), 24 * U, y, { size: 14 * U, weight: 900, color: pal.accent, a: x.k(0.7, 0.3) })
            y += 32 * U
            ds.forEach((d, i) => {
                if (x.T >= dAt(i)) {
                    circ(c, 30 * U, y, 3.5 * U, pal.accent2)
                    text(c, typed(d, x.k(dAt(i), 0.45, E.lin)), 44 * U, y, { size: 18 * U, weight: 800, color: pal.ink, maxW: w - 70 * U })
                }
                y += 40 * U
            })
            y += 6 * U
            text(c, x.s('alabel'), 24 * U, y, { size: 14 * U, weight: 900, color: pal.accent, a: x.k(2.0, 0.3) })
            y += 36 * U
            as.forEach(([t, o], i) => {
                if (x.T < aAt(i)) {
                    y += 50 * U
                    return
                }
                const done = i === ck && x.T >= checkAt
                const dk = x.k(checkAt, 0.35)
                if (done) {
                    rr(c, 12 * U, y - 21 * U, w - 24 * U, 42 * U, 10 * U)
                    c.fillStyle = al(pal.ok, 0.15 * dk)
                    c.fill()
                }
                rr(c, 22 * U, y - 10 * U, 20 * U, 20 * U, 5 * U)
                c.fillStyle = done ? pal.ok : faint(x, 0.05)
                c.fill()
                if (!done) {
                    c.strokeStyle = faint(x, 0.3)
                    c.lineWidth = 1.5 * U
                    c.stroke()
                } else tick(c, 32 * U, y, 10 * U, '#FFFFFF', c01(dk * 1.4))
                const tw = text(c, typed(t, x.k(aAt(i), 0.4, E.lin)), 54 * U, y, { size: 17 * U, weight: 800, color: done ? al(pal.ink, 0.55) : pal.ink, maxW: w - 200 * U })
                if (done) line(c, 52 * U, y, 52 * U + (tw + 4 * U) * dk, y, al(pal.ink, 0.6), 2 * U)
                const ok = x.k(aAt(i) + 0.35, 0.3, backOut(2))
                if (ok > 0) {
                    const own = o === '{brand}' ? x.brand : o
                    const ow = measure(c, own, { size: 13 * U, weight: 800 }) + 44 * U
                    c.save()
                    about(c, w - 24 * U - ow / 2, y, ok)
                    rr(c, w - 24 * U - ow, y - 14 * U, ow, 28 * U, 14 * U)
                    c.fillStyle = faint(x, 0.08)
                    c.fill()
                    avatar(x, w - 24 * U - ow + 14 * U, y, 9 * U, i + 2, own, o === '{brand}' ? { pic: x.pic('person1') } : {})
                    text(c, own, w - 24 * U - ow + 30 * U, y, { size: 13 * U, weight: 800, color: al(pal.ink, 0.85) })
                    c.restore()
                }
                y += 50 * U
            })
        }
        c.restore()
    }
}

// ── 任务按优先级排序 ─────────────────────────────────────────────────

const prioritySort: MvArt = {
    id: 'priority-sort',
    uses: ['accent', 'accent2', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.2, sfx: 'mouse-click', gain: -12 },
        { at: 1.4, sfx: 'whoosh-soft', gain: -16 },
        { at: 2.5, sfx: 'snap', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const tasks = x.list('tasks').slice(0, 6)
        const pr = x.list('prios').map((p) => Math.max(1, Math.min(3, Math.round(Number(p)) || 3)))
        const lv = x.list('levels')
        const n = tasks.length
        const order = tasks.map((_, i) => i).sort((a, b) => (pr[a] ?? 3) - (pr[b] ?? 3) || a - b)
        const rank = tasks.map((_, i) => order.indexOf(i))
        const clickAt = 1.2
        const mvAt = 1.45
        const RH = 62
        const W0 = 520
        const H0 = 74 + n * RH + 14
        const colOf = (p: number): string => (p === 1 ? pal.accent : p === 2 ? pal.accent2 : byLook(x, 'rgba(255,255,255,0.14)', '#9A98A3'))
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 22 * U)
            text(c, x.s('title'), 24 * U, 38 * U, { size: 24 * U, weight: 900, color: pal.ink })
            const press = pressAt(x, clickAt - 0.1)
            const on = x.T >= clickAt
            c.save()
            about(c, w - 80 * U, 38 * U, 1 - 0.1 * press)
            chip(x, x.s('sort'), w - 22 * U, 38 * U, { size: 14 * U, align: 'right', icon: 'list', bg: on ? pal.accent : faint(x, 0.1), fg: on || pal.dark ? '#FFFFFF' : pal.ink })
            c.restore()
            // 每行从原位置滑到排序后的位置；最高优先级的那些浮起来先走
            const order2 = tasks.map((_, i) => i).sort((a, b) => (pr[b] ?? 3) - (pr[a] ?? 3))
            order2.forEach((i) => {
                const p = pr[i] ?? 3
                const delay = (p - 1) * 0.12
                const mk = x.k(mvAt + delay, 0.75, E.p3io)
                const lift = p === 1 ? Math.sin(Math.PI * mk) : 0
                const dim = x.T >= mvAt && x.T < mvAt + 1.0 && p !== 1 ? 0.45 : 0
                const y = (74 + lerp(i, rank[i], mk) * RH) * U
                c.save()
                c.globalAlpha *= 1 - dim * Math.sin(Math.PI * c01((x.T - mvAt) / 1.0))
                about(c, w / 2, y + RH * U / 2, 1 + 0.03 * lift)
                rr(c, 14 * U, y + 5 * U, w - 28 * U, RH * U - 10 * U, 12 * U)
                c.fillStyle = solid(x, '#26252D', '#FFFFFF')
                c.shadowColor = `rgba(0,0,0,${(pal.dark ? 0.2 : 0.1) + 0.3 * lift})`
                c.shadowBlur = (6 + 20 * lift) * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                if (p === 1 && mk > 0) {
                    c.strokeStyle = al(pal.accent, 0.4 + 0.5 * lift)
                    c.lineWidth = 2 * U
                    c.stroke()
                }
                const cy = y + RH * U / 2
                const num = mk >= 0.5 ? rank[i] + 1 : i + 1
                if (p === 1 && mk >= 0.5) circ(c, 38 * U, cy, 12 * U, pal.accent)
                text(c, String(num), 38 * U, cy, { size: 14 * U, weight: 900, kind: 'num', color: p === 1 && mk >= 0.5 ? '#FFFFFF' : al(pal.ink, 0.5), align: 'center' })
                c.beginPath()
                c.arc(68 * U, cy, 9 * U, 0, Math.PI * 2)
                c.strokeStyle = faint(x, 0.3)
                c.lineWidth = 1.6 * U
                c.stroke()
                text(c, tasks[i], 88 * U, cy, { size: 19 * U, weight: 800, color: pal.ink, maxW: w - 220 * U })
                chip(x, lv[p - 1] ?? '', w - 30 * U, cy, { size: 13 * U, align: 'right', icon: 'flag', bg: colOf(p), fg: '#FFFFFF' })
                c.restore()
            })
            if (x.T < clickAt + 0.3) {
                const cur = cursorPath([[0.4, w * 0.6, H0 * U * 0.7], [clickAt - 0.1, w - 70 * U, 44 * U, true], [2.0, w * 0.8, 120 * U]], x.T)
                cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.4, 0.3) * (1 - x.k(clickAt + 0.1, 0.2)) })
            }
        }
        c.restore()
    }
}

// ── 搜索框联想补全 ───────────────────────────────────────────────────

/** 白色圆角搜索框（放大镜 + 文字 + 右侧主色圆钮），返回文字末尾 x */
function searchBar(x: Mx, bx: number, by: number, w: number, h: number, s: string, hint: string, o: { caret?: boolean; dark?: boolean } = {}): number {
    const { c, U, pal } = x
    const dark = o.dark ?? false
    rr(c, bx, by, w, h, h / 2)
    c.fillStyle = dark ? '#1F1E25' : '#FFFFFF'
    c.shadowColor = 'rgba(0,0,0,0.3)'
    c.shadowBlur = 20 * U
    c.fill()
    c.shadowColor = 'rgba(0,0,0,0)'
    const ink = dark ? pal.ink : '#17161C'
    glyph(c, 'search', bx + h * 0.55, by + h / 2, h * 0.36, dark ? al(pal.ink, 0.6) : 'rgba(23,22,28,0.5)')
    let tw = 0
    if (s) tw = text(c, s, bx + h, by + h / 2, { size: h * 0.36, weight: 800, color: ink, maxW: w - h * 2 })
    else text(c, hint, bx + h, by + h / 2, { size: h * 0.34, weight: 600, color: dark ? al(pal.ink, 0.4) : 'rgba(23,22,28,0.4)' })
    if (o.caret) caret(x, bx + h + tw + 3 * U, by + h / 2, h * 0.46)
    if (!dark) {
        circ(c, bx + w - h / 2, by + h / 2, h * 0.32, pal.accent)
        glyph(c, 'arrow-right', bx + w - h / 2, by + h / 2, h * 0.32, '#FFFFFF', { lw: 2.6 })
    }
    return bx + h + tw
}
const searchAuto: MvArt = {
    id: 'search-autocomplete',
    uses: ['accent', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.8,
    sounds: [
        { at: 0.15, sfx: 'keyboard', gain: -16 },
        { at: 1.1, sfx: 'popup', gain: -18 },
        { at: 2.3, sfx: 'mouse-click', gain: -12 },
        { at: 2.4, sfx: 'swipe-text', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const q = x.s('query')
        const sug = x.list('suggestions').slice(0, 5)
        const early = x.list('early').slice(0, 4)
        const pick = Math.min(sug.length - 1, Math.max(0, Math.round(x.n('pick', 3)) - 1))
        const typeK = x.k(0.15, 0.9, E.lin)
        const listAt = 1.1
        const clickAt = 2.3
        const W0 = 560
        const BH = 64
        const RH = 50
        const H0 = BH + 16 + Math.max(sug.length, early.length) * RH + 20
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0 }) > 0) {
            const w = W0 * U
            const chosen = x.T >= clickAt + 0.35
            const qs = chosen ? sug[pick] ?? q : typed(q, typeK)
            // 下拉列表：先是热门搜索，打完字换成补全项；点下去后收起
            const close = x.k(clickAt + 0.1, 0.35, E.p2io)
            const showEarly = typeK > 0.15 && typeK < 1
            const items = x.T >= listAt ? sug : showEarly ? early : []
            const open = (x.T >= listAt ? x.k(listAt, 0.35, E.p2io) : showEarly ? 1 : 0) * (1 - close)
            if (items.length && open > 0.003) {
                const lh = (items.length * RH + 24) * U * open
                c.save()
                rr(c, 0, BH * U / 2, w, BH * U / 2 + lh, 20 * U)
                c.fillStyle = '#F4F3F1'
                c.shadowColor = 'rgba(0,0,0,0.25)'
                c.shadowBlur = 24 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.clip()
                const hov = x.T >= 1.5 ? lerp(0, pick, x.k(1.5, 0.6, E.p2io)) : -1
                items.forEach((s, i) => {
                    const y = (BH + 12 + i * RH + RH / 2) * U
                    if (x.T >= listAt && Math.abs(hov - i) < 0.5) {
                        rr(c, 10 * U, y - RH * U / 2 + 4 * U, w - 20 * U, RH * U - 8 * U, 10 * U)
                        c.fillStyle = al(pal.accent, i === pick && x.T >= clickAt ? 0.3 : 0.14)
                        c.fill()
                    }
                    glyph(c, x.T >= listAt ? 'search' : 'trending-up', 32 * U, y, 15 * U, 'rgba(23,22,28,0.4)')
                    // 已输入的部分细、补出来的部分粗
                    const head = x.T >= listAt && s.startsWith(q) ? q : ''
                    const hw = head ? text(c, head, 54 * U, y, { size: 17 * U, weight: 600, color: 'rgba(23,22,28,0.6)' }) : 0
                    text(c, s.slice(head.length), 54 * U + hw, y, { size: 17 * U, weight: 900, color: '#17161C', maxW: w - 110 * U - hw })
                    glyph(c, 'arrow-up-right', w - 34 * U, y, 13 * U, 'rgba(23,22,28,0.3)')
                })
                c.restore()
            }
            const bump = chosen ? 1 + 0.04 * Math.sin(Math.PI * x.k(clickAt + 0.35, 0.3)) : 1
            c.save()
            about(c, w / 2, BH * U / 2, bump)
            searchBar(x, 0, 0, w, BH * U, qs, x.s('hint'), { caret: !chosen })
            c.restore()
            if (x.T >= listAt && x.T < clickAt + 0.3) {
                const py = (BH + 12 + pick * RH + RH / 2) * U
                const cur = cursorPath([[listAt, w * 0.8, H0 * U - 76 * U], [clickAt - 0.1, w * 0.5, py + 6 * U, true]], x.T)
                cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(listAt, 0.3) * (1 - x.k(clickAt + 0.1, 0.2)) })
            }
        }
        c.restore()
    }
}

// ── 搜索结果品牌置顶 ─────────────────────────────────────────────────

const searchResults: MvArt = {
    id: 'search-results',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 4.4,
    sounds: [
        { at: 0.3, sfx: 'keyboard', gain: -16 },
        { at: 1.55, sfx: 'click', gain: -14 },
        { at: 1.7, sfx: 'whoosh-up', gain: -16 },
        { at: 2.7, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const q = x.s('query')
        const title = x.s('title') || `${x.brand}：一句话说清你的产品`
        const snip = x.s('snippet') || '打开就能用，几分钟上手，省下每天的重复工作。'
        const goAt = 1.6
        const hiAt = 2.7
        const W0 = 680
        const H0 = 620
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            const up = x.k(goAt, 0.5, E.p3io)
            const bh = 64 * U
            const by = lerp(h / 2 - bh / 2, 0, up)
            const bw = lerp(w * 0.8, w, up)
            const bx = (w - bw) / 2
            // 结果页
            const rk = x.k(goAt + 0.2, 0.5, E.p2io)
            if (rk > 0) {
                const py = bh + 18 * U
                c.save()
                c.globalAlpha *= rk
                c.translate(0, (1 - rk) * 40 * U)
                rr(c, 0, py, w, h - py, 20 * U)
                c.fillStyle = '#F6F5F3'
                c.shadowColor = 'rgba(0,0,0,0.25)'
                c.shadowBlur = 24 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                text(c, x.s('count'), 26 * U, py + 28 * U, { size: 13 * U, weight: 600, color: 'rgba(23,22,28,0.45)' })
                // 品牌结果：亮边 + 浮起
                const hk = x.k(hiAt, 0.45, backOut(1.8))
                const ry = py + 50 * U
                const rh = 140 * U
                c.save()
                about(c, w / 2, ry + rh / 2, 1 + 0.03 * hk)
                c.translate(0, -6 * U * hk)
                rr(c, 14 * U, ry, w - 28 * U, rh, 14 * U)
                c.fillStyle = '#FFFFFF'
                c.shadowColor = `rgba(0,0,0,${0.08 + 0.2 * hk})`
                c.shadowBlur = (6 + 20 * hk) * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                if (hk > 0) {
                    c.strokeStyle = al(pal.accent, 0.9 * c01(hk))
                    c.lineWidth = 3 * U
                    c.stroke()
                }
                markTile(x, 32 * U, ry + 18 * U, 34 * U, { r: 9 * U })
                text(c, x.brand, 78 * U, ry + 28 * U, { size: 15 * U, weight: 900, color: '#17161C' })
                text(c, `https://${/^[\x00-\x7f]+$/.test(x.brand) ? x.brand.toLowerCase().replace(/\s+/g, '') : 'example'}.com`, 78 * U, ry + 46 * U, { size: 12 * U, weight: 600, color: 'rgba(23,22,28,0.5)' })
                text(c, title, 32 * U, ry + 84 * U, { size: 22 * U, weight: 900, color: '#3B4FD8', maxW: w - 70 * U })
                text(c, snip, 32 * U, ry + 116 * U, { size: 15 * U, weight: 600, color: 'rgba(23,22,28,0.65)', maxW: w - 70 * U })
                c.restore()
                // 其余结果：灰色骨架
                for (let i = 0; i < 2; i++) {
                    const y = ry + rh + 30 * U + i * 120 * U
                    circ(c, 44 * U, y + 14 * U, 14 * U, 'rgba(23,22,28,0.08)')
                    rr(c, 70 * U, y + 6 * U, 160 * U, 12 * U, 6 * U)
                    c.fillStyle = 'rgba(23,22,28,0.08)'
                    c.fill()
                    rr(c, 32 * U, y + 44 * U, w * 0.6, 16 * U, 8 * U)
                    c.fillStyle = 'rgba(80,100,220,0.2)'
                    c.fill()
                    rr(c, 32 * U, y + 72 * U, w - 70 * U, 10 * U, 5 * U)
                    c.fillStyle = 'rgba(23,22,28,0.07)'
                    c.fill()
                }
                c.restore()
            }
            searchBar(x, bx, by, bw, bh, typed(q, x.k(0.3, 1.1, E.lin)), x.s('hint', '搜索'), { caret: x.T < goAt })
        }
        c.restore()
    }
}

// ── 启动器搜索打开应用 ───────────────────────────────────────────────

const spotlight: MvArt = {
    id: 'spotlight-search',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.15, sfx: 'keyboard', gain: -16 },
        { at: 0.75, sfx: 'popup', gain: -16 },
        { at: 2.6, sfx: 'click', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const q = x.s('query') || x.brand
        const name = x.s('name') || x.brand
        const openAt = 0.75
        const W0 = 560
        const H0 = 64 + 10 + 30 + 76 + 30 + 3 * 56 + 16
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0.3 }) > 0) {
            const w = W0 * U
            const ok = x.k(openAt, 0.4, E.p3io)
            const h = lerp(64 * U, H0 * U, ok)
            pane(x, 0, 0, w, h, 20 * U, { tone: winTone(x) })
            glyph(c, 'search', 32 * U, 32 * U, 20 * U, al(pal.ink, 0.6))
            const qs = typed(q, x.k(0.15, 0.55, E.lin))
            const tw = qs ? text(c, qs, 58 * U, 32 * U, { size: 24 * U, weight: 900, color: pal.ink }) : text(c, x.s('hint'), 58 * U, 32 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.4) })
            if (qs) caret(x, 62 * U + tw, 32 * U, 26 * U)
            if (ok > 0.01) {
                c.save()
                c.beginPath()
                c.rect(0, 64 * U, w, h - 64 * U)
                c.clip()
                c.globalAlpha *= ok
                line(c, 0, 64 * U, w, 64 * U, faint(x, 0.08), 1 * U)
                text(c, x.s('top', '最佳匹配'), 22 * U, 90 * U, { size: 12 * U, weight: 800, color: al(pal.ink, 0.5), maxW: w - 44 * U })
                const ty = 104 * U
                const pr = pressAt(x, 2.5)
                c.save()
                about(c, w / 2, ty + 38 * U, 1 - 0.03 * pr)
                rr(c, 12 * U, ty, w - 24 * U, 76 * U, 14 * U)
                c.fillStyle = pal.accent
                c.fill()
                markTile(x, 26 * U, ty + 14 * U, 48 * U, { r: 12 * U })
                text(c, name, 88 * U, ty + 30 * U, { size: 21 * U, weight: 900, color: '#FFFFFF', maxW: w - 170 * U })
                text(c, x.s('kind'), 88 * U, ty + 54 * U, { size: 13 * U, weight: 700, color: 'rgba(255,255,255,0.75)' })
                rr(c, w - 62 * U, ty + 26 * U, 34 * U, 24 * U, 6 * U)
                c.fillStyle = 'rgba(255,255,255,0.25)'
                c.fill()
                glyph(c, 'arrow-left', w - 45 * U, ty + 38 * U, 13 * U, '#FFFFFF')
                c.restore()
                text(c, x.s('moreLabel', '更多'), 22 * U, ty + 104 * U, { size: 12 * U, weight: 800, color: al(pal.ink, 0.5), maxW: w - 44 * U })
                // 下面三条：「标题|类型」，{name} 换成首个结果的名字；少给的用默认补
                const MORE_DEF = ['{name}|网页搜索', '{name} 笔记|文稿', '{name}|文件夹']
                const given = x.s('more', MORE_DEF.join(',')).split(/\s*[,，]\s*/).filter(Boolean)
                const more: Array<[string, string, string, string]> = MORE_DEF.map((d, i) => {
                    const [t, sub] = (given[i] ?? d).split(/\s*[|｜]\s*/)
                    return [['world', 'file-text', 'folder'][i], ['#3B82F6', '#7C5CFF', '#6B7280'][i], (t ?? '').split('{name}').join(name), sub ?? '']
                })
                more.forEach(([ic, col, t, sub], i) => {
                    const y = ty + 130 * U + i * 56 * U + 20 * U
                    const mk = x.k(openAt + 0.2 + i * 0.08, 0.3)
                    c.save()
                    c.globalAlpha *= mk
                    rr(c, 24 * U, y - 16 * U, 32 * U, 32 * U, 8 * U)
                    c.fillStyle = col
                    c.fill()
                    glyph(c, ic, 40 * U, y, 16 * U, '#FFFFFF')
                    text(c, t, 70 * U, y - 8 * U, { size: 17 * U, weight: 800, color: pal.ink, maxW: w - 100 * U })
                    text(c, sub, 70 * U, y + 12 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5) })
                    c.restore()
                })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 表格填数自动求和 ─────────────────────────────────────────────────

const spreadsheetFill: MvArt = {
    id: 'spreadsheet-fill',
    uses: ['accent', 'accent2', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'keyboard', gain: -18 },
        { at: 2.4, sfx: 'keyboard', gain: -18 },
        { at: 3.0, sfx: 'number-roll', gain: -16 },
        { at: 3.5, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const rowsD = x.list('rows').slice(0, 5).map((r) => {
            const i = r.indexOf(':')
            return [i < 0 ? r : r.slice(0, i), Number(i < 0 ? 0 : r.slice(i + 1)) || 0] as [string, number]
        })
        const cur = x.s('currency')
        const n = rowsD.length
        const fmt = (v: number): string => `${cur}${Math.round(v).toLocaleString('en-US')}`
        const fillAt = (i: number): number => 0.5 + i * 0.45
        const fAt = fillAt(n) + 0.2
        const rangeAt = fAt + 0.55
        const sumAt = rangeAt + 0.15
        const doneAt = sumAt + 0.55
        const total = rowsD.reduce((s, r) => s + r[1], 0)
        const RH = 40
        const W0 = 520
        const H0 = 52 + 44 + 30 + (n + 2) * RH + 16
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 18 * U, { tone: winTone(x) })
            rr(c, 18 * U, 16 * U, 20 * U, 20 * U, 5 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'layout-grid', 28 * U, 26 * U, 12 * U, '#FFFFFF')
            text(c, x.s('title'), 48 * U, 26 * U, { size: 16 * U, weight: 900, color: pal.ink })
            // 当前选中的格子
            let sel = 0
            for (let i = 0; i < n; i++) if (x.T >= fillAt(i) - 0.1) sel = i
            const inSum = x.T >= fAt - 0.1
            const selRow = inSum ? n : sel
            const formula = `=${x.s('fn')}(B2:B${n + 1})`
            const fbar = inSum ? typed(formula, x.k(fAt, 0.5, E.lin)) : typed(String(rowsD[sel]?.[1] ? fmt(rowsD[sel][1]) : ''), x.k(fillAt(sel), 0.35, E.lin))
            // 公式栏
            const fy = 62 * U
            rr(c, 14 * U, fy - 16 * U, w - 28 * U, 32 * U, 8 * U)
            c.fillStyle = faint(x, 0.05)
            c.fill()
            text(c, `B${selRow + 2}`, 28 * U, fy, { size: 13 * U, weight: 800, kind: 'mono', color: al(pal.ink, 0.7) })
            text(c, 'fx', 78 * U, fy, { size: 13 * U, weight: 700, color: al(pal.ink, 0.4), italic: true })
            const fw = text(c, fbar, 104 * U, fy, { size: 14 * U, weight: 700, kind: 'mono', color: inSum ? byLook(x, '#B69CFF', pal.accent2) : pal.ink })
            if (x.T < doneAt) caret(x, 106 * U + fw, fy, 16 * U, pal.ink)
            const gx = 14 * U
            const c0 = 40 * U
            const cA = (w - 28 * U - c0) * 0.5
            const gy = 92 * U
            text(c, 'A', gx + c0 + cA / 2, gy + 12 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.4), align: 'center' })
            text(c, 'B', gx + c0 + cA * 1.5, gy + 12 * U, { size: 12 * U, weight: 700, color: al(pal.ink, 0.4), align: 'center' })
            const ry = (r: number): number => gy + 30 * U + r * RH * U
            for (let r = 0; r < n + 2; r++) {
                const y = ry(r)
                line(c, gx, y, w - 14 * U, y, faint(x, 0.06), 1 * U)
                text(c, String(r + 1), gx + c0 / 2, y + RH * U / 2, { size: 12 * U, weight: 600, kind: 'num', color: al(pal.ink, 0.35), align: 'center' })
            }
            line(c, gx + c0 + cA, gy + 24 * U, gx + c0 + cA, ry(n + 2), faint(x, 0.06), 1 * U)
            text(c, x.s('colA'), gx + c0 + 12 * U, ry(0) + RH * U / 2, { size: 15 * U, weight: 800, color: al(pal.ink, 0.7) })
            text(c, x.s('colB'), w - 26 * U, ry(0) + RH * U / 2, { size: 15 * U, weight: 800, color: al(pal.ink, 0.7), align: 'right' })
            // 合计行底色
            const dk = x.k(doneAt, 0.4)
            if (dk > 0) {
                rr(c, gx, ry(n + 1), w - 28 * U, RH * U, 6 * U)
                c.fillStyle = al(pal.accent, 0.22 * dk)
                c.fill()
            }
            rowsD.forEach(([l, v], i) => {
                const y = ry(i + 1) + RH * U / 2
                text(c, l, gx + c0 + 12 * U, y, { size: 16 * U, weight: 800, color: pal.ink })
                if (x.T >= fillAt(i)) text(c, typed(fmt(v), x.k(fillAt(i), 0.35, E.lin)), w - 26 * U, y, { size: 16 * U, weight: 800, kind: 'num', color: pal.ink, align: 'right' })
            })
            text(c, x.s('total'), gx + c0 + 12 * U, ry(n + 1) + RH * U / 2, { size: 16 * U, weight: 900, color: pal.ink })
            const sk = x.k(sumAt, 0.6, E.p2)
            if (x.T >= sumAt) text(c, fmt(total * sk), w - 26 * U, ry(n + 1) + RH * U / 2, { size: 18 * U, weight: 900, kind: 'num', color: dk > 0 ? byLook(x, '#FFB49A', tint(pal.accent, -0.2)) : pal.ink, align: 'right' })
            // 求和范围：紫色虚线框
            const rk = x.k(rangeAt, 0.3) * (1 - x.k(doneAt, 0.3))
            if (rk > 0) {
                rr(c, gx + c0 + cA + 2 * U, ry(1) + 2 * U, cA - 4 * U, n * RH * U - 4 * U, 4 * U)
                c.fillStyle = al(pal.accent2, 0.15 * rk)
                c.fill()
                c.setLineDash([5 * U, 4 * U])
                c.lineDashOffset = -x.t * 20 * U
                c.strokeStyle = al(pal.accent2, rk)
                c.lineWidth = 1.5 * U
                c.stroke()
                c.setLineDash([])
            }
            // 选中格子的橙框
            const sy = ry(selRow + 1)
            rr(c, gx + c0 + cA + 1 * U, sy + 1 * U, cA - 2 * U, RH * U - 2 * U, 4 * U)
            c.strokeStyle = pal.accent
            c.lineWidth = 2.5 * U
            c.stroke()
            rr(c, gx + c0 + cA * 2 - 5 * U, sy + RH * U - 5 * U, 6 * U, 6 * U, 1 * U)
            c.fillStyle = pal.accent
            c.fill()
        }
        c.restore()
    }
}

// ── 流程步骤进度条 ───────────────────────────────────────────────────

const stepTracker: MvArt = {
    id: 'step-tracker',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'tick', gain: -14 },
        { at: 1.25, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const steps = x.list('steps').slice(0, 6)
        const n = Math.max(1, steps.length)
        const cur = Math.min(n, Math.max(1, Math.round(x.n('current', 2)))) - 1
        const doneAt = (i: number): number => 0.6 + i * 0.3
        const curAt = doneAt(cur) + 0.05
        const SW = 92
        const W0 = n * SW + 30
        const big = !x.alpha && x.b('title', true)
        const H0 = 150 + (big ? 120 : 0)
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const by = 40 * U
            const counter = x.s('counter')
            // 计数胶囊两种卡面都是深底，字固定白色
            if (counter) chip(x, counter.split('{n}').join(String(cur + 1)).split('{total}').join(String(n)), 8 * U, 16 * U, { size: 15 * U, dot: pal.accent, bg: '#1B1A21', fg: '#FFFFFF', maxW: w - 16 * U })
            pane(x, 0, by, w, 104 * U, 52 * U)
            const cx = (i: number): number => 15 * U + (i + 0.5) * SW * U
            const cy = by + 42 * U
            for (let i = 0; i < n - 1; i++) {
                line(c, cx(i) + 24 * U, cy, cx(i + 1) - 24 * U, cy, faint(x, 0.12), 3 * U)
                const fk = i < cur ? x.k(doneAt(i), 0.3) : 0
                if (fk > 0) line(c, cx(i) + 24 * U, cy, lerp(cx(i) + 24 * U, cx(i + 1) - 24 * U, fk), cy, pal.ok, 3 * U)
            }
            steps.forEach((s, i) => {
                const x0 = cx(i)
                const done = i < cur && x.T >= doneAt(i)
                const isCur = i === cur && x.T >= curAt
                if (done) okDot(x, x0, cy, 20 * U, x.k(doneAt(i), 0.35))
                else if (isCur) {
                    const pk = x.k(curAt, 0.4, backOut(2.4))
                    const ring = (x.t * 0.8) % 1
                    c.beginPath()
                    c.arc(x0, cy, lerp(20, 34, ring) * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.accent, 0.6 * (1 - ring))
                    c.lineWidth = 2 * U
                    c.stroke()
                    c.save()
                    about(c, x0, cy, lerp(0.6, 1.08, pk))
                    glowAt(c, x0, cy, 44 * U, pal.accent, 0.6)
                    circ(c, x0, cy, 20 * U, pal.accent)
                    text(c, String(i + 1), x0, cy, { size: 18 * U, weight: 900, kind: 'num', color: '#FFFFFF', align: 'center' })
                    c.restore()
                } else {
                    circ(c, x0, cy, 20 * U, faint(x, 0.08))
                    text(c, String(i + 1), x0, cy, { size: 17 * U, weight: 800, kind: 'num', color: al(pal.ink, 0.55), align: 'center' })
                }
                text(c, s, x0, cy + 40 * U, { size: 16 * U, weight: isCur ? 900 : 700, color: isCur ? pal.ink : al(pal.ink, done ? 0.75 : 0.5), align: 'center', maxW: SW * U - 8 * U })
            })
            if (big) {
                const tk = x.k(curAt + 0.2, 0.5)
                text(c, steps[cur] ?? '', w / 2, by + 180 * U + (1 - tk) * 20 * U, { size: 64 * U, weight: 900, kind: 'disp', color: pal.ink, align: 'center', a: tk })
            }
        }
        c.restore()
    }
}

// ── 表格筛选出重点 ───────────────────────────────────────────────────

const tableFilter: MvArt = {
    id: 'table-filter',
    uses: ['accent', 'accent2', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'mouse-click', gain: -12 },
        { at: 1.5, sfx: 'pop', gain: -16 },
        { at: 2.0, sfx: 'swipe', gain: -16 },
        { at: 3.0, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const cols = x.list('cols').slice(0, 3)
        const rowsD = x.s('rows').split(/\s*;\s*/).filter(Boolean).slice(0, 7).map((r) => r.split(/\s*\|\s*/))
        const match = x.s('match')
        const keep = rowsD.map((r) => (r[1] ?? '') === match)
        const nk = keep.filter(Boolean).length
        const clickAt = 1.3
        const chipAt = 1.5
        const goAt = 2.0
        const hiAt = 2.9
        const RH = 40
        const W0 = 540
        const H0 = 110 + rowsD.length * RH + 50
        const tag = (v: string): string => (v === match ? pal.accent : /低/.test(v) ? pal.accent2 : byLook(x, 'rgba(255,255,255,0.16)', '#9A98A3'))
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0 }) > 0) {
            const w = W0 * U
            const ck = x.k(goAt, 0.8, E.p3io)
            const curRows = lerp(rowsD.length, nk, ck)
            const h = (110 + curRows * RH + 50) * U
            pane(x, 0, 0, w, h, 20 * U)
            rr(c, 20 * U, 18 * U, 22 * U, 22 * U, 6 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'layout-grid', 31 * U, 29 * U, 13 * U, '#FFFFFF')
            text(c, x.s('title'), 52 * U, 29 * U, { size: 18 * U, weight: 900, color: pal.ink })
            const press = pressAt(x, clickAt - 0.1)
            const on = x.T >= clickAt
            c.save()
            about(c, 50 * U, 64 * U, 1 - 0.1 * press)
            const bw = chip(x, x.s('button'), 20 * U, 64 * U, { size: 13 * U, icon: 'search', bg: faint(x, on ? 0.16 : 0.08), fg: pal.dark ? '#FFFFFF' : pal.ink })
            c.restore()
            const fk = x.k(chipAt, 0.35, backOut(2.2))
            if (fk > 0) {
                c.save()
                about(c, 30 * U + bw + 50 * U, 64 * U, fk)
                chip(x, `${cols[1] ?? ''} ${x.s('op')} ${match}  ×`, 30 * U + bw, 64 * U, { size: 13 * U, bg: al(pal.accent, 0.85), fg: '#FFFFFF' })
                c.restore()
            }
            const hy = 96 * U
            text(c, cols[0] ?? '', 44 * U, hy, { size: 12 * U, weight: 700, color: al(pal.ink, 0.45) })
            text(c, cols[1] ?? '', w * 0.62, hy, { size: 12 * U, weight: 700, color: al(pal.ink, 0.45), align: 'center' })
            text(c, cols[2] ?? '', w - 24 * U, hy, { size: 12 * U, weight: 700, color: al(pal.ink, 0.45), align: 'right' })
            let y = 110 * U
            rowsD.forEach((r, i) => {
                const k = keep[i]
                const rh = k ? RH * U : RH * U * (1 - ck)
                if (rh < 0.5) return
                c.save()
                c.beginPath()
                c.rect(0, y, w, rh)
                c.clip()
                c.globalAlpha *= k ? 1 : 1 - c01(ck * 1.5)
                const cy = y + RH * U / 2
                const hk = k ? x.k(hiAt + i * 0.05, 0.35) : 0
                if (hk > 0) {
                    rr(c, 10 * U, y + 3 * U, w - 20 * U, RH * U - 6 * U, 8 * U)
                    c.fillStyle = al(pal.accent, 0.2 * hk)
                    c.fill()
                }
                rr(c, 22 * U, cy - 7 * U, 14 * U, 14 * U, 3 * U)
                c.strokeStyle = faint(x, 0.25)
                c.lineWidth = 1.5 * U
                c.stroke()
                text(c, r[0] ?? '', 46 * U, cy, { size: 16 * U, weight: 800, color: pal.ink })
                chip(x, r[1] ?? '', w * 0.62, cy, { size: 12 * U, align: 'center', bg: tag(r[1] ?? ''), fg: '#FFFFFF' })
                text(c, r[2] ?? '', w - 24 * U, cy, { size: 16 * U, weight: 800, kind: 'num', color: pal.ink, align: 'right' })
                c.restore()
                y += rh
            })
            const cnt = Math.round(lerp(rowsD.length, nk, ck))
            const cw = text(c, String(cnt), 24 * U, y + 26 * U, { size: 22 * U, weight: 900, kind: 'num', color: ck >= 1 ? pal.accent : pal.ink })
            text(c, x.s('unit'), 30 * U + cw, y + 28 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.55) })
            if (x.T < clickAt + 0.3) {
                const cur = cursorPath([[0.4, w * 0.6, h - 80 * U], [clickAt - 0.1, 44 * U, 70 * U, true], [2.2, w * 0.5, h - 80 * U]], x.T)
                cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.4, 0.3) * (1 - x.k(clickAt + 0.1, 0.2)) })
            }
        }
        c.restore()
    }
}

// ── 秒表分段计时 ─────────────────────────────────────────────────────

/** 「04:52.36」/「1:02:03」→ 秒 */
function parseClock(s: string): number {
    const p = numsIn(s)
    if (!p.length) return 292.36
    return p.reduce((a, v) => a * 60 + v, 0)
}
function fmtClock(v: number, withH: boolean): string {
    const h = Math.floor(v / 3600)
    const m = Math.floor((v % 3600) / 60)
    const s = v % 60
    if (withH) return `${h}:${String(m).padStart(2, '0')}:${String(Math.floor(s)).padStart(2, '0')}`
    return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`
}
const timerStopwatch: MvArt = {
    id: 'timer-stopwatch',
    uses: ['accent', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.1, sfx: 'click', gain: -14 },
        { at: 0.3, sfx: 'tick', gain: -20 },
        { at: 1.44, sfx: 'pop', gain: -16 },
        { at: 1.97, sfx: 'pop', gain: -16 },
        { at: 3.2, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const raw = x.s('total')
        const total = parseClock(raw)
        const withH = numsIn(raw).length > 2
        const laps = x.list('laps').slice(0, 3)
        const splits = x.list('splits').map(Number)
        const runA = 0.3
        const runD = 2.9
        const tk = x.k(runA, runD, E.p1io)
        const v = total * tk
        // 分段在表盘走到它那一刻弹出：表盘读数走 p1io，弹出时刻取它的反函数
        const lapAt = (i: number): number => {
            const s = c01(splits[i] ?? (i + 1) / laps.length)
            return runA + (s < 0.5 ? Math.sqrt(s / 2) : 1 - Math.sqrt((1 - s) / 2)) * runD
        }
        const W0 = 640
        const H0 = 300
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const cx = 150 * U
            const cy = 150 * U
            const R = 128 * U
            const end = x.T >= runA + runD
            const ek = x.k(runA + runD, 0.4)
            // 表盘
            glowAt(c, cx, cy, R * 1.4, pal.accent, 0.25 + 0.4 * ek)
            circ(c, cx, cy, R, byLook(x, '#1B1A21', '#FFFFFF'))
            c.beginPath()
            c.arc(cx, cy, R - 3 * U, 0, Math.PI * 2)
            c.strokeStyle = al(pal.accent, 0.3 + 0.5 * ek)
            c.lineWidth = 3 * U
            c.stroke()
            rr(c, cx - 12 * U, cy - R - 22 * U, 24 * U, 18 * U, 4 * U)
            c.fillStyle = byLook(x, '#3A3942', '#C9C7CF')
            c.fill()
            for (let i = 0; i < 60; i++) {
                const a = (i / 60) * Math.PI * 2 - Math.PI / 2
                const l = i % 5 === 0 ? 14 : 7
                line(c, cx + Math.cos(a) * (R - 12 * U), cy + Math.sin(a) * (R - 12 * U), cx + Math.cos(a) * (R - 12 * U - l * U), cy + Math.sin(a) * (R - 12 * U - l * U), i % 5 === 0 ? al(pal.ink, 0.7) : al(pal.ink, 0.3), (i % 5 === 0 ? 2.5 : 1.5) * U)
            }
            // 已走过的扇形（每分钟一圈）
            const turn = (v % 60) / 60
            c.beginPath()
            c.moveTo(cx, cy)
            c.arc(cx, cy, R - 30 * U, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * turn)
            c.closePath()
            c.fillStyle = al(pal.accent, 0.25)
            c.fill()
            const ha = -Math.PI / 2 + Math.PI * 2 * turn
            line(c, cx, cy, cx + Math.cos(ha) * (R - 26 * U), cy + Math.sin(ha) * (R - 26 * U), pal.accent, 4 * U)
            circ(c, cx, cy, 7 * U, pal.accent)
            rr(c, cx - 78 * U, cy + 30 * U, 156 * U, 42 * U, 10 * U)
            c.fillStyle = byLook(x, 'rgba(0,0,0,0.5)', 'rgba(20,18,28,0.07)')
            c.fill()
            text(c, fmtClock(end ? total : v, withH), cx, cy + 51 * U, { size: 26 * U, weight: 900, kind: 'num', color: end ? byLook(x, '#FFFFFF', pal.ink) : pal.ink, align: 'center', maxW: 148 * U })
            // 分段：新的一条从上面插进来
            const shown = laps.map((_, i) => i).filter((i) => x.T >= lapAt(i))
            shown.forEach((i) => {
                const k = x.k(lapAt(i), 0.35, backOut(1.8))
                const slot = shown.length - 1 - shown.indexOf(i)
                const y = 70 * U + slot * 58 * U
                const last = i === laps.length - 1
                c.save()
                c.globalAlpha *= c01(k * 2)
                about(c, 330 * U, y, lerp(0.7, 1, k))
                c.translate((1 - k) * -30 * U, 0)
                pane(x, 310 * U, y - 24 * U, 300 * U, 48 * U, 12 * U, { tone: winTone(x), rim: last ? 1 : 0 })
                if (last) {
                    rr(c, 310 * U, y - 24 * U, 300 * U, 48 * U, 12 * U)
                    c.strokeStyle = pal.accent
                    c.lineWidth = 2 * U
                    c.stroke()
                }
                circ(c, 330 * U, y, 4 * U, last ? pal.accent : al(pal.ink, 0.4))
                text(c, laps[i], 344 * U, y, { size: 16 * U, weight: 800, color: last ? byLook(x, '#FFB49A', tint(pal.accent, -0.2)) : al(pal.ink, 0.75), maxW: 130 * U })
                const sv = total * (splits[i] ?? (i + 1) / laps.length) - (i > 0 ? total * (splits[i - 1] ?? i / laps.length) : 0)
                text(c, fmtClock(sv, withH), 594 * U, y, { size: 18 * U, weight: 900, kind: 'num', color: pal.ink, align: 'right' })
                c.restore()
            })
        }
        c.restore()
    }
}

// ── 删除后一键撤销 ───────────────────────────────────────────────────

const toastUndo: MvArt = {
    id: 'toast-undo',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'swipe', gain: -14 },
        { at: 1.4, sfx: 'notify-soft', gain: -16 },
        { at: 2.6, sfx: 'mouse-click', gain: -12 },
        { at: 2.75, sfx: 'whoosh-down', gain: -16 },
        { at: 3.0, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = x.list('items').slice(0, 5)
        const metas = x.list('metas')
        const n = items.length
        const pick = Math.min(n - 1, Math.max(0, Math.round(x.n('pick', 2)) - 1))
        const delAt = 0.9
        const toastAt = 1.4
        const undoAt = 2.6
        const backAt = 2.75
        const okAt = 3.0
        const RH = 64
        const W0 = 520
        const H0 = 66 + n * RH + 14 + 80
        const IC = ['#3B82F6', '#F59E0B', '#14B8A6', '#22A06B', '#8B5CF6']
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const ph = (66 + n * RH + 14) * U
            pane(x, 0, 0, w, ph, 20 * U)
            markTile(x, 20 * U, 18 * U, 28 * U, { r: 8 * U })
            text(c, x.s('title') || x.brand, 58 * U, 32 * U, { size: 20 * U, weight: 900, color: pal.ink })
            const gone = x.k(delAt + 0.25, 0.35, E.p2io) * (1 - x.k(backAt, 0.4, E.p2io))
            const cnt = n - (gone > 0.5 ? 1 : 0)
            text(c, String(cnt), w - 24 * U, 32 * U, { size: 14 * U, weight: 800, color: al(pal.ink, 0.5), align: 'right' })
            let y = 60 * U
            items.forEach((s, i) => {
                const isP = i === pick
                const rh = isP ? RH * U * (1 - gone) : RH * U
                if (rh < 0.5) return
                const cy = y + RH * U / 2
                c.save()
                c.beginPath()
                c.rect(0, y, w, rh)
                c.clip()
                let dx = 0
                if (isP) {
                    const sw = x.k(delAt, 0.3, E.p2i) * (1 - x.k(backAt, 0.35, E.p2))
                    dx = -sw * w
                    if (sw > 0) {
                        rr(c, 14 * U, y + 5 * U, w - 28 * U, RH * U - 10 * U, 12 * U)
                        c.fillStyle = pal.bad
                        c.fill()
                        glyph(c, 'x', w - 46 * U, cy, 18 * U, '#FFFFFF')
                    }
                }
                c.translate(dx, 0)
                rr(c, 14 * U, y + 5 * U, w - 28 * U, RH * U - 10 * U, 12 * U)
                c.fillStyle = solid(x, '#26252D', '#F1F0ED')
                c.fill()
                if (isP && x.T >= okAt) {
                    c.strokeStyle = al(pal.ok, x.k(okAt, 0.3))
                    c.lineWidth = 2 * U
                    c.stroke()
                }
                rr(c, 28 * U, cy - 16 * U, 32 * U, 32 * U, 8 * U)
                c.fillStyle = IC[i % IC.length]
                c.fill()
                glyph(c, 'file-text', 44 * U, cy, 16 * U, '#FFFFFF')
                text(c, s, 74 * U, cy - 9 * U, { size: 17 * U, weight: 900, color: pal.ink })
                text(c, metas[i] ?? '', 74 * U, cy + 12 * U, { size: 12 * U, weight: 600, color: al(pal.ink, 0.5) })
                c.restore()
                y += rh
            })
            // 提示条：倒计时圈 + 撤销 → 已恢复
            const tk = x.k(toastAt, 0.4, backOut(1.8))
            if (tk > 0) {
                const ty = ph + 40 * U
                const ok = x.T >= okAt
                c.save()
                about(c, w / 2, ty, lerp(0.7, 1, tk))
                c.globalAlpha *= c01(tk * 2)
                rr(c, 20 * U, ty - 26 * U, w - 40 * U, 52 * U, 14 * U)
                c.fillStyle = '#1B1A21'
                c.fill()
                if (ok) {
                    const mw = measure(c, x.s('done'), { size: 17 * U, weight: 900 })
                    okDot(x, w / 2 - mw / 2 - 16 * U, ty, 12 * U, x.k(okAt, 0.35))
                    text(c, x.s('done'), w / 2 - mw / 2 + 4 * U, ty, { size: 17 * U, weight: 900, color: '#FFFFFF' })
                } else {
                    const left = 1 - x.k(toastAt, 3.0, E.lin)
                    c.beginPath()
                    c.arc(46 * U, ty, 9 * U, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left)
                    c.strokeStyle = 'rgba(255,255,255,0.8)'
                    c.lineWidth = 2.5 * U
                    c.stroke()
                    text(c, x.s('msg'), 66 * U, ty, { size: 16 * U, weight: 800, color: '#FFFFFF' })
                    const pr = pressAt(x, undoAt - 0.1)
                    c.save()
                    about(c, w - 70 * U, ty, 1 - 0.12 * pr)
                    chip(x, x.s('undo'), w - 32 * U, ty, { size: 14 * U, align: 'right', bg: pal.accent, fg: '#FFFFFF' })
                    c.restore()
                }
                c.restore()
                if (x.T < undoAt + 0.3) {
                    // 光标从列表里移到「撤销」上（身子不出提示条下沿太多）
                    const cur = cursorPath([[1.8, w * 0.5, ph - 70 * U], [undoAt - 0.1, w - 66 * U, ty - 6 * U, true]], x.T)
                    cursor(x, cur.x, cur.y, { size: 46, press: cur.press, a: x.k(1.8, 0.3) * (1 - x.k(undoAt + 0.1, 0.2)) })
                }
            }
        }
        c.restore()
    }
}

// ── 历史版本一键恢复 ─────────────────────────────────────────────────

const versionHistory: MvArt = {
    id: 'version-history',
    uses: ['accent', 'accent2', 'look'],
    still: 4.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'tick', gain: -20 },
        { at: 2.7, sfx: 'mouse-click', gain: -12 },
        { at: 2.8, sfx: 'whoosh-soft', gain: -16 },
        { at: 3.1, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const vers = x.list('versions').slice(0, 5)
        const titles = x.list('titles')
        const n = vers.length
        const pick = Math.min(n - 1, Math.max(0, Math.round(x.n('pick', 3)) - 1))
        const shot = Math.round(x.n('screen', 3))
        const hovAt = 1.0
        const restAt = 2.8
        const okAt = 3.1
        const RH = 64
        const W0 = 660
        const H0 = 70 + n * RH + 20
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            const hov = x.T >= hovAt ? lerp(0, pick, x.k(hovAt, 1.0, E.p2io)) : 0
            const shownI = x.T >= restAt ? pick : Math.round(hov)
            // 左：文档预览（跟着悬停的版本变）
            const dw = 330 * U
            pane(x, 0, 30 * U, dw, h - 50 * U, 14 * U, { tone: 'paper' })
            markTile(x, 18 * U, 46 * U, 22 * U, { r: 6 * U })
            text(c, vers[shownI] ?? '', 50 * U, 57 * U, { size: 13 * U, weight: 700, color: 'rgba(36,34,43,0.55)' })
            const ok = x.T >= okAt
            if (ok) {
                c.save()
                about(c, dw - 60 * U, 57 * U, x.k(okAt, 0.35, backOut(2.4)))
                chip(x, x.s('done'), dw - 18 * U, 57 * U, { size: 12 * U, align: 'right', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                c.restore()
            }
            text(c, titles[shownI] ?? '', 24 * U, 100 * U, { size: 30 * U, weight: 900, color: '#24222B', maxW: dw - 48 * U })
            // 最新一版贴截图 1，更早的贴截图 2（没给截图 2 用截图 1；都没给画占位界面，seed 固定 1）
            if (shot > 0 && shownI < shot) screen(x, 24 * U, 130 * U, dw - 48 * U, 120 * U, 1, { r: 8 * U, pic: screenPic(x, shownI + 1) })
            const ly = shot > 0 && shownI < shot ? 270 * U : 136 * U
            for (let i = 0; i < 6; i++) {
                if (ly + i * 22 * U > h - 40 * U) break
                rr(c, 24 * U, ly + i * 22 * U, (dw - 48 * U) * (i % 3 === 2 ? 0.6 : 1), 9 * U, 5 * U)
                c.fillStyle = 'rgba(36,34,43,0.1)'
                c.fill()
            }
            // 右：版本列表
            const px = dw + 20 * U
            const pw = w - px
            pane(x, px, 0, pw, h, 18 * U, { tone: winTone(x) })
            glyph(c, 'clock', px + 28 * U, 32 * U, 15 * U, al(pal.ink, 0.7))
            text(c, x.s('heading'), px + 44 * U, 32 * U, { size: 17 * U, weight: 900, color: pal.ink, maxW: pw - 60 * U })
            line(c, px + 30 * U, 70 * U, px + 30 * U, 70 * U + (n - 1) * RH * U + 20 * U, faint(x, 0.12), 2 * U)
            const hy = 64 * U + hov * RH * U
            if (x.T >= hovAt - 0.2) {
                rr(c, px + 10 * U, hy, pw - 20 * U, RH * U - 6 * U, 10 * U)
                c.fillStyle = faint(x, 0.08)
                c.fill()
            }
            vers.forEach((v, i) => {
                const y = 64 * U + i * RH * U + RH * U / 2 - 3 * U
                const restored = ok && i === 0
                circ(c, px + 30 * U, y - 6 * U, 6 * U, restored ? pal.ok : i === Math.round(hov) && x.T >= hovAt ? pal.accent : byLook(x, '#4A4952', '#C3C1C8'))
                text(c, v, px + 48 * U, y - 8 * U, { size: 16 * U, weight: 900, color: pal.ink })
                text(c, restored ? titles[pick] ?? '' : titles[i] ?? '', px + 48 * U, y + 12 * U, { size: 12 * U, weight: 600, color: restored ? pal.ok : al(pal.ink, 0.5) })
            })
            // 恢复按钮：停在选中的那行
            const bk = x.k(pick ? hovAt + 1.0 : hovAt, 0.3, backOut(2.2)) * (1 - x.k(okAt, 0.2))
            if (bk > 0) {
                const by = 64 * U + pick * RH * U + RH * U / 2 - 3 * U
                const pr = pressAt(x, restAt - 0.12)
                c.save()
                about(c, w - 50 * U, by, bk * (1 - 0.1 * pr))
                chip(x, x.s('restore'), w - 20 * U, by, { size: 13 * U, align: 'right', bg: pal.accent, fg: '#FFFFFF' })
                c.restore()
            }
            const cur = cursorPath([[0.6, w * 0.8, h - 70 * U], [hovAt + 1.0, w - 70 * U, 64 * U + pick * RH * U + RH * U / 2 + 10 * U], [restAt - 0.12, w - 46 * U, 64 * U + pick * RH * U + RH * U / 2 + 2 * U, true], [4.4, w - 50 * U, h - 70 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.6, 0.3) * (1 - x.k(4.1, 0.3)) })
        }
        c.restore()
    }
}

// ── 视频会议宫格 ─────────────────────────────────────────────────────

const videoCall: MvArt = {
    id: 'video-call-grid',
    uses: ['brand', 'accent2', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'pop', gain: -20 },
        { at: 0.9, sfx: 'pop', gain: -20 },
        { at: 1.3, sfx: 'pop', gain: -20 },
        { at: 2.3, sfx: 'notify-soft', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const you = x.s('you') || x.brand
        const others = x.list('names').slice(0, 3)
        const names = [you, ...others]
        const sp = Math.min(3, Math.max(0, Math.round(Number(x.s('speaker'))) - 1))
        // 计时起点「分:秒」（只写一个数 = 整分钟）
        const cl = numsIn(x.s('clock'))
        const base = cl.length ? Math.floor(cl[0]) * 60 + Math.floor(cl[1] ?? 0) : 12 * 60 + 4
        const joinAt = (i: number): number => 0.15 + i * 0.4
        const spAt = 2.3
        const W0 = 640
        const H0 = 560
        const TC = ['#2B2440', '#1E2B3F', '#1E3A33', '#3A2A1E']
        const AC = ['#7C5CFF', '#14B8A6', '#F59E0B', '#EC4899']
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 20 * U, { tone: winTone(x) })
            dots(x, 22, 24)
            text(c, x.s('title'), 90 * U, 24 * U, { size: 15 * U, weight: 900, color: pal.ink, maxW: w - 270 * U })
            const sec = Math.floor(base + x.t)
            circ(c, w - 150 * U, 24 * U, 5 * U, pal.bad)
            text(c, `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`, w - 138 * U, 24 * U, { size: 14 * U, weight: 800, kind: 'num', color: al(pal.ink, 0.85) })
            const joined = names.filter((_, i) => x.T >= joinAt(i)).length
            chip(x, String(Math.max(1, joined)), w - 20 * U, 24 * U, { size: 13 * U, align: 'right', icon: 'users', bg: faint(x, 0.1) })
            const gx = 14 * U
            const gy = 48 * U
            const gw = (w - 28 * U - 10 * U) / 2
            const gh = (h - 48 * U - 70 * U - 10 * U) / 2
            names.forEach((nm, i) => {
                const tx = gx + (i % 2) * (gw + 10 * U)
                const ty = gy + Math.floor(i / 2) * (gh + 10 * U)
                rr(c, tx, ty, gw, gh, 14 * U)
                c.fillStyle = faint(x, 0.05)
                c.fill()
                const k = x.k(joinAt(i), 0.45, backOut(1.5))
                if (k <= 0) return
                c.save()
                about(c, tx + gw / 2, ty + gh / 2, lerp(0.85, 1, k))
                c.globalAlpha *= c01(k * 2)
                // 第 2 格给了人物照片 2 就铺照片（不回退到照片 1，免得两格同一张脸），没给画首字圆
                const pic2 = i === 1 ? x.pic('person2') : null
                if (i === 0) person(x, tx, ty, gw, gh, 1, { r: 14 * U })
                else if (pic2) person(x, tx, ty, gw, gh, 2, { r: 14 * U, pic: pic2 })
                else {
                    const g = c.createLinearGradient(tx, ty, tx, ty + gh)
                    g.addColorStop(0, TC[i % 4])
                    g.addColorStop(1, '#141318')
                    rr(c, tx, ty, gw, gh, 14 * U)
                    c.fillStyle = g
                    c.fill()
                    circ(c, tx + gw / 2, ty + gh / 2 - 6 * U, 40 * U, AC[i % 4])
                    text(c, Array.from(nm)[0] ?? '', tx + gw / 2, ty + gh / 2 - 6 * U, { size: 34 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                }
                const talking = i === sp && x.T >= spAt
                const nw = measure(c, nm, { size: 13 * U, weight: 800 }) + 44 * U
                rr(c, tx + 10 * U, ty + gh - 36 * U, nw, 26 * U, 8 * U)
                c.fillStyle = 'rgba(0,0,0,0.55)'
                c.fill()
                if (talking) for (let b = 0; b < 3; b++) {
                    const bh = (4 + 6 * Math.abs(Math.sin(x.t * 9 + b * 1.7))) * U
                    rr(c, tx + 20 * U + b * 5 * U, ty + gh - 23 * U - bh / 2, 3 * U, bh, 1.5 * U)
                    c.fillStyle = pal.ok
                    c.fill()
                }
                else glyph(c, 'microphone', tx + 24 * U, ty + gh - 23 * U, 12 * U, 'rgba(255,255,255,0.7)')
                text(c, nm, tx + 40 * U, ty + gh - 23 * U, { size: 13 * U, weight: 800, color: '#FFFFFF' })
                if (talking) {
                    const rk = x.k(spAt, 0.3)
                    rr(c, tx, ty, gw, gh, 14 * U)
                    c.strokeStyle = al(pal.ok, rk)
                    c.lineWidth = 3 * U
                    c.stroke()
                }
                c.restore()
            })
            // 底部控制条
            const cy = h - 36 * U
                ;['microphone', 'video', 'device-desktop', 'grid-dots'].forEach((ic, i) => {
                    const bx = w / 2 - 110 * U + i * 46 * U
                    circ(c, bx, cy, 17 * U, faint(x, 0.1))
                    glyph(c, ic, bx, cy, 15 * U, al(pal.ink, 0.85))
                })
            rr(c, w / 2 + 76 * U, cy - 17 * U, 56 * U, 34 * U, 17 * U)
            c.fillStyle = pal.bad
            c.fill()
            glyph(c, 'phone', w / 2 + 104 * U, cy, 16 * U, '#FFFFFF')
        }
        c.restore()
    }
}

// @@NEXT
export const PRODUCTIVITY_ART: MvArt[] = [calendarEvent, calendarReschedule, calendarWeek, checklist, cloudSync, cursorClick, docComments, docPage, emailOpen, emailSend, fileUpload, finderWindow, focusMode, inboxZero, kanbanMove, meetingNotes, prioritySort, searchAuto, searchResults, spotlight, spreadsheetFill, stepTracker, tableFilter, timerStopwatch, toastUndo, versionHistory, videoCall]
