/**
 * 排版 · 口播出镜 P21（「排版参考1/排版/9vP2U.jpg」：人物左侧 + 右侧时间轴，深蓝底）。
 * 图上方的大标题「人物左侧 + 右侧时间轴」和下面那道带圆点的细线是这张模板图的说明，不做进画面。
 *
 * 版面：参考图放大 2 倍（1568 × 2336）去掉顶上的说明（y < 430），量法见 talkKit.ts。
 * 人物格 = 左边半屏（上下左贴画面边，右边渐隐进深蓝底），不加 face：格子是整屏高，按人脸推近会推得太近。
 */
import { WHITE, line } from './els'
import { HEI, ap, bc, dash, glyph, mod, navyBg, numDisc, pairsOf, pcol, pnum, rise, rule, slideIn, talk } from './talkKit'

talk({
  id: 'p21-left-timeline',
  name: '五步时间轴·人物左侧',
  board: {
    y0: 430,
    W: 1568,
    H: 1906,
    // 9:16 多出来的高：顶上多留一些，五步之间的四道分隔线各分一点，时间轴和底部金句之间、底边各一点
    gy: [
      [440, 1.5],
      [773, 0.5],
      [1088, 0.5],
      [1403, 0.5],
      [1718, 0.5],
      [2080, 0.8],
      [2336, 0.5]
    ],
    // 横屏 / 方屏多出来的宽：人物和时间轴之间多分一些，右边留一点
    gx: [
      [830, 1.6],
      [1568, 1]
    ]
  },
  a: '#5AA6F2',
  texts: [
    ['steps', '五步（标题 说明/…）', '发现问题 明确现象，界定问题本质/分析原因 拆解因素，找出根源所在/解决方案 制定策略，设计可行方案/落地执行 推进计划，确保有效实施/效果复盘 评估结果，优化迭代提升'],
    ['tip', '底部金句', '思路清晰，执行到位，结果导向']
  ],
  // 人物：左边半屏，右边 40% 渐隐进底色（素材是抠好像的透明人像时就是参考图那样）；横屏最宽到高的 0.75，不然只剩胸口
  cells: [bc(0, 430, 960, 1906, { anim: 'none', fade: 'right' }, 'x', 'ltb', 0.75)],
  under: (o, B) => navyBg(o, B, [
    [520, 900, 900, 0.95],
    [60, 1150, 650, 0.55]
  ]),
  over: (o, t, g, B) => {
    const c = o.c
    // 人物上下两头压进底色（字压得住、半屏人物不留硬边）
    const sh = pnum(o, 'shade', '上下压暗', 1, 0, 2, 0.01)
    if (sh > 0) {
      const top = c.createLinearGradient(0, 0, 0, o.h * 0.14)
      top.addColorStop(0, `rgba(0,14,36,${Math.min(1, 0.9 * sh)})`)
      top.addColorStop(1, 'rgba(0,14,36,0)')
      c.fillStyle = top
      c.fillRect(0, 0, o.w, o.h * 0.14)
      const y0 = o.h * 0.7
      const bot = c.createLinearGradient(0, y0, 0, o.h)
      bot.addColorStop(0, 'rgba(0,9,31,0)')
      bot.addColorStop(0.55, `rgba(0,9,31,${Math.min(1, 0.72 * sh)})`)
      bot.addColorStop(1, `rgba(0,9,31,${Math.min(1, 0.96 * sh)})`)
      c.fillStyle = bot
      c.fillRect(0, y0, o.w, o.h - y0)
    }

    // 时间轴：竖线 + 发光编号圆 + 小圆点 + 标题 / 说明 + 虚线分隔（一整列是一个元件）
    mod(o, 'steps', '时间轴', () => {
      const rows = pairsOf(t('steps')).slice(0, 7)
      const n = rows.length
      if (!n) return
      const Y0 = 590
      const Y1 = 1850
      const ys = rows.map((_, i) => (n === 1 ? Y0 : Y0 + ((Y1 - Y0) * i) / (n - 1)))
      const step = n > 1 ? (Y1 - Y0) / (n - 1) : 315
      const ax = B.x(908)
      const lineCol = pcol(o, 'lineCol', '轴线颜色', '#9DB4DA')
      // 竖线：从第一个圆一路画到最后一个圆下面
      const kl = ap(o, 0, 1.3)
      const yTop = B.y(ys[0])
      const yEnd = B.y(ys[n - 1] + 170)
      rule(g, ax, yTop, ax, yTop + (yEnd - yTop) * kl, lineCol, B.k(3.2), 1)
      const ink = pcol(o, 'titleInk', '标题字色', WHITE)
      const subInk = pcol(o, 'subInk', '说明字色', '#D2DCEC')
      rows.forEach(([h, s], i) => {
        const k = ap(o, 0.12 + i * 0.16, 0.5)
        const y = B.y(ys[i])
        numDisc(g, String(i + 1).padStart(2, '0'), ax, y, B.k(65), ['#86C3FB', o.a], WHITE, k)
        const kt = ap(o, 0.22 + i * 0.16, 0.55)
        slideIn(g, kt, B.d(60), () => {
          const c2 = g.c
          c2.beginPath()
          c2.arc(B.x(1015), y, B.k(12) * g.u, 0, Math.PI * 2)
          c2.fillStyle = o.a
          c2.fill()
          const tx = B.x(1055)
          const mw = o.w - tx - B.d(40)
          line(g, h, tx, y, HEI(B.k(60), ink, 800, { align: 'left', maxW: mw }))
          line(g, s, tx, y + B.d(80) * (g.u / B.u), HEI(B.k(39), subInk, 500, { align: 'left', maxW: mw }))
        })
        if (i < n - 1) {
          const sy = B.y(ys[i] + step * 0.58)
          dash(g, B.x(960), sy, B.x(1505), sy, 'rgba(140,162,198,0.5)', B.k(2.2), B.k(7), B.k(5), ap(o, 0.35 + i * 0.16, 0.6))
        }
      })
    })

    // 底部金句：灯泡 + 一行字 + 细线
    mod(o, 'tip', '底部金句', () => {
      const s = t('tip')
      if (!s) return
      const k = ap(o, 0.95, 0.6)
      rise(g, k, B.d(40), () => {
        const y = B.y(2168)
        const ink = pcol(o, 'tipInk', '字色', '#C9D3E5')
        glyph(g, 'bulb', B.x(112), y - B.d(4), B.k(30), ink, { lw: B.k(3.2) })
        // 灯泡四周的光芒
        const c2 = g.c
        const [bx, by] = [B.x(112), y - B.d(10)]
        c2.save()
        c2.strokeStyle = ink
        c2.lineWidth = Math.max(1, B.k(3) * g.u)
        c2.lineCap = 'round'
        for (const a of [-150, -115, -65, -30]) {
          const r0 = B.k(40) * g.u
          const r1 = B.k(52) * g.u
          const rad = (a * Math.PI) / 180
          c2.beginPath()
          c2.moveTo(bx + Math.cos(rad) * r0, by + Math.sin(rad) * r0)
          c2.lineTo(bx + Math.cos(rad) * r1, by + Math.sin(rad) * r1)
          c2.stroke()
        }
        c2.restore()
        line(g, s, B.x(180), y, HEI(B.k(40), ink, 500, { align: 'left', maxW: o.w - B.x(180) - B.d(30), ls: 0.04 }))
        rule(g, B.x(80), B.y(2225), B.x(775), B.y(2225), 'rgba(150,168,200,0.6)', B.k(2.4), 1, true)
      })
    })
  }
})
