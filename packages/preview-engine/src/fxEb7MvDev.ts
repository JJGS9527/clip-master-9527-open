/** 三维动效 风格9「动效卡片」· 开发者 类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, avatar, backOut, c01, chip, circ, cursor, cursorPath, glowAt, glyph, lerp, line, markTile, measure, pane, rr, screen, stage, text, tint, wan, type MvArt, type Mx } from './fxEb7MvKit'

/** 卡面上的细线 / 浅底：深色卡面用白、浅色卡面用黑 */
const faint = (x: Mx, a: number): string => (x.pal.dark ? `rgba(255,255,255,${a})` : `rgba(20,18,28,${a})`)
/** 往下凹的底（代码块、结果区）：深色卡面压暗，浅色卡面压一层浅灰 */
const well = (x: Mx, a: number): string => (x.pal.dark ? `rgba(0,0,0,${a})` : `rgba(20,18,28,${(a * 0.16).toFixed(3)})`)
/** 代码窗 / 终端 / 控制台的面：深色卡面是深色窗，浅色卡面是亮窗 */
const win = (x: Mx): 'ink' | 'light' => (x.pal.dark ? 'ink' : 'light')
/** 窗底色（圆点镂空、头像描边用） */
const winBg = (x: Mx): string => (x.pal.dark ? '#17161C' : '#FFFFFF')
/** 代码着色：字符串 / 关键字 / 数字 / 删掉的行 / 链接（浅色卡面换深一档） */
const syn = (x: Mx): { str: string; kw: string; num: string; del: string; link: string } =>
    x.pal.dark
        ? { str: '#7EE0A1', kw: '#B69CFF', num: '#FFB067', del: '#FF9A9A', link: '#8CB4FF' }
        : { str: '#1A7F37', kw: '#8250DF', num: '#BC4C00', del: '#CF222E', link: '#2F6FEB' }

/** 用 | 分开的列表（保留空行：代码里的空行有意义） */
const rows = (x: Mx, key: string): string[] => (x.s(key) ? x.s(key).split('|') : [])
const plist = (x: Mx, key: string): string[] => x.s(key).split(/\s*\|\s*/).filter(Boolean)
/** 品牌域名：品牌名是英文就用它，中文名用 example.com */
function domainOf(x: Mx): string {
    const b = x.brand.trim().toLowerCase().replace(/[^a-z0-9]+/g, '')
    return b ? `${b}.com` : 'example.com'
}
/** 品牌的小写 slug（仓库名、项目名） */
function slugOf(x: Mx, def = 'my-app'): string {
    const b = x.brand.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    return b || def
}
const KW = /^(const|let|var|await|async|function|return|import|from|export|if|else|new|null|true|false|SELECT|FROM|WHERE|ORDER|BY|DESC|ASC|AND|OR|LIMIT|GROUP|JOIN|ON|AS)$/
/** 一行代码（简单着色：关键字紫、字符串绿、数字橙、其余浅色），返回宽度 */
function code(x: Mx, s: string, px: number, py: number, size: number, o: { a?: number; color?: string; plain?: boolean } = {}): number {
    const { c, pal } = x
    if (o.plain) return text(c, s, px, py, { size, weight: 600, kind: 'mono', color: o.color ?? al(pal.ink, 0.85), a: o.a })
    let cx = px
    const S = syn(x)
    for (const tk of s.match(/("[^"]*"?|'[^']*'?|\s+|[A-Za-z_$][\w$]*|\d+(?:\.\d+)?|.)/g) ?? []) {
        let col = o.color ?? al(pal.ink, 0.85)
        if (!o.color) {
            if (/^["']/.test(tk)) col = S.str
            else if (KW.test(tk)) col = S.kw
            else if (/^\d/.test(tk)) col = S.num
            else if (/^[A-Za-z_$][\w$]*$/.test(tk)) col = al(pal.ink, 0.92)
            else col = al(pal.ink, 0.6)
        }
        cx += text(c, tk, cx, py, { size, weight: 600, kind: 'mono', color: col, a: o.a })
    }
    return cx - px
}
/** 深色代码窗：三个点 + 文件名标签页（右边可放东西），返回内容区顶部 y */
function codeWin(x: Mx, w: number, h: number, file: string, o: { icon?: string } = {}): number {
    const { c, U, pal } = x
    pane(x, 0, 0, w, h, 18 * U, { tone: win(x) })
        ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 24 * U + i * 18 * U, 26 * U, 6 * U, col))
    const tw = measure(c, file, { size: 15 * U, weight: 700, kind: 'mono' }) + 50 * U
    rr(c, 88 * U, 12 * U, tw, 30 * U, 8 * U)
    c.fillStyle = faint(x, 0.08)
    c.fill()
    glyph(c, o.icon ?? 'file-text', 104 * U, 27 * U, 14 * U, al(pal.ink, 0.7))
    text(c, file, 118 * U, 27 * U, { size: 15 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.85) })
    line(c, 0, 52 * U, w, 52 * U, faint(x, 0.06), 1 * U)
    return 52 * U
}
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
/** 绿勾圆点 */
function okDot(x: Mx, cx: number, cy: number, r: number, k: number, color?: string): void {
    if (k <= 0) return
    const c = x.c
    c.save()
    about(c, cx, cy, backOut(2.2)(c01(k)))
    circ(c, cx, cy, r, color ?? x.pal.ok)
    c.beginPath()
    c.moveTo(cx - r * 0.42, cy + r * 0.02)
    c.lineTo(cx - r * 0.1, cy + r * 0.34)
    c.lineTo(cx + r * 0.45, cy - r * 0.3)
    c.strokeStyle = '#FFFFFF'
    c.lineWidth = r * 0.26
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke()
    c.restore()
}

// ── 玻璃 API 调用 ────────────────────────────────────────────────────

const apiCall: MvArt = {
    id: 'api-call',
    still: 3.8,
    uses: [['brand', [{ key: 'host', is: [''] }]], 'accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.4, sfx: 'mouse-click', gain: -12 },
        { at: 1.45, sfx: 'whoosh-soft', gain: -16 },
        { at: 2.45, sfx: 'notify', gain: -14 },
        { at: 2.6, sfx: 'data', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const fields = plist(x, 'fields').map((f) => {
            const i = f.indexOf(':')
            return i < 0 ? [f, ''] : [f.slice(0, i), f.slice(i + 1)]
        }).slice(0, 6)
        const host = x.s('host') || `api.${domainOf(x)}`
        const W0 = 600
        const H0 = 150 + 96 + 60 + fields.length * 34 + 40
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const top = 150 * U
            // 服务器：上方一个小机柜，请求到了会亮
            const hit = x.k(1.8, 0.15) * (1 - x.k(2.2, 0.4))
            const sx = w * 0.72
            c.save()
            if (hit > 0) glowAt(c, sx, 64 * U, 90 * U, pal.accent, hit)
            pane(x, sx - 50 * U, 14 * U, 100 * U, 96 * U, 14 * U, { tone: 'ink', rim: hit })
            for (let i = 0; i < 3; i++) {
                rr(c, sx - 36 * U, 28 * U + i * 22 * U, 72 * U, 14 * U, 4 * U)
                c.fillStyle = 'rgba(255,255,255,0.08)'
                c.fill()
                circ(c, sx - 26 * U, 35 * U + i * 22 * U, 3 * U, x.T > 1.0 && Math.floor(x.t * 8 + i) % 2 === 0 ? pal.ok : al(pal.ok, 0.4))
                for (let j = 0; j < 4; j++) line(c, sx - 10 * U + j * 10 * U, 30 * U + i * 22 * U, sx - 10 * U + j * 10 * U, 40 * U + i * 22 * U, 'rgba(255,255,255,0.15)', 2 * U)
            }
            c.restore()
            text(c, host, sx, 126 * U, { size: 13 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.6), align: 'center' })
            // 请求包：从发送键飞到服务器，再飞回来
            const goK = x.k(1.45, 0.35, E.p2i)
            const backK = x.k(2.1, 0.3, E.p2)
            const bx0 = w - 44 * U
            const by0 = top + 36 * U
            if (goK > 0 && goK < 1) glowAt(c, lerp(bx0, sx, goK), lerp(by0, 110 * U, goK), 18 * U, pal.accent, 1)
            if (backK > 0 && backK < 1) glowAt(c, lerp(sx, w * 0.5, backK), lerp(110 * U, top + 150 * U, backK), 18 * U, pal.ok, 1)
            // 主卡
            pane(x, 0, top, w, H0 * U - top, 22 * U)
            rr(c, 18 * U, top + 16 * U, w - 36 * U, 44 * U, 10 * U)
            c.fillStyle = well(x, 0.25)
            c.fill()
            const mw = chip(x, x.s('method'), 26 * U, top + 38 * U, { size: 15 * U, bg: pal.accent, fg: '#FFFFFF' })
            text(c, x.s('endpoint'), 40 * U + mw, top + 38 * U, { size: 19 * U, weight: 700, kind: 'mono', color: pal.ink, maxW: w - 160 * U })
            const press = Math.max(0, Math.sin(c01((x.T - 1.3) / 0.2) * Math.PI))
            c.save()
            about(c, bx0, by0, 1 - 0.15 * press)
            rr(c, bx0 - 16 * U, by0 - 16 * U, 32 * U, 32 * U, 8 * U)
            c.fillStyle = press > 0 ? pal.accent : faint(x, 0.1)
            c.fill()
            glyph(c, 'send', bx0, by0, 16 * U, press > 0 || pal.dark ? '#FFFFFF' : al(pal.ink, 0.75))
            c.restore()
            const body = x.s('body')
            const bi = body.indexOf(':')
            const blw = text(c, x.s('bodyLabel', '请求体'), 26 * U, top + 84 * U, { size: 13 * U, weight: 800, color: al(pal.ink, 0.45), maxW: 140 * U })
            code(x, bi < 0 ? body : `${body.slice(0, bi)}: "${body.slice(bi + 1)}"`, Math.max(90 * U, 38 * U + blw), top + 84 * U, 16 * U)
            // 响应
            const ry = top + 116 * U
            line(c, 18 * U, ry - 10 * U, w - 18 * U, ry - 10 * U, faint(x, 0.06), 1 * U)
            text(c, x.s('respLabel', '响应'), 26 * U, ry + 12 * U, { size: 13 * U, weight: 800, color: al(pal.ink, 0.45), maxW: w * 0.45 })
            const got = x.T >= 2.45
            if (got) {
                const sk = x.k(2.45, 0.35, backOut(2))
                const sw = chip(x, x.s('status'), w - 24 * U, ry + 12 * U, { size: 14 * U, align: 'right', dot: '#FFFFFF', bg: pal.ok, fg: '#FFFFFF', a: c01(sk * 2) })
                text(c, `${Math.round(x.n('ms', 142))} ms`, w - 34 * U - sw, ry + 12 * U, { size: 14 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.5), align: 'right' })
            }
            const jy = ry + 34 * U
            rr(c, 18 * U, jy, w - 36 * U, (fields.length * 34 + 52) * U, 12 * U)
            c.fillStyle = well(x, 0.3)
            c.fill()
            if (!got) {
                // 骨架屏：等待中的灰条
                for (let i = 0; i < fields.length; i++) {
                    const sh = 0.06 + 0.05 * Math.sin(x.t * 6 - i * 0.6)
                    rr(c, 40 * U, jy + 34 * U + i * 34 * U - 6 * U, (w - 140 * U) * (0.5 + 0.4 * ((i * 37) % 10) / 10), 12 * U, 6 * U)
                    c.fillStyle = faint(x, sh)
                    c.fill()
                }
            } else {
                code(x, '{', 36 * U, jy + 16 * U, 17 * U)
                const hi = Math.min(fields.length - 1, Math.floor((x.T - 2.55) / 0.3))
                fields.forEach(([k, v], i) => {
                    const fk = x.k(2.55 + i * 0.3, 0.3)
                    if (fk <= 0) return
                    const y = jy + 34 * U + i * 34 * U + 8 * U
                    if (i === hi && x.T < 2.55 + fields.length * 0.3 + 0.3) {
                        rr(c, 26 * U, y - 15 * U, w - 52 * U, 30 * U, 6 * U)
                        c.fillStyle = al(pal.accent, 0.18)
                        c.fill()
                        line(c, 26 * U, y - 13 * U, 26 * U, y + 13 * U, pal.accent, 3 * U)
                    }
                    const val = /^\d+(\.\d+)?$/.test(v) ? v : `"${v}"`
                    code(x, `"${k}": ${val}${i < fields.length - 1 ? ',' : ''}`, 54 * U, y, 17 * U, { a: fk })
                })
                code(x, '}', 36 * U, jy + 34 * U + fields.length * 34 * U + 6 * U, 17 * U)
            }
        }
        c.restore()
    }
}

// ── 应用商店上架页 ───────────────────────────────────────────────────

const appStore: MvArt = {
    id: 'app-store-listing',
    still: 4.6,
    uses: ['brand', 'accent', 'accent2', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'whoosh-soft', gain: -18 },
        { at: 2.9, sfx: 'mouse-click', gain: -12 },
        { at: 4.1, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const name = x.s('name') || x.brand
        const sub = x.s('sub') || '一句话说清你的产品'
        const W0 = 640
        const H0 = 640
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 26 * U)
            const mk = x.k(0.05, 0.5, backOut(1.8))
            c.save()
            about(c, 90 * U, 90 * U, lerp(0.5, 1, mk))
            markTile(x, 28 * U, 28 * U, 124 * U, { r: 30 * U })
            c.restore()
            text(c, name, 174 * U, 56 * U, { size: 32 * U, weight: 900, color: pal.ink, maxW: w - 200 * U })
            text(c, sub, 174 * U, 92 * U, { size: 17 * U, weight: 600, color: al(pal.ink, 0.55), maxW: w - 200 * U })
            // 按钮：获取 → 转圈下载 → 打开
            const press = Math.max(0, Math.sin(c01((x.T - 2.8) / 0.22) * Math.PI))
            const dl = x.k(3.0, 1.1, E.p2io)
            const done = x.T >= 4.1
            const bx = 174 * U
            const by = 130 * U
            c.save()
            about(c, bx + 50 * U, by, 1 - 0.1 * press)
            if (x.T >= 3.0 && !done) {
                c.beginPath()
                c.arc(bx + 20 * U, by, 18 * U, 0, Math.PI * 2)
                c.strokeStyle = faint(x, 0.15)
                c.lineWidth = 4 * U
                c.stroke()
                c.beginPath()
                c.arc(bx + 20 * U, by, 18 * U, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * dl)
                c.strokeStyle = pal.accent
                c.lineCap = 'round'
                c.stroke()
                rr(c, bx + 14 * U, by - 6 * U, 12 * U, 12 * U, 2 * U)
                c.fillStyle = pal.accent
                c.fill()
            } else {
                const bt = done ? x.s('done') : x.s('cta')
                const bk = done ? x.k(4.1, 0.35, backOut(2.4)) : 1
                about(c, bx + 50 * U, by, lerp(0.7, 1, bk))
                chip(x, bt, bx, by, { size: 18 * U, h: 38 * U, padX: 26 * U, bg: done ? pal.ok : pal.accent, fg: '#FFFFFF' })
            }
            c.restore()
            // 数据行：评分 · 分类 · 年龄
            const sy = 206 * U
            line(c, 28 * U, sy - 14 * U, w - 28 * U, sy - 14 * U, faint(x, 0.08), 1 * U)
            const rk = x.k(0.6, 1.0, E.p2)
            const rating = x.n('rating', 4.8) * rk
            const colW = (w - 56 * U) / 3
            const col = (i: number): number => 28 * U + colW * (i + 0.5)
            const lab = { size: 13 * U, weight: 700, color: al(pal.ink, 0.45), align: 'center' as const, maxW: colW - 12 * U }
            text(c, x.s('ratingsLabel', '{n} 个评分').split('{n}').join(x.s('ratings')), col(0), sy + 6 * U, lab)
            text(c, rating.toFixed(1), col(0), sy + 38 * U, { size: 30 * U, weight: 900, kind: 'num', color: pal.ink, align: 'center' })
            for (let i = 0; i < 5; i++) glyph(c, 'star', col(0) - 40 * U + i * 20 * U, sy + 66 * U, 15 * U, rating >= i + 0.5 ? al(pal.ink, 0.85) : faint(x, 0.18), { fill: true })
            text(c, x.s('catLabel', '分类'), col(1), sy + 6 * U, lab)
            text(c, x.s('category'), col(1), sy + 40 * U, { size: 24 * U, weight: 900, color: pal.ink, align: 'center', a: x.k(0.8, 0.4) })
            text(c, x.s('ageLabel', '年龄'), col(2), sy + 6 * U, lab)
            text(c, x.s('age'), col(2), sy + 38 * U, { size: 30 * U, weight: 900, kind: 'num', color: pal.ink, align: 'center', a: x.k(0.9, 0.4) })
            text(c, x.s('ageUnit', '岁以上'), col(2), sy + 66 * U, { ...lab, a: x.k(0.9, 0.4) })
            line(c, 28 * U + colW, sy - 4 * U, 28 * U + colW, sy + 74 * U, faint(x, 0.08), 1 * U)
            line(c, 28 * U + colW * 2, sy - 4 * U, 28 * U + colW * 2, sy + 74 * U, faint(x, 0.08), 1 * U)
            // 截图：从下面滑上来，慢慢往左移
            const shk = x.k(0.6, 0.6)
            const pan = x.k(1.2, 3.0, E.sine) * 60 * U
            c.save()
            c.beginPath()
            c.rect(14 * U, 300 * U, w - 28 * U, H0 * U - 314 * U)
            c.clip()
            c.globalAlpha *= shk
            c.translate(-pan, (1 - shk) * 60 * U)
            screen(x, 28 * U, 310 * U, w * 0.86, 300 * U, 1, { r: 16 * U })
            screen(x, 28 * U + w * 0.86 + 16 * U, 310 * U, w * 0.86, 300 * U, 2, { r: 16 * U })
            c.restore()
            const cur = cursorPath([[2.0, w * 0.8, H0 * U * 0.8], [2.8, bx + 46 * U, by + 8 * U, true], [3.7, w * 0.7, H0 * U * 0.6]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(2.0, 0.3) * (1 - x.k(3.6, 0.3)) })
        }
        c.restore()
    }
}

// ── 浮动浏览器窗口 ───────────────────────────────────────────────────

const browserWindow: MvArt = {
    id: 'browser-window',
    still: 4.2,
    uses: ['brand', 'accent', 'accent2', 'look'],
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'keyboard', gain: -18 },
        { at: 2.2, sfx: 'notify', gain: -20 },
        { at: 3.6, sfx: 'mouse-click', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const url = x.s('url') || domainOf(x)
        const W0 = 1200
        const H0 = 780
        c.save()
        if (stage(x, W0, H0, 0.02, { from: 0.85, dy: 60, rot: -0.03 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            const load = x.k(1.6, 0.7, E.p2io)
            const shown = x.k(2.2, 0.6, E.p2io)
            // 深色卡面：页面加载好后窗框换成深色；浅色卡面一直是亮窗框
            const light = shown <= 0.5 || !pal.dark
            pane(x, 0, 0, w, h, 22 * U, { tone: light ? 'light' : 'ink' })
            // 标签页
            const ink = light ? '#17161C' : pal.ink
                ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 28 * U + i * 22 * U, 28 * U, 7 * U, col))
            rr(c, 110 * U, 10 * U, 230 * U, 36 * U, 10 * U)
            c.fillStyle = light ? '#FFFFFF' : 'rgba(255,255,255,0.1)'
            c.fill()
            markTile(x, 122 * U, 18 * U, 20 * U, { r: 5 * U })
            text(c, x.brand, 152 * U, 28 * U, { size: 16 * U, weight: 700, color: ink, maxW: 170 * U })
            glyph(c, 'world', 368 * U, 28 * U, 15 * U, light ? 'rgba(23,22,28,0.4)' : al(pal.ink, 0.4))
            text(c, x.s('tab2'), 384 * U, 28 * U, { size: 16 * U, weight: 600, color: light ? 'rgba(23,22,28,0.45)' : al(pal.ink, 0.45), maxW: 160 * U })
            // 地址栏
            const ay = 70 * U
            rr(c, 110 * U, ay - 18 * U, w - 220 * U, 36 * U, 18 * U)
            c.fillStyle = light ? 'rgba(23,22,28,0.06)' : 'rgba(255,255,255,0.07)'
            c.fill()
            if (x.T < 1.3) {
                c.strokeStyle = pal.accent
                c.lineWidth = 2 * U
                c.stroke()
            }
            glyph(c, 'lock', 132 * U, ay, 14 * U, light ? 'rgba(23,22,28,0.5)' : al(pal.ink, 0.5))
            const us = typed(url, x.k(0.4, 0.8, E.lin))
            const uw = text(c, us, 150 * U, ay, { size: 17 * U, weight: 600, color: ink })
            if (x.T < 1.3) caret(x, 154 * U + uw, ay, 20 * U)
            circ(c, w - 60 * U, ay, 13 * U, pal.accent2)
            glyph(c, 'arrow-left', 50 * U, ay, 16 * U, light ? 'rgba(23,22,28,0.4)' : al(pal.ink, 0.4))
            glyph(c, 'arrow-right', 80 * U, ay, 15 * U, light ? 'rgba(23,22,28,0.4)' : al(pal.ink, 0.4))
            if (load > 0 && load < 1) line(c, 0, ay + 28 * U, w * load, ay + 28 * U, pal.accent, 3 * U)
            // 页面：先是空白骨架，再换成品牌界面
            const py = ay + 30 * U
            c.save()
            c.beginPath()
            c.roundRect(2 * U, py, w - 4 * U, h - py - 2 * U, [0, 0, 20 * U, 20 * U])
            c.clip()
            c.fillStyle = '#F4F3F1'
            c.fillRect(0, py, w, h - py)
            for (let i = 0; i < 4; i++) {
                rr(c, 30 * U, py + 40 * U + i * 40 * U, 120 * U, 14 * U, 7 * U)
                c.fillStyle = 'rgba(23,22,28,0.07)'
                c.fill()
            }
            rr(c, 190 * U, py + 40 * U, w - 230 * U, 200 * U, 14 * U)
            c.fill()
            rr(c, 190 * U, py + 270 * U, (w - 250 * U) / 2, 300 * U, 14 * U)
            c.fill()
            rr(c, 210 * U + (w - 250 * U) / 2, py + 270 * U, (w - 250 * U) / 2, 300 * U, 14 * U)
            c.fill()
            if (shown > 0) {
                c.globalAlpha *= shown
                screen(x, 0, py + (1 - shown) * 40 * U, w, h - py, Math.max(1, Math.round(x.n('screen', 1))))
            }
            c.restore()
            // 按钮：右上角，光标点下去
            if (shown > 0.5) {
                const press = Math.max(0, Math.sin(c01((x.T - 3.6) / 0.22) * Math.PI))
                const bx = w - 230 * U
                const by = py + 50 * U
                c.save()
                about(c, bx + 90 * U, by, (1 - 0.08 * press) * lerp(0.6, 1, x.k(2.7, 0.4, backOut(2))))
                chip(x, x.s('cta'), bx, by, { size: 20 * U, h: 46 * U, padX: 28 * U, bg: pal.accent, fg: '#FFFFFF', a: x.k(2.7, 0.3), icon: 'arrow-right' })
                c.restore()
                const cur = cursorPath([[2.7, w * 0.6, h * 0.8], [3.6, bx + 100 * U, by + 10 * U, true], [4.6, bx + 60 * U, by + 120 * U]], x.T)
                cursor(x, cur.x, cur.y, { size: 76, press: cur.press, a: x.k(2.7, 0.3) })
            }
        }
        c.restore()
    }
}

// ── 玻璃代码改动对比 ─────────────────────────────────────────────────

const codeDiff: MvArt = {
    id: 'code-diff',
    still: 4.0,
    uses: ['look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'swipe-text', gain: -18 },
        { at: 1.4, sfx: 'keyboard', gain: -18 },
        { at: 3.0, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const before = rows(x, 'before')
        const removed = rows(x, 'removed')
        const added = rows(x, 'added')
        const after = rows(x, 'after')
        const LH = 34
        const addAt = (i: number): number => 1.85 + i * 0.45
        const total = before.length + Math.max(removed.length, added.length) + after.length
        const W0 = 680
        const H0 = 52 + 18 + total * LH + 18
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const top = codeWin(x, w, H0 * U, x.s('file'))
            // 右上角：+N −M 和五个小方块
            const bk = x.k(3.3, 0.4, backOut(2))
            if (bk > 0) {
                const plus = Math.round(x.n('plus', 12))
                const minus = Math.round(x.n('minus', 4))
                c.save()
                c.globalAlpha *= c01(bk * 2)
                const ex = w - 24 * U
                for (let i = 4; i >= 0; i--) {
                    rr(c, ex - (5 - i) * 13 * U + 2 * U, 21 * U, 10 * U, 10 * U, 2 * U)
                    c.fillStyle = i < Math.round((5 * plus) / Math.max(1, plus + minus)) ? pal.ok : pal.bad
                    c.fill()
                }
                const mw = text(c, `−${minus}`, ex - 74 * U, 27 * U, { size: 16 * U, weight: 800, kind: 'mono', color: pal.bad, align: 'right' })
                text(c, `+${plus}`, ex - 82 * U - mw, 27 * U, { size: 16 * U, weight: 800, kind: 'mono', color: pal.ok, align: 'right' })
                c.restore()
            }
            let y = top + 18 * U
            let ln = 1
            const put = (s: string, h: number, kind: 0 | 1 | 2, a = 1, k = 1): void => {
                if (h <= 0.5) return
                c.save()
                c.beginPath()
                c.rect(0, y, w, h)
                c.clip()
                const cy = y + LH * U * 0.5
                if (kind) {
                    rr(c, 0, y, w * (kind === 2 ? c01(k * 3) : 1), h, 0)
                    c.fillStyle = kind === 1 ? al(pal.bad, 0.2) : al(pal.ok, 0.18)
                    c.fill()
                    line(c, 1.5 * U, y, 1.5 * U, y + h, kind === 1 ? pal.bad : pal.ok, 3 * U)
                }
                text(c, String(ln), 36 * U, cy, { size: 14 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.3), align: 'right' })
                if (kind) text(c, kind === 1 ? '−' : '+', 52 * U, cy, { size: 16 * U, weight: 800, kind: 'mono', color: kind === 1 ? pal.bad : pal.ok })
                const shown = kind === 2 ? typed(s, k) : s
                const tw = code(x, shown, 72 * U, cy, 16 * U, { a, color: kind === 1 ? al(syn(x).del, 0.9) : undefined })
                if (kind === 2 && k > 0 && k < 1) caret(x, 74 * U + tw, cy, 18 * U, pal.ok)
                c.restore()
                y += h
                ln++
            }
            before.forEach((s) => put(s, LH * U, 0))
            // 删掉的行：先标红，再收起来
            const hl = x.k(0.8, 0.3)
            const col = x.k(1.35, 0.4, E.p2io)
            removed.forEach((s) => put(s, LH * U * (1 - col), hl > 0 ? 1 : 0, 1 - col))
            // 新增的行：一行行撑开、打出来
            added.forEach((s, i) => {
                const open = x.k(addAt(i) - 0.15, 0.25, E.p2io)
                put(s, LH * U * open, 2, 1, x.k(addAt(i), 0.4, E.lin))
            })
            after.forEach((s) => put(s, LH * U, 0))
        }
        c.restore()
    }
}

// ── 玻璃部署上线 ─────────────────────────────────────────────────────

const deployLive: MvArt = {
    id: 'deploy-live',
    still: 3.8,
    uses: ['brand', 'accent', 'accent2', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'notify', gain: -20 },
        { at: 1.6, sfx: 'notify', gain: -20 },
        { at: 2.3, sfx: 'notify', gain: -20 },
        { at: 2.5, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const steps = x.list('steps').slice(0, 3)
        const times = x.list('times')
        const n = Math.max(1, steps.length)
        const okAt = (i: number): number => 0.9 + i * 0.7
        const liveAt = okAt(n - 1) + 0.2
        const live = x.T >= liveAt
        const W0 = 620
        const H0 = 560
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const lk = x.k(liveAt, 0.5)
            pane(x, 0, 0, w, H0 * U, 24 * U, { rim: lk * 0.9 })
            if (lk > 0) {
                rr(c, 0, 0, w, H0 * U, 24 * U)
                c.strokeStyle = al(pal.ok, 0.8 * lk)
                c.lineWidth = 2.5 * U
                c.stroke()
            }
            rr(c, 22 * U, 20 * U, 36 * U, 36 * U, 10 * U)
            c.fillStyle = al(pal.accent, 0.85)
            c.fill()
            glyph(c, 'cloud-upload', 40 * U, 38 * U, 20 * U, '#FFFFFF')
            text(c, x.s('project') || slugOf(x), 72 * U, 38 * U, { size: 24 * U, weight: 900, color: pal.ink })
            chip(x, x.s('env'), w - 22 * U, 38 * U, { size: 14 * U, align: 'right', dot: pal.ok, bg: faint(x, 0.08) })
            // 预览：上线前是灰色骨架，上线后换成品牌界面
            const px = 22 * U
            const py = 74 * U
            const pw = w - 44 * U
            const ph = 250 * U
            rr(c, px, py, pw, ph, 14 * U)
            c.fillStyle = well(x, 0.3)
            c.fill()
            for (let i = 0; i < 3; i++) {
                const sh = 0.05 + 0.04 * Math.sin(x.t * 5 - i)
                rr(c, px + 20 * U, py + 24 * U + i * 30 * U, pw * (0.6 - i * 0.12), 14 * U, 7 * U)
                c.fillStyle = faint(x, sh)
                c.fill()
            }
            rr(c, px + 20 * U, py + 120 * U, pw * 0.55, ph - 140 * U, 10 * U)
            c.fillStyle = faint(x, 0.05)
            c.fill()
            rr(c, px + pw * 0.62, py + 120 * U, pw * 0.34, ph - 140 * U, 10 * U)
            c.fill()
            if (lk > 0) {
                c.save()
                c.globalAlpha *= lk
                screen(x, px, py, pw, ph, Math.max(1, Math.round(x.n('screen', 2))), { r: 14 * U })
                c.restore()
                // 扫过一道绿光
                const sw = x.k(liveAt, 0.6, E.p2io)
                if (sw < 1) line(c, px, py + ph * sw, px + pw, py + ph * sw, pal.ok, 3 * U)
            }
            // 流水线
            const ly = 380 * U
            const sx = (i: number): number => 70 * U + (i * (w - 140 * U)) / Math.max(1, n - 1)
            for (let i = 0; i < n - 1; i++) {
                line(c, sx(i) + 22 * U, ly, sx(i + 1) - 22 * U, ly, faint(x, 0.12), 3 * U)
                const fk = x.k(okAt(i), 0.5, E.p2io)
                if (fk > 0) line(c, sx(i) + 22 * U, ly, lerp(sx(i) + 22 * U, sx(i + 1) - 22 * U, fk), ly, pal.ok, 3 * U)
            }
            steps.forEach((s, i) => {
                const cx = sx(i)
                const ok = x.T >= okAt(i)
                const run = x.T >= (i === 0 ? 0.3 : okAt(i - 1))
                if (ok) okDot(x, cx, ly, 17 * U, x.k(okAt(i), 0.35))
                else {
                    c.beginPath()
                    c.arc(cx, ly, 15 * U, 0, Math.PI * 2)
                    c.strokeStyle = faint(x, 0.2)
                    c.lineWidth = 2.5 * U
                    c.stroke()
                    if (run) spin(x, cx, ly, 15 * U, pal.warn)
                }
                text(c, s, cx, ly + 40 * U, { size: 19 * U, weight: 800, color: run ? pal.ink : al(pal.ink, 0.5), align: 'center' })
                if (ok) text(c, times[i] ?? '', cx, ly + 66 * U, { size: 14 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.5), align: 'center' })
            })
            // 网址栏 + 状态
            const uy = H0 * U - 50 * U
            rr(c, 22 * U, uy - 24 * U, w - 44 * U, 48 * U, 12 * U)
            c.fillStyle = live ? al(pal.ok, 0.1) : well(x, 0.25)
            c.fill()
            if (live) {
                c.strokeStyle = al(pal.ok, 0.7 * lk)
                c.lineWidth = 2 * U
                c.stroke()
            }
            circ(c, 44 * U, uy, 5 * U, live ? pal.ok : pal.warn)
            text(c, `https://${x.s('url') || domainOf(x)}`, 60 * U, uy, { size: 16 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.75), maxW: w - 260 * U })
            const st = live ? x.s('live') : x.s('working')
            c.save()
            about(c, w - 90 * U, uy, live ? lerp(0.6, 1, x.k(liveAt, 0.35, backOut(2.4))) : 1)
            chip(x, st, w - 34 * U, uy, { size: 15 * U, align: 'right', icon: live ? 'check' : undefined, bg: live ? pal.ok : al(pal.warn, 0.9), fg: live ? '#FFFFFF' : '#17161C' })
            c.restore()
        }
        c.restore()
    }
}

// ── 域名搜索抢注 ─────────────────────────────────────────────────────

const domainSearch: MvArt = {
    id: 'domain-search',
    still: 4.2,
    uses: [['brand', [{ key: 'name', is: [''] }]], 'accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.3, sfx: 'keyboard', gain: -18 },
        { at: 1.5, sfx: 'mouse-click', gain: -14 },
        { at: 1.9, sfx: 'notify', gain: -16 },
        { at: 3.05, sfx: 'mouse-click', gain: -12 },
        { at: 3.15, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const full = x.s('name') || domainOf(x)
        const dot = full.indexOf('.')
        const base = dot > 0 ? full.slice(0, dot) : full
        const alts = x.list('alts').slice(0, 2).map((a) => {
            const i = a.indexOf(':')
            return [i < 0 ? a : a.slice(0, i), i < 0 ? '' : a.slice(i + 1)]
        })
        const W0 = 620
        const H0 = 330 + alts.length * 56
        const resAt = 1.9
        const addAt = 3.15
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 22 * U, { tone: win(x) })
                ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 24 * U + i * 18 * U, 26 * U, 6 * U, col))
            text(c, x.s('title', '域名'), 90 * U, 26 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.6), maxW: w - 160 * U })
            // 购物车（加入后多一个绿点）
            glyph(c, 'shopping-cart', w - 34 * U, 26 * U, 20 * U, al(pal.ink, 0.7))
            const ck = x.k(addAt + 0.1, 0.35, backOut(2.6))
            if (ck > 0) {
                c.save()
                about(c, w - 24 * U, 18 * U, ck)
                circ(c, w - 24 * U, 18 * U, 8 * U, pal.ok)
                text(c, '1', w - 24 * U, 18 * U, { size: 11 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
            }
            // 搜索框 + 按钮
            const sy = 82 * U
            rr(c, 20 * U, sy - 24 * U, w - 170 * U, 48 * U, 12 * U)
            c.fillStyle = faint(x, 0.06)
            c.fill()
            if (x.T < resAt) {
                c.strokeStyle = pal.accent
                c.lineWidth = 2 * U
                c.stroke()
            }
            glyph(c, 'world', 44 * U, sy, 17 * U, al(pal.ink, 0.6))
            const s = typed(full, x.k(0.3, 1.0, E.lin))
            const tw = text(c, s, 64 * U, sy, { size: 21 * U, weight: 800, color: pal.ink })
            if (x.T < 1.6) caret(x, 68 * U + tw, sy, 22 * U)
            const press = Math.max(0, Math.sin(c01((x.T - 1.5) / 0.22) * Math.PI))
            c.save()
            about(c, w - 85 * U, sy, 1 - 0.08 * press)
            rr(c, w - 140 * U, sy - 24 * U, 120 * U, 48 * U, 12 * U)
            c.fillStyle = pal.accent
            c.fill()
            text(c, x.s('search', '搜索'), w - 80 * U, sy, { size: 19 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: 104 * U })
            c.restore()
            // 结果卡：可注册
            const rk = x.k(resAt, 0.45, backOut(1.6))
            if (rk > 0) {
                const ry = 130 * U
                const rh = 124 * U
                c.save()
                c.globalAlpha *= c01(rk * 2)
                about(c, w / 2, ry + rh / 2, lerp(0.92, 1, rk))
                rr(c, 20 * U, ry, w - 40 * U, rh, 14 * U)
                c.fillStyle = al(pal.ok, 0.1)
                c.fill()
                c.strokeStyle = al(pal.ok, 0.75)
                c.lineWidth = 2 * U
                c.stroke()
                text(c, full, 42 * U, ry + 38 * U, { size: 28 * U, weight: 900, color: pal.ink, maxW: w - 100 * U })
                chip(x, x.s('status'), 42 * U, ry + 88 * U, { size: 14 * U, icon: 'check', bg: al(pal.ok, 0.2), fg: pal.ok })
                const done = x.T >= addAt
                const bt = done ? x.s('added') : x.s('cta')
                const bw = measure(c, bt, { size: 16 * U, weight: 900 }) + (done ? 64 : 40) * U
                const bx = w - 40 * U - bw
                const bp = Math.max(0, Math.sin(c01((x.T - addAt + 0.1) / 0.22) * Math.PI))
                c.save()
                about(c, bx + bw / 2, ry + 88 * U, 1 - 0.08 * bp)
                rr(c, bx, ry + 68 * U, bw, 40 * U, 20 * U)
                c.fillStyle = done ? pal.ok : pal.accent
                c.fill()
                if (done) glyph(c, 'check', bx + 24 * U, ry + 88 * U, 16 * U, '#FFFFFF', { lw: 3 })
                text(c, bt, bx + (done ? 42 : 20) * U, ry + 88 * U, { size: 16 * U, weight: 900, color: '#FFFFFF' })
                c.restore()
                const per = x.s('per')
                const pw = text(c, per, bx - 14 * U, ry + 92 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.5), align: 'right' })
                text(c, x.s('price'), bx - 18 * U - pw, ry + 88 * U, { size: 26 * U, weight: 900, kind: 'num', color: pal.ink, align: 'right' })
                c.restore()
                if (done) {
                    // 加入购物车的一下：小绿点从按钮飞到右上角
                    const fk = x.k(addAt, 0.4, E.p2i)
                    if (fk < 1) glowAt(c, lerp(bx + bw / 2, w - 30 * U, fk), lerp(ry + 88 * U, 22 * U, fk), 14 * U, pal.ok, 1)
                }
                const cur = cursorPath([[1.2, w * 0.5, sy + 60 * U], [1.5, w - 80 * U, sy + 10 * U, true], [2.0, w * 0.6, ry + 200 * U], [addAt - 0.1, bx + bw * 0.6, ry + 96 * U, true], [3.8, w * 0.8, ry + 220 * U]], x.T)
                cursor(x, cur.x, cur.y, { press: cur.press, a: 1 - x.k(3.6, 0.3) })
            }
            // 其他后缀
            alts.forEach(([tld, v], i) => {
                const ak = x.k(resAt + 0.3 + i * 0.12, 0.35)
                if (ak <= 0) return
                const y = 290 * U + i * 56 * U
                c.save()
                c.globalAlpha *= ak
                c.translate(0, (1 - ak) * 12 * U)
                line(c, 30 * U, y - 28 * U, w - 30 * U, y - 28 * U, faint(x, 0.07), 1 * U)
                const taken = /^(taken|已被注册|已注册)$/i.test(v)
                text(c, `${base}.${tld}`, 42 * U, y, { size: 19 * U, weight: 800, color: taken ? al(pal.ink, 0.45) : al(pal.ink, 0.85) })
                text(c, taken ? v : `${v}${x.s('per')}`, w - 42 * U, y, { size: 17 * U, weight: 700, color: al(pal.ink, taken ? 0.4 : 0.7), align: 'right', maxW: w * 0.4 })
                c.restore()
            })
            if (x.T < 1.9) {
                const cur = cursorPath([[0.1, w * 0.4, sy + 80 * U], [1.2, w * 0.5, sy + 60 * U], [1.5, w - 80 * U, sy + 10 * U, true], [1.9, w * 0.6, sy + 200 * U]], x.T)
                cursor(x, cur.x, cur.y, { a: x.k(0.1, 0.3) })
            }
        }
        c.restore()
    }
}

// ── 玻璃报错一键修复 ─────────────────────────────────────────────────

const errorToFix: MvArt = {
    id: 'error-to-fix',
    still: 4.4,
    uses: ['accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'error', gain: -14 },
        { at: 2.4, sfx: 'keyboard', gain: -18 },
        { at: 3.6, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const lines = rows(x, 'code').slice(0, 9)
        const bug = Math.min(lines.length - 1, Math.max(0, Math.round(x.n('bug', 4)) - 1))
        const fix = x.s('fix')
        const LH = 36
        const W0 = 660
        const toastH = 70
        const H0 = toastH + 30 + 52 + 20 + lines.length * LH + 20
        const errAt = 1.0
        const delAt = 2.3
        const fixAt = 2.65
        const okAt = 3.6
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const wy = (toastH + 30) * U
            c.save()
            c.translate(0, wy)
            const top = codeWin(x, w, H0 * U - wy, x.s('file'))
            const ok = x.T >= okAt
            lines.forEach((s, i) => {
                const y = top + 20 * U + i * LH * U
                const cy = y + LH * U * 0.5
                const isBug = i === bug
                if (isBug && x.T >= errAt) {
                    const k = ok ? x.k(okAt, 0.3) : x.k(errAt, 0.25)
                    rr(c, 0, y, w * (ok ? 1 : k), LH * U, 0)
                    c.fillStyle = ok ? al(pal.ok, 0.18 * k) : al(pal.bad, 0.2)
                    c.fill()
                    line(c, 1.5 * U, y, 1.5 * U, y + LH * U, ok ? pal.ok : pal.bad, 3 * U)
                    circ(c, 16 * U, cy, 4 * U, ok ? pal.ok : pal.bad)
                }
                text(c, String(i + 1), 44 * U, cy, { size: 14 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.3), align: 'right' })
                if (!isBug) {
                    code(x, s, 66 * U, cy, 16 * U)
                    return
                }
                // 出错行：先删掉原来的，再打出修好的
                let shown = s
                if (x.T >= delAt) shown = x.T < fixAt ? typed(s, 1 - x.k(delAt, fixAt - delAt, E.lin)) : typed(fix, x.k(fixAt, 0.75, E.lin))
                const tw = code(x, shown, 66 * U, cy, 16 * U)
                if (x.T >= delAt && x.T < okAt) caret(x, 68 * U + tw, cy, 20 * U, pal.ink)
                if (x.T >= errAt && x.T < delAt) {
                    // 红色波浪下划线
                    const uw = measure(c, s, { size: 16 * U, weight: 600, kind: 'mono' })
                    c.beginPath()
                    for (let q = 0; q <= uw * x.k(errAt, 0.3); q += 2 * U) {
                        const qy = cy + 13 * U + Math.sin(q / (3 * U)) * 2 * U
                        if (q === 0) c.moveTo(66 * U + q, qy)
                        else c.lineTo(66 * U + q, qy)
                    }
                    c.strokeStyle = pal.bad
                    c.lineWidth = 1.6 * U
                    c.stroke()
                }
            })
            c.restore()
            // 提示：报错（红）→ 已修复（绿）
            const tk = x.k(errAt + 0.05, 0.4, backOut(1.8))
            if (tk > 0) {
                const flip = x.k(okAt, 0.4, E.p2io)
                const tw = 340 * U
                const tx = w - tw - 10 * U
                const ty = 6 * U
                c.save()
                about(c, tx + tw / 2, ty + toastH * U, lerp(0.6, 1, tk) * (1 + 0.06 * Math.sin(Math.PI * flip)))
                c.globalAlpha *= c01(tk * 2)
                const col = flip > 0.5 ? pal.ok : pal.bad
                glowAt(c, tx + tw / 2, ty + toastH * U / 2, 160 * U, col, 0.35)
                rr(c, tx, ty, tw, toastH * U, 14 * U)
                c.fillStyle = pal.dark ? (flip > 0.5 ? '#0F2A1C' : '#2A1214') : flip > 0.5 ? '#E9F8EF' : '#FDECEC'
                c.fill()
                c.strokeStyle = al(col, 0.8)
                c.lineWidth = 2 * U
                c.stroke()
                if (flip > 0.5) okDot(x, tx + 34 * U, ty + toastH * U / 2, 15 * U, x.k(okAt + 0.2, 0.35))
                else {
                    circ(c, tx + 34 * U, ty + toastH * U / 2, 15 * U, pal.bad)
                    text(c, '!', tx + 34 * U, ty + toastH * U / 2, { size: 20 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                }
                text(c, flip > 0.5 ? x.s('fixed') : x.s('error'), tx + 62 * U, ty + 24 * U, { size: 20 * U, weight: 900, color: col, maxW: tw - 80 * U })
                text(c, flip > 0.5 ? x.s('fixedNote') : x.s('message'), tx + 62 * U, ty + 50 * U, { size: 15 * U, weight: 700, color: al(pal.ink, 0.7), maxW: tw - 80 * U })
                c.restore()
            }
            // 修复时的小火花
            const sp = x.k(delAt - 0.3, 0.3) * (1 - x.k(okAt, 0.3))
            if (sp > 0) {
                const by = wy + 52 * U + 20 * U + bug * LH * U + LH * U * 0.5
                glyph(c, 'sparkles', w - 60 * U, by, 22 * U, al(pal.accent, sp), { fill: true })
            }
        }
        c.restore()
    }
}

// ── 浏览器插件弹窗 ───────────────────────────────────────────────────

const extensionPopup: MvArt = {
    id: 'extension-popup',
    still: 4.6,
    uses: ['brand', 'accent', 'accent2', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.7, sfx: 'mouse-click', gain: -12 },
        { at: 1.8, sfx: 'popup', gain: -16 },
        { at: 2.75, sfx: 'mouse-click', gain: -12 },
        { at: 2.85, sfx: 'data', gain: -20 },
        { at: 4.0, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const W0 = 660
        const H0 = 460
        const openAt = 1.8
        const runAt = 2.8
        const doneAt = 4.0
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            pane(x, 0, 0, w, h, 20 * U, { tone: win(x) })
                ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 24 * U + i * 18 * U, 26 * U, 6 * U, col))
            rr(c, 92 * U, 12 * U, w - 210 * U, 28 * U, 14 * U)
            c.fillStyle = faint(x, 0.07)
            c.fill()
            glyph(c, 'lock', 110 * U, 26 * U, 12 * U, al(pal.ink, 0.5))
            text(c, x.s('url'), 124 * U, 26 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.6), maxW: w - 260 * U })
            // 工具栏上的插件图标
            const ix = w - 74 * U
            const ip = Math.max(0, Math.sin(c01((x.T - 1.65) / 0.22) * Math.PI))
            c.save()
            about(c, ix, 26 * U, 1 - 0.15 * ip)
            if (x.T >= openAt) {
                rr(c, ix - 16 * U, 10 * U, 32 * U, 32 * U, 8 * U)
                c.fillStyle = al(pal.accent, 0.25)
                c.fill()
            }
            markTile(x, ix - 11 * U, 15 * U, 22 * U, { r: 6 * U })
            c.restore()
            circ(c, w - 34 * U, 26 * U, 11 * U, pal.accent2)
            // 网页：文章骨架，运行时有一道光一行行扫过
            const py = 52 * U
            const scan = x.T >= runAt && x.T < doneAt ? (x.T - runAt) / (doneAt - runAt) : -1
            for (let i = 0; i < 9; i++) {
                const y = py + 30 * U + i * 40 * U
                const lw = (w - 60 * U) * (i === 0 ? 0.55 : i % 4 === 3 ? 0.5 : 0.9)
                const hot = scan >= 0 && Math.abs(scan * 9 - i) < 1
                rr(c, 30 * U, y, lw, i === 0 ? 22 * U : 12 * U, 6 * U)
                c.fillStyle = hot ? al(pal.accent, 0.5) : x.T >= doneAt && i > 0 && i % 2 === 1 ? al(pal.ok, 0.22) : faint(x, 0.07)
                c.fill()
            }
            // 弹窗
            const ok = x.k(openAt, 0.4, backOut(1.5))
            if (ok > 0) {
                const pw = 380 * U
                const ph = (x.T >= doneAt + 0.2 && x.s('result') ? 232 : 196) * U
                const pxx = w - pw - 30 * U
                const pyy = 50 * U
                c.save()
                c.globalAlpha *= c01(ok * 2)
                about(c, pxx + pw - 30 * U, pyy, lerp(0.85, 1, ok))
                pane(x, pxx, pyy, pw, ph, 18 * U, { shadow: 1.2 })
                markTile(x, pxx + 20 * U, pyy + 20 * U, 50 * U, { r: 13 * U })
                text(c, x.brand, pxx + 84 * U, pyy + 36 * U, { size: 21 * U, weight: 900, color: pal.ink, maxW: pw - 100 * U })
                text(c, x.s('desc'), pxx + 84 * U, pyy + 60 * U, { size: 14 * U, weight: 600, color: al(pal.ink, 0.55), maxW: pw - 100 * U })
                const by = pyy + 100 * U
                const bh = 60 * U
                const run = x.T >= runAt && x.T < doneAt
                const done = x.T >= doneAt
                const bp = Math.max(0, Math.sin(c01((x.T - runAt + 0.1) / 0.22) * Math.PI))
                c.save()
                about(c, pxx + pw / 2, by + bh / 2, (1 - 0.05 * bp) * (done ? lerp(0.9, 1, x.k(doneAt, 0.35, backOut(2.4))) : 1))
                rr(c, pxx + 20 * U, by, pw - 40 * U, bh, 14 * U)
                c.fillStyle = done ? pal.ok : pal.accent
                c.fill()
                if (run) {
                    c.save()
                    c.clip()
                    c.fillStyle = 'rgba(255,255,255,0.18)'
                    c.fillRect(pxx + 20 * U, by, (pw - 40 * U) * x.k(runAt, doneAt - runAt, E.lin), bh)
                    c.restore()
                }
                const bt = done ? x.s('done') : run ? x.s('working') : x.s('action')
                const bw = measure(c, bt, { size: 20 * U, weight: 900 })
                const cx = pxx + pw / 2 + 14 * U
                if (run) spin(x, cx - bw / 2 - 20 * U, by + bh / 2, 9 * U, '#FFFFFF')
                else glyph(c, done ? 'check' : 'sparkles', cx - bw / 2 - 20 * U, by + bh / 2, 20 * U, '#FFFFFF', { lw: 2.6 })
                text(c, bt, cx, by + bh / 2, { size: 20 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
                const rk = x.k(doneAt + 0.2, 0.35)
                if (rk > 0 && x.s('result')) {
                    circ(c, pxx + 30 * U, by + bh + 34 * U, 5 * U, al(pal.ok, rk))
                    text(c, x.s('result'), pxx + 44 * U, by + bh + 34 * U, { size: 16 * U, weight: 700, color: al(pal.ink, 0.8 * rk), maxW: pw - 70 * U })
                }
                c.restore()
            }
            // 点完按钮往右下让开（停在卡里：光标身子约 56U 高）
            const cur = cursorPath([[0.05, w * 0.5, h * 0.7], [1.65, ix + 4 * U, 30 * U, true], [2.3, w - 240 * U, 210 * U], [runAt - 0.1, w - 210 * U, 186 * U, true], [3.3, w - 150 * U, h - 110 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.05, 0.25) * (1 - x.k(3.5, 0.3)) })
        }
        c.restore()
    }
}

// ── 玻璃提交记录图 ───────────────────────────────────────────────────

/** 八条提交的分支走向（最新在前）：0 = 主干，1 / 2 = 两条功能分支；MERGE 是合并进主干的那一条来自哪条分支 */
const GIT_LANE = [0, 2, 0, 1, 2, 0, 1, 0]
const GIT_MERGE: Record<number, number> = { 0: 2, 2: 1 }
const gitGraph: MvArt = {
    id: 'git-graph',
    still: 3.8,
    uses: ['accent', 'accent2', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.4, sfx: 'tick', gain: -20 },
        { at: 1.2, sfx: 'tick', gain: -20 },
        { at: 2.0, sfx: 'tick', gain: -20 },
        { at: 3.15, sfx: 'stamp', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const msgs = plist(x, 'commits').slice(0, 8)
        const n = msgs.length
        if (!n) return
        // 只有不到 8 条时取走向表的尾部（保证最老的一条在主干）
        const lane = GIT_LANE.slice(8 - n)
        const off = 8 - n
        const RH = 52
        const W0 = 580
        const H0 = 60 + n * RH + 20
        const at = (i: number): number => 0.3 + (n - 1 - i) * 0.33
        const tagAt = at(0) + 0.5
        const laneCol = [al(pal.ink, 0.9), pal.accent, pal.accent2]
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 20 * U, { tone: win(x) })
            glyph(c, 'git-branch', 30 * U, 30 * U, 18 * U, pal.accent)
            text(c, x.s('title'), 48 * U, 30 * U, { size: 19 * U, weight: 800, kind: 'mono', color: pal.ink })
            text(c, x.s('count', '{n} 次提交').split('{n}').join(String(n)), w - 24 * U, 30 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.5), align: 'right', maxW: w * 0.4 })
            const cy = (i: number): number => (60 + i * RH + RH / 2) * U
            const lx = (l: number): number => (36 + l * 24) * U
            const seg = (i0: number, l0: number, i1: number, l1: number, k: number, col: string): void => {
                // 从较老的 i0（下）连到较新的 i1（上），换道时用一段 S 弯
                if (k <= 0) return
                const x0 = lx(l0)
                const y0 = cy(i0)
                const x1 = lx(l1)
                const y1 = cy(i1)
                c.save()
                c.beginPath()
                c.rect(0, lerp(y0, y1, k) - 2 * U, w, y0 - lerp(y0, y1, k) + 4 * U)
                c.clip()
                c.beginPath()
                c.moveTo(x0, y0)
                if (x0 === x1) c.lineTo(x1, y1)
                else {
                    const ym = y0 - RH * U * 0.9
                    c.bezierCurveTo(x0, ym, x1, y0 - RH * U * 0.1, x1, Math.max(y1, ym))
                    c.lineTo(x1, y1)
                }
                c.strokeStyle = col
                c.lineWidth = 3 * U
                c.stroke()
                c.restore()
            }
            for (let i = n - 1; i >= 0; i--) {
                const l = lane[i]
                // 同一条道上更老的那一条（没有就从主干分出来）
                let p = -1
                for (let j = i + 1; j < n; j++) if (lane[j] === l) {
                    p = j
                    break
                }
                const lk = x.k(at(i) - 0.22, 0.24, E.p2io)
                if (p >= 0) seg(p, l, i, l, lk, laneCol[l])
                else if (l > 0) {
                    let m = -1
                    for (let j = i + 1; j < n; j++) if (lane[j] === 0) {
                        m = j
                        break
                    }
                    if (m >= 0) seg(m, 0, i, l, lk, laneCol[l])
                }
                const ml = GIT_MERGE[i + off]
                if (ml !== undefined && l === 0) {
                    let m = -1
                    for (let j = i + 1; j < n; j++) if (lane[j] === ml) {
                        m = j
                        break
                    }
                    if (m >= 0) seg(m, ml, i, 0, lk, laneCol[ml])
                }
            }
            msgs.forEach((m, i) => {
                const k = x.k(at(i), 0.35, backOut(2))
                if (k <= 0) return
                const l = lane[i]
                const y = cy(i)
                const head = i === 0 && x.T >= tagAt
                if (head) {
                    rr(c, 10 * U, y - RH * U * 0.42, w - 20 * U, RH * U * 0.84, 10 * U)
                    c.fillStyle = al(pal.accent, 0.12 * x.k(tagAt, 0.3))
                    c.fill()
                }
                c.save()
                about(c, lx(l), y, k)
                circ(c, lx(l), y, 9 * U, winBg(x))
                c.beginPath()
                c.arc(lx(l), y, 8 * U, 0, Math.PI * 2)
                c.strokeStyle = laneCol[l]
                c.lineWidth = 3 * U
                c.stroke()
                if (GIT_MERGE[i + off] !== undefined) circ(c, lx(l), y, 3.5 * U, laneCol[l])
                c.restore()
                c.save()
                c.globalAlpha *= c01(k * 2)
                text(c, m, 120 * U, y, { size: 22 * U, weight: 800, color: pal.ink, maxW: w - 280 * U })
                const hash = ((i + 3) * 2654435761 >>> 0).toString(16).slice(0, 7)
                text(c, hash, w - 24 * U, y, { size: 14 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.4), align: 'right' })
                c.restore()
            })
            // 最新提交上砸一个标签
            const tk = x.k(tagAt, 0.45, backOut(2.6))
            if (tk > 0) {
                const y = cy(0)
                c.save()
                about(c, w - 140 * U, y, lerp(1.8, 1, c01(tk)), (1 - c01(tk)) * -0.2)
                c.globalAlpha *= c01(tk * 3)
                chip(x, x.s('tag'), w - 110 * U, y, { size: 15 * U, align: 'right', icon: 'tag', bg: pal.accent, fg: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃问题单被提交关闭 ─────────────────────────────────────────────

const issueClose: MvArt = {
    id: 'issue-close',
    still: 3.4,
    uses: ['accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'message-in', gain: -18 },
        { at: 1.6, sfx: 'whoosh-soft', gain: -18 },
        { at: 2.4, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const W0 = 620
        const H0 = 400
        const closeAt = 2.4
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const closed = x.T >= closeAt
            const ck = x.k(closeAt, 0.4, backOut(2.2))
            pane(x, 0, 0, w, H0 * U, 22 * U)
            // 标题行：状态图标 + 标题 + 编号
            c.save()
            about(c, 40 * U, 40 * U, closed ? lerp(0.6, 1, ck) : 1)
            if (closed) okDot(x, 40 * U, 40 * U, 16 * U, 1, pal.ok)
            else {
                circ(c, 40 * U, 40 * U, 16 * U, al(pal.ok, 0.2))
                c.beginPath()
                c.arc(40 * U, 40 * U, 11 * U, 0, Math.PI * 2)
                c.strokeStyle = pal.ok
                c.lineWidth = 2.5 * U
                c.stroke()
                circ(c, 40 * U, 40 * U, 3.5 * U, pal.ok)
            }
            c.restore()
            const tw = text(c, x.s('title'), 70 * U, 40 * U, { size: 24 * U, weight: 900, color: pal.ink, maxW: w - 180 * U })
            text(c, `#${x.s('number')}`, 80 * U + tw, 40 * U, { size: 22 * U, weight: 700, color: al(pal.ink, 0.45) })
            const sw = chip(x, closed ? x.s('closed') : x.s('open', '进行中'), 26 * U, 84 * U, { size: 14 * U, icon: closed ? 'check' : 'circle-dot', bg: closed ? pal.ok : pal.ok, fg: '#FFFFFF' })
            chip(x, x.s('label'), 38 * U + sw, 84 * U, { size: 13 * U, bg: al(pal.bad, 0.25), fg: syn(x).del })
            // 时间线
            const tx = 44 * U
            const tl = x.k(0.6, 1.8, E.p2io)
            const dotBg = pal.dark ? '#2A2932' : '#ECEAF0'
            line(c, tx, 120 * U, tx, lerp(120 * U, 350 * U, tl), faint(x, 0.12), 2 * U)
            const ek = x.k(0.9, 0.4)
            if (ek > 0) {
                c.save()
                c.globalAlpha *= ek
                c.translate(0, (1 - ek) * 12 * U)
                circ(c, tx, 148 * U, 14 * U, dotBg)
                glyph(c, 'user', tx, 148 * U, 14 * U, al(pal.ink, 0.7))
                rr(c, 72 * U, 126 * U, w - 98 * U, 46 * U, 10 * U)
                c.fillStyle = faint(x, 0.06)
                c.fill()
                text(c, x.s('comment'), 88 * U, 149 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.85), maxW: w - 130 * U })
                c.restore()
            }
            const mk = x.k(1.6, 0.45)
            if (mk > 0) {
                c.save()
                c.globalAlpha *= mk
                c.translate((1 - mk) * 30 * U, 0)
                circ(c, tx, 214 * U, 14 * U, dotBg)
                glyph(c, 'git-branch', tx, 214 * U, 15 * U, al(pal.ink, 0.8))
                text(c, x.s('commit'), 72 * U, 206 * U, { size: 19 * U, weight: 800, color: pal.ink, maxW: w - 110 * U })
                const hw = chip(x, x.s('hash'), 72 * U, 238 * U, { size: 13 * U, bg: faint(x, 0.08), fg: al(pal.ink, 0.7) })
                chip(x, `${x.s('verb')} #${x.s('number')}`, 82 * U + hw, 238 * U, { size: 13 * U, bg: pal.dark ? al(pal.accent, 0.3) : pal.accent, fg: '#FFFFFF', a: x.k(2.0, 0.3) })
                c.restore()
            }
            if (ck > 0) {
                const y = 300 * U
                c.save()
                c.globalAlpha *= c01(ck * 2)
                okDot(x, tx, y, 14 * U, ck, pal.ok)
                text(c, x.s('note'), 72 * U, y, { size: 19 * U, weight: 800, color: pal.ok })
                c.restore()
            }
            if (closed) {
                const sk = x.k(closeAt, 0.6)
                if (sk < 1) {
                    c.beginPath()
                    c.arc(40 * U, 40 * U, lerp(16, 60, sk) * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.ok, 1 - sk)
                    c.lineWidth = 2.5 * U
                    c.stroke()
                }
            }
        }
        c.restore()
    }
}

// ── 日志筛选揪出报错 ─────────────────────────────────────────────────

/** 筛选前混在一起的普通日志（级别 0 信息 / 1 警告） */
const LOG_FILL: Array<[number, string]> = [
    [1, '重试第 2 次，共 3 次'], [0, 'GET /api/videos 200 31ms'], [0, '邮件批量发送：48 封'], [0, '健康检查 200 2ms'],
    [1, '慢查询 820ms'], [0, '会话已刷新'], [0, '队列清空：14 个任务'], [1, '内存占用 81%'], [0, '收到回调'], [0, 'GET /assets/app.js 304']
]
/** 级别标签的默认字（levels 参数少给时补上） */
const LOG_LEVELS = ['信息', '警告', '错误']
const logFilter: MvArt = {
    id: 'log-filter',
    still: 4.8,
    uses: [['brand', [{ key: 'source', is: [''] }]], 'accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.1, sfx: 'keyboard', gain: -18 },
        { at: 2.8, sfx: 'swipe', gain: -16 },
        { at: 4.1, sfx: 'whoosh-up', gain: -16 },
        { at: 4.2, sfx: 'error', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const errs = plist(x, 'errors').slice(0, 3)
        const pick = Math.min(errs.length - 1, Math.max(0, Math.round(x.n('pick', 1)) - 1))
        const lvNames = x.list('levels', LOG_LEVELS.join(','))
        // 混排：报错穿插在普通日志里
        const all: Array<{ lv: number; s: string; e: number }> = []
        let fi = 0
        for (let i = 0; i < 12; i++) {
            const ei = [3, 7, 10].indexOf(i)
            if (ei >= 0 && ei < errs.length) all.push({ lv: 2, s: errs[ei], e: ei })
            else {
                const f = LOG_FILL[fi++ % LOG_FILL.length]
                all.push({ lv: f[0], s: f[1], e: -1 })
            }
        }
        const LH = 34
        const filtAt = 2.8
        const popAt = 4.1
        const fk = x.k(filtAt, 0.6, E.p2io)
        const W0 = 640
        const H0 = 52 + 64 + 12 * LH + 16
        // centre = on：筛选收起时卡片在区域里保持上下居中；off：顶边不动，往上收
        const mid = x.s('centre', 'off') === 'on'
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: mid ? 0.5 : 0 }) > 0) {
            const w = W0 * U
            // 卡片高度跟着筛选收起来
            const rowsH = lerp(12 * LH, errs.length * LH + (x.T >= popAt ? 30 : 0) * x.k(popAt, 0.3), fk)
            const h = (52 + 64 + rowsH + 16) * U
            if (mid) c.translate(0, (H0 * U - h) / 2)
            pane(x, 0, 0, w, h, 18 * U, { tone: win(x), rim: x.k(popAt, 0.3) * 0.6 })
                ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 24 * U + i * 18 * U, 26 * U, 6 * U, col))
            const logs = x.s('logs', '日志')
            text(c, `${x.s('source') || slugOf(x)}${logs ? ` / ${logs}` : ''}`, w / 2, 26 * U, { size: 15 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.6), align: 'center', maxW: w - 260 * U })
            const live = x.s('live', '实时')
            if (live) chip(x, live, w - 20 * U, 26 * U, { size: 12 * U, align: 'right', dot: pal.ok, bg: al(pal.ok, 0.14), fg: pal.ok, maxW: 110 * U })
            // 筛选框
            const qy = 52 * U + 30 * U
            rr(c, 16 * U, qy - 20 * U, w - 32 * U, 40 * U, 10 * U)
            c.fillStyle = faint(x, 0.05)
            c.fill()
            if (x.T >= 1.0) {
                c.strokeStyle = al(pal.accent, 0.8)
                c.lineWidth = 2 * U
                c.stroke()
            }
            glyph(c, 'search', 38 * U, qy, 15 * U, al(pal.ink, 0.6))
            const q = typed(x.s('query'), x.k(1.1, 1.5, E.lin))
            if (q) {
                const tw = text(c, q, 58 * U, qy, { size: 17 * U, weight: 700, kind: 'mono', color: pal.ink })
                if (x.T < filtAt) caret(x, 61 * U + tw, qy, 18 * U)
            } else text(c, x.s('placeholder', '筛选日志'), 58 * U, qy, { size: 16 * U, weight: 600, color: al(pal.ink, 0.4), maxW: w - 100 * U })
            const mt = x.s('matches', '{n} 条匹配').split('{n}').join(String(errs.length))
            if (fk > 0 && mt) chip(x, mt, w - 28 * U, qy, { size: 13 * U, align: 'right', bg: al(pal.bad, 0.25), fg: syn(x).del, a: fk, maxW: 200 * U })
            // 日志行
            const top = 52 * U + 64 * U
            const scroll = (1 - fk) * ((x.t * 14) % LH) * U
            c.save()
            c.beginPath()
            c.rect(0, top, w, rowsH * U + 4 * U)
            c.clip()
            let y = top - scroll
            all.forEach((r, i) => {
                const hgt = r.lv === 2 ? LH : LH * (1 - fk)
                if (hgt < 0.5) return
                const cy = y + hgt / 2 * U
                const isPick = r.e === pick
                const pk = isPick ? x.k(popAt, 0.45, backOut(1.6)) : 0
                c.save()
                c.globalAlpha *= r.lv === 2 ? 1 : 1 - fk
                if (r.lv === 2) {
                    rr(c, 10 * U, y + 2 * U, w - 20 * U, (hgt - 4) * U + pk * 30 * U, 6 * U)
                    c.fillStyle = al(pal.bad, 0.14 + 0.14 * pk)
                    c.fill()
                    line(c, 11 * U, y + 4 * U, 11 * U, y + (hgt - 4) * U + pk * 30 * U, pal.bad, 3 * U)
                }
                const tm = `04:12:${String(20 + i * 3).padStart(2, '0')}`
                text(c, tm, 24 * U, cy, { size: 13 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.45) })
                const lv = lvNames[r.lv] ?? LOG_LEVELS[r.lv]
                chip(x, lv, 112 * U, cy, { size: 11 * U, h: 20 * U, padX: 7 * U, maxW: 54 * U, bg: [al('#5B8CFF', pal.dark ? 0.3 : 0.85), al(pal.warn, 0.9), pal.bad][r.lv], fg: r.lv === 1 ? '#17161C' : '#FFFFFF' })
                text(c, r.s, 170 * U, cy, { size: 15 * U, weight: r.lv === 2 ? 800 : 600, kind: r.lv === 2 ? 'body' : 'mono', color: r.lv === 2 ? pal.ink : al(pal.ink, 0.75), maxW: w - 200 * U })
                if (pk > 0) text(c, x.s('detail'), 170 * U, cy + 28 * U, { size: 13 * U, weight: 600, kind: 'mono', color: al(syn(x).del, pk) })
                c.restore()
                y += (hgt + pk * 30) * U
            })
            c.restore()
        }
        c.restore()
    }
}

// ── 网络瀑布图提速 ───────────────────────────────────────────────────

const WF_COL = ['#5B8CFF', '#FFB547', '#B69CFF', '#4FD1C5', '#FF8A65', '#7EE0A1', '#F472B6']
const networkWaterfall: MvArt = {
    id: 'network-waterfall',
    still: 4.0,
    uses: [['brand', [{ key: 'page', is: [''] }]], 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.3, sfx: 'data', gain: -20 },
        { at: 2.65, sfx: 'whoosh-down', gain: -14 },
        { at: 3.15, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const files = x.list('files').slice(0, 7)
        const n = Math.max(1, files.length)
        const before = Math.max(0.1, x.n('before', 4.8))
        const after = Math.max(0.01, x.n('after', 0.9))
        const r = x.rand(17)
        const bars = files.map((_, i) => {
            const st = i === 0 ? 0 : 0.05 + r() * 0.55
            return [st, Math.min(1 - st, 0.08 + r() * 0.4)]
        })
        const fastAt = 2.65
        const fk = x.k(fastAt, 0.6, E.p3io)
        const LH = 34
        const W0 = 640
        const H0 = 52 + 36 + n * LH + 110
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 18 * U, { tone: win(x), sheen: x.T > 1.2 && x.T < 2.4 ? -0.3 + 1.6 * x.k(1.3, 0.9) : undefined })
                ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 24 * U + i * 18 * U, 26 * U, 6 * U, col))
            const tab = x.s('tab', '网络')
            if (tab) chip(x, tab, 88 * U, 26 * U, { size: 13 * U, icon: 'activity', bg: faint(x, 0.08), maxW: 200 * U })
            text(c, x.s('page') || domainOf(x), w - 22 * U, 26 * U, { size: 13 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.5), align: 'right' })
            const gx = 200 * U
            const gw = w - gx - 24 * U
            const hy = 52 * U + 20 * U
            text(c, x.s('nameCol', '名称'), 24 * U, hy, { size: 12 * U, weight: 700, color: al(pal.ink, 0.45), maxW: gx - 60 * U })
            const secs = Math.ceil(before)
            for (let s = 0; s <= secs; s++) {
                const tx = gx + (gw * s) / before
                if (tx > gx + gw + 1) break
                text(c, `${s}s`, tx, hy, { size: 12 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.4), align: 'center' })
                line(c, tx, hy + 14 * U, tx, hy + 14 * U + n * LH * U, faint(x, 0.05), 1 * U)
            }
            // 时间轴：先按优化前铺开，提速后整体压到 after
            const scale = lerp(1, after / before, fk)
            const grow = x.k(0.3, 1.9, E.p2io)
            files.forEach((f, i) => {
                const cy = hy + 14 * U + (i + 0.5) * LH * U
                rr(c, 24 * U, cy - 5 * U, 10 * U, 10 * U, 2 * U)
                c.fillStyle = WF_COL[i % WF_COL.length]
                c.fill()
                text(c, f, 44 * U, cy, { size: 15 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.85), maxW: gx - 60 * U })
                const [st, len] = bars[i]
                const shown = c01((grow - st) / Math.max(0.01, len))
                if (shown <= 0) return
                rr(c, gx + gw * st * scale, cy - 7 * U, Math.max(4 * U, gw * len * scale * shown), 14 * U, 7 * U)
                c.fillStyle = WF_COL[i % WF_COL.length]
                c.fill()
            })
            // 加载完成线
            const endX = gx + gw * grow * scale
            line(c, endX, hy + 10 * U, endX, hy + 18 * U + n * LH * U, fk > 0.5 ? pal.ok : pal.bad, 2 * U)
            // 大数字
            const by = H0 * U - 56 * U
            line(c, 16 * U, by - 46 * U, w - 16 * U, by - 46 * U, faint(x, 0.07), 1 * U)
            text(c, x.s('label'), 24 * U, by - 24 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.5) })
            const val = fk > 0 ? lerp(before, after, fk) : before * grow
            text(c, `${val.toFixed(1)}s`, 24 * U, by + 16 * U, { size: 56 * U, weight: 900, kind: 'num', color: fk > 0.5 ? pal.ok : pal.dark ? '#FF7A7A' : pal.bad })
            text(c, x.s('count', '{n} 个请求').split('{n}').join(String(n)), w - 24 * U, by - 24 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.45), align: 'right', maxW: w * 0.4 })
            const gk = x.k(fastAt + 0.5, 0.4, backOut(2.4))
            if (gk > 0) {
                const pct = Math.round((1 - after / before) * 100)
                c.save()
                about(c, w - 90 * U, by + 16 * U, gk)
                chip(x, x.s('gain').split('{n}').join(String(pct)), w - 24 * U, by + 16 * U, { size: 17 * U, align: 'right', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃合并请求通过 ─────────────────────────────────────────────────

const prMerge: MvArt = {
    id: 'pr-merge',
    still: 4.4,
    uses: ['accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.2, sfx: 'tick', gain: -18 },
        { at: 1.7, sfx: 'tick', gain: -18 },
        { at: 2.2, sfx: 'tick', gain: -18 },
        { at: 3.65, sfx: 'mouse-click', gain: -12 },
        { at: 3.75, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const checks = x.list('checks').slice(0, 3)
        const times = x.list('times')
        const n = Math.max(1, checks.length)
        const okAt = (i: number): number => 1.2 + i * 0.5
        const ready = okAt(n - 1) + 0.4
        const mergeAt = 3.75
        const LH = 44
        const W0 = 600
        const H0 = 150 + n * LH + 70 + 84
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const merged = x.T >= mergeAt
            const mk = x.k(mergeAt, 0.4, backOut(2.2))
            pane(x, 0, 0, w, H0 * U, 22 * U)
            rr(c, 22 * U, 22 * U, 36 * U, 36 * U, 10 * U)
            c.fillStyle = merged ? pal.ok : al(pal.accent, 0.85)
            c.fill()
            glyph(c, merged ? 'git-merge' : 'git-pull-request', 40 * U, 40 * U, 20 * U, '#FFFFFF')
            const tw = text(c, x.s('title'), 72 * U, 40 * U, { size: 23 * U, weight: 900, color: pal.ink, maxW: w - 180 * U })
            text(c, `#${Math.round(x.n('number', 128))}`, 82 * U + tw, 40 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.45) })
            const bw = chip(x, x.s('branch'), 24 * U, 88 * U, { size: 14 * U, bg: al(pal.accent, 0.22), fg: pal.dark ? tint(pal.accent, 0.45) : tint(pal.accent, -0.35) })
            glyph(c, 'arrow-right', 40 * U + bw, 88 * U, 14 * U, al(pal.ink, 0.5))
            chip(x, x.s('base'), 56 * U + bw, 88 * U, { size: 14 * U, bg: faint(x, 0.08), fg: al(pal.ink, 0.8) })
            c.save()
            about(c, w - 70 * U, 88 * U, merged ? lerp(0.6, 1, mk) : 1)
            chip(x, merged ? x.s('merged') : x.s('pending', '待合并'), w - 24 * U, 88 * U, { size: 14 * U, align: 'right', icon: merged ? 'git-merge' : 'git-pull-request', bg: merged ? pal.ok : faint(x, 0.08), fg: merged ? '#FFFFFF' : pal.ink })
            c.restore()
            // 检查项
            checks.forEach((ck, i) => {
                const y = (130 + i * LH + LH / 2) * U
                const ok = x.T >= okAt(i)
                if (ok) okDot(x, 40 * U, y, 12 * U, x.k(okAt(i), 0.35))
                else spin(x, 40 * U, y, 10 * U, pal.warn)
                text(c, ck, 66 * U, y, { size: 19 * U, weight: 800, color: pal.ink })
                text(c, ok ? times[i] ?? '' : x.s('running', '运行中'), w - 26 * U, y, { size: 15 * U, weight: 700, kind: 'mono', color: ok ? al(pal.ink, 0.5) : pal.warn, align: 'right' })
            })
            // 分支小图：功能分支的提交一颗颗亮起，合并时接回主干
            const gy = (130 + n * LH + 36) * U
            const gx0 = 34 * U
            const gx1 = w - 34 * U
            line(c, gx0, gy, gx1, gy, faint(x, 0.25), 3 * U)
            const by = gy - 26 * U
            const bx0 = gx0 + 50 * U
            const bx1 = gx1 - 60 * U
            const bk = x.k(0.4, 1.8, E.p2io)
            const col = merged ? pal.ok : pal.accent
            c.beginPath()
            c.moveTo(bx0, gy)
            c.quadraticCurveTo(bx0, by, bx0 + 30 * U, by)
            c.lineTo(lerp(bx0 + 30 * U, bx1 - 30 * U, bk), by)
            c.strokeStyle = col
            c.lineWidth = 3 * U
            c.stroke()
            for (let i = 0; i < 4; i++) {
                const px = lerp(bx0 + 40 * U, bx1 - 40 * U, i / 3)
                if (bk * 3 >= i) circ(c, px, by, 6 * U, col)
            }
            if (merged) {
                const jk = x.k(mergeAt, 0.4, E.p2io)
                c.beginPath()
                c.moveTo(bx1 - 30 * U, by)
                c.quadraticCurveTo(bx1, by, bx1, lerp(by, gy, jk))
                c.strokeStyle = col
                c.stroke()
                circ(c, bx1, gy, 8 * U * jk, pal.ok)
            }
            circ(c, gx0, gy, 6 * U, faint(x, 0.6))
            circ(c, bx0, gy, 6 * U, faint(x, 0.6))
            // 合并按钮
            const bty = H0 * U - 56 * U
            const isReady = x.T >= ready
            const press = Math.max(0, Math.sin(c01((x.T - mergeAt + 0.12) / 0.22) * Math.PI))
            c.save()
            about(c, w / 2, bty, (1 - 0.05 * press) * (merged ? lerp(0.92, 1, mk) : 1))
            rr(c, 22 * U, bty - 28 * U, w - 44 * U, 56 * U, 14 * U)
            c.fillStyle = isReady ? pal.ok : faint(x, 0.08)
            c.fill()
            const bt = merged ? x.s('merged') : isReady ? x.s('button') : x.s('checking', '检查中')
            const tw2 = measure(c, bt, { size: 20 * U, weight: 900 })
            glyph(c, merged ? 'check' : 'git-merge', w / 2 - tw2 / 2 - 6 * U, bty, 20 * U, isReady ? '#FFFFFF' : al(pal.ink, 0.5), { lw: 2.6 })
            text(c, bt, w / 2 + 12 * U, bty, { size: 20 * U, weight: 900, color: isReady ? '#FFFFFF' : al(pal.ink, 0.5), align: 'center' })
            c.restore()
            // 光标从分支图那一行进来、点完退到按钮上方（都在卡里）
            const cur = cursorPath([[ready - 0.3, w * 0.82, bty - 78 * U], [mergeAt - 0.12, w * 0.55, bty - 4 * U, true], [4.8, w * 0.72, bty - 72 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(ready - 0.3, 0.3) * (1 - x.k(4.5, 0.3)) })
        }
        c.restore()
    }
}

// ── 玻璃开源仓库卡片 ─────────────────────────────────────────────────

const repoCard: MvArt = {
    id: 'repo-card',
    still: 3.6,
    uses: ['brand', 'accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'number-roll', gain: -18 },
        { at: 2.5, sfx: 'sparkle', gain: -16 },
        { at: 2.9, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const W0 = 720
        const H0 = 240
        const name = x.s('name') || slugOf(x)
        const owner = x.s('owner')
        const desc = x.s('text') || `${x.brand}的开源项目`
        c.save()
        if (stage(x, W0, H0 + 40, 0.02, { ay: 0.6 }) > 0) {
            const w = W0 * U
            const top = 40 * U
            pane(x, 0, top, w, H0 * U, 22 * U, { halo: 0.3 * x.k(2.9, 0.5) })
            glyph(c, 'book', 40 * U, top + 40 * U, 22 * U, al(pal.ink, 0.7))
            let nx = 62 * U
            if (owner) nx += text(c, `${owner} / `, nx, top + 40 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.6) })
            const nw = text(c, name, nx, top + 40 * U, { size: 24 * U, weight: 900, color: syn(x).link, maxW: w * 0.45 })
            const vis = x.s('visibility', '公开')
            if (vis) chip(x, vis, nx + nw + 12 * U, top + 40 * U, { size: 12 * U, bg: 'rgba(0,0,0,0)', border: faint(x, 0.25), fg: al(pal.ink, 0.6), maxW: 120 * U })
            text(c, desc, 28 * U, top + 84 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.75), maxW: w * 0.5 })
            // 右侧：一年的活跃度小柱子
            const r = x.rand(5)
            const nb = 26
            const ax0 = w * 0.56
            const aw = w - ax0 - 28 * U
            const grow = x.k(0.3, 1.6, E.p2io)
            for (let i = 0; i < nb; i++) {
                const hh = (0.15 + 0.85 * Math.pow(i / (nb - 1), 1.6) * (0.6 + 0.4 * r())) * 70 * U * c01(grow * nb / (i + 1) - 0.5)
                const bx = ax0 + (aw * i) / nb
                rr(c, bx, top + 110 * U - hh, aw / nb - 3 * U, Math.max(2 * U, hh), 2 * U)
                c.fillStyle = al(pal.accent, 0.35 + 0.65 * (i / nb))
                c.fill()
            }
            // 底栏：语言 · 星数 · fork · 贡献者
            const by = top + H0 * U - 46 * U
            line(c, 20 * U, by - 30 * U, w - 20 * U, by - 30 * U, faint(x, 0.07), 1 * U)
            circ(c, 34 * U, by, 7 * U, '#3178C6')
            let bx = 48 * U + text(c, x.s('language'), 48 * U, by, { size: 16 * U, weight: 700, color: al(pal.ink, 0.8) }) + 28 * U
            const sk = x.k(0.5, 2.0, E.p3)
            const stars = lerp(x.n('starsFrom', 3100), x.n('stars', 24800), sk)
            const pop = x.k(2.5, 0.4)
            c.save()
            about(c, bx + 9 * U, by, 1 + 0.4 * Math.sin(Math.PI * pop))
            glyph(c, 'star', bx + 9 * U, by, 18 * U, sk >= 1 ? '#FFC53D' : al(pal.ink, 0.7), { fill: sk >= 1 })
            c.restore()
            bx += 26 * U + text(c, wan(stars), bx + 26 * U, by, { size: 17 * U, weight: 800, kind: 'num', color: pal.ink }) + 26 * U
            glyph(c, 'git-merge', bx + 9 * U, by, 17 * U, al(pal.ink, 0.7))
            bx += 26 * U + text(c, wan(x.n('forks', 1460)), bx + 26 * U, by, { size: 17 * U, weight: 800, kind: 'num', color: al(pal.ink, 0.8) }) + 26 * U
            const ct = x.s('contributors')
            if (ct) {
                // 前两个头像用人物照片 1 / 2（没给就是彩色头像）
                const pics = [x.pic('person1'), x.pic('person2'), null]
                for (let i = 0; i < 3; i++) avatar(x, bx + 14 * U + i * 20 * U, by, 13 * U, i + 2, '', { pic: pics[i], ring: pal.dark ? '#1B1A21' : '#FFFFFF', ringW: 2 * U, a: x.k(0.8 + i * 0.1, 0.3) })
                text(c, ct, bx + 82 * U, by, { size: 15 * U, weight: 700, color: al(pal.ink, 0.6), a: x.k(1.1, 0.3) })
            }
            // 标签：今日热门
            const pk = x.k(2.9, 0.45, backOut(2.6))
            if (pk > 0) {
                c.save()
                about(c, w - 90 * U, top, pk, (1 - pk) * 0.3)
                chip(x, x.s('pill'), w - 30 * U, top - 4 * U, { size: 16 * U, align: 'right', icon: 'flame', bg: pal.accent, fg: '#FFFFFF' })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃代码评审建议采纳 ─────────────────────────────────────────────

const reviewSuggestion: MvArt = {
    id: 'review-suggestion',
    still: 4.6,
    uses: ['look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'message-in', gain: -16 },
        { at: 2.9, sfx: 'mouse-click', gain: -12 },
        { at: 3.0, sfx: 'success', gain: -14 },
        { at: 4.1, sfx: 'swipe', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const before = rows(x, 'before')
        const after = rows(x, 'after')
        const LH = 34
        const openAt = 1.0
        const applyAt = 3.0
        const foldAt = 4.1
        const boxH = 190
        const W0 = 640
        const H0 = 52 + 16 + (before.length + 1 + after.length) * LH + boxH + 24
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0 }) > 0) {
            const w = W0 * U
            const ok = x.k(openAt, 0.45, E.p2io)
            const fold = x.k(foldAt, 0.45, E.p2io)
            const curBox = lerp(0, boxH, ok) * (1 - fold) + 48 * fold
            const h = (52 + 16 + (before.length + 1 + after.length) * LH + curBox + 24) * U
            const top = codeWin(x, w, h, x.s('file'))
            chip(x, '1', w - 22 * U, 27 * U, { size: 13 * U, align: 'right', icon: 'message-circle', bg: faint(x, 0.08) })
            let y = top + 16 * U
            let ln = 1
            const plain = (s: string): void => {
                const cy = y + LH * U / 2
                text(c, String(ln++), 36 * U, cy, { size: 14 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.3), align: 'right' })
                code(x, s, 60 * U, cy, 16 * U)
                y += LH * U
            }
            before.forEach(plain)
            // 被评审的那一行：先标红，采纳后换成新写法并变绿
            const applied = x.T >= applyAt + 0.2
            const cy = y + LH * U / 2
            const hk = x.k(0.3, 0.3)
            rr(c, 0, y, w * hk, LH * U, 0)
            c.fillStyle = applied ? al(pal.ok, 0.18) : al(pal.bad, 0.18)
            c.fill()
            line(c, 1.5 * U, y, 1.5 * U, y + LH * U, applied ? pal.ok : pal.bad, 3 * U)
            text(c, String(ln++), 36 * U, cy, { size: 14 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.3), align: 'right' })
            const tl = applied ? typed(x.s('fix'), x.k(applyAt + 0.2, 0.5, E.lin)) : x.s('line')
            const tw = code(x, tl, 60 * U, cy, 16 * U)
            if (applied && x.T < applyAt + 0.75) caret(x, 62 * U + tw, cy, 18 * U, pal.ok)
            y += LH * U
            // 评审意见框
            if (curBox > 1) {
                c.save()
                c.beginPath()
                c.rect(0, y, w, curBox * U)
                c.clip()
                const bx = 24 * U
                const bw = w - 48 * U
                rr(c, bx, y + 8 * U, bw, curBox * U - 16 * U, 12 * U)
                c.fillStyle = faint(x, 0.05)
                c.fill()
                c.strokeStyle = faint(x, 0.1)
                c.lineWidth = 1 * U
                c.stroke()
                if (fold > 0.5) {
                    okDot(x, bx + 24 * U, y + 32 * U, 11 * U, x.k(foldAt + 0.2, 0.35))
                    text(c, x.s('resolved'), bx + 44 * U, y + 32 * U, { size: 16 * U, weight: 800, color: pal.ok })
                } else {
                    c.save()
                    c.globalAlpha *= 1 - fold * 2
                    avatar(x, bx + 26 * U, y + 34 * U, 13 * U, 4, x.s('reviewer'))
                    const rw = text(c, x.s('reviewer'), bx + 48 * U, y + 34 * U, { size: 16 * U, weight: 900, color: pal.ink })
                    text(c, x.s('action'), bx + 56 * U + rw, y + 34 * U, { size: 15 * U, weight: 600, color: al(pal.ink, 0.55) })
                    rr(c, bx + 14 * U, y + 56 * U, bw - 28 * U, 74 * U, 8 * U)
                    c.fillStyle = well(x, 0.3)
                    c.fill()
                    text(c, x.s('diffLabel', '建议修改'), bx + 26 * U, y + 68 * U, { size: 11 * U, weight: 800, color: al(pal.ink, 0.45), maxW: bw - 52 * U })
                    text(c, '−', bx + 26 * U, y + 90 * U, { size: 15 * U, weight: 800, kind: 'mono', color: pal.bad })
                    code(x, x.s('line'), bx + 44 * U, y + 90 * U, 14 * U, { color: al(syn(x).del, 0.9) })
                    text(c, '+', bx + 26 * U, y + 114 * U, { size: 15 * U, weight: 800, kind: 'mono', color: pal.ok })
                    code(x, x.s('fix'), bx + 44 * U, y + 114 * U, 14 * U, { color: syn(x).str })
                    const done = x.T >= applyAt
                    const bt = done ? `✓ ${x.s('resolved')}` : x.s('button')
                    const bww = measure(c, bt, { size: 15 * U, weight: 900 }) + 40 * U
                    const press = Math.max(0, Math.sin(c01((x.T - applyAt + 0.1) / 0.22) * Math.PI))
                    c.save()
                    about(c, bx + 14 * U + bww / 2, y + 156 * U, 1 - 0.08 * press)
                    rr(c, bx + 14 * U, y + 140 * U, bww, 32 * U, 8 * U)
                    c.fillStyle = done ? pal.ok : faint(x, 0.12)
                    c.fill()
                    text(c, bt, bx + 34 * U, y + 156 * U, { size: 15 * U, weight: 900, color: done || pal.dark ? '#FFFFFF' : pal.ink })
                    c.restore()
                    // 光标画在意见框的 clip 里：起点 / 终点放在框内右侧，身子不被框底切掉
                    const cur = cursorPath([[2.0, w * 0.72, y + 104 * U], [applyAt - 0.1, bx + 60 * U, y + 144 * U, true], [3.6, w * 0.6, y + 104 * U]], x.T)
                    cursor(x, cur.x, cur.y, { size: 44, press: cur.press, a: x.k(2.0, 0.3) * (1 - x.k(3.4, 0.3)) })
                    c.restore()
                }
                c.restore()
                y += curBox * U
            }
            after.forEach(plain)
        }
        c.restore()
    }
}

// ── 灰度发布滑块 ─────────────────────────────────────────────────────

const rolloutSlider: MvArt = {
    id: 'rollout-slider',
    still: 4.2,
    uses: ['accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.4, sfx: 'snap', gain: -16 },
        { at: 2.5, sfx: 'snap', gain: -16 },
        { at: 3.6, sfx: 'snap', gain: -14 },
        { at: 3.65, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const steps = x.list('steps').map((s) => Math.max(0, Math.min(100, parseFloat(s) || 0))).slice(0, 4)
        if (!steps.length) steps.push(100)
        const total = Math.max(1, x.n('total', 48000))
        const reach = (i: number): number => 1.4 + i * 1.1
        // 当前百分比：在档位之间缓动过去
        let pct = 0
        for (let i = 0; i < steps.length; i++) {
            const k = x.k(reach(i) - 0.45, 0.45, E.p3io)
            pct = lerp(pct, steps[i], k)
        }
        const full = pct >= 99.95
        const fk = x.k(reach(steps.length - 1), 0.4)
        const flag = x.s('flag') || x.s('feature').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'new-feature'
        const W0 = 620
        const H0 = 300
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 22 * U, { tone: win(x), rim: fk * 0.8 })
            if (fk > 0) {
                rr(c, 0, 0, w, H0 * U, 22 * U)
                c.strokeStyle = al(pal.ok, 0.75 * fk)
                c.lineWidth = 2.5 * U
                c.stroke()
            }
            ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 24 * U + i * 18 * U, 24 * U, 6 * U, col))
            glyph(c, 'flag', 92 * U, 24 * U, 13 * U, al(pal.ink, 0.6))
            text(c, x.s('panelTitle', '功能开关'), 104 * U, 24 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.6), maxW: w - 300 * U })
            chip(x, x.s('env'), w - 20 * U, 24 * U, { size: 12 * U, align: 'right', dot: pal.ok, bg: faint(x, 0.08) })
            text(c, x.s('feature'), 24 * U, 76 * U, { size: 26 * U, weight: 900, color: pal.ink, maxW: w * 0.6 })
            text(c, flag, 24 * U, 104 * U, { size: 14 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.45) })
            const st = full ? x.s('done') : pct > 0.05 ? x.s('rolling') : x.s('offState', '关闭')
            c.save()
            about(c, w - 80 * U, 80 * U, full ? lerp(0.6, 1, x.k(reach(steps.length - 1), 0.35, backOut(2.4))) : 1)
            chip(x, st, w - 24 * U, 80 * U, { size: 14 * U, align: 'right', maxW: 220 * U, icon: full ? 'circle-check' : undefined, dot: full ? undefined : pct > 0.05 ? pal.warn : al(pal.ink, 0.4), bg: full ? al(pal.ok, 0.2) : faint(x, 0.08), fg: full ? pal.ok : pct > 0.05 ? (pal.dark ? pal.warn : tint(pal.warn, -0.3)) : al(pal.ink, 0.6) })
            c.restore()
            // 大百分比 + 人数
            const col = full ? pal.ok : pal.ink
            const pw = text(c, String(Math.round(pct)), 24 * U, 170 * U, { size: 70 * U, weight: 900, kind: 'num', color: col })
            text(c, '%', 30 * U + pw, 182 * U, { size: 30 * U, weight: 800, kind: 'num', color: al(col, 0.7) })
            text(c, grpN(Math.round((total * pct) / 100)), w - 24 * U, 160 * U, { size: 32 * U, weight: 900, kind: 'num', color: col, align: 'right' })
            text(c, x.s('totalLine', '共 {n} {unit}').split('{n}').join(grpN(total)).split('{unit}').join(x.s('unit')), w - 24 * U, 190 * U, { size: 13 * U, weight: 700, color: al(pal.ink, 0.5), align: 'right', maxW: w * 0.5 })
            // 滑轨（按对数排开档位，1% 也看得见）
            const tx0 = 34 * U
            const tx1 = w - 34 * U
            const ty = 240 * U
            const pos = (p: number): number => (p <= 0 ? 0 : Math.log10(1 + p * 0.99 * 9.09) / Math.log10(1 + 100 * 0.99 * 9.09))
            rr(c, tx0, ty - 4 * U, tx1 - tx0, 8 * U, 4 * U)
            c.fillStyle = faint(x, 0.1)
            c.fill()
            const kx = lerp(tx0, tx1, pos(pct))
            rr(c, tx0, ty - 4 * U, kx - tx0, 8 * U, 4 * U)
            c.fillStyle = full ? pal.ok : pal.accent
            c.fill()
            const marks = [0, ...steps]
            const zero = x.s('zeroMark', '关')
            marks.forEach((m) => {
                const mx = lerp(tx0, tx1, pos(m))
                text(c, m === 0 ? zero : `${m}%`, mx, ty + 26 * U, { size: 12 * U, weight: 700, kind: 'num', color: al(pal.ink, pct >= m - 0.01 ? 0.75 : 0.4), align: 'center' })
            })
            glowAt(c, kx, ty, 30 * U, full ? pal.ok : pal.accent, 0.6)
            circ(c, kx, ty, 13 * U, '#FFFFFF')
            if (!pal.dark) {
                // 浅色卡面上白色滑块描一圈细边
                c.beginPath()
                c.arc(kx, ty, 13 * U, 0, Math.PI * 2)
                c.strokeStyle = faint(x, 0.22)
                c.lineWidth = 1.5 * U
                c.stroke()
            }
            circ(c, kx, ty, 5 * U, full ? pal.ok : pal.accent)
        }
        c.restore()
    }
}
const grpN = (n: number): string => Math.round(n).toLocaleString('en-US')

// ── 玻璃 SQL 查询 ────────────────────────────────────────────────────

const sqlQuery: MvArt = {
    id: 'sql-query',
    still: 4.6,
    uses: ['accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.25, sfx: 'keyboard', gain: -18 },
        { at: 2.75, sfx: 'mouse-click', gain: -12 },
        { at: 3.0, sfx: 'data', gain: -18 },
        { at: 3.7, sfx: 'success', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const q = rows(x, 'query').slice(0, 6)
        const cols = x.list('columns').slice(0, 3)
        const data = plist(x, 'rows').slice(0, 6).map((r) => r.split(/\s*,\s*/))
        const runAt = 2.8
        const LH = 32
        const RH = 34
        const W0 = 620
        const resH = 70 + data.length * RH + 14
        const H0 = 52 + 14 + q.length * LH + 14 + resH
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: 0.2 }) > 0) {
            const w = W0 * U
            const ok = x.k(runAt + 0.1, 0.5, E.p2io)
            const h = (52 + 14 + q.length * LH + 14 + resH * ok) * U
            const top = codeWin(x, w, h, x.s('file'), { icon: 'database' })
            // 运行按钮
            const press = Math.max(0, Math.sin(c01((x.T - runAt + 0.1) / 0.22) * Math.PI))
            const rb = measure(c, x.s('run'), { size: 15 * U, weight: 900 }) + 46 * U
            c.save()
            about(c, w - 20 * U - rb / 2, 27 * U, 1 - 0.1 * press)
            rr(c, w - 20 * U - rb, 13 * U, rb, 28 * U, 8 * U)
            c.fillStyle = pal.accent
            c.fill()
            glyph(c, 'player-play', w - 20 * U - rb + 18 * U, 27 * U, 13 * U, '#FFFFFF', { fill: true })
            text(c, x.s('run'), w - 20 * U - rb + 30 * U, 27 * U, { size: 15 * U, weight: 900, color: '#FFFFFF' })
            c.restore()
            // 查询语句：逐行打出
            const all = q.join('').length
            let left = Math.round(all * x.k(0.25, 2.1, E.lin))
            let lastY = top + 14 * U
            let lastW = 0
            q.forEach((s, i) => {
                const cy = top + 14 * U + (i + 0.5) * LH * U
                text(c, String(i + 1), 34 * U, cy, { size: 13 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.3), align: 'right' })
                const shown = s.slice(0, Math.max(0, left))
                left -= s.length
                if (!shown && left < 0) return
                lastW = code(x, shown, 54 * U, cy, 16 * U)
                lastY = cy
            })
            if (x.T < runAt) caret(x, 56 * U + lastW, lastY, 18 * U, pal.ink)
            // 结果
            if (ok > 0) {
                const ry = top + 14 * U + q.length * LH * U + 14 * U
                c.save()
                c.beginPath()
                c.rect(0, ry, w, resH * U * ok)
                c.clip()
                rr(c, 0, ry, w, resH * U, 0)
                c.fillStyle = well(x, 0.25)
                c.fill()
                line(c, 0, ry, w, ry, faint(x, 0.08), 1 * U)
                text(c, x.s('result', '结果'), 24 * U, ry + 24 * U, { size: 15 * U, weight: 900, color: pal.ink, maxW: w * 0.4 })
                const ck = x.k(runAt + 0.9, 0.35, backOut(2.2))
                if (ck > 0) {
                    c.save()
                    about(c, w - 90 * U, ry + 24 * U, ck)
                    chip(x, `${data.length} ${x.s('unit')} · ${x.s('time')}`, w - 24 * U, ry + 24 * U, { size: 13 * U, align: 'right', icon: 'check', bg: pal.ok, fg: '#FFFFFF' })
                    c.restore()
                }
                const cx = [24 * U, w * 0.42, w - 24 * U]
                const hy = ry + 54 * U
                cols.forEach((cn, j) => text(c, cn, cx[j], hy, { size: 13 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.45), align: j === cols.length - 1 ? 'right' : 'left' }))
                data.forEach((r, i) => {
                    const rk = x.k(runAt + 0.35 + i * 0.12, 0.3)
                    if (rk <= 0) return
                    const y = hy + 12 * U + (i + 0.5) * RH * U
                    c.save()
                    c.globalAlpha *= rk
                    c.translate(0, (1 - rk) * 10 * U)
                    if (i === 0) {
                        rr(c, 10 * U, y - RH * U / 2 + 2 * U, w - 20 * U, RH * U - 4 * U, 6 * U)
                        c.fillStyle = al(pal.accent, 0.16 * x.k(3.0, 0.3))
                        c.fill()
                    } else line(c, 16 * U, y - RH * U / 2, w - 16 * U, y - RH * U / 2, faint(x, 0.05), 1 * U)
                    r.slice(0, cols.length).forEach((v, j) => {
                        const last = j === cols.length - 1
                        const shown = last && /^\d+$/.test(v) ? String(Math.round(Number(v) * x.k(runAt + 0.35 + i * 0.12, 0.6, E.p2))) : v
                        text(c, shown, cx[j], y, { size: 16 * U, weight: last ? 800 : 700, kind: last ? 'num' : 'body', color: last ? pal.ink : al(pal.ink, 0.85), align: last ? 'right' : 'left', maxW: w * 0.36 })
                    })
                    c.restore()
                })
                c.restore()
            }
            const cur = cursorPath([[2.0, w * 0.6, 160 * U], [runAt - 0.1, w - 50 * U, 32 * U, true], [3.9, w * 0.7, 200 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(2.0, 0.3) * (1 - x.k(3.7, 0.3)) })
        }
        c.restore()
    }
}

// ── 玻璃状态页恢复正常 ───────────────────────────────────────────────

const statusPage: MvArt = {
    id: 'status-page',
    still: 3.6,
    uses: ['brand', 'accent', 'accent2', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'error', gain: -20 },
        { at: 2.1, sfx: 'whoosh-soft', gain: -18 },
        { at: 2.4, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const svcs = x.list('services').slice(0, 4)
        const hit = Math.min(svcs.length - 1, Math.max(0, Math.round(x.n('hit', 2)) - 1))
        const fixAt = 2.1
        const RH = 70
        const W0 = 600
        const H0 = 150 + svcs.length * RH + 16
        const NB = 40
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const fixed = x.T >= fixAt + 0.3
            pane(x, 0, 0, w, H0 * U, 22 * U)
            // 标题：给了标志图就放标志（高 34U，最宽 240U），没给是头像标 + 品牌名
            const logo = x.pic('logo')
            let bw = 0
            if (logo) {
                const ls = Math.min((34 * U) / Math.max(1, logo.height), (240 * U) / Math.max(1, logo.width))
                c.drawImage(logo.image, 22 * U, 37 * U - (logo.height * ls) / 2, logo.width * ls, logo.height * ls)
                bw = logo.width * ls - 46 * U
            } else {
                markTile(x, 22 * U, 20 * U, 34 * U, { r: 9 * U })
                bw = text(c, x.brand, 68 * U, 37 * U, { size: 21 * U, weight: 900, color: pal.ink })
            }
            text(c, x.s('title'), 78 * U + bw, 37 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.5) })
            // 横幅：黄 → 绿（翻一下）
            const fl = x.k(fixAt + 0.1, 0.4, E.p2io)
            const by = 76 * U
            c.save()
            about(c, w / 2, by + 26 * U, 1, 0, Math.abs(Math.cos(Math.PI * fl)) * 0.9 + 0.1)
            rr(c, 20 * U, by, w - 40 * U, 52 * U, 12 * U)
            c.fillStyle = fl > 0.5 ? pal.ok : '#FFC53D'
            c.fill()
            const ink = fl > 0.5 ? '#FFFFFF' : '#2A1E00'
            glyph(c, fl > 0.5 ? 'circle-check' : 'alert-triangle', 46 * U, by + 26 * U, 20 * U, ink, { lw: 2.4 })
            text(c, fl > 0.5 ? x.s('fixed') : x.s('issue'), 68 * U, by + 26 * U, { size: 19 * U, weight: 900, color: ink })
            c.restore()
            svcs.forEach((s, i) => {
                const y = 150 * U + i * RH * U
                const rk = x.k(0.2 + i * 0.08, 0.35)
                c.save()
                c.globalAlpha *= rk
                const bad = i === hit && !fixed
                if (i === hit && !fixed) {
                    rr(c, 12 * U, y - 4 * U, w - 24 * U, RH * U - 4 * U, 10 * U)
                    c.fillStyle = al('#FFC53D', 0.08)
                    c.fill()
                }
                text(c, s, 24 * U, y + 18 * U, { size: 18 * U, weight: 800, color: pal.ink })
                const st = bad ? x.s('degraded') : x.s('healthy')
                chip(x, st, w - 22 * U, y + 18 * U, { size: 13 * U, align: 'right', dot: bad ? '#FFC53D' : pal.ok, bg: 'rgba(0,0,0,0)', fg: bad ? (pal.dark ? '#FFC53D' : '#B7791F') : pal.ok, padX: 0 })
                // 可用率小条：出故障的那个最后几格是黄 / 红，恢复时一格格变绿
                const gw = (w - 48 * U) / NB
                for (let b = 0; b < NB; b++) {
                    const gk = x.k(0.25 + i * 0.08 + b * 0.012, 0.2)
                    if (gk <= 0) continue
                    let col = pal.ok
                    if (i === hit && b >= NB - 6) {
                        const healed = x.T >= fixAt + (b - (NB - 6)) * 0.06
                        col = healed ? pal.ok : b >= NB - 3 ? pal.bad : '#FFC53D'
                    }
                    rr(c, 24 * U + b * gw, y + 36 * U + (1 - gk) * 18 * U, gw - 3 * U, 18 * U * gk, 2 * U)
                    c.fillStyle = al(col, 0.9)
                    c.fill()
                }
                c.restore()
            })
        }
        c.restore()
    }
}

// ── 玻璃终端一键运行 ─────────────────────────────────────────────────

const terminalRun: MvArt = {
    id: 'terminal-run',
    still: 4.6,
    uses: ['brand', 'accent', 'look'],
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.3, sfx: 'keyboard', gain: -16 },
        { at: 1.6, sfx: 'click', gain: -14 },
        { at: 1.9, sfx: 'tick', gain: -20 },
        { at: 2.45, sfx: 'tick', gain: -20 },
        { at: 3.0, sfx: 'tick', gain: -20 },
        { at: 3.55, sfx: 'tick', gain: -20 },
        { at: 4.0, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const steps = plist(x, 'steps').slice(0, 5)
        const dir = x.s('path') || slugOf(x)
        const cmd = x.s('command')
        const enterAt = 1.6
        const lineAt = (i: number): number => 1.9 + i * 0.55
        const doneAt = lineAt(steps.length) - 0.1
        const LH = 34
        const W0 = 640
        const H0 = 52 + 20 + (steps.length + 3) * LH + 20
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            pane(x, 0, 0, w, H0 * U, 18 * U, { tone: win(x), sheen: x.T > doneAt ? -0.3 + 1.6 * x.k(doneAt + 0.1, 0.8, E.p2io) : undefined })
            // 跑完：窗框描一圈绿（参考的落点）
            const rk = x.k(doneAt, 0.4)
            if (rk > 0) {
                rr(c, 0, 0, w, H0 * U, 18 * U)
                c.strokeStyle = al(pal.ok, 0.75 * rk)
                c.lineWidth = 2.5 * U
                c.stroke()
            }
            ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, 24 * U + i * 18 * U, 26 * U, 6 * U, col))
            text(c, `~/${dir}`, w / 2, 26 * U, { size: 15 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.55), align: 'center' })
            const prompt = (y: number): number => {
                const a = text(c, `~/${dir}`, 24 * U, y, { size: 17 * U, weight: 700, kind: 'mono', color: syn(x).str })
                return a + text(c, ' $ ', 24 * U + a, y, { size: 17 * U, weight: 800, kind: 'mono', color: pal.accent })
            }
            const y0 = 52 * U + 20 * U + LH * U / 2
            const pw = prompt(y0)
            const cs = typed(cmd, x.k(0.3, 1.15, E.lin))
            const cw = text(c, cs, 24 * U + pw, y0, { size: 17 * U, weight: 800, kind: 'mono', color: pal.ink })
            if (x.T < enterAt) caret(x, 26 * U + pw + cw, y0, 20 * U, pal.accent)
            steps.forEach((s, i) => {
                const at = lineAt(i)
                if (x.T < at - 0.3) return
                const y = y0 + (i + 1) * LH * U
                const ok = x.T >= at
                c.save()
                c.globalAlpha *= x.k(at - 0.3, 0.2)
                if (ok) text(c, '✓', 28 * U, y, { size: 17 * U, weight: 900, kind: 'mono', color: pal.ok })
                else spin(x, 34 * U, y, 7 * U, al(pal.ink, 0.6))
                text(c, s, 54 * U, y, { size: 16 * U, weight: 600, kind: 'mono', color: al(pal.ink, ok ? 0.8 : 0.55) })
                if (ok) text(c, `${(0.3 + ((i * 7) % 5) * 0.3).toFixed(1)}s`, w - 24 * U, y, { size: 14 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.4), align: 'right' })
                c.restore()
            })
            const dk = x.k(doneAt, 0.35)
            if (dk > 0) {
                const y = y0 + (steps.length + 1) * LH * U + 4 * U
                okDot(x, 34 * U, y, 11 * U, x.k(doneAt, 0.4))
                const ds = x.s('done').split('{domain}').join(domainOf(x))
                text(c, ds, 54 * U, y, { size: 17 * U, weight: 900, kind: 'mono', color: pal.ok, a: dk })
                text(c, x.s('took'), w - 24 * U, y, { size: 15 * U, weight: 800, kind: 'mono', color: pal.ok, align: 'right', a: dk })
                if (x.T > doneAt + 0.4) {
                    const y2 = y + LH * U
                    const p2 = prompt(y2)
                    caret(x, 26 * U + p2, y2, 20 * U, pal.accent)
                }
            }
        }
        c.restore()
    }
}

// @@NEXT
export const DEV_ART: MvArt[] = [apiCall, appStore, browserWindow, codeDiff, deployLive, domainSearch, errorToFix, extensionPopup, gitGraph, issueClose, logFilter, networkWaterfall, prMerge, repoCard, reviewSuggestion, rolloutSlider, sqlQuery, statusPage, terminalRun]
