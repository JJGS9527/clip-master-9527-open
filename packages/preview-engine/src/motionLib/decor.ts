/**
 * 元件 · 装饰（dec-）：不讲内容、只负责「好看」的叠加层——金饰边框、彩纸、花瓣、取景框、彩旗、灯串、祥云、HUD……
 * 大多铺在画面边缘或飘过全屏，中间留给人物；少数带一行可选文字。
 * 粒子用 hash 定位（同一时刻画面恒定），不做逐粒子 shadowBlur；参数名避开外层通用控制。
 */
import type { MotionAssetDef } from '../motion'
import { E, HALO, P, TAU, clamp, dot, fillRR, fract, hash, lerp, lin, mixColor, motion, radial, rgba, setFont, shade, spring, star, strokeRR, text, type C, type M } from './kit'

/** 短边单位 */
const S = (m: M): number => Math.min(m.w, m.h)

/** 一张随风翻转的小纸片（矩形，按 flip 压扁模拟翻面） */
function flake(c: C, x: number, y: number, w: number, h: number, rot: number, flip: number, col: string): void {
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.scale(1, Math.max(0.08, Math.abs(flip)))
  c.fillStyle = flip < 0 ? shade(col, -0.25) : col
  c.fillRect(-w / 2, -h / 2, w, h)
  c.restore()
}

/** 花瓣路径（尖头 + 圆肚 + 小凹口） */
function petalPath(c: C, s: number): void {
  c.beginPath()
  c.moveTo(0, -s)
  c.bezierCurveTo(s * 0.75, -s * 0.6, s * 0.7, s * 0.55, s * 0.12, s * 0.95)
  c.lineTo(0, s * 0.78)
  c.lineTo(-s * 0.12, s * 0.95)
  c.bezierCurveTo(-s * 0.7, s * 0.55, -s * 0.75, -s * 0.6, 0, -s)
  c.closePath()
}

const DECOR_A: MotionAssetDef[] = [
  motion({
    id: 'dec-deco-corners',
    name: '装饰艺术金角框',
    cat: 'decor',
    sec: 6,
    build: 1.4,
    note: '盖茨比式的 Art Deco 金色角花：四个角各自「长」出双层直角金线，拐角处叠一组扇形放射弧和一枚菱形小钻，边的中点再各点一枚小菱形；画好后一粒高光沿着金线缓缓游走。婚礼、颁奖、晚宴、年会、高端品牌、复古电影感开场',
    params: [P.color('gold', '金色', '#D4AF37'), P.num('inset', '边距', 4, 1, 12, 0.5, '%'), P.flag('mid', '边中点缀', true)],
    draw(m) {
      const { c, w, h, t } = m
      const gold = m.col('gold', '#D4AF37')
      const s = S(m)
      const ins = s * clamp(m.n('inset', 4), 0, 30) * 0.01
      const k = m.k(0, 1.2, E.io3)
      if (k <= 0) return
      const L = s * 0.2
      const g = s * 0.012
      const lw = Math.max(2, s * 0.0036)
      const grad = lin(c, 0, 0, w, h, [mixColor(gold, '#FFFFFF', 0.45), gold, shade(gold, -0.3), mixColor(gold, '#FFFFFF', 0.3)])
      const corners: Array<[number, number, number, number]> = [
        [ins, ins, 1, 1],
        [w - ins, ins, -1, 1],
        [ins, h - ins, 1, -1],
        [w - ins, h - ins, -1, -1]
      ]
      c.save()
      c.strokeStyle = grad
      c.fillStyle = grad
      c.lineWidth = lw
      c.lineCap = 'square'
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = s * 0.006
      for (const [x, y, sx, sy] of corners) {
        const l = L * k
        c.beginPath()
        // 外层
        c.moveTo(x + sx * l, y)
        c.lineTo(x, y)
        c.lineTo(x, y + sy * l)
        // 内层（短一些）
        c.moveTo(x + sx * (g + l * 0.7), y + sy * g)
        c.lineTo(x + sx * g, y + sy * g)
        c.lineTo(x + sx * g, y + sy * (g + l * 0.7))
        c.stroke()
        // 扇形放射弧
        const ka = m.k(0.5, 0.8, E.out3)
        if (ka > 0) {
          const R = s * 0.05
          const a0 = sx > 0 ? (sy > 0 ? 0 : -Math.PI / 2) : sy > 0 ? Math.PI / 2 : Math.PI
          for (let j = 1; j <= 3; j++) {
            c.beginPath()
            c.arc(x + sx * g, y + sy * g, R * (j / 3) * ka, a0, a0 + Math.PI / 2)
            c.stroke()
          }
          for (let j = 1; j < 4; j++) {
            const a = a0 + (Math.PI / 2) * (j / 4)
            c.beginPath()
            c.moveTo(x + sx * g, y + sy * g)
            c.lineTo(x + sx * g + Math.cos(a) * R * ka, y + sy * g + Math.sin(a) * R * ka)
            c.stroke()
          }
          // 菱形小钻
          const dx = x + sx * (g + R * 1.25)
          const dy = y + sy * (g + R * 1.25)
          const d = s * 0.009 * ka
          c.beginPath()
          c.moveTo(dx, dy - d)
          c.lineTo(dx + d, dy)
          c.lineTo(dx, dy + d)
          c.lineTo(dx - d, dy)
          c.closePath()
          c.fill()
        }
      }
      if (m.b('mid')) {
        const km = m.k(0.9, 0.6, E.outBack)
        if (km > 0) {
          const d = s * 0.011 * km
          const pts: Array<[number, number]> = [
            [w / 2, ins],
            [w / 2, h - ins],
            [ins, h / 2],
            [w - ins, h / 2]
          ]
          for (const [px, py] of pts) {
            c.beginPath()
            c.moveTo(px, py - d)
            c.lineTo(px + d, py)
            c.lineTo(px, py + d)
            c.lineTo(px - d, py)
            c.closePath()
            c.fill()
            const ll = s * 0.05 * km
            const horiz = py === ins || py === h - ins
            c.beginPath()
            if (horiz) {
              c.moveTo(px - d * 1.8 - ll, py)
              c.lineTo(px - d * 1.8, py)
              c.moveTo(px + d * 1.8, py)
              c.lineTo(px + d * 1.8 + ll, py)
            } else {
              c.moveTo(px, py - d * 1.8 - ll)
              c.lineTo(px, py - d * 1.8)
              c.moveTo(px, py + d * 1.8)
              c.lineTo(px, py + d * 1.8 + ll)
            }
            c.stroke()
          }
        }
      }
      c.restore()
      // 游走高光：沿左上角外层金线来回
      const kg = m.k(1.3, 0.4, E.out2)
      if (kg > 0) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        corners.forEach(([x, y, sx, sy], i) => {
          const q = fract(t * 0.25 + i * 0.25)
          const along = q < 0.5 ? q * 2 : (1 - q) * 2
          const p = (along * 2 - 1) * L
          const gx = p < 0 ? x + sx * -p : x
          const gy = p < 0 ? y : y + sy * p
          const r = s * 0.03
          c.fillStyle = radial(c, gx, gy, 0, r, [rgba('#FFFFFF', 0.9 * kg), rgba(gold, 0.35 * kg), rgba(gold, 0)])
          c.fillRect(gx - r, gy - r, r * 2, r * 2)
        })
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-confetti',
    name: '彩纸飘落',
    cat: 'decor',
    sec: 6,
    build: 0.3,
    note: '庆祝彩纸：两种玩法——「礼炮」从画面底部两角各喷出一大把彩纸，冲到半空后翻转飘落；「飘落」则是彩纸从顶部源源不断地洒下来。每片纸边翻边飘（正反面明暗不同），夹着细长条和圆点亮片。获奖、生日、上线、粉丝里程碑、好消息官宣',
    params: [
      P.pick('mode', '玩法', 'burst', [
        ['burst', '礼炮双喷'],
        ['rain', '持续飘落']
      ]),
      P.num('count', '数量', 120, 30, 260, 10),
      P.color('c1', '颜色 1', '#F43F5E'),
      P.color('c2', '颜色 2', '#FBBF24'),
      P.color('c3', '颜色 3', '#22D3EE'),
      P.color('c4', '颜色 4', '#A78BFA')
    ],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const cols = [m.col('c1', '#F43F5E'), m.col('c2', '#FBBF24'), m.col('c3', '#22D3EE'), m.col('c4', '#A78BFA'), '#FFFFFF']
      const n = Math.round(clamp(m.n('count', 120), 10, 400))
      const burst = m.s('mode', 'burst') === 'burst'
      const g = h * 0.9
      for (let i = 0; i < n; i++) {
        const col = cols[Math.floor(hash(i, 5) * cols.length)]
        const kind = hash(i, 6)
        const sz = s * (0.012 + hash(i, 7) * 0.012)
        let x: number
        let y: number
        let life: number
        if (burst) {
          const side = i % 2 ? 1 : -1
          const t0 = hash(i, 8) * 0.25
          const dt = T - t0
          if (dt <= 0) continue
          const ang = -Math.PI / 2 - side * (0.12 + hash(i, 9) * 0.42)
          const v = h * (1.1 + hash(i, 10) * 0.9)
          // 先冲（受空气阻力）后飘：速度指数衰减，再叠一个缓慢下落
          const drag = 2.6
          const f = (1 - Math.exp(-drag * dt)) / drag
          const x0 = side < 0 ? w * 0.02 : w * 0.98
          x = x0 + Math.cos(ang) * v * f + Math.sin(dt * (2 + hash(i, 11) * 2) + i) * s * 0.03 * clamp(dt - 0.6)
          y = h * 1.02 + Math.sin(ang) * v * f + g * 0.12 * Math.max(0, dt - 0.4) * (0.6 + hash(i, 12) * 0.6)
          life = dt
          if (y > h * 1.1 && dt > 1) continue
        } else {
          const sp = 0.12 + hash(i, 13) * 0.12
          const q = fract(hash(i, 14) + T * sp)
          y = lerp(-h * 0.06, h * 1.06, q)
          x = w * hash(i, 15) + Math.sin(T * (1.2 + hash(i, 16)) + i) * s * 0.04
          life = T + hash(i, 17) * 9
          const kin = m.k(hash(i, 18) * 0.8, 0.3, E.lin)
          if (kin <= 0) continue
        }
        const rot = life * (2 + hash(i, 19) * 4) * (i % 3 ? 1 : -1) + i
        const flip = Math.cos(life * (5 + hash(i, 20) * 6) + i)
        if (kind < 0.62) flake(c, x, y, sz, sz * 0.6, rot, flip, col)
        else if (kind < 0.86) flake(c, x, y, sz * 0.32, sz * 1.6, rot, flip, col)
        else dot(c, x, y, sz * 0.32 * (0.6 + Math.abs(flip) * 0.4), col)
      }
    }
  }),
  motion({
    id: 'dec-petals',
    name: '樱花飘落',
    cat: 'decor',
    sec: 8,
    build: 0.4,
    note: '春天的樱花瓣：花瓣从右上方被风斜斜吹进画面，每片都在三维里慢慢翻转（时宽时窄、正面粉背面浅），一边打旋一边下落；近处几片更大、更快、略带虚化感，远处的小而慢，形成景深。可换成玫瑰红 / 金色做婚礼、颁奖。春日、恋爱、婚礼、毕业、温柔治愈系口播',
    params: [P.color('pc', '花瓣色', '#F9A8D4'), P.num('count', '数量', 46, 10, 120, 2), P.num('wind', '风力', 1, 0, 3, 0.1)],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const pc = m.col('pc', '#F9A8D4')
      const n = Math.round(clamp(m.n('count', 46), 4, 200))
      const wind = m.n('wind', 1)
      const ka = m.k(0, 0.8, E.out2)
      if (ka <= 0) return
      const light = mixColor(pc, '#FFFFFF', 0.55)
      for (let i = 0; i < n; i++) {
        const z = hash(i, 1)
        const depth = 0.45 + z * 0.9
        const sp = (0.07 + hash(i, 2) * 0.05) * depth
        const q = fract(hash(i, 3) + T * sp)
        const y = lerp(-h * 0.1, h * 1.1, q)
        const x = w * (hash(i, 4) * 1.3 - 0.05) - q * w * 0.35 * wind + Math.sin(T * (0.8 + hash(i, 5)) + i * 2) * s * 0.035
        const sz = s * 0.022 * depth * (0.8 + hash(i, 6) * 0.5)
        const rot = T * (0.6 + hash(i, 7)) * (i % 2 ? 1 : -1) + i
        const flip = Math.cos(T * (1.4 + hash(i, 8) * 1.6) + i)
        const edge = clamp(q * 8) * clamp((1 - q) * 6)
        c.save()
        c.globalAlpha *= ka * edge * (0.55 + z * 0.45)
        c.translate(x, y)
        c.rotate(rot)
        c.scale(Math.max(0.15, Math.abs(flip)), 1)
        petalPath(c, sz)
        c.fillStyle = flip > 0 ? lin(c, 0, -sz, 0, sz, [light, pc]) : light
        c.fill()
        // 中脉
        c.strokeStyle = rgba(shade(pc, -0.2), 0.35)
        c.lineWidth = Math.max(0.8, sz * 0.06)
        c.beginPath()
        c.moveTo(0, -sz * 0.6)
        c.lineTo(0, sz * 0.6)
        c.stroke()
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-rec',
    name: '录像取景框 REC',
    cat: 'decor',
    sec: 8,
    build: 0.8,
    note: '摄像机取景器界面叠层：四角白色取景括号从外往里收、中间一个细十字准星，左上角红点闪烁的「● REC」和不断走动的时间码，右上角电池格和画幅标识（4K · 60P），底部一条细刻度的音频电平在跳。vlog、拍摄花絮、探店实拍、「开机」、监控 / 偷拍感、复古 DV 风',
    params: [P.text('fmt', '画幅标识', '4K · 60P'), P.text('tc0', '起始时间码（秒）', '754'), P.flag('cross', '中心十字', true), P.color('ui', '界面色', '#FFFFFF')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const ui = m.col('ui', '#FFFFFF')
      const k = m.k(0, 0.7, E.out3)
      if (k <= 0) return
      const ins = s * 0.06 + (1 - k) * s * 0.05
      const L = s * 0.08
      const lw = Math.max(2, s * 0.004)
      c.save()
      c.globalAlpha *= k
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = s * 0.006
      c.strokeStyle = ui
      c.lineWidth = lw
      c.lineCap = 'round'
      c.beginPath()
      for (const [x, y, sx, sy] of [
        [ins, ins, 1, 1],
        [w - ins, ins, -1, 1],
        [ins, h - ins, 1, -1],
        [w - ins, h - ins, -1, -1]
      ] as Array<[number, number, number, number]>) {
        c.moveTo(x + sx * L, y)
        c.lineTo(x, y)
        c.lineTo(x, y + sy * L)
      }
      c.stroke()
      if (m.b('cross')) {
        const cl = s * 0.025
        c.lineWidth = Math.max(1.5, s * 0.0025)
        c.beginPath()
        c.moveTo(w / 2 - cl, h / 2)
        c.lineTo(w / 2 + cl, h / 2)
        c.moveTo(w / 2, h / 2 - cl)
        c.lineTo(w / 2, h / 2 + cl)
        c.stroke()
      }
      const fs = s * 0.042
      const ty = ins + L * 0.45
      const tx = ins + L * 0.35
      // REC
      if (Math.sin(t * 5) > -0.2) dot(c, tx + fs * 0.4, ty, fs * 0.36, '#FF3B30')
      text(c, 'REC', tx + fs * 1.1, ty, { size: fs, weight: 800, fam: 'mono', color: ui, align: 'left' })
      const sec0 = Number(m.s('tc0', '754')) || 0
      const tot = sec0 + T
      const hh = Math.floor(tot / 3600)
      const mm = Math.floor((tot % 3600) / 60)
      const ss = Math.floor(tot % 60)
      const ff = Math.floor((tot % 1) * 30)
      const p2 = (v: number): string => String(v).padStart(2, '0')
      text(c, `${p2(hh)}:${p2(mm)}:${p2(ss)}:${p2(ff)}`, tx + fs * 4.2, ty, { size: fs, weight: 700, fam: 'mono', color: ui, align: 'left' })
      // 电池 + 画幅
      const rx = w - ins - L * 0.35
      const bw = fs * 1.9
      const bh = fs * 0.9
      strokeRR(c, rx - bw, ty - bh / 2, bw, bh, bh * 0.18, ui, Math.max(1.5, s * 0.0024))
      fillRR(c, rx + s * 0.002, ty - bh * 0.22, fs * 0.14, bh * 0.44, 1, ui)
      for (let i = 0; i < 3; i++) fillRR(c, rx - bw + bh * 0.18 + i * (bw - bh * 0.36) / 3, ty - bh * 0.3, (bw - bh * 0.36) / 3 - bh * 0.1, bh * 0.6, 1, ui)
      if (m.s('fmt')) text(c, m.s('fmt'), rx - bw - fs * 0.6, ty, { size: fs * 0.9, weight: 700, fam: 'mono', color: ui, align: 'right' })
      // 音频电平
      const by = h - ins - L * 0.4
      const bx0 = ins + L * 0.35
      const segs = 16
      for (let ch = 0; ch < 2; ch++) {
        const lv = 0.45 + 0.35 * Math.abs(Math.sin(t * 7.3 + ch * 1.7)) * (0.6 + 0.4 * Math.sin(t * 2.1 + ch))
        for (let i = 0; i < segs; i++) {
          const on = i / segs < lv
          const col = i > segs * 0.82 ? '#FF3B30' : i > segs * 0.62 ? '#FACC15' : ui
          fillRR(c, bx0 + i * fs * 0.42, by - fs * 0.5 + ch * fs * 0.42, fs * 0.32, fs * 0.28, 1, on ? col : rgba(ui, 0.22))
        }
      }
      c.restore()
    }
  }),
  motion({
    id: 'dec-bunting',
    name: '派对彩旗串',
    cat: 'decor',
    sec: 6,
    build: 1.2,
    note: '派对三角彩旗：两串彩旗沿着下垂的绳子从两侧依次「翻」下来挂好（竖屏一串），每面小旗轮换颜色、带布纹斜条和一点阴影，挂好后随风轻轻前后摆动。可在旗面上逐字放一句话（如「HAPPY BIRTHDAY」）。生日、派对、开业、节日、儿童内容、「庆祝一下」',
    params: [P.text('text', '旗面文字（每面一个字，可空）', 'HAPPY DAY'), P.color('c1', '颜色 1', '#F43F5E'), P.color('c2', '颜色 2', '#FBBF24'), P.color('c3', '颜色 3', '#34D399'), P.color('c4', '颜色 4', '#60A5FA'), P.num('sag', '下垂', 1, 0.2, 2, 0.1)],
    draw(m) {
      const { c, w, h, t } = m
      const s = S(m)
      const cols = [m.col('c1', '#F43F5E'), m.col('c2', '#FBBF24'), m.col('c3', '#34D399'), m.col('c4', '#60A5FA')]
      const letters = Array.from(m.s('text').replace(/\s+/g, ''))
      const sag = m.n('sag', 1)
      const ropes: Array<[number, number, number, number]> = m.P
        ? [[-w * 0.02, h * 0.1, w * 1.02, h * 0.1]]
        : [
          [-w * 0.02, h * 0.04, w * 0.52, h * 0.1],
          [w * 0.48, h * 0.1, w * 1.02, h * 0.04]
        ]
      let li = 0
      ropes.forEach(([x0, y0, x1, y1], ri) => {
        const dip = s * 0.09 * sag
        const pt = (q: number): [number, number] => [lerp(x0, x1, q), lerp(y0, y1, q) + Math.sin(q * Math.PI) * dip]
        const kr = m.k(ri * 0.15, 0.6, E.out3)
        if (kr <= 0) return
        c.save()
        c.strokeStyle = 'rgba(255,255,255,0.85)'
        c.lineWidth = Math.max(1.5, s * 0.0025)
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = s * 0.004
        c.beginPath()
        for (let i = 0; i <= 30; i++) {
          const [x, y] = pt((i / 30) * kr)
          if (i === 0) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        c.stroke()
        c.restore()
        const len = Math.hypot(x1 - x0, y1 - y0)
        const fw = s * 0.07
        const n = Math.max(3, Math.floor(len / (fw * 1.15)))
        for (let i = 0; i < n; i++) {
          const q = (i + 0.5) / n
          const kf = m.k(0.3 + ri * 0.15 + q * 0.7, 0.45, E.outBack)
          if (kf <= 0) continue
          const [x, y] = pt(q)
          const [xa, ya] = pt(q - 0.01)
          const [xb, yb] = pt(q + 0.01)
          const ang = Math.atan2(yb - ya, xb - xa)
          const col = cols[(i + ri) % cols.length]
          const swing = Math.sin(t * 1.6 + i * 0.7 + ri) * 0.12
          c.save()
          c.translate(x, y)
          c.rotate(ang + swing * 0.3)
          c.scale(1, clamp(kf) * (0.88 + 0.12 * Math.cos(t * 1.6 + i * 0.7)))
          const fh = fw * 1.15
          c.shadowColor = 'rgba(0,0,0,0.3)'
          c.shadowBlur = s * 0.008
          c.shadowOffsetY = s * 0.004
          c.beginPath()
          c.moveTo(-fw / 2, 0)
          c.lineTo(fw / 2, 0)
          c.lineTo(0, fh)
          c.closePath()
          c.fillStyle = lin(c, -fw / 2, 0, fw / 2, fh, [mixColor(col, '#FFFFFF', 0.2), col, shade(col, -0.15)])
          c.fill()
          c.shadowColor = 'transparent'
          c.save()
          c.clip()
          c.strokeStyle = 'rgba(255,255,255,0.14)'
          c.lineWidth = fw * 0.06
          for (let sx = -fw; sx < fw; sx += fw * 0.18) {
            c.beginPath()
            c.moveTo(sx, 0)
            c.lineTo(sx + fh, fh)
            c.stroke()
          }
          c.restore()
          const ch = letters[li++]
          if (ch) text(c, ch, 0, fh * 0.36, { size: fw * 0.42, weight: 900, fam: 'round', color: '#FFFFFF', stroke: shade(col, -0.35), sw: fw * 0.05 })
          c.restore()
        }
      })
    }
  }),
  motion({
    id: 'dec-fairy-lights',
    name: '星星灯串',
    cat: 'decor',
    sec: 8,
    build: 1.0,
    note: '暖黄色的小灯串沿画面顶部垂成两三道弧线，一颗颗从左往右依次点亮，之后像真的灯串一样此起彼伏地呼吸闪烁，每颗灯有暖色光晕和玻璃泡高光。可切成彩色圣诞灯。圣诞、跨年、温馨夜晚、露营、卧室 vlog、氛围感口播',
    params: [
      P.pick('pal', '灯色', 'warm', [
        ['warm', '暖黄'],
        ['xmas', '彩色圣诞'],
        ['cool', '冷白']
      ]),
      P.num('rows', '灯串数', 2, 1, 3, 1),
      P.num('power', '亮度', 1, 0.3, 2, 0.1)
    ],
    draw(m) {
      const { c, w, h, t } = m
      const s = S(m)
      const pal = m.s('pal', 'warm')
      const rows = Math.round(clamp(m.n('rows', 2), 1, 3))
      const pw = m.n('power', 1)
      const xmas = ['#FF4D4D', '#FFD84D', '#4DFF88', '#4DB8FF', '#FF8AE2']
      const base = pal === 'cool' ? '#E0F2FE' : '#FFD27A'
      for (let r = 0; r < rows; r++) {
        const y0 = h * (0.02 + r * 0.06)
        const dip = s * (0.08 + r * 0.03)
        const segs = m.P ? 2 : 3
        const pt = (q: number): [number, number] => {
          const qq = fract(q * segs)
          return [w * (q * 1.04 - 0.02), y0 + Math.sin(qq * Math.PI) * dip]
        }
        const kw = m.k(r * 0.15, 0.5, E.out2)
        if (kw <= 0) continue
        c.save()
        c.globalAlpha *= kw
        c.strokeStyle = 'rgba(40,36,30,0.85)'
        c.lineWidth = Math.max(1.2, s * 0.002)
        c.beginPath()
        for (let i = 0; i <= 90; i++) {
          const [x, y] = pt(i / 90)
          if (i === 0) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        c.stroke()
        c.restore()
        const n = Math.round((m.P ? 14 : 24) - r * 2)
        c.save()
        c.globalCompositeOperation = 'lighter'
        for (let i = 0; i < n; i++) {
          const q = (i + 0.5) / n
          const on = m.k(0.2 + r * 0.15 + q * 1.0, 0.15, E.out2)
          if (on <= 0) continue
          const [x, y] = pt(q)
          const by = y + s * 0.012
          const col = pal === 'xmas' ? xmas[(i + r) % xmas.length] : base
          const br = on * pw * (0.65 + 0.35 * Math.sin(t * (1.5 + hash(i, r + 3) * 2) + i * 1.3))
          const R = s * 0.05
          c.fillStyle = radial(c, x, by, 0, R, [rgba(col, 0.5 * br), rgba(col, 0.12 * br), rgba(col, 0)])
          c.fillRect(x - R, by - R, R * 2, R * 2)
        }
        c.restore()
        // 灯泡本体 + 灯座
        for (let i = 0; i < n; i++) {
          const q = (i + 0.5) / n
          const on = m.k(0.2 + r * 0.15 + q * 1.0, 0.15, E.out2)
          const [x, y] = pt(q)
          const col = pal === 'xmas' ? xmas[(i + r) % xmas.length] : base
          fillRR(c, x - s * 0.004, y - s * 0.002, s * 0.008, s * 0.007, 1, '#2A2620')
          const by = y + s * 0.012
          c.fillStyle = on > 0 ? mixColor(col, '#FFFFFF', 0.45 * on) : 'rgba(120,110,90,0.6)'
          c.beginPath()
          c.ellipse(x, by, s * 0.007, s * 0.011, 0, 0, TAU)
          c.fill()
          dot(c, x - s * 0.0025, by - s * 0.004, s * 0.0022, 'rgba(255,255,255,0.8)')
        }
      }
    }
  }),
  motion({
    id: 'dec-lanterns',
    name: '红灯笼摇曳',
    cat: 'decor',
    sec: 8,
    build: 1.0,
    note: '画面上方左右各垂下一串大红灯笼（竖屏可两三只），从画外荡进来后像挂在屋檐下一样轻轻摇摆：灯笼有竖向骨架纹、金色上下盖、内部透出的暖光和随摆动飘动的金黄流苏，灯笼正面可写一个字（福 / 春 / 囍）。春节、元宵、中秋、国潮、年货节、拜年口播',
    params: [P.text('text', '灯笼字（每只一个，可空）', '福福'), P.color('red', '灯笼色', '#E11D2A'), P.color('gold', '金色', '#F6C445'), P.num('size', '大小', 100, 50, 160, 5, '%')],
    draw(m) {
      const { c, w, h, t } = m
      const s = S(m)
      const red = m.col('red', '#E11D2A')
      const gold = m.col('gold', '#F6C445')
      const chs = Array.from(m.s('text').replace(/\s+/g, ''))
      const R = s * 0.085 * clamp(m.n('size', 100) / 100, 0.3, 2)
      const spots: Array<[number, number, number]> = m.P
        ? [
          [0.18, 0.1, 0],
          [0.82, 0.1, 1]
        ]
        : [
          [0.1, 0.12, 0],
          [0.22, 0.06, 2],
          [0.9, 0.12, 1],
          [0.78, 0.06, 3]
        ]
      spots.forEach(([fx, rope, i], j) => {
        const k = m.k(j * 0.12, 0.9, E.out3)
        if (k <= 0) return
        const ax = w * fx
        const L = h * rope + R * 0.4
        // 进场：从上往下荡进来，之后小幅摆
        const amp = 0.06 + (1 - k) * 0.4
        const ang = Math.sin(t * (1.1 + hash(i, 1) * 0.3) + i * 1.7) * amp * (i % 2 ? -1 : 1)
        c.save()
        c.translate(ax, -R * 3 * (1 - k))
        c.rotate(ang)
        c.strokeStyle = shade(gold, -0.35)
        c.lineWidth = Math.max(1.5, s * 0.0028)
        c.beginPath()
        c.moveTo(0, 0)
        c.lineTo(0, L)
        c.stroke()
        c.translate(0, L + R * 0.95)
        // 灯笼体：外暖光
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = radial(c, 0, 0, 0, R * 2, [rgba('#FF7A3D', 0.35), rgba('#FF4D2E', 0.1), rgba('#FF4D2E', 0)])
        c.fillRect(-R * 2, -R * 2, R * 4, R * 4)
        c.restore()
        const bw = R * 1.05
        const bh = R * 0.88
        c.fillStyle = radial(c, -bw * 0.15, -bh * 0.1, R * 0.1, R * 1.1, [mixColor(red, '#FFD08A', 0.5), red, shade(red, -0.45)])
        c.beginPath()
        c.ellipse(0, 0, bw, bh, 0, 0, TAU)
        c.fill()
        // 骨架纹
        c.save()
        c.beginPath()
        c.ellipse(0, 0, bw, bh, 0, 0, TAU)
        c.clip()
        c.strokeStyle = rgba(shade(red, -0.5), 0.55)
        c.lineWidth = Math.max(1, R * 0.03)
        for (let q = -3; q <= 3; q++) {
          c.beginPath()
          c.ellipse(0, 0, Math.abs(q) / 3.2 * bw + 0.01, bh, 0, 0, TAU)
          c.stroke()
        }
        c.restore()
        // 上下金盖
        const capW = bw * 0.62
        const capH = R * 0.18
        fillRR(c, -capW / 2, -bh - capH * 0.6, capW, capH, capH * 0.3, lin(c, -capW / 2, 0, capW / 2, 0, [shade(gold, -0.25), mixColor(gold, '#FFFFFF', 0.35), shade(gold, -0.25)]))
        fillRR(c, -capW / 2, bh - capH * 0.4, capW, capH, capH * 0.3, lin(c, -capW / 2, 0, capW / 2, 0, [shade(gold, -0.25), mixColor(gold, '#FFFFFF', 0.35), shade(gold, -0.25)]))
        // 字
        const ch = chs[j]
        if (ch) text(c, ch, 0, R * 0.04, { size: R * 0.9, weight: 900, fam: 'kai', color: gold, stroke: shade(red, -0.5), sw: R * 0.04 })
        // 流苏：跟着摆角反向飘
        c.save()
        c.translate(0, bh + capH * 0.6)
        c.rotate(-ang * 0.8)
        fillRR(c, -R * 0.08, 0, R * 0.16, R * 0.14, R * 0.04, gold)
        c.strokeStyle = gold
        c.lineWidth = Math.max(1, R * 0.028)
        c.beginPath()
        for (let q = -4; q <= 4; q++) {
          const x0 = q * R * 0.035
          c.moveTo(x0, R * 0.12)
          c.quadraticCurveTo(x0 + Math.sin(t * 2 + q) * R * 0.04, R * 0.4, x0 * 1.6 + Math.sin(t * 2.2 + q) * R * 0.06, R * 0.75)
        }
        c.stroke()
        c.restore()
        c.restore()
      })
    }
  }),
  motion({
    id: 'dec-xiangyun',
    name: '祥云缭绕',
    cat: 'decor',
    sec: 8,
    build: 1.0,
    note: '中式传统祥云纹：几朵由卷曲涡纹组成的金色 / 白色祥云从画面左右两侧缓缓飘入，停在四角附近慢慢左右浮动，云朵带金色涡卷线条和底边拖尾，飘入时逐渐显形。国风、传统节日、文化 / 历史科普、茶道、古风口播、品牌国潮海报',
    params: [P.color('fill', '云色', '#F8E7B8'), P.color('line', '线色', '#C8962E'), P.num('size', '大小', 100, 50, 160, 5, '%')],
    draw(m) {
      const { c, w, h, t } = m
      const s = S(m)
      const fill = m.col('fill', '#F8E7B8')
      const line = m.col('line', '#C8962E')
      const SZ = s * 0.16 * clamp(m.n('size', 100) / 100, 0.3, 2)
      // 一朵祥云：三四个圆形涡卷 + 底部拖尾
      const cloud = (cx: number, cy: number, sc: number, flip: number, a: number): void => {
        const R = SZ * sc
        const lobes: Array<[number, number, number]> = [
          [-0.55, 0.05, 0.36],
          [-0.1, -0.22, 0.46],
          [0.42, -0.02, 0.38],
          [0.85, 0.18, 0.24]
        ]
        c.save()
        c.translate(cx, cy)
        c.scale(flip, 1)
        c.globalAlpha *= a
        c.shadowColor = 'rgba(0,0,0,0.25)'
        c.shadowBlur = R * 0.06
        c.beginPath()
        for (const [x, y, r] of lobes) {
          c.moveTo(x * R + r * R, y * R)
          c.arc(x * R, y * R, r * R, 0, TAU)
        }
        c.rect(-0.9 * R, 0.05 * R, 1.9 * R, 0.32 * R)
        c.fillStyle = lin(c, 0, -R * 0.6, 0, R * 0.4, [mixColor(fill, '#FFFFFF', 0.4), fill])
        c.fill()
        c.shadowColor = 'transparent'
        // 涡卷
        c.strokeStyle = line
        c.lineWidth = Math.max(1.5, R * 0.035)
        c.lineCap = 'round'
        for (const [x, y, r] of lobes) {
          c.beginPath()
          for (let i = 0; i <= 40; i++) {
            const q = i / 40
            const ang = -Math.PI / 2 + q * TAU * 1.25
            const rr = r * R * (0.85 - q * 0.62)
            const px = x * R + Math.cos(ang) * rr
            const py = y * R + Math.sin(ang) * rr
            if (i === 0) c.moveTo(px, py)
            else c.lineTo(px, py)
          }
          c.stroke()
        }
        // 底边拖尾
        c.beginPath()
        c.moveTo(-0.9 * R, 0.37 * R)
        c.bezierCurveTo(-0.2 * R, 0.37 * R, 0.6 * R, 0.37 * R, 1.25 * R, 0.25 * R)
        c.stroke()
        c.restore()
      }
      const spots: Array<[number, number, number, number]> = m.P
        ? [
          [0.12, 0.16, 0.8, 1],
          [0.88, 0.26, 0.6, -1],
          [0.86, 0.84, 0.75, -1],
          [0.14, 0.9, 0.55, 1]
        ]
        : [
          [0.1, 0.16, 1, 1],
          [0.24, 0.08, 0.6, 1],
          [0.9, 0.86, 1, -1],
          [0.76, 0.92, 0.6, -1]
        ]
      spots.forEach(([fx, fy, sc, fl], i) => {
        const k = m.k(i * 0.15, 1.0, E.out3)
        if (k <= 0) return
        const from = fx < 0.5 ? -1 : 1
        const x = w * fx + from * (1 - k) * w * 0.3 + Math.sin(t * 0.5 + i * 1.3) * s * 0.012
        const y = h * fy + Math.cos(t * 0.4 + i) * s * 0.006
        cloud(x, y, sc, fl, k)
      })
    }
  }),
  motion({
    id: 'dec-hud',
    name: '科技 HUD 界面',
    cat: 'decor',
    sec: 8,
    build: 1.2,
    note: '科幻片里的抬头显示叠层：四角是带缺口的折角框，顶部中间一条会滚动的方位刻度尺（带数字和中央指针），左右两边各一条竖向刻度，角落里几行等宽小字（坐标、SYS ONLINE、信号强度）一行行打出来，右下角一个小雷达扫描圆。科技、AI、数码评测、游戏、未来感、赛博朋克口播',
    params: [P.color('ui', '界面色', '#22D3EE'), P.text('tag', '角标文字', 'SYS ONLINE'), P.flag('radar', '右下雷达', true)],
    draw(m) {
      const { c, w, h, t } = m
      const s = S(m)
      const ui = m.col('ui', '#22D3EE')
      const k = m.k(0, 0.8, E.out3)
      if (k <= 0) return
      const ins = s * 0.05
      const lw = Math.max(1.5, s * 0.0026)
      c.save()
      c.globalAlpha *= k
      c.strokeStyle = ui
      c.fillStyle = ui
      c.lineWidth = lw
      c.shadowColor = rgba(ui, 0.6)
      c.shadowBlur = s * 0.006
      // 折角框
      const L = s * 0.1
      const ch = s * 0.02
      for (const [x, y, sx, sy] of [
        [ins, ins, 1, 1],
        [w - ins, ins, -1, 1],
        [ins, h - ins, 1, -1],
        [w - ins, h - ins, -1, -1]
      ] as Array<[number, number, number, number]>) {
        c.beginPath()
        c.moveTo(x + sx * L * k, y)
        c.lineTo(x + sx * ch, y)
        c.lineTo(x, y + sy * ch)
        c.lineTo(x, y + sy * L * k)
        c.stroke()
        fillRR(c, x + sx * (L * k + s * 0.006) - (sx < 0 ? s * 0.012 : 0), y - lw, s * 0.012, lw * 2, 0, ui)
      }
      // 顶部方位刻度（随时间滚动）
      const kt = m.k(0.3, 0.6, E.out3)
      if (kt > 0) {
        const tw = Math.min(w * 0.5, s * 0.8) * kt
        const tx0 = w / 2 - tw / 2
        const ty = ins + s * 0.02
        const step = s * 0.018
        const off = (t * s * 0.03) % (step * 5)
        c.save()
        c.beginPath()
        c.rect(tx0, ty - s * 0.03, tw, s * 0.08)
        c.clip()
        for (let x = tx0 - step * 5 + off; x < tx0 + tw + step * 5; x += step) {
          const idx = Math.round((x - off) / step)
          const major = idx % 5 === 0
          const fade = 1 - Math.abs((x - w / 2) / (tw / 2))
          c.globalAlpha = k * clamp(fade * 1.4)
          c.fillRect(x, ty, lw, major ? s * 0.022 : s * 0.011)
          if (major) text(c, String(((idx * 5) % 360 + 360) % 360).padStart(3, '0'), x, ty + s * 0.038, { size: s * 0.014, weight: 700, fam: 'mono', color: ui })
        }
        c.restore()
        c.beginPath()
        c.moveTo(w / 2, ty + s * 0.028)
        c.lineTo(w / 2 - s * 0.008, ty + s * 0.042)
        c.lineTo(w / 2 + s * 0.008, ty + s * 0.042)
        c.closePath()
        c.fill()
      }
      // 左右竖刻度
      const kv = m.k(0.45, 0.6, E.out3)
      if (kv > 0) {
        const vh = h * 0.36 * kv
        for (const sx of [1, -1]) {
          const x = sx > 0 ? ins + s * 0.012 : w - ins - s * 0.012
          for (let i = 0; i <= 20; i++) {
            const y = h / 2 - vh / 2 + (vh * i) / 20
            const len = i % 5 === 0 ? s * 0.02 : s * 0.009
            c.fillRect(sx > 0 ? x : x - len, y, len, lw * 0.8)
          }
        }
      }
      c.restore()
      // 角落小字
      const fs = s * 0.022
      const lines = [m.s('tag'), `LAT 31.2304  LNG 121.4737`, `SIGNAL 98%  LINK OK`, `T+${t.toFixed(2)}s`]
      lines.forEach((l, i) => {
        const kl = m.k(0.6 + i * 0.18, 0.3, E.lin)
        if (kl <= 0 || !l) return
        const s2 = Array.from(l).slice(0, Math.ceil(Array.from(l).length * kl)).join('')
        text(c, s2, ins + s * 0.03, h - ins - s * 0.04 - (lines.length - 1 - i) * fs * 1.6, { size: fs, weight: 700, fam: 'mono', color: ui, align: 'left', a: k * (i === 0 ? 1 : 0.8) })
      })
      // 雷达
      if (m.b('radar')) {
        const kr = m.k(0.8, 0.6, E.outBack)
        if (kr > 0) {
          const R = s * 0.07 * kr
          const rx = w - ins - s * 0.03 - R
          const ry = h - ins - s * 0.03 - R
          c.save()
          c.globalAlpha *= k
          c.strokeStyle = rgba(ui, 0.7)
          c.lineWidth = Math.max(1, lw * 0.7)
          for (const q of [1, 0.66, 0.33]) {
            c.beginPath()
            c.arc(rx, ry, R * q, 0, TAU)
            c.stroke()
          }
          c.beginPath()
          c.moveTo(rx - R, ry)
          c.lineTo(rx + R, ry)
          c.moveTo(rx, ry - R)
          c.lineTo(rx, ry + R)
          c.stroke()
          const a = t * 2.2
          c.globalCompositeOperation = 'lighter'
          for (let j = 0; j < 10; j++) {
            c.fillStyle = rgba(ui, 0.28 * (1 - j / 10))
            c.beginPath()
            c.moveTo(rx, ry)
            c.arc(rx, ry, R, a - (j + 1) * 0.08, a - j * 0.08)
            c.closePath()
            c.fill()
          }
          // 扫过之后亮起、慢慢熄灭的目标点
          for (const [ba, br] of [
            [1.2, 0.55],
            [3.9, 0.78]
          ] as Array<[number, number]>) {
            const d = fract((a - ba) / TAU)
            dot(c, rx + Math.cos(ba) * R * br, ry + Math.sin(ba) * R * br, R * 0.07, rgba(ui, clamp(1 - d * 2.5)))
          }
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'dec-orbit',
    name: '轨道环绕',
    cat: 'decor',
    sec: 8,
    build: 1.2,
    note: '围着画面中的人物（或你指定的点）转的科技轨道：三条不同倾角的发光椭圆轨道依次画出，轨道上各有一颗带拖尾的发光小球匀速公转，外圈再套一圈缓慢反转的虚线环。人物介绍、AI / 科技主题、「我的宇宙」、星球 / 原子科普、自我介绍开场',
    params: [P.num('ox', '中心 横向', 0.5, 0, 1, 0.01), P.num('oy', '中心 纵向', 0.42, 0, 1, 0.01), P.num('size', '大小', 100, 40, 180, 5, '%'), P.color('c1', '主色', '#60A5FA'), P.color('c2', '副色', '#F472B6')],
    draw(m) {
      const { c, w, h, t } = m
      const s = S(m)
      const cx = w * m.n('ox', 0.5)
      const cy = h * m.n('oy', 0.42)
      const R = s * 0.38 * clamp(m.n('size', 100) / 100, 0.2, 3)
      const c1 = m.col('c1', '#60A5FA')
      const c2 = m.col('c2', '#F472B6')
      const orbits: Array<[number, number, number, string, number]> = [
        [1, 0.28, -0.25, c1, 0.5],
        [0.82, 0.24, 0.35, c2, -0.7],
        [1.12, 0.2, 0.05, mixColor(c1, '#FFFFFF', 0.4), 0.35]
      ]
      orbits.forEach(([rs, ry, tilt, col, sp], i) => {
        const k = m.k(i * 0.2, 0.9, E.io3)
        if (k <= 0) return
        const rx = R * rs
        const rY = R * rs * ry
        c.save()
        c.translate(cx, cy)
        c.rotate(tilt)
        c.strokeStyle = rgba(col, 0.75)
        c.lineWidth = Math.max(1.5, s * 0.0028)
        c.shadowColor = rgba(col, 0.8)
        c.shadowBlur = s * 0.008
        c.beginPath()
        c.ellipse(0, 0, rx, rY, 0, -Math.PI / 2, -Math.PI / 2 + TAU * k)
        c.stroke()
        c.shadowColor = 'transparent'
        // 小球 + 拖尾
        const kb = m.k(0.6 + i * 0.2, 0.4, E.out2)
        if (kb > 0) {
          const a = t * sp * 2 + i * 2
          c.save()
          c.globalCompositeOperation = 'lighter'
          for (let j = 0; j < 14; j++) {
            const aa = a - j * 0.05 * Math.sign(sp)
            dot(c, Math.cos(aa) * rx, Math.sin(aa) * rY, s * (0.01 - j * 0.0006), rgba(col, kb * 0.5 * (1 - j / 14)))
          }
          c.restore()
          const bx = Math.cos(a) * rx
          const by = Math.sin(a) * rY
          dot(c, bx, by, s * 0.012 * kb, '#FFFFFF')
          c.fillStyle = radial(c, bx, by, 0, s * 0.04, [rgba(col, 0.6 * kb), rgba(col, 0)])
          c.fillRect(bx - s * 0.04, by - s * 0.04, s * 0.08, s * 0.08)
        }
        c.restore()
      })
      // 外圈虚线
      const kd = m.k(0.8, 0.8, E.out3)
      if (kd > 0) {
        c.save()
        c.translate(cx, cy)
        c.rotate(-t * 0.15)
        c.setLineDash([s * 0.01, s * 0.016])
        c.strokeStyle = rgba('#FFFFFF', 0.45 * kd)
        c.lineWidth = Math.max(1, s * 0.002)
        c.beginPath()
        c.arc(0, 0, R * 1.25 * lerp(0.9, 1, kd), 0, TAU)
        c.stroke()
        c.restore()
      }
    }
  }),
  // A-NEXT
]

const DECOR_B: MotionAssetDef[] = [
  motion({
    id: 'dec-film-edge',
    name: '胶片齿孔边',
    cat: 'decor',
    sec: 8,
    build: 0.6,
    note: '把画面变成一格电影胶片：左右两侧（竖屏为上下）滑入黑色片边，片边上一排圆角齿孔匀速滚动，印着橙黄色的片号和「CM 400」式字样，整格画面带极轻微的上下抖动和零星灰尘划痕。复古、回忆、胶片 vlog、纪录片、「那年夏天」',
    params: [P.text('mark', '片边字样', 'CM 400 · 5063'), P.num('rate', '滚动速度', 1, 0, 3, 0.1), P.flag('dust', '灰尘划痕', true)],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const k = m.k(0, 0.6, E.out3)
      if (k <= 0) return
      const V = m.P
      const bw = s * 0.075
      const jit = Math.sin(t * 23) * s * 0.0012 + (hash(Math.floor(t * 12), 3) - 0.5) * s * 0.0015
      const rate = m.n('rate', 1)
      const hp = bw * 0.42
      const step = hp * 1.75
      const off = (T * s * 0.18 * rate) % step
      const len = V ? w : h
      const edgeCol = 'rgba(251,191,36,0.85)'
      for (const side of [0, 1]) {
        c.save()
        if (V) {
          // 竖屏：片边在上下，沿 x 滚动
          c.translate(0, side ? h - bw * k : -bw * (1 - k))
        } else {
          c.translate(side ? w - bw * k : -bw * (1 - k), 0)
        }
        c.translate(0, jit)
        c.fillStyle = '#0E0E10'
        if (V) c.fillRect(-2, 0, w + 4, bw)
        else c.fillRect(0, -s * 0.02, bw, h + s * 0.04)
        for (let p = -step + off; p < len + step; p += step) {
          if (V) fillRR(c, p, bw * 0.29, hp * 0.8, hp, hp * 0.2, 'rgba(236,232,222,0.92)')
          else fillRR(c, bw * 0.29, p, hp, hp * 0.8, hp * 0.2, 'rgba(236,232,222,0.92)')
        }
        // 片号 / 字样（沿片边）
        c.save()
        if (V) c.translate(0, side ? bw * 0.12 : bw * 0.88)
        else {
          c.translate(side ? bw * 0.12 : bw * 0.88, 0)
          c.rotate(Math.PI / 2)
        }
        const fs = bw * 0.16
        const per = len / 3
        for (let i = -1; i < 4; i++) {
          const p = i * per + ((T * s * 0.18 * rate) % per)
          text(c, `${(i + 24 + Math.floor((T * s * 0.18 * rate) / per)) % 36}A`, p, 0, { size: fs, weight: 700, fam: 'mono', color: edgeCol, align: 'left' })
          if (m.s('mark') && i % 2 === 0) text(c, m.s('mark'), p + per * 0.45, 0, { size: fs, weight: 700, fam: 'mono', color: edgeCol, align: 'left' })
        }
        c.restore()
        c.restore()
      }
      if (m.b('dust')) {
        const fr = Math.floor(t * 12)
        c.save()
        c.globalAlpha *= k
        for (let i = 0; i < 5; i++) {
          if (hash(fr, i + 10) < 0.55) continue
          const x = w * hash(fr, i + 20)
          const y = h * hash(fr, i + 30)
          dot(c, x, y, s * (0.0012 + hash(fr, i + 40) * 0.002), 'rgba(255,255,255,0.55)')
        }
        if (hash(fr, 50) > 0.7) {
          const x = w * hash(fr, 51)
          c.fillStyle = 'rgba(255,255,255,0.18)'
          c.fillRect(x, 0, Math.max(1, s * 0.0012), h)
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-lace',
    name: '蕾丝花边',
    cat: 'decor',
    sec: 6,
    build: 1.2,
    note: '画面上下两条白色蕾丝花边从中间向两侧展开：外缘是一排扇贝弧，弧里镂着小圆孔和花瓣纹，内侧一道细缎带边和一排小珍珠点，整体半透明、带柔和投影。婚礼、甜美系、少女感 vlog、下午茶、母亲节、手作 / 烘焙',
    params: [P.color('lace', '花边色', '#FFFFFF'), P.num('size', '花边高度', 100, 50, 180, 5, '%'), P.flag('top', '顶部', true), P.flag('bottom', '底部', true)],
    draw(m) {
      const { c, w, h } = m
      const s = S(m)
      const lace = m.col('lace', '#FFFFFF')
      const H = s * 0.07 * clamp(m.n('size', 100) / 100, 0.3, 3)
      const k = m.k(0, 1.0, E.io3)
      if (k <= 0) return
      const R = H * 0.42
      const n = Math.ceil(w / (R * 2)) + 1
      const band = (flipY: boolean): void => {
        c.save()
        if (flipY) {
          c.translate(0, h)
          c.scale(1, -1)
        }
        // 展开遮罩：从中间向两边
        c.beginPath()
        c.rect(w / 2 - (w / 2) * k - R, 0, w * k + R * 2, H * 1.6)
        c.clip()
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = s * 0.008
        c.shadowOffsetY = s * 0.003
        const p = new Path2D()
        p.rect(-R, 0, w + R * 2, H * 0.55)
        for (let i = 0; i < n; i++) {
          const x = i * R * 2
          p.moveTo(x + R * 2, H * 0.55)
          p.arc(x + R, H * 0.55, R, 0, Math.PI)
        }
        c.fillStyle = rgba(lace, 0.9)
        c.fill(p)
        c.shadowColor = 'transparent'
        // 镂空：用深一点的半透明点模拟孔（不擦除底层）
        c.fillStyle = 'rgba(0,0,0,0.28)'
        const holes = new Path2D()
        for (let i = 0; i < n; i++) {
          const x = i * R * 2 + R
          const y = H * 0.62
          holes.moveTo(x + R * 0.22, y)
          holes.arc(x, y, R * 0.22, 0, TAU)
          for (let j = 0; j < 5; j++) {
            const a = (j / 5) * Math.PI + Math.PI * 0.1
            const hx = x + Math.cos(a) * R * 0.62
            const hy = y + Math.sin(a) * R * 0.62
            holes.moveTo(hx + R * 0.09, hy)
            holes.arc(hx, hy, R * 0.09, 0, TAU)
          }
        }
        c.fill(holes)
        // 缎带细边 + 珍珠
        c.fillStyle = rgba(shade(lace, -0.12), 0.95)
        c.fillRect(-R, H * 0.2, w + R * 2, H * 0.08)
        const pearls = new Path2D()
        for (let x = R * 0.5; x < w; x += R * 0.7) {
          pearls.moveTo(x + H * 0.045, H * 0.42)
          pearls.arc(x, H * 0.42, H * 0.045, 0, TAU)
        }
        c.fillStyle = '#FFFFFF'
        c.fill(pearls)
        c.restore()
      }
      if (m.b('top')) band(false)
      if (m.b('bottom')) band(true)
    }
  }),
  motion({
    id: 'dec-doodles',
    name: '手绘涂鸦点缀',
    cat: 'decor',
    sec: 6,
    build: 1.6,
    note: '像在画面边缘用马克笔随手画的小涂鸦：五角星、小爱心、螺旋圈、波浪线、三道「闪光」短线、小皇冠，一个接一个被「画」出来（按笔画顺序描出），画完后各自轻轻晃动。线条有手抖感、粗细一致的圆头笔触。可爱 vlog、学生党、手账风、日常分享、萌宠',
    params: [P.color('ink', '笔色', '#FFFFFF'), P.color('ink2', '点缀色', '#FDE047'), P.num('lw', '笔触粗细', 100, 50, 200, 5, '%')],
    draw(m) {
      const { c, w, h, t } = m
      const s = S(m)
      const ink = m.col('ink', '#FFFFFF')
      const ink2 = m.col('ink2', '#FDE047')
      const lw = Math.max(2, s * 0.006 * clamp(m.n('lw', 100) / 100, 0.3, 3))
      // 每个涂鸦是一组归一化折线（-1..1），按长度比例描出
      const shapes: Array<{ pts: Array<Array<[number, number]>>; col: string }> = [
        { pts: [Array.from({ length: 11 }, (_, i) => { const a = -Math.PI / 2 + (i * TAU * 2) / 5; return [Math.cos(a), Math.sin(a)] as [number, number] })], col: ink2 },
        { pts: [Array.from({ length: 30 }, (_, i) => { const q = (i / 29) * TAU; return [0.9 * Math.pow(Math.sin(q), 3), -(0.8 * Math.cos(q) - 0.3 * Math.cos(2 * q) - 0.12 * Math.cos(3 * q) - 0.05 * Math.cos(4 * q))] as [number, number] })], col: ink },
        { pts: [Array.from({ length: 40 }, (_, i) => { const q = i / 39; const a = q * TAU * 2.2; return [Math.cos(a) * q, Math.sin(a) * q] as [number, number] })], col: ink },
        { pts: [Array.from({ length: 30 }, (_, i) => { const q = i / 29; return [q * 2 - 1, Math.sin(q * TAU * 2) * 0.3] as [number, number] })], col: ink2 },
        { pts: [[[-0.2, -0.3], [-0.9, -0.9]], [[0.2, -0.4], [0.3, -1]], [[0.4, -0.1], [1, -0.5]]], col: ink2 },
        { pts: [[[-1, 0.5], [-0.8, -0.5], [-0.35, 0.05], [0, -0.8], [0.35, 0.05], [0.8, -0.5], [1, 0.5], [-1, 0.5]]], col: ink }
      ]
      const spots: Array<[number, number, number]> = m.P
        ? [
          [0.15, 0.12, 0.05],
          [0.86, 0.2, 0.045],
          [0.12, 0.62, 0.05],
          [0.82, 0.72, 0.07],
          [0.2, 0.86, 0.045],
          [0.84, 0.07, 0.045]
        ]
        : [
          [0.08, 0.16, 0.05],
          [0.92, 0.22, 0.045],
          [0.07, 0.72, 0.05],
          [0.88, 0.8, 0.08],
          [0.18, 0.86, 0.045],
          [0.8, 0.1, 0.05]
        ]
      shapes.forEach((sh, i) => {
        const [fx, fy, sz] = spots[i]
        const k = m.k(0.1 + i * 0.22, 0.55, E.io2)
        if (k <= 0) return
        const R = s * sz
        const wob = Math.sin(t * 2 + i * 1.7) * 0.08
        c.save()
        c.translate(w * fx, h * fy)
        c.rotate(wob + (hash(i, 2) - 0.5) * 0.4)
        c.strokeStyle = sh.col
        c.lineWidth = lw
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = s * 0.004
        // 总长按段数平均分配
        const segs = sh.pts.length
        sh.pts.forEach((line, j) => {
          const kk = clamp(k * segs - j)
          if (kk <= 0) return
          const n = line.length - 1
          const upto = kk * n
          // 手抖：每个顶点一份稳定的偏移
          const jit = (p: number): [number, number] => [(line[p][0] + (hash(p, i * 7 + j) - 0.5) * 0.05) * R, (line[p][1] + (hash(p, i * 7 + j + 3) - 0.5) * 0.05) * R]
          const full = Math.floor(upto)
          c.beginPath()
          for (let p = 0; p <= full; p++) {
            const [x, y] = jit(p)
            if (p === 0) c.moveTo(x, y)
            else c.lineTo(x, y)
          }
          const f = upto - full
          if (f > 0 && full < n) {
            const [x0, y0] = jit(full)
            const [x1, y1] = jit(full + 1)
            c.lineTo(lerp(x0, x1, f), lerp(y0, y1, f))
          }
          c.stroke()
        })
        c.restore()
      })
    }
  }),
  motion({
    id: 'dec-memphis',
    name: '孟菲斯几何',
    cat: 'decor',
    sec: 6,
    build: 1.2,
    note: '80 年代孟菲斯风格的撞色几何小件在画面四周依次弹出：粗描边的半圆、点阵三角、锯齿线、波浪线、空心圆环、小十字和实心方块，每件颜色明快且带黑色硬投影，弹出后各自慢慢旋转 / 漂浮。潮流、设计感、年轻化品牌、活动预告、音乐 / 综艺、街头风',
    params: [P.color('c1', '颜色 1', '#FF5C8A'), P.color('c2', '颜色 2', '#FFD23F'), P.color('c3', '颜色 3', '#3EC1D3'), P.color('c4', '颜色 4', '#7B61FF')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const cols = [m.col('c1', '#FF5C8A'), m.col('c2', '#FFD23F'), m.col('c3', '#3EC1D3'), m.col('c4', '#7B61FF')]
      const lw = Math.max(2, s * 0.006)
      const spots: Array<[number, number]> = m.P
        ? [
          [0.12, 0.1],
          [0.88, 0.14],
          [0.08, 0.42],
          [0.92, 0.5],
          [0.14, 0.8],
          [0.86, 0.86],
          [0.5, 0.06]
        ]
        : [
          [0.07, 0.14],
          [0.93, 0.18],
          [0.05, 0.55],
          [0.95, 0.6],
          [0.12, 0.88],
          [0.88, 0.88],
          [0.5, 0.08]
        ]
      spots.forEach(([fx, fy], i) => {
        const dt = T - (0.05 + i * 0.12)
        if (dt <= 0) return
        const sp = spring(dt, 12, 0.45)
        const R = s * 0.045
        const col = cols[i % cols.length]
        const x = w * fx + Math.sin(t * 0.8 + i) * s * 0.006
        const y = h * fy + Math.cos(t * 0.7 + i * 1.3) * s * 0.006
        const rot = t * (i % 2 ? 0.3 : -0.25) + i
        const draw = (dx: number, dy: number, fillC: string, strokeC: string): void => {
          c.save()
          c.translate(x + dx, y + dy)
          c.rotate(rot)
          c.scale(sp, sp)
          c.lineWidth = lw
          c.lineCap = 'round'
          c.lineJoin = 'round'
          c.strokeStyle = strokeC
          c.fillStyle = fillC
          switch (i % 7) {
            case 0:
              c.beginPath()
              c.arc(0, 0, R, Math.PI, 0)
              c.closePath()
              c.fill()
              c.stroke()
              break
            case 1: {
              for (let a = 0; a < 4; a++) for (let b = 0; b <= a; b++) dot(c, (b - a / 2) * R * 0.45, (a - 1.5) * R * 0.42, R * 0.1, strokeC === '#111111' ? fillC : strokeC)
              break
            }
            case 2:
              c.beginPath()
              for (let q = 0; q <= 6; q++) c.lineTo(-R * 1.2 + q * R * 0.4, q % 2 ? -R * 0.3 : R * 0.3)
              c.stroke()
              break
            case 3:
              c.beginPath()
              for (let q = 0; q <= 24; q++) c.lineTo(-R * 1.2 + (q / 24) * R * 2.4, Math.sin((q / 24) * TAU * 1.5) * R * 0.3)
              c.stroke()
              break
            case 4:
              c.lineWidth = lw * 2
              c.beginPath()
              c.arc(0, 0, R * 0.7, 0, TAU)
              c.stroke()
              break
            case 5:
              c.lineWidth = lw * 1.8
              c.beginPath()
              c.moveTo(-R * 0.5, 0)
              c.lineTo(R * 0.5, 0)
              c.moveTo(0, -R * 0.5)
              c.lineTo(0, R * 0.5)
              c.stroke()
              break
            default:
              c.fillRect(-R * 0.45, -R * 0.45, R * 0.9, R * 0.9)
              c.strokeRect(-R * 0.45, -R * 0.45, R * 0.9, R * 0.9)
          }
          c.restore()
        }
        // 黑色硬投影 + 本体
        const o = s * 0.006
        draw(o, o, '#111111', '#111111')
        draw(0, 0, col, i % 7 === 0 || i % 7 === 6 ? '#111111' : col)
      })
    }
  }),
  motion({
    id: 'dec-hearts',
    name: '爱心飘升',
    cat: 'decor',
    sec: 7,
    build: 0.6,
    note: '一颗颗饱满的立体爱心从画面底部两侧冒出来，左右轻摆着往上飘，越飘越小、越淡，偶尔有一颗在半空「啵」地胀大一下；每颗爱心带高光和渐变，大小深浅错落，夹着几颗描边空心爱心。表白、恋爱、婚礼、520 / 七夕、感谢粉丝、萌宠可爱时刻',
    params: [P.color('c1', '主色', '#FF4D7E'), P.color('c2', '副色', '#FF9EBB'), P.num('count', '数量', 22, 6, 60, 1), P.pick('from', '位置', 'sides', [['sides', '两侧'], ['all', '整个底部'], ['right', '右下角']])],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const c1 = m.col('c1', '#FF4D7E')
      const c2 = m.col('c2', '#FF9EBB')
      const n = Math.round(clamp(m.n('count', 22), 1, 120))
      const from = m.s('from', 'sides')
      const heart = (R: number): void => {
        c.beginPath()
        c.moveTo(0, R * 0.95)
        c.bezierCurveTo(-R * 1.25, R * 0.1, -R * 0.75, -R * 0.95, 0, -R * 0.35)
        c.bezierCurveTo(R * 0.75, -R * 0.95, R * 1.25, R * 0.1, 0, R * 0.95)
        c.closePath()
      }
      for (let i = 0; i < n; i++) {
        const per = 3.2 + hash(i, 1) * 2
        const t0 = hash(i, 2) * per
        const life = (T + per - t0) % per
        const q = life / per
        if (T < t0 * 0.35) continue
        const bx = from === 'all' ? w * hash(i, 3) : from === 'right' ? w * (0.8 + hash(i, 3) * 0.16) : i % 2 ? w * (0.04 + hash(i, 3) * 0.16) : w * (0.8 + hash(i, 3) * 0.16)
        const x = bx + Math.sin(life * (2 + hash(i, 4)) + i) * s * 0.03 * q
        const y = h * (1.05 - q * (0.65 + hash(i, 5) * 0.3))
        const pop = 1 + 0.25 * Math.max(0, Math.sin((q - 0.4 - hash(i, 6) * 0.2) * 18)) * (q > 0.35 && q < 0.6 ? 1 : 0)
        const R = s * (0.024 + hash(i, 7) * 0.026) * (1 - q * 0.45) * pop * clamp(life * 4)
        const a = clamp((1 - q) * 2.2) * clamp(life * 3)
        const hollow = hash(i, 8) > 0.8
        const col = mixColor(c1, c2, hash(i, 9))
        c.save()
        c.translate(x, y)
        c.rotate(Math.sin(life * 2 + i) * 0.25)
        c.globalAlpha *= a
        heart(R)
        if (hollow) {
          c.strokeStyle = col
          c.lineWidth = Math.max(2, R * 0.16)
          c.stroke()
        } else {
          c.fillStyle = lin(c, 0, -R, 0, R, [mixColor(col, '#FFFFFF', 0.25), col, shade(col, -0.2)])
          c.fill()
          c.fillStyle = 'rgba(255,255,255,0.55)'
          c.beginPath()
          c.ellipse(-R * 0.42, -R * 0.32, R * 0.2, R * 0.12, -0.7, 0, TAU)
          c.fill()
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-bubbles',
    name: '肥皂泡泡',
    cat: 'decor',
    sec: 8,
    build: 0.6,
    note: '透明的肥皂泡从画面下方慢慢浮上来，每个泡泡是一圈很薄的彩虹色膜（边缘亮、中心几乎透明）、带一块窗形高光和一点反光，大小不一、左右轻晃，偶尔有一个在半空「啪」地破掉散成几颗小水珠。童年、夏天、治愈、清新、洗护 / 清洁产品、儿童内容',
    params: [P.num('count', '数量', 18, 4, 50, 1), P.num('size', '大小', 100, 40, 200, 5, '%'), P.flag('pop', '偶尔破裂', true)],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const n = Math.round(clamp(m.n('count', 18), 1, 100))
      const SZ = clamp(m.n('size', 100) / 100, 0.2, 3)
      const ka = m.k(0, 0.6, E.out2)
      if (ka <= 0) return
      for (let i = 0; i < n; i++) {
        const per = 6 + hash(i, 1) * 5
        const life = (T + hash(i, 2) * per) % per
        const q = life / per
        const R = s * (0.025 + hash(i, 3) * 0.05) * SZ
        const x = w * (0.05 + hash(i, 4) * 0.9) + Math.sin(life * (0.8 + hash(i, 5)) + i) * s * 0.04
        const y = h * 1.1 - q * h * 1.3
        const popAt = m.b('pop') && hash(i, 6) > 0.55 ? 0.5 + hash(i, 7) * 0.3 : 2
        if (q > popAt) {
          const pk = (q - popAt) * per
          if (pk < 0.35) {
            for (let j = 0; j < 7; j++) {
              const a = (j / 7) * TAU + i
              const d = R * (0.9 + pk * 4)
              dot(c, x + Math.cos(a) * d, y + Math.sin(a) * d, R * 0.06 * (1 - pk / 0.35), `rgba(255,255,255,${0.8 * ka})`)
            }
          }
          continue
        }
        const a = ka * clamp(q * 8)
        c.save()
        c.globalAlpha *= a
        c.translate(x, y)
        c.scale(1 + Math.sin(life * 3 + i) * 0.03, 1 - Math.sin(life * 3 + i) * 0.03)
        // 薄膜：环形径向渐变，边缘带彩虹色
        const hue = (life * 40 + i * 50) % 360
        c.fillStyle = radial(c, 0, 0, R * 0.55, R, ['rgba(255,255,255,0)', `hsla(${hue},90%,75%,0.12)`, `hsla(${(hue + 80) % 360},90%,70%,0.35)`, `hsla(${(hue + 160) % 360},90%,80%,0.6)`])
        c.beginPath()
        c.arc(0, 0, R, 0, TAU)
        c.fill()
        c.strokeStyle = 'rgba(255,255,255,0.55)'
        c.lineWidth = Math.max(1, R * 0.03)
        c.stroke()
        // 窗形高光 + 底部反光
        c.fillStyle = 'rgba(255,255,255,0.75)'
        c.beginPath()
        c.ellipse(-R * 0.38, -R * 0.42, R * 0.2, R * 0.11, -0.75, 0, TAU)
        c.fill()
        c.fillStyle = 'rgba(255,255,255,0.35)'
        c.beginPath()
        c.ellipse(R * 0.35, R * 0.5, R * 0.16, R * 0.05, -0.6, 0, TAU)
        c.fill()
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-leaves',
    name: '秋叶飘落',
    cat: 'decor',
    sec: 8,
    build: 0.4,
    note: '秋天的枫叶和银杏叶：红、橙、金黄几种叶子从上方打着旋飘落，叶子有叶脉和叶柄，绕自身轴翻转（时而侧面变窄），落下的轨迹是左右来回的「钟摆」式飘荡；近大远小、近快远慢。秋天、怀旧、感伤、读书、咖啡馆、秋季上新',
    params: [P.num('count', '数量', 26, 6, 70, 1), P.pick('kind', '叶子', 'mix', [['mix', '枫叶 + 银杏'], ['maple', '只要枫叶'], ['ginkgo', '只要银杏']]), P.num('size', '大小', 100, 50, 180, 5, '%')],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const n = Math.round(clamp(m.n('count', 26), 1, 120))
      const kind = m.s('kind', 'mix')
      const SZ = clamp(m.n('size', 100) / 100, 0.2, 3)
      const ka = m.k(0, 0.6, E.out2)
      if (ka <= 0) return
      const cols = ['#C2410C', '#EA580C', '#F59E0B', '#B91C1C', '#FBBF24']
      const maple = (R: number): void => {
        c.beginPath()
        const pts = 5
        for (let i = 0; i <= pts * 2; i++) {
          const a = -Math.PI / 2 + (i / (pts * 2)) * TAU
          const lobe = i % 2 === 0 ? (i === 0 ? 1 : i === 4 || i === 6 ? 0.8 : 0.95) : 0.42
          const rr = R * lobe
          if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
          else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
        }
        c.closePath()
      }
      const ginkgo = (R: number): void => {
        c.beginPath()
        c.moveTo(0, R * 0.5)
        c.bezierCurveTo(-R * 1.1, -R * 0.1, -R * 0.9, -R * 0.85, -R * 0.1, -R * 0.75)
        c.lineTo(0, -R * 0.55)
        c.lineTo(R * 0.1, -R * 0.75)
        c.bezierCurveTo(R * 0.9, -R * 0.85, R * 1.1, -R * 0.1, 0, R * 0.5)
        c.closePath()
      }
      for (let i = 0; i < n; i++) {
        const z = hash(i, 1)
        const depth = 0.5 + z * 0.8
        const sp = (0.06 + hash(i, 2) * 0.04) * depth
        const q = fract(hash(i, 3) + T * sp)
        const y = lerp(-h * 0.1, h * 1.1, q)
        const sw = Math.sin(T * (0.9 + hash(i, 4) * 0.5) + i * 2.1)
        const x = w * (0.02 + hash(i, 5) * 0.96) + sw * s * 0.06 * depth
        const R = s * 0.034 * depth * SZ * (0.8 + hash(i, 6) * 0.4)
        const isG = kind === 'ginkgo' || (kind === 'mix' && hash(i, 7) > 0.6)
        const col = isG ? (hash(i, 8) > 0.5 ? '#F5C518' : '#E8B015') : cols[Math.floor(hash(i, 8) * cols.length)]
        const flip = Math.cos(T * (1.2 + hash(i, 9)) + i)
        c.save()
        c.globalAlpha *= ka * clamp(q * 10) * clamp((1 - q) * 8) * (0.6 + z * 0.4)
        c.translate(x, y)
        c.rotate(sw * 0.8 + i)
        c.scale(Math.max(0.2, Math.abs(flip)), 1)
        if (isG) ginkgo(R)
        else maple(R)
        c.fillStyle = lin(c, 0, -R, 0, R, [mixColor(col, '#FFFFFF', 0.15), col, shade(col, -0.25)])
        c.fill()
        c.strokeStyle = rgba(shade(col, -0.4), 0.6)
        c.lineWidth = Math.max(0.8, R * 0.05)
        c.beginPath()
        c.moveTo(0, R * (isG ? 0.5 : 0.35))
        c.lineTo(0, R * (isG ? 1.0 : 0.95))
        if (!isG) {
          for (const a of [-Math.PI / 2, -Math.PI / 2 + 1.25, -Math.PI / 2 - 1.25, -Math.PI / 2 + 2.5, -Math.PI / 2 - 2.5]) {
            c.moveTo(0, R * 0.35)
            c.lineTo(Math.cos(a) * R * 0.75, Math.sin(a) * R * 0.75)
          }
        } else {
          for (let j = -2; j <= 2; j++) {
            c.moveTo(0, R * 0.45)
            c.lineTo(j * R * 0.28, -R * 0.6)
          }
        }
        c.stroke()
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-balloons',
    name: '气球升起',
    cat: 'decor',
    sec: 7,
    build: 1.6,
    note: '一束彩色气球从画面底部两侧升上来：每只气球是带高光反光的乳胶质感椭圆、底部有小扎口，拖着随风摆动的细绳；升到中上部后放慢、轻轻上下浮动并相互错开摇晃。可夹一两只金属铝膜星星气球。生日、派对、开业、毕业、儿童节、「恭喜」',
    params: [P.num('count', '数量', 9, 3, 20, 1), P.color('c1', '颜色 1', '#F43F5E'), P.color('c2', '颜色 2', '#38BDF8'), P.color('c3', '颜色 3', '#FBBF24'), P.color('c4', '颜色 4', '#A78BFA'), P.flag('foil', '铝膜星星', true)],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const cols = [m.col('c1', '#F43F5E'), m.col('c2', '#38BDF8'), m.col('c3', '#FBBF24'), m.col('c4', '#A78BFA')]
      const n = Math.round(clamp(m.n('count', 9), 1, 40))
      for (let i = 0; i < n; i++) {
        const left = i % 2 === 0
        const k = m.k(hash(i, 1) * 0.6, 1.6, E.out3)
        if (k <= 0) continue
        const R = s * (0.045 + hash(i, 2) * 0.025)
        const tx = left ? w * (0.04 + hash(i, 3) * 0.2) : w * (0.76 + hash(i, 3) * 0.2)
        const ty = h * (0.18 + hash(i, 4) * 0.35)
        const x = tx + Math.sin(t * (0.7 + hash(i, 5) * 0.4) + i) * s * 0.012
        const y = lerp(h + R * 3, ty, k) + Math.sin(t * (0.9 + hash(i, 6) * 0.3) + i * 2) * s * 0.008
        const tilt = Math.sin(t * 0.8 + i * 1.3) * 0.08
        const foil = m.b('foil') && i % 5 === 3
        const col = foil ? '#E5C76B' : cols[i % cols.length]
        // 绳子：底端摆动
        c.save()
        c.strokeStyle = 'rgba(255,255,255,0.7)'
        c.lineWidth = Math.max(1, s * 0.0016)
        c.beginPath()
        c.moveTo(x, y + R * 1.2)
        const sx = x + Math.sin(T * 1.5 + i) * R * 0.5
        c.bezierCurveTo(x + R * 0.4, y + R * 2.2, sx - R * 0.4, y + R * 3, sx, y + R * 4.2)
        c.stroke()
        c.restore()
        c.save()
        c.translate(x, y)
        c.rotate(tilt)
        if (foil) {
          c.fillStyle = lin(c, -R, -R, R, R, ['#FFF6CF', col, '#B8902F', '#FFF1B5'])
          star(c, 0, 0, R * 1.15, R * 0.55)
          c.fill()
          c.strokeStyle = 'rgba(255,255,255,0.6)'
          c.lineWidth = Math.max(1, R * 0.04)
          c.stroke()
        } else {
          c.fillStyle = radial(c, -R * 0.3, -R * 0.4, R * 0.05, R * 1.3, [mixColor(col, '#FFFFFF', 0.45), col, shade(col, -0.35)])
          c.beginPath()
          c.moveTo(0, R * 1.15)
          c.bezierCurveTo(-R * 1.15, R * 0.75, -R * 0.95, -R * 1.05, 0, -R * 1.05)
          c.bezierCurveTo(R * 0.95, -R * 1.05, R * 1.15, R * 0.75, 0, R * 1.15)
          c.fill()
          c.fillStyle = 'rgba(255,255,255,0.6)'
          c.beginPath()
          c.ellipse(-R * 0.4, -R * 0.45, R * 0.16, R * 0.3, 0.5, 0, TAU)
          c.fill()
          // 扎口
          c.fillStyle = shade(col, -0.2)
          c.beginPath()
          c.moveTo(0, R * 1.1)
          c.lineTo(-R * 0.12, R * 1.25)
          c.lineTo(R * 0.12, R * 1.25)
          c.closePath()
          c.fill()
        }
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-plum',
    name: '水墨梅枝',
    cat: 'decor',
    sec: 7,
    build: 2.4,
    note: '国画里的折枝梅：一根浓淡有致的墨色梅枝从画面一角「长」出来，主干先行、再分出两三根细枝，枝头一朵朵红梅依次绽开（五瓣、花蕊点金），落款处还能盖一枚小红印章；之后偶尔飘落一两片花瓣。国风、传统节日、诗词、书法、茶 / 酒 / 文创、冬日、新春',
    params: [P.pick('corner', '位置', 'tr', [['tr', '右上'], ['tl', '左上'], ['br', '右下'], ['bl', '左下']]), P.color('flower', '花色', '#D7263D'), P.color('ink', '墨色', '#1E1A18'), P.text('seal', '印章字（可空）', '春'), P.num('size', '大小', 100, 50, 160, 5, '%')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const fl = m.col('flower', '#D7263D')
      const ink = m.col('ink', '#1E1A18')
      const cn = m.s('corner', 'tr')
      const fx = cn === 'tr' || cn === 'br' ? -1 : 1
      const fy = cn === 'br' || cn === 'bl' ? -1 : 1
      const SZ = s * 0.5 * clamp(m.n('size', 100) / 100, 0.3, 2)
      const ox = fx < 0 ? w : 0
      const oy = fy < 0 ? h : 0
      // 枝条：起点、控制点、终点（归一化，朝画面内）、粗细、开始时间
      const br: Array<[number, number, number, number, number, number, number, number]> = [
        [0, 0.05, 0.35, 0.18, 0.75, 0.42, 0.06, 0],
        [0.34, 0.2, 0.42, 0.06, 0.55, 0.02, 0.025, 0.6],
        [0.52, 0.32, 0.62, 0.42, 0.72, 0.62, 0.02, 0.8],
        [0.2, 0.12, 0.18, 0.3, 0.28, 0.45, 0.018, 1.0]
      ]
      const P2 = (x: number, y: number): [number, number] => [ox + fx * x * SZ, oy + fy * y * SZ]
      const bez = (a: number, b: number, cc: number, d: number, e: number, f: number, q: number): [number, number] => {
        const u2 = 1 - q
        return [u2 * u2 * a + 2 * u2 * q * cc + q * q * e, u2 * u2 * b + 2 * u2 * q * d + q * q * f]
      }
      const tips: Array<[number, number, number]> = []
      br.forEach(([x0, y0, x1, y1, x2, y2, th, st], bi) => {
        const k = m.k(st * 0.9, 1.0, E.out3)
        if (k <= 0) return
        // 用一串圆点模拟毛笔的粗细变化和飞白
        const N = 60
        for (let i = 0; i <= N * k; i++) {
          const q = i / N
          const [bx, by] = bez(x0, y0, x1, y1, x2, y2, q)
          const [px, py] = P2(bx, by)
          const r = SZ * th * (1 - q * 0.75) * (0.85 + 0.15 * Math.sin(q * 30 + bi)) * 0.5
          dot(c, px, py, r, rgba(ink, 0.9 - q * 0.25 - (hash(i, bi) > 0.9 ? 0.4 : 0)))
        }
        // 节点上的小苞 / 花位
        for (const q of [0.45, 0.7, 0.95]) {
          if (q > k) continue
          const [bx, by] = bez(x0, y0, x1, y1, x2, y2, q)
          tips.push([bx, by, st + q * 0.9 + bi * 0.1])
        }
      })
      // 梅花
      tips.forEach(([bx, by, st], i) => {
        const kf = m.k(st + 0.4, 0.5, E.outBack)
        if (kf <= 0) return
        const [px, py] = P2(bx + (hash(i, 3) - 0.5) * 0.04, by + (hash(i, 4) - 0.5) * 0.04)
        const R = SZ * (0.035 + hash(i, 5) * 0.02) * kf
        const bud = hash(i, 6) > 0.75
        c.save()
        c.translate(px, py)
        c.rotate(hash(i, 7) * TAU)
        if (bud) {
          dot(c, 0, 0, R * 0.45, fl)
        } else {
          c.fillStyle = rgba(fl, 0.92)
          for (let j = 0; j < 5; j++) {
            const a = (j / 5) * TAU
            c.beginPath()
            c.arc(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, R * 0.5, 0, TAU)
            c.fill()
          }
          dot(c, 0, 0, R * 0.32, mixColor(fl, '#FFFFFF', 0.5))
          for (let j = 0; j < 7; j++) {
            const a = (j / 7) * TAU
            dot(c, Math.cos(a) * R * 0.38, Math.sin(a) * R * 0.38, R * 0.07, '#F2C14E')
          }
        }
        c.restore()
      })
      // 印章
      const seal = m.s('seal')
      const ks = m.k(2.6, 0.35, E.outBack)
      if (seal && ks > 0) {
        const [px, py] = P2(0.78, 0.7)
        const sz = SZ * 0.09
        c.save()
        c.translate(px, py)
        c.scale(ks, ks)
        fillRR(c, -sz / 2, -sz / 2, sz, sz, sz * 0.12, rgba('#C8102E', 0.9))
        text(c, seal, 0, sz * 0.04, { size: sz * 0.7, weight: 900, fam: 'kai', color: '#FDF2E9' })
        c.restore()
      }
      // 飘落花瓣
      for (let i = 0; i < 3; i++) {
        const per = 4 + i
        const life = (T + i * 1.7) % per
        if (T < 2.6) break
        const q = life / per
        const [sx0, sy0] = P2(0.6 + i * 0.08, 0.4)
        const px = sx0 + fx * q * SZ * 0.3 + Math.sin(t * 2 + i) * s * 0.02
        const py = sy0 + q * h * 0.6
        c.save()
        c.globalAlpha *= clamp((1 - q) * 3)
        c.translate(px, py)
        c.rotate(t * 1.5 + i)
        c.scale(1, Math.abs(Math.cos(t * 2 + i)) * 0.8 + 0.2)
        dot(c, 0, 0, SZ * 0.016, rgba(fl, 0.85))
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-notes',
    name: '音符飘扬',
    cat: 'decor',
    sec: 7,
    build: 0.6,
    note: '一串音符从画面一侧（或指定点，如音箱、耳机、嘴边）冒出来，沿着波浪形的路径摇摇摆摆地往上飘：八分音符、十六分连音、四分音符和高音谱号混在一起，颜色在两种主题色之间渐变，飘远后渐隐；跟着节拍还会轻轻一缩一放。音乐、唱歌、BGM 推荐、乐器教学、开心哼歌、KTV',
    params: [P.num('ox', '起点 横向', 0.82, 0, 1, 0.01), P.num('oy', '起点 纵向', 0.7, 0, 1, 0.01), P.num('bpm', '节拍 BPM', 110, 50, 180, 1), P.color('c1', '颜色 1', '#FFFFFF'), P.color('c2', '颜色 2', '#FDE047')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const ox = w * m.n('ox', 0.82)
      const oy = h * m.n('oy', 0.7)
      const c1 = m.col('c1', '#FFFFFF')
      const c2 = m.col('c2', '#FDE047')
      const beat = 1 + 0.12 * Math.pow(Math.max(0, Math.cos(((t * m.n('bpm', 110)) / 60) * TAU)), 8)
      const dir = ox > w / 2 ? -1 : 1
      const note = (kind: number, R: number): void => {
        c.lineWidth = R * 0.18
        c.lineCap = 'round'
        const head = (x: number, y: number): void => {
          c.beginPath()
          c.ellipse(x, y, R * 0.42, R * 0.3, -0.4, 0, TAU)
          c.fill()
        }
        if (kind === 0) {
          head(0, R * 0.7)
          c.beginPath()
          c.moveTo(R * 0.36, R * 0.62)
          c.lineTo(R * 0.36, -R * 0.9)
          c.quadraticCurveTo(R * 0.9, -R * 0.4, R * 0.75, R * 0.05)
          c.stroke()
        } else if (kind === 1) {
          head(-R * 0.5, R * 0.75)
          head(R * 0.55, R * 0.55)
          c.beginPath()
          c.moveTo(-R * 0.14, R * 0.67)
          c.lineTo(-R * 0.14, -R * 0.75)
          c.lineTo(R * 0.91, -R * 0.95)
          c.lineTo(R * 0.91, R * 0.47)
          c.moveTo(-R * 0.14, -R * 0.42)
          c.lineTo(R * 0.91, -R * 0.62)
          c.stroke()
        } else if (kind === 2) {
          head(0, R * 0.7)
          c.beginPath()
          c.moveTo(R * 0.36, R * 0.62)
          c.lineTo(R * 0.36, -R * 0.9)
          c.stroke()
        } else {
          // 简化高音谱号：S 形 + 竖线 + 底部圆点
          c.beginPath()
          for (let i = 0; i <= 40; i++) {
            const q = i / 40
            const a = q * TAU * 1.3 + 1
            const rr = R * (0.5 - q * 0.25)
            const px = Math.cos(a) * rr
            const py = R * 0.3 + Math.sin(a) * rr * 1.1 - q * R * 0.4
            if (i === 0) c.moveTo(px, py)
            else c.lineTo(px, py)
          }
          c.moveTo(R * 0.05, -R * 1.1)
          c.quadraticCurveTo(R * 0.5, -R * 0.6, R * 0.05, R * 1.05)
          c.stroke()
          c.beginPath()
          c.arc(-R * 0.18, R * 1.0, R * 0.14, 0, TAU)
          c.fill()
        }
      }
      for (let i = 0; i < 9; i++) {
        const per = 3.6
        const life = (T - i * 0.4 + per * 10) % per
        if (T < i * 0.4) continue
        const q = life / per
        const x = ox + dir * q * s * 0.35 + Math.sin(q * TAU * 1.5 + i) * s * 0.05
        const y = oy - q * h * 0.45
        const R = s * (0.036 + hash(i, 1) * 0.014) * beat * (0.6 + clamp(q * 5) * 0.4)
        const col = mixColor(c1, c2, (Math.sin(i * 1.7) + 1) / 2)
        c.save()
        c.globalAlpha *= clamp(q * 6) * clamp((1 - q) * 2.5)
        c.translate(x, y)
        c.rotate(Math.sin(life * 3 + i) * 0.3)
        c.fillStyle = col
        c.strokeStyle = col
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = s * 0.004
        note(i % 4 === 3 && i % 8 !== 3 ? 3 : i % 3, R)
        c.restore()
      }
    }
  }),
  // B-NEXT
]

const DECOR_C: MotionAssetDef[] = [
  motion({
    id: 'dec-laurel',
    name: '月桂花环',
    cat: 'decor',
    sec: 6,
    build: 2.0,
    note: '颁奖台上的金色月桂花环：两根弧形枝条从底部中间分别向左右两侧往上「长」，叶片一对一对沿枝条展开（外大内小、交错排布），底部打一个小丝带结；环中间可放一行大字和一行小字，最后一道高光从左往右扫过整个花环。获奖、荣誉、年度最佳、第一名、毕业、里程碑、榜单 TOP1',
    params: [P.text('text', '中间大字', 'TOP 1'), P.text('sub', '小字', '年度最佳创作者'), P.color('gold', '金色', '#E3B341'), P.num('size', '大小', 100, 50, 160, 5, '%'), P.num('py', '纵向位置', 0.42, 0.1, 0.9, 0.01)],
    draw(m) {
      const { c, w, h } = m
      const s = S(m)
      const gold = m.col('gold', '#E3B341')
      const R = s * 0.3 * clamp(m.n('size', 100) / 100, 0.3, 2)
      const cx = w / 2
      const cy = h * clamp(m.n('py', 0.42), 0.05, 0.95)
      const kg = m.k(0, 1.6, E.io2)
      if (kg <= 0) return
      const grad = lin(c, cx - R, cy - R, cx + R, cy + R, [mixColor(gold, '#FFFFFF', 0.45), gold, shade(gold, -0.3), mixColor(gold, '#FFFFFF', 0.25)])
      const leaf = (L: number): void => {
        c.beginPath()
        c.moveTo(0, 0)
        c.quadraticCurveTo(L * 0.5, -L * 0.32, L, 0)
        c.quadraticCurveTo(L * 0.5, L * 0.32, 0, 0)
        c.closePath()
      }
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = s * 0.006
      c.fillStyle = grad
      c.strokeStyle = grad
      for (const side of [-1, 1]) {
        // 枝条：从底部（π/2）往上到约 -0.35π
        const a0 = Math.PI / 2 + side * 0.14
        const a1 = Math.PI / 2 + side * (Math.PI * 0.86)
        const ae = lerp(a0, a1, kg)
        c.lineWidth = Math.max(2, s * 0.0045)
        c.beginPath()
        c.arc(cx, cy, R, a0, ae, side < 0)
        c.stroke()
        const N = 11
        for (let i = 0; i < N; i++) {
          const q = (i + 0.6) / N
          if (q > kg) break
          const kl = clamp((kg - q) * 6)
          const a = lerp(a0, a1, q)
          const px = cx + Math.cos(a) * R
          const py = cy + Math.sin(a) * R
          const tang = a + (side > 0 ? Math.PI / 2 : -Math.PI / 2)
          const L = s * 0.06 * (1 - q * 0.35) * kl
          for (const out of [1, -1]) {
            c.save()
            c.translate(px, py)
            // 叶尖朝枝条生长方向、外侧一片内侧一片
            c.rotate(tang + side * out * 0.55 + Math.PI)
            leaf(out > 0 ? L : L * 0.82)
            c.fill()
            c.restore()
          }
        }
        // 顶端一颗小果
        if (kg > 0.95) dot(c, cx + Math.cos(a1) * R, cy + Math.sin(a1) * R, s * 0.008, grad)
      }
      // 底部丝带结
      const kb = m.k(0.2, 0.5, E.outBack)
      if (kb > 0) {
        const by = cy + R
        c.save()
        c.translate(cx, by)
        c.scale(kb, kb)
        const r = s * 0.022
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.moveTo(0, 0)
          c.quadraticCurveTo(sd * r * 1.8, -r * 1.2, sd * r * 1.6, r * 0.3)
          c.closePath()
          c.fill()
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(sd * r * 0.9, r * 2.2)
          c.lineTo(sd * r * 0.4, r * 1.9)
          c.lineTo(sd * r * 0.1, r * 2.4)
          c.closePath()
          c.fill()
        }
        dot(c, 0, 0, r * 0.45, grad)
        c.restore()
      }
      c.restore()
      // 扫光
      const ksw = m.k(2.0, 0.9, E.io2)
      if (ksw > 0 && ksw < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const sx = lerp(cx - R * 1.4, cx + R * 1.4, ksw)
        c.fillStyle = lin(c, sx - R * 0.3, 0, sx + R * 0.3, 0, ['rgba(255,240,200,0)', 'rgba(255,240,200,0.4)', 'rgba(255,240,200,0)'])
        c.beginPath()
        c.arc(cx, cy, R * 1.25, 0, TAU)
        c.arc(cx, cy, R * 0.8, 0, TAU, true)
        c.fill()
        c.restore()
      }
      // 中间文字
      const kt = m.k(1.0, 0.6, E.outBack)
      if (kt > 0 && m.s('text')) {
        c.save()
        c.translate(cx, cy - R * 0.08)
        c.scale(kt, kt)
        text(c, m.s('text'), 0, 0, { size: R * 0.42, weight: 900, fam: 'serif', color: '#FFFFFF', stroke: shade(gold, -0.35), sw: R * 0.02, shadow: HALO, blur: s * 0.01, maxW: R * 1.4 })
        c.restore()
      }
      const ks = m.k(1.3, 0.5, E.out3)
      if (ks > 0 && m.s('sub')) text(c, m.s('sub'), cx, cy + R * 0.32, { size: R * 0.13, weight: 800, fam: 'sans', color: mixColor(gold, '#FFFFFF', 0.5), a: ks, ls: R * 0.01, shadow: HALO, blur: s * 0.008, maxW: R * 1.3 })
    }
  }),
  motion({
    id: 'dec-gift-bow',
    name: '礼物丝带角',
    cat: 'decor',
    sec: 6,
    build: 1.2,
    note: '画面一角像礼物盒一样被缎带包住：一横一竖两条缎带从画外滑进来交叉在角上，交叉处「蹦」出一个饱满的蝴蝶结（两只立体环 + 两条燕尾飘带 + 中间结扣），缎带有光泽渐变和压边线，最后一道高光扫过缎面，蝴蝶结轻轻弹动。生日惊喜、送礼 / 开箱、节日福利、抽奖、粉丝回馈',
    params: [P.pick('corner', '位置', 'tl', [['tl', '左上'], ['tr', '右上'], ['bl', '左下'], ['br', '右下']]), P.color('rib', '缎带色', '#E11D48'), P.num('size', '大小', 100, 50, 160, 5, '%')],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const rib = m.col('rib', '#E11D48')
      const cn = m.s('corner', 'tl')
      const sx = cn === 'tr' || cn === 'br' ? -1 : 1
      const sy = cn === 'bl' || cn === 'br' ? -1 : 1
      const SZ = clamp(m.n('size', 100) / 100, 0.3, 2)
      const bw = s * 0.055 * SZ
      const px = sx > 0 ? s * 0.2 * SZ : w - s * 0.2 * SZ
      const py = sy > 0 ? s * 0.2 * SZ : h - s * 0.2 * SZ
      const kh = m.k(0, 0.6, E.out3)
      const kv = m.k(0.12, 0.6, E.out3)
      if (kh <= 0) return
      const satinH = lin(c, 0, py - bw / 2, 0, py + bw / 2, [shade(rib, -0.25), mixColor(rib, '#FFFFFF', 0.3), rib, shade(rib, -0.3)])
      const satinV = lin(c, px - bw / 2, 0, px + bw / 2, 0, [shade(rib, -0.25), mixColor(rib, '#FFFFFF', 0.3), rib, shade(rib, -0.3)])
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = s * 0.01
      // 横带（从对侧滑入到画面边）
      const hx0 = sx > 0 ? -2 : w + 2
      const hx1 = lerp(hx0, sx > 0 ? w * 0.62 : w * 0.38, kh)
      c.fillStyle = satinH
      c.fillRect(Math.min(hx0, hx1), py - bw / 2, Math.abs(hx1 - hx0), bw)
      if (kv > 0) {
        const vy0 = sy > 0 ? -2 : h + 2
        const vy1 = lerp(vy0, sy > 0 ? h * 0.62 : h * 0.38, kv)
        c.fillStyle = satinV
        c.fillRect(px - bw / 2, Math.min(vy0, vy1), bw, Math.abs(vy1 - vy0))
      }
      c.restore()
      // 压边线
      c.strokeStyle = 'rgba(255,255,255,0.35)'
      c.lineWidth = Math.max(1, s * 0.0015)
      c.setLineDash([s * 0.008, s * 0.006])
      c.beginPath()
      c.moveTo(Math.min(hx0, hx1), py - bw * 0.36)
      c.lineTo(Math.max(hx0, hx1), py - bw * 0.36)
      c.moveTo(Math.min(hx0, hx1), py + bw * 0.36)
      c.lineTo(Math.max(hx0, hx1), py + bw * 0.36)
      c.stroke()
      c.setLineDash([])
      // 蝴蝶结
      const dt = T - 0.55
      if (dt > 0) {
        const sp = spring(dt, 11, 0.38)
        const R = s * 0.09 * SZ
        c.save()
        c.translate(px, py)
        c.scale(sp, sp)
        c.rotate(Math.sin(T * 2.2) * 0.03)
        // 燕尾飘带
        for (const sd of [-1, 1]) {
          c.save()
          c.rotate(sd * 0.45 + Math.sin(T * 1.8 + sd) * 0.05)
          c.fillStyle = lin(c, -bw * 0.4, 0, bw * 0.4, 0, [shade(rib, -0.3), mixColor(rib, '#FFFFFF', 0.2), shade(rib, -0.2)])
          c.beginPath()
          c.moveTo(-bw * 0.35, 0)
          c.lineTo(bw * 0.35, 0)
          c.lineTo(bw * 0.42, R * 1.5)
          c.lineTo(0, R * 1.32)
          c.lineTo(-bw * 0.42, R * 1.5)
          c.closePath()
          c.fill()
          c.restore()
        }
        // 两只环
        for (const sd of [-1, 1]) {
          c.save()
          c.scale(sd, 1)
          c.shadowColor = 'rgba(0,0,0,0.35)'
          c.shadowBlur = s * 0.008
          c.fillStyle = radial(c, R * 0.6, -R * 0.15, R * 0.05, R * 1.1, [mixColor(rib, '#FFFFFF', 0.4), rib, shade(rib, -0.4)])
          c.beginPath()
          c.moveTo(0, 0)
          c.bezierCurveTo(R * 0.3, -R * 0.9, R * 1.25, -R * 0.75, R * 1.1, -R * 0.05)
          c.bezierCurveTo(R * 1.0, R * 0.55, R * 0.35, R * 0.5, 0, 0)
          c.fill()
          c.shadowColor = 'transparent'
          // 环内侧暗面
          c.fillStyle = rgba(shade(rib, -0.55), 0.55)
          c.beginPath()
          c.moveTo(R * 0.15, -R * 0.05)
          c.bezierCurveTo(R * 0.4, -R * 0.45, R * 0.85, -R * 0.4, R * 0.8, -R * 0.08)
          c.bezierCurveTo(R * 0.7, R * 0.15, R * 0.4, R * 0.12, R * 0.15, -R * 0.05)
          c.fill()
          c.restore()
        }
        // 结扣
        fillRR(c, -R * 0.22, -R * 0.24, R * 0.44, R * 0.48, R * 0.14, lin(c, 0, -R * 0.24, 0, R * 0.24, [mixColor(rib, '#FFFFFF', 0.35), rib, shade(rib, -0.3)]))
        c.restore()
      }
      // 缎面扫光
      const ksw = m.k(1.3, 0.8, E.io2)
      if (ksw > 0 && ksw < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const L = Math.abs(hx1 - hx0)
        const gx = sx > 0 ? lerp(0, L, ksw) : w - lerp(0, L, ksw)
        c.fillStyle = lin(c, gx - bw, 0, gx + bw, 0, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.35)', 'rgba(255,255,255,0)'])
        c.fillRect(gx - bw, py - bw / 2, bw * 2, bw)
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-stitch',
    name: '针线缝边框',
    cat: 'decor',
    sec: 7,
    build: 2.4,
    note: '手工布艺感的画框：一根穿着彩线的银针沿着画面内侧的圆角矩形「缝」一圈，身后留下一段段虚线针脚（每针带一点阴影像真的压进布里），四个角上各钉一颗双孔小纽扣，缝完后线头打一个小结。手作、母婴、儿童、手账、温馨家居、DIY 教程、可爱 vlog',
    params: [P.color('thread', '线色', '#FFFFFF'), P.color('btn', '纽扣色', '#F9A8D4'), P.num('inset', '边距', 4, 1, 12, 0.5, '%'), P.flag('buttons', '四角纽扣', true)],
    draw(m) {
      const { c, w, h } = m
      const s = S(m)
      const th = m.col('thread', '#FFFFFF')
      const btn = m.col('btn', '#F9A8D4')
      const ins = s * clamp(m.n('inset', 4), 0, 30) * 0.01
      const r = s * 0.05
      const k = m.k(0.1, 2.2, E.io2)
      if (k <= 0) return
      // 圆角矩形周长采样（从左上直边起，顺时针）
      const x0 = ins
      const y0 = ins
      const x1 = w - ins
      const y1 = h - ins
      const W = x1 - x0 - r * 2
      const H = y1 - y0 - r * 2
      const arc = (Math.PI / 2) * r
      const per = 2 * W + 2 * H + 4 * arc
      const at = (d: number): [number, number, number] => {
        let q = ((d % per) + per) % per
        const segs: Array<[number, (f: number) => [number, number, number]]> = [
          [W, (f) => [x0 + r + f, y0, 0]],
          [arc, (f) => { const a = -Math.PI / 2 + f / r; return [x1 - r + Math.cos(a) * r, y0 + r + Math.sin(a) * r, a + Math.PI / 2] }],
          [H, (f) => [x1, y0 + r + f, Math.PI / 2]],
          [arc, (f) => { const a = f / r; return [x1 - r + Math.cos(a) * r, y1 - r + Math.sin(a) * r, a + Math.PI / 2] }],
          [W, (f) => [x1 - r - f, y1, Math.PI]],
          [arc, (f) => { const a = Math.PI / 2 + f / r; return [x0 + r + Math.cos(a) * r, y1 - r + Math.sin(a) * r, a + Math.PI / 2] }],
          [H, (f) => [x0, y1 - r - f, -Math.PI / 2]],
          [arc, (f) => { const a = Math.PI + f / r; return [x0 + r + Math.cos(a) * r, y0 + r + Math.sin(a) * r, a + Math.PI / 2] }]
        ]
        for (const [L, fn] of segs) {
          if (q <= L) return fn(q)
          q -= L
        }
        return [x0 + r, y0, 0]
      }
      const dash = s * 0.016
      const gap = s * 0.01
      const done = per * k
      const lw = Math.max(2, s * 0.0045)
      c.save()
      c.lineCap = 'round'
      // 针脚：先画一层暗影，再画线
      for (const pass of [0, 1]) {
        c.strokeStyle = pass ? th : 'rgba(0,0,0,0.35)'
        c.lineWidth = lw
        c.beginPath()
        for (let d = 0; d < done; d += dash + gap) {
          const e = Math.min(d + dash, done)
          const [ax, ay] = at(d)
          const [bx, by] = at(e)
          const o = pass ? 0 : s * 0.0025
          c.moveTo(ax + o, ay + o)
          // 弯角处多取一个中点，免得直线切角
          const [mx, my] = at((d + e) / 2)
          c.quadraticCurveTo(mx + o, my + o, bx + o, by + o)
        }
        c.stroke()
      }
      c.restore()
      // 银针 + 拖着的一小段线
      if (k < 1) {
        const [nx, ny, na] = at(done)
        const [tx, ty] = at(done - dash * 0.6)
        c.save()
        c.strokeStyle = th
        c.lineWidth = Math.max(1, lw * 0.5)
        c.beginPath()
        c.moveTo(tx, ty)
        c.quadraticCurveTo(nx - Math.cos(na) * s * 0.01, ny - Math.sin(na) * s * 0.01 - s * 0.03, nx, ny)
        c.stroke()
        c.translate(nx, ny)
        c.rotate(na - 0.35)
        const L = s * 0.06
        c.fillStyle = lin(c, -L * 0.2, 0, L * 0.8, 0, ['#9CA3AF', '#F9FAFB', '#6B7280'])
        c.beginPath()
        c.moveTo(-L * 0.2, -s * 0.0035)
        c.lineTo(L * 0.8, 0)
        c.lineTo(-L * 0.2, s * 0.0035)
        c.arc(-L * 0.2, 0, s * 0.0035, Math.PI / 2, -Math.PI / 2)
        c.fill()
        c.strokeStyle = 'rgba(0,0,0,0.5)'
        c.lineWidth = Math.max(1, s * 0.0012)
        c.beginPath()
        c.ellipse(-L * 0.1, 0, L * 0.06, s * 0.0015, 0, 0, TAU)
        c.stroke()
        c.restore()
      } else {
        // 线头小结
        const [ex, ey] = at(0)
        dot(c, ex, ey, lw * 1.4, th)
      }
      if (m.b('buttons')) {
        const pts: Array<[number, number]> = [
          [x0 + r * 0.95, y0 + r * 0.95],
          [x1 - r * 0.95, y0 + r * 0.95],
          [x1 - r * 0.95, y1 - r * 0.95],
          [x0 + r * 0.95, y1 - r * 0.95]
        ]
        pts.forEach(([bx, by], i) => {
          const kb = m.k(0.3 + i * 0.5, 0.4, E.outBack)
          if (kb <= 0) return
          const R = s * 0.018 * kb
          c.save()
          c.shadowColor = 'rgba(0,0,0,0.4)'
          c.shadowBlur = s * 0.005
          c.shadowOffsetY = s * 0.002
          dot(c, bx, by, R, radial(c, bx - R * 0.3, by - R * 0.3, 0, R * 1.2, [mixColor(btn, '#FFFFFF', 0.4), btn, shade(btn, -0.25)]))
          c.restore()
          c.strokeStyle = rgba(shade(btn, -0.35), 0.6)
          c.lineWidth = Math.max(1, R * 0.1)
          c.beginPath()
          c.arc(bx, by, R * 0.72, 0, TAU)
          c.stroke()
          dot(c, bx - R * 0.28, by, R * 0.14, shade(btn, -0.45))
          dot(c, bx + R * 0.28, by, R * 0.14, shade(btn, -0.45))
          c.strokeStyle = th
          c.lineWidth = Math.max(1, R * 0.12)
          c.beginPath()
          c.moveTo(bx - R * 0.28, by)
          c.lineTo(bx + R * 0.28, by)
          c.stroke()
        })
      }
    }
  }),
  motion({
    id: 'dec-neon-signs',
    name: '霓虹灯牌',
    cat: 'decor',
    sec: 8,
    build: 1.4,
    note: '酒吧橱窗里的霓虹灯管：画面角落挂着几个霓虹小图形（爱心、闪电、星星、对话框）和一块手写体霓虹字牌，开灯时先「嗞嗞」闪几下才亮稳，亮起后是粗灯管 + 白色芯 + 大范围柔光的层次，偶尔某一个会接触不良地闪一下。夜生活、探店、酒吧 / 咖啡馆、潮流、音乐、赛博夜景、深夜口播',
    params: [P.text('text', '霓虹字', 'open late'), P.color('c1', '颜色 1', '#FF3EA5'), P.color('c2', '颜色 2', '#3EF2FF'), P.color('c3', '颜色 3', '#FFE14A')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const cols = [m.col('c1', '#FF3EA5'), m.col('c2', '#3EF2FF'), m.col('c3', '#FFE14A')]
      // 通电闪烁：前段随机通断，之后偶尔断一下
      const power = (i: number, t0: number): number => {
        const dt = T - t0
        if (dt <= 0) return 0
        const fr = Math.floor(T * 20)
        if (dt < 0.5) return hash(fr, i + 3) > 0.45 ? 0.9 : 0.1
        const glitch = hash(Math.floor(T * 8), i + 30) > 0.97 ? 0.25 : 1
        return glitch * (0.92 + 0.08 * Math.sin(t * 40 + i))
      }
      const tube = (path: Path2D, col: string, p: number, lw: number): void => {
        if (p <= 0) return
        c.save()
        c.lineCap = 'round'
        c.lineJoin = 'round'
        // 未通电的灯管是暗色玻璃
        c.strokeStyle = rgba(shade(col, -0.6), 0.6)
        c.lineWidth = lw
        c.stroke(path)
        c.globalCompositeOperation = 'lighter'
        c.strokeStyle = rgba(col, 0.12 * p)
        c.lineWidth = lw * 7
        c.stroke(path)
        c.strokeStyle = rgba(col, 0.25 * p)
        c.lineWidth = lw * 3.2
        c.stroke(path)
        c.strokeStyle = rgba(col, 0.9 * p)
        c.lineWidth = lw
        c.stroke(path)
        c.strokeStyle = rgba(mixColor(col, '#FFFFFF', 0.75), 0.9 * p)
        c.lineWidth = lw * 0.35
        c.stroke(path)
        c.restore()
      }
      const lw = Math.max(2, s * 0.006)
      const R = s * 0.055
      const shapes: Array<[number, number, (p: Path2D) => void]> = [
        [
          0.12,
          0.16,
          (p) => {
            p.moveTo(0, R * 0.9)
            p.bezierCurveTo(-R * 1.3, 0, -R * 0.7, -R * 1.0, 0, -R * 0.35)
            p.bezierCurveTo(R * 0.7, -R * 1.0, R * 1.3, 0, 0, R * 0.9)
          }
        ],
        [
          0.88,
          0.18,
          (p) => {
            p.moveTo(R * 0.2, -R)
            p.lineTo(-R * 0.45, R * 0.1)
            p.lineTo(R * 0.05, R * 0.1)
            p.lineTo(-R * 0.25, R)
            p.lineTo(R * 0.5, -R * 0.15)
            p.lineTo(0, -R * 0.15)
            p.closePath()
          }
        ],
        [
          0.1,
          0.82,
          (p) => {
            for (let i = 0; i <= 10; i++) {
              const a = -Math.PI / 2 + (i * Math.PI) / 5
              const rr = i % 2 ? R * 0.42 : R
              if (i === 0) p.moveTo(Math.cos(a) * rr, Math.sin(a) * rr)
              else p.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
            }
          }
        ],
        [
          0.9,
          0.8,
          (p) => {
            p.moveTo(-R, -R * 0.6)
            p.lineTo(R, -R * 0.6)
            p.lineTo(R, R * 0.35)
            p.lineTo(-R * 0.2, R * 0.35)
            p.lineTo(-R * 0.6, R * 0.85)
            p.lineTo(-R * 0.55, R * 0.35)
            p.lineTo(-R, R * 0.35)
            p.closePath()
            for (let i = -1; i <= 1; i++) {
              p.moveTo(i * R * 0.45 + R * 0.04, -R * 0.12)
              p.arc(i * R * 0.45, -R * 0.12, R * 0.04, 0, TAU)
            }
          }
        ]
      ]
      shapes.forEach(([fx, fy, build], i) => {
        const p = power(i, 0.1 + i * 0.25)
        const path = new Path2D()
        build(path)
        c.save()
        c.translate(w * fx, h * fy)
        c.rotate((hash(i, 2) - 0.5) * 0.3)
        tube(path, cols[i % cols.length], p, lw)
        c.restore()
      })
      // 霓虹字
      const str = m.s('text')
      if (str) {
        const p = power(9, 1.1)
        if (p > 0) {
          const fs = s * (m.P ? 0.1 : 0.085)
          const col = cols[0]
          c.save()
          c.translate(w / 2, m.P ? h * 0.1 : h * 0.12)
          c.rotate(-0.04)
          setFont(c, fs, 400, 'script')
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          const mw = c.measureText(str).width
          if (mw > w * 0.7) {
            const sc = (w * 0.7) / mw
            c.scale(sc, sc)
          }
          c.lineJoin = 'round'
          c.strokeStyle = rgba(shade(col, -0.6), 0.6)
          c.lineWidth = lw
          c.strokeText(str, 0, 0)
          c.globalCompositeOperation = 'lighter'
          for (const [a, mul] of [
            [0.12, 6],
            [0.28, 2.8],
            [0.95, 1]
          ] as Array<[number, number]>) {
            c.strokeStyle = rgba(col, a * p)
            c.lineWidth = lw * mul
            c.strokeText(str, 0, 0)
          }
          c.strokeStyle = rgba('#FFFFFF', 0.85 * p)
          c.lineWidth = lw * 0.35
          c.strokeText(str, 0, 0)
          c.restore()
        }
      }
    }
  }),
  motion({
    id: 'dec-huiwen',
    name: '回纹边饰',
    cat: 'decor',
    sec: 6,
    build: 1.4,
    note: '中式传统回纹（雷纹）边饰：画面上下各一条由连续方形回旋纹组成的饰带，从中间向两端徐徐展开，上下各压一道细线，四角用一枚方胜 / 菱形结收口；朱红底配金线或黛蓝配白线两种配色。国风、历史文化、博物馆、传统节日、书法 / 诗词、国货品牌',
    params: [P.pick('pal', '配色', 'red', [['red', '朱红 · 金'], ['blue', '黛蓝 · 白'], ['gold', '纯金线']]), P.num('size', '饰带高度', 100, 50, 180, 5, '%'), P.flag('top', '顶部', true), P.flag('bottom', '底部', true)],
    draw(m) {
      const { c, w, h } = m
      const s = S(m)
      const pal = m.s('pal', 'red')
      const bg = pal === 'red' ? '#A61B1B' : pal === 'blue' ? '#1E3A5F' : ''
      const ln = pal === 'blue' ? '#F1F5F9' : '#E8C26A'
      const H = s * 0.06 * clamp(m.n('size', 100) / 100, 0.3, 3)
      const k = m.k(0, 1.2, E.io2)
      if (k <= 0) return
      const u = H * 0.12
      const cell = u * 6
      const lw = Math.max(1.5, u * 0.7)
      // 一格回纹（6u × 6u，左下进、右下出）
      const unit = (p: Path2D, x: number, y: number): void => {
        const pts: Array<[number, number]> = [
          [0, 6],
          [0, 0],
          [5, 0],
          [5, 4],
          [2, 4],
          [2, 2],
          [3.5, 2]
        ]
        pts.forEach(([a, b], i) => {
          if (i === 0) p.moveTo(x + a * u, y + b * u)
          else p.lineTo(x + a * u, y + b * u)
        })
        p.moveTo(x, y + 6 * u)
        p.lineTo(x + 6 * u, y + 6 * u)
      }
      const band = (y0: number): void => {
        const half = (w / 2) * k
        c.save()
        c.beginPath()
        c.rect(w / 2 - half, y0 - H * 0.2, half * 2, H * 1.4)
        c.clip()
        if (bg) {
          c.fillStyle = bg
          c.fillRect(0, y0, w, H)
        } else {
          c.fillStyle = 'rgba(0,0,0,0.35)'
          c.fillRect(0, y0, w, H)
        }
        const p = new Path2D()
        const n = Math.ceil(w / cell / 2) + 1
        const iy = y0 + (H - cell) / 2
        for (let i = -n; i <= n; i++) unit(p, w / 2 + i * cell - cell / 2, iy)
        c.strokeStyle = ln
        c.lineWidth = lw
        c.lineJoin = 'miter'
        c.lineCap = 'square'
        c.stroke(p)
        c.fillStyle = ln
        c.fillRect(0, y0 + u * 0.3, w, lw)
        c.fillRect(0, y0 + H - u * 0.3 - lw, w, lw)
        c.restore()
        // 端头方胜
        if (k > 0.98) {
          for (const x of [H * 0.9, w - H * 0.9]) {
            const d = H * 0.5
            c.save()
            c.translate(x, y0 + H / 2)
            c.rotate(Math.PI / 4)
            c.fillStyle = bg || 'rgba(0,0,0,0.5)'
            c.fillRect(-d / 2, -d / 2, d, d)
            c.strokeStyle = ln
            c.lineWidth = lw
            c.strokeRect(-d / 2, -d / 2, d, d)
            c.strokeRect(-d / 4, -d / 4, d / 2, d / 2)
            c.restore()
          }
        }
      }
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = s * 0.006
      if (m.b('top')) band(s * 0.025)
      if (m.b('bottom')) band(h - s * 0.025 - H)
      c.restore()
    }
  }),
  motion({
    id: 'dec-butterflies',
    name: '蝴蝶飞舞',
    cat: 'decor',
    sec: 8,
    build: 0.8,
    note: '几只蝴蝶从画外翩翩飞进来，沿各自的「8 字」弯曲路线绕着画面边缘飞舞，翅膀真实地扇动（上下翅分层、扇动时变窄、带翅脉纹和白色斑点），飞行方向随路线转向，偶尔停在空中慢慢扇两下。春天、花园、治愈、少女感、美妆、婚礼、「破茧成蝶」主题',
    params: [P.num('count', '数量', 4, 1, 10, 1), P.color('c1', '颜色 1', '#60A5FA'), P.color('c2', '颜色 2', '#F59E0B'), P.color('c3', '颜色 3', '#F472B6'), P.num('size', '大小', 100, 50, 200, 5, '%')],
    draw(m) {
      const { c, w, h, T } = m
      const s = S(m)
      const cols = [m.col('c1', '#60A5FA'), m.col('c2', '#F59E0B'), m.col('c3', '#F472B6')]
      const n = Math.round(clamp(m.n('count', 4), 1, 20))
      const SZ = clamp(m.n('size', 100) / 100, 0.2, 3)
      const pos = (i: number, tt: number): [number, number] => {
        const ph = hash(i, 1) * TAU
        const sp = 0.25 + hash(i, 2) * 0.15
        const a = tt * sp + ph
        // 绕边缘的 8 字（中间留空）
        const ex = Math.sin(a) * 0.42
        const ey = Math.sin(a * 2) * 0.18 + (i % 2 ? -0.22 : 0.26)
        return [w * (0.5 + ex), h * (0.5 + ey)]
      }
      for (let i = 0; i < n; i++) {
        const k = m.k(i * 0.25, 0.8, E.out3)
        if (k <= 0) continue
        let [x, y] = pos(i, T)
        // 进场：从画外飞入
        const fromX = i % 2 ? -s * 0.2 : w + s * 0.2
        x = lerp(fromX, x, k)
        y = lerp(h * (0.2 + hash(i, 3) * 0.6), y, k)
        const [nx, ny] = pos(i, T + 0.05)
        const dir = Math.atan2(ny - y, nx - x)
        const hover = Math.sin(T * 0.7 + i * 2) > 0.85
        const flap = Math.abs(Math.sin(T * (hover ? 5 : 13 + hash(i, 4) * 4) + i))
        const R = s * 0.05 * SZ * (0.8 + hash(i, 5) * 0.4)
        const col = cols[i % cols.length]
        c.save()
        c.translate(x, y)
        c.rotate(dir + Math.PI / 2)
        const wing = (sd: number): void => {
          c.save()
          c.scale(sd * (0.15 + flap * 0.85), 1)
          // 上翅
          c.beginPath()
          c.moveTo(0, -R * 0.1)
          c.bezierCurveTo(R * 0.6, -R * 1.3, R * 1.5, -R * 1.1, R * 1.25, -R * 0.15)
          c.bezierCurveTo(R * 1.1, R * 0.15, R * 0.4, R * 0.1, 0, R * 0.05)
          c.fillStyle = lin(c, 0, 0, R * 1.4, -R, [shade(col, -0.35), col, mixColor(col, '#FFFFFF', 0.3)])
          c.fill()
          // 下翅
          c.beginPath()
          c.moveTo(0, R * 0.05)
          c.bezierCurveTo(R * 0.8, R * 0.1, R * 1.05, R * 0.75, R * 0.55, R * 0.95)
          c.bezierCurveTo(R * 0.25, R * 1.05, R * 0.05, R * 0.6, 0, R * 0.3)
          c.fillStyle = lin(c, 0, 0, R, R, [shade(col, -0.3), mixColor(col, '#FFFFFF', 0.1)])
          c.fill()
          // 翅脉 + 边缘白斑
          c.strokeStyle = 'rgba(20,16,30,0.55)'
          c.lineWidth = Math.max(0.8, R * 0.05)
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(R * 1.05, -R * 0.75)
          c.moveTo(0, 0)
          c.lineTo(R * 1.2, -R * 0.25)
          c.moveTo(0, R * 0.1)
          c.lineTo(R * 0.6, R * 0.8)
          c.stroke()
          dot(c, R * 1.08, -R * 0.55, R * 0.08, 'rgba(255,255,255,0.85)')
          dot(c, R * 0.9, -R * 0.85, R * 0.06, 'rgba(255,255,255,0.85)')
          c.restore()
        }
        c.save()
        c.globalAlpha *= 0.95
        wing(-1)
        wing(1)
        c.restore()
        // 身体 + 触角
        fillRR(c, -R * 0.07, -R * 0.45, R * 0.14, R * 1.1, R * 0.07, '#1F1A24')
        c.strokeStyle = '#1F1A24'
        c.lineWidth = Math.max(0.8, R * 0.04)
        c.beginPath()
        c.moveTo(0, -R * 0.42)
        c.quadraticCurveTo(-R * 0.15, -R * 0.8, -R * 0.3, -R * 0.85)
        c.moveTo(0, -R * 0.42)
        c.quadraticCurveTo(R * 0.15, -R * 0.8, R * 0.3, -R * 0.85)
        c.stroke()
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-papercut',
    name: '剪纸窗花角',
    cat: 'decor',
    sec: 6,
    build: 1.2,
    note: '红色剪纸窗花贴在画面两个对角：扇形的剪纸像折纸打开一样从角上「展开」，纸面镂空出同心弧、水滴形花瓣、小圆孔和锯齿边（真的透出底下的画面），边缘一圈细细的锯齿牙，纸张带一点投影像贴在玻璃上。春节、新年、元宵、婚庆、非遗手工、国风品牌',
    params: [P.color('paper', '纸色', '#D61F26'), P.pick('pair', '位置', 'tl-br', [['tl-br', '左上 + 右下'], ['tr-bl', '右上 + 左下'], ['top', '上方两角'], ['all', '四个角']]), P.num('size', '大小', 100, 50, 160, 5, '%')],
    draw(m) {
      const { c, w, h, t } = m
      const s = S(m)
      const paper = m.col('paper', '#D61F26')
      const pair = m.s('pair', 'tl-br')
      const R = s * 0.32 * clamp(m.n('size', 100) / 100, 0.3, 2)
      const all: Record<string, Array<[number, number, number]>> = {
        'tl-br': [
          [0, 0, 0],
          [w, h, Math.PI]
        ],
        'tr-bl': [
          [w, 0, Math.PI / 2],
          [0, h, -Math.PI / 2]
        ],
        top: [
          [0, 0, 0],
          [w, 0, Math.PI / 2]
        ],
        all: [
          [0, 0, 0],
          [w, 0, Math.PI / 2],
          [w, h, Math.PI],
          [0, h, -Math.PI / 2]
        ]
      }
      const list = all[pair] ?? all['tl-br']
      // 一张扇形剪纸（第一象限，0..π/2），镂空用 evenodd
      const cut = (): Path2D => {
        const p = new Path2D()
        // 外轮廓：锯齿边扇形
        const N = 36
        p.moveTo(0, 0)
        for (let i = 0; i <= N; i++) {
          const a = (i / N) * (Math.PI / 2)
          const rr = R * (i % 2 ? 0.97 : 1)
          p.lineTo(Math.cos(a) * rr, Math.sin(a) * rr)
        }
        p.closePath()
        // 同心弧镂空带
        for (const [r0, r1] of [
          [0.84, 0.9],
          [0.36, 0.41]
        ]) {
          const a0 = 0.08
          const a1 = Math.PI / 2 - 0.08
          p.moveTo(Math.cos(a0) * R * r1, Math.sin(a0) * R * r1)
          p.arc(0, 0, R * r1, a0, a1)
          p.arc(0, 0, R * r0, a1, a0, true)
          p.closePath()
        }
        // 水滴花瓣（放射状）
        const petals = 5
        for (let i = 0; i < petals; i++) {
          const a = ((i + 0.5) / petals) * (Math.PI / 2)
          const cx = Math.cos(a) * R * 0.62
          const cy = Math.sin(a) * R * 0.62
          const L = R * 0.15
          const dx = Math.cos(a)
          const dy = Math.sin(a)
          const nx = -dy
          const ny = dx
          p.moveTo(cx - dx * L, cy - dy * L)
          p.quadraticCurveTo(cx + nx * L * 0.7, cy + ny * L * 0.7, cx + dx * L, cy + dy * L)
          p.quadraticCurveTo(cx - nx * L * 0.7, cy - ny * L * 0.7, cx - dx * L, cy - dy * L)
          p.closePath()
          // 花瓣间的小圆孔
          const b = ((i + 1) / petals) * (Math.PI / 2)
          if (i < petals - 1) {
            const hx = Math.cos(b) * R * 0.62
            const hy = Math.sin(b) * R * 0.62
            p.moveTo(hx + R * 0.025, hy)
            p.arc(hx, hy, R * 0.025, 0, TAU)
          }
        }
        // 外圈小孔
        for (let i = 0; i < 9; i++) {
          const a = ((i + 0.5) / 9) * (Math.PI / 2)
          const hx = Math.cos(a) * R * 0.76
          const hy = Math.sin(a) * R * 0.76
          p.moveTo(hx + R * 0.018, hy)
          p.arc(hx, hy, R * 0.018, 0, TAU)
        }
        // 角心花：四瓣
        for (let i = 0; i < 3; i++) {
          const a = ((i + 0.5) / 3) * (Math.PI / 2)
          const hx = Math.cos(a) * R * 0.2
          const hy = Math.sin(a) * R * 0.2
          p.moveTo(hx + R * 0.045, hy)
          p.ellipse(hx, hy, R * 0.045, R * 0.022, a, 0, TAU)
        }
        return p
      }
      const path = cut()
      list.forEach(([x, y, rot], i) => {
        const k = m.k(i * 0.18, 0.9, E.outBack)
        if (k <= 0) return
        c.save()
        c.translate(x, y)
        c.rotate(rot)
        // 展开：沿扇形角度方向从窄到宽
        c.rotate((1 - clamp(k)) * -0.6)
        c.scale(clamp(k, 0, 1.1), 1)
        c.rotate(Math.sin(t * 0.8 + i) * 0.006)
        c.shadowColor = 'rgba(0,0,0,0.4)'
        c.shadowBlur = s * 0.01
        c.shadowOffsetX = s * 0.003
        c.shadowOffsetY = s * 0.004
        c.fillStyle = lin(c, 0, 0, R, R, [mixColor(paper, '#FFFFFF', 0.12), paper, shade(paper, -0.2)])
        c.fill(path, 'evenodd')
        c.restore()
      })
    }
  }),
  motion({
    id: 'dec-vhs',
    name: 'VHS 录像带',
    cat: 'decor',
    sec: 8,
    build: 0.6,
    note: '老式录像机播放画面的叠层：左上角绿色 / 白色的「PLAY ▶」屏显字（带像素感描边），右上角「SP」，左下角是录制日期、右下角时间码在走；画面里一条带噪点的跟踪干扰带不时从下往上滚过，带一簇横向噪线；整体叠一层细扫描线和轻微色偏。复古、怀旧、90 年代、家庭录像、回忆杀、蒸汽波',
    params: [P.text('mode', '左上屏显', 'PLAY'), P.text('date', '日期', 'OCT. 04 1998'), P.color('osd', '屏显色', '#F8FAFC'), P.flag('lines', '扫描线', true)],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const osd = m.col('osd', '#F8FAFC')
      const k = m.k(0, 0.3, E.lin)
      if (k <= 0) return
      const fs = s * 0.05
      const pad = s * 0.06
      const o = (str: string, x: number, y: number, al: CanvasTextAlign): number =>
        text(c, str, x, y, { size: fs, weight: 800, fam: 'mono', color: osd, align: al, stroke: 'rgba(0,0,0,0.85)', sw: fs * 0.12, ls: fs * 0.05 })
      c.save()
      c.globalAlpha *= k
      const mode = m.s('mode')
      if (mode && (T > 2.5 || Math.sin(t * 6) > -0.3)) {
        const mw = o(mode, pad, pad + fs * 0.5, 'left')
        // 播放三角
        const tx = pad + mw + fs * 0.5
        const ty = pad + fs * 0.5
        c.beginPath()
        c.moveTo(tx, ty - fs * 0.38)
        c.lineTo(tx + fs * 0.6, ty)
        c.lineTo(tx, ty + fs * 0.38)
        c.closePath()
        c.lineWidth = fs * 0.12
        c.strokeStyle = 'rgba(0,0,0,0.85)'
        c.stroke()
        c.fillStyle = osd
        c.fill()
      }
      o('SP', w - pad, pad + fs * 0.5, 'right')
      if (m.s('date')) o(m.s('date'), pad, h - pad - fs * 0.5, 'left')
      const tot = 7 * 60 + 12 + T
      const p2 = (v: number): string => String(Math.floor(v)).padStart(2, '0')
      o(`${p2(tot / 3600)}:${p2((tot % 3600) / 60)}:${p2(tot % 60)}`, w - pad, h - pad - fs * 0.5, 'right')
      c.restore()
      // 跟踪干扰带：周期性从下往上
      const per = 4.5
      const q = ((T + 1.5) % per) / 1.4
      if (q < 1) {
        const by = lerp(h * 1.05, -h * 0.1, q)
        const bh = s * 0.07
        c.save()
        c.globalAlpha *= k
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, 0, by - bh, 0, by + bh, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.12)', 'rgba(255,255,255,0)'])
        c.fillRect(0, by - bh, w, bh * 2)
        const fr = Math.floor(T * 30)
        for (let i = 0; i < 26; i++) {
          const yy = by - bh + hash(fr, i) * bh * 2
          const xx = hash(fr, i + 40) * w
          const ww = s * (0.02 + hash(fr, i + 80) * 0.18)
          c.fillStyle = `rgba(255,255,255,${0.15 + hash(fr, i + 120) * 0.4})`
          c.fillRect(xx, yy, ww, Math.max(1, s * 0.002))
        }
        c.restore()
      }
      if (m.b('lines')) {
        c.save()
        c.globalAlpha *= k
        c.fillStyle = 'rgba(0,0,0,0.12)'
        const step = Math.max(3, s * 0.006)
        for (let y = 0; y < h; y += step) c.fillRect(0, y, w, step * 0.4)
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = 'rgba(255,0,80,0.03)'
        c.fillRect(0, 0, w, h)
        c.restore()
      }
    }
  }),
  motion({
    id: 'dec-snowflakes',
    name: '冰晶雪花',
    cat: 'decor',
    sec: 8,
    build: 0.8,
    note: '几朵精致的大号六角冰晶雪花挂在画面四角附近，每朵按「主枝 → 侧枝 → 末梢」一层层长出来，带冰蓝到白的渐变描边和中心六边形，长好后缓缓自转并闪过一点星光；同时有一些小雪花慢慢飘落。冬天、圣诞、初雪、冰雪主题、清凉 / 薄荷产品、冷饮',
    params: [P.color('ice', '冰晶色', '#BFE8FF'), P.num('count', '飘落小雪数量', 30, 0, 80, 1), P.num('size', '大小', 100, 50, 180, 5, '%')],
    draw(m) {
      const { c, w, h, T, t } = m
      const s = S(m)
      const ice = m.col('ice', '#BFE8FF')
      const SZ = clamp(m.n('size', 100) / 100, 0.2, 3)
      const flakeP = (R: number, k: number, seed: number): Path2D => {
        const p = new Path2D()
        const k1 = clamp(k * 2.2)
        const k2 = clamp(k * 2.2 - 0.7)
        const k3 = clamp(k * 2.2 - 1.3)
        for (let a = 0; a < 6; a++) {
          const ang = (a / 6) * TAU
          const dx = Math.cos(ang)
          const dy = Math.sin(ang)
          p.moveTo(dx * R * 0.16, dy * R * 0.16)
          p.lineTo(dx * R * k1, dy * R * k1)
          // 两对侧枝 + 一对末梢
          for (const [at, len, kk] of [
            [0.42, 0.3 + hash(seed, 1) * 0.08, k2],
            [0.68, 0.22, k2],
            [0.86, 0.1, k3]
          ] as Array<[number, number, number]>) {
            if (kk <= 0) continue
            const bx = dx * R * at
            const by = dy * R * at
            for (const sd of [-1, 1]) {
              const ba = ang + sd * 0.95
              p.moveTo(bx, by)
              p.lineTo(bx + Math.cos(ba) * R * len * kk, by + Math.sin(ba) * R * len * kk)
            }
          }
        }
        // 中心六边形
        for (let a = 0; a <= 6; a++) {
          const ang = (a / 6) * TAU + Math.PI / 6
          const x = Math.cos(ang) * R * 0.17
          const y = Math.sin(ang) * R * 0.17
          if (a === 0) p.moveTo(x, y)
          else p.lineTo(x, y)
        }
        return p
      }
      const big: Array<[number, number, number]> = m.P
        ? [
          [0.14, 0.1, 0.12],
          [0.86, 0.2, 0.08],
          [0.86, 0.86, 0.11],
          [0.12, 0.78, 0.07]
        ]
        : [
          [0.08, 0.16, 0.1],
          [0.2, 0.08, 0.055],
          [0.92, 0.82, 0.1],
          [0.8, 0.92, 0.055]
        ]
      big.forEach(([fx, fy, rs], i) => {
        const k = m.k(i * 0.2, 1.4, E.out3)
        if (k <= 0) return
        const R = s * rs * SZ
        c.save()
        c.translate(w * fx, h * fy)
        c.rotate(t * 0.15 * (i % 2 ? -1 : 1) + i)
        const p = flakeP(R, k, i)
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.strokeStyle = 'rgba(30,60,90,0.35)'
        c.lineWidth = Math.max(2, R * 0.075)
        c.stroke(p)
        c.strokeStyle = lin(c, -R, -R, R, R, ['#FFFFFF', ice, mixColor(ice, '#3B82F6', 0.3), '#FFFFFF'])
        c.lineWidth = Math.max(1.5, R * 0.045)
        c.stroke(p)
        c.restore()
        // 星光一闪
        const tw = Math.pow(Math.max(0, Math.sin(t * 1.3 + i * 2.1)), 16)
        if (k >= 1 && tw > 0.02) {
          c.save()
          c.globalCompositeOperation = 'lighter'
          const gx = w * fx + R * 0.6
          const gy = h * fy - R * 0.4
          const g = R * 0.5 * tw
          c.fillStyle = radial(c, gx, gy, 0, g, ['rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'])
          c.fillRect(gx - g, gy - g, g * 2, g * 2)
          c.fillStyle = 'rgba(255,255,255,0.9)'
          c.fillRect(gx - g, gy - 1, g * 2, 2)
          c.fillRect(gx - 1, gy - g, 2, g * 2)
          c.restore()
        }
      })
      // 飘落小雪
      const n = Math.round(clamp(m.n('count', 30), 0, 200))
      const ka = m.k(0.3, 0.8, E.out2)
      if (ka > 0 && n > 0) {
        const p = new Path2D()
        for (let i = 0; i < n; i++) {
          const q = fract(hash(i, 11) + T * (0.04 + hash(i, 12) * 0.04))
          const x = w * hash(i, 13) + Math.sin(T * (0.6 + hash(i, 14)) + i) * s * 0.02
          const y = lerp(-h * 0.05, h * 1.05, q)
          const r = s * (0.002 + hash(i, 15) * 0.004)
          p.moveTo(x + r, y)
          p.arc(x, y, r, 0, TAU)
        }
        c.fillStyle = `rgba(255,255,255,${0.85 * ka})`
        c.fill(p)
      }
    }
  }),
  motion({
    id: 'dec-ribbon-banner',
    name: '飘带横幅',
    cat: 'decor',
    sec: 6,
    build: 1.4,
    note: '经典的折角飘带横幅：中间一条宽缎带从中心向两边展开，两端各有一截往后折的燕尾（带深色折痕三角），缎带略带弧度像被风吹起，表面有光泽渐变；横幅上的文字随展开逐字显现，最后两侧各飘出几颗小星星。开业大吉、恭喜获奖、生日快乐、活动标题、节日祝福、栏目名',
    params: [P.text('text', '横幅文字', '恭喜发财 · 万事如意'), P.color('rib', '缎带色', '#DC2626'), P.color('ink', '文字色', '#FDE68A'), P.num('py', '纵向位置', 0.8, 0.1, 0.92, 0.01), P.num('arch', '弧度', 1, 0, 2, 0.1)],
    draw(m) {
      const { c, w, h } = m
      const s = S(m)
      const rib = m.col('rib', '#DC2626')
      const ink = m.col('ink', '#FDE68A')
      const cy = h * clamp(m.n('py', 0.8), 0.05, 0.95)
      const arch = m.n('arch', 1)
      const k = m.k(0, 0.9, E.out3)
      if (k <= 0) return
      const str = m.s('text')
      const fs = s * (m.P ? 0.055 : 0.06)
      setFont(c, fs, 900, 'sans')
      const tw = Math.min(c.measureText(str).width, w * 0.72)
      const BW = Math.max(tw + fs * 3, s * 0.5)
      const BH = fs * 2
      const bend = s * 0.03 * arch
      // 中心缎带按弧线：y(x) = cy + bend * ((x-cx)/(BW/2))^2 （中间高两边低）
      const cx = w / 2
      const half = (BW / 2) * k
      const yAt = (x: number): number => cy - bend + bend * Math.pow((x - cx) / (BW / 2), 2)
      const seg = (xa: number, xb: number, top: number, fill: string | CanvasGradient): void => {
        c.beginPath()
        const N = 24
        for (let i = 0; i <= N; i++) {
          const x = lerp(xa, xb, i / N)
          const y = yAt(x) - top
          if (i === 0) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        for (let i = N; i >= 0; i--) {
          const x = lerp(xa, xb, i / N)
          c.lineTo(x, yAt(x) - top + BH)
        }
        c.closePath()
        c.fillStyle = fill
        c.fill()
      }
      c.save()
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = s * 0.012
      c.shadowOffsetY = s * 0.005
      // 燕尾（在主带后面、低一点）
      const ke = m.k(0.6, 0.4, E.out3)
      if (ke > 0) {
        for (const sd of [-1, 1]) {
          const x0 = cx + sd * (BW / 2 - fs * 0.6)
          const x1 = x0 + sd * fs * 2.4 * ke
          const y0 = yAt(cx + sd * BW / 2) + BH * 0.35
          c.beginPath()
          c.moveTo(x0, y0 - BH / 2)
          c.lineTo(x1, y0 - BH / 2)
          c.lineTo(x1 - sd * fs * 0.7 * ke, y0)
          c.lineTo(x1, y0 + BH / 2)
          c.lineTo(x0, y0 + BH / 2)
          c.closePath()
          c.fillStyle = shade(rib, -0.18)
          c.fill()
          // 折痕三角
          c.save()
          c.shadowColor = 'transparent'
          c.beginPath()
          c.moveTo(x0, y0 + BH / 2)
          c.lineTo(x0 + sd * fs * 0.6, yAt(cx + sd * BW / 2) + BH / 2)
          c.lineTo(x0 + sd * fs * 0.6, y0 + BH / 2)
          c.closePath()
          c.fillStyle = shade(rib, -0.5)
          c.fill()
          c.restore()
        }
      }
      seg(cx - half, cx + half, BH / 2, lin(c, 0, cy - bend - BH / 2, 0, cy - bend + BH / 2, [mixColor(rib, '#FFFFFF', 0.28), rib, shade(rib, -0.25)]))
      c.restore()
      // 上下细金线
      c.strokeStyle = rgba(ink, 0.7)
      c.lineWidth = Math.max(1, s * 0.0018)
      for (const off of [BH * 0.14, BH * 0.86]) {
        c.beginPath()
        for (let i = 0; i <= 24; i++) {
          const x = lerp(cx - half + fs * 0.3, cx + half - fs * 0.3, i / 24)
          const y = yAt(x) - BH / 2 + off
          if (i === 0) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        c.stroke()
      }
      // 文字：沿弧逐字
      const kt = m.k(0.5, 0.8, E.lin)
      if (kt > 0 && str) {
        const chs = Array.from(str)
        setFont(c, fs, 900, 'sans')
        const full = c.measureText(str).width
        const sc = Math.min(1, (w * 0.72) / full)
        let x = cx - (full * sc) / 2
        chs.forEach((ch, i) => {
          const cw = c.measureText(ch).width * sc
          const a = clamp(kt * chs.length - i)
          if (a > 0) {
            const mx = x + cw / 2
            const y = yAt(mx) + fs * 0.04
            const ang = Math.atan((2 * bend * (mx - cx)) / Math.pow(BW / 2, 2))
            c.save()
            c.translate(mx, y + (1 - a) * fs * 0.3)
            c.rotate(ang)
            c.scale(sc, sc)
            text(c, ch, 0, 0, { size: fs, weight: 900, fam: 'sans', color: ink, a, stroke: shade(rib, -0.45), sw: fs * 0.06 })
            c.restore()
          }
          x += cw
        })
      }
      // 小星星
      const ks = m.k(1.3, 0.5, E.outBack)
      if (ks > 0) {
        for (let i = 0; i < 3; i++) {
          for (const sd of [-1, 1]) {
            const x = cx + sd * (BW / 2 + fs * (1.2 + i * 0.9))
            const y = yAt(cx + sd * BW / 2) - BH * (0.9 + i * 0.45)
            c.save()
            c.translate(x, y)
            c.scale(ks, ks)
            c.rotate(i * 0.4)
            c.fillStyle = ink
            star(c, 0, 0, fs * (0.32 - i * 0.07), fs * (0.14 - i * 0.03))
            c.fill()
            c.restore()
          }
        }
      }
    }
  })
  // C-NEXT
]

export const DECOR: MotionAssetDef[] = [...DECOR_A, ...DECOR_B, ...DECOR_C]
