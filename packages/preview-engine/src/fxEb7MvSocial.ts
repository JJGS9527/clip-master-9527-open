/** 三维动效 风格9「动效卡片」· 社交互动类的画法（中文名和参数在 fxEb7MvMeta.ts，注册在 fxEb7Mv.ts） */
import { E, about, al, avatar, backOut, button, c01, check, chip, circ, cursor, cursorPath, glyph, iconCounts, lerp, line, markTile, measure, mix, pane, para, phone, person, postHead, ripple, rr, screen, stage, text, wan, withBrand, type MvArt, type Mx } from './fxEb7MvKit'

/** 正在输入的三个点 */
function typingDots(x: Mx, cx: number, cy: number, r: number, color: string): void {
    for (let i = 0; i < 3; i++) {
        const a = 0.35 + 0.65 * Math.max(0, Math.sin(x.t * 9 - i * 0.9))
        circ(x.c, cx + (i - 1) * r * 2.6, cy - a * r * 0.5, r, al(color, a))
    }
}
/** 聊天气泡，返回高度 */
function bubble(x: Mx, s: string, px: number, py: number, maxW: number, mine: boolean, k: number): number {
    const { c, U, pal } = x
    const fs = 30 * U
    const tw = Math.min(maxW * 0.8 - 44 * U, measure(c, s, { size: fs, weight: 600 }))
    const lines = Math.max(1, Math.ceil(measure(c, s, { size: fs, weight: 600 }) / Math.max(1, tw)))
    const bw = tw + 44 * U
    const bh = fs * 1.35 * lines + 30 * U
    const bx = mine ? px + maxW - bw : px
    if (k <= 0) return bh
    c.save()
    about(c, mine ? bx + bw : bx, py + bh, lerp(0.6, 1, backOut(1.8)(k)))
    c.globalAlpha *= c01(k * 2)
    c.beginPath()
    c.roundRect(bx, py, bw, bh, mine ? [26 * U, 26 * U, 6 * U, 26 * U] : [26 * U, 26 * U, 26 * U, 6 * U])
    if (mine) {
        const g = c.createLinearGradient(bx, py, bx, py + bh)
        g.addColorStop(0, mix(pal.accent, '#ffffff', 0.15))
        g.addColorStop(1, mix(pal.accent, '#000000', 0.1))
        c.fillStyle = g
    } else c.fillStyle = mix(pal.surface, '#ffffff', 0.14)
    c.shadowColor = 'rgba(0,0,0,0.35)'
    c.shadowBlur = 20 * U
    c.shadowOffsetY = 8 * U
    c.fill()
    c.restore()
    c.save()
    c.globalAlpha *= c01(k * 2)
    para(c, s, bx + 22 * U, py + 15 * U, tw, { size: fs, weight: 600, color: mine ? '#FFFFFF' : pal.ink, lh: 1.35 })
    c.restore()
    return bh
}

// ── 玻璃聊天对话 ─────────────────────────────────────────────────────

const chatThread: MvArt = {
    id: 'chat-thread',
    uses: ['accent', 'look'],
    still: 3.6,
    sounds: [
        { at: 0.15, sfx: 'message-in', gain: -14 },
        { at: 1.0, sfx: 'send', gain: -16 },
        { at: 2.0, sfx: 'message-in', gain: -14 },
        { at: 3.0, sfx: 'send', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const msgs = ['m1', 'm2', 'm3', 'm4'].map((k) => x.s(k)).filter(Boolean)
        c.save()
        if (stage(x, 760, 900, 0.0, { dy: 30 }) > 0) {
            const name = x.s('name', '林夏')
            // 顶部联系人条
            pane(x, 0, 0, 760 * U, 96 * U, 28 * U, { shadow: 0.6 })
            avatar(x, 52 * U, 48 * U, 28 * U, 2, name, { pic: x.pic('person1') })
            text(c, name, 96 * U, 36 * U, { size: 28 * U, weight: 800, color: pal.ink })
            const typing = msgs.some((_, i) => i % 2 === 0 && x.T > 0.1 + i * 1.0 - 0.6 && x.T < 0.1 + i * 1.0)
            text(c, typing ? '输入中…' : '在线', 96 * U, 66 * U, { size: 20 * U, weight: 600, color: typing ? pal.accent : pal.ok })
            let y = 126 * U
            msgs.forEach((m, i) => {
                const at = 0.1 + i * 1.0
                const mine = i % 2 === 1
                if (!mine && x.T > at - 0.6 && x.T < at) {
                    pane(x, 0, y, 120 * U, 60 * U, 26 * U, { shadow: 0.4 })
                    typingDots(x, 60 * U, y + 30 * U, 7 * U, pal.ink)
                }
                const k = c01((x.T - at) / 0.45)
                const h = bubble(x, m, 0, y, 760 * U, mine, k)
                if (k > 0) y += h + 18 * U
            })
            const last = msgs.length - 1 - ((msgs.length - 1) % 2 === 1 ? 0 : 1)
            if (last >= 0 && x.T > 0.1 + last * 1.0 + 0.6) text(c, x.s('receipt'), 760 * U, y + 6 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.5), align: 'right', a: x.k(0.1 + last + 0.6, 0.3) })
        }
        c.restore()
    }
}

// ── 合作邀请接受 ─────────────────────────────────────────────────────

const collabInvite: MvArt = {
    id: 'collab-invite',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'notify-soft', gain: -14 },
        { at: 1.55, sfx: 'mouse-click', gain: -12 },
        { at: 1.7, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const partner = x.s('partner', '林夏')
        c.save()
        if (stage(x, 760, 560, 0.02) > 0) {
            const W0 = 760 * U
            const done = x.k(1.7, 0.4)
            pane(x, 0, 0, W0, 560 * U, 34 * U, { wash: done * 0.6 })
            chip(x, x.s('kicker'), 30 * U, 44 * U, { size: 20 * U, icon: 'users', bg: 'rgba(255,255,255,0.06)', fg: al(pal.ink, 0.7) })
            text(c, x.s('time'), W0 - 30 * U, 44 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.45), align: 'right' })
            // 两个头像靠拢、交叠
            const join = x.k(1.7, 0.6, backOut(1.6))
            const gap = lerp(120, 56, join) * U
            const cy = 180 * U
            avatar(x, W0 / 2 - gap, cy, 64 * U, 2, partner, { pic: x.pic('person1'), ring: pal.surface, ringW: 6 * U })
            markTile(x, W0 / 2 + gap - 64 * U, cy - 64 * U, 128 * U, { r: 64 * U })
            if (join < 0.3) {
                for (let i = 0; i < 3; i++) circ(c, W0 / 2 + (i - 1) * 16 * U, cy, 5 * U, al(pal.ink, 0.3 + 0.5 * Math.max(0, Math.sin(x.t * 6 - i))))
            } else {
                c.save()
                about(c, W0 / 2 + 28 * U, cy + 52 * U, backOut(2.4)(c01((x.T - 1.8) / 0.4)))
                circ(c, W0 / 2 + 28 * U, cy + 52 * U, 22 * U, pal.ok)
                check(c, W0 / 2 + 28 * U, cy + 53 * U, 22 * U, c01((x.T - 1.9) / 0.3), '#FFFFFF', 4.5 * U)
                c.restore()
            }
            const head = withBrand((done > 0.5 ? x.s('joined') : x.s('invite')).split('{partner}').join(partner), x.brand)
            text(c, head, W0 / 2, 310 * U, { size: 40 * U, weight: 900, color: pal.ink, align: 'center', maxW: W0 - 60 * U })
            text(c, x.s('sub'), W0 / 2, 358 * U, { size: 24 * U, weight: 600, color: al(pal.ink, 0.55), align: 'center', maxW: W0 - 60 * U })
            const bw = (W0 - 90 * U) / 2
            const press = Math.max(0, Math.sin(c01((x.T - 1.5) / 0.22) * Math.PI))
            if (done < 0.99) {
                c.save()
                c.globalAlpha *= 1 - done
                button(x, x.s('decline'), 30 * U, 420 * U, bw, 92 * U, { size: 28 * U, ghost: true, fg: pal.ink })
                c.restore()
            }
            const ax = lerp(60 * U + bw, 30 * U, done)
            const aw = lerp(bw, W0 - 60 * U, E.p3io(done))
            button(x, x.s('accept'), ax, 420 * U, aw, 92 * U, { size: 28 * U, press, done, doneText: x.s('accepted') })
            const cur = cursorPath([[0.4, W0 * 0.9, 640 * U], [1.4, 60 * U + bw * 1.5, 470 * U, true], [2.4, W0 * 0.95, 620 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.4, 0.3) * (1 - x.k(2.1, 0.3)) })
            if (cur.since >= 0) ripple(x, cur.x, cur.y, cur.since / 0.5, '#FFFFFF')
        }
        c.restore()
    }
}

// ── 玻璃评论卡片 ─────────────────────────────────────────────────────

const commentCard: MvArt = {
    id: 'comment-card',
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'tap', gain: -14 },
        { at: 2.2, sfx: 'notify-soft', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 780, 360, 0.02) > 0) {
            const W0 = 780 * U
            pane(x, 0, 0, W0, 360 * U, 30 * U)
            const creator = x.s('creator') || x.handle
            chip(x, `由 ${creator} 置顶`, 28 * U, 38 * U, { size: 18 * U, icon: 'pin', bg: 'rgba(0,0,0,0)', fg: al(pal.ink, 0.5), padX: 0 })
            postHead(x, 28 * U, 64 * U, W0 - 56 * U, { name: x.s('name'), sub: x.s('time'), seed: 3, pic: x.pic('person1'), r: 30 * U })
            // 评论逐字打出
            const s = x.s('text')
            const n = Math.round(Array.from(s).length * x.k(0.3, 1.0, E.lin))
            para(c, Array.from(s).slice(0, n).join(''), 28 * U, 140 * U, W0 - 56 * U, { size: 34 * U, weight: 800, color: pal.ink, lines: 2, lh: 1.35 })
            const lk = x.k(1.3, 0.3, E.lin)
            const likes = Math.round(lerp(x.n('likesFrom', 1460), x.n('likes', 3100), x.k(1.3, 1.2)))
            const liked = x.T > 1.3
            c.save()
            if (liked) about(c, 46 * U, 296 * U, 1 + 0.4 * Math.max(0, Math.sin(c01((x.T - 1.3) / 0.3) * Math.PI)))
            glyph(c, 'thumb-up', 46 * U, 296 * U, 32 * U, liked ? pal.accent : al(pal.ink, 0.6), { lw: 2.2, fill: liked })
            c.restore()
            text(c, likes.toLocaleString('en-US'), 74 * U, 296 * U, { size: 24 * U, weight: 800, color: liked ? pal.accent : al(pal.ink, 0.6) })
            void lk
            glyph(c, 'thumb-down', 200 * U, 296 * U, 30 * U, al(pal.ink, 0.5), { lw: 2 })
            text(c, '回复', 250 * U, 296 * U, { size: 24 * U, weight: 800, color: al(pal.ink, 0.6) })
            markTile(x, 340 * U, 278 * U, 36 * U, { r: 18 * U })
            glyph(c, 'heart', 370 * U, 304 * U, 18 * U, pal.accent, { fill: true })
            const rk = x.k(2.2, 0.5, backOut(1.8))
            if (rk > 0) chip(x, `${Math.round(x.n('replies', 248))} 条回复`, W0 - 28 * U, 296 * U, { size: 20 * U, align: 'right', icon: 'chevron-down', bg: al(pal.accent, 0.15), fg: pal.accent, a: rk })
        }
        c.restore()
    }
}

// ── 评论关键词领资料 ─────────────────────────────────────────────────

const commentKeyword: MvArt = {
    id: 'comment-keyword',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 3.2,
    sounds: [
        { at: 0.2, sfx: 'keyboard', gain: -16 },
        { at: 1.0, sfx: 'send', gain: -14 },
        { at: 1.6, sfx: 'message-in', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 780, 620, 0.02) > 0) {
            const W0 = 780 * U
            // 评论框：打出关键词，点发送
            pane(x, 0, 0, W0, 100 * U, 50 * U)
            avatar(x, 50 * U, 50 * U, 28 * U, 4, '')
            const kw = x.s('keyword')
            const n = Math.round(Array.from(kw).length * x.k(0.25, 0.5, E.lin))
            if (n) chip(x, Array.from(kw).slice(0, n).join(''), 96 * U, 50 * U, { size: 30 * U, bg: pal.accent, fg: '#FFFFFF' })
            else text(c, x.s('placeholder'), 96 * U, 50 * U, { size: 28 * U, weight: 600, color: al(pal.ink, 0.4) })
            const press = Math.max(0, Math.sin(c01((x.T - 0.95) / 0.2) * Math.PI))
            c.save()
            about(c, W0 - 50 * U, 50 * U, 1 - press * 0.15)
            circ(c, W0 - 50 * U, 50 * U, 32 * U, pal.accent)
            glyph(c, 'send', W0 - 50 * U, 50 * U, 30 * U, '#FFFFFF', { lw: 2.4 })
            c.restore()
            // 私信弹出：带链接卡
            const dk = x.k(1.5, 0.6, backOut(1.6))
            if (dk > 0) {
                c.save()
                about(c, W0 / 2, 130 * U, lerp(0.85, 1, dk))
                c.globalAlpha *= c01(dk * 2)
                c.translate(0, (1 - dk) * -30 * U)
                pane(x, 0, 130 * U, W0, 480 * U, 30 * U)
                postHead(x, 28 * U, 158 * U, W0 - 200 * U, { name: x.s('name') || x.brand, sub: x.s('note'), mark: true, r: 30 * U })
                text(c, '刚刚', W0 - 28 * U, 188 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.45), align: 'right' })
                chip(x, x.s('reply'), 28 * U, 266 * U, { size: 28 * U, bg: mix(pal.surface, '#ffffff', 0.14), h: 64 * U })
                pane(x, 28 * U, 314 * U, W0 - 56 * U, 270 * U, 22 * U, { tone: 'flat', shadow: 0.4, sheen: undefined })
                screen(x, 44 * U, 330 * U, 220 * U, 238 * U, 1, { r: 14 * U })
                text(c, 'example.com', 286 * U, 372 * U, { size: 18 * U, weight: 700, kind: 'mono', color: al(pal.ink, 0.45) })
                para(c, x.s('title'), 286 * U, 400 * U, W0 - 340 * U, { size: 34 * U, weight: 900, color: pal.ink, lines: 2 })
                chip(x, '打开链接', 286 * U, 530 * U, { size: 22 * U, icon: 'link', bg: pal.accent, fg: '#FFFFFF', a: x.k(2.2, 0.4) })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 粉丝投票结果 ─────────────────────────────────────────────────────

const communityPoll: MvArt = {
    id: 'community-poll',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'data', gain: -18 },
        { at: 2.1, sfx: 'correct', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const opts = x.s('options').split(/\s*\|\s*/).filter(Boolean).slice(0, 4)
        const pcs = x.list('percents').map(Number)
        const win = pcs.indexOf(Math.max(...pcs.slice(0, opts.length)))
        const nh = 230 + opts.length * 92 + 70
        c.save()
        if (stage(x, 780, nh, 0.02) > 0) {
            const W0 = 780 * U
            pane(x, 0, 0, W0, nh * U, 30 * U)
            postHead(x, 28 * U, 28 * U, W0, { name: x.s('channel') || x.brand, sub: x.s('age'), mark: true, r: 28 * U })
            text(c, x.s('question'), 28 * U, 150 * U, { size: 40 * U, weight: 900, color: pal.ink, maxW: W0 - 56 * U })
            const fk = x.k(0.5, 1.5, E.p3io)
            const done = x.k(2.1, 0.4)
            opts.forEach((o, i) => {
                const y = 200 * U + i * 92 * U
                const isW = i === win
                // 中途的百分比在晃，最后定下来
                const jit = (1 - fk) * 18 * Math.sin(x.t * 3 + i * 2)
                const p = Math.max(0, (pcs[i] ?? 0) * fk + jit * fk)
                rr(c, 28 * U, y, W0 - 56 * U, 76 * U, 18 * U)
                c.fillStyle = 'rgba(255,255,255,0.06)'
                c.fill()
                rr(c, 28 * U, y, (W0 - 56 * U) * (p / 100), 76 * U, 18 * U)
                c.fillStyle = isW && done > 0 ? mix(al(pal.ink, 0.18), pal.ok, done) : 'rgba(255,255,255,0.16)'
                c.fill()
                if (isW && done > 0) {
                    circ(c, 62 * U, y + 38 * U, 16 * U, '#FFFFFF')
                    check(c, 62 * U, y + 39 * U, 16 * U, done, pal.ok, 4 * U)
                } else {
                    c.beginPath()
                    c.arc(62 * U, y + 38 * U, 14 * U, 0, Math.PI * 2)
                    c.strokeStyle = al(pal.ink, 0.35)
                    c.lineWidth = 2.5 * U
                    c.stroke()
                }
                text(c, o, 94 * U, y + 38 * U, { size: 28 * U, weight: isW ? 900 : 700, color: pal.ink, maxW: W0 - 260 * U })
                text(c, `${Math.round(p)}%`, W0 - 50 * U, y + 38 * U, { size: 28 * U, weight: 900, kind: 'disp', color: pal.ink, align: 'right' })
            })
            const fy = nh * U - 40 * U
            text(c, `${Math.round(x.n('votes', 12480) * fk).toLocaleString('en-US')} ${x.s('votesLabel')}`, 28 * U, fy, { size: 22 * U, weight: 700, color: al(pal.ink, 0.5) })
            chip(x, done > 0.5 ? x.s('final') : x.s('liveLabel'), W0 - 28 * U, fy, { size: 20 * U, align: 'right', dot: done > 0.5 ? pal.ok : pal.bad, bg: 'rgba(255,255,255,0.06)', fg: done > 0.5 ? pal.ok : al(pal.ink, 0.7) })
        }
        c.restore()
    }
}

// ── 私信收件箱爆满 ───────────────────────────────────────────────────

const dmInbox: MvArt = {
    id: 'dm-inbox',
    uses: ['accent', 'look'],
    still: 4.0,
    sounds: [
        { at: 0.3, sfx: 'notify-soft', gain: -16 },
        { at: 0.7, sfx: 'notify-soft', gain: -16 },
        { at: 1.1, sfx: 'notify-soft', gain: -16 },
        { at: 1.5, sfx: 'notify', gain: -14 },
        { at: 2.4, sfx: 'tap', gain: -12 },
        { at: 2.9, sfx: 'message-in', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const rows = [4, 3, 2, 1].map((i) => ({ n: x.s(`n${i}`), p: x.s(`p${i}`) })).filter((r) => r.n)
        c.save()
        if (stage(x, 720, 760, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 760 * U, 34 * U)
            const open = x.k(2.4, 0.5, E.p3io)
            // 收件箱：最早的先到，后到的从上面插进来
            c.save()
            c.globalAlpha *= 1 - open
            c.translate(-120 * U * open, 0)
            const cnt = rows.filter((_, i) => x.T > 0.3 + i * 0.4).length
            text(c, x.s('title'), 32 * U, 58 * U, { size: 40 * U, weight: 900, color: pal.ink })
            if (cnt) chip(x, String(cnt), 32 * U + measure(c, x.s('title'), { size: 40 * U, weight: 900 }) + 14 * U, 58 * U, { size: 20 * U, bg: pal.bad, fg: '#FFFFFF' })
            let shown = 0
            rows.forEach((_r, i) => {
                const at = 0.3 + i * 0.4
                const k = x.k(at, 0.45, backOut(1.6))
                if (k <= 0) return
                shown++
            })
            rows.forEach((r, i) => {
                const at = 0.3 + i * 0.4
                const k = x.k(at, 0.45, backOut(1.6))
                if (k <= 0) return
                const slot = shown - 1 - i
                const y = 110 * U + slot * 128 * U
                const newest = i === rows.length - 1
                c.save()
                c.globalAlpha *= c01(k * 2)
                c.translate(0, (1 - k) * -60 * U)
                if (newest) {
                    rr(c, 14 * U, y, W0 - 28 * U, 116 * U, 20 * U)
                    c.fillStyle = al(pal.accent, 0.14)
                    c.fill()
                }
                avatar(x, 66 * U, y + 58 * U, 38 * U, i + 2, r.n)
                text(c, r.n, 122 * U, y + 40 * U, { size: 28 * U, weight: 800, color: pal.ink })
                text(c, r.p, 122 * U, y + 78 * U, { size: 24 * U, weight: newest ? 700 : 500, color: newest ? pal.ink : al(pal.ink, 0.55), maxW: W0 - 260 * U })
                text(c, newest ? x.s('now') : `${(rows.length - 1 - i) * 2 + 1}分钟`, W0 - 36 * U, y + 40 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.45), align: 'right' })
                circ(c, W0 - 46 * U, y + 78 * U, 8 * U, pal.accent)
                c.restore()
            })
            c.restore()
            // 点开最新那条
            if (open > 0) {
                c.save()
                c.globalAlpha *= open
                c.translate(120 * U * (1 - open), 0)
                const top = rows[rows.length - 1]
                glyph(c, 'chevron-left', 40 * U, 60 * U, 34 * U, pal.ink)
                avatar(x, 100 * U, 60 * U, 30 * U, rows.length + 1, top?.n ?? '')
                text(c, top?.n ?? '', 146 * U, 46 * U, { size: 28 * U, weight: 800, color: pal.ink })
                text(c, x.s('status'), 146 * U, 76 * U, { size: 20 * U, weight: 600, color: pal.ok })
                line(c, 0, 112 * U, W0, 112 * U, 'rgba(255,255,255,0.08)', 1.5 * U)
                let y = 150 * U
                for (const [s, at] of [[top?.p ?? '', 2.6], [x.s('detail'), 2.9]] as Array<[string, number]>) {
                    if (!s) continue
                    y += bubble(x, s, 30 * U, y, W0 - 60 * U, false, c01((x.T - at) / 0.4)) + 18 * U
                }
                pane(x, 24 * U, 670 * U, W0 - 48 * U, 66 * U, 33 * U, { tone: 'flat', shadow: 0 })
                text(c, x.s('placeholder'), 56 * U, 703 * U, { size: 24 * U, weight: 600, color: al(pal.ink, 0.4) })
                circ(c, W0 - 60 * U, 703 * U, 24 * U, pal.accent)
                glyph(c, 'send', W0 - 60 * U, 703 * U, 22 * U, '#FFFFFF')
                c.restore()
            }
        }
        c.restore()
    }
}

/** 主页封面：主色 → 辅色的渐变条 */
function coverBand(x: Mx, bx: number, by: number, w: number, h: number, r: number): void {
    const { c, pal } = x
    c.save()
    c.beginPath()
    c.roundRect(bx, by, w, h, [r, r, 0, 0])
    const g = c.createLinearGradient(bx, by, bx + w, by + h)
    g.addColorStop(0, pal.accent)
    g.addColorStop(1, pal.accent2)
    c.fillStyle = g
    c.fill()
    c.restore()
}

// ── 关注主页卡片 ─────────────────────────────────────────────────────

const followCard: MvArt = {
    id: 'follow-card',
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.1, sfx: 'mouse-click', gain: -12 },
        { at: 1.2, sfx: 'level-up-magic', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 760, 420, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 420 * U, 30 * U)
            coverBand(x, 0, 0, W0, 120 * U, 30 * U)
            avatar(x, 90 * U, 130 * U, 60 * U, 1, '', { pic: x.pic('person1'), ring: pal.surface, ringW: 6 * U })
            if (!x.pic('person1')) markTile(x, 30 * U, 70 * U, 120 * U, { r: 60 * U })
            const name = x.s('name') || x.brand
            const nw = text(c, name, 30 * U, 238 * U, { size: 38 * U, weight: 900, color: pal.ink, maxW: W0 * 0.6 })
            circ(c, 30 * U + nw + 16 * U, 238 * U, 9 * U, pal.accent)
            text(c, x.s('handle') || x.handle, 30 * U, 278 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.5) })
            const bio = x.s('bio')
            if (bio) text(c, bio, 30 * U, 316 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.75), maxW: W0 - 60 * U })
            const follow = x.k(1.15, 0.35)
            const f = Math.round(lerp(x.n('followersFrom', 47630), x.n('followers', 48210), x.k(1.15, 1.0)))
            let cx = 30 * U
            cx += text(c, f.toLocaleString('en-US'), cx, 372 * U, { size: 30 * U, weight: 900, kind: 'disp', color: follow > 0 ? pal.accent : pal.ink }) + 8 * U
            cx += text(c, x.s('followersLabel'), cx, 374 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.5) }) + 30 * U
            cx += text(c, Math.round(x.n('posts', 864)).toLocaleString('en-US'), cx, 372 * U, { size: 30 * U, weight: 900, kind: 'disp', color: pal.ink }) + 8 * U
            text(c, x.s('postsLabel'), cx, 374 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.5) })
            const press = Math.max(0, Math.sin(c01((x.T - 1.0) / 0.22) * Math.PI))
            button(x, x.s('followText'), W0 - 230 * U, 140 * U, 200 * U, 70 * U, { size: 26 * U, press, icon: 'plus', done: follow, doneText: x.s('following'), doneFill: mix(pal.surface, '#ffffff', 0.2) })
            const cur = cursorPath([[0.3, W0 * 0.7, 420 * U], [0.98, W0 - 130 * U, 178 * U, true], [2.0, W0 - 60 * U, 380 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.3, 0.3) * (1 - x.k(1.8, 0.3)) })
        }
        c.restore()
    }
}

// ── 粉丝数滚动胶囊 ───────────────────────────────────────────────────

const followerTicker: MvArt = {
    id: 'follower-ticker-chip',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -14 },
        { at: 0.4, sfx: 'number-roll', gain: -16 },
        { at: 2.4, sfx: 'achievement', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 640, 260, 0.02, { from: 0.6 }) > 0) {
            const from = x.n('from', 10000)
            const to = x.n('to', 600000)
            // 对数插值：前面慢慢走，后面一路冲上去
            const k = E.p3io(c01((x.T - 0.4) / 2.0))
            const v = Math.exp(lerp(Math.log(Math.max(1, from)), Math.log(Math.max(1, to)), k))
            const h = 130 * U
            const label = wan(v)
            const done = x.T > 2.4
            const tw = measure(c, wan(to), { size: 72 * U, weight: 900, kind: 'disp' }) + measure(c, x.s('unit'), { size: 24 * U, weight: 700 })
            const w = h + tw + 90 * U
            const bx = 320 * U - w / 2
            const by = 40 * U
            c.save()
            if (done) about(c, 320 * U, by + h / 2, 1 + 0.08 * Math.max(0, Math.sin(c01((x.T - 2.4) / 0.3) * Math.PI)))
            pane(x, bx, by, w, h, h / 2, { rim: done ? 0.6 : 0, halo: done ? 0.4 : 0 })
            const pic = x.pic('avatar') ?? x.pic('person1')
            if (pic) avatar(x, bx + h / 2, by + h / 2, h * 0.38, 1, '', { pic })
            else markTile(x, bx + h * 0.12, by + h * 0.12, h * 0.76, { r: h * 0.38 })
            const nx = bx + h + 6 * U
            const nw = text(c, label, nx, by + h * 0.44, { size: 72 * U, weight: 900, kind: 'disp', color: pal.ink })
            text(c, x.s('unit'), nx + 2 * U, by + h * 0.82, { size: 22 * U, weight: 700, color: al(pal.ink, 0.55) })
            void nw
            c.restore()
            if (!/^(no|否|0|false)$/i.test(x.s('delta', 'yes').trim())) {
                const dk = x.k(2.4, 0.4, backOut(2.4))
                if (dk > 0) chip(x, `+${wan(to - from)}`, bx + w - 10 * U, by - 6 * U, { size: 22 * U, align: 'right', bg: pal.ok, fg: '#FFFFFF', icon: 'arrow-up', a: dk })
            }
            const lab = done ? x.s('end') : x.s('start')
            if (lab) chip(x, lab, 320 * U, by + h + 34 * U, { size: 20 * U, align: 'center', bg: done ? pal.accent : 'rgba(0,0,0,0.5)', fg: '#FFFFFF' })
        }
        c.restore()
    }
}

// ── 主页链接页点击 ───────────────────────────────────────────────────

const linkInBio: MvArt = {
    id: 'link-in-bio',
    uses: ['brand', 'handle', 'accent', 'accent2', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-up', gain: -16 },
        { at: 0.6, sfx: 'pop', gain: -20 },
        { at: 1.6, sfx: 'mouse-click', gain: -12 },
        { at: 1.8, sfx: 'number-roll', gain: -18 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const links = x.list('links').slice(0, 4)
        const gls = x.list('glyphs')
        const pick = Math.round(x.n('pick', 2)) - 1
        const G: Record<string, string> = { play: 'player-play', doc: 'file-text', mail: 'mail', case: 'briefcase', link: 'link', cart: 'shopping-cart', calendar: 'calendar', star: 'star' }
        c.save()
        if (stage(x, 520, 900, 0.02, { dy: 60 }) > 0) {
            const W0 = 520 * U
            c.save()
            rr(c, 0, 0, W0, 900 * U, 40 * U)
            const g = c.createLinearGradient(0, 0, 0, 900 * U)
            g.addColorStop(0, pal.accent)
            g.addColorStop(1, mix(pal.accent, '#1A0F10', 0.75))
            c.shadowColor = 'rgba(0,0,0,0.55)'
            c.shadowBlur = 50 * U
            c.shadowOffsetY = 24 * U
            c.fillStyle = g
            c.fill()
            c.restore()
            const pic = x.pic('person1')
            if (pic) avatar(x, W0 / 2, 120 * U, 66 * U, 1, '', { pic, ring: '#FFFFFF', ringW: 5 * U })
            else markTile(x, W0 / 2 - 66 * U, 54 * U, 132 * U, { r: 66 * U })
            text(c, x.s('name') || x.brand, W0 / 2, 232 * U, { size: 34 * U, weight: 900, color: '#FFFFFF', align: 'center', maxW: W0 - 40 * U })
            text(c, x.s('sub') || x.handle, W0 / 2, 272 * U, { size: 20 * U, weight: 600, color: 'rgba(255,255,255,0.7)', align: 'center' })
            links.forEach((l, i) => {
                const at = 0.5 + i * 0.12
                const k = x.k(at, 0.5, backOut(1.6))
                if (k <= 0) return
                const y = 330 * U + i * 120 * U
                const isP = i === pick
                const press = isP ? Math.max(0, Math.sin(c01((x.T - 1.55) / 0.22) * Math.PI)) : 0
                const grow = isP ? x.k(1.7, 0.4, backOut(1.6)) : 0
                c.save()
                c.globalAlpha *= c01(k * 2)
                about(c, W0 / 2, y + 45 * U, lerp(0.8, 1, k) * (1 - press * 0.04))
                rr(c, 30 * U, y, W0 - 60 * U, 90 * U + grow * 22 * U, 22 * U)
                c.fillStyle = '#FFFFFF'
                c.shadowColor = 'rgba(0,0,0,0.25)'
                c.shadowBlur = 16 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                rr(c, 46 * U, y + 22 * U, 46 * U, 46 * U, 12 * U)
                c.fillStyle = pal.accent
                c.fill()
                glyph(c, G[gls[i] ?? ''] ?? 'link', 69 * U, y + 45 * U, 26 * U, '#FFFFFF', { lw: 2.2 })
                text(c, l, 110 * U, y + 45 * U - grow * 10 * U, { size: 26 * U, weight: 800, color: '#17161C', maxW: W0 - 200 * U })
                if (isP && grow > 0) {
                    const v = Math.round(x.n('clicks', 2481) * x.k(1.8, 1.0))
                    text(c, `${v.toLocaleString('en-US')} ${x.s('clickWord')}`, 110 * U, y + 78 * U, { size: 18 * U, weight: 800, color: pal.accent, a: grow })
                }
                glyph(c, 'chevron-right', W0 - 64 * U, y + 45 * U, 26 * U, 'rgba(23,22,28,0.35)')
                c.restore()
            })
            const cur = cursorPath([[0.8, W0 * 0.8, 860 * U], [1.5, W0 * 0.6, 330 * U + pick * 120 * U + 50 * U, true], [2.6, W0 * 0.9, 860 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.8, 0.3) * (1 - x.k(2.3, 0.3)) })
        }
        c.restore()
    }
}

// ── 直播弹幕付费留言 ─────────────────────────────────────────────────

const liveChat: MvArt = {
    id: 'live-chat',
    uses: ['accent', 'accent2', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.2, sfx: 'cash', gain: -12 },
        { at: 1.4, sfx: 'bling', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const chat = x.s('chat').split(/\s*\|\s*/).filter(Boolean)
        const who = x.s('chatters').split(/\s*\|\s*/).filter(Boolean)
        c.save()
        if (stage(x, 760, 620, 0.02) > 0) {
            const W0 = 760 * U
            const H0 = 620 * U
            pane(x, 0, 0, W0, H0, 30 * U)
            const tw = text(c, x.s('title'), 30 * U, 46 * U, { size: 30 * U, weight: 900, color: pal.ink })
            const live = x.s('liveLabel').trim()
            if (live) chip(x, live, 46 * U + tw, 46 * U, { size: 18 * U, dot: '#FFFFFF', bg: pal.bad, fg: '#FFFFFF', weight: 800 })
            chip(x, x.s('watching'), W0 - 30 * U, 46 * U, { size: 20 * U, align: 'right', dot: pal.bad, bg: 'rgba(255,255,255,0.06)', fg: al(pal.ink, 0.7) })
            // 弹幕往上滚
            const rowH = 56 * U
            const scroll = x.t * 3.2
            const paid = x.k(1.2, 0.5, backOut(1.6))
            const pinH = 150 * U
            c.save()
            c.beginPath()
            c.rect(0, 84 * U + pinH * paid, W0, H0 - 84 * U - pinH * paid - 80 * U)
            c.clip()
            for (let i = 0; i < 12; i++) {
                const idx = Math.floor(scroll) + i
                const y = H0 - 110 * U - (i - (scroll % 1)) * rowH
                if (y < 70 * U) continue
                const m = chat[idx % Math.max(1, chat.length)] ?? ''
                const n = who[(idx * 7) % Math.max(1, who.length)] ?? ''
                avatar(x, 46 * U, y, 16 * U, idx, n)
                const nw = text(c, n, 74 * U, y, { size: 22 * U, weight: 800, color: mix(pal.accent2, '#ffffff', 0.35) })
                text(c, m, 86 * U + nw, y, { size: 22 * U, weight: 600, color: al(pal.ink, 0.85), maxW: W0 - 120 * U - nw })
            }
            c.restore()
            // 置顶的付费留言
            if (paid > 0) {
                c.save()
                about(c, W0 / 2, 84 * U, lerp(0.6, 1, paid))
                c.globalAlpha *= c01(paid * 2)
                rr(c, 20 * U, 84 * U, W0 - 40 * U, pinH - 10 * U, 20 * U)
                const g = c.createLinearGradient(0, 84 * U, 0, 84 * U + pinH)
                g.addColorStop(0, mix(pal.accent, '#ffffff', 0.12))
                g.addColorStop(1, mix(pal.accent, '#000000', 0.2))
                c.fillStyle = g
                c.shadowColor = al(pal.accent, 0.6)
                c.shadowBlur = 30 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                avatar(x, 62 * U, 124 * U, 24 * U, 5, x.s('donor'))
                text(c, x.s('donor'), 100 * U, 112 * U, { size: 22 * U, weight: 800, color: 'rgba(255,255,255,0.85)' })
                text(c, x.s('amount'), 100 * U, 140 * U, { size: 30 * U, weight: 900, kind: 'disp', color: '#FFFFFF' })
                chip(x, x.s('pinned'), W0 - 40 * U, 112 * U, { size: 18 * U, align: 'right', icon: 'pin', bg: 'rgba(255,255,255,0.2)', fg: '#FFFFFF' })
                text(c, x.s('paid'), 40 * U, 196 * U, { size: 26 * U, weight: 800, color: '#FFFFFF', maxW: W0 - 80 * U })
                c.restore()
            }
            pane(x, 20 * U, H0 - 70 * U, W0 - 40 * U, 52 * U, 26 * U, { tone: 'flat', shadow: 0 })
            text(c, '说点什么…', 46 * U, H0 - 44 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.4) })
        }
        c.restore()
    }
}

// ── 玻璃订阅卡片 ─────────────────────────────────────────────────────

const newsletterCard: MvArt = {
    id: 'newsletter-card',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'keyboard', gain: -18 },
        { at: 1.7, sfx: 'mouse-click', gain: -12 },
        { at: 1.85, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 780, 300, 0.02) > 0) {
            const W0 = 780 * U
            pane(x, 0, 0, W0, 300 * U, 30 * U)
            markTile(x, 30 * U, 30 * U, 72 * U, { r: 18 * U })
            text(c, x.s('title') || x.brand, 122 * U, 52 * U, { size: 32 * U, weight: 900, color: pal.ink, maxW: W0 - 160 * U })
            const rd = Math.round(x.n('readers', 12400) + (x.T > 1.85 ? 1 : 0))
            const desc = x.s('desc')
            text(c, rd > 0 ? `${rd.toLocaleString('en-US')} ${x.s('readersLabel')}` : desc, 122 * U, 86 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.55), maxW: W0 - 160 * U })
            const email = x.s('email')
            const n = Math.round(email.length * x.k(0.5, 1.0, E.lin))
            pane(x, 30 * U, 150 * U, W0 - 300 * U, 100 * U, 20 * U, { tone: 'flat', shadow: 0 })
            const tw = text(c, email.slice(0, n), 56 * U, 200 * U, { size: 28 * U, weight: 600, kind: 'mono', color: pal.ink })
            if (x.T < 1.6 && Math.floor(x.t * 2.5) % 2 === 0) line(c, 60 * U + tw, 182 * U, 60 * U + tw, 218 * U, pal.accent, 3 * U)
            const done = x.k(1.85, 0.35)
            const press = Math.max(0, Math.sin(c01((x.T - 1.65) / 0.22) * Math.PI))
            button(x, x.s('cta'), W0 - 250 * U, 150 * U, 220 * U, 100 * U, { size: 30 * U, press, done, doneText: x.s('done'), r: 20 * U })
            const cur = cursorPath([[0.8, W0 * 0.9, 360 * U], [1.6, W0 - 140 * U, 210 * U, true], [2.6, W0 - 60 * U, 360 * U]], x.T)
            cursor(x, cur.x, cur.y, { press: cur.press, a: x.k(0.8, 0.3) * (1 - x.k(2.3, 0.3)) })
        }
        c.restore()
    }
}

// ── 手机刷屏停在帖子 ─────────────────────────────────────────────────

const phoneFeed: MvArt = {
    id: 'phone-feed',
    still: 2.8,
    sounds: [
        { at: 0.1, sfx: 'scroll', gain: -14 },
        { at: 1.4, sfx: 'tap', gain: -16 },
        { at: 2.0, sfx: 'tap', gain: -12 },
        { at: 2.1, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 470, 960, 0.02, { dy: 80 }) > 0) {
            const ph = phone(x, 0, 0, 470 * U, 960 * U)
            const s = ph.s
            // 先快速往上刷，最后停在品牌这条帖子上
            const postH = s.h * 0.9
            const stop = E.p4(c01((x.T - 0.1) / 1.4))
            const off = lerp(postH * 3.2, 0, stop)
            for (let i = 0; i < 5; i++) {
                const y = s.y + 60 * U + i * postH - off
                if (y > s.y + s.h || y + postH < s.y) continue
                const mine = i === 0
                postHead(x, s.x + 20 * U, y, s.w - 40 * U, { name: mine ? x.s('name') || x.brand : ['林夏', '小周', '王乐', '苏柚'][i - 1], sub: mine ? x.s('handle') || x.handle : '推荐', mark: mine, seed: i + 3, r: 22 * U })
                const iy = y + 64 * U
                const ih = s.w
                if (mine) screen(x, s.x, iy, s.w, ih, Math.max(1, Math.round(x.n('screen', 1))))
                else {
                    const g = c.createLinearGradient(s.x, iy, s.x + s.w, iy + ih)
                    g.addColorStop(0, ['#3B4C7A', '#6B3A4A', '#2F5A52', '#5A4A2F'][i - 1])
                    g.addColorStop(1, '#141218')
                    c.fillStyle = g
                    c.fillRect(s.x, iy, s.w, ih)
                }
                const liked = mine && x.T > 2.0
                const ay = iy + ih + 34 * U
                c.save()
                if (liked) about(c, s.x + 34 * U, ay, 1 + 0.4 * Math.max(0, Math.sin(c01((x.T - 2.0) / 0.3) * Math.PI)))
                glyph(c, 'heart', s.x + 34 * U, ay, 30 * U, liked ? pal.bad : 'rgba(255,255,255,0.8)', { fill: liked })
                c.restore()
                glyph(c, 'message-circle', s.x + 84 * U, ay, 28 * U, 'rgba(255,255,255,0.8)')
                glyph(c, 'send', s.x + 132 * U, ay, 28 * U, 'rgba(255,255,255,0.8)')
                glyph(c, 'bookmark', s.x + s.w - 34 * U, ay, 28 * U, 'rgba(255,255,255,0.8)')
                if (mine && x.n('likes', 1204) > 0) text(c, `${Math.round(x.n('likes', 1204) + (liked ? 1 : 0)).toLocaleString('en-US')} 次赞`, s.x + 20 * U, ay + 42 * U, { size: 22 * U, weight: 800, color: '#FFFFFF' })
                // 双击：大爱心在图上弹一下
                if (mine) {
                    const hk = c01((x.T - 2.0) / 0.7)
                    if (hk > 0 && hk < 1) {
                        c.save()
                        c.globalAlpha *= hk < 0.7 ? 1 : 1 - (hk - 0.7) / 0.3
                        about(c, s.x + s.w / 2, iy + ih / 2, backOut(2.6)(c01(hk / 0.35)) * (1 + hk * 0.1))
                        glyph(c, 'heart', s.x + s.w / 2, iy + ih / 2, 150 * U, '#FFFFFF', { fill: true })
                        c.restore()
                    }
                }
            }
            ph.done()
        }
        c.restore()
    }
}

/** 点赞那一下：爱心变红 + 一圈小点炸开 */
function likeBurst(x: Mx, cx: number, cy: number, at: number, size: number): boolean {
    const { c, U, pal } = x
    const liked = x.T >= at
    c.save()
    if (liked) about(c, cx, cy, 1 + 0.45 * Math.max(0, Math.sin(c01((x.T - at) / 0.3) * Math.PI)))
    glyph(c, 'heart', cx, cy, size, liked ? pal.bad : al(pal.ink, 0.6), { fill: liked, lw: 2 })
    c.restore()
    const k = c01((x.T - at) / 0.5)
    if (k > 0 && k < 1)
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2
            circ(c, cx + Math.cos(a) * size * lerp(0.5, 1.2, E.expo(k)), cy + Math.sin(a) * size * lerp(0.5, 1.2, E.expo(k)), 3 * U * (1 - k), i % 2 ? pal.bad : pal.accent)
        }
    return liked
}

// ── 玻璃帖子卡片 ─────────────────────────────────────────────────────

const postCard: MvArt = {
    id: 'post-card',
    still: 2.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 1.3, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 780, 330, 0.02) > 0) {
            const W0 = 780 * U
            pane(x, 0, 0, W0, 330 * U, 30 * U)
            postHead(x, 28 * U, 28 * U, W0 - 100 * U, { name: x.s('name') || x.brand, sub: `${x.s('handle') || x.handle} · ${x.s('time')}`, mark: !x.pic('person1'), pic: x.pic('person1'), r: 30 * U })
            text(c, '···', W0 - 30 * U, 50 * U, { size: 30 * U, weight: 900, color: al(pal.ink, 0.5), align: 'right' })
            const s = x.s('text') || '一个人，一台电脑，做完一整条片子。'
            const n = Math.round(Array.from(s).length * x.k(0.3, 0.8, E.lin))
            para(c, Array.from(s).slice(0, n).join(''), 28 * U, 112 * U, W0 - 56 * U, { size: 36 * U, weight: 800, color: pal.ink, lines: 2 })
            const ay = 284 * U
            const liked = likeBurst(x, 46 * U, ay, 1.3, 30 * U)
            const lk = Math.round(lerp(x.n('likesFrom', 1180), x.n('likes', 2400), x.k(1.3, 0.9)))
            text(c, lk.toLocaleString('en-US'), 72 * U, ay, { size: 24 * U, weight: 800, color: liked ? pal.bad : al(pal.ink, 0.6) })
            iconCounts(x, 220 * U, ay, [['message-circle', '144'], ['repeat', '386']], 28 * U)
            glyph(c, 'upload', W0 - 46 * U, ay, 28 * U, al(pal.ink, 0.6))
        }
        c.restore()
    }
}

// ── 帖子表情回应爆发 ─────────────────────────────────────────────────

const REACT = [
    ['thumb-up', '#2B7BFF'],
    ['heart', '#FF3B5C'],
    ['mood-happy', '#FFB020'],
    ['mood-surprised', '#FFB020'],
    ['mood-sad', '#FFB020'],
    ['flame', '#FF6A3D']
] as const
const postReactions: MvArt = {
    id: 'post-reactions',
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'popup', gain: -16 },
        { at: 1.5, sfx: 'pop', gain: -12 },
        { at: 1.7, sfx: 'sparkle', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const media = x.s('media', 'screen') !== 'none'
        const NH = media ? 640 : 380
        c.save()
        if (stage(x, 780, NH, 0.02) > 0) {
            const W0 = 780 * U
            const H0 = NH * U
            pane(x, 0, 0, W0, H0, 30 * U)
            postHead(x, 28 * U, 26 * U, W0, { name: x.s('name') || x.brand, sub: `${x.handle} · ${x.s('time')}`, mark: true, r: 28 * U })
            text(c, x.s('text') || '一个人，一台电脑，做完一整条片子。', 28 * U, 116 * U, { size: 30 * U, weight: 800, color: pal.ink, maxW: W0 - 56 * U })
            if (media) screen(x, 28 * U, 146 * U, W0 - 56 * U, 300 * U, 1, { r: 16 * U })
            const ry = H0 - 130 * U
            const cnt = Math.round(lerp(x.n('countFrom', 1204), x.n('count', 8950), x.k(1.6, 1.0)))
            for (let i = 0; i < 3; i++) {
                circ(c, 44 * U + i * 26 * U, ry, 16 * U, REACT[i][1])
                glyph(c, REACT[i][0], 44 * U + i * 26 * U, ry, 18 * U, '#FFFFFF', { lw: 2.2 })
            }
            text(c, cnt.toLocaleString('en-US'), 130 * U, ry, { size: 24 * U, weight: 800, color: pal.ink })
            text(c, x.s('comments'), W0 - 28 * U, ry, { size: 20 * U, weight: 600, color: al(pal.ink, 0.5), align: 'right' })
            line(c, 28 * U, H0 - 96 * U, W0 - 28 * U, H0 - 96 * U, 'rgba(255,255,255,0.08)', 1.5 * U)
            const picked = x.T > 1.5
            const by = H0 - 50 * U
            const bw = (W0 - 56 * U) / 3
                ;[[picked ? 'heart' : 'thumb-up', picked ? x.s('react') : x.s('likeLabel')], ['message-circle', x.s('commentLabel')], ['share', x.s('shareLabel')]].forEach(([ic, lab], i) => {
                    const col = i === 0 && picked ? REACT[1][1] : al(pal.ink, 0.65)
                    const w = measure(c, lab, { size: 22 * U, weight: 800 }) + 40 * U
                    glyph(c, ic, 28 * U + bw * (i + 0.5) - w / 2 + 12 * U, by, 26 * U, col, { fill: i === 0 && picked })
                    text(c, lab, 28 * U + bw * (i + 0.5) - w / 2 + 34 * U, by, { size: 22 * U, weight: 800, color: col })
                })
            // 长按弹出的表情条
            const tk = x.k(0.9, 0.4, backOut(1.8)) * (1 - x.k(1.6, 0.3))
            if (tk > 0) {
                c.save()
                about(c, 140 * U, by - 70 * U, lerp(0.4, 1, tk))
                c.globalAlpha *= c01(tk * 2)
                pane(x, 28 * U, by - 120 * U, 420 * U, 92 * U, 46 * U, { tone: 'light' })
                REACT.forEach(([ic, col], i) => {
                    const cx = 74 * U + i * 66 * U
                    const hov = i === 1 && x.T > 1.2
                    c.save()
                    about(c, cx, by - 74 * U, hov ? 1.35 : 1)
                    circ(c, cx, by - 74 * U, 26 * U, col)
                    glyph(c, ic, cx, by - 74 * U, 28 * U, '#FFFFFF', { lw: 2.2, fill: ic === 'heart' })
                    c.restore()
                })
                c.restore()
            }
            // 选中之后，表情一路往上飘
            if (picked) {
                const r = x.rand(5)
                for (let i = 0; i < 14; i++) {
                    const t0 = 1.5 + i * 0.06
                    const k = c01((x.T - t0) / 1.2)
                    if (k <= 0 || k >= 1) continue
                    const [ic, col] = REACT[i % REACT.length]
                    const px = 70 * U + r() * 160 * U + Math.sin(k * 6 + i) * 20 * U
                    const py = by - k * (H0 * 0.9)
                    c.save()
                    c.globalAlpha *= 1 - k
                    circ(c, px, py, 20 * U, col)
                    glyph(c, ic, px, py, 22 * U, '#FFFFFF', { fill: ic === 'heart' })
                    c.restore()
                }
            }
        }
        c.restore()
    }
}

// ── 帖子配收入卡片 ───────────────────────────────────────────────────

const postRevenue: MvArt = {
    id: 'post-revenue-chip',
    uses: ['brand', 'handle', 'accent', 'accent2', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'swipe-text', gain: -16 },
        { at: 1.3, sfx: 'cash', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 800, 560, 0.02) > 0) {
            const W0 = 720 * U
            pane(x, 0, 0, W0, 300 * U, 28 * U, { tone: 'light' })
            postHead(x, 28 * U, 26 * U, W0, { name: x.s('name') || x.brand, sub: `${x.handle} · ${x.s('time')}`, mark: !x.pic('person1'), pic: x.pic('person1'), r: 28 * U, dark: false })
            const s = x.s('text')
            const ph = x.s('phrase')
            // 高亮：画在要高亮的那段字下面
            const hk = x.k(0.9, 0.5, E.p2io)
            const lines = para(c, s, 28 * U, 110 * U, W0 - 56 * U, { size: 32 * U, weight: 800, color: '#17161C', lines: 3, a: 0 })
            void lines
            if (ph && s.includes(ph) && hk > 0) {
                // 简化：按字宽估算高亮位置（单行内）
                const before = s.slice(0, s.indexOf(ph))
                const bw0 = measure(c, before, { size: 32 * U, weight: 800 })
                const pw = measure(c, ph, { size: 32 * U, weight: 800 })
                const maxW = W0 - 56 * U
                const row = Math.floor(bw0 / maxW)
                const hx = 28 * U + (bw0 % maxW)
                const hy = 110 * U + row * 32 * U * 1.32
                rr(c, hx - 4 * U, hy + 2 * U, Math.min(pw, maxW - (hx - 28 * U)) * hk + 8 * U, 38 * U, 6 * U)
                c.fillStyle = al(pal.accent2, 0.3)
                c.fill()
            }
            para(c, s, 28 * U, 110 * U, W0 - 56 * U, { size: 32 * U, weight: 800, color: '#17161C', lines: 3 })
            iconCounts(x, 28 * U, 264 * U, [['heart', '214'], ['message-circle', '38']], 24 * U, 'rgba(23,22,28,0.5)')
            // 收入卡从帖子底下滑出来
            const ck = x.k(1.1, 0.6, backOut(1.4))
            if (ck > 0) {
                c.save()
                c.translate(80 * U, 300 * U - 30 * U + (1 - ck) * -60 * U)
                c.globalAlpha *= c01(ck * 2)
                pane(x, 0, 0, 640 * U, 220 * U, 26 * U, { tone: 'light' })
                text(c, x.s('label'), 30 * U, 44 * U, { size: 22 * U, weight: 700, color: 'rgba(23,22,28,0.55)' })
                text(c, x.s('period'), 610 * U, 44 * U, { size: 20 * U, weight: 600, color: 'rgba(23,22,28,0.45)', align: 'right' })
                const v = x.s('prefix', '¥') + Math.round(x.n('amount', 1240) * x.k(1.3, 1.0)).toLocaleString('en-US')
                const vw = text(c, v, 30 * U, 120 * U, { size: 76 * U, weight: 900, kind: 'disp', color: '#17161C' })
                const chg = x.s('change')
                if (chg) chip(x, chg, 50 * U + vw, 120 * U, { size: 22 * U, icon: 'arrow-up', bg: 'rgba(22,184,98,0.14)', fg: '#16B862', a: x.k(2.0, 0.4) })
                const pts = [0, 0.15, 0.1, 0.35, 0.3, 0.55, 0.62, 0.9].map((v2, i) => [30 * U + i * 80 * U, 196 * U - v2 * 40 * U] as [number, number])
                c.beginPath()
                pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
                c.strokeStyle = '#16B862'
                c.lineWidth = 4 * U
                c.stroke()
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 主页九宫格填满 ───────────────────────────────────────────────────

const profileGrid: MvArt = {
    id: 'profile-grid',
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.4, sfx: 'tick', gain: -20 },
        { at: 1.8, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 600, 820, 0.02, { dy: 60 }) > 0) {
            const W0 = 600 * U
            pane(x, 0, 0, W0, 820 * U, 30 * U, { tone: 'light' })
            postHead(x, 24 * U, 22 * U, W0, { name: x.s('name') || x.brand, sub: x.s('sub') || x.handle, mark: true, r: 26 * U, dark: false })
                ;['layout-grid', 'player-play', 'user-square'].forEach((ic, i) => glyph(c, ic, W0 * (i + 0.5) / 3, 112 * U, 26 * U, i === 0 ? '#17161C' : 'rgba(23,22,28,0.35)'))
            line(c, 0, 140 * U, W0, 140 * U, 'rgba(23,22,28,0.08)', 1.5 * U)
            const pin = Math.max(0, Math.min(2, Math.round(x.n('pin', 1)) - 1))
            const cs = (W0 - 8 * U) / 3
            for (let i = 0; i < 9; i++) {
                const col = i % 3
                const row = Math.floor(i / 3)
                const at = 0.35 + i * 0.12
                const k = x.k(at, 0.35, E.expo)
                if (k <= 0) continue
                const gx = 2 * U + col * (cs + 2 * U)
                const gy = 146 * U + row * (cs + 2 * U)
                const isPin = i === pin
                const lift = isPin ? x.k(1.8, 0.5, backOut(1.8)) : 0
                c.save()
                c.globalAlpha *= k
                about(c, gx + cs / 2, gy + cs / 2, lerp(0.8, 1, k) * (1 + 0.1 * lift))
                if (lift > 0) {
                    c.shadowColor = 'rgba(0,0,0,0.5)'
                    c.shadowBlur = 30 * U * lift
                    c.fillStyle = '#000'
                    c.fillRect(gx, gy, cs, cs)
                    c.shadowColor = 'rgba(0,0,0,0)'
                }
                if (i === 4) {
                    rr(c, gx, gy, cs, cs, 0)
                    c.fillStyle = mix(pal.accent, pal.accent2, 0.5)
                    c.fill()
                    markTile(x, gx + cs / 2 - cs * 0.22, gy + cs / 2 - cs * 0.22, cs * 0.44, { r: cs * 0.1 })
                } else if (i % 3 === 1) avatarTile(x, gx, gy, cs, i)
                else screen(x, gx, gy, cs, cs, (i % 2) + 1)
                if (isPin && lift > 0) chip(x, x.s('pinLabel'), gx + 10 * U, gy + 24 * U, { size: 16 * U, icon: 'pin', bg: 'rgba(0,0,0,0.6)', fg: '#FFFFFF', a: lift })
                c.restore()
            }
        }
        c.restore()
    }
}
/** 一格人物照（没给照片就是渐变剪影） */
function avatarTile(x: Mx, gx: number, gy: number, s: number, seed: number): void {
    const { c, pal } = x
    const pic = x.pic(seed % 2 ? 'person1' : 'person2')
    c.save()
    c.beginPath()
    c.rect(gx, gy, s, s)
    c.clip()
    if (pic) {
        const sc = Math.max(s / pic.width, s / pic.height)
        c.drawImage(pic.image, gx + (s - pic.width * sc) / 2, gy + (s - pic.height * sc) * 0.25, pic.width * sc, pic.height * sc)
    } else {
        const g = c.createLinearGradient(gx, gy, gx, gy + s)
        g.addColorStop(0, '#3A2A28')
        g.addColorStop(1, '#141218')
        c.fillStyle = g
        c.fillRect(gx, gy, s, s)
        const pg = c.createLinearGradient(gx, gy + s * 0.2, gx, gy + s)
        pg.addColorStop(0, pal.accent)
        pg.addColorStop(1, pal.accent2)
        c.fillStyle = pg
        c.beginPath()
        c.arc(gx + s / 2, gy + s * 0.42, s * 0.18, 0, Math.PI * 2)
        c.fill()
        c.beginPath()
        c.ellipse(gx + s / 2, gy + s * 1.02, s * 0.36, s * 0.36, 0, 0, Math.PI * 2)
        c.fill()
    }
    c.restore()
}

// ── 主页粉丝数滚动 ───────────────────────────────────────────────────

const profileStats: MvArt = {
    id: 'profile-stats-header',
    uses: ['brand', 'handle', 'accent', 'accent2', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.7, sfx: 'number-roll', gain: -16 },
        { at: 2.0, sfx: 'level-up-magic', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 700, 500, 0.02) > 0) {
            const W0 = 700 * U
            pane(x, 0, 0, W0, 500 * U, 30 * U, { tone: 'light' })
            coverBand(x, 0, 0, W0, 140 * U, 30 * U)
            const pic = x.pic('person1')
            if (pic) avatar(x, 100 * U, 150 * U, 66 * U, 1, '', { pic, ring: '#FFFFFF', ringW: 6 * U })
            else {
                circ(c, 100 * U, 150 * U, 72 * U, '#FFFFFF')
                markTile(x, 34 * U, 84 * U, 132 * U, { r: 66 * U })
            }
            const nw = text(c, x.s('name') || x.brand, 34 * U, 262 * U, { size: 36 * U, weight: 900, color: '#17161C' })
            circ(c, 34 * U + nw + 16 * U, 262 * U, 9 * U, pal.accent)
            text(c, x.s('bio') || x.handle, 34 * U, 300 * U, { size: 22 * U, weight: 600, color: 'rgba(23,22,28,0.55)', maxW: W0 - 60 * U })
            const labs = x.list('labels')
            const fk = x.k(0.7, 1.4, E.p3io)
            const f = Math.round(lerp(x.n('followersFrom', 9874), x.n('followers', 10312), fk))
            const vals = [String(Math.round(x.n('posts', 412))), f.toLocaleString('en-US'), String(Math.round(x.n('following', 186)))]
            const cw = (W0 - 68 * U) / 3
            vals.forEach((v, i) => {
                const cx = 34 * U + cw * (i + 0.5)
                const hot = i === 1 && x.T > 2.0
                c.save()
                if (hot) about(c, cx, 400 * U, 1 + 0.12 * Math.max(0, Math.sin(c01((x.T - 2.0) / 0.3) * Math.PI)))
                text(c, v, cx, 400 * U, { size: 44 * U, weight: 900, kind: 'disp', color: i === 1 && fk > 0 ? '#16B862' : '#17161C', align: 'center' })
                c.restore()
                text(c, labs[i] ?? '', cx, 446 * U, { size: 20 * U, weight: 700, color: 'rgba(23,22,28,0.5)', align: 'center' })
            })
            const dk = x.k(2.0, 0.4, backOut(2.4))
            if (dk > 0) chip(x, `+${Math.round(x.n('followers', 10312) - x.n('followersFrom', 9874))}`, 34 * U + cw * 1.5, 352 * U, { size: 18 * U, align: 'center', icon: 'arrow-up', bg: '#16B862', fg: '#FFFFFF', a: dk })
        }
        c.restore()
    }
}

// ── 引用转发帖子 ─────────────────────────────────────────────────────

const quotePost: MvArt = {
    id: 'quote-post',
    still: 3.2,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.6, sfx: 'tap', gain: -14 },
        { at: 1.2, sfx: 'keyboard', gain: -16 },
        { at: 2.6, sfx: 'send', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 780, 470, 0.02) > 0) {
            const W0 = 780 * U
            const comp = x.k(1.0, 0.5, E.p3io)
            // 原帖：先单独出现，选「引用」后缩进新帖里
            const oy = lerp(40 * U, 170 * U, comp)
            const ox = lerp(0, 28 * U, comp)
            const ow = lerp(W0, W0 - 56 * U, comp)
            if (comp > 0) {
                pane(x, 0, 0, W0, 470 * U, 30 * U, { a: comp })
                postHead(x, 28 * U, 26 * U, W0 - 200 * U, { name: x.s('name') || x.brand, sub: x.handle, mark: true, r: 28 * U })
                const s = x.s('text')
                const n = Math.round(Array.from(s).length * x.k(1.2, 1.0, E.lin))
                text(c, Array.from(s).slice(0, n).join(''), 28 * U, 130 * U, { size: 32 * U, weight: 800, color: pal.ink, maxW: W0 - 56 * U })
                const done = x.k(2.6, 0.35)
                const press = Math.max(0, Math.sin(c01((x.T - 2.45) / 0.2) * Math.PI))
                button(x, x.s('postLabel'), W0 - 180 * U, 32 * U, 150 * U, 56 * U, { size: 22 * U, press, done, doneText: x.s('postedLabel') })
            }
            c.save()
            pane(x, ox, oy, ow, 230 * U, 22 * U, { tone: comp > 0.5 ? 'flat' : 'surface', shadow: 1 - comp })
            postHead(x, ox + 24 * U, oy + 22 * U, ow - 60 * U, { name: x.s('origName'), sub: `${x.s('origHandle')} · ${x.s('time')}`, seed: 2, r: 24 * U })
            text(c, x.s('origText'), ox + 24 * U, oy + 122 * U, { size: 28 * U, weight: 700, color: pal.ink, maxW: ow - 48 * U })
            iconCounts(x, ox + 24 * U, oy + 190 * U, [['message-circle', '48'], ['repeat', '126'], ['heart', '1200']], 22 * U)
            c.restore()
            // 转发菜单
            const mk = x.k(0.45, 0.3, backOut(1.6)) * (1 - x.k(0.95, 0.2))
            if (mk > 0) {
                c.save()
                about(c, 140 * U, oy + 230 * U, lerp(0.6, 1, mk))
                c.globalAlpha *= c01(mk * 2)
                pane(x, 40 * U, oy + 200 * U, 230 * U, 140 * U, 18 * U, { tone: 'ink' })
                text(c, x.s('repostLabel'), 100 * U, oy + 240 * U, { size: 24 * U, weight: 800, color: pal.ink })
                glyph(c, 'repeat', 70 * U, oy + 240 * U, 24 * U, pal.ink)
                rr(c, 50 * U, oy + 274 * U, 210 * U, 52 * U, 12 * U)
                c.fillStyle = al(pal.accent, x.T > 0.7 ? 0.3 : 0)
                c.fill()
                glyph(c, 'pencil', 70 * U, oy + 300 * U, 24 * U, pal.ink)
                text(c, x.s('quoteLabel'), 100 * U, oy + 300 * U, { size: 24 * U, weight: 800, color: pal.ink })
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 短视频数据面板 ───────────────────────────────────────────────────

const reelInsights: MvArt = {
    id: 'reel-insights',
    uses: ['accent', 'accent2', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-up', gain: -16 },
        { at: 0.6, sfx: 'number-roll', gain: -16 },
        { at: 2.0, sfx: 'ding', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 470, 960, 0.02, { dy: 80 }) > 0) {
            const ph = phone(x, 0, 0, 470 * U, 960 * U)
            const s = ph.s
            const up = x.k(0.5, 0.7, E.p3io)
            screen(x, s.x, s.y, s.w, s.h * lerp(1, 0.32, up), Math.max(1, Math.round(x.n('screen', 1))))
            // 数据面板从下面拉上来
            const py = s.y + s.h * lerp(1, 0.3, up)
            rr(c, s.x, py, s.w, s.h, 30 * U)
            c.fillStyle = '#16151B'
            c.fill()
            const p = 20 * U
            glyph(c, 'chart-bar', s.x + p + 12 * U, py + 40 * U, 24 * U, '#FFFFFF')
            text(c, x.s('title'), s.x + p + 36 * U, py + 40 * U, { size: 22 * U, weight: 800, color: '#FFFFFF' })
            pane(x, s.x + p, py + 72 * U, s.w - p * 2, 120 * U, 18 * U, { tone: 'flat', shadow: 0 })
            text(c, x.s('playsLabel'), s.x + p * 2, py + 104 * U, { size: 18 * U, weight: 700, color: 'rgba(255,255,255,0.55)' })
            const nk = x.k(0.6, 1.4, E.expo)
            text(c, wan(x.n('plays', 284000) * nk), s.x + p * 2, py + 152 * U, { size: 52 * U, weight: 900, kind: 'disp', color: '#FFFFFF' })
            const labs = x.list('labels')
            const vals = ['likes', 'comments', 'shares', 'saves'].map((k) => x.n(k, 0))
            const lift = Math.round(x.n('lift', 3)) - 1
            const cw = (s.w - p * 3) / 2
            vals.forEach((v, i) => {
                const gx = s.x + p + (i % 2) * (cw + p)
                const gy = py + 210 * U + Math.floor(i / 2) * 130 * U
                const hot = i === lift
                const lk = hot ? x.k(2.0, 0.5, backOut(1.8)) : 0
                c.save()
                about(c, gx + cw / 2, gy + 55 * U, 1 + 0.06 * lk)
                c.translate(0, -10 * U * lk)
                pane(x, gx, gy, cw, 110 * U, 16 * U, { tone: 'flat', shadow: lk, rim: lk })
                glyph(c, ['heart', 'message-circle', 'send', 'bookmark'][i], gx + 26 * U, gy + 30 * U, 20 * U, hot && lk > 0 ? pal.accent : 'rgba(255,255,255,0.6)')
                text(c, wan(v * nk), gx + 16 * U, gy + 68 * U, { size: 32 * U, weight: 900, kind: 'disp', color: '#FFFFFF' })
                text(c, labs[i] ?? '', gx + 16 * U, gy + 94 * U, { size: 16 * U, weight: 700, color: 'rgba(255,255,255,0.5)' })
                const gain = x.s('gain')
                if (hot && gain && lk > 0) chip(x, gain, gx + cw - 10 * U, gy + 30 * U, { size: 15 * U, align: 'right', icon: 'arrow-up', bg: pal.ok, fg: '#FFFFFF', a: lk })
                c.restore()
            })
            ph.done()
        }
        c.restore()
    }
}

// ── 玻璃评分卡片 ─────────────────────────────────────────────────────

/** 五颗星，填到 v（0..5） */
function stars(x: Mx, px: number, py: number, size: number, v: number, color = '#FFB020'): void {
    const { c } = x
    for (let i = 0; i < 5; i++) {
        const cx = px + i * size * 1.15 + size / 2
        glyph(c, 'star', cx, py, size, 'rgba(255,255,255,0.25)', { fill: true })
        const f = c01(v - i)
        if (f > 0) {
            c.save()
            c.beginPath()
            c.rect(cx - size / 2, py - size / 2, size * f, size)
            c.clip()
            glyph(c, 'star', cx, py, size, color, { fill: true })
            c.restore()
        }
    }
}
const reviewStars: MvArt = {
    id: 'review-stars',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.5, sfx: 'tick', gain: -18 },
        { at: 1.4, sfx: 'sparkle', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 760, 380, 0.02) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 380 * U, 30 * U, { halo: x.k(1.4, 0.5) * 0.4 })
            markTile(x, 28 * U, 28 * U, 64 * U, { r: 16 * U })
            text(c, x.brand, 110 * U, 48 * U, { size: 28 * U, weight: 900, color: pal.ink })
            text(c, x.s('category'), 110 * U, 80 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.5) })
            const r = x.n('rating', 4.9)
            const v = r * x.k(0.4, 1.1, E.p2io)
            const pk = x.T > 1.4 ? 1 + 0.1 * Math.max(0, Math.sin(c01((x.T - 1.4) / 0.3) * Math.PI)) : 1
            c.save()
            about(c, 28 * U, 168 * U, pk)
            text(c, v.toFixed(1), 28 * U, 168 * U, { size: 96 * U, weight: 900, kind: 'disp', color: x.T > 1.4 ? '#FFB020' : pal.ink })
            c.restore()
            stars(x, 210 * U, 150 * U, 44 * U, v)
            text(c, x.s('ratings'), 212 * U, 196 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.5) })
            const qk = x.k(1.6, 0.5)
            if (qk > 0) {
                c.save()
                c.globalAlpha *= qk
                line(c, 28 * U, 236 * U, W0 - 28 * U, 236 * U, 'rgba(255,255,255,0.08)', 1.5 * U)
                text(c, '“', 28 * U, 286 * U, { size: 54 * U, weight: 900, color: pal.accent })
                text(c, x.s('quote'), 64 * U, 280 * U, { size: 28 * U, weight: 800, color: pal.ink, maxW: W0 - 100 * U })
                avatar(x, 46 * U, 336 * U, 16 * U, 3, x.s('reviewer'))
                text(c, x.s('reviewer'), 72 * U, 336 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.7) })
                stars(x, 150 * U, 336 * U, 16 * U, 5)
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 分享面板点选 ─────────────────────────────────────────────────────

const shareSheet: MvArt = {
    id: 'share-sheet',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.05, sfx: 'whoosh-up', gain: -16 },
        { at: 1.2, sfx: 'mouse-click', gain: -12 },
        { at: 1.4, sfx: 'success', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const apps = x.list('apps').slice(0, 3)
        const acts = x.list('actions').slice(0, 2)
        c.save()
        if (stage(x, 760, 520, 0.02, { dy: 80 }) > 0) {
            const W0 = 760 * U
            pane(x, 0, 0, W0, 440 * U, 34 * U)
            screen(x, 28 * U, 28 * U, 90 * U, 90 * U, Math.max(1, Math.round(x.n('screen', 1))), { r: 16 * U })
            text(c, x.s('title') || x.brand, 136 * U, 56 * U, { size: 28 * U, weight: 900, color: pal.ink, maxW: W0 - 240 * U })
            text(c, x.s('sub') || 'example.com', 136 * U, 92 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.5) })
            circ(c, W0 - 50 * U, 50 * U, 20 * U, 'rgba(255,255,255,0.1)')
            glyph(c, 'x', W0 - 50 * U, 50 * U, 18 * U, al(pal.ink, 0.7))
            const cols = ['#2BD67B', '#2B7BFF', '', '#FFB020']
            const icons = ['message', 'mail', '', 'notes']
            const names = [apps[0] ?? '短信', apps[1] ?? '邮件', x.s('name') || x.brand, apps[2] ?? '备忘录']
            const tap = x.k(1.2, 0.3)
            names.forEach((n, i) => {
                const cx = W0 * (i + 0.5) / 4
                const k = x.k(0.3 + i * 0.08, 0.5, backOut(2))
                if (k <= 0) return
                c.save()
                about(c, cx, 210 * U, lerp(0.5, 1, k) * (i === 2 ? 1 - 0.08 * Math.max(0, Math.sin(c01((x.T - 1.15) / 0.2) * Math.PI)) : 1))
                c.globalAlpha *= c01(k * 2)
                if (i === 2) markTile(x, cx - 50 * U, 160 * U, 100 * U, { r: 24 * U })
                else {
                    rr(c, cx - 50 * U, 160 * U, 100 * U, 100 * U, 24 * U)
                    c.fillStyle = cols[i]
                    c.fill()
                    glyph(c, icons[i], cx, 210 * U, 50 * U, '#FFFFFF', { lw: 2.2 })
                }
                if (i === 2 && tap > 0) okBadgeSmall(x, cx + 42 * U, 168 * U, 18 * U, tap)
                text(c, n, cx, 290 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.75), align: 'center', maxW: W0 / 4 - 10 * U })
                c.restore()
            })
            acts.forEach((a, i) => {
                line(c, 28 * U, 330 * U + i * 56 * U, W0 - 28 * U, 330 * U + i * 56 * U, 'rgba(255,255,255,0.07)', 1.5 * U)
                glyph(c, i ? 'clock' : 'link', 50 * U, 358 * U + i * 56 * U, 22 * U, al(pal.ink, 0.6))
                text(c, a, 80 * U, 358 * U + i * 56 * U, { size: 22 * U, weight: 700, color: pal.ink })
            })
            const dk = x.k(1.4, 0.4, backOut(2))
            if (dk > 0) chip(x, x.s('done'), W0 / 2, 480 * U, { size: 24 * U, align: 'center', icon: 'check', bg: pal.ok, fg: '#FFFFFF', a: dk })
        }
        c.restore()
    }
}
function okBadgeSmall(x: Mx, cx: number, cy: number, r: number, k: number): void {
    const { c, pal } = x
    c.save()
    about(c, cx, cy, backOut(2.4)(c01(k)))
    circ(c, cx, cy, r, pal.ok)
    check(c, cx, cy + r * 0.05, r, c01(k * 1.5), '#FFFFFF', r * 0.22)
    c.restore()
}

// ── 团队群消息刷屏 ───────────────────────────────────────────────────

const slackMessage: MvArt = {
    id: 'slack-message',
    uses: ['accent', 'accent2', 'look'],
    still: 3.4,
    sounds: [
        { at: 0.05, sfx: 'pop', gain: -16 },
        { at: 0.7, sfx: 'message-in', gain: -12 },
        { at: 1.4, sfx: 'pop', gain: -18 },
        { at: 1.8, sfx: 'pop', gain: -18 },
        { at: 2.6, sfx: 'notify-soft', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 780, 520, 0.02) > 0) {
            const W0 = 780 * U
            pane(x, 0, 0, W0, 520 * U, 28 * U)
            text(c, `# ${x.s('channel')}`, 28 * U, 44 * U, { size: 28 * U, weight: 900, color: pal.ink })
            const mem = x.s('members')
            if (mem) {
                for (let i = 0; i < 3; i++) avatar(x, W0 - 120 * U + i * 22 * U, 44 * U, 16 * U, i + 2, '', { ring: pal.surface, ringW: 2 * U })
                text(c, mem, W0 - 28 * U, 44 * U, { size: 20 * U, weight: 700, color: al(pal.ink, 0.6), align: 'right' })
            }
            line(c, 0, 82 * U, W0, 82 * U, 'rgba(255,255,255,0.07)', 1.5 * U)
            const en = x.s('earlierName')
            if (en) {
                avatar(x, 52 * U, 132 * U, 24 * U, 6, en)
                text(c, en, 90 * U, 118 * U, { size: 22 * U, weight: 800, color: al(pal.ink, 0.6) })
                text(c, x.s('earlier'), 90 * U, 148 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.45), maxW: W0 - 120 * U })
            }
            const mk = x.k(0.7, 0.5, backOut(1.4))
            if (mk > 0) {
                c.save()
                c.globalAlpha *= c01(mk * 2)
                c.translate(0, (1 - mk) * 40 * U)
                rr(c, 14 * U, 186 * U, W0 - 28 * U, 300 * U, 18 * U)
                c.fillStyle = al(pal.accent2, 0.1 * (1 - x.k(2.0, 1)))
                c.fill()
                avatar(x, 52 * U, 228 * U, 26 * U, 1, x.s('sender'))
                const nw = text(c, x.s('sender'), 92 * U, 214 * U, { size: 24 * U, weight: 900, color: pal.ink })
                text(c, x.s('time'), 104 * U + nw, 214 * U, { size: 18 * U, weight: 600, color: al(pal.ink, 0.45) })
                text(c, x.s('message'), 92 * U, 252 * U, { size: 30 * U, weight: 800, color: pal.ink, maxW: W0 - 120 * U })
                // 表情回应：一个个蹦出来，数字往上涨
                const counts = x.list('counts').map(Number)
                const ems: Array<[string, string]> = [['flame', '#FF6A3D'], ['heart', '#FF3B5C'], ['square-check', '#2BD67B'], ['star', '#FFB020']]
                let ex = 92 * U
                ems.forEach(([ic, col], i) => {
                    const k = x.k(1.3 + i * 0.25, 0.4, backOut(2.4))
                    if (k <= 0) return
                    const v = Math.round((counts[i] ?? 0) * x.k(1.3 + i * 0.25, 1.4))
                    c.save()
                    about(c, ex + 50 * U, 314 * U, lerp(0.3, 1, k))
                    const w = chip(x, String(v), ex, 314 * U, { size: 22 * U, icon: ic, bg: i === 0 ? al(pal.accent, 0.2) : 'rgba(255,255,255,0.08)', border: i === 0 ? al(pal.accent, 0.6) : undefined, fg: pal.ink, a: c01(k * 2) })
                    void col
                    c.restore()
                    ex += w + 10 * U
                })
                const rk = x.k(2.6, 0.4)
                if (rk > 0) {
                    for (let i = 0; i < 3; i++) avatar(x, 108 * U + i * 24 * U, 380 * U, 14 * U, i + 3, '', { a: rk })
                    text(c, `${x.s('replies')} ${x.s('repliesWord')}`, 180 * U, 380 * U, { size: 22 * U, weight: 800, color: pal.accent2, a: rk })
                    text(c, x.s('last'), 330 * U, 380 * U, { size: 20 * U, weight: 600, color: al(pal.ink, 0.45), a: rk })
                }
                c.restore()
            }
        }
        c.restore()
    }
}

// ── 人物贴纸标注 ─────────────────────────────────────────────────────

const stickerCutout: MvArt = {
    id: 'sticker-cutout',
    uses: ['accent', 'accent2', ['look', [{ key: 'bg', is: ['look'] }]]],
    still: 1.6,
    sounds: [
        { at: 0.05, sfx: 'snap', gain: -12 },
        { at: 0.6, sfx: 'pop', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const right = x.s('side', 'left') === 'right'
        c.save()
        if (stage(x, 600, 640, 0.02, { from: 0.5, rot: right ? 0.3 : -0.3, dur: 0.45, ax: right ? 1 : 0 }) > 0) {
            const pic = x.pic('image') ?? x.pic('person1')
            const sx = right ? 260 * U : 40 * U
            const sy = 180 * U
            const sw = 300 * U
            const sh = 420 * U
            // 白边贴纸：先画白色描边轮廓，再画人
            c.save()
            c.translate(sx + sw / 2, sy + sh / 2)
            c.rotate(right ? 0.06 : -0.06)
            c.translate(-(sx + sw / 2), -(sy + sh / 2))
            c.shadowColor = 'rgba(0,0,0,0.35)'
            c.shadowBlur = 24 * U
            c.shadowOffsetY = 10 * U
            if (pic) {
                rr(c, sx - 12 * U, sy - 12 * U, sw + 24 * U, sh + 24 * U, 30 * U)
                c.fillStyle = '#FFFFFF'
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                c.save()
                rr(c, sx, sy, sw, sh, 22 * U)
                c.clip()
                const s = Math.max(sw / pic.width, sh / pic.height)
                c.drawImage(pic.image, sx + (sw - pic.width * s) / 2, sy + (sh - pic.height * s) * 0.2, pic.width * s, pic.height * s)
                c.restore()
            } else {
                c.fillStyle = '#FFFFFF'
                c.beginPath()
                c.arc(sx + sw / 2, sy + sh * 0.3, sw * 0.27, 0, Math.PI * 2)
                c.fill()
                c.beginPath()
                c.ellipse(sx + sw / 2, sy + sh * 0.86, sw * 0.52, sh * 0.3, 0, Math.PI, Math.PI * 2)
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                const g = c.createLinearGradient(sx, sy, sx, sy + sh)
                g.addColorStop(0, pal.accent)
                g.addColorStop(1, pal.accent2)
                c.fillStyle = g
                c.beginPath()
                c.arc(sx + sw / 2, sy + sh * 0.3, sw * 0.23, 0, Math.PI * 2)
                c.fill()
                c.beginPath()
                c.ellipse(sx + sw / 2, sy + sh * 0.86, sw * 0.46, sh * 0.26, 0, Math.PI, Math.PI * 2)
                c.fill()
            }
            // 一条胶带
            c.save()
            c.translate(sx + sw * 0.25, sy - 6 * U)
            c.rotate(-0.25)
            c.fillStyle = 'rgba(245,230,190,0.85)'
            c.fillRect(-60 * U, -16 * U, 120 * U, 32 * U)
            c.restore()
            c.restore()
            // 标签 + 手绘箭头
            const lk = x.k(0.55, 0.45, backOut(2.2))
            if (lk > 0) {
                const lx = right ? 140 * U : 420 * U
                const ly = 90 * U
                c.save()
                about(c, lx, ly, lerp(0.3, 1, lk), right ? 0.08 : -0.08)
                c.globalAlpha *= c01(lk * 2)
                chip(x, x.s('label'), lx, ly, { size: 40 * U, align: 'center', bg: '#FFFFFF', fg: '#17161C', h: 80 * U })
                c.restore()
                const ak = x.k(0.75, 0.4, E.p2io)
                const ax0 = lx + (right ? 40 : -40) * U
                const pts: Array<[number, number]> = []
                for (let i = 0; i <= 20; i++) {
                    const t = (i / 20) * ak
                    pts.push([lerp(ax0, sx + sw * (right ? 0.15 : 0.85), t) + Math.sin(t * Math.PI) * (right ? -40 : 40) * U, lerp(ly + 50 * U, sy + 30 * U, t)])
                }
                c.beginPath()
                pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
                c.strokeStyle = '#FFFFFF'
                c.lineWidth = 6 * U
                c.lineCap = 'round'
                c.stroke()
                if (ak > 0.95) {
                    const [ex, ey] = pts[pts.length - 1]
                    line(c, ex, ey, ex - 22 * U, ey - 14 * U, '#FFFFFF', 6 * U)
                    line(c, ex, ey, ex + (right ? -6 : 6) * U, ey - 26 * U, '#FFFFFF', 6 * U)
                }
            }
        }
        c.restore()
    }
}

// ── 快拍投票贴纸 ─────────────────────────────────────────────────────

/** 快拍顶部：分段进度条 + 头像 + 名字 + 时间 */
function storyTop(x: Mx, s: { x: number; y: number; w: number }, segs: number, cur: number, k: number, name: string, ago: string): void {
    const { c, U } = x
    const sw = (s.w - 40 * U - (segs - 1) * 6 * U) / segs
    for (let i = 0; i < segs; i++) {
        const bx = s.x + 20 * U + i * (sw + 6 * U)
        rr(c, bx, s.y + 18 * U, sw, 5 * U, 3 * U)
        c.fillStyle = 'rgba(255,255,255,0.35)'
        c.fill()
        const f = i < cur ? 1 : i === cur ? c01(k) : 0
        if (f > 0) {
            rr(c, bx, s.y + 18 * U, sw * f, 5 * U, 3 * U)
            c.fillStyle = '#FFFFFF'
            c.fill()
        }
    }
    markTile(x, s.x + 20 * U, s.y + 40 * U, 44 * U, { r: 22 * U })
    const nw = text(c, name, s.x + 74 * U, s.y + 62 * U, { size: 20 * U, weight: 800, color: '#FFFFFF' })
    text(c, ago, s.x + 84 * U + nw, s.y + 62 * U, { size: 18 * U, weight: 600, color: 'rgba(255,255,255,0.7)' })
}
const storyFrame: MvArt = {
    id: 'story-frame',
    still: 3.0,
    sounds: [
        { at: 0.05, sfx: 'whoosh-up', gain: -16 },
        { at: 0.6, sfx: 'pop', gain: -16 },
        { at: 1.6, sfx: 'tap', gain: -12 },
        { at: 1.7, sfx: 'data', gain: -18 },
        { at: 3.6, sfx: 'swipe', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        c.save()
        if (stage(x, 470, 960, 0.02, { dy: 80 }) > 0) {
            const ph = phone(x, 0, 0, 470 * U, 960 * U)
            const s = ph.s
            const nx = x.k(3.6, 0.5, E.p3io)
            c.save()
            c.translate(-s.w * nx, 0)
            screen(x, s.x, s.y, s.w, s.h, Math.max(1, Math.round(x.n('screen', 1))), { focusY: 0.2 })
            const g = c.createLinearGradient(0, s.y, 0, s.y + s.h)
            g.addColorStop(0, 'rgba(0,0,0,0.45)')
            g.addColorStop(0.25, 'rgba(0,0,0,0)')
            c.fillStyle = g
            c.fillRect(s.x, s.y, s.w, s.h)
            // 投票贴纸
            const pk = x.k(0.6, 0.5, backOut(1.8))
            if (pk > 0) {
                const bw = s.w * 0.8
                const bx = s.x + (s.w - bw) / 2
                const by = s.y + s.h * 0.5
                c.save()
                about(c, bx + bw / 2, by + 100 * U, lerp(0.4, 1, pk), -0.05 * (1 - pk))
                c.globalAlpha *= c01(pk * 2)
                rr(c, bx, by, bw, 220 * U, 26 * U)
                c.fillStyle = '#FFFFFF'
                c.shadowColor = 'rgba(0,0,0,0.35)'
                c.shadowBlur = 30 * U
                c.fill()
                c.shadowColor = 'rgba(0,0,0,0)'
                text(c, x.s('question'), bx + bw / 2, by + 44 * U, { size: 30 * U, weight: 900, color: '#17161C', align: 'center', maxW: bw - 30 * U })
                const vk = x.k(1.7, 0.7, E.p3io)
                const split = Math.max(0, Math.min(100, x.n('split', 78)))
                    ;[[x.s('optionA'), split], [x.s('optionB'), 100 - split]].forEach(([o, p], i) => {
                        const oy = by + 86 * U + i * 64 * U
                        rr(c, bx + 20 * U, oy, bw - 40 * U, 52 * U, 14 * U)
                        c.fillStyle = 'rgba(23,22,28,0.06)'
                        c.fill()
                        if (vk > 0) {
                            rr(c, bx + 20 * U, oy, (bw - 40 * U) * (Number(p) / 100) * vk, 52 * U, 14 * U)
                            c.fillStyle = i === 0 ? al(pal.accent, 0.35) : 'rgba(23,22,28,0.1)'
                            c.fill()
                        }
                        c.beginPath()
                        c.arc(bx + 46 * U, oy + 26 * U, 11 * U, 0, Math.PI * 2)
                        if (i === 0 && x.T > 1.6) {
                            c.fillStyle = pal.accent
                            c.fill()
                        } else {
                            c.strokeStyle = 'rgba(23,22,28,0.35)'
                            c.lineWidth = 2 * U
                            c.stroke()
                        }
                        text(c, String(o), bx + 70 * U, oy + 26 * U, { size: 24 * U, weight: 800, color: '#17161C' })
                        if (vk > 0) text(c, `${Math.round(Number(p) * vk)}%`, bx + bw - 34 * U, oy + 26 * U, { size: 22 * U, weight: 900, color: i === 0 ? pal.accent : 'rgba(23,22,28,0.5)', align: 'right' })
                    })
                c.restore()
            }
            storyTop(x, s, 3, 1, x.k(0.1, 3.5, E.lin), x.s('name') || x.handle, x.s('ago'))
            c.restore()
            if (nx > 0) {
                c.save()
                c.translate(s.w * (1 - nx), 0)
                const nn = Math.round(x.n('next', 0))
                if (nn > 0) screen(x, s.x, s.y, s.w, s.h, nn)
                else person(x, s.x, s.y, s.w, s.h, 1)
                c.restore()
            }
            ph.done()
        }
        c.restore()
    }
}

// ── 快拍头像圈打开（整屏） ───────────────────────────────────────────

const storyRings: MvArt = {
    id: 'story-rings',
    uses: ['brand', 'accent', 'accent2', 'look'],
    still: 2.6,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.0, sfx: 'tap', gain: -12 },
        { at: 1.2, sfx: 'zoom', gain: -14 }
    ],
    draw: (x) => {
        const { c, U, R, pal } = x
        const names = x.list('names')
        const all = [names[0] ?? '小雅', names[1] ?? '阿乐', x.s('name') || x.brand, names[2] ?? '小周', names[3] ?? '安安']
        const open = x.k(1.1, 0.7, E.p3io)
        const cx = R.x + R.w / 2
        const cy = R.y + R.h * 0.4
        // 头像一排
        if (open < 1) {
            c.save()
            c.globalAlpha *= 1 - open
            pane(x, R.x - 40 * U, cy - 140 * U, R.w + 80 * U, 300 * U, 0, { tone: 'ink', shadow: 0.5 })
            all.forEach((n, i) => {
                const px = cx + (i - 2) * 240 * U
                const k = x.k(0.1 + i * 0.06, 0.5, backOut(1.8))
                if (k <= 0) return
                c.save()
                about(c, px, cy - 10 * U, lerp(0.5, 1, k) * (i === 2 ? 1 - 0.1 * Math.max(0, Math.sin(c01((x.T - 0.95) / 0.2) * Math.PI)) : 1))
                const rg = c.createLinearGradient(px - 70 * U, cy - 80 * U, px + 70 * U, cy + 60 * U)
                rg.addColorStop(0, '#FFB020')
                rg.addColorStop(0.5, pal.accent)
                rg.addColorStop(1, '#C13584')
                c.beginPath()
                c.arc(px, cy - 10 * U, 96 * U, 0, Math.PI * 2)
                c.strokeStyle = rg
                c.lineWidth = 7 * U
                c.stroke()
                if (i === 2) markTile(x, px - 84 * U, cy - 94 * U, 168 * U, { r: 84 * U })
                else avatar(x, px, cy - 10 * U, 84 * U, i + 2, n)
                text(c, n, px, cy + 118 * U, { size: 32 * U, weight: i === 2 ? 900 : 600, color: i === 2 ? pal.ink : al(pal.ink, 0.6), align: 'center', maxW: 170 * U })
                c.restore()
            })
            c.restore()
        }
        // 点开：快拍从头像的位置放大成整屏卡
        if (open > 0) {
            const w = lerp(124 * U, Math.min(R.w * 0.86, (R.h * 0.95) * 0.56), open)
            const h = w / 0.56
            const bx = cx - w / 2
            const by = lerp(cy - 72 * U, R.y + (R.h - h) / 2, open)
            c.save()
            c.globalAlpha *= c01(open * 3)
            rr(c, bx, by, w, h, lerp(62, 30, open) * U)
            c.save()
            c.clip()
            const g = c.createLinearGradient(bx, by, bx, by + h)
            g.addColorStop(0, pal.accent)
            g.addColorStop(1, mix(pal.accent2, '#000000', 0.4))
            c.fillStyle = g
            c.fillRect(bx, by, w, h)
            const ck = x.k(1.6, 0.6, backOut(1.4))
            if (ck > 0) {
                c.save()
                c.globalAlpha *= c01(ck * 2)
                screen(x, bx + w * 0.1, by + h * 0.18, w * 0.8, w * 0.5, 1, { r: 16 * U })
                text(c, x.s('line') || x.brand, bx + w / 2, by + h * 0.6, { size: w * 0.08, weight: 900, color: '#FFFFFF', align: 'center', maxW: w * 0.86 })
                chip(x, 'example.com', bx + w / 2, by + h * 0.68, { size: w * 0.035, align: 'center', icon: 'link', bg: '#FFFFFF', fg: '#17161C', a: x.k(2.0, 0.4) })
                c.restore()
            }
            storyTop(x, { x: bx, y: by, w }, Math.max(1, Math.round(x.n('segments', 3))), 0, x.k(1.6, 3, E.lin), x.s('name') || x.brand, x.s('time'))
            pane(x, bx + 20 * U, by + h - 80 * U, w - 130 * U, 56 * U, 28 * U, { tone: 'flat', fill: 'rgba(0,0,0,0.25)', shadow: 0 })
            text(c, x.s('reply'), bx + 46 * U, by + h - 52 * U, { size: 20 * U, weight: 600, color: 'rgba(255,255,255,0.8)' })
            glyph(c, 'heart', bx + w - 86 * U, by + h - 52 * U, 28 * U, '#FFFFFF')
            glyph(c, 'send', bx + w - 40 * U, by + h - 52 * U, 26 * U, '#FFFFFF')
            c.restore()
            c.restore()
        }
    }
}

// ── 好评墙浮出（整屏） ───────────────────────────────────────────────

const WALL_Q = ['每周帮我省下好几个小时', '十分钟就搭好了', '每一分钟都值', '现在全组都在用', '今年用过最好的工具', '逢人就推荐', '终于有个省心的了', '改变了我的工作方式', '清楚、快，不废话', '一周就回本了', '真后悔没早点发现', '五星，没得说']
const WALL_N = ['林夏', '陈一鸣', '小周', '王乐', '苏柚', '李然', '赵小北', '周婷', '吴昊', '何佳', '孙一凡', '郑可']
const testimonialWall: MvArt = {
    id: 'testimonial-wall',
    uses: ['accent', 'accent2', 'look'],
    still: 2.4,
    sounds: [
        { at: 0.1, sfx: 'whoosh-soft', gain: -16 },
        { at: 1.4, sfx: 'whoosh-up', gain: -14 },
        { at: 1.8, sfx: 'pop', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, W, H, R, pal } = x
        const qs = x.s('quotes').split(/\s*\|\s*/).filter(Boolean)
        const ns = x.s('names').split(/\s*\|\s*/).filter(Boolean)
        const Q = qs.length ? qs : WALL_Q
        const N = ns.length ? ns : WALL_N
        const lift = x.k(1.3, 0.8, E.p3io)
        // 斜着的一整面评价墙，慢慢往上走；主角浮出时墙变暗变糊
        c.save()
        c.translate(W / 2, H / 2)
        c.rotate(-0.18)
        c.translate(-W / 2, -H / 2 - x.t * 40 * U)
        if (lift > 0.02) c.filter = `blur(${(lift * 6 * U).toFixed(1)}px) brightness(${(1 - lift * 0.45).toFixed(2)})`
        const cw = 300 * U
        const ch = 150 * U
        const cols = Math.ceil((W * 1.6) / (cw + 20 * U))
        const rows = Math.ceil((H * 1.6) / (ch + 20 * U))
        for (let r = 0; r < rows; r++)
            for (let k = 0; k < cols; k++) {
                const i = r * cols + k
                const bx = -W * 0.3 + k * (cw + 20 * U) + (r % 2) * 80 * U
                const by = -H * 0.2 + r * (ch + 20 * U)
                const a = x.k(0.05 + ((i * 37) % 17) * 0.02, 0.4)
                if (a <= 0) continue
                pane(x, bx, by, cw, ch, 18 * U, { a, shadow: 0.3 })
                avatar(x, bx + 34 * U, by + 34 * U, 18 * U, i, N[i % N.length])
                text(c, N[i % N.length], bx + 62 * U, by + 34 * U, { size: 18 * U, weight: 800, color: al(pal.ink, 0.8), a })
                for (let s = 0; s < 5; s++) glyph(c, 'star', bx + 26 * U + s * 18 * U, by + 66 * U, 15 * U, '#FFB020', { fill: true, a })
                para(c, Q[i % Q.length], bx + 20 * U, by + 82 * U, cw - 40 * U, { size: 22 * U, weight: 800, color: pal.ink, lines: 2, a })
            }
        c.restore()
        // 主角那条
        if (lift > 0) {
            const w = Math.min(R.w * 0.9, 860 * U)
            const h = 230 * U
            const bx = R.x + (R.w - w) / 2
            const by = R.y + (R.h - h) / 2
            c.save()
            about(c, bx + w / 2, by + h / 2, lerp(0.6, 1, backOut(1.4)(lift)), -0.18 * (1 - lift))
            c.globalAlpha *= c01(lift * 2)
            pane(x, bx, by, w, h, 26 * U, { rim: 0.5, halo: 0.35 })
            avatar(x, bx + 56 * U, by + 56 * U, 28 * U, 4, x.s('name'))
            text(c, x.s('name'), bx + 98 * U, by + 46 * U, { size: 26 * U, weight: 900, color: pal.ink })
            chip(x, x.s('role'), bx + 98 * U, by + 78 * U, { size: 16 * U, dot: pal.ok, bg: 'rgba(0,0,0,0)', fg: al(pal.ink, 0.6), padX: 0 })
            text(c, '“', bx + w - 50 * U, by + 64 * U, { size: 90 * U, weight: 900, color: pal.accent, align: 'center' })
            const sk = x.k(1.8, 0.6, E.lin)
            for (let s = 0; s < 5; s++) glyph(c, 'star', bx + 40 * U + s * 34 * U, by + 124 * U, 28 * U, s < sk * 5 ? '#FFB020' : 'rgba(255,255,255,0.2)', { fill: true })
            text(c, x.s('quote'), bx + 32 * U, by + 180 * U, { size: 36 * U, weight: 900, color: pal.ink, maxW: w - 64 * U })
            c.restore()
        }
    }
}

// ── 热搜榜冲到第一 ───────────────────────────────────────────────────

const trendingList: MvArt = {
    id: 'trending-list',
    uses: ['brand', 'accent', 'look'],
    still: 2.8,
    sounds: [
        { at: 0.05, sfx: 'whoosh-soft', gain: -16 },
        { at: 0.9, sfx: 'swipe', gain: -16 },
        { at: 1.7, sfx: 'whoosh-up', gain: -14 },
        { at: 2.3, sfx: 'achievement', gain: -12 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const topics = x.list('topics').slice(0, 4)
        const cats = x.list('categories')
        const counts = x.list('counts')
        const mine = x.s('topic') || x.brand
        const climb = x.k(0.8, 1.6, E.p3io)
        const rank = lerp(4, 0, climb)
        c.save()
        if (stage(x, 700, 720, 0.02) > 0) {
            const W0 = 700 * U
            pane(x, 0, 0, W0, 720 * U, 30 * U)
            pane(x, 24 * U, 24 * U, W0 - 48 * U, 60 * U, 30 * U, { tone: 'flat', shadow: 0 })
            glyph(c, 'search', 56 * U, 54 * U, 24 * U, al(pal.ink, 0.5))
            text(c, x.s('search'), 82 * U, 54 * U, { size: 22 * U, weight: 600, color: al(pal.ink, 0.45) })
            const tabs = x.list('tabs')
            tabs.forEach((t, i) => {
                const tx = W0 * (i + 0.5) / tabs.length
                text(c, t, tx, 118 * U, { size: 24 * U, weight: i === 1 ? 900 : 600, color: i === 1 ? pal.ink : al(pal.ink, 0.5), align: 'center' })
                if (i === 1) line(c, tx - 24 * U, 140 * U, tx + 24 * U, 140 * U, pal.accent, 4 * U)
            })
            const rowH = 112 * U
            const y0 = 160 * U
            const row = (r: number, name: string, cat: string, cnt: string, hot: boolean, a: number): void => {
                const y = y0 + r * rowH
                c.save()
                c.globalAlpha *= a
                if (hot) {
                    rr(c, 14 * U, y + 6 * U, W0 - 28 * U, rowH - 12 * U, 18 * U)
                    c.fillStyle = al(pal.accent, climb > 0.99 ? 0.3 : 0.18)
                    c.fill()
                    c.strokeStyle = al(pal.accent, 0.7)
                    c.lineWidth = 2 * U
                    c.stroke()
                }
                text(c, String(Math.round(r) + 1), 44 * U, y + rowH / 2, { size: 30 * U, weight: 900, kind: 'disp', color: hot ? pal.accent : al(pal.ink, 0.55), align: 'center' })
                text(c, cat, 80 * U, y + rowH * 0.34, { size: 18 * U, weight: 700, color: hot ? pal.accent : al(pal.ink, 0.5) })
                text(c, name, 80 * U, y + rowH * 0.66, { size: 30 * U, weight: 900, color: pal.ink, maxW: W0 * 0.5 })
                text(c, cnt, W0 - 36 * U, y + rowH / 2, { size: 22 * U, weight: 700, color: al(pal.ink, 0.55), align: 'right' })
                c.restore()
            }
            topics.forEach((t, i) => {
                const pushed = i >= rank ? i + 1 : i + c01(i + 1 - rank)
                row(Math.min(i + 1, Math.max(i, pushed)), t, cats[i] ?? '', `${counts[i] ?? ''} ${x.s('postsLabel')}`, false, x.k(0.1 + i * 0.06, 0.4))
            })
            const cnt = lerp(x.n('countFrom', 12.4), x.n('count', 98.1), climb)
            row(rank, mine, `${x.s('category')}`, `${cnt.toFixed(1)}K ${x.s('postsLabel')}`, true, x.k(0.3, 0.4))
            const fk = x.k(2.3, 0.4, backOut(2.4))
            if (fk > 0) chip(x, '+4', 80 * U + measure(c, x.s('category'), { size: 18 * U, weight: 700 }) + 16 * U, y0 + rowH * 0.34, { size: 16 * U, icon: 'arrow-up', bg: pal.ok, fg: '#FFFFFF', a: fk })
        }
        c.restore()
    }
}

// ── 玻璃帖子串（整屏） ───────────────────────────────────────────────

const tweetThread: MvArt = {
    id: 'tweet-thread',
    still: 2.6,
    sounds: [
        { at: 0.1, sfx: 'pop', gain: -16 },
        { at: 0.9, sfx: 'pop', gain: -16 },
        { at: 1.7, sfx: 'pop', gain: -16 }
    ],
    draw: (x) => {
        const { c, U, pal } = x
        const posts = [x.s('t1') || '一个人，一台电脑，做完一整条片子。', x.s('t2'), x.s('t3')].filter(Boolean)
        const n = posts.length
        c.save()
        if (stage(x, 820, n * 230, 0.02) > 0) {
            const W0 = 820 * U
            const name = x.s('name') || x.brand
            const acc = x.s('account') || x.handle
            posts.forEach((p, i) => {
                const at = 0.1 + i * 0.8
                const k = x.k(at, 0.6, backOut(1.4))
                if (k <= 0) return
                const y = i * 230 * U
                if (i > 0) line(c, 52 * U, y - 160 * U, 52 * U, y + 20 * U, al(pal.accent, 0.7 * c01(k * 2)), 4 * U)
                c.save()
                c.globalAlpha *= c01(k * 2)
                c.translate(0, (1 - k) * 40 * U)
                pane(x, 0, y, W0, 200 * U, 26 * U)
                postHead(x, 24 * U, y + 22 * U, W0 - 120 * U, { name, sub: `${acc} · ${x.s('time')}`, mark: true, r: 28 * U })
                chip(x, `${i + 1}/${n}`, W0 - 24 * U, y + 50 * U, { size: 18 * U, align: 'right', bg: 'rgba(255,255,255,0.08)', fg: al(pal.ink, 0.7) })
                text(c, p, 24 * U, y + 118 * U, { size: 32 * U, weight: 800, color: pal.ink, maxW: W0 - 48 * U })
                const lk = Math.round(x.n('likes', 3800) / (i + 1))
                iconCounts(x, 24 * U, y + 170 * U, [['message-circle', String(190 - i * 60)], ['repeat', String(456 - i * 140)], ['heart', wan(lk), i === 0 ? pal.bad : undefined]], 22 * U)
                c.restore()
            })
        }
        c.restore()
    }
}

export const SOCIAL_ART: MvArt[] = [chatThread, collabInvite, commentCard, commentKeyword, communityPoll, dmInbox, followCard, followerTicker, linkInBio, liveChat, newsletterCard, phoneFeed, postCard, postReactions, postRevenue, profileGrid, profileStats, quotePost, reelInsights, reviewStars, shareSheet, slackMessage, stickerCutout, storyFrame, storyRings, testimonialWall, trendingList, tweetThread]
