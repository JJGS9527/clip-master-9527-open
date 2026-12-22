/**
 * 元件 · 背景（bgd-）：铺满整个画面的动态背景，垫在口播人像 / 图文 / 标题下面用。
 * 每个都是独立设计（极光、弥散渐变、透视网格、光斑、星空穿梭、半调网点、蓝图、等高线……），
 * 全部只用 source-over / lighter 合成，粒子按颜色合成一条路径，不做逐粒子光晕。
 * 参数名避开外层通用控制（见 kit RESERVED_PARAM_KEYS）。
 */
import type { MotionAssetDef } from '../motion'
import { E, P, TAU, clamp, dot, fract, glow, hash, lerp, lin, mixColor, motion, radial, rgba, shade, text, type C } from './kit'

/** 整屏铺色 */
function full(c: C, w: number, h: number, fill: string | CanvasGradient): void {
  c.fillStyle = fill
  c.fillRect(0, 0, w, h)
}

/** 四周压暗的暗角 */
function vignette(c: C, w: number, h: number, a: number, col = '0,0,0'): void {
  c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.35, Math.hypot(w, h) * 0.62, [`rgba(${col},0)`, `rgba(${col},${a})`])
  c.fillRect(0, 0, w, h)
}

const BG_A: MotionAssetDef[] = [
  motion({
    id: 'bgd-aurora',
    name: '极光流带',
    cat: 'bg',
    sec: 10,
    build: 1.2,
    note: '深夜蓝黑底上三四条半透明极光带缓缓起伏流动（叠加发光，颜色从青绿过渡到紫），底部有一层淡淡的地平线雾气，偶尔闪一两颗星。科技感 / 治愈系 / 夜景口播的整屏背景，压文字和人像都不抢',
    params: [P.color('c1', '极光色 1', '#34D399'), P.color('c2', '极光色 2', '#8B5CF6'), P.color('sky', '天空色', '#050B1A'), P.num('flow', '流动速度', 1, 0.2, 3, 0.1, '倍', 'anim')],
    draw(m) {
      const { c, w, h, u } = m
      const sky = m.col('sky', '#050B1A')
      const c1 = m.col('c1', '#34D399')
      const c2 = m.col('c2', '#8B5CF6')
      const sp = m.n('flow', 1)
      const t = m.t * sp
      c.save()
      m.alpha(m.k(0, 1.2, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, h, [shade(sky, 0.12), sky, shade(sky, -0.3)]))
      // 星星
      c.beginPath()
      for (let i = 0; i < 70; i++) {
        const x = hash(i, 1) * w
        const y = hash(i, 2) * h * 0.65
        const r = u * (0.06 + hash(i, 3) * 0.14) * (0.6 + 0.4 * Math.sin(m.t * (1 + hash(i, 4) * 2) + i))
        c.moveTo(x + r, y)
        c.arc(x, y, Math.max(0.3, r), 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.75)'
      c.fill()
      // 极光带：每条是一串竖向渐变的细柱，顶部高度随正弦起伏
      c.save()
      c.globalCompositeOperation = 'lighter'
      const bands = 4
      for (let b = 0; b < bands; b++) {
        const col = mixColor(c1, c2, b / (bands - 1))
        const base = h * (0.38 + b * 0.07)
        const step = Math.max(3, w / 140)
        for (let x = -step; x < w + step; x += step) {
          const q = x / w
          const y0 = base + Math.sin(q * 5 + t * 0.4 + b * 1.7) * h * 0.08 + Math.sin(q * 11 - t * 0.7 + b) * h * 0.025
          const len = h * (0.16 + 0.1 * Math.sin(q * 7 + t * 0.5 + b * 2.3))
          const a = 0.1 + 0.08 * Math.sin(q * 9 + t + b)
          c.fillStyle = lin(c, 0, y0 - len, 0, y0, [rgba(col, 0), rgba(col, a), rgba(col, a * 0.2)])
          c.fillRect(x, y0 - len, step + 1, len)
        }
      }
      c.restore()
      // 地平线雾气
      c.fillStyle = lin(c, 0, h * 0.7, 0, h, [rgba(c1, 0), rgba(mixColor(c1, sky, 0.6), 0.25), rgba(sky, 0.9)])
      c.fillRect(0, h * 0.7, w, h * 0.3)
      vignette(c, w, h, 0.5)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-mesh-gradient',
    name: '弥散渐变',
    cat: 'bg',
    sec: 10,
    build: 1,
    note: '当下最流行的「弥散光」背景：四团大色块在画面里慢慢漂移、互相融化，叠一层极细的颗粒噪点去掉塑料感，四角压一点暗。产品发布、知识口播、品牌介绍的高级感底板，四个颜色都能改',
    params: [P.color('c1', '颜色 1', '#6366F1'), P.color('c2', '颜色 2', '#EC4899'), P.color('c3', '颜色 3', '#F59E0B'), P.color('c4', '颜色 4', '#06B6D4'), P.color('base', '底色', '#0F0A1F')],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#0F0A1F')
      const cols = [m.col('c1', '#6366F1'), m.col('c2', '#EC4899'), m.col('c3', '#F59E0B'), m.col('c4', '#06B6D4')]
      const S = Math.max(w, h)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, base)
      cols.forEach((col, i) => {
        const a = m.t * (0.07 + i * 0.02) + i * 1.6
        const x = w * (0.5 + 0.38 * Math.cos(a) * (i % 2 ? 1 : -1))
        const y = h * (0.5 + 0.34 * Math.sin(a * 1.3 + i))
        const r = S * (0.42 + 0.08 * Math.sin(m.t * 0.3 + i))
        c.fillStyle = radial(c, x, y, 0, r, [rgba(col, 0.85), rgba(col, 0.35), rgba(col, 0)])
        c.fillRect(0, 0, w, h)
      })
      // 颗粒：固定分布 + 每 3 帧换一次相位
      const ph = Math.floor(m.t * 10)
      c.beginPath()
      for (let i = 0; i < 900; i++) {
        const x = hash(i, 11 + (ph % 4)) * w
        const y = hash(i, 17 + (ph % 4)) * h
        c.rect(x, y, Math.max(1, u * 0.12), Math.max(1, u * 0.12))
      }
      c.fillStyle = 'rgba(255,255,255,0.05)'
      c.fill()
      vignette(c, w, h, 0.35)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-retro-grid',
    name: '复古透视网格',
    cat: 'bg',
    sec: 10,
    build: 1.4,
    note: '合成波（Synthwave）风：地平线上一轮横条切开的渐变落日，下半屏是一张向远处收拢的霓虹透视网格地面，网格线持续向镜头滚来，地平线处有一道发光带，天上稀疏星点。复古、电音、游戏、80 年代怀旧口播的背景',
    params: [P.color('line', '网格色', '#F0ABFC'), P.color('sun', '落日色', '#FB923C'), P.color('sky', '天空色', '#1E0B3A'), P.flag('sunOn', '显示落日', true)],
    draw(m) {
      const { c, w, h, u } = m
      const lc = m.col('line', '#F0ABFC')
      const sc = m.col('sun', '#FB923C')
      const sky = m.col('sky', '#1E0B3A')
      const hy = h * 0.56
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, hy, [shade(sky, -0.5), sky, mixColor(sky, '#DB2777', 0.35)]))
      c.beginPath()
      for (let i = 0; i < 50; i++) {
        const x = hash(i, 21) * w
        const y = hash(i, 22) * hy * 0.8
        const r = Math.max(0.5, u * 0.12 * hash(i, 23))
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.7)'
      c.fill()
      // 落日：横向切口越往下越宽
      if (m.b('sunOn', true)) {
        const R = Math.min(w, h) * 0.24
        const sy = hy - R * 0.25
        c.save()
        c.beginPath()
        c.rect(0, 0, w, hy)
        c.clip()
        c.beginPath()
        c.arc(w / 2, sy, R, 0, TAU)
        c.fillStyle = lin(c, 0, sy - R, 0, sy + R, ['#FDE68A', sc, '#DB2777'])
        c.fill()
        c.fillStyle = mixColor(sky, '#DB2777', 0.35)
        for (let i = 0; i < 7; i++) {
          const yy = sy + R * (0.05 + i * 0.13)
          const th = R * (0.015 + i * 0.012)
          c.fillRect(w / 2 - R, yy, R * 2, th)
        }
        c.restore()
      }
      // 地面
      c.fillStyle = lin(c, 0, hy, 0, h, ['#12051F', '#05010A'])
      c.fillRect(0, hy, w, h - hy)
      c.save()
      c.beginPath()
      c.rect(0, hy, w, h - hy)
      c.clip()
      c.strokeStyle = lc
      c.lineWidth = Math.max(1, u * 0.18)
      c.beginPath()
      const vx = w / 2
      for (let i = -24; i <= 24; i++) {
        c.moveTo(vx + i * w * 0.012, hy)
        c.lineTo(vx + i * w * 0.16, h)
      }
      const scroll = fract(m.t * 0.5)
      for (let i = 0; i < 16; i++) {
        const z = (i + scroll) / 16
        const y = hy + (h - hy) * Math.pow(z, 2.2)
        c.moveTo(0, y)
        c.lineTo(w, y)
      }
      c.stroke()
      c.fillStyle = lin(c, 0, hy, 0, hy + (h - hy) * 0.35, ['rgba(5,1,10,0.95)', 'rgba(5,1,10,0)'])
      c.fillRect(0, hy, w, (h - hy) * 0.35)
      c.restore()
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = lin(c, 0, hy - u * 3, 0, hy + u * 3, [rgba(lc, 0), rgba(lc, 0.55), rgba(lc, 0)])
      c.fillRect(0, hy - u * 3, w, u * 6)
      c.restore()
      c.restore()
    }
  }),

  motion({
    id: 'bgd-bokeh',
    name: '光斑虚化',
    cat: 'bg',
    sec: 10,
    build: 1.2,
    note: '像长焦镜头拍城市夜景的焦外：暖金 / 玫红 / 冷蓝几十个大小不一的圆形光斑在暗底上慢慢浮动、明暗呼吸，近处的大而淡、远处的小而亮，边缘带一圈更亮的光环（真实焦外的「洋葱圈」）。情感口播、夜景 vlog、颁奖、高级感文字底',
    params: [P.color('c1', '主光斑色', '#FBBF24'), P.color('c2', '辅光斑色', '#F472B6'), P.color('c3', '冷色光斑', '#60A5FA'), P.color('base', '底色', '#0B0A12'), P.num('count', '光斑数量', 34, 10, 60, 1)],
    draw(m) {
      const { c, w, h } = m
      const base = m.col('base', '#0B0A12')
      const cols = [m.col('c1', '#FBBF24'), m.col('c2', '#F472B6'), m.col('c3', '#60A5FA')]
      const n = Math.round(clamp(m.n('count', 34), 10, 60))
      const S = Math.min(w, h)
      c.save()
      m.alpha(m.k(0, 1.2, E.out2))
      full(c, w, h, radial(c, w * 0.5, h * 0.6, 0, Math.hypot(w, h) * 0.6, [shade(base, 0.25), base]))
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < n; i++) {
        const depth = hash(i, 31)
        const r = S * (0.03 + depth * 0.11)
        const sp = 0.015 + (1 - depth) * 0.03
        const x = fract(hash(i, 32) + m.t * sp * (hash(i, 35) > 0.5 ? 1 : -1)) * (w + r * 2) - r
        const y = h * hash(i, 33) + Math.sin(m.t * 0.4 + i) * S * 0.03
        const col = cols[Math.floor(hash(i, 34) * 3)]
        const a = (0.1 + (1 - depth) * 0.18) * (0.7 + 0.3 * Math.sin(m.t * (0.6 + hash(i, 36)) + i * 2))
        c.fillStyle = radial(c, x, y, r * 0.2, r, [rgba(col, a * 0.7), rgba(col, a), rgba(col, a * 1.6), rgba(col, 0)])
        c.beginPath()
        c.arc(x, y, r, 0, TAU)
        c.fill()
      }
      c.restore()
      vignette(c, w, h, 0.45)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-warp-stars',
    name: '星空穿梭',
    cat: 'bg',
    sec: 10,
    build: 1,
    note: '宇宙飞船跃迁视角：星点从画面中心向四周飞出，越靠近边缘越快、拖出越长的光尾，中心有一团淡淡的星云辉光，速度可调（慢速是安静的星空漂流，快速是「穿越」）。科幻、宇宙科普、开场转场和「未来」主题背景',
    params: [P.color('glowc', '星云色', '#7C3AED'), P.color('star', '星光色', '#E0E7FF'), P.num('warp', '穿梭速度', 1, 0.2, 4, 0.1, '倍', 'anim'), P.num('count', '星星数量', 260, 80, 500, 10)],
    draw(m) {
      const { c, w, h, u } = m
      const gc = m.col('glowc', '#7C3AED')
      const sc = m.col('star', '#E0E7FF')
      const sp = m.n('warp', 1)
      const n = Math.round(clamp(m.n('count', 260), 80, 500))
      const cx = w / 2
      const cy = h / 2
      const R = Math.hypot(w, h) / 2
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, '#03030A')
      c.save()
      c.globalCompositeOperation = 'lighter'
      glow(c, cx, cy, R * 0.55, gc, 0.35)
      glow(c, cx + R * 0.1, cy - R * 0.05, R * 0.3, '#22D3EE', 0.12)
      c.restore()
      // 三档亮度各一条路径
      const paths = [new Path2D(), new Path2D(), new Path2D()]
      for (let i = 0; i < n; i++) {
        const a = hash(i, 41) * TAU
        const z = fract(hash(i, 42) + m.t * 0.12 * sp)
        const d = Math.pow(z, 2.4) * R * 1.05
        const tail = Math.min(d, (u * 0.6 + d * 0.18) * sp)
        const x0 = cx + Math.cos(a) * (d - tail)
        const y0 = cy + Math.sin(a) * (d - tail)
        const x1 = cx + Math.cos(a) * d
        const y1 = cy + Math.sin(a) * d
        const p = paths[Math.min(2, Math.floor(z * 3))]
        p.moveTo(x0, y0)
        p.lineTo(x1, y1)
      }
      c.lineCap = 'round'
      paths.forEach((p, i) => {
        c.strokeStyle = rgba(sc, 0.25 + i * 0.3)
        c.lineWidth = Math.max(1, u * (0.08 + i * 0.1))
        c.stroke(p)
      })
      c.lineCap = 'butt'
      vignette(c, w, h, 0.4)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-halftone-wave',
    name: '半调网点波',
    cat: 'bg',
    sec: 10,
    build: 1,
    note: '印刷半调网点：满屏整齐排列的圆点，大小随一道斜向的正弦波起伏，波峰像海浪一样从左下推到右上，点从强调色渐变到底色。波普、杂志、潮流、街头风口播背景，也适合压在大标题后面',
    params: [P.color('dotc', '网点色', '#F43F5E'), P.color('base', '底色', '#FFF1E6'), P.num('gap', '网点间距', 3.2, 2, 6, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const dc = m.col('dotc', '#F43F5E')
      const base = m.col('base', '#FFF1E6')
      const gap = u * clamp(m.n('gap', 3.2), 2, 6)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, base)
      const cols = Math.ceil(w / gap) + 1
      const rows = Math.ceil(h / gap) + 1
      // 按大小分四档，各一条路径各一种颜色
      const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()]
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const x = i * gap + (j % 2 ? gap / 2 : 0)
          const y = j * gap
          const q = (x / w) * 0.8 - (y / h) * 0.6
          const v = 0.5 + 0.5 * Math.sin(q * 7 - m.t * 1.4) * Math.cos((y / h) * 3 + m.t * 0.3)
          const r = gap * 0.48 * v
          if (r < gap * 0.05) continue
          const p = paths[Math.min(3, Math.floor(v * 4))]
          p.moveTo(x + r, y)
          p.arc(x, y, r, 0, TAU)
        }
      }
      paths.forEach((p, i) => {
        c.fillStyle = mixColor(base, dc, 0.35 + i * 0.22)
        c.fill(p)
      })
      c.restore()
    }
  }),

  motion({
    id: 'bgd-candy-stripes',
    name: '斜纹滚动',
    cat: 'bg',
    sec: 10,
    build: 0.8,
    note: '45° 粗细双色斜条纹持续向一侧滚动（像理发店灯柱 / 施工警示带的节奏感），上面再压一层从中心往外的柔光渐变，让中间亮、四周沉，文字放中间正好。综艺、活动预告、促销、「重磅消息」口播背景，换成黄黑就是警示风',
    params: [P.color('c1', '条纹色 1', '#FACC15'), P.color('c2', '条纹色 2', '#18181B'), P.num('band', '条纹宽度', 7, 3, 16, 0.5), P.num('roll', '滚动速度', 1, 0, 3, 0.1, '倍', 'anim')],
    draw(m) {
      const { c, w, h, u } = m
      const c1 = m.col('c1', '#FACC15')
      const c2 = m.col('c2', '#18181B')
      const bw = u * clamp(m.n('band', 7), 3, 16)
      const off = fract(m.t * 0.25 * m.n('roll', 1)) * bw * 2
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, c2)
      c.beginPath()
      const span = w + h
      for (let x = -h - bw * 2 + off; x < span; x += bw * 2) {
        c.moveTo(x, 0)
        c.lineTo(x + bw, 0)
        c.lineTo(x + bw + h, h)
        c.lineTo(x + h, h)
        c.closePath()
      }
      c.fillStyle = c1
      c.fill()
      c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.1, Math.hypot(w, h) * 0.6, ['rgba(255,255,255,0.18)', 'rgba(0,0,0,0)', 'rgba(0,0,0,0.55)'])
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-blueprint',
    name: '工程蓝图',
    cat: 'bg',
    sec: 10,
    build: 3,
    note: '工程蓝图纸：普鲁士蓝底上细网格 + 粗网格，几组白色制图线条慢慢「画」出来——圆和中心十字、带箭头的尺寸标注线、斜向剖面线、角落的图框与标题栏，画完后一道扫描线来回扫。讲产品设计、工程原理、建筑、创业规划的背景',
    params: [P.color('base', '底色', '#0B3A75'), P.color('ink', '线条色', '#E0F2FE'), P.text('text', '标题栏文字', 'DWG NO.2026-A1')],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#0B3A75')
      const ink = m.col('ink', '#E0F2FE')
      const k = (s: number, d: number): number => m.k(s, d, E.io2)
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, radial(c, w / 2, h / 2, 0, Math.hypot(w, h) * 0.6, [shade(base, 0.12), shade(base, -0.2)]))
      const g = u * 2.5
      c.beginPath()
      for (let x = 0; x <= w; x += g) {
        c.moveTo(x, 0)
        c.lineTo(x, h)
      }
      for (let y = 0; y <= h; y += g) {
        c.moveTo(0, y)
        c.lineTo(w, y)
      }
      c.strokeStyle = rgba(ink, 0.07)
      c.lineWidth = 1
      c.stroke()
      c.beginPath()
      for (let x = 0; x <= w; x += g * 5) {
        c.moveTo(x, 0)
        c.lineTo(x, h)
      }
      for (let y = 0; y <= h; y += g * 5) {
        c.moveTo(0, y)
        c.lineTo(w, y)
      }
      c.strokeStyle = rgba(ink, 0.16)
      c.stroke()
      c.strokeStyle = rgba(ink, 0.75)
      c.lineWidth = Math.max(1.2, u * 0.16)
      // 大圆 + 中心十字
      const R = Math.min(w, h) * 0.22
      const cx = w * 0.68
      const cy = h * 0.42
      const k1 = k(0.3, 1.4)
      c.beginPath()
      c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * k1)
      c.stroke()
      c.beginPath()
      c.arc(cx, cy, R * 0.55, Math.PI / 2, Math.PI / 2 + TAU * k(0.6, 1.2))
      c.stroke()
      const k2 = k(1, 0.6)
      c.beginPath()
      c.moveTo(cx - R * 1.2 * k2, cy)
      c.lineTo(cx + R * 1.2 * k2, cy)
      c.moveTo(cx, cy - R * 1.2 * k2)
      c.lineTo(cx, cy + R * 1.2 * k2)
      c.setLineDash([u * 1.6, u * 0.6, u * 0.3, u * 0.6])
      c.stroke()
      c.setLineDash([])
      // 尺寸标注
      const k3 = k(1.4, 0.8)
      if (k3 > 0) {
        const y = cy + R * 1.35
        const x0 = cx - R
        const x1 = lerp(x0, cx + R, k3)
        c.beginPath()
        c.moveTo(x0, cy + R * 0.2)
        c.lineTo(x0, y + u)
        c.moveTo(cx + R, cy + R * 0.2)
        c.lineTo(cx + R, y + u)
        c.moveTo(x0, y)
        c.lineTo(x1, y)
        c.stroke()
        c.beginPath()
        c.moveTo(x0, y)
        c.lineTo(x0 + u * 1.2, y - u * 0.5)
        c.lineTo(x0 + u * 1.2, y + u * 0.5)
        c.closePath()
        c.fillStyle = rgba(ink, 0.75)
        c.fill()
        text(c, `Ø ${Math.round(R * 2)}`, cx, y - u * 1.2, { size: u * 1.6, weight: 600, fam: 'mono', color: rgba(ink, 0.85), a: k3 })
      }
      // 左侧矩形 + 剖面线
      const rx = w * 0.12
      const ry = h * 0.3
      const rw = w * 0.26
      const rh = h * 0.34
      const k4 = k(0.5, 1.2)
      c.beginPath()
      c.moveTo(rx, ry)
      c.lineTo(rx + rw * clamp(k4 * 4), ry)
      if (k4 > 0.25) c.lineTo(rx + rw, ry + rh * clamp(k4 * 4 - 1))
      if (k4 > 0.5) c.lineTo(rx + rw - rw * clamp(k4 * 4 - 2), ry + rh)
      if (k4 > 0.75) c.lineTo(rx, ry + rh - rh * clamp(k4 * 4 - 3))
      c.stroke()
      const k5 = k(1.7, 1)
      if (k5 > 0) {
        c.save()
        c.beginPath()
        c.rect(rx, ry, rw * k5, rh)
        c.clip()
        c.beginPath()
        for (let s = -rh; s < rw; s += u * 1.4) {
          c.moveTo(rx + s, ry + rh)
          c.lineTo(rx + s + rh, ry)
        }
        c.strokeStyle = rgba(ink, 0.3)
        c.lineWidth = 1
        c.stroke()
        c.restore()
      }
      // 图框 + 标题栏
      const fm = u * 2
      c.strokeStyle = rgba(ink, 0.55)
      c.lineWidth = Math.max(1, u * 0.12)
      c.strokeRect(fm, fm, w - fm * 2, h - fm * 2)
      const tbw = Math.min(w * 0.3, u * 40)
      const tbh = u * 6
      c.strokeRect(w - fm - tbw, h - fm - tbh, tbw, tbh)
      c.beginPath()
      c.moveTo(w - fm - tbw * 0.62, h - fm - tbh)
      c.lineTo(w - fm - tbw * 0.62, h - fm)
      c.stroke()
      text(c, m.s('text'), w - fm - tbw * 0.58, h - fm - tbh / 2, { size: u * 1.8, weight: 700, fam: 'mono', color: rgba(ink, 0.85), align: 'left', maxW: tbw * 0.55 })
      text(c, 'SCALE 1:20', w - fm - tbw * 0.95, h - fm - tbh / 2, { size: u * 1.6, weight: 700, fam: 'mono', color: rgba(ink, 0.7), align: 'left', maxW: tbw * 0.3 })
      // 扫描线
      if (m.T > 2.6) {
        const sy = (0.5 - 0.5 * Math.cos(m.t * 0.6)) * h
        c.fillStyle = lin(c, 0, sy - u * 6, 0, sy, [rgba(ink, 0), rgba(ink, 0.12)])
        c.fillRect(0, sy - u * 6, w, u * 6)
        c.fillStyle = rgba(ink, 0.35)
        c.fillRect(0, sy, w, Math.max(1, u * 0.1))
      }
      c.restore()
    }
  }),

  motion({
    id: 'bgd-layered-waves',
    name: '层叠波浪',
    cat: 'bg',
    sec: 10,
    build: 1.2,
    note: '扁平插画风：上半是一片干净的渐变天色，下半五层由浅到深的波浪带一层压一层，各自以不同速度和波长左右荡漾，每层顶上一道细高光。清新、海洋、环保、夏日、儿童类口播背景，留出上半屏放标题',
    params: [P.color('top', '天色', '#E0F2FE'), P.color('deep', '最深层颜色', '#1E3A8A'), P.color('light', '最浅层颜色', '#7DD3FC'), P.num('swell', '波浪高度', 1, 0.3, 2, 0.1)],
    draw(m) {
      const { c, w, h } = m
      const top = m.col('top', '#E0F2FE')
      const deep = m.col('deep', '#1E3A8A')
      const light = m.col('light', '#7DD3FC')
      const amp = h * 0.03 * m.n('swell', 1)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, h, [top, mixColor(top, light, 0.5)]))
      const n = 5
      for (let i = 0; i < n; i++) {
        const q = i / (n - 1)
        const base = h * (0.5 + q * 0.38)
        const col = mixColor(light, deep, q)
        const k = m.k(0.1 + i * 0.12, 0.8, E.out3)
        const y0 = base + (1 - k) * h * 0.3
        const wl = w * (0.55 - q * 0.2)
        const sp = (i % 2 ? -1 : 1) * (0.25 + q * 0.35)
        const path = new Path2D()
        path.moveTo(0, h)
        for (let x = 0; x <= w + 8; x += 8) {
          const y = y0 + Math.sin((x / wl) * TAU + m.t * sp + i * 1.3) * amp * (1 - q * 0.3) + Math.sin((x / wl) * TAU * 2.3 - m.t * sp * 0.7) * amp * 0.3
          path.lineTo(x, y)
        }
        path.lineTo(w, h)
        path.closePath()
        c.fillStyle = lin(c, 0, y0 - amp, 0, h, [col, shade(col, -0.15)])
        c.fill(path)
        c.save()
        c.clip(path)
        c.strokeStyle = 'rgba(255,255,255,0.25)'
        c.lineWidth = Math.max(1.5, h * 0.004)
        c.stroke(path)
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'bgd-geo-float',
    name: '漂浮几何',
    cat: 'bg',
    sec: 10,
    build: 1,
    note: '孟菲斯 / 包豪斯风：浅色底上散落着空心圆、实心半圆、三角、加号、波浪线和点阵小方块，每个以自己的节奏缓慢漂浮、自转，颜色在三个强调色之间轮换，画面中部留空。潮流、教育、少儿、轻松科普口播的背景',
    params: [P.color('base', '底色', '#FFF7ED'), P.color('c1', '颜色 1', '#F97316'), P.color('c2', '颜色 2', '#3B82F6'), P.color('c3', '颜色 3', '#FACC15'), P.num('count', '图形数量', 22, 8, 40, 1)],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#FFF7ED')
      const cols = [m.col('c1', '#F97316'), m.col('c2', '#3B82F6'), m.col('c3', '#FACC15'), '#111827']
      const n = Math.round(clamp(m.n('count', 22), 8, 40))
      c.save()
      m.alpha(m.k(0, 0.6, E.out2))
      full(c, w, h, base)
      // 中部留白：位置在中心椭圆里的往外推
      for (let i = 0; i < n; i++) {
        let x = hash(i, 51) * w
        let y = hash(i, 52) * h
        const dx = (x - w / 2) / (w * 0.32)
        const dy = (y - h / 2) / (h * 0.28)
        const d = Math.hypot(dx, dy)
        if (d < 1) {
          x = w / 2 + (dx / (d || 1)) * w * 0.34
          y = h / 2 + (dy / (d || 1)) * h * 0.3
        }
        x += Math.sin(m.t * (0.3 + hash(i, 53) * 0.4) + i) * u * 2
        y += Math.cos(m.t * (0.25 + hash(i, 54) * 0.4) + i * 2) * u * 2
        const s = u * (3.6 + hash(i, 55) * 4.4)
        const rot = m.t * (hash(i, 56) - 0.5) * 0.8 + i
        const col = cols[i % cols.length]
        const kind = Math.floor(hash(i, 57) * 6)
        const kk = E.outBack(clamp((m.T - 0.1 - hash(i, 58) * 0.8) / 0.5))
        if (kk <= 0) continue
        c.save()
        c.translate(x, y)
        c.rotate(rot)
        c.scale(kk, kk)
        c.strokeStyle = col
        c.fillStyle = col
        c.lineWidth = Math.max(2, s * 0.18)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        if (kind === 0) {
          c.arc(0, 0, s * 0.6, 0, TAU)
          c.stroke()
        } else if (kind === 1) {
          c.arc(0, 0, s * 0.7, 0, Math.PI)
          c.closePath()
          c.fill()
        } else if (kind === 2) {
          c.moveTo(0, -s * 0.7)
          c.lineTo(s * 0.65, s * 0.45)
          c.lineTo(-s * 0.65, s * 0.45)
          c.closePath()
          c.stroke()
        } else if (kind === 3) {
          c.moveTo(-s * 0.55, 0)
          c.lineTo(s * 0.55, 0)
          c.moveTo(0, -s * 0.55)
          c.lineTo(0, s * 0.55)
          c.stroke()
        } else if (kind === 4) {
          c.moveTo(-s, 0)
          for (let k = 1; k <= 4; k++) c.quadraticCurveTo(-s + (k - 0.5) * s * 0.5, (k % 2 ? -1 : 1) * s * 0.35, -s + k * s * 0.5, 0)
          c.stroke()
        } else {
          for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) c.rect(-s * 0.5 + a * s * 0.4, -s * 0.5 + b * s * 0.4, s * 0.16, s * 0.16)
          c.fill()
        }
        c.restore()
      }
      c.restore()
    }
  })
]

const BG_B: MotionAssetDef[] = [
  motion({
    id: 'bgd-dot-ripple',
    name: '点阵涟漪',
    cat: 'bg',
    sec: 10,
    build: 0.6,
    note: '深色底上整齐的小点阵，几处像水滴落下一样先后泛起一圈圈涟漪：波纹经过的点会被推开、放大并点亮成强调色，再慢慢回落。科技、数据、AI、产品发布类口播的克制型背景',
    params: [P.color('base', '底色', '#0A0F1C'), P.accent('#38BDF8'), P.num('gap', '点距', 3, 2, 6, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#0A0F1C')
      const acc = m.col('accent', '#38BDF8')
      const gap = u * clamp(m.n('gap', 3), 2, 6)
      c.save()
      m.alpha(m.k(0, 0.6, E.out2))
      full(c, w, h, base)
      // 三个涟漪源，各自 4 秒一轮、错开
      const src = [0, 1, 2].map((i) => {
        const cyc = Math.floor((m.t + i * 1.3) / 4)
        const q = fract((m.t + i * 1.3) / 4)
        return { x: hash(cyc * 3 + i, 61) * w, y: hash(cyc * 3 + i, 62) * h, r: q * Math.hypot(w, h) * 0.5, a: 1 - q }
      })
      const band = u * 6
      const dim = new Path2D()
      const lit = [new Path2D(), new Path2D(), new Path2D()]
      for (let y = gap / 2; y < h; y += gap) {
        for (let x = gap / 2; x < w; x += gap) {
          let e = 0
          let ox = 0
          let oy = 0
          for (const s of src) {
            const dx = x - s.x
            const dy = y - s.y
            const d = Math.hypot(dx, dy) || 1
            const f = Math.max(0, 1 - Math.abs(d - s.r) / band) * s.a
            if (f > 0) {
              e = Math.max(e, f)
              ox += (dx / d) * f * gap * 0.35
              oy += (dy / d) * f * gap * 0.35
            }
          }
          const r = gap * (0.1 + e * 0.18)
          const p = e < 0.08 ? dim : lit[Math.min(2, Math.floor(e * 3))]
          p.moveTo(x + ox + r, y + oy)
          p.arc(x + ox, y + oy, r, 0, TAU)
        }
      }
      c.fillStyle = 'rgba(255,255,255,0.16)'
      c.fill(dim)
      lit.forEach((p, i) => {
        c.fillStyle = rgba(acc, 0.45 + i * 0.27)
        c.fill(p)
      })
      vignette(c, w, h, 0.5)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-sunburst',
    name: '复古放射光',
    cat: 'bg',
    sec: 10,
    build: 0.8,
    note: '老式海报 / 漫画封面的放射光芒：两种相近颜色的扇形光束从中心向外辐射并缓慢旋转，中心一团亮光，外圈压暗，边缘加一点纸张颗粒。综艺、抽奖、开箱、「重大宣布」、复古广告风口播背景',
    params: [P.color('c1', '光束色 1', '#FDBA74'), P.color('c2', '光束色 2', '#FB923C'), P.num('rays', '光束数量', 24, 8, 48, 2), P.num('spin', '旋转速度', 1, 0, 3, 0.1, '倍', 'anim')],
    draw(m) {
      const { c, w, h, u } = m
      const c1 = m.col('c1', '#FDBA74')
      const c2 = m.col('c2', '#FB923C')
      const n = Math.round(clamp(m.n('rays', 24), 8, 48) / 2) * 2
      const cx = w / 2
      const cy = h / 2
      const R = Math.hypot(w, h)
      const rot = m.t * 0.08 * m.n('spin', 1)
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, c1)
      c.beginPath()
      for (let i = 0; i < n; i += 2) {
        const a0 = rot + (i / n) * TAU
        const a1 = rot + ((i + 1) / n) * TAU
        c.moveTo(cx, cy)
        c.lineTo(cx + Math.cos(a0) * R, cy + Math.sin(a0) * R)
        c.lineTo(cx + Math.cos(a1) * R, cy + Math.sin(a1) * R)
        c.closePath()
      }
      c.fillStyle = c2
      c.fill()
      c.fillStyle = radial(c, cx, cy, 0, Math.min(w, h) * 0.45, ['rgba(255,255,240,0.75)', 'rgba(255,255,240,0)'])
      c.fillRect(0, 0, w, h)
      c.beginPath()
      for (let i = 0; i < 700; i++) c.rect(hash(i, 71) * w, hash(i, 72) * h, Math.max(1, u * 0.14), Math.max(1, u * 0.14))
      c.fillStyle = 'rgba(80,40,10,0.08)'
      c.fill()
      vignette(c, w, h, 0.45, '60,20,0')
      c.restore()
    }
  }),

  motion({
    id: 'bgd-topo-lines',
    name: '等高线地形',
    cat: 'bg',
    sec: 10,
    build: 1.5,
    note: '地形图等高线：两三座「山头」各自一圈圈不规则的等高线从中心向外展开，线条随时间像呼吸一样缓慢蠕动，每第五圈是加粗的计曲线，角落有指北针和比例尺。户外、地理、徒步旅行、探险、「复盘路线」类口播背景',
    params: [P.color('base', '底色', '#0F1A14'), P.color('ink', '线条色', '#86EFAC'), P.flag('marks', '指北针和比例尺', true)],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#0F1A14')
      const ink = m.col('ink', '#86EFAC')
      const S = Math.min(w, h)
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, radial(c, w / 2, h / 2, 0, Math.hypot(w, h) * 0.6, [shade(base, 0.1), shade(base, -0.25)]))
      const peaks = [
        [0.3, 0.4, 1],
        [0.72, 0.62, 0.85],
        [0.82, 0.18, 0.55]
      ]
      const grow = m.k(0, 1.5, E.out3)
      const thin = new Path2D()
      const thick = new Path2D()
      peaks.forEach(([px, py, sz], pi) => {
        const cx = px * w
        const cy = py * h
        const rings = Math.round(16 * sz)
        for (let k = 1; k <= rings; k++) {
          const r0 = S * 0.035 * k * grow
          if (r0 <= 1) continue
          const p = k % 5 === 0 ? thick : thin
          for (let s = 0; s <= 72; s++) {
            const a = (s / 72) * TAU
            const rr2 = r0 * (1 + 0.13 * Math.sin(a * 3 + pi + k * 0.15 + m.t * 0.25) + 0.07 * Math.sin(a * 5 - k * 0.2 - m.t * 0.18 + pi * 2))
            const x = cx + Math.cos(a) * rr2 * 1.15
            const y = cy + Math.sin(a) * rr2
            if (s === 0) p.moveTo(x, y)
            else p.lineTo(x, y)
          }
          p.closePath()
        }
      })
      c.strokeStyle = rgba(ink, 0.22)
      c.lineWidth = Math.max(1, u * 0.1)
      c.stroke(thin)
      c.strokeStyle = rgba(ink, 0.5)
      c.lineWidth = Math.max(1.5, u * 0.22)
      c.stroke(thick)
      if (m.b('marks', true)) {
        const ka = m.k(1, 0.6)
        const nx = w - u * 7
        const ny = u * 8
        c.save()
        c.globalAlpha *= ka
        c.beginPath()
        c.moveTo(nx, ny - u * 3.2)
        c.lineTo(nx + u * 1.2, ny + u * 1.6)
        c.lineTo(nx, ny + u * 0.8)
        c.lineTo(nx - u * 1.2, ny + u * 1.6)
        c.closePath()
        c.fillStyle = rgba(ink, 0.85)
        c.fill()
        text(c, 'N', nx, ny - u * 4.6, { size: u * 1.8, weight: 800, fam: 'en', color: rgba(ink, 0.85) })
        const bx = u * 5
        const by = h - u * 5
        c.fillStyle = rgba(ink, 0.8)
        for (let i = 0; i < 4; i++) if (i % 2 === 0) c.fillRect(bx + i * u * 3, by, u * 3, u * 0.7)
        c.strokeStyle = rgba(ink, 0.8)
        c.lineWidth = 1
        c.strokeRect(bx, by, u * 12, u * 0.7)
        text(c, '0      500m      1km', bx, by - u * 1.4, { size: u * 1.3, weight: 600, fam: 'mono', color: rgba(ink, 0.7), align: 'left' })
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'bgd-circuit',
    name: '电路板走线',
    cat: 'bg',
    sec: 10,
    build: 1.6,
    note: 'PCB 电路板：深绿 / 深蓝底上一条条只走直角和 45° 的铜色走线从边缘向中间生长，端点是圆形焊盘和过孔，长出来后一串串电流光点沿着走线流动，中心留一块空的「芯片」区域。科技、芯片、硬件、AI 算力类口播背景',
    params: [P.color('base', '底色', '#04140F'), P.color('trace', '走线色', '#10B981'), P.color('pulse', '电流色', '#A7F3D0'), P.num('count', '走线数量', 34, 12, 60, 1)],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#04140F')
      const tc = m.col('trace', '#10B981')
      const pc = m.col('pulse', '#A7F3D0')
      const n = Math.round(clamp(m.n('count', 34), 12, 60))
      const g = u * 3
      c.save()
      m.alpha(m.k(0, 0.6, E.out2))
      full(c, w, h, base)
      c.beginPath()
      for (let x = g; x < w; x += g) for (let y = g; y < h; y += g) c.rect(x, y, 1, 1)
      c.fillStyle = rgba(tc, 0.12)
      c.fill()
      // 生成走线：从边缘出发朝中心走，每段直行或 45° 转弯（确定性）
      const traces: Array<Array<[number, number]>> = []
      for (let i = 0; i < n; i++) {
        const side = i % 4
        const q = hash(i, 81)
        let x = side === 0 ? 0 : side === 1 ? w : q * w
        let y = side === 2 ? 0 : side === 3 ? h : q * h
        x = Math.round(x / g) * g
        y = Math.round(y / g) * g
        let dx = side === 0 ? 1 : side === 1 ? -1 : 0
        let dy = side === 2 ? 1 : side === 3 ? -1 : 0
        const pts: Array<[number, number]> = [[x, y]]
        const segs = 3 + Math.floor(hash(i, 82) * 4)
        for (let s = 0; s < segs; s++) {
          const len = g * (2 + Math.floor(hash(i * 7 + s, 83) * 6))
          x += dx * len
          y += dy * len
          // 别钻进中心芯片区
          if (Math.abs(x - w / 2) < w * 0.16 && Math.abs(y - h / 2) < h * 0.16) {
            x -= dx * len * 0.5
            y -= dy * len * 0.5
            pts.push([x, y])
            break
          }
          pts.push([x, y])
          const turn = hash(i * 11 + s, 84)
          if (turn < 0.35) {
            const ndx = dx === 0 ? (turn < 0.17 ? 1 : -1) : dx
            const ndy = dy === 0 ? (turn < 0.17 ? 1 : -1) : dy
            dx = ndx
            dy = ndy
          } else if (turn < 0.6) {
            if (dx !== 0 && dy !== 0) dy = 0
          }
        }
        traces.push(pts)
      }
      const grow = m.k(0, 1.6, E.out2)
      const lines = new Path2D()
      const pads = new Path2D()
      const pulses = new Path2D()
      traces.forEach((pts, i) => {
        let total = 0
        for (let k = 1; k < pts.length; k++) total += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])
        const show = total * clamp(grow * 1.3 - hash(i, 85) * 0.3)
        let acc = 0
        lines.moveTo(pts[0][0], pts[0][1])
        let end = pts[0]
        for (let k = 1; k < pts.length && acc < show; k++) {
          const sl = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])
          const f = Math.min(1, (show - acc) / sl)
          end = [lerp(pts[k - 1][0], pts[k][0], f), lerp(pts[k - 1][1], pts[k][1], f)]
          lines.lineTo(end[0], end[1])
          acc += sl
        }
        if (show >= total * 0.999) {
          const r = u * 0.55
          pads.moveTo(end[0] + r, end[1])
          pads.arc(end[0], end[1], r, 0, TAU)
          // 电流光点
          const q = fract(m.t * (0.25 + hash(i, 86) * 0.3) + hash(i, 87))
          let target = q * total
          for (let k = 1; k < pts.length; k++) {
            const sl = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])
            if (target <= sl) {
              const px = lerp(pts[k - 1][0], pts[k][0], target / sl)
              const py = lerp(pts[k - 1][1], pts[k][1], target / sl)
              pulses.moveTo(px + u * 0.4, py)
              pulses.arc(px, py, u * 0.4, 0, TAU)
              break
            }
            target -= sl
          }
        }
      })
      c.strokeStyle = rgba(tc, 0.55)
      c.lineWidth = Math.max(1.5, u * 0.3)
      c.lineJoin = 'round'
      c.stroke(lines)
      c.fillStyle = base
      c.fill(pads)
      c.strokeStyle = tc
      c.lineWidth = Math.max(1.5, u * 0.25)
      c.stroke(pads)
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = pc
      c.fill(pulses)
      c.restore()
      // 中心芯片
      const ck = m.k(1.2, 0.6, E.out3)
      if (ck > 0) {
        const cw = Math.min(w, h) * 0.2 * ck
        c.fillStyle = rgba(shade(base, 0.25), 0.9)
        c.fillRect(w / 2 - cw / 2, h / 2 - cw / 2, cw, cw)
        c.strokeStyle = rgba(tc, 0.7)
        c.lineWidth = Math.max(1.5, u * 0.25)
        c.strokeRect(w / 2 - cw / 2, h / 2 - cw / 2, cw, cw)
        c.beginPath()
        for (let i = 0; i < 6; i++) {
          const o = -cw / 2 + (cw / 7) * (i + 1)
          c.moveTo(w / 2 + o, h / 2 - cw / 2)
          c.lineTo(w / 2 + o, h / 2 - cw / 2 - u * 1.2)
          c.moveTo(w / 2 + o, h / 2 + cw / 2)
          c.lineTo(w / 2 + o, h / 2 + cw / 2 + u * 1.2)
          c.moveTo(w / 2 - cw / 2, h / 2 + o)
          c.lineTo(w / 2 - cw / 2 - u * 1.2, h / 2 + o)
          c.moveTo(w / 2 + cw / 2, h / 2 + o)
          c.lineTo(w / 2 + cw / 2 + u * 1.2, h / 2 + o)
        }
        c.stroke()
      }
      vignette(c, w, h, 0.5)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-honeycomb',
    name: '蜂窝六边形',
    cat: 'bg',
    sec: 10,
    build: 1,
    note: '满屏六边形蜂窝格（细边线），一道斜向的光波周期性扫过，扫到的格子短暂亮起强调色并略微鼓起，另外还有零星几个格子像信号灯一样随机闪亮。科技、安全、医疗、化学分子、能源类口播背景',
    params: [P.color('base', '底色', '#0B1020'), P.accent('#F59E0B'), P.num('size', '格子大小', 5, 3, 10, 0.5)],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#0B1020')
      const acc = m.col('accent', '#F59E0B')
      const R = u * clamp(m.n('size', 5), 3, 10)
      const hw = Math.sqrt(3) * R
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, radial(c, w / 2, h / 2, 0, Math.hypot(w, h) * 0.6, [shade(base, 0.12), shade(base, -0.2)]))
      const edge = new Path2D()
      const lit = [new Path2D(), new Path2D(), new Path2D()]
      const wave = fract(m.t / 5) * 1.6 - 0.3
      const hex = (p: Path2D, x: number, y: number, r: number): void => {
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k / 6) * TAU
          const px = x + Math.cos(a) * r
          const py = y + Math.sin(a) * r
          if (k === 0) p.moveTo(px, py)
          else p.lineTo(px, py)
        }
        p.closePath()
      }
      let idx = 0
      for (let row = -1, y = 0; y < h + R * 2; row++, y = row * R * 1.5) {
        for (let col = -1; col * hw < w + hw; col++) {
          const x = col * hw + (row % 2 ? hw / 2 : 0)
          idx++
          const q = (x / w) * 0.6 + (y / h) * 0.4
          const fw = Math.max(0, 1 - Math.abs(q - wave) / 0.08)
          const blink = hash(idx, 91) < 0.06 ? Math.max(0, Math.sin(m.t * (1 + hash(idx, 92) * 2) + idx)) : 0
          const e = Math.max(fw, blink * 0.8)
          hex(edge, x, y, R * 0.94)
          if (e > 0.05) hex(lit[Math.min(2, Math.floor(e * 3))], x, y, R * (0.8 + e * 0.12))
        }
      }
      c.strokeStyle = 'rgba(255,255,255,0.08)'
      c.lineWidth = Math.max(1, u * 0.1)
      c.stroke(edge)
      lit.forEach((p, i) => {
        c.fillStyle = rgba(acc, 0.12 + i * 0.14)
        c.fill(p)
        c.strokeStyle = rgba(acc, 0.35 + i * 0.25)
        c.stroke(p)
      })
      vignette(c, w, h, 0.5)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-rain-window',
    name: '雨夜车窗',
    cat: 'bg',
    sec: 10,
    build: 1,
    note: '雨夜隔着玻璃看城市：背后是失焦的暖色街灯光斑和冷色霓虹，前景玻璃上一道道斜雨丝落下，还有大小不一的水珠挂着、偶尔有一颗沿玻璃滑下拖出水痕。情绪类口播、深夜电台、失恋 / 治愈 / 独处主题的背景',
    params: [P.color('warm', '暖光色', '#F59E0B'), P.color('cold', '冷光色', '#38BDF8'), P.color('base', '底色', '#0A0D14'), P.num('rain', '雨量', 1, 0.3, 2, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const warm = m.col('warm', '#F59E0B')
      const cold = m.col('cold', '#38BDF8')
      const base = m.col('base', '#0A0D14')
      const rain = m.n('rain', 1)
      const S = Math.min(w, h)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, h, [shade(base, 0.1), base]))
      // 远处的失焦灯光
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 18; i++) {
        const x = hash(i, 101) * w
        const y = h * (0.35 + hash(i, 102) * 0.5)
        const r = S * (0.04 + hash(i, 103) * 0.07)
        const col = hash(i, 104) < 0.65 ? warm : cold
        const a = 0.3 + 0.1 * Math.sin(m.t * 0.8 + i)
        c.fillStyle = radial(c, x, y, 0, r, [rgba(col, a), rgba(col, a * 0.5), rgba(col, 0)])
        c.fillRect(x - r, y - r, r * 2, r * 2)
      }
      c.restore()
      // 斜雨丝
      const nRain = Math.round(140 * rain)
      const streak = new Path2D()
      for (let i = 0; i < nRain; i++) {
        const len = h * (0.04 + hash(i, 105) * 0.06)
        const y = fract(hash(i, 106) + m.t * (0.9 + hash(i, 107) * 0.6)) * (h + len) - len
        const x = hash(i, 108) * (w + h * 0.2) - y * 0.18
        streak.moveTo(x, y)
        streak.lineTo(x - len * 0.18, y + len)
      }
      c.strokeStyle = 'rgba(200,220,255,0.18)'
      c.lineWidth = Math.max(1, u * 0.08)
      c.stroke(streak)
      // 玻璃上的水珠：亮边 + 暗心
      const drops = new Path2D()
      const rims = new Path2D()
      for (let i = 0; i < 70; i++) {
        const r = u * (0.25 + hash(i, 109) * 0.9)
        let x = hash(i, 110) * w
        let y = hash(i, 111) * h
        // 少数水珠在下滑
        if (hash(i, 112) < 0.12) {
          const q = fract(m.t * 0.12 + hash(i, 113))
          y = q * h * 1.1
          x += Math.sin(q * 12 + i) * u
        }
        drops.moveTo(x + r, y)
        drops.arc(x, y, r, 0, TAU)
        rims.moveTo(x + r * 0.9, y - r * 0.2)
        rims.arc(x, y, r * 0.9, -0.3, Math.PI * 0.9)
      }
      c.fillStyle = 'rgba(10,14,24,0.35)'
      c.fill(drops)
      c.strokeStyle = 'rgba(255,255,255,0.35)'
      c.lineWidth = Math.max(1, u * 0.1)
      c.stroke(rims)
      vignette(c, w, h, 0.55)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-snowfall',
    name: '冬夜落雪',
    cat: 'bg',
    sec: 10,
    build: 1,
    note: '冬夜落雪：深蓝渐变夜空，三层景深的雪花——远处细小密集、慢慢飘，中景正常，近处几片大而虚的雪花划过镜头；雪花随风左右摇摆，底部一层积雪的柔光。冬季、圣诞、新年、节气（小雪大雪）、温情口播背景',
    params: [P.color('sky', '夜空色', '#0B1736'), P.color('snow', '雪色', '#F8FAFC'), P.num('wind', '风力', 1, 0, 3, 0.1), P.num('dense', '雪量', 1, 0.3, 2, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const sky = m.col('sky', '#0B1736')
      const snow = m.col('snow', '#F8FAFC')
      const wind = m.n('wind', 1)
      const dense = m.n('dense', 1)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, h, [shade(sky, -0.4), sky, mixColor(sky, '#64748B', 0.35)]))
      c.fillStyle = radial(c, w * 0.75, h * 0.15, 0, Math.min(w, h) * 0.5, ['rgba(226,232,240,0.18)', 'rgba(226,232,240,0)'])
      c.fillRect(0, 0, w, h)
      const layers: Array<[number, number, number, number]> = [
        [Math.round(280 * dense), 0.12, 0.05, 0.5],
        [Math.round(120 * dense), 0.26, 0.09, 0.8],
        [Math.round(9 * dense), 1.6, 0.16, 0.45]
      ]
      layers.forEach(([n, size, sp, a], li) => {
        const p = new Path2D()
        for (let i = 0; i < n; i++) {
          const seed = i + li * 1000
          const r = u * size * (0.6 + hash(seed, 121) * 0.8)
          const y = fract(hash(seed, 122) + m.t * sp * (0.7 + hash(seed, 123) * 0.6)) * (h + r * 4) - r * 2
          const x = fract(hash(seed, 124) + (m.t * sp * 0.3 * wind)) * (w + r * 4) - r * 2 + Math.sin(m.t * (0.5 + hash(seed, 125)) + i) * u * (1 + li)
          if (li === 2) {
            // 近处的大雪花是虚的：柔边圆
            c.fillStyle = radial(c, x, y, 0, r, [rgba(snow, a), rgba(snow, a * 0.4), rgba(snow, 0)])
            c.fillRect(x - r, y - r, r * 2, r * 2)
            continue
          }
          p.moveTo(x + r, y)
          p.arc(x, y, r, 0, TAU)
        }
        if (li < 2) {
          c.fillStyle = rgba(snow, a)
          c.fill(p)
        }
      })
      c.fillStyle = lin(c, 0, h * 0.82, 0, h, [rgba(snow, 0), rgba(snow, 0.22)])
      c.fillRect(0, h * 0.82, w, h * 0.18)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-cloud-sky',
    name: '云端天空',
    cat: 'bg',
    sec: 12,
    build: 1,
    note: '干净的蓝天白云：从天顶深蓝到地平线浅蓝的天空渐变，一团团由多个圆叠成的蓬松白云以不同速度从右往左飘（远处的小而慢、近处的大而快），云底带一点阴影，右上角有柔和的阳光晕。清新、旅行、梦想、儿童、天气类口播背景',
    params: [P.color('top', '天顶色', '#2563EB'), P.color('bottom', '地平线色', '#BAE6FD'), P.num('drift', '飘动速度', 1, 0, 3, 0.1, '倍', 'anim'), P.flag('sun', '阳光', true)],
    draw(m) {
      const { c, w, h } = m
      const top = m.col('top', '#2563EB')
      const bot = m.col('bottom', '#BAE6FD')
      const sp = m.n('drift', 1)
      const S = Math.min(w, h)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, h, [top, mixColor(top, bot, 0.55), bot]))
      if (m.b('sun', true)) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, w * 0.85, h * 0.12, S * 0.5, '#FFF7D6', 0.5)
        c.restore()
      }
      const cloud = (x: number, y: number, s: number, a: number): void => {
        const puffs: Array<[number, number, number]> = [
          [-0.9, 0.1, 0.45],
          [-0.45, -0.18, 0.6],
          [0.1, -0.32, 0.72],
          [0.62, -0.12, 0.55],
          [1.0, 0.12, 0.4],
          [0.1, 0.12, 0.6]
        ]
        const p = new Path2D()
        puffs.forEach(([px, py, pr]) => {
          p.moveTo(x + px * s + pr * s, y + py * s)
          p.arc(x + px * s, y + py * s, pr * s, 0, TAU)
        })
        c.fillStyle = `rgba(148,163,184,${0.35 * a})`
        c.save()
        c.translate(0, s * 0.12)
        c.fill(p)
        c.restore()
        c.fillStyle = lin(c, 0, y - s * 0.9, 0, y + s * 0.5, [`rgba(255,255,255,${a})`, `rgba(241,245,249,${a})`])
        c.fill(p)
      }
      for (let i = 0; i < 9; i++) {
        const depth = hash(i, 131)
        const s = S * (0.06 + depth * 0.1)
        const x = (1 - fract(hash(i, 132) + m.t * sp * (0.01 + depth * 0.025))) * (w + s * 5) - s * 2.5
        const y = h * (0.12 + hash(i, 133) * 0.6)
        cloud(x, y, s, 0.75 + depth * 0.25)
      }
      c.restore()
    }
  }),

  motion({
    id: 'bgd-ink-mountains',
    name: '水墨远山',
    cat: 'bg',
    sec: 12,
    build: 1.6,
    note: '国风水墨：宣纸色底上四五层远近不同的山峦剪影，由淡到浓层层叠出，山脚之间横着几缕缓慢流动的白雾，天上一轮淡朱红的日头，偶尔飞过两三只小鸟。国学、诗词、历史、中式美学、东方文化口播背景',
    params: [P.color('paper', '纸色', '#F3EDE0'), P.color('ink', '墨色', '#1F2A2E'), P.color('sun', '日色', '#C2410C'), P.flag('birds', '飞鸟', true)],
    draw(m) {
      const { c, w, h, u } = m
      const paperC = m.col('paper', '#F3EDE0')
      const ink = m.col('ink', '#1F2A2E')
      const sun = m.col('sun', '#C2410C')
      const S = Math.min(w, h)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, h, [shade(paperC, 0.04), paperC, shade(paperC, -0.05)]))
      c.beginPath()
      c.arc(w * 0.72, h * 0.26, S * 0.08, 0, TAU)
      c.fillStyle = rgba(sun, 0.75)
      c.fill()
      const n = 5
      for (let i = 0; i < n; i++) {
        const q = i / (n - 1)
        const k = m.k(0.1 + i * 0.22, 0.9, E.out2)
        if (k <= 0) continue
        const base = h * (0.5 + q * 0.12)
        const amp = h * (0.18 - q * 0.05)
        const col = mixColor(paperC, ink, 0.18 + q * 0.7)
        const p = new Path2D()
        p.moveTo(0, h)
        for (let x = 0; x <= w + 6; x += 6) {
          const xx = x / w
          const ridge = Math.sin(xx * (3 + i) + i * 2.1) * 0.5 + Math.sin(xx * (7 + i * 2) + i) * 0.25 + Math.sin(xx * (17 + i) + i * 4) * 0.08
          p.lineTo(x, base - amp * (0.55 + ridge * 0.6))
        }
        p.lineTo(w, h)
        p.closePath()
        c.save()
        c.globalAlpha *= k
        c.fillStyle = lin(c, 0, base - amp, 0, h, [col, rgba(col, 0.55), rgba(col, 0.1)])
        c.fill(p)
        c.restore()
        // 雾
        if (i < n - 1) {
          const fy = base + h * 0.03
          const fx = fract(m.t * (0.01 + q * 0.01) + i * 0.3) * w * 1.5 - w * 0.25
          c.fillStyle = radial(c, fx, fy, 0, w * 0.4, [rgba(paperC, 0.75), rgba(paperC, 0)])
          c.save()
          c.translate(fx, fy)
          c.scale(1, 0.12)
          c.translate(-fx, -fy)
          c.fillRect(fx - w * 0.4, fy - w * 0.4, w * 0.8, w * 0.8)
          c.restore()
        }
      }
      if (m.b('birds', true)) {
        c.strokeStyle = rgba(ink, 0.7)
        c.lineWidth = Math.max(1.2, u * 0.18)
        c.lineCap = 'round'
        c.beginPath()
        for (let i = 0; i < 3; i++) {
          const q = fract(m.t * 0.03 + i * 0.07)
          const bx = w * (1.05 - q * 1.2) + i * u * 4
          const by = h * (0.2 + i * 0.04) + Math.sin(m.t + i) * u
          const f = Math.sin(m.t * 6 + i * 2) * u * 0.5
          const s = u * 1.5
          // 两道向上拱的翅膀（「︵︵」），翅尖随扇动上下
          c.moveTo(bx - s, by + f)
          c.quadraticCurveTo(bx - s * 0.5, by - s * 0.55 - f, bx, by)
          c.quadraticCurveTo(bx + s * 0.5, by - s * 0.55 - f, bx + s, by + f)
        }
        c.stroke()
        c.lineCap = 'butt'
      }
      c.restore()
    }
  }),

  motion({
    id: 'bgd-checker-y2k',
    name: 'Y2K 棋盘格',
    cat: 'bg',
    sec: 10,
    build: 0.8,
    note: 'Y2K / 千禧潮流风：一张略带透视和波浪起伏的黑白（可换色）棋盘格地面一直向斜下方滚动，上方叠一层彩虹渐变光泽，几颗四芒星闪光点缀。潮流穿搭、音乐、年轻向综艺、复古数码口播背景',
    params: [P.color('c1', '格子色 1', '#F5F3FF'), P.color('c2', '格子色 2', '#7C3AED'), P.num('cell', '格子大小', 9, 4, 16, 0.5), P.flag('shine', '彩虹光泽', true)],
    draw(m) {
      const { c, w, h, u } = m
      const c1 = m.col('c1', '#F5F3FF')
      const c2 = m.col('c2', '#7C3AED')
      const cs = u * clamp(m.n('cell', 9), 4, 16)
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, c1)
      const off = fract(m.t * 0.15) * cs * 2
      const p = new Path2D()
      const cols = Math.ceil(w / cs) + 4
      const rows = Math.ceil(h / cs) + 4
      for (let j = -2; j < rows; j++) {
        for (let i = -2; i < cols; i++) {
          if ((i + j) % 2 !== 0) continue
          const x0 = i * cs + off
          const y0 = j * cs + off
          // 每个角各自按波浪偏移，拼出起伏的棋盘
          const wv = (x: number, y: number): [number, number] => [x + Math.sin(y / h * 4 + m.t * 0.8) * cs * 0.35, y + Math.sin(x / w * 5 + m.t * 0.6) * cs * 0.35]
          const a = wv(x0, y0)
          const b = wv(x0 + cs, y0)
          const d = wv(x0 + cs, y0 + cs)
          const e = wv(x0, y0 + cs)
          p.moveTo(a[0], a[1])
          p.lineTo(b[0], b[1])
          p.lineTo(d[0], d[1])
          p.lineTo(e[0], e[1])
          p.closePath()
        }
      }
      c.fillStyle = c2
      c.fill(p)
      if (m.b('shine', true)) {
        c.save()
        c.globalCompositeOperation = 'soft-light'
        c.fillStyle = lin(c, 0, 0, w, h, ['#F472B6', '#FDE68A', '#6EE7B7', '#93C5FD', '#C4B5FD'])
        c.fillRect(0, 0, w, h)
        c.restore()
      }
      // 四芒星
      c.beginPath()
      for (let i = 0; i < 7; i++) {
        const x = hash(i, 141) * w
        const y = hash(i, 142) * h
        const s = u * (1.5 + hash(i, 143) * 2.5) * (0.5 + 0.5 * Math.abs(Math.sin(m.t * 1.5 + i)))
        c.moveTo(x, y - s)
        c.quadraticCurveTo(x, y, x + s, y)
        c.quadraticCurveTo(x, y, x, y + s)
        c.quadraticCurveTo(x, y, x - s, y)
        c.quadraticCurveTo(x, y, x, y - s)
      }
      c.fillStyle = '#FFFFFF'
      c.fill()
      c.restore()
    }
  })
]

const BG_C: MotionAssetDef[] = [
  motion({
    id: 'bgd-light-tunnel',
    name: '光速隧道',
    cat: 'bg',
    sec: 10,
    build: 0.8,
    note: '一条由圆角矩形霓虹框组成的隧道，一圈圈框从中心远处向镜头扑面而来、越近越大越亮，颜色沿隧道从强调色渐变到副色，四条透视棱线连到中心消失点。开场、转场、游戏、电竞、快节奏盘点类口播背景',
    params: [P.color('c1', '主色', '#22D3EE'), P.color('c2', '副色', '#E879F9'), P.color('base', '底色', '#05030F'), P.num('rush', '速度', 1, 0.2, 3, 0.1, '倍', 'anim')],
    draw(m) {
      const { c, w, h, u } = m
      const c1 = m.col('c1', '#22D3EE')
      const c2 = m.col('c2', '#E879F9')
      const base = m.col('base', '#05030F')
      const sp = m.n('rush', 1)
      const cx = w / 2
      const cy = h / 2
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, base)
      c.strokeStyle = 'rgba(255,255,255,0.08)'
      c.lineWidth = 1
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(cx, cy)
      c.moveTo(w, 0)
      c.lineTo(cx, cy)
      c.moveTo(0, h)
      c.lineTo(cx, cy)
      c.moveTo(w, h)
      c.lineTo(cx, cy)
      c.stroke()
      c.save()
      c.globalCompositeOperation = 'lighter'
      const n = 18
      for (let i = 0; i < n; i++) {
        const z = fract(i / n + m.t * 0.18 * sp)
        const s = Math.pow(z, 2.6) * 1.15
        if (s < 0.01) continue
        const rw = w * s
        const rh = h * s
        const col = mixColor(c2, c1, z)
        const a = Math.min(1, z * 1.6) * (1 - Math.max(0, z - 0.9) * 10)
        c.strokeStyle = rgba(col, 0.15 * a)
        c.lineWidth = Math.max(2, u * 1.6 * s)
        c.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh)
        c.strokeStyle = rgba(col, 0.8 * a)
        c.lineWidth = Math.max(1, u * 0.35 * s)
        c.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh)
      }
      glow(c, cx, cy, Math.min(w, h) * 0.18, c2, 0.4)
      c.restore()
      c.restore()
    }
  }),

  motion({
    id: 'bgd-film-grain',
    name: '胶片暗场',
    cat: 'bg',
    sec: 10,
    build: 0.6,
    note: '老电影放映的暗场：暖棕黑的底，强烈的暗角，随帧跳动的胶片颗粒、偶尔闪过的竖向划痕和灰尘斑点，画面亮度像放映机一样轻微闪烁，左右边缘若隐若现的齿孔。纪录片、怀旧、回忆、悬疑、电影解说的背景',
    params: [P.color('base', '底色', '#2A2118'), P.num('grain', '颗粒强度', 1, 0.2, 2, 0.1), P.flag('holes', '胶片齿孔', true)],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#2A2118')
      const gs = m.n('grain', 1)
      const fr = Math.floor(m.t * 18)
      c.save()
      m.alpha(m.k(0, 0.6, E.out2))
      const fl = 0.04 * Math.sin(m.t * 31) + 0.03 * Math.sin(m.t * 47)
      full(c, w, h, radial(c, w / 2, h / 2, 0, Math.hypot(w, h) * 0.55, [shade(base, 0.35 + fl), base, shade(base, -0.7)]))
      const dk = new Path2D()
      const lt = new Path2D()
      const N = Math.round(1200 * gs)
      for (let i = 0; i < N; i++) {
        const x = hash(i, 151 + (fr % 7)) * w
        const y = hash(i, 157 + (fr % 7)) * h
        const s = Math.max(1, u * 0.12 * (0.5 + hash(i, 163)))
          ; (i % 2 ? dk : lt).rect(x, y, s, s)
      }
      c.fillStyle = 'rgba(0,0,0,0.25)'
      c.fill(dk)
      c.fillStyle = 'rgba(255,235,200,0.08)'
      c.fill(lt)
      // 划痕 + 灰尘（每隔几帧换一次）
      const sc = Math.floor(m.t * 3)
      c.strokeStyle = 'rgba(255,240,215,0.22)'
      c.lineWidth = Math.max(1, u * 0.08)
      c.beginPath()
      for (let i = 0; i < 2; i++) {
        if (hash(sc * 5 + i, 167) < 0.4) continue
        const x = hash(sc * 5 + i, 168) * w
        c.moveTo(x, 0)
        c.lineTo(x + (hash(sc, 169) - 0.5) * u * 3, h)
      }
      c.stroke()
      c.fillStyle = 'rgba(10,6,2,0.55)'
      c.beginPath()
      for (let i = 0; i < 4; i++) {
        const x = hash(fr * 3 + i, 171) * w
        const y = hash(fr * 3 + i, 172) * h
        const r = u * (0.2 + hash(fr + i, 173) * 0.6)
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fill()
      if (m.b('holes', true)) {
        const hh = u * 2.2
        const gap = u * 5
        const off = fract(m.t * 1.2) * gap
        c.fillStyle = 'rgba(0,0,0,0.55)'
        c.fillRect(0, 0, u * 4, h)
        c.fillRect(w - u * 4, 0, u * 4, h)
        c.fillStyle = 'rgba(255,240,215,0.12)'
        for (let y = -gap + off; y < h; y += gap) {
          c.fillRect(u * 1.1, y, u * 1.8, hh)
          c.fillRect(w - u * 2.9, y, u * 1.8, hh)
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'bgd-liquid-ribbons',
    name: '液态丝带',
    cat: 'bg',
    sec: 12,
    build: 1,
    note: '两色渐变底的角度缓慢旋转，上面三条宽大的半透明液态丝带横贯画面，边缘是平滑的正弦曲线，彼此交叠处颜色更亮，像丝绸在水里慢慢摆动。品牌宣传、美妆、时尚、音乐、情感类口播背景，比纯色高级又不花',
    params: [P.color('c1', '颜色 1', '#1E1B4B'), P.color('c2', '颜色 2', '#BE185D'), P.color('ribbon', '丝带色', '#F9A8D4'), P.num('sway', '摆动速度', 1, 0.2, 3, 0.1, '倍', 'anim')],
    draw(m) {
      const { c, w, h } = m
      const c1 = m.col('c1', '#1E1B4B')
      const c2 = m.col('c2', '#BE185D')
      const rc = m.col('ribbon', '#F9A8D4')
      const t = m.t * m.n('sway', 1)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      const a = t * 0.05
      const R = Math.hypot(w, h) / 2
      full(c, w, h, lin(c, w / 2 - Math.cos(a) * R, h / 2 - Math.sin(a) * R, w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R, [c1, mixColor(c1, c2, 0.5), c2]))
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 3; i++) {
        const mid = h * (0.32 + i * 0.18)
        const thick = h * (0.12 + i * 0.04)
        const p = new Path2D()
        const edge = (x: number, side: number): number =>
          mid + side * thick * (0.5 + 0.35 * Math.sin(x / w * 3 + t * 0.4 + i * 2)) + Math.sin(x / w * (2 + i) * Math.PI + t * (0.3 + i * 0.1) + i) * h * 0.08
        p.moveTo(0, edge(0, -1))
        for (let x = 0; x <= w + 10; x += 10) p.lineTo(x, edge(x, -1))
        for (let x = w + 10; x >= 0; x -= 10) p.lineTo(x, edge(x, 1))
        p.closePath()
        c.fillStyle = lin(c, 0, mid - thick, 0, mid + thick, [rgba(rc, 0), rgba(rc, 0.16), rgba(rc, 0.05)])
        c.fill(p)
        c.strokeStyle = rgba(rc, 0.18)
        c.lineWidth = Math.max(1, h * 0.002)
        c.stroke(p)
      }
      c.restore()
      vignette(c, w, h, 0.35)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-flow-field',
    name: '流场线条',
    cat: 'bg',
    sec: 12,
    build: 1.2,
    note: '生成艺术风格的流场：上百条细线顺着一张缓慢变化的「风场」弯曲流动，像风吹过麦田或磁感线，线条从深到浅分三层叠出层次，整体缓缓漂移。AI、算法、艺术、设计、「思维」类口播背景，安静又有质感',
    params: [P.color('base', '底色', '#0C0A09'), P.color('c1', '线条色 1', '#FDBA74'), P.color('c2', '线条色 2', '#FB7185'), P.num('count', '线条数量', 140, 60, 260, 10)],
    draw(m) {
      const { c, w, h, u } = m
      const base = m.col('base', '#0C0A09')
      const c1 = m.col('c1', '#FDBA74')
      const c2 = m.col('c2', '#FB7185')
      const n = Math.round(clamp(m.n('count', 140), 60, 260))
      const S = Math.min(w, h)
      const t = m.t * 0.08
      const ang = (x: number, y: number): number => Math.sin(x / S * 2.2 + t) * 1.6 + Math.cos(y / S * 2.8 - t * 1.3) * 1.2 + Math.sin((x + y) / S * 1.1 + t * 0.7)
      c.save()
      m.alpha(m.k(0, 1.2, E.out2))
      full(c, w, h, base)
      const paths = [new Path2D(), new Path2D(), new Path2D()]
      const step = S * 0.012
      const steps = 34
      const grow = m.k(0, 1.2, E.out2)
      for (let i = 0; i < n; i++) {
        let x = hash(i, 181) * w
        let y = hash(i, 182) * h
        const p = paths[i % 3]
        p.moveTo(x, y)
        const len = Math.round(steps * grow)
        for (let s = 0; s < len; s++) {
          const a = ang(x, y)
          x += Math.cos(a) * step
          y += Math.sin(a) * step
          p.lineTo(x, y)
        }
      }
      c.lineCap = 'round'
      paths.forEach((p, i) => {
        c.strokeStyle = rgba(mixColor(c1, c2, i / 2), 0.18 + i * 0.16)
        c.lineWidth = Math.max(1, u * (0.08 + i * 0.06))
        c.stroke(p)
      })
      c.lineCap = 'butt'
      vignette(c, w, h, 0.55)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-stage-lights',
    name: '舞台追光',
    cat: 'bg',
    sec: 10,
    build: 1,
    note: '演唱会 / 颁奖典礼的舞台：漆黑背景，顶部四盏灯打下锥形光柱并左右来回摇摆，光柱里飘着细小的尘埃颗粒，地面有光柱落下的椭圆光斑和一层薄烟。颁奖、揭晓、才艺展示、「隆重登场」类口播背景',
    params: [P.color('c1', '光色 1', '#FDE68A'), P.color('c2', '光色 2', '#A5B4FC'), P.color('base', '底色', '#07060B'), P.num('swing', '摇摆幅度', 1, 0, 2, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const c1 = m.col('c1', '#FDE68A')
      const c2 = m.col('c2', '#A5B4FC')
      const base = m.col('base', '#07060B')
      const sw = m.n('swing', 1)
      const fy = h * 0.86
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, h, [base, shade(base, 0.12), base]))
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 4; i++) {
        const sx = w * (0.15 + i * 0.233)
        const sy = -h * 0.02
        const col = i % 2 ? c2 : c1
        const a = Math.sin(m.t * (0.5 + i * 0.13) + i * 1.7) * 0.35 * sw
        const tx = sx + Math.tan(a) * (fy - sy)
        const spread = w * 0.09
        const p = new Path2D()
        p.moveTo(sx - u * 1, sy)
        p.lineTo(sx + u * 1, sy)
        p.lineTo(tx + spread, fy)
        p.lineTo(tx - spread, fy)
        p.closePath()
        c.fillStyle = lin(c, sx, sy, tx, fy, [rgba(col, 0.45), rgba(col, 0.12), rgba(col, 0.04)])
        c.fill(p)
        c.save()
        c.translate(tx, fy)
        c.scale(1, 0.22)
        c.fillStyle = radial(c, 0, 0, 0, spread * 1.3, [rgba(col, 0.5), rgba(col, 0)])
        c.fillRect(-spread * 1.3, -spread * 1.3, spread * 2.6, spread * 2.6)
        c.restore()
        // 光柱里的尘埃
        c.save()
        c.clip(p)
        c.beginPath()
        for (let k = 0; k < 40; k++) {
          const q = fract(hash(k + i * 50, 191) + m.t * 0.03)
          const px = lerp(sx, tx, q) + (hash(k + i * 50, 192) - 0.5) * spread * 2 * q
          const py = lerp(sy, fy, q) + Math.sin(m.t + k) * u
          const r = u * 0.12
          c.moveTo(px + r, py)
          c.arc(px, py, r, 0, TAU)
        }
        c.fillStyle = rgba(col, 0.5)
        c.fill()
        c.restore()
        dot(c, sx, sy + u, u * 1.4, rgba(col, 0.9))
      }
      c.restore()
      c.fillStyle = lin(c, 0, fy - h * 0.12, 0, h, ['rgba(180,180,200,0)', 'rgba(180,180,200,0.1)', 'rgba(0,0,0,0.6)'])
      c.fillRect(0, fy - h * 0.12, w, h - fy + h * 0.12)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-iso-cubes',
    name: '等距立方体',
    cat: 'bg',
    sec: 10,
    build: 1.2,
    note: '等距视角（Isometric）的立方体阵列：一块块三面不同明度的方块铺满画面，一道波浪从一角推过去，方块随之起落、高低错落，顶面跟着波峰微微变亮。产品、建筑、数据、区块链、「搭建」类口播背景',
    params: [P.color('top', '顶面色', '#E0E7FF'), P.color('side', '侧面色', '#6366F1'), P.color('base', '底色', '#0F0F23'), P.num('size', '方块大小', 6, 3, 12, 0.5)],
    draw(m) {
      const { c, w, h, u } = m
      const topC = m.col('top', '#E0E7FF')
      const side = m.col('side', '#6366F1')
      const base = m.col('base', '#0F0F23')
      const s = u * clamp(m.n('size', 6), 3, 12)
      const dx = s * Math.cos(Math.PI / 6)
      const dy = s * 0.5
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, base)
      // 经典「立方体拼花」排布：横向间距 2dx，纵向每行 dy + s，隔行错开 dx；从上往下逐行画（画家顺序）
      const cols = Math.ceil(w / (dx * 2)) + 2
      const rowStep = dy + s
      const rows = Math.ceil(h / rowStep) + 3
      const kIn = m.k(0, 1.2, E.out2)
      const topCols = [0, 1, 2].map((i) => mixColor(mixColor(side, topC, 0.55), topC, i / 2))
      for (let r = -2; r < rows; r++) {
        const tops = [new Path2D(), new Path2D(), new Path2D()]
        const lefts = new Path2D()
        const rights = new Path2D()
        for (let q = -1; q < cols; q++) {
          const cx = q * dx * 2 + (((r % 2) + 2) % 2 ? dx : 0)
          const cyBase = r * rowStep
          const wave = Math.sin((cx / w) * 4 + (cyBase / h) * 3 - m.t * 1.2)
          const lift = (0.5 + 0.5 * wave) * s * 0.45 * kIn
          const cy = cyBase - lift
          const T = tops[Math.min(2, Math.floor((0.5 + 0.5 * wave) * 3))]
          T.moveTo(cx, cy - dy)
          T.lineTo(cx + dx, cy)
          T.lineTo(cx, cy + dy)
          T.lineTo(cx - dx, cy)
          T.closePath()
          const hh = s + lift
          lefts.moveTo(cx - dx, cy)
          lefts.lineTo(cx, cy + dy)
          lefts.lineTo(cx, cy + dy + hh)
          lefts.lineTo(cx - dx, cy + hh)
          lefts.closePath()
          rights.moveTo(cx + dx, cy)
          rights.lineTo(cx, cy + dy)
          rights.lineTo(cx, cy + dy + hh)
          rights.lineTo(cx + dx, cy + hh)
          rights.closePath()
        }
        c.fillStyle = shade(side, -0.4)
        c.fill(lefts)
        c.fillStyle = side
        c.fill(rights)
        tops.forEach((p, i) => {
          c.fillStyle = topCols[i]
          c.fill(p)
        })
      }
      vignette(c, w, h, 0.45)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-pool-caustics',
    name: '泳池焦散',
    cat: 'bg',
    sec: 10,
    build: 0.8,
    note: '阳光透过水面打在泳池底的焦散光纹：青绿色水底上一张不断扭动的亮色网状光线，叠加两层不同速度的波纹，还有水面反射的白色碎光一闪一闪。夏日、度假、清凉饮品、游泳、治愈类口播背景',
    params: [P.color('water', '水色', '#0891B2'), P.color('deep', '深处色', '#164E63'), P.color('light', '光纹色', '#CFFAFE')],
    draw(m) {
      const { c, w, h, u } = m
      const water = m.col('water', '#0891B2')
      const deep = m.col('deep', '#164E63')
      const lc = m.col('light', '#CFFAFE')
      const S = Math.min(w, h)
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, lin(c, 0, 0, w * 0.3, h, [water, deep]))
      // 焦散：两组扭曲的横线 + 竖线交织成网
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let layer2 = 0; layer2 < 2; layer2++) {
        const sp = layer2 ? -0.35 : 0.5
        const g = S * (layer2 ? 0.075 : 0.11)
        const p = new Path2D()
        for (let y = -g; y < h + g; y += g) {
          p.moveTo(0, y)
          for (let x = 0; x <= w + 12; x += 12) {
            p.lineTo(x, y + Math.sin(x / S * 9 + m.t * sp * 2 + y * 0.02) * g * 0.35 + Math.sin(x / S * 17 - m.t * sp * 3) * g * 0.12)
          }
        }
        for (let x = -g; x < w + g; x += g) {
          p.moveTo(x, 0)
          for (let y = 0; y <= h + 12; y += 12) {
            p.lineTo(x + Math.sin(y / S * 8 - m.t * sp * 2.2 + x * 0.02) * g * 0.35 + Math.sin(y / S * 15 + m.t * sp * 2.7) * g * 0.12, y)
          }
        }
        c.strokeStyle = rgba(lc, layer2 ? 0.1 : 0.16)
        c.lineWidth = Math.max(1.5, u * (layer2 ? 0.35 : 0.55))
        c.lineJoin = 'round'
        c.stroke(p)
      }
      // 碎光
      c.beginPath()
      for (let i = 0; i < 40; i++) {
        const a = Math.max(0, Math.sin(m.t * (2 + hash(i, 201) * 3) + i * 1.3))
        if (a < 0.6) continue
        const x = hash(i, 202) * w
        const y = hash(i, 203) * h
        const r = u * 0.35 * a
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.8)'
      c.fill()
      c.restore()
      vignette(c, w, h, 0.35, '8,47,73')
      c.restore()
    }
  }),

  motion({
    id: 'bgd-crt-screen',
    name: 'CRT 显像管',
    cat: 'bg',
    sec: 10,
    build: 0.6,
    note: '老式显像管电视屏：微微鼓起的屏幕暗角，满屏细密的横向扫描线，一条更亮的刷新带从上往下滚过，画面带轻微的 RGB 色边和随机的雪花噪点闪烁，屏幕中央一点泛绿的荧光余晖。复古游戏、老节目、科技怀旧、监控 / 信号类口播背景',
    params: [P.color('phos', '荧光色', '#22C55E'), P.color('base', '底色', '#04130A'), P.num('noise', '雪花强度', 1, 0, 2, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const ph = m.col('phos', '#22C55E')
      const base = m.col('base', '#04130A')
      const nz = m.n('noise', 1)
      c.save()
      m.alpha(m.k(0, 0.6, E.out2))
      full(c, w, h, radial(c, w / 2, h / 2, 0, Math.hypot(w, h) * 0.55, [mixColor(base, ph, 0.42), mixColor(base, ph, 0.12), '#000000']))
      // 测试图：中心十字 + 同心圆 + 右上角频道 OSD
      const S = Math.min(w, h)
      c.strokeStyle = rgba(ph, 0.22)
      c.lineWidth = Math.max(1, u * 0.2)
      c.beginPath()
      c.arc(w / 2, h / 2, S * 0.3, 0, TAU)
      c.moveTo(w / 2 + S * 0.15, h / 2)
      c.arc(w / 2, h / 2, S * 0.15, 0, TAU)
      c.moveTo(w / 2 - S * 0.4, h / 2)
      c.lineTo(w / 2 + S * 0.4, h / 2)
      c.moveTo(w / 2, h / 2 - S * 0.4)
      c.lineTo(w / 2, h / 2 + S * 0.4)
      c.stroke()
      if (fract(m.t / 2) < 0.75) text(c, 'CH 03', w - u * 6, u * 7, { size: u * 4, weight: 800, fam: 'mono', color: rgba(ph, 0.7), align: 'right' })
      text(c, '▶ PLAY', u * 6, u * 7, { size: u * 3, weight: 800, fam: 'mono', color: rgba(ph, 0.55), align: 'left' })
      // 扫描线
      const sl = Math.max(2, u * 0.5)
      c.fillStyle = 'rgba(0,0,0,0.4)'
      for (let y = 0; y < h; y += sl) c.fillRect(0, y, w, sl * 0.45)
      // 刷新带
      const by = fract(m.t * 0.22) * (h * 1.3) - h * 0.15
      c.fillStyle = lin(c, 0, by - h * 0.12, 0, by, [rgba(ph, 0), rgba(ph, 0.18), rgba(ph, 0.04)])
      c.fillRect(0, by - h * 0.12, w, h * 0.12)
      // 雪花
      if (nz > 0) {
        const fr = Math.floor(m.t * 24)
        c.beginPath()
        for (let i = 0; i < Math.round(900 * nz); i++) c.rect(hash(i, 211 + (fr % 9)) * w, hash(i, 223 + (fr % 9)) * h, Math.max(1, u * 0.14), Math.max(1, u * 0.1))
        c.fillStyle = 'rgba(220,255,230,0.09)'
        c.fill()
      }
      // RGB 色边：屏幕边缘的红蓝细框
      c.lineWidth = Math.max(1, u * 0.25)
      c.strokeStyle = 'rgba(255,60,60,0.12)'
      c.strokeRect(u * 2.2, u * 2, w - u * 4.4, h - u * 4)
      c.strokeStyle = 'rgba(60,120,255,0.12)'
      c.strokeRect(u * 1.8, u * 2.3, w - u * 3.6, h - u * 4.6)
      // 鼓起的玻璃：四角压暗 + 左上高光
      vignette(c, w, h, 0.75)
      c.fillStyle = radial(c, w * 0.25, h * 0.2, 0, Math.min(w, h) * 0.5, ['rgba(255,255,255,0.06)', 'rgba(255,255,255,0)'])
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-grid-paper',
    name: '方格笔记纸',
    cat: 'bg',
    sec: 10,
    build: 0.8,
    note: '摊在桌上的方格笔记纸：米白纸面带细微纤维纹理，淡蓝方格 + 每五格一条稍深的线，左侧一道红色页边线和一排活页孔，角落有一圈咖啡杯印和一小段铅笔涂鸦，光线从一侧斜照过来。学习方法、干货笔记、手账、规划类口播背景，方便叠手写字和贴纸',
    params: [P.color('paper', '纸色', '#FBFAF5'), P.color('gridc', '格线色', '#93C5FD'), P.color('margin', '页边线色', '#F87171'), P.flag('stain', '咖啡渍', true)],
    draw(m) {
      const { c, w, h, u } = m
      const pc = m.col('paper', '#FBFAF5')
      const gc = m.col('gridc', '#93C5FD')
      const mc = m.col('margin', '#F87171')
      const g = u * 3.2
      c.save()
      m.alpha(m.k(0, 0.8, E.out2))
      full(c, w, h, lin(c, 0, 0, w, h, [shade(pc, 0.02), pc, shade(pc, -0.06)]))
      c.beginPath()
      for (let i = 0; i < 260; i++) {
        const x = hash(i, 231) * w
        const y = hash(i, 232) * h
        c.moveTo(x, y)
        c.lineTo(x + u * (0.6 + hash(i, 233) * 2), y + (hash(i, 234) - 0.5) * u * 0.4)
      }
      c.strokeStyle = 'rgba(120,100,70,0.06)'
      c.lineWidth = 1
      c.stroke()
      const thin = new Path2D()
      const bold = new Path2D()
      let k = 0
      for (let x = 0; x <= w; x += g, k++) {
        const p = k % 5 === 0 ? bold : thin
        p.moveTo(x, 0)
        p.lineTo(x, h)
      }
      k = 0
      for (let y = 0; y <= h; y += g, k++) {
        const p = k % 5 === 0 ? bold : thin
        p.moveTo(0, y)
        p.lineTo(w, y)
      }
      c.strokeStyle = rgba(gc, 0.35)
      c.lineWidth = 1
      c.stroke(thin)
      c.strokeStyle = rgba(gc, 0.6)
      c.lineWidth = Math.max(1, u * 0.14)
      c.stroke(bold)
      const mx = u * 11
      c.fillStyle = rgba(mc, 0.7)
      c.fillRect(mx, 0, Math.max(1.5, u * 0.2), h)
      c.beginPath()
      for (let y = u * 8; y < h; y += u * 14) {
        c.moveTo(u * 4.6 + u * 1.4, y)
        c.arc(u * 4.6, y, u * 1.4, 0, TAU)
      }
      c.fillStyle = 'rgba(30,30,30,0.18)'
      c.fill()
      if (m.b('stain', true)) {
        const sx = w * 0.82
        const sy = h * 0.78
        const R = Math.min(w, h) * 0.11
        c.beginPath()
        for (let s = 0; s <= 60; s++) {
          const a = (s / 60) * TAU
          const r = R * (1 + 0.015 * Math.sin(a * 3 + 1) + 0.008 * Math.sin(a * 5))
          const px = sx + Math.cos(a) * r
          const py = sy + Math.sin(a) * r
          if (s === 0) c.moveTo(px, py)
          else c.lineTo(px, py)
        }
        c.strokeStyle = 'rgba(146,94,48,0.28)'
        c.lineWidth = Math.max(2, u * 0.8)
        c.stroke()
        c.fillStyle = 'rgba(146,94,48,0.05)'
        c.fill()
      }
      // 铅笔涂鸦：一个箭头 + 星星
      const kd = m.k(0.4, 1.2, E.io2)
      if (kd > 0) {
        c.strokeStyle = 'rgba(55,55,60,0.45)'
        c.lineWidth = Math.max(1.5, u * 0.22)
        c.lineCap = 'round'
        c.beginPath()
        const ax = w * 0.78
        const ay = h * 0.16
        const pts: Array<[number, number]> = []
        for (let s = 0; s <= 20; s++) {
          const q = s / 20
          pts.push([ax + q * w * 0.12, ay + Math.sin(q * Math.PI) * -h * 0.05 + q * h * 0.05])
        }
        const nn = Math.max(1, Math.round(pts.length * kd))
        pts.slice(0, nn).forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)))
        if (kd >= 1) {
          const [ex, ey] = pts[pts.length - 1]
          c.moveTo(ex - u * 2, ey - u * 1.4)
          c.lineTo(ex, ey)
          c.lineTo(ex - u * 2.2, ey + u * 0.9)
        }
        c.stroke()
        c.lineCap = 'butt'
      }
      c.fillStyle = lin(c, 0, 0, w, 0, ['rgba(255,250,235,0.12)', 'rgba(0,0,0,0)', 'rgba(60,40,20,0.1)'])
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }),

  motion({
    id: 'bgd-city-night',
    name: '城市夜景天际线',
    cat: 'bg',
    sec: 12,
    build: 1.4,
    note: '城市夜景：深蓝到紫的夜空和几颗星，远中近三层高低错落的楼群剪影（远处偏蓝、近处更黑），窗户一格格亮着暖黄的灯并且不时有窗户开灯关灯，几栋楼顶亮着红色航空障碍灯在闪，地平线有一层城市光晕。都市、打工人、夜生活、城市 vlog 和创业类口播背景',
    params: [P.color('sky', '夜空色', '#1E1B4B'), P.color('win', '窗灯色', '#FCD34D'), P.color('haze', '城市光晕', '#F472B6'), P.num('lit', '亮灯比例', 0.35, 0.1, 0.8, 0.05)],
    draw(m) {
      const { c, w, h, u } = m
      const sky = m.col('sky', '#1E1B4B')
      const wc = m.col('win', '#FCD34D')
      const haze = m.col('haze', '#F472B6')
      const lit = clamp(m.n('lit', 0.35), 0.1, 0.8)
      c.save()
      m.alpha(m.k(0, 1, E.out2))
      full(c, w, h, lin(c, 0, 0, 0, h, [shade(sky, -0.6), sky, mixColor(sky, haze, 0.45)]))
      c.beginPath()
      for (let i = 0; i < 60; i++) {
        const x = hash(i, 241) * w
        const y = hash(i, 242) * h * 0.45
        const r = Math.max(0.5, u * 0.1 * hash(i, 243))
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.6)'
      c.fill()
      c.fillStyle = lin(c, 0, h * 0.55, 0, h, [rgba(haze, 0), rgba(haze, 0.28)])
      c.fillRect(0, h * 0.55, w, h * 0.45)
      const ground = h * 0.94
      for (let L = 0; L < 3; L++) {
        const q = L / 2
        const col = mixColor(mixColor(sky, '#334155', 0.4), '#05050A', 0.35 + q * 0.6)
        const winsOn = new Path2D()
        const body = new Path2D()
        const beacons: Array<[number, number]> = []
        let x = -u * 2 + hash(L, 244) * u * 4
        let b = 0
        while (x < w) {
          const bw = u * (5 + hash(b + L * 100, 245) * 9) * (1 + q * 0.4)
          const bh = h * (0.18 + hash(b + L * 100, 246) * 0.32) * (1 - q * 0.25)
          const top = ground - bh
          body.rect(x, top, bw, ground - top + 2)
          if (hash(b + L * 100, 247) < 0.3) beacons.push([x + bw / 2, top - u * 0.6])
          // 窗户（近两层才画）
          if (L > 0) {
            const ws = u * (0.9 + q * 0.3)
            for (let wy = top + ws * 1.4; wy < ground - ws; wy += ws * 1.8) {
              for (let wx = x + ws * 0.8; wx < x + bw - ws; wx += ws * 1.6) {
                const id = Math.floor(wx * 7 + wy * 13)
                const flip = Math.floor(m.t / (3 + hash(id, 248) * 6) + hash(id, 249) * 10)
                if (hash(id + flip, 250) < lit) winsOn.rect(wx, wy, ws * 0.8, ws)
              }
            }
          }
          x += bw + u * hash(b, 251) * 1.2
          b++
        }
        c.fillStyle = col
        c.fill(body)
        if (L > 0) {
          c.fillStyle = rgba(wc, 0.55 + q * 0.3)
          c.fill(winsOn)
        }
        if (L === 1) {
          c.fillStyle = Math.sin(m.t * 3) > 0 ? '#EF4444' : 'rgba(239,68,68,0.25)'
          c.beginPath()
          beacons.forEach(([bx, byy]) => {
            c.moveTo(bx + u * 0.4, byy)
            c.arc(bx, byy, u * 0.4, 0, TAU)
          })
          c.fill()
        }
      }
      c.fillStyle = '#030306'
      c.fillRect(0, ground, w, h - ground)
      c.restore()
    }
  })
  // C-NEXT
]

export const BG: MotionAssetDef[] = [...BG_A, ...BG_B, ...BG_C]
