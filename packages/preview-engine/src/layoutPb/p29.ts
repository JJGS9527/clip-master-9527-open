/**
 * 排版 · 口播出镜 九种遮罩（「排版参考1/排版/IOxBS.jpg」9 款竖版口播模板：深蓝 / 浅蓝两套底，每款一种人像遮罩）：
 * 圆形头像 + 关键词环绕、椭圆横幅 + 产品讲解、圆角矩形 + 清单、半圆遮罩 + 场景、圆形双层 + A/B 对比、
 * 波形遮罩 + 三步递进、圆角横幅 + 数据、圆形堆叠 + 四点论证、斜切遮罩 + 故事时间线。
 * 每张卡上方的「1. 圆形头像 · 关键词环绕」这类是图集标注，不做进画面。
 *
 * 量法：参考卡放大 2 倍裁图（_tmp_pb/p29/cNN.png，卡宽 484–494 像素 = 100 单位），竖向按 9:16 重新排开：
 * 人像框 / 卡片的高按比例拉开，字号、图标、圆的大小不拉。版面坐标见 elsTalk.ts。
 */
import { rgba, rrSub } from '../stickerPack/kit'
import { type Pt, FONT, line } from './els'
import {
  type D,
  type O,
  type T,
  HEI,
  block,
  bubble,
  capsule,
  card,
  cellIn,
  cellPoly,
  curve,
  disc,
  edge,
  icosOf,
  items,
  kAt,
  mod,
  oval,
  path,
  pctText,
  pcol,
  personEdge,
  popAt,
  rad,
  rect,
  rise,
  slide,
  swoosh,
  talk,
  tico,
  who
} from './elsTalk'

const W = '#FFFFFF'
const INK = '#12204A'
const SH = 'rgba(0,0,0,0.35)'
/** 深色款人像描边：白细边 + 淡蓝光 */
const RING = { col: '#EEF2F8', w: 0.8, shadow: 'rgba(120,160,230,0.4)', blur: 2.8 }

/** 一块整体乘透明度 */
function withA(o: O, a: number, fn: () => void): void {
  if (a <= 0) return
  o.c.save()
  o.c.globalAlpha *= Math.min(1, a)
  fn()
  o.c.restore()
}

/** 一行字元件（字色可调） */
function heading(o: O, t: T, d: D, key: string, label: string, x: number, y: number, size: number, weight: number, delay: number, ink: string, align: 'left' | 'center' = 'center', maxW = 90, shadow = ''): void {
  mod(o, key, label, () => {
    const col = pcol(o, `${key}Ink`, '字色', ink)
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => line(d.g, t(key), d.x(x), d.y(y), HEI(size, col, weight, { align, maxW: d.S * maxW, shadow: shadow || undefined })))
  })
}

/** 多行字元件（\n 换行，字色可调） */
function headBlock(o: O, t: T, d: D, key: string, label: string, x: number, y: number, size: number, lh: number, delay: number, ink: string, align: 'left' | 'center' = 'left', maxW = 90, shadow = ''): void {
  mod(o, key, label, () => {
    const col = pcol(o, `${key}Ink`, '字色', ink)
    rise(d.g, kAt(o, delay, 0, 0, 0.55), () => block(d.g, t(key), d.x(x), d.y(y), HEI(size, col, 900, { align, maxW: d.S * maxW, shadow: shadow || undefined }), lh))
  })
}

/** 二次曲线采样成版面单位的点（给多边形格用） */
function qPts(p0: Pt, p1: Pt, p2: Pt, n = 24): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const a = (1 - t) * (1 - t)
    const b = 2 * (1 - t) * t
    const e = t * t
    return [a * p0[0] + b * p1[0] + e * p2[0], a * p0[1] + b * p1[1] + e * p2[1]] as Pt
  })
}

// ═══════════════════════════════════════════════════════════════════
// 01 圆形头像 · 关键词环绕：大圆人像外一圈细蓝环，三颗白胶囊（线稿图标 + 词）贴着圆边；下面一行大白字 + 一根蓝色短条
// ═══════════════════════════════════════════════════════════════════
const P01: Array<[number, number, number]> = [
  [63.4, 30.7, 33.5],
  [5.3, 85.8, 34.2],
  [63.4, 98.4, 33.5]
]
talk({
  id: 'p29-circle-pills',
  name: '高效生活·大圆头像关键词环绕',
  theme: 'abyss',
  a: '#4A7BD6',
  texts: [
    ['tags', '三颗胶囊（/ 分隔，右上 / 左下 / 右下）', '效率提升/时间管理/专注工作'],
    ['icons', '胶囊图标', '闪电/时钟/目标'],
    ['t', '标题', '高效生活 从今天开始']
  ],
  cells: [who(oval(50, 62, 68))],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'halo', '外圈细环', () => {
      const k = kAt(o, 0.1, 0, 0, 0.6)
      withA(o, k, () => {
        const c = g.c
        c.save()
        c.beginPath()
        c.arc(d.x(50), d.y(62), d.S * 36.6, 0, Math.PI * 2)
        c.strokeStyle = pcol(o, 'haloCol', '颜色', '#7FA3E6')
        c.lineWidth = Math.max(1, d.s(0.5))
        c.stroke()
        c.restore()
      })
    })
    personEdge(o, d, { ...RING, w: 0.5 })
    mod(o, 'pills', '关键词胶囊', () => {
      const ic = icosOf(t('icons'), ['bolt', 'clock', 'target'])
      const ink = pcol(o, 'pillInk', '字色', INK)
      items(t('tags'), 3).forEach((s, i) => {
        const [x, y, w] = P01[i]
        popAt(g, kAt(o, 0.25, i, 0.1, 0.5), d.x(x + w / 2), d.y(y), () => {
          bubble(g, d.x(x), d.y(y - 5.5), d.S * w, d.S * 11, 5.5, pcol(o, 'pillCol', '胶囊颜色', '#F5F7FB'), { shadow: 'rgba(0,0,0,0.3)' })
          tico(g, ic[i] ?? 'star', d.x(x + 6), d.y(y), 2.7, ink, { lw: 0.13 })
          line(g, s, d.x(x + 10.6), d.y(y + 0.2), HEI(4.8, ink, 700, { align: 'left', maxW: d.S * (w - 13) }))
        })
      })
    })
    heading(o, t, d, 't', '标题', 50, 138, 9, 900, 0.5, W, 'center', 92, SH)
    mod(o, 'bar', '蓝色短条', () => {
      const k = kAt(o, 0.65, 0, 0, 0.5)
      if (k <= 0) return
      const c = g.c
      const w = 22.2 * k
      c.save()
      c.beginPath()
      rrSub(c, d.x(50 - w / 2), d.y(152) - d.s(0.5), d.S * w, d.s(1), d.s(0.5))
      c.fillStyle = o.a
      c.fill()
      c.restore()
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 02 椭圆横幅 · 产品讲解：浅蓝底，上面一个宽椭圆人像（细蓝边），左下两行深蓝大字 + 三行勾选，右下一张产品素材
// ═══════════════════════════════════════════════════════════════════
const Y02 = [133, 145, 157]
talk({
  id: 'p29-wide-oval-product',
  name: '深层补水·椭圆横幅产品讲解',
  theme: 'pale',
  a: '#12204A',
  round: 0.04,
  texts: [
    ['t', '大字（两行）', '深层补水\n水润透亮'],
    ['checks', '勾选三行（/ 分隔）', '温和配方/保湿锁水/改善干燥']
  ],
  cells: [who(oval(50.8, 46, 92, 76)), rect(48, 120, 49, 52, { hold: 'bottle' })],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#8AAEE0', w: 0.45, shadow: 'rgba(60,100,170,0.18)', blur: 2.4 })
    headBlock(o, t, d, 't', '大字', 8, 107.5, 10, 1.4, 0.25, o.a, 'left', 44)
    mod(o, 'checks', '勾选三行', () => {
      const ink = pcol(o, 'checkInk', '字色', '#1E2B4F')
      items(t('checks'), 4).forEach((s, i) => {
        const y = Y02[i] ?? Y02[2] + (i - 2) * 12
        slide(g, kAt(o, 0.4, i, 0.1, 0.5), -d.s(6), 0, () => {
          tico(g, 'check', d.x(10.9), d.y(y), 2.5, ink, { lw: 0.13 })
          line(g, s, d.x(16.5), d.y(y + 0.2), HEI(5, ink, 600, { align: 'left', maxW: d.S * 28 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 03 圆角矩形 · 清单式：上面一张白边圆角人像，下面两行白色大字，三行深色条（左边宝蓝编号块 + 白字）
// ═══════════════════════════════════════════════════════════════════
const Y03 = [128, 145, 162]
talk({
  id: 'p29-frame-checklist',
  name: '3个好习惯·上人像下编号清单',
  theme: 'abyss',
  a: '#2F5BB0',
  round: 0.07,
  texts: [
    ['t', '大字（两行）', '提升效率的\n3 个好习惯'],
    ['rows', '三行（/ 分隔）', '早起规划一天/专注深耕 25 分钟/每日复盘总结']
  ],
  cells: [who(rect(6, 8, 87.6, 74))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { ...RING, w: 1 })
    headBlock(o, t, d, 't', '大字', 7.9, 103, 9.3, 1.5, 0.25, W, 'left', 86, SH)
    mod(o, 'rows', '编号清单', () => {
      const ink = pcol(o, 'rowInk', '字色', W)
      items(t('rows'), 4).forEach((s, i) => {
        const y = Y03[i] ?? Y03[2] + (i - 2) * 17
        slide(g, kAt(o, 0.4, i, 0.1, 0.5), -d.s(8), 0, () => {
          card(g, d.x(6.7), d.y(y - 7), d.S * 85.7, d.S * 14, 2.2, 'glass', 'rgba(8,20,48,0.78)', 'rgba(255,255,255,0.14)')
          const c = g.c
          c.save()
          c.beginPath()
          rrSub(c, d.x(6.7), d.y(y - 7), d.S * 13.1, d.S * 14, d.s(2.2))
          c.fillStyle = o.a
          c.fill()
          c.restore()
          line(g, String(i + 1).padStart(2, '0'), d.x(13.25), d.y(y + 0.2), HEI(5.6, W, 800, { align: 'center' }))
          line(g, s, d.x(24.5), d.y(y + 0.2), HEI(5.2, ink, 600, { align: 'left', maxW: d.S * 64 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 04 半圆遮罩 · 场景结合：上半是人物所在的场景（下沿一道往下鼓的大弧），下面两行大白字（中文 + 英文）、
// 一颗宝蓝胶囊、三个白色线稿图标 + 字
// ═══════════════════════════════════════════════════════════════════
const POLY04: Pt[] = [[0, 0], [100, 0], ...qPts([100, 62], [50, 114], [0, 62])]
talk({
  id: 'p29-arc-scene',
  name: '打造理想workspace·半圆场景遮罩',
  theme: 'abyss',
  round: 0,
  a: '#2F62C8',
  texts: [
    ['t', '大字（中文）', '打造理想'],
    ['en', '大字（英文）', 'workspace'],
    ['pill', '胶囊', '舒适环境 · 专注高效'],
    ['feats', '三个图标说明（/ 分隔）', '人体工学座椅/自然光线/绿植净化'],
    ['icons', '图标', '椅子/太阳/叶子']
  ],
  cells: [who({ x: 0, y: 0, w: 100, h: 88, shape: 'poly', poly: POLY04 })],
  over: (o, t, d) => {
    const { g } = d
    // 弧形下沿一道淡蓝亮边
    mod(o, 'arcEdge', '弧形亮边', () => {
      const k = kAt(o, 0.1, 0, 0, 0.6)
      path(g, curve(d.p(100, 62), d.p(50, 114), d.p(0, 62), 36), pcol(o, 'arcCol', '颜色', 'rgba(150,185,245,0.7)'), 0.35, k)
    })
    heading(o, t, d, 't', '大字（中文）', 50, 106, 11.7, 900, 0.3, W, 'center', 90, SH)
    mod(o, 'en', '大字（英文）', () => {
      const ink = pcol(o, 'enInk', '字色', W)
      rise(g, kAt(o, 0.4, 0, 0, 0.55), () => line(g, t('en'), d.x(50), d.y(122), { size: 11.5, family: FONT.black, weight: 800, color: ink, align: 'center', maxW: d.S * 90, shadow: SH }))
    })
    mod(o, 'pill', '宝蓝胶囊', () => {
      popAt(g, kAt(o, 0.5, 0, 0, 0.5), d.x(49), d.y(139), () => capsule(g, t('pill'), d.x(49), d.y(139), 8.9, 'white', HEI(4.8, W, 700), d.S * 62, o.a))
    })
    mod(o, 'feats', '三个图标', () => {
      const ic = icosOf(t('icons'), ['chair', 'sun', 'leaf'])
      const ink = pcol(o, 'featInk', '字色', W)
      items(t('feats'), 4).forEach((s, i, list) => {
        const n = Math.max(1, list.length)
        const x = 50 + (i - (n - 1) / 2) * 29.9
        popAt(g, kAt(o, 0.6, i, 0.1, 0.5), d.x(x), d.y(154), () => {
          const c = g.c
          c.save()
          c.beginPath()
          c.arc(d.x(x), d.y(154), d.s(5), 0, Math.PI * 2)
          c.strokeStyle = ink
          c.lineWidth = Math.max(1, d.s(0.24))
          c.stroke()
          c.restore()
          tico(g, ic[i] ?? 'star', d.x(x), d.y(154), 3, ink, { lw: 0.13 })
          line(g, s, d.x(x), d.y(165), HEI(4.3, ink, 600, { align: 'center', maxW: d.S * 28 }))
        })
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 05 圆形双层 · 对比选择：顶上两行大白字，中间双层白环圆人像，下面左右两列方案（浅蓝小标题 + 三行白字），
// 中间一根细竖线穿过 VS 圆圈；最下一行小字
// ═══════════════════════════════════════════════════════════════════
const C05: Pt = [50, 72]
talk({
  id: 'p29-ab-compare',
  name: 'A/B方案·圆形双层对比',
  theme: 'abyss',
  a: '#8DB4F5',
  texts: [
    ['t', '标题（两行）', 'A/B 方案\n如何选？'],
    ['a', '左列（第一行是小标题，/ 分隔）', '方案 A/稳健型/风险低/收益稳'],
    ['b', '右列（第一行是小标题，/ 分隔）', '方案 B/成长型/风险高/收益高'],
    ['sub', '底部小字', '根据目标和风险偏好选择']
  ],
  cells: [who(oval(C05[0], C05[1], 56))],
  over: (o, t, d) => {
    const { g } = d
    headBlock(o, t, d, 't', '标题', 50, 22, 9.4, 1.6, 0.15, W, 'center', 90, SH)
    mod(o, 'rings', '双层白环', () => {
      const k = kAt(o, 0.2, 0, 0, 0.6)
      withA(o, k, () => {
        const c = g.c
        c.save()
        c.beginPath()
        c.arc(d.x(C05[0]), d.y(C05[1]), d.S * 31.6, 0, Math.PI * 2)
        c.strokeStyle = 'rgba(255,255,255,0.55)'
        c.lineWidth = Math.max(1, d.s(0.3))
        c.stroke()
        c.restore()
      })
    })
    personEdge(o, d, { ...RING, w: 0.9 })
    mod(o, 'cols', '两列方案', () => {
      const head = o.a
      const ink = pcol(o, 'colInk', '字色', W)
        ;[
          [20.6, items(t('a'), 5)],
          [79.4, items(t('b'), 5)]
        ].forEach(([x, list], side) =>
          (list as string[]).forEach((s, i) => {
            const y = 116 + (i === 0 ? 0 : 1 + i * 10)
            rise(g, kAt(o, 0.35 + side * 0.08, i, 0.08, 0.5), () =>
              line(g, s, d.x(x as number), d.y(y), HEI(i === 0 ? 5.3 : 5.9, i === 0 ? head : ink, 800, { align: 'center', maxW: d.S * 30 }))
            )
          })
        )
    })
    mod(o, 'vs', 'VS 圆圈 + 竖线', () => {
      const k = kAt(o, 0.45, 0, 0, 0.6)
      const col = 'rgba(255,255,255,0.5)'
      path(g, [d.p(50, 104), d.p(50, 128.3)], col, 0.22, k)
      path(g, [d.p(50, 145.7), d.p(50, 158)], col, 0.22, k)
      popAt(g, k, d.x(50), d.y(137), () => {
        const c = g.c
        c.save()
        c.beginPath()
        c.arc(d.x(50), d.y(137), d.s(7.7), 0, Math.PI * 2)
        c.strokeStyle = 'rgba(255,255,255,0.9)'
        c.lineWidth = Math.max(1, d.s(0.32))
        c.stroke()
        c.restore()
        line(g, 'VS', d.x(50), d.y(137.2), { size: 6, family: FONT.en, weight: 900, color: W, align: 'center' })
      })
    })
    heading(o, t, d, 'sub', '底部小字', 50, 168, 5.6, 600, 0.6, W, 'center', 92)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 06 波形遮罩 · 节奏递进：上半浅色层层波浪（下沿起伏），波浪里一个粗白边圆人像；下面一行大白字、
// 三个白色步骤框（箭头连着），最下一行小字
// ═══════════════════════════════════════════════════════════════════
/** 顶部浅色波浪：从画面顶铺到一道起伏的下沿，几层由深到浅往上叠（宽画面里铺满整个画面宽） */
function topWaves(o: O, d: D, k: number): void {
  if (k <= 0) return
  const c = o.c
  const W0 = o.w
  const tt = o.thumb ? 0 : o.t
  const layers: Array<[number, number, number, string]> = [
    [90, 7, 0.6, '#5D84CC'],
    [83, 8, 2.3, '#94B2E6'],
    [74, 8.5, 3.6, '#C2D5F2'],
    [63, 7, 5.1, '#EDF3FB']
  ]
  c.save()
  c.globalAlpha *= Math.min(1, k * 1.3)
  layers.forEach(([y, amp, ph], j) => {
    const col = pcol(o, `wave${j}`, `波浪 ${j + 1} 颜色`, layers[j][3])
    const yAt = (x: number): number => {
      const u = x / W0
      return d.y(y) + (Math.sin(u * Math.PI * 2 * 0.8 + ph + tt * 0.25 * (j % 2 ? -1 : 1)) * 0.7 + Math.sin(u * Math.PI * 2 * 1.6 + ph * 1.7) * 0.3) * amp * d.S
    }
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(W0, 0)
    for (let i = 48; i >= 0; i -= 1) c.lineTo((W0 * i) / 48, yAt((W0 * i) / 48))
    c.closePath()
    c.fillStyle = col
    c.fill()
    c.beginPath()
    for (let i = 0; i <= 48; i += 1) {
      const x = (W0 * i) / 48
      if (i) c.lineTo(x, yAt(x))
      else c.moveTo(x, yAt(x))
    }
    c.strokeStyle = 'rgba(255,255,255,0.65)'
    c.lineWidth = Math.max(1, d.S * 0.3)
    c.stroke()
  })
  c.restore()
}
const X06: Array<[number, number]> = [
  [4.8, 23.8],
  [38.1, 23.8],
  [71.4, 23.8]
]
talk({
  id: 'p29-wave-steps',
  name: '从入门到精通·波形遮罩三步递进',
  theme: 'abyss',
  a: '#FFFFFF',
  texts: [
    ['t', '标题', '从入门 到精通'],
    ['steps', '三步（标题 说明 / …）', '入门 基础知识/进阶 实战技巧/精通 融会贯通'],
    ['sub', '底部小字', '持续学习 · 稳步提升']
  ],
  cells: [who(oval(50, 47, 56))],
  back: (o, d) => mod(o, 'waves', '顶部波浪', () => topWaves(o, d, kAt(o, 0, 0, 0, 0.8))),
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#FFFFFF', w: 1.6, shadow: 'rgba(40,80,160,0.3)', blur: 3 })
    heading(o, t, d, 't', '标题', 50, 106, 9.5, 900, 0.3, W, 'center', 90, SH)
    mod(o, 'steps', '三步框', () => {
      const ink = pcol(o, 'stepInk', '字色', INK)
      const fill = pcol(o, 'stepCol', '框颜色', '#F2F5FA')
      const list = items(t('steps'), 3)
      list.forEach((s, i) => {
        const [x, w] = X06[i]
        const sp = s.search(/\s/)
        const head = sp > 0 ? s.slice(0, sp) : s
        const desc = sp > 0 ? s.slice(sp + 1).trim() : ''
        popAt(g, kAt(o, 0.4, i, 0.15, 0.5), d.x(x + w / 2), d.y(133), () => {
          card(g, d.x(x), d.y(120), d.S * w, d.S * 26, 2.2, 'white', fill)
          line(g, head, d.x(x + w / 2), d.y(128.5), HEI(5.3, ink, 800, { align: 'center', maxW: d.S * (w - 3) }))
          line(g, desc, d.x(x + w / 2), d.y(138), HEI(4.4, '#2C3A60', 600, { align: 'center', maxW: d.S * (w - 3) }))
        })
        if (i > 0) path(g, [d.p(X06[i - 1][0] + X06[i - 1][1] + 1.6, 133), d.p(x - 2.2, 133)], W, 0.8, kAt(o, 0.5, i, 0.15, 0.4), null, 2.6)
      })
    })
    heading(o, t, d, 'sub', '底部小字', 50, 163, 5.7, 700, 0.75, W, 'center', 90)
  }
})

// ═══════════════════════════════════════════════════════════════════
// 07 圆角横幅 · 数据支持：浅蓝底，上面一张宽圆角人像，深蓝大标题、细分隔线，三列大数字（% 缩小）+ 说明，
// 列间细竖线，最下一颗深蓝胶囊
// ═══════════════════════════════════════════════════════════════════
const X07 = [19.6, 50.2, 81.3]
talk({
  id: 'p29-banner-stats',
  name: '消费趋势报告·圆角横幅三列数据',
  theme: 'pale',
  a: '#1E3A8A',
  round: 0.11,
  texts: [
    ['t', '标题', '2024 消费趋势报告'],
    ['stats', '三个数字（/ 分隔）', '68%/42%/35%'],
    ['labels', '三列说明（/ 分隔，\\n 换行）', '更关注品质/偏好个性化\n选择/重视可持续\n发展'],
    ['pill', '底部胶囊', '数据驱动洞察 · 把握未来机遇']
  ],
  cells: [who(rect(4.3, 6, 92.6, 62))],
  over: (o, t, d) => {
    const { g } = d
    personEdge(o, d, { col: '#FFFFFF', w: 0.6, shadow: 'rgba(60,90,150,0.22)', blur: 2.6 })
    heading(o, t, d, 't', '标题', 50.5, 84, 9, 900, 0.25, '#14224D', 'center', 90)
    mod(o, 'stats', '三列数据', () => {
      const ink = pcol(o, 'statInk', '数字颜色', '#14224D')
      const sub = pcol(o, 'labelInk', '说明颜色', '#2A3758')
      const k = kAt(o, 0.35, 0, 0, 0.5)
      withA(o, k, () => {
        const c = g.c
        c.fillStyle = 'rgba(30,58,138,0.18)'
        c.fillRect(d.x(9.6), d.y(97), d.S * 81.8, Math.max(1, d.s(0.16)))
          ;[34.7, 65.8].forEach((x) => c.fillRect(d.x(x), d.y(104), Math.max(1, d.s(0.16)), d.S * 30))
      })
      const nums = items(t('stats'), 3)
      const labels = items(t('labels'), 3)
      X07.forEach((x, i) => {
        rise(g, kAt(o, 0.4, i, 0.1, 0.5), () => {
          pctText(g, nums[i] ?? '', d.x(x), d.y(110), HEI(9.5, ink, 900, { align: 'center' }), 0.55)
          block(g, labels[i] ?? '', d.x(x), d.y(labels[i]?.includes('\n') ? 126 : 123), HEI(4.3, sub, 600, { align: 'center', maxW: d.S * 28 }), 1.4)
        })
      })
    })
    mod(o, 'pill', '底部胶囊', () => {
      popAt(g, kAt(o, 0.6, 0, 0, 0.5), d.x(50.5), d.y(152), () => capsule(g, t('pill'), d.x(50.5), d.y(152), 11.5, 'white', HEI(5.3, W, 700), d.S * 90.4, o.a))
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 08 圆形堆叠 · 多点论证：三个白边圆一字排开（中间人像大、压在两边素材圆上，蓝色描边），大白字问句，
// 四列白色线稿图标 + 两行字（列间细竖线），最下一颗白描边胶囊
// ═══════════════════════════════════════════════════════════════════
const X08 = [13.8, 37.5, 61.3, 85.2]
talk({
  id: 'p29-stack-circles4',
  name: '为什么选择我们·圆形堆叠四点论证',
  theme: 'abyss',
  a: '#3E7BE0',
  texts: [
    ['t', '问句', '为什么选择我们？'],
    ['points', '四列（/ 分隔，\\n 换行）', '专业团队\n经验丰富/贴心服务\n快速响应/优质产品\n品质保障/持续创新\n超越期待'],
    ['icons', '四列图标', '时钟/对话/奖杯/文档'],
    ['pill', '底部胶囊', '用心做好每一步']
  ],
  // 人像圆压在两边素材圆上（同参考）：人物格不从整屏缩进来，最后画
  cells: [who(oval(50, 42, 50, 50, { travel: false })), oval(17.2, 46, 31, 31, { hold: 'cup' }), oval(82.8, 46, 30, 30, { hold: 'image' })],
  over: (o, t, d) => {
    const { g } = d
    edge(o, d, 1, 'rgba(255,255,255,0.9)', 0.7, cellIn(o, 1), 'rgba(0,0,0,0.3)', 2)
    edge(o, d, 2, 'rgba(255,255,255,0.9)', 0.7, cellIn(o, 2), 'rgba(0,0,0,0.3)', 2)
    personEdge(o, d, { col: '#4A86EA', w: 1.2, shadow: 'rgba(80,140,255,0.45)', blur: 3 })
    heading(o, t, d, 't', '问句', 50, 90, 9.2, 900, 0.3, W, 'center', 92, SH)
    mod(o, 'points', '四列论点', () => {
      const ic = icosOf(t('icons'), ['clock', 'chat', 'trophy', 'doc'])
      const ink = pcol(o, 'pointInk', '字色', W)
      const list = items(t('points'), 4)
      withA(o, kAt(o, 0.4, 0, 0, 0.5), () => {
        const c = g.c
        c.fillStyle = 'rgba(255,255,255,0.18)'
          ;[25.6, 49.4, 73.2].forEach((x) => c.fillRect(d.x(x), d.y(104), Math.max(1, d.s(0.16)), d.S * 34))
      })
      list.forEach((s, i) => {
        const x = X08[i]
        popAt(g, kAt(o, 0.45, i, 0.08, 0.5), d.x(x), d.y(114), () => {
          tico(g, ic[i] ?? 'star', d.x(x), d.y(112), 4, ink, { lw: 0.12 })
          block(g, s, d.x(x), d.y(129), HEI(4.6, ink, 600, { align: 'center', maxW: d.S * 22 }), 1.45)
        })
      })
    })
    mod(o, 'pill', '底部胶囊', () => {
      popAt(g, kAt(o, 0.65, 0, 0, 0.5), d.x(49.1), d.y(156), () => {
        bubble(g, d.x(18.2), d.y(156 - 5.35), d.S * 61.8, d.S * 10.7, 5.35, 'rgba(255,255,255,0.04)', { edge: 'rgba(255,255,255,0.85)', edgeW: 0.3 })
        line(g, t('pill'), d.x(49.1), d.y(156.2), HEI(5.3, W, 700, { align: 'center', maxW: d.S * 56 }))
      })
    })
  }
})

// ═══════════════════════════════════════════════════════════════════
// 09 斜切遮罩 · 故事讲述：右边一块斜切成「<」形的人像（左边两道亮边），左上两行大白字，
// 左边三段时间线（白圈图标 + 粗字 + 小字，竖线连着），左下两行手写字 + 一笔下划线
// ═══════════════════════════════════════════════════════════════════
const POLY09: Pt[] = [
  [93, 0.5],
  [100, 0.5],
  [100, 156],
  [46, 74.5]
]
const Y09 = [61, 91, 121]
talk({
  id: 'p29-slant-story',
  name: '我的转折点·斜切人像故事时间线',
  theme: 'abyss',
  round: 0,
  a: '#FFFFFF',
  texts: [
    ['t', '大字（两行）', '我的转折点\n从迷茫到清晰'],
    ['steps', '三段（标题 说明 / …）', '迷茫期 找不到方向/探索期 尝试与学习/突破期 找到热爱'],
    ['icons', '时间线图标', '人/指南针/家'],
    ['hand', '手写两行（\\n 换行）', '坚持下去\n你会看到不一样的自己']
  ],
  // 横屏 / 方屏：人像贴住画面右边撑宽（最宽到高的 0.62：再宽人脸就落到斜切外面去了），左边留三成、剩下的空在字和人像之间
  // （另一份写在版面右边界外：人像的顶点都在它左边，整块一起挪、不变形）
  cells: [who({ x: 46, y: 0.5, w: 54, h: 155.5, shape: 'poly', poly: POLY09, face: false, snap: 'r', maxA: 0.62 })],
  gx: [
    [0, 0.32],
    [101, 0.68]
  ],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'cutEdge', '斜切亮边', () => {
      const k = kAt(o, 0.15, 0, 0, 0.7)
      const col = pcol(o, 'cutCol', '颜色', 'rgba(200,215,240,0.65)')
      const pp = cellPoly(o, 0, POLY09.map((p) => d.p(...p)))
      path(g, [pp[0], pp[3], pp[2]], col, 0.35, k)
    })
    headBlock(o, t, d, 't', '大字', 7.1, 27.5, 9.3, 1.62, 0.2, W, 'left', 52, SH)
    mod(o, 'timeline', '时间线', () => {
      const ic = icosOf(t('icons'), ['user', 'compass', 'home'])
      const ink = pcol(o, 'lineInk', '字色', W)
      const list = items(t('steps'), 3)
      const k0 = kAt(o, 0.35, 0, 0, 0.8)
      path(g, [d.p(11.1, Y09[0] + 6.5), d.p(11.1, Y09[Math.max(0, list.length - 1)] - 6.5)], 'rgba(255,255,255,0.55)', 0.22, k0)
      list.forEach((s, i) => {
        const y = Y09[i]
        const sp = s.search(/\s/)
        const head = sp > 0 ? s.slice(0, sp) : s
        const desc = sp > 0 ? s.slice(sp + 1).trim() : ''
        slide(g, kAt(o, 0.4, i, 0.12, 0.5), -d.s(6), 0, () => {
          disc(g, 'plus', d.x(11.1), d.y(y), 6.5, 'rgba(10,24,56,0.85)', ink, rgba(ink, 0.9), 0.32, 0) // 只要深色圆底 + 白圈（图标比例 0 = 不画），实心图标另画
          tico(g, ic[i] ?? 'star', d.x(11.1), d.y(y), 3.5, ink, { solid: true, hole: '#0A1838' })
          line(g, head, d.x(21.3), d.y(y - 3.2), HEI(5.3, ink, 800, { align: 'left', maxW: d.S * 28 }))
          line(g, desc, d.x(21.3), d.y(y + 4), HEI(4.9, rgba(ink, 0.9), 500, { align: 'left', maxW: d.S * 28 }))
        })
      })
    })
    mod(o, 'hand', '手写两行', () => {
      const ink = pcol(o, 'handInk', '字色', W)
      const rows = t('hand').split('\n')
      const k = kAt(o, 0.7, 0, 0, 0.7)
      const c = g.c
      c.save()
      c.translate(d.x(10), d.y(152))
      c.rotate(rad(-4))
      rows.forEach((r, i) =>
        line(g, r, i === 0 && rows.length > 1 ? d.s(11.3) : 0, d.s((i - (rows.length - 1)) * 13.5), { size: i === 0 && rows.length > 1 ? 7.3 : 6.9, family: FONT.brush, weight: 400, color: ink, align: 'left', maxW: d.S * 80, shadow: SH }, Math.min(1, Math.max(0, k * 2 - i * 0.6)))
      )
      c.restore()
      swoosh(g, d.x(41.5), d.y(160), d.x(78), d.y(155), rgba(ink, 0.9), 0.9, kAt(o, 1, 0, 0, 0.6), 1.2)
    })
  }
})

