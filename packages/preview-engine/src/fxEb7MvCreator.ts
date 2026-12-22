/** 三维动效 风格9「动效卡片」· 创作者类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, backOut, button, c01, check, chip, circ, cursor, cursorPath, enter, glowAt, glyph, lerp, line, markTile, measure, mix, pane, para, rr, screen, screenPic, stage, strokeR, text, wan, type Box, type MvArt, type Mx } from './fxEb7MvKit'
import { motionPicture, type MotionPicture } from './motionImages'

/** 一段声波（竖条），progress 之前亮，之后暗 */
function wave(x: Mx, x0: number, cy: number, w: number, h: number, seed: number, progress: number, on: string, off = 'rgba(255,255,255,0.22)', bw = 4): void {
    const { c, U } = x
    const n = Math.floor(w / ((bw + 3) * U))
    for (let i = 0; i < n; i++) {
        const f = i / n
        const a = 0.2 + 0.8 * Math.abs(Math.sin(i * 0.71 + seed) * Math.cos(i * 0.23 + seed * 2))
        const bh = Math.max(3 * U, h * a)
        rr(c, x0 + i * (bw + 3) * U, cy - bh / 2, bw * U, bh, (bw / 2) * U)
        c.fillStyle = f <= progress ? on : off
        c.fill()
    }
}
/** 视频画面：产品界面（或截图）当背景，前面站一个主持人剪影；person = 0 不画人 */
function presenter(x: Mx, bx: number, by: number, w: number, h: number, o: { screen?: number; person?: number; r?: number; pic?: MotionPicture | null } = {}): void {
    const { c, pal } = x
    c.save()
    rr(c, bx, by, w, h, o.r ?? 0)
    c.clip()
    if ((o.screen ?? 1) > 0) screen(x, bx, by, w, h, o.screen ?? 1)
    const p = o.person ?? 1
    if (p > 0) {
        const pic = o.pic ?? x.pic(p > 1 ? 'person2' : 'person1')
        if (pic) {
            const s = (h * 0.95) / pic.height
            c.drawImage(pic.image, bx + w * 0.3 - (pic.width * s) / 2, by + h - pic.height * s, pic.width * s, pic.height * s)
        } else {
            const g = c.createLinearGradient(0, by + h * 0.15, 0, by + h)
            g.addColorStop(0, pal.accent)
            g.addColorStop(1, pal.accent2)
            c.fillStyle = g
            c.beginPath()
            c.arc(bx + w * 0.3, by + h * 0.38, h * 0.2, 0, Math.PI * 2)
            c.fill()
            c.beginPath()
            c.ellipse(bx + w * 0.3, by + h * 1.02, h * 0.4, h * 0.42, 0, 0, Math.PI * 2)
            c.fill()
        }
    }
    c.restore()
}
/** 卡片标题栏：主色小图标 + 名称 */
function titleBar(x: Mx, s: string, px: number, py: number, icon = 'player-play'): void {
    const { c, U, pal } = x
    rr(c, px, py - 16 * U, 32 * U, 32 * U, 8 * U)
    c.fillStyle = pal.accent
    c.fill()
    glyph(c, icon, px + 16 * U, py, 18 * U, '#FFFFFF', { lw: 2.4 })
    text(c, s, px + 44 * U, py, { size: 24 * U, weight: 800, color: pal.ink })
}
const mmss = (sec: number): string => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`
/** 「m:ss」「h:mm:ss」→ 秒；只认里面的数字（「48分12秒」「48 12」也行），没有数字 = 0 */
const toSec = (s: string): number => (String(s ?? '').match(/\d+(?:\.\d+)?/g) ?? []).reduce((a, v) => a * 60 + Number(v), 0)
/** 英文逗号分隔的图片路径 → 读得到的图片（读不到的跳过） */
const picsOf = (raw: string): MotionPicture[] =>
    String(raw ?? '')
        .split(/\s*,\s*/)
        .filter(Boolean)
        .map((p) => motionPicture(p))
        .filter((p): p is MotionPicture => !!p)
const mod = (i: number, n: number): number => ((i % n) + n) % n
/**
 * 整屏场景（舞台 / 视差照片）：整屏插入时铺满画面；透明叠加时画成 R 里的一张圆角卡（带入场和投影），
 * 场景按卡的大小重新排。返回场景框和字号单位（小卡里人头、光束跟着缩），null = 还没出来。画完调 done()。
 */
function sceneBox(x: Mx, fill: string): { B: Box; u: number; done: () => void } | null {
    const { c, U, R } = x
    if (!x.alpha) {
        c.save()
        return { B: { x: 0, y: 0, w: x.W, h: x.H }, u: U, done: () => c.restore() }
    }
    const r = 28 * U
    c.save()
    if (enter(x, 0.02, R, { dur: 0.6, dy: 30 }) <= 0) {
        c.restore()
        return null
    }
    c.save()
    c.shadowColor = 'rgba(0,0,0,0.55)'
    c.shadowBlur = 44 * U
    c.shadowOffsetY = 18 * U
    rr(c, R.x, R.y, R.w, R.h, r)
    c.fillStyle = fill
    c.fill()
    c.restore()
    c.save()
    rr(c, R.x, R.y, R.w, R.h, r)
    c.clip()
    c.translate(R.x, R.y)
    const u = U * Math.max(0.55, Math.min(1, Math.min(R.w, R.h) / (0.75 * Math.min(x.W, x.H))))
    return {
        B: { x: 0, y: 0, w: R.w, h: R.h },
        u,
        done: () => {
            c.restore()
            strokeR(c, R.x + 0.75 * U, R.y + 0.75 * U, R.w - 1.5 * U, R.h - 1.5 * U, r, 'rgba(255,255,255,0.14)', 1.5 * U)
            c.restore()
        }
    }
}

// ── 调音台人声独奏 ───────────────────────────────────────────────────

const audioMixer: MvArt = {
    id: 'audio-mixer',
    uses: ['accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.4, sfx: 'click', gain: -12 },
        { at: 1.6, sfx: 'whoosh-down', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const chs = x.list('channels').slice(0, 5)
        c.save()
        if (stage(x, 760, 600, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 600 * U, 28 * U)
            titleBar(x, x.s('title'), 24 * U, 40 * U, 'adjustments')
            text(c, `● 00:${String(12 + Math.floor(x.t)).padStart(2, '0')}:${String(Math.floor((x.t * 30) % 30)).padStart(2, '0')}`, W0 - 24 * U, 40 * U, { size: 20 * U, weight: 700, kind: 'mono', color: pal.ink, align: 'right' })
            const solo = x.T > 1.4
            const cw = (W0 - 48 * U) / 5
            chs.forEach((n, i) => {
                const cx0 = 24 * U + i * cw
                const master = i === 4
                if (master) {
                    rr(c, cx0 + 4 * U, 72 * U, cw - 8 * U, 510 * U, 16 * U)
                    c.fillStyle = al(pal.accent, 0.18)
                    c.fill()
                }
                if (i === 0 && solo) {
                    rr(c, cx0 + 4 * U, 72 * U, cw - 8 * U, 510 * U, 16 * U)
                    c.strokeStyle = pal.accent2
                    c.lineWidth = 3 * U
                    c.stroke()
                }
                text(c, n, cx0 + cw / 2, 100 * U, { size: 22 * U, weight: 800, color: pal.ink, align: 'center', maxW: cw - 10 * U })
                if (!master)
                    ['M', 'S'].forEach((b, j) => {
                        const on = j === 1 && i === 0 && solo
                        rr(c, cx0 + 12 * U + j * (cw / 2 - 8 * U), 122 * U, cw / 2 - 16 * U, 34 * U, 6 * U)
                        c.fillStyle = on ? pal.accent2 : 'rgba(255,255,255,0.08)'
                        c.fill()
                        text(c, b, cx0 + 12 * U + j * (cw / 2 - 8 * U) + (cw / 2 - 16 * U) / 2, 139 * U, { size: 18 * U, weight: 800, color: on ? '#FFFFFF' : al(pal.ink, 0.6), align: 'center' })
                    })
                // 推子和电平表
                const muted = solo && i > 0 && i < 4
                const lvl = muted ? 0.05 : 0.45 + 0.45 * Math.abs(Math.sin(x.t * (4 + i) + i))
                const top = 180 * U
                const bot = 520 * U
                for (let k = 0; k < 16; k++) {
                    const f = k / 16
                    const y = bot - (bot - top) * f
                    const lit = f < lvl * x.k(0.3, 0.6)
                    c.fillStyle = lit ? (f > 0.8 ? pal.bad : f > 0.6 ? pal.warn : pal.ok) : 'rgba(255,255,255,0.06)'
                    c.fillRect(cx0 + cw * 0.62, y - 8 * U, 10 * U, 14 * U)
                }
                line(c, cx0 + cw * 0.36, top, cx0 + cw * 0.36, bot, 'rgba(255,255,255,0.15)', 6 * U)
                const fy = lerp(bot - (bot - top) * 0.7, muted ? bot - 10 * U : bot - (bot - top) * (0.55 + 0.1 * i), x.k(1.5, 0.5, E.p3io))
                rr(c, cx0 + cw * 0.36 - 22 * U, fy - 12 * U, 44 * U, 24 * U, 5 * U)
                c.fillStyle = '#D9DCE2'
                c.fill()
                line(c, cx0 + cw * 0.36 - 16 * U, fy, cx0 + cw * 0.36 + 16 * U, fy, '#5A5E66', 2 * U)
                text(c, muted ? '-∞' : (-(12 - (fy - top) / U / 40)).toFixed(1), cx0 + cw / 2, 556 * U, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.5), align: 'center' })
            })
            // 光标起点、终点都在卡里（卡塞满区域时也不画出去）
            const cur = cursorPath([[0.5, W0 * 0.6, 500 * U], [1.35, 24 * U + cw * 0.72, 140 * U, true], [2.4, W0 * 0.5, 520 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.5, 0.3) * (1 - x.k(2.0, 0.3)) })
        }
        c.restore()
    }
}

// ── 逐词字幕重音放大 ─────────────────────────────────────────────────

const captionsBurn: MvArt = {
    id: 'captions-burn',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 2.0, sfx: 'impact', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const words = x.s('text').split(/\s+/).filter(Boolean)
        const big = x.s('big')
        const bi = Math.max(0, words.indexOf(big))
        c.save()
        if (stage(x, 760, 300, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 300 * U, 26 * U)
            const end = toSec(x.s('time', '0:06'))
            const prog = c01(x.T / 2.6)
            circ(c, 44 * U, 46 * U, 16 * U, pal.ink)
            glyph(c, 'player-play', 45 * U, 46 * U, 16 * U, pal.dark ? '#17161C' : '#FFFFFF', { fill: true })
            wave(x, 76 * U, 46 * U, W0 - 200 * U, 36 * U, 3, prog, pal.ink, al(pal.ink, 0.22))
            text(c, mmss(end * prog), W0 - 28 * U, 46 * U, { size: 20 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.6), align: 'right' })
            // 词一个个点亮；到重音词时它放大砸下，别的词退开。砸下固定在 1.75s，2.0s 落定（对上 impact 音效）
            const hit = 1.75
            const per = (hit - 0.1) / Math.max(1, bi)
            const hk = x.k(hit, 0.35)
            if (x.T < hit) {
                const shown = words.slice(0, Math.min(words.length, Math.floor((x.T - 0.1) / per) + 1))
                const line2 = shown.slice(-3)
                let tx = 30 * U
                line2.forEach((w, i) => {
                    const last = i === line2.length - 1
                    const ww = measure(c, w, { size: 44 * U, weight: 900 }) + 22 * U
                    if (last) {
                        rr(c, tx - 8 * U, 160 * U - 32 * U, ww, 64 * U, 10 * U)
                        c.fillStyle = pal.accent
                        c.fill()
                    }
                    text(c, w, tx + 3 * U, 160 * U, { size: 44 * U, weight: 900, color: last ? '#FFFFFF' : pal.ink })
                    tx += ww + 8 * U
                })
            } else {
                const sc = hk < 1 ? lerp(2.2, 1, E.p4i(c01((x.T - hit) / 0.25))) : 1
                c.save()
                about(c, W0 / 2, 165 * U, sc)
                const bw = measure(c, big, { size: 96 * U, weight: 900 }) + 60 * U
                rr(c, W0 / 2 - bw / 2, 165 * U - 62 * U, bw, 124 * U, 18 * U)
                c.fillStyle = pal.accent
                c.shadowColor = al(pal.accent, 0.7)
                c.shadowBlur = 40 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                text(c, big, W0 / 2, 168 * U, { size: 96 * U, weight: 900, color: '#FFFFFF', align: 'center' })
                c.restore()
                const after = words[bi + 1]
                if (after) text(c, after, W0 / 2, 262 * U, { size: 28 * U, weight: 800, color: al(pal.ink, 0.75), align: 'center', a: x.k(hit + 0.4, 0.4) })
            }
        }
        c.restore()
    }
}

// ── 玻璃频道实时数据 ─────────────────────────────────────────────────

const channelAnalytics: MvArt = {
    id: 'channel-analytics',
    uses: ['accent', 'accent2', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'number-roll', gain: -18 },
        { at: 2.4, sfx: 'ding', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        // 参数表里这个 key 生成时被译成了「条视频」（key 不改名，照着读）
        const vids = x.s('条视频').split(/\s*\|\s*/).filter(Boolean).slice(0, 3)
        const cnts = x.list('counts').map(Number)
        c.save()
        if (stage(x, 720, 760, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 760 * U, 28 * U)
            chip(x, x.s('title'), 24 * U, 40 * U, { size: 20 * U, dot: pal.ok, bg: 'rgba(0,0,0,0)', fg: pal.ink, padX: 0 })
            text(c, x.s('period'), W0 - 24 * U, 40 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.5), align: 'right' })
            const tk = x.k(0.3, 1.8, E.expo)
            text(c, Math.round(x.n('total', 48210) * lerp(0.6, 1, tk)).toLocaleString('en-US'), 24 * U, 110 * U, { size: 72 * U, weight: 900, kind: 'disp', color: pal.ink })
            text(c, x.s('metric'), 24 * U, 160 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.5) })
            // 每小时的柱子，从左往右长出来，最右边一直在跳
            const n = 48
            const bw = (W0 - 48 * U) / n
            for (let i = 0; i < n; i++) {
                const k = x.k(0.3 + (i / n) * 1.4, 0.4, E.expo)
                const h = (40 + 110 * (0.35 + 0.45 * (i / n) + 0.2 * Math.abs(Math.sin(i * 1.7)))) * U * k * (i === n - 1 ? 0.9 + 0.1 * Math.sin(x.t * 8) : 1)
                rr(c, 24 * U + i * bw, 340 * U - h, bw * 0.66, h, 2 * U)
                c.fillStyle = i > n - 4 ? pal.accent : al(pal.accent, 0.55)
                c.fill()
            }
            text(c, x.s('ago'), 24 * U, 362 * U, { size: 16 * U, weight: 600, color: al(pal.ink, 0.45) })
            text(c, x.s('now'), W0 - 24 * U, 362 * U, { size: 16 * U, weight: 600, color: al(pal.ink, 0.45), align: 'right' })
            text(c, '热门内容', 24 * U, 412 * U, { size: 18 * U, weight: 800, color: al(pal.ink, 0.5) })
            const lift = x.k(2.3, 0.5, backOut(1.6))
            vids.forEach((v, i) => {
                const y = 440 * U + i * 100 * U
                const hero = i === 0
                c.save()
                if (hero && lift > 0) {
                    c.translate(0, -6 * U * lift)
                    pane(x, 10 * U, y, W0 - 20 * U, 88 * U, 16 * U, { rim: lift, shadow: lift })
                }
                text(c, String(i + 1), 34 * U, y + 44 * U, { size: 22 * U, weight: 900, color: al(pal.ink, 0.6), align: 'center' })
                presenter(x, 60 * U, y + 10 * U, 110 * U, 68 * U, { screen: i + 1, person: 1, r: 8 * U })
                text(c, v, 186 * U, y + 44 * U, { size: 24 * U, weight: 800, color: pal.ink, maxW: W0 - 360 * U })
                const val = hero ? Math.round(lerp(x.n('heroFrom', 16900), cnts[0] ?? 0, x.k(1.0, 1.6))) : cnts[i] ?? 0
                text(c, val.toLocaleString('en-US'), W0 - 30 * U, y + 44 * U, { size: 24 * U, weight: 900, kind: 'disp', color: hero && lift > 0 ? pal.ok : pal.ink, align: 'right' })
                const d = x.s('delta')
                if (hero && d && lift > 0) chip(x, d, W0 - 30 * U, y + 8 * U, { size: 16 * U, align: 'right', icon: 'arrow-up', bg: pal.ok, fg: '#FFFFFF', a: lift })
                c.restore()
            })
        }
        c.restore()
    }
}

// ── 玻璃章节进度条 ───────────────────────────────────────────────────

const chapterScrub: MvArt = {
    id: 'chapter-scrub',
    uses: ['accent', 'accent2', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'scroll', gain: -18 },
        { at: 1.9, sfx: 'mouse-click', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const chs = x.s('chapters').split(/\s*\|\s*/).filter(Boolean).slice(0, 6)
        const ts = x.list('times').map(toSec)
        const len = toSec(x.s('length', '12:48')) || 600
        const pick = Math.max(0, Math.min(chs.length - 1, Math.round(x.n('pick', 3)) - 1))
        c.save()
        const NH = 440 + chs.length * 56 + 40
        if (stage(x, 760, NH, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, NH * U, 28 * U)
            const vh = 400 * U
            presenter(x, 16 * U, 16 * U, W0 - 32 * U, vh, { screen: 1, person: Math.round(x.n('person', 1)), r: 18 * U })
            // 视频底部压一层黑色渐变（播放器控件区）：浅色截图 / 浅色卡面上白色进度条和时间也看得清
            c.save()
            rr(c, 16 * U, 16 * U, W0 - 32 * U, vh, 18 * U)
            c.clip()
            const sg = c.createLinearGradient(0, 16 * U + vh - 150 * U, 0, 16 * U + vh)
            sg.addColorStop(0, 'rgba(0,0,0,0)')
            sg.addColorStop(0.45, 'rgba(0,0,0,0.55)')
            sg.addColorStop(1, 'rgba(0,0,0,0.8)')
            c.fillStyle = sg
            c.fillRect(16 * U, 16 * U + vh - 150 * U, W0 - 32 * U, 150 * U)
            c.restore()
            // 进度条：带章节分段，光标拖动预览，最后点在所选章节
            const by = 16 * U + vh - 40 * U
            const bx0 = 40 * U
            const bw = W0 - 80 * U
            const tPick = ts[pick] ?? 0
            const hov = x.T < 1.9 ? lerp(0.05, (tPick + 5) / len, E.p3io(c01((x.T - 0.5) / 1.3))) : (tPick + 5) / len
            ts.forEach((t, i) => {
                const x0 = bx0 + bw * (t / len)
                const x1 = bx0 + bw * ((ts[i + 1] ?? len) / len) - 4 * U
                rr(c, x0, by - 3 * U, x1 - x0, 6 * U, 3 * U)
                c.fillStyle = 'rgba(255,255,255,0.35)'
                c.fill()
            })
            rr(c, bx0, by - 3 * U, bw * hov, 6 * U, 3 * U)
            c.fillStyle = pal.bad
            c.fill()
            circ(c, bx0 + bw * hov, by, 10 * U, pal.bad)
            // 悬停预览框
            const ci = ts.reduce((a, t, i) => (hov * len >= t ? i : a), 0)
            if (x.T > 0.5 && x.T < 2.2) {
                const px = Math.max(30 * U, Math.min(W0 - 190 * U, bx0 + bw * hov - 80 * U))
                c.save()
                c.shadowColor = 'rgba(0,0,0,0.55)'
                c.shadowBlur = 18 * U
                rr(c, px, by - 140 * U, 160 * U, 96 * U, 10 * U)
                c.fillStyle = '#000'
                c.fill()
                c.restore()
                presenter(x, px, by - 140 * U, 160 * U, 96 * U, { screen: 2, person: 1, r: 10 * U })
                rr(c, px, by - 140 * U, 160 * U, 96 * U, 10 * U)
                c.strokeStyle = '#FFFFFF'
                c.lineWidth = 3 * U
                c.stroke()
                chip(x, chs[ci] ?? '', px + 80 * U, by - 166 * U, { size: 18 * U, align: 'center', bg: 'rgba(0,0,0,0.72)', fg: '#FFFFFF', maxW: 300 * U })
                text(c, mmss(hov * len), px + 80 * U, by - 30 * U, { size: 16 * U, weight: 700, color: '#FFFFFF', align: 'center' })
            }
            text(c, `▶ ${mmss(hov * len)} / ${mmss(len)} · ${chs[ci] ?? ''}`, 40 * U, by - 30 * U, { size: 18 * U, weight: 700, color: '#FFFFFF', a: x.T >= 2.2 ? 1 : 0 })
            const title = x.s('title')
            if (title) text(c, title, 24 * U, vh + 52 * U, { size: 26 * U, weight: 900, color: pal.ink, maxW: W0 - 48 * U })
            chs.forEach((ch, i) => {
                const y = vh + 96 * U + i * 56 * U
                const on = i === pick && x.T > 1.9
                if (on) {
                    rr(c, 16 * U, y - 24 * U, W0 - 32 * U, 48 * U, 10 * U)
                    c.fillStyle = al(pal.bad, 0.18)
                    c.fill()
                    line(c, 16 * U, y - 20 * U, 16 * U, y + 20 * U, pal.bad, 4 * U)
                }
                text(c, mmss(ts[i] ?? 0), 34 * U, y, { size: 20 * U, weight: 700, kind: 'mono', color: on ? pal.bad : al(pal.ink, 0.5) })
                text(c, ch, 120 * U, y, { size: 22 * U, weight: on ? 900 : 700, color: pal.ink })
            })
            const cur = cursorPath([[0.4, W0 * 0.2, vh + 60 * U], [1.8, bx0 + bw * ((tPick + 5) / len), by + 6 * U, true], [2.8, W0 * 0.7, vh + 120 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.4, 0.3) * (1 - x.k(2.5, 0.3)) })
        }
        c.restore()
    }
}

// ── 章节目录角标 ─────────────────────────────────────────────────────

const chapterTag: MvArt = {
    id: 'chapter-tag',
    uses: ['accent', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'tick', gain: -20 },
        { at: 1.9, sfx: 'swipe', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = x.s('items').split(/\s*\|\s*/).filter(Boolean).slice(0, 5)
        const cur = Math.max(0, Math.min(items.length - 1, Math.round(x.n('current', 2)) - 1))
        const tagMode = x.s('mode', 'agenda') === 'tag'
        c.save()
        if (tagMode) {
            if (stage(x, 520, 140, 0.02, { dx: -60 }) > 0) {
                pane(x, 0, 0, 520 * U, 140 * U, 24 * U)
                text(c, `第 ${cur + 1} 章 / 共 ${items.length} 章`, 28 * U, 40 * U, { size: 20 * U, weight: 800, color: pal.accent })
                // 0.5s（tick）：右上角的章节进度格走到当前章，当前格弹一下
                const n = items.length
                for (let i = 0; i < n; i++) {
                    const gx = 520 * U - 28 * U - (n - i) * 30 * U + 8 * U
                    const now = i === cur
                    const lit = i < cur || (now && x.T >= 0.5)
                    c.save()
                    if (now && lit) about(c, gx + 11 * U, 40 * U, 1 + 0.45 * Math.sin(c01((x.T - 0.5) / 0.3) * Math.PI))
                    rr(c, gx, 36 * U, 22 * U, 8 * U, 4 * U)
                    c.fillStyle = lit ? (now ? pal.accent : al(pal.ink, 0.55)) : al(pal.ink, 0.15)
                    c.fill()
                    c.restore()
                }
                const name = x.s('chapter') || items[cur] || ''
                const nw = text(c, name, 28 * U, 88 * U, { size: 44 * U, weight: 900, color: pal.ink, maxW: 460 * U })
                // 1.9s（swipe）：主色下划线从左扫到右，落在章节名下面
                const uk = x.k(1.9, 0.45, E.p3io)
                if (uk > 0) line(c, 28 * U, 122 * U, 28 * U + Math.min(460 * U, nw) * uk, 122 * U, pal.accent, 5 * U)
            }
        } else if (stage(x, 520, 110 + items.length * 70, 0.02, { dx: -60 }) > 0) {
            const H0 = (110 + items.length * 70) * U
            pane(x, 0, 0, 520 * U, H0, 24 * U)
            text(c, x.s('title'), 28 * U, 44 * U, { size: 20 * U, weight: 800, color: pal.accent })
            const hk = x.k(1.9, 0.5, E.p3io)
            items.forEach((it, i) => {
                const k = x.k(0.3 + i * 0.25, 0.4)
                if (k <= 0) return
                const y = 100 * U + i * 70 * U
                const on = i === cur && hk > 0
                if (on) {
                    rr(c, 14 * U, y - 28 * U, 492 * U, 56 * U, 12 * U)
                    c.fillStyle = al(pal.accent, 0.3 * hk)
                    c.fill()
                }
                if (i < items.length - 1) line(c, 40 * U, y + 12 * U, 40 * U, y + 58 * U, 'rgba(255,255,255,0.15)', 2 * U)
                c.beginPath()
                c.arc(40 * U, y, 10 * U, 0, Math.PI * 2)
                if (i < cur || on) {
                    c.fillStyle = on ? pal.accent : al(pal.ink, 0.5)
                    c.fill()
                } else {
                    c.strokeStyle = al(pal.ink, 0.4)
                    c.lineWidth = 2 * U
                    c.stroke()
                }
                text(c, String(i + 1).padStart(2, '0'), 70 * U, y, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.45), a: k })
                const s = Array.from(it)
                const n = Math.round(s.length * c01((x.T - 0.3 - i * 0.25) / 0.3))
                text(c, s.slice(0, n).join(''), 110 * U, y, { size: 30 * U, weight: on ? 900 : 700, color: i < cur && !on ? al(pal.ink, 0.5) : pal.ink, maxW: 380 * U })
            })
        }
        c.restore()
    }
}

// ── 玻璃调色面板 ─────────────────────────────────────────────────────

const colorGrade: MvArt = {
    id: 'color-grade',
    uses: ['accent', 'accent2', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.6, sfx: 'tick', gain: -20 },
        { at: 2.2, sfx: 'magic-shimmer', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const labs = x.list('labels')
        c.save()
        if (stage(x, 720, 720, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 720 * U, 28 * U)
            titleBar(x, x.s('title'), 24 * U, 40 * U, 'color-filter')
            const wk = x.k(0.6, 1.6, E.p2io)
            const warm = Math.round(x.n('warmth', 18) * wk)
            text(c, `色温 ${warm >= 0 ? '+' : ''}${warm}`, W0 - 24 * U, 40 * U, { size: 20 * U, weight: 800, kind: 'mono', color: al(pal.ink, 0.7), align: 'right' })
            // 画面：从灰扑扑的原片调成暖调
            const vx = 24 * U
            const vy = 76 * U
            const vw = W0 - 48 * U
            const vh = 420 * U
            c.save()
            c.filter = `saturate(${(0.45 + 0.75 * wk).toFixed(2)}) contrast(${(0.82 + 0.25 * wk).toFixed(2)}) sepia(${(0.25 * wk).toFixed(2)})`
            presenter(x, vx, vy, vw, vh, { screen: 1, person: 1, r: 16 * U })
            c.restore()
            c.save()
            rr(c, vx, vy, vw, vh, 16 * U)
            c.clip()
            c.fillStyle = `rgba(255,140,40,${(0.18 * wk).toFixed(3)})`
            c.fillRect(vx, vy, vw, vh)
            c.restore()
            chip(x, wk > 0.95 ? x.s('grade') : '原片', vx + 16 * U, vy + 30 * U, { size: 18 * U, dot: wk > 0.95 ? pal.accent : al(pal.ink, 0.6), bg: 'rgba(0,0,0,0.5)', fg: '#FFFFFF' })
            // 三个色轮 + 示波器
            const cw = vw / 4
            for (let i = 0; i < 4; i++) {
                const cx = vx + cw * (i + 0.5)
                const cy = 600 * U
                const r = 58 * U
                if (i < 3) {
                    for (let a = 0; a < 36; a++) {
                        c.beginPath()
                        c.arc(cx, cy, r, (a / 36) * Math.PI * 2, ((a + 1) / 36) * Math.PI * 2)
                        c.strokeStyle = `hsl(${a * 10},80%,60%)`
                        c.lineWidth = 6 * U
                        c.stroke()
                    }
                    circ(c, cx, cy, r - 8 * U, pal.dark ? '#121117' : '#E4E1DC')
                    const ang = -0.6 + i * 0.2
                    const d = r * 0.45 * wk * (i === 2 ? 0.6 : 1)
                    circ(c, cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, 8 * U, pal.dark ? '#FFFFFF' : '#17161C')
                } else {
                    circ(c, cx, cy, r, '#0C0C10')
                    const rnd = x.rand(9)
                    for (let k = 0; k < 120; k++) circ(c, cx + (rnd() - 0.5) * r * 1.2 * (0.4 + wk * 0.4), cy + (rnd() - 0.5) * r * 0.9, 1.6 * U, al(pal.ok, 0.7))
                }
                text(c, labs[i] ?? '', cx, cy + r + 24 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.6), align: 'center' })
            }
        }
        c.restore()
    }
}

// ── 内容日历月视图（整屏） ───────────────────────────────────────────

const contentCalendar: MvArt = {
    id: 'content-calendar',
    uses: ['accent', 'accent2', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.5, sfx: 'pop', gain: -22 },
        { at: 1.1, sfx: 'pop', gain: -22 },
        { at: 1.8, sfx: 'pop', gain: -22 },
        { at: 2.4, sfx: 'ding', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const types = x.s('types').split(/\s*\|\s*/).filter(Boolean)
        const days = Math.max(28, Math.min(31, Math.round(x.n('monthDays', 31))))
        const first = Math.max(0, Math.min(6, Math.round(x.n('firstDay', 2))))
        const today = Math.round(x.n('today', 16))
        const wds = x.list('weekdays')
        const cols = [pal.accent, pal.accent2, '#2BB5FF']
        c.save()
        if (stage(x, 840, 860, 0.02, { dy: 60 }) > 0) {
            const W0 = 840 * U
            pane(x, 0, 0, W0, 860 * U, 30 * U)
            text(c, x.s('month'), 30 * U, 52 * U, { size: 44 * U, weight: 900, color: pal.ink })
            const rnd = x.rand(11)
            const posts: Array<{ d: number; t: number; at: number }> = []
            for (let d = 1; d <= days; d++) {
                const n = rnd() < 0.75 ? (rnd() < 0.3 ? 2 : 1) : 0
                for (let k = 0; k < n; k++) posts.push({ d, t: Math.floor(rnd() * 3), at: 0.4 + rnd() * 2.0 })
            }
            const shown = posts.filter((p) => x.T >= p.at).length
            text(c, `${shown}`, W0 - 150 * U, 52 * U, { size: 40 * U, weight: 900, kind: 'disp', color: pal.ink, align: 'right' })
            text(c, x.s('countLabel'), W0 - 140 * U, 56 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.55) })
            let lx = 30 * U
            types.forEach((t, i) => (lx += chip(x, t, lx, 100 * U, { size: 18 * U, dot: cols[i % 3], bg: 'rgba(255,255,255,0.06)' }) + 10 * U))
            const gx = 24 * U
            const gy = 168 * U
            const cw = (W0 - 48 * U) / 7
            const ch = 118 * U
            for (let i = 0; i < 7; i++) text(c, wds[i] ?? '', gx + cw * (i + 0.5), gy - 16 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5), align: 'center' })
            const wk = Math.floor((first + today - 1) / 7)
            const rowK = x.k(2.2, 0.5, E.p2)
            if (rowK > 0) {
                rr(c, gx - 4 * U, gy + wk * ch - 2 * U, W0 - 40 * U, ch, 14 * U)
                c.fillStyle = al(pal.accent, 0.12 * rowK)
                c.fill()
            }
            for (let cell = 0; cell < 42; cell++) {
                const d = cell - first + 1
                const cx0 = gx + (cell % 7) * cw
                const cy0 = gy + Math.floor(cell / 7) * ch
                rr(c, cx0 + 3 * U, cy0 + 3 * U, cw - 6 * U, ch - 6 * U, 10 * U)
                c.fillStyle = d >= 1 && d <= days ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.02)'
                c.fill()
                if (d === today && rowK > 0) {
                    c.strokeStyle = pal.accent
                    c.lineWidth = 3 * U
                    c.stroke()
                }
                if (d < 1 || d > days) continue
                text(c, String(d), cx0 + 14 * U, cy0 + 22 * U, { size: 18 * U, weight: 700, color: d === today ? pal.accent : al(pal.ink, 0.6) })
                posts
                    .filter((p) => p.d === d)
                    .forEach((p, j) => {
                        const k = x.k(p.at, 0.35, backOut(2))
                        if (k <= 0) return
                        c.save()
                        about(c, cx0 + cw / 2, cy0 + 60 * U + j * 30 * U, lerp(0.3, 1, k))
                        rr(c, cx0 + 10 * U, cy0 + 46 * U + j * 30 * U, cw - 20 * U, 24 * U, 6 * U)
                        c.fillStyle = cols[p.t]
                        c.fill()
                        glyph(c, ['video', 'device-mobile', 'photo'][p.t], cx0 + 24 * U, cy0 + 58 * U + j * 30 * U, 14 * U, '#FFFFFF')
                        c.restore()
                    })
            }
        }
        c.restore()
    }
}

// ── 胶片卷定格选帧（整屏） ───────────────────────────────────────────

const filmStrip: MvArt = {
    id: 'film-strip',
    uses: ['accent', 'accent2', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh', gain: -14 },
        { at: 1.4, sfx: 'snap', gain: -10 },
        { at: 1.8, sfx: 'reveal', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        // 画格图片：images 里的路径 → 品牌截图 → 品牌人物；都没有就画占位界面
        const given = picsOf(x.s('images'))
        const pool = given.length ? given : ['screen1', 'screen2', 'person1', 'person2'].map((k) => x.pic(k)).filter((p): p is MotionPicture => !!p)
        const pick = Math.max(1, Math.round(x.n('pick', 1)))
        // 第 i 格（0 = 最后停在片门、浮起来的那格 = 第 pick 张）
        const cell = (bx: number, by: number, w: number, h: number, i: number, r: number): void => {
            const j = pick - 1 + i
            if (pool.length) screen(x, bx, by, w, h, 1, { pic: pool[mod(j, pool.length)], r })
            // 没给图：占位界面两张一轮，停在片门的是第 pick 张占位（pick 1 / 2 和原来一样，3 起换一对新的）
            else presenter(x, bx, by, w, h, { screen: mod(j, 2) + 1 + 2 * Math.floor((pick - 1) / 2), person: mod(i, 3) === 1 ? 1 : 0, r })
        }
        // 浮起的那格放大 1.45 倍、上移 40U，下面还有说明：画格大小按区域高度留够
        const fw = Math.min(R.w * 0.62, 620 * U, (R.h - 140 * U) / (0.6 * 1.45))
        const fh = fw * 0.6
        const sw = fw * 1.3
        const sx = R.x + (R.w - sw) / 2
        const pitch = fh + 30 * U
        // 胶片卷动，最后停住（画格内容跟着胶片走，不跳）
        const stop = E.p4(c01(x.T / 1.4))
        const off = lerp(fh * 6, 0, stop)
        const roll = Math.floor(off / pitch)
        const phase = off - roll * pitch
        c.save()
        // 透明叠加：胶片是区域里的一条圆角竖条，压暗和光晕都不出区域
        if (x.alpha) {
            c.beginPath()
            c.rect(R.x, R.y, R.w, R.h)
            c.clip()
        }
        c.save()
        if (x.alpha) {
            rr(c, sx, R.y, sw, R.h, 20 * U)
            c.clip()
        }
        c.fillStyle = '#121014'
        c.fillRect(sx, R.y - 200 * U, sw, R.h + 400 * U)
        const cy = R.y + R.h / 2
        for (let i = -4; i <= 4; i++) {
            const y = cy - fh / 2 + i * pitch - phase
            if (y > R.y + R.h + fh || y < R.y - fh * 2) continue
            cell(sx + (sw - fw) / 2, y, fw, fh, i + roll, 4 * U)
            c.fillStyle = 'rgba(0,0,0,0.25)'
            c.fillRect(sx + (sw - fw) / 2, y, fw, fh)
            if (x.s('edge', 'yes') !== 'no') {
                text(c, `${20 + i + roll} ▸ ${20 + i + roll}A`, sx + sw - 20 * U, y + fh / 2, { size: 16 * U, weight: 700, kind: 'mono', color: '#E0A040', align: 'center' })
            }
        }
        // 齿孔
        for (let k = -2; k < 30; k++) {
            const y = R.y - 100 * U + k * 54 * U - (off % (54 * U))
            for (const hx of [sx + 14 * U, sx + sw - 38 * U]) {
                rr(c, hx, y, 24 * U, 32 * U, 5 * U)
                c.fillStyle = '#D9A55A'
                c.fill()
            }
        }
        c.restore()
        // 选中的那格从片门浮出来
        const lk = x.k(1.5, 0.7, backOut(1.4))
        if (lk > 0) {
            c.save()
            c.fillStyle = `rgba(0,0,0,${(0.55 * c01(lk)).toFixed(3)})`
            if (x.alpha) {
                rr(c, sx, R.y, sw, R.h, 20 * U)
                c.fill()
            } else c.fillRect(R.x - 200 * U, R.y - 200 * U, R.w + 400 * U, R.h + 400 * U)
            const w2 = fw * lerp(1, 1.45, lk)
            const h2 = fh * lerp(1, 1.45, lk)
            glowAt(c, R.x + R.w / 2, cy, w2 * 0.8, pal.accent, 0.6 * lk)
            c.shadowColor = 'rgba(0,0,0,0.6)'
            c.shadowBlur = 50 * U * lk
            c.fillStyle = '#000'
            c.fillRect(R.x + R.w / 2 - w2 / 2, cy - h2 / 2 - 40 * U * lk, w2, h2)
            c.shadowColor = 'rgba(0,0,0,0)'
            rr(c, R.x + R.w / 2 - w2 / 2 - 6 * U, cy - h2 / 2 - 40 * U * lk - 6 * U, w2 + 12 * U, h2 + 12 * U, 14 * U)
            c.fillStyle = '#FFFFFF'
            c.fill()
            cell(R.x + R.w / 2 - w2 / 2, cy - h2 / 2 - 40 * U * lk, w2, h2, 0, 10 * U)
            const lab = x.s('label')
            if (lab) chip(x, lab, R.x + R.w / 2, cy + h2 / 2 + 10 * U, { size: 24 * U, align: 'center', dot: pal.accent, bg: 'rgba(0,0,0,0.7)', fg: '#FFFFFF', a: x.k(2.0, 0.4), maxW: R.w - 40 * U })
            c.restore()
        }
        c.restore()
    }
}

// ── 发布会舞台大屏（整屏） ───────────────────────────────────────────

const keynoteStage: MvArt = {
    id: 'keynote-stage-screen',
    uses: ['accent', 'accent2', 'look'],
    still: 1.4,
    sounds: [
        { at: 0.05, sfx: 'cinematic-hit', gain: -12 },
        { at: 2.6, sfx: 'whoosh-soft', gain: -14 }
    ],
    draw: (x) => {
        const { c, pal } = x
        // 整屏插入铺满画面；透明叠加时整个舞台缩成区域里的一张圆角卡
        const sc = sceneBox(x, '#07070A')
        if (!sc) return
        const W = sc.B.w
        const H = sc.B.h
        const U = sc.u
        // 暗场：顶上一排射灯，台下一片人头剪影
        c.fillStyle = '#07070A'
        c.fillRect(0, 0, W, H)
        for (let i = 0; i < 9; i++) {
            const lx = W * (0.08 + i * 0.105)
            const g = c.createLinearGradient(lx, 0, lx, H * 0.45)
            g.addColorStop(0, 'rgba(255,255,255,0.22)')
            g.addColorStop(1, 'rgba(255,255,255,0)')
            c.fillStyle = g
            c.beginPath()
            c.moveTo(lx - 4 * U, 0)
            c.lineTo(lx + 4 * U, 0)
            c.lineTo(lx + 60 * U, H * 0.45)
            c.lineTo(lx - 60 * U, H * 0.45)
            c.closePath()
            c.fill()
            circ(c, lx, H * 0.06, 5 * U, '#FFFFFF')
        }
        // 大屏下沿压在 0.72H（观众头顶之上），露出台面和反光
        const sw = Math.min(W * 0.9, H * 0.6 * 1.6)
        const sh = sw / 1.6
        const sx = (W - sw) / 2
        const sy = H * 0.12
        const on = x.k(0.1, 0.5, E.p2)
        const cut = Math.max(0.5, x.n('cutAt', 2.6))
        // screen / screen2 是路径参数（留空用品牌截图 1 / 2；screen2 = none 不切换）
        const noCut = x.s('screen2').trim() === 'none'
        const sec = !noCut && x.T >= cut ? 2 : 1
        const pic = sec === 2 ? screenPic(x, 2) : x.pic('screen') ?? screenPic(x, 1)
        glowAt(c, W / 2, sy + sh / 2, sw * 0.7, pal.accent2, 0.3 * on)
        c.save()
        c.globalAlpha *= 0.3 + 0.7 * on
        screen(x, sx, sy, sw, sh, sec, { pic })
        // 切换那一下白闪
        const fl = 1 - c01((x.T - cut) / 0.25)
        if (sec === 2 && fl > 0) {
            c.fillStyle = `rgba(255,255,255,${(0.6 * fl).toFixed(3)})`
            c.fillRect(sx, sy, sw, sh)
        }
        c.restore()
        // 舞台地面反光
        const rg = c.createLinearGradient(0, sy + sh, 0, sy + sh + H * 0.12)
        rg.addColorStop(0, al(pal.accent2, 0.2 * on))
        rg.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = rg
        c.fillRect(sx, sy + sh, sw, H * 0.12)
        const rnd = x.rand(3)
        for (let i = 0; i < 70; i++) {
            const hx = rnd() * W
            const hy = H * (0.82 + rnd() * 0.18)
            const r = (26 + rnd() * 16) * U
            c.fillStyle = '#0F0F14'
            c.beginPath()
            c.arc(hx, hy, r, 0, Math.PI * 2)
            c.fill()
            c.beginPath()
            c.ellipse(hx, hy + r * 2.2, r * 1.6, r * 1.4, 0, 0, Math.PI * 2)
            c.fill()
        }
        sc.done()
    }
}

// ── 免费资料封面 ─────────────────────────────────────────────────────

const leadMagnet: MvArt = {
    id: 'lead-magnet-cover',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-up', gain: -14 },
        { at: 1.0, sfx: 'stamp', gain: -12 },
        { at: 1.4, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        // side：16:9 和 1:1 画面里靠左还是靠右（竖屏居中）
        const ax = x.FP ? undefined : x.s('side', 'left') === 'right' ? 1 : 0
        c.save()
        if (stage(x, 520, 820, 0.02, { dy: 60, rot: -0.1, ax }) > 0) {
            const bw = 400 * U
            const bh = 540 * U
            const bx = 60 * U
            const by = 40 * U
            const sway = Math.sin(x.t * 1.2) * 0.04
            c.save()
            c.translate(bx + bw / 2, by + bh / 2)
            c.rotate(-0.06 + sway * 0.3)
            c.translate(-(bx + bw / 2), -(by + bh / 2))
            // 书脊厚度 + 封面
            c.fillStyle = mix(pal.accent, '#000000', 0.45)
            c.fillRect(bx + 14 * U, by + 10 * U, bw, bh)
            c.save()
            c.shadowColor = 'rgba(0,0,0,0.55)'
            c.shadowBlur = 50 * U
            c.shadowOffsetY = 26 * U
            const pic = x.pic('cover')
            if (pic) {
                c.fillStyle = '#000'
                c.fillRect(bx, by, bw, bh)
                c.shadowColor = 'rgba(0,0,0,0)'
                const s = Math.max(bw / pic.width, bh / pic.height)
                c.save()
                c.beginPath()
                c.rect(bx, by, bw, bh)
                c.clip()
                c.drawImage(pic.image, bx + (bw - pic.width * s) / 2, by + (bh - pic.height * s) / 2, pic.width * s, pic.height * s)
                c.restore()
            } else {
                const g = c.createLinearGradient(bx, by, bx + bw, by + bh)
                g.addColorStop(0, mix(pal.accent, '#ffffff', 0.1))
                g.addColorStop(1, mix(pal.accent, '#000000', 0.15))
                c.fillStyle = g
                c.fillRect(bx, by, bw, bh)
                c.shadowColor = 'rgba(0,0,0,0)'
                c.save()
                c.beginPath()
                c.rect(bx, by, bw, bh)
                c.clip()
                c.fillStyle = pal.accent2
                c.beginPath()
                c.arc(bx + bw * 0.85, by + bh * 0.92, bw * 0.55, 0, Math.PI * 2)
                c.fill()
                c.restore()
                markTile(x, bx + bw - 90 * U, by + 26 * U, 60 * U, { r: 14 * U })
                para(c, x.s('title').replace(/\s+/g, '\n'), bx + 34 * U, by + 120 * U, bw - 68 * U, { size: 64 * U, weight: 900, color: '#FFFFFF', lh: 1.1, lines: 3 })
            }
            c.restore()
            // 书脊高光
            c.fillStyle = 'rgba(255,255,255,0.25)'
            c.fillRect(bx + 10 * U, by, 4 * U, bh)
            c.restore()
            const sk = c01((x.T - 1.0) / 0.3)
            const badge = x.s('badge')
            if (badge && sk > 0) {
                c.save()
                // 透明底卡：砸下来的起始倍数收到徽章不伸出卡的上沿 / 左沿（卡贴着区域边时原来的 2.2 倍会出区域）；停稳后是 1，画面不变
                const big = x.alpha ? Math.min(2.2, Math.max(1, Math.min(bx + 30 * U, by + 40 * U) / (62 * U))) : 2.2
                about(c, bx + 30 * U, by + 40 * U, sk < 1 ? lerp(big, 1, E.p4i(sk)) : 1, -0.2)
                c.globalAlpha *= c01(sk * 3)
                circ(c, bx + 30 * U, by + 40 * U, 62 * U, '#FFFFFF')
                circ(c, bx + 30 * U, by + 40 * U, 54 * U, pal.accent)
                text(c, badge, bx + 30 * U, by + 42 * U, { size: 38 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: 90 * U })
                c.restore()
            }
            const lk = x.k(1.3, 0.5)
            text(c, x.s('label'), 260 * U, 680 * U, { size: 48 * U, weight: 900, color: pal.ink, align: 'center', a: lk })
            if (x.s('cta')) chip(x, x.s('cta'), 260 * U, 750 * U, { size: 24 * U, align: 'center', icon: 'arrow-down', bg: pal.accent, fg: '#FFFFFF', a: x.k(1.6, 0.4) })
        }
        c.restore()
    }
}

// ── 清单序号大字 ─────────────────────────────────────────────────────

const listicleNumber: MvArt = {
    id: 'listicle-number',
    uses: ['accent', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 1.2,
    sounds: [
        { at: 0.02, sfx: 'title-hit', gain: -10 },
        { at: 0.4, sfx: 'swipe-text', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 760, 260, 0.0, { dur: 0.01, dy: 0, from: 1, blur: 0, ax: 0, max: 1.6 }) > 0) {
            const num = x.s('number', '03')
            const sk = c01(x.T / 0.28)
            const sc = sk < 1 ? lerp(1.9, 1, E.p4i(sk)) : 1 + 0.05 * (1 - backOut(3)(c01((x.T - 0.28) / 0.4)))
            c.save()
            // 以数字左缘为准砸下来（原来以 120U 为准，放大时左边伸出区域）；停稳后 sc = 1，画面不变
            about(c, (x.alpha ? 20 : 120) * U, 130 * U, sc)
            c.globalAlpha *= c01(sk * 3)
            if (sk < 1) c.filter = `blur(${(10 * U * (1 - sk)).toFixed(1)}px)`
            const g = c.createLinearGradient(0, 40 * U, 0, 220 * U)
            g.addColorStop(0, mix(pal.accent, '#ffffff', 0.35))
            g.addColorStop(1, pal.accent)
            c.shadowColor = 'rgba(0,0,0,0.4)'
            c.shadowBlur = 20 * U
            c.shadowOffsetY = 8 * U
            const nw = text(c, num, 20 * U, 130 * U, { size: 190 * U, weight: 900, kind: 'disp', color: g, italic: true, ls: -0.02 })
            c.restore()
            const nwM = measure(c, num, { size: 190 * U, weight: 900, kind: 'disp', italic: true })
            void nw
            const lk = x.k(0.4, 0.5, E.p3)
            const lx = 40 * U + nwM
            const lab = x.s('label')
            const lw = Math.min(760 * U - lx, measure(c, lab, { size: 40 * U, weight: 900 }) + 40 * U)
            c.save()
            c.beginPath()
            c.rect(lx, 70 * U, lw * lk, 120 * U)
            c.clip()
            rr(c, lx, 100 * U, lw, 64 * U, 10 * U)
            c.fillStyle = 'rgba(15,14,20,0.85)'
            c.fill()
            text(c, lab, lx + 20 * U, 132 * U, { size: 40 * U, weight: 900, color: '#FFFFFF', maxW: lw - 40 * U })
            c.restore()
            line(c, 24 * U, 214 * U, 24 * U + (lx + lw - 24 * U) * x.k(0.5, 0.6, E.p3io), 214 * U, pal.accent, 4 * U)
        }
        c.restore()
    }
}

// ── 素材箱拖入时间线 ─────────────────────────────────────────────────

const mediaBin: MvArt = {
    id: 'media-bin',
    uses: ['accent', 'accent2', 'look'],
    still: 3.2,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.0, sfx: 'click', gain: -14 },
        { at: 2.0, sfx: 'snap', gain: -10 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const clips = x.list('clips').slice(0, 6)
        const pick = Math.max(0, Math.min(clips.length - 1, Math.round(x.n('pick', 3)) - 1))
        c.save()
        if (stage(x, 760, 640, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 640 * U, 28 * U)
            titleBar(x, x.s('title'), 24 * U, 40 * U, 'folder')
            const tw = (W0 - 48 * U - 2 * 16 * U) / 3
            const th = tw * 0.56
            const slot = (i: number): [number, number] => [24 * U + (i % 3) * (tw + 16 * U), 80 * U + Math.floor(i / 3) * (th + 50 * U)]
            // 时间线
            const ty = 470 * U
            rr(c, 24 * U, ty - 20 * U, W0 - 48 * U, 160 * U, 14 * U)
            c.fillStyle = pal.dark ? 'rgba(0,0,0,0.3)' : 'rgba(20,18,28,0.06)'
            c.fill()
            const ph = 24 * U + (W0 - 48 * U) * lerp(0.05, 0.6, x.k(0.4, 2.6, E.lin))
            rr(c, 60 * U, ty, 150 * U, 54 * U, 8 * U)
            c.fillStyle = al(pal.accent2, 0.5)
            c.fill()
            text(c, clips[0] ?? '', 72 * U, ty + 27 * U, { size: 18 * U, weight: 800, color: '#FFFFFF' })
            wave(x, 60 * U, ty + 98 * U, W0 - 120 * U, 40 * U, 4, 1, al(pal.accent2, 0.8), al(pal.accent2, 0.8), 3)
            const drag = x.k(1.0, 1.0, E.p3io)
            const drop = x.T > 2.0
            clips.forEach((cl, i) => {
                const [sx, sy] = slot(i)
                const k = x.k(0.2 + i * 0.06, 0.4, backOut(1.6))
                if (k <= 0) return
                const isP = i === pick
                if (isP && x.T > 1.0) {
                    rr(c, sx, sy, tw, th, 10 * U)
                    c.strokeStyle = al(pal.ink, 0.25)
                    c.setLineDash([6 * U, 6 * U])
                    c.lineWidth = 2 * U
                    c.stroke()
                    c.setLineDash([])
                    return
                }
                c.save()
                about(c, sx + tw / 2, sy + th / 2, lerp(0.6, 1, k))
                presenter(x, sx, sy, tw, th, { screen: (i % 2) + 1, person: i % 2, r: 10 * U })
                chip(x, `0:${String(9 + i * 7).padStart(2, '0')}`, sx + tw - 8 * U, sy + th - 18 * U, { size: 14 * U, align: 'right', bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF' })
                text(c, cl, sx + 4 * U, sy + th + 20 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.8) })
                c.restore()
            })
            // 被拖着的那个片段：先缩成片段块飞到时间线上，再吸附
            if (x.T > 1.0) {
                const [sx, sy] = slot(pick)
                const tx = 220 * U
                const tyy = ty
                const px = lerp(sx, tx, drag)
                const py = lerp(sy, tyy, drag)
                const w = lerp(tw, 180 * U, drag)
                const h = lerp(th, 54 * U, drag)
                c.save()
                if (!drop) {
                    c.shadowColor = 'rgba(0,0,0,0.5)'
                    c.shadowBlur = 30 * U
                }
                rr(c, px, py, w, h, 8 * U)
                c.fillStyle = pal.accent
                c.fill()
                c.restore()
                c.save()
                rr(c, px, py, w, h, 8 * U)
                c.clip()
                presenter(x, px, py, w * 0.4, h, { screen: 2, person: 1 })
                c.restore()
                text(c, clips[pick] ?? '', px + w * 0.45, py + h / 2, { size: 18 * U, weight: 800, color: '#FFFFFF', maxW: w * 0.5 })
                if (!drop) cursor(x, px + w * 0.6, py + h * 0.6, { press: 1 })
            }
            line(c, ph, ty - 26 * U, ph, ty + 140 * U, pal.accent, 3 * U)
        }
        c.restore()
    }
}

// ── 视差照片人名出场（整屏） ─────────────────────────────────────────

const parallaxPhoto: MvArt = {
    id: 'parallax-photo',
    uses: ['brand', 'handle', 'accent', 'accent2'],
    still: 1.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -14 },
        { at: 0.5, sfx: 'title-hit', gain: -10 },
        { at: 1.0, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, pal } = x
        // 整屏插入铺满画面；透明叠加时整张照片缩成区域里的一张圆角卡
        const sc = sceneBox(x, '#18121C')
        if (!sc) return
        const W = sc.B.w
        const H = sc.B.h
        const U = sc.u
        const push = x.k(0, 4.4, E.lin)
        // 背景：虚化光斑（或给的背景照片），慢慢放大
        const bg = x.pic('backdrop')
        c.save()
        about(c, W / 2, H / 2, 1.05 + 0.06 * push)
        if (bg) {
            const s = Math.max(W / bg.width, H / bg.height)
            c.filter = `blur(${(10 * U).toFixed(1)}px)`
            c.drawImage(bg.image, (W - bg.width * s) / 2, (H - bg.height * s) / 2, bg.width * s, bg.height * s)
            c.filter = 'none'
        } else {
            c.fillStyle = '#18121C'
            c.fillRect(0, 0, W, H)
            const rnd = x.rand(21)
            const cols = ['#FF6A3D', '#FFB020', '#7C5CFF', '#2BB5FF', '#FFFFFF', '#FF3B5C']
            for (let i = 0; i < 60; i++) {
                const r = (30 + rnd() * 90) * U
                glowAt(c, rnd() * W, rnd() * H, r, cols[i % cols.length], 0.5 + rnd() * 0.5)
            }
        }
        c.restore()
        // 大字：在人后面（剪影时压在头顶上一点，被头挡住下沿）
        const pic = x.pic('photo') ?? x.pic('person1')
        const word = x.s('word') || x.brand
        const ws = Math.min(W * 0.17, 240 * U)
        const hr = Math.min(W, H) * 0.22
        const headY = H * 0.59
        const shoulder = headY + hr * 0.85
        // 横屏头顶离画面上沿近：大字再往上提，只让头盖住字的下沿
        const wy = pic ? H * 0.36 : Math.max(ws * 0.6, Math.min(H * 0.36, headY - hr - ws * 0.45))
        const wk = x.k(0.4, 0.7, E.expo)
        c.save()
        about(c, W / 2, wy, lerp(1.25, 1, wk) * (1 + 0.03 * push))
        c.globalAlpha *= wk
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = 30 * U
        text(c, word, W / 2, wy, { size: ws, weight: 900, kind: 'disp', color: '#FFFFFF', align: 'center', maxW: W * 0.94 })
        c.restore()
        // 人：前景，推得比背景快
        c.save()
        about(c, W / 2, H, 1 + 0.1 * push)
        if (pic) {
            const s = (H * 0.72) / pic.height
            c.drawImage(pic.image, W / 2 - (pic.width * s) / 2, H - pic.height * s, pic.width * s, pic.height * s)
        } else {
            const g = c.createLinearGradient(0, H * 0.4, 0, H)
            g.addColorStop(0, pal.accent2)
            g.addColorStop(1, pal.accent)
            c.fillStyle = g
            // 头压在肩上（不悬空）
            c.beginPath()
            c.arc(W / 2, headY, hr, 0, Math.PI * 2)
            c.fill()
            c.beginPath()
            c.ellipse(W / 2, shoulder + H * 0.3, Math.min(W, H) * 0.42, H * 0.3, 0, 0, Math.PI * 2)
            c.fill()
        }
        c.restore()
        const tag = x.s('tag')
        if (tag !== 'none') {
            const tk = x.k(1.0, 0.5, backOut(1.8))
            if (tk > 0) {
                const sub = x.s('sub')
                const tagS = tag || x.handle
                // 名牌放左上；场景太矮（透明叠加的扁卡）名牌会压到大字，改放左下角
                const tagW = Math.max(measure(c, tagS, { size: 30 * U, weight: 800 }) + 42 * U, sub ? measure(c, sub, { size: 24 * U, weight: 700 }) + 10 * U : 0)
                const wordW = Math.min(W * 0.94, measure(c, word, { size: ws, weight: 900, kind: 'disp' }))
                const hitX = W * 0.08 + tagW > W / 2 - wordW / 2 - 10 * U
                const hitY = H * 0.16 + (sub ? 62 : 29) * U > wy - ws * 0.48 - 6 * U
                const ty = hitX && hitY ? H - (sub ? 96 : 46) * U : H * 0.16
                c.save()
                about(c, W * 0.08, ty, lerp(0.5, 1, tk))
                chip(x, tagS, W * 0.08, ty, { size: 30 * U, bg: 'rgba(0,0,0,0.55)', fg: '#FFFFFF', a: c01(tk * 2) })
                if (sub) text(c, sub, W * 0.08 + 10 * U, ty + 50 * U, { size: 24 * U, weight: 700, color: 'rgba(255,255,255,0.85)', a: tk })
                c.restore()
            }
        }
        sc.done()
    }
}

// ── 播放列表下一条 ───────────────────────────────────────────────────

const playlistQueue: MvArt = {
    id: 'playlist-queue',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.6, sfx: 'swipe', gain: -14 },
        { at: 1.9, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const ts = x.s('titles').split(/\s*\|\s*/).filter(Boolean)
        const rs = x.s('runtimes').split(/\s*\|\s*/)
        c.save()
        if (stage(x, 780, 520, 0.02) > 0) {
            const W0 = 780 * U
            pane(x, 0, 0, W0, 520 * U, 28 * U)
            const adv = x.k(1.6, 0.6, E.p3io)
            const cur = adv > 0.5 ? 1 : 0
            // 正在播放
            const prog = adv > 0 ? 0.05 : x.k(0.2, 1.4, E.lin) * 0.98
            presenter(x, 24 * U, 24 * U, 300 * U, 170 * U, { screen: cur + 1, person: 0, r: 14 * U })
            rr(c, 24 * U, 186 * U, 300 * U * prog, 6 * U, 3 * U)
            c.fillStyle = pal.bad
            c.fill()
            chip(x, x.s('nowLabel'), 36 * U, 46 * U, { size: 15 * U, dot: pal.bad, bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF' })
            if (adv > 0 && adv < 1) {
                c.save()
                c.globalAlpha *= Math.sin(adv * Math.PI)
                circ(c, 174 * U, 110 * U, 34 * U, 'rgba(0,0,0,0.6)')
                glyph(c, 'player-play', 176 * U, 110 * U, 30 * U, '#FFFFFF', { fill: true })
                c.restore()
            }
            para(c, ts[cur] ?? '', 344 * U, 36 * U, W0 - 370 * U, { size: 30 * U, weight: 900, color: pal.ink, lines: 2 })
            text(c, x.s('channel') || x.brand, 344 * U, 140 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.55) })
            text(c, x.s('upNext'), 24 * U, 236 * U, { size: 20 * U, weight: 800, color: al(pal.ink, 0.55) })
            // 队列：往上挪一格
            for (let j = 0; j < 4; j++) {
                const i = j + 1
                const y = 264 * U + (j - adv) * 84 * U
                if (y < 220 * U || y > 520 * U - 70 * U) continue
                c.save()
                c.globalAlpha *= j === 0 ? 1 - adv : c01((520 * U - 80 * U - y) / (60 * U))
                text(c, String(Math.round(j + 1 - adv)), 36 * U, y + 34 * U, { size: 20 * U, weight: 800, color: al(pal.ink, 0.5), align: 'center' })
                presenter(x, 60 * U, y, 120 * U, 68 * U, { screen: (i % 2) + 1, person: i % 2, r: 8 * U })
                chip(x, rs[i] ?? '', 174 * U, y + 56 * U, { size: 12 * U, align: 'right', bg: 'rgba(0,0,0,0.7)', fg: '#FFFFFF' })
                text(c, ts[i] ?? '', 200 * U, y + 22 * U, { size: 24 * U, weight: 800, color: pal.ink, maxW: W0 - 230 * U })
                text(c, x.s('channel') || x.brand, 200 * U, y + 52 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.5) })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃播客播放器 ───────────────────────────────────────────────────

const podcastPlayer: MvArt = {
    id: 'podcast-player',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.2, sfx: 'swipe', gain: -14 },
        { at: 1.45, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const chs = x.list('chapters').slice(0, 4)
        const pick = Math.max(0, Math.min(chs.length - 1, Math.round(x.n('pick', 3)) - 1))
        const len = toSec(x.s('length', '48:12')) || 2892
        c.save()
        if (stage(x, 720, 560, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 560 * U, 30 * U)
            c.save()
            rr(c, 28 * U, 28 * U, 190 * U, 190 * U, 22 * U)
            c.clip()
            const g = c.createLinearGradient(28 * U, 28 * U, 218 * U, 218 * U)
            g.addColorStop(0, pal.accent)
            g.addColorStop(1, mix(pal.accent, '#000000', 0.3))
            c.fillStyle = g
            c.fillRect(28 * U, 28 * U, 190 * U, 190 * U)
            presenter(x, 28 * U, 28 * U, 190 * U, 190 * U, { screen: 0, person: 1 })
            c.restore()
            text(c, x.s('show') || x.brand, 40 * U, 196 * U, { size: 22 * U, weight: 900, color: '#FFFFFF', maxW: 170 * U })
            text(c, x.s('show') || x.brand, 244 * U, 60 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.55) })
            para(c, x.s('episode'), 244 * U, 80 * U, W0 - 270 * U, { size: 36 * U, weight: 900, color: pal.ink, lines: 2 })
            // 声波 + 播放头：先慢慢走，再一下跳到选中的章节
            const jump = x.k(1.2, 0.4, E.p3io)
            const p0 = x.k(0.2, 1.0, E.lin) * 0.12
            const p1 = (pick + 0.08) / chs.length
            const p = lerp(p0, p1, jump) + x.k(1.6, 3, E.lin) * 0.03
            const wx = 28 * U
            const ww = W0 - 56 * U
            wave(x, wx, 330 * U, ww, 80 * U, 7, p, pal.ink, al(pal.ink, 0.22), 5)
            line(c, wx + ww * p, 280 * U, wx + ww * p, 380 * U, pal.ink, 3 * U)
            circ(c, wx + ww * p, 280 * U, 7 * U, pal.ink)
            if (jump > 0.5) {
                const ck = x.k(1.45, 0.4, backOut(2))
                chip(x, `第${pick + 1}章 · ${chs[pick] ?? ''}`, wx + ww * p, 250 * U, { size: 18 * U, align: 'center', bg: pal.accent, fg: '#FFFFFF', a: ck })
            }
            text(c, mmss(len * p), wx, 410 * U, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.5) })
            text(c, `-${mmss(len * (1 - p))}`, wx + ww, 410 * U, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.5), align: 'right' })
            glyph(c, 'rewind-backward-15', W0 / 2 - 110 * U, 490 * U, 34 * U, al(pal.ink, 0.7))
            glyph(c, 'rewind-forward-30', W0 / 2 + 110 * U, 490 * U, 34 * U, al(pal.ink, 0.7))
            circ(c, W0 / 2, 490 * U, 40 * U, pal.ink)
            glyph(c, x.T > 0.2 ? 'player-pause' : 'player-play', W0 / 2, 490 * U, 32 * U, pal.dark ? '#17161C' : '#FFFFFF', { fill: true })
        }
        c.restore()
    }
}

// ── 导出渲染队列 ─────────────────────────────────────────────────────

const renderQueue: MvArt = {
    id: 'render-queue',
    uses: ['accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'tick', gain: -18 },
        { at: 1.8, sfx: 'tick', gain: -18 },
        { at: 2.6, sfx: 'tick', gain: -18 },
        { at: 3.1, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const items = x.list('items').slice(0, 4)
        const specs = x.list('specs')
        c.save()
        if (stage(x, 740, 130 + items.length * 120, 0.02) > 0) {
            const W0 = 740 * U
            const H0 = (130 + items.length * 120) * U
            pane(x, 0, 0, W0, H0, 28 * U)
            titleBar(x, x.s('title'), 24 * U, 42 * U, 'download')
            const progs = items.map((_, i) => x.k(0.3 + i * 0.55, 1.1 + i * 0.1, E.p1io))
            const done = progs.filter((p) => p >= 1).length
            const all = done === items.length && x.T > 3.1
            if (all) chip(x, x.s('done'), W0 - 24 * U, 42 * U, { size: 18 * U, align: 'right', icon: 'check', bg: pal.ok, fg: '#FFFFFF', a: x.k(3.1, 0.3) })
            else text(c, `${done}/${items.length}`, W0 - 24 * U, 42 * U, { size: 20 * U, weight: 800, kind: 'mono', color: al(pal.ink, 0.6), align: 'right' })
            rr(c, 24 * U, 76 * U, (W0 - 48 * U) * (progs.reduce((a, b) => a + b, 0) / items.length), 5 * U, 3 * U)
            c.fillStyle = all ? pal.ok : pal.accent
            c.fill()
            items.forEach((it, i) => {
                const y = 104 * U + i * 120 * U
                const p = progs[i]
                presenter(x, 24 * U, y, 150 * U, 90 * U, { screen: (i % 2) + 1, person: i === 1 ? 1 : 0, r: 10 * U })
                text(c, it, 196 * U, y + 26 * U, { size: 26 * U, weight: 900, color: pal.ink })
                text(c, specs[i] ?? '', 196 * U, y + 58 * U, { size: 18 * U, weight: 600, kind: 'mono', color: al(pal.ink, 0.5) })
                rr(c, 196 * U, y + 78 * U, W0 - 320 * U, 6 * U, 3 * U)
                c.fillStyle = 'rgba(255,255,255,0.08)'
                c.fill()
                rr(c, 196 * U, y + 78 * U, (W0 - 320 * U) * p, 6 * U, 3 * U)
                c.fillStyle = p >= 1 ? pal.ok : pal.accent
                c.fill()
                text(c, `${Math.round(p * 100)}%`, W0 - 74 * U, y + 26 * U, { size: 22 * U, weight: 900, kind: 'disp', color: p >= 1 ? pal.ok : pal.ink, align: 'right' })
                if (p >= 1) {
                    const k = c01((x.T - (0.3 + i * 0.55 + 1.1 + i * 0.1)) / 0.4)
                    c.save()
                    about(c, W0 - 44 * U, y + 45 * U, backOut(2.4)(k))
                    circ(c, W0 - 44 * U, y + 45 * U, 16 * U, pal.ok)
                    check(c, W0 - 44 * U, y + 46 * U, 16 * U, k, '#FFFFFF', 3.5 * U)
                    c.restore()
                } else {
                    c.beginPath()
                    c.arc(W0 - 44 * U, y + 45 * U, 14 * U, x.t * 6, x.t * 6 + 4.5)
                    c.strokeStyle = al(pal.ink, 0.5)
                    c.lineWidth = 3 * U
                    c.stroke()
                }
            })
        }
        c.restore()
    }
}

// ── 玻璃观众留存曲线 ─────────────────────────────────────────────────

const retentionGraph: MvArt = {
    id: 'retention-graph',
    uses: ['accent', 'look'],
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'data', gain: -18 },
        { at: 1.6, sfx: 'pop', gain: -14 },
        { at: 2.4, sfx: 'swipe', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const len = toSec(x.s('length', '12:48')) || 768
        // 位置超过视频时长的夹到片尾（标签不出卡）
        const dip = c01(toSec(x.s('dip', '3:10')) / len)
        const spike = c01(toSec(x.s('spike', '7:24')) / len)
        const from = c01(toSec(x.s('from', '4:30')) / len)
        c.save()
        if (stage(x, 760, 520, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 520 * U, 28 * U)
            titleBar(x, x.s('title'), 24 * U, 42 * U, 'chart-line')
            if (x.s('avg')) text(c, x.s('avg'), W0 - 24 * U, 42 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.55), align: 'right' })
            const gx = 60 * U
            const gy = 90 * U
            const gw = W0 - 90 * U
            const gh = 340 * U
                ;['100%', '50%'].forEach((l, i) => {
                    text(c, l, 24 * U, gy + i * gh * 0.5, { size: 14 * U, weight: 700, color: al(pal.ink, 0.4) })
                    line(c, gx, gy + i * gh * 0.5, gx + gw, gy + i * gh * 0.5, al(pal.ink, 0.08), 1.5 * U)
                })
            // 留存曲线：开头掉得快，低谷，峰值，慢慢往下
            const f = (t: number): number => {
                let v = 0.42 + 0.58 * Math.exp(-t * 18) - 0.12 * t
                v -= 0.1 * Math.exp(-Math.pow((t - dip) / 0.03, 2))
                v += 0.22 * Math.exp(-Math.pow((t - spike) / 0.018, 2))
                v += 0.015 * Math.sin(t * 80)
                return Math.max(0.05, Math.min(1, v))
            }
            const pts: Array<[number, number]> = []
            for (let i = 0; i <= 160; i++) pts.push([gx + (gw * i) / 160, gy + gh - f(i / 160) * gh])
            const dk = x.k(0.3, 1.2, E.p2io)
            const cut = pts.slice(0, Math.max(2, Math.round(dk * pts.length)))
            const g = c.createLinearGradient(0, gy, 0, gy + gh)
            g.addColorStop(0, al(pal.accent, 0.5))
            g.addColorStop(1, al(pal.accent, 0))
            c.beginPath()
            c.moveTo(cut[0][0], gy + gh)
            cut.forEach((p) => c.lineTo(p[0], p[1]))
            c.lineTo(cut[cut.length - 1][0], gy + gh)
            c.fillStyle = g
            c.fill()
            c.beginPath()
            cut.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
            c.strokeStyle = mix(pal.accent, '#ffffff', 0.2)
            c.lineWidth = 4 * U
            c.stroke()
            const tag = (t: number, s: string, up: boolean, at: number): void => {
                const k = x.k(at, 0.4, backOut(2))
                if (k <= 0) return
                const px = gx + gw * t
                const py = gy + gh - f(t) * gh
                // 圆点用字色（深色卡面白、浅色卡面黑），中间一点主色
                circ(c, px, py, 8 * U, pal.ink)
                circ(c, px, py, 4 * U, pal.accent)
                chip(x, `${up ? '↑' : '↓'} ${mmss(t * len)} ${s}`, px, py + (up ? -30 : 34) * U, { size: 16 * U, align: 'center', bg: up ? pal.accent : 'rgba(0,0,0,0.55)', fg: '#FFFFFF', a: k })
            }
            tag(dip, x.s('dipLabel'), false, 1.4)
            tag(spike, x.s('spikeLabel'), true, 1.6)
            // 播放头滑到峰值
            const pk = x.k(2.2, 0.8, E.p3io)
            if (x.T > 2.0) {
                const px = gx + gw * lerp(from, spike, pk)
                line(c, px, gy, px, gy + gh, al(pal.ink, 0.85), 2.5 * U)
                chip(x, mmss(lerp(from, spike, pk) * len), px, gy + gh + 26 * U, { size: 16 * U, align: 'center', bg: pal.ink, fg: pal.dark ? '#17161C' : '#FFFFFF' })
            }
            text(c, '0:00', gx, gy + gh + 26 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.4) })
            text(c, mmss(len), gx + gw, gy + gh + 26 * U, { size: 14 * U, weight: 700, color: al(pal.ink, 0.4), align: 'right' })
        }
        c.restore()
    }
}

// ── 屏幕展示聚焦框（整屏） ───────────────────────────────────────────

const pctBox = (raw: string): number[] => String(raw ?? '').split(/\s*,\s*/).map(Number)
const screenShowcase: MvArt = {
    id: 'screen-showcase',
    uses: ['accent', 'accent2', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.8, sfx: 'snap', gain: -14 },
        { at: 1.4, sfx: 'pop', gain: -18 },
        { at: 1.7, sfx: 'pop', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const rect = pctBox(x.s('rect'))
        const hasRect = rect.length >= 4 && rect.every((v) => Number.isFinite(v))
        const pm = Math.max(0, Math.min(10, x.n('push', 8))) / 100
        const push = pm * x.k(0.6, 2.6, E.p2io)
        const rx = hasRect ? c01((rect[0] + rect[2] / 2) / 100) : 0.5
        const ry = hasRect ? c01((rect[1] + rect[3] / 2) / 100) : 0.5
        const faceOn = x.s('face') !== 'none'
        // 排版把推近时窗口往四周胀出去的部分、人脸小窗往下伸出的 0.7 个边长都算进区域
        let h = Math.min(R.w / (1.45 * (1 + pm)), R.h / (1 + pm))
        const fs = (hh: number): number => (faceOn ? Math.min(220 * U, hh * 1.45 * 0.24) : 0)
        const below = (hh: number): number => Math.max(hh * (1 - ry) * pm, 0.7 * fs(hh))
        for (let i = 0; i < 4; i++) {
            const tot = h * (1 + ry * pm) + below(h)
            if (tot > R.h) h *= R.h / tot
        }
        const w = h * 1.45
        const above = h * ry * pm
        const bx = R.x + (R.w - w * (1 + pm)) / 2 + w * rx * pm
        const by = R.y + (R.h - (above + h + below(h))) / 2 + above
        c.save()
        const fx = bx + w * rx
        const fy = by + h * ry
        about(c, fx, fy, 1 + push)
        const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.7, dy: 40 })
        if (ek > 0) {
            const win = windowBoxLite(x, bx, by, w, h, x.s('title') || 'example.com')
            screen(x, win.x, win.y, win.w, win.h, 1, { pic: x.pic('screen') ?? undefined })
            // 聚焦框和标注点跟着画面一起推近（不和截图错位）
            if (hasRect) {
                const k = x.k(0.8, 0.45, backOut(1.6))
                if (k > 0) {
                    const qx = win.x + win.w * (rect[0] / 100)
                    const qy = win.y + win.h * (rect[1] / 100)
                    const rw = win.w * (rect[2] / 100)
                    const rh = win.h * (rect[3] / 100)
                    c.save()
                    about(c, qx + rw / 2, qy + rh / 2, lerp(1.25, 1, k))
                    c.globalAlpha *= c01(k * 2)
                    rr(c, qx - 6 * U, qy - 6 * U, rw + 12 * U, rh + 12 * U, 12 * U)
                    c.strokeStyle = pal.accent
                    c.lineWidth = 4 * U
                    c.shadowColor = al(pal.accent, 0.8)
                    c.shadowBlur = 20 * U
                    c.stroke()
                    c.restore()
                }
            }
            x.s('pins')
                .split(/\s*;\s*/)
                .slice(0, 3)
                .forEach((p, i) => {
                    const [px, py, lab] = p.split(/\s*,\s*/)
                    if (!lab) return
                    const k = x.k(1.4 + i * 0.3, 0.4, backOut(2))
                    if (k <= 0) return
                    const cx = win.x + win.w * (Number(px) / 100)
                    const cy = win.y + win.h * (Number(py) / 100)
                    circ(c, cx, cy, 9 * U * k, pal.accent)
                    circ(c, cx, cy, 4 * U * k, '#FFFFFF')
                    chip(x, lab, cx + 18 * U, cy, { size: 18 * U, bg: 'rgba(0,0,0,0.7)', fg: '#FFFFFF', a: k })
                })
        }
        c.restore()
        // 人脸小窗（face 是路径参数；留空用品牌人物 1）
        if (faceOn) {
            const k = x.k(0.3, 0.5, backOut(1.6))
            if (k > 0) {
                const s = fs(h)
                c.save()
                about(c, bx + s * 0.6, by + h + s * 0.2, lerp(0.5, 1, k))
                c.globalAlpha *= c01(k * 2)
                rr(c, bx, by + h - s * 0.3, s, s, 24 * U)
                c.fillStyle = '#FFFFFF'
                c.fill()
                c.save()
                rr(c, bx + 6 * U, by + h - s * 0.3 + 6 * U, s - 12 * U, s - 12 * U, 20 * U)
                c.clip()
                presenter(x, bx + 6 * U - s * 0.2, by + h - s * 0.3 + 6 * U, s * 1.4, s - 12 * U, { screen: 0, person: 1, pic: x.s('face').trim() ? x.pic('face') : null })
                c.restore()
                c.restore()
            }
        }
    }
}
/** 简单的窗口外框（不 clip），返回内容区 */
function windowBoxLite(x: Mx, bx: number, by: number, w: number, h: number, title: string): { x: number; y: number; w: number; h: number } {
    const { c, U, pal } = x
    pane(x, bx, by, w, h, 18 * U, { tone: 'ink' })
        ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => circ(c, bx + 24 * U + i * 20 * U, by + 20 * U, 6 * U, col))
    text(c, title, bx + w / 2, by + 20 * U, { size: 16 * U, weight: 600, color: al(pal.ink, 0.5), align: 'center' })
    return { x: bx + 4 * U, y: by + 40 * U, w: w - 8 * U, h: h - 44 * U }
}

// ── 玻璃关注按钮 ─────────────────────────────────────────────────────

const subscribeButton: MvArt = {
    id: 'subscribe-button',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'mouse-click', gain: -12 },
        { at: 1.4, sfx: 'level-up-magic', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 760, 600, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 600 * U, 28 * U)
            presenter(x, 16 * U, 16 * U, W0 - 32 * U, 380 * U, { screen: Math.round(x.n('screen', 2)), person: Math.round(x.n('person', 1)), r: 18 * U })
            const pr = x.k(0, 4.2, E.lin)
            rr(c, 16 * U, 392 * U, (W0 - 32 * U) * (0.3 + pr * 0.1), 5 * U, 2 * U)
            c.fillStyle = pal.bad
            c.fill()
            text(c, x.s('title').replace(/\s+/g, ''), 28 * U, 440 * U, { size: 30 * U, weight: 900, color: pal.ink, maxW: W0 - 56 * U })
            markTile(x, 28 * U, 490 * U, 70 * U, { r: 35 * U })
            const done = x.k(1.4, 0.3)
            const subs = Math.round(lerp(x.n('subsFrom', 12396), x.n('subs', 12400), x.k(1.4, 0.8)))
            text(c, x.s('channel') || x.brand, 114 * U, 512 * U, { size: 26 * U, weight: 900, color: pal.ink })
            text(c, `${wan(subs)} ${x.s('unit')}`, 114 * U, 546 * U, { size: 20 * U, weight: 700, color: done > 0 ? pal.ok : al(pal.ink, 0.55) })
            const press = Math.max(0, Math.sin(c01((x.T - 1.2) / 0.22) * Math.PI))
            button(x, x.s('button'), W0 - 230 * U, 494 * U, 200 * U, 70 * U, { size: 26 * U, press, fill: pal.dark ? '#FFFFFF' : '#17161C', fg: pal.dark ? '#17161C' : '#FFFFFF', done, doneText: x.s('done'), doneFill: pal.dark ? mix(pal.surface, '#ffffff', 0.2) : mix('#17161C', '#ffffff', 0.3) })
            // 光标从画面里移到按钮上，点完停在卡内（不画出区域）
            const cur = cursorPath([[0.4, W0 * 0.62, 300 * U], [1.2, W0 - 130 * U, 530 * U, true], [2.4, W0 - 80 * U, 470 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.4, 0.3) * (1 - x.k(2.0, 0.3)) })
        }
        c.restore()
    }
}

// ── 玻璃提词器 ───────────────────────────────────────────────────────

const teleprompter: MvArt = {
    id: 'teleprompter',
    uses: ['accent', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.0, sfx: 'tap', gain: -16 },
        { at: 1.2, sfx: 'tap', gain: -16 },
        { at: 1.4, sfx: 'tap', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const lines = x.s('lines').split(/\s*\|\s*/).filter(Boolean)
        c.save()
        if (stage(x, 760, 500, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 500 * U, 28 * U)
            chip(x, x.s('title'), 24 * U, 40 * U, { size: 20 * U, dot: pal.bad, bg: 'rgba(0,0,0,0)', fg: pal.ink, padX: 0 })
            text(c, mmss(x.t), W0 - 24 * U, 40 * U, { size: 20 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.6), align: 'right' })
            const s0 = Math.max(0.2, x.n('speedFrom', 1))
            const s1 = Math.max(s0, x.n('speedTo', 1.6))
            const sp = x.T < 1.0 ? s0 : x.T < 1.5 ? lerp(s0, s1, (x.T - 1.0) / 0.5) : s1
            // 滚动位置：积分速度
            const pos = x.T < 1.0 ? x.T * s0 : s0 + (x.T - 1.0) * (s0 + s1) / 2 * (x.T < 1.5 ? (x.T - 1.0) / 0.5 : 1) + (x.T > 1.5 ? (x.T - 1.5) * s1 : 0)
            const lh = 64 * U
            c.save()
            rr(c, 24 * U, 76 * U, W0 - 48 * U, 330 * U, 18 * U)
            c.clip()
            c.fillStyle = '#0B0B0E'
            c.fillRect(24 * U, 76 * U, W0 - 48 * U, 330 * U)
            const cy = 76 * U + 165 * U
            lines.forEach((l, i) => {
                const y = cy + (i - Math.min(lines.length - 1, pos * 0.55)) * lh
                const d = Math.abs(y - cy) / (lh * 2.5)
                if (d > 1.2) return
                text(c, l, W0 / 2, y, { size: 38 * U * (1 - 0.15 * Math.min(1, d)), weight: 900, color: `rgba(255,255,255,${(1 - 0.75 * Math.min(1, d)).toFixed(2)})`, align: 'center', maxW: W0 - 120 * U })
            })
            c.restore()
                // 中线两个小箭头
                ;[40 * U, W0 - 40 * U].forEach((ax, i) => {
                    c.beginPath()
                    c.moveTo(ax, cy - 10 * U)
                    c.lineTo(ax + (i ? -12 : 12) * U, cy)
                    c.lineTo(ax, cy + 10 * U)
                    c.closePath()
                    c.fillStyle = pal.accent
                    c.fill()
                })
            text(c, '速度', 28 * U, 450 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.6) })
                ;['−', '+'].forEach((b, i) => {
                    const bx = 90 * U + i * 160 * U
                    const tap = i === 1 && [1.0, 1.2, 1.4].some((t) => x.T > t && x.T < t + 0.12)
                    circ(c, bx, 450 * U, 18 * U, i === 1 ? (tap ? mix(pal.accent, '#ffffff', 0.3) : pal.accent) : al(pal.ink, 0.1))
                    text(c, b, bx, 450 * U, { size: 22 * U, weight: 900, color: i === 1 ? '#FFFFFF' : pal.ink, align: 'center' })
                })
            text(c, `${sp.toFixed(1)}x`, 170 * U, 450 * U, { size: 24 * U, weight: 900, kind: 'mono', color: pal.ink, align: 'center' })
            rr(c, 290 * U, 446 * U, W0 - 330 * U, 8 * U, 4 * U)
            c.fillStyle = al(pal.ink, 0.1)
            c.fill()
            rr(c, 290 * U, 446 * U, (W0 - 330 * U) * (sp / 3), 8 * U, 4 * U)
            c.fillStyle = pal.accent
            c.fill()
            // 落点：光标点三下「+」把速度提上去
            const cur = cursorPath([[0.4, W0 * 0.6, 430 * U], [1.0, 254 * U, 442 * U, true], [1.2, 254 * U, 442 * U, true], [1.4, 254 * U, 442 * U, true], [2.2, W0 * 0.5, 430 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.4, 0.3) * (1 - x.k(1.9, 0.3)) })
        }
        c.restore()
    }
}

// ── 封面点击率对比 ───────────────────────────────────────────────────

const thumbCtrRow: MvArt = {
    id: 'thumb-ctr-row',
    uses: ['accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -18 },
        { at: 0.6, sfx: 'data', gain: -20 },
        { at: 1.8, sfx: 'correct', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const vals = x.list('values').map(Number).filter((v) => Number.isFinite(v)).slice(0, 8)
        const n = vals.length
        if (!n) return
        const lo = Math.min(...vals)
        const hi = Math.max(...vals)
        const th = x.n('threshold', 0) > 0 ? x.n('threshold', 0) : (lo + hi) / 2
        const cols = R.w > R.h * 1.3 ? (n <= 4 ? n : Math.ceil(n / 2)) : 2
        const rows = Math.ceil(n / cols)
        const gap = 20 * U
        const cw = Math.min((R.w - gap * (cols - 1)) / cols, ((R.h - gap * (rows - 1)) / rows) * 1.4)
        const ch = cw / 1.4
        const gw = cols * cw + (cols - 1) * gap
        const gh = rows * ch + (rows - 1) * gap
        const sort = x.k(1.8, 0.6, E.p3io)
        vals.forEach((v, i) => {
            const at = 0.1 + i * 0.08
            const k = x.k(at, 0.5, backOut(1.6))
            if (k <= 0) return
            const col = i % cols
            const row = Math.floor(i / cols)
            const bx = R.x + (R.w - gw) / 2 + col * (cw + gap)
            const by = R.y + (R.h - gh) / 2 + row * (ch + gap)
            const win = v >= th
            c.save()
            c.globalAlpha *= c01(k * 2) * (win ? 1 : 1 - 0.5 * sort)
            about(c, bx + cw / 2, by + ch / 2, lerp(0.6, 1, k) * (win ? 1 + 0.04 * sort : 1 - 0.05 * sort))
            c.translate(0, (win ? -10 : 8) * U * sort)
            if (!win && sort > 0) c.filter = `grayscale(${sort.toFixed(2)})`
            pane(x, bx, by, cw, ch, 16 * U, { shadow: win ? 1 : 0.4, rim: win ? sort * 0 : 0 })
            presenter(x, bx + 8 * U, by + 8 * U, cw - 16 * U, ch * 0.62, { screen: (i % 2) + 1, person: i % 3 === 0 ? 1 : 0, r: 10 * U })
            const shown = v * x.k(0.6, 1.0)
            text(c, `${shown.toFixed(1)}${x.s('unit')}`, bx + 16 * U, by + ch * 0.84, { size: Math.min(34 * U, cw * 0.16), weight: 900, kind: 'disp', color: win && sort > 0 ? pal.ok : pal.ink })
            const lab = x.s('label')
            if (lab) text(c, lab, bx + cw - 16 * U, by + ch * 0.84, { size: Math.min(18 * U, cw * 0.09), weight: 700, color: al(pal.ink, 0.5), align: 'right' })
            if (win && sort > 0) {
                rr(c, bx + 10 * U, by + ch - 8 * U, (cw - 20 * U) * sort, 4 * U, 2 * U)
                c.fillStyle = pal.ok
                c.fill()
            }
            c.restore()
        })
    }
}

// ── 竖屏顶部插屏 ─────────────────────────────────────────────────────

const topBandInsert: MvArt = {
    id: 'top-band-insert',
    uses: ['accent', 'accent2', 'look'],
    still: 1.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-down', gain: -14 },
        { at: 1.15, sfx: 'swipe', gain: -16 },
        { at: 2.3, sfx: 'swipe', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const labs = x.list('labels')
        const beat = Math.max(0.5, x.n('beat', 1.15))
        // shots：按顺序的截图路径（2–4 张）；没填按 labels 的项数，截图用品牌截图 1、2 轮换
        const shots = x.s('shots').split(/\s*,\s*/).filter(Boolean).slice(0, 4)
        const N = Math.max(2, Math.min(4, shots.length || labs.length || 3))
        const shot = (j: number): MotionPicture | null => (shots[j - 1] ? motionPicture(shots[j - 1]) : null) ?? screenPic(x, mod(j - 1, 2) + 1)
        // 外框伸出 6U、下面一排翻页点：排版时都留在区域里
        const pad = 6 * U
        const dots = 34 * U
        const w = Math.min(R.w - 2 * pad, (R.h - 2 * pad - dots) * 1.78)
        const h = w / 1.78
        const bx = R.x + (R.w - w) / 2
        const by = R.y + pad + (R.h - 2 * pad - dots - h) / 2
        const ek = enter(x, 0.02, { x: bx, y: by, w, h }, { dur: 0.6, dy: -60 })
        if (ek <= 0) return
        const i = Math.min(N - 1, Math.floor(x.T / beat))
        const f = c01((x.T - i * beat) / 0.35)
        const flip = x.s('swap', 'cube') === 'flip'
        pane(x, bx - 6 * U, by - 6 * U, w + 12 * U, h + 12 * U, 22 * U, { tone: 'ink' })
        c.save()
        rr(c, bx, by, w, h, 18 * U)
        c.clip()
        if (i > 0 && f < 1) {
            // 旧的往左推走（cube）或压扁（flip），新的进来
            const e = E.p3io(f)
            c.save()
            if (flip) {
                about(c, bx + w / 2, by + h / 2, 1, 0, Math.max(0.01, 1 - e * 2))
                if (e < 0.5) screen(x, bx, by, w, h, i, { pic: shot(i) })
                c.restore()
                c.save()
                about(c, bx + w / 2, by + h / 2, 1, 0, Math.max(0.01, e * 2 - 1))
                if (e >= 0.5) screen(x, bx, by, w, h, i + 1, { pic: shot(i + 1) })
            } else {
                c.translate(-w * e, 0)
                screen(x, bx, by, w, h, i, { pic: shot(i) })
                c.fillStyle = `rgba(0,0,0,${(0.5 * e).toFixed(2)})`
                c.fillRect(bx, by, w, h)
                c.translate(w, 0)
                screen(x, bx, by, w, h, i + 1, { pic: shot(i + 1) })
            }
            c.restore()
        } else screen(x, bx, by, w, h, i + 1, { pic: shot(i + 1) })
        c.restore()
        const l = labs[i]
        if (l) chip(x, l, bx + 20 * U, by + h - 34 * U, { size: 22 * U, bg: 'rgba(0,0,0,0.65)', fg: '#FFFFFF', a: f, maxW: w - 40 * U })
        for (let k = 0; k < N; k++) {
            rr(c, bx + w / 2 - N * 14 * U + k * 28 * U, by + h + 18 * U, k === i ? 22 * U : 10 * U, 8 * U, 4 * U)
            c.fillStyle = k === i ? pal.accent : pal.dark ? 'rgba(255,255,255,0.4)' : 'rgba(20,18,28,0.25)'
            c.fill()
        }
    }
}

// ── 逐字稿金句切片 ───────────────────────────────────────────────────

const transcriptHighlight: MvArt = {
    id: 'transcript-highlight',
    uses: ['accent', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.4, sfx: 'scroll', gain: -18 },
        { at: 1.5, sfx: 'swipe-text', gain: -14 },
        { at: 1.9, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const lines = x.s('lines').split(/\s*\|\s*/).filter(Boolean)
        const pick = Math.max(0, Math.min(lines.length - 1, Math.round(x.n('pick', 6)) - 1))
        const at = toSec(x.s('at', '12:41'))
        const len = Math.max(1, x.n('length', 14))
        c.save()
        if (stage(x, 720, 600, 0.02) > 0) {
            const W0 = 720 * U
            const dim = x.k(1.5, 0.5)
            pane(x, 0, 0, W0, 600 * U, 26 * U, { a: 1 - 0.4 * dim })
            titleBar(x, x.s('title'), 24 * U, 40 * U, 'file-text')
            const scroll = x.k(0.3, 1.2, E.p3io) * Math.max(0, pick - 3)
            c.save()
            rr(c, 0, 72 * U, W0, 520 * U, 0)
            c.clip()
            lines.forEach((l, i) => {
                const y = 110 * U + (i - scroll) * 64 * U
                if (y < 60 * U || y > 600 * U) return
                const ts = mmss(at + (i - pick) * 7)
                c.save()
                c.globalAlpha *= i === pick ? 1 : 1 - 0.6 * dim
                text(c, ts, 28 * U, y, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.45) })
                text(c, l, 110 * U, y, { size: 28 * U, weight: 700, color: pal.ink, maxW: W0 - 140 * U })
                c.restore()
            })
            c.restore()
            // 关键句：高亮扫过，然后抽成一张切片卡浮上来
            const hk = x.k(1.5, 0.4, E.p2io)
            const y0 = 110 * U + (pick - scroll) * 64 * U
            const lift = x.k(1.9, 0.6, backOut(1.4))
            if (hk > 0) {
                const cy = lerp(y0, 300 * U, lift)
                c.save()
                about(c, W0 / 2, cy, 1 + 0.08 * lift)
                if (lift > 0) pane(x, 30 * U, cy - 70 * U, W0 - 60 * U, 170 * U, 20 * U, { rim: lift, halo: lift * 0.4, a: c01(lift * 2) })
                else {
                    rr(c, 100 * U, y0 - 24 * U, (W0 - 130 * U) * hk, 48 * U, 10 * U)
                    c.fillStyle = al(pal.accent, 0.35)
                    c.fill()
                }
                if (lift > 0) {
                    chip(x, x.s('clip'), 54 * U, cy - 36 * U, { size: 18 * U, icon: 'scissors', bg: pal.accent, fg: '#FFFFFF' })
                    text(c, `${mmss(at)} 至 ${mmss(at + len)}`, W0 - 54 * U, cy - 36 * U, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.6), align: 'right' })
                }
                text(c, lines[pick] ?? '', lift > 0 ? 54 * U : 110 * U, lift > 0 ? cy + 14 * U : y0, { size: lift > 0 ? 36 * U : 28 * U, weight: 900, color: pal.ink, maxW: W0 - 140 * U })
                if (lift > 0) {
                    circ(c, 66 * U, cy + 66 * U, 12 * U, '#FFFFFF')
                    glyph(c, 'player-play', 67 * U, cy + 66 * U, 12 * U, '#17161C', { fill: true })
                    rr(c, 90 * U, cy + 63 * U, W0 - 240 * U, 6 * U, 3 * U)
                    c.fillStyle = 'rgba(255,255,255,0.15)'
                    c.fill()
                    rr(c, 90 * U, cy + 63 * U, (W0 - 240 * U) * x.k(2.3, 1.5, E.lin), 6 * U, 3 * U)
                    c.fillStyle = pal.accent
                    c.fill()
                    text(c, `0:${String(Math.round(len)).padStart(2, '0')}`, W0 - 54 * U, cy + 66 * U, { size: 16 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.6), align: 'right' })
                }
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 玻璃视频发布 ─────────────────────────────────────────────────────

const videoPublish: MvArt = {
    id: 'video-publish',
    uses: ['accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.2, sfx: 'tick', gain: -18 },
        { at: 2.5, sfx: 'mouse-click', gain: -12 },
        { at: 2.65, sfx: 'success', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const checks = x.list('checks').slice(0, 3)
        c.save()
        if (stage(x, 720, 700, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 700 * U, 28 * U)
            titleBar(x, x.s('heading'), 24 * U, 40 * U, 'upload')
            chip(x, x.s('visibility'), W0 - 24 * U, 40 * U, { size: 18 * U, align: 'right', icon: 'world', bg: 'rgba(255,255,255,0.07)' })
            const up = x.k(0.3, 1.4, E.p2io)
            c.save()
            if (up < 1) c.filter = `grayscale(${(1 - up).toFixed(2)})`
            presenter(x, 24 * U, 76 * U, W0 - 48 * U, 330 * U, { screen: Math.round(x.n('screen', 2)), person: Math.round(x.n('person', 1)), r: 16 * U })
            c.restore()
            if (up < 1) {
                c.fillStyle = 'rgba(0,0,0,0.45)'
                c.fillRect(24 * U + (W0 - 48 * U) * up, 76 * U, (W0 - 48 * U) * (1 - up), 330 * U)
            }
            chip(x, `${Math.round(up * 100)}% ${up < 1 ? '上传中' : '已上传'}`, 40 * U, 380 * U, { size: 20 * U, bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF' })
            text(c, x.s('title').replace(/\s+/g, ''), 24 * U, 446 * U, { size: 30 * U, weight: 900, color: pal.ink, maxW: W0 - 48 * U })
            const cw = (W0 - 48 * U) / 3
            checks.forEach((ck, i) => {
                const at = 1.2 + i * 0.35
                const k = x.k(at, 0.35)
                const cx = 24 * U + cw * i
                rr(c, cx + 4 * U, 486 * U, cw - 8 * U, 56 * U, 12 * U)
                c.fillStyle = 'rgba(255,255,255,0.05)'
                c.fill()
                if (k > 0) {
                    circ(c, cx + 34 * U, 514 * U, 14 * U, pal.ok)
                    check(c, cx + 34 * U, 515 * U, 14 * U, k, '#FFFFFF', 3 * U)
                } else {
                    c.beginPath()
                    c.arc(cx + 34 * U, 514 * U, 12 * U, x.t * 6, x.t * 6 + 4.5)
                    c.strokeStyle = al(pal.ink, 0.5)
                    c.lineWidth = 3 * U
                    c.stroke()
                }
                text(c, ck, cx + 60 * U, 514 * U, { size: 22 * U, weight: 800, color: pal.ink })
            })
            const done = x.k(2.65, 0.35)
            const ready = x.T > 2.2
            chip(x, done > 0.5 ? x.s('live') : x.s('draft'), 24 * U, 612 * U, { size: 20 * U, dot: done > 0.5 ? '#FFFFFF' : al(pal.ink, 0.5), bg: done > 0.5 ? pal.ok : 'rgba(255,255,255,0.08)', fg: done > 0.5 ? '#FFFFFF' : al(pal.ink, 0.7), h: 64 * U })
            const press = Math.max(0, Math.sin(c01((x.T - 2.45) / 0.22) * Math.PI))
            button(x, x.s('button'), 200 * U, 580 * U, W0 - 224 * U, 64 * U, { size: 26 * U, press, icon: 'upload', fill: ready ? pal.accent : mix(pal.surface, '#ffffff', 0.12), fg: ready ? '#FFFFFF' : al(pal.ink, 0.4), done, doneText: x.s('done'), r: 14 * U })
            // 光标起点、终点都在卡里（卡塞满区域时也不压到人脸）
            const cur = cursorPath([[1.6, W0 * 0.82, 470 * U], [2.45, W0 * 0.62, 614 * U, true], [3.4, W0 * 0.86, 560 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(1.6, 0.3) * (1 - x.k(3.1, 0.3)) })
        }
        c.restore()
    }
}

// ── 视频卡片播放量 ───────────────────────────────────────────────────

const videoTile: MvArt = {
    id: 'video-tile',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.8, sfx: 'tap', gain: -16 },
        { at: 1.0, sfx: 'number-roll', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 720, 560, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 560 * U, 28 * U)
            presenter(x, 16 * U, 16 * U, W0 - 32 * U, 380 * U, { screen: 0, person: Math.round(x.n('person', 1)), r: 18 * U })
            // 封面大字
            const tt = x.s('thumbText') || x.brand
            c.save()
            c.translate(W0 * 0.74, 130 * U)
            c.rotate(-0.05)
            const tw = measure(c, tt, { size: 72 * U, weight: 900 })
            rr(c, -tw / 2 - 20 * U, -48 * U, tw + 40 * U, 96 * U, 10 * U)
            c.fillStyle = pal.accent
            c.fill()
            text(c, tt, 0, 0, { size: 72 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: W0 * 0.46 })
            c.restore()
            chip(x, x.s('duration'), W0 - 30 * U, 366 * U, { size: 18 * U, align: 'right', bg: 'rgba(0,0,0,0.75)', fg: '#FFFFFF' })
            // 鼠标移上来：播放按钮浮现
            const hv = Math.max(0, Math.sin(c01((x.T - 0.6) / 0.8) * Math.PI))
            if (hv > 0) {
                circ(c, W0 / 2, 206 * U, 50 * U, `rgba(0,0,0,${(0.5 * hv).toFixed(2)})`)
                glyph(c, 'player-play', W0 / 2 + 4 * U, 206 * U, 44 * U, '#FFFFFF', { fill: true, a: hv })
            }
            markTile(x, 24 * U, 418 * U, 60 * U, { r: 30 * U })
            text(c, x.s('title').replace(/\s+/g, ''), 100 * U, 440 * U, { size: 28 * U, weight: 900, color: pal.ink, maxW: W0 - 130 * U })
            const v = lerp(x.n('viewsFrom', 86000), x.n('views', 1240000), x.k(1.0, 1.4, E.expo))
            const vt = `${x.s('channel') || x.brand} · ${wan(v)}次播放 · ${x.s('age')}`
            text(c, vt, 100 * U, 480 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.55), maxW: W0 - 130 * U })
        }
        c.restore()
    }
}

// ── 时间线剪掉气口 ───────────────────────────────────────────────────

const videoTimeline: MvArt = {
    id: 'video-timeline',
    uses: ['accent', 'accent2', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.6, sfx: 'snap', gain: -12 },
        { at: 2.2, sfx: 'whoosh-soft', gain: -16 },
        { at: 2.8, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const clips = x.list('clips').slice(0, 3)
        c.save()
        if (stage(x, 760, 700, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 700 * U, 28 * U)
            titleBar(x, x.s('title'), 24 * U, 40 * U, 'scissors')
            const ph = x.k(0.3, 3.8, E.lin)
            const tc = Math.floor(ph * 8 * 60)
            text(c, `00:${String(Math.floor(tc / 60)).padStart(2, '0')}:${String(tc % 60).padStart(2, '0')}`, W0 - 24 * U, 40 * U, { size: 20 * U, weight: 700, kind: 'mono', color: pal.ink, align: 'right' })
            presenter(x, 24 * U, 76 * U, W0 - 48 * U, 330 * U, { screen: ph > 0.4 ? 1 : 0, person: ph > 0.4 ? 0 : 1, r: 14 * U })
            // 轨道
            const tx = 70 * U
            const tw = W0 - 100 * U
            const cut = x.k(1.6, 0.4)
            const close = x.k(2.2, 0.5, E.p3io)
            const y1 = 500 * U
            const seg = [0.34, 0.36, 0.3]
            // 气口是第二段开头那 70U：剪下来时第二段让出这块，拎走后后面的片段往左合拢（总长不超出轨道）
            const cutW = 70 * U
            let cx = tx
            clips.forEach((cl, i) => {
                const w = tw * seg[i] - (i === 1 ? cutW * cut : 0) - 4 * U
                if (i === 1) cx += cutW * cut * (1 - close)
                rr(c, cx, y1, w, 54 * U, 8 * U)
                c.fillStyle = i === 1 ? al(pal.accent2, 0.6) : al(pal.accent, 0.55)
                c.fill()
                text(c, cl, cx + 12 * U, y1 + 27 * U, { size: 18 * U, weight: 800, color: '#FFFFFF', maxW: w - 20 * U })
                cx += w + 4 * U
            })
            // 被剪掉的气口：红块，被拎起来扔掉
            if (cut > 0 && close < 1) {
                const rx = tx + tw * seg[0] + 2 * U
                c.save()
                c.globalAlpha *= 1 - close
                c.translate(0, -60 * U * close)
                rr(c, rx, y1, 66 * U, 54 * U, 8 * U)
                c.fillStyle = pal.bad
                c.fill()
                chip(x, x.s('removed'), rx + 33 * U, y1 - 26 * U, { size: 16 * U, align: 'center', icon: 'scissors', bg: pal.bad, fg: '#FFFFFF' })
                c.restore()
            }
            rr(c, tx + tw * 0.5, y1 - 66 * U, 150 * U, 50 * U, 8 * U)
            c.fillStyle = al(pal.ink, 0.15)
            c.fill()
            text(c, x.s('broll'), tx + tw * 0.5 + 12 * U, y1 - 41 * U, { size: 16 * U, weight: 800, color: pal.ink, maxW: 130 * U })
            wave(x, tx, y1 + 100 * U, tw - 70 * U * cut * close, 50 * U, 2, 1, al(pal.accent2, 0.85), al(pal.accent2, 0.85), 3)
                ;['V2', 'V1', 'A1'].forEach((l, i) => text(c, l, 34 * U, [y1 - 41 * U, y1 + 27 * U, y1 + 100 * U][i], { size: 16 * U, weight: 800, color: al(pal.ink, 0.45) }))
            const px = tx + (tw - cutW * cut * close) * ph
            line(c, px, y1 - 90 * U, px, y1 + 140 * U, pal.accent, 3 * U)
        }
        c.restore()
    }
}

// ── 玻璃语音备忘录 ───────────────────────────────────────────────────

const voiceMemo: MvArt = {
    id: 'voice-memo',
    uses: ['accent', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 2.6, sfx: 'click', gain: -12 },
        { at: 2.8, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const words = x.s('transcript').split(/\s+/).filter(Boolean)
        // 比对时去掉词尾标点（「写好了。」和「写好了」算同一个词）
        const bare = (s: string): string => s.replace(/[。，！？、；：,.!?;:]+$/u, '')
        const ph = x.s('phrase').split(/\s+/).map(bare).filter(Boolean)
        const end = toSec(x.s('time', '0:12'))
        c.save()
        if (stage(x, 720, 540, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 540 * U, 28 * U)
            const stop = x.T > 2.6
            chip(x, x.s('title'), 24 * U, 42 * U, { size: 22 * U, dot: stop ? al(pal.ink, 0.5) : pal.bad, bg: 'rgba(0,0,0,0)', fg: pal.ink, padX: 0 })
            const rec = c01(x.T / 2.6)
            text(c, mmss(end * rec), W0 - 24 * U, 42 * U, { size: 36 * U, weight: 900, kind: 'mono', color: pal.ink, align: 'right' })
            // 波形从右往左长出来
            wave(x, 24 * U, 160 * U, (W0 - 48 * U) * rec, 120 * U, 5, 1, pal.ink, pal.ink, 4)
            if (!stop) line(c, 24 * U + (W0 - 48 * U) * rec, 90 * U, 24 * U + (W0 - 48 * U) * rec, 230 * U, pal.bad, 3 * U)
            text(c, x.s('label'), 24 * U, 276 * U, { size: 18 * U, weight: 700, color: al(pal.ink, 0.5) })
            const n = Math.round(words.length * rec)
            const hi = x.k(2.8, 0.5, E.p2io)
            let lx = 24 * U
            let ly = 320 * U
            words.slice(0, n).forEach((w) => {
                const ww = measure(c, w, { size: 30 * U, weight: 800 })
                if (lx + ww > W0 - 24 * U) {
                    lx = 24 * U
                    ly += 46 * U
                }
                if (hi > 0 && ph.includes(bare(w))) {
                    const hw = measure(c, bare(w), { size: 30 * U, weight: 800 })
                    rr(c, lx - 4 * U, ly - 22 * U, (hw + 8 * U) * hi, 44 * U, 8 * U)
                    c.fillStyle = al(pal.accent, 0.5)
                    c.fill()
                }
                text(c, w, lx, ly, { size: 30 * U, weight: 800, color: pal.ink })
                lx += ww
            })
            if (!stop) {
                circ(c, W0 / 2, 480 * U, 34 * U, al(pal.ink, 0.12))
                rr(c, W0 / 2 - 13 * U, 467 * U, 26 * U, 26 * U, 5 * U)
                c.fillStyle = pal.bad
                c.fill()
            } else {
                circ(c, W0 / 2 - 60 * U, 480 * U, 30 * U, al(pal.ink, 0.12))
                glyph(c, 'player-play', W0 / 2 - 58 * U, 480 * U, 26 * U, pal.ink, { fill: true })
                chip(x, x.s('saved'), W0 / 2 + 10 * U, 480 * U, { size: 20 * U, icon: 'check', bg: al(pal.ok, 0.2), fg: pal.ok, a: x.k(2.8, 0.3) })
            }
        }
        c.restore()
    }
}

export const CREATOR_ART: MvArt[] = [audioMixer, captionsBurn, channelAnalytics, chapterScrub, chapterTag, colorGrade, contentCalendar, filmStrip, keynoteStage, leadMagnet, listicleNumber, mediaBin, parallaxPhoto, playlistQueue, podcastPlayer, renderQueue, retentionGraph, screenShowcase, subscribeButton, teleprompter, thumbCtrRow, topBandInsert, transcriptHighlight, videoPublish, videoTile, videoTimeline, voiceMemo]
