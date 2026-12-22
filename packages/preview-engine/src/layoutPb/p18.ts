/**
 * 排版 · 口播出镜 浅蓝白（「排版/fmoN2」9 种竖版口播布局：浅蓝白底 + 白卡 + 藏青字 + 白边人像）：
 * 椭圆人像 + 左素材堆 + 右关键词、宽人像 + 两图 + 底条、关键词素材混排、左人像 + 右四宫格、顶条 + 居中圆 + 侧边素材、
 * 底部波浪关键词、左大图 + 右圆 + 关键词卡、左下人像 + 右上浮动卡、环绕图标。
 * 每张卡左上的深色编号 + 两行说明（「1 圆形人像蒙版 + 左侧素材堆 + 右侧关键词列表」）是图集标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p18/cNN.png，卡宽 ≈ 500 像素 = 100 单位，编号说明那一截之下才是版面），
 * 竖向按 9:16 重新排开。版面坐标见 elsTalk.ts。
 */
import { rrSub } from '../stickerPack/kit'
import { line } from './els'
import { type D, type O, type T, type TIco, HEI, block, capsule, card, cellIn, dashArc, dot, dotGrid, edge, icosOf, items, kAt, mod, oval, path, pcol, personEdge, popAt, rad, rect, rise, silk, slide, talk, tico, waves, who, wrap2 } from './elsTalk'
import { cc } from './kit'

const NAVY = '#1D2A45'
const BLUE = '#3C64B4'
const DOTS = '#C3D1E8'
/** 人像描边：白粗边 + 柔和落影 */
const RING = { col: '#FFFFFF', w: 1.1, shadow: 'rgba(60,90,150,0.28)', blur: 3 }

/** 素材格白边 + 落影（跟着格子淡入，不做元件） */
function matEdges(o: O, d: D, from: number, n: number, lw = 0.6): void {
  const col = pcol(o, 'matEdge', '素材白边颜色', '#FFFFFF')
  for (let i = from; i < from + n; i += 1) edge(o, d, i, col, lw, cellIn(o, i), 'rgba(60,90,150,0.22)', 2.2)
}

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 白条居中一行字（底部 / 顶部的条） */
function barText(o: O, t: T, d: D, key: string, label: string, x: number, y: number, w: number, h: number, size: number, delay: number, look: 'white' | 'soft' = 'white'): void {
  mod(o, key, label, () => {
    const ink = pcol(o, `${key}Ink`, '字色', NAVY)
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => {
      card(d.g, d.x(x), d.y(y), d.S * w, d.S * h, Math.min(h / 2, 3.4), look, look === 'soft' ? 'rgba(255,255,255,0.55)' : '')
      line(d.g, t(key), d.x(x + w / 2), d.y(y + h / 2), HEI(size, ink, 800, { align: 'center', maxW: d.S * (w - 6) }))
    })
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形人像蒙版 + 左侧素材堆 + 右侧关键词列表：左边三张圆角素材竖叠，中间偏右一个白边椭圆人像，
// 最右一列小图标 + 两字关键词；底部浅蓝波浪 + 两块点阵
// ═══════════════════════════════════════════════════════════════════
const Y01 = [14.6, 57.6, 100.6]
const HOLD01: TIco[] = ['cup', 'book', 'laptop']
talk({
  id: 'p18-stack-oval-list',
  name: '高效专注·左素材堆右关键词',
  theme: 'mist',
  a: BLUE,
  round: 0.09,
  texts: [
    ['words', '关键词（/ 分隔）', '高效/专注/规划/成长'],
    ['icons', '图标', '高效/目标/计划/成长']
  ],
  cells: [who(oval(62.5, 70.8, 43, 78)), ...Y01.map((y, i) => rect(4, y, 34.4, 38.5, { hold: HOLD01[i] }))],
  back: (o, d) => {
    waves(o, d, d.y(150), ['#DCE8FA', '#CADBF6', '#B6CDF2'], 4, 1, 0.6)
    dotGrid(d.g, ...d.p(81, 14), 5, 4, 3, 0.42, DOTS)
    dotGrid(d.g, ...d.p(44, 126), 6, 4, 3, 0.42, DOTS)
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    matEdges(o, d, 1, 3)
    mod(o, 'words', '右侧关键词', () => {
      const ic = icosOf(t('icons'), ['bolt', 'target', 'calendar', 'cube'])
      const ink = pcol(o, 'wordInk', '字色', NAVY)
      items(t('words'), 5).forEach((s, i) => {
        const y = 45 + i * 22
        const k = kAt(o, 0.2, i, 0.1, 0.5)
        popAt(g, k, d.x(90.4), d.y(y), () => {
          tico(g, ic[i] ?? 'star', d.x(90.4), d.y(y), 2.5, o.a, { solid: true })
          line(g, s, d.x(90.4), d.y(y + 8), HEI(4.6, ink, 800, { align: 'center', maxW: d.S * 16 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 圆角矩形人像 + 底部宽素材横幅：上面一大张横向圆角人像，下面两张素材并排，最底一条白条写一行关键词
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p18-wide-banner',
  name: '灵感计划·宽人像下两图',
  theme: 'mist',
  a: BLUE,
  round: 0.07,
  texts: [['bar', '底条文字', '灵感 · 计划 · 执行 · 复盘']],
  cells: [who(rect(4.4, 10, 91.2, 84)), rect(4.4, 98, 44.9, 44, { hold: 'book' }), rect(50.7, 98, 44.9, 44, { hold: 'laptop' })],
  over: (o, t, d) => {
    personEdge(o, d, RING)
    matEdges(o, d, 1, 2)
    barText(o, t, d, 'bar', '底条', 4.4, 147, 91.2, 17, 5.8, 0.45)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 柔和圆形人像 + 左上关键词 + 素材混排：左上三颗白胶囊（图标 + 词），一张「效率 87%」小卡，一张斜贴的黄便签；
// 右上一张白边斜放的素材照，右下白边圆人像
// ═══════════════════════════════════════════════════════════════════
const Y03 = [19, 36, 53]
talk({
  id: 'p18-mix-circle',
  name: '学习提升·关键词素材混排',
  theme: 'mist',
  a: BLUE,
  round: 0.04,
  texts: [
    ['words', '三颗胶囊（/ 分隔）', '学习/提升/自律'],
    ['icons', '胶囊图标', '时间/旗/闹钟'],
    ['statL', '数据卡标题', '效率'],
    ['stat', '数据卡数字', '87%'],
    ['note', '便签', '今日\n目标']
  ],
  cells: [who(oval(63.9, 98, 60)), rect(60, 15, 34, 34, { rotate: 4, mat: 'polaroid', matPad: 0.05, matFoot: 1.7, hold: 'image' })],
  back: (_o, d) => {
    dotGrid(d.g, ...d.p(46, 18), 5, 4, 2.6, 0.4, DOTS)
    dotGrid(d.g, ...d.p(76, 136), 7, 5, 2.6, 0.4, DOTS)
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'words', '关键词胶囊', () => {
      const ic = icosOf(t('icons'), ['clock', 'flag', 'alarm'])
      const ink = pcol(o, 'wordInk', '字色', NAVY)
      items(t('words'), 3).forEach((s, i) => {
        const y = Y03[i]
        slide(g, kAt(o, 0.15, i, 0.1, 0.5), -d.s(8), 0, () => {
          capsule(g, '', d.x(21.1), d.y(y), 11.4, 'white', HEI(5, ink, 800), d.S * 33.7)
          tico(g, ic[i], d.x(12.6), d.y(y), 2.5, NAVY, { solid: i > 0 })
          line(g, s, d.x(18.6), d.y(y), HEI(5.1, ink, 800, { align: 'left', maxW: d.S * 18 }))
        })
      })
    })
    mod(o, 'stat', '效率小卡', () => {
      slide(g, kAt(o, 0.45, 0, 0, 0.5), -d.s(8), 0, () => {
        card(g, d.x(4.4), d.y(66), d.S * 30, d.S * 26, 2.6, 'white', 'rgba(255,255,255,0.92)')
        line(g, t('statL'), d.x(8.4), d.y(72.6), HEI(3.6, NAVY, 600, { align: 'left', maxW: d.S * 20 }))
        // 数字大、末尾的「%」小一号并和数字底边对齐（同参考），整组不压到右边的柱子
        const stat = t('stat')
        const pct = /[%％]$/.test(stat)
        const num = pct ? stat.slice(0, -1) : stat
        const nw = line(g, num, d.x(8.4), d.y(84), HEI(7.2, '#25356A', 900, { align: 'left', maxW: d.S * (pct ? 9.6 : 13) }))
        if (pct) line(g, stat.slice(-1), d.x(8.4) + nw + d.s(0.3), d.y(84) + d.s(1), HEI(4.2, '#25356A', 800, { align: 'left' }))
        const c = g.c
        const hs = [0.35, 0.55, 0.75, 1]
        hs.forEach((h, i) => {
          const x = d.x(22.4 + i * 2.6)
          const top = d.y(88 - h * 13)
          const lg = c.createLinearGradient(0, top, 0, d.y(88))
          lg.addColorStop(0, i === 3 ? '#8FA6EA' : '#C9D3F3')
          lg.addColorStop(1, '#E8ECFA')
          c.beginPath()
          rrSub(c, x, top, d.S * 1.7, d.y(88) - top, d.S * 0.4)
          c.fillStyle = lg
          c.fill()
        })
      })
    })
    mod(o, 'note', '黄便签', () => {
      const [x, y] = d.p(19.7, 113)
      popAt(g, kAt(o, 0.6, 0, 0, 0.5), x, y, () => {
        const c = g.c
        c.save()
        c.translate(x, y)
        c.rotate(rad(-6))
        const w = d.S * 25
        const h = d.S * 27
        c.shadowColor = 'rgba(120,100,40,0.25)'
        c.shadowBlur = d.s(2)
        c.shadowOffsetY = d.s(0.6)
        c.beginPath()
        c.rect(-w / 2, -h / 2, w, h)
        c.fillStyle = pcol(o, 'noteCol', '便签颜色', '#FFF1BF')
        c.fill()
        c.restore()
        c.save()
        c.translate(x, y)
        c.rotate(rad(-6))
        block(g, t('note'), -d.s(1.5), -d.s(2.5), HEI(5.6, '#26304A', 600, { align: 'center', maxW: w * 0.85 }), 1.3)
        // 右下角一个勾
        c.beginPath()
        c.moveTo(d.s(4.5), d.s(8.5))
        c.lineTo(d.s(6.5), d.s(10.6))
        c.lineTo(d.s(10), d.s(6.4))
        c.strokeStyle = '#26304A'
        c.lineWidth = Math.max(1, d.s(0.5))
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.stroke()
        c.restore()
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 圆角矩形人像全左 + 右侧 4 宫格素材：左边一条高高的圆角人像，右边 2 × 2 四张白卡（上面素材、下面一行字）；
// 底下两块点阵
// ═══════════════════════════════════════════════════════════════════
const X04 = [42.4, 70.2]
const Y04 = [22, 80]
const CW04 = 26.6
const HOLD04: TIco[] = ['clock', 'book', 'clip', 'chartUp']
talk({
  id: 'p18-left-grid4',
  name: '时间管理·左人像右四宫格',
  theme: 'mist',
  a: BLUE,
  round: 0.08,
  texts: [['labels', '四格说明（/ 分隔）', '时间管理/知识输入/行动清单/复盘总结']],
  cells: [who(rect(3.6, 22, 36.4, 112)), ...[0, 1, 2, 3].map((i) => rect(X04[i % 2] + 1.6, Y04[i >> 1] + 1.6, CW04 - 3.2, 39, { hold: HOLD04[i] }))],
  back: (o, d) => {
    dotGrid(d.g, ...d.p(6, 146), 6, 4, 3, 0.42, DOTS)
    dotGrid(d.g, ...d.p(77, 148), 6, 4, 3, 0.42, DOTS)
    // 四张白卡垫在素材格下面（跟着格子淡入）
    for (let i = 0; i < 4; i += 1) {
      const q = cc(o, i + 1)
      withA(o, cellIn(o, i + 1), () => card(d.g, q.x - d.S * 1.6, q.y - d.S * 1.6, q.w + d.S * 3.2, q.h + d.S * 13.4, 2.6, 'white'))
    }
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    const ink = pcol(o, 'labelInk', '说明字色', NAVY)
    items(t('labels'), 4).forEach((s, i) => {
      const q = cc(o, i + 1)
      withA(o, cellIn(o, i + 1), () => line(g, s, q.cx, q.b + d.S * 6.4, HEI(4.2, ink, 800, { align: 'center', maxW: q.w })))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形人像居中 + 顶部关键词条 + 侧边素材：最上一条白条（三组 图标 + 词），中间白边圆人像，左右各一张竖素材，
// 下面一条白条写一句话
// ═══════════════════════════════════════════════════════════════════
talk({
  id: 'p18-circle-topbar',
  name: '方法工具案例·顶条居中圆',
  theme: 'mist',
  a: BLUE,
  round: 0.14,
  texts: [
    ['words', '顶条三个词（/ 分隔）', '方法/工具/案例'],
    ['icons', '顶条图标', '清单/对话/奖杯'],
    ['quote', '底条一句话', '用对方法，效率倍增，轻松达成目标”']
  ],
  // 圆和两边的竖素材留一道缝、不叠（人像描边画在最上层，叠了会从素材上划过去）
  cells: [who(oval(49.2, 82.6, 48)), rect(4.4, 60.6, 19.6, 44, { hold: 'book' }), rect(74.4, 60.6, 19.6, 44, { hold: 'clip' })],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    matEdges(o, d, 1, 2)
    mod(o, 'words', '顶部关键词条', () => {
      const ic = icosOf(t('icons'), ['list', 'chat', 'trophy'])
      const ink = pcol(o, 'wordInk', '字色', NAVY)
      rise(g, kAt(o, 0.1, 0, 0, 0.55), () => {
        card(g, d.x(4.4), d.y(16.8), d.S * 89.6, d.S * 16.4, 3.4, 'white')
        const list = items(t('words'), 4)
        const n = Math.max(1, list.length)
        list.forEach((s, i) => {
          const cx = 4.4 + (89.6 / n) * (i + 0.5)
          tico(g, ic[i] ?? 'star', d.x(cx - 6.2), d.y(25), 2.8, NAVY)
          line(g, s, d.x(cx - 2.2), d.y(25), HEI(5, ink, 800, { align: 'left', maxW: d.S * (89.6 / n - 12) }))
        })
      })
    })
    barText(o, t, d, 'quote', '底条一句话', 4.4, 131.6, 89.6, 14, 4.8, 0.5)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 柔和圆角矩形人像 + 底部波浪关键词流：上面一张圆角人像，下半层层浅蓝波浪，波浪上三颗半透明白胶囊
// ═══════════════════════════════════════════════════════════════════
const Y06 = [98, 117, 136]
talk({
  id: 'p18-wave-flow',
  name: '专注坚持成果·底部波浪',
  theme: 'mist',
  a: BLUE,
  round: 0.08,
  texts: [
    ['words', '三颗胶囊（/ 分隔）', '专注/坚持/成果'],
    ['icons', '胶囊图标', '目标/日历/成果']
  ],
  cells: [who(rect(15, 12, 62, 66))],
  back: (o, d) => {
    const k = kAt(o, 0, 0, 0, 0.8)
    // 层层错开的丝带波浪（右边略高），右下一团淡紫光
    silk(o, d, d.y(76), ['#E3EAFA', '#D2DDF8', '#C3D1F5', '#B4C5F2', '#A8BAEF', '#9DB0EC'], 15, 6.5, k, 14, 0.4)
    withA(o, k, () => {
      const c = o.c
      const [gx, gy] = d.p(84, 150)
      const rg = c.createRadialGradient(gx, gy, 0, gx, gy, d.S * 42)
      rg.addColorStop(0, 'rgba(176,164,236,0.38)')
      rg.addColorStop(1, 'rgba(176,164,236,0)')
      c.fillStyle = rg
      c.fillRect(0, 0, o.w, o.h)
    })
    dotGrid(d.g, ...d.p(81.5, 16), 4, 6, 3.2, 0.42, DOTS, k)
    dotGrid(d.g, ...d.p(70, 150), 6, 3, 3, 0.4, 'rgba(255,255,255,0.75)', k)
    // 左侧几道淡斜线
    for (let i = 0; i < 4; i += 1) path(d.g, [d.p(2 + i * 2.2, 70 - i * 1.5), d.p(10 + i * 2.2, 50 - i * 1.5)], 'rgba(180,196,224,0.5)', 0.18, k)
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'words', '波浪上的胶囊', () => {
      const ic = icosOf(t('icons'), ['target', 'calendar', 'trophy'])
      const ink = pcol(o, 'wordInk', '字色', NAVY)
      items(t('words'), 4).forEach((s, i) => {
        const y = Y06[i] ?? Y06[2] + (i - 2) * 19
        slide(g, kAt(o, 0.25, i, 0.12, 0.5), 0, d.s(6), () => {
          capsule(g, '', d.x(42), d.y(y), 11.4, 'soft', HEI(5, ink, 800), d.S * 28, 'rgba(255,255,255,0.62)')
          tico(g, ic[i] ?? 'star', d.x(33.4), d.y(y), 2.6, NAVY)
          line(g, s, d.x(39.4), d.y(y), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * 15 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆形人像右中 + 左侧大图素材 + 关键词：左边一张高高的圆角素材大图，右上白边圆人像，右下一张白卡四行（图标 + 词）
// ═══════════════════════════════════════════════════════════════════
const Y07 = [91, 102.5, 114, 125.5]
talk({
  id: 'p18-big-material',
  name: '清晰目标·左大图右圆关键词',
  theme: 'mist',
  a: BLUE,
  round: 0.08,
  texts: [
    ['rows', '四行（/ 分隔）', '清晰目标/分解任务/立即行动/持续迭代'],
    ['icons', '图标', '目标/剪贴板/行动/迭代']
  ],
  cells: [who(oval(72.8, 46, 48)), rect(3.6, 16, 43.4, 118, { hold: 'image' })],
  back: (_o, d) => dotGrid(d.g, ...d.p(5, 142), 6, 3, 3, 0.42, DOTS),
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    matEdges(o, d, 1, 1)
    mod(o, 'rows', '关键词卡', () => {
      const ic = icosOf(t('icons'), ['target', 'clip', 'rocket', 'refresh'])
      const ink = pcol(o, 'rowInk', '字色', NAVY)
      slide(g, kAt(o, 0.2, 0, 0, 0.5), d.s(8), 0, () => card(g, d.x(50), d.y(82), d.S * 45.6, d.S * 52, 3, 'white', 'rgba(255,255,255,0.9)'))
      items(t('rows'), 4).forEach((s, i) => {
        const y = Y07[i]
        slide(g, kAt(o, 0.3, i, 0.1, 0.45), d.s(6), 0, () => {
          tico(g, ic[i], d.x(58), d.y(y), 2.6, NAVY)
          line(g, s, d.x(64.6), d.y(y), HEI(4.9, ink, 800, { align: 'left', maxW: d.S * 28 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆角矩形人像左下 + 右上浮动卡片：左边偏下一张圆角人像，右上三张白卡（线稿图标 + 词）错落浮着，最下一条半透明白条
// ═══════════════════════════════════════════════════════════════════
const Y08 = [22, 50, 78]
talk({
  id: 'p18-float-cards',
  name: '设定目标·左下人像右上浮卡',
  theme: 'mist',
  a: BLUE,
  round: 0.09,
  texts: [
    ['cards', '三张卡（/ 分隔）', '设定目标/执行计划/复盘优化'],
    ['icons', '图标', '目标/日历/增长'],
    ['bar', '底条文字', '小步骤 · 大改变 · 持续成长']
  ],
  cells: [who(rect(4.4, 40, 39.2, 96))],
  back: (o, d) => {
    // 右下一片淡淡的山形光
    const c = o.c
    c.save()
    c.beginPath()
    c.moveTo(d.x(50), d.y(140))
    c.quadraticCurveTo(d.x(72), d.y(112), d.x(100), d.y(126))
    c.lineTo(d.x(100), d.y(140))
    c.closePath()
    c.fillStyle = 'rgba(208,222,246,0.55)'
    c.fill()
    c.restore()
  },
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'cards', '右侧浮动卡', () => {
      const ic = icosOf(t('icons'), ['target', 'calendar', 'chartUp'])
      const ink = pcol(o, 'cardInk', '字色', NAVY)
      items(t('cards'), 3).forEach((s, i) => {
        const y = Y08[i]
        const bob = o.thumb ? 0 : Math.sin(o.t * 1.4 + i * 1.3) * 0.5
        slide(g, kAt(o, 0.15, i, 0.12, 0.5), d.s(10), 0, () => {
          card(g, d.x(48), d.y(y + bob), d.S * 43, d.S * 22, 3, 'white')
          tico(g, ic[i], d.x(58), d.y(y + 11 + bob), 3.6, NAVY, { lw: 0.13 })
          line(g, s, d.x(65.2), d.y(y + 11 + bob), HEI(5.2, ink, 800, { align: 'left', maxW: d.S * 24 }))
        })
      })
    })
    barText(o, t, d, 'bar', '底条', 4.4, 144, 88.6, 16, 5, 0.5, 'soft')
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 柔和圆形人像 + 环绕素材图标 + 中心关键词：中间白边圆人像，外面一圈虚线轨道（几颗蓝色小球），
// 四角各一个线稿图标 + 两行字；最下一条白条「方法 + 工具 + 习惯 = 高效成长」
// ═══════════════════════════════════════════════════════════════════
const P09: Array<[number, number]> = [
  [14, 40],
  [84, 40],
  [13, 106],
  [85, 108]
]
talk({
  id: 'p18-orbit-icons',
  name: '方法工具习惯·环绕图标',
  theme: 'mist',
  a: '#8EA8DE',
  texts: [
    ['words', '四角文字（/ 分隔）', '灵感收集/时间规划/知识笔记/效率工具'],
    ['icons', '四角图标', '灵感/时间/文档/公文包'],
    ['bar', '底条文字', '方法 + 工具 + 习惯 = 高效成长']
  ],
  cells: [who(oval(49, 80, 54))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, RING)
    mod(o, 'orbit', '虚线轨道 + 小球', () => {
      const [cx, cy] = d.p(49, 80)
      const k = kAt(o, 0.1, 0, 0, 1)
      const spin = o.thumb ? 0 : o.t * 0.12
      const oc = pcol(o, 'orbitCol', '轨道颜色', 'rgba(150,170,214,0.7)')
      dashArc(g, cx, cy, d.S * 41, 0, Math.PI * 2, oc, 0.26, [1.2, 1.2], k)
      // 里圈两段短弧
      withA(o, 0.75, () => {
        dashArc(g, cx, cy, d.S * 33, rad(196), rad(256), oc, 0.22, [1, 1.2], k)
        dashArc(g, cx, cy, d.S * 33, rad(16), rad(76), oc, 0.22, [1, 1.2], k)
      })
        ;[205, 322, 168, 28, 128].forEach((a, i) => {
          const r = d.S * 41
          withA(o, k, () => {
            const x = cx + Math.cos(rad(a) + spin) * r
            const y = cy + Math.sin(rad(a) + spin) * r
            dot(g, x, y, i % 2 ? 1.1 : 1.5, o.a)
            dot(g, x - d.s(0.35), y - d.s(0.4), 0.45, 'rgba(255,255,255,0.8)')
          })
        })
    })
    mod(o, 'icons', '四角图标', () => {
      const ic = icosOf(t('icons'), ['bulb', 'clock', 'doc', 'brief'])
      const ink = pcol(o, 'iconInk', '字色', NAVY)
      items(t('words'), 4).forEach((s, i) => {
        const [x, y] = P09[i]
        popAt(g, kAt(o, 0.3, i, 0.1, 0.5), d.x(x), d.y(y), () => {
          // 参考里第一个是黄色灯泡，其余藏青线稿
          if (ic[i] === 'bulb') tico(g, 'bulb', d.x(x), d.y(y), 4.8, '#F2B937', { solid: true, hole: '#FFFFFF' })
          else tico(g, ic[i], d.x(x), d.y(y), 4.5, NAVY, { lw: 0.12 })
          block(g, wrap2(s), d.x(x), d.y(y + 13.2), HEI(5, ink, 800, { align: 'center', maxW: d.S * 20 }), 1.25)
        })
      })
    })
    barText(o, t, d, 'bar', '底条', 6, 140, 85.6, 14, 5, 0.55)
  }
})
