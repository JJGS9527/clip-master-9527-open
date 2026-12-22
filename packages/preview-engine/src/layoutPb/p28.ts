/**
 * 排版 · 口播出镜 全屏人物 + 底部大标题卡（「排版参考1/排版/Gk0Zr.jpg」）：整屏口播，下半一张大白圆角卡，
 * 卡里一行特大深蓝字 + 两头细线中间一个小圆点 + 一行宝蓝大字 + 一根蓝色短条。
 * 图上方的「全屏人物 + 底部大标题卡」和下面那道蓝短线是这张模板图的说明，不做进画面。
 *
 * 量法：参考图宽 784 像素 = 100 单位（7.84 像素 / 单位），标题卡贴底边（底下留 4.2 单位），卡里的字按离卡顶的单位排。
 * 人物 = 整屏口播（host：任何画幅都铺满、不做入场），卡片在版面里（9:16 宽 = 画面宽，横屏 / 方屏居中）。
 */
import { rrSub } from '../stickerPack/kit'
import { line } from './els'
import { HEI, dot, host, kAt, mod, pcol, popAt, rise, talk } from './elsTalk'

/** 卡顶 / 卡高（版面单位）：卡底离画面底 4.2 单位 */
const TOP = 107.4
const CH = 66.2

talk({
  id: 'p28-title-card',
  name: '3个步骤·全屏人物底部大标题卡',
  theme: 'deep',
  a: '#3E6CD1',
  texts: [
    ['t', '特大标题', '3个步骤'],
    ['sub', '第二行', '搞定复杂问题']
  ],
  cells: [host()],
  over: (o, t, d) => {
    const { g } = d
    mod(o, 'card', '标题卡', () => {
      rise(
        g,
        kAt(o, 0.05, 0, 0, 0.55),
        () => {
          const c = g.c
          c.save()
          c.shadowColor = 'rgba(0,10,40,0.35)'
          c.shadowBlur = d.s(3)
          c.shadowOffsetY = d.s(0.8)
          c.beginPath()
          rrSub(c, d.x(3.2), d.y(TOP), d.S * 93.4, d.S * CH, d.s(5.1))
          c.fillStyle = pcol(o, 'cardCol', '卡片颜色', '#FFFFFF')
          c.fill()
          c.restore()
        },
        8
      )
    })
    mod(o, 't', '特大标题', () => {
      const ink = pcol(o, 'tInk', '字色', '#0F1F4D')
      popAt(g, kAt(o, 0.3, 0, 0, 0.5), d.x(50), d.y(TOP + 19.6), () => line(g, t('t'), d.x(50), d.y(TOP + 19.6), HEI(16.9, ink, 900, { align: 'center', maxW: d.S * 84 })))
    })
    mod(o, 'divider', '分隔线 + 圆点', () => {
      const col = pcol(o, 'lineCol', '颜色', '#96AEDE')
      const k = kAt(o, 0.45, 0, 0, 0.6)
      if (k <= 0) return
      const c = g.c
      const y = d.y(TOP + 33.7)
      const lw = Math.max(1, d.s(0.4))
      const len = 30.6 * Math.min(1, k * 1.15)
      c.save()
      c.fillStyle = col
      c.fillRect(d.x(46.9 - len), y - lw / 2, d.S * len, lw)
      c.fillRect(d.x(53.1), y - lw / 2, d.S * len, lw)
      c.restore()
      dot(g, d.x(50), y, 0.95 * Math.min(1, k * 2), col)
    })
    mod(o, 'sub', '第二行', () => {
      const ink = pcol(o, 'subInk', '字色', '#1E3F8C')
      rise(g, kAt(o, 0.55, 0, 0, 0.5), () => line(g, t('sub'), d.x(50), d.y(TOP + 43.9), HEI(11, ink, 900, { align: 'center', maxW: d.S * 84 })))
    })
    mod(o, 'bar', '蓝色短条', () => {
      const k = kAt(o, 0.7, 0, 0, 0.5)
      if (k <= 0) return
      const c = g.c
      const w = 27.1 * k
      c.save()
      c.beginPath()
      rrSub(c, d.x(50 - w / 2), d.y(TOP + 58.5) - d.s(0.95), d.S * w, d.s(1.9), d.s(0.95))
      c.fillStyle = o.a
      c.fill()
      c.restore()
    })
  }
})
