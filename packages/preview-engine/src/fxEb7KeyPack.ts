/**
 * 三维动效 风格8「发布会大字」· 背景与转场（7 款）：留白底、底光、整页推上去、黑场开眼、白闪、角标、人名条。
 * 背景铺满整条；转场压在两段交界处（正中那一刻整屏盖住）；角标 / 人名条叠在最上面。
 */
import { B, C, R, T } from './fxWgKit'
import { EZ, TAU, al, c01, fillR, glow, items, lerp, measureT, numsOf, setF, strokeR, tx } from './fxEb7SaasKit'
import { aiGrad, kIcon, p2in, type KeyDesign } from './fxEb7KeyKit'

export const KEY_PACK: KeyDesign[] = [
  {
    id: 'bg-plain',
    cn: '留白底',
    note: '发布会那种干净的底：浅灰 #f5f5f7（或纯黑），顶上一层很淡的光，四角微微压暗；整条片子铺一段',
    cat: 'pack',
    role: 'bg',
    sec: 12,
    still: 1,
    // 顶光只在深色配色（黑场 / 石墨）上画（参数体检 12-01）
    params: [{ ...R('light', '顶光强弱', 'look', 0, 1, 0.05, 0.6), when: [{ key: 'theme', is: ['dark', 'graphite'] }] }],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, pal } = sx
      c.fillStyle = pal.bg
      c.fillRect(0, 0, w, h)
      const L = sx.n('light', 0.6)
      if (L > 0.01) {
        const g = c.createRadialGradient(w / 2, -h * 0.25, 0, w / 2, -h * 0.25, Math.max(w, h) * 0.95)
        g.addColorStop(0, pal.dark ? `rgba(70,72,84,${(0.5 * L).toFixed(3)})` : `rgba(255,255,255,${(0.85 * L).toFixed(3)})`)
        g.addColorStop(1, pal.dark ? 'rgba(70,72,84,0)' : 'rgba(255,255,255,0)')
        c.fillStyle = g
        c.fillRect(0, 0, w, h)
      }
      const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.62)
      v.addColorStop(0, 'rgba(0,0,0,0)')
      v.addColorStop(1, pal.dark ? 'rgba(0,0,0,0.35)' : 'rgba(0,0,0,0.045)')
      c.fillStyle = v
      c.fillRect(0, 0, w, h)
    }
  },
  {
    id: 'bg-glow',
    cn: '底光',
    note: '留白底 + 画面底下两三团很淡的主色 / 辅色光慢慢漂（发布会讲 AI、收尾那几段用）',
    cat: 'pack',
    role: 'bg',
    sec: 12,
    still: 2,
    params: [R('glowA', '光的强弱', 'look', 0, 1, 0.05, 0.55)],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, pal, t } = sx
      c.fillStyle = pal.bg
      c.fillRect(0, 0, w, h)
      const A = sx.n('glowA', 0.55) * (pal.dark ? 0.36 : 0.2)
      const R0 = Math.max(w, h) * 0.55
      glow(c, w * (0.3 + 0.08 * Math.sin(t * 0.21)), h * 1.04, R0, pal.a1, A)
      glow(c, w * (0.7 + 0.08 * Math.sin(t * 0.17 + 2)), h * 1.08, R0 * 0.95, pal.a2, A * 0.85)
      glow(c, w * (0.5 + 0.1 * Math.sin(t * 0.13 + 4)), h * 1.12, R0 * 0.8, pal.a3, A * 0.7)
      const g = c.createRadialGradient(w / 2, -h * 0.25, 0, w / 2, -h * 0.25, Math.max(w, h) * 0.9)
      g.addColorStop(0, pal.dark ? 'rgba(70,72,84,0.25)' : 'rgba(255,255,255,0.6)')
      g.addColorStop(1, pal.dark ? 'rgba(70,72,84,0)' : 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, w, h)
    }
  },
  {
    id: 'tr-sheet',
    cn: '整页推上去',
    note: '一整页底色从下面推上来盖住画面，接着继续往上走、露出下一段（移动的那条边带一道软投影）；压在两段交界处',
    cat: 'pack',
    role: 'tr',
    sec: 1,
    still: 0.5,
    params: [],
    sounds: [{ at: 0.12, sfx: 'whoosh-up', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, u, pal, t, D } = sx
      const p = c01(t / Math.max(0.2, D))
      const col = pal.bg2
      const sh = u * 7
      if (p < 0.5) {
        const y1 = h * (1 - EZ.io(p * 2))
        const g = c.createLinearGradient(0, y1 - sh, 0, y1)
        g.addColorStop(0, 'rgba(0,0,0,0)')
        g.addColorStop(1, pal.dark ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.1)')
        c.fillStyle = g
        c.fillRect(0, y1 - sh, w, sh)
        c.fillStyle = col
        c.fillRect(0, y1, w, h - y1 + 1)
      } else {
        const y2 = h * (1 - EZ.io((p - 0.5) * 2))
        c.fillStyle = col
        c.fillRect(0, 0, w, y2)
        const g = c.createLinearGradient(0, y2, 0, y2 + sh)
        g.addColorStop(0, pal.dark ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.1)')
        g.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = g
        c.fillRect(0, y2, w, sh)
      }
    }
  },
  {
    id: 'tr-iris',
    cn: '黑场开眼',
    note: '画面正中一个反色圆点长大、整屏盖住，接着中间开一个圆洞越开越大、露出下一段；压在两段交界处',
    cat: 'pack',
    role: 'tr',
    sec: 1,
    still: 0.5,
    params: [],
    sounds: [{ at: 0.2, sfx: 'whoosh-soft', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, pal, t, D } = sx
      const p = c01(t / Math.max(0.2, D))
      const R = Math.hypot(w, h) / 2 + 2
      c.fillStyle = pal.chip
      if (p < 0.5) {
        c.beginPath()
        c.arc(w / 2, h / 2, R * EZ.io(p * 2), 0, TAU)
        c.fill()
      } else {
        c.beginPath()
        c.rect(0, 0, w, h)
        c.arc(w / 2, h / 2, R * EZ.io((p - 0.5) * 2), 0, TAU)
        c.fill('evenodd')
      }
    }
  },
  {
    id: 'tr-flash',
    cn: '白闪',
    note: '一下柔和的白闪（中心最亮、往外散），正中那一刻整屏全白；压在两段交界处',
    cat: 'pack',
    role: 'tr',
    sec: 0.8,
    still: 0.4,
    // 2026-12-11 补参数（原来一个都没有）：默认值 = 原来写死的画法（白色、整屏铺满、正中最亮、光团占长边 0.8、曲线指数 1.4）
    params: [
      C('flashColor', '闪光颜色', '#ffffff'),
      R('peak', '最亮时的浓度', 'look', 0.1, 1, 0.05, 1),
      B('fillScreen', '整屏铺满（关掉只亮中间的光团）', 'look', true),
      { ...R('fillMax', '整屏铺色最浓', 'look', 0.1, 1, 0.05, 1), when: [{ key: 'fillScreen', is: [true] }] },
      R('glowSize', '光团大小（占画面长边）', 'look', 0.2, 2, 0.05, 0.8),
      R('cx', '光团中心 · 横向位置', 'look', 0, 1, 0.01, 0.5),
      R('cy', '光团中心 · 纵向位置', 'look', 0, 1, 0.01, 0.5),
      R('peakAt', '最亮的时刻（占这段时长）', 'anim', 0.1, 0.9, 0.05, 0.5),
      R('curve', '亮起 / 退去的陡峭程度（越大越急）', 'anim', 0.5, 4, 0.1, 1.4)
    ],
    sounds: [{ at: 0.25, sfx: 'light-sweep', gain: -16 }],
    draw: (sx) => {
      const { c, w, h, t, D } = sx
      const p = c01(t / Math.max(0.2, D))
      // 最亮时刻挪到 peakAt：前一段压成 0..0.5、后一段压成 0.5..1（peakAt = 0.5 时就是原来的对称曲线）
      const m = Math.min(0.9, Math.max(0.1, sx.n('peakAt', 0.5)))
      const q = p < m ? (p / m) * 0.5 : 0.5 + ((p - m) / (1 - m)) * 0.5
      const a = Math.pow(Math.sin(Math.PI * q), Math.max(0.5, sx.n('curve', 1.4))) * c01(sx.n('peak', 1))
      if (a <= 0.003) return
      const color = sx.s('flashColor', '#ffffff') || '#ffffff'
      if (sx.b('fillScreen', true)) {
        c.save()
        c.globalAlpha *= a * c01(sx.n('fillMax', 1))
        c.fillStyle = color
        c.fillRect(0, 0, w, h)
        c.restore()
      }
      glow(c, w * c01(sx.n('cx', 0.5)), h * c01(sx.n('cy', 0.5)), Math.max(w, h) * Math.max(0.05, sx.n('glowSize', 0.8)), color, a)
    }
  },
  {
    id: 'ov-corner',
    cn: '角标',
    note: '左上角品牌（小方块标 + 名字），右上角章节号和章节名（到换章时刻模糊换过去），字很小、不抢画面；整条片子铺一段',
    cat: 'pack',
    role: 'ov',
    full: true,
    sec: 12,
    still: 1.5,
    params: [T('brand', '品牌名（空 = 不要）', '剪辑高手9527'), T('marks', '换章时刻（秒，/ 分开）', '0/12/30'), T('titles', '章节名（/ 分开，和上面一一对应）', '开场/痛点/AI 剪辑')],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      const k = EZ.out(c01(sx.T / 0.8))
      if (k <= 0.003) return
      const m = u * 3.4
      const y = sx.P ? h * 0.075 : u * 4
      const brand = sx.s('brand')
      if (brand) {
        const s = u * 2.4
        c.save()
        c.globalAlpha *= k
        fillR(c, m, y - s / 2, s, s, s * 0.28, pal.chip)
        kIcon(c, 'sparkles', m + s / 2, y, s * 0.62, pal.chipFg, { lw: 2 })
        tx(c, brand, m + s + u * 1.1, y + u * 0.05, { size: u * 1.6, weight: 650, color: pal.fg })
        c.restore()
      }
      const marks = numsOf(sx.s('marks'))
      const titles = items(sx.s('titles'))
      if (!marks.length || !titles.length) return
      let cur = 0
      marks.forEach((mk, i) => {
        if (t >= mk) cur = i
      })
      const draw = (i: number, a: number, dy: number, blur: number): void => {
        if (a <= 0.003 || !titles[i]) return
        c.save()
        c.globalAlpha *= a * k
        if (blur > 0.35) c.filter = `blur(${blur.toFixed(1)}px)`
        const num = String(i + 1).padStart(2, '0')
        const fs = u * 1.6
        setF(c, fs, 600, 'ui')
        const tw = measureT(c, titles[i], { size: fs, weight: 600 })
        tx(c, titles[i], w - m, y + dy, { size: fs, weight: 600, color: pal.fg, align: 'right' })
        tx(c, num, w - m - tw - u * 1.2, y + dy, { size: fs, weight: 600, color: pal.mute, align: 'right', font: 'num' })
        c.restore()
      }
      const since = t - (marks[cur] ?? 0)
      const sw = c01(since / 0.5)
      if (cur > 0 && sw < 1) draw(cur - 1, 1 - p2in(sw * 1.6), -sw * u * 1.4, sw * u * 0.8)
      draw(cur, cur > 0 ? EZ.out(c01((since - 0.15) / 0.5)) : 1, cur > 0 ? (1 - EZ.out(c01((since - 0.15) / 0.5))) * u * 1.4 : 0, cur > 0 ? (1 - c01((since - 0.15) / 0.5)) * u * 0.8 : 0)
    }
  },
  {
    id: 'ov-lower',
    cn: '人名条',
    note: '口播包装用：左下角一条白色圆角条（名字粗 + 身份小字，左边一道渐变竖线），从左边带模糊滑进来，结尾淡出',
    cat: 'pack',
    role: 'ov',
    sec: 5,
    still: 1.4,
    params: [T('name', '名字', '小林'), T('role', '身份', 'AI 剪辑师 · 10 年剪辑经验')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -18 }],
    draw: (sx) => {
      const { c, w, h, u, pal } = sx
      const k = EZ.out(c01((sx.T - 0.1) / 0.8))
      if (k <= 0.003) return
      const name = sx.s('name')
      const role = sx.s('role')
      const fs = u * 2.4
      const bw = Math.max(measureT(c, name, { size: fs, weight: 700 }), measureT(c, role, { size: fs * 0.66, weight: 500 })) + u * 6
      const bh = u * 7.4
      const x = sx.P ? w * 0.07 : u * 5
      const y = sx.P ? h * 0.66 : h - u * 14
      c.save()
      c.globalAlpha *= k
      const b = (1 - k) * u
      if (b > 0.35) c.filter = `blur(${b.toFixed(1)}px)`
      c.translate(lerp(-u * 6, 0, k), 0)
      fillR(c, x, y, bw, bh, u * 1.4, al(pal.card, 0.94))
      strokeR(c, x, y, bw, bh, u * 1.4, pal.line, Math.max(1, u * 0.06))
      fillR(c, x + u * 1.4, y + u * 1.6, Math.max(2, u * 0.3), bh - u * 3.2, u * 0.15, aiGrad(c, pal, x, x + u * 4))
      tx(c, name, x + u * 2.8, y + bh * 0.38, { size: fs, weight: 700, color: pal.fg })
      tx(c, role, x + u * 2.8, y + bh * 0.7, { size: fs * 0.66, weight: 500, color: pal.mute })
      c.restore()
    }
  }
]
