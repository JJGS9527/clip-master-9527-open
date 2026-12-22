/**
 * 排版 · 口播出镜 P22（「排版参考1/排版/D0YYy.jpg」：居中人物 + 浮动关键词气泡，深蓝底）。
 * 图上方的「—— 居中人物 + 浮动关键词气泡 ——」是这张模板图的说明，不做进画面。
 *
 * 人物就是整屏口播（host()，参考图里的深蓝底是人物身后的背景）；五个深蓝玻璃胶囊（蓝色渐变圆 + 白图标 + 粗白字）
 * 绕着人物错落浮着，依次弹出来、各自慢慢上下漂。四周压一圈深蓝暗角（「画面压暗」，0 = 不压），胶囊在亮背景上也看得清。
 * 版面：参考图放大 2 倍（1568 × 2336）去掉顶上的说明（y < 470）；横屏 / 方屏把左右两列往画面两边推开，不压在人脸上。
 */
import { rgba } from '../stickerPack/kit'
import { type CardLook, type Glyph, ap, bob, host, kwPill, listOf, mod, pcol, pnum, pop, talk } from './talkKit'

/** 五个气泡：左边 x（参考像素）、竖向中线、图标、漂浮周期 / 相位、靠哪边（横屏往那边推） */
const BUBBLES: Array<{ x: number; y: number; icon: Glyph; per: number; off: number }> = [
  { x: 76, y: 694, icon: 'bolt', per: 3.6, off: 0 },
  { x: 1054, y: 828, icon: 'bars', per: 4.1, off: 0.35 },
  { x: 50, y: 1424, icon: 'checkbox', per: 3.9, off: 0.6 },
  { x: 1005, y: 1692, icon: 'docSearch', per: 4.4, off: 0.15 },
  { x: 964, y: 2031, icon: 'gear', per: 3.7, off: 0.8 }
]

talk({
  id: 'p22-float-bubbles',
  name: '浮动关键词气泡·居中人物',
  board: {
    y0: 470,
    W: 1568,
    H: 1866,
    // 9:16 多出来的高：上面多给（参考图顶上留着标题的位置），气泡之间各分一点
    gy: [
      [480, 1.4],
      [1100, 0.6],
      [1560, 0.5],
      [1860, 0.4],
      [2336, 0.6]
    ],
    // 横屏 / 方屏多出来的宽：大半插在中间（左右两列推开，让出人脸），两边各一点
    gx: [
      [0, 0.25],
      [784, 1],
      [1568, 0.25]
    ]
  },
  a: '#4079D2',
  b: '#1B4CA1',
  texts: [['kw', '五个关键词（/ 分隔）', '高效率/方法论/可执行/案例拆解/工具推荐']],
  cells: [host()],
  over: (o, t, g, B) => {
    const c = o.c
    // 四周深蓝暗角：中间留给人脸，越往边上越压（参考图人物身后就是深蓝底）
    const sh = pnum(o, 'shade', '画面压暗', 1, 0, 2, 0.01)
    if (sh > 0) {
      const col = pcol(o, 'shadeCol', '压暗颜色', '#021637')
      const R = Math.hypot(o.w, o.h) / 2
      const gr = c.createRadialGradient(o.w / 2, o.h * 0.42, R * 0.35, o.w / 2, o.h * 0.5, R)
      gr.addColorStop(0, rgba(col, 0))
      gr.addColorStop(0.6, rgba(col, Math.min(1, 0.32 * sh)))
      gr.addColorStop(1, rgba(col, Math.min(1, 0.62 * sh)))
      c.fillStyle = gr
      c.fillRect(0, 0, o.w, o.h)
    }

    mod(o, 'kw', '浮动气泡', () => {
      const words = listOf(t('kw'))
      const look: CardLook = {
        dark: true,
        fill: rgba(pcol(o, 'pillCol', '气泡底色', '#041B3E'), pnum(o, 'pillA', '气泡不透明度', 0.88, 0, 1, 0.01)),
        sheen: 0.07,
        edge: 'rgba(120,150,215,0.5)',
        edgeW: B.k(2.6),
        shadow: 'rgba(0,4,16,0.55)',
        blur: B.k(30),
        oy: B.k(8)
      }
      const ink = pcol(o, 'ink', '字色', '#FFFFFF')
      const amp = B.d(pnum(o, 'float', '漂浮幅度', 12, 0, 40, 1))
      BUBBLES.forEach((b, i) => {
        const word = words[i]
        if (!word) return
        const k = ap(o, 0.1 + i * 0.14, 0.55)
        if (k <= 0) return
        const x = B.x(b.x)
        const y = B.y(b.y) + bob(o, b.per, b.off, amp)
        const opt = {
          size: B.k(60),
          h: B.k(200),
          padX: B.k(64),
          weight: 800,
          ink,
          look,
          icon: b.icon,
          iconStyle: 'disc' as const,
          iconR: B.k(73),
          disc: [o.a, o.b] as [string, string],
          gap: 0.5,
          ls: 0.02
        }
        // 右边那列（参考图里贴右边）：横屏推开以后按右边对齐，字长了往左伸
        const right = b.x > 784
        const w = kwPill(g, word, 0, -9999, opt, 0).w
        const x0 = right ? Math.min(x, o.w - B.d(36) - w) : Math.max(B.d(30), x)
        pop(g, k, x0 + w / 2, y, () => kwPill(g, word, x0, y, opt, 1))
      })
    })
  }
})
