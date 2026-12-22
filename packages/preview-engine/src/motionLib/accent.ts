/**
 * 元件 · 强调（acc-）：一瞬间的情绪 / 节奏强调——冲击波、冲击帧、速度线、打击火花、暴击数字、升级光柱、漫画情绪符号……
 * 多数在一个锚点（ox / oy，通常放在人物头部或说话的位置）上发生，短促有力，可设重复。
 * 粒子用 hash 定位，不做逐粒子 shadowBlur；参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import { E, P, TAU, clamp, dot, fillRR, hash, lerp, lin, measure, mixColor, motion, radial, rgba, shade, spring, star, text, type C, type M } from './kit'

/** 短边单位 */
const S = (m: M): number => Math.min(m.w, m.h)
/** 锚点参数 */
const PO = (dx: number, dy: number): ReturnType<typeof P.num>[] => [P.num('ox', '锚点 横向', dx, 0, 1, 0.01), P.num('oy', '锚点 纵向', dy, 0, 1, 0.01)]
const AT = (m: M, dx: number, dy: number): [number, number] => [m.w * clamp(m.n('ox', dx)), m.h * clamp(m.n('oy', dy))]
/** 重复触发：返回距离最近一次触发的秒数（未触发返回 -1） */
function since(m: M, at: number, every: number): number {
  const d = m.T - at
  if (d < 0) return -1
  return every > 0 ? d % every : d
}
/** 尖刺星形路径（n 根长短不一的刺） */
function spikes(c: C, R: number, r: number, n: number, seed: number, rot = 0): void {
  c.beginPath()
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i / (n * 2)) * TAU
    const rr = i % 2 ? r : R * (0.65 + hash(i, seed) * 0.35)
    if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
    else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
  }
  c.closePath()
}

const ACCENT_A: MotionAssetDef[] = [
  motion({
    id: 'acc-shockwave',
    name: '冲击波',
    cat: 'accent',
    sec: 3,
    build: 0.2,
    note: '以锚点为中心炸开一圈冲击波：先是一下白色闪光核，紧接着一道粗的能量环高速向外扩散、越扩越薄越淡，后面跟着第二道细环；同时一圈碎屑和火星沿径向飞出、迅速减速。可设定间隔重复。重点结论落地、反转、「砰」的一下、拳击 / 跺脚、开场爆点',
    params: [...PO(0.5, 0.45), P.color('wave', '波色', '#7DD3FC'), P.num('every', '重复间隔（0 只一次）', 1.5, 0, 6, 0.1, '秒'), P.num('size', '范围', 100, 30, 200, 5, '%')],
    draw(m) {
      const { c } = m
      const s = S(m)
      const [x, y] = AT(m, 0.5, 0.45)
      const col = m.col('wave', '#7DD3FC')
      const d = since(m, 0.15, m.n('every', 0))
      if (d < 0 || d > 1.4) return
      const Rmax = s * 0.6 * clamp(m.n('size', 100) / 100, 0.2, 3)
      c.save()
      c.globalCompositeOperation = 'lighter'
      // 闪光核
      const kf = clamp(1 - d / 0.25)
      if (kf > 0) {
        const r = s * 0.18 * (0.6 + (1 - kf) * 0.8)
        c.fillStyle = radial(c, x, y, 0, r, [rgba('#FFFFFF', 0.95 * kf), rgba(col, 0.5 * kf), rgba(col, 0)])
        c.fillRect(x - r, y - r, r * 2, r * 2)
      }
      for (const [delay, wmul, amul] of [
        [0, 1, 1],
        [0.12, 0.4, 0.7]
      ] as Array<[number, number, number]>) {
        const q = clamp((d - delay) / 0.9)
        if (q <= 0 || q >= 1) continue
        const R = Rmax * E.out3(q)
        const lw = s * 0.05 * wmul * (1 - q)
        const a = (1 - q) * amul
        c.lineWidth = lw * 2.4
        c.strokeStyle = rgba(col, 0.18 * a)
        c.beginPath()
        c.arc(x, y, R, 0, TAU)
        c.stroke()
        c.lineWidth = lw
        c.strokeStyle = rgba(mixColor(col, '#FFFFFF', 0.5), 0.8 * a)
        c.stroke()
      }
      // 碎屑
      const p = new Path2D()
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * TAU + hash(i, 1) * 0.3
        const v = Rmax * (0.5 + hash(i, 2) * 0.7)
        const dist = v * (1 - Math.exp(-4 * d))
        const r = s * (0.003 + hash(i, 3) * 0.005) * clamp(1 - d / 1.2)
        if (r <= 0) continue
        const px = x + Math.cos(a) * dist
        const py = y + Math.sin(a) * dist + d * d * s * 0.08
        p.moveTo(px + r, py)
        p.arc(px, py, r, 0, TAU)
      }
      c.fillStyle = rgba(mixColor(col, '#FFFFFF', 0.6), 0.9)
      c.fill(p)
      c.restore()
    }
  }),
  motion({
    id: 'acc-impact-frame',
    name: '漫画冲击帧',
    cat: 'accent',
    sec: 2,
    build: 0.1,
    note: '动漫里的「冲击帧」：重击那一刻画面连闪三帧——先一帧纯白闪、再一帧近乎全黑上炸开一圈白色锯齿放射线、再一帧血红色底配黑色放射线，然后迅速退回原画面，只在四周残留一圈渐隐的放射速度线；可叠一个描边大拟声字（砰！/ 咚！）。反转、暴击、震惊、「这一拳」、节奏卡点',
    params: [...PO(0.5, 0.45), P.text('text', '拟声字（可空）', '砰！'), P.color('hot', '第三帧颜色', '#DC2626'), P.num('every', '重复间隔（0 只一次）', 0, 0, 6, 0.1, '秒')],
    draw(m) {
      const { c, w, h } = m
      const s = S(m)
      const [x, y] = AT(m, 0.5, 0.45)
      const hot = m.col('hot', '#DC2626')
      const d = since(m, 0.1, m.n('every', 0))
      if (d < 0 || d > 1.4) return
      const F = 1 / 24
      const frame = Math.floor(d / (F * 1.5))
      const D = Math.hypot(w, h)
      const rays = (col: string, a: number, inner: number, seed: number): void => {
        c.save()
        c.translate(x, y)
        c.fillStyle = rgba(col, a)
        c.beginPath()
        const n = 64
        for (let i = 0; i < n; i++) {
          const a0 = (i / n) * TAU + hash(i, seed) * 0.05
          const wd = 0.012 + hash(i, seed + 1) * 0.02
          const r0 = inner * (0.8 + hash(i, seed + 2) * 0.5)
          c.moveTo(Math.cos(a0) * r0, Math.sin(a0) * r0)
          c.lineTo(Math.cos(a0 - wd) * D, Math.sin(a0 - wd) * D)
          c.lineTo(Math.cos(a0 + wd) * D, Math.sin(a0 + wd) * D)
          c.closePath()
        }
        c.fill()
        c.restore()
      }
      if (frame === 0) {
        c.fillStyle = 'rgba(255,255,255,0.92)'
        c.fillRect(0, 0, w, h)
      } else if (frame === 1) {
        c.fillStyle = 'rgba(8,8,10,0.9)'
        c.fillRect(0, 0, w, h)
        rays('#FFFFFF', 0.95, s * 0.12, 3)
      } else if (frame === 2) {
        c.fillStyle = rgba(hot, 0.82)
        c.fillRect(0, 0, w, h)
        rays('#000000', 0.9, s * 0.16, 7)
      } else {
        // 残留速度线
        const q = clamp((d - F * 4.5) / 0.9)
        c.save()
        c.beginPath()
        c.rect(0, 0, w, h)
        c.ellipse(x, y, s * 0.45, s * 0.38, 0, 0, TAU, true)
        c.clip()
        rays('#FFFFFF', 0.55 * (1 - q), s * (0.42 + q * 0.2), 11)
        c.restore()
      }
      const str = m.s('text')
      if (str && d < 1.3) {
        const k = clamp(d / 0.12)
        const fade = clamp((1.3 - d) / 0.3)
        const fs = s * 0.2 * lerp(1.6, 1, E.outBack(k))
        c.save()
        c.translate(x, y - s * 0.02)
        c.rotate(-0.12)
        text(c, str, 0, 0, { size: fs, weight: 900, fam: 'impact', color: frame === 1 ? '#000000' : '#FFFFFF', stroke: frame === 1 ? '#FFFFFF' : '#000000', sw: fs * 0.08, a: fade, maxW: w * 0.8 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'acc-speed-lines',
    name: '疾速流线',
    cat: 'accent',
    sec: 4,
    build: 0.4,
    note: '漫画 / 动画里表现「飞快」的平行速度线：一根根两头尖的白色细长流线沿设定方向高速掠过画面，长短粗细不一、近处的更粗更快；中间留一条较干净的横带不挡人脸，边缘的线更密。可选水平 / 竖直 / 斜向。冲刺、赶时间、快进、「一秒到达」、高能片段、运动镜头',
    params: [P.pick('dir', '方向', 'h', [['h', '水平 ←'], ['v', '竖直 ↓'], ['d', '斜向 ↘']]), P.num('density', '密度', 60, 15, 150, 1), P.color('line', '线色', '#FFFFFF'), P.num('clear', '中间留白', 0.35, 0, 0.8, 0.01)],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const col = m.col('line', '#FFFFFF')
      const dir = m.s('dir', 'h')
      const n = Math.round(clamp(m.n('density', 60), 1, 300))
      const clear = clamp(m.n('clear', 0.35), 0, 0.9)
      const ka = m.k(0, 0.25, E.out2)
      if (ka <= 0) return
      const ang = dir === 'v' ? Math.PI / 2 : dir === 'd' ? Math.atan2(h, w) : Math.PI
      const L = Math.hypot(w, h)
      c.save()
      c.translate(w / 2, h / 2)
      c.rotate(ang)
      const p = new Path2D()
      for (let i = 0; i < n; i++) {
        // 横向位置（垂直于运动方向），避开中间留白带
        let v = hash(i, 1) * 2 - 1
        const gap = clear
        v = Math.sign(v || 1) * lerp(gap, 1, Math.abs(v))
        const off = v * (dir === 'h' ? h : dir === 'v' ? w : L * 0.6) * 0.5
        const near = hash(i, 2)
        const len = L * (0.12 + near * 0.3)
        const sp = L * (1.4 + near * 2.2)
        const q = ((T * sp + hash(i, 3) * L * 3) % (L * 1.6 + len)) - L * 0.8 - len
        const th = s * (0.0015 + near * near * 0.006)
        p.moveTo(q, off)
        p.lineTo(q + len * 0.5, off - th)
        p.lineTo(q + len, off)
        p.lineTo(q + len * 0.5, off + th)
        p.closePath()
      }
      c.fillStyle = rgba(col, 0.85 * ka)
      c.fill(p)
      c.restore()
    }
  }),
  motion({
    id: 'acc-zoom-burst',
    name: '推进冲击框',
    cat: 'accent',
    sec: 3,
    build: 0.6,
    note: '「镜头猛推」的强调：和画面同比例的白色圆角框从画面边缘一层层向锚点急速收缩，像镜头连续推进三下，每一下伴随四角取景线一闪和一圈淡淡的暗角收紧；最后一层停在锚点外围轻轻呼吸。可设推几下。重点人物、关键细节、「注意看」、反应镜头、卡点强调',
    params: [...PO(0.5, 0.42), P.num('hits', '推进次数', 3, 1, 6, 1), P.color('line', '框色', '#FFFFFF'), P.num('beat', '每下间隔', 0.22, 0.1, 0.6, 0.01, '秒')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const [x, y] = AT(m, 0.5, 0.42)
      const col = m.col('line', '#FFFFFF')
      const hits = Math.round(clamp(m.n('hits', 3), 1, 10))
      const beat = clamp(m.n('beat', 0.22), 0.05, 2)
      const ar = w / h
      const lw = Math.max(2, s * 0.005)
      for (let i = 0; i < hits; i++) {
        const d = T - i * beat
        if (d < 0) continue
        const last = i === hits - 1
        const q = clamp(d / (beat * 1.6))
        // 第 i 下的目标尺寸：逐级变小
        const f1 = lerp(0.8, 0.32, (i + 1) / hits)
        const f0 = i === 0 ? 1.05 : lerp(0.8, 0.32, i / hits)
        const f = lerp(f0, f1, E.out4(q)) * (last && q >= 1 ? 1 + Math.sin(t * 3) * 0.01 : 1)
        const a = last ? 1 : clamp(1 - (d - beat * 1.2) / 0.3)
        if (a <= 0) continue
        const bh = h * f
        const bw = bh * ar
        const cx = lerp(w / 2, x, 1 - f)
        const cy = lerp(h / 2, y, 1 - f)
        c.save()
        c.globalAlpha *= a
        c.shadowColor = 'rgba(0,0,0,0.5)'
        c.shadowBlur = s * 0.006
        c.strokeStyle = col
        c.lineWidth = lw * (last ? 1.2 : 0.8)
        c.beginPath()
        const r = s * 0.02
        c.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, r)
        c.stroke()
        // 四角取景线（加粗短线）
        const L = Math.min(bw, bh) * 0.12
        c.lineWidth = lw * 2.2
        c.lineCap = 'round'
        c.beginPath()
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1]
        ]) {
          const px = cx + (sx * bw) / 2
          const py = cy + (sy * bh) / 2
          c.moveTo(px - sx * L, py)
          c.lineTo(px, py)
          c.lineTo(px, py - sy * L)
        }
        c.stroke()
        c.restore()
        // 暗角收紧：框外压暗
        if (q < 1 || last) {
          const da = (last ? 0.35 : 0.25 * (1 - q)) * a
          c.save()
          c.beginPath()
          c.rect(0, 0, w, h)
          c.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, r)
          c.fillStyle = `rgba(0,0,0,${da})`
          c.fill('evenodd')
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'acc-heartbeat',
    name: '心跳紧张',
    cat: 'accent',
    sec: 6,
    build: 0.8,
    note: '紧张时刻的心跳：画面四周的暗红色暗角跟着「咚—咚」的双拍节奏一收一放，底部一条心电图绿线从左往右扫描、每一拍画出一个尖峰（扫描头带亮点和残影），角落一颗爱心跟着跳并显示实时 BPM，越往后心跳可以越快。紧张、悬念、心动、刺激挑战、等待结果、恐怖片段',
    params: [P.num('bpm', '起始心率', 90, 50, 180, 1), P.num('rise', '逐渐加快', 30, 0, 100, 1), P.color('vig', '暗角色', '#B91C1C'), P.color('ecg', '心电线色', '#4ADE80'), P.flag('label', '显示 BPM', true)],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const vig = m.col('vig', '#B91C1C')
      const ecg = m.col('ecg', '#4ADE80')
      const ka = m.k(0, 0.6, E.out2)
      if (ka <= 0) return
      const b0 = clamp(m.n('bpm', 90), 30, 240)
      const rise = m.n('rise', 30)
      // 心率随时间线性加快；相位 = ∫bpm/60 dt
      const bpmAt = (tt: number): number => b0 + (rise * Math.min(tt, 6)) / 6
      const phase = (tt: number): number => (b0 * tt + (rise / 12) * Math.min(tt, 6) ** 2 + (tt > 6 ? rise * (tt - 6) : 0)) / 60
      const ph = phase(T)
      const fr = ph % 1
      // 双拍包络：lub（0）+ dub（0.28）
      const pulse = (f: number): number => Math.exp(-((f - 0.02) ** 2) / 0.0025) + 0.6 * Math.exp(-((f - 0.28) ** 2) / 0.0025)
      const pk = pulse(fr)
      // 暗角
      const R0 = Math.hypot(w, h) / 2
      c.save()
      c.fillStyle = radial(c, w / 2, h / 2, R0 * lerp(0.62, 0.48, pk), R0 * 1.05, ['rgba(0,0,0,0)', rgba(vig, 0.35 * ka + 0.25 * pk * ka), rgba(shade(vig, -0.5), 0.75 * ka)])
      c.fillRect(0, 0, w, h)
      c.restore()
      // 心电图：取过去 2.4 秒，映射到底部条
      const y0 = h * (m.P ? 0.8 : 0.86)
      const amp = s * 0.07
      const span = 2.4
      const x0 = w * 0.06
      const x1 = w * 0.94
      const ecgV = (f: number): number => {
        const g = (mu: number, sg: number): number => Math.exp(-((f - mu) ** 2) / (2 * sg * sg))
        return 0.12 * g(0.82, 0.03) - 0.15 * g(0.975, 0.008) + 1.0 * g(0.0, 0.009) + 1.0 * g(1.0, 0.009) - 0.25 * g(0.025, 0.008) + 0.25 * g(0.3, 0.04)
      }
      c.save()
      c.lineJoin = 'round'
      c.lineCap = 'round'
      const N = 160
      const head = clamp(T / span)
      for (const [lwm, a] of [
        [4, 0.15],
        [1, 0.95]
      ] as Array<[number, number]>) {
        c.beginPath()
        for (let i = 0; i <= N * head; i++) {
          const q = i / N
          const tt = T - span * (head - q)
          const v = tt < 0 ? 0 : ecgV(phase(tt) % 1)
          const px = lerp(x0, x1, q)
          const py = y0 - v * amp
          if (i === 0) c.moveTo(px, py)
          else c.lineTo(px, py)
        }
        c.strokeStyle = rgba(ecg, a * ka)
        c.lineWidth = Math.max(2, s * 0.004) * lwm
        c.stroke()
      }
      // 扫描头
      const hx = lerp(x0, x1, head)
      const hy = y0 - ecgV(fr) * amp
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = radial(c, hx, hy, 0, s * 0.03, [rgba('#FFFFFF', 0.9 * ka), rgba(ecg, 0.4 * ka), rgba(ecg, 0)])
      c.fillRect(hx - s * 0.03, hy - s * 0.03, s * 0.06, s * 0.06)
      c.restore()
      // 爱心 + BPM
      if (m.b('label')) {
        const fs = s * 0.065
        const lx = w * 0.06 + fs * 0.6
        const ly = y0 - amp - fs * 1.4
        c.save()
        c.translate(lx, ly)
        const sc = 1 + pk * 0.25
        c.scale(sc, sc)
        const R = fs * 0.5
        c.beginPath()
        c.moveTo(0, R * 0.95)
        c.bezierCurveTo(-R * 1.3, R * 0.1, -R * 0.75, -R * 0.95, 0, -R * 0.35)
        c.bezierCurveTo(R * 0.75, -R * 0.95, R * 1.3, R * 0.1, 0, R * 0.95)
        c.fillStyle = '#F43F5E'
        c.fill()
        c.restore()
        text(c, `${Math.round(bpmAt(T))}`, lx + fs * 0.9, ly, { size: fs, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', stroke: 'rgba(0,0,0,0.7)', sw: fs * 0.1, a: ka })
        text(c, 'BPM', lx + fs * 3.2, ly + fs * 0.12, { size: fs * 0.5, weight: 800, fam: 'mono', color: ecg, align: 'left', a: ka })
      }
    }
  }),
  motion({
    id: 'acc-glass-crack',
    name: '屏幕碎裂',
    cat: 'accent',
    sec: 5,
    build: 0.5,
    note: '「屏幕被打裂了」：锚点处一下白色撞击闪光，十几道锯齿状裂纹瞬间向四周蔓延（主裂纹长、支裂纹短），再被一圈圈同心的蛛网横纹连起来；裂纹是白色亮边配一道暗影，撞击中心有一小块碎成粉末的密集区，四周溅出几粒玻璃渣。震惊、心碎、「我裂开了」、崩溃、手机评测摔机、游戏失败',
    params: [...PO(0.56, 0.4), P.num('size', '范围', 100, 30, 200, 5, '%'), P.num('rays', '主裂纹数', 14, 6, 24, 1)],
    draw(m) {
      const { c, T } = m
      const s = S(m)
      const [x, y] = AT(m, 0.56, 0.4)
      const d = T - 0.1
      if (d < 0) return
      const Rm = s * 0.55 * clamp(m.n('size', 100) / 100, 0.2, 3)
      const n = Math.round(clamp(m.n('rays', 14), 3, 40))
      const k = E.out4(clamp(d / 0.35))
      // 每根主裂纹：一串折点
      const rays: Array<Array<[number, number]>> = []
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU + (hash(i, 1) - 0.5) * 0.35
        const L = Rm * (0.45 + hash(i, 2) * 0.55)
        const pts: Array<[number, number]> = [[x, y]]
        let a = a0
        const segs = 7
        for (let j = 1; j <= segs; j++) {
          a += (hash(i * 13 + j, 3) - 0.5) * 0.35
          const r = (L * j) / segs
          pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r])
        }
        rays.push(pts)
      }
      const strokeCrack = (draw: () => void): void => {
        c.strokeStyle = 'rgba(0,0,0,0.45)'
        c.lineWidth = Math.max(2, s * 0.004)
        c.save()
        c.translate(s * 0.0015, s * 0.0015)
        draw()
        c.stroke()
        c.restore()
        c.strokeStyle = 'rgba(255,255,255,0.88)'
        c.lineWidth = Math.max(1, s * 0.0018)
        draw()
        c.stroke()
      }
      c.save()
      c.lineJoin = 'round'
      c.lineCap = 'round'
      strokeCrack(() => {
        c.beginPath()
        rays.forEach((pts) => {
          const upto = k * (pts.length - 1)
          c.moveTo(pts[0][0], pts[0][1])
          for (let j = 1; j <= Math.floor(upto); j++) c.lineTo(pts[j][0], pts[j][1])
          const f = upto - Math.floor(upto)
          const j = Math.floor(upto)
          if (f > 0 && j + 1 < pts.length) c.lineTo(lerp(pts[j][0], pts[j + 1][0], f), lerp(pts[j][1], pts[j + 1][1], f))
        })
      })
      // 蛛网横纹：连接相邻主裂纹同一层的点
      const kw = clamp((d - 0.15) / 0.3)
      if (kw > 0) {
        strokeCrack(() => {
          c.beginPath()
          for (let lvl = 1; lvl <= 5; lvl++) {
            if (lvl / 5 > kw * 1.2) break
            for (let i = 0; i < n; i++) {
              if (hash(i * 7 + lvl, 9) < 0.25) continue
              const a = rays[i][Math.min(lvl, rays[i].length - 1)]
              const b = rays[(i + 1) % n][Math.min(lvl, rays[(i + 1) % n].length - 1)]
              const mx = (a[0] + b[0]) / 2 + (hash(i, lvl + 20) - 0.5) * s * 0.02
              const my = (a[1] + b[1]) / 2 + (hash(i, lvl + 30) - 0.5) * s * 0.02
              c.moveTo(a[0], a[1])
              c.lineTo(mx, my)
              c.lineTo(b[0], b[1])
            }
          }
        })
      }
      // 撞击中心粉碎区
      const pr = s * 0.035
      const pp = new Path2D()
      for (let i = 0; i < 40; i++) {
        const a = hash(i, 40) * TAU
        const r = pr * Math.sqrt(hash(i, 41))
        const sz = s * 0.002 * (1 + hash(i, 42))
        pp.moveTo(x + Math.cos(a) * r + sz, y + Math.sin(a) * r)
        pp.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, sz, 0, TAU)
      }
      c.fillStyle = 'rgba(255,255,255,0.75)'
      c.fill(pp)
      c.fillStyle = 'rgba(255,255,255,0.18)'
      c.beginPath()
      c.arc(x, y, pr, 0, TAU)
      c.fill()
      c.restore()
      // 撞击闪光 + 玻璃渣
      const kf = clamp(1 - d / 0.2)
      if (kf > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const r = s * 0.2
        c.fillStyle = radial(c, x, y, 0, r, [rgba('#FFFFFF', 0.9 * kf), rgba('#FFFFFF', 0)])
        c.fillRect(x - r, y - r, r * 2, r * 2)
        c.restore()
      }
      if (d < 1.2) {
        for (let i = 0; i < 10; i++) {
          const a = hash(i, 50) * TAU
          const v = s * (0.15 + hash(i, 51) * 0.25)
          const px = x + Math.cos(a) * v * d
          const py = y + Math.sin(a) * v * d + d * d * s * 0.5
          c.save()
          c.translate(px, py)
          c.rotate(d * 8 + i)
          c.fillStyle = `rgba(220,240,255,${0.8 * (1 - d / 1.2)})`
          c.beginPath()
          c.moveTo(0, -s * 0.008)
          c.lineTo(s * 0.006, s * 0.004)
          c.lineTo(-s * 0.005, s * 0.006)
          c.closePath()
          c.fill()
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'acc-hit-spark',
    name: '打击火花 连击',
    cat: 'accent',
    sec: 4,
    build: 1.2,
    note: '格斗游戏的打击特效：锚点附近按节奏连续出现几次「打击火花」——每一下是一个白色尖刺星核、外圈一层强调色锐利碎片和一道快速扩开的细环，位置略有错开、角度随机；旁边的连击计数「3 HIT」每打一下就弹一次、数字加一，最后一下还会多冒出一行「COMBO!」。连续吐槽 / 连环输出、三连问、节奏卡点、游戏解说、「一顿操作猛如虎」',
    params: [...PO(0.5, 0.42), P.num('hits', '连击次数', 4, 1, 12, 1), P.num('gap', '间隔', 0.28, 0.08, 1, 0.01, '秒'), P.color('spark', '火花色', '#FDE047'), P.flag('combo', '显示连击数', true)],
    draw(m) {
      const { c, w, T } = m
      const s = S(m)
      const [x, y] = AT(m, 0.5, 0.42)
      const col = m.col('spark', '#FDE047')
      const hits = Math.round(clamp(m.n('hits', 4), 1, 30))
      const gap = clamp(m.n('gap', 0.28), 0.04, 3)
      let cur = -1
      for (let i = 0; i < hits; i++) {
        const d = T - 0.1 - i * gap
        if (d < 0) break
        cur = i
        if (d > 0.35) continue
        const q = d / 0.35
        const px = x + (hash(i, 1) - 0.5) * s * 0.16
        const py = y + (hash(i, 2) - 0.5) * s * 0.12
        const R = s * 0.12 * (0.8 + hash(i, 3) * 0.4)
        const rot = hash(i, 4) * TAU
        c.save()
        c.translate(px, py)
        c.globalCompositeOperation = 'lighter'
        // 外层碎片
        const kq = E.out3(clamp(q * 2))
        c.globalAlpha *= 1 - q
        c.fillStyle = rgba(col, 0.9)
        spikes(c, R * 1.4 * kq, R * 0.15 * kq, 9, i + 5, rot)
        c.fill()
        // 白核
        c.fillStyle = '#FFFFFF'
        spikes(c, R * kq * (1 - q * 0.5), R * 0.12, 7, i + 9, rot + 0.3)
        c.fill()
        // 细环
        c.strokeStyle = rgba('#FFFFFF', 0.9)
        c.lineWidth = Math.max(1.5, s * 0.004 * (1 - q))
        c.beginPath()
        c.arc(0, 0, R * (0.5 + q * 1.4), 0, TAU)
        c.stroke()
        c.restore()
      }
      if (m.b('combo') && cur >= 0) {
        const d = T - 0.1 - cur * gap
        const pop = 1 + 0.35 * Math.exp(-d * 14)
        const fs = s * 0.13
        const right = x < w * 0.6
        const tx = right ? x + s * 0.2 : x - s * 0.2
        const ty = y - s * 0.12
        c.save()
        c.translate(tx, ty)
        c.rotate(-0.08)
        c.scale(pop, pop)
        const grad = lin(c, 0, -fs * 0.5, 0, fs * 0.5, ['#FFFFFF', col, shade(col, -0.35)])
        const nw = text(c, String(cur + 1), 0, 0, { size: fs, weight: 900, fam: 'impact', color: grad, align: right ? 'left' : 'right', stroke: '#111111', sw: fs * 0.1, italic: true })
        text(c, 'HIT', right ? nw + fs * 0.15 : -nw - fs * 0.15, fs * 0.12, { size: fs * 0.5, weight: 900, fam: 'impact', color: '#FFFFFF', align: right ? 'left' : 'right', stroke: '#111111', sw: fs * 0.07, italic: true })
        c.restore()
        if (cur === hits - 1 && hits > 1) {
          const kc = clamp((d - 0.1) / 0.25)
          if (kc > 0) text(c, 'COMBO!', tx + (right ? s * 0.02 : -s * 0.02), ty + fs * 0.85, { size: fs * 0.45 * E.outBack(kc), weight: 900, fam: 'impact', color: col, align: right ? 'left' : 'right', stroke: '#111111', sw: fs * 0.05, italic: true, a: kc })
        }
      }
    }
  }),
  motion({
    id: 'acc-crit-number',
    name: '暴击伤害数字',
    cat: 'accent',
    sec: 3.5,
    build: 0.6,
    note: 'RPG 游戏里的伤害飘字：锚点上方先接连冒出两三个白色小数字（普通伤害）向上飘散，接着一个巨大的金橙渐变「暴击」数字砸出来——先放大到 1.6 倍再回弹、带粗黑描边和抖动，上面挂一枚红色「暴击！」小标签，然后整体向上飘并淡出。吐槽「这波伤害爆表」、价格 / 花费冲击、「暴击了」、扎心时刻、成绩出来',
    params: [...PO(0.5, 0.4), P.text('text', '暴击数字', '-9999'), P.text('tag', '标签', '暴击！'), P.text('small', '小数字（| 分隔）', '-128|-256|-87'), P.color('hot', '暴击色', '#FB923C')],
    draw(m) {
      const { c, T } = m
      const s = S(m)
      const [x, y] = AT(m, 0.5, 0.4)
      const hot = m.col('hot', '#FB923C')
      const smalls = m.s('small').split('|').map((v) => v.trim()).filter(Boolean).slice(0, 5)
      smalls.forEach((v, i) => {
        const d = T - i * 0.18
        if (d < 0 || d > 1.1) return
        const q = d / 1.1
        const px = x + (hash(i, 1) - 0.5) * s * 0.3
        const py = y - s * 0.05 - q * s * 0.14
        const sc = d < 0.12 ? lerp(1.5, 1, d / 0.12) : 1
        text(c, v, px, py, { size: s * 0.065 * sc, weight: 900, fam: 'impact', color: '#FFFFFF', stroke: '#111111', sw: s * 0.006, a: clamp((1 - q) * 3), italic: true })
      })
      const t0 = smalls.length * 0.18 + 0.15
      const d = T - t0
      if (d < 0) return
      const k = clamp(d / 0.18)
      const sc = d < 0.18 ? lerp(1.6, 0.92, E.out3(k)) : lerp(0.92, 1, clamp((d - 0.18) / 0.15))
      const up = Math.max(0, d - 1.4) * s * 0.12
      const a = clamp(1 - (d - 1.8) / 0.5)
      if (a <= 0) return
      const [jx, jy] = d < 0.4 ? [(hash(Math.floor(d * 40), 1) - 0.5) * s * 0.012, (hash(Math.floor(d * 40), 2) - 0.5) * s * 0.012] : [0, 0]
      const fs = s * 0.15
      c.save()
      c.translate(x + jx, y - up + jy)
      c.rotate(-0.06)
      c.scale(sc, sc)
      c.globalAlpha *= a
      const grad = lin(c, 0, -fs * 0.5, 0, fs * 0.5, ['#FFF7D6', '#FDE047', hot, shade(hot, -0.3)])
      text(c, m.s('text'), 0, 0, { size: fs, weight: 900, fam: 'impact', color: grad, stroke: '#1A0A00', sw: fs * 0.1, italic: true, maxW: s * 0.9 })
      const tag = m.s('tag')
      if (tag) {
        const ts = fs * 0.32
        c.translate(fs * 0.9, -fs * 0.72)
        c.rotate(0.12)
        const tw = measure(c, tag, { size: ts, weight: 900, fam: 'sans' }) + ts * 1.2
        fillRR(c, -tw / 2, -ts * 0.75, tw, ts * 1.5, ts * 0.3, '#DC2626')
        text(c, tag, 0, ts * 0.04, { size: ts, weight: 900, fam: 'sans', color: '#FFFFFF' })
      }
      c.restore()
    }
  }),
  motion({
    id: 'acc-level-up',
    name: '升级光柱',
    cat: 'accent',
    sec: 4,
    build: 1.4,
    note: '游戏里「升级了」的高光时刻：锚点脚下先亮起一圈地面光环并向外扩，一道金色光柱从下往上冲天而起（中心白亮、两边柔和），光点粒子沿光柱螺旋上升；随后「LEVEL UP!」金属渐变大字从光里砸出来并闪过一道高光，下方滑出一行「Lv.29 → Lv.30」。升职加薪、技能 get、粉丝破万、通关、自我提升、打卡第 N 天',
    params: [...PO(0.5, 0.78), P.text('text', '大字', 'LEVEL UP!'), P.text('sub', '小字', 'Lv.29 → Lv.30'), P.color('gold', '光色', '#FACC15')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const [x, y] = AT(m, 0.5, 0.78)
      const gold = m.col('gold', '#FACC15')
      const k0 = m.k(0, 0.4, E.out3)
      if (k0 <= 0) return
      const fade = clamp(1 - (T - 3.2) / 0.6)
      c.save()
      c.globalAlpha *= fade
      c.globalCompositeOperation = 'lighter'
      // 地面光环
      for (let i = 0; i < 2; i++) {
        const q = ((T * 0.8 + i * 0.5) % 1)
        const rx = s * (0.12 + q * 0.2)
        c.strokeStyle = rgba(gold, 0.6 * (1 - q) * k0)
        c.lineWidth = Math.max(2, s * 0.006 * (1 - q))
        c.beginPath()
        c.ellipse(x, y, rx, rx * 0.25, 0, 0, TAU)
        c.stroke()
      }
      c.fillStyle = radial(c, x, y, 0, s * 0.16, [rgba('#FFFFFF', 0.5 * k0), rgba(gold, 0.25 * k0), rgba(gold, 0)])
      c.save()
      c.translate(x, y)
      c.scale(1, 0.25)
      c.fillRect(-s * 0.16, -s * 0.16, s * 0.32, s * 0.32)
      c.restore()
      // 光柱
      const kp = m.k(0.15, 0.45, E.out4)
      if (kp > 0) {
        const top = lerp(y, -h * 0.05, kp)
        const bw = s * 0.11 * (1 + 0.06 * Math.sin(t * 12))
        c.fillStyle = lin(c, x - bw, 0, x + bw, 0, [rgba(gold, 0), rgba(gold, 0.35), rgba('#FFFFFF', 0.85), rgba(gold, 0.35), rgba(gold, 0)])
        c.fillRect(x - bw, top, bw * 2, y - top)
        // 光柱顶端的柔光（径向，避免硬边）
        const tg = s * 0.18
        c.fillStyle = radial(c, x, top, 0, tg, [rgba('#FFFFFF', 0.45 * kp), rgba(gold, 0.18 * kp), rgba(gold, 0)])
        c.fillRect(x - tg, top - tg, tg * 2, tg * 2)
        // 螺旋粒子
        const pp = new Path2D()
        for (let i = 0; i < 40; i++) {
          const q = (T * (0.5 + hash(i, 1) * 0.4) + hash(i, 2)) % 1
          const py = lerp(y, top, q)
          if (py < top) continue
          const a = q * TAU * 2 + i
          const px = x + Math.cos(a) * bw * (0.6 + hash(i, 3) * 0.6)
          const r = s * 0.004 * (0.6 + hash(i, 4)) * (1 - q * 0.5)
          pp.moveTo(px + r, py)
          pp.arc(px, py, r, 0, TAU)
        }
        c.fillStyle = rgba('#FFF7CC', 0.9)
        c.fill(pp)
      }
      c.restore()
      // 大字
      const kt = m.k(0.55, 0.35, E.outBack)
      if (kt > 0) {
        const fs = s * (m.P ? 0.13 : 0.14)
        const ty = y - s * 0.32
        c.save()
        c.globalAlpha *= fade
        c.translate(w / 2 + (x - w / 2) * 0.6, ty)
        c.scale(lerp(1.8, 1, clamp(kt)), lerp(1.8, 1, clamp(kt)))
        const grad = lin(c, 0, -fs * 0.5, 0, fs * 0.5, ['#FFFFFF', '#FEF08A', gold, shade(gold, -0.4), '#FDE68A'])
        text(c, m.s('text'), 0, 0, { size: fs, weight: 900, fam: 'impact', color: grad, stroke: shade(gold, -0.7), sw: fs * 0.09, italic: true, maxW: w * 0.86, a: clamp(kt) })
        c.restore()
        const ks = m.k(0.85, 0.4, E.out3)
        if (ks > 0 && m.s('sub')) text(c, m.s('sub'), w / 2 + (x - w / 2) * 0.6, ty + fs * 0.85, { size: fs * 0.32, weight: 900, fam: 'num', color: '#FFFFFF', stroke: 'rgba(0,0,0,0.75)', sw: fs * 0.04, a: ks * fade })
      }
    }
  }),
  motion({
    id: 'acc-boom',
    name: '卡通爆炸',
    cat: 'accent',
    sec: 3,
    build: 0.4,
    note: '卡通风的爆炸：锚点处先炸开一个黄白色锯齿星形火球，外面一圈橙红色的蘑菇状烟团迅速鼓起、由亮变暗，碎块向四周飞出；之后烟团变成灰色慢慢上飘、散开。可叠一个漫画描边大字（BOOM / 炸裂）。炸裂消息、脑洞大开、「我直接炸了」、失败翻车、爆款揭晓',
    params: [...PO(0.5, 0.45), P.text('text', '拟声字（可空）', 'BOOM!'), P.num('size', '大小', 100, 40, 200, 5, '%'), P.num('every', '重复间隔（0 只一次）', 0, 0, 6, 0.1, '秒')],
    draw(m) {
      const { c } = m
      const s = S(m)
      const [x, y] = AT(m, 0.5, 0.45)
      const SZ = s * 0.2 * clamp(m.n('size', 100) / 100, 0.2, 3)
      const d = since(m, 0.1, m.n('every', 0))
      if (d < 0 || d > 2.6) return
      // 烟团：先橙后灰
      const puffs = 11
      for (let i = 0; i < puffs; i++) {
        const a = (i / puffs) * TAU + hash(i, 1) * 0.4
        const grow = E.out3(clamp(d / 0.35))
        const dist = SZ * (0.55 + hash(i, 2) * 0.35) * grow
        const rise = Math.max(0, d - 0.4) * SZ * 0.35
        const px = x + Math.cos(a) * dist
        const py = y + Math.sin(a) * dist * 0.8 - rise
        const r = SZ * (0.38 + hash(i, 3) * 0.2) * grow * (1 + Math.max(0, d - 0.4) * 0.25)
        const heat = clamp(1 - d / 0.7)
        const col = mixColor('#6B6B70', mixColor('#F97316', '#DC2626', hash(i, 4)), heat)
        const a2 = clamp(1 - (d - 1.6) / 1.0)
        if (a2 <= 0) continue
        c.save()
        c.globalAlpha *= a2
        dot(c, px, py, r, radial(c, px - r * 0.3, py - r * 0.3, r * 0.1, r * 1.1, [mixColor(col, '#FFFFFF', 0.25), col, shade(col, -0.3)]))
        c.restore()
      }
      // 火球星形
      const kf = clamp(1 - (d - 0.15) / 0.45)
      if (kf > 0) {
        const R = SZ * (0.6 + E.out3(clamp(d / 0.2)) * 0.6)
        c.save()
        c.translate(x, y)
        c.globalAlpha *= kf
        c.fillStyle = '#FDE047'
        spikes(c, R * 1.25, R * 0.55, 12, 3, d * 0.5)
        c.fill()
        c.fillStyle = '#FFFFFF'
        spikes(c, R * 0.8, R * 0.38, 10, 7, -d * 0.5)
        c.fill()
        c.restore()
      }
      // 碎块
      if (d < 1.2) {
        for (let i = 0; i < 14; i++) {
          const a = hash(i, 10) * TAU
          const v = SZ * (2 + hash(i, 11) * 2)
          const dist = v * (1 - Math.exp(-3 * d))
          const px = x + Math.cos(a) * dist * 0.6
          const py = y + Math.sin(a) * dist * 0.6 + d * d * SZ * 1.2
          const r = SZ * 0.05 * (0.6 + hash(i, 12))
          c.save()
          c.translate(px, py)
          c.rotate(d * 10 + i)
          c.globalAlpha *= clamp(1 - d / 1.2)
          c.fillStyle = i % 3 ? '#3F3F46' : '#F97316'
          c.fillRect(-r, -r * 0.6, r * 2, r * 1.2)
          c.restore()
        }
      }
      const str = m.s('text')
      if (str) {
        const k = clamp((d - 0.08) / 0.2)
        const a = clamp(1 - (d - 1.8) / 0.5)
        if (k > 0 && a > 0) {
          const fs = SZ * 0.9 * lerp(1.6, 1, E.outBack(k))
          c.save()
          c.translate(x, y)
          c.rotate(-0.1)
          text(c, str, 0, 0, { size: fs, weight: 900, fam: 'impact', color: '#FDE047', stroke: '#111111', sw: fs * 0.1, a, maxW: s * 0.9 })
          c.restore()
        }
      }
    }
  })
  // A-NEXT
]

/** 漫画情绪符号统一用的描边：白芯 + 黑边（压在任何画面上都清楚） */
function inkStroke(c: C, lw: number, fill: string, edge = '#111111'): void {
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.strokeStyle = edge
  c.lineWidth = lw * 2.2
  c.stroke()
  c.strokeStyle = fill
  c.lineWidth = lw
  c.stroke()
}

const ACCENT_B: MotionAssetDef[] = [
  motion({
    id: 'acc-sweat',
    name: '尴尬汗滴',
    cat: 'accent',
    sec: 4,
    build: 0.6,
    note: '动漫里「尴尬 / 无语」的大汗滴：头部一侧「啵」地冒出一颗半透明的浅蓝色水滴（带高光和深色描边），顺着轻轻往下滑一点再停住微微颤动，旁边三道短斜线一闪一闪；可选额头再冒两颗小汗珠。尴尬、心虚、翻车、被问住、「呃……」、社死现场',
    params: [...PO(0.62, 0.24), P.flag('side', '放在左侧', false), P.num('size', '大小', 100, 50, 200, 5, '%'), P.flag('extra', '小汗珠', true)],
    draw(m) {
      const { c, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.62, 0.24)
      const sd = m.b('side') ? -1 : 1
      const R = s * 0.05 * clamp(m.n('size', 100) / 100, 0.2, 3)
      const dt = T - 0.1
      if (dt <= 0) return
      const sp = spring(dt, 14, 0.4)
      const slide = E.io2(clamp((dt - 0.3) / 0.6)) * R * 0.5
      const drop = (x: number, y: number, r: number, k: number): void => {
        c.save()
        c.translate(x, y)
        c.scale(k, k)
        c.beginPath()
        c.moveTo(0, -r * 1.6)
        c.bezierCurveTo(r * 0.35, -r * 0.9, r, -r * 0.3, r, r * 0.25)
        c.arc(0, r * 0.25, r, 0, Math.PI)
        c.bezierCurveTo(-r, -r * 0.3, -r * 0.35, -r * 0.9, 0, -r * 1.6)
        c.closePath()
        c.fillStyle = lin(c, 0, -r * 1.6, 0, r * 1.25, ['#E0F2FE', '#7DD3FC', '#38BDF8'])
        c.fill()
        c.strokeStyle = '#0C4A6E'
        c.lineWidth = Math.max(2, r * 0.12)
        c.stroke()
        c.fillStyle = 'rgba(255,255,255,0.9)'
        c.beginPath()
        c.ellipse(-r * 0.4, r * 0.05, r * 0.16, r * 0.32, 0.3, 0, TAU)
        c.fill()
        c.restore()
      }
      const jig = Math.sin(t * 9) * R * 0.03
      drop(ax + sd * R * 0.4 + jig, ay + slide, R, sp)
      if (m.b('extra')) {
        const k2 = spring(Math.max(0, dt - 0.35), 14, 0.4)
        if (k2 > 0) {
          drop(ax - sd * R * 1.4, ay - R * 1.6, R * 0.4, k2)
          drop(ax - sd * R * 0.6, ay - R * 2.3, R * 0.3, spring(Math.max(0, dt - 0.5), 14, 0.4))
        }
      }
      // 三道短线
      if (Math.sin(t * 7) > -0.4 && dt > 0.25) {
        c.save()
        c.translate(ax + sd * R * 2.1, ay - R * 1.2)
        for (let i = 0; i < 3; i++) {
          const a = -Math.PI / 2 + sd * (0.35 + i * 0.4)
          c.beginPath()
          c.moveTo(Math.cos(a) * R * 0.5, Math.sin(a) * R * 0.5)
          c.lineTo(Math.cos(a) * R * 1.1, Math.sin(a) * R * 1.1)
          inkStroke(c, Math.max(2, R * 0.1), '#FFFFFF')
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'acc-anger',
    name: '生气青筋',
    cat: 'accent',
    sec: 4,
    build: 0.4,
    note: '动漫里的「生气」青筋符号：头顶一角弹出一个红色的四瓣十字形「井」字青筋（四段弯弧背对背组成），跟着怒气一跳一跳地放大缩小，旁边偶尔冒出一缕白色怒气蒸汽；可以开两个。生气、吐槽、被气到、无语到爆、「我忍不了了」、差评现场',
    params: [...PO(0.64, 0.18), P.color('vein', '颜色', '#EF4444'), P.num('size', '大小', 100, 50, 200, 5, '%'), P.flag('two', '两个', true)],
    draw(m) {
      const { c, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.64, 0.18)
      const col = m.col('vein', '#EF4444')
      const R = s * 0.065 * clamp(m.n('size', 100) / 100, 0.2, 3)
      const vein = (x: number, y: number, r: number, t0: number, rot: number): void => {
        const dt = T - t0
        if (dt <= 0) return
        const sp = spring(dt, 16, 0.35)
        const beat = 1 + 0.15 * Math.pow(Math.max(0, Math.sin(t * 6 + t0 * 3)), 6)
        c.save()
        c.translate(x, y)
        c.rotate(rot)
        c.scale(sp * beat, sp * beat)
        // 四段背对背的弧：每个象限一段，弧心朝外
        c.beginPath()
        for (let q = 0; q < 4; q++) {
          const a = q * (Math.PI / 2) + Math.PI / 4
          const cx = Math.cos(a) * r * 0.95
          const cy = Math.sin(a) * r * 0.95
          c.moveTo(cx + Math.cos(a + Math.PI * 0.75) * r * 0.62, cy + Math.sin(a + Math.PI * 0.75) * r * 0.62)
          c.arc(cx, cy, r * 0.62, a + Math.PI * 0.75, a + Math.PI * 1.25)
        }
        inkStroke(c, Math.max(3, r * 0.22), col, shade(col, -0.55))
        c.restore()
      }
      vein(ax, ay, R, 0.1, 0.1)
      if (m.b('two')) vein(ax + R * 1.9, ay + R * 1.3, R * 0.65, 0.3, -0.2)
      // 怒气蒸汽
      const per = 1.6
      const q = ((T - 0.4) % per) / per
      if (T > 0.4) {
        c.save()
        c.globalAlpha *= Math.sin(q * Math.PI) * 0.85
        c.translate(ax - R * 1.6, ay - R * 0.6 - q * R * 1.6)
        c.beginPath()
        c.moveTo(0, R * 0.6)
        c.bezierCurveTo(-R * 0.5, R * 0.2, R * 0.5, -R * 0.1, 0, -R * 0.6)
        inkStroke(c, Math.max(2, R * 0.12), '#FFFFFF', 'rgba(0,0,0,0.6)')
        c.restore()
      }
    }
  }),
  motion({
    id: 'acc-dizzy',
    name: '晕头转向',
    cat: 'accent',
    sec: 5,
    build: 0.6,
    note: '被绕晕了：头顶一圈倾斜的椭圆轨道上，几颗黄色小星星和小螺旋圈排着队绕着头转，转到「后面」时变小变暗、转到「前面」时变大变亮，形成立体的环绕感；轨道本身是一圈淡淡的虚线。信息量太大、被绕晕、考试 / 加班后、「我是谁我在哪」、被撞懵',
    params: [...PO(0.5, 0.16), P.num('size', '圈大小', 100, 40, 200, 5, '%'), P.num('count', '星星数', 4, 2, 8, 1), P.color('starC', '星星色', '#FDE047')],
    draw(m) {
      const { c, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.5, 0.16)
      const col = m.col('starC', '#FDE047')
      const n = Math.round(clamp(m.n('count', 4), 1, 12))
      const RX = s * 0.16 * clamp(m.n('size', 100) / 100, 0.2, 3)
      const RY = RX * 0.28
      const k = m.k(0, 0.5, E.outBack)
      if (k <= 0) return
      c.save()
      c.strokeStyle = 'rgba(255,255,255,0.5)'
      c.lineWidth = Math.max(1.5, s * 0.003)
      c.setLineDash([s * 0.01, s * 0.012])
      c.beginPath()
      c.ellipse(ax, ay, RX * k, RY * k, -0.12, 0, TAU)
      c.stroke()
      c.restore()
      const items = Array.from({ length: n }, (_, i) => {
        const a = t * 2.4 + (i / n) * TAU
        return { i, a, depth: Math.sin(a) }
      }).sort((p, q) => p.depth - q.depth)
      for (const it of items) {
        const px = ax + Math.cos(it.a) * RX * k
        const py = ay + Math.sin(it.a) * RY * k
        const sc = 0.65 + (it.depth + 1) * 0.3
        const r = s * 0.028 * sc
        c.save()
        c.translate(px, py)
        c.rotate(-0.12 + t * 3 + it.i)
        c.globalAlpha *= 0.55 + (it.depth + 1) * 0.225
        if (it.i % 3 === 2) {
          c.beginPath()
          for (let j = 0; j <= 24; j++) {
            const q = j / 24
            const aa = q * TAU * 1.6
            const rr = r * (1 - q * 0.85)
            if (j === 0) c.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr)
            else c.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr)
          }
          inkStroke(c, Math.max(2, r * 0.22), '#FFFFFF')
        } else {
          star(c, 0, 0, r, r * 0.45)
          c.fillStyle = col
          c.fill()
          c.strokeStyle = shade(col, -0.6)
          c.lineWidth = Math.max(1.5, r * 0.14)
          c.lineJoin = 'round'
          c.stroke()
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'acc-gloom',
    name: '阴郁黑线',
    cat: 'accent',
    sec: 5,
    build: 1.0,
    note: '漫画里的「心情跌到谷底」：头顶上方垂下一排长短不一的竖向黑线（像拉下的阴影帘子），配一小朵灰黑色的乌云在头顶飘、时不时滴两滴雨；画面上半部还有一层淡淡的灰紫色暗角压下来。沮丧、emo、失败、被拒绝、余额不足、周一综合征',
    params: [...PO(0.5, 0.2), P.num('width', '黑线宽度', 100, 40, 200, 5, '%'), P.flag('cloud', '小乌云', true), P.flag('dim', '上方压暗', true)],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.5, 0.2)
      const W = s * 0.34 * clamp(m.n('width', 100) / 100, 0.2, 3)
      const k = m.k(0, 0.8, E.out3)
      if (k <= 0) return
      if (m.b('dim')) {
        c.fillStyle = lin(c, 0, 0, 0, h * 0.6, [`rgba(40,30,60,${0.5 * k})`, 'rgba(40,30,60,0)'])
        c.fillRect(0, 0, w, h * 0.6)
      }
      // 竖线
      const n = 11
      c.save()
      for (let i = 0; i < n; i++) {
        const x = ax - W / 2 + (W * i) / (n - 1)
        const L = s * (0.14 + hash(i, 1) * 0.16) * E.out3(clamp(k * 1.4 - hash(i, 2) * 0.4))
        if (L <= 0) continue
        const y0 = ay - s * 0.02
        c.fillStyle = lin(c, 0, y0, 0, y0 + L, ['rgba(220,215,255,0.55)', 'rgba(220,215,255,0)'])
        c.fillRect(x - s * 0.006, y0, s * 0.012, L)
        c.fillStyle = lin(c, 0, y0, 0, y0 + L, ['rgba(12,10,24,0.95)', 'rgba(12,10,24,0)'])
        c.fillRect(x - s * 0.0035, y0, s * 0.007, L)
      }
      c.restore()
      if (m.b('cloud')) {
        const cx = ax + Math.sin(t * 0.8) * s * 0.02
        const cy = ay - s * 0.08
        const r = s * 0.035
        c.save()
        c.globalAlpha *= k
        c.beginPath()
        for (const [dx, dy, rr] of [
          [-1.1, 0.2, 0.75],
          [-0.3, -0.25, 1],
          [0.6, -0.05, 0.85],
          [1.25, 0.25, 0.6]
        ] as Array<[number, number, number]>) {
          c.moveTo(cx + dx * r + rr * r, cy + dy * r)
          c.arc(cx + dx * r, cy + dy * r, rr * r, 0, TAU)
        }
        c.rect(cx - r * 1.1, cy + r * 0.1, r * 2.35, r * 0.75)
        c.fillStyle = lin(c, 0, cy - r, 0, cy + r, ['#6B7280', '#374151'])
        c.fill()
        c.restore()
        for (let i = 0; i < 3; i++) {
          const per = 1.1
          const q = ((T + i * 0.37) % per) / per
          const dx = cx + (i - 1) * r * 0.9
          const dy = cy + r * 0.9 + q * s * 0.08
          c.save()
          c.globalAlpha *= k * (1 - q)
          c.fillStyle = '#93C5FD'
          c.beginPath()
          c.moveTo(dx, dy - r * 0.3)
          c.quadraticCurveTo(dx + r * 0.16, dy, dx, dy + r * 0.12)
          c.quadraticCurveTo(dx - r * 0.16, dy, dx, dy - r * 0.3)
          c.fill()
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'acc-blush',
    name: '害羞脸红',
    cat: 'accent',
    sec: 4,
    build: 0.8,
    note: '动漫式「脸红了」：脸颊两侧慢慢晕开两团柔和的粉红腮红，上面叠三四道斜斜的红色排线，腮红随呼吸轻轻变浓变淡；头顶旁边再冒出几颗小爱心 / 小闪光一跳一跳。害羞、被夸、心动、不好意思、「讨厌啦」、恋爱话题',
    params: [P.num('ox', '左脸颊 横向', 0.42, 0, 1, 0.01), P.num('oy', '脸颊 纵向', 0.34, 0, 1, 0.01), P.num('gap', '两颊间距', 100, 30, 250, 5, '%'), P.color('pink', '腮红色', '#FB7185'), P.flag('hearts', '小爱心', true)],
    draw(m) {
      const { c, w, T, t } = m
      const s = S(m)
      const [lx, ly] = AT(m, 0.42, 0.34)
      const pink = m.col('pink', '#FB7185')
      const gap = s * 0.16 * clamp(m.n('gap', 100) / 100, 0.1, 4)
      const k = m.k(0, 0.8, E.out2)
      if (k <= 0) return
      const br = 0.85 + 0.15 * Math.sin(t * 2.4)
      const R = s * 0.065
      for (const cx of [lx, lx + gap]) {
        c.save()
        c.translate(cx, ly)
        c.scale(1, 0.6)
        c.fillStyle = radial(c, 0, 0, 0, R * 1.3, [rgba(pink, 0.6 * k * br), rgba(pink, 0.25 * k * br), rgba(pink, 0)])
        c.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6)
        c.restore()
        c.save()
        c.strokeStyle = rgba(shade(pink, -0.25), 0.9 * k)
        c.lineWidth = Math.max(2, s * 0.004)
        c.lineCap = 'round'
        for (let i = 0; i < 4; i++) {
          const kx = clamp(k * 4 - i)
          if (kx <= 0) continue
          const x = cx - R * 0.6 + i * R * 0.4
          c.beginPath()
          c.moveTo(x + R * 0.12, ly - R * 0.22)
          c.lineTo(x + R * 0.12 - R * 0.24 * kx, ly - R * 0.22 + R * 0.44 * kx)
          c.stroke()
        }
        c.restore()
      }
      if (m.b('hearts')) {
        for (let i = 0; i < 3; i++) {
          const dt = T - 0.5 - i * 0.25
          if (dt <= 0) continue
          const sp = spring(dt, 12, 0.4)
          const hop = Math.abs(Math.sin(t * 3 + i)) * s * 0.01
          const x = lx + gap + R * 1.6 + i * s * 0.035
          const y = ly - R * 2.4 - i * s * 0.03 - hop
          const r = s * (0.028 - i * 0.005) * sp
          if (x > w) continue
          c.save()
          c.translate(x, y)
          c.rotate(0.2 - i * 0.15)
          c.beginPath()
          c.moveTo(0, r * 0.95)
          c.bezierCurveTo(-r * 1.3, r * 0.1, -r * 0.75, -r * 0.95, 0, -r * 0.35)
          c.bezierCurveTo(r * 0.75, -r * 0.95, r * 1.3, r * 0.1, 0, r * 0.95)
          c.fillStyle = pink
          c.fill()
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = Math.max(1.5, r * 0.18)
          c.stroke()
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'acc-crow',
    name: '乌鸦飞过 无语',
    cat: 'accent',
    sec: 4.5,
    build: 2.0,
    note: '冷场时的「……」：头旁边一颗一颗弹出三个大黑点组成的省略号（每个点落下时有一点弹跳），接着一只黑色剪影乌鸦扑腾着翅膀从画面一侧横穿飞过，飞过时还会「嘎」地冒出一个小字。无语、冷场、尬聊、「这也行？」、听完沉默、被已读不回',
    params: [...PO(0.66, 0.2), P.text('caw', '乌鸦叫声（可空）', '嘎～'), P.flag('rtl', '从右往左飞', true)],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.66, 0.2)
      const r = s * 0.024
      for (let i = 0; i < 3; i++) {
        const dt = T - 0.1 - i * 0.3
        if (dt <= 0) continue
        const b = Math.abs(Math.sin(Math.min(dt, 0.5) * 2 * Math.PI)) * Math.exp(-dt * 6) * r * 2.5
        dot(c, ax + i * r * 3, ay - b, r + s * 0.004, '#111111')
        dot(c, ax + i * r * 3, ay - b, r, '#FFFFFF')
      }
      const dt = T - 1.2
      if (dt <= 0 || dt > 2.2) return
      const q = dt / 2.2
      const rtl = m.b('rtl')
      const x = rtl ? lerp(w * 1.1, -w * 0.1, q) : lerp(-w * 0.1, w * 1.1, q)
      const y = h * 0.12 + Math.sin(q * Math.PI * 2) * s * 0.02 + q * s * 0.04
      const B = s * 0.12
      const flap = Math.sin(dt * 14)
      c.save()
      c.translate(x, y)
      c.scale(rtl ? 1 : -1, 1)
      c.fillStyle = '#121214'
      // 身体
      c.beginPath()
      c.ellipse(0, 0, B * 0.75, B * 0.28, -0.08, 0, TAU)
      c.fill()
      // 头 + 喙
      dot(c, -B * 0.72, -B * 0.12, B * 0.22, '#121214')
      c.beginPath()
      c.moveTo(-B * 0.88, -B * 0.16)
      c.lineTo(-B * 1.2, -B * 0.06)
      c.lineTo(-B * 0.88, -B * 0.02)
      c.fill()
      // 尾巴
      c.beginPath()
      c.moveTo(B * 0.6, -B * 0.05)
      c.lineTo(B * 1.15, -B * 0.2)
      c.lineTo(B * 1.15, B * 0.15)
      c.closePath()
      c.fill()
      // 翅膀：上下扇
      const ga = c.globalAlpha
      for (const side of [1, -0.6]) {
        c.beginPath()
        c.moveTo(-B * 0.2, 0)
        c.quadraticCurveTo(B * 0.1, -B * 1.1 * flap * side, B * 0.75, -B * 0.95 * flap * side)
        c.lineTo(B * 0.45, -B * 0.4 * flap * side)
        c.lineTo(B * 0.35, 0)
        c.closePath()
        c.globalAlpha = ga * (side > 0 ? 1 : 0.75)
        c.fill()
      }
      c.restore()
      const caw = m.s('caw')
      if (caw && q > 0.25 && q < 0.6) text(c, caw, x, y - B * 1.3, { size: s * 0.055, weight: 900, fam: 'round', color: '#FFFFFF', stroke: '#111111', sw: s * 0.008 })
    }
  }),
  motion({
    id: 'acc-tears',
    name: '泪流成河',
    cat: 'accent',
    sec: 5,
    build: 0.8,
    note: '动漫里夸张的「哭成瀑布」：两只眼睛位置各涌出一股浅蓝色的泪水，像两条小瀑布一样向下流淌（水流有波动的宽窄和流动的高光条纹），底部溅起一些小水花；也可切成「默默流泪」只滑下两颗泪珠。感动哭了、破防、太惨了、「我哭死」、看完电影、心疼',
    params: [P.num('ox', '左眼 横向', 0.44, 0, 1, 0.01), P.num('oy', '眼睛 纵向', 0.28, 0, 1, 0.01), P.num('gap', '两眼间距', 100, 30, 250, 5, '%'), P.pick('mode', '哭法', 'fall', [['fall', '瀑布泪'], ['drop', '泪珠']])],
    draw(m) {
      const { c, h, T, t } = m
      const s = S(m)
      const [lx, ly] = AT(m, 0.44, 0.28)
      const gap = s * 0.12 * clamp(m.n('gap', 100) / 100, 0.1, 4)
      const k = m.k(0, 0.6, E.out3)
      if (k <= 0) return
      const fall = m.s('mode', 'fall') === 'fall'
      for (const [ex, sd] of [
        [lx, -1],
        [lx + gap, 1]
      ] as Array<[number, number]>) {
        if (fall) {
          const L = (h - ly) * E.out2(clamp(k * 1.2)) * 0.75
          const N = 30
          const wAt = (q: number): number => s * (0.012 + q * 0.03) * (1 + 0.15 * Math.sin(q * 14 - t * 10))
          const xAt = (q: number): number => ex + sd * (q * q * s * 0.12 + s * 0.01)
          c.save()
          c.beginPath()
          for (let i = 0; i <= N; i++) {
            const q = i / N
            const x = xAt(q) - wAt(q) / 2
            const y = ly + q * L
            if (i === 0) c.moveTo(x, y)
            else c.lineTo(x, y)
          }
          for (let i = N; i >= 0; i--) {
            const q = i / N
            c.lineTo(xAt(q) + wAt(q) / 2, ly + q * L)
          }
          c.closePath()
          c.fillStyle = lin(c, 0, ly, 0, ly + L, ['rgba(186,230,253,0.95)', 'rgba(125,211,252,0.85)', 'rgba(56,189,248,0.6)'])
          c.fill()
          c.strokeStyle = 'rgba(12,74,110,0.6)'
          c.lineWidth = Math.max(1.5, s * 0.003)
          c.stroke()
          // 流动高光
          c.strokeStyle = 'rgba(255,255,255,0.85)'
          c.lineWidth = Math.max(1.5, s * 0.003)
          c.lineCap = 'round'
          for (let j = 0; j < 4; j++) {
            const q0 = ((t * 0.9 + j / 4) % 1) * 0.9
            c.beginPath()
            for (let i = 0; i <= 6; i++) {
              const q = q0 + i * 0.015
              const x = xAt(q) - wAt(q) * 0.2
              if (i === 0) c.moveTo(x, ly + q * L)
              else c.lineTo(x, ly + q * L)
            }
            c.stroke()
          }
          // 水花
          const by = ly + L
          for (let j = 0; j < 6; j++) {
            const q = ((t * 2 + j / 6) % 1)
            const a = -Math.PI / 2 + (j - 2.5) * 0.4
            const d = q * s * 0.05
            dot(c, xAt(1) + Math.cos(a) * d, by + Math.sin(a) * d + q * q * s * 0.04, s * 0.006 * (1 - q), 'rgba(186,230,253,0.9)')
          }
          c.restore()
        } else {
          for (let j = 0; j < 2; j++) {
            const per = 1.8
            const q = ((T + j * 0.9 + (sd > 0 ? 0.4 : 0)) % per) / per
            const y = ly + E.in2(q) * s * 0.18
            const r = s * 0.012
            c.save()
            c.globalAlpha *= k * clamp((1 - q) * 4) * clamp(q * 10)
            c.translate(ex + sd * s * 0.005, y)
            c.beginPath()
            c.moveTo(0, -r * 1.8)
            c.quadraticCurveTo(r * 1.1, 0, 0, r)
            c.quadraticCurveTo(-r * 1.1, 0, 0, -r * 1.8)
            c.fillStyle = 'rgba(186,230,253,0.95)'
            c.fill()
            c.strokeStyle = 'rgba(12,74,110,0.7)'
            c.lineWidth = Math.max(1, r * 0.16)
            c.stroke()
            c.restore()
          }
        }
      }
    }
  }),
  motion({
    id: 'acc-cold-wind',
    name: '冷场寒风',
    cat: 'accent',
    sec: 5,
    build: 0.8,
    note: '笑话讲完全场冷场：一阵冷蓝色的寒风从画面一侧呼啸而过——几条带卷尾的风纹线横向掠过，夹着几片小雪花和一片枯叶在打转；画面整体蒙上一层淡淡的冰蓝色调，角落还会冒出一个发抖的「冷」字。冷笑话、冷场、尴尬、「好冷」、无人回应、降温话题',
    params: [P.text('text', '角标字（可空）', '冷'), P.color('ice', '冷色', '#93C5FD'), P.flag('rtl', '从右往左', false)],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const ice = m.col('ice', '#93C5FD')
      const rtl = m.b('rtl')
      const k = m.k(0, 0.6, E.out2)
      if (k <= 0) return
      c.fillStyle = rgba(ice, 0.16 * k)
      c.fillRect(0, 0, w, h)
      c.save()
      if (rtl) {
        c.translate(w, 0)
        c.scale(-1, 1)
      }
      // 风纹：直线 + 末端卷曲
      for (let i = 0; i < 5; i++) {
        const per = 1.6 + hash(i, 1)
        const q = ((T + hash(i, 2) * per) % per) / per
        const y = h * (0.2 + hash(i, 3) * 0.6)
        const L = w * (0.25 + hash(i, 4) * 0.2)
        const x = lerp(-L, w + L * 0.3, q)
        const curl = s * (0.025 + hash(i, 5) * 0.015)
        c.beginPath()
        c.moveTo(x - L, y)
        c.lineTo(x, y)
        // 卷尾：圆心在线端正上方，从底部顺着往前、往上卷进去
        for (let j = 0; j <= 20; j++) {
          const a = Math.PI / 2 - (j / 20) * TAU * 0.9
          const rr = curl * (1 - j / 30)
          c.lineTo(x + Math.cos(a) * rr, y - curl + Math.sin(a) * rr)
        }
        c.save()
        c.globalAlpha *= k * Math.sin(q * Math.PI)
        inkStroke(c, Math.max(2, s * 0.004), '#FFFFFF', rgba(shade(ice, -0.3), 0.8))
        c.restore()
      }
      // 雪花 + 枯叶
      for (let i = 0; i < 8; i++) {
        const per = 1.4 + hash(i, 6)
        const q = ((T + hash(i, 7) * per) % per) / per
        const x = lerp(-s * 0.05, w + s * 0.05, q)
        const y = h * (0.15 + hash(i, 8) * 0.7) + Math.sin(q * TAU * 2 + i) * s * 0.04
        c.save()
        c.translate(x, y)
        c.rotate(t * 5 + i)
        c.globalAlpha *= k
        if (i === 3) {
          c.fillStyle = '#B45309'
          c.beginPath()
          c.ellipse(0, 0, s * 0.02, s * 0.009, 0, 0, TAU)
          c.fill()
        } else {
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = Math.max(1.5, s * 0.003)
          c.beginPath()
          const r = s * 0.012
          for (let j = 0; j < 3; j++) {
            const a = (j / 3) * Math.PI
            c.moveTo(Math.cos(a) * r, Math.sin(a) * r)
            c.lineTo(-Math.cos(a) * r, -Math.sin(a) * r)
          }
          c.stroke()
        }
        c.restore()
      }
      c.restore()
      const str = m.s('text')
      const kt = m.k(0.6, 0.4, E.outBack)
      if (str && kt > 0) {
        const fs = s * 0.1
        const [jx, jy] = [Math.sin(t * 40) * s * 0.003, Math.cos(t * 37) * s * 0.003]
        c.save()
        c.translate((rtl ? w * 0.18 : w * 0.82) + jx, h * 0.18 + jy)
        c.scale(kt, kt)
        text(c, str, 0, 0, { size: fs, weight: 900, fam: 'round', color: '#E0F2FE', stroke: '#1E3A8A', sw: fs * 0.1 })
        c.restore()
      }
    }
  }),
  motion({
    id: 'acc-love-struck',
    name: '心动瞬间',
    cat: 'accent',
    sec: 4,
    build: 0.6,
    note: '「心动了」的那一下：画面四周泛起一圈粉红色的柔光暗角，锚点处一颗大红心「怦」地放大、跟着双拍节奏跳动，每跳一下就向外扩散一圈心形波纹，周围一圈小爱心和闪光点被弹开后慢慢飘散。心动、一见钟情、好甜、嗑到了、被暖到、高颜值出场',
    params: [...PO(0.5, 0.36), P.color('love', '心色', '#FF3D7F'), P.num('size', '大小', 100, 40, 200, 5, '%'), P.flag('vig', '粉色暗角', true)],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.5, 0.36)
      const love = m.col('love', '#FF3D7F')
      const R = s * 0.07 * clamp(m.n('size', 100) / 100, 0.2, 3)
      const k = m.k(0, 0.4, E.out2)
      if (k <= 0) return
      const heart = (r: number): void => {
        c.beginPath()
        c.moveTo(0, r * 0.95)
        c.bezierCurveTo(-r * 1.3, r * 0.1, -r * 0.75, -r * 0.95, 0, -r * 0.35)
        c.bezierCurveTo(r * 0.75, -r * 0.95, r * 1.3, r * 0.1, 0, r * 0.95)
        c.closePath()
      }
      const ph = (t * 72) / 60
      const fr = ph % 1
      const beat = Math.exp(-((fr - 0.03) ** 2) / 0.003) + 0.6 * Math.exp(-((fr - 0.28) ** 2) / 0.003)
      if (m.b('vig')) {
        const R0 = Math.hypot(w, h) / 2
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = radial(c, w / 2, h / 2, R0 * 0.55, R0 * 1.05, ['rgba(0,0,0,0)', rgba(love, (0.18 + beat * 0.1) * k)])
        c.fillRect(0, 0, w, h)
        c.restore()
      }
      // 心形波纹
      for (let j = 0; j < 3; j++) {
        const q = ((ph + j / 3) % 1)
        c.save()
        c.translate(ax, ay)
        c.scale(1 + q * 2.2, 1 + q * 2.2)
        heart(R)
        c.strokeStyle = rgba(love, 0.5 * (1 - q) * k)
        c.lineWidth = Math.max(1.5, s * 0.004) / (1 + q * 2.2)
        c.stroke()
        c.restore()
      }
      // 大心
      const dt = T - 0.05
      const sp = spring(Math.max(0, dt), 12, 0.35)
      c.save()
      c.translate(ax, ay)
      c.scale(sp * (1 + beat * 0.14), sp * (1 + beat * 0.14))
      heart(R)
      c.fillStyle = radial(c, -R * 0.3, -R * 0.3, R * 0.05, R * 1.3, [mixColor(love, '#FFFFFF', 0.45), love, shade(love, -0.35)])
      c.fill()
      c.strokeStyle = '#FFFFFF'
      c.lineWidth = Math.max(2, R * 0.08)
      c.stroke()
      c.fillStyle = 'rgba(255,255,255,0.7)'
      c.beginPath()
      c.ellipse(-R * 0.42, -R * 0.3, R * 0.18, R * 0.1, -0.7, 0, TAU)
      c.fill()
      c.restore()
      // 弹开的小心
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + hash(i, 1) * 0.4
        const d = clamp(T - 0.1)
        const dist = R * (1.6 + hash(i, 2) * 1.6) * E.out3(d) + Math.max(0, T - 1.1) * s * 0.02
        const px = ax + Math.cos(a) * dist
        const py = ay + Math.sin(a) * dist - Math.max(0, T - 1.1) * s * 0.03
        const a2 = clamp(1 - (T - 2.6) / 0.8)
        if (a2 <= 0 || d <= 0) continue
        c.save()
        c.translate(px, py)
        c.rotate(Math.sin(t * 2 + i) * 0.3)
        c.globalAlpha *= a2 * k
        if (i % 3 === 0) {
          star(c, 0, 0, R * 0.22, R * 0.07, 4)
          c.fillStyle = '#FFFFFF'
          c.fill()
        } else {
          heart(R * (0.18 + hash(i, 3) * 0.12))
          c.fillStyle = i % 2 ? love : mixColor(love, '#FFFFFF', 0.4)
          c.fill()
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'acc-idea',
    name: '灵光一闪',
    cat: 'accent',
    sec: 4,
    build: 0.8,
    note: '「我有个主意！」：头顶「叮」地弹出一个灯泡，先是暗的、接着钨丝一亮整只灯泡变成暖黄色发光，周围一圈短促的放射线一闪一闪向外跳，灯泡带玻璃高光和金属螺口，亮起后轻轻上下浮动。想到办法、恍然大悟、小技巧、干货开讲、「原来如此」、创意',
    params: [...PO(0.6, 0.12), P.num('size', '大小', 100, 50, 200, 5, '%'), P.color('glowC', '光色', '#FDE047')],
    draw(m) {
      const { c, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.6, 0.12)
      const gc = m.col('glowC', '#FDE047')
      const R = s * 0.065 * clamp(m.n('size', 100) / 100, 0.2, 3)
      const dt = T - 0.05
      if (dt <= 0) return
      const sp = spring(dt, 13, 0.4)
      const on = clamp((dt - 0.4) / 0.12)
      const y = ay + Math.sin(t * 2) * R * 0.08
      c.save()
      c.translate(ax, y)
      c.scale(sp, sp)
      if (on > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = radial(c, 0, 0, 0, R * 3, [rgba(gc, 0.55 * on), rgba(gc, 0.15 * on), rgba(gc, 0)])
        c.fillRect(-R * 3, -R * 3, R * 6, R * 6)
        c.restore()
        // 放射线：每 0.5s 跳一下
        const pulse = 1 - ((dt - 0.4) % 0.55) / 0.55
        c.save()
        c.globalAlpha *= on
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + ((i - 3.5) / 8) * Math.PI * 1.6
          const r0 = R * (1.45 + (1 - pulse) * 0.3)
          const r1 = r0 + R * 0.5 * pulse
          c.beginPath()
          c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0)
          c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1)
          inkStroke(c, Math.max(2, R * 0.12), gc, 'rgba(0,0,0,0.55)')
        }
        c.restore()
      }
      // 灯泡玻璃
      c.beginPath()
      c.arc(0, -R * 0.15, R, Math.PI * 0.8, Math.PI * 0.2)
      c.quadraticCurveTo(R * 0.45, R * 0.55, R * 0.42, R * 0.95)
      c.lineTo(-R * 0.42, R * 0.95)
      c.quadraticCurveTo(-R * 0.45, R * 0.55, -R * Math.cos(Math.PI * 0.2), -R * 0.15 + R * Math.sin(Math.PI * 0.2))
      c.closePath()
      c.fillStyle = on > 0 ? radial(c, 0, -R * 0.1, R * 0.1, R * 1.1, [mixColor('#FFFFFF', gc, 0.2 * (1 - on)), mixColor('#E5E7EB', gc, on), mixColor('#9CA3AF', shade(gc, -0.1), on)]) : 'rgba(229,231,235,0.9)'
      c.fill()
      c.strokeStyle = '#111111'
      c.lineWidth = Math.max(2, R * 0.1)
      c.stroke()
      // 钨丝
      c.strokeStyle = on > 0 ? mixColor('#78350F', '#FFFFFF', on) : '#6B7280'
      c.lineWidth = Math.max(1.5, R * 0.07)
      c.beginPath()
      c.moveTo(-R * 0.2, R * 0.85)
      c.lineTo(-R * 0.2, R * 0.1)
      c.lineTo(-R * 0.1, -R * 0.15)
      c.lineTo(0, R * 0.05)
      c.lineTo(R * 0.1, -R * 0.15)
      c.lineTo(R * 0.2, R * 0.1)
      c.lineTo(R * 0.2, R * 0.85)
      c.stroke()
      // 高光
      c.fillStyle = 'rgba(255,255,255,0.8)'
      c.beginPath()
      c.ellipse(-R * 0.5, -R * 0.5, R * 0.14, R * 0.3, 0.6, 0, TAU)
      c.fill()
      // 螺口
      for (let i = 0; i < 3; i++) fillRR(c, -R * 0.45, R * (0.95 + i * 0.2), R * 0.9, R * 0.17, R * 0.06, i % 2 ? '#6B7280' : '#9CA3AF')
      fillRR(c, -R * 0.2, R * 1.55, R * 0.4, R * 0.15, R * 0.07, '#374151')
      c.restore()
    }
  })
  // B-NEXT
]

const ACCENT_C: MotionAssetDef[] = [
  motion({
    id: 'acc-bleep',
    name: '消音哔',
    cat: 'accent',
    sec: 2.5,
    build: 0.3,
    note: '综艺式「哔——」消音：锚点（嘴边）弹出一个圆角黄色消音标，里面是一个大大的「哔」字和一只被划掉的小喇叭，标牌两侧一组声波竖条跟着刺耳的哔声高速跳动，标牌本身轻微抖动；时长到了「啪」地缩回去。说脏话、敏感词、剧透打码、不能说的秘密、「此处省略一万字」',
    params: [...PO(0.5, 0.36), P.text('text', '消音字', '哔——'), P.num('dur', '持续', 2.1, 0.3, 5, 0.1, '秒'), P.color('bg', '底色', '#FACC15')],
    draw(m) {
      const { c, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.5, 0.36)
      const bg = m.col('bg', '#FACC15')
      const dur = clamp(m.n('dur', 1.4), 0.2, 10)
      const d = T - 0.05
      if (d < 0) return
      const kin = spring(d, 18, 0.45)
      const kout = clamp(1 - (d - dur) / 0.15)
      const k = Math.min(kin, 1.2) * kout
      if (k <= 0) return
      const fs = s * 0.08
      const str = m.s('text')
      const tw = measure(c, str, { size: fs, weight: 900, fam: 'round' })
      const W = tw + fs * 2.6
      const H = fs * 1.7
      const [jx, jy] = [Math.sin(t * 60) * s * 0.002, Math.cos(t * 53) * s * 0.002]
      c.save()
      c.translate(ax + jx, ay + jy)
      c.scale(k, k)
      c.rotate(-0.04)
      // 声波条
      for (const sd of [-1, 1]) {
        for (let i = 0; i < 4; i++) {
          const hh = H * (0.3 + 0.7 * Math.abs(Math.sin(t * 30 + i * 1.3 + sd)))
          fillRR(c, sd * (W / 2 + fs * 0.35 + i * fs * 0.32) - fs * 0.09, -hh / 2, fs * 0.18, hh, fs * 0.09, i % 2 ? '#FFFFFF' : bg)
        }
      }
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = s * 0.012
      c.shadowOffsetY = s * 0.004
      fillRR(c, -W / 2, -H / 2, W, H, H * 0.28, bg)
      c.restore()
      c.strokeStyle = '#111111'
      c.lineWidth = Math.max(2, fs * 0.08)
      c.beginPath()
      c.roundRect(-W / 2, -H / 2, W, H, H * 0.28)
      c.stroke()
      // 划掉的小喇叭
      const ix = -W / 2 + fs * 0.85
      const r = fs * 0.36
      c.fillStyle = '#111111'
      c.beginPath()
      c.moveTo(ix - r, -r * 0.4)
      c.lineTo(ix - r * 0.35, -r * 0.4)
      c.lineTo(ix + r * 0.4, -r)
      c.lineTo(ix + r * 0.4, r)
      c.lineTo(ix - r * 0.35, r * 0.4)
      c.lineTo(ix - r, r * 0.4)
      c.closePath()
      c.fill()
      c.strokeStyle = '#DC2626'
      c.lineWidth = Math.max(2, fs * 0.1)
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(ix - r * 1.1, -r * 1.1)
      c.lineTo(ix + r * 1.1, r * 1.1)
      c.stroke()
      text(c, str, fs * 0.55, fs * 0.04, { size: fs, weight: 900, fam: 'round', color: '#111111' })
      c.restore()
    }
  }),
  motion({
    id: 'acc-censor',
    name: '打码遮挡',
    cat: 'accent',
    sec: 4,
    build: 0.4,
    note: '给画面某处「打码」：可选三种样式——像素马赛克块（深浅不一的方格随帧轻微变化）、粗黑条（像证件照遮眼）、或一张贴纸式的「已和谐」标签；码块「啪」地盖上去并抖一下，可设宽高和位置。挡脸、挡车牌 / 隐私信息、搞笑遮挡、「不可描述」、剧透',
    params: [...PO(0.5, 0.3), P.pick('style', '样式', 'pixel', [['pixel', '马赛克'], ['bar', '黑条'], ['tag', '「已和谐」贴纸']]), P.num('bw', '宽度', 30, 5, 90, 1, '%'), P.num('bh', '高度', 10, 3, 60, 1, '%'), P.text('text', '贴纸文字', '已和谐')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.5, 0.3)
      const W = w * clamp(m.n('bw', 30) / 100, 0.02, 1)
      const H = h * clamp(m.n('bh', 10) / 100, 0.02, 1)
      const d = T - 0.05
      if (d < 0) return
      const k = spring(d, 18, 0.4)
      const style = m.s('style', 'pixel')
      c.save()
      c.translate(ax, ay)
      c.scale(lerp(1.25, 1, clamp(k)), lerp(1.25, 1, clamp(k)))
      c.globalAlpha *= clamp(d / 0.06)
      if (style === 'pixel') {
        const cell = Math.max(6, s * 0.03)
        const nx = Math.ceil(W / cell)
        const ny = Math.ceil(H / cell)
        const fr = Math.floor(t * 6)
        for (let i = 0; i < nx; i++) {
          for (let j = 0; j < ny; j++) {
            const v = hash(i * 31 + j, 3) * 0.7 + hash(i * 31 + j, fr) * 0.3
            const r = Math.round(lerp(70, 210, v))
            const g = Math.round(lerp(55, 180, v * 0.9))
            const b = Math.round(lerp(50, 165, v * 0.85))
            c.fillStyle = `rgb(${r},${g},${b})`
            const x = -W / 2 + i * cell
            const y = -H / 2 + j * cell
            c.fillRect(x, y, Math.min(cell, W / 2 - x) + 0.5, Math.min(cell, H / 2 - y) + 0.5)
          }
        }
      } else if (style === 'bar') {
        c.rotate(-0.03)
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = s * 0.01
        c.fillStyle = '#0A0A0A'
        c.fillRect(-W / 2, -H / 2, W, H)
      } else {
        c.rotate(-0.08)
        c.shadowColor = 'rgba(0,0,0,0.45)'
        c.shadowBlur = s * 0.012
        c.shadowOffsetY = s * 0.004
        fillRR(c, -W / 2, -H / 2, W, H, Math.min(W, H) * 0.2, '#FFFFFF')
        c.shadowColor = 'transparent'
        c.strokeStyle = '#E11D48'
        c.lineWidth = Math.max(2, Math.min(W, H) * 0.06)
        c.beginPath()
        c.roundRect(-W / 2 + c.lineWidth, -H / 2 + c.lineWidth, W - c.lineWidth * 2, H - c.lineWidth * 2, Math.min(W, H) * 0.15)
        c.stroke()
        text(c, m.s('text'), 0, Math.min(W, H) * 0.02, { size: Math.min(H * 0.55, W * 0.3), weight: 900, fam: 'sans', color: '#E11D48', maxW: W * 0.85 })
      }
      c.restore()
    }
  }),
  motion({
    id: 'acc-loud',
    name: '大声喊叫 声波',
    cat: 'accent',
    sec: 3,
    build: 0.4,
    note: '「大声喊出来」：从锚点（嘴边）朝一个方向喷出一组扇形声波弧，一圈接一圈向外推、越推越大越淡，弧线粗黑白描边带漫画感；声波里同时砸出一个随声波放大、抖动的大字（啊！！/ 冲！），四周还有几道短促的爆裂线。喊话、激动、呐喊、怒吼、「重要的事」、喊麦',
    params: [...PO(0.5, 0.36), P.text('text', '喊的字（可空）', '啊——！'), P.pick('dir', '朝向', 'right', [['right', '向右'], ['left', '向左'], ['up', '向上']]), P.color('wave', '声波色', '#FFFFFF')],
    draw(m) {
      const { c, w, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.5, 0.36)
      const col = m.col('wave', '#FFFFFF')
      const dir = m.s('dir', 'right')
      const base = dir === 'left' ? Math.PI : dir === 'up' ? -Math.PI / 2 : 0
      const d = T - 0.05
      if (d < 0) return
      const k = clamp(d / 0.15)
      for (let i = 0; i < 4; i++) {
        const q = ((d * 1.6 + i / 4) % 1)
        const R = s * (0.06 + q * 0.32)
        c.save()
        c.globalAlpha *= (1 - q) * k
        c.beginPath()
        c.arc(ax, ay, R, base - 0.55, base + 0.55)
        inkStroke(c, Math.max(2, s * 0.007 * (1 - q * 0.5)), col)
        c.restore()
      }
      // 爆裂短线
      c.save()
      c.globalAlpha *= k
      for (let i = 0; i < 6; i++) {
        const a = base + (i - 2.5) * 0.32 + Math.sin(t * 20 + i) * 0.03
        const r0 = s * (0.2 + hash(i, 1) * 0.08)
        c.beginPath()
        c.moveTo(ax + Math.cos(a) * r0, ay + Math.sin(a) * r0)
        c.lineTo(ax + Math.cos(a) * (r0 + s * 0.05), ay + Math.sin(a) * (r0 + s * 0.05))
        inkStroke(c, Math.max(2, s * 0.005), col)
      }
      c.restore()
      const str = m.s('text')
      if (str) {
        const kt = clamp((d - 0.1) / 0.25)
        if (kt > 0) {
          const fs = s * 0.13 * lerp(0.4, 1, E.outBack(kt)) * (1 + 0.04 * Math.sin(t * 25))
          const off = s * 0.34
          const ta = base + (dir === 'left' ? 0.85 : -0.85)
          const tx = clamp(ax + Math.cos(ta) * off, s * 0.2, w - s * 0.2)
          const ty = ay + Math.sin(ta) * off
          c.save()
          c.translate(tx + Math.sin(t * 47) * s * 0.004, ty + Math.cos(t * 41) * s * 0.004)
          c.rotate(dir === 'left' ? 0.08 : -0.08)
          text(c, str, 0, 0, { size: fs, weight: 900, fam: 'impact', color: '#FFFFFF', stroke: '#111111', sw: fs * 0.1, maxW: s * 0.7 })
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'acc-fire-aura',
    name: '燃起来了',
    cat: 'accent',
    sec: 5,
    build: 0.8,
    note: '热血动漫的「斗气燃烧」：从画面底部沿着人物两侧窜起一排橙红色的火焰舌头，火苗一簇簇向上舔、尖端卷曲并不断变换形状，内焰黄白、外焰橙红，夹着往上飘的火星；画面底部整体被映成暖橙色。燃起来、斗志满满、热血宣言、冲刺 KPI、「我要赢」、激情开讲',
    params: [P.num('heightP', '火焰高度', 100, 30, 200, 5, '%'), P.color('outer', '外焰色', '#F97316'), P.color('inner', '内焰色', '#FDE047'), P.num('gap', '中间留空', 0.36, 0, 0.8, 0.01)],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const outer = m.col('outer', '#F97316')
      const inner = m.col('inner', '#FDE047')
      const H = s * 0.32 * clamp(m.n('heightP', 100) / 100, 0.2, 3)
      const gap = clamp(m.n('gap', 0.36), 0, 0.9)
      const k = m.k(0, 0.7, E.out3)
      if (k <= 0) return
      c.save()
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = lin(c, 0, h - H * 1.4, 0, h, [rgba(outer, 0), rgba(outer, 0.35 * k)])
      c.fillRect(0, h - H * 1.4, w, H * 1.4)
      c.restore()
      const n = Math.max(8, Math.round(w / (s * 0.06)))
      const tongue = (x: number, fw: number, fh: number, ph: number, col: string, a: number): void => {
        const sw = Math.sin(T * 7 + ph) * fw * 0.35
        const sw2 = Math.sin(T * 11 + ph * 1.7) * fw * 0.2
        c.beginPath()
        c.moveTo(x - fw / 2, h + 2)
        c.bezierCurveTo(x - fw * 0.55, h - fh * 0.45, x - fw * 0.1 + sw2, h - fh * 0.7, x + sw, h - fh)
        c.bezierCurveTo(x + fw * 0.2 + sw2, h - fh * 0.65, x + fw * 0.6, h - fh * 0.4, x + fw / 2, h + 2)
        c.closePath()
        c.fillStyle = rgba(col, a)
        c.fill()
      }
      for (const layer of [0, 1]) {
        for (let i = 0; i < n; i++) {
          const q = (i + 0.5) / n
          const edge = Math.abs(q - 0.5) * 2
          if (edge < gap) continue
          const x = q * w
          const fw = s * 0.09 * (0.8 + hash(i, 1) * 0.5)
          const flick = 0.75 + 0.25 * Math.sin(T * (6 + hash(i, 2) * 4) + i * 1.9)
          const fh = H * (0.5 + hash(i, 3) * 0.6) * flick * k * (0.6 + (edge - gap) / (1 - gap + 0.001) * 0.5)
          if (layer === 0) tongue(x, fw, fh, i, outer, 0.85)
          else tongue(x, fw * 0.55, fh * 0.6, i + 3, inner, 0.9)
        }
      }
      // 火星
      const p = new Path2D()
      for (let i = 0; i < 30; i++) {
        const per = 1.4 + hash(i, 5)
        const q = ((T + hash(i, 6) * per) % per) / per
        let xq = hash(i, 7)
        if (Math.abs(xq - 0.5) * 2 < gap) xq = xq < 0.5 ? 0.5 - gap / 2 - 0.05 : 0.5 + gap / 2 + 0.05
        const x = xq * w + Math.sin(q * 8 + i) * s * 0.02
        const y = h - q * H * 1.8
        const r = s * 0.004 * (1 - q)
        if (r <= 0) continue
        p.moveTo(x + r, y)
        p.arc(x, y, r, 0, TAU)
      }
      c.fillStyle = rgba(inner, 0.9 * k)
      c.fill(p)
    }
  }),
  motion({
    id: 'acc-money-rain',
    name: '撒钱 金币雨',
    cat: 'accent',
    sec: 5,
    build: 0.6,
    note: '「有钱任性」：一大把钞票和金币从画面上方哗啦啦撒下来——钞票是带面额花纹的绿色 / 红色长方纸，边飘边翻面；金币是带「¥」印记的立体金色圆片，一边旋转（压扁变窄）一边快速下落，偶尔闪一下高光。发工资、中奖、暴富、省钱 / 赚钱话题、带货大促、「钱包要空了」',
    params: [P.num('count', '数量', 40, 10, 120, 1), P.pick('cur', '钞票', 'cny', [['cny', '红色人民币'], ['usd', '绿色美元']]), P.text('sym', '金币印记', '¥')],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const n = Math.round(clamp(m.n('count', 40), 1, 200))
      const usd = m.s('cur', 'cny') === 'usd'
      const sym = m.s('sym', '¥')
      const ka = m.k(0, 0.3, E.out2)
      if (ka <= 0) return
      for (let i = 0; i < n; i++) {
        const coin = hash(i, 1) > 0.55
        const sp = coin ? 0.35 + hash(i, 2) * 0.2 : 0.16 + hash(i, 2) * 0.1
        const t0 = hash(i, 3) * 1.2
        const life = T - t0
        if (life < 0) continue
        const q = (life * sp + hash(i, 4) * 0.2) % 1.15
        const y = lerp(-h * 0.08, h * 1.08, q / 1.0)
        const x = w * hash(i, 5) + (coin ? 0 : Math.sin(life * 2 + i) * s * 0.05)
        c.save()
        c.translate(x, y)
        if (coin) {
          const R = s * (0.022 + hash(i, 6) * 0.01)
          const spin = Math.cos(life * (6 + hash(i, 7) * 4) + i)
          c.scale(Math.max(0.12, Math.abs(spin)), 1)
          dot(c, 0, 0, R, lin(c, -R, -R, R, R, ['#FFF3B0', '#F5C542', '#B8860B']))
          c.strokeStyle = '#8A6508'
          c.lineWidth = Math.max(1, R * 0.1)
          c.beginPath()
          c.arc(0, 0, R * 0.78, 0, TAU)
          c.stroke()
          if (Math.abs(spin) > 0.4) text(c, sym, 0, R * 0.05, { size: R * 1.05, weight: 900, fam: 'num', color: '#8A6508' })
          if (Math.abs(spin) > 0.95) {
            c.fillStyle = 'rgba(255,255,255,0.8)'
            c.beginPath()
            c.ellipse(-R * 0.35, -R * 0.4, R * 0.18, R * 0.08, -0.6, 0, TAU)
            c.fill()
          }
        } else {
          const bw = s * 0.09
          const bh = bw * 0.48
          const rot = life * (1 + hash(i, 8)) + i
          const flip = Math.cos(life * (2.5 + hash(i, 9) * 2) + i)
          c.rotate(rot)
          c.scale(1, Math.max(0.1, Math.abs(flip)))
          const base = usd ? '#4E8A5A' : '#D9475B'
          const fill = flip > 0 ? base : shade(base, -0.2)
          c.fillStyle = lin(c, -bw / 2, 0, bw / 2, 0, [shade(fill, 0.1), fill, shade(fill, -0.1)])
          c.fillRect(-bw / 2, -bh / 2, bw, bh)
          c.strokeStyle = 'rgba(255,255,255,0.45)'
          c.lineWidth = Math.max(1, bh * 0.05)
          c.strokeRect(-bw / 2 + bh * 0.1, -bh / 2 + bh * 0.1, bw - bh * 0.2, bh * 0.8)
          c.beginPath()
          c.ellipse(0, 0, bh * 0.28, bh * 0.3, 0, 0, TAU)
          c.stroke()
          text(c, '100', -bw * 0.33, -bh * 0.18, { size: bh * 0.24, weight: 900, fam: 'num', color: 'rgba(255,255,255,0.75)' })
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'acc-time-stop',
    name: '时间暂停',
    cat: 'accent',
    sec: 5,
    build: 1.0,
    note: '「时间停止」：锚点处一圈冷蓝色的冲击环向外推开，所过之处画面蒙上一层灰蓝色调（像世界被冻住），一个巨大的半透明表盘在中间浮现、指针咔哒走了两格后停住，刻度一圈慢慢旋转；角落亮起「PAUSE ‖」字样，几颗定格的光点悬在空中。时间静止、慢下来想一想、关键一帧、「就在这一刻」、反转前',
    params: [...PO(0.5, 0.42), P.text('text', '角标', 'TIME STOP'), P.color('freeze', '冻结色', '#7DD3FC')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.5, 0.42)
      const ice = m.col('freeze', '#7DD3FC')
      const d = T - 0.1
      if (d < 0) return
      const D = Math.hypot(w, h)
      const kr = E.out3(clamp(d / 0.7))
      const R = D * kr
      // 冻结色调：圆形范围内
      c.save()
      c.beginPath()
      c.arc(ax, ay, R, 0, TAU)
      c.clip()
      c.fillStyle = 'rgba(40,60,90,0.32)'
      c.fillRect(0, 0, w, h)
      c.globalCompositeOperation = 'lighter'
      c.fillStyle = rgba(ice, 0.08)
      c.fillRect(0, 0, w, h)
      c.restore()
      if (kr < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = rgba(ice, 0.8 * (1 - kr))
        c.lineWidth = s * 0.02 * (1 - kr) + 2
        c.beginPath()
        c.arc(ax, ay, R, 0, TAU)
        c.stroke()
        c.restore()
      }
      // 表盘
      const kc = clamp((d - 0.3) / 0.5)
      if (kc > 0) {
        const CR = s * 0.3
        c.save()
        c.translate(ax, ay)
        c.globalAlpha *= 0.85 * kc
        c.strokeStyle = rgba('#FFFFFF', 0.75)
        c.lineWidth = Math.max(2, s * 0.004)
        c.beginPath()
        c.arc(0, 0, CR, 0, TAU)
        c.stroke()
        c.save()
        c.rotate(t * 0.15)
        for (let i = 0; i < 60; i++) {
          const a = (i / 60) * TAU
          const L = i % 5 === 0 ? CR * 0.1 : CR * 0.04
          c.beginPath()
          c.moveTo(Math.cos(a) * (CR - L), Math.sin(a) * (CR - L))
          c.lineTo(Math.cos(a) * CR * 0.98, Math.sin(a) * CR * 0.98)
          c.lineWidth = i % 5 === 0 ? Math.max(2, s * 0.004) : Math.max(1, s * 0.002)
          c.stroke()
        }
        c.restore()
        // 指针：走两格后停住（第二格带回弹）
        const step = Math.min(2, Math.floor((d - 0.4) / 0.35) + 1)
        const sub = clamp(((d - 0.4) % 0.35) / 0.08)
        const tick = Math.max(0, step - 1) + (step >= 1 && d - 0.4 < 0.7 ? E.outBack(sub) : 1)
        const ang = -Math.PI / 2 + (d < 0.4 ? 0 : tick) * (TAU / 60) * 5
        c.strokeStyle = ice
        c.lineCap = 'round'
        c.lineWidth = Math.max(3, s * 0.008)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(Math.cos(ang) * CR * 0.8, Math.sin(ang) * CR * 0.8)
        c.stroke()
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = Math.max(2, s * 0.005)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(0, -CR * 0.5)
        c.stroke()
        dot(c, 0, 0, s * 0.012, '#FFFFFF')
        c.restore()
      }
      // 定格光点
      const pp = new Path2D()
      for (let i = 0; i < 24; i++) {
        const x = w * hash(i, 1)
        const y = h * hash(i, 2)
        if (Math.hypot(x - ax, y - ay) > R) continue
        const r = s * (0.002 + hash(i, 3) * 0.004)
        pp.moveTo(x + r, y)
        pp.arc(x, y, r, 0, TAU)
      }
      c.fillStyle = rgba('#FFFFFF', 0.8)
      c.fill(pp)
      // 角标
      const kt = clamp((d - 0.5) / 0.3)
      if (kt > 0) {
        const fs = s * 0.045
        const tx = s * 0.06
        const ty = s * 0.08
        fillRR(c, tx, ty - fs * 0.5, fs * 0.2, fs, 1, rgba('#FFFFFF', kt))
        fillRR(c, tx + fs * 0.35, ty - fs * 0.5, fs * 0.2, fs, 1, rgba('#FFFFFF', kt))
        text(c, m.s('text'), tx + fs * 0.85, ty, { size: fs, weight: 900, fam: 'mono', color: '#FFFFFF', align: 'left', a: kt, stroke: 'rgba(0,0,0,0.6)', sw: fs * 0.08, ls: fs * 0.08 })
      }
    }
  }),
  motion({
    id: 'acc-slow-mo',
    name: '慢动作回放',
    cat: 'accent',
    sec: 5,
    build: 0.8,
    note: '体育转播式「慢动作回放」：画面上下滑入两条电影宽银幕黑边，左上角一枚红底白字的「REPLAY」标和闪烁圆点，右上角一个「0.25×」倍速读数，底部一条细进度条慢慢走；画面四周压一层轻微暗角，中间偶尔掠过一道淡淡的横向残影光。精彩回放、高光时刻、再看一遍、关键细节、运动 / 舞蹈 / 游戏集锦',
    params: [P.text('tag', '角标', 'REPLAY'), P.text('rate', '倍速', '0.25×'), P.color('hot', '标色', '#DC2626'), P.flag('bars', '宽银幕黑边', true)],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const hot = m.col('hot', '#DC2626')
      const k = m.k(0, 0.5, E.out3)
      if (k <= 0) return
      const bh = m.b('bars') ? h * 0.1 * k : 0
      if (bh > 0) {
        c.fillStyle = '#000000'
        c.fillRect(0, 0, w, bh)
        c.fillRect(0, h - bh, w, bh)
      }
      const R0 = Math.hypot(w, h) / 2
      c.fillStyle = radial(c, w / 2, h / 2, R0 * 0.6, R0, ['rgba(0,0,0,0)', `rgba(0,0,0,${0.35 * k})`])
      c.fillRect(0, 0, w, h)
      // 横向残影光
      const q = (T % 2.6) / 2.6
      if (q < 0.4) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const x = lerp(-w * 0.3, w * 1.3, q / 0.4)
        c.fillStyle = lin(c, x - w * 0.2, 0, x + w * 0.05, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.08)', 'rgba(255,255,255,0)'])
        c.fillRect(x - w * 0.2, bh, w * 0.25, h - bh * 2)
        c.restore()
      }
      const fs = s * 0.055
      const top = bh + fs * 1.2
      const tag = m.s('tag')
      const kt = m.k(0.2, 0.4, E.out3)
      if (tag && kt > 0) {
        const tw = measure(c, tag, { size: fs, weight: 900, fam: 'cond', italic: true }) + fs * 2
        c.save()
        c.globalAlpha *= kt
        c.translate((1 - kt) * -s * 0.1, 0)
        c.beginPath()
        c.moveTo(s * 0.05, top - fs * 0.75)
        c.lineTo(s * 0.05 + tw + fs * 0.4, top - fs * 0.75)
        c.lineTo(s * 0.05 + tw, top + fs * 0.75)
        c.lineTo(s * 0.05 - fs * 0.4, top + fs * 0.75)
        c.closePath()
        c.fillStyle = hot
        c.fill()
        dot(c, s * 0.05 + fs * 0.55, top, fs * 0.25, Math.sin(t * 6) > 0 ? '#FFFFFF' : 'rgba(255,255,255,0.35)')
        text(c, tag, s * 0.05 + fs * 1.1, top, { size: fs, weight: 900, fam: 'cond', color: '#FFFFFF', align: 'left', italic: true, ls: fs * 0.08 })
        c.restore()
      }
      if (m.s('rate')) text(c, m.s('rate'), w - s * 0.05, top, { size: fs * 1.2, weight: 900, fam: 'num', color: '#FFFFFF', align: 'right', a: kt, stroke: 'rgba(0,0,0,0.6)', sw: fs * 0.1, italic: true })
      // 进度条
      const by = h - bh - fs * 1.2
      const bw = w - s * 0.1
      fillRR(c, s * 0.05, by, bw, Math.max(3, s * 0.005), 2, rgba('#FFFFFF', 0.3 * k))
      const p = clamp(T / 6)
      fillRR(c, s * 0.05, by, bw * p, Math.max(3, s * 0.005), 2, rgba(hot, k))
      dot(c, s * 0.05 + bw * p, by + Math.max(3, s * 0.005) / 2, s * 0.008, rgba('#FFFFFF', k))
    }
  }),
  motion({
    id: 'acc-shock-bolt',
    name: '震惊闪电',
    cat: 'accent',
    sec: 3,
    build: 0.5,
    note: '少女漫 / 搞笑漫里「受到冲击」的经典背景：人物四周（锚点外围）瞬间劈出几道锯齿状的白色闪电，画面四周压上一层紫黑色放射渐变（中间留亮）并带一圈白色速度线，闪电一闪一闪地抽动，头顶冒出一个夸张的「!?」符号。震惊、晴天霹雳、难以置信、「什么？！」、被背刺、意外反转',
    params: [...PO(0.5, 0.36), P.text('text', '符号', '!?'), P.color('bolt', '闪电色', '#FFFFFF'), P.color('back', '背景色', '#3B0764')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.5, 0.36)
      const bolt = m.col('bolt', '#FFFFFF')
      const back = m.col('back', '#3B0764')
      const d = T - 0.05
      if (d < 0) return
      const k = clamp(d / 0.12)
      const fade = clamp(1 - (d - 2.4) / 0.4)
      if (fade <= 0) return
      const D = Math.hypot(w, h)
      c.save()
      c.globalAlpha *= k * fade
      c.fillStyle = radial(c, ax, ay, s * 0.05, D * 0.7, [rgba(mixColor(back, '#FFFFFF', 0.25), 0.12), rgba(back, 0.55), rgba(shade(back, -0.5), 0.85)])
      c.fillRect(0, 0, w, h)
      // 速度线
      c.fillStyle = 'rgba(255,255,255,0.35)'
      c.beginPath()
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TAU + hash(i, 1) * 0.08
        const r0 = s * (0.35 + hash(i, 2) * 0.2)
        const wd = 0.006 + hash(i, 3) * 0.01
        c.moveTo(ax + Math.cos(a) * r0, ay + Math.sin(a) * r0)
        c.lineTo(ax + Math.cos(a - wd) * D, ay + Math.sin(a - wd) * D)
        c.lineTo(ax + Math.cos(a + wd) * D, ay + Math.sin(a + wd) * D)
        c.closePath()
      }
      c.fill()
      // 闪电：每 0.12s 重新生成一次折线
      const fr = Math.floor(t / 0.12)
      for (let b = 0; b < 4; b++) {
        if (hash(fr, b + 7) < 0.25) continue
        const a = -Math.PI / 2 + (b - 1.5) * 0.7 + (hash(b, 4) - 0.5) * 0.2
        const L = s * (0.45 + hash(b, 5) * 0.3)
        const pts: Array<[number, number]> = []
        const segs = 7
        for (let j = 0; j <= segs; j++) {
          const q = j / segs
          const jit = j === 0 ? 0 : (hash(fr * 9 + j, b) - 0.5) * s * 0.07
          const r = s * 0.22 + q * L
          pts.push([ax + Math.cos(a) * r + Math.cos(a + Math.PI / 2) * jit, ay + Math.sin(a) * r + Math.sin(a + Math.PI / 2) * jit])
        }
        c.beginPath()
        pts.forEach(([x, y], j) => (j ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = rgba(bolt, 0.25)
        c.lineWidth = s * 0.025
        c.lineJoin = 'miter'
        c.stroke()
        c.restore()
        c.strokeStyle = bolt
        c.lineWidth = Math.max(2, s * 0.008)
        c.stroke()
      }
      c.restore()
      const str = m.s('text')
      if (str) {
        const kt = clamp((d - 0.1) / 0.2)
        if (kt > 0) {
          const fs = s * 0.14 * lerp(1.8, 1, E.outBack(kt))
          c.save()
          c.translate(ax + s * 0.16, ay - s * 0.22 + Math.sin(t * 30) * s * 0.003)
          c.rotate(0.12)
          text(c, str, 0, 0, { size: fs, weight: 900, fam: 'impact', color: '#FDE047', stroke: '#111111', sw: fs * 0.1, a: fade })
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'acc-achievement',
    name: '成就解锁',
    cat: 'accent',
    sec: 5,
    build: 1.2,
    note: '游戏主机式的「成就解锁」弹窗：画面上方中间一个圆形奖杯徽章先「叮」地弹出并转一圈，随后向右展开成一条深色圆角横条，里面依次出现小字「成就解锁」、成就名称和右侧的积分「+50 G」，徽章外圈一道金色光环扫过、四周迸出几颗星光；停留后整条收回。达成目标、第一次做到、打卡成功、彩蛋、「新技能已解锁」',
    params: [P.text('label', '小字', '成就解锁'), P.text('text', '成就名', '连续早起 30 天'), P.text('pts', '积分', '+50 G'), P.color('gold', '徽章色', '#FACC15'), P.num('py', '纵向位置', 0.12, 0.05, 0.9, 0.01), P.num('hold', '停留', 3, 1, 10, 0.1, '秒')],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const gold = m.col('gold', '#FACC15')
      const cy = h * clamp(m.n('py', 0.12), 0.03, 0.97)
      const hold = clamp(m.n('hold', 3), 0.5, 20)
      const d = T - 0.05
      if (d < 0) return
      const R = s * 0.072
      const open = E.out4(clamp((d - 0.45) / 0.45)) * (1 - E.in3(clamp((d - 0.45 - hold) / 0.35)))
      const pop = spring(d, 13, 0.4) * (1 - E.in3(clamp((d - 0.8 - hold) / 0.25)))
      if (pop <= 0.001) return
      const fs = s * 0.042
      const name = m.s('text')
      const nw = Math.max(measure(c, name, { size: fs * 1.25, weight: 900, fam: 'sans' }), measure(c, m.s('label'), { size: fs, weight: 700, fam: 'sans' }))
      const pw = measure(c, m.s('pts'), { size: fs * 1.1, weight: 900, fam: 'num' })
      const BW = Math.min(w * 0.9, R * 2.6 + nw + pw + fs * 3)
      const bw = R * 2.2 + (BW - R * 2.2) * open
      const x0 = w / 2 - BW / 2
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = s * 0.02
      c.shadowOffsetY = s * 0.006
      fillRR(c, x0, cy - R * 1.1, bw, R * 2.2, R * 1.1, lin(c, 0, cy - R, 0, cy + R, ['#2A2D36', '#14161C']))
      c.restore()
      if (open > 0.3) {
        c.save()
        c.beginPath()
        c.rect(x0, cy - R * 1.2, bw, R * 2.4)
        c.clip()
        const ka = clamp((open - 0.3) / 0.5)
        const tx = x0 + R * 2.5
        text(c, m.s('label'), tx, cy - fs * 0.65, { size: fs, weight: 700, fam: 'sans', color: 'rgba(255,255,255,0.7)', align: 'left', a: ka })
        text(c, name, tx, cy + fs * 0.6, { size: fs * 1.25, weight: 900, fam: 'sans', color: '#FFFFFF', align: 'left', a: ka, maxW: BW - R * 2.6 - pw - fs * 2 })
        text(c, m.s('pts'), x0 + BW - fs * 1.1, cy, { size: fs * 1.1, weight: 900, fam: 'num', color: gold, align: 'right', a: ka })
        c.restore()
      }
      // 徽章
      const bx = x0 + R * 1.1
      c.save()
      c.translate(bx, cy)
      c.scale(pop, pop)
      c.rotate((1 - clamp(d / 0.6)) * TAU)
      dot(c, 0, 0, R * 0.92, radial(c, -R * 0.3, -R * 0.3, R * 0.1, R, [mixColor(gold, '#FFFFFF', 0.5), gold, shade(gold, -0.35)]))
      c.strokeStyle = shade(gold, -0.5)
      c.lineWidth = Math.max(1.5, R * 0.06)
      c.beginPath()
      c.arc(0, 0, R * 0.72, 0, TAU)
      c.stroke()
      // 奖杯
      const ink = shade(gold, -0.6)
      c.fillStyle = ink
      c.beginPath()
      c.moveTo(-R * 0.3, -R * 0.38)
      c.lineTo(R * 0.3, -R * 0.38)
      c.quadraticCurveTo(R * 0.3, R * 0.05, 0, R * 0.12)
      c.quadraticCurveTo(-R * 0.3, R * 0.05, -R * 0.3, -R * 0.38)
      c.fill()
      c.fillRect(-R * 0.05, R * 0.1, R * 0.1, R * 0.16)
      c.fillRect(-R * 0.2, R * 0.26, R * 0.4, R * 0.08)
      c.strokeStyle = ink
      c.lineWidth = Math.max(1.5, R * 0.06)
      for (const sd of [-1, 1]) {
        c.beginPath()
        c.arc(sd * R * 0.3, -R * 0.22, R * 0.13, sd > 0 ? -Math.PI / 2 : Math.PI / 2, sd > 0 ? Math.PI / 2 : Math.PI * 1.5)
        c.stroke()
      }
      c.restore()
      // 光环 + 星光
      const ks = clamp((d - 0.3) / 0.6)
      if (ks > 0 && ks < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = rgba(gold, 0.8 * (1 - ks))
        c.lineWidth = Math.max(2, R * 0.12 * (1 - ks))
        c.beginPath()
        c.arc(bx, cy, R * (1 + ks * 0.9), 0, TAU)
        c.stroke()
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU + 0.4
          const r = R * (1.2 + ks * 0.9)
          c.save()
          c.translate(bx + Math.cos(a) * r, cy + Math.sin(a) * r)
          c.fillStyle = rgba('#FFFFFF', 1 - ks)
          star(c, 0, 0, R * 0.22, R * 0.06, 4)
          c.fill()
          c.restore()
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'acc-glint',
    name: '高光一闪 叮',
    cat: 'accent',
    sec: 3,
    build: 0.5,
    note: '「叮～」的一下高光：锚点处（牙齿、眼镜、刀刃、产品亮面、钻戒）亮起一颗锐利的四芒星闪光，先快速放大、转半圈、再缩没，伴随一圈很细的光环和两颗小副星，还可在旁边冒出一个小小的「叮」字；可设定每隔几秒闪一次。自信微笑、新品亮相、「懂了」、干净 / 闪亮、钻戒 / 珠宝、刀工',
    params: [...PO(0.56, 0.3), P.color('shine', '光色', '#FFFFFF'), P.num('size', '大小', 100, 40, 250, 5, '%'), P.num('every', '重复间隔（0 只一次）', 1.8, 0, 6, 0.1, '秒'), P.text('text', '小字（可空）', '叮～')],
    draw(m) {
      const { c } = m
      const s = S(m)
      const [ax, ay] = AT(m, 0.56, 0.3)
      const col = m.col('shine', '#FFFFFF')
      const R = s * 0.07 * clamp(m.n('size', 100) / 100, 0.2, 4)
      const d = since(m, 0.15, m.n('every', 1.8))
      if (d < 0 || d > 0.8) return
      const q = d / 0.6
      const sc = q < 0.35 ? E.outBack(q / 0.35) : 1 - E.in2(clamp((q - 0.35) / 0.65))
      if (sc > 0) {
        c.save()
        c.translate(ax, ay)
        c.rotate(q * Math.PI * 0.5)
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = radial(c, 0, 0, 0, R * 1.2 * sc, [rgba(col, 0.6), rgba(col, 0)])
        c.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4)
        c.restore()
        c.save()
        c.translate(ax, ay)
        c.rotate(q * Math.PI * 0.5)
        c.scale(sc, sc)
        c.shadowColor = rgba(col, 0.9)
        c.shadowBlur = R * 0.3
        c.fillStyle = col
        // 四芒星：尖端在 0/90/180/270°，控制点贴近中心形成内凹的细长芒
        c.beginPath()
        c.moveTo(R, 0)
        for (let i = 1; i <= 4; i++) {
          const a = (i / 4) * TAU
          const am = a - TAU / 8
          c.quadraticCurveTo(Math.cos(am) * R * 0.12, Math.sin(am) * R * 0.12, Math.cos(a) * R, Math.sin(a) * R)
        }
        c.closePath()
        c.fill()
        c.restore()
        // 副星
        for (const [dx, dy, f] of [
          [0.9, -0.7, 0.35],
          [-0.75, 0.6, 0.25]
        ] as Array<[number, number, number]>) {
          const sc2 = clamp(sc * 1.2 - 0.2)
          if (sc2 <= 0) continue
          c.save()
          c.translate(ax + dx * R, ay + dy * R)
          c.scale(sc2, sc2)
          c.fillStyle = col
          star(c, 0, 0, R * f, R * f * 0.2, 4)
          c.fill()
          c.restore()
        }
      }
      // 细光环
      const kr = clamp(d / 0.5)
      if (kr < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = rgba(col, 0.7 * (1 - kr))
        c.lineWidth = Math.max(1.5, s * 0.003)
        c.beginPath()
        c.arc(ax, ay, R * (0.3 + kr * 1.1), 0, TAU)
        c.stroke()
        c.restore()
      }
      const str = m.s('text')
      if (str && d > 0.08 && d < 0.75) {
        const ka = clamp((d - 0.08) / 0.1) * clamp((0.75 - d) / 0.15)
        text(c, str, ax + R * 1.1, ay - R * 1.1 - d * s * 0.03, { size: s * 0.045, weight: 900, fam: 'round', color: '#FFFFFF', stroke: 'rgba(0,0,0,0.75)', sw: s * 0.007, align: 'left', a: ka })
      }
    }
  })
  // C-NEXT
]

export const ACCENT: MotionAssetDef[] = [...ACCENT_A, ...ACCENT_B, ...ACCENT_C]
