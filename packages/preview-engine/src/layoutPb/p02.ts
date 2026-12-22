/**
 * 排版 · 短视频叠字（「16格中文短视频模板拼贴海报」16 款）：几乎都是整屏画面 + 白色手写大字 +
 * 黄色笔刷下划线，配 REC 取景框、字幕条、勾选清单、时间胶囊、播放器、LOADING 这些「界面感」小件。
 *
 * 尺寸按参考图量过：参考图一格宽 = 100 单位。标题 10–14、清单 / 标签 5–7、涂鸦半径 4–7；
 * 贴底的元件用 yb() 按单位离底边，方屏 / 横屏画面矮了也不会挤出去。
 *
 * 元件（mod）：标题（连同笔刷 / 引号 / 贴着字的小心）、清单、结语、REC / 播放器 / 字幕条这类界面件、
 * 独立的涂鸦（太阳、纸飞机、音符、皇冠……）各一个；贴在照片上的胶带 / 白边跟着「图片格」走，不做元件。
 */
import { rgba } from '../stickerPack/kit'
import { FONT, INK, WHITE, YELLOW, band, brushBlock, caption, dArrow, dBolt, dCamera, dCloud, dCrown, dDaisy, dHeart, dNote, dPlane, dRing, dSmile, dSparkle, dSprig, dSun, line, lines, pill, quote, swash, tape, textW, title, tornPaper } from './els'
import { checks, control, iconRow, loading, musicUI, recUI, soundBars, timePills, videoBar } from './elsUi'
import { SH, Y, ap, bgFill, bgPaper, cc, cell, dim, host, icon, listOf, lw, mod, P, pairsOf, pb, pcol, photoEdge, pnum, polyCell, ptog, scrim, scrimX, ts, withK, yb, type O } from './kit'

/** 竖长画面（9:16 这种）；方屏 / 横屏时有些贴底元件要换到右边，免得跟列表挤在一起 */
const tall = (o: O): boolean => o.h > o.w * 1.4

/** 「画面压暗」：这一款所有压暗 / 托底渐层的浓度倍数（0 = 不压暗） */
const shade = (o: O): number => pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)

// 01 Daily Vlog：整屏自拍 + 电池 / REC / 四角取景框 / 时间码 + 黄色倾斜高亮标签
pb({
  id: 'p02-daily-vlog',
  name: 'Daily Vlog·录制取景框',
  a: YELLOW,
  texts: [
    ['t', '标题', 'Daily\nVlog'],
    ['tag', '高亮标签（换行分两条）', '记录生活\n也记录热爱']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.3, 0.35 * sh)
    scrim(o, 1, 0.72, 0.3 * sh)
    mod(o, 'rec', '录制取景框', () => {
      const m = 4.4 * g.u
      recUI(g, m, m, o.w - m * 2, o.h - m * 2, { time: 'auto', battery: true, size: 6.4, len: 8, col: pcol(o, 'recCol', '颜色', WHITE) }, ap(o, 0, 0.6))
    })
    mod(o, 't', '标题', () => {
      const box = title(g, t('t'), ...P(o, 0.09, 0.15), ts.script(14, pcol(o, 'tInk', '字色', WHITE), { align: 'left', step: 17, rot: -12, lh: 0.95, bold: 0.05, shadow: SH, swash: o.a, swashW: 2, maxW: o.w * 0.78 }), ap(o, 0.1, 0.9))
      // 参考图标题周围那几笔黄色：右上一竖、Vlog 右边一横、左下一撇
      swash(g, box.x0 + 39 * g.u, box.y0 + 15 * g.u, box.x0 + 42 * g.u, box.y0 + 1 * g.u, o.a, ap(o, 0.8, 0.3), 1.1, 0)
      swash(g, box.x1 + 2 * g.u, box.y1 - 9 * g.u, box.x1 + 16 * g.u, box.y1 - 14 * g.u, o.a, ap(o, 0.9, 0.3), 1.2, 0)
      swash(g, box.x0 + 3 * g.u, box.y1 + 3 * g.u, box.x0 + 20 * g.u, box.y1 - 4 * g.u, o.a, ap(o, 1, 0.3), 1.3, 0.2)
    })
    const doodle = pcol(o, 'doodleCol', '闪光 / 爱心颜色', WHITE)
    mod(o, 'spark', '大闪光', () => dSparkle(g, ...P(o, 0.8, 0.37), 5, doodle, ap(o, 0.7, 0.4)))
    mod(o, 'spark2', '小闪光', () => dSparkle(g, ...P(o, 0.24, 0.35), 2.8, doodle, ap(o, 0.8, 0.4), 0.5))
    mod(o, 'heart', '爱心', () => dHeart(g, ...P(o, 0.88, 0.64), 4.4, doodle, ap(o, 0.9, 0.4)))
    mod(o, 'tag', '高亮标签', () => {
      const ink = pcol(o, 'tagInk', '字色', INK)
      const tags = t('tag').split('\n').slice(0, 3)
      tags.forEach((s, i) =>
        band(g, s, P(o, 0.25 + i * 0.12, 0)[0], yb(o, g, 27 + (tags.length - 1 - i) * 8.5), { size: 6.8, bg: o.a, color: ink, weight: 900, rot: -10, lift: true, seed: 3 + i * 4, padX: 0.6, padY: 0.3 }, ap(o, 0.5 + i * 0.2, 0.5))
      )
    })
    mod(o, 'smile', '笑脸', () => dSmile(g, P(o, 0.83, 0)[0], yb(o, g, 22), 7, o.a, ap(o, 1, 0.4)))
  }
})

// 02 TALK：整屏播客 + 左上白底 TALK + 右上声波 + 引号两行手写 + 底部四角括号字幕条
pb({
  id: 'p02-talk-podcast',
  name: 'TALK·播客字幕条',
  a: YELLOW,
  texts: [
    ['tag', '栏目', 'TALK'],
    ['t', '标题', '有些话\n想对你说'],
    ['say', '字幕', '今天想和大家聊聊\n关于生活、关于成长的一些想法。']
  ],
  cells: [host()],
  over: (o, t, g) => {
    scrim(o, 1, 0.6, 0.6 * shade(o))
    const ty = Math.max(Y(o, 0.065), 9.5 * g.u)
    mod(o, 'tag', '栏目标签', () =>
      band(g, t('tag'), P(o, 0.2, 0)[0], ty, { size: 6, family: FONT.black, bg: pcol(o, 'tagBg', '底色', WHITE), color: pcol(o, 'tagInk', '字色', INK), weight: 900, clean: true, radius: 1, padX: 0.55, padY: 0.32, lift: true }, ap(o, 0, 0.4))
    )
    mod(o, 'wave', '声波', () => soundBars(g, o.w - 29 * g.u, ty, 22 * g.u, 13 * g.u, pcol(o, 'waveCol', '颜色', WHITE), 15, ap(o, 0.2, 0.4)))
    mod(o, 't', '标题（连引号）', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const [qx, qy] = P(o, 0.12, lw(o, 0.57, 0.45))
      quote(g, qx, qy - 3 * g.u, 3.6, ink, true, ap(o, 0.3, 0.4))
      const box = title(g, t('t'), qx + 4.5 * g.u, qy, ts.brush(9.4, ink, { align: 'left', step: 0, rot: -5, shadow: SH, swash: o.a, swashW: 1.8, maxW: o.w * 0.7 }), ap(o, 0.4, 0.9))
      quote(g, box.x1 + 12 * g.u, box.y1 - 5 * g.u, 3.6, ink, false, ap(o, 1.1, 0.4))
    })
    mod(o, 'say', '字幕条', () => {
      const cy = yb(o, g, 14.5)
      const bg = rgba(pcol(o, 'sayBg', '底色', '#0E1016'), 0.55)
      const cap = caption(g, t('say'), o.w / 2, cy, { size: 4.3, brackets: true, align: 'left', w: Math.min(88, (o.w / g.u) * 0.88), radius: 1.2, bg, color: pcol(o, 'sayInk', '字色', WHITE), padY: 0.95, lh: 1.45 }, ap(o, 0.9, 0.6))
      // 字幕框右下角一个黄色小 ▶
      withK(g, ap(o, 1.3, 0.3), () => control(g, 'play', o.w / 2 + cap.w / 2 - 2.8 * g.u, cy + cap.h / 2 - 2.6 * g.u, 2, o.a))
    })
  }
})

// 03 去看更大的世界：整屏登山 + 纸飞机 + 长白笔刷 + 右下黄框勾清单 + 📍在路上
pb({
  id: 'p02-world-checks',
  name: '去看更大的世界·黄色勾选',
  a: YELLOW,
  texts: [
    ['t', '标题', '去看\n更大的世界'],
    ['list', '清单（/分隔）', '旅行/风景/自由/遇见更好的自己'],
    ['pin', '定位', '在路上...']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.36, 0.45 * sh)
    scrim(o, 1, 0.6, 0.5 * sh)
    const box = mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const b = title(g, t('t'), ...P(o, 0.13, 0.15), ts.brush(11.2, ink, { align: 'left', step: 7, rot: -7, shadow: SH, maxW: o.w * 0.84 }), ap(o, 0.1, 1))
      // 一笔长白笔刷从标题左下斜扫到右上
      swash(g, b.x0 + 9 * g.u, b.y1 + 12 * g.u, b.x1 + 9 * g.u, b.y1 - 6 * g.u, ink, ap(o, 0.9, 0.4), 1.6, 0.25)
      return b
    })
    mod(o, 'plane', '纸飞机', () => dPlane(g, box.x1 + 7 * g.u, Math.max(box.y0 - 4 * g.u, 7 * g.u), 5.5, WHITE, ap(o, 0.7, 0.8), -22, 10))
    mod(o, 'list', '勾选清单', () => {
      const ink = pcol(o, 'listInk', '字色', WHITE)
      const gap = pnum(o, 'listGap', '行距', 2.06, 1.5, 3.2, 0.01)
      const items = listOf(t('list')).slice(0, 5)
      checks(g, items, P(o, lw(o, 0.53, 0.66), 0)[0], yb(o, g, 19.5 + (items.length - 1) * 9.5 * (gap / 2.06)), { size: 4.6, color: ink, weight: 800, mark: 'box', tick: o.a, markInk: o.a, shadow: SH, gap, markScale: 1.1 }, ap(o, 0.5, 0.9))
    })
    mod(o, 'pin', '定位', () => {
      const ink = pcol(o, 'pinInk', '字色', WHITE)
      const px = P(o, 0.085, 0)[0]
      const py = yb(o, g, 9)
      icon(g, 'pin', px, py, 3, ink, ap(o, 1, 0.4))
      const w = line(g, t('pin'), px + 4.6 * g.u, py, ts.kai(5, ink, { align: 'left', shadow: SH }), ap(o, 1.1, 0.5))
      withK(g, ap(o, 1.3, 0.4), () => {
        o.c.beginPath()
        o.c.moveTo(px + 4.6 * g.u, py + 3.6 * g.u)
        o.c.lineTo(px + 4.6 * g.u + w, py + 3.6 * g.u)
        o.c.strokeStyle = ink
        o.c.lineWidth = Math.max(1, 0.35 * g.u)
        o.c.stroke()
      })
    })
  }
})

// 04 新的一天：暖色室内 + 太阳笑脸 + 黄色时间胶囊列表 + 右下「加油！」
pb({
  id: 'p02-new-day-times',
  name: '新的一天·时间胶囊',
  a: YELLOW,
  texts: [
    ['t', '标题', '新的一天\n从微笑开始'],
    ['list', '时间表（时间 内容/…）', '08:00 起床洗漱/09:00 早餐/10:00 工作学习/12:00 午餐/15:00 运动放松/18:00 享受生活'],
    ['end', '结语', '加油！\n今天也很棒！']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.36, 0.5 * sh)
    const box = mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      return title(g, t('t'), ...P(o, 0.075, 0.15), ts.brush(11.6, ink, { align: 'left', step: 7.5, rot: -4, shadow: SH, swash: ink, swashW: 1.2, maxW: o.w * 0.8 }), ap(o, 0.1, 1))
    })
    mod(o, 'sun', '太阳笑脸', () => {
      const sx = box.x1 + 5 * g.u
      const sy = Math.max(box.y0 - 1 * g.u, 9 * g.u)
      dSun(g, sx, sy, 8.5, o.a, ap(o, 0.8, 0.5))
      dSmile(g, sx, sy, 3.4, o.a, ap(o, 1, 0.4))
    })
    scrimX(o, 0, 0.62, 0.45 * sh * ap(o, 0.3, 0.5))
    mod(o, 'list', '时间胶囊', () => {
      const ink = pcol(o, 'listInk', '字色', WHITE)
      const pillInk = pcol(o, 'pillInk', '时间字色', INK)
      const most = pnum(o, 'listGap', '行距', 11.4, 8, 16, 0.1)
      const rows = pairsOf(t('list')).slice(0, 7)
      const y0 = Math.max(Y(o, 0.36), box.y1 + 12 * g.u)
      // 行距：放得下就用设定值，放不下按剩余高度收紧
      const gap = Math.min(most, (o.h - 9 * g.u - y0) / g.u / Math.max(1, rows.length - 1))
      timePills(g, rows, P(o, 0.075, 0)[0], y0, { size: 5, color: ink, weight: 700, shadow: SH, gap, pillBg: o.a, pillFg: pillInk, pillR: 1.4 }, ap(o, 0.5, 1))
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const e = title(g, t('end'), P(o, tall(o) ? 0.42 : 0.64, 0)[0], yb(o, g, 17), ts.kai(5.8, ink, { align: 'left', lh: 1.35, rot: -8, shadow: SH, swash: ink, swashW: 0.5 }), ap(o, 1, 0.6))
      dSmile(g, Math.min(e.x1 + 5 * g.u, o.w - 5 * g.u), e.y0 + 3 * g.u, 4, ink, ap(o, 1.3, 0.4))
    })
  }
})

// 05 享受当下的音乐：整屏耳机 + 音符 + 长白笔刷 + 左下括线英文 + 右下声波
pb({
  id: 'p02-music-soul',
  name: '当下的音乐·英文声波',
  texts: [
    ['t', '标题', '享受\n当下的音乐'],
    ['en', '英文', 'Let the music\nheal your soul.']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.36, 0.5 * sh)
    scrim(o, 1, 0.72, 0.6 * sh)
    const box = mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const b = title(g, t('t'), ...P(o, 0.13, 0.12), ts.brush(11, ink, { align: 'left', step: 7, rot: -6, shadow: SH, maxW: o.w * 0.8 }), ap(o, 0.1, 1))
      swash(g, b.x0 + 7 * g.u, b.y1 + 13 * g.u, b.x1 + 10 * g.u, b.y1 - 7 * g.u, ink, ap(o, 0.9, 0.4), 1.2, 0.3)
      return b
    })
    mod(o, 'note', '音符', () => dNote(g, box.x1 + 10 * g.u, box.y0 + 7 * g.u, 5.4, WHITE, ap(o, 0.9, 0.4), false))
    // 左下：一道竖线拐成底线，托住英文和声波（括线和英文一个元件）
    mod(o, 'en', '英文（连括线）', () => {
      const lineCol = rgba(pcol(o, 'lineCol', '括线颜色', WHITE), 0.9)
      withK(g, ap(o, 0.9, 0.4), () => {
        const L = 6 * g.u
        o.c.beginPath()
        o.c.moveTo(L, yb(o, g, 25))
        o.c.lineTo(L, yb(o, g, 10.5))
        o.c.lineTo(o.w - L, yb(o, g, 10.5))
        o.c.strokeStyle = lineCol
        o.c.lineWidth = Math.max(1, 0.35 * g.u)
        o.c.stroke()
      })
      lines(g, t('en'), 11 * g.u, yb(o, g, 22), { size: 4.5, family: FONT.en, weight: 600, color: pcol(o, 'enInk', '字色', WHITE), align: 'left', lh: 1.45, shadow: SH }, ap(o, 1, 0.6))
    })
    mod(o, 'wave', '声波', () => {
      const bw = Math.min(o.w * 0.41, 60 * g.u)
      soundBars(g, o.w - 7 * g.u - bw, yb(o, g, 14.5), bw, 7 * g.u, pcol(o, 'waveCol', '颜色', WHITE), 26, ap(o, 1.1, 0.5), false)
    })
  }
})

// 06 诗和远方：画面被一道斜向白撕纸条撕成上下两段 + 顶 / 底撕边 + 金句 + Better Things Ahead + 纸飞机
pb({
  id: 'p02-torn-poem',
  name: '诗和远方·撕纸分层',
  anim: 'slide',
  a: YELLOW,
  texts: [
    ['t', '金句', '生活不止眼前的苟且\n还有诗和远方'],
    ['en', '英文手写', 'Better\nThings\nAhead']
  ],
  cells: [polyCell([[0, 0], [1, 0], [1, 0.545], [0, 0.7]]), polyCell([[0, 0.68], [1, 0.525], [1, 1], [0, 1]])],
  over: (o, t, g) => {
    const paper = pcol(o, 'paperCol', '撕纸颜色', '#FAFAF7')
    // 撕纸条沿左低右高的斜线（左 0.69 → 右 0.535）
    const ang = (Math.atan2((0.535 - 0.69) * o.h, o.w) * 180) / Math.PI
    mod(o, 'strip', '中间撕纸条', () => withK(g, ap(o, 0, 0.5), () => tornPaper(g, o.w / 2, o.h * 0.6125, Math.hypot(o.w, 0.155 * o.h) * 1.12, 9 * g.u, paper, 7, ang)))
    mod(o, 'edges', '上下撕边', () =>
      withK(g, ap(o, 0, 0.5), () => {
        tornPaper(g, o.w / 2, 1.5 * g.u, o.w * 1.12, 9 * g.u, paper, 3, -3)
        tornPaper(g, o.w / 2, o.h - 1.5 * g.u, o.w * 1.12, 9 * g.u, paper, 5, 2)
      })
    )
    mod(o, 't', '金句', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.07, 0.33), ts.brush(9.4, ink, { align: 'left', step: 9, lh: 1.35, rot: -8, shadow: SH, swash: o.a, swashW: 2.2, maxW: o.w * 0.9 }), ap(o, 0.2, 1.1))
      quote(g, box.x0 + (box.x1 - box.x0) * 0.88, box.y1 - 12 * g.u, 3.6, ink, false, ap(o, 1.2, 0.4))
    })
    mod(o, 'en', '英文手写', () => lines(g, t('en'), P(o, 0.08, 0)[0], yb(o, g, 33), { size: 5, family: FONT.script, weight: 700, color: pcol(o, 'enInk', '字色', WHITE), align: 'left', lh: 1.25, shadow: SH }, ap(o, 1, 0.6)))
    mod(o, 'plane', '纸飞机', () => dPlane(g, P(o, 0.8, 0)[0], yb(o, g, 24), 7, WHITE, ap(o, 1.2, 0.6), -10, 0))
  }
})

// 07 工作日常 VLOG：书桌 + 描边播放圆钮 + 四个倾斜白标签勾选 + 底部手写 + 弯箭头
pb({
  id: 'p02-work-tags',
  name: '工作日常·倾斜标签清单',
  a: YELLOW,
  texts: [
    ['t', '标题', '工作日常\nVLOG'],
    ['list', '清单（/分隔）', '早会/处理文件/会议沟通/下班啦'],
    ['end', '结语', '认真工作\n也要好好生活']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.32, 0.45 * sh)
    scrim(o, 1, 0.72, 0.5 * sh)
    const box = mod(o, 't', '标题', () =>
      title(g, t('t'), ...P(o, 0.1, 0.13), ts.brush(10, pcol(o, 'tInk', '字色', WHITE), { align: 'left', step: 13, rot: -10, shadow: SH, swash: o.a, swashW: 1.6, maxW: o.w * 0.72 }), ap(o, 0.1, 1))
    )
    mod(o, 'play', '播放钮', () => {
      const col = pcol(o, 'playCol', '颜色', WHITE)
      withK(g, ap(o, 0.8, 0.4), () => {
        const cx = box.x1 + 10 * g.u
        const cy = box.y1 - 12 * g.u
        o.c.beginPath()
        o.c.arc(cx, cy, 6.4 * g.u, 0, Math.PI * 2)
        o.c.strokeStyle = col
        o.c.lineWidth = Math.max(1, 0.7 * g.u)
        o.c.stroke()
        control(g, 'play', cx + 0.6 * g.u, cy, 3.4, col)
      })
    })
    mod(o, 'list', '标签清单', () => {
      const bg = pcol(o, 'listBg', '标签底色', WHITE)
      const ink = pcol(o, 'listInk', '字色', INK)
      const gap = pnum(o, 'listGap', '行距', 12, 9, 20, 0.1)
      const ty0 = Math.max(Y(o, 0.4), box.y1 + 12 * g.u)
      listOf(t('list'))
        .slice(0, 5)
        .forEach((s, i) => {
          pill(g, s, P(o, lw(o, 0.53, 0.64) + (i % 2) * 0.012, 0)[0], ty0 + i * gap * g.u, { size: 5, bg, fg: ink, weight: 800, icon: 'check', iconCol: ink, radius: 1, rot: [-4, 3, -2, 4, -3][i], align: 'left', h: 1.8, padX: 0.7 }, ap(o, 0.4 + i * 0.15, 0.4))
        })
    })
    mod(o, 'end', '结语', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const e = title(g, t('end'), P(o, 0.17, 0)[0], yb(o, g, 24), ts.kai(6.4, ink, { align: 'left', lh: 1.4, step: 7, rot: -12, shadow: SH }), ap(o, 1, 0.7))
      dSmile(g, e.x1 + 6 * g.u, e.y0 + 9 * g.u, 4, ink, ap(o, 1.4, 0.4))
      dArrow(g, e.x0 + 15 * g.u, e.y1 + 2 * g.u, e.x1 + 4 * g.u, e.y1 - 9 * g.u, ink, ap(o, 1.5, 0.5), -0.08, 0.4)
    })
  }
})

// 08 走在路上：夜晚街头背影 + 音符 + 底部精简播放器（窄声波 + 细进度 + ⏮ ◯⏸ ⏭）
pb({
  id: 'p02-walk-music',
  name: '走在路上·音乐播放器',
  a: YELLOW,
  texts: [['t', '标题', '走在路上\n听着喜欢的歌']],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.36, 0.5 * sh)
    scrim(o, 1, 0.66, 0.65 * sh)
    const box = mod(o, 't', '标题', () =>
      title(g, t('t'), ...P(o, 0.13, 0.19), ts.brush(10.4, pcol(o, 'tInk', '字色', WHITE), { align: 'left', step: 3, rot: -8, shadow: SH, swash: o.a, swashW: 1.8, maxW: o.w * 0.8 }), ap(o, 0.1, 1))
    )
    mod(o, 'note', '音符', () => dNote(g, box.x1 + 4 * g.u, box.y1 - 3 * g.u, 4.6, WHITE, ap(o, 0.9, 0.4)))
    mod(o, 'player', '播放器', () => {
      const W = Math.min(o.w * 0.72, 72 * g.u)
      musicUI(g, (o.w - W) / 2, yb(o, g, 33.6), W, { lite: true, s: 1.9, ink: pcol(o, 'playerCol', '颜色', WHITE), p: pnum(o, 'prog', '播放进度', 0.14, 0, 1, 0.01) }, ap(o, 0.8, 0.8))
    })
  }
})

// 09 生活的小确幸：米纸 + 五张白边照片（胶带）+ 左下方框勾清单 + 笑脸 / 相机 + 绿叶
pb({
  id: 'p02-joy-polaroids',
  name: '生活小确幸·胶带拍立得',
  anim: 'drop',
  texts: [
    ['t', '标题', '生活的\n小确幸'],
    ['list', '清单（/分隔）', '美食/旅行/还有你']
  ],
  cells: [
    cell(0.45, 0.085, 0.5, 0.24, { rotate: -7, mat: 'card' }),
    cell(0.04, 0.235, 0.44, 0.2, { rotate: 5, mat: 'card' }),
    cell(0.06, 0.41, 0.52, 0.24, { rotate: -8, mat: 'card' }),
    cell(0.58, 0.37, 0.35, 0.2, { rotate: 4, mat: 'card' }),
    cell(0.48, 0.6, 0.42, 0.19, { rotate: -2, mat: 'card' })
  ],
  under: (o) => bgPaper(pcol(o, 'paper', '纸色', '#F1EEE8'), 'rgba(110,90,60,0.05)')(o),
  over: (o, t, g) => {
    // 胶带贴在每张照片上沿（跟着图片格走）
    const tapeCol = rgba(pcol(o, 'tapeCol', '胶带颜色', '#AACDE6'), 0.78)
    for (let i = 0; i < 5; i += 1) {
      const q = cc(o, i)
      tape(g, q.cx + [-6, 0, 4, -2, 2][i] * g.u, q.y - 0.5 * g.u, 11, [-8, 6, 10, -6, 4][i], tapeCol, ap(o, 0.3 + i * 0.08, 0.3))
    }
    const leaf = pcol(o, 'leafCol', '绿叶颜色', '#5E8C4A')
    mod(o, 'leaf1', '左上绿叶', () => dSprig(g, ...P(o, 0.04, 0.2), 8, leaf, ap(o, 0.5, 0.6), -10))
    mod(o, 'leaf2', '右上绿叶', () => dSprig(g, ...P(o, 0.93, 0.05), 8, leaf, ap(o, 0.6, 0.6), 130))
    mod(o, 'leaf3', '右侧绿叶', () => dSprig(g, ...P(o, 0.96, 0.56), 6, leaf, ap(o, 0.7, 0.6), 170))
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', INK)
      const box = title(g, t('t'), P(o, 0.1, 0)[0], Math.max(Y(o, 0.065), 9 * g.u), ts.brush(8.6, ink, { align: 'left', step: 5, rot: -4 }), ap(o, 0.1, 0.8))
      dHeart(g, box.x1 + 5 * g.u, box.y0 + 6 * g.u, 3.4, ink, ap(o, 0.8, 0.4))
    })
    mod(o, 'list', '勾选清单', () => {
      const ink = pcol(o, 'listInk', '字色', INK)
      const items = listOf(t('list')).slice(0, 4)
      checks(g, items, P(o, 0.09, 0)[0], yb(o, g, 14 + (items.length - 1) * 10), { size: 5.8, family: FONT.kai, color: ink, weight: 700, mark: 'box', tick: ink, gap: 1.72 }, ap(o, 0.6, 0.9))
    })
    mod(o, 'smile', '笑脸', () => dSmile(g, P(o, 0.54, 0)[0], yb(o, g, 11), 5, INK, ap(o, 1.1, 0.4)))
    mod(o, 'camera', '相机', () => dCamera(g, P(o, 0.79, 0)[0], yb(o, g, 13), 6, INK, ap(o, 1.2, 0.4)))
  }
})

// 10 日落很美：整屏日落 + 手写 + 心 + 底部视频播放条（通栏进度 + 两端时间 + ⏮ ◯▶ ⏭）
pb({
  id: 'p02-sunset-player',
  name: '日落很美·视频播放条',
  texts: [
    ['t', '标题', '日落很美\n你也很美'],
    ['t0', '当前时间', '00:12'],
    ['t1', '总时长', '00:45']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.32, 0.4 * sh)
    scrim(o, 1, 0.7, 0.6 * sh)
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.12, 0.15), ts.brush(11, ink, { align: 'left', step: 15, rot: -6, shadow: SH, maxW: o.w * 0.8 }), ap(o, 0.1, 1))
      swash(g, box.x0 + 22 * g.u, box.y1 + 8 * g.u, box.x0 + 48 * g.u, box.y1 + 1 * g.u, ink, ap(o, 0.9, 0.3), 1.0, 0.2)
      swash(g, box.x0 + 27 * g.u, box.y1 + 10.5 * g.u, box.x0 + 42 * g.u, box.y1 + 6.5 * g.u, ink, ap(o, 1, 0.3), 0.6, 0.2)
      dHeart(g, box.x1 + 9 * g.u, box.y1 - 11 * g.u, 4.6, ink, ap(o, 0.9, 0.4))
    })
    mod(o, 'player', '播放条', () => {
      const W = Math.min(o.w * 0.87, 88 * g.u)
      videoBar(g, (o.w - W) / 2, yb(o, g, 22.5), W, { t0: t('t0'), t1: t('t1'), controls: true, under: true, s: 1.25, ink: pcol(o, 'playerCol', '颜色', WHITE), p: pnum(o, 'prog', '播放进度', 0.32, 0, 1, 0.01) }, ap(o, 0.8, 0.6))
    })
  }
})

// 11 把平凡的日子过成诗：整屏雏菊 + 雏菊线稿 + 黄下划线 + 右下居中竖列短句 + 笑脸
pb({
  id: 'p02-daisy-poem',
  name: '过成诗·竖列短句',
  a: YELLOW,
  texts: [
    ['t', '标题', '把平凡的日子\n过成诗'],
    ['list', '短句（换行分隔）', '花会开\n风会来\n一切都会好']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.36, 0.4 * sh)
    scrim(o, 1, 0.55, 0.4 * sh)
    const box = mod(o, 't', '标题', () =>
      title(g, t('t'), ...P(o, 0.15, 0.2), ts.brush(10.4, pcol(o, 'tInk', '字色', WHITE), { align: 'left', step: 17, rot: -6, shadow: SH, swash: o.a, swashW: 1.8, maxW: o.w * 0.82 }), ap(o, 0.1, 1))
    )
    // 雏菊：一根茎 + 花头
    mod(o, 'daisy', '雏菊', () => {
      const col = pcol(o, 'daisyCol', '颜色', WHITE)
      const fx = box.x1 + 6 * g.u
      const fy = box.y1 - 2 * g.u
      withK(g, ap(o, 0.9, 0.5), () => {
        o.c.beginPath()
        o.c.moveTo(fx, fy + 3 * g.u)
        o.c.quadraticCurveTo(fx - 1.2 * g.u, fy + 7 * g.u, fx - 0.4 * g.u, fy + 10 * g.u)
        o.c.strokeStyle = col
        o.c.lineWidth = Math.max(1, 0.4 * g.u)
        o.c.stroke()
      })
      dDaisy(g, fx, fy, 3.8, col, ap(o, 0.9, 0.5))
    })
    const lx = P(o, lw(o, 0.8, 0.84), 0)[0]
    mod(o, 'list', '竖列短句', () => {
      const ink = pcol(o, 'listInk', '字色', WHITE)
      const lh = pnum(o, 'listGap', '行距', 1.73, 1.2, 2.6, 0.01)
      const n = t('list').split('\n').length
      lines(g, t('list'), lx, yb(o, g, 26 + (n - 1) * 10.4 * (lh / 1.73)), { size: 6, family: FONT.kai, weight: 700, color: ink, align: 'center', lh, shadow: SH }, ap(o, 0.8, 0.8))
    })
    mod(o, 'smile', '笑脸', () => dSmile(g, lx, yb(o, g, 13), 5, WHITE, ap(o, 1.4, 0.4)))
  }
})

// 12 加油生活：画面压暗 + 蓝色笔刷涂抹 + 超大毛笔字 + 黄皇冠 / 闪电 + 未来可期 + 长箭头
pb({
  id: 'p02-cheer-brush',
  name: '加油生活·笔刷大字',
  a: '#2E9BFF',
  b: YELLOW,
  texts: [
    ['t', '大字', '加油\n生活'],
    ['end', '小字', '未来可期']
  ],
  cells: [host()],
  over: (o, t, g) => {
    dim(o, 0.62 * shade(o))
    // 四道彩色笔刷是铺满整屏、两头出画的底纹（压暗之上、大字之下），当底层处理：开关 + 颜色，不做元件
    const showStrokes = ptog(o, 'showStrokes', '彩色笔刷', true)
    const strokes: Array<[number, number, number, number, number, string]> = [
      [0.12, 0.3, 0.9, 9, -32, o.a],
      [0.3, 0.55, 0.85, 7, -28, pcol(o, 'stroke2', '第二笔颜色', '#5BD0FF')],
      [0.05, 0.7, 0.7, 4, -30, pcol(o, 'stroke3', '第三笔颜色', '#FF4FA0')],
      [0.62, 0.17, 0.5, 4, -35, o.a]
    ]
    if (showStrokes) {
      strokes.forEach(([fx, fy, fw, h, rot, col], i) => {
        const k = ap(o, i * 0.12, 0.5)
        if (k <= 0) return
        const [x, y] = P(o, fx, fy)
        o.c.save()
        o.c.translate(x, y)
        o.c.rotate((rot * Math.PI) / 180)
        o.c.globalAlpha *= 0.85
        brushBlock(g, 0, -h * g.u * 0.5, fw * Math.max(o.w, o.h) * 0.75, h * g.u, col, k, 11 + i * 3)
        o.c.restore()
      })
    }
    const box = mod(o, 't', '大字', () =>
      title(g, t('t'), P(o, 0.42, 0)[0], Math.min(Y(o, 0.36), yb(o, g, 78)), ts.brush(27, pcol(o, 'tInk', '字色', WHITE), { step: 17, lh: 1.07, rot: -6, shadow: 'rgba(0,0,0,0.5)', maxW: o.w * 0.86 }), ap(o, 0.3, 0.9))
    )
    mod(o, 'crown', '皇冠', () => dCrown(g, box.x1 - 9 * g.u, box.y0 - 5 * g.u, 5.5, o.b, ap(o, 0.9, 0.4)))
    mod(o, 'bolt', '闪电', () => dBolt(g, box.x0 + 2 * g.u, box.y1 - 2 * g.u, 6, o.b, ap(o, 1, 0.4)))
    mod(o, 'end', '小字（连箭头）', () => {
      const ink = pcol(o, 'endInk', '字色', WHITE)
      const e = title(g, t('end'), P(o, 0.27, 0)[0], yb(o, g, 22), ts.kai(8, ink, { align: 'left', rot: -12, shadow: SH }), ap(o, 1.1, 0.5))
      dArrow(g, e.x0 - 3 * g.u, e.y1 + 4 * g.u, e.x1 + 18 * g.u, e.y0 - 2 * g.u, ink, ap(o, 1.3, 0.5), -0.06, 0.45)
    })
  }
})

// 13 短暂的相遇：黑底 + 四张白边倾斜照片（胶带）+ 细白弧线 + 纸飞机 + TRAVEL VLOG
pb({
  id: 'p02-moments-tape',
  name: '短暂的相遇·黑底胶带照',
  anim: 'drop',
  texts: [
    ['t', '标题', '短暂的相遇\n是长久的回忆'],
    ['en', '英文', 'TRAVEL\nVLOG']
  ],
  cells: [
    cell(0.08, 0.255, 0.46, 0.225, { rotate: -2, mat: 'card' }),
    cell(0.48, 0.21, 0.49, 0.24, { rotate: -6, mat: 'card' }),
    cell(0.065, 0.49, 0.46, 0.36, { rotate: -2, mat: 'card' }),
    cell(0.51, 0.455, 0.445, 0.29, { rotate: 6, mat: 'card' })
  ],
  under: (o) => bgFill(pcol(o, 'bgCol', '底色', '#141416'))(o),
  over: (o, t, g) => {
    // 白边 + 胶带跟着四张照片走（图片格）
    photoEdge(o, g, [0, 1, 2, 3], 1.4, WHITE, ap(o, 0, 0.4))
    const tapeCol = rgba(pcol(o, 'tapeCol', '胶带颜色', '#EBEBEB'), 0.7)
    for (let i = 0; i < 4; i += 1) {
      const q = cc(o, i)
      tape(g, q.cx + (i % 2 ? 4 : -4) * g.u, q.y - 0.5 * g.u, 10, [-10, 8, 6, -8][i], tapeCol, ap(o, 0.3 + i * 0.08, 0.3))
    }
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.08, 0.075), ts.kai(8.2, ink, { align: 'left', step: 4.5, lh: 1.6, rot: -3 }), ap(o, 0.1, 0.9))
      dHeart(g, box.x1 + 5 * g.u, box.y1 - 5 * g.u, 3, ink, ap(o, 0.9, 0.4))
      swash(g, box.x0 + 14 * g.u, box.y1 + 4 * g.u, box.x1 - 2 * g.u, box.y1 - 1 * g.u, ink, ap(o, 1, 0.4), 0.45, 0.2)
    })
    mod(o, 'plane', '纸飞机', () => dPlane(g, P(o, 0.63, 0)[0], yb(o, g, 19), 6, WHITE, ap(o, 1, 0.5), -14, 0))
    mod(o, 'en', '英文', () => lines(g, t('en'), P(o, 0.82, 0)[0], yb(o, g, 18.5), { size: 4.2, family: FONT.en, weight: 800, color: pcol(o, 'enInk', '字色', WHITE), align: 'center', lh: 1.45, ls: 0.1 }, ap(o, 1.1, 0.5)))
  }
})

// 14 去做你想做的事：整屏晚霞背影 + 黄皇冠 + 双道黄笔刷 + 左列四句宣言 + 描边播放三角
pb({
  id: 'p02-do-it-list',
  name: '去做想做的事·竖列宣言',
  a: YELLOW,
  texts: [
    ['t', '标题', '去做\n你想做的事'],
    ['list', '宣言（换行分隔）', '更自由\n更勇敢\n更热爱\n更好的自己']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.42, 0.5 * sh)
    const box = mod(o, 't', '标题', () => {
      const b = title(g, t('t'), ...P(o, 0.14, 0.17), ts.brush(13, pcol(o, 'tInk', '字色', WHITE), { align: 'left', step: 8, rot: -9, shadow: SH, swash: o.a, swashW: 2.4, maxW: o.w * 0.84 }), ap(o, 0.1, 1))
      swash(g, b.x0 + 14 * g.u, b.y1 + 7 * g.u, b.x1 - 4 * g.u, b.y1 - 3 * g.u, o.a, ap(o, 1.1, 0.3), 1.2, 0.3)
      return b
    })
    mod(o, 'crown', '皇冠', () => dCrown(g, box.x0 + 39 * g.u, box.y0 + 2 * g.u, 5, o.a, ap(o, 0.8, 0.4)))
    scrimX(o, 0, 0.5, 0.35 * sh * ap(o, 0.5, 0.5))
    mod(o, 'list', '竖列宣言', () => {
      const ink = pcol(o, 'listInk', '字色', WHITE)
      const lh = pnum(o, 'listGap', '行距', 1.65, 1.2, 2.6, 0.01)
      lines(g, t('list'), P(o, 0.105, 0)[0], Math.max(Y(o, 0.5), box.y1 + 14 * g.u), { size: 5.7, family: FONT.kai, weight: 700, color: ink, align: 'left', lh, shadow: SH, bold: 0.03 }, ap(o, 0.7, 0.9))
    })
    mod(o, 'play', '播放三角', () => {
      const col = pcol(o, 'playCol', '颜色', WHITE)
      withK(g, ap(o, 1.2, 0.4), () => {
        const x = P(o, 0.88, 0)[0]
        const y = yb(o, g, 12)
        const R = 4.5 * g.u
        o.c.beginPath()
        o.c.moveTo(x - R * 0.6, y - R)
        o.c.lineTo(x + R, y)
        o.c.lineTo(x - R * 0.6, y + R)
        o.c.closePath()
        o.c.lineJoin = 'round'
        o.c.strokeStyle = col
        o.c.lineWidth = Math.max(1, 0.6 * g.u)
        o.c.stroke()
      })
    })
  }
})

// 15 今天也要开心呀：蓝天城市 + 黄太阳笑脸 / 云朵 + 黄色椭圆圈住第二行 + 中部四个图标
pb({
  id: 'p02-happy-icons',
  name: '今天也要开心·图标行',
  a: YELLOW,
  texts: [
    ['t', '标题', '今天\n也要开心呀'],
    ['icons', '图标字（/分隔）', '心情/快乐/生活/成长']
  ],
  cells: [host()],
  over: (o, t, g) => {
    scrim(o, 0, 0.45, 0.3 * shade(o), '20,60,120')
    mod(o, 'sun', '太阳笑脸', () => {
      const [sx, sy0] = P(o, 0.8, 0.095)
      const sy = Math.max(sy0, 13 * g.u)
      dSun(g, sx, sy, 12, o.a, ap(o, 0.1, 0.5))
      dSmile(g, sx, sy, 5, o.a, ap(o, 0.3, 0.4))
    })
    const cloud = pcol(o, 'cloudCol', '云朵颜色', WHITE)
    mod(o, 'cloud1', '左上云朵', () => dCloud(g, ...P(o, 0.1, 0.11), 6.5, cloud, ap(o, 0.2, 0.5)))
    mod(o, 'cloud2', '右侧云朵', () => dCloud(g, ...P(o, 0.89, 0.46), 7.5, cloud, ap(o, 0.4, 0.5)))
    mod(o, 't', '标题（连黄圈）', () => {
      const [tx, ty] = P(o, 0.19, 0.235)
      const T = ts.brush(13, pcol(o, 'tInk', '字色', WHITE), { align: 'left', step: 3, lh: 1.3, rot: -8, shadow: SH, maxW: o.w * 0.8 })
      const box = title(g, t('t'), tx, ty, T, ap(o, 0.2, 0.9))
      // 黄椭圆圈住最后一行（跟着标题一起斜）
      const rows = t('t').split('\n')
      const li = rows.length - 1
      const w2 = Math.min(textW(g, rows[li], T), o.w * 0.8)
      o.c.save()
      o.c.translate(tx, ty)
      o.c.rotate((-8 * Math.PI) / 180)
      dRing(g, 3 * li * g.u + w2 / 2, li * 1.3 * 13 * g.u - 1.5 * g.u, w2 / 2 + 7 * g.u, 14 * g.u, o.a, ap(o, 0.9, 0.6), 1)
      o.c.restore()
      dSparkle(g, box.x0 + 33 * g.u, box.y0 + 3 * g.u, 2.6, o.a, ap(o, 1.2, 0.3))
      dSparkle(g, box.x0 - 3 * g.u, box.y0 + 16 * g.u, 1.8, o.a, ap(o, 1.3, 0.3), 0.6)
    })
    mod(o, 'icons', '图标行', () => {
      const names = listOf(t('icons'))
      const kinds = ['smile', 'heart', 'star', 'leaf'] as const
      iconRow(g, kinds.map((kd, i) => [kd, names[i] ?? ''] as [typeof kd, string]), ...P(o, 0.5, 0.6), Math.min(94, (o.w / g.u) * 0.94), { size: 9.2, iconCol: o.a, ink: pcol(o, 'iconInk', '字色', WHITE) }, ap(o, 0.8, 0.8))
    })
  }
})

// 16 下一站：整屏夜空指天 + 双道白笔刷 + 实心心 + 右下 LOADING 进度条 + 闪光
pb({
  id: 'p02-next-loading',
  name: '下一站·LOADING',
  texts: [
    ['t', '标题', '下一站\n更好的自己'],
    ['load', '进度条字', 'LOADING']
  ],
  cells: [host()],
  over: (o, t, g) => {
    const sh = shade(o)
    scrim(o, 0, 0.36, 0.45 * sh)
    scrim(o, 1, 0.78, 0.45 * sh)
    mod(o, 't', '标题', () => {
      const ink = pcol(o, 'tInk', '字色', WHITE)
      const box = title(g, t('t'), ...P(o, 0.15, 0.17), ts.brush(11.4, ink, { align: 'left', step: 10, rot: -10, shadow: SH, swash: ink, swashW: 1.3, maxW: o.w * 0.8 }), ap(o, 0.1, 1))
      swash(g, box.x0 + 22 * g.u, box.y1 + 4 * g.u, box.x1 - 6 * g.u, box.y1 - 4 * g.u, ink, ap(o, 1.1, 0.3), 0.7, 0.3)
      dHeart(g, box.x1 + 5 * g.u, box.y0 + 6 * g.u, 3.6, ink, ap(o, 0.9, 0.4), true)
    })
    mod(o, 'load', '进度条', () => {
      const col = pcol(o, 'loadCol', '颜色', WHITE)
      const lx = P(o, lw(o, 0.69, 0.78), 0)[0]
      const ly = yb(o, g, 10.5)
      loading(g, t('load'), lx, ly, 46, col, ap(o, 0.8, 0.5), { s: 1.75, h: 5, center: true })
      dSparkle(g, lx + 19 * g.u, ly - 11 * g.u, 3, col, ap(o, 1.1, 0.4))
    })
  }
})
