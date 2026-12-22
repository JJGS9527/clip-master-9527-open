/**
 * 三维动效 风格6「SaaS 网页动效」· 背景（10 款，铺满整个画面垫在最下面，不淡出）：
 * 极光暗场、透视网格、点阵聚光、渐变网格、光束雨、星空流星、雷达同心环、流线、极简渐变、光弧地平线。
 */
import { R } from './fxWgKit'
import {
  H,
  TAU,
  al,
  aurora,
  circ,
  dotGrid,
  glow,
  grain,
  gradY,
  gridLines,
  mix,
  vignette,
  type SaasDesign,
  type Sx
} from './fxEb7SaasKit'

const AMT = R('amt', '强度', 'look', 0, 1.6, 0.05, 1)
const GRAIN = R('grainAmt', '颗粒', 'look', 0, 0.3, 0.01, 0.06)

function base(sx: Sx): void {
  const { c, w, h, pal } = sx
  c.fillStyle = gradY(c, 0, h, [pal.bg2, pal.bg, pal.bg])
  c.fillRect(0, 0, w, h)
}
function finish(sx: Sx, vig = 0.55): void {
  vignette(sx, vig)
  grain(sx, sx.n('grainAmt', 0.06))
}

export const BG_DESIGNS: SaasDesign[] = [
  {
    id: 'bg-aurora',
    cn: '极光暗场',
    note: '近黑底上三团主色 / 辅色 / 第三色极光慢慢漂，网格线从中间往四周淡出，颗粒 + 暗角（默认背景）',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, R('gridGap', '网格间距（占短边）', 'look', 0, 0.2, 0.005, 0.07), GRAIN],
    sounds: [],
    draw: (sx) => {
      const { w, h, S, pal } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      aurora(sx, 4, amt, [pal.a1, pal.a2, pal.a3, pal.a1], 3)
      const gap = S * sx.n('gridGap', 0.07)
      if (gap > 4) gridLines(sx, 0, 0, w, h, gap, pal.dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.07)', { fade: 0.42, cy: h * 0.42 })
      finish(sx)
    }
  },
  {
    id: 'bg-grid',
    cn: '透视地面网格',
    note: '地平线下一片透视网格朝镜头缓缓移动，地平线一道主色辉光，上半是深色天空（Vercel / Linear 发布会那种）',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, R('horizon', '地平线高度（0–1）', 'look', 0.3, 0.9, 0.01, 0.62), GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      const hy = h * sx.n('horizon', 0.62)
      glow(c, w / 2, hy, Math.max(w, h) * 0.55, pal.a1, 0.35 * amt)
      glow(c, w * 0.7, hy, Math.max(w, h) * 0.3, pal.a2, 0.18 * amt)
      const col = pal.dark ? 'rgba(160,170,255,' : 'rgba(40,50,120,'
      c.save()
      c.beginPath()
      c.rect(0, hy, w, h - hy)
      c.clip()
      const vx = w / 2
      for (let i = -24; i <= 24; i++) {
        const x1 = vx + i * w * 0.09
        c.beginPath()
        c.moveTo(vx + i * u * 1.2, hy)
        c.lineTo(x1 + (x1 - vx) * 1.5, h * 1.6)
        c.strokeStyle = `${col}${0.16})`
        c.lineWidth = 1
        c.stroke()
      }
      const off = (t * 0.25) % 1
      for (let j = 0; j < 22; j++) {
        const z = (j + off) / 22
        const y = hy + (h - hy) * Math.pow(z, 2.2) * 1.15
        c.beginPath()
        c.moveTo(0, y)
        c.lineTo(w, y)
        c.strokeStyle = `${col}${(0.05 + 0.2 * z).toFixed(3)})`
        c.stroke()
      }
      c.restore()
      c.fillStyle = gradY(c, hy - u * 0.5, hy + u * 6, [al(pal.a1, 0.0), al(pal.bg, 0)])
      c.fillRect(0, hy - u * 0.5, w, u * 6)
      c.fillStyle = gradY(c, hy, hy + u * 0.6, [al(mix(pal.a1, '#ffffff', 0.5), 0.8 * amt), al(pal.a1, 0)])
      c.fillRect(0, hy - 1, w, u * 0.6)
      finish(sx, 0.6)
    }
  },
  {
    id: 'bg-dots',
    cn: '点阵聚光',
    note: '整面细点阵，一团柔和的聚光缓缓移动，被照到的点更亮，边上一圈主色光晕',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, R('dotGap', '点间距（占短边）', 'look', 0.015, 0.08, 0.001, 0.032), GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, S, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      const lx = w * (0.5 + 0.22 * Math.sin(t * 0.17))
      const ly = h * (0.42 + 0.14 * Math.cos(t * 0.13))
      glow(c, lx, ly, Math.max(w, h) * 0.45, pal.a1, 0.22 * amt)
      const gap = S * sx.n('dotGap', 0.032)
      dotGrid(sx, 0, 0, w, h, gap, Math.max(0.8, S * 0.0016), pal.dark ? 'rgba(220,226,255,0.55)' : 'rgba(30,40,90,0.4)', { fade: 0.42, cx: lx, cy: ly })
      dotGrid(sx, 0, 0, w, h, gap, Math.max(0.6, S * 0.0011), pal.dark ? 'rgba(220,226,255,0.12)' : 'rgba(30,40,90,0.1)', { fade: 1.2 })
      finish(sx)
    }
  },
  {
    id: 'bg-mesh',
    cn: '渐变网格',
    note: '四团饱和的主色 / 辅色 / 第三色在画面里互相流动混色（Stripe 官网那种），浅色主题下是粉彩',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      const cols = [pal.a1, pal.a2, pal.a3, mix(pal.a1, pal.a2, 0.5)]
      c.save()
      c.globalCompositeOperation = pal.dark ? 'lighter' : 'source-over'
      cols.forEach((col, i) => {
        const x = w * (0.5 + 0.38 * Math.sin(t * (0.08 + i * 0.023) + i * 1.9))
        const y = h * (0.5 + 0.34 * Math.cos(t * (0.07 + i * 0.019) + i * 2.6))
        glow(c, x, y, Math.max(w, h) * 0.55, col, (pal.dark ? 0.42 : 0.3) * amt)
      })
      c.restore()
      finish(sx, 0.4)
    }
  },
  {
    id: 'bg-beams',
    cn: '光束雨',
    note: '一列列竖向细线，一束束主色 / 辅色的光沿着线往下落，地面处溅开一点光（Aceternity 那种背景光束）',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, R('cols', '列数', 'look', 6, 40, 1, 18), GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      const n = Math.round(sx.n('cols', 18))
      glow(c, w / 2, h, Math.max(w, h) * 0.5, pal.a1, 0.2 * amt)
      for (let i = 0; i <= n; i++) {
        const x = (w * i) / n
        c.fillStyle = gradY(c, 0, h, [al(pal.fg, 0), al(pal.fg, pal.dark ? 0.06 : 0.05), al(pal.fg, 0)])
        c.fillRect(Math.round(x), 0, 1, h)
        if (H(i, 3) > 0.55) continue
        const sp = 0.18 + H(i, 4) * 0.25
        const ph = (t * sp + H(i, 5)) % 1.3
        const y = ph * h * 1.2 - h * 0.15
        const len = h * (0.12 + H(i, 6) * 0.1)
        const col = H(i, 7) > 0.5 ? pal.a1 : pal.a2
        c.fillStyle = gradY(c, y - len, y, [al(col, 0), al(col, 0.9 * amt)])
        c.fillRect(x - 1, y - len, 2, len)
        glow(c, x, y, u * 1.5, col, 0.7 * amt)
      }
      finish(sx)
    }
  },
  {
    id: 'bg-stars',
    cn: '星空流星',
    note: '深色天空里细小的星星一闪一闪，偶尔一颗流星斜着划过，底下一层淡淡的星云',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, R('stars', '星星数量', 'look', 40, 400, 10, 180), GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      aurora(sx, 2, amt * 0.6, [pal.a1, pal.a3], 9)
      const n = Math.round(sx.n('stars', 180))
      for (let i = 0; i < n; i++) {
        const x = H(i, 1) * w
        const y = H(i, 2) * h
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(t * (0.6 + H(i, 3) * 1.8) + i))
        const r = u * (0.05 + H(i, 4) * 0.14)
        circ(c, x, y, r, pal.dark ? `rgba(255,255,255,${(tw * 0.85).toFixed(3)})` : `rgba(30,40,90,${(tw * 0.4).toFixed(3)})`)
      }
      for (let m = 0; m < 3; m++) {
        const period = 4.5 + m * 1.7
        const ph = ((t + m * 2.1) % period) / 0.9
        if (ph > 1) continue
        const x0 = w * (0.2 + H(m, Math.floor((t + m * 2.1) / period)) * 0.7)
        const y0 = h * 0.08 * (m + 1)
        const x = x0 - ph * w * 0.3
        const y = y0 + ph * w * 0.15
        const g = c.createLinearGradient(x, y, x + w * 0.12, y - w * 0.06)
        g.addColorStop(0, `rgba(255,255,255,${(0.9 * (1 - ph)).toFixed(3)})`)
        g.addColorStop(1, 'rgba(255,255,255,0)')
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + w * 0.12, y - w * 0.06)
        c.strokeStyle = g
        c.lineWidth = Math.max(1, u * 0.15)
        c.stroke()
      }
      finish(sx, 0.5)
    }
  },
  {
    id: 'bg-rings',
    cn: '雷达同心环',
    note: '画面中心一圈圈细同心环和放射线，一道光波周期性地从中心往外扩，环上有几个小光点在转',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, R('cyPos', '圆心高度（0–1）', 'look', 0.2, 0.8, 0.01, 0.46), GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      const cx = w / 2
      const cy = h * sx.n('cyPos', 0.46)
      glow(c, cx, cy, Math.max(w, h) * 0.4, pal.a1, 0.2 * amt)
      const R0 = Math.min(w, h) * 0.12
      const step = Math.min(w, h) * 0.11
      for (let i = 0; i < 9; i++) {
        const r = R0 + i * step
        c.beginPath()
        c.arc(cx, cy, r, 0, TAU)
        c.strokeStyle = al(pal.fg, Math.max(0, 0.1 - i * 0.009))
        c.lineWidth = 1
        c.stroke()
        const a = t * (0.15 - i * 0.012) * (i % 2 ? -1 : 1) + i
        const dx = cx + Math.cos(a) * r
        const dy = cy + Math.sin(a) * r
        glow(c, dx, dy, u * 1.6, i % 2 ? pal.a2 : pal.a1, 0.6 * amt)
        circ(c, dx, dy, u * 0.3, '#ffffff')
      }
      const wave = (t % 3.2) / 3.2
      c.beginPath()
      c.arc(cx, cy, R0 + wave * step * 8, 0, TAU)
      c.strokeStyle = al(pal.a1, 0.35 * (1 - wave) * amt)
      c.lineWidth = Math.max(1.5, u * 0.4)
      c.stroke()
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU
        c.beginPath()
        c.moveTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0)
        c.lineTo(cx + Math.cos(a) * Math.max(w, h), cy + Math.sin(a) * Math.max(w, h))
        c.strokeStyle = al(pal.fg, 0.035)
        c.stroke()
      }
      finish(sx)
    }
  },
  {
    id: 'bg-waves',
    cn: '流线',
    note: '几十条细线组成一片起伏的丝绸曲面，缓缓流动，颜色从主色渐到辅色（Stripe / Arc 那种线条背景）',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, R('lines', '线条数', 'look', 10, 80, 1, 42), GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      const n = Math.round(sx.n('lines', 42))
      glow(c, w * 0.5, h * 0.62, Math.max(w, h) * 0.45, pal.a1, 0.14 * amt)
      for (let i = 0; i < n; i++) {
        const f = i / Math.max(1, n - 1)
        c.beginPath()
        for (let s = 0; s <= 60; s++) {
          const x = (s / 60) * w
          const xx = s / 60
          const y = h * (0.42 + f * 0.36) + Math.sin(xx * 5.2 + t * 0.4 + f * 2.2) * h * 0.06 * (0.6 + f) + Math.sin(xx * 2.1 - t * 0.25 + f * 4) * h * 0.05
          if (s === 0) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        c.strokeStyle = al(mix(pal.a1, pal.a2, f), (0.08 + 0.32 * Math.sin(f * Math.PI)) * amt)
        c.lineWidth = Math.max(1, u * 0.1)
        c.stroke()
      }
      finish(sx)
    }
  },
  {
    id: 'bg-clean',
    cn: '极简渐变',
    note: '干净的上下渐变 + 顶部一团很淡的主色光 + 细颗粒，什么都不抢（浅色主题首选）',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1)
      glow(c, w * (0.5 + 0.06 * Math.sin(t * 0.2)), -h * 0.05, Math.max(w, h) * 0.6, pal.a1, (pal.dark ? 0.22 : 0.14) * amt)
      glow(c, w * 0.85, h * 0.2, Math.max(w, h) * 0.3, pal.a2, (pal.dark ? 0.1 : 0.08) * amt)
      finish(sx, 0.35)
    }
  },
  {
    id: 'bg-eclipse',
    cn: '光弧地平线',
    note: '画面下方一颗巨大的星球边缘，一道主色 → 辅色的光弧沿着边缘亮着、慢慢呼吸（Apple / Linear 发布会那种日食光）',
    cat: 'bg',
    sec: 12,
    still: 2,
    role: 'bg',
    params: [AMT, R('arcY', '光弧顶点高度（0–1）', 'look', 0.4, 0.95, 0.01, 0.72), GRAIN],
    sounds: [],
    draw: (sx) => {
      const { c, w, h, u, pal, t } = sx
      base(sx)
      const amt = sx.n('amt', 1) * (0.9 + 0.1 * Math.sin(t * 0.8))
      const top = h * sx.n('arcY', 0.72)
      const R0 = Math.max(w, h) * 1.1
      const cx = w / 2
      const cy = top + R0
      glow(c, cx, top, Math.max(w, h) * 0.6, pal.a1, 0.3 * amt)
      c.save()
      c.beginPath()
      c.arc(cx, cy, R0, 0, TAU)
      c.fillStyle = pal.dark ? '#020205' : mix(pal.bg, '#ffffff', 0.6)
      c.fill()
      const g = c.createLinearGradient(cx - w * 0.5, 0, cx + w * 0.5, 0)
      g.addColorStop(0, al(pal.a2, 0))
      g.addColorStop(0.3, al(pal.a2, 0.9))
      g.addColorStop(0.5, al(mix(pal.a1, '#ffffff', 0.4), 1))
      g.addColorStop(0.7, al(pal.a1, 0.9))
      g.addColorStop(1, al(pal.a1, 0))
      c.shadowColor = al(pal.a1, 0.9 * amt)
      c.shadowBlur = u * 6
      c.strokeStyle = g
      c.lineWidth = Math.max(1.5, u * 0.35)
      c.stroke()
      c.shadowBlur = u * 18
      c.lineWidth = Math.max(1, u * 0.12)
      c.stroke()
      c.beginPath()
      c.arc(cx, cy, R0, 0, TAU)
      c.clip()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.fillStyle = gradY(c, top, top + h * 0.2, [al(pal.a1, 0.14 * amt), al(pal.a1, 0)])
      c.fillRect(0, top, w, h * 0.2)
      c.restore()
      finish(sx, 0.5)
    }
  }
]
