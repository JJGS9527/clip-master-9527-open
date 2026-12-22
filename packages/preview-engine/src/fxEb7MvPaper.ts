/** 三维动效 风格9「动效卡片」· 纸张文件 类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, avatar, backOut, c01, chip, circ, clamp, glyph, lerp, line, markTile, measure, person, rr, stage, text, valueList, type MvArt, type Mx, type TextO } from './fxEb7MvKit'
import { canUseSurfaces, compositeSurface, releaseSurface, renderToSurface } from './mg/surface'

type C = CanvasRenderingContext2D
const INK = '#2B2722'
/** 整屏的底色：深色卡面 / 浅色卡面 */
const backOf = (x: Mx, dark: string, light: string): string => (x.pal.dark ? dark : light)
/** 只在整屏插入时拼卡面参数（纸张本身不分明暗，换的是桌面 / 底） */
const LOOK_FULL: ['look', [{ key: string; is: string[] }]] = ['look', [{ key: 'bg', is: ['look'] }]]
const CLOSE = /^[，。！？、；：,.!?;:）)」』”’》…]$/
/**
 * 按词折行：参数里用空格隔开的词不拆开（中文之间的空格不画，见 tight）；一个词放不下再逐字断，句末标点不放行首，最后一行不只剩一个字。
 * 各行拼起来正好是 tight(raw)（换行符除外），按字数算位置的划重点 / 划线照样对得上。
 */
function wrapWords(c: C, raw: string, maxW: number, o: TextO): string[] {
    const out: string[] = []
    for (const part of String(raw ?? '').split('\n')) {
        const tc = Array.from(tight(part))
        const brk: boolean[] = new Array(tc.length + 1).fill(false)
        // 中文之间写了空格 = 按词断；没写就和平常一样任意两个字之间都能断（西文单词不拆）
        const hinted = /[\u3000-\u9fff\uff00-\uffef]\s+[\u3000-\u9fff\uff00-\uffef]/.test(part)
        const latin = /[A-Za-z0-9'’\-.,%]/
        if (!hinted) for (let i = 1; i < tc.length; i++) brk[i] = !(latin.test(tc[i - 1]) && latin.test(tc[i]))
        let j = 0
        for (const ch of Array.from(part)) {
            if (j < tc.length && ch === tc[j]) {
                j++
                if (/[\s，。！？、；：]/.test(ch)) brk[j] = true
            } else if (/\s/.test(ch)) brk[j] = true
        }
        const wd = (a: number, b: number): number => measure(c, tc.slice(a, b).join(''), o)
        const lines: string[] = []
        let s = 0
        while (s < tc.length) {
            let e = s + 1
            while (e < tc.length && wd(s, e + 1) <= maxW) e++
            if (e < tc.length) {
                let b = e
                while (b > s && !brk[b]) b--
                if (b > s) e = b
                while (e < tc.length && CLOSE.test(tc[e])) e++
            }
            lines.push(tc.slice(s, e).join(''))
            s = e
        }
        // 按词断成两行时，挑两行最接近等长的那个断点（「起步需要 / 第一个客户」，不要「起步需要第一个 / 客户」）
        if (hinted && lines.length === 2) {
            let best = -1
            let bestD = Infinity
            for (let b = 1; b < tc.length; b++) {
                if (!brk[b] || CLOSE.test(tc[b])) continue
                const a = wd(0, b)
                const z = wd(b, tc.length)
                if (a > maxW || z > maxW) continue
                if (Math.abs(a - z) < bestD) {
                    bestD = Math.abs(a - z)
                    best = b
                }
            }
            if (best > 0) {
                lines[0] = tc.slice(0, best).join('')
                lines[1] = tc.slice(best).join('')
            }
        }
        const n = lines.length
        if (n > 1 && Array.from(lines[n - 1].replace(/[\s，。！？、；：,.!?;:]/g, '')).length <= 1) {
            const prev = Array.from(lines[n - 2])
            if (prev.length > 2) {
                lines[n - 1] = `${prev.pop() ?? ''}${lines[n - 1]}`
                lines[n - 2] = prev.join('')
            }
        }
        out.push(...lines)
    }
    return out
}
/** 叠加时在区域里靠上 / 靠下（side 参数；auto = 9:16 靠上、别的画幅居中） */
function sideAy(x: Mx): number {
    const s = x.s('side', 'auto')
    return s === 'bottom' ? 0.9 : s === 'top' ? 0.1 : x.FP ? 0.1 : 0.5
}
/** 参数里用空格隔开的最后 n 个词（没有空格就取最后 chars 个字） */
function lastWords(raw: string, n: number, chars: number): string {
    const ws = String(raw ?? '').trim().split(/\s+/).filter(Boolean)
    if (ws.length > 1) return tight(ws.slice(-n).join(' '))
    const a = Array.from(tight(raw))
    return a.slice(-Math.min(chars, a.length)).join('')
}
const plist = (x: Mx, key: string): string[] => x.s(key).split(/\s*\|\s*/).filter(Boolean)
const typed = (s: string, k: number): string => {
    const a = Array.from(s)
    return a.slice(0, Math.round(a.length * c01(k))).join('')
}
/** 去掉「词之间用空格隔开」的空格（中文排版不留空格） */
const tight = (s: string): string => s.replace(/(?<=[\u3000-\u9fff\uff00-\uffef])\s+(?=[\u3000-\u9fff\uff00-\uffef])/g, '')
/** 整屏插入时铺一层深色木纹桌面（叠在通用底上） */
function desk(x: Mx): void {
    if (x.alpha) return
    const { c, W, H } = x
    // 浅色卡面：浅橡木桌面
    const light = !x.pal.dark
    c.save()
    const g = c.createLinearGradient(0, 0, W, H)
    g.addColorStop(0, light ? '#E6D7BE' : '#3A2A20')
    g.addColorStop(1, light ? '#C9B391' : '#1E1510')
    c.fillStyle = g
    c.fillRect(0, 0, W, H)
    const r = x.rand(3)
    c.globalAlpha = light ? 0.2 : 0.18
    for (let i = 0; i < 60; i++) {
        const y = r() * H
        c.beginPath()
        c.moveTo(0, y)
        for (let s = 0; s <= 10; s++) c.lineTo((s / 10) * W, y + Math.sin(s * 1.3 + i) * H * 0.006)
        c.strokeStyle = r() > 0.5 ? (light ? '#8C6C4A' : '#000000') : light ? '#F6ECDA' : '#7A5638'
        c.lineWidth = 1 + r() * 3
        c.stroke()
    }
    c.restore()
    const v = c.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75)
    v.addColorStop(0, 'rgba(0,0,0,0)')
    v.addColorStop(1, `rgba(0,0,0,${light ? 0.22 : 0.55})`)
    c.fillStyle = v
    c.fillRect(0, 0, W, H)
}
/** 一张纸：米白、带投影和极淡的颗粒 */
function sheet(x: Mx, bx: number, by: number, w: number, h: number, o: { r?: number; color?: string; shadow?: number } = {}): void {
    const { c, U } = x
    c.save()
    rr(c, bx, by, w, h, o.r ?? 4 * U)
    c.fillStyle = o.color ?? '#F7F4EC'
    c.shadowColor = `rgba(0,0,0,${0.45 * (o.shadow ?? 1)})`
    c.shadowBlur = 30 * U
    c.shadowOffsetY = 10 * U
    c.fill()
    c.restore()
    c.save()
    rr(c, bx, by, w, h, o.r ?? 4 * U)
    c.clip()
    const g = c.createLinearGradient(bx, by, bx + w, by + h)
    g.addColorStop(0, 'rgba(255,255,255,0.25)')
    g.addColorStop(1, 'rgba(120,90,50,0.08)')
    c.fillStyle = g
    c.fillRect(bx, by, w, h)
    c.restore()
}
/** 逐字折行画一段字，返回行数（k < 1 只画前面一部分字） */
function para(x: Mx, s: string, px: number, py: number, maxW: number, size: number, lh: number, o: { color?: string; kind?: 'serif' | 'body' | 'mono' | 'hand' | 'kai'; weight?: number; k?: number; align?: 'left' | 'center' } = {}): number {
    const c = x.c
    const kind = o.kind ?? 'serif'
    const weight = o.weight ?? 600
    const out = wrapWords(c, s, maxW, { size, weight, kind })
    const total = out.reduce((n, l) => n + Array.from(l).length, 0)
    let left = o.k === undefined ? Infinity : Math.round(total * c01(o.k))
    out.forEach((l, i) => {
        if (left <= 0) return
        const a = Array.from(l)
        const shown = a.slice(0, left).join('')
        left -= a.length
        text(c, shown, o.align === 'center' ? px + maxW / 2 : px, py + i * lh, { size, weight, kind, color: o.color ?? INK, align: o.align ?? 'left' })
    })
    return out.length
}
/** 荧光笔：一条半透明的粗笔触从左扫到右 */
function marker(c: C, x0: number, y: number, w: number, h: number, k: number, color: string): void {
    if (k <= 0) return
    c.save()
    c.globalCompositeOperation = 'multiply'
    c.beginPath()
    const ww = w * c01(k)
    c.moveTo(x0, y - h * 0.45)
    c.lineTo(x0 + ww, y - h * 0.5)
    c.lineTo(x0 + ww + h * 0.15, y + h * 0.45)
    c.lineTo(x0 - h * 0.1, y + h * 0.5)
    c.closePath()
    c.fillStyle = color
    c.fill()
    c.restore()
}
/** 橡皮章（圆角框 + 双框线 + 字），k 0..1：从大到小砸下来 */
function inkStamp(x: Mx, s: string, cx: number, cy: number, k: number, o: { size?: number; color?: string; rot?: number; round?: boolean } = {}): void {
    if (k <= 0.002) return
    const { c, U } = x
    const col = o.color ?? '#C8322E'
    const size = (o.size ?? 44) * U
    c.save()
    const sc = k < 0.7 ? lerp(1.9, 0.94, E.p2i(k / 0.7)) : lerp(0.94, 1, E.p2((k - 0.7) / 0.3))
    c.globalAlpha *= c01(k * 4) * 0.88
    about(c, cx, cy, sc, o.rot ?? -0.14)
    const tw = measure(c, s, { size, weight: 900, kind: 'kai' })
    if (o.round) {
        const R = Math.max(tw * 0.62, size * 1.1)
        c.beginPath()
        c.arc(cx, cy, R, 0, Math.PI * 2)
        c.strokeStyle = col
        c.lineWidth = size * 0.1
        c.stroke()
        c.beginPath()
        c.arc(cx, cy, R * 0.86, 0, Math.PI * 2)
        c.lineWidth = size * 0.04
        c.stroke()
    } else {
        const w = tw + size * 0.9
        const h = size * 1.6
        rr(c, cx - w / 2, cy - h / 2, w, h, size * 0.18)
        c.strokeStyle = col
        c.lineWidth = size * 0.1
        c.stroke()
        rr(c, cx - w / 2 + size * 0.16, cy - h / 2 + size * 0.16, w - size * 0.32, h - size * 0.32, size * 0.1)
        c.lineWidth = size * 0.035
        c.stroke()
    }
    text(c, s, cx, cy + size * 0.04, { size, weight: 900, kind: 'kai', color: col, align: 'center' })
    c.restore()
}
/** 手写圈（不太规整的椭圆，k 0..1 画出来） */
function handRing(c: C, cx: number, cy: number, rx: number, ry: number, k: number, color: string, lw: number, seed = 1): void {
    if (k <= 0) return
    c.beginPath()
    const N = 48
    for (let i = 0; i <= N * c01(k); i++) {
        const t = i / N
        const a = -Math.PI * 0.6 + t * Math.PI * 2.15
        const wob = 1 + 0.05 * Math.sin(t * 9 + seed) + 0.04 * t
        const px = cx + Math.cos(a) * rx * wob
        const py = cy + Math.sin(a) * ry * wob
        if (i) c.lineTo(px, py)
        else c.moveTo(px, py)
    }
    c.strokeStyle = color
    c.lineWidth = lw
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.stroke()
}
/** 中文手写字体：有汉字用楷体，否则用手写体 */
const handKind = (s: string): 'kai' | 'hand' => (/[\u4e00-\u9fff]/.test(s) ? 'kai' : 'hand')
/** 金额 → 中文大写（整数部分，到亿） */
function cnUpper(n: number): string {
    const d = '零壹贰叁肆伍陆柒捌玖'
    const u = ['', '拾', '佰', '仟']
    const big = ['', '万', '亿']
    let v = Math.floor(Math.abs(n))
    if (!v) return '零'
    let out = ''
    let g = 0
    while (v > 0) {
        const part = v % 10000
        v = Math.floor(v / 10000)
        let s = ''
        let zero = false
        for (let i = 3; i >= 0; i--) {
            const digit = Math.floor(part / Math.pow(10, i)) % 10
            if (digit) {
                if (zero) s += '零'
                s += d[digit] + u[i]
                zero = false
            } else if (s) zero = true
        }
        if (s) out = s + big[g] + out
        else if (out && !out.startsWith('零')) out = '零' + out
        g++
    }
    return out.replace(/零+$/, '')
}

// ── 超大支票颁奖 ─────────────────────────────────────────────────────

const bigCheque: MvArt = {
    id: 'big-cheque',
    uses: ['brand', 'accent', 'accent2', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 4.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'type', gain: -18 },
        { at: 1.3, sfx: 'type', gain: -18 },
        { at: 2.4, sfx: 'type', gain: -18 },
        { at: 3.4, sfx: 'ta-da', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const payee = x.s('payee') || x.brand
        const issuer = x.s('issuer') || x.brand
        const signer = x.s('signer') || issuer
        const amt = x.s('amount')
        const num = Number(amt.replace(/[^\d.]/g, '')) || 0
        const words = x.s('words') || `${cnUpper(num)}${x.s('unit')}`
        const W0 = 900
        const H0 = 400
        const hand = '#1F3A8A'
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.03, dy: 60 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            sheet(x, 0, 0, w, h, { color: '#F4EFE2' })
            c.save()
            rr(c, 0, 0, w, h, 4 * U)
            c.clip()
            c.fillStyle = pal.accent
            c.fillRect(0, 0, 14 * U, h)
            // 底纹
            c.globalAlpha = 0.06
            for (let i = 0; i < 40; i++) line(c, 0, i * 12 * U, w, i * 12 * U - 60 * U, '#6B5A3A', 1 * U)
            c.restore()
            markTile(x, 40 * U, 26 * U, 46 * U, { r: 11 * U })
            text(c, issuer, 100 * U, 49 * U, { size: 27 * U, weight: 900, color: INK, maxW: w - 360 * U })
            text(c, x.s('number'), w - 36 * U, 40 * U, { size: 18 * U, weight: 700, kind: 'mono', color: al(INK, 0.6), align: 'right' })
            // 日期
            text(c, '日期', w - 310 * U, 100 * U, { size: 18 * U, weight: 700, color: al(INK, 0.6) })
            line(c, w - 250 * U, 112 * U, w - 40 * U, 112 * U, al(INK, 0.4), 1.2 * U)
            text(c, typed(x.s('date'), x.k(0.4, 0.3, E.lin)), w - 240 * U, 94 * U, { size: 32 * U, weight: 500, kind: handKind(x.s('date')), color: hand, maxW: 200 * U })
            // 收款人 + 金额框
            text(c, '收款人', 40 * U, 170 * U, { size: 19 * U, weight: 700, color: al(INK, 0.6) })
            line(c, 120 * U, 184 * U, w - 270 * U, 184 * U, al(INK, 0.4), 1.2 * U)
            text(c, typed(payee, x.k(0.6, 0.6, E.lin)), 130 * U, 162 * U, { size: 46 * U, weight: 500, kind: handKind(payee), color: hand, maxW: w - 410 * U })
            rr(c, w - 250 * U, 132 * U, 210 * U, 64 * U, 6 * U)
            c.fillStyle = '#FFFFFF'
            c.fill()
            c.strokeStyle = al(INK, 0.35)
            c.lineWidth = 1.5 * U
            c.stroke()
            text(c, `${x.s('currency')}${typed(amt, x.k(1.3, 0.6, E.lin))}`, w - 232 * U, 165 * U, { size: 40 * U, weight: 900, kind: 'num', color: hand, maxW: 180 * U })
            // 大写金额
            line(c, 40 * U, 252 * U, w - 40 * U, 252 * U, al(INK, 0.4), 1.2 * U)
            text(c, typed(words, x.k(1.9, 0.7, E.lin)), 50 * U, 232 * U, { size: 34 * U, weight: 500, kind: 'kai', color: hand, maxW: w - 100 * U })
            // 用途 + 签名
            text(c, '用途', 40 * U, 330 * U, { size: 18 * U, weight: 700, color: al(INK, 0.6) })
            line(c, 90 * U, 342 * U, 420 * U, 342 * U, al(INK, 0.4), 1.2 * U)
            text(c, typed(x.s('memo'), x.k(2.4, 0.5, E.lin)), 100 * U, 324 * U, { size: 28 * U, weight: 500, kind: handKind(x.s('memo')), color: hand, maxW: 316 * U })
            line(c, w - 380 * U, 342 * U, w - 40 * U, 342 * U, al(INK, 0.4), 1.2 * U)
            text(c, '签名', w - 380 * U, 364 * U, { size: 14 * U, weight: 700, color: al(INK, 0.5) })
            text(c, typed(signer, x.k(2.8, 0.6, E.lin)), w - 360 * U, 312 * U, { size: 52 * U, weight: 500, kind: handKind(signer), color: hand, maxW: 320 * U })
            // 最后整张往上一抬，冒出彩带光
            const up = x.k(3.4, 0.5, backOut(1.6))
            if (up > 0) {
                const r = x.rand(5)
                for (let i = 0; i < 28; i++) {
                    const a = r() * Math.PI * 2
                    const d = (80 + r() * 200) * U * up
                    const px = w / 2 + Math.cos(a) * d * 1.5
                    const py = h / 2 + Math.sin(a) * d * 0.7 - 30 * U * up
                    c.save()
                    c.globalAlpha *= 1 - c01((x.T - 3.4) / 1.4)
                    c.translate(px, py)
                    c.rotate(a + x.t * 3)
                    c.fillStyle = [pal.accent, pal.accent2, '#FFC53D', '#2BD67B'][i % 4]
                    c.fillRect(-9 * U, -4.5 * U, 18 * U, 9 * U)
                    c.restore()
                }
            }
        }
        c.restore()
    }
}

// ── 蓝图逐笔绘制 ─────────────────────────────────────────────────────

const blueprint: MvArt = {
    id: 'blueprint',
    uses: ['brand', LOOK_FULL],
    still: 4.6,
    sounds: [
        { at: 0.1, sfx: 'page', gain: -16 },
        { at: 0.4, sfx: 'swipe-text', gain: -18 },
        { at: 1.6, sfx: 'swipe-text', gain: -18 },
        { at: 2.8, sfx: 'type', gain: -18 },
        { at: 3.6, sfx: 'swipe-text', gain: -12 }
    ],
    draw: (x) => {
        const { c, U } = x
        desk(x)
        const W0 = 760
        const H0 = 1000
        const ln = '#DCE8FF'
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.04 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            sheet(x, 0, 0, w, h, { color: '#1C3F8C', r: 2 * U })
            c.save()
            c.globalAlpha = 0.12
            for (let i = 0; i < 40; i++) {
                line(c, i * 20 * U, 0, i * 20 * U, h, ln, 0.8 * U)
                line(c, 0, i * 25 * U, w, i * 25 * U, ln, 0.8 * U)
            }
            c.restore()
            c.strokeStyle = ln
            c.lineWidth = 2 * U
            c.strokeRect(16 * U, 16 * U, w - 32 * U, h - 32 * U)
            // 画线：每一段按进度画出来
            const seg = (pts: Array<[number, number]>, at: number, dur: number, lw = 2.5): void => {
                const k = x.k(at, dur, E.p2io)
                if (k <= 0) return
                let tot = 0
                for (let i = 1; i < pts.length; i++) tot += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
                let left = tot * k
                c.beginPath()
                c.moveTo(pts[0][0] * U, pts[0][1] * U)
                for (let i = 1; i < pts.length && left > 0; i++) {
                    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
                    const f = Math.min(1, left / d)
                    c.lineTo(lerp(pts[i - 1][0], pts[i][0], f) * U, lerp(pts[i - 1][1], pts[i][1], f) * U)
                    left -= d
                }
                c.strokeStyle = ln
                c.lineWidth = lw * U
                c.lineJoin = 'round'
                c.stroke()
            }
            const gy = 560
            seg([[60, gy], [700, gy]], 0.3, 0.5)
            for (let i = 0; i < 16; i++) seg([[70 + i * 40, gy], [55 + i * 40, gy + 14]], 0.5 + i * 0.02, 0.15, 1.5)
            seg([[150, gy], [150, 360], [380, 220], [610, 360], [610, gy]], 0.7, 0.9)
            seg([[130, 372], [380, 205], [630, 372]], 1.4, 0.5)
            const win = (x0: number, y0: number, ww: number, hh: number, at: number): void => {
                seg([[x0, y0], [x0 + ww, y0], [x0 + ww, y0 + hh], [x0, y0 + hh], [x0, y0]], at, 0.35, 2)
                seg([[x0 + ww / 2, y0], [x0 + ww / 2, y0 + hh]], at + 0.25, 0.15, 1.5)
            }
            win(190, 390, 70, 60, 1.6)
            win(290, 390, 70, 60, 1.75)
            win(400, 390, 70, 60, 1.9)
            win(500, 390, 70, 60, 2.05)
            win(190, 470, 120, 80, 2.2)
            seg([[420, gy], [420, 470], [480, 470], [480, gy]], 2.3, 0.35, 2)
            const ck = x.k(2.0, 0.4, E.p2io)
            if (ck > 0) {
                c.beginPath()
                c.arc(380 * U, 290 * U, 24 * U * ck, 0, Math.PI * 2)
                c.strokeStyle = ln
                c.lineWidth = 2 * U
                c.stroke()
                line(c, 356 * U, 290 * U, 404 * U, 290 * U, al(ln, ck), 1.5 * U)
                line(c, 380 * U, 266 * U, 380 * U, 314 * U, al(ln, ck), 1.5 * U)
            }
            // 轴号 + 尺寸
            ;['A', 'B', 'C'].forEach((l, i) => {
                const k = x.k(0.3 + i * 0.1, 0.3)
                const ax = (150 + i * 230) * U
                c.save()
                c.globalAlpha *= k
                c.beginPath()
                c.arc(ax, 80 * U, 18 * U, 0, Math.PI * 2)
                c.strokeStyle = ln
                c.lineWidth = 1.5 * U
                c.stroke()
                text(c, l, ax, 81 * U, { size: 16 * U, weight: 700, kind: 'mono', color: ln, align: 'center' })
                c.setLineDash([6 * U, 4 * U])
                line(c, ax, 98 * U, ax, gy * U, al(ln, 0.35), 1 * U)
                c.setLineDash([])
                c.restore()
            })
            const dk = x.k(2.6, 0.5)
            if (dk > 0) {
                c.save()
                c.globalAlpha *= dk
                line(c, 150 * U, 600 * U, 610 * U, 600 * U, ln, 1.2 * U)
                text(c, '12 000', 380 * U, 620 * U, { size: 15 * U, weight: 700, kind: 'mono', color: ln, align: 'center' })
                line(c, 660 * U, 220 * U, 660 * U, gy * U, ln, 1.2 * U)
                c.save()
                c.translate(684 * U, 390 * U)
                c.rotate(-Math.PI / 2)
                text(c, '6 800', 0, 0, { size: 15 * U, weight: 700, kind: 'mono', color: ln, align: 'center' })
                c.restore()
                text(c, `${x.s('title')}  比例 ${x.s('scaleNote')}`, 60 * U, 660 * U, { size: 17 * U, weight: 700, color: ln })
                c.restore()
            }
            // 图签
            const ty = 700 * U
            const tk = x.k(2.8, 0.5, E.p2io)
            c.save()
            c.globalAlpha *= tk
            c.strokeStyle = ln
            c.lineWidth = 2 * U
            c.strokeRect(40 * U, ty, w - 80 * U, 240 * U)
            line(c, 40 * U, ty + 150 * U, w - 40 * U, ty + 150 * U, ln, 1.5 * U)
            line(c, 300 * U, ty + 150 * U, 300 * U, ty + 240 * U, ln, 1.5 * U)
            line(c, 500 * U, ty + 150 * U, 500 * U, ty + 240 * U, ln, 1.5 * U)
            text(c, '项目', 56 * U, ty + 26 * U, { size: 13 * U, weight: 700, color: al(ln, 0.7) })
            text(c, typed(x.s('project'), x.k(3.0, 0.6, E.lin)), 56 * U, ty + 90 * U, { size: 52 * U, weight: 900, color: '#FFFFFF' })
            const cell = (lab: string, v: string, cx: number): void => {
                text(c, lab, cx, ty + 172 * U, { size: 12 * U, weight: 700, color: al(ln, 0.7) })
                text(c, v, cx, ty + 210 * U, { size: 24 * U, weight: 800, kind: 'mono', color: '#FFFFFF' })
            }
            cell('绘图', x.s('drawn') || x.brand, 56 * U)
            cell('比例', x.s('scaleNote'), 316 * U)
            cell('图号', x.s('sheetNo'), 516 * U)
            // 落点：项目名写完，用白笔圈一圈（审图时的修订圈）
            const pw = Math.min(w - 140 * U, measure(c, x.s('project'), { size: 52 * U, weight: 900 }))
            handRing(c, 56 * U + pw / 2, ty + 90 * U, pw / 2 + 34 * U, 46 * U, x.k(3.6, 0.5, E.p2io), '#FFFFFF', 3 * U, 4)
            c.restore()
            // 压在图纸右下角的铅笔
            pencil(c, w * 0.8, h - 26 * U, 430 * U, -0.36, x.k(0.05, 0.6))
        }
        c.restore()
    }
}
/** 一支黄色六棱铅笔（中心在 cx, cy，长 len，rot 弧度；k 0..1 入场时从右下滑进来） */
function pencil(c: C, cx: number, cy: number, len: number, rot: number, k = 1): void {
    if (k <= 0) return
    const w = len * 0.055
    c.save()
    c.globalAlpha *= c01(k * 2)
    c.translate(cx + (1 - k) * len * 0.3, cy + (1 - k) * len * 0.12)
    c.rotate(rot)
    c.shadowColor = 'rgba(0,0,0,0.45)'
    c.shadowBlur = w * 0.8
    c.shadowOffsetY = w * 0.4
    c.fillStyle = '#E8B92E'
    c.fillRect(-len / 2, -w / 2, len * 0.82, w)
    c.shadowColor = 'rgba(0,0,0,0)'
    c.fillStyle = 'rgba(255,255,255,0.35)'
    c.fillRect(-len / 2, -w / 2 + w * 0.12, len * 0.82, w * 0.2)
    c.fillStyle = 'rgba(120,80,0,0.25)'
    c.fillRect(-len / 2, w * 0.18, len * 0.82, w * 0.32)
    // 橡皮头 + 铁箍
    c.fillStyle = '#B9BCC2'
    c.fillRect(-len / 2 - w * 0.9, -w / 2, w * 0.9, w)
    c.fillStyle = '#E58A8A'
    c.fillRect(-len / 2 - w * 1.9, -w / 2, w * 1.0, w)
    // 削好的木头 + 笔芯
    const x0 = -len / 2 + len * 0.82
    c.beginPath()
    c.moveTo(x0, -w / 2)
    c.lineTo(len / 2 - w * 0.6, -w * 0.12)
    c.lineTo(len / 2 - w * 0.6, w * 0.12)
    c.lineTo(x0, w / 2)
    c.closePath()
    c.fillStyle = '#E7C9A0'
    c.fill()
    c.beginPath()
    c.moveTo(len / 2 - w * 1.6, -w * 0.2)
    c.lineTo(len / 2, 0)
    c.lineTo(len / 2 - w * 1.6, w * 0.2)
    c.closePath()
    c.fillStyle = '#3A3A3E'
    c.fill()
    c.restore()
}

// ── 登机牌路线盖章 ───────────────────────────────────────────────────

const boardingPass: MvArt = {
    id: 'boarding-pass',
    uses: ['brand', 'handle', 'accent', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.7, sfx: 'swipe-text', gain: -18 },
        { at: 1.6, sfx: 'page', gain: -14 },
        { at: 2.2, sfx: 'stamp', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const W0 = 720
        const H0 = 260
        const tearAt = 1.6
        const stampAt = 2.2
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: sideAy(x) }) > 0) {
            const mainW = 540 * U
            const stubW = 170 * U
            const h = H0 * U
            const tear = x.k(tearAt, 0.4, E.p3io)
            // 主票
            sheet(x, 0, 0, mainW, h, { color: '#FBF8F1', r: 14 * U })
            c.save()
            rr(c, 0, 0, mainW, h, 14 * U)
            c.clip()
            c.fillStyle = pal.accent
            c.fillRect(0, 0, mainW, 46 * U)
            c.restore()
            text(c, x.brand, 22 * U, 23 * U, { size: 17 * U, weight: 900, color: '#FFFFFF' })
            text(c, '登机牌', mainW - 22 * U, 23 * U, { size: 14 * U, weight: 800, color: 'rgba(255,255,255,0.85)', align: 'right' })
            text(c, '出发', 26 * U, 74 * U, { size: 12 * U, weight: 700, color: al(INK, 0.5) })
            text(c, '到达', 330 * U, 74 * U, { size: 12 * U, weight: 700, color: al(INK, 0.5) })
            const fk = x.k(0.3, 0.4)
            text(c, x.s('from'), 24 * U, 124 * U, { size: 54 * U, weight: 900, color: INK, a: fk, maxW: 200 * U })
            text(c, x.s('to'), 328 * U, 124 * U, { size: 54 * U, weight: 900, color: INK, a: x.k(0.9, 0.4), maxW: 200 * U })
            // 航线虚线 + 小飞机
            const pk = x.k(0.6, 0.8, E.p2io)
            c.setLineDash([5 * U, 5 * U])
            line(c, 230 * U, 116 * U, lerp(230, 320, pk) * U, 116 * U, al(INK, 0.4), 2 * U)
            c.setLineDash([])
            glyph(c, 'plane', lerp(230, 312, pk) * U, 116 * U, 22 * U, pal.accent, { fill: true })
            const info: Array<[string, string]> = [['乘客', x.s('passenger') || x.handle || x.brand], ['登机口', x.s('gate')], ['座位', x.s('seat')], ['登机', x.s('boards')]]
            info.forEach(([l, v], i) => {
                const ix = (26 + [0, 210, 320, 420][i]) * U
                text(c, l, ix, 180 * U, { size: 12 * U, weight: 700, color: al(INK, 0.5) })
                text(c, v, ix, 210 * U, { size: 19 * U, weight: 900, color: INK, maxW: i === 0 ? 180 * U : 90 * U })
            })
            // 副券：撕开时往右挪一点再斜一下
            c.save()
            c.translate(mainW + tear * 30 * U, tear * 16 * U)
            about(c, stubW / 2, h / 2, 1, tear * 0.08)
            sheet(x, 0, 0, stubW, h, { color: '#FBF8F1', r: 14 * U })
            c.setLineDash([4 * U, 4 * U])
            line(c, 1 * U, 10 * U, 1 * U, h - 10 * U, al(INK, 0.3), 1.5 * U)
            c.setLineDash([])
            c.save()
            rr(c, 0, 0, stubW, h, 14 * U)
            c.clip()
            c.fillStyle = pal.accent
            c.fillRect(0, 0, stubW, 46 * U)
            c.restore()
            text(c, x.s('seat'), stubW / 2, 90 * U, { size: 34 * U, weight: 900, kind: 'num', color: INK, align: 'center' })
            for (let i = 0; i < 28; i++) c.fillRect(20 * U + i * 4.6 * U, h - 70 * U, (i % 3 === 0 ? 3 : 1.5) * U, 44 * U)
            inkStamp(x, x.s('stamp'), stubW / 2, 150 * U, x.k(stampAt, 0.4), { size: 20, color: '#C8322E', rot: -0.2 })
            c.restore()
        }
        c.restore()
    }
}

// ── 书页荧光笔划重点 ─────────────────────────────────────────────────

const BOOK_FILL = ['第一版很少就是最后留下的那一版。它让你看清什么值得保留，什么可以放下。', '真正的进展往往看起来很普通，普通到你几乎注意不到它。', '所以别急着一次做完，先把今天能做的那一步做好。']
const bookHighlight: MvArt = {
    id: 'book-highlight',
    uses: ['accent2', LOOK_FULL],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -14 },
        { at: 1.0, sfx: 'swipe-text', gain: -12 },
        { at: 2.2, sfx: 'type', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const raw = x.s('line')
        const ln = tight(raw)
        const hl = tight(x.s('highlight')) || ln
        // 贴近拍的一页书：竖屏按区域的高宽比把书页拉长（字大、行数多），别的画幅按书页比例放在中间
        const W0 = 600
        const H0 = Math.round(clamp((W0 * x.R.h) / Math.max(1, x.R.w), 790, 1100))
        c.save()
        if (stage(x, W0, H0, 0.02, { from: 0.94 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            sheet(x, 0, 0, w, h, { color: '#F1EADA', r: 2 * U })
            const g = c.createLinearGradient(0, 0, 60 * U, 0)
            g.addColorStop(0, 'rgba(0,0,0,0.18)')
            g.addColorStop(1, 'rgba(0,0,0,0)')
            c.fillStyle = g
            c.fillRect(0, 0, 60 * U, h)
            text(c, x.s('chapter'), w / 2, 56 * U, { size: 18 * U, weight: 600, kind: 'serif', color: al(INK, 0.5), align: 'center', maxW: w - 120 * U })
            const fs = 36 * U
            const lh = 60 * U
            const mx = 56 * U
            const mw = w - 112 * U
            let y = 130 * U
            y += para(x, BOOK_FILL[0], mx, y, mw, fs, lh, { color: al(INK, 0.75) }) * lh + lh * 0.25
            // 关键句：单独一段，荧光笔从头扫到尾
            const hi = ln.indexOf(hl)
            const lines = wrapWords(c, raw, mw, { size: fs, weight: 700, kind: 'serif' })
            const mk = x.k(1.0, 0.9, E.p2io)
            const mcol = x.s('marker') || pal.accent2
            let ci = 0
            const total = Array.from(hl).length
            lines.forEach((l, li) => {
                const ly = y + li * lh
                let px = mx
                for (const ch of Array.from(l)) {
                    const cw = measure(c, ch, { size: fs, weight: 700, kind: 'serif' })
                    const inHl = hi >= 0 && ci >= Array.from(ln.slice(0, hi)).length && ci < Array.from(ln.slice(0, hi)).length + total
                    if (inHl) {
                        const idx = ci - Array.from(ln.slice(0, hi)).length
                        const f = c01(mk * total - idx)
                        marker(c, px, ly, cw * f + 1, fs * 1.1, f > 0 ? 1 : 0, al(mcol, 0.55))
                    }
                    px += cw
                    ci++
                }
                text(c, l, mx, ly, { size: fs, weight: 700, kind: 'serif', color: INK })
            })
            const keyY = y
            y += lines.length * lh + lh * 0.25
            y += para(x, BOOK_FILL[1], mx, y, mw, fs, lh, { color: al(INK, 0.75) }) * lh + lh * 0.25
            // 书页够长（竖屏）才排第三段，批注要留在页码上面
            const n3 = wrapWords(c, BOOK_FILL[2], mw, { size: fs, weight: 600, kind: 'serif' }).length
            if (y + n3 * lh + 170 * U < h) y += para(x, BOOK_FILL[2], mx, y, mw, fs, lh, { color: al(INK, 0.75) }) * lh
            // 页边批注 + 弯箭头，钢笔跟着写
            const note = tight(x.s('note'))
            const nk = x.k(2.2, 0.8, E.lin)
            const ny = Math.min(h - 110 * U, y + 50 * U)
            const nx = w * 0.42
            const nSize = 44 * U
            if (nk > 0) {
                const shown = typed(note, nk)
                const tw = text(c, shown, nx, ny, { size: nSize, weight: 500, kind: handKind(note), color: '#1F3A8A', maxW: w - mx - nx })
                const ak = x.k(2.0, 0.4, E.p2io)
                c.beginPath()
                c.moveTo(mx - 24 * U, keyY - lh * 0.3)
                c.quadraticCurveTo(mx - 46 * U, lerp(keyY, ny, 0.6), lerp(mx - 24 * U, nx - 14 * U, ak), lerp(keyY, ny, ak))
                c.strokeStyle = '#1F3A8A'
                c.lineWidth = 2.5 * U
                c.lineCap = 'round'
                c.stroke()
                const off = x.k(3.15, 0.4, E.p2i)
                if (off < 1) {
                    c.save()
                    c.globalAlpha *= 1 - off
                    pen(c, nx + tw + 4 * U + off * 160 * U, ny + nSize * 0.3 + off * 120 * U, 330 * U)
                    c.restore()
                }
            }
            text(c, '47', w / 2, h - 40 * U, { size: 17 * U, weight: 600, kind: 'serif', color: al(INK, 0.45), align: 'center' })
        }
        c.restore()
    }
}

// ── 书堆抽出封面 ─────────────────────────────────────────────────────

const SPINE = ['#2A3550', '#7A2E2A', '#B8762A', '#24503A', '#4A3A6A']
const bookStack: MvArt = {
    id: 'book-stack',
    uses: ['brand', 'accent', LOOK_FULL],
    still: 4.4,
    sounds: [
        { at: 0.35, sfx: 'thud', gain: -16 },
        { at: 0.6, sfx: 'thud', gain: -16 },
        { at: 0.85, sfx: 'thud', gain: -16 },
        { at: 1.5, sfx: 'whoosh-down', gain: -14 },
        { at: 2.5, sfx: 'whoosh-up', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const titles = plist(x, 'titles').slice(0, 4)
        const top = tight(x.s('title'))
        const author = x.s('author') || x.brand
        const n = titles.length
        const W0 = 640
        const H0 = 1000
        const coverAt = 2.5
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const bh = 64 * U
            const baseY = H0 * U - 40 * U
            // 下面那摞：一本本落下
            for (let i = 0; i < n; i++) {
                // 一本接一本落在桌上（从上方 320U 落下，不从画面外飞进来）
                const at = 0.05 + i * 0.25
                const k = x.k(at, 0.3, E.p3i)
                if (k <= 0) continue
                const y = lerp(baseY - (i + 1) * bh - 320 * U, baseY - (i + 1) * bh, k)
                const bw = (500 - (i % 2) * 30) * U
                const bx = (w - bw) / 2 + ((i * 37) % 30 - 15) * U
                c.save()
                about(c, bx + bw / 2, y + bh / 2, 1, (1 - k) * 0.2 + ((i % 3) - 1) * 0.015)
                rr(c, bx, y, bw, bh, 6 * U)
                c.fillStyle = SPINE[i % SPINE.length]
                c.shadowColor = 'rgba(0,0,0,0.5)'
                c.shadowBlur = 12 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.fillStyle = '#EDE6D6'
                c.fillRect(bx + bw - 12 * U, y + 6 * U, 8 * U, bh - 12 * U)
                line(c, bx + 30 * U, y + 10 * U, bx + 30 * U, y + bh - 10 * U, 'rgba(255,215,140,0.5)', 1.5 * U)
                text(c, titles[i], bx + 50 * U, y + bh / 2, { size: 28 * U, weight: 800, kind: 'serif', color: '#F2E6CC', maxW: bw - 90 * U })
                c.restore()
            }
            // 最上面那本：平放落下 → 立起来转向镜头
            const dk = x.k(1.5, 0.45, E.p3i)
            if (dk > 0) {
                const stand = x.k(coverAt, 0.7, E.p3io)
                const stackTop = baseY - n * bh
                const cw = 510 * U
                const ch = 680 * U
                const cx = w / 2
                const flatY = lerp(stackTop - bh - 320 * U, stackTop - bh, dk)
                c.save()
                if (stand <= 0) {
                    // 平放：只看到书脊
                    rr(c, cx - 270 * U, flatY, 540 * U, bh, 6 * U)
                    c.fillStyle = pal.accent
                    c.shadowColor = 'rgba(0,0,0,0.5)'
                    c.shadowBlur = 14 * U
                    c.fill()
                    c.shadowColor = 'rgba(0,0,0,0)'
                    text(c, top, cx - 230 * U, flatY + bh / 2, { size: 26 * U, weight: 900, kind: 'serif', color: '#FFFFFF', maxW: 330 * U })
                    text(c, author, cx + 250 * U, flatY + bh / 2, { size: 16 * U, weight: 700, color: 'rgba(255,255,255,0.8)', align: 'right' })
                } else {
                    const cy = lerp(flatY + bh / 2, stackTop - ch / 2 - 10 * U, stand)
                    about(c, cx, cy, 1, 0, lerp(0.1, 1, stand))
                    rr(c, cx - cw / 2, cy - ch / 2, cw, ch, 8 * U)
                    const g = c.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0)
                    g.addColorStop(0, al(pal.accent, 0.85))
                    g.addColorStop(0.06, pal.accent)
                    g.addColorStop(1, pal.accent)
                    c.fillStyle = g
                    c.shadowColor = 'rgba(0,0,0,0.5)'
                    c.shadowBlur = 30 * U
                    c.fill()
                    c.shadowColor = 'rgba(0,0,0,0)'
                    c.strokeStyle = 'rgba(255,255,255,0.35)'
                    c.lineWidth = 2 * U
                    c.strokeRect(cx - cw / 2 + 24 * U, cy - ch / 2 + 24 * U, cw - 48 * U, ch - 48 * U)
                    para(x, x.s('title'), cx - cw / 2 + 50 * U, cy - ch / 2 + 130 * U, cw - 100 * U, 76 * U, 92 * U, { color: '#FFFFFF', kind: 'serif', weight: 900, align: 'center' })
                    line(c, cx - 50 * U, cy + 40 * U, cx + 50 * U, cy + 40 * U, 'rgba(255,255,255,0.6)', 2 * U)
                    text(c, x.s('blurb'), cx, cy + 80 * U, { size: 22 * U, weight: 700, kind: 'serif', color: 'rgba(255,255,255,0.85)', align: 'center' })
                    text(c, author, cx, cy + ch / 2 - 60 * U, { size: 24 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                }
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 证书展开盖火漆 ───────────────────────────────────────────────────

/** 火漆印：不规则的红色圆饼 + 中间压一个字 */
function waxSeal(x: Mx, cx: number, cy: number, r: number, k: number, letter: string): void {
    if (k <= 0) return
    const c = x.c
    c.save()
    const sc = k < 0.6 ? lerp(1.8, 0.92, E.p2i(k / 0.6)) : lerp(0.92, 1, E.p2((k - 0.6) / 0.4))
    about(c, cx, cy, sc, -0.2)
    c.globalAlpha *= c01(k * 4)
    c.beginPath()
    for (let i = 0; i <= 24; i++) {
        const a = (i / 24) * Math.PI * 2
        const rr2 = r * (1 + 0.08 * Math.sin(i * 2.7) + 0.05 * Math.cos(i * 5.1))
        if (i) c.lineTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2)
        else c.moveTo(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2)
    }
    const g = c.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r * 1.1)
    g.addColorStop(0, '#E2513A')
    g.addColorStop(1, '#8A1F14')
    c.fillStyle = g
    c.shadowColor = 'rgba(0,0,0,0.4)'
    c.shadowBlur = r * 0.4
    c.fill()
    c.shadowColor = 'rgba(0,0,0,0)'
    c.beginPath()
    c.arc(cx, cy, r * 0.66, 0, Math.PI * 2)
    c.strokeStyle = 'rgba(70,10,5,0.5)'
    c.lineWidth = r * 0.07
    c.stroke()
    text(c, letter, cx, cy + r * 0.04, { size: r * 0.8, weight: 900, kind: 'serif', color: 'rgba(70,10,5,0.65)', align: 'center' })
    c.restore()
}
const certificate: MvArt = {
    id: 'certificate',
    uses: ['brand', 'accent', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.2,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -14 },
        { at: 0.9, sfx: 'type', gain: -18 },
        { at: 1.9, sfx: 'stamp', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const name = x.s('name') || x.brand
        const W0 = 700
        const H0 = 480
        c.save()
        if (stage(x, W0, H0, 0.02, { ay: sideAy(x) }) > 0) {
            const w = W0 * U
            const h = H0 * U
            // 展开：从卷起的一条往下展
            const open = x.k(0.05, 0.6, E.p3io)
            const vh = lerp(40 * U, h, open)
            c.save()
            c.beginPath()
            c.rect(-20 * U, -20 * U, w + 40 * U, vh + 20 * U)
            c.clip()
            sheet(x, 0, 0, w, h, { color: '#F3E7CF' })
            const bc = mixWarm(pal.accent)
            c.strokeStyle = bc
            c.lineWidth = 6 * U
            c.strokeRect(20 * U, 20 * U, w - 40 * U, h - 40 * U)
            c.lineWidth = 1.5 * U
            c.strokeRect(32 * U, 32 * U, w - 64 * U, h - 64 * U)
            text(c, x.s('heading'), w / 2, 92 * U, { size: 42 * U, weight: 900, kind: 'serif', color: INK, align: 'center', ls: 0.3 })
            text(c, x.s('kind'), w / 2, 136 * U, { size: 17 * U, weight: 700, kind: 'serif', color: al(INK, 0.6), align: 'center' })
            text(c, '特此颁发给', w / 2, 176 * U, { size: 15 * U, weight: 600, kind: 'serif', color: al(INK, 0.5), align: 'center' })
            const nk = x.k(0.9, 0.7, E.lin)
            text(c, typed(name, nk), w / 2, 238 * U, { size: 54 * U, weight: 500, kind: handKind(name), color: INK, align: 'center', maxW: w - 160 * U })
            line(c, 150 * U, 274 * U, w - 150 * U, 274 * U, al(INK, 0.3), 1.2 * U)
            text(c, x.s('reason'), w / 2, 306 * U, { size: 17 * U, weight: 600, kind: 'serif', color: al(INK, 0.75), align: 'center', maxW: w - 160 * U })
            line(c, 80 * U, h - 90 * U, 260 * U, h - 90 * U, al(INK, 0.35), 1.2 * U)
            text(c, x.brand, 170 * U, h - 106 * U, { size: 24 * U, weight: 500, kind: handKind(x.brand), color: '#1F3A8A', align: 'center' })
            text(c, '颁发人', 170 * U, h - 70 * U, { size: 12 * U, weight: 600, color: al(INK, 0.5), align: 'center' })
            line(c, w - 330 * U, h - 90 * U, w - 170 * U, h - 90 * U, al(INK, 0.35), 1.2 * U)
            text(c, '今天', w - 250 * U, h - 106 * U, { size: 24 * U, weight: 500, kind: 'kai', color: '#1F3A8A', align: 'center' })
            text(c, '日期', w - 250 * U, h - 70 * U, { size: 12 * U, weight: 600, color: al(INK, 0.5), align: 'center' })
            c.restore()
            // 卷轴边
            if (open < 1) {
                // 透明底卡：卷轴收在证书框里（快展开完时原来会伸出证书下沿 18U、左右各 6U，贴着区域边就出区域）
                const ry = x.alpha ? Math.min(vh, h - 18 * U) : vh
                const ox = x.alpha ? 0 : 6 * U
                const g = c.createLinearGradient(0, ry - 18 * U, 0, ry + 18 * U)
                g.addColorStop(0, '#E9DABA')
                g.addColorStop(0.5, '#FFF6DE')
                g.addColorStop(1, '#C9B48A')
                rr(c, -ox, ry - 18 * U, w + ox * 2, 36 * U, 18 * U)
                c.fillStyle = g
                c.fill()
            }
            waxSeal(x, w - 110 * U, h - 110 * U, 52 * U, x.k(1.9, 0.45), Array.from(x.brand)[0] ?? '印')
        }
        c.restore()
    }
}
/** 证书边框色：主色压暗一点 */
function mixWarm(col: string): string {
    if (!/^#[0-9a-f]{6}$/i.test(col)) return '#B5532E'
    const p = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16))
    return `#${p.map((v) => Math.round(v * 0.75).toString(16).padStart(2, '0')).join('')}`
}

// ── 好评文件上的计数筹码 ─────────────────────────────────────────────

const REVIEWS = ['上手十分钟就出了第一条视频。', '第一个月就回本了。', '客户第一眼就看出不一样。', '我们每周至少省下半天。', '用了就回不去了。', '每一分钱都值。', '回复快得出乎意料。', '整个团队都在用。', '今年最好的一笔投入。', '几分钟就搭好了。']
const REV_NAME = ['林夏', '陈一鸣', '周可', '小周', '王乐', '苏柚', '李想', '赵欣', '阿杰', '安安']
const chipStamp: MvArt = {
    id: 'chip-stamp-over-doc',
    uses: ['brand', ['accent', [{ key: 'by', not: ['-'] }]], ['accent2', [{ key: 'by', not: ['-'] }]]],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.7, sfx: 'pop', gain: -12 },
        { at: 0.8, sfx: 'number-roll', gain: -14 },
        { at: 2.6, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const quotes = plist(x, 'quotes')
        const qs = quotes.length ? quotes : REVIEWS
        const count = x.n('count', 100)
        const from = x.n('from', 1)
        const by = x.s('by')
        // 整面铺满好评卡（斜着、稍微虚一点，像镜头贴着一沓好评拍），慢慢往上漂
        const S = Math.min(W, H)
        const cw = S * 0.46
        const ch = cw * 0.6
        const gap = 22 * U
        const drift = x.t * 22 * U
        c.save()
        const g = c.createLinearGradient(0, 0, 0, H)
        g.addColorStop(0, '#EEEAE2')
        g.addColorStop(1, '#DCD6CB')
        c.fillStyle = g
        c.fillRect(0, 0, W, H)
        about(c, W / 2, H / 2, 1, -0.11)
        c.filter = `blur(${(1.1 * U).toFixed(2)}px)`
        const x0 = -W * 0.2
        const y0 = -H * 0.2
        const cols = Math.ceil((W * 1.4) / (cw + gap)) + 1
        const rows = Math.ceil((H * 1.4) / (ch + gap)) + 2
        const pad = cw * 0.06
        const ar = cw * 0.055
        for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
            const i = r * cols + q
            const px = x0 + q * (cw + gap) - (r % 2) * cw * 0.45
            const py = y0 + r * (ch + gap) - (drift % (ch + gap))
            rr(c, px, py, cw, ch, cw * 0.035)
            c.fillStyle = '#FFFFFF'
            c.shadowColor = 'rgba(0,0,0,0.14)'
            c.shadowBlur = 14 * U
            c.shadowOffsetY = 4 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            c.shadowOffsetY = 0
            const nm = REV_NAME[i % REV_NAME.length]
            avatar(x, px + pad + ar, py + pad + ar, ar, i + 1, nm)
            text(c, nm, px + pad + ar * 2 + cw * 0.03, py + pad + ar, { size: cw * 0.058, weight: 900, color: '#17161C', maxW: cw * 0.6 })
            for (let s = 0; s < 5; s++) glyph(c, 'star', px + pad + cw * 0.025 + s * cw * 0.058, py + pad + ar * 2 + cw * 0.05, cw * 0.045, '#F5A524', { fill: true })
            para(x, qs[i % qs.length], px + pad, py + pad + ar * 2 + cw * 0.12, cw - pad * 2, cw * 0.054, cw * 0.078, { color: 'rgba(23,22,28,0.78)', kind: 'body' })
        }
        c.restore()
        // 计数筹码
        const k = x.k(0.7, 0.45, backOut(2))
        if (k > 0) {
            const nk = x.k(0.8, 1.8, E.p3)
            const v = Math.round(lerp(from, count, nk))
            const s = `${v}${x.s('suffix')} ${x.s('label')}`
            const fs = Math.min(S * 0.105, (W * 0.8) / (measure(c, s, { size: 100, weight: 900 }) / 100 + 1.2))
            const tw = measure(c, s, { size: fs, weight: 900 }) + fs * 1.2
            c.save()
            about(c, W / 2, H / 2, lerp(0.4, 1, k) * (1 + 0.05 * Math.sin(Math.PI * x.k(2.6, 0.3))), -0.04)
            rr(c, W / 2 - tw / 2, H / 2 - fs * 0.85, tw, fs * 1.7, fs * 0.4)
            c.fillStyle = '#22C55E'
            c.shadowColor = 'rgba(0,0,0,0.3)'
            c.shadowBlur = 30 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            text(c, s, W / 2, H / 2, { size: fs, weight: 900, color: '#0B2A15', align: 'center' })
            c.restore()
            if (by !== '-') {
                // 筹码下的品牌徽章：头像标 + 名字
                const bk = x.k(2.6, 0.4, backOut(2.4))
                if (bk > 0) {
                    const label = by || x.brand
                    const bs = fs * 0.34
                    const bw = Math.min(W * 0.7, measure(c, label, { size: bs, weight: 800 }) + bs * 2.6)
                    const bh = bs * 1.9
                    const bcy = H / 2 + fs * 1.45
                    c.save()
                    about(c, W / 2, bcy, bk)
                    rr(c, W / 2 - bw / 2, bcy - bh / 2, bw, bh, bh / 2)
                    c.fillStyle = '#17161C'
                    c.shadowColor = 'rgba(0,0,0,0.3)'
                    c.shadowBlur = 16 * U
                    c.fill()
                    c.shadowColor = 'rgba(0,0,0,0)'
                    markTile(x, W / 2 - bw / 2 + bs * 0.3, bcy - bs * 0.65, bs * 1.3, { r: bs * 0.65 })
                    text(c, label, W / 2 - bw / 2 + bs * 1.9, bcy, { size: bs, weight: 800, color: '#FFFFFF', maxW: bw - bs * 2.3 })
                    c.restore()
                }
            }
        }
        void pal
    }
}

// ── 长文件翻页划重点 ─────────────────────────────────────────────────

const TERMS = ['你在使用本服务时应遵守适用的法律法规。', '我们会不时更新这些条款，并在更新时通知你。', '通知会发送到你账号绑定的邮箱。', '如对条款有疑问，可随时联系我们。', '继续使用即表示你接受更新后的条款。', '部分功能可能会单独适用补充条款。']
const docScroll: MvArt = {
    id: 'document-scroll',
    uses: ['accent', 'accent2', 'look'],
    still: 3.8,
    sounds: [
        { at: 0.1, sfx: 'scroll', gain: -12 },
        { at: 1.6, sfx: 'thud', gain: -18 },
        { at: 2.1, sfx: 'swipe-text', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const body = plist(x, 'body')
        const fill = body.length ? body : TERMS
        const page = Math.max(1, Math.round(x.n('page', 14)))
        const pages = Math.max(page, Math.round(x.n('pages', 38)))
        const stopAt = 1.6
        const hiAt = 2.1
        c.save()
        c.fillStyle = backOf(x, '#0E0D12', '#D8D4CC')
        c.fillRect(0, 0, W, H)
        const pw = Math.min(W * 0.86, H * 0.62)
        const ph = pw * 1.3
        const px = (W - pw) / 2
        const gap = 30 * U
        // 一路往下翻：越翻越快再急停（带运动模糊感：快的时候文字只画成灰条）
        const sk = x.k(0.1, stopAt - 0.1, (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2))
        const curPage = lerp(1, page, sk)
        const speed = Math.sin(Math.PI * sk)
        const baseY = H * 0.5 - ph * 0.42
        for (let d = -1; d <= 1; d++) {
            const pn = Math.floor(curPage) + d
            if (pn < 1 || pn > pages) continue
            const py = baseY + (pn - curPage) * (ph + gap)
            sheet(x, px, py, pw, ph, { color: '#F6F4EF', r: 4 * U, shadow: 0.5 })
            const m = pw * 0.08
            const fs = pw * 0.034
            const lh = fs * 1.7
            if (speed > 0.35) {
                for (let i = 0; i < 22; i++) {
                    rr(c, px + m, py + m + i * lh, (pw - 2 * m) * (0.6 + 0.4 * ((i * 7 + pn) % 5) / 5), fs * 0.5, fs * 0.25)
                    c.fillStyle = `rgba(40,36,30,${0.12 + 0.1 * (1 - speed)})`
                    c.fill()
                }
                continue
            }
            if (pn === 1) text(c, x.s('title'), px + pw / 2, py + m + fs, { size: fs * 1.6, weight: 900, kind: 'serif', color: INK, align: 'center' })
            let y = py + m + (pn === 1 ? fs * 3 : 0)
            if (pn === page) {
                y += para(x, fill[0], px + m, y, pw - 2 * m, fs, lh, { color: al(INK, 0.6) }) * lh + lh * 0.5
                text(c, `${page - 1}. ${x.s('section')}`, px + m, y, { size: fs * 1.2, weight: 900, kind: 'serif', color: INK })
                y += lh * 1.3
                // 关键句：荧光笔
                const ln = x.s('line')
                const mk = x.k(hiAt, 0.8, E.p2io)
                const lines: string[] = []
                let cur = ''
                for (const ch of Array.from(ln)) {
                    if (measure(c, cur + ch, { size: fs, weight: 700, kind: 'serif' }) > pw - 2 * m && cur) {
                        lines.push(cur)
                        cur = ch
                    } else cur += ch
                }
                if (cur) lines.push(cur)
                const tot = lines.reduce((s, l) => s + Array.from(l).length, 0)
                let done = 0
                lines.forEach((l) => {
                    const n = Array.from(l).length
                    const f = c01((mk * tot - done) / n)
                    marker(c, px + m - 4 * U, y, measure(c, l, { size: fs, weight: 700, kind: 'serif' }) * f + 8 * U, fs * 1.25, f > 0 ? 1 : 0, al(pal.accent2, 0.5))
                    text(c, l, px + m, y, { size: fs, weight: 700, kind: 'serif', color: INK })
                    done += n
                    y += lh
                })
                y += lh * 0.4
                for (let i = 1; i < fill.length; i++) y += para(x, fill[i], px + m, y, pw - 2 * m, fs, lh, { color: al(INK, 0.6 - 0.25 * mk) }) * lh + lh * 0.3
            } else for (let i = 0; i < 6; i++) y += para(x, fill[(i + pn) % fill.length], px + m, y, pw - 2 * m, fs, lh, { color: al(INK, 0.6) }) * lh + lh * 0.3
            text(c, String(pn), px + pw / 2, py + ph - m * 0.6, { size: fs * 0.9, weight: 600, kind: 'serif', color: al(INK, 0.4), align: 'center' })
        }
        // 页码标签
        const lab = `第 ${Math.round(curPage)} 页 / 共 ${pages} 页`
        chip(x, lab, px, baseY - 40 * U, { size: 15 * U, icon: 'file-text', bg: x.T >= stopAt ? pal.accent : backOf(x, 'rgba(255,255,255,0.12)', 'rgba(20,18,28,0.1)'), fg: x.T >= stopAt || pal.dark ? '#FFFFFF' : '#17161C' })
        const fd = c.createLinearGradient(0, 0, 0, H)
        const fc = backOf(x, '#0E0D12', '#D8D4CC')
        fd.addColorStop(0, al(fc, 0.85))
        fd.addColorStop(0.14, al(fc, 0))
        fd.addColorStop(0.86, al(fc, 0))
        fd.addColorStop(1, al(fc, 0.9))
        c.fillStyle = fd
        c.fillRect(0, 0, W, H)
        c.restore()
    }
}

// ── 人物档案盖章 ─────────────────────────────────────────────────────

const dossierCard: MvArt = {
    id: 'dossier-card',
    uses: ['accent2', LOOK_FULL],
    still: 3.9,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -14 },
        { at: 0.5, sfx: 'snap', gain: -16 },
        { at: 0.9, sfx: 'type', gain: -18 },
        { at: 1.7, sfx: 'type', gain: -18 },
        { at: 2.6, sfx: 'stamp', gain: -10 }
    ],
    draw: (x) => {
        const { c, U } = x
        desk(x)
        const W0 = 760
        const H0 = 1000
        const facts = [x.s('fact1'), x.s('fact2'), x.s('fact3')].filter(Boolean)
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.02 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            const kraft = '#D9B27A'
            // 档案夹（带标签）
            c.save()
            c.fillStyle = kraft
            c.shadowColor = 'rgba(0,0,0,0.5)'
            c.shadowBlur = 30 * U
            c.beginPath()
            c.moveTo(0, 40 * U)
            c.lineTo(w - 230 * U, 40 * U)
            c.lineTo(w - 210 * U, 0)
            c.lineTo(w - 30 * U, 0)
            c.lineTo(w - 10 * U, 40 * U)
            c.lineTo(w, 40 * U)
            c.lineTo(w, h)
            c.lineTo(0, h)
            c.closePath()
            c.fill()
            c.restore()
            text(c, x.s('file'), w - 120 * U, 22 * U, { size: 16 * U, weight: 700, kind: 'mono', color: al('#4A3418', 0.8), align: 'center' })
            // 照片（回形针夹着）
            const pk = x.k(0.3, 0.4, backOut(1.6))
            if (pk > 0) {
                c.save()
                about(c, 160 * U, 230 * U, lerp(0.7, 1, pk), -0.05)
                c.globalAlpha *= c01(pk * 2)
                c.fillStyle = '#FFFFFF'
                c.shadowColor = 'rgba(0,0,0,0.3)'
                c.shadowBlur = 14 * U
                c.fillRect(50 * U, 90 * U, 230 * U, 280 * U)
                c.shadowColor = 'rgba(0,0,0,0)'
                person(x, 62 * U, 102 * U, 206 * U, 220 * U, 1, { pic: x.pic('image') ?? x.pic('person1') })
                c.restore()
                c.beginPath()
                c.roundRect(150 * U, 66 * U, 24 * U, 80 * U, 12 * U)
                c.strokeStyle = '#9AA0A8'
                c.lineWidth = 4 * U
                c.stroke()
            }
            // 打字机字段
            const field = (lab: string, v: string, y: number, at: number, size: number): void => {
                text(c, lab, 330 * U, y - 30 * U, { size: 13 * U, weight: 700, kind: 'mono', color: al('#4A3418', 0.6) })
                text(c, typed(v, x.k(at, 0.5, E.lin)), 330 * U, y, { size, weight: 700, kind: 'mono', color: '#2A1E10' })
                line(c, 330 * U, y + 20 * U, w - 50 * U, y + 20 * U, al('#4A3418', 0.3), 1.2 * U)
            }
            field('姓名', x.s('name'), 170 * U, 0.9, 46 * U)
            field('职位', x.s('role'), 262 * U, 1.3, 31 * U)
            text(c, '备注', 50 * U, 450 * U, { size: 14 * U, weight: 700, kind: 'mono', color: al('#4A3418', 0.6) })
            facts.forEach((f, i) => {
                const y = 500 * U + i * 70 * U
                line(c, 50 * U, y + 24 * U, w - 50 * U, y + 24 * U, al('#4A3418', 0.25), 1 * U)
                text(c, typed(`${i + 1}. ${f}`, x.k(1.7 + i * 0.3, 0.4, E.lin)), 56 * U, y, { size: 29 * U, weight: 700, kind: 'mono', color: '#2A1E10', maxW: w - 120 * U })
            })
            for (let i = 0; i < 4; i++) line(c, 50 * U, 730 * U + i * 60 * U, w - 50 * U, 730 * U + i * 60 * U, al('#4A3418', 0.2), 1 * U)
            inkStamp(x, x.s('stamp'), w - 196 * U, 340 * U, x.k(2.6, 0.45), { size: 74, color: '#C8322E', rot: -0.16 })
        }
        c.restore()
    }
}

// ── 信封取信划线 ─────────────────────────────────────────────────────

const envelopeLetter: MvArt = {
    id: 'envelope-letter',
    uses: ['brand', 'accent', LOOK_FULL],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'page', gain: -12 },
        { at: 1.2, sfx: 'whoosh-up', gain: -16 },
        { at: 2.3, sfx: 'swipe-text', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const ln = tight(x.s('line'))
        const ulRaw = tight(x.s('underline'))
        const ul = ulRaw || lastWords(x.s('line'), 3, 6)
        const sign = x.s('sign') || x.brand
        const W0 = 760
        const H0 = 1000
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            const pull = x.k(0.6, 1.0, E.p3io)
            const envOut = x.k(1.2, 0.6, E.p3i)
            const ey = lerp(h * 0.55, h + 200 * U, envOut)
            const ew = w
            const eh = 440 * U
            const lw = w * 0.9
            const lh = 680 * U
            const lx = (w - lw) / 2
            const ly = lerp(ey - 60 * U, (h - lh) / 2, pull)
            const kraft = '#C9A66B'
            // 信封后片
            if (envOut < 1) {
                c.save()
                c.fillStyle = mixK(kraft, -0.12)
                c.fillRect(0, ey, ew, eh)
                c.restore()
            }
            // 信纸
            c.save()
            if (envOut < 1 && pull < 0.6) {
                c.beginPath()
                c.rect(-50 * U, -400 * U, w + 100 * U, ey + 400 * U + 60 * U)
                c.clip()
            }
            sheet(x, lx, ly, lw, lh, { color: '#FBF9F3' })
            text(c, x.s('greeting'), lx + 50 * U, ly + 76 * U, { size: 32 * U, weight: 600, kind: 'serif', color: al(INK, 0.75), maxW: lw - 100 * U })
            const fs = 64 * U
            const lhh = 90 * U
            // 关键句：一行行排开，划线的那几个字下面拉一道红线
            const lines = wrapWords(c, x.s('line'), lw - 100 * U, { size: fs, weight: 700, kind: 'serif' })
            const uStart = Array.from(ln.slice(0, Math.max(0, ln.indexOf(ul)))).length
            const uLen = ln.includes(ul) ? Array.from(ul).length : 0
            const uk = x.k(2.3, 0.7, E.p2io)
            let ci = 0
            lines.forEach((l, i) => {
                const y = ly + 180 * U + i * lhh
                let px = lx + 50 * U
                const segs: Array<[number, number]> = []
                for (const ch of Array.from(l)) {
                    const cw = measure(c, ch, { size: fs, weight: 700, kind: 'serif' })
                    if (ci >= uStart && ci < uStart + uLen) {
                        const idx = ci - uStart
                        const f = c01(uk * uLen - idx)
                        if (f > 0) segs.push([px, px + cw * f])
                    }
                    px += cw
                    ci++
                }
                text(c, l, lx + 50 * U, y, { size: fs, weight: 700, kind: 'serif', color: INK })
                if (segs.length) {
                    c.beginPath()
                    c.moveTo(segs[0][0], y + fs * 0.62)
                    c.lineTo(segs[segs.length - 1][1], y + fs * 0.6)
                    c.strokeStyle = pal.accent
                    c.lineWidth = 5 * U
                    c.lineCap = 'round'
                    c.stroke()
                }
            })
            const by = ly + 180 * U + lines.length * lhh + 40 * U
            text(c, '谢谢你读到这里。', lx + 50 * U, by, { size: 28 * U, weight: 600, kind: 'serif', color: al(INK, 0.6) })
            text(c, '回头聊，', lx + 50 * U, by + 48 * U, { size: 28 * U, weight: 600, kind: 'serif', color: al(INK, 0.6) })
            text(c, sign, lx + 50 * U, by + 130 * U, { size: 68 * U, weight: 500, kind: handKind(sign), color: '#1F3A8A', maxW: lw - 100 * U })
            c.restore()
            // 信封前片（V 形）
            if (envOut < 1) {
                c.save()
                c.fillStyle = kraft
                c.shadowColor = 'rgba(0,0,0,0.3)'
                c.shadowBlur = 16 * U
                c.beginPath()
                c.moveTo(0, ey)
                c.lineTo(ew / 2, ey + eh * 0.55)
                c.lineTo(ew, ey)
                c.lineTo(ew, ey + eh)
                c.lineTo(0, ey + eh)
                c.closePath()
                c.fill()
                c.restore()
                c.beginPath()
                c.moveTo(0, ey + eh)
                c.lineTo(ew / 2, ey + eh * 0.5)
                c.lineTo(ew, ey + eh)
                c.strokeStyle = 'rgba(0,0,0,0.12)'
                c.lineWidth = 2 * U
                c.stroke()
            }
        }
        c.restore()
    }
}
/** 颜色加深 / 提亮（d -1..1） */
function mixK(col: string, d: number): string {
    const p = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16))
    return `#${p.map((v) => Math.max(0, Math.min(255, Math.round(v * (1 + d)))).toString(16).padStart(2, '0')).join('')}`
}

// ── 证据文件逐页叠放 ─────────────────────────────────────────────────

const evidenceStack: MvArt = {
    id: 'evidence-doc-stack',
    uses: ['accent', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.9,
    sounds: [
        { at: 0.1, sfx: 'page', gain: -14 },
        { at: 0.75, sfx: 'page', gain: -14 },
        { at: 1.4, sfx: 'page', gain: -14 },
        { at: 2.05, sfx: 'page', gain: -14 },
        { at: 2.8, sfx: 'swipe-text', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const pages = plist(x, 'pages').slice(0, 5)
        const n = Math.max(1, pages.length)
        const beat = Math.max(0.2, x.n('beat', 0.65))
        const at = (i: number): number => 0.1 + i * beat
        const hiAt = at(n - 1) + 0.6
        const W0 = 460
        const H0 = 600
        const side = x.s('side', 'left') === 'right' ? 0.9 : 0.1
        c.save()
        if (stage(x, W0, H0, 0.02, { ax: side, max: 0.95 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            pages.forEach((p, i) => {
                const k = x.k(at(i), 0.45, E.p3io)
                if (k <= 0) return
                const top = i === n - 1 || x.T < at(i + 1)
                const rot = ((i * 37) % 9 - 4) * 0.012
                c.save()
                about(c, w / 2, h / 2, lerp(1.06, 1, k), lerp(0.12, rot, k))
                c.translate(lerp(30, 0, k) * U, lerp(-24, 0, k) * U)
                c.globalAlpha *= c01(k * 2)
                sheet(x, 0, 0, w, h, { color: '#FBFAF6', shadow: 0.6 })
                chip(x, `${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`, 24 * U, 32 * U, { size: 15 * U, dot: pal.accent, bg: '#1B1A21', fg: '#FFFFFF' })
                text(c, x.s('doc'), w - 24 * U, 32 * U, { size: 15 * U, weight: 700, color: al(INK, 0.5), align: 'right', maxW: w * 0.45 })
                text(c, p, 26 * U, 86 * U, { size: 32 * U, weight: 900, kind: 'serif', color: INK, maxW: w - 52 * U })
                c.fillStyle = pal.accent
                c.fillRect(26 * U, 110 * U, 120 * U, 5 * U)
                let y = 130 * U
                if (i === n - 1) {
                    const hl = x.s('highlight')
                    const mk = x.k(hiAt, 0.6, E.p2io)
                    marker(c, 24 * U, y + 10 * U, measure(c, hl, { size: 22 * U, weight: 800, kind: 'serif' }) + 10 * U, 30 * U, mk, al('#FFD84D', 0.85))
                    text(c, hl, 28 * U, y + 10 * U, { size: 22 * U, weight: 800, kind: 'serif', color: INK })
                    y += 50 * U
                }
                for (let l = 0; l < 14; l++) {
                    rr(c, 26 * U, y + l * 28 * U, (w - 52 * U) * (0.55 + 0.45 * (((l + i) * 7) % 10) / 10), 9 * U, 4 * U)
                    c.fillStyle = 'rgba(40,36,30,0.12)'
                    c.fill()
                }
                if (!top) {
                    rr(c, 0, 0, w, h, 4 * U)
                    c.fillStyle = 'rgba(0,0,0,0.08)'
                    c.fill()
                }
                c.restore()
            })
        }
        c.restore()
    }
}

// ── 内容成分表 ───────────────────────────────────────────────────────

const factsLabel: MvArt = {
    id: 'facts-label',
    uses: [LOOK_FULL],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -14 },
        { at: 0.8, sfx: 'number-roll', gain: -16 },
        { at: 1.4, sfx: 'tick', gain: -18 },
        { at: 2.9, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const items = plist(x, 'items').slice(0, 5).map((s) => s.split(':'))
        const last = x.s('last').split(':')
        const rowAt = (i: number): number => 1.4 + i * 0.3
        const lastAt = rowAt(items.length) + 0.2
        const W0 = 600
        const RH = 72
        const H0 = 432 + (items.length + 1) * RH + 104
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.03 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            sheet(x, 0, 0, w, h, { color: '#FFFFFF' })
            c.strokeStyle = '#111111'
            c.lineWidth = 4 * U
            c.strokeRect(18 * U, 18 * U, w - 36 * U, h - 36 * U)
            const bar = (y: number, t: number): void => {
                c.fillStyle = '#111111'
                c.fillRect(30 * U, y, w - 60 * U, t * U)
            }
            text(c, x.s('title'), 32 * U, 82 * U, { size: 70 * U, weight: 900, color: '#111111', maxW: w - 64 * U })
            bar(128 * U, 3)
            const sk = x.k(0.4, 0.3)
            text(c, '每份含量', 32 * U, 160 * U, { size: 24 * U, weight: 600, color: '#111', a: sk })
            text(c, x.s('serving'), w - 32 * U, 160 * U, { size: 24 * U, weight: 900, color: '#111', align: 'right', a: sk, maxW: w * 0.55 })
            text(c, '份数', 32 * U, 196 * U, { size: 24 * U, weight: 600, color: '#111', a: sk })
            text(c, x.s('servings'), w - 32 * U, 196 * U, { size: 24 * U, weight: 900, color: '#111', align: 'right', a: sk, maxW: w * 0.6 })
            bar(220 * U, 14)
            text(c, '每份含有', 32 * U, 256 * U, { size: 21 * U, weight: 900, color: '#111' })
            const bk = x.k(0.8, 0.9, E.p3)
            text(c, x.s('bigLabel'), 32 * U, 310 * U, { size: 48 * U, weight: 900, color: '#111', maxW: w * 0.55 })
            text(c, String(Math.round(x.n('bigValue', 12) * bk)), w - 32 * U, 310 * U, { size: 72 * U, weight: 900, kind: 'num', color: '#111', align: 'right' })
            bar(350 * U, 7)
            text(c, '每日占比*', w - 32 * U, 380 * U, { size: 20 * U, weight: 900, color: '#111', align: 'right' })
            const row = (cells: string[], y: number, k: number, green: boolean): void => {
                if (k <= 0) return
                c.save()
                c.globalAlpha *= k
                if (green) {
                    c.fillStyle = al('#2BD67B', 0.7)
                    c.fillRect(30 * U, y - 30 * U, (w - 60 * U) * x.k(lastAt + 0.3, 0.4, E.p2io), 60 * U)
                }
                const lw = text(c, cells[0] ?? '', 32 * U, y, { size: 32 * U, weight: 900, color: '#111', maxW: w * 0.5 })
                text(c, cells[1] ?? '', 46 * U + lw, y, { size: 32 * U, weight: 500, color: '#111', maxW: w * 0.25 })
                text(c, cells[2] ?? '', w - 32 * U, y, { size: 32 * U, weight: 900, kind: 'num', color: '#111', align: 'right' })
                c.restore()
                line(c, 30 * U, y + 36 * U, w - 30 * U, y + 36 * U, '#111111', 1.5 * U)
            }
            items.forEach((it, i) => row(it, 432 * U + i * RH * U, x.k(rowAt(i), 0.25), false))
            const ly = 432 * U + items.length * RH * U
            row(last, ly, x.k(lastAt, 0.3), true)
            bar(ly + 44 * U, 7)
            text(c, x.s('note'), 32 * U, ly + 84 * U, { size: 20 * U, weight: 600, color: '#111', a: x.k(lastAt + 0.4, 0.3), maxW: w - 64 * U })
            void pal
        }
        c.restore()
    }
}

// ── 报纸标题划重点 ───────────────────────────────────────────────────

const headlineHighlight: MvArt = {
    id: 'headline-highlight',
    uses: ['brand', 'accent', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -14 },
        { at: 1.0, sfx: 'swipe-text', gain: -12 },
        { at: 1.7, sfx: 'swipe-text', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const rawTitle = x.s('title').trim() || `${x.brand}：一个改动，让一切都变简单`
        const title = tight(rawTitle)
        const hls = x.s('highlight') ? x.list('highlight').map(tight) : [lastWords(rawTitle, 3, 6)]
        const W0 = 600
        const H0 = 640
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.03 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            // 剪报：边缘毛糙的旧报纸 + 一条胶带
            c.save()
            c.beginPath()
            const r = x.rand(4)
            c.moveTo(0, 30 * U)
            for (let i = 0; i <= 30; i++) c.lineTo((i / 30) * w, 30 * U + (r() - 0.5) * 8 * U)
            for (let i = 0; i <= 30; i++) c.lineTo(w + (r() - 0.5) * 6 * U, 30 * U + (i / 30) * (h - 30 * U))
            for (let i = 30; i >= 0; i--) c.lineTo((i / 30) * w, h + (r() - 0.5) * 8 * U)
            c.closePath()
            c.fillStyle = '#D9CBB2'
            c.shadowColor = 'rgba(0,0,0,0.35)'
            c.shadowBlur = 20 * U
            c.fill()
            c.restore()
            c.fillStyle = 'rgba(255,240,200,0.6)'
            c.save()
            about(c, w / 2, 30 * U, 1, -0.05)
            c.fillRect(w / 2 - 70 * U, 14 * U, 140 * U, 32 * U)
            c.restore()
            text(c, x.s('kicker'), 30 * U, 74 * U, { size: 15 * U, weight: 800, kind: 'serif', color: al(INK, 0.7) })
            line(c, 30 * U, 88 * U, w - 30 * U, 88 * U, al(INK, 0.6), 1.5 * U)
            // 标题，逐个短语划重点
            const fs = 50 * U
            const lh = 64 * U
            const lines = wrapWords(c, rawTitle, w - 60 * U, { size: fs, weight: 900, kind: 'serif' })
            let ci = 0
            const ranges = hls.map((hlx) => {
                const i = title.indexOf(hlx)
                return i < 0 ? null : [Array.from(title.slice(0, i)).length, Array.from(hlx).length]
            })
            lines.forEach((l, li) => {
                const y = 140 * U + li * lh
                let px = 30 * U
                for (const ch of Array.from(l)) {
                    const cw = measure(c, ch, { size: fs, weight: 900, kind: 'serif' })
                    ranges.forEach((rg, j) => {
                        if (!rg || ci < rg[0] || ci >= rg[0] + rg[1]) return
                        const k = x.k(1.0 + j * 0.7, 0.6, E.p2io)
                        const f = c01(k * rg[1] - (ci - rg[0]))
                        if (f > 0) marker(c, px, y, cw * f + 1, fs * 1.05, 1, al(pal.accent, 0.55))
                    })
                    px += cw
                    ci++
                }
                text(c, l, 30 * U, y, { size: fs, weight: 900, kind: 'serif', color: INK })
            })
            let y = 140 * U + lines.length * lh + 10 * U
            for (let col = 0; col < 2; col++) for (let l = 0; l < 14; l++) {
                const yy = y + l * 22 * U
                if (yy > h - 30 * U) break
                rr(c, 30 * U + col * (w - 60 * U) / 2, yy, (w - 80 * U) / 2 * (0.7 + 0.3 * ((l * 3 + col) % 4) / 4), 7 * U, 3 * U)
                c.fillStyle = al(INK, 0.22)
                c.fill()
            }
        }
        c.restore()
    }
}

// ── 问答卡片翻面 ─────────────────────────────────────────────────────

const indexCard: MvArt = {
    id: 'index-card-flip',
    uses: ['accent', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'type', gain: -18 },
        { at: 1.6, sfx: 'whoosh-up', gain: -14 },
        { at: 2.1, sfx: 'swipe-text', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const q = tight(x.s('question'))
        const a = tight(x.s('answer'))
        const flipAt = 1.6
        const W0 = 560
        const H0 = 340
        // 卡宽最多占区域宽的 85%：竖屏 / 横屏 / 方屏、哪个区域都留得出左右空，靠左 / 靠右都看得出来
        const max = Math.min(1.75, (x.R.w * 0.85) / (W0 * U))
        c.save()
        if (stage(x, W0, H0, 0.02, { ax: x.s('side', 'left') === 'right' ? 0.9 : 0.1, max }) > 0) {
            const w = W0 * U
            const h = H0 * U
            const fl = x.k(flipAt, 0.5, E.p2io)
            c.save()
            about(c, w / 2, h / 2, Math.max(0.02, Math.abs(Math.cos(Math.PI * fl))), (fl - 0.5) * 0.04, 1)
            sheet(x, 0, 0, w, h, { color: '#FDFCF7', r: 6 * U })
            const front = fl < 0.5
            if (front) {
                line(c, 0, 76 * U, w, 76 * U, al('#E5484D', 0.6), 2 * U)
                for (let i = 0; i < 4; i++) line(c, 0, (134 + i * 64) * U, w, (134 + i * 64) * U, al('#5B8CFF', 0.3), 1.2 * U)
                text(c, '问', 22 * U, 44 * U, { size: 18 * U, weight: 900, kind: 'serif', color: al(INK, 0.5) })
                para(x, x.s('question'), 40 * U, 108 * U, w - 80 * U, 54 * U, 64 * U, { color: '#1F3A8A', kind: handKind(q), weight: 500, k: x.k(0.4, 1.0, E.lin) })
            } else {
                text(c, '答', 22 * U, 44 * U, { size: 18 * U, weight: 900, kind: 'serif', color: al(INK, 0.5) })
                const fs = Math.min(96 * U, (w - 80 * U) / Math.max(1, Array.from(a).length) * 0.95)
                text(c, a, w / 2, h / 2 + 6 * U, { size: fs, weight: 500, kind: handKind(a), color: pal.accent, align: 'center' })
                const uk = x.k(2.1, 0.5, E.p2io)
                const aw = measure(c, a, { size: fs, weight: 500, kind: handKind(a) })
                if (uk > 0) {
                    c.beginPath()
                    c.moveTo(w / 2 - aw / 2, h / 2 + fs * 0.62)
                    c.quadraticCurveTo(w / 2, h / 2 + fs * 0.72, w / 2 - aw / 2 + aw * uk, h / 2 + fs * 0.58)
                    c.strokeStyle = pal.accent
                    c.lineWidth = 5 * U
                    c.lineCap = 'round'
                    c.stroke()
                }
            }
            c.restore()
        }
        c.restore()
    }
}

/** 人物剪影（头 + 肩，主色到辅色渐变；头心在 cx, cy，宽 s） */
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

// ── 杂志封面人物 ─────────────────────────────────────────────────────

const magazineCover: MvArt = {
    id: 'magazine-cover',
    uses: ['brand', 'accent', 'accent2', LOOK_FULL],
    still: 4.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-down', gain: -14 },
        { at: 0.6, sfx: 'thud', gain: -14 },
        { at: 1.2, sfx: 'pop', gain: -18 },
        { at: 1.5, sfx: 'pop', gain: -18 },
        { at: 1.8, sfx: 'pop', gain: -18 },
        { at: 2.3, sfx: 'title-hit', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const lines = plist(x, 'lines').slice(0, 3)
        const name = x.s('name') || x.brand
        const W0 = 720
        const H0 = 960
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.04 }) > 0) {
            const w = W0 * U
            const h = H0 * U
                // 后面压着两本旧刊
                ;[[-0.1, -60, pal.accent2], [0.06, 40, mixK('#5A3A8A', 0)]].forEach(([rot, dx, col], i) => {
                    c.save()
                    about(c, w / 2, h / 2, 1, rot as number)
                    c.translate((dx as number) * U, 20 * U)
                    sheet(x, 0, 0, w, h, { color: col as string, shadow: 0.6 })
                    text(c, x.s('masthead'), 30 * U, 110 * U, { size: 120 * U, weight: 900, kind: 'disp', color: 'rgba(255,255,255,0.35)' })
                    c.restore()
                    void i
                })
            const k = x.k(0.05, 0.6, E.p3io)
            c.save()
            c.translate(0, (1 - k) * -120 * U)
            about(c, w / 2, h / 2, lerp(1.1, 1, k))
            sheet(x, 0, 0, w, h, { color: '#F1ECE2' })
            c.save()
            rr(c, 0, 0, w, h, 4 * U)
            c.clip()
            // 封面照片：没有就画人物剪影
            const pic = x.pic('photo') ?? x.pic('person1') ?? x.pic('screen1')
            const g = c.createLinearGradient(0, h * 0.3, 0, h)
            g.addColorStop(0, '#F1ECE2')
            g.addColorStop(1, al(pal.accent2, 0.35))
            c.fillStyle = g
            c.fillRect(0, 0, w, h)
            if (pic) person(x, 0, h * 0.18, w, h * 0.82, 1, { pic })
            else silhouette(c, w * 0.6, h * 0.45, w * 0.62, pal.accent, pal.accent2)
            c.restore()
            text(c, x.s('issue'), 30 * U, 40 * U, { size: 18 * U, weight: 900, color: INK })
            text(c, x.s('edition'), w - 30 * U, 40 * U, { size: 18 * U, weight: 900, color: INK, align: 'right' })
            text(c, x.s('masthead'), w / 2, 150 * U, { size: 170 * U, weight: 900, kind: 'disp', color: pal.accent, align: 'center', maxW: w - 60 * U })
            lines.forEach((l, i) => {
                const lk = x.k(1.2 + i * 0.3, 0.35)
                if (lk <= 0) return
                const words = l.split(/\s+/)
                const y = 318 * U + i * 136 * U
                c.save()
                c.globalAlpha *= lk
                c.translate((1 - lk) * -30 * U, 0)
                text(c, words[0] ?? '', 34 * U, y, { size: 54 * U, weight: 900, color: pal.accent, maxW: w * 0.42 })
                text(c, words.slice(1).join(''), 34 * U, y + 56 * U, { size: 38 * U, weight: 900, color: INK, maxW: w * 0.4 })
                c.restore()
            })
            const nk = x.k(2.3, 0.45, backOut(1.8))
            if (nk > 0) {
                c.save()
                about(c, w * 0.3, h - 150 * U, lerp(1.3, 1, c01(nk)))
                c.globalAlpha *= c01(nk * 2)
                c.shadowColor = 'rgba(0,0,0,0.35)'
                c.shadowBlur = 18 * U
                text(c, name, 34 * U, h - 152 * U, { size: 100 * U, weight: 900, color: '#FFFFFF', maxW: w * 0.74 })
                text(c, x.s('sub'), 38 * U, h - 82 * U, { size: 30 * U, weight: 700, color: '#FFFFFF', maxW: w * 0.74 })
                c.shadowColor = 'rgba(0,0,0,0)'
                c.restore()
            }
            c.fillStyle = '#FFFFFF'
            c.fillRect(w - 130 * U, h - 110 * U, 100 * U, 70 * U)
            c.fillStyle = '#111111'
            for (let i = 0; i < 22; i++) c.fillRect(w - 122 * U + i * 4 * U, h - 102 * U, (i % 3 ? 1.5 : 3) * U, 46 * U)
            c.restore()
        }
        c.restore()
    }
}

// ── 里程碑金属奖牌 ───────────────────────────────────────────────────

const milestonePlaque: MvArt = {
    id: 'milestone-plaque',
    uses: ['brand', ['accent', [{ key: 'emblem', is: ['mark'] }]], ['accent2', [{ key: 'emblem', is: ['mark'] }]], LOOK_FULL],
    still: 3.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-down', gain: -14 },
        { at: 0.6, sfx: 'number-roll', gain: -14 },
        { at: 2.2, sfx: 'sparkle', gain: -12 },
        { at: 2.3, sfx: 'achievement', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, W, H } = x
        if (!x.alpha) {
            c.fillStyle = backOf(x, '#0B0B0E', '#E7E4DF')
            c.fillRect(0, 0, W, H)
        }
        const count = Math.round(x.n('count', 100000))
        const mt = x.s('metal', 'auto')
        const gold = mt === 'gold' || (mt === 'auto' && count >= 1000000)
        const W0 = 600
        const H0 = 820
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            // 木框
            rr(c, 0, 0, w, h, 18 * U)
            c.fillStyle = '#17161A'
            c.shadowColor = 'rgba(0,0,0,0.7)'
            c.shadowBlur = 40 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            // 金属板：斜着的反光带慢慢扫过
            const m = 34 * U
            const sweep = -0.4 + 1.8 * x.k(0.3, 3.0, E.sine)
            c.save()
            rr(c, m, m, w - 2 * m, h - 2 * m, 8 * U)
            c.clip()
            const g = c.createLinearGradient(m, m, w - m, h - m)
            const base = gold ? ['#9C7428', '#FBE08E', '#CC9C3A'] : ['#878B91', '#FAFBFC', '#C2C6CB']
            g.addColorStop(0, base[0])
            g.addColorStop(c01(sweep - 0.15), base[2])
            g.addColorStop(c01(sweep), base[1])
            g.addColorStop(c01(sweep + 0.15), base[2])
            g.addColorStop(1, base[0])
            c.fillStyle = g
            c.fillRect(m, m, w - 2 * m, h - 2 * m)
            // 斜着的一道亮带
            c.save()
            c.translate(w / 2, h / 2)
            c.rotate(-0.5)
            const bx = lerp(-w, w, c01(sweep))
            const bg = c.createLinearGradient(bx - 120 * U, 0, bx + 120 * U, 0)
            bg.addColorStop(0, 'rgba(255,255,255,0)')
            bg.addColorStop(0.5, 'rgba(255,255,255,0.75)')
            bg.addColorStop(1, 'rgba(255,255,255,0)')
            c.fillStyle = bg
            c.fillRect(-w * 1.5, -h, w * 3, h * 2)
            const dk = c.createLinearGradient(-w, 0, w, 0)
            dk.addColorStop(0, 'rgba(0,0,0,0.25)')
            dk.addColorStop(0.5, 'rgba(0,0,0,0)')
            dk.addColorStop(1, 'rgba(0,0,0,0.3)')
            c.fillStyle = dk
            c.fillRect(-w * 1.5, -h, w * 3, h * 2)
            c.restore()
            c.globalAlpha = 0.08
            for (let i = 0; i < 120; i++) line(c, m, m + i * 6 * U, w - m, m + i * 6 * U, '#000000', 0.6 * U)
            c.restore()
            // 浮雕徽章
            const cx = w / 2
            const ey = 200 * U
            const er = 104 * U
            const deep = gold ? '#7A5418' : '#5E6268'
            circ(c, cx + 3 * U, ey + 4 * U, er, al(deep, 0.6))
            const eg = c.createLinearGradient(cx - er, ey - er, cx + er, ey + er)
            eg.addColorStop(0, gold ? '#FFF0B8' : '#FFFFFF')
            eg.addColorStop(1, gold ? '#B88A2E' : '#A9AEB4')
            circ(c, cx, ey, er, eg)
            if (x.s('emblem') === 'mark') markTile(x, cx - er * 0.7, ey - er * 0.7, er * 1.4, { r: er * 0.7, a: 0.85 })
            else text(c, Array.from(x.brand)[0] ?? '我', cx, ey + 4 * U, { size: er * 1.0, weight: 900, color: al(deep, 0.75), align: 'center' })
            // 数字往上数
            const k = x.k(0.6, 1.6, E.p3)
            const v = Math.round(count * (0.9 + 0.1 * k) * (k > 0 ? 1 : 0))
            const s = v.toLocaleString('en-US')
            text(c, s, cx + 3 * U, 448 * U + 4 * U, { size: 112 * U, weight: 900, kind: 'num', color: al(deep, 0.6), align: 'center', maxW: w - 110 * U })
            text(c, s, cx, 448 * U, { size: 112 * U, weight: 900, kind: 'num', color: gold ? '#5A3C0C' : '#3A3D42', align: 'center', maxW: w - 110 * U })
            text(c, x.s('label'), cx, 534 * U, { size: 32 * U, weight: 800, color: al(deep, 0.9), align: 'center', ls: 0.4, maxW: w - 140 * U })
            // 铭牌
            const nm = x.s('name') || x.brand
            const nw = measure(c, nm, { size: 24 * U, weight: 900 }) + 60 * U
            rr(c, cx - nw / 2, h - 140 * U, nw, 54 * U, 6 * U)
            c.fillStyle = '#1B1A1F'
            c.fill()
            text(c, nm, cx, h - 113 * U, { size: 24 * U, weight: 900, color: gold ? '#F3D27A' : '#E6E8EB', align: 'center' })
            // 落定时一颗星光
            const sp = x.k(2.2, 0.6)
            if (sp > 0 && sp < 1) {
                const sx = cx + 150 * U
                const sy = 360 * U
                c.save()
                c.globalAlpha *= Math.sin(Math.PI * sp)
                c.translate(sx, sy)
                c.rotate(sp * 1.5)
                c.fillStyle = '#FFFFFF'
                c.beginPath()
                for (let i = 0; i < 8; i++) {
                    const a = (i * Math.PI) / 4
                    const r = i % 2 ? 6 * U : 40 * U
                    if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r)
                    else c.moveTo(Math.cos(a) * r, Math.sin(a) * r)
                }
                c.fill()
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 报纸头版展开 ─────────────────────────────────────────────────────

const newspaperFront: MvArt = {
    id: 'newspaper-front',
    uses: ['brand', 'accent', 'accent2', LOOK_FULL],
    still: 4.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
        { at: 0.9, sfx: 'page', gain: -10 },
        { at: 2.0, sfx: 'whoosh-soft', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const title = tight(x.s('title')) || `${x.brand}正式上线`
        const deck = x.s('deck') || '一个改动，让一切都变得更简单'
        const mast = x.s('masthead').split('{brand}').join(x.brand)
        const paperC = '#DDD2BD'
        const W0 = 760
        const H0 = 1020
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.03 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            // 展开：先只看到上半折，再翻下来
            const unf = x.k(0.9, 0.6, E.p3io)
            const zoom = lerp(1, 1.12, x.k(1.8, 2.5, E.sine))
            c.save()
            about(c, w / 2, h * 0.35, zoom)
            const half = h / 2
            sheet(x, 0, 0, w, half + half * unf, { color: paperC, r: 2 * U })
            const ink = '#2A251E'
            text(c, mast, w / 2, 70 * U, { size: 70 * U, weight: 900, kind: 'serif', color: ink, align: 'center', maxW: w - 60 * U })
            line(c, 30 * U, 118 * U, w - 30 * U, 118 * U, ink, 2.5 * U)
            text(c, '第 1 卷 · 第 1 期', 30 * U, 136 * U, { size: 13 * U, weight: 700, kind: 'serif', color: al(ink, 0.7) })
            chip(x, x.s('edition'), w / 2, 136 * U, { size: 12 * U, align: 'center', bg: pal.accent, fg: '#FFFFFF' })
            text(c, 'example.com', w - 30 * U, 136 * U, { size: 13 * U, weight: 700, kind: 'serif', color: al(ink, 0.7), align: 'right' })
            line(c, 30 * U, 152 * U, w - 30 * U, 152 * U, ink, 1 * U)
            const tl = para(x, x.s('title').trim() || title, 30 * U, 200 * U, w - 60 * U, 64 * U, 74 * U, { color: ink, weight: 900, align: 'center' })
            const dy = 200 * U + tl * 74 * U
            text(c, deck, w / 2, dy, { size: 22 * U, weight: 600, kind: 'serif', color: al(ink, 0.75), align: 'center', maxW: w - 80 * U })
            const colBlock = (bx: number, by: number, bw: number, rows: number): void => {
                for (let l = 0; l < rows; l++) {
                    rr(c, bx, by + l * 18 * U, bw * (0.75 + 0.25 * ((l * 7) % 5) / 5), 6 * U, 3 * U)
                    c.fillStyle = al(ink, 0.25)
                    c.fill()
                }
            }
            for (let i = 0; i < 3; i++) colBlock(30 * U + i * (w - 60 * U) / 3, dy + 30 * U, (w - 90 * U) / 3, 8)
            // 下半折：照片 + 两条新闻
            if (unf > 0) {
                c.save()
                c.beginPath()
                c.rect(0, half, w, half * unf)
                c.clip()
                const py = half + 20 * U
                c.save()
                rr(c, 30 * U, py, w * 0.58, 300 * U, 2 * U)
                c.clip()
                c.filter = 'grayscale(1) sepia(0.4)'
                person(x, 30 * U, py, w * 0.58, 300 * U, 1, { pic: x.pic('person1') ?? x.pic('screen1') })
                c.filter = 'none'
                c.restore()
                text(c, x.s('caption') || x.brand, 30 * U, py + 320 * U, { size: 13 * U, weight: 600, kind: 'serif', color: al(ink, 0.7), italic: true })
                para(x, x.s('story2'), w * 0.62 + 20 * U, py + 20 * U, w * 0.38 - 50 * U, 30 * U, 38 * U, { color: ink, weight: 900 })
                colBlock(w * 0.62 + 20 * U, py + 150 * U, w * 0.38 - 50 * U, 9)
                line(c, 30 * U, py + 345 * U, w - 30 * U, py + 345 * U, ink, 1.5 * U)
                text(c, tight(x.s('story3')), 30 * U, py + 380 * U, { size: 30 * U, weight: 900, kind: 'serif', color: ink })
                for (let i = 0; i < 3; i++) colBlock(30 * U + i * (w - 60 * U) / 3, py + 410 * U, (w - 90 * U) / 3, 3)
                c.restore()
                // 折痕
                line(c, 0, half, w, half, 'rgba(0,0,0,0.12)', 2 * U)
            }
            c.restore()
        }
        c.restore()
    }
}

// ── 便签本手写圈词 ───────────────────────────────────────────────────

/** 一支钢笔（笔尖在 px, py，笔杆往右上方斜着，像右手握笔） */
function pen(c: C, px: number, py: number, s: number, rot = 0.55): void {
    c.save()
    c.translate(px, py)
    c.rotate(rot)
    c.shadowColor = 'rgba(0,0,0,0.3)'
    c.shadowBlur = s * 0.05
    c.shadowOffsetX = s * 0.03
    c.shadowOffsetY = s * 0.04
    c.fillStyle = '#C9CCD2'
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(s * 0.04, -s * 0.1)
    c.lineTo(-s * 0.04, -s * 0.1)
    c.closePath()
    c.fill()
    c.fillStyle = '#16202A'
    c.beginPath()
    c.roundRect(-s * 0.05, -s * 0.85, s * 0.1, s * 0.76, s * 0.04)
    c.fill()
    c.fillStyle = '#C9A14A'
    c.fillRect(-s * 0.05, -s * 0.36, s * 0.1, s * 0.03)
    c.restore()
}
const notebookScribble: MvArt = {
    id: 'notebook-scribble',
    uses: ['accent'],
    still: 3.9,
    sounds: [
        { at: 0.1, sfx: 'type', gain: -18 },
        { at: 0.9, sfx: 'type', gain: -18 },
        { at: 1.7, sfx: 'type', gain: -18 },
        { at: 2.6, sfx: 'swipe-text', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const lines = x.s('lines').split(/\s*;\s*/).filter(Boolean).slice(0, 4).map(tight)
        const circleW = tight(x.s('circle')) || Array.from(lines[lines.length - 1] ?? '').slice(-2).join('')
        const ringAt = 2.6
        // 黄色横线本铺满
        c.save()
        c.fillStyle = '#F6E9A6'
        c.fillRect(0, 0, W, H)
        const rh = Math.min(W, H) * 0.065
        for (let y = rh * 3; y < H; y += rh) line(c, 0, y, W, y, 'rgba(90,120,170,0.35)', 1.2 * U)
        line(c, W * 0.08, 0, W * 0.08, H, 'rgba(220,70,70,0.45)', 1.5 * U)
        const fs = rh * 1.55
        const lx = W * 0.12
        const ly0 = rh * 5.4
        const lh = rh * 2
        const all = lines.join('').length
        let left = Math.round(all * x.k(0.1, 2.3, E.lin))
        let tipX = lx
        let tipY = ly0
        lines.forEach((l, i) => {
            const y = ly0 + i * lh
            const n = Math.min(Array.from(l).length, Math.max(0, left))
            left -= Array.from(l).length
            if (n <= 0) return
            const s = Array.from(l).slice(0, n).join('')
            const tw = text(c, s, lx, y, { size: fs, weight: 500, kind: handKind(s), color: '#1F2A44' })
            tipX = lx + tw
            tipY = y
            // 被圈的词
            const ci = l.indexOf(circleW)
            if (ci >= 0 && n >= Array.from(l.slice(0, ci)).length + Array.from(circleW).length) {
                const bx = lx + measure(c, l.slice(0, ci), { size: fs, weight: 500, kind: handKind(l) })
                const bw = measure(c, circleW, { size: fs, weight: 500, kind: handKind(l) })
                const rk = x.k(ringAt, 0.6, E.p2io)
                handRing(c, bx + bw / 2, y, bw / 2 + fs * 0.45, fs * 0.72, rk, pal.accent, 9 * U, 3)
                if (rk > 0) {
                    tipX = bx + bw / 2 + Math.cos(-Math.PI * 0.6 + rk * Math.PI * 2.15) * (bw / 2 + fs * 0.45)
                    tipY = y + Math.sin(-Math.PI * 0.6 + rk * Math.PI * 2.15) * fs * 0.72
                }
            }
        })
        pen(c, tipX + 6 * U, tipY + fs * 0.3, Math.min(W, H) * 0.6)
        c.restore()
    }
}

// ── 纸地图路线图钉 ───────────────────────────────────────────────────

const paperMap: MvArt = {
    id: 'paper-map-pin',
    uses: ['accent'],
    still: 3.0,
    sounds: [
        { at: 0.3, sfx: 'swipe-text', gain: -16 },
        { at: 1.55, sfx: 'thud', gain: -12 },
        { at: 1.9, sfx: 'type', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const S = Math.min(W, H)
        c.save()
        c.fillStyle = '#E6E1D4'
        c.fillRect(0, 0, W, H)
        const r = x.rand(21)
        // 水域、绿地、街区、河道、公路
        c.fillStyle = '#B9CCD4'
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(W * 0.45, 0)
        c.bezierCurveTo(W * 0.3, H * 0.05, W * 0.15, H * 0.12, 0, H * 0.1)
        c.fill()
            ;[[0.12, 0.62, 0.08], [0.4, 0.4, 0.06], [0.75, 0.75, 0.07]].forEach(([px, py, rr2]) => circ(c, W * px, H * py, S * rr2, '#B7C99A'))
        // 街区：一格格对齐的小方块，中间留出街道
        const bs = S * 0.034
        for (let gy = H * 0.24; gy < H * 0.78; gy += bs * 1.35) for (let gx = W * 0.1; gx < W * 0.82; gx += bs * 1.35) {
            const v = r()
            const d = Math.hypot((gx / W - 0.48) * 1.3, gy / H - 0.52)
            if (v > 0.95 - d * 1.6 || v < 0.06) continue
            c.fillStyle = v > 0.8 ? 'rgba(168,140,108,0.62)' : 'rgba(192,172,142,0.58)'
            c.fillRect(gx, gy, bs, bs * 0.82)
        }
        const curve = (pts: number[][], col: string, lw: number): void => {
            c.beginPath()
            c.moveTo(W * pts[0][0], H * pts[0][1])
            for (let i = 1; i < pts.length; i += 3) c.bezierCurveTo(W * pts[i][0], H * pts[i][1], W * pts[i + 1][0], H * pts[i + 1][1], W * pts[i + 2][0], H * pts[i + 2][1])
            c.strokeStyle = col
            c.lineWidth = lw
            c.stroke()
        }
        curve([[0.2, 0], [0.3, 0.3], [0.1, 0.5], [0.3, 1]], '#8FB4C4', 4 * U)
        curve([[0, 0.7], [0.4, 0.6], [0.6, 0.85], [1, 0.75]], '#D2A65A', 5 * U)
        curve([[0.6, 0], [0.55, 0.4], [0.8, 0.5], [0.7, 1]], '#D2A65A', 4 * U)
        curve([[0, 0.35], [0.4, 0.3], [0.7, 0.45], [1, 0.3]], 'rgba(90,80,70,0.4)', 2 * U)
        // 路线：从起点一路画到目的地
        const p0: [number, number] = [W * 0.24, H * 0.8]
        const p3: [number, number] = [W * 0.76, H * 0.3]
        const c1: [number, number] = [W * 0.1, H * 0.55]
        const c2: [number, number] = [W * 0.65, H * 0.6]
        const rk = x.k(0.3, 1.2, E.p2io)
        const bz = (t: number): [number, number] => {
            const u = 1 - t
            return [u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1]]
        }
        c.beginPath()
        for (let i = 0; i <= 60 * rk; i++) {
            const [px, py] = bz(i / 60)
            if (i) c.lineTo(px, py)
            else c.moveTo(px, py)
        }
        c.setLineDash([16 * U, 11 * U])
        c.strokeStyle = '#D23A2E'
        c.lineWidth = 7 * U
        c.lineCap = 'round'
        c.stroke()
        c.setLineDash([])
        c.beginPath()
        c.arc(p0[0], p0[1], 14 * U, 0, Math.PI * 2)
        c.strokeStyle = '#D23A2E'
        c.lineWidth = 6 * U
        c.stroke()
        text(c, x.s('start'), p0[0] + 28 * U, p0[1] + 6 * U, { size: S * 0.06, weight: 500, kind: handKind(x.s('start')), color: '#2A2A2A', maxW: W - p0[0] - 60 * U })
        // 图钉：从上面扎下来（扎进去那一下压扁一点再弹回）
        const pk = x.k(1.3, 0.3, E.p3i)
        if (pk > 0) {
            const ps = S * 0.3
            const py = lerp(p3[1] - S * 0.3, p3[1], pk)
            const squash = 1 - 0.08 * Math.sin(Math.PI * x.k(1.6, 0.25, E.lin))
            pushPin(c, p3[0], py, ps, pal.accent, pk, squash, U)
            text(c, x.s('place'), p3[0] - ps * 0.42, p3[1] - ps * 0.5, { size: S * 0.065, weight: 500, kind: handKind(x.s('place')), color: '#2A2A2A', align: 'right', a: x.k(1.9, 0.4), maxW: p3[0] - ps * 0.42 - 40 * U })
        }
        c.restore()
    }
}
/** 立体图钉：针尖在 (px, py)，往右斜着扎；s 是整根的高；land 0..1 扎下来的进度（投影跟着变近变实），squash 压扁；U 是投影距离的单位 */
function pushPin(c: C, px: number, py: number, s: number, col: string, land: number, squash = 1, U = 1): void {
    // 整根图钉的投影（参考 drop-shadow：h = 离纸的高度，越高投得越远、越虚）：先把图钉画到离屏面，再带投影贴回
    const h = 1 - c01(land)
    const m = c.getTransform()
    const sc = Math.hypot(m.a, m.b) * U
    const shadow = `drop-shadow(${(4 + 60 * h) * sc}px ${(8 + 90 * h) * sc}px ${(5 + 20 * h) * sc}px rgba(0,0,0,${0.5 - 0.2 * h}))`
    if (canUseSurfaces()) {
        const surf = renderToSurface(c, (sc2) => pinBody(sc2, px, py, s, col, squash))
        compositeSurface(c, surf, { filter: shadow })
        releaseSurface(surf)
    } else {
        c.save()
        c.filter = shadow
        pinBody(c, px, py, s, col, squash)
        c.restore()
    }
}
function pinBody(c: C, px: number, py: number, s: number, col: string, squash: number): void {
    c.save()
    c.translate(px, py)
    c.rotate(0.32)
    c.scale(1, squash)
    const dark = mixK(col.length === 7 ? col : '#FF6A3D', -0.35)
    const lite = mixK(col.length === 7 ? col : '#FF6A3D', 0.25)
    // 针
    line(c, 0, 0, 0, -s * 0.42, '#A7ACB4', s * 0.035)
    line(c, -s * 0.006, -s * 0.05, -s * 0.006, -s * 0.4, 'rgba(255,255,255,0.6)', s * 0.01)
    // 下面的托盘 + 颈 + 上面的帽
    const cyl = (y0: number, y1: number, rx: number, ry: number): void => {
        const g = c.createLinearGradient(-rx, 0, rx, 0)
        g.addColorStop(0, dark)
        g.addColorStop(0.35, lite)
        g.addColorStop(1, dark)
        c.fillStyle = g
        c.beginPath()
        c.ellipse(0, y0, rx, ry, 0, 0, Math.PI)
        c.lineTo(-rx, y1)
        c.ellipse(0, y1, rx, ry, 0, Math.PI, Math.PI * 2, true)
        c.closePath()
        c.fill()
        c.beginPath()
        c.ellipse(0, y1, rx, ry, 0, 0, Math.PI * 2)
        c.fillStyle = lite
        c.fill()
    }
    cyl(-s * 0.4, -s * 0.47, s * 0.2, s * 0.06)
    cyl(-s * 0.47, -s * 0.74, s * 0.08, s * 0.025)
    cyl(-s * 0.74, -s * 0.86, s * 0.27, s * 0.08)
    c.beginPath()
    c.ellipse(-s * 0.09, -s * 0.88, s * 0.08, s * 0.025, -0.2, 0, Math.PI * 2)
    c.fillStyle = 'rgba(255,255,255,0.55)'
    c.fill()
    c.restore()
}

// ── 撕纸转场 ─────────────────────────────────────────────────────────

const paperTear: MvArt = {
    id: 'paper-tear',
    uses: ['accent', ['accent2', [{ key: 'tone', is: ['accent2'] }]], ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 0.6,
    sounds: [{ at: 0.05, sfx: 'swipe', gain: -10 }],
    draw: (x) => {
        const { c, U, W, H, pal, D } = x
        const tone = x.s('tone', 'accent')
        const col = tone === 'accent2' ? pal.accent2 : tone === 'paper' ? '#F1ECE2' : pal.accent
        const right = x.s('direction', 'left') === 'right'
        // 整个片段：纸从一边撕开扫走，露出后面的画面（叠加模式下就是口播本身）
        const k = x.k(0.5, 0.46, E.lin)
        if (k >= 1) return
        void D
        const e = E.sine(k)
        const edge = right ? lerp(-0.2, 1.2, e) : lerp(1.2, -0.2, e)
        const r = x.rand(8)
        const jag: number[] = []
        for (let i = 0; i <= 40; i++) jag.push((r() - 0.5) * 24 * U)
        c.save()
        c.beginPath()
        const ex = (i: number): number => W * edge + jag[i] + Math.sin(i * 0.4) * W * 0.03
        if (right) {
            c.moveTo(W, 0)
            for (let i = 0; i <= 40; i++) c.lineTo(ex(i), (i / 40) * H)
            c.lineTo(W, H)
        } else {
            c.moveTo(0, 0)
            for (let i = 0; i <= 40; i++) c.lineTo(ex(i), (i / 40) * H)
            c.lineTo(0, H)
        }
        c.closePath()
        c.fillStyle = col
        c.fill()
        // 纸面的深浅斑驳（色纸的纤维感）
        c.clip()
        const S = Math.min(W, H)
        const r2 = x.rand(9)
        for (let i = 0; i < 26; i++) {
            const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
            const dark = r2() > 0.5
            g.addColorStop(0, dark ? 'rgba(60,20,10,0.05)' : 'rgba(255,240,220,0.06)')
            g.addColorStop(1, 'rgba(0,0,0,0)')
            const rad = S * (0.2 + r2() * 0.3)
            c.save()
            c.translate(r2() * W, r2() * H)
            c.scale(rad, rad * (0.6 + r2() * 0.8))
            c.fillStyle = g
            c.beginPath()
            c.arc(0, 0, 1, 0, Math.PI * 2)
            c.fill()
            c.restore()
        }
        c.restore()
        // 撕口露出的白边
        c.save()
        c.beginPath()
        for (let i = 0; i <= 40; i++) {
            const px = ex(i) + (right ? -1 : 1) * (34 + jag[(i + 7) % 41] / U * 0.7) * U
            if (i) c.lineTo(px, (i / 40) * H)
            else c.moveTo(px, 0)
        }
        for (let i = 40; i >= 0; i--) c.lineTo(ex(i), (i / 40) * H)
        c.closePath()
        c.fillStyle = '#EDE8DD'
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = 14 * U
        c.fill()
        c.restore()
        void screen
    }
}

// ── 照片马赛克拼图 ───────────────────────────────────────────────────

const photoMosaic: MvArt = {
    id: 'photo-mosaic',
    uses: ['accent', 'accent2', 'look'],
    still: 4.0,
    sounds: [
        { at: 0.05, sfx: 'data', gain: -16 },
        { at: 1.0, sfx: 'whoosh-down', gain: -14 },
        { at: 2.4, sfx: 'reveal', gain: -14 },
        { at: 3.2, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const dens = Math.round(x.n('density', 0))
        const cols = dens > 0 ? Math.max(4, dens * 3) : x.P ? 22 : 30
        const pic = x.pic('image') ?? x.pic('person1') ?? x.pic('screen1')
        c.save()
        c.fillStyle = backOf(x, '#0B0A0E', '#ECE9E4')
        c.fillRect(0, 0, W, H)
        // 目标大图（先画到离屏，按格取色）
        const fw = Math.min(W * 0.9, H * 0.66 * (x.P ? 1 : 1.4))
        const fh = Math.min(H * 0.8, fw * (x.P ? 1.25 : 0.72))
        const fx = (W - fw) / 2
        const fy = (H - fh) / 2
        const cell = fw / cols
        const rows = Math.ceil(fh / cell)
        const zoomOut = x.k(0.2, 1.6, E.p3io)
        const settle = x.k(1.6, 1.0, E.p2io)
        const reveal = x.k(2.3, 0.8, E.p2io)
        // 最开始镜头贴得很近：几块大格子（品牌截图色块），然后拉远成整张图
        const zs = lerp(4, 1, zoomOut)
        c.save()
        c.translate(W / 2, H / 2)
        c.scale(zs, zs)
        c.translate(-W / 2, -H / 2)
        const r = x.rand(31)
        const tone = (cx: number, cy: number): string => {
            // 简单的「人物」明暗：头 + 肩
            const u = (cx - fx) / fw
            const v = (cy - fy) / fh
            const head = Math.hypot(u - 0.5, (v - 0.35) * 1.2) < 0.17
            const body = v > 0.6 && Math.abs(u - 0.5) < 0.42 - (v - 0.6) * -0.3 && Math.hypot((u - 0.5) * 1.1, v - 1.05) < 0.5
            return head || body ? (v < 0.5 ? pal.accent : pal.accent2) : mixK('#3A1E1A', 0.2)
        }
        // 格子只铺在大图的框里（最下面一排不伸出去）
        c.beginPath()
        const cm = cell * 0.3 * (1 - settle)
        c.rect(fx - cm, fy - cm, fw + cm * 2, fh + cm * 2)
        c.clip()
        // 贴近时每一格是一张小截图（几道横条 + 一根小柱子），拉远了只剩色块
        const ui = c01((zs - 1.6) / 1.4)
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
            const cx = fx + j * cell
            const cy = fy + i * cell
            const jit = (1 - settle) * cell * 0.25
            const rx = cx + (r() - 0.5) * jit
            const ry = cy + (r() - 0.5) * jit
            const g = cell * 0.08
            rr(c, rx + g, ry + g, cell - 2 * g, cell - 2 * g, cell * 0.12)
            const col = tone(cx + cell / 2, cy + cell / 2)
            c.fillStyle = al(col, 0.55 + r() * 0.45)
            c.fill()
            if (ui > 0) {
                c.fillStyle = `rgba(255,255,255,${(0.32 * ui).toFixed(3)})`
                c.fillRect(rx + cell * 0.2, ry + cell * 0.24, cell * 0.42, cell * 0.07)
                c.fillRect(rx + cell * 0.2, ry + cell * 0.38, cell * 0.28, cell * 0.05)
                c.fillRect(rx + cell * 0.62, ry + cell * 0.48 + ((i + j) % 3) * cell * 0.06, cell * 0.12, cell * 0.3 - ((i + j) % 3) * cell * 0.06)
            }
        }
        c.restore()
        // 揭开：真图从格子后面浮出来
        if (reveal > 0) {
            c.save()
            c.globalAlpha *= reveal
            rr(c, fx, fy, fw, fh, 8 * U)
            c.clip()
            if (pic) person(x, fx, fy, fw, fh, 1, { pic })
            else {
                const g = c.createRadialGradient(W / 2, fy + fh * 0.4, 0, W / 2, fy + fh * 0.4, fh * 0.8)
                g.addColorStop(0, al(pal.accent, 0.8))
                g.addColorStop(1, '#1A0E0C')
                c.fillStyle = g
                c.fillRect(fx, fy, fw, fh)
                silhouette(c, W / 2, fy + fh * 0.36, fw * 0.75, pal.accent, pal.accent2)
            }
            c.restore()
            c.save()
            c.globalAlpha *= 1 - reveal
            c.restore()
        }
        const lab = x.s('label')
        const lk = x.k(3.2, 0.4, backOut(2))
        if (lab && lk > 0) {
            c.save()
            about(c, W / 2, fy + fh - 40 * U, lk)
            chip(x, lab, W / 2, fy + fh - 40 * U, { size: 22 * U, align: 'center', bg: pal.accent, fg: '#FFFFFF' })
            c.restore()
        }
        c.restore()
    }
}

// ── 杂志引语卡 ───────────────────────────────────────────────────────

const quoteCard: MvArt = {
    id: 'quote-card',
    uses: ['accent', LOOK_FULL],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -14 },
        { at: 0.5, sfx: 'swipe-text', gain: -18 },
        { at: 1.7, sfx: 'swipe-text', gain: -12 },
        { at: 2.2, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const q = tight(x.s('quote'))
        const ul = x.s('underline') ? x.list('underline').map(tight) : [lastWords(x.s('quote'), 3, 6)]
        const W0 = 680
        // 纸的高度按引语行数定（原来固定 720，两行引语时下面空一大块）
        const nLines = wrapWords(c, x.s('quote'), (W0 - 80) * U, { size: 58 * U, weight: 900 }).length
        const H0 = Math.max(560, 240 + nLines * 78 + 30 + 190)
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.02 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            sheet(x, 0, 0, w, h, { color: '#F8F6F0' })
            circ(c, 40 * U, 44 * U, 5 * U, pal.accent)
            text(c, x.s('kicker'), 54 * U, 44 * U, { size: 15 * U, weight: 800, color: al(INK, 0.7) })
            line(c, 34 * U, 64 * U, w - 34 * U, 64 * U, al(INK, 0.2), 1 * U)
            text(c, '“', 34 * U, 150 * U, { size: 160 * U, weight: 900, kind: 'serif', color: pal.accent, a: x.k(0.2, 0.4) })
            // 引语逐字出现，划线的词下面一条主色线
            const fs = 58 * U
            const lh = 78 * U
            const lines = wrapWords(c, x.s('quote'), w - 80 * U, { size: fs, weight: 900 })
            const tk = x.k(0.5, 1.0, E.lin)
            const total = Array.from(q).length
            let shown = Math.round(total * tk)
            let ci = 0
            const ranges = ul.map((u) => {
                const i = q.indexOf(u)
                return i < 0 ? null : [Array.from(q.slice(0, i)).length, Array.from(u).length]
            })
            const uk = x.k(1.7, 0.6, E.p2io)
            lines.forEach((l, li) => {
                const y = 240 * U + li * lh
                let px = 40 * U
                for (const ch of Array.from(l)) {
                    const cw = measure(c, ch, { size: fs, weight: 900 })
                    if (shown > 0) {
                        text(c, ch, px, y, { size: fs, weight: 900, color: INK })
                        ranges.forEach((rg) => {
                            if (!rg || ci < rg[0] || ci >= rg[0] + rg[1]) return
                            const f = c01(uk * rg[1] - (ci - rg[0]))
                            if (f > 0) line(c, px, y + fs * 0.62, px + cw * f, y + fs * 0.62, pal.accent, 5 * U)
                        })
                    }
                    shown--
                    px += cw
                    ci++
                }
            })
            const ay = 240 * U + lines.length * lh + 30 * U
            line(c, 40 * U, ay, 110 * U, ay, al(INK, 0.4), 2 * U)
            const pk = x.k(2.2, 0.45, backOut(1.8))
            if (pk > 0) {
                c.save()
                c.globalAlpha *= c01(pk * 2)
                avatar(x, 90 * U, ay + 90 * U, 48 * U, 1, x.s('name'), { pic: x.pic('image') ?? x.pic('person1') })
                text(c, x.s('name'), 160 * U, ay + 78 * U, { size: 24 * U, weight: 900, color: INK })
                text(c, x.s('role'), 160 * U, ay + 108 * U, { size: 17 * U, weight: 600, color: al(INK, 0.55), italic: true })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 小票打印合计盖章 ─────────────────────────────────────────────────

const receiptPrint: MvArt = {
    id: 'receipt-print',
    uses: ['brand', 'accent', LOOK_FULL],
    still: 3.8,
    sounds: [
        { at: 0.1, sfx: 'keyboard', gain: -12 },
        { at: 1.2, sfx: 'keyboard', gain: -14 },
        { at: 2.5, sfx: 'stamp', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        if (!x.alpha) {
            c.fillStyle = backOf(x, '#26252A', '#E6E1D8')
            c.fillRect(0, 0, W, H)
        }
        const items = x.s('items').split(/\s*;\s*/).filter(Boolean).slice(0, 6).map((s) => {
            const i = s.lastIndexOf(':')
            return [i < 0 ? s : s.slice(0, i).trim(), i < 0 ? '' : s.slice(i + 1).trim()]
        })
        const W0 = 520
        const RH = 46
        const PH = 236 + items.length * RH + 236
        const H0 = PH + 120
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const slot = H0 * U - 100 * U
            // 小票：从打印机口一截截往上吐
            const k = x.k(0.1, 2.2, (t) => Math.floor(t * 12) / 12 * 0.7 + t * 0.3)
            const ph = PH * U
            const top = slot - ph * k
            const pw = w - 120 * U
            const px = 60 * U
            c.save()
            c.beginPath()
            c.rect(0, -400 * U, w, slot + 400 * U)
            c.clip()
            c.translate(0, top)
            c.beginPath()
            c.moveTo(px, 10 * U)
            for (let i = 0; i <= 20; i++) c.lineTo(px + (i / 20) * pw, i % 2 ? 0 : 10 * U)
            c.lineTo(px + pw, ph)
            c.lineTo(px, ph)
            c.closePath()
            c.fillStyle = '#FBFAF6'
            c.shadowColor = 'rgba(0,0,0,0.4)'
            c.shadowBlur = 20 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            const cx = px + pw / 2
            text(c, x.s('store') || x.brand, cx, 62 * U, { size: 36 * U, weight: 900, kind: 'serif', color: INK, align: 'center', maxW: pw - 40 * U })
            text(c, x.s('title'), cx, 100 * U, { size: 19 * U, weight: 600, kind: 'mono', color: al(INK, 0.6), align: 'center', maxW: pw - 40 * U })
            text(c, x.s('meta'), cx, 126 * U, { size: 16 * U, weight: 600, kind: 'mono', color: al(INK, 0.5), align: 'center', maxW: pw - 40 * U })
            c.setLineDash([4 * U, 4 * U])
            line(c, px + 20 * U, 154 * U, px + pw - 20 * U, 154 * U, al(INK, 0.4), 1 * U)
            c.setLineDash([])
            items.forEach(([nm, v], i) => {
                const y = 192 * U + i * RH * U
                const vw = text(c, v, px + pw - 24 * U, y, { size: 21 * U, weight: 600, kind: 'mono', color: al(INK, 0.8), align: 'right', maxW: pw * 0.4 })
                text(c, nm, px + 24 * U, y, { size: 21 * U, weight: 600, kind: 'mono', color: al(INK, 0.8), maxW: pw - 64 * U - vw })
            })
            const ty = 192 * U + items.length * RH * U + 30 * U
            c.setLineDash([4 * U, 4 * U])
            line(c, px + 20 * U, ty - 24 * U, px + pw - 20 * U, ty - 24 * U, al(INK, 0.4), 1 * U)
            c.setLineDash([])
            // 落点：合计金额被印章盖住（印章就是那个金额，原来印的字淡掉，不叠成两个）
            const sk = x.k(2.5, 0.4)
            const total = x.s('total')
            text(c, x.s('totalLabel'), px + 24 * U, ty + 10 * U, { size: 26 * U, weight: 900, kind: 'mono', color: INK, maxW: pw * 0.4 })
            const tw = text(c, total, px + pw - 24 * U, ty + 10 * U, { size: 30 * U, weight: 900, kind: 'mono', color: INK, align: 'right', a: 1 - c01(sk * 3), maxW: pw * 0.5 })
            inkStamp(x, total, Math.min(px + pw - 24 * U - tw / 2, px + pw - 110 * U), ty + 8 * U, sk, { size: 44, color: pal.accent, rot: -0.12 })
            text(c, '谢谢惠顾', cx, ty + 84 * U, { size: 16 * U, weight: 700, kind: 'mono', color: al(INK, 0.5), align: 'center' })
            for (let i = 0; i < 40; i++) {
                c.fillStyle = INK
                c.fillRect(px + 40 * U + i * (pw - 80 * U) / 40, ty + 110 * U, (i % 3 ? 1.5 : 3) * U, 50 * U)
            }
            c.restore()
            // 打印机
            rr(c, 0, slot - 10 * U, w, 110 * U, 18 * U)
            c.fillStyle = '#18171B'
            c.shadowColor = 'rgba(0,0,0,0.5)'
            c.shadowBlur = 20 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            rr(c, 40 * U, slot - 4 * U, w - 80 * U, 10 * U, 5 * U)
            c.fillStyle = '#050506'
            c.fill()
            circ(c, w - 40 * U, slot + 60 * U, 5 * U, Math.floor(x.t * 4) % 2 && x.T < 2.3 ? '#2BD67B' : al('#2BD67B', 0.5))
        }
        c.restore()
    }
}

// ── 成绩单打分 ───────────────────────────────────────────────────────

const reportCard: MvArt = {
    id: 'report-card',
    uses: ['brand', LOOK_FULL],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -14 },
        { at: 0.9, sfx: 'type', gain: -18 },
        { at: 1.4, sfx: 'type', gain: -18 },
        { at: 1.9, sfx: 'type', gain: -18 },
        { at: 2.4, sfx: 'type', gain: -18 },
        { at: 3.0, sfx: 'swipe-text', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const rows = x.list('rows').slice(0, 5).map((s) => s.split(':'))
        const n = rows.length
        const at = (i: number): number => 0.9 + i * 0.5
        const finAt = at(n) + 0.1
        const W0 = 680
        const RH = 92
        const H0 = 474 + n * RH
        const red = '#D9563A'
        const hand = '#1F3A8A'
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.04 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            // 背后的牛皮纸夹
            c.save()
            about(c, w / 2, h / 2, 1, 0.03)
            c.fillStyle = '#C9A15E'
            c.shadowColor = 'rgba(0,0,0,0.4)'
            c.shadowBlur = 24 * U
            c.fillRect(-20 * U, 20 * U, w + 40 * U, h)
            c.fillRect(w - 220 * U, -10 * U, 180 * U, 40 * U)
            c.restore()
            sheet(x, 0, 0, w, h, { color: '#F3EBDA' })
            c.beginPath()
            c.arc(62 * U, 70 * U, 29 * U, 0, Math.PI * 2)
            c.strokeStyle = red
            c.lineWidth = 3 * U
            c.stroke()
            text(c, Array.from(x.brand)[0] ?? '我', 62 * U, 71 * U, { size: 29 * U, weight: 900, kind: 'serif', color: red, align: 'center' })
            text(c, x.s('heading'), 108 * U, 62 * U, { size: 46 * U, weight: 900, kind: 'serif', color: INK, maxW: w - 140 * U })
            text(c, x.s('term'), 108 * U, 104 * U, { size: 21 * U, weight: 600, kind: 'serif', color: al(INK, 0.5), italic: true, maxW: w - 140 * U })
            line(c, 30 * U, 134 * U, w - 30 * U, 134 * U, red, 2.5 * U)
            text(c, '学生', 34 * U, 172 * U, { size: 17 * U, weight: 800, color: al(INK, 0.55), ls: 0.2 })
            text(c, x.s('student') || x.brand, 34 * U, 214 * U, { size: 36 * U, weight: 800, kind: 'serif', color: INK, maxW: w - 70 * U })
            text(c, '科目', 34 * U, 272 * U, { size: 17 * U, weight: 800, color: al(INK, 0.55), ls: 0.2 })
            text(c, '成绩', w - 176 * U, 272 * U, { size: 17 * U, weight: 800, color: al(INK, 0.55), ls: 0.2 })
            line(c, 30 * U, 292 * U, w - 30 * U, 292 * U, al(INK, 0.3), 1 * U)
            line(c, w - 196 * U, 292 * U, w - 196 * U, 292 * U + n * RH * U, al(INK, 0.15), 1 * U)
            rows.forEach(([sub, g], i) => {
                const y = 338 * U + i * RH * U
                text(c, sub ?? '', 34 * U, y, { size: 36 * U, weight: 600, kind: 'serif', color: INK, maxW: w - 250 * U })
                line(c, 30 * U, y + 42 * U, w - 30 * U, y + 42 * U, al(INK, 0.12), 1 * U)
                const gk = x.k(at(i), 0.35, E.lin)
                if (gk > 0) text(c, typed(g ?? '', gk), w - 164 * U, y, { size: 60 * U, weight: 500, kind: 'hand', color: hand, maxW: 140 * U })
            })
            const fy = 338 * U + n * RH * U + 44 * U
            line(c, 30 * U, fy - 48 * U, w - 30 * U, fy - 48 * U, red, 2.5 * U)
            text(c, x.s('finalLabel'), 34 * U, fy, { size: 40 * U, weight: 900, kind: 'serif', color: INK, maxW: w - 270 * U })
            const fk = x.k(finAt, 0.4, E.lin)
            if (fk > 0) text(c, typed(x.s('final'), fk), w - 178 * U, fy, { size: 80 * U, weight: 500, kind: 'hand', color: hand, maxW: 150 * U })
            handRing(c, w - 124 * U, fy, 80 * U, 56 * U, x.k(finAt + 0.5, 0.6, E.p2io), '#1E9E5A', 6 * U, 2)
            // 压在成绩单右下角的钢笔
            pen(c, w * 0.34, h + 46 * U, 360 * U, 1.38)
            void pal
        }
        c.restore()
    }
}

// ── 报告翻开亮数据 ───────────────────────────────────────────────────

const reportCover: MvArt = {
    id: 'report-cover',
    uses: ['brand', 'accent', 'accent2', LOOK_FULL],
    still: 4.2,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'pop', gain: -18 },
        { at: 2.0, sfx: 'page', gain: -10 },
        { at: 2.5, sfx: 'number-roll', gain: -14 },
        { at: 3.4, sfx: 'title-hit', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        desk(x)
        const vals = valueList(x.s('values')).map(Number).slice(0, 7)
        const maxV = Math.max(1, ...vals)
        const openAt = 2.0
        const W0 = 600
        const H0 = 800
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.03 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            const op = x.k(openAt, 0.6, E.p3io)
            // 内页（翻开后看到）
            if (op > 0.4) {
                sheet(x, 0, 0, w, h, { color: '#F7F6F2' })
                line(c, 0, 0, 0, h, 'rgba(0,0,0,0.25)', 6 * U)
                circ(c, 40 * U, 52 * U, 5 * U, pal.accent)
                text(c, x.s('finding'), 54 * U, 52 * U, { size: 16 * U, weight: 900, color: pal.accent })
                const vk = x.k(2.5, 1.0, E.p3)
                const v = Math.round(x.n('value', 212) * vk)
                const s = `${x.s('prefix')}${v}`
                // 关键数字铺满版心（参考里「+212%」几乎占满整页宽）
                const nSize = Math.min(150 * U, (w - 84 * U) / Math.max(1, measure(c, `${x.s('prefix')}${Math.round(x.n('value', 212))}${x.s('suffix')}`, { size: 100, weight: 900, kind: 'num' }) / 100))
                const sw = text(c, s, 36 * U, 188 * U, { size: nSize, weight: 900, kind: 'num', color: INK })
                text(c, x.s('suffix'), 40 * U + sw, 188 * U, { size: nSize, weight: 900, kind: 'num', color: pal.accent })
                para(x, x.s('line'), 40 * U, 290 * U, w - 80 * U, 31 * U, 42 * U, { color: al(INK, 0.75), weight: 700 })
                for (let i = 0; i < 4; i++) line(c, 40 * U, (360 + i * 40) * U, w - 40 * U, (360 + i * 40) * U, al(INK, 0.08), 1 * U)
                // 上扬曲线
                const ck = x.k(2.8, 0.8, E.p2io)
                c.beginPath()
                for (let i = 0; i <= 30 * ck; i++) {
                    const f = i / 30
                    const px = 40 * U + f * (w - 80 * U)
                    const py = 660 * U - Math.pow(f, 2.2) * 160 * U - Math.sin(f * 9) * 6 * U
                    if (i) c.lineTo(px, py)
                    else c.moveTo(px, py)
                }
                c.strokeStyle = pal.accent
                c.lineWidth = 4 * U
                c.stroke()
                if (ck >= 1) circ(c, w - 40 * U, 500 * U, 7 * U, pal.accent)
                // 页码：参考里是页脚居中一个看得清的灰数字（14U 浅灰在小画幅里拧了看不出）
                text(c, String(Math.round(x.n('page', 2))), w / 2, h - 40 * U, { size: 26 * U, weight: 700, color: al(INK, 0.7), align: 'center' })
            }
            // 封面：绕左边书脊翻开
            if (op < 1) {
                const sx = Math.cos(Math.PI * op)
                c.save()
                c.translate(0, 0)
                c.scale(sx, 1)
                if (sx > 0) {
                    sheet(x, 0, 0, w, h, { color: '#F4F2EC' })
                    text(c, x.s('kicker'), 40 * U, 60 * U, { size: 15 * U, weight: 900, color: pal.accent })
                    text(c, x.s('vol'), w - 40 * U, 60 * U, { size: 14 * U, weight: 700, color: al(INK, 0.55), align: 'right' })
                    para(x, x.s('title'), 40 * U, 120 * U, w - 80 * U, 50 * U, 62 * U, { color: INK, weight: 900 })
                    const n = vals.length
                    const bw = (w - 80 * U) / Math.max(1, n) - 14 * U
                    vals.forEach((v, i) => {
                        const k = x.k(0.6 + i * 0.12, 0.4, E.p2io)
                        const bh = (v / maxV) * 340 * U * k
                        c.fillStyle = i === n - 1 ? pal.accent : '#A6A39B'
                        c.fillRect(40 * U + i * (bw + 14 * U), 640 * U - bh, bw, bh)
                    })
                    line(c, 40 * U, 640 * U, w - 40 * U, 640 * U, al(INK, 0.4), 1.5 * U)
                    markTile(x, 40 * U, h - 80 * U, 32 * U, { r: 8 * U })
                    text(c, x.brand, 84 * U, h - 64 * U, { size: 16 * U, weight: 900, color: INK })
                } else {
                    c.fillStyle = '#C9C6BE'
                    c.fillRect(0, 0, w, h)
                }
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 文件盖章通过 ─────────────────────────────────────────────────────

const stampApprove: MvArt = {
    id: 'stamp-approve',
    uses: ['brand', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'whoosh-down', gain: -14 },
        { at: 1.3, sfx: 'stamp', gain: -8 }
    ],
    draw: (x) => {
        const { c, U } = x
        const fields = x.list('fields').slice(0, 4).map((f) => f.split(':').map((s) => s.split('{brand}').join(x.brand)))
        const ink = x.s('stampInk') || '#2BD67B'
        const hitAt = 1.3
        const W0 = 440
        const H0 = 560
        c.save()
        if (stage(x, W0, H0, 0.02) > 0) {
            const w = W0 * U
            const h = H0 * U
            // 写字板 + 夹子
            rr(c, 0, 20 * U, w, h - 20 * U, 14 * U)
            c.fillStyle = '#8A5A2E'
            c.shadowColor = 'rgba(0,0,0,0.45)'
            c.shadowBlur = 24 * U
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            const pr = Math.max(0, Math.sin(c01((x.T - hitAt) / 0.18) * Math.PI))
            c.save()
            c.translate(0, pr * 3 * U)
            c.fillStyle = '#FBFAF6'
            c.fillRect(24 * U, 50 * U, w - 48 * U, h - 74 * U)
            text(c, x.s('title'), 48 * U, 104 * U, { size: 24 * U, weight: 900, color: INK })
            line(c, 48 * U, 124 * U, w - 48 * U, 124 * U, al(INK, 0.3), 1.2 * U)
            fields.forEach(([k, v], i) => {
                const y = 164 * U + i * 46 * U
                text(c, k ?? '', 48 * U, y, { size: 15 * U, weight: 700, color: al(INK, 0.5) })
                text(c, v ?? '', 150 * U, y, { size: 17 * U, weight: 800, color: INK, maxW: w - 200 * U })
                line(c, 48 * U, y + 18 * U, w - 48 * U, y + 18 * U, al(INK, 0.1), 1 * U)
            })
            line(c, 48 * U, h - 70 * U, 180 * U, h - 70 * U, al(INK, 0.3), 1 * U)
            text(c, '签名', 48 * U, h - 52 * U, { size: 11 * U, weight: 700, color: al(INK, 0.45) })
            line(c, w - 180 * U, h - 70 * U, w - 48 * U, h - 70 * U, al(INK, 0.3), 1 * U)
            text(c, '日期', w - 180 * U, h - 52 * U, { size: 11 * U, weight: 700, color: al(INK, 0.45) })
            if (x.T >= hitAt) inkStamp(x, x.s('word'), w / 2, h - 172 * U, 1, { size: 54, color: ink, rot: -0.1 })
            c.restore()
            c.fillStyle = '#6E737A'
            c.beginPath()
            c.roundRect(w / 2 - 70 * U, 6 * U, 140 * U, 44 * U, 10 * U)
            c.fill()
            circ(c, w / 2, 14 * U, 10 * U, '#3A3D42')
            // 印章（参考：一出现就是实的，从镜头前 1.9 倍、多转 14° 压下来；压完 1.7 倍、多转 18° 抬走）
            // 以印面 60% 处为中心缩放 / 旋转；起点偏右上、按 1.9 / 1.7 倍的大小也全程在卡片这一块里；只在抬起最后 20% 淡出
            const dn = x.k(0.8, hitAt - 0.8, E.p3i)
            const up = x.k(hitAt + 0.15, 0.5, E.p3io)
            const pvx = (up > 0 ? lerp(220, 262, up) : lerp(236, 220, dn)) * U
            const pvy = (up > 0 ? lerp(337, 245, up) : lerp(270, 337, dn)) * U
            const sx = pvx
            const sy = pvy + 7 * U
            const deg = Math.PI / 180
            const sc = up > 0 ? lerp(1, 1.7, up) : lerp(1.9, 1, dn)
            const rot = -0.1 + (up > 0 ? 18 * deg * up : 14 * deg * (1 - dn))
            if (dn > 0 && up < 1) {
                c.save()
                c.globalAlpha *= c01((x.T - 0.8) / 0.04) * (1 - c01((up - 0.8) / 0.2))
                about(c, pvx, pvy, sc - 0.05 * pr, rot)
                rr(c, sx - 100 * U, sy, 200 * U, 86 * U, 14 * U)
                c.fillStyle = '#4A3424'
                c.shadowColor = 'rgba(0,0,0,0.45)'
                c.shadowBlur = 20 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.fillStyle = '#5E4430'
                c.fillRect(sx - 22 * U, sy - 72 * U, 44 * U, 76 * U)
                const g = c.createRadialGradient(sx - 16 * U, sy - 108 * U, 4 * U, sx, sy - 94 * U, 52 * U)
                g.addColorStop(0, '#7A5A40')
                g.addColorStop(1, '#2A1A10')
                circ(c, sx, sy - 96 * U, 50 * U, g)
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 便利贴手写提醒 ───────────────────────────────────────────────────

const stickyNote: MvArt = {
    id: 'sticky-note',
    uses: [['accent', [{ key: 'tone', is: ['accent'] }]], ['accent2', [{ key: 'tone', is: ['accent2'] }]], ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -14 },
        { at: 0.4, sfx: 'type', gain: -18 },
        { at: 1.5, sfx: 'swipe-text', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const note = tight(x.s('note'))
        const tone = x.s('tone', 'yellow')
        const col = tone === 'accent' ? pal.accent : tone === 'accent2' ? pal.accent2 : '#F7DE6E'
        const ink = tone === 'yellow' ? '#2A2416' : '#FFFFFF'
        const W0 = 320
        const H0 = 320
        c.save()
        if (stage(x, W0, H0, 0.02, { ax: x.s('side', 'left') === 'right' ? 0.9 : 0.1, rot: -0.15 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            c.save()
            about(c, w / 2, h / 2, 1, -0.03)
            c.fillStyle = col
            c.shadowColor = 'rgba(0,0,0,0.35)'
            c.shadowBlur = 18 * U
            c.shadowOffsetY = 10 * U
            c.beginPath()
            c.moveTo(0, 0)
            c.lineTo(w, 0)
            c.lineTo(w, h - 10 * U)
            c.quadraticCurveTo(w * 0.6, h + 6 * U, 0, h)
            c.closePath()
            c.fill()
            c.shadowColor = 'rgba(0,0,0,0)'
            c.fillStyle = 'rgba(255,255,255,0.55)'
            c.save()
            about(c, w / 2, 0, 1, 0.04)
            c.fillRect(w / 2 - 60 * U, -14 * U, 120 * U, 30 * U)
            c.restore()
            const fs = 58 * U
            const fo = { size: fs, weight: 500, kind: handKind(note) }
            const lines = wrapWords(c, x.s('note'), w - 52 * U, fo)
            const n = para(x, x.s('note'), 26 * U, 80 * U, w - 52 * U, fs, 72 * U, { color: ink, kind: handKind(note), weight: 500, k: x.k(0.4, 1.0, E.lin) })
            if (x.s('underline', 'yes') !== 'no') {
                const uk = x.k(1.5, 0.4, E.p2io)
                if (uk > 0) {
                    // 只划最后一个词（参数里用空格隔开的最后一段）
                    const L = lines[lines.length - 1] ?? ''
                    const lw = lastWords(x.s('note'), 1, 3).replace(/[，。！？、；：,.!?;:]+$/, '')
                    const at = lw ? L.lastIndexOf(lw) : -1
                    const u0 = 26 * U + (at > 0 ? measure(c, L.slice(0, at), fo) : 0)
                    const uw = at >= 0 ? measure(c, lw, fo) : measure(c, L, fo)
                    const y = 82 * U + (n - 1) * 72 * U + fs * 0.6
                    c.beginPath()
                    c.moveTo(u0 - 2 * U, y)
                    c.quadraticCurveTo(u0 + uw * 0.5, y + 8 * U, u0 - 2 * U + (uw + 8 * U) * uk, y - 2 * U)
                    c.strokeStyle = ink
                    c.lineWidth = 5 * U
                    c.lineCap = 'round'
                    c.stroke()
                }
            }
            c.restore()
        }
        c.restore()
    }
}

// ── 划掉误区改正 ─────────────────────────────────────────────────────

const strikeCorrect: MvArt = {
    id: 'strike-correct',
    uses: [['accent', [{ key: 'marker', is: ['accent'] }]], ['accent2', [{ key: 'marker', is: ['accent2'] }]], ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 3.4,
    sounds: [
        { at: 0.05, sfx: 'page', gain: -14 },
        { at: 0.7, sfx: 'swipe-text', gain: -12 },
        { at: 1.3, sfx: 'swipe-text', gain: -12 },
        { at: 1.8, sfx: 'type', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const truth = tight(x.s('truth'))
        const mk = x.s('marker', 'red')
        const pc = mk === 'accent' ? pal.accent : mk === 'accent2' ? pal.accent2 : '#D23A2E'
        const W0 = 560
        const H0 = 620
        c.save()
        if (stage(x, W0, H0, 0.02, { rot: -0.03 }) > 0) {
            const w = W0 * U
            const h = H0 * U
            c.save()
            c.beginPath()
            const r = x.rand(6)
            c.moveTo(0, 20 * U)
            for (let i = 0; i <= 30; i++) c.lineTo((i / 30) * w, 20 * U + (r() - 0.5) * 8 * U)
            c.lineTo(w, h)
            for (let i = 30; i >= 0; i--) c.lineTo((i / 30) * w, h + (r() - 0.5) * 8 * U)
            c.closePath()
            c.fillStyle = '#D9CBB2'
            c.shadowColor = 'rgba(0,0,0,0.35)'
            c.shadowBlur = 20 * U
            c.fill()
            c.restore()
            c.fillStyle = 'rgba(255,240,200,0.6)'
            c.fillRect(w / 2 - 60 * U, 4 * U, 120 * U, 30 * U)
            text(c, x.s('kicker'), 30 * U, 60 * U, { size: 15 * U, weight: 800, kind: 'serif', color: al(INK, 0.7) })
            line(c, 30 * U, 74 * U, w - 30 * U, 74 * U, al(INK, 0.5), 1.5 * U)
            // 误区：大字，两道红线划掉
            // 字号按参考（误区大字约占卡宽的八分之一，按词折成两行）
            const fs = 72 * U
            const lh = 86 * U
            const my0 = 300 * U
            const lines = wrapWords(c, x.s('myth'), w - 60 * U, { size: fs, weight: 900 }).slice(0, 3)
            lines.forEach((l, i) => {
                const y = my0 + i * lh
                text(c, l, 30 * U, y, { size: fs, weight: 900, color: INK, maxW: w - 50 * U })
                const sk = x.k(0.7 + i * 0.5, 0.45, E.p2io)
                if (sk > 0) {
                    const lw = Math.min(w - 50 * U, measure(c, l, { size: fs, weight: 900 }))
                    c.beginPath()
                    c.moveTo(24 * U, y + 4 * U)
                    c.lineTo(24 * U + (lw + 14 * U) * sk, y - 2 * U)
                    c.strokeStyle = pc
                    c.lineWidth = 8 * U
                    c.lineCap = 'round'
                    c.stroke()
                }
            })
            // 更正：手写在上方，带一个插入符
            const tk = x.k(1.8, 0.9, E.lin)
            if (tk > 0) {
                para(x, x.s('truth'), 40 * U, 124 * U, w - 80 * U, 58 * U, 64 * U, { color: pc, kind: handKind(truth), weight: 500, k: tk })
                c.beginPath()
                c.moveTo(40 * U, my0 - 30 * U)
                c.lineTo(50 * U, my0 - 52 * U)
                c.lineTo(60 * U, my0 - 30 * U)
                c.strokeStyle = pc
                c.lineWidth = 3 * U
                c.stroke()
            }
            const by = my0 + lines.length * lh + 20 * U
            for (let col = 0; col < 2; col++) for (let l = 0; l < 8; l++) {
                const yy = by + l * 20 * U
                if (yy > h - 30 * U) break
                rr(c, 30 * U + col * (w - 60 * U) / 2, yy, (w - 80 * U) / 2 * (0.7 + 0.3 * ((l * 3 + col) % 4) / 4), 6 * U, 3 * U)
                c.fillStyle = al(INK, 0.22)
                c.fill()
            }
        }
        c.restore()
    }
}

// ── 打字机打出一句 ───────────────────────────────────────────────────

const typewriter: MvArt = {
    id: 'typewriter',
    uses: ['brand', 'accent', 'look'],
    still: 4.2,
    sounds: [
        { at: 0.3, sfx: 'keyboard', gain: -10 },
        { at: 1.3, sfx: 'keyboard', gain: -10 },
        { at: 2.3, sfx: 'keyboard', gain: -10 },
        { at: 3.3, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, W, H, pal } = x
        const ln = x.s('line') || `${x.brand}，从这里开始`
        const S = Math.min(W, H)
        c.save()
        c.fillStyle = backOf(x, '#121114', '#DCD7CE')
        c.fillRect(0, 0, W, H)
        const tk = x.k(0.3, 3.0, E.lin)
        const n = Math.round(Array.from(ln).length * tk)
        const shown = Array.from(ln).slice(0, n).join('')
        const fs = S * 0.075
        const tw = measure(c, shown, { size: fs, weight: 700, kind: 'mono' })
        // 滑架：已打的字越多，纸往左挪
        const carriage = -tw + W * 0.0
        const pw = W * 0.86
        const px = W * 0.5 - pw / 2
        const ph = H * 0.62
        const py = H * 0.02 - (Math.floor(x.T / 3.3) > 0 ? fs * 1.4 * x.k(3.3, 0.3) : 0)
        sheet(x, px, py, pw, ph, { color: '#F7F5EF', r: 2 * U })
        text(c, x.s('pre'), W / 2, py + ph * 0.22, { size: fs * 0.55, weight: 600, kind: 'mono', color: al(INK, 0.55), align: 'center' })
        const lineY = py + ph * 0.55
        const startX = W * 0.5 + carriage * 0 - tw / 2
        text(c, shown, startX, lineY, { size: fs, weight: 700, kind: 'mono', color: INK })
        if (n < Array.from(ln).length && Math.floor(x.t * 3) % 2 === 0) line(c, startX + tw + 3 * U, lineY - fs * 0.5, startX + tw + 3 * U, lineY + fs * 0.5, pal.accent, 3 * U)
        // 压纸滚筒
        const ry = py + ph * 0.66
        const rg = c.createLinearGradient(0, ry - 14 * U, 0, ry + 14 * U)
        rg.addColorStop(0, '#8A8D94')
        rg.addColorStop(0.5, '#E2E4E8')
        rg.addColorStop(1, '#5A5D64')
        c.fillStyle = rg
        c.fillRect(0, ry - 12 * U, W, 24 * U)
            ;[0.1, 0.9].forEach((f) => {
                rr(c, W * f - 30 * U, ry - 18 * U, 60 * U, 36 * U, 6 * U)
                c.fillStyle = '#1A1A1E'
                c.fill()
            })
        // 机身 + 键盘
        const by = H * 0.7
        const bg = c.createLinearGradient(0, by, 0, H)
        bg.addColorStop(0, '#2A2A30')
        bg.addColorStop(1, '#0E0E12')
        c.fillStyle = bg
        c.fillRect(0, by, W, H - by)
        rr(c, W / 2 - 50 * U, by - 6 * U, 100 * U, 24 * U, 6 * U)
        c.fillStyle = '#C9CCD2'
        c.fill()
        c.fillStyle = pal.accent
        c.fillRect(W / 2 - 20 * U, by + 4 * U, 40 * U, 8 * U)
        chip(x, x.brand, W / 2, by + 70 * U, { size: S * 0.022, align: 'center', bg: '#E6E2D8', fg: '#17161C' })
        const keys = 'QWERTYUIOPASDFGHJKL'
        const kr = S * 0.04
        const cur = Array.from(ln)[Math.max(0, n - 1)] ?? ''
        for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
            const kx = W / 2 + (i - 4) * kr * 2.6 + (row % 2) * kr * 1.3
            const ky = by + 140 * U + row * kr * 2.4
            if (ky > H + kr) continue
            const hit = n > 0 && n < Array.from(ln).length && (cur.charCodeAt(0) + row * 3) % 9 === i && Math.floor(x.t * 12) % 2 === 0
            circ(c, kx, ky + (hit ? 3 * U : 0), kr, '#0B0B0E')
            circ(c, kx, ky + (hit ? 3 * U : 0), kr * 0.82, hit ? '#3A3A42' : '#26262C')
            text(c, keys[(row * 9 + i) % keys.length], kx, ky + (hit ? 3 * U : 0), { size: kr * 0.8, weight: 700, color: '#E6E6EA', align: 'center' })
        }
        c.restore()
    }
}

// @@NEXT
export const PAPER_ART: MvArt[] = [bigCheque, blueprint, boardingPass, bookHighlight, bookStack, certificate, chipStamp, docScroll, dossierCard, envelopeLetter, evidenceStack, factsLabel, headlineHighlight, indexCard, magazineCover, milestonePlaque, newspaperFront, notebookScribble, paperMap, paperTear, photoMosaic, quoteCard, receiptPrint, reportCard, reportCover, stampApprove, stickyNote, strikeCorrect, typewriter]
