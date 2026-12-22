/**
 * 排版动效第二批（「16款短视频与Vlog模板灵感合集」+ pastel 社媒模板）：
 * 问答、进度状态、优缺点、一天时间轴、今日推荐、序号分点、电影字幕、情绪手写、金句、聊天、播放器、图标格。
 */
import type { MotionAssetDef } from '../motion'
import { P, E, TAU, clamp, cross, dot, fillRR, icon, line, motion, numDot, polyline, rgba, rr, type M, type Pt, zone } from './kit'
import { VF, VI, VP, arrow, badge, brushLabel, enter, ftext, items, progress, softCard, ticks } from './vxKit'

export const VX_TEMPLATE: MotionAssetDef[] = []
const add = (def: MotionAssetDef): void => { VX_TEMPLATE.push(def) }


/** 一条清单项：圆图标 + 字，适合白卡上的列表。 */
function listRow(m: M, x: number, y: number, text: string, i: number, k: number, o: { mark: 'check' | 'x' | 'num'; color: string; maxW?: number }): void {
    if (k <= 0) return
    enter(m.c, x, y, k, () => {
        const r = 2.2 * m.u
        dot(m.c, x, y, r, o.color)
        if (o.mark === 'num') ftext(m.c, String(i + 1).padStart(2, '0'), x, y + 0.08 * m.u, { size: 1.9 * m.u, family: VF.pop, weight: 900, fill: '#FFFFFF' })
        else if (o.mark === 'check') {
            const pts: Pt[] = [[x - r * 0.45, y], [x - r * 0.12, y + r * 0.35], [x + r * 0.52, y - r * 0.4]]
            polyline(m.c, pts, clamp(k * 1.5), '#FFFFFF', Math.max(1.2, m.u * 0.25))
        } else cross(m.c, x, y, r * 0.8, clamp(k * 1.5), '#FFFFFF', Math.max(1.2, m.u * 0.24))
        ftext(m.c, text, x + 4.4 * m.u, y, { size: 3.4 * m.u, family: VF.hei, weight: 700, fill: VI, align: 'left', maxW: o.maxW ?? 36 * m.u })
    }, 2.5 * m.u)
}

add(motion({
    id: 'vx-tpl-qa', name: 'Pastel 问答互动', cat: 'template', sec: 7, build: 2.5,
    note: '参考 p54-09：Q 提问白卡先弹出，A–D 四个选项逐条滑入，选中项变蓝，最后手写「欢迎在评论区告诉我~」和笑脸、箭头出现。提问 / 征集意见 / Q&A 用',
    params: [
        P.text('q', '提问', '你们最喜欢我哪个视频？'),
        P.text('list', '选项（|分隔）', '旅行类|美食类|生活日常|其他'),
        P.text('foot', '结尾手写', '欢迎在评论区告诉我~'),
        P.num('pick', '高亮第几项（0=无）', 1, 0, 4, 1), P.accent('#76B9F4'), P.color('ink', '字色', VI)
    ],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m)
        const list = items(m.s('list'), 4, ['旅行类', '美食类', '生活日常', '其他'])
        const W = Math.min(z.W, m.P ? 82 * u : 72 * u), H = m.P ? 44 * u : 32 * u
        const x = z.cx - W / 2, y = (m.P ? z.title : z.mid) - H * 0.35
        enter(c, z.cx, y, m.k(0, .4, E.outBack), () => {
            softCard(c, x, y - 5 * u, W, 10 * u, 3 * u)
            badge(c, 'question-mark', x + 5 * u, y, 2.8 * u, '#1C2635', '#FFFFFF')
            ftext(c, m.s('q'), x + 10 * u, y, { size: 3.7 * u, family: VF.hei, weight: 800, fill: m.col('ink', VI), align: 'left', maxW: W - 13 * u })
        }, 4 * u, true)
        const oy = y + 9 * u
        list.forEach((s, i) => {
            const k = m.k(.45 + i * .25, .35, E.outBack)
            const yy = oy + i * (m.P ? 7.2 : 5.8) * u
            enter(c, z.cx, yy, k, () => {
                const picked = Math.round(m.n('pick', 1)) === i + 1
                fillRR(c, x + 7 * u, yy - 2.4 * u, W - 14 * u, 4.8 * u, 2.4 * u, picked ? rgba(m.col('accent', '#76B9F4'), .34) : 'rgba(255,255,255,.92)')
                dot(c, x + 10.2 * u, yy, 1.8 * u, picked ? m.col('accent', '#76B9F4') : '#1C2635')
                ftext(c, String.fromCharCode(65 + i), x + 10.2 * u, yy, { size: 1.7 * u, family: VF.pop, weight: 900, fill: '#FFFFFF' })
                ftext(c, s, x + 13.5 * u, yy, { size: 3.1 * u, family: VF.hei, weight: 600, fill: VI, align: 'left', maxW: W - 23 * u })
            }, 3 * u)
        })
        const fk = m.k(1.7, .6)
        if (fk > 0) {
            const fy = oy + 4 * (m.P ? 7.2 : 5.8) * u + 3.5 * u
            ftext(c, m.s('foot'), z.cx, fy, { size: 3.5 * u, family: VF.mk, weight: 400, fill: VI, maxW: W * .8, alpha: fk, stroke: '#FFFFFF', sw: u * .28 })
            arrow(c, [[z.cx + W * .25, fy - u], [z.cx + W * .37, fy - 4 * u], [z.cx + W * .42, fy - u]], fk, VI, u * .32)
            badge(c, 'mood-smile', z.cx - W * .39, fy, 2.3 * u, VP.yellow, VI, fk)
        }
    }
}))

add(motion({
    id: 'vx-tpl-progress', name: 'Pastel 进度状态条', cat: 'template', sec: 7, build: 2.5,
    note: '参考 p54-14：四行 pastel 图标圆、标题、彩色进度条和百分比依次增长，数字从 0% 滚到目标值。教程进度 / 打卡计划 / 任务状态用',
    params: [P.text('list', '项目（|分隔）', '学习计划|健身打卡|阅读书籍|旅行清单'), P.text('values', '百分比（|分隔）', '60|80|40|70'), P.accent('#67B5F2'), P.color('ink', '字色', VI)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m)
        const names = items(m.s('list'), 4, ['学习计划', '健身打卡', '阅读书籍', '旅行清单'])
        const vals = items(m.s('values'), 4, ['60', '80', '40', '70']).map((v) => clamp(Number(v) / 100))
        const colors = [m.col('accent', '#67B5F2'), '#75C674', '#A98CE0', '#F2C03F']
        const icons = ['book', 'barbell', 'books', 'plane']
        const W = Math.min(z.W, m.P ? 82 * u : 86 * u), rowGap = m.P ? 10.5 * u : 9 * u
        const y0 = (m.P ? z.title : z.mid) - rowGap * 1.5
        softCard(c, z.cx - W / 2, y0 - 7 * u, W, rowGap * 4 + 4 * u, 3 * u, .91)
        names.forEach((name, i) => {
            const k = m.k(i * .3, .45, E.outBack), y = y0 + i * rowGap
            if (k <= 0) return
            badge(c, icons[i], z.cx - W * .39, y, 3 * u, rgba(colors[i], .28), colors[i], k)
            ftext(c, name, z.cx - W * .31, y - 1.7 * u, { size: 2.9 * u, family: VF.hei, weight: 700, fill: m.col('ink', VI), align: 'left', maxW: W * .32, alpha: k })
            const pk = m.k(.35 + i * .3, .8, E.out3), bx = z.cx - W * .31, by = y + 1.5 * u, bw = W * .57
            progress(c, bx, by, bw, 1.4 * u, vals[i] * pk, colors[i])
            ftext(c, `${Math.round(vals[i] * 100 * pk)}%`, z.cx + W * .4, y - .2 * u, { size: 2.5 * u, family: VF.pop, weight: 900, fill: VI, align: 'right', alpha: k })
        })
    }
}))

add(motion({
    id: 'vx-tpl-pros-cons', name: 'Pastel 优缺点对比', cat: 'template', sec: 7, build: 2.4,
    note: '参考 p54-02：左右两块浅色卡，绿色「优点」与灰蓝「缺点」胶囊弹出，两边三条 ✓ / × 逐项出现。方案比较、产品测评、观点对比用',
    params: [P.text('pros', '优点（|分隔）', '操作简单|效果好|性价比高'), P.text('cons', '缺点（|分隔）', '功能有限|需要学习|价格偏高'), P.text('left', '左标题', '优点'), P.text('right', '右标题', '缺点'), P.accent('#69B96E'), P.color('rightCol', '缺点色', '#93A8BB')],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), pro = items(m.s('pros'), 3, ['操作简单', '效果好', '性价比高']), con = items(m.s('cons'), 3, ['功能有限', '需要学习', '价格偏高'])
        const W = Math.min(z.W, m.P ? 86 * u : 105 * u), gap = 2.5 * u, cw = (W - gap) / 2, H = m.P ? 38 * u : 31 * u, y = (m.P ? z.title : z.mid) - H / 2
        const x1 = z.cx - W / 2, x2 = x1 + cw + gap
            ;[[x1, m.col('accent', '#69B96E'), m.s('left', '优点'), pro, 'check'], [x2, m.col('rightCol', '#93A8BB'), m.s('right', '缺点'), con, 'x']].forEach((v, side) => {
                const [x, col, title, arr, mark] = v as [number, string, string, string[], 'check' | 'x']
                enter(c, x + cw / 2, y + H / 2, m.k(side * .18, .45, E.outBack), () => softCard(c, x, y, cw, H, 3 * u), 3 * u, true)
                const tk = m.k(.35 + side * .18, .35, E.outBack)
                if (tk > 0) {
                    fillRR(c, x + cw * .24, y + 3.5 * u, cw * .52, 6 * u, 3 * u, rgba(col, .85))
                    ftext(c, title, x + cw / 2, y + 6.5 * u, { size: 3.4 * u, family: VF.dy, weight: 700, fill: side ? VI : '#FFFFFF', maxW: cw * .44, alpha: tk })
                }
                arr.forEach((s, i) => listRow(m, x + 5 * u, y + (14 + i * 7) * u, s, i, m.k(.65 + i * .22 + side * .12, .35, E.outBack), { mark, color: col, maxW: cw - 12 * u }))
            })
    }
}))

add(motion({
    id: 'vx-tpl-day-timeline', name: 'Pastel 一天时间轴', cat: 'template', sec: 8, build: 2.8,
    note: '参考 p54-08：竖线从上往下画出，五个圆点逐个点亮，每行时刻和事件跟着滑入。日程 / 行程 / 一天记录 / 事件过程用',
    params: [P.text('times', '时刻（|分隔）', '08:00|10:00|13:00|15:00|18:00'), P.text('events', '事件（|分隔）', '起床、吃早餐|逛街、买买买|吃午餐|看电影|晚餐、回家'), P.accent('#67B5F2'), P.color('ink', '字色', VI)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), times = items(m.s('times'), 5, ['08:00', '10:00', '13:00', '15:00', '18:00']), events = items(m.s('events'), 5, ['起床、吃早餐', '逛街、买买买', '吃午餐', '看电影', '晚餐、回家'])
        const W = Math.min(z.W, m.P ? 76 * u : 76 * u), gap = m.P ? 9 * u : 6.8 * u, y0 = (m.P ? z.title : z.mid) - gap * 2, lx = z.cx - W * .39
        softCard(c, z.cx - W / 2, y0 - 6 * u, W, gap * 5 + 3 * u, 3 * u, .92)
        line(c, lx, y0, lx, y0 + gap * 4, rgba(m.col('accent', '#67B5F2'), .45), u * .3)
        const lineK = m.k(0, 1.8, E.io2)
        c.save(); c.beginPath(); c.rect(lx - u, y0 - u, 2 * u, gap * 4 * lineK + 2 * u); c.clip(); line(c, lx, y0, lx, y0 + gap * 4, m.col('accent', '#67B5F2'), u * .35); c.restore()
        for (let i = 0; i < 5; i++) {
            const k = m.k(.2 + i * .32, .4, E.outBack), y = y0 + i * gap
            if (k <= 0) continue
            dot(c, lx, y, 1.5 * u * k, '#FFFFFF'); c.strokeStyle = m.col('accent', '#67B5F2'); c.lineWidth = u * .32; c.stroke()
            ftext(c, times[i], lx + 4 * u, y - 1.2 * u, { size: 2.3 * u, family: VF.pop, weight: 900, fill: '#5C6F84', align: 'left', alpha: k })
            ftext(c, events[i], lx + 16 * u, y - 1.2 * u, { size: 2.8 * u, family: VF.hei, weight: 600, fill: m.col('ink', VI), align: 'left', maxW: W - 22 * u, alpha: k })
            progress(c, lx + 4 * u, y + 1.7 * u, W - 12 * u, .9 * u, clamp(k * 1.2), rgba(m.col('accent', '#67B5F2'), .34))
        }
    }
}))

add(motion({
    id: 'vx-tpl-picks', name: 'Pastel 今日推荐清单', cat: 'template', sec: 7, build: 2.4,
    note: '参考 p54-11：手写「今日推荐」写出，黄色下划线刷过，四个方框逐个打勾，条目依次滑入。好物推荐 / 今日清单 / 选购建议用',
    params: [P.text('title', '标题', '今日推荐'), P.text('list', '清单（|分隔）', '好用的护肤品|高性价比耳机|旅行必备好物|提升幸福感的小物'), P.accent('#F4CB38'), P.color('ink', '字色', VI)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), arr = items(m.s('list'), 4, ['好用的护肤品', '高性价比耳机', '旅行必备好物', '提升幸福感的小物'])
        const W = Math.min(z.W, m.P ? 76 * u : 82 * u), y = m.P ? z.title : z.mid - 10 * u
        softCard(c, z.cx - W / 2, y - 7 * u, W, (m.P ? 43 : 35) * u, 3 * u, .92)
        ftext(c, m.s('title'), z.cx - W * .36, y, { size: 4.4 * u, family: VF.mk, weight: 400, fill: m.col('ink', VI), align: 'left', maxW: W * .7, alpha: m.k(0, .5) })
        brushLabel(m, '', z.cx - W * .22, y + 2.6 * u, m.col('accent', '#F4CB38'), m.k(.3, .45), { size: 2 * u, maxW: W * .34, seed: 4 })
        arr.forEach((s, i) => {
            const k = m.k(.55 + i * .3, .4, E.outBack), yy = y + (8 + i * (m.P ? 8 : 6.5)) * u, x = z.cx - W * .35
            if (k <= 0) return
            c.save(); c.globalAlpha *= clamp(k * 2); rr(c, x - 2 * u, yy - 2 * u, 4 * u, 4 * u, .5 * u); c.fillStyle = '#FFFFFF'; c.fill(); c.strokeStyle = VI; c.lineWidth = u * .3; c.stroke(); c.restore()
            const pts: Pt[] = [[x - u, yy], [x - .2 * u, yy + .9 * u], [x + 1.4 * u, yy - 1.1 * u]]
            polyline(c, pts, clamp(k * 1.4 - .3), m.col('accent', '#F4CB38'), u * .45)
            ftext(c, s, x + 4 * u, yy, { size: 3 * u, family: VF.hei, weight: 600, fill: m.col('ink', VI), align: 'left', maxW: W - 13 * u, alpha: k })
        })
    }
}))

add(motion({
    id: 'vx-tpl-numbered', name: 'Pastel 序号分点', cat: 'template', sec: 7, build: 2.5,
    note: '参考 p54-03：01–04 四个 pastel 编号圆沿竖线逐个点亮，右边标题和副标白卡滑入。教程步骤 / 四个重点 / 经验分享用',
    params: [P.text('titles', '标题（|分隔）', '准备工作|交通方式|住宿推荐|必备物品'), P.text('subs', '副标（|分隔）', '提前规划好行程|选择合适的出行方式|根据预算选择酒店|别忘了这些小物件'), P.color('ink', '字色', VI)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), ts = items(m.s('titles'), 4, ['准备工作', '交通方式', '住宿推荐', '必备物品']), ss = items(m.s('subs'), 4, ['提前规划好行程', '选择合适的出行方式', '根据预算选择酒店', '别忘了这些小物件'])
        const colors = ['#78BDF4', '#8DD2B5', '#F5B187', '#A9A2EA'], W = Math.min(z.W, m.P ? 82 * u : 88 * u), gap = m.P ? 11 * u : 8.5 * u, y0 = (m.P ? z.title : z.mid) - gap * 1.5, lx = z.cx - W * .4
        softCard(c, z.cx - W / 2, y0 - 7 * u, W, gap * 4 + 4 * u, 3 * u, .92)
        line(c, lx, y0, lx, y0 + gap * 3, 'rgba(86,113,145,.22)', u * .3)
        for (let i = 0; i < 4; i++) {
            const k = m.k(i * .32, .45, E.outBack), y = y0 + i * gap
            if (k <= 0) continue
            numDot(c, String(i + 1).padStart(2, '0'), lx, y, 3.2 * u * k, colors[i], VI, 'num')
            enter(c, lx + 5 * u, y, k, () => {
                fillRR(c, lx + 5 * u, y - 3.4 * u, W - 11 * u, 6.8 * u, 2 * u, 'rgba(255,255,255,.94)')
                ftext(c, ts[i], lx + 8 * u, y - .9 * u, { size: 2.8 * u, family: VF.hei, weight: 800, fill: m.col('ink', VI), align: 'left', maxW: W * .35 })
                ftext(c, ss[i], lx + 8 * u, y + 1.6 * u, { size: 1.9 * u, family: VF.hei, weight: 500, fill: '#6E7F93', align: 'left', maxW: W - 17 * u })
            }, 2 * u)
        }
    }
}))

add(motion({
    id: 'vx-tpl-cine', name: '电影感手写字幕', cat: 'template', sec: 7, build: 2.2,
    note: '参考 p54-15：上下黑色遮幅慢慢收进来，中间斜排的两行白色手写字幕逐字显影，最后划一道细黄线。感悟 / 旅行 / 回忆类一句话用',
    params: [P.text('text', '上行', '有些风景'), P.text('text2', '下行', '一辈子只会看一次'), P.accent('#F5C64A'), P.color('ink', '字色', '#FFFFFF'), P.flag('bars', '电影遮幅', true)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), k = m.k(0, .7, E.io2)
        if (m.b('bars', true)) {
            c.fillStyle = `rgba(5,7,11,${(.7 * k).toFixed(3)})`
            c.fillRect(0, 0, m.w, (m.P ? .1 : .13) * m.h * k)
            c.fillRect(0, m.h - (m.P ? .1 : .13) * m.h * k, m.w, (m.P ? .1 : .13) * m.h * k)
        }
        const y = m.P ? z.mid : z.mid, size = m.P ? 6.2 * u : 7.2 * u, maxW = Math.min(z.W * .8, 62 * u)
        c.save(); c.translate(z.cx, y); c.rotate(-.08); c.translate(-z.cx, -y)
        const a = m.s('text'), b = m.s('text2')
        c.save(); c.beginPath(); c.rect(z.cx - maxW / 2, y - size * 1.5, maxW * m.k(.4, .9, E.lin), size * 1.8); c.clip()
        ftext(c, a, z.cx, y - size * .55, { size, family: VF.lc, weight: 400, fill: m.col('ink', '#FFFFFF'), maxW, stroke: 'rgba(0,0,0,.5)', sw: u * .4, shadow: 'rgba(0,0,0,.5)', blur: u })
        c.restore()
        c.save(); c.beginPath(); c.rect(z.cx - maxW / 2, y, maxW * m.k(.9, 1, E.lin), size * 1.8); c.clip()
        ftext(c, b, z.cx, y + size * .55, { size: size * .9, family: VF.lc, weight: 400, fill: m.col('ink', '#FFFFFF'), maxW, stroke: 'rgba(0,0,0,.5)', sw: u * .4, shadow: 'rgba(0,0,0,.5)', blur: u })
        c.restore()
        const lk = m.k(1.65, .35, E.io2), lw = Math.min(maxW * .68, (Math.max(a.length, b.length) + 2) * size * .65)
        line(c, z.cx - lw / 2, y + size * 1.2, z.cx - lw / 2 + lw * lk, y + size * 1.1, m.col('accent', '#F5C64A'), u * .45)
        c.restore()
    }
}))

add(motion({
    id: 'vx-tpl-mood', name: 'Pastel 情绪手写卡', cat: 'template', sec: 6, build: 2,
    note: '参考 p54-12：右上「好开心~」手写字弹出并带小撇，左下斜放白色纸卡写两行心情，最后一颗粉色爱心怦怦跳。旅行 / 心情 / 情绪表达用',
    params: [P.text('title', '右上手写', '好开心~'), P.text('text', '卡片上行', '和喜欢的人一起旅行'), P.text('text2', '卡片下行', '真的太幸福了！'), P.accent('#F4B7C5'), P.color('ink', '字色', VI)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), W = Math.min(z.W, 72 * u), cy = m.P ? z.low : z.mid
        const tk = m.k(0, .55, E.outBack)
        ftext(c, m.s('title'), z.cx + W * .22, cy - 18 * u, { size: 5.5 * u, family: VF.mk, weight: 400, fill: m.col('ink', VI), maxW: W * .48, alpha: tk, stroke: '#FFFFFF', sw: u * .45 })
        ticks(c, z.cx + W * .46, cy - 20 * u, 2 * u, 5.5 * u, -.9, VI, u * .42, m.k(.4, .35))
        const k = m.k(.35, .55, E.outBack), x = z.cx - W * .47, y = cy - 4 * u, h = 16 * u
        c.save(); c.translate(x + W * .45, y + h / 2); c.rotate(-.06); c.translate(-(x + W * .45), -(y + h / 2))
        enter(c, x + W * .45, y + h / 2, k, () => {
            softCard(c, x, y, W * .9, h, 2.4 * u)
            ftext(c, m.s('text'), x + W * .45, y + 5.5 * u, { size: 3.1 * u, family: VF.mk, weight: 400, fill: VI, maxW: W * .78 })
            ftext(c, m.s('text2'), x + W * .45, y + 11 * u, { size: 3.3 * u, family: VF.mk, weight: 400, fill: VI, maxW: W * .78 })
        }, 4 * u, true)
        c.restore()
        const hk = m.k(1, .4, E.outBack), beat = 1 + (!m.P && false ? 0 : Math.pow(Math.max(0, Math.sin(m.t * 5)), 6) * .12)
        if (hk > 0) {
            c.save(); c.translate(z.cx + W * .39, y + h * .78); c.scale(hk * beat, hk * beat); c.beginPath();
            const r = 2.8 * u; c.moveTo(0, r); c.bezierCurveTo(-r * 1.3, 0, -r, -r, 0, -.35 * r); c.bezierCurveTo(r, -r, r * 1.3, 0, 0, r); c.fillStyle = m.col('accent', '#F4B7C5'); c.fill(); c.restore()
        }
    }
}))

add(motion({
    id: 'vx-tpl-quote', name: 'Pastel 观点金句', cat: 'template', sec: 7, build: 2.2,
    note: '参考 p54-10：画面中央一块半透明深色卡，大引号落下，两行手写金句逐行浮现，底部署名和山形小图标。观点 / 感悟 / 金句段落用',
    params: [P.text('text', '上行', '生活不是等待'), P.text('text2', '下行', '而是主动创造'), P.text('by', '署名', '—— 致正在努力的你'), P.accent('#F0C44B'), P.color('ink', '字色', '#FFFFFF'), P.flag('shade', '压暗背景', true)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), W = Math.min(z.W, m.P ? 78 * u : 86 * u), H = m.P ? 38 * u : 31 * u, y = z.mid - H / 2
        if (m.b('shade', true)) { c.fillStyle = `rgba(8,13,22,${(.28 * m.k(0, .5)).toFixed(3)})`; c.fillRect(0, 0, m.w, m.h) }
        enter(c, z.cx, z.mid, m.k(0, .5, E.outBack), () => { fillRR(c, z.cx - W / 2, y, W, H, 3 * u, 'rgba(17,27,42,.66)'); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = u * .2; c.stroke() }, 5 * u, true)
        const qk = m.k(.35, .4, E.outBack)
        ftext(c, '“', z.cx - W * .38, y + 8 * u, { size: 12 * u, family: VF.hei, weight: 900, fill: m.col('accent', '#F0C44B'), alpha: qk })
        ftext(c, '”', z.cx + W * .38, y + H - 6 * u, { size: 12 * u, family: VF.hei, weight: 900, fill: m.col('accent', '#F0C44B'), alpha: qk })
        const col = m.col('ink', '#FFFFFF')
        ftext(c, m.s('text'), z.cx, y + H * .38, { size: 5.8 * u, family: VF.lc, weight: 400, fill: col, maxW: W * .72, alpha: m.k(.55, .6) })
        ftext(c, m.s('text2'), z.cx, y + H * .61, { size: 5.8 * u, family: VF.lc, weight: 400, fill: col, maxW: W * .72, alpha: m.k(.9, .6) })
        ftext(c, m.s('by'), z.cx - W * .37, y + H - 4 * u, { size: 2.3 * u, family: VF.hei, weight: 500, fill: col, align: 'left', maxW: W * .55, alpha: m.k(1.25, .4) })
        const mk = m.k(1.35, .45), mx = z.cx + W * .31, my = y + H - 5 * u
        polyline(c, [[mx - 5 * u, my + 2 * u], [mx, my - 3 * u], [mx + 3 * u, my], [mx + 6 * u, my - 5 * u], [mx + 10 * u, my + 2 * u]], mk, col, u * .3, true)
    }
}))

add(motion({
    id: 'vx-tpl-chat', name: 'Pastel 聊天气泡', cat: 'template', sec: 8, build: 3,
    note: '参考 p56-08：一屏浅色聊天界面，左右交替的头像和气泡逐条弹出，其中一条带图片占位，底部有加号、输入框和发送键，停住时出现「正在输入…」三点。聊天记录 / 评论对话用',
    params: [P.text('msgs', '消息（|分隔）', '今天去哪儿玩？|去海边看看吧|好呀，带上相机|出发！'), P.accent('#BDDDFC'), P.color('other', '对方气泡色', '#EEF2F6'), P.color('ink', '字色', VI), P.flag('photo', '图片消息', true)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), msg = items(m.s('msgs'), 4, ['今天去哪儿玩？', '去海边看看吧', '好呀，带上相机', '出发！']), W = Math.min(z.W, m.P ? 82 * u : 72 * u), H = m.P ? 54 * u : 42 * u, x = z.cx - W / 2, y = z.mid - H / 2
        enter(c, z.cx, z.mid, m.k(0, .45, E.outBack), () => softCard(c, x, y, W, H, 3 * u, .96), 4 * u, true)
        const gy = m.P ? 9.2 * u : 7.2 * u, y0 = y + 7 * u
        msg.forEach((s, i) => {
            const mine = i % 2 === 1, k = m.k(.35 + i * .42, .35, E.outBack), yy = y0 + i * gy; if (k <= 0) return; const avx = mine ? x + W - 5 * u : x + 5 * u, bw = Math.min(W * .58, Math.max(18 * u, (s.length + 3) * 2.8 * u)), bx = mine ? avx - 4 * u - bw : avx + 4 * u;
            badge(c, mine ? 'user' : 'user-circle', avx, yy, 2.4 * u, mine ? rgba(m.col('accent', '#BDDDFC'), .75) : '#EDF1F5', VI, k)
            enter(c, mine ? bx + bw : bx, yy, k, () => { fillRR(c, bx, yy - 2.8 * u, bw, 5.6 * u, 2.4 * u, mine ? rgba(m.col('accent', '#BDDDFC'), .72) : m.col('other', '#EEF2F6')); ftext(c, s, mine ? bx + bw - 2.2 * u : bx + 2.2 * u, yy, { size: 2.4 * u, family: VF.hei, weight: 600, fill: m.col('ink', VI), align: mine ? 'right' : 'left', maxW: bw - 4.4 * u }) }, 2 * u, true)
            if (i === 2 && m.b('photo', true)) { const pk = m.k(1.7, .4, E.outBack), pw = W * .36, ph = 7 * u, px = mine ? bx + bw - pw : bx; c.save(); c.globalAlpha *= pk; fillRR(c, px, yy + 3.4 * u, pw, ph, 1.4 * u, rgba(m.col('accent', '#BDDDFC'), .5)); icon(c, 'photo', px + pw / 2, yy + 6.9 * u, 4 * u, '#638AB0', { lw: 2 }); c.restore() }
        })
        const by = y + H - 4.5 * u, k = m.k(2.1, .5)
        badge(c, 'plus', x + 4.5 * u, by, 2.2 * u, '#D5E0EC', '#55708B', k); fillRR(c, x + 8 * u, by - 2.2 * u, W - 15 * u, 4.4 * u, 2.2 * u, '#EEF2F6');
        const ph = m.loop(1.5); for (let i = 0; i < 3; i++)dot(c, x + 12 * u + i * 1.4 * u, by, .42 * u, rgba('#63758A', .25 + .65 * Math.max(0, Math.sin((ph - i * .12) * TAU))))
        icon(c, 'send', x + W - 4 * u, by, 3.3 * u, '#5686B6', { lw: 2, k })
    }
}))

add(motion({
    id: 'vx-tpl-player', name: 'Pastel 音乐播放器', cat: 'template', sec: 8, build: 1.8,
    note: '参考 p56-10：画面下方的浅色音乐播放器卡，歌名 / 歌手、播放进度和时间一直走，上一首 / 播放 / 下一首按钮依次弹出，播放键轻呼吸。音乐 / BGM / 歌单段落用',
    params: [P.text('title', '歌名', '今天的好心情'), P.text('artist', '歌手', 'Daily Vlog'), P.accent('#79B7EC'), P.color('ink', '字色', VI), P.flag('time', '显示时间', true)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), W = Math.min(z.W, m.P ? 82 * u : 74 * u), H = m.P ? 25 * u : 22 * u, x = z.cx - W / 2, y = (m.P ? z.low : z.low) - H / 2, k = m.k(0, .5, E.outBack)
        enter(c, z.cx, y + H / 2, k, () => softCard(c, x, y, W, H, 3 * u, .95), 4 * u, true)
        ftext(c, m.s('title'), x + 5 * u, y + 4.5 * u, { size: 3.2 * u, family: VF.hei, weight: 800, fill: m.col('ink', VI), align: 'left', maxW: W * .58, alpha: m.k(.3, .4) })
        ftext(c, m.s('artist'), x + 5 * u, y + 8 * u, { size: 2.1 * u, family: VF.hei, weight: 500, fill: '#75869A', align: 'left', maxW: W * .58, alpha: m.k(.4, .4) })
        const p = clamp((m.t - .5) / Math.max(.5, m.D - 1)), by = y + 12 * u; progress(c, x + 5 * u, by, W - 10 * u, 1 * u, p, m.col('accent', '#79B7EC'))
        if (m.b('time', true)) { ftext(c, `${Math.floor(p * 99 / 60)}:${String(Math.floor(p * 99) % 60).padStart(2, '0')}`, x + 5 * u, by + 2.7 * u, { size: 1.8 * u, family: VF.pop, weight: 600, fill: '#75869A', align: 'left' }); ftext(c, '1:39', x + W - 5 * u, by + 2.7 * u, { size: 1.8 * u, family: VF.pop, weight: 600, fill: '#75869A', align: 'right' }) }
        const cy = y + H - 4.8 * u, pulse = 1 + Math.sin(m.t * 3) * .025; badge(c, 'player-skip-forward', z.cx - 9 * u, cy, 2.4 * u, '#E8EEF5', VI, m.k(.65, .3, E.outBack)); c.save(); c.translate(z.cx, cy); c.scale(pulse, pulse); c.translate(-z.cx, -cy); badge(c, 'player-play', z.cx, cy, 3.6 * u, m.col('accent', '#79B7EC'), '#FFFFFF', m.k(.5, .35, E.outBack)); c.restore(); badge(c, 'player-track-next', z.cx + 9 * u, cy, 2.4 * u, '#E8EEF5', VI, m.k(.75, .3, E.outBack))
    }
}))

add(motion({
    id: 'vx-tpl-icon-grid', name: 'Pastel 生活图标格', cat: 'template', sec: 7, build: 2.4,
    note: '参考 p56-13：2×3 六个 pastel 圆底线稿图标和小标题依次弹出（飞机 / 相机 / 定位 / 美食 / 购物 / 咖啡）。行程、生活方式、分类导航用',
    params: [P.text('labels', '文字（|分隔）', '出行|拍照|地点|美食|购物|咖啡'), P.accent('#B8DDF9'), P.color('ink', '字色', VI)],
    draw(m) {
        const c = m.c, u = m.u, z = zone(m), labs = items(m.s('labels'), 6, ['出行', '拍照', '地点', '美食', '购物', '咖啡']), icons = ['plane', 'camera', 'map-pin', 'tools-kitchen-2', 'shopping-bag', 'coffee'], cols = m.P ? 2 : 3, rowsN = Math.ceil(6 / cols), W = Math.min(z.W, m.P ? 72 * u : 82 * u), cw = W / cols, gapY = m.P ? 14 * u : 12 * u, y0 = z.mid - (rowsN - 1) * gapY / 2, colors = [m.col('accent', '#B8DDF9'), VP.green, VP.peach, VP.purple, VP.yellow, '#EFD7B6']
        softCard(c, z.cx - W / 2, y0 - 8 * u, W, rowsN * gapY + 4 * u, 3 * u, .9)
        labs.forEach((s, i) => { const col = i % cols, row = Math.floor(i / cols), x = z.cx - W / 2 + cw * (col + .5), y = y0 + row * gapY, k = m.k(i * .16, .42, E.outBack); badge(c, icons[i], x, y, 3.5 * u, rgba(colors[i], .76), m.col('ink', VI), k); ftext(c, s, x, y + 5.5 * u, { size: 2.5 * u, family: VF.hei, weight: 600, fill: m.col('ink', VI), maxW: cw * .8, alpha: k }) })
    }
}))
