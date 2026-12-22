/** 三维动效 风格9「动效卡片」· AI 智能体类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, avatar, backOut, button, c01, check, chip, circ, cursor, cursorPath, glowAt, glyph, glyphTile, initial, lerp, line, markTile, measure, mix, pane, para, personPic, pickGlyph, rr, screen, screenPic, stage, text, tint, type MvArt, type Mx } from './fxEb7MvKit'
import { motionPicture, type MotionPicture } from './motionImages'

/** 卡里的浅底 / 轨道：深色卡面用白、浅色卡面用黑（透明度 a） */
const faint = (x: Mx, a: number): string => (x.pal.dark ? `rgba(255,255,255,${a})` : `rgba(20,18,28,${a})`)
/** 没有卡底、直接叠在画面上的标签：垫一个半透明小胶囊，亮画面、暗画面上都看得清 */
function tag(x: Mx, s: string, cx: number, cy: number, size: number, o: { a?: number; dim?: boolean } = {}): void {
    const { pal } = x
    chip(x, s, cx, cy, { size, align: 'center', bg: pal.dark ? 'rgba(14,13,18,0.62)' : 'rgba(255,255,255,0.84)', fg: o.dim ? al(pal.ink, 0.55) : pal.ink, a: o.a })
}
/**
 * 挑图标：给的是图标名（mail、code……）就用它；给的不是图标名（例如「邮件」），按这个词去猜；没给按标签猜。
 * 图标名的判断：同一个名字在第 0 / 1 个位置挑出来一样 = 认得这个名字（认不得时 pickGlyph 按位置轮换）。
 */
function gpick(label: string, explicit: string | undefined, i: number, used?: Set<string>): string {
    const e = String(explicit ?? '').trim()
    if (!e) return pickGlyph(label, '', i, used)
    if (pickGlyph('', e, 0) === pickGlyph('', e, 1)) return pickGlyph(label, e, i, used)
    // 不是图标名：按这个词猜（猜中时第 0 / 1 个位置结果一样）；猜不中画问号，提示这个图标名认不出来
    const g = pickGlyph(e, '', 0)
    const hit = g === pickGlyph(e, '', 1) ? g : 'question-mark'
    used?.add(hit)
    return hit
}
/** 英文逗号分隔的图片路径 → 读得到的图片（读不到的跳过） */
const picsOf = (raw: string): MotionPicture[] =>
    String(raw ?? '')
        .split(/\s*,\s*/)
        .filter(Boolean)
        .map((p) => motionPicture(p))
        .filter((p): p is MotionPicture => !!p)

/** 卡片顶栏：主色小图标 + 标题，右边一个状态胶囊 */
function head(x: Mx, W0: number, title: string, status = '', statusCol?: string, icon = 'sparkles'): void {
    const { c, U, pal } = x
    rr(c, 24 * U, 24 * U, 36 * U, 36 * U, 10 * U)
    c.fillStyle = pal.accent
    c.fill()
    glyph(c, icon, 42 * U, 42 * U, 20 * U, '#FFFFFF', { lw: 2.4 })
    text(c, title, 72 * U, 42 * U, { size: 24 * U, weight: 900, color: pal.ink, maxW: W0 * 0.55 })
    if (status) chip(x, status, W0 - 24 * U, 42 * U, { size: 17 * U, align: 'right', dot: statusCol ?? pal.ok, bg: faint(x, 0.07), fg: statusCol ?? al(pal.ink, 0.8) })
}
/** 一个状态点：0 等待（空圈）· 1 进行中（转圈）· 2 完成（绿勾）· 3 失败（红叉）· 4 暂停（黄点） */
function stateDot(x: Mx, cx: number, cy: number, r: number, s: number, k = 1): void {
    const { c, U, pal } = x
    if (s === 2) {
        c.save()
        about(c, cx, cy, backOut(2.4)(c01(k)))
        circ(c, cx, cy, r, pal.ok)
        check(c, cx, cy + r * 0.05, r, c01(k * 1.5), '#FFFFFF', r * 0.24)
        c.restore()
    } else if (s === 3) {
        circ(c, cx, cy, r, pal.bad)
        const d = r * 0.4
        line(c, cx - d, cy - d, cx + d, cy + d, '#fff', r * 0.22)
        line(c, cx + d, cy - d, cx - d, cy + d, '#fff', r * 0.22)
    } else if (s === 1) {
        c.beginPath()
        c.arc(cx, cy, r * 0.85, x.t * 7, x.t * 7 + 4.4)
        c.strokeStyle = pal.accent
        c.lineWidth = 3 * U
        c.lineCap = 'round'
        c.stroke()
    } else if (s === 4) circ(c, cx, cy, r * 0.6, pal.warn)
    else {
        c.beginPath()
        c.arc(cx, cy, r * 0.85, 0, Math.PI * 2)
        c.strokeStyle = al(pal.ink, 0.3)
        c.lineWidth = 2 * U
        c.stroke()
    }
}
/** 输入框：占位字 / 打出的字 + 右边的发送圆钮 */
function inputBar(x: Mx, bx: number, by: number, w: number, h: number, s: string, typed: number, placeholder = '', light = false, send = true): void {
    const { c, U, pal } = x
    pane(x, bx, by, w, h, h / 2, { tone: light ? 'light' : 'flat', shadow: 0.4 })
    const ink = light ? '#17161C' : pal.ink
    const arr = Array.from(s)
    const n = Math.round(arr.length * c01(typed))
    const maxW = w - h * (send ? 1.6 : 0.9)
    if (n > 0) {
        const tw = text(c, arr.slice(0, n).join(''), bx + h * 0.5, by + h / 2, { size: h * 0.36, weight: 700, color: ink, maxW })
        if (typed < 1 && Math.floor(x.t * 3) % 2 === 0) line(c, bx + h * 0.5 + tw + 4 * U, by + h * 0.28, bx + h * 0.5 + tw + 4 * U, by + h * 0.72, pal.accent, 3 * U)
    } else text(c, placeholder, bx + h * 0.5, by + h / 2, { size: h * 0.34, weight: 600, color: light ? 'rgba(23,22,28,0.4)' : al(pal.ink, 0.4), maxW })
    if (!send) return
    circ(c, bx + w - h / 2, by + h / 2, h * 0.36, pal.accent)
    glyph(c, 'arrow-up', bx + w - h / 2, by + h / 2, h * 0.36, '#FFFFFF', { lw: 2.6 })
}
const plist = (x: Mx, key: string): string[] => x.s(key).split(/\s*\|\s*/).filter(Boolean)

// ── 智能体审批确认 ───────────────────────────────────────────────────

const agentApproval: MvArt = {
    id: 'agent-approval',
    uses: ['accent', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'notify', gain: -14 },
        { at: 2.3, sfx: 'mouse-click', gain: -12 },
        { at: 2.4, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const steps = [...plist(x, 'steps'), x.s('action'), x.s('after')]
        const ai = steps.length - 2
        c.save()
        if (stage(x, 720, 640, 0.02) > 0) {
            const W0 = 720 * U
            const ask = x.k(1.0, 0.5, backOut(1.4)) * (1 - x.k(2.95, 0.4, E.p2i))
            const ok = x.T > 2.4
            const fin = x.T > 3.2
            pane(x, 0, 0, W0, 100 + steps.length * 64 > 0 ? (110 + steps.length * 64) * U : 0, 26 * U, { rim: fin ? 0.4 : 0 })
            head(x, W0, x.s('name'), fin ? x.s('finished') : ok ? x.s('running') : x.T > 1.0 ? x.s('paused') : x.s('running'), fin ? pal.ok : ok ? pal.accent : x.T > 1.0 ? pal.warn : pal.accent, 'robot')
            steps.forEach((s, i) => {
                const y = 100 * U + i * 64 * U
                const doneAt = i < ai ? 0.3 + i * 0.35 : i === ai ? 2.5 : 3.1
                const st = x.T >= doneAt ? 2 : i === ai && x.T > 1.0 ? 4 : (i === 0 || x.T >= (i <= ai ? 0.3 + (i - 1) * 0.35 : 2.5)) ? 1 : 0
                stateDot(x, 48 * U, y, 15 * U, st, c01((x.T - doneAt) / 0.35))
                text(c, s, 80 * U, y, { size: 26 * U, weight: 800, color: st === 0 ? al(pal.ink, 0.45) : pal.ink, maxW: W0 - 120 * U })
            })
            // 审批卡：从下面弹出来，按下「批准」
            if (ask > 0) {
                c.save()
                c.translate(0, (1 - ask) * 80 * U)
                c.globalAlpha *= c01(ask * 2)
                const by = 260 * U
                pane(x, 30 * U, by, W0 - 60 * U, 300 * U, 22 * U, { rim: ok ? 0 : 1, fill: pal.dark ? mix(pal.surface, '#000000', 0.15) : '#FFFFFF' })
                rr(c, 30 * U, by, W0 - 60 * U, 300 * U, 22 * U)
                c.strokeStyle = ok ? pal.ok : pal.warn
                c.lineWidth = 3 * U
                c.stroke()
                chip(x, x.s('ask'), 56 * U, by + 44 * U, { size: 20 * U, icon: 'alert-triangle', bg: 'rgba(0,0,0,0)', fg: pal.warn, padX: 0 })
                text(c, x.s('action'), 56 * U, by + 104 * U, { size: 40 * U, weight: 900, color: pal.ink })
                text(c, x.s('target'), 56 * U, by + 152 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.6) })
                const bw = (W0 - 140 * U) / 2
                button(x, x.s('deny'), 56 * U, by + 196 * U, bw, 76 * U, { size: 26 * U, ghost: true, fg: pal.ink })
                const press = Math.max(0, Math.sin(c01((x.T - 2.2) / 0.22) * Math.PI))
                button(x, x.s('approve'), 84 * U + bw, by + 196 * U, bw, 76 * U, { size: 26 * U, press, done: x.k(2.4, 0.3), doneText: x.s('approved') })
                // 光标从审批卡右边进来、按完退回原处（尖端 + 54U 高、37U 宽的光标身子都在审批卡里）
                const cur = cursorPath([[1.4, W0 * 0.92, by + 150 * U], [2.2, 84 * U + bw * 1.5, by + 240 * U, true], [3.0, W0 * 0.9, by + 150 * U]], x.T)
                cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(1.4, 0.3) })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 智能体工具中枢 ───────────────────────────────────────────────────

const agentHub: MvArt = {
    id: 'agent-hub',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.4, sfx: 'pop', gain: -20 },
        { at: 1.4, sfx: 'electric-charge', gain: -16 },
        { at: 2.3, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const labels = x.list('labels').slice(0, 6)
        const gls = x.list('glyphs')
        const fan = x.s('mode', 'in').startsWith('fan')
        const n = labels.length
        c.save()
        if (stage(x, 900, 680, 0.02, { dy: 20, from: 0.9 }) > 0) {
            const cx = 450 * U
            const cy = 400 * U
            const used = new Set<string>()
            const pos = labels.map((_, i) => {
                const a = Math.PI + (i / Math.max(1, n - 1)) * Math.PI
                return [cx + Math.cos(a) * 350 * U, cy + Math.sin(a) * 270 * U] as [number, number]
            })
            // 连线 + 沿线流动的光点
            pos.forEach(([px, py], i) => {
                const k = x.k(0.4 + i * 0.1, 0.5)
                if (k <= 0) return
                line(c, px, py, lerp(px, cx, k), lerp(py, cy, k), al(pal.accent, 0.5), 3 * U)
                if (x.T > 1.2) {
                    const f = ((x.t * 0.9 + i * 0.17) % 1)
                    const t = fan ? f : 1 - f
                    glowAt(c, lerp(cx, px, t), lerp(cy, py, t), 16 * U, pal.accent, 1)
                    circ(c, lerp(cx, px, t), lerp(cy, py, t), 4 * U, '#FFFFFF')
                }
            })
            pos.forEach(([px, py], i) => {
                const k = x.k(0.2 + i * 0.1, 0.5, backOut(2))
                if (k <= 0) return
                c.save()
                about(c, px, py, lerp(0.3, 1, k))
                glyphTile(x, gpick(labels[i], gls[i], i, used), px - 62 * U, py - 62 * U, 124 * U)
                c.restore()
                tag(x, labels[i], px, py + 92 * U, 23 * U, { a: k })
            })
            const hk = x.k(0.05, 0.6, backOut(2))
            c.save()
            about(c, cx, cy, lerp(0.3, 1, hk) * (1 + 0.05 * Math.sin(x.t * 4) * c01(x.T - 1.2)))
            glowAt(c, cx, cy, 130 * U, pal.accent, 0.6)
            markTile(x, cx - 90 * U, cy - 90 * U, 180 * U, { r: 44 * U })
            c.restore()
            const ok = x.k(2.3, 0.5, backOut(1.8))
            if (ok > 0) {
                const out = x.s('output') || (fan ? '一句指令' : '每日简报')
                c.save()
                about(c, cx, cy + 180 * U, lerp(0.4, 1, ok))
                chip(x, out, cx, cy + 180 * U, { size: 34 * U, align: 'center', icon: gpick(out, x.s('outputGlyph'), 0), bg: mix(pal.surface, '#ffffff', 0.12), fg: pal.ink, border: al(pal.accent, 0.6), a: c01(ok * 2) })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 智能体身份名牌 ───────────────────────────────────────────────────

const agentId: MvArt = {
    id: 'agent-id',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 1.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -14 },
        { at: 0.5, sfx: 'swipe-text', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const roster = x.s('mode', 'badge') === 'roster'
        c.save()
        if (!roster) {
            if (stage(x, 640, 300, 0.0, { dur: 0.01, blur: 0, dy: 0, from: 1 }) > 0) {
                const pic = x.pic('image') ?? personPic(x)
                const pk = x.k(0.0, 0.5, backOut(2))
                // 头像先弹出，再缩到左边，名字和角色从右边展开
                const slide = x.k(0.45, 0.5, E.p3io)
                const ax = lerp(320 * U, 90 * U, slide)
                c.save()
                about(c, ax, 150 * U, lerp(0.3, 1, pk) * lerp(1.3, 1, slide))
                if (pic) avatar(x, ax, 150 * U, 70 * U, 1, '', { pic, ring: pal.accent, ringW: 5 * U })
                else markTile(x, ax - 70 * U, 80 * U, 140 * U, { r: 70 * U })
                c.restore()
                const tk = x.k(0.55, 0.5)
                c.save()
                c.beginPath()
                c.rect(180 * U, 0, 460 * U * tk, 300 * U)
                c.clip()
                // 名牌没有卡底，直接压在画面上：深色卡面 = 白字 + 黑色软投影（暗画面）；浅色卡面 = 黑字 + 白色软光（亮画面）
                const ink = pal.dark ? '#FFFFFF' : '#17161C'
                if (!pal.dark) {
                    // 浅色卡面：名字和那一行底下先垫一块磨砂白底，黑字压在深色头发上也看得清
                    const nameW = Math.min(measure(c, x.s('name'), { size: 80 * U, weight: 900 }), 440 * U)
                    const leadW = measure(c, x.s('lead'), { size: 24 * U, weight: 700, italic: true })
                    const rowW = leadW + 26 * U + 24 * U * 2.55 + measure(c, x.s('role'), { size: 24 * U, weight: 800 })
                    c.save()
                    rr(c, 176 * U, 52 * U, Math.min(Math.max(nameW, rowW), 450 * U) + 28 * U, 150 * U, 18 * U)
                    c.fillStyle = 'rgba(255,255,255,0.78)'
                    c.shadowColor = '#FFFFFF'
                    c.shadowBlur = 24 * U
                    c.fill()
                    c.restore()
                }
                c.shadowColor = pal.dark ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.9)'
                c.shadowBlur = 16 * U
                c.shadowOffsetY = pal.dark ? 2 * U : 0
                text(c, x.s('name'), 190 * U, 112 * U, { size: 80 * U, weight: 900, color: ink, maxW: 440 * U })
                text(c, x.s('lead'), 196 * U, 172 * U, { size: 24 * U, weight: 700, color: al(ink, 0.9), italic: true })
                chip(x, x.s('role'), 190 * U + measure(c, x.s('lead'), { size: 24 * U, weight: 700, italic: true }) + 20 * U, 172 * U, { size: 24 * U, icon: 'robot', bg: pal.accent, fg: '#FFFFFF' })
                c.restore()
            }
        } else if (stage(x, 760, 420, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 420 * U, 26 * U)
                ;[1, 2, 3].forEach((n, i) => {
                    const k = x.k(0.2 + i * 0.25, 0.5, backOut(1.5))
                    if (k <= 0) return
                    const y = 30 * U + i * 128 * U
                    const sfx = n === 1 ? '' : String(n)
                    c.save()
                    c.translate((1 - k) * 60 * U, 0)
                    c.globalAlpha *= c01(k * 2)
                    if (n === 1) markTile(x, 30 * U, y + 14 * U, 80 * U, { r: 40 * U })
                    else avatar(x, 70 * U, y + 54 * U, 40 * U, n + 1, x.s(`name${sfx}`))
                    const nw = text(c, x.s(`name${sfx}`), 132 * U, y + 38 * U, { size: 28 * U, weight: 900, color: pal.ink })
                    chip(x, x.s(`role${sfx}`), 146 * U + nw, y + 38 * U, { size: 16 * U, bg: al(pal.accent, 0.2), fg: pal.accent })
                    text(c, x.s(`line${sfx}`), 132 * U, y + 76 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.65), maxW: W0 - 260 * U })
                    text(c, x.s('time'), W0 - 30 * U, y + 38 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.45), align: 'right' })
                    c.restore()
                })
        }
        c.restore()
    }
}

// ── 智能体流水线 ─────────────────────────────────────────────────────

const agentPipeline: MvArt = {
    id: 'agent-pipeline',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -18 },
        { at: 0.6, sfx: 'whoosh-soft', gain: -18 },
        { at: 2.4, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const nodes = x.list('nodes').slice(0, 6)
        const gls = x.list('glyphs')
        const n = nodes.length
        if (n < 2) return
        const tree = x.s('shape', 'chain') === 'tree'
        c.save()
        if (stage(x, 640, 624, 0.02, { from: 0.9 }) > 0) {
            const used = new Set<string>()
            // 蛇形排布：左右交替往下走；tree：中间一排并列
            const pos: Array<[number, number]> = nodes.map((_, i) => {
                if (tree) {
                    if (i === 0) return [320 * U, 70 * U]
                    if (i === n - 1) return [320 * U, 510 * U]
                    const m = n - 2
                    return [320 * U + (i - 1 - (m - 1) / 2) * 170 * U, 290 * U]
                }
                return [i % 2 ? 540 * U : 100 * U, 64 * U + (i * 440 * U) / (n - 1)]
            })
            const edges: Array<[number, number]> = tree ? [...Array(n - 2).keys()].flatMap((j) => [[0, j + 1], [j + 1, n - 1]] as Array<[number, number]>) : nodes.slice(1).map((_, i) => [i, i + 1])
            edges.forEach(([a, b], j) => {
                const at = 0.5 + (tree ? (a === 0 ? 0 : 0.8) : j * 0.4)
                const k = x.k(at, 0.45, E.p2io)
                if (k <= 0) return
                const [x0, y0] = pos[a]
                const [x1, y1] = pos[b]
                c.beginPath()
                c.moveTo(x0, y0)
                const mx = (x0 + x1) / 2
                const pts: Array<[number, number]> = []
                for (let s = 0; s <= 20; s++) {
                    const t = (s / 20) * k
                    const u = 1 - t
                    pts.push([u * u * u * x0 + 3 * u * u * t * x0 + 3 * u * t * t * x1 + t * t * t * x1, u * u * u * y0 + 3 * u * u * t * ((y0 + y1) / 2) + 3 * u * t * t * ((y0 + y1) / 2) + t * t * t * y1])
                }
                void mx
                c.beginPath()
                pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
                c.strokeStyle = al(pal.accent, 0.75)
                c.lineWidth = 4 * U
                c.shadowColor = al(pal.accent, 0.7)
                c.shadowBlur = 14 * U
                c.stroke()
                c.shadowColor = 'rgba(0,0,0,0)'
                const tip = pts[pts.length - 1]
                if (k < 1) glowAt(c, tip[0], tip[1], 20 * U, pal.accent, 1)
            })
            nodes.forEach((nm, i) => {
                const at = i === 0 ? 0.1 : tree ? (i === n - 1 ? 2.2 : 1.0) : 0.5 + i * 0.4
                const k = x.k(at - 0.1, 0.45, backOut(2))
                const [px, py] = pos[i]
                const last = i === n - 1
                const lit = x.T > at
                c.save()
                about(c, px, py, lerp(0.6, 1, k) * (last && x.T > 2.4 ? 1.15 : 1))
                c.globalAlpha *= 0.4 + 0.6 * c01(k)
                glyphTile(x, gpick(nm, gls[i], i, used), px - 52 * U, py - 52 * U, 104 * U, { accent: last && x.T > 2.4 ? 1 : 0, a: lit ? 1 : 0.5 })
                c.restore()
                tag(x, nm, px, py + 80 * U, 22 * U, { dim: !lit, a: 0.4 + 0.6 * c01(k) })
            })
        }
        c.restore()
    }
}

// ── 多智能体并行开工 ─────────────────────────────────────────────────

const agentsBoard: MvArt = {
    id: 'agents-board',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'data', gain: -20 },
        { at: 2.2, sfx: 'stamp', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const agents = x.list('agents').slice(0, 5)
        const icons = x.list('icons')
        const MAP: Record<string, string> = { pen: 'pencil', layout: 'layout', check: 'check', mail: 'mail', chart: 'chart-bar', image: 'photo', doc: 'file-text', globe: 'world', bolt: 'bolt', clock: 'clock', gear: 'settings', users: 'users', db: 'database', code: 'code', search: 'search' }
        c.save()
        if (stage(x, 720, 200 + agents.length * 96, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 140 * U, 26 * U)
            text(c, x.s('eyebrow'), 30 * U, 40 * U, { size: 18 * U, weight: 800, color: pal.accent })
            text(c, x.s('goal'), 30 * U, 86 * U, { size: 36 * U, weight: 900, color: pal.ink, maxW: W0 - 180 * U })
            const all = x.k(0.5, 1.6, E.lin)
            rr(c, 30 * U, 116 * U, (W0 - 60 * U) * all, 6 * U, 3 * U)
            c.fillStyle = pal.accent
            c.fill()
            const sk = c01((x.T - 2.2) / 0.3)
            if (sk > 0) {
                c.save()
                about(c, W0 - 76 * U, 70 * U, sk < 1 ? lerp(2, 1, E.p4i(sk)) : 1, -0.2)
                chip(x, x.s('stamp'), W0 - 76 * U, 70 * U, { size: 24 * U, align: 'center', icon: 'check', bg: pal.ok, fg: '#FFFFFF', a: c01(sk * 3) })
                c.restore()
            }
            text(c, x.s('section'), 30 * U, 176 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5), a: x.k(0.3, 0.4) })
            agents.forEach((a, i) => {
                const k = x.k(0.3 + i * 0.08, 0.4, backOut(1.6))
                if (k <= 0) return
                const y = 200 * U + i * 96 * U
                c.save()
                c.translate(0, (1 - k) * 30 * U)
                c.globalAlpha *= c01(k * 2)
                pane(x, 0, y, W0, 84 * U, 18 * U, { shadow: 0.5 })
                glyphTile(x, MAP[icons[i] ?? ''] ?? pickGlyph(a, '', i), 18 * U, y + 16 * U, 52 * U)
                text(c, a, 88 * U, y + 32 * U, { size: 24 * U, weight: 900, color: pal.ink })
                text(c, x.s('role'), 88 * U, y + 60 * U, { size: 16 * U, weight: 600, color: al(pal.ink, 0.5) })
                const p = x.k(0.5 + i * 0.06, 1.3 + i * 0.12, E.p2io)
                rr(c, 220 * U, y + 38 * U, W0 - 320 * U, 8 * U, 4 * U)
                c.fillStyle = faint(x, 0.08)
                c.fill()
                rr(c, 220 * U, y + 38 * U, (W0 - 320 * U) * p, 8 * U, 4 * U)
                c.fillStyle = pal.accent
                c.fill()
                stateDot(x, W0 - 44 * U, y + 42 * U, 16 * U, p >= 1 ? 2 : 1, c01((x.T - 0.5 - i * 0.06 - 1.3 - i * 0.12) / 0.3))
                c.restore()
            })
        }
        c.restore()
    }
}

// ── AI 生图四宫格 ────────────────────────────────────────────────────

const aiImageGrid: MvArt = {
    id: 'ai-image-grid',
    uses: ['accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.1, sfx: 'keyboard', gain: -16 },
        { at: 1.0, sfx: 'mouse-click', gain: -12 },
        { at: 1.2, sfx: 'magic-shimmer', gain: -14 },
        { at: 3.0, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const pick = Math.max(0, Math.min(3, Math.round(x.n('pick', 2)) - 1))
        // 四张图：images 里给的路径（不够四张轮着用）→ 品牌截图 / 人物照片 → 画占位
        const pool = picsOf(x.s('images')).slice(0, 4)
        const cellPic = (i: number): MotionPicture | null => (pool.length ? pool[i % pool.length] : i % 2 ? screenPic(x, i > 1 ? 2 : 1) : personPic(x, i > 1 ? 2 : 1))
        c.save()
        if (stage(x, 760, 760, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 760 * U, 28 * U)
            inputBar(x, 20 * U, 20 * U, W0 - 200 * U, 76 * U, x.s('prompt'), x.k(0.1, 0.8, E.lin), '', false, false)
            const press = Math.max(0, Math.sin(c01((x.T - 0.95) / 0.2) * Math.PI))
            button(x, x.s('button'), W0 - 170 * U, 24 * U, 150 * U, 68 * U, { size: 24 * U, press, icon: 'sparkles', r: 16 * U })
            // 网格从 116U 排到 740U（上面输入框，下面留 20U 边），两行
            const gs = (W0 - 60 * U) / 2
            const gh = (760 * U - 116 * U - 20 * U - 20 * U) / 2
            for (let i = 0; i < 4; i++) {
                const gx = 20 * U + (i % 2) * (gs + 20 * U)
                const gy = 116 * U + Math.floor(i / 2) * (gh + 20 * U)
                const at = 1.2 + i * 0.25
                const p = x.k(at, 1.2, E.p2io)
                const sel = i === pick && x.T > 3.0
                const lift = sel ? x.k(3.0, 0.5, backOut(1.6)) : 0
                c.save()
                about(c, gx + gs / 2, gy + gh / 2, 1 + 0.05 * lift)
                if (x.T > 3.0 && !sel) c.globalAlpha *= 0.55
                rr(c, gx, gy, gs, gh, 16 * U)
                c.fillStyle = faint(x, 0.07)
                c.fill()
                if (p > 0) {
                    c.save()
                    rr(c, gx, gy, gs, gh, 16 * U)
                    c.clip()
                    // 由模糊的噪点变清楚
                    c.filter = p < 1 ? `blur(${((1 - p) * 30 * U).toFixed(1)}px) saturate(${p.toFixed(2)})` : 'none'
                    const pic = cellPic(i)
                    if (pic) screen(x, gx, gy, gs, gh, i, { pic })
                    else if (i % 2) screen(x, gx, gy, gs, gh, i, { pic: null })
                    else {
                        screen(x, gx, gy, gs, gh, 2, { pic: null })
                        const g = c.createLinearGradient(0, gy + gh * 0.2, 0, gy + gh)
                        g.addColorStop(0, pal.accent)
                        g.addColorStop(1, pal.accent2)
                        c.fillStyle = g
                        c.beginPath()
                        c.arc(gx + gs * 0.5, gy + gh * 0.4, gh * 0.18, 0, Math.PI * 2)
                        c.fill()
                        c.beginPath()
                        c.ellipse(gx + gs * 0.5, gy + gh * 1.02, gh * 0.36, gh * 0.4, 0, 0, Math.PI * 2)
                        c.fill()
                    }
                    c.filter = 'none'
                    c.restore()
                    if (p < 1) chip(x, `${Math.round(p * 100)}%`, gx + 14 * U, gy + gh - 24 * U, { size: 16 * U, bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF' })
                }
                if (sel) {
                    rr(c, gx, gy, gs, gh, 16 * U)
                    c.strokeStyle = pal.accent
                    c.lineWidth = 5 * U
                    c.stroke()
                    stateDot(x, gx + gs - 30 * U, gy + 30 * U, 18 * U, 2, lift)
                }
                c.restore()
            }
            // 光标在卡里：从下面一排进来，点中选中的那张，再退回下面一排（光标身子不出 760U）
            const cur = cursorPath([[1.6, W0 * 0.62, 690 * U], [2.9, 20 * U + (pick % 2) * (gs + 20 * U) + gs * 0.6, 116 * U + Math.floor(pick / 2) * (gh + 20 * U) + gh * 0.6, true], [4.0, W0 * 0.74, 690 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(1.6, 0.3) * (1 - x.k(3.8, 0.3)) })
        }
        c.restore()
    }
}

// ── AI 记忆更新 ──────────────────────────────────────────────────────

const aiMemory: MvArt = {
    id: 'ai-memory',
    uses: ['accent', 'look'],
    still: 4.0,
    sounds: [
        { at: 0.1, sfx: 'send', gain: -16 },
        { at: 0.8, sfx: 'message-in', gain: -16 },
        { at: 2.0, sfx: 'whoosh-soft', gain: -14 },
        { at: 3.0, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = plist(x, 'items').slice(0, 3)
        // 记忆面板的高度按条数（原有的 + 新落下的一条）
        const memH = 110 + (items.length + 1) * 80 - 20
        c.save()
        if (stage(x, 720, Math.max(300, 160 + memH), 0.02) > 0) {
            const W0 = 720 * U
            const sw = x.k(1.9, 0.6, E.p3io)
            // 对话面板 → 往后退，记忆面板压上来
            c.save()
            about(c, W0 / 2, 160 * U, 1 - 0.08 * sw)
            c.globalAlpha *= 1 - 0.6 * sw
            c.translate(0, -40 * U * sw)
            pane(x, 0, 0, W0, 300 * U, 26 * U)
            head(x, W0, x.s('name'), '', undefined, 'sparkles')
            const said = x.s('said')
            const sk = x.k(0.1, 0.4, backOut(1.6))
            if (sk > 0) chip(x, said, W0 - 24 * U, 112 * U, { size: 24 * U, align: 'right', bg: pal.accent, fg: '#FFFFFF', a: sk, h: 60 * U })
            const r = x.s('reply')
            const n = Math.round(Array.from(r).length * x.k(0.8, 0.5, E.lin))
            text(c, Array.from(r).slice(0, n).join(''), 24 * U, 186 * U, { size: 26 * U, weight: 700, color: pal.ink, maxW: W0 - 48 * U })
            // 回答打完（1.3 秒）提示条就弹出来，记忆面板 1.9 秒压上来之前一直看得到
            const ck = x.k(1.3, 0.35, backOut(2))
            if (ck > 0) chip(x, x.s('chip'), 24 * U, 240 * U, { size: 18 * U, icon: 'brain', bg: al(pal.accent, 0.2), fg: pal.accent, a: ck })
            c.restore()
            if (sw > 0) {
                c.save()
                c.translate(0, (1 - sw) * 200 * U)
                c.globalAlpha *= c01(sw * 2)
                const by = 160 * U
                const nIt = items.length + (x.T > 3.0 ? 1 : 0)
                pane(x, 0, by, W0, memH * U, 26 * U)
                rr(c, 24 * U, by + 24 * U, 36 * U, 36 * U, 10 * U)
                c.fillStyle = pal.accent
                c.fill()
                glyph(c, 'brain', 42 * U, by + 42 * U, 20 * U, '#FFFFFF')
                text(c, x.s('title'), 72 * U, by + 42 * U, { size: 28 * U, weight: 900, color: pal.ink })
                text(c, `${nIt} ${x.s('saved')}`, W0 - 24 * U, by + 42 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5), align: 'right' })
                const drop = x.k(3.0, 0.5, backOut(1.6))
                const list = drop > 0 ? [x.s('memory'), ...items] : items
                list.forEach((it, i) => {
                    const isNew = drop > 0 && i === 0
                    const y = by + 110 * U + (i - (drop > 0 && !isNew ? 1 - drop : 0)) * 80 * U
                    c.save()
                    if (isNew) {
                        c.translate(0, (1 - drop) * -60 * U)
                        c.globalAlpha *= c01(drop * 2)
                        rr(c, 16 * U, y - 30 * U, W0 - 32 * U, 60 * U, 14 * U)
                        c.fillStyle = al(pal.accent, 0.25)
                        c.fill()
                    }
                    circ(c, 36 * U, y, 5 * U, isNew ? pal.accent : al(pal.ink, 0.4))
                    text(c, it, 56 * U, y, { size: 26 * U, weight: isNew ? 900 : 700, color: pal.ink, maxW: W0 - 180 * U })
                    if (isNew) chip(x, x.s('fresh'), W0 - 30 * U, y, { size: 16 * U, align: 'right', bg: pal.accent, fg: '#FFFFFF' })
                    c.restore()
                })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── AI 回复流式输出 ──────────────────────────────────────────────────

const aiStream: MvArt = {
    id: 'ai-stream',
    uses: ['accent', 'accent2', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.1, sfx: 'send', gain: -16 },
        { at: 0.5, sfx: 'type', gain: -18 },
        { at: 3.0, sfx: 'mouse-click', gain: -12 },
        { at: 3.1, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const code = plist(x, 'code')
        c.save()
        if (stage(x, 720, 600, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 600 * U, 26 * U)
            head(x, W0, x.s('name'))
            chip(x, x.s('prompt'), W0 - 24 * U, 110 * U, { size: 24 * U, align: 'right', bg: pal.accent, fg: '#FFFFFF', a: x.k(0.1, 0.4, backOut(1.6)), h: 60 * U })
            const r = Array.from(x.s('reply'))
            // 回答 0.5–1.1 秒打完，代码块紧跟着 1.05 秒弹出（复制按钮从这时起一直在）
            const n = Math.round(r.length * x.k(0.5, 0.6, E.lin))
            const ry = 170 * U
            const h = para(c, r.slice(0, n).join(''), 24 * U, ry, W0 - 48 * U, { size: 26 * U, weight: 700, color: pal.ink, lines: 2 })
            if (n > 0 && n < r.length) circ(c, 30 * U + Math.min(W0 - 60 * U, measure(c, r.slice(0, n).join(''), { size: 26 * U, weight: 700 }) % (W0 - 48 * U)), ry + h - 18 * U, 7 * U, pal.accent)
            const ck = x.k(1.05, 0.3)
            if (ck > 0) {
                const cy = ry + 90 * U
                c.save()
                c.globalAlpha *= ck
                // 代码块两套卡面都是深底，里面的字固定用浅色
                const ink = '#F4F2EE'
                pane(x, 24 * U, cy, W0 - 48 * U, 300 * U, 16 * U, { tone: 'ink', shadow: 0.3 })
                text(c, x.s('lang'), 44 * U, cy + 28 * U, { size: 16 * U, weight: 700, kind: 'mono', color: al(ink, 0.5) })
                const copied = x.T > 3.1
                chip(x, copied ? x.s('copied') : x.s('copy'), W0 - 44 * U, cy + 28 * U, { size: 16 * U, align: 'right', icon: copied ? 'check' : 'copy', bg: copied ? al('#2BD67B', 0.2) : 'rgba(255,255,255,0.1)', fg: copied ? '#2BD67B' : al(ink, 0.75) })
                // 一行一行地打出来
                const total = code.join('\n').length
                let left = Math.round(total * x.k(1.2, 1.5, E.lin))
                code.forEach((ln, i) => {
                    const s = ln.slice(0, Math.max(0, left))
                    left -= ln.length + 1
                    if (!s) return
                    const y = cy + 74 * U + i * 44 * U
                    text(c, String(i + 1), 50 * U, y, { size: 18 * U, weight: 600, kind: 'mono', color: al(ink, 0.3) })
                    // 简单的高亮：关键字辅色（提亮），字符串绿色
                    const m = /^(\s*)(const|let|await|return|function)?(.*)$/.exec(s) ?? ['', '', '', s]
                    let tx = 84 * U + text(c, m[1].replace(/ /g, '\u2002'), 84 * U, y, { size: 22 * U, weight: 600, kind: 'mono', color: ink })
                    if (m[2]) tx += text(c, m[2] + ' ', tx, y, { size: 22 * U, weight: 700, kind: 'mono', color: tint(pal.accent2, 0.35) })
                    const rest = m[3]
                    const sq = rest.split(/("[^"]*"?)/)
                    sq.forEach((part) => {
                        if (!part) return
                        tx += text(c, part, tx, y, { size: 22 * U, weight: 600, kind: 'mono', color: part.startsWith('"') ? '#7EE787' : ink })
                    })
                })
                c.restore()
                // 光标在卡里：从代码块下半进来，按「复制」，再退到卡底（光标身子不出 600U）
                const cur = cursorPath([[2.2, W0 * 0.6, 528 * U], [3.0, W0 - 80 * U, cy + 30 * U, true], [4.0, W0 * 0.8, 536 * U]], x.T)
                cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(2.2, 0.3) * (1 - x.k(3.8, 0.3)) })
            }
        }
        c.restore()
    }
}

// ── 提问栏出答案 ─────────────────────────────────────────────────────

const askBar: MvArt = {
    id: 'ask-bar',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.3, sfx: 'keyboard', gain: -16 },
        { at: 1.3, sfx: 'send', gain: -14 },
        { at: 1.6, sfx: 'reveal', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 760, 620, 0.02, { dy: 30 }) > 0) {
            const W0 = 760 * U
            const up = x.k(1.4, 0.5, E.p3io)
            const by = lerp(260 * U, 10 * U, up)
            const bw = lerp(W0, W0 * 0.72, up)
            const bh = lerp(96 * U, 70 * U, up)
            const bx = (W0 - bw) / 2
            pane(x, bx, by, bw, bh, bh / 2, { tone: 'light' })
            markTile(x, bx + bh * 0.2, by + bh * 0.2, bh * 0.6, { r: bh * 0.15 })
            const q = Array.from(x.s('query'))
            const n = Math.round(q.length * x.k(0.3, 0.9, E.lin))
            text(c, q.slice(0, n).join(''), bx + bh * 1.0, by + bh / 2, { size: bh * 0.34, weight: 800, color: '#17161C', maxW: bw - bh * 2 })
            circ(c, bx + bw - bh / 2, by + bh / 2, bh * 0.32, pal.accent)
            glyph(c, 'arrow-up', bx + bw - bh / 2, by + bh / 2, bh * 0.32, '#FFFFFF', { lw: 2.6 })
            const ak = x.k(1.6, 0.6, backOut(1.3))
            if (ak > 0) {
                c.save()
                about(c, W0 / 2, 100 * U, lerp(0.7, 1, ak))
                c.globalAlpha *= c01(ak * 2)
                rr(c, 40 * U, 100 * U, W0 - 80 * U, 500 * U, 20 * U)
                c.fillStyle = '#FFFFFF'
                c.shadowColor = 'rgba(0,0,0,0.5)'
                c.shadowBlur = 40 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                screen(x, 48 * U, 108 * U, W0 - 96 * U, 484 * U, Math.max(1, Math.round(x.n('screen', 1))), { r: 14 * U })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 自动化规则 ───────────────────────────────────────────────────────

const automationRule: MvArt = {
    id: 'automation-rule',
    uses: ['accent', 'accent2', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'toggle', gain: -14 },
        { at: 1.4, sfx: 'electric-charge', gain: -18 },
        { at: 2.4, sfx: 'electric-charge', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const acts = [x.s('action1'), x.s('action2')].filter(Boolean)
        const fires = Math.max(1, Math.min(3, Math.round(x.n('fires', 3))))
        c.save()
        if (stage(x, 720, 230 + acts.length * 110 + 80, 0.02) > 0) {
            const W0 = 720 * U
            const H0 = (230 + acts.length * 110 + 80) * U
            pane(x, 0, 0, W0, H0, 26 * U)
            head(x, W0, x.s('title'), '', undefined, 'bolt')
            const on = x.k(0.6, 0.25)
            rr(c, W0 - 100 * U, 26 * U, 72 * U, 40 * U, 20 * U)
            c.fillStyle = on > 0.5 ? pal.ok : faint(x, 0.15)
            c.fill()
            circ(c, W0 - 80 * U + 32 * U * on, 46 * U, 16 * U, '#FFFFFF')
            // 每次触发：从上往下一格格亮起
            const period = 0.9
            const fireAt = (k: number): number => 1.2 + k * period
            let fired = 0
            for (let k = 0; k < fires; k++) if (x.T >= fireAt(k) + 0.6) fired++
            const curFire = Math.floor((x.T - 1.2) / period)
            const phase = ((x.T - 1.2) % period) / period
            const rows = [[x.s('whenLabel'), x.s('trigger'), 'forms'], ...acts.map((a) => [x.s('thenLabel'), a, 'send'])]
            rows.forEach(([lab, txt, ic], i) => {
                const y = 100 * U + i * 110 * U
                const active = x.T > 1.2 && curFire < fires && Math.abs(phase * rows.length - i - 0.3) < 0.6
                pane(x, 24 * U, y, W0 - 48 * U, 92 * U, 16 * U, { shadow: 0.3, rim: active ? 0.9 : 0, fill: active ? mix(pal.surface, pal.accent2, 0.18) : undefined })
                glyphTile(x, ic, 44 * U, y + 22 * U, 48 * U)
                text(c, lab, 110 * U, y + 30 * U, { size: 16 * U, weight: 800, color: pal.accent })
                text(c, txt, 110 * U, y + 62 * U, { size: 26 * U, weight: 900, color: pal.ink, maxW: W0 - 220 * U })
                stateDot(x, W0 - 60 * U, y + 46 * U, 15 * U, i > 0 && x.T > 1.2 + (i / rows.length) * period ? 2 : 0, 1)
                if (i < rows.length - 1) line(c, 68 * U, y + 92 * U, 68 * U, y + 110 * U, al(pal.accent, 0.6), 3 * U)
            })
            const runs = Math.round(x.n('runs', 1246)) + fired
            const fy = H0 - 44 * U
            text(c, x.s('runsLabel'), 24 * U, fy, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5) })
            text(c, runs.toLocaleString('en-US'), 120 * U, fy, { size: 32 * U, weight: 900, kind: 'disp', color: fired ? pal.accent : pal.ink })
            if (fired) text(c, x.s('lastRun'), W0 - 24 * U, fy, { size: 18 * U, weight: 700, color: pal.ok, align: 'right' })
        }
        c.restore()
    }
}

// ── 带引用的 AI 回答 ─────────────────────────────────────────────────

const citedAnswer: MvArt = {
    id: 'cited-answer',
    uses: ['accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.1, sfx: 'type', gain: -18 },
        { at: 1.8, sfx: 'pop', gain: -18 },
        { at: 2.6, sfx: 'popup', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        // 来源列表从 370U 往下排，卡高 620U 放得下 5 条
        const srcs = plist(x, 'sources').slice(0, 5)
        const kinds = plist(x, 'kinds')
        const pick = Math.max(0, Math.min(srcs.length - 1, Math.round(x.n('pick', 2)) - 1))
        c.save()
        if (stage(x, 740, 620, 0.02) > 0) {
            const W0 = 740 * U
            pane(x, 0, 0, W0, 620 * U, 26 * U)
            head(x, W0, x.s('query'), '', undefined, 'search')
            // 回答逐字出现，[n] 变成小圆角标
            const ans = x.s('answer')
            const total = Array.from(ans.replace(/\[\d+\]/g, '')).length
            let budget = Math.round(total * x.k(0.2, 1.6, E.lin))
            let lx = 24 * U
            let ly = 110 * U
            const parts = ans.split(/(\[\d+\])/)
            const lit = x.T > 2.6
            parts.forEach((p) => {
                const m = /^\[(\d+)\]$/.exec(p)
                if (m) {
                    if (budget <= 0) return
                    const idx = Number(m[1]) - 1
                    const hot = idx === pick && x.T > 2.2
                    if (lx + 30 * U > W0 - 12 * U) {
                        lx = 24 * U
                        ly += 42 * U
                    }
                    rr(c, lx + 2 * U, ly - 14 * U, 28 * U, 28 * U, 7 * U)
                    c.fillStyle = hot ? pal.accent : al(pal.accent2, 0.6)
                    c.fill()
                    text(c, m[1], lx + 16 * U, ly, { size: 16 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                    lx += 36 * U
                    return
                }
                for (const ch of Array.from(p)) {
                    if (budget <= 0) return
                    budget--
                    const w = measure(c, ch, { size: 26 * U, weight: 700 })
                    // 句末标点不放到行首（挂在上一行末尾）；空格不换行
                    if (lx + w > W0 - 24 * U && !/^[\s，。！？；：、）」』》…,.!?;:)]$/.test(ch)) {
                        lx = 24 * U
                        ly += 42 * U
                    }
                    // 最多排到 4 行（下面是来源列表）
                    if (ly > 240 * U) {
                        budget = 0
                        return
                    }
                    if (/\s/.test(ch) && lx <= 24 * U + 0.5) continue
                    text(c, ch, lx, ly, { size: 26 * U, weight: 700, color: lit ? al(pal.ink, 0.45) : pal.ink })
                    lx += w
                }
            })
            const sy = 330 * U
            text(c, x.s('label'), 24 * U, sy, { size: 18 * U, weight: 800, color: al(pal.ink, 0.5), a: x.k(1.8, 0.4) })
            srcs.forEach((s, i) => {
                const k = x.k(1.8 + i * 0.12, 0.4)
                if (k <= 0) return
                const y = sy + 40 * U + i * 52 * U
                rr(c, 24 * U, y - 16 * U, 32 * U, 32 * U, 8 * U)
                c.fillStyle = al(pal.accent2, 0.6)
                c.fill()
                text(c, String(i + 1), 40 * U, y, { size: 16 * U, weight: 900, color: '#FFFFFF', align: 'center', a: k })
                text(c, s, 70 * U, y, { size: 22 * U, weight: 800, color: pal.ink, a: k })
                text(c, kinds[i] ?? '', W0 - 24 * U, y, { size: 18 * U, weight: 600, color: al(pal.ink, 0.5), align: 'right', a: k })
            })
            // 指到引用上：来源卡浮起
            const fk = x.k(2.6, 0.5, backOut(1.6))
            if (fk > 0) {
                c.save()
                // 来源卡盖在来源列表上（360–590U），上面的「来源」标签留在外面
                about(c, W0 / 2, 475 * U, lerp(0.7, 1, fk))
                c.globalAlpha *= c01(fk * 2)
                pane(x, 24 * U, 360 * U, W0 - 48 * U, 230 * U, 18 * U, { rim: 1, halo: 0.3 })
                chip(x, srcs[pick] ?? '', 48 * U, 400 * U, { size: 18 * U, icon: 'book', bg: 'rgba(0,0,0,0)', fg: al(pal.ink, 0.6), padX: 0 })
                text(c, x.s('srcTitle'), 48 * U, 452 * U, { size: 30 * U, weight: 900, color: pal.ink, maxW: W0 - 96 * U })
                rr(c, 46 * U, 486 * U, W0 - 92 * U, 80 * U, 10 * U)
                c.fillStyle = al(pal.accent, 0.18)
                c.fill()
                para(c, x.s('quote'), 60 * U, 492 * U, W0 - 120 * U, { size: 22 * U, weight: 700, color: pal.ink, lines: 2 })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 连接器逐个开启 ───────────────────────────────────────────────────

const CONN: Record<string, [string, string]> = { mail: ['mail', '#2B7BFF'], calendar: ['calendar', '#FF6A3D'], files: ['folder', '#FFB020'], chat: ['message-circle', '#7C5CFF'], tasks: ['list-check', '#2BD67B'], notes: ['notes', '#FFB020'], code: ['code', '#9B8CFF'], sheet: ['table', '#16B862'], contacts: ['address-book', '#2BB5FF'], payments: ['credit-card', '#FF5FA2'] }
const connectorToggle: MvArt = {
    id: 'connector-toggle',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.7, sfx: 'toggle', gain: -14 },
        { at: 1.2, sfx: 'toggle', gain: -14 },
        { at: 1.7, sfx: 'toggle', gain: -14 },
        { at: 2.2, sfx: 'toggle', gain: -14 },
        { at: 2.6, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const names = plist(x, 'names').slice(0, 6)
        const subs = plist(x, 'subs')
        const gls = x.list('glyphs')
        const flip = x.list('flip').map((v) => v === '1')
        c.save()
        if (stage(x, 700, 120 + names.length * 92, 0.02) > 0) {
            const W0 = 700 * U
            pane(x, 0, 0, W0, (120 + names.length * 92) * U, 26 * U)
            head(x, W0, x.s('title'), '', undefined, 'plug')
            const order = names.map((_, i) => i).filter((i) => flip[i])
            const onAt = (i: number): number => 0.7 + order.indexOf(i) * 0.5
            const cnt = order.filter((i) => x.T >= onAt(i)).length
            const all = cnt === order.length && x.T > 2.6
            chip(x, `${cnt} ${x.s('word')}`, W0 - 24 * U, 42 * U, { size: 18 * U, align: 'right', icon: all ? 'check' : undefined, bg: all ? pal.ok : faint(x, 0.08), fg: all ? '#FFFFFF' : pal.ink })
            names.forEach((nm, i) => {
                const y = 96 * U + i * 92 * U
                const [ic, col] = CONN[gls[i] ?? ''] ?? ['plug', pal.accent]
                rr(c, 24 * U, y + 14 * U, 56 * U, 56 * U, 14 * U)
                c.fillStyle = col
                c.fill()
                glyph(c, ic, 52 * U, y + 42 * U, 30 * U, '#FFFFFF', { lw: 2.2 })
                text(c, nm, 100 * U, y + 30 * U, { size: 26 * U, weight: 900, color: pal.ink })
                text(c, subs[i] ?? '', 100 * U, y + 60 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.5) })
                const k = flip[i] ? x.k(onAt(i), 0.25, E.p2io) : 0
                rr(c, W0 - 110 * U, y + 22 * U, 80 * U, 44 * U, 22 * U)
                c.fillStyle = mix(faint(x, pal.dark ? 0.15 : 0.16), pal.ok, k)
                c.fill()
                c.save()
                c.shadowColor = 'rgba(0,0,0,0.3)'
                c.shadowBlur = 4 * U
                c.shadowOffsetY = 1 * U
                circ(c, W0 - 88 * U + 36 * U * k, y + 44 * U, 18 * U, '#FFFFFF')
                c.restore()
            })
            const nxt = order.find((i) => x.T < onAt(i))
            if (nxt !== undefined) {
                const cur = cursorPath([[onAt(nxt) - 0.3, W0 - 70 * U, 96 * U + nxt * 92 * U + 60 * U], [onAt(nxt), W0 - 70 * U, 96 * U + nxt * 92 * U + 48 * U, true]], x.T)
                cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.4, 0.3) })
            }
        }
        c.restore()
    }
}

// ── 上下文用量表 ─────────────────────────────────────────────────────

const contextMeter: MvArt = {
    id: 'context-meter',
    uses: ['accent', ['accent2', [{ key: 'mode', is: ['split'] }]], 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.4, sfx: 'riser', gain: -20 },
        { at: 2.0, sfx: 'ding', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const split = x.s('mode', 'fill') === 'split'
        c.save()
        if (stage(x, 760, 380, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 380 * U, 26 * U)
            const bx = 30 * U
            const bw = W0 - 60 * U
            const by = 230 * U
            const bh = 56 * U
            rr(c, bx, by, bw, bh, bh / 2)
            c.fillStyle = pal.dark ? 'rgba(0,0,0,0.35)' : faint(x, 0.1)
            c.fill()
            if (!split) {
                const max = Math.max(1, x.n('max', 200))
                const v = x.n('value', 140) * x.k(0.4, 1.6, E.p2io)
                const f = c01(v / max)
                const g = c.createLinearGradient(bx, 0, bx + bw, 0)
                g.addColorStop(0, '#3EE08A')
                g.addColorStop(0.55, '#B7E04A')
                g.addColorStop(0.8, '#FFB020')
                g.addColorStop(1, '#FF5A3D')
                rr(c, bx, by, Math.max(bh, bw * f), bh, bh / 2)
                c.fillStyle = g
                c.shadowColor = f > 0.6 ? 'rgba(255,176,32,0.6)' : 'rgba(62,224,138,0.5)'
                c.shadowBlur = 30 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                text(c, x.s('label'), bx, 190 * U, { size: 20 * U, weight: 800, color: al(pal.ink, 0.6) })
                const nw = text(c, `${Math.round(v)}${x.s('unit')}`, bx + bw - 150 * U, 186 * U, { size: 56 * U, weight: 900, kind: 'disp', color: f > 0.6 ? (pal.dark ? '#FFB020' : '#C27400') : pal.dark ? '#3EE08A' : '#109A4E', align: 'right' })
                void nw
                text(c, `/ ${max}${x.s('unit')} ${x.s('noun')}`, bx + bw - 140 * U, 192 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5) })
                // 图标组：一组组掉进来
                const groups = x.list('groups').slice(0, 3)
                const gicons = x.s('groupIcons').split('|').map((s) => s.trim().split(/\s+/))
                const MAP: Record<string, string> = { fcode: 'file-code', doc: 'file-text', chart: 'chart-bar', image: 'photo', tool: 'tool', db: 'database', globe: 'world', search: 'search', mail: 'mail' }
                let gx = bx
                groups.forEach((gname, gi) => {
                    const k = x.k(0.3 + gi * 0.5, 0.5, backOut(1.8))
                    const ics = gicons[gi] ?? []
                    ics.forEach((ic, j) => {
                        if (k <= 0) return
                        c.save()
                        c.translate(0, (1 - k) * -40 * U)
                        c.globalAlpha *= c01(k * 2)
                        // 落下时是主色实心块，0.5 秒里褪回玻璃块
                        glyphTile(x, MAP[ic] ?? ic, gx + j * 52 * U, 40 * U, 44 * U, { accent: 1 - x.k(0.6 + gi * 0.5, 0.6, E.p2io) })
                        c.restore()
                    })
                    text(c, gname, gx + (ics.length * 52 * U) / 2 - 4 * U, 112 * U, { size: 16 * U, weight: 700, color: al(pal.ink, 0.55), align: 'center', a: k })
                    gx += ics.length * 52 * U + 40 * U
                })
            } else {
                const f1 = c01(x.n('split', 10) / 100)
                const k1 = x.k(0.3, 0.6, E.p2io)
                const k2 = x.k(1.0, 1.0, E.p3io)
                rr(c, bx, by, bw * f1 * k1, bh, bh / 2)
                c.fillStyle = pal.accent
                c.fill()
                rr(c, bx + bw * f1 + 4 * U, by, (bw * (1 - f1) - 4 * U) * k2, bh, bh / 2)
                c.fillStyle = al(pal.accent2, 0.8)
                c.fill()
                text(c, x.s('firstLabel'), bx, by + bh + 30 * U, { size: 20 * U, weight: 800, color: pal.accent, a: k1 })
                text(c, x.s('secondLabel'), bx + bw, by + bh + 30 * U, { size: 20 * U, weight: 800, color: pal.accent2, align: 'right', a: k2 })
                const blocks = x.list('blocks').slice(0, 6)
                const rowX = [bx, bx]
                blocks.forEach((b, i) => {
                    const k = x.k(1.0 + i * 0.12, 0.4, backOut(1.8))
                    const r = i % 2
                    const w = chip(x, b, rowX[r], 70 * U + r * 64 * U, { size: 20 * U, bg: al(pal.accent2, 0.25), fg: pal.ink, a: c01(k) })
                    rowX[r] += w + 12 * U
                })
            }
        }
        c.restore()
    }
}

// ── 评测跑分 ─────────────────────────────────────────────────────────

const evalRuns: MvArt = {
    id: 'eval-runs',
    uses: ['accent', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'mouse-click', gain: -14 },
        { at: 0.8, sfx: 'tick', gain: -18 },
        { at: 3.0, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const cases = plist(x, 'cases').slice(0, 7)
        const rs = x.list('results')
        const res = cases.map((_, i) => (rs[i] ?? '1') !== '0')
        const n = cases.length
        c.save()
        if (stage(x, 720, 230 + n * 64, 0.02) > 0) {
            const W0 = 720 * U
            const H0 = (230 + n * 64) * U
            pane(x, 0, 0, W0, H0, 26 * U)
            const at = (i: number): number => 0.8 + i * 0.35
            const done = cases.filter((_, i) => x.T >= at(i) + 0.3).length
            const fin = done === n
            // 开头右上角是「开始评测」按钮，0.5 秒按下后变成运行状态
            head(x, W0, x.s('title'), x.T < 0.55 ? '' : fin ? x.s('complete') : x.s('running'), fin ? pal.ok : pal.accent, 'checklist')
            if (x.T < 0.55) {
                const pr = Math.max(0, Math.sin(c01((x.T - 0.4) / 0.15) * Math.PI))
                c.save()
                about(c, W0 - 90 * U, 42 * U, 1 - 0.08 * pr)
                chip(x, x.s('run'), W0 - 24 * U, 42 * U, { size: 18 * U, align: 'right', icon: 'player-play', bg: pal.accent, fg: '#FFFFFF' })
                c.restore()
            }
            cases.forEach((cs, i) => {
                const y = 96 * U + i * 64 * U
                const run = x.T >= at(i) && x.T < at(i) + 0.3
                const d = x.T >= at(i) + 0.3
                if (run) {
                    rr(c, 14 * U, y - 26 * U, W0 - 28 * U, 52 * U, 12 * U)
                    c.fillStyle = al(pal.accent, 0.18)
                    c.fill()
                }
                text(c, String(i + 1), 36 * U, y, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.45), align: 'center' })
                text(c, cs, 64 * U, y, { size: 24 * U, weight: 800, color: d && !res[i] ? al(pal.ink, 0.6) : pal.ink, maxW: W0 - 240 * U })
                if (d) chip(x, res[i] ? x.s('pass') : x.s('fail'), W0 - 24 * U, y, { size: 16 * U, align: 'right', icon: res[i] ? 'check' : 'x', bg: res[i] ? al(pal.ok, 0.2) : al(pal.bad, 0.2), fg: res[i] ? pal.ok : pal.bad, a: c01((x.T - at(i) - 0.3) / 0.2) })
                else if (run) stateDot(x, W0 - 44 * U, y, 13 * U, 1)
                else text(c, '—', W0 - 44 * U, y, { size: 18 * U, weight: 700, color: al(pal.ink, 0.3), align: 'center' })
            })
            // 分段进度条 + 得分
            const fy = H0 - 90 * U
            const sw = (W0 - 48 * U - (n - 1) * 6 * U) / n
            cases.forEach((_, i) => {
                rr(c, 24 * U + i * (sw + 6 * U), fy, sw, 8 * U, 4 * U)
                c.fillStyle = x.T >= at(i) + 0.3 ? (res[i] ? pal.ok : pal.bad) : faint(x, 0.1)
                c.fill()
            })
            const passN = cases.filter((_, i) => res[i] && x.T >= at(i) + 0.3).length
            text(c, x.s('label'), 24 * U, fy + 40 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5) })
            text(c, `${passN} ${x.s('of', '/')} ${n} ${x.s('passed', '通过')}`.replace(/\s*\/\s*/, '/'), 24 * U, fy + 70 * U, { size: 20 * U, weight: 800, color: pal.ink })
            if (fin) {
                const sk = x.k(at(n - 1) + 0.3, 0.6, backOut(2))
                const pct = Math.round((cases.filter((_, i) => res[i]).length / n) * 100 * x.k(at(n - 1) + 0.3, 0.8))
                c.save()
                about(c, W0 - 30 * U, fy + 60 * U, lerp(0.6, 1, sk))
                const pw = text(c, '%', W0 - 30 * U, fy + 68 * U, { size: 30 * U, weight: 900, color: pal.ok, align: 'right' })
                text(c, String(pct), W0 - 34 * U - pw, fy + 58 * U, { size: 70 * U, weight: 900, kind: 'disp', color: pal.ok, align: 'right' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 文件上传去向 ─────────────────────────────────────────────────────

const fileAttach: MvArt = {
    id: 'file-attach-flow',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.4, sfx: 'pop', gain: -16 },
        { at: 2.6, sfx: 'whoosh-down', gain: -14 },
        { at: 3.1, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const blocked = x.s('mode', 'saved') === 'blocked'
        const file = x.s('file')
        const ext = (/\.([a-z0-9]+)$/i.exec(file)?.[1] ?? 'file').toUpperCase()
        c.save()
        if (stage(x, 760, 720, 0.02) > 0) {
            const W0 = 760 * U
            // 上：对话面板
            pane(x, 0, 0, W0, 300 * U, 26 * U, { tone: 'light' })
            markTile(x, 26 * U, 24 * U, 34 * U, { r: 9 * U })
            text(c, x.s('app'), 72 * U, 41 * U, { size: 24 * U, weight: 900, color: '#17161C' })
            const sent = x.T > 1.5
            const doc = Math.max(1, Math.round(x.n('doc', 3)))
            inputBar(x, 24 * U, 196 * U, W0 - 48 * U, 80 * U, '', 0, x.T > 0.9 && !sent ? '' : x.s('placeholder'), true)
            // 拖进来时输入框描一圈主色虚线（放这里）
            const over = x.k(0.7, 0.2) * (1 - x.k(1.4, 0.2))
            if (over > 0.01) {
                rr(c, 20 * U, 192 * U, W0 - 40 * U, 88 * U, 44 * U)
                c.setLineDash([10 * U, 8 * U])
                c.strokeStyle = al(pal.accent, 0.9 * over)
                c.lineWidth = 3 * U
                c.stroke()
                c.setLineDash([])
            }
            const fw = 280 * U
            const fh = 76 * U
            // 文件卡：拖进输入框 → 发出去停在对话右上 → 复制一份飞进下面的面板
            const dragK = x.k(0.6, 0.8, E.p3io)
            const sendK = x.k(1.5, 0.45, E.p3io)
            const flyK = x.k(2.5, 0.6, E.p3io)
            const fileCard = (fx: number, fy: number, a: number, ok: number, thumb = false): void => {
                if (a <= 0.003) return
                c.save()
                c.globalAlpha *= a
                rr(c, fx, fy, fw, fh, 14 * U)
                c.fillStyle = '#FFFFFF'
                c.shadowColor = 'rgba(0,0,0,0.25)'
                c.shadowBlur = 18 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                if (thumb) {
                    // 存进面板后：缩略图是文档上印的那张品牌界面，角上贴扩展名
                    screen(x, fx + 12 * U, fy + 14 * U, 48 * U, 48 * U, doc, { r: 8 * U })
                    chip(x, ext, fx + 36 * U, fy + 58 * U, { size: 9 * U, align: 'center', bg: pal.bad, fg: '#FFFFFF', padX: 4 * U })
                } else {
                    rr(c, fx + 12 * U, fy + 14 * U, 48 * U, 48 * U, 8 * U)
                    c.fillStyle = pal.bad
                    c.fill()
                    text(c, ext, fx + 36 * U, fy + 38 * U, { size: 14 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                }
                text(c, file, fx + 72 * U, fy + 28 * U, { size: 20 * U, weight: 800, color: '#17161C', maxW: fw - 120 * U })
                text(c, x.s('size'), fx + 72 * U, fy + 54 * U, { size: 15 * U, weight: 600, color: 'rgba(23,22,28,0.5)' })
                if (ok > 0) stateDot(x, fx + fw - 26 * U, fy + fh / 2, 12 * U, 2, ok)
                c.restore()
            }
            // 下：记忆面板（新文件放第一行，原有的往下挪）
            pane(x, 40 * U, 340 * U, W0 - 80 * U, 370 * U, 26 * U, { tone: 'light' })
            text(c, x.s('dest'), 70 * U, 380 * U, { size: 24 * U, weight: 900, color: '#17161C' })
            const push = blocked ? 0 : x.k(2.7, 0.4, E.p2io)
            x.list('shelf').slice(0, 2).forEach((s, i) => {
                const y = 450 * U + (i + push) * 76 * U
                screen(x, 70 * U, y - 26 * U, 52 * U, 52 * U, doc + 1 + i, { r: 10 * U, pic: null })
                text(c, s, 140 * U, y, { size: 20 * U, weight: 700, color: '#17161C', maxW: W0 - 240 * U })
            })
            if (blocked && flyK > 0.6) {
                rr(c, 60 * U, 410 * U, W0 - 120 * U, 12 * U, 6 * U)
                c.fillStyle = pal.bad
                c.shadowColor = al(pal.bad, 0.8)
                c.shadowBlur = 20 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
            }
            // 已发出的文件 + 头像
            const bx = W0 - 90 * U - fw
            if (x.T > 0.6) {
                if (!sent && dragK < 1) {
                    // 拖进来的是一页文档（上面印着品牌界面），光标拎着它从对话面板右上角拖到输入框
                    const pw = 132 * U
                    const ph = 168 * U
                    const px = lerp(W0 - pw - 60 * U, 90 * U, dragK)
                    const py = lerp(34 * U, 150 * U, dragK)
                    const s = lerp(1, 0.55, E.p2i(dragK))
                    c.save()
                    c.globalAlpha *= x.k(0.6, 0.2)
                    about(c, px + pw / 2, py + ph / 2, s, lerp(0.08, 0, dragK))
                    rr(c, px, py, pw, ph, 10 * U)
                    c.fillStyle = '#FFFFFF'
                    c.shadowColor = 'rgba(0,0,0,0.3)'
                    c.shadowBlur = 24 * U
                    c.shadowOffsetY = 8 * U
                    c.fill()
                    c.shadowColor = 'rgba(0,0,0,0)'
                    screen(x, px + 10 * U, py + 10 * U, pw - 20 * U, 78 * U, doc, { r: 6 * U })
                    for (let l = 0; l < 3; l++) {
                        rr(c, px + 12 * U, py + 102 * U + l * 14 * U, (pw - 24 * U) * (l === 2 ? 0.6 : 1), 6 * U, 3 * U)
                        c.fillStyle = 'rgba(23,22,28,0.16)'
                        c.fill()
                    }
                    chip(x, ext, px + 12 * U, py + ph - 18 * U, { size: 11 * U, bg: pal.bad, fg: '#FFFFFF' })
                    c.restore()
                    cursor(x, px + pw * (0.5 + 0.1 * s), py + ph * (0.4 + 0.15 * s), { a: x.k(0.6, 0.2) })
                } else {
                    const fx = sent ? lerp(70 * U, bx, sendK) : 70 * U
                    const fy = sent ? lerp(198 * U, 80 * U, sendK) : 198 * U
                    fileCard(fx, fy, 1, sent ? x.k(1.9, 0.35, backOut(2)) : 0)
                }
                if (sent) avatar(x, W0 - 50 * U, 118 * U, 24 * U, 3, initial(x.brand), { a: sendK, pic: personPic(x) })
            }
            if (flyK > 0) {
                const ty = blocked ? 360 * U : 412 * U
                const fx = lerp(bx, 64 * U, flyK)
                const fy = lerp(80 * U, ty, flyK)
                const land = blocked ? 1 - x.k(3.1, 0.3) : 1
                fileCard(fx, fy, land * (blocked && flyK > 0.6 ? 0.7 : 1), 0, !blocked && flyK > 0.5)
                if (flyK >= 1 && !blocked) chip(x, x.s('done'), W0 - 70 * U, 450 * U, { size: 18 * U, align: 'right', icon: 'check', bg: al(pal.ok, 0.18), fg: '#16B862', a: x.k(3.1, 0.3) })
                if (flyK >= 1 && blocked) chip(x, x.s('blockedText'), W0 / 2, 460 * U, { size: 20 * U, align: 'center', icon: 'shield-x', bg: pal.bad, fg: '#FFFFFF', a: x.k(3.1, 0.3) })
            }
        }
        c.restore()
    }
}
// ── 知识库建索引 ─────────────────────────────────────────────────────

const knowledgeBase: MvArt = {
    id: 'knowledge-base',
    uses: ['accent', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.1, sfx: 'whoosh-down', gain: -16 },
        { at: 0.6, sfx: 'whoosh-down', gain: -16 },
        { at: 1.1, sfx: 'whoosh-down', gain: -16 },
        { at: 1.4, sfx: 'data', gain: -18 },
        { at: 3.0, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const files = x.list('files').slice(0, 3)
        const total = Math.max(1, Math.round(x.n('total', 128)))
        c.save()
        if (stage(x, 720, 760, 0.02) > 0) {
            const W0 = 720 * U
            const py = 220 * U
            pane(x, 0, py, W0, 520 * U, 26 * U)
            const idx = x.k(1.3, 1.7, E.p2io)
            const ready = idx >= 1
            rr(c, 24 * U, py + 24 * U, 36 * U, 36 * U, 10 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'database', 42 * U, py + 42 * U, 20 * U, '#FFFFFF')
            text(c, x.s('title'), 72 * U, py + 42 * U, { size: 24 * U, weight: 900, color: pal.ink })
            chip(x, ready ? x.s('ready') : x.s('busy'), W0 - 24 * U, py + 42 * U, { size: 17 * U, align: 'right', dot: ready ? pal.ok : pal.accent, bg: faint(x, 0.07) })
            const nw = text(c, String(Math.round(total * idx)), 24 * U, py + 110 * U, { size: 60 * U, weight: 900, kind: 'disp', color: pal.ink })
            text(c, x.s('unit'), 34 * U + nw, py + 118 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.5) })
            rr(c, 24 * U, py + 150 * U, W0 - 48 * U, 6 * U, 3 * U)
            c.fillStyle = faint(x, 0.08)
            c.fill()
            rr(c, 24 * U, py + 150 * U, (W0 - 48 * U) * idx, 6 * U, 3 * U)
            c.fillStyle = ready ? pal.ok : pal.accent
            c.fill()
            // 片段格子：一格格被点亮
            const cols = 8
            const rows = 4
            const cw = (W0 - 48 * U - (cols - 1) * 10 * U) / cols
            const chh = 64 * U
            for (let i = 0; i < cols * rows; i++) {
                const gx = 24 * U + (i % cols) * (cw + 10 * U)
                const gy = py + 186 * U + Math.floor(i / cols) * (chh + 10 * U)
                const on = idx * cols * rows > i
                rr(c, gx, gy, cw, chh, 8 * U)
                c.fillStyle = on ? al(pal.accent, ready ? (pal.dark ? 0.35 : 0.3) : pal.dark ? 0.55 : 0.45) : faint(x, pal.dark ? 0.05 : 0.05)
                c.fill()
                for (let l = 0; l < 3; l++) {
                    rr(c, gx + 8 * U, gy + 14 * U + l * 14 * U, (cw - 16 * U) * (l === 2 ? 0.6 : 1), 5 * U, 3 * U)
                    c.fillStyle = on ? (pal.dark ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.85)') : faint(x, 0.12)
                    c.fill()
                }
            }
            // 三个文件从上面掉进来
            files.forEach((f, i) => {
                const at = 0.1 + i * 0.5
                const fall = x.k(at + 0.4, 0.5, E.p3i)
                const k = x.k(at, 0.4, backOut(1.6))
                if (k <= 0 || fall >= 1) return
                const fx = 90 * U + i * 200 * U
                const fy = lerp(30 * U, py + 60 * U, fall)
                c.save()
                c.globalAlpha *= c01(k * 2) * (1 - fall)
                about(c, fx + 60 * U, fy + 75 * U, 1 - 0.4 * fall, (i - 1) * 0.08)
                rr(c, fx, fy, 120 * U, 150 * U, 10 * U)
                c.fillStyle = '#FAFAF8'
                c.fill()
                const ext = (/\.([a-z]+)$/i.exec(f)?.[1] ?? 'doc').toUpperCase()
                chip(x, ext, fx + 14 * U, fy + 26 * U, { size: 13 * U, bg: ['#FF5A5F', '#7C5CFF', '#2B7BFF'][i % 3], fg: '#FFFFFF' })
                for (let l = 0; l < 4; l++) {
                    rr(c, fx + 14 * U, fy + 56 * U + l * 16 * U, 92 * U * (l === 3 ? 0.6 : 1), 6 * U, 3 * U)
                    c.fillStyle = 'rgba(23,22,28,0.18)'
                    c.fill()
                }
                text(c, f, fx + 60 * U, fy + 134 * U, { size: 14 * U, weight: 700, color: '#17161C', align: 'center', maxW: 110 * U })
                c.restore()
            })
        }
        c.restore()
    }
}

// ── 实时笔记面板 ─────────────────────────────────────────────────────

const liveNotes: MvArt = {
    id: 'live-notes-panel',
    uses: ['accent', 'accent2', 'look'],
    still: 4.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'keyboard', gain: -18 },
        { at: 3.6, sfx: 'swipe-text', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const notes = plist(x, 'notes').slice(0, 6)
        const mk = x.s('marker', 'letters')
        let hi = Math.round(x.n('hi', -1))
        if (hi < 0) hi = notes.length + hi
        else hi -= 1
        c.save()
        // side：横屏 / 方屏时卡片靠区域的哪一边（竖屏居中），也是入场的方向
        const left = x.s('side', 'right') === 'left'
        if (stage(x, 640, 160 + notes.length * 72, 0.02, { dx: left ? -60 : 60, ax: x.FP ? 0.5 : left ? 0 : 1 }) > 0) {
            const W0 = 640 * U
            const H0 = (160 + notes.length * 72) * U
            pane(x, 0, 0, W0, H0, 22 * U, { tone: pal.dark ? 'ink' : 'light' })
                ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 26 * U + i * 20 * U, 26 * U, 6 * U, col))
            text(c, x.s('file'), W0 / 2, 26 * U, { size: 16 * U, weight: 600, color: al(pal.ink, 0.5), align: 'center' })
            rr(c, 18 * U, 52 * U, W0 - 36 * U, 56 * U, 12 * U)
            c.fillStyle = pal.accent
            c.fill()
            text(c, x.s('title'), W0 / 2, 80 * U, { size: 26 * U, weight: 900, color: '#FFFFFF', align: 'center' })
            // 一行行打出来
            const all = notes.join('').length
            let left = Math.round(all * x.k(0.5, 2.8, E.lin))
            notes.forEach((nt, i) => {
                const s = Array.from(nt).slice(0, Math.max(0, left)).join('')
                left -= Array.from(nt).length
                if (!s && left < 0) return
                const y = 146 * U + i * 72 * U
                const tag = mk === 'numbers' ? String(i + 1) : mk === 'dots' ? '•' : String.fromCharCode(65 + i)
                if (i === hi) {
                    const hk = x.k(3.6, 0.4, E.p2io)
                    if (hk > 0) {
                        rr(c, 70 * U, y - 22 * U, (measure(c, nt, { size: 28 * U, weight: 800 }) + 20 * U) * hk, 44 * U, 8 * U)
                        c.fillStyle = al(pal.accent2, 0.6)
                        c.fill()
                    }
                }
                rr(c, 24 * U, y - 18 * U, 36 * U, 36 * U, 8 * U)
                c.fillStyle = faint(x, 0.08)
                c.fill()
                text(c, tag, 42 * U, y, { size: 18 * U, weight: 900, color: al(pal.ink, 0.7), align: 'center' })
                const tw = text(c, s, 80 * U, y, { size: 28 * U, weight: 800, color: pal.ink, maxW: W0 - 110 * U })
                if (s.length < nt.length && s && Math.floor(x.t * 3) % 2 === 0) line(c, 84 * U + tw, y - 16 * U, 84 * U + tw, y + 16 * U, pal.accent, 3 * U)
            })
        }
        c.restore()
    }
}

// ── 模型切换菜单 ─────────────────────────────────────────────────────

/** 小箭头：up = 朝上 */
function chev(x: Mx, cx: number, cy: number, s: number, up: boolean, color: string): void {
    const d = up ? -1 : 1
    x.c.beginPath()
    x.c.moveTo(cx - s, cy - d * s * 0.5)
    x.c.lineTo(cx, cy + d * s * 0.5)
    x.c.lineTo(cx + s, cy - d * s * 0.5)
    x.c.strokeStyle = color
    x.c.lineWidth = 2 * x.U
    x.c.lineCap = 'round'
    x.c.lineJoin = 'round'
    x.c.stroke()
}
const MODEL_ICON = ['sparkles', 'focus-2', 'brain', 'eye', 'bolt']
const MODEL_COL = ['#7C5CFF', '#FF6A3D', '#5B5B6B', '#B8457E', '#2B9BFF']
const modelPicker: MvArt = {
    id: 'model-picker',
    uses: ['accent', 'accent2', 'look'],
    still: 2.0,
    sounds: [
        { at: 0.3, sfx: 'mouse-click', gain: -14 },
        { at: 0.4, sfx: 'pop', gain: -16 },
        { at: 1.9, sfx: 'mouse-click', gain: -12 },
        { at: 2.9, sfx: 'swipe-text', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const models = x.list('models').slice(0, 5)
        const notes = plist(x, 'notes')
        const n = Math.max(1, models.length)
        const cur = Math.min(n - 1, Math.max(0, Math.round(x.n('current', 2)) - 1))
        const pick = Math.min(n - 1, Math.max(0, Math.round(x.n('pick', 3)) - 1))
        const rowH = 74
        const menuH = 56 + n * rowH + 12
        const barH = 116
        const gap = 16
        c.save()
        // 舞台下面多留 32U：光标点输入框里的模型胶囊时，光标身子不出区域
        if (stage(x, 560, menuH + gap + barH + 32, 0.02) > 0) {
            const w = 560 * U
            const by = (menuH + gap) * U
            const mIcon = (i: number): string => MODEL_ICON[i % MODEL_ICON.length]
            const mCol = (i: number): string => (i === 1 ? pal.accent : i === 0 ? pal.accent2 : MODEL_COL[i % MODEL_COL.length])
            const open = x.k(0.35, 0.4, backOut(1.3)) * (1 - x.k(2.7, 0.3, E.p2i))
            const chosen = x.T >= 1.9
            const hov = lerp(cur, pick, x.k(1.0, 0.65, E.p2io))
            if (open > 0.003) {
                c.save()
                c.globalAlpha *= c01(open * 1.5)
                about(c, w / 2, by, lerp(0.94, 1, c01(open)))
                c.translate(0, (1 - open) * 26 * U)
                pane(x, 0, 0, w, menuH * U, 20 * U)
                text(c, x.s('heading'), 22 * U, 30 * U, { size: 16 * U, weight: 800, color: al(pal.ink, 0.55) })
                if (x.T > 0.9) {
                    const hy = (54 + hov * rowH) * U
                    const g = c.createLinearGradient(10 * U, 0, w - 10 * U, 0)
                    g.addColorStop(0, al(pal.accent, 0.42))
                    g.addColorStop(1, al(pal.accent, 0.12))
                    rr(c, 10 * U, hy, w - 20 * U, (rowH - 2) * U, 12 * U)
                    c.fillStyle = g
                    c.fill()
                    c.strokeStyle = al(pal.accent, 0.5)
                    c.lineWidth = 1.5 * U
                    c.stroke()
                }
                models.forEach((m, i) => {
                    const cy = (54 + i * rowH + rowH / 2) * U
                    const rk = x.k(0.45 + i * 0.05, 0.35)
                    c.save()
                    c.globalAlpha *= rk
                    c.translate(0, (1 - rk) * 12 * U)
                    rr(c, 22 * U, cy - 20 * U, 40 * U, 40 * U, 11 * U)
                    c.fillStyle = mCol(i)
                    c.fill()
                    glyph(c, mIcon(i), 42 * U, cy, 22 * U, '#FFFFFF', { lw: 2.2 })
                    text(c, m, 78 * U, cy - 11 * U, { size: 24 * U, weight: 900, color: pal.ink, maxW: w - 160 * U })
                    text(c, notes[i] ?? '', 78 * U, cy + 16 * U, { size: 15 * U, weight: 600, color: al(pal.ink, 0.55), maxW: w - 160 * U })
                    const sel = chosen ? i === pick : i === cur
                    if (sel) {
                        const ck = chosen ? x.k(1.9, 0.35, backOut(2)) : 1
                        c.save()
                        about(c, w - 44 * U, cy, ck)
                        circ(c, w - 44 * U, cy, 13 * U, '#FFFFFF')
                        check(c, w - 44 * U, cy + 1 * U, 13 * U, c01(ck * 1.4), '#17161C', 3 * U)
                        c.restore()
                    }
                    c.restore()
                })
                c.restore()
            }
            // 输入框
            pane(x, 0, by, w, barH * U, 22 * U)
            const sw = x.k(2.9, 0.35, E.p2io)
            line(c, 22 * U, by + 22 * U, 22 * U, by + 48 * U, pal.accent, 3 * U)
            if (sw < 1) text(c, x.s('placeholder'), 34 * U, by + 36 * U, { size: 21 * U, weight: 700, color: al(pal.ink, 0.5 * (1 - sw)) })
            if (sw > 0) {
                c.save()
                c.globalAlpha *= sw
                c.translate(0, (1 - sw) * 10 * U)
                const pw = text(c, x.s('prefix'), 34 * U, by + 36 * U, { size: 21 * U, weight: 700, color: al(pal.ink, 0.6) })
                text(c, models[pick] ?? '', 44 * U + pw, by + 36 * U, { size: 21 * U, weight: 900, color: pal.ink })
                c.restore()
            }
            const ci = x.T >= 2.75 ? pick : cur
            const name = models[ci] ?? ''
            const cw = measure(c, name, { size: 18 * U, weight: 800 }) + 92 * U
            const cy = by + 82 * U
            rr(c, 18 * U, cy - 20 * U, cw, 40 * U, 20 * U)
            c.fillStyle = faint(x, 0.08)
            c.fill()
            const ring = sw * (1 - x.k(3.5, 0.5))
            if (ring > 0) {
                c.strokeStyle = al(pal.accent, ring)
                c.lineWidth = 2.5 * U
                c.stroke()
            }
            circ(c, 40 * U, cy, 13 * U, mCol(ci))
            glyph(c, mIcon(ci), 40 * U, cy, 15 * U, '#FFFFFF', { lw: 2.2 })
            text(c, name, 62 * U, cy, { size: 18 * U, weight: 800, color: pal.ink })
            chev(x, 18 * U + cw - 22 * U, cy, 5 * U, open > 0.5, al(pal.ink, 0.7))
            circ(c, w - 44 * U, cy, 20 * U, pal.accent)
            glyph(c, 'arrow-up', w - 44 * U, cy, 20 * U, '#FFFFFF', { lw: 2.6 })
            const cur2 = cursorPath([[0.05, w * 0.42, by + 60 * U], [0.3, 18 * U + cw * 0.6, cy + 6 * U, true], [1.4, w * 0.7, (54 + pick * rowH + 46) * U], [1.9, w * 0.62, (54 + pick * rowH + 44) * U, true], [2.9, w * 0.8, by + 44 * U]], x.T)
            cursor(x, cur2.x, cur2.y, { press: cur2.press, a: x.k(0.02, 0.2) * (1 - x.k(2.6, 0.3)) })
        }
        c.restore()
    }
}

// ── 提示词模板复制 ───────────────────────────────────────────────────

const promptTemplate: MvArt = {
    id: 'prompt-template-copy',
    uses: ['accent', 'look'],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'keyboard', gain: -18 },
        { at: 1.4, sfx: 'keyboard', gain: -18 },
        { at: 2.2, sfx: 'keyboard', gain: -18 },
        { at: 3.2, sfx: 'mouse-click', gain: -12 },
        { at: 3.3, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const tpl = x.s('template')
        const vals = plist(x, 'values')
        // 拆成文字段和空位段
        const segs: Array<{ s: string; slot: number; key: string }> = []
        let si = 0
        tpl.split(/(\{[^}]*\})/).forEach((p) => {
            if (!p) return
            if (/^\{[^}]*\}$/.test(p)) segs.push({ s: '', slot: si++, key: p.slice(1, -1) })
            else segs.push({ s: p, slot: -1, key: '' })
        })
        const ns = si
        const fillAt = (i: number): number => 0.6 + i * 0.8
        const typedOf = (i: number): number => x.k(fillAt(i), 0.55, E.lin)
        const filled = Array.from({ length: ns }, (_, i) => typedOf(i) >= 1).filter(Boolean).length
        const done = x.T >= 3.2
        const W0 = 540
        const fs = 28 * U
        c.save()
        // 先排版量出高度（宽度按最终填好的内容）
        // force：0 = 全部是空位名、1 = 全部填好（量卡高用），不传 = 此刻的样子
        const lay = (w: number, force?: number): { items: Array<{ s: string; x: number; y: number; slot: number; key: string }>; lines: number } => {
            const items: Array<{ s: string; x: number; y: number; slot: number; key: string }> = []
            let px = 0
            let ln = 0
            const pad = 10 * U
            for (const sg of segs) {
                if (sg.slot >= 0) {
                    const v = vals[sg.slot] ?? sg.key
                    const tk = force ?? typedOf(sg.slot)
                    const shown = tk <= 0 ? sg.key : Array.from(v).slice(0, Math.max(1, Math.round(Array.from(v).length * tk))).join('')
                    const sw = measure(c, shown, { size: fs, weight: 800 }) + pad * 2
                    if (px + sw > w && px > 0) {
                        px = 0
                        ln++
                    }
                    items.push({ s: shown, x: px, y: ln, slot: sg.slot, key: sg.key })
                    px += sw + 4 * U
                } else {
                    for (const tkn of Array.from(sg.s)) {
                        const tw = measure(c, tkn, { size: fs, weight: 700 })
                        // 句末标点不放到行首：挂在上一行末尾（右边留了 38U 的边）
                        if (px + tw > w && px > 0 && !/^[\s，。！？；：、）」』》…,.!?;:)]$/.test(tkn)) {
                            px = 0
                            ln++
                        }
                        items.push({ s: tkn, x: px, y: ln, slot: -1, key: '' })
                        px += tw
                    }
                }
            }
            return { items, lines: ln + 1 }
        }
        const L = lay((W0 - 64) * U)
        const lh = 50 * U
        // 卡高按「空位名」和「填好」两种排法里行数多的那个定，打字时卡不跳
        const lines = Math.max(L.lines, lay((W0 - 64) * U, 0).lines, lay((W0 - 64) * U, 1).lines)
        const H0 = 120 + (lines * lh) / U + 60
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 22 * U)
            rr(c, 22 * U, 22 * U, 38 * U, 38 * U, 10 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'sparkles', 41 * U, 41 * U, 22 * U, '#FFFFFF', { lw: 2.4 })
            text(c, x.s('title'), 72 * U, 33 * U, { size: 23 * U, weight: 900, color: pal.ink })
            text(c, `${filled}/${ns} ${x.s('filled')}`, 72 * U, 55 * U, { size: 15 * U, weight: 700, color: filled >= ns ? pal.ok : al(pal.ink, 0.5) })
            // 复制按钮
            const bk = x.k(3.2, 0.3, backOut(2))
            const bt = done ? x.s('copied') : x.s('copy')
            const bw = measure(c, bt, { size: 17 * U, weight: 800 }) + 60 * U
            const bx = w - 22 * U - bw
            c.save()
            about(c, bx + bw / 2, 41 * U, done ? lerp(0.9, 1, bk) : 1)
            rr(c, bx, 23 * U, bw, 36 * U, 18 * U)
            c.fillStyle = done ? al(pal.ok, 0.16) : faint(x, 0.09)
            c.fill()
            if (done) {
                c.strokeStyle = al(pal.ok, 0.8)
                c.lineWidth = 2 * U
                c.stroke()
                check(c, bx + 24 * U, 42 * U, 9 * U, c01(bk * 1.4), pal.ok, 2.4 * U)
            } else {
                rr(c, bx + 16 * U, 33 * U, 11 * U, 13 * U, 3 * U)
                rr(c, bx + 20 * U, 37 * U, 11 * U, 13 * U, 3 * U)
                c.strokeStyle = al(pal.ink, 0.8)
                c.lineWidth = 1.6 * U
                c.stroke()
            }
            text(c, bt, bx + 40 * U, 41 * U, { size: 17 * U, weight: 800, color: done ? pal.ok : pal.ink })
            c.restore()
            // 正文
            const ox = 26 * U
            const oy = 110 * U
            for (const it of L.items) {
                const ty = oy + it.y * lh
                if (it.slot < 0) {
                    text(c, it.s, ox + it.x, ty, { size: fs, weight: 700, color: al(pal.ink, 0.9) })
                    continue
                }
                const tk = typedOf(it.slot)
                const sw = measure(c, it.s, { size: fs, weight: 800 }) + 20 * U
                const active = x.T >= fillAt(it.slot) - 0.15 && tk < 1
                rr(c, ox + it.x, ty - 21 * U, sw, 42 * U, 8 * U)
                // 浅色卡面：填好的空位是实心主色底 + 白字；深色卡面：半透明主色底 + 白字
                const hard = pal.dark ? '#FFFFFF' : pal.ink
                if (tk >= 1 || (tk > 0 && !active)) {
                    c.fillStyle = pal.dark ? al(pal.accent, 0.42) : pal.accent
                    c.fill()
                } else if (active) {
                    c.fillStyle = al(pal.accent, 0.12)
                    c.fill()
                    c.strokeStyle = pal.dark ? 'rgba(255,255,255,0.85)' : pal.accent
                    c.lineWidth = 2 * U
                    c.stroke()
                } else {
                    c.fillStyle = faint(x, 0.08)
                    c.fill()
                }
                const filledCol = tk >= 1 || (tk > 0 && !active) ? '#FFFFFF' : hard
                const tw = text(c, it.s, ox + it.x + 10 * U, ty, { size: fs, weight: 800, color: tk > 0 ? filledCol : al(pal.ink, 0.45) })
                if (active && tk > 0 && Math.floor(x.t * 3) % 2 === 0) line(c, ox + it.x + 12 * U + tw, ty - 13 * U, ox + it.x + 12 * U + tw, ty + 13 * U, hard, 2 * U)
            }
            // 进度点
            for (let i = 0; i < ns; i++) {
                const on = typedOf(i) >= 1
                const px = 30 * U + i * 18 * U
                const py = H0 * U - 28 * U
                if (on) circ(c, px, py, 5 * U, filled >= ns ? pal.ok : pal.accent)
                else {
                    c.beginPath()
                    c.arc(px, py, 4.5 * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.ink, 0.35)
                    c.lineWidth = 1.5 * U
                    c.stroke()
                }
            }
            // 光标在卡里：从卡的右下进来按「复制」，再往下退一点（光标宽 37U、高 54U，都不出卡）
            const cur = cursorPath([[2.5, w - 70 * U, H0 * U - 70 * U], [3.2, bx + bw * 0.75, 50 * U, true], [4.4, w - 80 * U, 120 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(2.5, 0.3) * (1 - x.k(4.2, 0.3)) })
        }
        c.restore()
    }
}

// ── 定时任务日志 ─────────────────────────────────────────────────────

const routineLog: MvArt = {
    id: 'routine-log',
    uses: ['accent', 'look'],
    still: 3.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.65, sfx: 'notify', gain: -18 },
        { at: 1.05, sfx: 'notify', gain: -18 },
        { at: 1.45, sfx: 'notify', gain: -18 },
        { at: 1.85, sfx: 'notify', gain: -18 },
        { at: 2.45, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const times = x.list('times').slice(0, 6)
        const names = x.list('names')
        const tags = x.list('tags')
        const cols = x.list('columns')
        const n = Math.max(1, times.length)
        const total = Math.max(n, Math.round(x.n('total', 12)))
        const before = Math.max(0, Math.round(x.n('firedBefore', 0)))
        const fa = (i: number): number => 0.5 + i * 0.45
        const okAt = (i: number): number => fa(i) + 0.25
        const fired = times.filter((_, i) => x.T >= okAt(i)).length
        const all = fired >= n
        const rowH = 52
        const H0 = 118 + n * rowH + 14
        c.save()
        if (stage(x, 600, H0, 0.02) > 0) {
            const w = 600 * U
            pane(x, 0, 0, w, H0 * U, 22 * U, { sheen: x.T > okAt(n - 1) ? -0.3 + 1.6 * x.k(okAt(n - 1) + 0.3, 0.9, E.p2io) : undefined })
            rr(c, 22 * U, 22 * U, 36 * U, 36 * U, 10 * U)
            c.fillStyle = al(pal.accent, 0.85)
            c.fill()
            glyph(c, 'clock', 40 * U, 40 * U, 20 * U, '#FFFFFF', { lw: 2.4 })
            text(c, x.s('title'), 70 * U, 40 * U, { size: 23 * U, weight: 900, color: pal.ink })
            // 计数器：N/总数 今日已触发
            const lw = text(c, x.s('counterLabel'), w - 22 * U, 44 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.6), align: 'right' })
            const tot = `/${total}`
            const tw = text(c, tot, w - 30 * U - lw, 40 * U, { size: 30 * U, weight: 800, kind: 'num', color: al(pal.ink, 0.55), align: 'right' })
            const bump = fired > 0 ? 1 + 0.25 * (1 - x.k(okAt(fired - 1), 0.3)) : 1
            const nx = w - 32 * U - lw - tw
            c.save()
            about(c, nx - 12 * U, 40 * U, bump)
            text(c, String(before + fired), nx, 40 * U, { size: 34 * U, weight: 900, kind: 'num', color: all ? pal.ok : pal.ink, align: 'right' })
            c.restore()
            if (all) {
                const pk = x.k(okAt(n - 1), 0.7)
                if (pk < 1) {
                    c.beginPath()
                    c.arc(nx - 20 * U, 40 * U, lerp(20, 60, pk) * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.ok, 1 - pk)
                    c.lineWidth = 2 * U
                    c.stroke()
                }
            }
            // 列标题
            text(c, cols[0] ?? '', 34 * U, 90 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.45) })
            text(c, cols[1] ?? '', 120 * U, 90 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.45) })
            text(c, cols[2] ?? '', w - 30 * U, 90 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.45), align: 'right' })
            times.forEach((tm, i) => {
                const cy = (118 + i * rowH + rowH / 2) * U
                const rk = x.k(0.1 + i * 0.06, 0.4)
                c.save()
                c.globalAlpha *= rk
                c.translate(0, (1 - rk) * 14 * U)
                const hl = x.k(fa(i) - 0.05, 0.15) * (1 - x.k(fa(i) + 0.4, 0.3))
                if (hl > 0) {
                    const g = c.createLinearGradient(14 * U, 0, w - 14 * U, 0)
                    g.addColorStop(0, al(pal.accent, 0.45 * hl))
                    g.addColorStop(1, al(pal.accent, 0.05 * hl))
                    rr(c, 14 * U, cy - 22 * U, w - 28 * U, 44 * U, 10 * U)
                    c.fillStyle = g
                    c.fill()
                    c.strokeStyle = al(pal.accent, 0.7 * hl)
                    c.lineWidth = 1.5 * U
                    c.stroke()
                }
                if (i > 0) line(c, 22 * U, cy - rowH * U / 2, w - 22 * U, cy - rowH * U / 2, faint(x, 0.07), 1 * U)
                const on = x.T >= fa(i)
                const tmw = text(c, tm, 34 * U, cy, { size: 19 * U, weight: 700, kind: 'mono', color: on ? pal.ink : al(pal.ink, 0.6) })
                if (hl > 0) line(c, 34 * U, cy + 13 * U, 34 * U + tmw * x.k(fa(i), 0.3), cy + 13 * U, pal.accent, 2.5 * U)
                const nw = text(c, names[i] ?? '', 120 * U, cy, { size: 19 * U, weight: 800, color: on ? pal.ink : al(pal.ink, 0.65), maxW: w - 330 * U })
                if (tags[i]) chip(x, tags[i], 132 * U + nw, cy, { size: 11 * U, bg: faint(x, 0.1), fg: al(pal.ink, 0.7) })
                const sx = w - 42 * U
                const ok = x.T >= okAt(i)
                if (ok) {
                    const ck = x.k(okAt(i), 0.35, backOut(2))
                    stateDot(x, sx, cy, 11 * U, 2, ck)
                    text(c, x.s('status'), sx - 20 * U, cy, { size: 15 * U, weight: 800, color: pal.ok, align: 'right', a: c01(ck * 2) })
                } else {
                    c.beginPath()
                    c.arc(sx, cy, 9 * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.ink, on ? 0.8 : 0.3)
                    c.lineWidth = 1.8 * U
                    c.stroke()
                    if (on) circ(c, sx, cy, 3.5 * U, pal.ink)
                }
                c.restore()
            })
        }
        c.restore()
    }
}

// ── 工具调用轨迹 ─────────────────────────────────────────────────────

const toolCallTrace: MvArt = {
    id: 'tool-call-trace',
    uses: ['accent', 'look'],
    still: 5.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'data', gain: -20 },
        { at: 1.3, sfx: 'notify', gain: -20 },
        { at: 2.3, sfx: 'notify', gain: -20 },
        { at: 3.3, sfx: 'notify', gain: -20 },
        { at: 3.6, sfx: 'keyboard', gain: -18 },
        { at: 4.7, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const tools = plist(x, 'tools').slice(0, 4)
        const ins = plist(x, 'inputs')
        const outs = plist(x, 'results')
        const n = Math.max(1, tools.length)
        const st = (i: number): number => 0.5 + i * 1.0
        const a0 = st(n) + 0.05
        const fin = a0 + 1.15
        const W0 = 620
        const rowH = 50
        const detH = 78
        const ansH = 112
        const maxH = 172 + n * rowH + detH + ansH + 20
        c.save()
        if (stage(x, W0, maxH, 0.02, { ay: 0 }) > 0) {
            const w = W0 * U
            // 当前内容高度（详情框展开 / 回答框出现时卡片跟着变高）
            let h = 172
            const rowK: number[] = []
            const detK: number[] = []
            for (let i = 0; i < n; i++) {
                rowK[i] = x.k(st(i), 0.3)
                detK[i] = x.k(st(i) + 0.1, 0.3, E.p2io) * (1 - x.k(st(i) + 0.95, 0.25, E.p2io))
                h += rowH * rowK[i] + detH * detK[i]
            }
            const ak = x.k(a0, 0.35, E.p2io)
            h += (ansH + 12) * ak + 14
            pane(x, 0, 0, w, h * U, 22 * U)
            // 卡在长高：里面的东西只画在卡里（下一行刚出来、卡还没长到时不露在卡外）
            c.save()
            rr(c, 0, 0, w, h * U, 22 * U)
            c.clip()
            const done = x.T >= fin
            const status = done ? x.s('finished') : x.s('running')
            head(x, w, x.s('title'), status, done ? pal.ok : pal.accent, 'route')
            const cw = measure(c, status, { size: 17 * U, weight: 800 }) + 56 * U
            text(c, `${Math.min(x.T, fin).toFixed(1)}s`, w - 34 * U - cw, 42 * U, { size: 15 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.5), align: 'right' })
            // 任务
            rr(c, 18 * U, 78 * U, w - 36 * U, 78 * U, 12 * U)
            c.fillStyle = faint(x, 0.06)
            c.fill()
            rr(c, 18 * U, 78 * U, 4 * U, 78 * U, 2 * U)
            c.fillStyle = pal.accent
            c.fill()
            text(c, x.s('taskLabel'), 36 * U, 100 * U, { size: 13 * U, weight: 800, color: al(pal.ink, 0.5) })
            text(c, x.s('task'), 36 * U, 130 * U, { size: 22 * U, weight: 900, color: pal.ink, maxW: w - 80 * U })
            let y = 172 * U
            tools.forEach((tl, i) => {
                const rk = rowK[i]
                if (rk <= 0) return
                const cy = y + rowH * U * 0.5
                c.save()
                c.globalAlpha *= c01(rk * 1.5)
                const ok = x.T >= st(i) + 0.8
                rr(c, 22 * U, cy - 15 * U, 30 * U, 30 * U, 8 * U)
                c.fillStyle = faint(x, 0.09)
                c.fill()
                glyph(c, pickGlyph(tl, '', i), 37 * U, cy, 17 * U, al(pal.ink, 0.85), { lw: 2 })
                text(c, tl, 66 * U, cy, { size: 19 * U, weight: 800, kind: 'mono', color: ok ? pal.ink : al(pal.ink, 0.8), maxW: w - 220 * U })
                if (ok) text(c, `${(0.6 * (i + 1)).toFixed(1)}s`, w - 66 * U, cy, { size: 14 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.45), align: 'right' })
                stateDot(x, w - 40 * U, cy, 11 * U, ok ? 2 : 1, x.k(st(i) + 0.8, 0.35))
                c.restore()
                y += rowH * U * rk
                const dk = detK[i]
                if (dk > 0.003) {
                    c.save()
                    c.beginPath()
                    c.rect(0, y, w, detH * U * dk)
                    c.clip()
                    rr(c, 66 * U, y + 2 * U, w - 90 * U, (detH - 10) * U, 10 * U)
                    c.fillStyle = pal.dark ? 'rgba(0,0,0,0.28)' : faint(x, 0.06)
                    c.fill()
                    const iy = y + 24 * U
                    text(c, x.s('inLabel'), 82 * U, iy, { size: 13 * U, weight: 800, color: al(pal.ink, 0.5), maxW: 44 * U })
                    text(c, ins[i] ?? '', 130 * U, iy, { size: 16 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.85), maxW: w - 170 * U })
                    const ok2 = x.k(st(i) + 0.5, 0.3, E.lin)
                    if (ok2 > 0) {
                        const o = outs[i] ?? ''
                        text(c, x.s('outLabel'), 82 * U, iy + 28 * U, { size: 13 * U, weight: 800, color: al(pal.ink, 0.5), maxW: 44 * U })
                        text(c, Array.from(o).slice(0, Math.ceil(Array.from(o).length * ok2)).join(''), 130 * U, iy + 28 * U, { size: 16 * U, weight: 800, kind: 'mono', color: pal.ok, maxW: w - 170 * U })
                    }
                    c.restore()
                    y += detH * U * dk
                }
            })
            if (ak > 0) {
                const ay = y + 6 * U
                c.save()
                c.beginPath()
                c.rect(0, ay, w, (ansH + 6) * U * ak)
                c.clip()
                const g = c.createLinearGradient(0, ay, 0, ay + ansH * U)
                g.addColorStop(0, al(pal.accent, 0.3))
                g.addColorStop(1, al(pal.accent, 0.12))
                rr(c, 18 * U, ay, w - 36 * U, ansH * U, 14 * U)
                c.fillStyle = g
                c.fill()
                c.strokeStyle = al(pal.accent, 0.35)
                c.lineWidth = 1.5 * U
                c.stroke()
                glyph(c, 'sparkles', 42 * U, ay + 26 * U, 18 * U, pal.accent, { lw: 2.4 })
                text(c, x.s('answerLabel'), 60 * U, ay + 26 * U, { size: 14 * U, weight: 800, color: pal.accent })
                const ans = x.s('answer')
                const tk = x.k(a0 + 0.2, 0.9, E.lin)
                para(c, Array.from(ans).slice(0, Math.ceil(Array.from(ans).length * tk)).join(''), 34 * U, ay + 62 * U, w - 72 * U, { size: 21 * U, weight: 800, color: pal.ink, lh: 1.4, lines: 2 })
                c.restore()
            }
            c.restore()
        }
        c.restore()
    }
}

// ── 工具地图导航 ─────────────────────────────────────────────────────

const toolMap: MvArt = {
    id: 'tool-map',
    uses: ['accent', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-down', gain: -18 },
        { at: 0.3, sfx: 'pop', gain: -18 },
        { at: 1.0, sfx: 'swipe-text', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const labels = x.list('labels').slice(0, 8)
        const gl = x.list('glyphs')
        const n = Math.max(1, labels.length)
        const cols = n <= 6 ? 2 : 4
        const rows = Math.ceil(n / cols)
        const act = Math.round(x.n('active', 2)) - 1
        const rev = Math.round(x.n('reveal', 0))
        const build = x.b('build', true)
        const tw = 280
        const th = 196
        const gap = 14
        const used = new Set<string>()
        const icons = labels.map((l, i) => gpick(l, gl[i], i, used))
        c.save()
        if (stage(x, cols * tw + (cols - 1) * gap, rows * th + (rows - 1) * gap, 0.02, build ? {} : { dur: 0.01 }) > 0) {
            const T1 = build ? 1.0 : 0.35
            const lift = act >= 0 && act < n ? x.k(T1, 0.45, backOut(1.6)) : 0
            const dim = act >= 0 && act < n ? x.k(T1 + 0.4, 0.4) : 0
            // 先画别的块，再画亮起的那块（叠在上面）
            const order = labels.map((_, i) => i).filter((i) => i !== act)
            if (act >= 0 && act < n) order.push(act)
            for (const i of order) {
                const bx = (i % cols) * (tw + gap) * U
                const by = Math.floor(i / cols) * (th + gap) * U
                const w = tw * U
                const h = th * U
                const k = build ? x.k(0.05 + i * 0.07, 0.5, backOut(1.5)) : 1
                if (k <= 0) continue
                c.save()
                about(c, bx + w / 2, by + h / 2, lerp(0.8, 1, k))
                c.globalAlpha *= c01(k * 2)
                if (rev > 0 && i >= rev) {
                    rr(c, bx + 2 * U, by + 2 * U, w - 4 * U, h - 4 * U, 18 * U)
                    c.setLineDash([8 * U, 7 * U])
                    c.strokeStyle = al(pal.ink, 0.28)
                    c.lineWidth = 2 * U
                    c.stroke()
                    c.setLineDash([])
                    c.restore()
                    continue
                }
                const on = i === act
                if (on) {
                    about(c, bx + w / 2, by + h / 2, 1 + 0.07 * lift)
                    c.translate(0, -8 * U * lift)
                } else if (pal.dark) c.globalAlpha *= 1 - 0.45 * dim
                const rim = build ? Math.sin(Math.PI * x.k(0.25 + i * 0.05, 0.7, E.lin)) * 0.8 : 0
                pane(x, bx, by, w, h, 18 * U, { rim: on ? Math.max(rim, lift) : rim, halo: on ? 0.8 * lift : 0, wash: on ? 0.5 * lift : 0 })
                const s = on ? lerp(56, 64, lift) : 56
                glyphTile(x, icons[i], bx + 16 * U, by + 16 * U, s * U, { accent: on ? lift : 0 })
                text(c, String(i + 1).padStart(2, '0'), bx + w - 16 * U, by + 24 * U, { size: 13 * U, weight: 800, kind: 'mono', color: al(pal.ink, 0.45), align: 'right' })
                text(c, labels[i], bx + 18 * U, by + h - 28 * U, { size: 27 * U, weight: 900, color: pal.ink, maxW: w - 36 * U })
                // 浅色卡面：变淡改成盖一层卡面色（半透明的浅色块叠在画面上是灰底灰字）
                if (!on && !pal.dark && dim > 0) {
                    rr(c, bx, by, w, h, 18 * U)
                    c.fillStyle = al(pal.surface, 0.55 * dim)
                    c.fill()
                }
                c.restore()
            }
        }
        c.restore()
    }
}

// ── AI 语音客服通话 ───────────────────────────────────────────────────

const voiceAgent: MvArt = {
    id: 'voice-agent',
    uses: ['accent', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.75, sfx: 'notify', gain: -20 },
        { at: 3.05, sfx: 'data', gain: -18 },
        { at: 3.6, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const t1 = [0.35, 1.45]
        const t2 = [1.75, 2.95]
        const aAt = 3.05
        const okAt = 3.6
        const ak = x.k(aAt, 0.35, E.p2io)
        const H0 = 250 + 88
        c.save()
        if (stage(x, 600, H0, 0.02, { ay: 0.5 }) > 0) {
            const w = 600 * U
            const h = (250 + 88 * ak) * U
            pane(x, 0, 0, w, h, 22 * U)
            // 头像 + 名字 + 计时
            const g = c.createLinearGradient(22 * U, 22 * U, 66 * U, 66 * U)
            g.addColorStop(0, tint(pal.accent, 0.3))
            g.addColorStop(1, pal.accent)
            circ(c, 44 * U, 44 * U, 22 * U, g)
            glyph(c, 'wave-sine', 44 * U, 44 * U, 22 * U, '#FFFFFF', { lw: 2.4 })
            text(c, x.s('agentName'), 78 * U, 34 * U, { size: 22 * U, weight: 900, color: pal.ink })
            const sec = Math.floor(x.n('startSec', 42) + x.t)
            const mm = String(Math.floor(sec / 60)).padStart(2, '0')
            const ss = String(sec % 60).padStart(2, '0')
            text(c, `${x.s('status')} ${mm}:${ss}`, 78 * U, 58 * U, { size: 14 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.6) })
            chip(x, x.s('live'), w - 22 * U, 42 * U, { size: 14 * U, align: 'right', dot: pal.ok, bg: al(pal.ok, 0.14), fg: pal.ok })
            // 声波面板
            rr(c, 18 * U, 84 * U, w - 36 * U, 76 * U, 12 * U)
            c.fillStyle = pal.dark ? 'rgba(0,0,0,0.3)' : faint(x, 0.06)
            c.fill()
            const talk = (a: number[]): number => x.k(a[0], 0.15) * (1 - x.k(a[1] - 0.1, 0.15))
            const v1 = talk(t1)
            const v2 = talk(t2)
            const amp = Math.max(v1, v2)
            const nb = 56
            const bw = (w - 72 * U) / nb
            for (let i = 0; i < nb; i++) {
                const bx = 36 * U + i * bw + bw / 2
                const env = Math.sin((Math.PI * (i + 0.5)) / nb) * 0.6 + 0.4
                const wob = Math.abs(Math.sin(x.t * 9 + i * 0.7) * 0.6 + Math.sin(x.t * 15.3 + i * 1.9) * 0.4)
                const bh = Math.max(2.5 * U, 30 * U * amp * env * (0.25 + 0.75 * wob))
                const col = v2 > v1 ? pal.accent : pal.dark ? '#FFFFFF' : pal.ink
                if (amp < 0.05) circ(c, bx, 122 * U, 1.6 * U, al(pal.ink, 0.6))
                else {
                    rr(c, bx - bw * 0.22, 122 * U - bh, bw * 0.44, bh * 2, bw * 0.22)
                    c.fillStyle = al(col, 0.92)
                    c.fill()
                }
            }
            // 对话字幕
            const typed = (s: string, a: number[]): string => {
                const arr = Array.from(s)
                return arr.slice(0, Math.ceil(arr.length * x.k(a[0], a[1] - a[0], E.lin))).join('')
            }
            const lines: Array<[string, string, number[], boolean]> = [
                [x.s('callerLabel'), x.s('line1'), t1, false],
                [x.s('agentLabel'), x.s('line2'), t2, true]
            ]
            lines.forEach(([lab, s, a, agent], i) => {
                if (x.T < a[0] - 0.1) return
                const cy = (192 + i * 36) * U
                const lw = chip(x, lab, 22 * U, cy, { size: 13 * U, bg: agent ? pal.accent : faint(x, 0.12), fg: agent ? '#FFFFFF' : pal.ink })
                text(c, typed(s, a), 34 * U + lw, cy, { size: 18 * U, weight: agent ? 900 : 700, color: pal.ink, maxW: w - 80 * U - lw })
            })
            // 完成的操作
            if (ak > 0.003) {
                const ok = x.k(okAt, 0.35, backOut(2))
                const ay = 254 * U
                c.save()
                c.globalAlpha *= ak
                c.translate(0, (1 - ak) * 16 * U)
                rr(c, 18 * U, ay, w - 36 * U, 66 * U, 12 * U)
                c.fillStyle = ok > 0 ? al(pal.ok, 0.12 * c01(ok)) : faint(x, 0.06)
                c.fill()
                c.strokeStyle = ok > 0 ? al(pal.ok, 0.8 * c01(ok)) : faint(x, 0.08)
                c.lineWidth = 2 * U
                c.stroke()
                glyphTile(x, 'calendar-event', 30 * U, ay + 14 * U, 38 * U)
                text(c, x.s('action'), 82 * U, ay + 24 * U, { size: 19 * U, weight: 900, color: pal.ink, maxW: w - 160 * U })
                text(c, x.s('detail'), 82 * U, ay + 47 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.6), maxW: w - 160 * U })
                stateDot(x, w - 46 * U, ay + 33 * U, 13 * U, x.T >= okAt ? 2 : 1, ok)
                c.restore()
            }
        }
        c.restore()
    }
}

// @@NEXT
export const AI_ART: MvArt[] = [agentApproval, agentHub, agentId, agentPipeline, agentsBoard, aiImageGrid, aiMemory, aiStream, askBar, automationRule, citedAnswer, connectorToggle, contextMeter, evalRuns, fileAttach, knowledgeBase, liveNotes, modelPicker, promptTemplate, routineLog, toolCallTrace, toolMap, voiceAgent]
