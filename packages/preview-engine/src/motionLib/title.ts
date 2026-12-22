/**
 * 元件 · 标题（ttl-）：片头 / 段落大标题。每个是一种独立的排版语言——电影片名、遮罩上升、
 * 错位拼合、霓虹招牌、手写签名、立体厚字、粒子聚字、竖排书法、杂志封面、卷轴……
 * 文案槽位：text 主标题、text2 副标题 / 眉题（个别有 text3）。压在实拍上的字一律带暗底或 HALO 投影。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  arcText,
  barcode,
  blink,
  dot,
  glass,
  onColor,
  radial,
  spring,
  star,
  typed,
  card,
  chars,
  clamp,
  clipRect,
  fillRR,
  fract,
  glow,
  hash,
  lerp,
  lin,
  lineCount,
  measure,
  mixColor,
  motion,
  para,
  pill,
  plain,
  rgba,
  rich,
  scramble,
  setFont,
  shade,
  shineFill,
  text,
  zone,
  type C,
  type M
} from './kit'

const INK = '#0B0D12'

/** 标题的垂直位置（参数 ypos，竖屏默认更靠上一点） */
function Y(m: M, def = 0.42): number {
  return m.h * clamp(m.n('ypos', m.P ? Math.min(def, 0.36) : def), 0.08, 0.92)
}

const ypos = (def = 0.42) => P.num('ypos', '垂直位置', def, 0.08, 0.92, 0.01)

/** 文字背后一团柔和的暗晕，让字在亮画面上也读得出（不画硬边底板） */
function backShade(c: C, x: number, y: number, rw: number, rh: number, a: number): void {
  if (a <= 0) return
  c.save()
  c.translate(x, y)
  c.scale(1, rh / rw)
  const g = c.createRadialGradient(0, 0, 0, 0, 0, rw)
  g.addColorStop(0, `rgba(0,0,0,${0.5 * a})`)
  g.addColorStop(0.55, `rgba(0,0,0,${0.28 * a})`)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  c.fillStyle = g
  c.fillRect(-rw, -rw, rw * 2, rw * 2)
  c.restore()
}

/**
 * 把一行字栅格化后取样成点（单位 = 字号，原点在文字中心），按文字缓存。
 * 只在第一次遇到这串字时画一次离屏画布；没有 document（极端环境）时返回空数组，调用方退回普通文字。
 */
const PT_CACHE = new Map<string, Array<[number, number]>>()
function textPoints(s: string, weight: number, max = 1400): Array<[number, number]> {
  const key = `${weight}|${s}`
  const hit = PT_CACHE.get(key)
  if (hit) return hit
  if (typeof document === 'undefined' || !s) return []
  const FS = 120
  const cv = document.createElement('canvas')
  const g = cv.getContext('2d', { willReadFrequently: true })
  if (!g) return []
  setFont(g, FS, weight)
  const tw = Math.ceil(g.measureText(s).width) + 20
  cv.width = Math.max(1, tw)
  cv.height = Math.round(FS * 1.5)
  setFont(g, FS, weight)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#FFF'
  g.fillText(s, cv.width / 2, cv.height / 2)
  const data = g.getImageData(0, 0, cv.width, cv.height).data
  let step = 3
  let out: Array<[number, number]> = []
  for (; ;) {
    out = []
    for (let yy = 0; yy < cv.height; yy += step) {
      for (let xx = 0; xx < cv.width; xx += step) {
        if (data[(yy * cv.width + xx) * 4 + 3] > 140) out.push([(xx - cv.width / 2) / FS, (yy - cv.height / 2) / FS])
      }
    }
    if (out.length <= max || step > 12) break
    step++
  }
  if (PT_CACHE.size > 40) PT_CACHE.clear()
  PT_CACHE.set(key, out)
  return out
}

const TITLE_A: MotionAssetDef[] = [
  motion({
    id: 'ttl-cinema-reveal',
    name: '电影片名',
    cat: 'title',
    sec: 5,
    build: 2.6,
    note: '院线电影片名的出法：衬线大字从很宽的字距慢慢收拢到正常（同时淡入），上下两条金色细线从中间向两侧延展，底下一行小号宽字距的英文 / 副标题最后浮现，字后有一团柔和暗晕保证可读。纪录片、vlog 片头、品牌故事、情绪短片',
    params: [P.text('text', '片名', '漫长的季节'), P.text('text2', '副标题', 'A  JOURNEY  OF  FAREWELL'), P.accent('#E8C77A'), ypos(0.45)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E8C77A')
      const y = Y(m, 0.45)
      const size = m.P ? u * 9 : u * 8
      const k = m.k(0, 2.4, E.out3)
      const title = m.s('text')
      const ls = lerp(size * 0.9, size * 0.22, k)
      const tw = Math.min(z.W, measure(c, title, { size, weight: 600, fam: 'serif', ls }))
      backShade(c, z.cx, y, tw * 0.75 + size, size * 1.6, m.k(0, 1))
      text(c, title, z.cx, y, { size, weight: 600, fam: 'serif', color: '#FFFFFF', ls, a: clamp(k * 1.4), maxW: z.W, shadow: HALO, blur: u * 1.2 })
      const kl = m.k(0.6, 1.4, E.io3)
      if (kl > 0) {
        const half = (tw / 2 + size * 0.4) * kl
        const lw = Math.max(1, u * 0.14)
        c.fillStyle = lin(c, z.cx - half, 0, z.cx + half, 0, [rgba(acc, 0), rgba(acc, 0.95), rgba(acc, 0)])
        c.fillRect(z.cx - half, y - size * 0.82, half * 2, lw)
        c.fillRect(z.cx - half, y + size * 0.78, half * 2, lw)
      }
      const sub = m.s('text2')
      const ks = m.k(1.5, 1, E.out2)
      if (sub && ks > 0) text(c, sub, z.cx, y + size * 1.25 + (1 - ks) * u, { size: size * 0.28, weight: 500, fam: 'en', color: acc, ls: size * 0.12, a: ks, maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'ttl-mask-rise',
    name: '遮罩上升标题',
    cat: 'title',
    sec: 4,
    build: 1.6,
    note: '两行粗体大字从各自的「隐形遮罩线」下面升起来（像从地平线里冒出），第二行先有一块强调色色块从左向右擦出，字再在色块上升起，行首有一小段引导短线。知识口播的段落标题、观点开场、「今天讲清楚」',
    params: [P.text('text', '第一行', '把复杂的事'), P.text('text2', '第二行（色块上）', '讲简单'), P.accent('#FF5A36'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5A36')
      const y = Y(m, 0.42)
      const size = m.P ? u * 10 : u * 10.5
      const center = m.P
      const x = center ? z.cx : z.L + u * 3
      const align = center ? 'center' : 'left'
      const l1 = m.s('text')
      const l2 = m.s('text2')
      const w2 = Math.min(z.W, measure(c, l2, { size: size * 1.08, weight: 900 }))
      const y1 = y - size * 0.62
      const y2 = y + size * 0.66
      // 引导短线
      const kd = m.k(0, 0.4, E.out3)
      if (!center && kd > 0) fillRR(c, x - u * 3, y1 - u * 0.3, u * 2 * kd, u * 0.6, u * 0.3, acc)
      const rise = (s: string, yy: number, sz: number, t0: number, col: string): void => {
        const k = m.k(t0, 0.7, E.out4)
        if (k <= 0) return
        clipRect(c, 0, yy - sz * 0.75, m.w, sz * 1.45)
        text(c, s, x, yy + (1 - k) * sz * 1.3, { size: sz, weight: 900, color: col, align, maxW: z.W, shadow: col === '#FFFFFF' ? HALO : undefined, blur: u * 1.2 })
        c.restore()
      }
      rise(l1, y1, size, 0.1, '#FFFFFF')
      const kb = m.k(0.45, 0.55, E.io3)
      if (kb > 0) {
        const bw = w2 + size * 0.5
        const bx = center ? z.cx - bw / 2 : x - size * 0.25
        fillRR(c, bx, y2 - size * 0.66, bw * kb, size * 1.32, u * 0.6, acc)
      }
      rise(l2, y2, size * 1.08, 0.75, '#FFFFFF')
    }
  }),
  motion({
    id: 'ttl-split-slide',
    name: '错位拼合',
    cat: 'title',
    sec: 4,
    build: 1.4,
    note: '大标题被横向切成上下两半：上半从左边、下半从右边同时滑进来，在中间严丝合缝地拼合（拼合瞬间切缝亮一下再消失），副标题随后从切缝处展开。运动、潮流、街头、对决、反转类标题',
    params: [P.text('text', '主标题', '拒绝内耗'), P.text('text2', '副标题', '— 30 天情绪自救计划 —'), P.accent('#3DF5C8'), ypos(0.42)],
    draw(m) {
      const { c, w, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#3DF5C8')
      const y = Y(m, 0.42)
      const size = m.P ? u * 13 : u * 12
      const title = m.s('text')
      const k = m.k(0, 0.9, E.out4)
      const off = (1 - k) * w * 0.7
      const o = { size, weight: 900, color: '#FFFFFF', maxW: z.W, shadow: HALO, blur: u * 1.4 } as const
      clipRect(c, 0, y - size, w, size)
      text(c, title, z.cx - off, y, o)
      c.restore()
      clipRect(c, 0, y, w, size)
      text(c, title, z.cx + off, y, o)
      c.restore()
      // 拼合瞬间的切缝闪光
      const kf = m.k(0.85, 0.5, E.out2)
      if (kf > 0 && kf < 1) {
        const tw = Math.min(z.W, measure(c, title, { size, weight: 900 }))
        const a = Math.sin(kf * Math.PI)
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, z.cx - tw * 0.7, 0, z.cx + tw * 0.7, 0, [rgba(acc, 0), rgba(acc, a), rgba(acc, 0)])
        c.fillRect(z.cx - tw * 0.7, y - u * 0.25, tw * 1.4, u * 0.5)
        c.restore()
      }
      const sub = m.s('text2')
      const ks = m.k(1, 0.6, E.out3)
      if (sub && ks > 0) {
        const ss = size * 0.26
        const sw = Math.min(z.W, measure(c, sub, { size: ss, weight: 700, ls: ss * 0.15 }) + ss * 2)
        clipRect(c, z.cx - (sw / 2) * ks, y + size * 0.62, sw * ks, ss * 2)
        text(c, sub, z.cx, y + size * 0.62 + ss, { size: ss, weight: 700, color: acc, ls: ss * 0.15, maxW: z.W, shadow: HALO, blur: u })
        c.restore()
      }
    }
  }),

  motion({
    id: 'ttl-box-stamp',
    name: '粗框标题',
    cat: 'title',
    sec: 4,
    build: 1.6,
    note: '一个粗白线方框先沿四边画出来，四角伸出小十字刻度，标题大字随后「砸」进框里（从放大落到原尺寸、画面轻震），框左上角断开处嵌一个期数 / 栏目小标签。栏目片头、系列视频封面式标题、街头潮牌风',
    params: [P.text('text', '主标题', '月薪三千怎么存钱'), P.text('text2', '角标', 'EP.12'), P.accent('#FFE14A'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFE14A')
      const y = Y(m, 0.42)
      const size = m.P ? u * 8 : u * 8.6
      const title = m.s('text')
      const tw = Math.min(z.W - size * 1.2, measure(c, title, { size, weight: 900 }))
      const bw = tw + size * 1.2
      const bh = size * 2.1
      const x0 = z.cx - bw / 2
      const y0 = y - bh / 2
      const lw = Math.max(2, u * 0.9)
      const kf = m.k(0, 0.8, E.io3)
      backShade(c, z.cx, y, bw * 0.7, bh, m.k(0, 0.6))
      // 方框：从左上角标签缺口之后开始顺时针画
      const gap = measure(c, m.s('text2'), { size: size * 0.36, weight: 800 }) + size * 0.6
      const per = bw * 2 + bh * 2
      const pts: Array<[number, number]> = [
        [x0 + size * 0.3 + gap, y0],
        [x0 + bw, y0],
        [x0 + bw, y0 + bh],
        [x0, y0 + bh],
        [x0, y0],
        [x0 + size * 0.3, y0]
      ]
      c.save()
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = lw
      c.lineJoin = 'miter'
      c.shadowColor = HALO
      c.shadowBlur = u
      let left = per * kf
      c.beginPath()
      c.moveTo(pts[0][0], pts[0][1])
      for (let i = 1; i < pts.length && left > 0; i++) {
        const [ax, ay] = pts[i - 1]
        const [bx, by] = pts[i]
        const L = Math.hypot(bx - ax, by - ay)
        const f = Math.min(1, left / L)
        c.lineTo(lerp(ax, bx, f), lerp(ay, by, f))
        left -= L
      }
      c.stroke()
      c.restore()
      // 四角刻度
      const kc = m.k(0.7, 0.4, E.out3)
      if (kc > 0) {
        const t = size * 0.28 * kc
        c.strokeStyle = acc
        c.lineWidth = Math.max(1.5, lw * 0.5)
        c.beginPath()
        for (const [cx, cy] of [[x0, y0], [x0 + bw, y0], [x0 + bw, y0 + bh], [x0, y0 + bh]]) {
          c.moveTo(cx - t, cy)
          c.lineTo(cx + t, cy)
          c.moveTo(cx, cy - t)
          c.lineTo(cx, cy + t)
        }
        c.stroke()
      }
      // 角标
      const kb = m.k(0.5, 0.4, E.outBack)
      if (kb > 0) text(c, m.s('text2'), x0 + size * 0.3 + gap / 2, y0, { size: size * 0.36 * kb, weight: 800, fam: 'en', color: acc, shadow: HALO, blur: u })
      // 标题砸入
      const kt = m.k(0.8, 0.35, E.in2)
      if (kt > 0) {
        let dx = 0
        let dy = 0
        if (m.T > 1.15 && m.T < 1.45) {
          const a = (1 - (m.T - 1.15) / 0.3) * u * 0.6
          dx = Math.sin(m.T * 90) * a
          dy = Math.cos(m.T * 70) * a
        }
        c.save()
        c.translate(z.cx + dx, y + dy)
        const s = lerp(1.8, 1, kt)
        c.scale(s, s)
        text(c, title, 0, 0, { size, weight: 900, color: '#FFFFFF', maxW: tw, a: kt, shadow: HALO, blur: u * 1.2 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'ttl-kinetic-stack',
    name: '两端对齐堆叠',
    cat: 'title',
    sec: 4.5,
    build: 1.6,
    note: '杂志 / 海报式的堆叠大字：用「|」分成几行，每一行自动调字号让左右两端严格对齐成一个整齐的字块（字少的行字更大），各行交替从左右两侧滑入、白色和强调色交替，行间有细分隔线。观点海报、金句、开场宣言、穿搭 / 潮流',
    params: [P.text('text', '各行（用 | 分隔）', '先活下来|再活得|漂亮一点'), P.accent('#FF4D8D'), P.num('block', '字块宽度', 0.52, 0.25, 0.9, 0.01), ypos(0.45)],
    draw(m) {
      const { c, w, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF4D8D')
      const lines = m
        .s('text')
        .split(/[|｜\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5)
      if (!lines.length) return
      const W0 = m.P ? z.W * 0.86 : Math.min(z.W, w * clamp(m.n('block', 0.52), 0.25, 0.9))
      const sizes = lines.map((s) => Math.min(u * 18, (100 * W0) / Math.max(1, measure(c, s, { size: 100, weight: 900 }))))
      const gapY = u * 1.2
      const total = sizes.reduce((a, b) => a + b * 0.98, 0) + gapY * (lines.length - 1)
      let yy = Y(m, 0.45) - total / 2
      backShade(c, z.cx, Y(m, 0.45), W0 * 0.8, total * 1.1, m.k(0, 0.6))
      lines.forEach((s, i) => {
        const sz = sizes[i]
        const cy = yy + sz * 0.49
        const k = m.k(0.1 + i * 0.22, 0.7, E.out4)
        const dir = i % 2 ? 1 : -1
        if (k > 0) {
          text(c, s, z.cx + dir * (1 - k) * w * 0.6, cy + sz * 0.04, { size: sz, weight: 900, color: i % 2 ? acc : '#FFFFFF', a: clamp(k * 2), shadow: HALO, blur: u })
        }
        if (i < lines.length - 1) {
          const kl = m.k(0.5 + i * 0.22, 0.6, E.io3)
          if (kl > 0) c.fillStyle = rgba('#FFFFFF', 0.7)
          if (kl > 0) c.fillRect(z.cx - (W0 / 2) * kl, yy + sz * 0.98 + gapY / 2 - Math.max(1, u * 0.08), W0 * kl, Math.max(1.5, u * 0.16))
        }
        yy += sz * 0.98 + gapY
      })
    }
  }),

  motion({
    id: 'ttl-glitch-title',
    name: '故障标题',
    cat: 'title',
    sec: 4,
    build: 1.4,
    note: '赛博故障风标题：大字一出现就剧烈「花屏」——红青两色分离、横向切片错位抖动，零点几秒后稳定下来，之后每隔一会儿再轻微闪一下；副标题用乱码逐字解码出来。科技、游戏、黑客、悬疑、「系统提示」类开场',
    params: [P.text('text', '主标题', '信息茧房'), P.text('text2', '副标题', 'SYSTEM ERROR // 你看到的都是你想看的'), P.color('c1', '分离色 1', '#FF2D55'), P.color('c2', '分离色 2', '#00E5FF'), ypos(0.42)],
    draw(m) {
      const { c, w, u } = m
      const z = zone(m)
      const c1 = m.col('c1', '#FF2D55')
      const c2 = m.col('c2', '#00E5FF')
      const y = Y(m, 0.42)
      const size = m.P ? u * 12 : u * 11
      const title = m.s('text')
      const ka = m.k(0, 0.15)
      if (ka <= 0) return
      const T = m.T
      // 故障强度：开场 0–0.9 秒强，之后每 2.6 秒小闪一次
      const late = T > 0.9 ? Math.max(0, 1 - Math.abs(((T - 0.9) % 2.6) - 1.3) / 0.12) * 0.5 : 0
      const g = T < 0.9 ? 1 - E.in2(T / 0.9) * 0.85 : late
      const fs = Math.floor(T * 20)
      const o = { size, weight: 900, maxW: z.W } as const
      backShade(c, z.cx, y, size * 3.5, size * 1.8, ka)
      if (g > 0.02) {
        const d = u * 1.6 * g
        c.save()
        c.globalCompositeOperation = 'lighter'
        text(c, title, z.cx - d + (hash(fs, 1) - 0.5) * d, y, { ...o, color: rgba(c1, 0.85) })
        text(c, title, z.cx + d + (hash(fs, 2) - 0.5) * d, y, { ...o, color: rgba(c2, 0.85) })
        c.restore()
      }
      // 主体（按切片错位画）
      const slices = g > 0.02 ? 6 : 1
      for (let i = 0; i < slices; i++) {
        const top = y - size * 0.7 + (size * 1.4 * i) / slices
        const hh = (size * 1.4) / slices
        const dx = slices > 1 && hash(fs * 7 + i, 3) < 0.5 ? (hash(fs * 7 + i, 4) - 0.5) * u * 6 * g : 0
        clipRect(c, 0, top, w, hh + 0.5)
        text(c, title, z.cx + dx, y, { ...o, color: '#FFFFFF', shadow: slices === 1 ? HALO : undefined, blur: u })
        c.restore()
      }
      const sub = m.s('text2')
      const ks = m.k(0.7, Math.max(0.6, Array.from(sub).length * 0.04), E.lin)
      if (sub && ks > 0) {
        const shown = scramble(sub, ks, T, 7)
        text(c, shown, z.cx, y + size * 0.85, { size: size * 0.26, weight: 600, fam: 'mono', color: c2, maxW: z.W, shadow: HALO, blur: u })
      }
    }
  }),
  motion({
    id: 'ttl-neon-sign',
    name: '霓虹招牌标题',
    cat: 'title',
    sec: 5,
    build: 1.8,
    note: '夜店招牌一样的霓虹灯管字：没通电时能看到暗暗的灯管，通电后每个字各自「滋滋」闪几下再亮稳，外面一层层彩色辉光，副标题用另一种颜色的手写体灯管；亮稳后偶尔有一个字接触不良闪一下。夜生活、酒吧探店、复古、电竞、深夜电台',
    params: [P.text('text', '主标题', '深夜食堂'), P.text('text2', '副标题', 'open 24 hours'), P.color('c1', '主灯管色', '#FF3DCB'), P.color('c2', '副灯管色', '#22D3EE'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const c1 = m.col('c1', '#FF3DCB')
      const c2 = m.col('c2', '#22D3EE')
      const y = Y(m, 0.42)
      const size = m.P ? u * 12 : u * 11
      const T = m.T
      backShade(c, z.cx, y + size * 0.3, size * 3.6, size * 2.2, m.k(0, 0.5))
      const lit = (i: number, t0: number): number => {
        const on = t0 + hash(i, 11) * 0.9
        if (T < on) return 0
        if (T < on + 0.35) return hash(Math.floor(T * 30) + i * 13, 12) > 0.45 ? 1 : 0.1
        // 亮稳后：某个字偶尔接触不良
        const cyc = Math.floor(T / 3.1)
        if (Math.floor(hash(cyc, 13) * 8) === i % 8 && fract(T / 3.1) > 0.8 && hash(Math.floor(T * 24), 14) < 0.5) return 0.2
        return 1
      }
      const neon = (s: string, x: number, yy: number, sz: number, col: string, fam: 'sans' | 'script', t0: number, seed: number): void => {
        const base = { size: sz, weight: fam === 'script' ? 400 : 800, fam, maxW: z.W } as const
        // 灯管底（不亮时也隐约可见）
        chars(c, s, x, yy, { ...base, color: rgba(shade(col, -0.55), 0.55), stroke: rgba(shade(col, -0.4), 0.6), sw: sz * 0.05 }, () => ({}))
        c.save()
        c.globalCompositeOperation = 'lighter'
        const layers: Array<[number, number]> = [
          [0.32, 0.16],
          [0.17, 0.36],
          [0.075, 0.85]
        ]
        layers.forEach(([sw, a]) => {
          chars(c, s, x, yy, { ...base, color: rgba(col, 0), stroke: rgba(col, a), sw: sz * sw }, (i) => {
            const v = lit(i + seed, t0)
            return v > 0 ? { a: v } : null
          })
        })
        chars(c, s, x, yy, { ...base, color: rgba('#FFFFFF', 0.92), stroke: rgba(col, 0.9), sw: sz * 0.02 }, (i) => {
          const v = lit(i + seed, t0)
          return v > 0 ? { a: v } : null
        })
        c.restore()
      }
      neon(m.s('text'), z.cx, y, size, c1, 'sans', 0.1, 0)
      const sub = m.s('text2')
      if (sub) neon(sub, z.cx, y + size * 0.95, size * 0.42, c2, 'script', 0.9, 40)
    }
  }),

  motion({
    id: 'ttl-handwrite',
    name: '手写签名标题',
    cat: 'title',
    sec: 4.5,
    build: 2.2,
    note: '像用笔现场写出来：手写体标题从左到右被「笔尖」一点点写出（笔尖处有个亮点上下跟着走），写完后底下一道流畅的花式下划线一笔甩出，末尾再点一个小爱心 / 星星。vlog 片头、日记、手账、治愈、情侣、生活方式',
    params: [P.text('text', '标题', '今天也要好好生活'), P.text('text2', '副标题', '— Vlog No.27 —'), P.color('ink', '笔迹色', '#FFFFFF'), P.accent('#FFB4C6'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ink = m.col('ink', '#FFFFFF')
      const acc = m.col('accent', '#FFB4C6')
      const y = Y(m, 0.42)
      const size = m.P ? u * 10 : u * 10
      const title = m.s('text')
      const o = { size, weight: 400, fam: 'hand', color: ink, stroke: ink, sw: size * 0.03, maxW: z.W, shadow: HALO, blur: u * 1.2 } as const
      const tw = Math.min(z.W, measure(c, title, { size, weight: 400, fam: 'hand' }))
      const x0 = z.cx - tw / 2
      const n = Array.from(title).length
      const kw = m.k(0.1, Math.max(0.9, n * 0.16), E.io2)
      if (kw > 0) {
        const edge = x0 + tw * kw
        clipRect(c, 0, y - size, edge + u * 0.2, size * 2)
        text(c, title, z.cx, y, o)
        c.restore()
        if (kw < 1) {
          const ny = y + Math.sin(m.T * 26) * size * 0.25
          glow(c, edge, ny, u * 3, acc, 0.8)
          c.fillStyle = '#FFFFFF'
          c.beginPath()
          c.arc(edge, ny, u * 0.5, 0, TAU)
          c.fill()
        }
      }
      // 花式下划线
      const t1 = 0.1 + Math.max(0.9, n * 0.16)
      const ku = m.k(t1, 0.6, E.io2)
      if (ku > 0) {
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= 40; i++) {
          const q = i / 40
          const x = lerp(x0 - size * 0.2, x0 + tw + size * 0.5, q)
          const yy = y + size * 0.62 + Math.sin(q * Math.PI * 1.1 - 0.4) * size * 0.12 - q * q * size * 0.25
          pts.push([x, yy])
        }
        const cnt = Math.max(2, Math.round(pts.length * ku))
        c.save()
        c.strokeStyle = acc
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.shadowColor = HALO
        c.shadowBlur = u
        c.beginPath()
        pts.slice(0, cnt).forEach(([x, yy], i) => {
          c.lineWidth = Math.max(1.5, size * 0.07 * (1 - (i / pts.length) * 0.7))
          if (i === 0) c.moveTo(x, yy)
          else c.lineTo(x, yy)
        })
        c.stroke()
        c.restore()
        const kh = m.k(t1 + 0.55, 0.4, E.outBack)
        if (kh > 0) {
          const [hx, hy] = pts[pts.length - 1]
          c.save()
          c.translate(hx + size * 0.25, hy - size * 0.15)
          c.scale(kh, kh)
          c.fillStyle = acc
          const s = size * 0.16
          c.beginPath()
          c.moveTo(0, s * 0.9)
          c.bezierCurveTo(-s * 1.4, 0, -s * 0.8, -s * 1.1, 0, -s * 0.4)
          c.bezierCurveTo(s * 0.8, -s * 1.1, s * 1.4, 0, 0, s * 0.9)
          c.fill()
          c.restore()
        }
      }
      const sub = m.s('text2')
      const ks = m.k(t1 + 0.3, 0.6)
      if (sub && ks > 0) text(c, sub, z.cx, y + size * 1.25, { size: size * 0.26, weight: 600, fam: 'en', color: ink, ls: size * 0.06, a: ks, maxW: z.W, shadow: HALO, blur: u })
    }
  }),
  motion({
    id: 'ttl-3d-extrude',
    name: '立体厚字',
    cat: 'title',
    sec: 4.5,
    build: 1.2,
    note: '有厚度的立体大字：正面是从白到浅色的渐变面，背后一层层叠出强调色的侧面（越往后越暗），整体从下方弹起落位，之后侧面的朝向缓慢左右摆动，像字块在空中轻轻转。综艺、游戏、儿童、电商大促、热血标题',
    params: [P.text('text', '主标题', '爆款秘籍'), P.text('text2', '副标题', '三步做出百万播放'), P.accent('#FF6A00'), P.num('depth', '厚度', 14, 4, 28, 1), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF6A00')
      const y = Y(m, 0.42)
      const size = m.P ? u * 14 : u * 13
      const title = m.s('text')
      const depth = Math.round(clamp(m.n('depth', 14), 4, 28))
      const k = m.k(0, 0.8, E.outBack)
      if (k <= 0) return
      const tw = Math.min(z.W * 0.92, measure(c, title, { size, weight: 900 }))
      const ang = Math.PI * 0.3 + Math.sin(m.t * 0.8) * 0.5
      const step = u * 0.16
      const yy = y + (1 - k) * size * 1.2
      c.save()
      c.translate(z.cx, yy)
      c.scale(lerp(0.6, 1, clamp(k)), lerp(0.6, 1, clamp(k)))
      const o = { size, weight: 900, maxW: tw } as const
      // 投影
      text(c, title, Math.cos(ang) * step * depth * 1.4, Math.sin(ang) * step * depth * 1.4 + size * 0.05, { ...o, color: 'rgba(0,0,0,0.35)', shadow: 'rgba(0,0,0,0.45)', blur: u * 2 })
      for (let i = depth; i >= 1; i--) {
        const col = shade(acc, -0.15 - (i / depth) * 0.45)
        text(c, title, Math.cos(ang) * step * i, Math.sin(ang) * step * i, { ...o, color: col })
      }
      text(c, title, 0, 0, { ...o, color: lin(c, 0, -size * 0.5, 0, size * 0.5, ['#FFFFFF', '#FFF3E0', shade(acc, 0.55)]), stroke: rgba(shade(acc, -0.3), 0.6), sw: size * 0.02 })
      c.restore()
      const sub = m.s('text2')
      const ks = m.k(0.7, 0.5, E.out3)
      if (sub && ks > 0) {
        const ss = size * 0.24
        pill(c, sub, z.cx, y + size * 0.95 + (1 - ks) * u * 2, { size: ss, bg: rgba(INK, 0.85), color: '#FFFFFF', align: 'center', weight: 800, a: ks, padX: ss * 1.1 })
      }
    }
  }),

  motion({
    id: 'ttl-marker-note',
    name: '荧光笔笔记标题',
    cat: 'title',
    sec: 4.5,
    build: 1.8,
    note: '学习笔记风标题：一张微微倾斜的白色便签卡弹出来，深色标题字依次出现，**词** 标出的重点被荧光笔从左到右涂上（只涂下半截，像真的马克笔），右上角手绘的三道「强调线」，左下角一个小标签。干货、学习、知识分享、读书笔记',
    params: [P.text('text', '标题（**词** 荧光笔）', '普通人**逆袭**的三个习惯'), P.text('text2', '小标签', '读书笔记 · 第 5 期'), P.color('marker', '荧光笔色', '#FFE45C'), P.color('paperc', '卡片色', '#FFFDF6'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const mk = m.col('marker', '#FFE45C')
      const pc = m.col('paperc', '#FFFDF6')
      const y = Y(m, 0.42)
      const size = m.P ? u * 6.6 : u * 6
      const title = m.s('text')
      const tw = Math.min(z.W - size * 2, measure(c, plain(title), { size, weight: 900 }))
      const cw = tw + size * 1.8
      const ch = size * 2.6
      const kc = m.k(0, 0.55, E.outBack)
      if (kc <= 0) return
      c.save()
      c.translate(z.cx, y)
      c.rotate(-0.025 * kc)
      c.scale(kc, kc)
      card(c, -cw / 2, -ch / 2, cw, ch, u * 1.2, pc, { shadow: 'rgba(0,0,0,0.35)', blur: u * 3, oy: u * 0.8 })
      // 顶部胶带
      c.fillStyle = 'rgba(255,214,120,0.75)'
      c.save()
      c.rotate(0.06)
      c.fillRect(-size * 1.1, -ch / 2 - size * 0.22, size * 2.2, size * 0.5)
      c.restore()
      const kt = m.k(0.35, 0.5, E.out3)
      const km = m.k(0.85, 0.7, E.io2)
      rich(c, title, 0, -size * 0.12, { size, weight: 900, color: rgba(INK, kt), hi: rgba('#111111', kt), mark: rgba(mk, 0.9), markK: km, markStyle: 'under', maxW: cw - size * 1.2 })
      const sub = m.s('text2')
      const ks = m.k(0.9, 0.5)
      if (sub && ks > 0) pill(c, sub, -cw / 2 + size * 0.6, ch / 2 - size * 0.62, { size: size * 0.3, bg: rgba(INK, 0.9), color: '#FFFFFF', a: ks, weight: 700 })
      // 强调线
      const ke = m.k(1.3, 0.4, E.out3)
      if (ke > 0) {
        c.strokeStyle = '#FF4D4F'
        c.lineWidth = Math.max(2, size * 0.07)
        c.lineCap = 'round'
        const ox = cw / 2 - size * 0.15
        const oy = -ch / 2 + size * 0.15
        c.beginPath()
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI * 0.5 + (i - 1) * 0.55
          const r0 = size * 0.25
          const r1 = r0 + size * 0.4 * ke
          c.moveTo(ox + Math.cos(a + 0.5) * r0, oy + Math.sin(a + 0.5) * r0)
          c.lineTo(ox + Math.cos(a + 0.5) * r1, oy + Math.sin(a + 0.5) * r1)
        }
        c.stroke()
      }
      c.restore()
    }
  }),
]

const TITLE_B: MotionAssetDef[] = [
  motion({
    id: 'ttl-number-hero',
    name: '巨型数字标题',
    cat: 'title',
    sec: 4.5,
    build: 1.6,
    note: '一个超大的空心描边数字（期数 / 第几条 / 年份）先从远处放大落位并描出轮廓，内部淡淡填上强调色，标题文字压在数字下半部分向上滑出，数字旁有小号「NO.」标注。系列第 N 期、榜单第 N 名、「第 3 个方法」、年度回顾',
    params: [P.text('text', '标题', '最被低估的理财习惯'), P.text('text2', '眉题', 'TOP · 榜单'), P.text('num', '数字', '07'), P.accent('#FFD23A'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD23A')
      const y = Y(m, 0.42)
      const ns = m.P ? u * 34 : u * 32
      const num = m.s('num', '07')
      const kn = m.k(0, 0.8, E.out4)
      if (kn <= 0) return
      const ny = y - ns * 0.12
      c.save()
      c.translate(z.cx, ny)
      const s = lerp(1.6, 1, kn)
      c.scale(s, s)
      text(c, num, 0, 0, { size: ns, weight: 900, fam: 'num', color: rgba(acc, 0.16 * kn), stroke: rgba(acc, kn), sw: Math.max(2, u * 0.45), maxW: z.W })
      c.restore()
      const nw = Math.min(z.W, measure(c, num, { size: ns, weight: 900, fam: 'num' }))
      const kl = m.k(0.5, 0.5, E.out3)
      if (kl > 0) text(c, 'NO.', z.cx - nw / 2 - u * 0.5, ny - ns * 0.28, { size: u * 2.6, weight: 800, fam: 'en', color: acc, align: 'right', a: kl, shadow: HALO, blur: u })
      const size = m.P ? u * 7.4 : u * 6.6
      const ty = ny + ns * 0.3
      const kt = m.k(0.6, 0.6, E.out4)
      if (kt > 0) {
        clipRect(c, 0, ty - size * 0.75, m.w, size * 1.5)
        text(c, m.s('text'), z.cx, ty + (1 - kt) * size * 1.2, { size, weight: 900, color: '#FFFFFF', stroke: rgba(INK, 0.8), sw: size * 0.14, maxW: z.W, shadow: HALO, blur: u * 1.4 })
        c.restore()
      }
      const eb = m.s('text2')
      const ke = m.k(0.9, 0.5)
      if (eb && ke > 0) pill(c, eb, z.cx, ty + size * 1.05, { size: size * 0.32, bg: acc, color: INK, align: 'center', weight: 800, a: ke, ls: size * 0.04 })
    }
  }),

  motion({
    id: 'ttl-quote-serif',
    name: '衬线金句',
    cat: 'title',
    sec: 6,
    build: 2.4,
    note: '文艺金句排版：左上角一个巨大的强调色衬线引号先弹出来，金句用衬线体分行逐行浮现（自动折行、行距宽松），最后出现一条短横线和作者 / 出处，整体在柔和暗晕上。读书、电影台词、名人名言、情感语录、片尾寄语',
    params: [P.text('text', '金句', '你要悄悄拔尖，然后惊艳所有人。'), P.text('text2', '出处', '摘自《人间值得》'), P.accent('#F5C26B'), ypos(0.45)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F5C26B')
      const y = Y(m, 0.45)
      const size = m.P ? u * 6.4 : u * 5.4
      const maxW = m.P ? z.W * 0.86 : Math.min(z.W * 0.62, size * 14)
      const q = m.s('text')
      const n = lineCount(c, q, { size, weight: 600, fam: 'serif', maxW })
      const lh = 1.55
      const hgt = n * size * lh
      const x0 = z.cx - maxW / 2
      const y0 = y - hgt / 2 + size * 0.5
      backShade(c, z.cx, y, maxW * 0.75, hgt + size * 3, m.k(0, 0.8))
      const kq = m.k(0, 0.6, E.outBack)
      if (kq > 0) {
        c.save()
        c.translate(x0 - size * 0.2, y0 - size * 0.55)
        c.scale(kq, kq)
        text(c, '“', 0, size * 0.6, { size: size * 4.2, weight: 700, fam: 'serif', color: acc, align: 'left', a: 0.95 })
        c.restore()
      }
      const kr = m.k(0.4, Math.max(0.8, n * 0.45), E.lin)
      para(c, q, x0 + size * 0.9, y0 + size * 0.25, { size, weight: 600, fam: 'serif', color: '#FFFFFF', align: 'left', maxW: maxW - size * 0.9, lh, reveal: kr, shadow: HALO, blur: u * 1.2 })
      const src = m.s('text2')
      const ka = m.k(0.6 + Math.max(0.8, n * 0.45), 0.6, E.out3)
      if (src && ka > 0) {
        const ay = y0 + hgt + size * 0.7
        fillRR(c, x0 + size * 0.9, ay - u * 0.1, size * 1.2 * ka, Math.max(1.5, u * 0.2), 0, acc)
        text(c, src, x0 + size * 0.9 + size * 1.6, ay, { size: size * 0.48, weight: 500, fam: 'serif', color: rgba('#FFFFFF', 0.85), align: 'left', a: ka, shadow: HALO, blur: u })
      }
    }
  }),
  motion({
    id: 'ttl-magazine-cover',
    name: '杂志封面',
    cat: 'title',
    sec: 6,
    build: 2.4,
    note: '把画面变成一本时尚杂志封面：顶部铺满整宽的衬线刊名大字（字距从宽收紧落位），刊名下一条细线和期号日期，左侧几条封面导读（编号 + 标题依次滑入），右下角条形码和价格。穿搭、美妆、人物专访、年度盘点、生活方式 vlog',
    params: [P.text('text', '刊名', 'MODE'), P.text('text2', '导读（用 | 分隔）', '秋冬穿搭指南|10 个不费力的高级感|独家专访：做自己的光'), P.text('text3', '期号', 'OCTOBER 2026 · NO.27'), P.accent('#FF3B5C')],
    draw(m) {
      const { c, h, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF3B5C')
      const mast = m.s('text')
      const top = m.P ? h * 0.12 : h * 0.06
      const km = m.k(0, 1.4, E.out4)
      const ls0 = u * 6
      const ls = lerp(ls0, u * 0.6, km)
      const target = z.W * (m.P ? 0.96 : 0.62)
      const ms = Math.min(u * 30, (100 * target) / Math.max(1, measure(c, mast, { size: 100, weight: 700, fam: 'serif', ls: 3 })))
      const my = top + ms * 0.42
      const mx = m.P ? z.cx : z.L
      text(c, mast, mx, my, { size: ms, weight: 700, fam: 'serif', color: '#FFFFFF', align: m.P ? 'center' : 'left', ls, a: clamp(km * 1.5), shadow: 'rgba(0,0,0,0.35)', blur: u * 1.5, maxW: z.W })
      // 细线 + 期号
      const kr = m.k(0.8, 0.8, E.io3)
      const ry = my + ms * 0.5
      if (kr > 0) {
        const lx = m.P ? z.L : z.L
        const lw = m.P ? z.W : target
        c.fillStyle = rgba('#FFFFFF', 0.9)
        c.fillRect(lx, ry, lw * kr, Math.max(1, u * 0.14))
        text(c, m.s('text3'), lx, ry + u * 1.8, { size: u * 1.8, weight: 600, fam: 'en', color: '#FFFFFF', align: 'left', ls: u * 0.35, a: kr, shadow: HALO, blur: u })
      }
      // 导读
      const lines = m
        .s('text2')
        .split(/[|｜\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4)
      const ls2 = m.P ? u * 4.2 : u * 3.9
      let yy = m.P ? h * 0.42 : ry + u * 9
      lines.forEach((s, i) => {
        const k = m.k(1.2 + i * 0.25, 0.6, E.out4)
        if (k <= 0) return
        const x = z.L + (1 - k) * -u * 10
        text(c, String(i + 1).padStart(2, '0'), x, yy, { size: ls2 * 0.9, weight: 800, fam: 'num', color: acc, align: 'left', a: k, shadow: HALO, blur: u })
        const big = i === 0
        text(c, s, x + ls2 * 1.6, yy, { size: big ? ls2 * 1.25 : ls2, weight: big ? 900 : 700, color: '#FFFFFF', align: 'left', a: k, maxW: (m.P ? z.W : z.W * 0.42) - ls2 * 1.6, shadow: HALO, blur: u * 1.2 })
        yy += (big ? ls2 * 1.25 : ls2) * 1.7
      })
      // 条形码
      const kb = m.k(1.8, 0.5)
      if (kb > 0) {
        const bw = u * 11
        const bh = u * 5.6
        const bx = z.R - bw
        const by = m.P ? h * 0.62 : h * 0.84
        c.save()
        c.globalAlpha *= kb
        fillRR(c, bx - u * 0.8, by - u * 0.8, bw + u * 1.6, bh + u * 3.2, u * 0.4, '#FFFFFF')
        barcode(c, bx, by, bw, bh, 27, INK)
        text(c, '¥ 39.00', bx + bw / 2, by + bh + u * 1.2, { size: u * 1.5, weight: 700, fam: 'num', color: INK })
        c.restore()
      }
    }
  }),

  motion({
    id: 'ttl-tape-strips',
    name: '和纸胶带标题',
    cat: 'title',
    sec: 4.5,
    build: 1.6,
    note: '手账拼贴风：标题按「|」拆成几段，每一段印在一条斜斜的和纸胶带上（半透明纸色、带斜纹、两端是撕开的锯齿边），一条一条「啪」地贴上来（略微旋转 + 回弹），胶带颜色交替。手账、学生党、文具、生活记录、可爱向 vlog',
    params: [P.text('text', '各段（用 | 分隔）', '周末|一个人的|小确幸'), P.color('c1', '胶带色 1', '#FFD6E0'), P.color('c2', '胶带色 2', '#CDEBFF'), P.color('c3', '胶带色 3', '#FFF1B8'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const cols = [m.col('c1', '#FFD6E0'), m.col('c2', '#CDEBFF'), m.col('c3', '#FFF1B8')]
      const segs = m
        .s('text')
        .split(/[|｜\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5)
      const size = m.P ? u * 7.2 : u * 6.4
      const th = size * 1.55
      const gap = size * 0.25
      const total = segs.length * th + (segs.length - 1) * gap
      let y = Y(m, 0.42) - total / 2 + th / 2
      segs.forEach((s, i) => {
        const k = m.k(0.1 + i * 0.28, 0.45, E.outBack)
        if (k <= 0) {
          y += th + gap
          return
        }
        const tw = Math.min(z.W - size * 1.6, measure(c, s, { size, weight: 900, fam: 'round' }))
        const sw = tw + size * 1.6
        const rot = (hash(i, 31) - 0.5) * 0.12 + (i % 2 ? 0.03 : -0.03)
        const dx = (i % 2 ? 1 : -1) * size * 0.6 * (m.P ? 0.3 : 1)
        c.save()
        c.translate(z.cx + dx, y)
        c.rotate(rot + (1 - clamp(k)) * 0.25)
        const sc = lerp(1.25, 1, clamp(k))
        c.scale(sc * k, sc * k)
        // 锯齿边胶带
        const col = cols[i % 3]
        const p = new Path2D()
        const teeth = 6
        p.moveTo(-sw / 2, -th / 2)
        p.lineTo(sw / 2, -th / 2)
        for (let t = 1; t <= teeth; t++) p.lineTo(sw / 2 + (t % 2 ? size * 0.12 : 0), -th / 2 + (th * t) / teeth)
        p.lineTo(-sw / 2, th / 2)
        for (let t = teeth - 1; t >= 0; t--) p.lineTo(-sw / 2 - (t % 2 ? size * 0.12 : 0), -th / 2 + (th * t) / teeth)
        p.closePath()
        c.shadowColor = 'rgba(0,0,0,0.25)'
        c.shadowBlur = u * 1.2
        c.shadowOffsetY = u * 0.3
        c.fillStyle = rgba(col, 0.94)
        c.fill(p)
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        // 斜纹
        c.save()
        c.clip(p)
        c.strokeStyle = rgba('#FFFFFF', 0.35)
        c.lineWidth = size * 0.12
        c.beginPath()
        for (let x = -sw; x < sw; x += size * 0.4) {
          c.moveTo(x, th / 2)
          c.lineTo(x + th, -th / 2)
        }
        c.stroke()
        c.restore()
        text(c, s, 0, size * 0.04, { size, weight: 900, fam: 'round', color: shade(col, -0.72) })
        c.restore()
        y += th + gap
      })
    }
  }),
  motion({
    id: 'ttl-particle-assemble',
    name: '粒子聚字',
    cat: 'title',
    sec: 5,
    build: 2.4,
    note: '上千颗彩色小方块粒子从画面四周旋转着飞过来，在中间一颗颗拼成标题文字（每颗到达时间略有先后，像被吸过去），拼好后清晰的文字浮现、粒子化为文字本身，最后一道光扫过。科技发布、品牌 Logo 揭晓、年度关键词、AI、「答案揭晓」',
    params: [P.text('text', '标题', '未来已来'), P.text('text2', '副标题', 'THE FUTURE IS NOW'), P.color('c1', '粒子色 1', '#60A5FA'), P.color('c2', '粒子色 2', '#F472B6'), ypos(0.42)],
    draw(m) {
      const { c, w, h, u } = m
      const z = zone(m)
      const c1 = m.col('c1', '#60A5FA')
      const c2 = m.col('c2', '#F472B6')
      const y = Y(m, 0.42)
      const title = m.s('text')
      let size = m.P ? u * 14 : u * 13
      const tw0 = measure(c, title, { size, weight: 900 })
      if (tw0 > z.W) size *= z.W / tw0
      const tw = Math.min(z.W, tw0)
      const pts = textPoints(title, 900)
      const kt = m.k(1.9, 0.6, E.out2)
      const R = Math.hypot(w, h) * 0.7
      if (pts.length && kt < 1) {
        const p = new Path2D()
        const ps = (size / 120) * 3.4
        for (let i = 0; i < pts.length; i++) {
          const [px, py] = pts[i]
          const tx = z.cx + px * size
          const ty = y + py * size
          const a0 = hash(i, 41) * TAU
          const sx = z.cx + Math.cos(a0) * R * (0.7 + hash(i, 42) * 0.5)
          const sy = y + Math.sin(a0) * R * (0.7 + hash(i, 42) * 0.5)
          const k = m.k(0.05 + hash(i, 43) * 0.9 + (px + 0.5) * 0.2, 1, E.io3)
          if (k <= 0) continue
          const sw = (1 - k) * (1 - k) * R * 0.25
          const x = lerp(sx, tx, k) + Math.cos(a0 + k * 4) * sw
          const yy = lerp(sy, ty, k) + Math.sin(a0 + k * 4) * sw
          const s = ps * lerp(2.2, 1, k)
          p.rect(x - s / 2, yy - s / 2, s, s)
        }
        c.save()
        c.globalAlpha *= 1 - kt
        c.fillStyle = lin(c, z.cx - tw / 2, 0, z.cx + tw / 2, 0, [c1, c2])
        c.fill(p)
        c.restore()
      }
      if (kt > 0 || !pts.length) {
        const a = pts.length ? kt : m.k(0.3, 0.8)
        text(c, title, z.cx, y, { size, weight: 900, color: shineFill(c, z.cx - tw / 2, z.cx + tw / 2, '#FFFFFF', mixColor(c1, '#FFFFFF', 0.4), m.k(2.3, 0.9, E.io2)), a, shadow: HALO, blur: u * 1.4 })
      }
      const sub = m.s('text2')
      const ks = m.k(2.3, 0.6, E.out3)
      if (sub && ks > 0) text(c, sub, z.cx, y + size * 0.85, { size: size * 0.2, weight: 800, fam: 'en', color: mixColor(mixColor(c1, c2, 0.5), '#FFFFFF', 0.55), ls: size * 0.08, a: ks, maxW: z.W, shadow: HALO, blur: u * 1.2 })
    }
  }),

  motion({
    id: 'ttl-chrome-reflect',
    name: '金属倒影大字',
    cat: 'title',
    sec: 4.5,
    build: 1.4,
    note: '高级金属质感大字：字面是多段银色（或香槟金）金属渐变，一道高光反复从左扫到右，字下方有一个渐隐的镜面倒影和一条发光的地平线，字从倒影里升起来。发布会、奢侈品、年度盛典、颁奖、汽车 / 腕表类开场',
    params: [P.text('text', '主标题', '年度盛典'), P.text('text2', '副标题', 'ANNUAL  GALA  2026'), P.pick('metal', '金属', 'silver', [['silver', '银'], ['gold', '香槟金']]), ypos(0.4)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const gold = m.s('metal', 'silver') === 'gold'
      const y = Y(m, 0.4)
      const size = m.P ? u * 14 : u * 13
      const title = m.s('text')
      const tw = Math.min(z.W, measure(c, title, { size, weight: 900 }))
      const k = m.k(0, 1, E.out4)
      if (k <= 0) return
      const STOPS = gold ? ['#FFF6DA', '#E9C77B', '#8A6A2C', '#F6DFA4', '#B88D3E'] : ['#FFFFFF', '#C9D1DC', '#5B6573', '#E8EDF3', '#8C96A3']
      const face = (yy: number): CanvasGradient =>
        lin(c, 0, yy - size * 0.5, 0, yy + size * 0.5, [
          [0, STOPS[0]],
          [0.42, STOPS[1]],
          [0.5, STOPS[2]],
          [0.62, STOPS[3]],
          [1, STOPS[4]]
        ])
      const base = y + size * 0.55
      const rise = (1 - k) * size * 1.1
      backShade(c, z.cx, y + size * 0.3, tw * 0.7 + size, size * 2.4, k)
      // 倒影：翻转后按条带逐级变淡
      clipRect(c, 0, base, m.w, size * 1.2)
      for (let b = 0; b < 6; b++) {
        clipRect(c, 0, base + (b * size * 0.9) / 6, m.w, (size * 0.9) / 6 + 0.5)
        c.save()
        c.translate(0, base * 2)
        c.scale(1, -1)
        text(c, title, z.cx, y + rise, { size, weight: 900, color: face(y + rise), a: 0.32 * (1 - b / 6) * k })
        c.restore()
        c.restore()
      }
      c.restore()
      // 地平线
      const gl = gold ? '#F6DFA4' : '#DDE6F0'
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = lin(c, z.cx - tw * 0.7, 0, z.cx + tw * 0.7, 0, [rgba(gl, 0), rgba(gl, 0.9 * k), rgba(gl, 0)])
      c.fillRect(z.cx - tw * 0.7, base - u * 0.1, tw * 1.4, Math.max(1.5, u * 0.22))
      c.restore()
      clipRect(c, 0, 0, m.w, base)
      text(c, title, z.cx, y + rise, { size, weight: 900, color: face(y + rise), maxW: z.W, stroke: rgba(gold ? '#5A4316' : '#2A313B', 0.7), sw: size * 0.025 })
      const ks = fract(m.t / 2.6)
      c.save()
      c.globalCompositeOperation = 'lighter'
      text(c, title, z.cx, y + rise, { size, weight: 900, color: shineFill(c, z.cx - tw / 2, z.cx + tw / 2, 'rgba(255,255,255,0)', 'rgba(255,255,255,0.75)', ks * 1.6, 0.08), maxW: z.W })
      c.restore()
      c.restore()
      const sub = m.s('text2')
      const kb = m.k(0.8, 0.6)
      if (sub && kb > 0) text(c, sub, z.cx, base + size * 0.62, { size: size * 0.17, weight: 600, fam: 'en', color: gl, ls: size * 0.1, a: kb, maxW: z.W, shadow: HALO, blur: u })
    }
  }),
  motion({
    id: 'ttl-circle-badge',
    name: '圆形徽章标题',
    cat: 'title',
    sec: 5,
    build: 1.4,
    note: '品牌徽章式标题：一枚圆形徽章旋转着弹出来，外圈是一圈沿圆弧排布的环形文字（持续缓慢转动），环字之间点缀小星，内圈强调色实心圆里是两到四个字的大标题，外面一圈细虚线。品牌 / 店铺 / 栏目 Logo、「官方认证」、「原创出品」、片尾署名',
    params: [P.text('text', '中心标题', '原创'), P.text('text2', '环形文字', 'ORIGINAL CONTENT · SINCE 2026 · '), P.accent('#FF5A36'), P.num('size', '大小', 24, 12, 40, 1), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF5A36')
      const y = Y(m, 0.42)
      const R = u * clamp(m.n('size', 24), 12, 40)
      const k = m.k(0, 0.8, E.outBack)
      if (k <= 0) return
      c.save()
      c.translate(z.cx, y)
      c.rotate((1 - clamp(k)) * -1.2)
      c.scale(k, k)
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      c.fillStyle = rgba(INK, 0.86)
      c.beginPath()
      c.arc(0, 0, R, 0, TAU)
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      c.strokeStyle = rgba('#FFFFFF', 0.9)
      c.lineWidth = Math.max(1.5, R * 0.012)
      c.beginPath()
      c.arc(0, 0, R * 0.96, 0, TAU)
      c.stroke()
      c.setLineDash([R * 0.02, R * 0.03])
      c.beginPath()
      c.arc(0, 0, R * 0.66, 0, TAU)
      c.stroke()
      c.setLineDash([])
      const ring = m.s('text2')
      if (ring) {
        const rot = m.t * 0.35
        arcText(c, ring, 0, 0, R * 0.81, -Math.PI / 2 + rot, -Math.PI / 2 + rot + TAU * 0.97, { size: R * 0.13, weight: 800, fam: 'en', color: '#FFFFFF' })
      }
      // 内圈
      const ki = m.k(0.35, 0.5, E.outBack)
      if (ki > 0) {
        c.save()
        c.scale(ki, ki)
        c.fillStyle = radial(c, -R * 0.2, -R * 0.2, 0, R * 0.7, [shade(acc, 0.15), acc, shade(acc, -0.2)])
        c.beginPath()
        c.arc(0, 0, R * 0.6, 0, TAU)
        c.fill()
        const t = m.s('text')
        text(c, t, 0, R * 0.03, { size: R * (Array.from(t).length <= 2 ? 0.42 : 0.3), weight: 900, color: onColor(acc), maxW: R * 1.05 })
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'ttl-ink-vertical',
    name: '竖排书法标题',
    cat: 'title',
    sec: 5,
    build: 2.2,
    note: '国风竖排标题：先刷出一道竖向的水墨笔触做底，楷体大字自上而下一个个「写」出来（每个字从上往下显现），左侧一列小字竖排副题，最后一枚朱红印章「啪」地盖在右下角。国风、历史、诗词、茶道、书法、传统节日、文旅宣传',
    params: [P.text('text', '竖排标题', '山河无恙'), P.text('text2', '小字副题', '致敬每一位守护者'), P.text('seal', '印章字', '岁安'), P.color('sealc', '印章色', '#C8102E'), P.num('px', '水平位置', 0.5, 0.1, 0.9, 0.01), ypos(0.45)],
    draw(m) {
      const { c, u } = m
      const sealC = m.col('sealc', '#C8102E')
      const list = Array.from(m.s('text').replace(/\s+/g, '')).slice(0, 8)
      if (!list.length) return
      const n = list.length
      const avail = m.h * (m.P ? 0.5 : 0.7)
      const size = Math.min(m.P ? u * 14 : u * 13, avail / (n * 1.08))
      const step = size * 1.08
      const colH = n * step
      const cx = m.w * clamp(m.n('px', 0.5), 0.1, 0.9)
      const y0 = Y(m, 0.45) - colH / 2 + step / 2
      // 墨迹底：一串错位的椭圆叠出毛笔干湿感
      const kb = m.k(0, 0.7, E.out3)
      if (kb > 0) {
        c.save()
        const len = colH * 1.15 * kb
        const top = y0 - step * 0.6
        for (let i = 0; i < 46; i++) {
          const q = i / 45
          if (q * colH * 1.15 > len) break
          const yy = top + q * colH * 1.15
          const wd = size * (0.85 + 0.3 * Math.sin(q * 7 + 1) + (hash(i, 51) - 0.5) * 0.3) * (q > 0.9 ? (1 - q) * 8 : 1)
          c.fillStyle = `rgba(10,10,12,${0.16 + hash(i, 52) * 0.08})`
          c.beginPath()
          c.ellipse(cx + (hash(i, 53) - 0.5) * size * 0.25, yy, Math.max(1, wd), size * 0.5, (hash(i, 54) - 0.5) * 0.3, 0, TAU)
          c.fill()
        }
        c.restore()
      }
      list.forEach((ch, i) => {
        const k = m.k(0.5 + i * 0.28, 0.4, E.io2)
        if (k <= 0) return
        const yy = y0 + i * step
        clipRect(c, cx - size, yy - size * 0.6, size * 2, size * 1.2 * k)
        text(c, ch, cx, yy, { size, weight: 700, fam: 'kai', color: '#FFFFFF', shadow: 'rgba(0,0,0,0.6)', blur: u * 1.2 })
        c.restore()
      })
      const sub = Array.from(m.s('text2').replace(/\s+/g, '')).slice(0, 14)
      const ks = m.k(0.6 + n * 0.28, 0.6)
      if (sub.length && ks > 0) {
        const ss = Math.min(size * 0.3, (colH * 0.9) / sub.length)
        sub.forEach((ch, i) => text(c, ch, cx - size * 1.0, y0 - step * 0.2 + i * ss * 1.15, { size: ss, weight: 500, fam: 'kai', color: rgba('#FFFFFF', 0.9), a: ks, shadow: HALO, blur: u }))
      }
      const seal = Array.from(m.s('seal')).slice(0, 4)
      const kz = m.k(0.9 + n * 0.28, 0.35, E.in2)
      if (seal.length && kz > 0) {
        const s = size * 0.62
        c.save()
        c.translate(cx + size * 0.72, y0 + colH - step * 0.25)
        c.rotate(-0.08)
        c.scale(lerp(1.6, 1, kz), lerp(1.6, 1, kz))
        c.globalAlpha *= kz
        fillRR(c, -s / 2, -s / 2, s, s, s * 0.08, sealC)
        c.strokeStyle = rgba('#FFFFFF', 0.85)
        c.lineWidth = Math.max(1, s * 0.04)
        c.strokeRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8)
        if (seal.length <= 2) seal.forEach((ch, i) => text(c, ch, 0, -s * 0.18 + i * s * 0.36, { size: s * 0.34, weight: 700, fam: 'kai', color: '#FFFFFF' }))
        else seal.forEach((ch, i) => text(c, ch, (i < 2 ? 1 : -1) * s * 0.17, -s * 0.17 + (i % 2) * s * 0.34, { size: s * 0.32, weight: 700, fam: 'kai', color: '#FFFFFF' }))
        c.restore()
      }
    }
  }),
  motion({
    id: 'ttl-terminal',
    name: '终端命令行标题',
    cat: 'title',
    sec: 5.5,
    build: 2.6,
    note: '程序员风标题：一个深色终端窗口（顶栏红黄绿三个圆点 + 窗口名）弹出，先在 $ 提示符后逐字敲出一行命令，回车后下面「打印」出大号等宽字体的标题，行尾方块光标一直闪。编程、技术教程、AI、效率工具、极客、「执行计划」',
    params: [P.text('text', '标题', 'Hello, 2026'), P.text('text2', '命令', 'python new_year.py --run'), P.text('win', '窗口名', 'zsh — 80×24'), P.color('green', '字色', '#4ADE80'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const gc = m.col('green', '#4ADE80')
      const y = Y(m, 0.42)
      const title = m.s('text')
      const cmd = m.s('text2')
      const size = m.P ? u * 7.6 : u * 7
      const cs = size * 0.36
      const tw = Math.max(measure(c, title + '█', { size, weight: 700, fam: 'mono' }), measure(c, '$ ' + cmd, { size: cs, weight: 500, fam: 'mono' }))
      const ww = Math.min(z.W, tw + size * 1.2)
      const bar = size * 0.55
      const wh = bar + cs * 2.4 + size * 1.5
      const x0 = z.cx - ww / 2
      const y0 = y - wh / 2
      const kw = m.k(0, 0.5, E.outBack)
      if (kw <= 0) return
      c.save()
      c.translate(z.cx, y)
      c.scale(lerp(0.85, 1, clamp(kw)), lerp(0.85, 1, clamp(kw)))
      c.translate(-z.cx, -y)
      c.globalAlpha *= clamp(kw * 1.5)
      glass(c, x0, y0, ww, wh, u * 1.1, { a: 0.9, tint: '#11141B' })
      fillRR(c, x0, y0, ww, bar, [u * 1.1, u * 1.1, 0, 0], 'rgba(255,255,255,0.06)')
        ;['#FF5F57', '#FEBC2E', '#28C840'].forEach((col, i) => dot(c, x0 + bar * 0.6 + i * bar * 0.55, y0 + bar / 2, bar * 0.17, col))
      text(c, m.s('win'), z.cx, y0 + bar / 2, { size: bar * 0.38, weight: 500, fam: 'mono', color: 'rgba(255,255,255,0.5)', maxW: ww * 0.5 })
      const tx = x0 + size * 0.6
      const ty1 = y0 + bar + cs * 1.2
      const nc = Array.from(cmd).length
      const kc = m.k(0.5, Math.max(0.5, nc * 0.045), E.lin)
      const t1 = 0.5 + Math.max(0.5, nc * 0.045) + 0.25
      text(c, '$ ', tx, ty1, { size: cs, weight: 600, fam: 'mono', color: gc, align: 'left' })
      const pw = measure(c, '$ ', { size: cs, weight: 600, fam: 'mono' })
      text(c, typed(cmd, kc) + (m.T < t1 && blink(m.t, 0.6) ? '▌' : ''), tx + pw, ty1, { size: cs, weight: 500, fam: 'mono', color: 'rgba(255,255,255,0.85)', align: 'left', maxW: ww - size * 1.2 - pw })
      const nt = Array.from(title).length
      const kt = m.k(t1, Math.max(0.4, nt * 0.06), E.lin)
      if (kt > 0) {
        const ty2 = ty1 + cs * 1.2 + size * 0.75
        const shown = typed(title, kt)
        const sw = text(c, shown, tx, ty2, { size, weight: 700, fam: 'mono', color: gc, align: 'left', maxW: ww - size * 1.6, shadow: rgba(gc, 0.5), blur: u * 1.2 })
        if (blink(m.t, 0.9) || kt < 1) fillRR(c, tx + sw + size * 0.08, ty2 - size * 0.42, size * 0.5, size * 0.84, 0, rgba(gc, 0.9))
      }
      c.restore()
    }
  }),

  motion({
    id: 'ttl-bubble-pop',
    name: '泡泡糖标题',
    cat: 'title',
    sec: 4.5,
    build: 1.6,
    note: '可爱的泡泡糖字：每个字装在一颗彩色圆泡泡里，一颗接一颗弹出来（Q 弹地放大回弹），之后泡泡们像波浪一样此起彼伏地上下轻跳，泡泡上有小高光，颜色在一组糖果色里轮换。母婴、儿童、萌宠、零食、手工、轻松搞笑开场',
    params: [P.text('text', '标题', '周末去哪儿玩'), P.text('text2', '副标题', '亲子出游攻略'), P.color('c1', '色 1', '#FF7AA2'), P.color('c2', '色 2', '#FFC94D'), P.color('c3', '色 3', '#5CC8FF'), P.color('c4', '色 4', '#7EE081'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const cols = [m.col('c1', '#FF7AA2'), m.col('c2', '#FFC94D'), m.col('c3', '#5CC8FF'), m.col('c4', '#7EE081')]
      const list = Array.from(m.s('text').replace(/\s+/g, '')).slice(0, 12)
      const n = list.length
      if (!n) return
      const y = Y(m, 0.42)
      const R = Math.min(m.P ? u * 6.4 : u * 6, z.W / (n * 2.05))
      const gap = R * 2.05
      const x0 = z.cx - ((n - 1) * gap) / 2
      list.forEach((ch, i) => {
        const t0 = 0.1 + i * 0.1
        if (m.T < t0) return
        const sp = spring(m.T - t0, 16, 0.32)
        const bob = Math.sin(m.t * 3.2 - i * 0.7) * R * 0.12 * clamp((m.T - t0 - 0.4) * 2)
        const x = x0 + i * gap
        const yy = y + bob
        const col = cols[i % cols.length]
        c.save()
        c.translate(x, yy)
        c.scale(sp, sp)
        c.rotate(Math.sin(m.t * 2 + i) * 0.06)
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = R * 0.3
        c.shadowOffsetY = R * 0.12
        c.fillStyle = radial(c, -R * 0.3, -R * 0.35, R * 0.1, R * 1.2, [shade(col, 0.35), col, shade(col, -0.18)])
        c.beginPath()
        c.arc(0, 0, R, 0, TAU)
        c.fill()
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        c.fillStyle = 'rgba(255,255,255,0.55)'
        c.beginPath()
        c.ellipse(-R * 0.38, -R * 0.45, R * 0.24, R * 0.13, -0.6, 0, TAU)
        c.fill()
        text(c, ch, 0, R * 0.05, { size: R * 1.15, weight: 900, fam: 'round', color: '#FFFFFF', stroke: shade(col, -0.35), sw: R * 0.14 })
        c.restore()
      })
      const sub = m.s('text2')
      const ks = m.k(0.3 + n * 0.1, 0.5, E.outBack)
      if (sub && ks > 0) pill(c, sub, z.cx, y + R * 1.9, { size: R * 0.5 * clamp(ks, 0, 1.2), bg: '#FFFFFF', color: shade(cols[0], -0.45), align: 'center', weight: 900, fam: 'round', a: clamp(ks) })
    }
  }),
]

const TITLE_C: MotionAssetDef[] = [
  motion({
    id: 'ttl-ribbon-banner',
    name: '绶带横幅',
    cat: 'title',
    sec: 4.5,
    build: 1.6,
    note: '颁奖绶带式横幅：中间的彩带从中心向两边「唰」地展开（带一点回弹），两端的燕尾飘带随后从后面伸出来、折角处有深色阴影，彩带上白色粗体标题，上方三颗小星依次弹出。颁奖、表彰、冠军、开业、周年庆、「恭喜」',
    params: [P.text('text', '标题', '年度最佳新人'), P.text('text2', '下方小字', '2026 · 第十届创作者大会'), P.accent('#E11D48'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E11D48')
      const y = Y(m, 0.42)
      const size = m.P ? u * 6.4 : u * 6
      const title = m.s('text')
      const tw = Math.min(z.W * 0.7, measure(c, title, { size, weight: 900 }))
      const bw = tw + size * 2
      const bh = size * 1.7
      const kb = m.k(0, 0.6, E.outBack)
      if (kb <= 0) return
      const kt = m.k(0.45, 0.45, E.out3)
      const dark = shade(acc, -0.35)
      const darker = shade(acc, -0.55)
      // 燕尾
      if (kt > 0) {
        for (const dir of [-1, 1]) {
          const ex = z.cx + dir * (bw / 2 - size * 0.2)
          const tl = size * 1.6 * kt
          const ty = y + bh * 0.28
          c.fillStyle = dark
          c.beginPath()
          c.moveTo(ex, ty - bh / 2)
          c.lineTo(ex + dir * tl, ty - bh / 2)
          c.lineTo(ex + dir * (tl - size * 0.55), ty)
          c.lineTo(ex + dir * tl, ty + bh / 2)
          c.lineTo(ex, ty + bh / 2)
          c.closePath()
          c.fill()
          // 折角
          c.fillStyle = darker
          c.beginPath()
          c.moveTo(ex - dir * size * 0.35, y + bh / 2)
          c.lineTo(ex, y + bh / 2)
          c.lineTo(ex, ty + bh / 2)
          c.closePath()
          c.fill()
        }
      }
      c.save()
      c.translate(z.cx, y)
      c.scale(Math.max(0.001, kb), 1)
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 2
      c.shadowOffsetY = u * 0.6
      c.fillStyle = lin(c, 0, -bh / 2, 0, bh / 2, [shade(acc, 0.18), acc, shade(acc, -0.12)])
      c.fillRect(-bw / 2, -bh / 2, bw, bh)
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      c.fillStyle = 'rgba(255,255,255,0.22)'
      c.fillRect(-bw / 2, -bh / 2 + bh * 0.1, bw, Math.max(1, u * 0.15))
      c.fillRect(-bw / 2, bh / 2 - bh * 0.1, bw, Math.max(1, u * 0.15))
      c.restore()
      const ka = m.k(0.35, 0.4)
      if (ka > 0) text(c, title, z.cx, y + size * 0.04, { size, weight: 900, color: '#FFFFFF', maxW: tw, a: ka, stroke: rgba(darker, 0.5), sw: size * 0.06 })
      for (let i = 0; i < 3; i++) {
        const ks = m.k(0.8 + i * 0.12, 0.4, E.outBack)
        if (ks <= 0) continue
        const sx = z.cx + (i - 1) * size * 0.9
        const sy = y - bh * 0.95 - (i === 1 ? size * 0.25 : 0)
        c.save()
        c.translate(sx, sy)
        c.scale(ks, ks)
        c.fillStyle = '#FFD23A'
        c.shadowColor = HALO
        c.shadowBlur = u
        star(c, 0, 0, size * (i === 1 ? 0.42 : 0.3), size * (i === 1 ? 0.18 : 0.13))
        c.fill()
        c.restore()
      }
      const sub = m.s('text2')
      const kd = m.k(1, 0.5)
      if (sub && kd > 0) text(c, sub, z.cx, y + bh * 1.15, { size: size * 0.36, weight: 700, color: '#FFFFFF', a: kd, maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'ttl-diagonal-split',
    name: '斜切开合',
    cat: 'title',
    sec: 4.5,
    build: 1.8,
    note: '一个几乎撑满画面宽度的巨型粗体字先「砸」出来，随后沿一条斜线被一刀切开，上下两半分别向左上 / 右下错开，中间露出一条强调色的斜带，副标题顺着斜带的角度滑进来。观点颠覆、「真相是…」、反转、运动品牌、强冲击开场',
    params: [P.text('text', '巨型字', '真相'), P.text('text2', '斜带里的副标题', '你以为的努力，其实只是忙碌'), P.accent('#FFE14A'), P.num('angle', '切线角度', -9, -30, 30, 1, '°'), ypos(0.45)],
    draw(m) {
      const { c, w, h, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFE14A')
      const y = Y(m, 0.45)
      const title = m.s('text')
      const tw0 = measure(c, title, { size: 100, weight: 900 })
      const size = Math.min(m.P ? u * 34 : u * 28, (100 * z.W * 0.86) / Math.max(1, tw0))
      const th = (m.n('angle', -9) * Math.PI) / 180
      const ki = m.k(0, 0.45, E.in3)
      if (ki <= 0) return
      const kg = m.k(0.9, 0.6, E.out4)
      const gap = Math.max(size * 0.3, u * 7) * kg
      const nx = -Math.sin(th)
      const ny = Math.cos(th)
      const R = Math.hypot(w, h)
      const dx = Math.cos(th)
      const dy = Math.sin(th)
      const half = (side: number): void => {
        c.save()
        // 先整体平移这一半，再在平移后的坐标里建裁切区，切口才会跟着字一起走
        c.translate(nx * side * gap * 0.5 + dx * side * gap * 0.6, ny * side * gap * 0.5 + dy * side * gap * 0.6)
        c.beginPath()
        c.moveTo(z.cx - dx * R, y - dy * R)
        c.lineTo(z.cx + dx * R, y + dy * R)
        c.lineTo(z.cx + dx * R + nx * R * side, y + dy * R + ny * R * side)
        c.lineTo(z.cx - dx * R + nx * R * side, y - dy * R + ny * R * side)
        c.closePath()
        c.clip()
        c.translate(z.cx, y)
        const s = lerp(1.5, 1, ki)
        c.scale(s, s)
        text(c, title, 0, size * 0.04, { size, weight: 900, color: '#FFFFFF', a: ki, shadow: 'rgba(0,0,0,0.45)', blur: u * 2 })
        c.restore()
      }
      // 斜带
      if (kg > 0) {
        c.save()
        c.translate(z.cx, y)
        c.rotate(th)
        const bw = R * kg
        c.fillStyle = acc
        c.fillRect(-bw / 2, -gap * 0.42, bw, gap * 0.84)
        const sub = m.s('text2')
        const ks = m.k(1.2, 0.5, E.out3)
        if (sub && ks > 0) {
          clipRect(c, -bw / 2, -gap * 0.42, bw, gap * 0.84)
          text(c, sub, (1 - ks) * -w * 0.4, gap * 0.02, { size: Math.min(gap * 0.5, u * 4.4), weight: 900, color: onColor(acc), maxW: z.W * 0.9 })
          c.restore()
        }
        c.restore()
      }
      half(-1)
      half(1)
    }
  }),
  motion({
    id: 'ttl-liquid-fill',
    name: '液体灌注',
    cat: 'title',
    sec: 5,
    build: 2.4,
    note: '标题先只有白色空心描边，接着彩色液体从字的底部往上灌，液面是一条一直在晃动的波浪线（液面处有一道亮边），灌满后液面还会轻轻荡漾；旁边的百分比数字跟着液面一起涨到 100%。充电、进度、能量满格、饮品、「满分」、成长类标题',
    params: [P.text('text', '标题', '能量满格'), P.text('text2', '进度文字（留空不显示）', '100%'), P.color('liquid', '液体色', '#22D3EE'), P.color('liquid2', '液体底色', '#6366F1'), ypos(0.42)],
    draw(m) {
      const { c, w, u } = m
      const z = zone(m)
      const lc = m.col('liquid', '#22D3EE')
      const lc2 = m.col('liquid2', '#6366F1')
      const y = Y(m, 0.42)
      const size = m.P ? u * 15 : u * 14
      const title = m.s('text')
      const tw = Math.min(z.W, measure(c, title, { size, weight: 900 }))
      const ko = m.k(0, 0.5)
      if (ko <= 0) return
      const o = { size, weight: 900, maxW: z.W } as const
      backShade(c, z.cx, y, tw * 0.7 + size * 0.5, size * 1.7, ko)
      const lvl = m.k(0.4, 1.9, E.io2)
      const top = y - size * 0.62
      const bot = y + size * 0.55
      const surf = lerp(bot, top - size * 0.08, lvl)
      const amp = size * 0.05 * (lvl < 1 ? 1 : 0.5)
      const wave = (x: number): number => surf + Math.sin(x / size * 3.2 + m.t * 5) * amp + Math.sin(x / size * 7 - m.t * 3.4) * amp * 0.4
      // 液体部分：用波浪形裁切区画实心字
      if (lvl > 0) {
        c.save()
        c.beginPath()
        c.moveTo(0, m.h)
        for (let x = 0; x <= w; x += Math.max(4, u)) c.lineTo(x, wave(x))
        c.lineTo(w, m.h)
        c.closePath()
        c.clip()
        text(c, title, z.cx, y, { ...o, color: lin(c, 0, top, 0, bot, [lc, lc2]) })
        c.restore()
        // 液面亮边：只在液面下方一条窄带里再画一次浅色字，亮边就只落在字形内部，不会横穿整个画面
        {
          c.save()
          c.beginPath()
          const band = size * 0.07
          for (let x = 0; x <= w; x += Math.max(4, u)) {
            if (x === 0) c.moveTo(x, wave(x))
            else c.lineTo(x, wave(x))
          }
          for (let x = w; x >= 0; x -= Math.max(4, u)) c.lineTo(x, wave(x) + band)
          c.closePath()
          c.clip()
          text(c, title, z.cx, y, { ...o, color: mixColor(lc, '#FFFFFF', 0.65) })
          c.restore()
        }
      }
      // 描边（始终在最上层）
      text(c, title, z.cx, y, { ...o, color: 'rgba(255,255,255,0)', stroke: rgba('#FFFFFF', ko), sw: Math.max(2, size * 0.035) })
      const pct = m.s('text2')
      if (pct) {
        const n = parseFloat(pct)
        const shown = Number.isFinite(n) ? `${Math.round(n * lvl)}${pct.replace(/^[\d.]+/, '')}` : pct
        text(c, shown, z.cx + tw / 2 + size * 0.15, y - size * 0.35, { size: size * 0.24, weight: 800, fam: 'num', color: lc, align: 'left', a: ko, shadow: HALO, blur: u })
      }
    }
  }),

  motion({
    id: 'ttl-focus-pull',
    name: '跟焦显影',
    cat: 'title',
    sec: 4.5,
    build: 2,
    note: '电影跟焦一样的显影：标题一开始是失焦的一团虚影（字的重影向四周散开、略带红蓝色散、比正常大一点），焦点慢慢拉实，重影收拢成一个锐利的字，紧接着副标题也从虚到实。电影感片头、悬念揭晓、回忆、情绪类标题',
    params: [P.text('text', '标题', '那年夏天'), P.text('text2', '副标题', 'SUMMER OF 2016'), P.color('ink', '字色', '#FFFFFF'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const ink = m.col('ink', '#FFFFFF')
      const y = Y(m, 0.42)
      const size = m.P ? u * 12 : u * 11
      const ka = m.k(0, 0.6)
      if (ka <= 0) return
      const blurAt = (t0: number, dur: number): number => 1 - m.k(t0, dur, E.io3)
      const ghost = (s: string, yy: number, sz: number, b: number, o: { weight: number; fam: 'sans' | 'en'; ls?: number }): void => {
        const r = sz * 0.22 * b
        const sc = 1 + b * 0.08
        c.save()
        c.translate(z.cx, yy)
        c.scale(sc, sc)
        if (r < 0.5) {
          text(c, s, 0, 0, { size: sz, weight: o.weight, fam: o.fam, ls: o.ls, color: ink, maxW: z.W, shadow: HALO, blur: u * 1.2 })
        } else {
          const N = 10
          for (let i = 0; i < N; i++) {
            const a = (i / N) * TAU
            const col = i % 3 === 0 ? '#FF7A7A' : i % 3 === 1 ? '#7AB8FF' : ink
            text(c, s, Math.cos(a) * r, Math.sin(a) * r, { size: sz, weight: o.weight, fam: o.fam, ls: o.ls, color: col, a: (1.6 / N) * ka * (0.6 + 0.4 * (1 - b)), maxW: z.W })
          }
          text(c, s, 0, 0, { size: sz, weight: o.weight, fam: o.fam, ls: o.ls, color: ink, a: (1 - b) * ka, maxW: z.W })
        }
        c.restore()
      }
      backShade(c, z.cx, y + size * 0.3, size * 3.4, size * 2, ka)
      ghost(m.s('text'), y, size, blurAt(0.2, 1.5), { weight: 800, fam: 'sans', ls: size * 0.08 })
      const sub = m.s('text2')
      if (sub && m.T > 0.9) ghost(sub, y + size * 0.95, size * 0.26, blurAt(1.1, 1), { weight: 600, fam: 'en', ls: size * 0.1 })
    }
  }),
  motion({
    id: 'ttl-word-carousel',
    name: '轮播关键词',
    cat: 'title',
    sec: 6,
    build: 0.8,
    note: '前半句固定、后面的关键词不停轮换：「我们要做 [更快 / 更稳 / 更好]」，关键词在一块强调色胶囊里上下滚动切换，胶囊宽度跟着每个词的长短平滑伸缩，词与词之间有轻微的弹性。产品卖点、自我介绍（我是 设计师 / 博主 / 宝妈）、多场景适用',
    params: [P.text('text', '固定前半句', '这一次，我们要'), P.text('text2', '轮换词（用 | 分隔）', '更快|更稳|更懂你'), P.accent('#7C5CFF'), P.num('hold', '每个词停留', 1.2, 0.5, 4, 0.1, '秒', 'anim'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#7C5CFF')
      const y = Y(m, 0.42)
      const size = m.P ? u * 7.4 : u * 7
      const pre = m.s('text')
      const words = m
        .s('text2')
        .split(/[|｜\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (!words.length) return
      const hold = clamp(m.n('hold', 1.2), 0.5, 4)
      const ka = m.k(0, 0.6, E.out3)
      if (ka <= 0) return
      const ws = words.map((s) => measure(c, s, { size, weight: 900 }))
      const pw = measure(c, pre, { size, weight: 700 })
      const tt = Math.max(0, m.T - 0.5)
      const idx = Math.floor(tt / hold)
      const f = E.outBack(clamp((tt - idx * hold) / 0.45))
      const cur = idx % words.length
      const prev = (idx - 1 + words.length) % words.length
      const slotW = (idx === 0 ? ws[cur] : lerp(ws[prev], ws[cur], clamp(f))) + size * 0.9
      const total = Math.min(z.W, pw + size * 0.3 + slotW)
      const vertical = m.P && total > z.W * 0.9
      const x0 = vertical ? z.cx - pw / 2 : z.cx - total / 2
      const py = vertical ? y - size * 0.75 : y
      backShade(c, z.cx, y, total * 0.6 + size, size * (vertical ? 2.6 : 1.8), ka)
      text(c, pre, x0, py, { size, weight: 700, color: '#FFFFFF', align: 'left', a: ka, shadow: HALO, blur: u * 1.2, maxW: z.W })
      const sx = vertical ? z.cx - slotW / 2 : x0 + pw + size * 0.3
      const sy = vertical ? y + size * 0.75 : y
      const sh = size * 1.45
      c.save()
      c.globalAlpha *= ka
      fillRR(c, sx, sy - sh / 2, slotW, sh, sh * 0.3, acc)
      clipRect(c, sx, sy - sh / 2, slotW, sh)
      const fg = onColor(acc)
      if (idx > 0) text(c, words[prev], sx + slotW / 2, sy - f * sh, { size, weight: 900, color: fg, a: 1 - clamp(f) })
      text(c, words[cur], sx + slotW / 2, sy + (idx > 0 ? (1 - f) * sh : 0), { size, weight: 900, color: fg })
      c.restore()
      c.restore()
    }
  }),

  motion({
    id: 'ttl-sticker-slap',
    name: '贴纸大字',
    cat: 'title',
    sec: 4,
    build: 1.4,
    note: '像一张模切贴纸被「啪」地拍在画面上：标题字外面一圈很厚的白色贴纸边（带投影），里面是强调色的粗圆体字，拍上来时从大到小、带旋转回弹；副标题是另一张斜着贴的小贴纸，右上角再拍一个爆炸星「NEW」小贴纸。潮流、种草、好物推荐、搞笑、学生党',
    params: [P.text('text', '主贴纸', '巨好用'), P.text('text2', '小贴纸', '闭眼入不踩雷'), P.text('burst', '爆炸星文字', 'NEW'), P.accent('#FF4D6D'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF4D6D')
      const y = Y(m, 0.42)
      const size = m.P ? u * 14 : u * 13
      const title = m.s('text')
      const tw = Math.min(z.W * 0.85, measure(c, title, { size, weight: 900, fam: 'round' }))
      const slap = (s: string, x: number, yy: number, sz: number, rot: number, t0: number, fill: string, maxW: number): void => {
        const k = m.k(t0, 0.4, E.outBack)
        if (k <= 0) return
        c.save()
        c.translate(x, yy)
        c.rotate(rot + (1 - clamp(k)) * 0.4)
        const s2 = lerp(1.7, 1, clamp(k)) * (k > 1 ? k : 1)
        c.scale(s2, s2)
        c.globalAlpha *= clamp(k * 2)
        text(c, s, 0, 0, { size: sz, weight: 900, fam: 'round', color: '#FFFFFF', stroke: '#FFFFFF', sw: sz * 0.36, maxW, shadow: 'rgba(0,0,0,0.38)', blur: sz * 0.12, oy: sz * 0.05 })
        text(c, s, 0, 0, { size: sz, weight: 900, fam: 'round', color: fill, stroke: shade(fill, -0.35), sw: sz * 0.05, maxW })
        c.restore()
      }
      slap(title, z.cx, y, size, -0.05, 0, acc, z.W * 0.85)
      const sub = m.s('text2')
      if (sub) slap(sub, z.cx + size * 0.4, y + size * 0.95, size * 0.32, 0.05, 0.45, '#1F2937', z.W * 0.7)
      const b = m.s('burst')
      const kb = m.k(0.75, 0.35, E.outBack)
      if (b && kb > 0) {
        const bx = z.cx + tw / 2 + size * 0.1
        const by = y - size * 0.55
        const r = size * 0.42
        c.save()
        c.translate(bx, by)
        c.rotate(0.25 + Math.sin(m.t * 2) * 0.05)
        c.scale(kb, kb)
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = r * 0.2
        c.fillStyle = '#FFFFFF'
        star(c, 0, 0, r * 1.12, r * 0.86, 14)
        c.fill()
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.fillStyle = '#FFD23A'
        star(c, 0, 0, r, r * 0.76, 14)
        c.fill()
        text(c, b, 0, r * 0.04, { size: r * 0.42, weight: 900, fam: 'sans', color: INK, maxW: r * 1.6 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'ttl-light-trace',
    name: '光点描框',
    cat: 'title',
    sec: 5,
    build: 2,
    note: '一颗带拖尾的发光光点沿着标题外的圆角框绕一圈，走过的地方留下一道细亮线，绕完一圈合拢的瞬间标题「亮」出来（先过曝再回落），之后光点继续沿框慢慢巡游。科技、高端品牌、奖项、发布会、「重磅」类标题',
    params: [P.text('text', '标题', '全新发布'), P.text('text2', '副标题', 'NEXT GENERATION'), P.color('beam', '光色', '#7DD3FC'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const bc = m.col('beam', '#7DD3FC')
      const y = Y(m, 0.42)
      const size = m.P ? u * 10 : u * 9.5
      const title = m.s('text')
      const tw = Math.min(z.W - size, measure(c, title, { size, weight: 800, ls: size * 0.05 }))
      const bw = tw + size * 1.4
      const bh = size * 2.3
      const x0 = z.cx - bw / 2
      const y0 = y - bh / 2 + size * 0.2
      const r = bh * 0.22
      const per = 2 * (bw + bh)
      // 周长参数 → 框上的点（圆角近似：直边 + 角上按弧走）
      const at = (d: number): [number, number] => {
        let s = ((d % per) + per) % per
        const sw = bw - 2 * r
        const sh = bh - 2 * r
        const arc = (Math.PI / 2) * r
        const segs: Array<[number, (q: number) => [number, number]]> = [
          [sw, (q) => [x0 + r + q * sw, y0]],
          [arc, (q) => [x0 + bw - r + Math.sin(q * Math.PI / 2) * r, y0 + r - Math.cos(q * Math.PI / 2) * r]],
          [sh, (q) => [x0 + bw, y0 + r + q * sh]],
          [arc, (q) => [x0 + bw - r + Math.cos(q * Math.PI / 2) * r, y0 + bh - r + Math.sin(q * Math.PI / 2) * r]],
          [sw, (q) => [x0 + bw - r - q * sw, y0 + bh]],
          [arc, (q) => [x0 + r - Math.sin(q * Math.PI / 2) * r, y0 + bh - r + Math.cos(q * Math.PI / 2) * r]],
          [sh, (q) => [x0, y0 + bh - r - q * sh]],
          [arc, (q) => [x0 + r - Math.cos(q * Math.PI / 2) * r, y0 + r - Math.sin(q * Math.PI / 2) * r]]
        ]
        for (const [L, f] of segs) {
          if (s <= L) return f(s / Math.max(1e-6, L))
          s -= L
        }
        return [x0 + r, y0]
      }
      const kd = m.k(0.1, 1.4, E.io2)
      if (kd <= 0) return
      const head = kd < 1 ? per * kd : per + (m.T - 1.5) * per * 0.12
      backShade(c, z.cx, y, bw * 0.7, bh * 1.2, m.k(0, 0.6))
      // 留下的线
      const p = new Path2D()
      const done = Math.min(per, per * kd)
      for (let i = 0; i <= 120; i++) {
        const [x, yy] = at((done * i) / 120)
        if (i === 0) p.moveTo(x, yy)
        else p.lineTo(x, yy)
      }
      c.save()
      c.lineJoin = 'round'
      c.strokeStyle = rgba(bc, 0.85)
      c.lineWidth = Math.max(1.5, u * 0.22)
      c.shadowColor = rgba(bc, 0.8)
      c.shadowBlur = u * 1.2
      c.stroke(p)
      c.restore()
      // 光点 + 拖尾
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.lineCap = 'round'
      for (let i = 0; i < 10; i++) {
        const [xa, ya] = at(head - per * 0.012 * i)
        const [xb, yb] = at(head - per * 0.012 * (i + 1))
        c.strokeStyle = rgba(bc, 0.7 * (1 - i / 10))
        c.lineWidth = u * (1 - i / 12) * 0.9
        c.beginPath()
        c.moveTo(xa, ya)
        c.lineTo(xb, yb)
        c.stroke()
      }
      const [hx, hy] = at(head)
      glow(c, hx, hy, u * 5, bc, 0.9)
      glow(c, hx, hy, u * 1.4, '#FFFFFF', 1)
      c.restore()
      // 标题亮出
      const kt = m.k(1.45, 0.7, E.out2)
      if (kt > 0) {
        const flash = Math.max(0, 1 - kt * 2)
        text(c, title, z.cx, y + size * 0.2, { size, weight: 800, ls: size * 0.05, color: '#FFFFFF', a: clamp(kt * 2), maxW: z.W - size, shadow: flash > 0 ? rgba(bc, 0.9) : HALO, blur: u * (1.2 + flash * 4) })
      }
      const sub = m.s('text2')
      const ks = m.k(1.8, 0.6)
      if (sub && ks > 0) text(c, sub, z.cx, y0 + bh + size * 0.45, { size: size * 0.26, weight: 800, fam: 'en', color: mixColor(bc, '#FFFFFF', 0.45), ls: size * 0.1, a: ks, maxW: z.W, shadow: HALO, blur: u * 1.2 })
    }
  }),

  motion({
    id: 'ttl-scroll-unroll',
    name: '卷轴展开',
    cat: 'title',
    sec: 5,
    build: 2,
    note: '中式卷轴横向展开：两根带金色轴头的深木色卷轴从中间并在一起开始，向左右两边滚开，中间露出米黄宣纸，宣纸上楷体墨字标题随着展开逐步显露，右侧落一枚小红印。国风、历史、古诗词、春节、文化宣传、「开卷有益」',
    params: [P.text('text', '标题', '千里江山图'), P.text('text2', '小字落款', '北宋 · 王希孟'), P.color('paperc', '纸色', '#F3E7C9'), P.color('rod', '卷轴色', '#5B3A1E'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const pc = m.col('paperc', '#F3E7C9')
      const rc = m.col('rod', '#5B3A1E')
      const y = Y(m, 0.42)
      const size = m.P ? u * 8.6 : u * 8
      const title = m.s('text')
      const tw = Math.min(z.W * 0.8, measure(c, title, { size, weight: 700, fam: 'kai', ls: size * 0.15 }))
      const pw = Math.min(z.W - u * 4, tw + size * 2.6)
      const ph = size * 2.6
      const ko = m.k(0, 0.35, E.out2)
      if (ko <= 0) return
      const kx = m.k(0.3, 1.3, E.io3)
      const half = (pw / 2) * kx
      c.save()
      c.globalAlpha *= ko
      if (half > 1) {
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u * 2.4
        c.shadowOffsetY = u * 0.8
        fillRR(c, z.cx - half, y - ph / 2, half * 2, ph, 0, pc)
        c.shadowColor = 'rgba(0,0,0,0)'
        c.shadowBlur = 0
        c.shadowOffsetY = 0
        clipRect(c, z.cx - half, y - ph / 2, half * 2, ph)
        // 宣纸纹理：淡淡的纤维斑点 + 上下装裱边
        c.fillStyle = rgba(shade(pc, -0.25), 0.25)
        for (let i = 0; i < 40; i++) c.fillRect(z.cx - pw / 2 + hash(i, 61) * pw, y - ph / 2 + hash(i, 62) * ph, u * (0.3 + hash(i, 63) * 1.2), Math.max(1, u * 0.12))
        fillRR(c, z.cx - pw / 2, y - ph / 2, pw, ph * 0.1, 0, rgba(shade(pc, -0.35), 0.55))
        fillRR(c, z.cx - pw / 2, y + ph / 2 - ph * 0.1, pw, ph * 0.1, 0, rgba(shade(pc, -0.35), 0.55))
        text(c, title, z.cx, y + size * 0.02, { size, weight: 700, fam: 'kai', color: '#1B1B1B', ls: size * 0.15, maxW: z.W * 0.8 })
        const sub = m.s('text2')
        if (sub) text(c, sub, z.cx + tw / 2 + size * 0.2, y + ph * 0.3, { size: size * 0.3, weight: 600, fam: 'kai', color: '#3A3A3A', align: 'right' })
        const ks = m.k(1.5, 0.3, E.in2)
        if (ks > 0) {
          const s = size * 0.5 * lerp(1.5, 1, ks)
          const sx = z.cx + tw / 2 + size * 0.35
          const sy = y + ph * 0.3 - s / 2
          fillRR(c, sx, sy, s, s, s * 0.08, rgba('#C8102E', ks))
          text(c, '珍藏', sx + s / 2, sy + s / 2, { size: s * 0.36, weight: 700, fam: 'kai', color: '#FBE9D0', a: ks, maxW: s * 0.9 })
        }
        c.restore()
      }
      // 卷轴
      for (const dir of [-1, 1]) {
        const rx = z.cx + dir * half
        const rw = size * 0.34
        const rh = ph * 1.18
        c.fillStyle = lin(c, rx - rw / 2, 0, rx + rw / 2, 0, [shade(rc, -0.35), shade(rc, 0.25), rc, shade(rc, -0.45)])
        c.fillRect(rx - rw / 2, y - rh / 2, rw, rh)
        // 金色轴头
        for (const ey of [-1, 1]) {
          const cap = lin(c, rx - rw * 0.7, 0, rx + rw * 0.7, 0, ['#8A6A2C', '#F6DFA4', '#B88D3E'])
          fillRR(c, rx - rw * 0.7, y + (ey * rh) / 2 - (ey > 0 ? 0 : size * 0.22), rw * 1.4, size * 0.22, size * 0.06, cap)
        }
      }
      c.restore()
    }
  }),
  motion({
    id: 'ttl-retro-80s',
    name: '80 年代镀铬字',
    cat: 'title',
    sec: 5,
    build: 1.8,
    note: '80 年代合成器浪潮海报字：粗斜体大字是经典「镀铬」渐变（上半天蓝到白、中间一道地平线、下半深紫到橙粉），字后面一轮条纹落日缓缓升起，下方一行粉色霓虹手写体斜着写出，字上一颗星芒闪烁。复古、蒸汽波、怀旧金曲、夜跑、赛车、年代感 vlog',
    params: [P.text('text', '主标题', 'NIGHT DRIVE'), P.text('text2', '手写副标题', 'since 1986'), P.color('neon', '霓虹色', '#FF4FD8'), P.color('sun', '落日色', '#FF9F43'), ypos(0.42)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const neon = m.col('neon', '#FF4FD8')
      const sunC = m.col('sun', '#FF9F43')
      const y = Y(m, 0.42)
      const title = m.s('text')
      const tw0 = measure(c, title, { size: 100, weight: 900, fam: 'impact', italic: true })
      const size = Math.min(m.P ? u * 15 : u * 14, (100 * z.W * 0.9) / Math.max(1, tw0))
      const tw = (tw0 * size) / 100
      // 条纹落日
      const ks = m.k(0, 1.4, E.out3)
      if (ks > 0) {
        const R = Math.max(size * 1.3, tw * 0.32)
        const sy = y - size * 0.15 + (1 - ks) * R * 0.6
        c.save()
        c.beginPath()
        c.rect(z.cx - R, sy - R, R * 2, R)
        c.clip()
        c.globalAlpha *= ks
        c.fillStyle = lin(c, 0, sy - R, 0, sy, ['#FFE66D', sunC, '#FF3D7F'])
        c.beginPath()
        for (let i = 0; i < 7; i++) {
          const b0 = sy - R + (R * i) / 7
          const gap = i < 3 ? 0 : (R / 7) * (0.12 + (i - 3) * 0.1)
          c.rect(z.cx - R, b0 + gap, R * 2, R / 7 - gap)
        }
        c.save()
        c.clip()
        c.beginPath()
        c.arc(z.cx, sy, R, Math.PI, TAU)
        c.fill()
        c.restore()
        c.restore()
      }
      const kt = m.k(0.3, 0.6, E.outBack)
      if (kt > 0) {
        c.save()
        c.translate(z.cx, y)
        c.scale(lerp(0.4, 1, clamp(kt)), lerp(0.4, 1, clamp(kt)))
        const chrome = lin(c, 0, -size * 0.5, 0, size * 0.5, [
          [0, '#5EC8FF'],
          [0.45, '#FFFFFF'],
          [0.5, '#2A0F4A'],
          [0.56, '#5B2A86'],
          [0.8, '#FF7AC6'],
          [1, '#FFD1A1']
        ])
        text(c, title, size * 0.05, size * 0.08, { size, weight: 900, fam: 'impact', italic: true, color: 'rgba(20,4,40,0.8)' })
        text(c, title, 0, 0, { size, weight: 900, fam: 'impact', italic: true, color: chrome, stroke: '#FFFFFF', sw: size * 0.035 })
        c.restore()
      }
      const sub = m.s('text2')
      const kw = m.k(0.9, 0.8, E.io2)
      if (sub && kw > 0) {
        const ss = size * 0.42
        const sw = measure(c, sub, { size: ss, weight: 400, fam: 'script' })
        c.save()
        c.translate(z.cx + tw * 0.12, y + size * 0.72)
        c.rotate(-0.08)
        clipRect(c, -sw / 2 - ss, -ss, (sw + ss * 2) * kw, ss * 2)
        c.globalCompositeOperation = 'lighter'
        text(c, sub, 0, 0, { size: ss, weight: 400, fam: 'script', color: rgba(neon, 0), stroke: rgba(neon, 0.35), sw: ss * 0.22 })
        text(c, sub, 0, 0, { size: ss, weight: 400, fam: 'script', color: '#FFE4F7', stroke: neon, sw: ss * 0.06 })
        c.restore()
        c.restore()
      }
      const kp = m.k(1.3, 0.3)
      if (kp > 0) {
        const s = size * 0.28 * (0.7 + 0.3 * Math.sin(m.t * 5)) * kp
        const sx = z.cx - tw * 0.38
        const sy = y - size * 0.36
        c.save()
        c.globalCompositeOperation = 'lighter'
        glow(c, sx, sy, s * 1.2, '#FFFFFF', 0.6)
        c.fillStyle = '#FFFFFF'
        c.beginPath()
        c.moveTo(sx, sy - s)
        c.quadraticCurveTo(sx, sy, sx + s, sy)
        c.quadraticCurveTo(sx, sy, sx, sy + s)
        c.quadraticCurveTo(sx, sy, sx - s, sy)
        c.quadraticCurveTo(sx, sy, sx, sy - s)
        c.fill()
        c.restore()
      }
    }
  }),

  motion({
    id: 'ttl-minimal-line',
    name: '极简细线标题',
    cat: 'title',
    sec: 5,
    build: 2.2,
    note: '高级品牌的极简排版：一根细竖线从上往下缓缓长出，竖线右侧依次浮现宽字距的小号英文眉题、细字重的大标题、一行灰白副标题，所有元素都用很慢的缓动滑入（克制、留白多）。奢侈品、建筑、家居、摄影作品集、高端探店、个人品牌',
    params: [P.text('text', '标题', '少即是多'), P.text('text2', '副标题', '一间 40㎡ 公寓的极简改造'), P.text('text3', '眉题', 'LESS  IS  MORE'), P.accent('#D9C4A0'), ypos(0.45)],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#D9C4A0')
      const y = Y(m, 0.45)
      const size = m.P ? u * 9 : u * 8
      const center = m.P
      const lx = center ? z.cx : z.L + u * 6
      const H = size * 3.2
      const kl = m.k(0, 1.2, E.io3)
      if (kl <= 0) return
      const top = y - H / 2
      backShade(c, center ? z.cx : lx + size * 3, y, size * 5, H * 1.2, kl * 0.8)
      if (center) {
        c.fillStyle = rgba(acc, 0.9)
        c.fillRect(z.cx - Math.max(1, u * 0.08), top - size * 0.9, Math.max(1.5, u * 0.16), size * 0.7 * kl)
      } else {
        c.fillStyle = rgba(acc, 0.9)
        c.fillRect(lx, top, Math.max(1.5, u * 0.16), H * kl)
      }
      const tx = center ? z.cx : lx + size * 0.7
      const align = center ? 'center' : 'left'
      const slide = (t0: number): [number, number] => {
        const k = m.k(t0, 1.2, E.out4)
        return [k, (1 - k) * size * 0.5]
      }
      const [k1, d1] = slide(0.5)
      if (k1 > 0) text(c, m.s('text3'), tx + (center ? 0 : d1), top + size * 0.35, { size: size * 0.2, weight: 500, fam: 'en', color: acc, ls: size * 0.12, align, a: k1, maxW: z.W, shadow: HALO, blur: u })
      const [k2, d2] = slide(0.75)
      if (k2 > 0) text(c, m.s('text'), tx + (center ? 0 : d2), top + size * 1.35, { size, weight: 300, color: '#FFFFFF', ls: size * 0.08, align, a: k2, maxW: z.W - (center ? 0 : size), shadow: HALO, blur: u * 1.2 })
      const [k3, d3] = slide(1.0)
      if (k3 > 0) text(c, m.s('text2'), tx + (center ? 0 : d3), top + size * 2.45, { size: size * 0.3, weight: 400, color: 'rgba(255,255,255,0.78)', ls: size * 0.03, align, a: k3, maxW: z.W, shadow: HALO, blur: u })
    }
  }),
  // C-NEXT
]

export const TITLE: MotionAssetDef[] = [...TITLE_A, ...TITLE_B, ...TITLE_C]
