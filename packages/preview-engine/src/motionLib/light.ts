/**
 * 元件 · 光效（lx-）：叠在画面上的光——漏光、镜头光晕、扫光、丁达尔、星芒、激光、闪电……
 * 绝大多数用 'lighter' 叠加（只加亮不遮挡），少数（聚光灯、窗影）用半透明暗色压暗周围。
 * 每个是独立设计；粒子按颜色合成一条路径，不做逐粒子 shadowBlur。参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import { E, P, TAU, clamp, fract, hash, lerp, lin, mixColor, motion, radial, rgba, type C } from './kit'

/** 在 lighter 模式下画一个径向柔光（比 glow 多一个内核亮度控制） */
function bloom(c: C, x: number, y: number, r: number, col: string, a: number, core = 0.35): void {
  if (a <= 0 || r <= 0) return
  c.fillStyle = radial(c, x, y, 0, r, [rgba(col, a), rgba(col, a * core), rgba(col, 0)])
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

/** 四芒星（中心细长十字），用来画闪光点 */
function starPath(p: Path2D, x: number, y: number, s: number, thin = 0.12): void {
  p.moveTo(x, y - s)
  p.quadraticCurveTo(x + s * thin, y - s * thin, x + s, y)
  p.quadraticCurveTo(x + s * thin, y + s * thin, x, y + s)
  p.quadraticCurveTo(x - s * thin, y + s * thin, x - s, y)
  p.quadraticCurveTo(x - s * thin, y - s * thin, x, y - s)
  p.closePath()
}

const LIGHT_A: MotionAssetDef[] = [
  motion({
    id: 'lx-light-leak',
    name: '胶片漏光',
    cat: 'light',
    sec: 6,
    build: 0.8,
    note: '胶片相机漏光：画面一侧边缘涌进几团橙红 / 琥珀色的暖光，像光从相机缝里渗进来，光团缓慢漂移、忽明忽暗，偶尔整体亮一下。vlog、回忆、婚礼、夏日、复古口播最常用的氛围光，叠在任何画面上都会变暖',
    params: [P.color('c1', '主光色', '#FF6B35'), P.color('c2', '副光色', '#FFD166'), P.pick('side', '漏光方向', 'left', [['left', '左侧'], ['right', '右侧'], ['top', '顶部'], ['corner', '左上角']]), P.num('power', '强度', 1, 0.2, 2, 0.1)],
    draw(m) {
      const { c, w, h } = m
      const c1 = m.col('c1', '#FF6B35')
      const c2 = m.col('c2', '#FFD166')
      const side = m.s('side', 'left')
      const pw = m.n('power', 1)
      const S = Math.max(w, h)
      const ka = m.k(0, 0.8, E.out2) * pw
      if (ka <= 0) return
      const anchor = (q: number): [number, number] =>
        side === 'right' ? [w * (1.02 - q * 0.12), h * (0.2 + q * 0.6)] : side === 'top' ? [w * (0.2 + q * 0.6), -h * 0.02 + q * h * 0.1] : side === 'corner' ? [w * q * 0.25, h * (0.25 - q * 0.2)] : [w * (-0.02 + q * 0.12), h * (0.2 + q * 0.6)]
      c.save()
      c.globalCompositeOperation = 'lighter'
      const surge = 0.7 + 0.3 * Math.sin(m.t * 0.9) + 0.25 * Math.max(0, Math.sin(m.t * 2.3 - 1)) ** 6
      for (let i = 0; i < 4; i++) {
        const q = fract(hash(i, 1) + m.t * 0.05 * (i % 2 ? 1 : -1))
        const [x, y] = anchor(q)
        const col = mixColor(c1, c2, hash(i, 2))
        const r = S * (0.25 + hash(i, 3) * 0.25)
        bloom(c, x, y, r, col, 0.42 * ka * surge * (0.7 + 0.3 * Math.sin(m.t * (0.6 + i * 0.3) + i)), 0.4)
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-lens-flare',
    name: '镜头光晕',
    cat: 'light',
    sec: 6,
    build: 0.8,
    note: '对着太阳拍时的镜头光晕：一个高亮光源带一道横向的变形宽银幕拉丝，光源和画面中心的连线上排着一串大小不一的彩色光斑（光圈形状的六边形 + 圆环 + 小点），光源缓缓移动时整串光斑跟着反向移动。户外、逆光人像、电影感、热血、希望主题',
    params: [P.color('src', '光源色', '#FFF4D6'), P.color('ghost', '光斑色', '#7DD3FC'), P.num('px', '光源水平位置', 0.78, 0, 1, 0.01), P.num('py', '光源垂直位置', 0.2, 0, 1, 0.01)],
    draw(m) {
      const { c, w, h, u } = m
      const sc = m.col('src', '#FFF4D6')
      const gc = m.col('ghost', '#7DD3FC')
      const ka = m.k(0, 0.8, E.out2)
      if (ka <= 0) return
      const S = Math.min(w, h)
      const sx = w * (m.n('px', 0.78) + Math.sin(m.t * 0.3) * 0.04)
      const sy = h * (m.n('py', 0.2) + Math.cos(m.t * 0.25) * 0.03)
      const cx = w / 2
      const cy = h / 2
      c.save()
      c.globalCompositeOperation = 'lighter'
      bloom(c, sx, sy, S * 0.55, sc, 0.35 * ka, 0.25)
      bloom(c, sx, sy, S * 0.12, '#FFFFFF', 0.9 * ka, 0.6)
      // 横向拉丝
      c.save()
      c.translate(sx, sy)
      c.scale(1, 0.018)
      bloom(c, 0, 0, w * 0.6, gc, 0.55 * ka, 0.3)
      c.restore()
      // 光斑串：沿光源 → 中心 → 对侧
      const ghosts: Array<[number, number, string, number]> = [
        [0.35, 0.05, '#FDE68A', 0],
        [0.7, 0.03, gc, 1],
        [1.15, 0.09, '#C4B5FD', 2],
        [1.4, 0.02, '#FFFFFF', 0],
        [1.7, 0.14, gc, 1],
        [2.05, 0.05, '#86EFAC', 2]
      ]
      ghosts.forEach(([d, r, col, kind]) => {
        const x = lerp(sx, cx, d)
        const y = lerp(sy, cy, d)
        const R = S * r
        if (kind === 0) bloom(c, x, y, R, col, 0.35 * ka, 0.7)
        else if (kind === 1) {
          c.beginPath()
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * TAU + 0.3
            const px = x + Math.cos(a) * R
            const py = y + Math.sin(a) * R
            if (k === 0) c.moveTo(px, py)
            else c.lineTo(px, py)
          }
          c.closePath()
          c.fillStyle = rgba(col, 0.1 * ka)
          c.fill()
          c.strokeStyle = rgba(col, 0.18 * ka)
          c.lineWidth = Math.max(1, u * 0.2)
          c.stroke()
        } else {
          c.beginPath()
          c.arc(x, y, R, 0, TAU)
          c.strokeStyle = rgba(col, 0.2 * ka)
          c.lineWidth = Math.max(2, R * 0.12)
          c.stroke()
        }
      })
      c.restore()
    }
  }),

  motion({
    id: 'lx-light-sweep',
    name: '高光扫过',
    cat: 'light',
    sec: 3,
    build: 1.2,
    note: '一道倾斜的白色高光带从画面左侧扫到右侧（中心亮、两边柔和衰减，带一条更细的副光），扫过时整体略微提亮，可设置每隔几秒重复一次。产品亮相、Logo 出现、「高级感」强调、转场前的点睛光',
    params: [P.color('glint', '光色', '#FFFFFF'), P.num('angle', '倾斜角度', 20, -60, 60, 1, '°'), P.num('every', '重复间隔（0 只扫一次）', 2.4, 0, 8, 0.1, '秒', 'anim'), P.num('power', '强度', 1, 0.2, 2, 0.1)],
    draw(m) {
      const { c, w, h } = m
      const col = m.col('glint', '#FFFFFF')
      const ang = (m.n('angle', 20) * Math.PI) / 180
      const every = m.n('every', 2.4)
      const pw = m.n('power', 1)
      const dur = 1.1
      const t = m.T - 0.1
      if (t < 0) return
      const q = every > 0 ? fract(t / Math.max(dur + 0.1, every)) * Math.max(dur + 0.1, every) / dur : t / dur
      if (q > 1) return
      const k = E.io2(clamp(q))
      const R = Math.hypot(w, h)
      const bw = R * 0.12
      const x = lerp(-bw * 2, w + bw * 2, k)
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.translate(x, h / 2)
      c.rotate(ang)
      c.fillStyle = lin(c, -bw, 0, bw, 0, [rgba(col, 0), rgba(col, 0.22 * pw), rgba(col, 0.5 * pw), rgba(col, 0.22 * pw), rgba(col, 0)])
      c.fillRect(-bw, -R, bw * 2, R * 2)
      c.fillStyle = lin(c, bw * 1.2, 0, bw * 1.6, 0, [rgba(col, 0), rgba(col, 0.25 * pw), rgba(col, 0)])
      c.fillRect(bw * 1.2, -R, bw * 0.4, R * 2)
      c.restore()
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = rgba(col, 0.06 * pw * Math.sin(k * Math.PI))
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }),

  motion({
    id: 'lx-god-rays',
    name: '丁达尔光束',
    cat: 'light',
    sec: 8,
    build: 1,
    note: '丁达尔效应：从画面一角斜射进来的一束束光柱（宽窄不一、各自缓慢明暗呼吸，像穿过树叶或窗棂），光束里漂浮着细小的灰尘颗粒，光源处有一团柔光。森林、教堂、清晨卧室、希望 / 信仰 / 治愈类画面的点睛光',
    params: [P.color('ray', '光色', '#FFF1C1'), P.pick('from', '光源方向', 'tl', [['tl', '左上'], ['tr', '右上'], ['top', '正上']]), P.num('power', '强度', 1, 0.2, 2, 0.1), P.flag('dust', '飘尘', true)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('ray', '#FFF1C1')
      const from = m.s('from', 'tl')
      const pw = m.n('power', 1)
      const ka = m.k(0, 1, E.out2) * pw
      if (ka <= 0) return
      const sx = from === 'tr' ? w * 1.05 : from === 'top' ? w * 0.5 : -w * 0.05
      const sy = -h * 0.1
      const base = from === 'tr' ? Math.PI * 0.68 : from === 'top' ? Math.PI * 0.5 : Math.PI * 0.32
      const R = Math.hypot(w, h) * 1.2
      c.save()
      c.globalCompositeOperation = 'lighter'
      const rays = new Array(9).fill(0).map((_, i) => {
        const a = base + (hash(i, 11) - 0.5) * 0.55
        const wd = 0.012 + hash(i, 12) * 0.04
        const br = (0.06 + hash(i, 13) * 0.1) * (0.6 + 0.4 * Math.sin(m.t * (0.4 + hash(i, 14) * 0.5) + i * 2))
        return { a, wd, br }
      })
      rays.forEach(({ a, wd, br }) => {
        const p = new Path2D()
        p.moveTo(sx, sy)
        p.lineTo(sx + Math.cos(a - wd) * R, sy + Math.sin(a - wd) * R)
        p.lineTo(sx + Math.cos(a + wd) * R, sy + Math.sin(a + wd) * R)
        p.closePath()
        c.fillStyle = lin(c, sx, sy, sx + Math.cos(a) * R * 0.8, sy + Math.sin(a) * R * 0.8, [rgba(col, br * ka), rgba(col, br * 0.4 * ka), rgba(col, 0)])
        c.fill(p)
      })
      bloom(c, sx, sy, Math.min(w, h) * 0.6, col, 0.4 * ka, 0.3)
      if (m.b('dust', true)) {
        const p = new Path2D()
        for (let i = 0; i < 90; i++) {
          const ray = rays[i % rays.length]
          const d = R * (0.1 + hash(i, 15) * 0.6)
          const off = (hash(i, 16) - 0.5) * ray.wd * 2
          const x = sx + Math.cos(ray.a + off) * d + Math.sin(m.t * 0.4 + i) * u * 1.5
          const y = sy + Math.sin(ray.a + off) * d + Math.cos(m.t * 0.3 + i * 2) * u * 1.5
          const r = u * (0.08 + hash(i, 17) * 0.16)
          p.moveTo(x + r, y)
          p.arc(x, y, r, 0, TAU)
        }
        c.fillStyle = rgba(col, 0.55 * ka)
        c.fill(p)
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-twinkle-field',
    name: '星芒闪烁',
    cat: 'light',
    sec: 6,
    build: 0.6,
    note: '画面里此起彼伏地亮起一颗颗四芒星闪光：每颗从无到有放大、旋转一点、再收回消失，带一圈小柔光，大小和节奏各不相同，可以只撒在画面四周不挡脸。夸奖、变美、「哇」的瞬间、珠宝美妆、梦幻氛围',
    params: [P.color('star', '星光色', '#FFFFFF'), P.color('halo', '光晕色', '#FDE68A'), P.num('count', '数量', 22, 6, 60, 1), P.flag('edge', '只在四周（不挡中间）', true)],
    draw(m) {
      const { c, w, h, u } = m
      const sc = m.col('star', '#FFFFFF')
      const hc = m.col('halo', '#FDE68A')
      const n = Math.round(clamp(m.n('count', 22), 6, 60))
      const edge = m.b('edge', true)
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      c.save()
      c.globalCompositeOperation = 'lighter'
      const p = new Path2D()
      for (let i = 0; i < n; i++) {
        const per = 1.4 + hash(i, 21) * 1.6
        const q = fract(m.t / per + hash(i, 22))
        const life = Math.sin(clamp(q / 0.6) * Math.PI)
        if (life <= 0.02) continue
        const cyc = Math.floor(m.t / per + hash(i, 22))
        let x = hash(i * 31 + cyc, 23) * w
        let y = hash(i * 31 + cyc, 24) * h
        if (edge) {
          const dx = (x - w / 2) / (w * 0.3)
          const dy = (y - h / 2) / (h * 0.32)
          const d = Math.hypot(dx, dy)
          if (d < 1) {
            x = w / 2 + (dx / (d || 1)) * w * 0.32
            y = h / 2 + (dy / (d || 1)) * h * 0.34
          }
        }
        const s = u * (1.2 + hash(i, 25) * 2.8) * life
        bloom(c, x, y, s * 2.2, hc, 0.35 * life * ka, 0.3)
        starPath(p, x, y, s)
      }
      c.fillStyle = rgba(sc, 0.95 * ka)
      c.fill(p)
      c.restore()
    }
  }),

  motion({
    id: 'lx-flash-burst',
    name: '爆闪白光',
    cat: 'light',
    sec: 1.6,
    build: 0.5,
    note: '一次强烈的爆闪：画面中心猛地炸开一团白光迅速铺满全屏（带一圈向外扩散的冲击光环和放射光线），然后在半秒内退去，可选颜色。卡点、转场、拍照快门、揭晓答案、「叮」的灵光一现',
    params: [P.color('flash', '闪光色', '#FFFFFF'), P.num('px', '闪光中心水平', 0.5, 0, 1, 0.01), P.num('py', '闪光中心垂直', 0.5, 0, 1, 0.01), P.flag('rays', '放射光线', true)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('flash', '#FFFFFF')
      const cx = w * m.n('px', 0.5)
      const cy = h * m.n('py', 0.5)
      const R = Math.hypot(w, h)
      const t = m.T
      const up = E.out3(clamp(t / 0.12))
      const down = 1 - E.out2(clamp((t - 0.12) / 0.7))
      const k = up * down
      if (k <= 0.002) return
      c.save()
      c.globalCompositeOperation = 'lighter'
      bloom(c, cx, cy, R * (0.3 + up * 0.7), col, 0.95 * k, 0.75)
      c.fillStyle = rgba(col, 0.55 * k)
      c.fillRect(0, 0, w, h)
      const kr = clamp(t / 0.6)
      if (kr < 1) {
        c.beginPath()
        c.arc(cx, cy, R * 0.6 * E.out3(kr), 0, TAU)
        c.strokeStyle = rgba(col, 0.6 * (1 - kr))
        c.lineWidth = u * 2 * (1 - kr) + 1
        c.stroke()
      }
      if (m.b('rays', true)) {
        c.beginPath()
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * TAU + hash(i, 31) * 0.2
          const r0 = R * 0.05 * up
          const r1 = R * (0.25 + hash(i, 32) * 0.35) * up
          c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0)
          c.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1)
        }
        c.strokeStyle = rgba(col, 0.5 * k)
        c.lineWidth = Math.max(2, u * 0.5)
        c.stroke()
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-prism-rainbow',
    name: '棱镜彩虹光',
    cat: 'light',
    sec: 6,
    build: 0.8,
    note: '阳光穿过棱镜 / 水晶在画面上投出的一道斜向彩虹光带：七色依次排开、边缘柔和，光带宽度和位置缓慢游移，叠在人脸或物体上像夏日窗边的折射光。美妆、穿搭、ins 风 vlog、梦幻 / 少女感画面',
    params: [P.num('angle', '倾斜角度', -28, -80, 80, 1, '°'), P.num('pos', '位置', 0.42, 0, 1, 0.01), P.num('power', '强度', 1, 0.2, 2, 0.1)],
    draw(m) {
      const { c, w, h } = m
      const ang = (m.n('angle', -28) * Math.PI) / 180
      const pw = m.n('power', 1)
      const ka = m.k(0, 0.8, E.out2) * pw
      if (ka <= 0) return
      const R = Math.hypot(w, h)
      const bw = Math.min(w, h) * (0.16 + 0.03 * Math.sin(m.t * 0.6))
      const cx = w * (m.n('pos', 0.42) + Math.sin(m.t * 0.25) * 0.05)
      const RB = ['#FF0040', '#FF8A00', '#FFE600', '#3DFF6E', '#00C8FF', '#5B5BFF', '#C04BFF']
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.translate(cx, h / 2)
      c.rotate(ang)
      const stops: Array<[number, string]> = [[0, 'rgba(0,0,0,0)']]
      RB.forEach((col, i) => stops.push([0.12 + (i / (RB.length - 1)) * 0.76, rgba(col, 0.2 * ka)]))
      stops.push([1, 'rgba(0,0,0,0)'])
      c.fillStyle = lin(c, -bw, 0, bw, 0, stops)
      c.fillRect(-bw, -R, bw * 2, R * 2)
      c.fillStyle = lin(c, -bw * 0.3, 0, bw * 0.3, 0, ['rgba(255,255,255,0)', `rgba(255,255,255,${0.08 * ka})`, 'rgba(255,255,255,0)'])
      c.fillRect(-bw * 0.3, -R, bw * 0.6, R * 2)
      c.restore()
    }
  }),

  motion({
    id: 'lx-glow-orbs',
    name: '浮游光球',
    cat: 'light',
    sec: 8,
    build: 1,
    note: '一群柔软的发光小球从画面下方慢慢浮起，各自左右摇曳、忽明忽暗，越往上越淡直到消失，大小和颜色（金 / 粉 / 青）有变化。许愿、浪漫、魔法、圣诞、晚会、灵感涌现的氛围光，叠在夜景或暗色画面上最好看',
    params: [P.color('c1', '颜色 1', '#FDE68A'), P.color('c2', '颜色 2', '#F9A8D4'), P.color('c3', '颜色 3', '#A5F3FC'), P.num('count', '数量', 26, 8, 60, 1)],
    draw(m) {
      const { c, w, h } = m
      const cols = [m.col('c1', '#FDE68A'), m.col('c2', '#F9A8D4'), m.col('c3', '#A5F3FC')]
      const n = Math.round(clamp(m.n('count', 26), 8, 60))
      const S = Math.min(w, h)
      const ka = m.k(0, 1, E.out2)
      if (ka <= 0) return
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < n; i++) {
        const q = fract(hash(i, 41) + m.t * (0.04 + hash(i, 42) * 0.05))
        const y = h * (1.08 - q * 1.2)
        const x = w * hash(i, 43) + Math.sin(m.t * (0.5 + hash(i, 44)) + i) * S * 0.04
        const r = S * (0.012 + hash(i, 45) * 0.03)
        const a = Math.sin(q * Math.PI) * (0.6 + 0.4 * Math.sin(m.t * 2 + i)) * ka
        const col = cols[i % 3]
        bloom(c, x, y, r * 3.2, col, 0.25 * a, 0.3)
        bloom(c, x, y, r, '#FFFFFF', 0.7 * a, 0.8)
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-neon-border',
    name: '霓虹边框光',
    cat: 'light',
    sec: 6,
    build: 1,
    note: '沿画面四边一圈霓虹灯管：先像通电一样从一角顺时针点亮一圈，灯管外有层层柔光，之后一段更亮的「流光」沿边框不停绕行，颜色在两色之间渐变，偶尔轻微闪烁。电竞、直播开场、游戏、夜店、科技发布会画面',
    params: [P.color('c1', '颜色 1', '#22D3EE'), P.color('c2', '颜色 2', '#F472B6'), P.num('inset', '内缩', 3, 0, 10, 0.5), P.num('runner', '流光速度', 1, 0, 3, 0.1, '倍', 'anim')],
    draw(m) {
      const { c, w, h, u } = m
      const c1 = m.col('c1', '#22D3EE')
      const c2 = m.col('c2', '#F472B6')
      const ins = u * m.n('inset', 3)
      const x0 = ins
      const y0 = ins
      const W = w - ins * 2
      const H = h - ins * 2
      const per = (W + H) * 2
      const kOn = m.k(0, 1, E.io2)
      if (kOn <= 0) return
      const flick = m.T > 1 && hash(Math.floor(m.t * 12), 51) < 0.04 ? 0.55 : 1
      // 周长参数 → 坐标
      const at = (d: number): [number, number] => {
        let s = ((d % per) + per) % per
        if (s < W) return [x0 + s, y0]
        s -= W
        if (s < H) return [x0 + W, y0 + s]
        s -= H
        if (s < W) return [x0 + W - s, y0 + H]
        s -= W
        return [x0, y0 + H - s]
      }
      const trace = (d0: number, d1: number, steps = 60): Path2D => {
        const p = new Path2D()
        for (let i = 0; i <= steps; i++) {
          const [x, y] = at(lerp(d0, d1, i / steps))
          if (i === 0) p.moveTo(x, y)
          else p.lineTo(x, y)
        }
        return p
      }
      const full2 = trace(0, per * kOn, 160)
      const grad = lin(c, 0, 0, w, h, [c1, c2])
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.lineJoin = 'round'
      c.lineCap = 'round'
      const layers: Array<[number, number]> = [
        [u * 3.2, 0.16],
        [u * 1.8, 0.3],
        [u * 0.9, 0.75],
        [u * 0.26, 1]
      ]
      layers.forEach(([lw, a], li) => {
        c.globalAlpha = m.A * a * flick
        c.strokeStyle = li === 3 ? 'rgba(255,255,255,0.9)' : grad
        c.lineWidth = Math.max(1, lw)
        c.stroke(full2)
      })
      if (kOn >= 1) {
        const d = m.t * per * 0.18 * m.n('runner', 1)
        const run = trace(d, d + per * 0.12, 30)
        c.globalAlpha = m.A * 0.5
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = u * 1.2
        c.stroke(run)
        c.globalAlpha = m.A * 0.9
        c.lineWidth = u * 0.4
        c.stroke(run)
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-spotlight',
    name: '聚光灯',
    cat: 'light',
    sec: 6,
    build: 1,
    note: '舞台聚光灯效果：整个画面压暗，只留一个柔边圆形光区照亮重点，光区先从画外滑进来、在几个位置之间缓缓游走后停在指定位置，光区边缘带一圈暖色光晕。强调画面里某个人 / 物、揭晓、「注意看这里」、悬疑氛围',
    params: [P.num('px', '最终水平位置', 0.5, 0, 1, 0.01), P.num('py', '最终垂直位置', 0.45, 0, 1, 0.01), P.num('size', '光区大小', 26, 10, 60, 1), P.num('dark', '压暗程度', 0.72, 0.2, 0.95, 0.01), P.flag('roam', '先游走再停', true)],
    draw(m) {
      const { c, w, h } = m
      const S = Math.min(w, h)
      const R = S * clamp(m.n('size', 26), 10, 60) / 100
      const dark = clamp(m.n('dark', 0.72), 0.2, 0.95)
      const fx = w * m.n('px', 0.5)
      const fy = h * m.n('py', 0.45)
      const ka = m.k(0, 0.6, E.out2)
      if (ka <= 0) return
      let x = fx
      let y = fy
      if (m.b('roam', true)) {
        const pts: Array<[number, number]> = [
          [-R, h * 0.3],
          [w * 0.25, h * 0.35],
          [w * 0.72, h * 0.6],
          [fx, fy]
        ]
        const q = clamp(m.T / 2.4) * (pts.length - 1)
        const i = Math.min(pts.length - 2, Math.floor(q))
        const f = E.io2(q - i)
        x = lerp(pts[i][0], pts[i + 1][0], f)
        y = lerp(pts[i][1], pts[i + 1][1], f)
      }
      c.save()
      c.fillStyle = radial(c, x, y, R * 0.7, R * 1.35, ['rgba(0,0,0,0)', `rgba(0,0,0,${dark * ka})`])
      c.fillRect(0, 0, w, h)
      c.globalCompositeOperation = 'lighter'
      bloom(c, x, y, R * 0.95, '#FFE8B0', 0.16 * ka, 0.7)
      // 光区边缘一圈暖色光环
      c.fillStyle = radial(c, x, y, R * 0.6, R * 1.15, ['rgba(255,214,150,0)', `rgba(255,214,150,${0.14 * ka})`, 'rgba(255,214,150,0)'])
      c.fillRect(x - R * 1.2, y - R * 1.2, R * 2.4, R * 2.4)
      c.restore()
    }
  })
]

const LIGHT_B: MotionAssetDef[] = [
  motion({
    id: 'lx-laser-beams',
    name: '舞台激光',
    cat: 'light',
    sec: 6,
    build: 0.6,
    note: '演唱会 / 夜店的激光秀：画面下方两侧各有一个激光发射器，射出一扇细而锐利的彩色光束（两侧不同颜色），光束扇面左右交错摆动、随节拍一明一暗，发射口有亮点，空气里有淡淡的雾光。蹦迪、音乐节、开场炸场、电竞、高燃卡点',
    params: [P.color('c1', '左侧颜色', '#22FF88'), P.color('c2', '右侧颜色', '#FF2BD6'), P.num('count', '每侧光束数', 7, 2, 14, 1), P.pick('origin', '发射位置', 'bottom', [['bottom', '底部'], ['top', '顶部']]), P.num('bpm', '节拍', 120, 60, 180, 1, 'BPM', 'anim')],
    draw(m) {
      const { c, w, h, u } = m
      const cols = [m.col('c1', '#22FF88'), m.col('c2', '#FF2BD6')]
      const n = Math.round(clamp(m.n('count', 7), 2, 14))
      const top = m.s('origin', 'bottom') === 'top'
      const beat = 60 / clamp(m.n('bpm', 120), 60, 180)
      const ka = m.k(0, 0.6, E.out2)
      if (ka <= 0) return
      const R = Math.hypot(w, h) * 1.3
      const ey = top ? -h * 0.02 : h * 1.02
      const far = top ? h : 0
      const pulse = 0.65 + 0.35 * Math.exp(-fract(m.t / beat) * 4)
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.lineCap = 'round'
      // 雾光
      c.fillStyle = lin(c, 0, ey, 0, far, [rgba(mixColor(cols[0], cols[1], 0.5), 0.1 * ka * pulse), 'rgba(0,0,0,0)'])
      c.fillRect(0, 0, w, h)
      for (let e = 0; e < 2; e++) {
        const ex = w * (e ? 0.84 : 0.16)
        const col = cols[e]
        const base = top ? Math.PI / 2 : -Math.PI / 2
        const sw = Math.sin(m.t * 0.85 + e * 1.9) * 0.38 * (e ? -1 : 1)
        const p = new Path2D()
        for (let i = 0; i < n; i++) {
          const a = base + (i / (n - 1) - 0.5) * 1.15 + sw + (e ? 0.12 : -0.12)
          p.moveTo(ex, ey)
          p.lineTo(ex + Math.cos(a) * R, ey + Math.sin(a) * R)
        }
        const g = (al: number): CanvasGradient => lin(c, ex, ey, ex, far, [rgba(col, al), rgba(col, al * 0.15)])
        c.strokeStyle = g(0.14 * ka * pulse)
        c.lineWidth = u * 1.6
        c.stroke(p)
        c.strokeStyle = g(0.55 * ka * pulse)
        c.lineWidth = Math.max(1.5, u * 0.35)
        c.stroke(p)
        c.strokeStyle = g(0.8 * ka)
        c.lineWidth = Math.max(1, u * 0.1)
        c.stroke(p)
        bloom(c, ex, ey, u * 9, col, 0.6 * ka * pulse, 0.5)
        bloom(c, ex, ey, u * 2.5, '#FFFFFF', 0.9 * ka, 0.7)
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-lightning',
    name: '闪电劈下',
    cat: 'light',
    sec: 4.4,
    build: 0.3,
    note: '一道带分叉的闪电从画面上方劈下来：主干锯齿状、几条细分支向两侧岔开，劈下瞬间连闪两下、整屏被照亮，随后余光迅速衰减，每隔几秒换一个形状再劈一次。震惊、愤怒、灵感、「晴天霹雳」、反转、恐怖悬疑',
    params: [P.color('bolt', '电光色', '#C7D2FE'), P.num('px', '劈下位置', 0.62, 0, 1, 0.01), P.num('every', '间隔', 2.2, 0.8, 6, 0.1, '秒', 'anim'), P.flag('flash', '整屏闪亮', true)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('bolt', '#C7D2FE')
      const every = clamp(m.n('every', 2.2), 0.8, 6)
      const t = m.T - 0.15
      if (t < 0) return
      const k = Math.floor(t / every)
      const tl = t - k * every
      const I = tl < 0.05 ? 1 : tl < 0.09 ? 0.25 : tl < 0.15 ? 0.95 : Math.exp(-(tl - 0.15) * 7)
      if (I < 0.01) return
      const S = Math.min(w, h)
      const main = new Path2D()
      const br = new Path2D()
      let x = w * (m.n('px', 0.62) + (hash(k, 61) - 0.5) * 0.16)
      let y = -h * 0.02
      const end = h * (0.6 + hash(k, 62) * 0.3)
      const steps = 15
      main.moveTo(x, y)
      const pts: Array<[number, number]> = [[x, y]]
      for (let j = 1; j <= steps; j++) {
        x += (hash(k * 97 + j, 63) - 0.5) * S * 0.14
        y = (end * j) / steps
        main.lineTo(x, y)
        pts.push([x, y])
      }
      for (let b = 0; b < 4; b++) {
        const j0 = 2 + Math.floor(hash(k * 13 + b, 64) * (steps - 6))
        let [bx, by] = pts[j0]
        const dir = hash(k * 13 + b, 65) < 0.5 ? -1 : 1
        br.moveTo(bx, by)
        const len = 3 + Math.floor(hash(k * 13 + b, 66) * 4)
        for (let s = 0; s < len; s++) {
          bx += dir * S * (0.02 + hash(k * 7 + b * 11 + s, 67) * 0.05)
          by += S * (0.03 + hash(k * 5 + b * 3 + s, 68) * 0.04)
          br.lineTo(bx, by)
        }
      }
      c.save()
      c.globalCompositeOperation = 'lighter'
      if (m.b('flash', true)) {
        c.fillStyle = rgba(col, 0.22 * I)
        c.fillRect(0, 0, w, h)
      }
      bloom(c, pts[0][0], 0, S * 0.7, col, 0.45 * I, 0.3)
      c.lineJoin = 'round'
      c.lineCap = 'round'
      const pass = (p: Path2D, sc: number): void => {
        c.strokeStyle = rgba(col, 0.16 * I)
        c.lineWidth = u * 3 * sc
        c.stroke(p)
        c.strokeStyle = rgba(col, 0.5 * I)
        c.lineWidth = u * 1.1 * sc
        c.stroke(p)
        c.strokeStyle = rgba('#FFFFFF', 0.95 * I)
        c.lineWidth = Math.max(1.2, u * 0.35 * sc)
        c.stroke(p)
      }
      pass(br, 0.5)
      pass(main, 1)
      c.restore()
    }
  }),
  motion({
    id: 'lx-sun-star',
    name: '太阳星芒',
    cat: 'light',
    sec: 6,
    build: 0.8,
    note: '小光圈拍太阳时的「星芒」：画面一角一颗耀眼的太阳，向四周射出十几道长短不一、头粗尾细的衍射光芒，光芒缓缓旋转、轻微伸缩，外面一圈淡淡的日晕光环，整个角落被暖光铺满。旅行、登山日出、户外运动、正能量开场',
    params: [P.color('sun', '阳光色', '#FFE7A8'), P.pick('corner', '位置', 'tr', [['tr', '右上'], ['tl', '左上'], ['top', '正上']]), P.num('spikes', '光芒数', 14, 6, 24, 1), P.num('power', '强度', 1, 0.2, 2, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('sun', '#FFE7A8')
      const cn = m.s('corner', 'tr')
      const N = Math.round(clamp(m.n('spikes', 14), 6, 24))
      const ka = m.k(0, 0.8, E.out2) * m.n('power', 1)
      if (ka <= 0) return
      const S = Math.min(w, h)
      const sx = cn === 'tl' ? w * 0.14 : cn === 'top' ? w * 0.5 : w * 0.86
      const sy = h * 0.13
      c.save()
      c.globalCompositeOperation = 'lighter'
      bloom(c, sx, sy, S * 1.1, col, 0.28 * ka, 0.25)
      // 光芒（细长三角，头部最亮）
      const rot = m.t * 0.06
      for (let i = 0; i < N; i++) {
        const a = rot + (i / N) * TAU + hash(i, 71) * 0.08
        const L = S * (0.22 + hash(i, 72) * 0.42) * (0.88 + 0.12 * Math.sin(m.t * 1.3 + i * 1.7)) * (0.5 + 0.5 * E.out3(clamp(m.T / 1)))
        const wd = S * (0.006 + hash(i, 73) * 0.006)
        const nx = -Math.sin(a)
        const ny = Math.cos(a)
        const tx = sx + Math.cos(a) * L
        const ty = sy + Math.sin(a) * L
        c.beginPath()
        c.moveTo(sx + nx * wd, sy + ny * wd)
        c.lineTo(tx, ty)
        c.lineTo(sx - nx * wd, sy - ny * wd)
        c.closePath()
        c.fillStyle = lin(c, sx, sy, tx, ty, [rgba('#FFFFFF', 0.75 * ka), rgba(col, 0.3 * ka), rgba(col, 0)])
        c.fill()
      }
      // 日晕
      c.beginPath()
      c.arc(sx, sy, S * 0.36, 0, TAU)
      c.strokeStyle = rgba(col, 0.1 * ka)
      c.lineWidth = u * 1.6
      c.stroke()
      c.beginPath()
      c.arc(sx, sy, S * 0.375, 0, TAU)
      c.strokeStyle = rgba('#A5B4FC', 0.06 * ka)
      c.lineWidth = u * 0.8
      c.stroke()
      bloom(c, sx, sy, S * 0.13, '#FFFFFF', 0.95 * ka, 0.75)
      c.restore()
    }
  }),

  motion({
    id: 'lx-rgb-rim',
    name: '双色氛围灯',
    cat: 'light',
    sec: 6,
    build: 0.8,
    note: '直播间 / 电竞房里那种双色 RGB 氛围灯：画面左边铺一层青色光、右边铺一层洋红光（或上下），两侧光团沿着边缘缓慢上下游走、一呼一吸此消彼长，边缘还有一条细亮的灯带。游戏、科技测评、夜间口播、赛博朋克画面加氛围',
    params: [P.color('c1', '颜色 1', '#00E5FF'), P.color('c2', '颜色 2', '#FF3DCB'), P.pick('mode', '方向', 'lr', [['lr', '左右'], ['tb', '上下']]), P.num('power', '强度', 1, 0.2, 2, 0.1), P.flag('strip', '边缘灯带', true)],
    draw(m) {
      const { c, w, h, u } = m
      const c1 = m.col('c1', '#00E5FF')
      const c2 = m.col('c2', '#FF3DCB')
      const lr = m.s('mode', 'lr') === 'lr'
      const ka = m.k(0, 0.8, E.out2) * m.n('power', 1)
      if (ka <= 0) return
      const b1 = 0.75 + 0.25 * Math.sin(m.t * 1.1)
      const b2 = 0.75 - 0.25 * Math.sin(m.t * 1.1)
      c.save()
      c.globalCompositeOperation = 'lighter'
      const side = (col: string, br: number, near: number, farEdge: number, ph: number): void => {
        if (lr) {
          c.fillStyle = lin(c, near, 0, farEdge, 0, [rgba(col, 0.34 * ka * br), rgba(col, 0.08 * ka * br), rgba(col, 0)])
          c.fillRect(0, 0, w, h)
          const yy = h * (0.5 + 0.32 * Math.sin(m.t * 0.5 + ph))
          bloom(c, near, yy, h * 0.55, col, 0.35 * ka * br, 0.35)
        } else {
          c.fillStyle = lin(c, 0, near, 0, farEdge, [rgba(col, 0.34 * ka * br), rgba(col, 0.08 * ka * br), rgba(col, 0)])
          c.fillRect(0, 0, w, h)
          const xx = w * (0.5 + 0.36 * Math.sin(m.t * 0.5 + ph))
          bloom(c, xx, near, w * 0.4, col, 0.35 * ka * br, 0.35)
        }
      }
      if (lr) {
        side(c1, b1, 0, w * 0.42, 0)
        side(c2, b2, w, w * 0.58, 2.2)
      } else {
        side(c1, b1, 0, h * 0.42, 0)
        side(c2, b2, h, h * 0.58, 2.2)
      }
      if (m.b('strip', true)) {
        const sw = Math.max(2, u * 0.45)
        c.fillStyle = rgba(c1, 0.85 * ka * b1)
        if (lr) c.fillRect(0, 0, sw, h)
        else c.fillRect(0, 0, w, sw)
        c.fillStyle = rgba(c2, 0.85 * ka * b2)
        if (lr) c.fillRect(w - sw, 0, sw, h)
        else c.fillRect(0, h - sw, w, sw)
      }
      c.restore()
    }
  }),
  motion({
    id: 'lx-bokeh-front',
    name: '前景虚化光斑',
    cat: 'light',
    sec: 8,
    build: 1,
    note: '像镜头前挡了一串小灯泡：画面四周飘着几颗很大的失焦光斑，每颗有亮边、淡淡的「洋葱圈」纹理和一点红蓝色散，缓慢漂移、呼吸式变大变小。光斑形状可选圆形 / 六边形光圈 / 爱心（爱心虚化）。情人节、婚礼、夜景人像、圣诞、温柔情绪',
    params: [P.color('c1', '颜色 1', '#FFD59E'), P.color('c2', '颜色 2', '#FF9EC4'), P.pick('shape', '光斑形状', 'circle', [['circle', '圆形'], ['hex', '六边形'], ['heart', '爱心']]), P.num('count', '数量', 12, 4, 24, 1)],
    draw(m) {
      const { c, w, h } = m
      const c1 = m.col('c1', '#FFD59E')
      const c2 = m.col('c2', '#FF9EC4')
      const shape = m.s('shape', 'circle')
      const n = Math.round(clamp(m.n('count', 12), 4, 24))
      const ka = m.k(0, 1, E.out2)
      if (ka <= 0) return
      const S = Math.min(w, h)
      const path = (x: number, y: number, r: number): Path2D => {
        const p = new Path2D()
        if (shape === 'hex') {
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * TAU + 0.26
            if (k === 0) p.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
            else p.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
          }
          p.closePath()
        } else if (shape === 'heart') {
          const s = r * 1.05
          p.moveTo(x, y + s * 0.85)
          p.bezierCurveTo(x - s * 1.2, y + s * 0.05, x - s * 0.75, y - s * 0.95, x, y - s * 0.38)
          p.bezierCurveTo(x + s * 0.75, y - s * 0.95, x + s * 1.2, y + s * 0.05, x, y + s * 0.85)
          p.closePath()
        } else p.arc(x, y, r, 0, TAU)
        return p
      }
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < n; i++) {
        // 沿着画面外圈分布，避开中央
        const ang = (i / n) * TAU + hash(i, 81) * 0.5 + m.t * 0.02
        const rad = 0.42 + hash(i, 82) * 0.18
        const x = w / 2 + Math.cos(ang) * w * rad + Math.sin(m.t * 0.3 + i) * S * 0.03
        const y = h / 2 + Math.sin(ang) * h * rad + Math.cos(m.t * 0.27 + i * 2) * S * 0.03
        const r = S * (0.06 + hash(i, 83) * 0.09) * (0.92 + 0.08 * Math.sin(m.t * 0.8 + i))
        const col = mixColor(c1, c2, hash(i, 84))
        const a = ka * (0.6 + 0.4 * Math.sin(m.t * 0.6 + i * 1.3))
        const p = path(x, y, r)
        // 失焦光斑是「实心发光盘」：中间均匀亮、边缘略亮一圈，轮廓只是很淡的色散
        c.fillStyle = radial(c, x, y, 0, r, [rgba(col, 0.26 * a), rgba(col, 0.3 * a), rgba(col, 0.42 * a)])
        c.fill(p)
        c.lineWidth = r * 0.06
        c.strokeStyle = rgba('#FF6B6B', 0.08 * a)
        c.stroke(path(x - r * 0.03, y, r))
        c.strokeStyle = rgba('#60A5FA', 0.08 * a)
        c.stroke(path(x + r * 0.03, y, r))
        c.lineWidth = r * 0.035
        c.strokeStyle = rgba(col, 0.22 * a)
        c.stroke(p)
        c.fillStyle = rgba(col, 0.05 * a)
        c.fill(path(x - r * 0.12, y - r * 0.1, r * 0.55))
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-scan-line',
    name: '扫描光线',
    cat: 'light',
    sec: 5,
    build: 0.4,
    note: '一条发光的扫描线在画面上来回扫（竖向上下或横向左右），身后拖着一段逐渐变淡的光幕，光幕里隐约显出科技网格，扫描线两端有亮点卡尺。AI 识别、人脸扫描、X 光透视、体检、科技测评、「我来分析一下」',
    params: [P.color('scan', '光色', '#22D3EE'), P.pick('dir', '扫描方向', 'v', [['v', '上下'], ['h', '左右']]), P.num('period', '往返一次', 2.6, 0.8, 8, 0.1, '秒', 'anim'), P.flag('grid', '显示网格', true)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('scan', '#22D3EE')
      const vert = m.s('dir', 'v') === 'v'
      const per = clamp(m.n('period', 2.6), 0.8, 8)
      const ka = m.k(0, 0.4)
      if (ka <= 0) return
      const W = vert ? w : h
      const H = vert ? h : w
      const ph = fract(m.t / per)
      const down = ph < 0.5
      const q = E.io2(down ? ph * 2 : 2 - ph * 2)
      const y = lerp(H * 0.02, H * 0.98, q)
      const tl = H * 0.28
      const y1 = down ? y - tl : y + tl
      c.save()
      if (!vert) {
        c.translate(w, 0)
        c.rotate(Math.PI / 2)
      }
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = lin(c, 0, y, 0, y1, [rgba(col, 0.2 * ka), rgba(col, 0)])
      c.fillRect(0, Math.min(y, y1), W, tl)
      if (m.b('grid', true)) {
        const g = new Path2D()
        const st = u * 5
        for (let x = st / 2; x < W; x += st) {
          g.moveTo(x, Math.min(y, y1))
          g.lineTo(x, Math.max(y, y1))
        }
        for (let yy = Math.ceil(Math.min(y, y1) / st) * st; yy < Math.max(y, y1); yy += st) {
          g.moveTo(0, yy)
          g.lineTo(W, yy)
        }
        c.strokeStyle = lin(c, 0, y, 0, y1, [rgba(col, 0.35 * ka), rgba(col, 0)])
        c.lineWidth = Math.max(1, u * 0.1)
        c.stroke(g)
      }
      c.fillStyle = lin(c, 0, y - u * 2, 0, y + u * 2, [rgba(col, 0), rgba(col, 0.45 * ka), rgba(col, 0)])
      c.fillRect(0, y - u * 2, W, u * 4)
      c.fillStyle = rgba('#FFFFFF', 0.9 * ka)
      c.fillRect(0, y - Math.max(1, u * 0.12), W, Math.max(2, u * 0.24))
      // 两端卡尺
      for (const ex of [u * 2.2, W - u * 2.2]) {
        bloom(c, ex, y, u * 4, col, 0.7 * ka, 0.5)
        c.fillStyle = rgba('#FFFFFF', 0.95 * ka)
        c.fillRect(ex - u * 0.25, y - u * 1.6, u * 0.5, u * 3.2)
      }
      c.restore()
    }
  }),
  motion({
    id: 'lx-light-trails',
    name: '光绘光轨',
    cat: 'light',
    sec: 6,
    build: 0.6,
    note: '长曝光的光绘轨迹：几条发光的线以「光头」带「光尾」的方式划过画面，尾巴由亮到暗渐隐，可选「车流」（沿画面下方像城市车灯光轨一样流过）或「环绕」（绕着人物画出一圈圈光环，像光绘棒）。夜景、城市、速度感、魔法、科技开场',
    params: [P.color('c1', '颜色 1', '#FF3B3B'), P.color('c2', '颜色 2', '#FFD27A'), P.pick('style', '轨迹', 'road', [['road', '车流'], ['swirl', '环绕']]), P.num('count', '条数', 6, 2, 12, 1)],
    draw(m) {
      const { c, w, h, u } = m
      const c1 = m.col('c1', '#FF3B3B')
      const c2 = m.col('c2', '#FFD27A')
      const swirl = m.s('style', 'road') === 'swirl'
      const n = Math.round(clamp(m.n('count', 6), 2, 12))
      const ka = m.k(0, 0.5)
      if (ka <= 0) return
      const S = Math.min(w, h)
      const pos = (i: number, s: number): [number, number] => {
        if (swirl) {
          const a = s * TAU * 1.15 + i * 1.3
          const rr = 0.36 + (i % 4) * 0.035
          return [w / 2 + Math.cos(a) * S * rr * 1.25, h * 0.5 + Math.sin(a) * S * rr * (0.55 + (i % 3) * 0.08)]
        }
        const lane = h * (0.74 + (i / Math.max(1, n - 1)) * 0.2)
        return [lerp(-w * 0.1, w * 1.1, s), lane - Math.sin(s * Math.PI) * h * 0.08 * (1 - i / n) + Math.sin(s * 5 + i) * h * 0.008]
      }
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.lineCap = 'round'
      c.lineJoin = 'round'
      const SEG = 10
      for (let i = 0; i < n; i++) {
        const col = i % 2 ? c2 : c1
        const sp = 0.28 + hash(i, 91) * 0.2
        const head = fract(m.t * sp + hash(i, 92)) * 1.6
        const tail = 0.6
        for (let sgi = 0; sgi < SEG; sgi++) {
          const s0 = head - tail + (tail * sgi) / SEG
          const s1 = s0 + tail / SEG + 0.004
          const a0 = clamp(s0)
          const a1 = clamp(s1)
          if (a1 <= a0) continue
          const p = new Path2D()
          for (let k = 0; k <= 6; k++) {
            const [x, y] = pos(i, lerp(a0, a1, k / 6))
            if (k === 0) p.moveTo(x, y)
            else p.lineTo(x, y)
          }
          const f = (sgi + 1) / SEG
          c.strokeStyle = rgba(col, 0.18 * f * f * ka)
          c.lineWidth = u * 1.8
          c.stroke(p)
          c.strokeStyle = rgba(mixColor(col, '#FFFFFF', 0.5 * f), 0.85 * f * ka)
          c.lineWidth = Math.max(1.2, u * 0.32)
          c.stroke(p)
        }
        if (head >= 0 && head <= 1) {
          const [hx, hy] = pos(i, head)
          bloom(c, hx, hy, u * 4, col, 0.7 * ka, 0.5)
        }
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-fireworks',
    name: '烟花绽放',
    cat: 'light',
    sec: 7,
    build: 0.6,
    note: '画面上半部分此起彼伏地放烟花：先有一道小火光拖着尾巴升空，到顶后「砰」地炸成一大朵放射状的火花（每颗火花拖着短尾、受重力下坠、末尾闪烁熄灭），炸开瞬间周围被照亮。跨年、春节、庆功、生日、婚礼、毕业、好消息',
    params: [P.color('c1', '颜色 1', '#FFD166'), P.color('c2', '颜色 2', '#FF5C8A'), P.color('c3', '颜色 3', '#5CE1E6'), P.num('rate', '同时燃放', 3, 1, 5, 1)],
    draw(m) {
      const { c, w, h, u } = m
      const cols = [m.col('c1', '#FFD166'), m.col('c2', '#FF5C8A'), m.col('c3', '#5CE1E6')]
      const nb = Math.round(clamp(m.n('rate', 3), 1, 5))
      const ka = m.k(0, 0.3)
      if (ka <= 0) return
      const S = Math.min(w, h)
      const per = 2.6
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.lineCap = 'round'
      for (let b = 0; b < nb; b++) {
        const tt = m.T + b * (per / nb) + 0.2
        const cyc = Math.floor(tt / per)
        const lt = tt - cyc * per
        const seed = cyc * 7 + b * 31
        const bx = w * (0.12 + hash(seed, 101) * 0.76)
        const by = h * (0.14 + hash(seed, 102) * 0.22)
        const col = cols[Math.floor(hash(seed, 103) * 3)]
        const rise = 0.55
        if (lt < rise) {
          const q = E.out2(lt / rise)
          const y = lerp(h * 1.02, by, q)
          const y0 = lerp(h * 1.02, by, Math.max(0, E.out2((lt - 0.12) / rise)))
          c.strokeStyle = rgba(col, 0.5 * ka)
          c.lineWidth = Math.max(1.5, u * 0.25)
          c.beginPath()
          c.moveTo(bx, y0)
          c.lineTo(bx, y)
          c.stroke()
          bloom(c, bx, y, u * 1.6, '#FFFFFF', 0.9 * ka, 0.7)
          continue
        }
        const a = lt - rise
        const life = 1.9
        if (a > life) continue
        const fade = 1 - a / life
        if (a < 0.35) bloom(c, bx, by, S * 0.35, col, 0.3 * (1 - a / 0.35) * ka, 0.3)
        bloom(c, bx, by + S * 0.03 * a, S * 0.28, col, 0.12 * fade * fade * ka, 0.3)
        const N = 56
        const R = S * (0.22 + hash(seed, 104) * 0.1)
        const tr = new Path2D()
        const sp = new Path2D()
        const posAt = (dx: number, dy: number, v: number, tm: number): [number, number] => {
          const d = R * v * E.out3(clamp(tm / 1.1))
          return [bx + dx * d, by + dy * d + S * 0.08 * tm * tm]
        }
        for (let i = 0; i < N; i++) {
          const ang = (i / N) * TAU + hash(seed + i, 105) * 0.1
          const v = 0.75 + hash(seed + i, 106) * 0.25
          const dx = Math.cos(ang)
          const dy = Math.sin(ang)
          const [x1, y1] = posAt(dx, dy, v, a)
          const [x0, y0] = posAt(dx, dy, v, Math.max(0, a - 0.22))
          tr.moveTo(x0, y0)
          tr.lineTo(x1, y1)
          const tw = a > 1.1 ? (hash(seed + i + Math.floor(a * 14), 107) < 0.5 ? 1 : 0.15) : 1
          if (tw > 0.5) {
            const r = Math.max(1.2, u * 0.42)
            sp.moveTo(x1 + r, y1)
            sp.arc(x1, y1, r, 0, TAU)
          }
        }
        c.strokeStyle = rgba(col, 0.22 * fade * ka)
        c.lineWidth = Math.max(2, u * 0.8)
        c.stroke(tr)
        c.strokeStyle = rgba(col, 0.75 * fade * ka)
        c.lineWidth = Math.max(1.4, u * 0.3)
        c.stroke(tr)
        c.fillStyle = rgba(mixColor(col, '#FFFFFF', 0.6), 0.95 * fade * ka)
        c.fill(sp)
      }
      c.restore()
    }
  }),
  motion({
    id: 'lx-blinds-shadow',
    name: '百叶窗光影',
    cat: 'light',
    sec: 8,
    build: 1.2,
    note: '午后阳光透过百叶窗打在画面上：整体稍微压暗，一条条倾斜的暖色光带平行排开（边缘柔和），光带像窗外有风一样缓慢平移、轻微摇晃、明暗起伏。电影感独白、午后咖啡、情绪口播、复古港风、侦探 / 悬疑氛围',
    params: [P.color('sun', '光色', '#FFB866'), P.num('angle', '倾斜角度', -24, -70, 70, 1, '°'), P.num('count', '光带数', 7, 3, 14, 1), P.num('dark', '压暗', 0.3, 0, 0.7, 0.01)],
    draw(m) {
      const { c, w, h } = m
      const col = m.col('sun', '#FFB866')
      const ang = (m.n('angle', -24) * Math.PI) / 180
      const n = Math.round(clamp(m.n('count', 7), 3, 14))
      const dark = clamp(m.n('dark', 0.3), 0, 0.7)
      const ka = m.k(0, 1.2, E.io2)
      if (ka <= 0) return
      const R = Math.hypot(w, h)
      const gap = (R * 0.9) / n
      const drift = Math.sin(m.t * 0.25) * gap * 0.35 + m.t * gap * 0.04
      c.save()
      c.fillStyle = `rgba(12,8,4,${dark * ka})`
      c.fillRect(0, 0, w, h)
      c.globalCompositeOperation = 'lighter'
      c.translate(w * 0.5, h * 0.5)
      c.rotate(ang)
      const sway = Math.sin(m.t * 0.7) * 0.012
      c.transform(1, 0, sway, 1, 0, 0)
      const off = ((drift % gap) + gap) % gap
      for (let i = -1; i <= n + 1; i++) {
        const x0 = -R * 0.45 + i * gap + off
        const bw = gap * (0.5 + 0.06 * Math.sin(m.t * 0.5 + i))
        const br = (0.75 + 0.25 * Math.sin(m.t * 0.6 + i * 0.9)) * ka
        c.fillStyle = lin(c, x0, 0, x0 + bw, 0, [
          [0, rgba(col, 0)],
          [0.18, rgba(col, 0.32 * br)],
          [0.82, rgba(col, 0.32 * br)],
          [1, rgba(col, 0)]
        ])
        c.fillRect(x0, -R, bw, R * 2)
      }
      c.restore()
      // 光从一侧来：另一侧柔和衰减
      c.save()
      c.fillStyle = lin(c, 0, 0, w, h, ['rgba(0,0,0,0)', `rgba(8,5,2,${0.18 * ka})`])
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }),

  motion({
    id: 'lx-fireflies',
    name: '萤火虫',
    cat: 'light',
    sec: 10,
    build: 1.2,
    note: '夏夜的萤火虫：一群黄绿色的小光点在画面下半部和两侧慢悠悠地飘，各自走弯弯曲曲的路线，一闪一闪（亮起时有柔光、熄灭后几乎看不见），节奏互不相同。夏天、乡村、童年回忆、浪漫夜景、治愈系、睡前故事',
    params: [P.color('fly', '光色', '#D9F99D'), P.num('count', '数量', 28, 8, 60, 1), P.flag('low', '集中在下半部', true)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('fly', '#D9F99D')
      const n = Math.round(clamp(m.n('count', 28), 8, 60))
      const low = m.b('low', true)
      const ka = m.k(0, 1.2, E.out2)
      if (ka <= 0) return
      const S = Math.min(w, h)
      const core = new Path2D()
      const dim = new Path2D()
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < n; i++) {
        const f1 = 0.13 + hash(i, 111) * 0.12
        const f2 = 0.09 + hash(i, 112) * 0.1
        let x = w * (hash(i, 113) + 0.12 * Math.sin(m.t * f1 + i) + 0.06 * Math.sin(m.t * f2 * 2.3 + i * 3))
        const y = h * ((low ? 0.5 : 0.08) + hash(i, 114) * (low ? 0.48 : 0.86) + 0.08 * Math.sin(m.t * f2 + i * 2) + 0.03 * Math.cos(m.t * f1 * 3 + i))
        x = ((x % w) + w) % w
        const per = 1.6 + hash(i, 115) * 2.4
        const q = fract(m.t / per + hash(i, 116))
        const on = q < 0.4 ? Math.sin((q / 0.4) * Math.PI) : 0
        const lit = (0.08 + 0.92 * on) * ka
        const r = Math.max(1.5, u * (0.4 + hash(i, 117) * 0.3))
        if (on > 0.05) bloom(c, x, y, S * 0.06 * (0.7 + on * 0.5), col, 0.55 * lit, 0.3)
        const tgt = on > 0.12 ? core : dim
        tgt.moveTo(x + r, y)
        tgt.arc(x, y, r, 0, TAU)
        // 正亮着的几只再叠一个白芯
        if (on > 0.5) {
          c.fillStyle = rgba('#FFFFFF', 0.8 * ka * on)
          c.beginPath()
          c.arc(x, y, r * 0.7, 0, TAU)
          c.fill()
        }
      }
      c.fillStyle = rgba(col, 0.75 * ka)
      c.fill(core)
      c.fillStyle = rgba(col, 0.1 * ka)
      c.fill(dim)
      c.restore()
    }
  }),
]

const LIGHT_C: MotionAssetDef[] = [
  motion({
    id: 'lx-disco-spots',
    name: '迪斯科球光点',
    cat: 'light',
    sec: 8,
    build: 0.8,
    note: '迪斯科镜面球反射出来的满墙光点：几十个小椭圆光斑整体朝一个方向缓缓扫过画面（越靠边越被拉长），光斑大小亮度不一、时不时闪一下，可选纯白或彩色，顶部可显示一个闪亮的镜面球。派对、复古舞厅、KTV、年会、生日、「嗨起来」',
    params: [P.pick('tone', '颜色', 'white', [['white', '银白'], ['color', '彩色']]), P.num('count', '光点数', 70, 20, 140, 1), P.num('spin', '转速', 1, 0.2, 3, 0.1, '倍', 'anim'), P.flag('ball', '显示镜面球', true)],
    draw(m) {
      const { c, w, h, u } = m
      const color = m.s('tone', 'white') === 'color'
      const n = Math.round(clamp(m.n('count', 70), 20, 140))
      const spin = m.n('spin', 1)
      const ka = m.k(0, 0.8, E.out2)
      if (ka <= 0) return
      const PAL = color ? ['#FF5CA8', '#5CE1E6', '#FFD166', '#A78BFA'] : ['#FFFFFF', '#E0F2FE', '#FFF7E0', '#FFFFFF']
      const tiers = PAL.map(() => ({ core: new Path2D(), halo: new Path2D() }))
      for (let i = 0; i < n; i++) {
        const x = (fract(hash(i, 121) + m.t * 0.045 * spin * (0.9 + hash(i, 122) * 0.2)) * 1.2 - 0.1) * w
        const y = h * (0.04 + hash(i, 123) * 0.92)
        const nx = x / w - 0.5
        const st = 1 + Math.abs(nx) * 1.4
        const rx = u * (0.5 + hash(i, 124) * 0.9) * st
        const ry = rx / st * 0.85
        const tw = hash(i * 7 + Math.floor(m.t * 6 + hash(i, 125) * 6), 126) < 0.06 ? 1.8 : 1
        const T = tiers[i % tiers.length]
        T.core.moveTo(x + rx * tw, y)
        T.core.ellipse(x, y, rx * tw, ry * tw, 0, 0, TAU)
        T.halo.moveTo(x + rx * 2.4, y)
        T.halo.ellipse(x, y, rx * 2.4, ry * 2.4, 0, 0, TAU)
      }
      c.save()
      c.globalCompositeOperation = 'lighter'
      tiers.forEach((T, k) => {
        c.fillStyle = rgba(PAL[k], 0.1 * ka)
        c.fill(T.halo)
        c.fillStyle = rgba(PAL[k], 0.7 * ka)
        c.fill(T.core)
      })
      if (m.b('ball', true)) {
        const bx = w * 0.5
        const by = h * 0.075
        const br = Math.min(w, h) * 0.06
        c.globalCompositeOperation = 'source-over'
        c.strokeStyle = 'rgba(200,200,210,0.7)'
        c.lineWidth = Math.max(1, u * 0.15)
        c.beginPath()
        c.moveTo(bx, 0)
        c.lineTo(bx, by - br)
        c.stroke()
        c.fillStyle = radial(c, bx - br * 0.3, by - br * 0.3, br * 0.1, br * 1.1, ['#F1F5F9', '#94A3B8', '#334155'])
        c.beginPath()
        c.arc(bx, by, br, 0, TAU)
        c.fill()
        // 镜面小格
        const g = new Path2D()
        for (let r = 1; r < 6; r++) {
          const yy = by - br + (r * 2 * br) / 6
          const hw = Math.sqrt(Math.max(0, br * br - (yy - by) ** 2))
          g.moveTo(bx - hw, yy)
          g.lineTo(bx + hw, yy)
        }
        for (let k = 0; k < 8; k++) {
          const ph = fract(k / 8 + m.t * 0.08 * spin) * Math.PI
          const xx = bx - Math.cos(ph) * br
          g.moveTo(xx, by - br * Math.sin(ph) * 0.98)
          g.lineTo(xx, by + br * Math.sin(ph) * 0.98)
        }
        c.strokeStyle = 'rgba(15,23,42,0.45)'
        c.lineWidth = Math.max(1, u * 0.1)
        c.stroke(g)
        c.globalCompositeOperation = 'lighter'
        const gl = 0.6 + 0.4 * Math.sin(m.t * 5)
        bloom(c, bx - br * 0.35, by - br * 0.35, br * 0.9, '#FFFFFF', 0.5 * gl * ka, 0.5)
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-halo-ring',
    name: '天使光环',
    cat: 'light',
    sec: 6,
    build: 1,
    note: '一圈发光的光环：默认是头顶上方扁扁的「天使光环」（可调成正圆当传送门 / 能量环），先从一点顺时针画满一圈，之后上下轻轻浮动、一段更亮的高光沿着光环绕行，周围有几颗小星光跟着转。夸人「天使」「圣人」「好人一生平安」、乖巧、反差萌、神圣感',
    params: [P.color('ring', '光色', '#FDE68A'), P.num('px', '水平位置', 0.5, 0, 1, 0.01), P.num('py', '垂直位置', 0.18, 0, 1, 0.01), P.num('size', '大小', 16, 6, 45, 1), P.num('tilt', '扁度', 0.28, 0.1, 1, 0.01)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('ring', '#FDE68A')
      const S = Math.min(w, h)
      const rx = (S * clamp(m.n('size', 16), 6, 45)) / 100
      const ry = rx * clamp(m.n('tilt', 0.28), 0.1, 1)
      const kd = m.k(0, 0.9, E.io2)
      if (kd <= 0) return
      const x = w * m.n('px', 0.5)
      const y = h * m.n('py', 0.18) + Math.sin(m.t * 1.6) * S * 0.008
      const p = new Path2D()
      p.ellipse(x, y, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + TAU * kd)
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.lineCap = 'round'
      bloom(c, x, y, rx * 1.5, col, 0.12 * kd, 0.4)
      const layers: Array<[number, number, string]> = [
        [u * 3.2, 0.12, col],
        [u * 1.6, 0.3, col],
        [u * 0.7, 0.8, col],
        [u * 0.25, 0.9, '#FFFFFF']
      ]
      layers.forEach(([lw, a, cc]) => {
        c.strokeStyle = rgba(cc, a)
        c.lineWidth = Math.max(1, lw)
        c.stroke(p)
      })
      if (kd >= 1) {
        const a0 = m.t * 1.8
        const hp = new Path2D()
        hp.ellipse(x, y, rx, ry, 0, a0, a0 + 0.9)
        c.strokeStyle = rgba('#FFFFFF', 0.55)
        c.lineWidth = u * 1.2
        c.stroke(hp)
        const sp = new Path2D()
        for (let i = 0; i < 7; i++) {
          const a = -m.t * 0.9 + (i / 7) * TAU
          const sx = x + Math.cos(a) * rx * 1.12
          const sy = y + Math.sin(a) * ry * 1.6 - ry * 0.2
          const s = u * (0.6 + 0.5 * Math.sin(m.t * 3 + i * 2)) * (0.6 + hash(i, 131) * 0.6)
          if (s > 0) starPath(sp, sx, sy, s)
        }
        c.fillStyle = rgba('#FFFFFF', 0.9)
        c.fill(sp)
      }
      c.restore()
    }
  }),
  motion({
    id: 'lx-paparazzi',
    name: '闪光灯快门',
    cat: 'light',
    sec: 5,
    build: 0.3,
    note: '红毯 / 发布会上的「咔咔咔」闪光灯：画面下方和两侧的人群里此起彼伏地爆出一下下相机闪光（十字长芒的白色星光 + 一团光晕，一闪即逝），闪得密的时候整个画面也跟着轻微发白。明星出场、高光时刻、颁奖、「我火了」、走红毯梗',
    params: [P.num('density', '密度', 1, 0.3, 3, 0.1, '倍'), P.color('flash', '闪光色', '#FFFFFF'), P.flag('frame', '画面跟着发白', true)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('flash', '#FFFFFF')
      const den = clamp(m.n('density', 1), 0.3, 3)
      const ka = m.k(0, 0.2)
      if (ka <= 0) return
      const S = Math.min(w, h)
      const slots = Math.round(14 * den)
      const life = 0.16
      let total = 0
      const cores = new Path2D()
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < slots; i++) {
        const per = 0.7 + hash(i, 141) * 1.4
        const tt = m.t + hash(i, 142) * per
        const cyc = Math.floor(tt / per)
        const lt = tt - cyc * per
        if (lt > life) continue
        const f = 1 - lt / life
        const sd = i * 53 + cyc
        // 位置：下方一排 + 两侧
        const zone = hash(sd, 143)
        const x = zone < 0.6 ? w * hash(sd, 144) : zone < 0.8 ? w * (0.02 + hash(sd, 144) * 0.16) : w * (0.82 + hash(sd, 144) * 0.16)
        const y = zone < 0.6 ? h * (0.72 + hash(sd, 145) * 0.26) : h * (0.3 + hash(sd, 145) * 0.66)
        const s = S * (0.05 + hash(sd, 146) * 0.06) * (0.6 + 0.4 * f)
        bloom(c, x, y, s * 1.6, col, 0.6 * f * ka, 0.5)
        starPath(cores, x, y, s, 0.06)
        // 横竖更长的衍射芒
        cores.rect(x - s * 2.2, y - u * 0.08, s * 4.4, u * 0.16)
        total += f
      }
      c.fillStyle = rgba(col, 0.95 * ka)
      c.fill(cores)
      if (m.b('frame', true) && total > 0) {
        c.fillStyle = rgba(col, Math.min(0.18, total * 0.05) * ka)
        c.fillRect(0, 0, w, h)
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-glitch-light',
    name: '故障光闪',
    cat: 'light',
    sec: 5,
    build: 0.2,
    note: '信号故障风的光效：画面上始终有极淡的扫描线，每隔一会儿爆发一阵「故障」——若干条横向的光带错位闪现，红 / 青两色分离偏移，夹着几个跳动的小色块，持续零点几秒又恢复平静。赛博朋克、黑客、系统崩溃、「我裂开了」、科技转场、悬疑',
    params: [P.num('rate', '故障频率', 0.5, 0.1, 1, 0.05), P.color('c1', '色 1', '#FF2D55'), P.color('c2', '色 2', '#00E5FF'), P.flag('lines', '扫描线', true)],
    draw(m) {
      const { c, w, h, u } = m
      const rate = clamp(m.n('rate', 0.5), 0.1, 1)
      const c1 = m.col('c1', '#FF2D55')
      const c2 = m.col('c2', '#00E5FF')
      const ka = m.k(0, 0.2)
      if (ka <= 0) return
      c.save()
      if (m.b('lines', true)) {
        const g = new Path2D()
        const st = Math.max(3, u * 0.6)
        const off = (m.t * u * 4) % st
        for (let y = off; y < h; y += st) g.rect(0, y, w, Math.max(1, st * 0.35))
        c.fillStyle = `rgba(0,0,0,${0.1 * ka})`
        c.fill(g)
      }
      const burst = Math.floor(m.t * 3)
      const on = hash(burst, 151) < rate * 0.7 || (m.T > 0.15 && m.T < 0.45)
      if (on) {
        const fs = Math.floor(m.t * 24)
        c.globalCompositeOperation = 'lighter'
        const p1 = new Path2D()
        const p2 = new Path2D()
        const pw = new Path2D()
        const nb = 3 + Math.floor(hash(fs, 152) * 5)
        for (let k = 0; k < nb; k++) {
          const y = h * hash(fs * 11 + k, 153)
          const hh = h * (0.004 + hash(fs * 11 + k, 154) ** 2 * 0.05)
          const dx = (hash(fs * 11 + k, 155) - 0.5) * w * 0.06
          const x0 = w * hash(fs * 11 + k, 156) * 0.5
          const bw = w * (0.3 + hash(fs * 11 + k, 157) * 0.7)
          p1.rect(x0 + dx, y, bw, hh)
          p2.rect(x0 - dx, y + hh * 0.3, bw, hh)
          if (hash(fs * 11 + k, 158) < 0.35) pw.rect(x0, y + hh * 0.4, bw * 0.6, Math.max(1, hh * 0.2))
        }
        for (let k = 0; k < 6; k++) {
          if (hash(fs * 5 + k, 159) < 0.5) continue
          const bx = w * hash(fs * 5 + k, 160)
          const by = h * hash(fs * 5 + k, 161)
          const bs = u * (1 + hash(fs * 5 + k, 162) * 4)
            ; (k % 2 ? p1 : p2).rect(bx, by, bs * 1.8, bs)
        }
        c.fillStyle = rgba(c1, 0.32 * ka)
        c.fill(p1)
        c.fillStyle = rgba(c2, 0.32 * ka)
        c.fill(p2)
        c.fillStyle = rgba('#FFFFFF', 0.5 * ka)
        c.fill(pw)
      }
      c.restore()
    }
  }),
  motion({
    id: 'lx-searchlights',
    name: '首映探照灯',
    cat: 'light',
    sec: 8,
    build: 0.8,
    note: '好莱坞首映式 / 电影片头那种从地面往天上打的探照灯：几道宽大的柔边光柱从画面底部升起，各自左右来回摆动、彼此交叉，越往上越淡，底部灯口有亮光。隆重登场、颁奖、开业、20 世纪福克斯式片头、「重磅来袭」',
    params: [P.color('beam', '光色', '#E0F2FE'), P.num('count', '光柱数', 3, 1, 6, 1), P.num('swing', '摆动幅度', 1, 0, 2, 0.1, '倍'), P.num('power', '强度', 1, 0.2, 2, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('beam', '#E0F2FE')
      const n = Math.round(clamp(m.n('count', 3), 1, 6))
      const sw = m.n('swing', 1)
      const ka = m.k(0, 0.8, E.out2) * m.n('power', 1)
      if (ka <= 0) return
      const R = Math.hypot(w, h) * 1.1
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < n; i++) {
        const bx = n === 1 ? w / 2 : w * (0.15 + (0.7 * i) / (n - 1))
        const by = h * 1.03
        const a = -Math.PI / 2 + ((bx / w - 0.5) * 0.5) + Math.sin(m.t * (0.45 + hash(i, 171) * 0.3) + i * 2.1) * 0.42 * sw
        const half = 0.05 + hash(i, 172) * 0.03
        const dx = Math.cos(a)
        const dy = Math.sin(a)
        c.beginPath()
        c.moveTo(bx - dy * u * 1.2, by + dx * u * 1.2)
        c.lineTo(bx + Math.cos(a - half) * R, by + Math.sin(a - half) * R)
        c.lineTo(bx + Math.cos(a + half) * R, by + Math.sin(a + half) * R)
        c.lineTo(bx + dy * u * 1.2, by - dx * u * 1.2)
        c.closePath()
        c.fillStyle = lin(c, bx, by, bx + dx * R * 0.9, by + dy * R * 0.9, [rgba(col, 0.32 * ka), rgba(col, 0.1 * ka), rgba(col, 0)])
        c.fill()
        // 光柱中线更亮一点
        c.beginPath()
        c.moveTo(bx, by)
        c.lineTo(bx + Math.cos(a - half * 0.35) * R, by + Math.sin(a - half * 0.35) * R)
        c.lineTo(bx + Math.cos(a + half * 0.35) * R, by + Math.sin(a + half * 0.35) * R)
        c.closePath()
        c.fillStyle = lin(c, bx, by, bx + dx * R * 0.7, by + dy * R * 0.7, [rgba('#FFFFFF', 0.22 * ka), rgba('#FFFFFF', 0)])
        c.fill()
        bloom(c, bx, by - u, u * 10, col, 0.7 * ka, 0.5)
      }
      c.restore()
    }
  }),

  motion({
    id: 'lx-aurora-veil',
    name: '极光帘幕',
    cat: 'light',
    sec: 10,
    build: 1.2,
    note: '只挂在画面上半部的一幅极光：由成百上千根竖向光丝组成的「帘幕」，沿一条缓慢起伏的弧线排开，底边亮绿、往上渐变成青色和紫红再消失，光丝明暗像被风吹一样一波波流动。叠在夜空、雪山、湖面画面上，旅行、北欧、浪漫、许愿、治愈',
    params: [P.color('c1', '底色', '#34F5A4'), P.color('c2', '中段', '#22D3EE'), P.color('c3', '顶色', '#C084FC'), P.num('height', '帘幕高度', 0.36, 0.15, 0.7, 0.01), P.num('power', '强度', 1, 0.2, 2, 0.1)],
    draw(m) {
      const { c, w, h } = m
      const c1 = m.col('c1', '#34F5A4')
      const c2 = m.col('c2', '#22D3EE')
      const c3 = m.col('c3', '#C084FC')
      const H = h * clamp(m.n('height', 0.36), 0.15, 0.7) * (m.P ? 0.62 : 1)
      const ka = m.k(0, 1.2, E.out2) * m.n('power', 1)
      if (ka <= 0) return
      // 每根光丝是一条有自己竖向渐变的柔边窄条：顶端淡紫 → 青 → 底边亮绿，底边下方很快淡出。
      // 光丝互相重叠（宽度 > 间距），整体是一幅连续的帘幕，亮暗波纹沿帘幕横向流动。
      const N = 90
      const sw = w / N
      const y0 = h * 0.03
      const base = (x: number): number => y0 + H * (0.78 + 0.14 * Math.sin((x / w) * 5.2 + m.t * 0.35) + 0.07 * Math.sin((x / w) * 13 - m.t * 0.6))
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < N; i++) {
        const x = (i + 0.5) * sw
        const wave = 0.5 + 0.5 * Math.sin(i * 0.3 - m.t * 1.4) * Math.sin(i * 0.09 + m.t * 0.5)
        const br = (0.25 + 0.75 * wave) * (0.75 + 0.25 * hash(i, 181)) * ka
        // 边缘处帘幕自然变淡
        const edge = Math.min(1, Math.min(x, w - x) / (w * 0.12))
        if (br * edge < 0.02) continue
        const yb = base(x)
        const top = yb - H * (0.6 + 0.22 * Math.sin(i * 0.1 + m.t * 0.2) + 0.12 * Math.sin(i * 0.29 - m.t * 0.3))
        const yEnd = yb + H * 0.06
        const a = br * edge
        c.fillStyle = lin(c, 0, top, 0, yEnd, [
          [0, rgba(c3, 0)],
          [0.3, rgba(c3, 0.12 * a)],
          [0.62, rgba(c2, 0.2 * a)],
          [0.9, rgba(c1, 0.42 * a)],
          [1, rgba(c1, 0)]
        ])
        c.fillRect(x - sw * 0.9, top, sw * 1.8, yEnd - top)
      }
      c.restore()
    }
  }),
  motion({
    id: 'lx-wand-trail',
    name: '魔法棒拖尾',
    cat: 'light',
    sec: 6,
    build: 0.4,
    note: '像挥魔法棒一样：一颗明亮的星光在画面里划出流畅的「∞」形轨迹，身后拖着一条渐隐的光带和一路洒落的小星屑（星屑会慢慢往下飘、变小、闪烁消失）。变身、魔法、施法、「变变变」、惊喜揭晓、童话、美妆变美前后',
    params: [P.color('head', '星光色', '#FFFFFF'), P.color('dust', '星屑色', '#FDE68A'), P.num('size', '轨迹大小', 1, 0.4, 1.4, 0.05, '倍'), P.num('pace', '速度', 1, 0.3, 2.5, 0.1, '倍', 'anim')],
    draw(m) {
      const { c, w, h, u } = m
      const hc = m.col('head', '#FFFFFF')
      const dc = m.col('dust', '#FDE68A')
      const sz = m.n('size', 1)
      const pace = m.n('pace', 1)
      const ka = m.k(0, 0.3)
      if (ka <= 0) return
      const S = Math.min(w, h)
      const at = (tm: number): [number, number] => {
        const q = tm * 0.9 * pace
        return [w / 2 + Math.sin(q) * w * 0.36 * sz, h * 0.46 + Math.sin(q * 2 + 0.4) * h * 0.2 * sz]
      }
      const t = m.T
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.lineCap = 'round'
      c.lineJoin = 'round'
      // 光带
      const SEG = 12
      const span = 0.55
      for (let s = 0; s < SEG; s++) {
        const t0 = t - span + (span * s) / SEG
        const t1 = t0 + span / SEG + 0.01
        if (t1 < 0) continue
        const p = new Path2D()
        for (let k = 0; k <= 4; k++) {
          const [x, y] = at(Math.max(0, lerp(t0, t1, k / 4)))
          if (k === 0) p.moveTo(x, y)
          else p.lineTo(x, y)
        }
        const f = (s + 1) / SEG
        c.strokeStyle = rgba(dc, 0.16 * f * ka)
        c.lineWidth = u * 2.4 * f
        c.stroke(p)
        c.strokeStyle = rgba(hc, 0.75 * f * f * ka)
        c.lineWidth = Math.max(1, u * 0.45 * f)
        c.stroke(p)
      }
      // 星屑：按生成时刻采样，年龄分 3 档
      const dt = 0.035
      const tiers = [new Path2D(), new Path2D(), new Path2D()]
      const life = 1.4
      const j0 = Math.floor(t / dt)
      for (let j = j0; j > j0 - life / dt && j >= 0; j--) {
        const born = j * dt
        const age = t - born
        if (age < 0) continue
        for (let k = 0; k < 2; k++) {
          const id = j * 2 + k
          const [x0, y0] = at(born)
          const x = x0 + (hash(id, 191) - 0.5) * S * 0.06 * (0.3 + age)
          const y = y0 + (hash(id, 192) - 0.5) * S * 0.04 + age * age * S * 0.08 + age * S * 0.02
          const f = 1 - age / life
          const tw = hash(id + Math.floor(t * 10), 193) < 0.25 ? 0.4 : 1
          const s = u * (0.5 + hash(id, 194) * 1.1) * f * tw
          if (s <= 0.2) continue
          starPath(tiers[f > 0.66 ? 2 : f > 0.33 ? 1 : 0], x, y, s, 0.14)
        }
      }
      tiers.forEach((p, k) => {
        c.fillStyle = rgba(k === 2 ? hc : dc, [0.35, 0.65, 0.95][k] * ka)
        c.fill(p)
      })
      const [hx, hy] = at(t)
      bloom(c, hx, hy, S * 0.08, dc, 0.5 * ka, 0.35)
      const hp = new Path2D()
      starPath(hp, hx, hy, u * 3.2 * (0.9 + 0.1 * Math.sin(t * 12)), 0.1)
      c.fillStyle = rgba(hc, ka)
      c.fill(hp)
      c.restore()
    }
  }),

  motion({
    id: 'lx-edge-pulse',
    name: '边缘脉冲光',
    cat: 'light',
    sec: 4,
    build: 0.4,
    note: '画面四周一圈向内渗的彩色光晕随节奏脉动：「心跳」是扑通扑通的双拍（心动、紧张、告白），「警报」是急促的红光一亮一灭（危险、警告、倒计时），「呼吸」是缓慢的一明一暗（冥想、放松、情绪）。只照亮边缘，不挡中间的人',
    params: [P.color('pulse', '光色', '#FF2D55'), P.pick('beat', '节奏', 'heart', [['heart', '心跳'], ['alarm', '警报'], ['breath', '呼吸']]), P.num('depth', '向内深度', 0.35, 0.1, 0.7, 0.01), P.num('power', '强度', 1, 0.2, 2, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('pulse', '#FF2D55')
      const beat = m.s('beat', 'heart')
      const depth = clamp(m.n('depth', 0.35), 0.1, 0.7)
      const ka = m.k(0, 0.4) * m.n('power', 1)
      if (ka <= 0) return
      let v: number
      if (beat === 'alarm') {
        const q = fract(m.t / 0.8)
        v = q < 0.45 ? 1 - (q / 0.45) * 0.3 : 0.08
      } else if (beat === 'breath') v = 0.25 + 0.75 * (0.5 - 0.5 * Math.cos((m.t / 4) * TAU))
      else {
        const q = fract(m.t / 1.05)
        v = 0.32 + Math.exp(-((q - 0.05) ** 2) / 0.0018) * 0.68 + Math.exp(-((q - 0.27) ** 2) / 0.0025) * 0.5
      }
      v = clamp(v)
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.translate(w / 2, h / 2)
      c.scale(w / Math.min(w, h), h / Math.min(w, h))
      const R = Math.min(w, h) * 0.72
      c.fillStyle = radial(c, 0, 0, R * (1 - depth), R, [rgba(col, 0), rgba(col, 0.22 * v * ka), rgba(col, 0.6 * v * ka)])
      c.fillRect(-R * 1.5, -R * 1.5, R * 3, R * 3)
      c.restore()
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.strokeStyle = rgba(col, 0.6 * v * ka)
      c.lineWidth = Math.max(2, u * 0.5)
      c.strokeRect(u * 0.25, u * 0.25, w - u * 0.5, h - u * 0.5)
      c.restore()
    }
  }),
  motion({
    id: 'lx-film-burn',
    name: '胶片烧灼',
    cat: 'light',
    sec: 2.4,
    build: 0.2,
    note: '老胶片在放映机里被烧穿的转场光：从画面一侧猛地涌进一团团白热的光斑（中心白得发烫、外圈是橙红的灼烧边），光斑迅速膨胀、翻滚、几乎吞没整个画面，中间伴随几下频闪，然后快速退去露出下一镜头。复古转场、回忆切换、MV 卡点、情绪爆发',
    params: [P.color('hot', '灼烧色', '#FF6A1A'), P.pick('side', '涌入方向', 'right', [['right', '右侧'], ['left', '左侧'], ['bottom', '底部']]), P.num('peak', '最亮时刻', 0.9, 0.3, 2, 0.05, '秒', 'anim')],
    draw(m) {
      const { c, w, h } = m
      const hot = m.col('hot', '#FF6A1A')
      const side = m.s('side', 'right')
      const pk = clamp(m.n('peak', 0.9), 0.3, 2)
      const t = m.T
      const grow = E.in2(clamp(t / pk))
      const fall = 1 - E.out2(clamp((t - pk) / 0.7))
      const k = grow * fall
      if (k <= 0.003) return
      const S = Math.max(w, h)
      const flick = 0.82 + 0.18 * hash(Math.floor(t * 18), 201)
      const ox = side === 'left' ? -w * 0.05 : side === 'bottom' ? w * 0.5 : w * 1.05
      const oy = side === 'bottom' ? h * 1.05 : h * 0.5
      const ix = side === 'left' ? 1 : side === 'bottom' ? 0 : -1
      const iy = side === 'bottom' ? -1 : 0
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 6; i++) {
        const reach = S * (0.1 + hash(i, 202) * 0.55) * grow
        const lat = (hash(i, 203) - 0.5) * S * 0.7
        const x = ox + ix * reach + (iy !== 0 ? lat : 0) + Math.sin(t * 3 + i) * S * 0.02
        const y = oy + iy * reach + (iy === 0 ? lat : 0) + Math.cos(t * 2.6 + i * 2) * S * 0.02
        const r = S * (0.18 + hash(i, 204) * 0.22) * (0.4 + grow * 0.9)
        // 外圈橙红 → 中间黄白 → 内核纯白
        c.fillStyle = radial(c, x, y, 0, r, [
          [0, rgba('#FFFFFF', 0.95 * k * flick)],
          [0.3, rgba('#FFE7B0', 0.7 * k * flick)],
          [0.62, rgba(hot, 0.45 * k * flick)],
          [0.85, rgba(mixColor(hot, '#7A0A00', 0.5), 0.18 * k)],
          [1, rgba(hot, 0)]
        ])
        c.fillRect(x - r, y - r, r * 2, r * 2)
      }
      // 最亮时整屏过曝
      c.fillStyle = rgba('#FFF4E0', 0.5 * Math.max(0, k - 0.4) * flick)
      c.fillRect(0, 0, w, h)
      c.restore()
    }
  }),

  motion({
    id: 'lx-marquee-bulbs',
    name: '跑马灯泡框',
    cat: 'light',
    sec: 6,
    build: 0.6,
    note: '百老汇剧院招牌 / 化妆镜那样的一圈灯泡边框：沿画面四边整齐排列着暖黄色小灯泡，亮着的灯泡有白芯和柔光、灭着的只剩暗黄玻璃，灯光可以「追逐」绕圈跑、「交替」闪或「全亮呼吸」。综艺开场、颁奖、复古舞台、马戏团、生日、化妆间 vlog',
    params: [P.color('bulb', '灯泡色', '#FFC94D'), P.pick('mode', '闪法', 'chase', [['chase', '追逐'], ['alt', '交替'], ['all', '全亮呼吸']]), P.num('gap', '灯泡间距', 5, 3, 10, 0.5), P.num('inset', '内缩', 2.4, 0.5, 8, 0.1)],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('bulb', '#FFC94D')
      const mode = m.s('mode', 'chase')
      const gap = u * clamp(m.n('gap', 5), 3, 10)
      const ins = u * clamp(m.n('inset', 2.4), 0.5, 8)
      const ka = m.k(0, 0.6, E.out2)
      if (ka <= 0) return
      const W = w - ins * 2
      const H = h - ins * 2
      const nx = Math.max(2, Math.round(W / gap))
      const ny = Math.max(2, Math.round(H / gap))
      const pts: Array<[number, number]> = []
      for (let i = 0; i < nx; i++) pts.push([ins + (W * i) / nx, ins])
      for (let i = 0; i < ny; i++) pts.push([ins + W, ins + (H * i) / ny])
      for (let i = 0; i < nx; i++) pts.push([ins + W - (W * i) / nx, ins + H])
      for (let i = 0; i < ny; i++) pts.push([ins, ins + H - (H * i) / ny])
      const r = u * 1.05
      const lit = new Path2D()
      const off = new Path2D()
      const coreP = new Path2D()
      const step = Math.floor(m.t * 8)
      const onCount = Math.floor(pts.length * clamp(m.T / 0.6))
      c.save()
      c.globalCompositeOperation = 'lighter'
      let breath = 1
      if (mode === 'all') breath = 0.6 + 0.4 * Math.sin(m.t * 2.4)
      pts.forEach(([x, y], i) => {
        let on: boolean
        if (i > onCount) on = false
        else if (mode === 'chase') on = (i - step + pts.length * 3) % 3 !== 0
        else if (mode === 'alt') on = (i + Math.floor(m.t * 2.5)) % 2 === 0
        else on = true
        if (on) {
          bloom(c, x, y, r * 4.2, col, 0.32 * ka * breath, 0.35)
          lit.moveTo(x + r, y)
          lit.arc(x, y, r, 0, TAU)
          coreP.moveTo(x + r * 0.45, y)
          coreP.arc(x, y, r * 0.45, 0, TAU)
        } else {
          off.moveTo(x + r, y)
          off.arc(x, y, r, 0, TAU)
        }
      })
      c.fillStyle = rgba(col, 0.9 * ka * breath)
      c.fill(lit)
      c.fillStyle = rgba('#FFFFFF', 0.95 * ka * breath)
      c.fill(coreP)
      c.globalCompositeOperation = 'source-over'
      c.fillStyle = rgba(mixColor(col, '#3A2600', 0.6), 0.75 * ka)
      c.fill(off)
      c.restore()
    }
  }),
  // C-NEXT
]

export const LIGHT: MotionAssetDef[] = [...LIGHT_A, ...LIGHT_B, ...LIGHT_C]
