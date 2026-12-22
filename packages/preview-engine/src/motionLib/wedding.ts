/**
 * 题材动效 · 婚礼（wd-）：婚礼快剪 / 婚礼 MV / 跟拍 / 婚礼口播的 30 个独立设计——
 * 西式一套：象牙白纸张 + 香槟金金属渐变 + 玫瑰 / 尤加利叶 + 衬线中文 + 花体英文（请柬、花环、日历、誓言、对戒、香槟塔、蕾丝……）；
 * 中式一套：中国红 + 描金 + 祥云 / 回纹 / 剪纸（囍字、敬茶、喜框、祥云转场……）。
 * 每个动效自己的构图和动作，不共用模板。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  P,
  TAU,
  bell,
  circle,
  clamp,
  confetti,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  heart,
  lerp,
  lin,
  line,
  measure,
  motion,
  paper,
  photo,
  polyline,
  radial,
  rgba,
  rr,
  setFont,
  shade,
  shadow,
  noShadow,
  shock,
  sparkle,
  strokeRR,
  text,
  twinkles,
  zone,
  type C,
  type Pt,
  type TO
} from './kit'

const IVORY = '#FBF6EE'
const BLUSH = '#F2C4C0'
const ROSE = '#D9727F'
const WINE = '#8E2C3E'
const SAGE = '#A3B59C'
const EUCA = '#6F8F7E'
const COCOA = '#3B2C28'
const CRED = '#B5121F'
const CRED_D = '#6E0910'
const GOLD = '#E3B866'

// ── 共用小工具 ───────────────────────────────────────────────────────

/** 香槟金金属渐变（y0 → y1 竖向，中间一道暗带，像压了箔的金） */
function goldG(c: C, y0: number, y1: number): CanvasGradient {
  return lin(c, 0, y0, 0, y1, [
    [0, '#FFF4D2'],
    [0.38, '#EBC57A'],
    [0.56, '#B8873A'],
    [0.78, '#E9C27A'],
    [1, '#FFF0C8']
  ])
}

/** 横向的金（细线、分隔线用） */
function goldH(c: C, x0: number, x1: number, a = 1): CanvasGradient {
  return lin(c, x0, 0, x1, 0, [rgba('#B8873A', 0), rgba('#E9C27A', a), rgba('#FFF2CC', a), rgba('#E9C27A', a), rgba('#B8873A', 0)])
}

/** 一朵俯视玫瑰：外圈 5 瓣 + 内圈 4 瓣 + 中心卷边 */
function rose(c: C, x: number, y: number, r: number, col: string, rot = 0): void {
  if (r <= 0) return
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  const dark = shade(col, -0.28)
  const light = shade(col, 0.3)
  for (let i = 0; i < 5; i++) {
    c.save()
    c.rotate((i * TAU) / 5)
    c.beginPath()
    c.ellipse(0, -r * 0.52, r * 0.52, r * 0.56, 0, 0, TAU)
    c.fillStyle = radial(c, 0, -r * 0.2, r * 0.1, r * 1.05, [light, col, dark])
    c.fill()
    c.restore()
  }
  for (let i = 0; i < 4; i++) {
    c.save()
    c.rotate((i * TAU) / 4 + 0.6)
    c.beginPath()
    c.ellipse(0, -r * 0.28, r * 0.34, r * 0.36, 0, 0, TAU)
    c.fillStyle = radial(c, 0, -r * 0.05, 0, r * 0.62, [shade(col, 0.42), shade(col, 0.08), dark])
    c.fill()
    c.restore()
  }
  c.strokeStyle = rgba(shade(col, -0.45), 0.7)
  c.lineWidth = Math.max(1, r * 0.06)
  c.lineCap = 'round'
  for (let j = 0; j < 3; j++) {
    c.beginPath()
    c.arc(0, 0, r * (0.1 + j * 0.09), j * 2.1, j * 2.1 + Math.PI * 1.25)
    c.stroke()
  }
  c.restore()
}

/** 尖叶（round=true 画尤加利那种圆叶） */
function leaf(c: C, x: number, y: number, len: number, rot: number, col: string, round = false): void {
  if (len <= 0) return
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.beginPath()
  if (round) c.ellipse(len * 0.5, 0, len * 0.5, len * 0.4, 0, 0, TAU)
  else {
    c.moveTo(0, 0)
    c.quadraticCurveTo(len * 0.45, -len * 0.34, len, 0)
    c.quadraticCurveTo(len * 0.45, len * 0.34, 0, 0)
  }
  c.fillStyle = lin(c, 0, -len * 0.3, 0, len * 0.3, [shade(col, 0.22), col, shade(col, -0.22)])
  c.fill()
  c.strokeStyle = 'rgba(255,255,255,0.28)'
  c.lineWidth = Math.max(0.6, len * 0.035)
  c.beginPath()
  c.moveTo(len * 0.06, 0)
  c.lineTo(len * 0.86, 0)
  c.stroke()
  c.restore()
}

/** 一枝叶子：茎从 (x,y) 朝 ang 长出去，k 是生长进度（叶子跟着茎依次冒出来） */
function sprig(c: C, x: number, y: number, len: number, ang: number, k: number, col: string, bend = 0.14, round = false): void {
  if (k <= 0) return
  const ex = x + Math.cos(ang) * len
  const ey = y + Math.sin(ang) * len
  const bx = (x + ex) / 2 + Math.cos(ang + Math.PI / 2) * len * bend
  const by = (y + ey) / 2 + Math.sin(ang + Math.PI / 2) * len * bend
  const at = (t: number): Pt => [(1 - t) * (1 - t) * x + 2 * (1 - t) * t * bx + t * t * ex, (1 - t) * (1 - t) * y + 2 * (1 - t) * t * by + t * t * ey]
  const tan = (t: number): number => Math.atan2(2 * (1 - t) * (by - y) + 2 * t * (ey - by), 2 * (1 - t) * (bx - x) + 2 * t * (ex - bx))
  c.strokeStyle = shade(col, -0.3)
  c.lineWidth = Math.max(1, len * 0.025)
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x, y)
  for (let i = 1; i <= 16; i++) {
    const t = (i / 16) * clamp(k)
    const p = at(t)
    c.lineTo(p[0], p[1])
  }
  c.stroke()
  const n = 6
  for (let i = 0; i < n; i++) {
    const t = (i + 0.6) / (n + 0.4)
    const g = clamp((k - t) / 0.18)
    if (g <= 0) continue
    const [px, py] = at(t)
    const a = tan(t)
    const ll = len * 0.24 * (1 - t * 0.35) * E.outBack(g)
    leaf(c, px, py, ll, a - 0.75, i % 2 ? col : shade(col, 0.1), round)
    leaf(c, px, py, ll * 0.92, a + 0.75, i % 2 ? shade(col, -0.08) : col, round)
  }
  const gt = clamp((k - 0.9) / 0.1)
  if (gt > 0) {
    const [px, py] = at(1)
    leaf(c, px, py, len * 0.2 * gt, ang, col, round)
  }
}

/** 一片花瓣（flip 是翻转的纵向缩放，-1..1） */
function petal(c: C, x: number, y: number, s: number, rot: number, flip: number, col: string, a = 1): void {
  if (a <= 0.01) return
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.scale(1, Math.abs(flip) < 0.08 ? 0.08 * Math.sign(flip || 1) : flip)
  c.globalAlpha *= a
  c.beginPath()
  c.moveTo(0, s * 0.5)
  c.bezierCurveTo(-s * 0.62, s * 0.12, -s * 0.46, -s * 0.52, 0, -s * 0.36)
  c.bezierCurveTo(s * 0.46, -s * 0.52, s * 0.62, s * 0.12, 0, s * 0.5)
  c.closePath()
  c.fillStyle = radial(c, 0, s * 0.1, 0, s * 0.62, [shade(col, 0.35), col, shade(col, -0.2)])
  c.fill()
  c.restore()
}

/** 暖色散景光斑（lighter 叠加） */
function bokeh(c: C, seed: number, n: number, x: number, y: number, w: number, h: number, t: number, col: string, size: number, a: number): void {
  if (a <= 0.01) return
  c.save()
  c.globalCompositeOperation = 'lighter'
  for (let i = 0; i < n; i++) {
    const px = x + hash(i, seed) * w + Math.sin(t * 0.3 + i) * size
    const py = y + fract(hash(i, seed + 1) - t * 0.02 * (0.5 + hash(i, seed + 2))) * h
    const r = size * (0.4 + hash(i, seed + 3) * 0.9)
    const al = a * (0.3 + 0.7 * bell(fract(t * 0.15 + hash(i, seed + 4))))
    c.fillStyle = radial(c, px, py, 0, r, [rgba(col, al), rgba(col, al * 0.55), rgba(col, 0)])
    c.fillRect(px - r, py - r, r * 2, r * 2)
  }
  c.restore()
}

/** 分隔饰线：两段渐隐金线 + 中间菱形，k 从中间往两边展开 */
function divider(c: C, x: number, y: number, w: number, k: number, u: number, col = GOLD): void {
  if (k <= 0) return
  const hw = (w / 2) * k
  const d = u * 0.7
  c.fillStyle = lin(c, x - hw, 0, x - d * 2, 0, [rgba(col, 0), col])
  c.fillRect(x - hw, y - Math.max(0.5, u * 0.08), hw - d * 2, Math.max(1, u * 0.16))
  c.fillStyle = lin(c, x + d * 2, 0, x + hw, 0, [col, rgba(col, 0)])
  c.fillRect(x + d * 2, y - Math.max(0.5, u * 0.08), hw - d * 2, Math.max(1, u * 0.16))
  c.beginPath()
  c.moveTo(x, y - d)
  c.lineTo(x + d, y)
  c.lineTo(x, y + d)
  c.lineTo(x - d, y)
  c.closePath()
  c.fillStyle = col
  c.fill()
  dot(c, x - d * 1.6, y, d * 0.25, col)
  dot(c, x + d * 1.6, y, d * 0.25, col)
}

/** 按字折行（标点不放行首），给需要逐字打出 + 光标的段落用 */
function wrapChars(c: C, s: string, maxW: number, o: TO): string[] {
  const out: string[] = []
  let cur = ''
  for (const ch of Array.from(s)) {
    if (ch === '\n') {
      out.push(cur)
      cur = ''
      continue
    }
    const nx = cur + ch
    if (cur && measure(c, nx, o) > maxW && !/[，。！？、；：」』）》,.!?]/.test(ch)) {
      out.push(cur)
      cur = ch
    } else cur = nx
  }
  if (cur) out.push(cur)
  return out
}

/** 心形曲线上的点（t 0..TAU，r 约等于半宽） */
function heartPt(t: number, r: number): Pt {
  const s = Math.sin(t)
  return [(16 * s * s * s * r) / 16, (-(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * r) / 16]
}

/** 立体戒圈（rot 是倾斜，pal 是金属色 [亮, 中, 暗]），gem=true 顶上镶一颗钻 */
function ringBand(c: C, x: number, y: number, r: number, rot: number, pal: [string, string, string], gem: boolean, t: number): void {
  const ry = r * 0.9
  const lw = r * 0.2
  c.save()
  c.translate(x, y)
  c.rotate(rot)
  c.lineWidth = lw
  c.strokeStyle = lin(c, -r, -ry, r, ry, [pal[0], pal[1], pal[2], pal[1], pal[0]])
  c.beginPath()
  c.ellipse(0, 0, r, ry, 0, 0, TAU)
  c.stroke()
  c.lineWidth = Math.max(1, lw * 0.14)
  c.strokeStyle = rgba(shade(pal[2], -0.4), 0.55)
  c.beginPath()
  c.ellipse(0, 0, r - lw * 0.5, ry - lw * 0.5, 0, 0, TAU)
  c.stroke()
  c.lineCap = 'round'
  c.strokeStyle = 'rgba(255,255,255,0.85)'
  c.lineWidth = lw * 0.16
  c.beginPath()
  c.ellipse(0, 0, r + lw * 0.22, ry + lw * 0.22, 0, Math.PI * 1.08, Math.PI * 1.42)
  c.stroke()
  c.strokeStyle = 'rgba(255,255,255,0.45)'
  c.lineWidth = lw * 0.22
  c.beginPath()
  c.ellipse(0, 0, r, ry, 0, Math.PI * 0.12, Math.PI * 0.36)
  c.stroke()
  if (gem) {
    const g = r * 0.2
    const gy = -ry - lw * 0.45
    // 爪镶
    c.fillStyle = pal[1]
    c.fillRect(-g * 0.75, gy + g * 0.15, g * 1.5, g * 0.55)
    c.beginPath()
    c.moveTo(-g, gy)
    c.lineTo(-g * 0.55, gy - g * 0.55)
    c.lineTo(g * 0.55, gy - g * 0.55)
    c.lineTo(g, gy)
    c.lineTo(0, gy + g * 0.95)
    c.closePath()
    c.fillStyle = lin(c, -g, gy - g, g, gy + g, ['#FFFFFF', '#D7ECFF', '#9FC3E8', '#FFFFFF'])
    c.fill()
    c.strokeStyle = 'rgba(120,150,190,0.7)'
    c.lineWidth = Math.max(0.6, g * 0.06)
    c.beginPath()
    c.moveTo(-g, gy)
    c.lineTo(g, gy)
    c.moveTo(-g * 0.55, gy - g * 0.55)
    c.lineTo(-g * 0.25, gy)
    c.lineTo(0, gy + g * 0.95)
    c.lineTo(g * 0.25, gy)
    c.lineTo(g * 0.55, gy - g * 0.55)
    c.stroke()
    const tw = bell(fract(t * 0.45))
    sparkle(c, g * 0.35, gy - g * 0.35, g * 1.6 * tw, '#FFFFFF', tw)
  }
  c.restore()
}

const WEDDING_A: MotionAssetDef[] = [
  motion({
    id: 'wd-invite-open',
    name: '请柬展开',
    cat: 'wedding',
    sec: 7,
    build: 3.4,
    note: '实体请柬开封：一只粉调信封浮上来，封口的酒红火漆印跟着封盖一起往上翻开（翻过去之后藏到信封后面），象牙白请柬卡从信封口慢慢抽出来，信封往下退场，卡片落到画面中间放大；卡上金色双线框 + 角落叶枝，依次浮出 WEDDING INVITATION、两个人的名字（中间花体金色 &）、日期和地点。婚礼请柬、官宣、婚礼快剪开场用',
    params: [
      P.text('top', '眉题', 'WEDDING INVITATION'),
      P.text('names', '新人（& 分隔）', '陈默 & 林夏'),
      P.text('date', '日期', '2026 . 10 . 01'),
      P.text('place', '地点', '杭州 · 西子湖畔'),
      P.accent(WINE)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', WINE)
      const W = m.P ? z.W * 0.82 : u * 58
      const H = W * 0.64
      const cx = w / 2
      const cy = m.P ? h * 0.47 : h * 0.54
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const kFlap = m.k(0.8, 0.7, E.io2)
      const kPull = m.k(1.4, 1.1, E.io3)
      const kOut = m.k(2.4, 0.8, E.io3)
      const ex = cx - W / 2
      const ey = cy - H / 2 + (1 - kIn) * u * 10 + kOut * H * 0.9
      const envA = clamp(kIn) * (1 - kOut)
      const flapY = Math.cos(kFlap * Math.PI)
      const cw = W * 0.88
      const ch = H * 0.94
      // 卡片：先从信封里往上抽，再落到画面中间放大
      const pullY = ey + H * 0.08 - kPull * H * 0.72
      const cardCy = lerp(pullY + ch / 2, cy, kOut)
      const cardS = lerp(1, m.P ? 1.12 : 1.18, kOut)
      const back = (): void => {
        c.save()
        c.globalAlpha = m.A * envA
        shadow(c, 'rgba(0,0,0,0.35)', u * 4, u * 1.2)
        fillRR(c, ex, ey, W, H, u * 0.8, lin(c, 0, ey, 0, ey + H, ['#D8A39C', '#C78C86']))
        noShadow(c)
        c.restore()
      }
      const flap = (): void => {
        if (envA <= 0) return
        c.save()
        c.globalAlpha = m.A * envA
        const tipY = ey + H * 0.6 * flapY
        c.beginPath()
        c.moveTo(ex, ey)
        c.lineTo(ex + W, ey)
        c.lineTo(cx, tipY)
        c.closePath()
        c.fillStyle = flapY > 0 ? lin(c, 0, ey, 0, tipY, ['#F3D3CC', '#E7B9B1']) : lin(c, 0, tipY, 0, ey, ['#C98F88', '#B9817B'])
        c.fill()
        c.strokeStyle = 'rgba(120,60,55,0.25)'
        c.lineWidth = Math.max(1, u * 0.15)
        c.stroke()
        // 火漆印跟着封盖尖走（翻过去就被压扁到背面）
        if (flapY > 0.05) {
          const sr = H * 0.12
          c.save()
          c.translate(cx, tipY - sr * 0.2 * flapY)
          c.scale(1, flapY)
          c.beginPath()
          for (let i = 0; i <= 28; i++) {
            const a = (i / 28) * TAU
            const rr2 = sr * (1 + (hash(i, 5) - 0.5) * 0.12)
            if (i) c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2)
            else c.moveTo(rr2, 0)
          }
          c.closePath()
          c.fillStyle = radial(c, -sr * 0.3, -sr * 0.3, 0, sr * 1.3, [shade(acc, 0.25), acc, shade(acc, -0.4)])
          c.fill()
          c.strokeStyle = rgba(shade(acc, -0.5), 0.6)
          c.lineWidth = sr * 0.07
          circle(c, 0, 0, sr * 0.68)
          c.stroke()
          heart(c, 0, sr * 0.02, sr * 0.62)
          c.fillStyle = rgba(shade(acc, 0.35), 0.9)
          c.fill()
          c.restore()
        }
        c.restore()
      }
      const pocket = (): void => {
        if (envA <= 0) return
        c.save()
        c.globalAlpha = m.A * envA
        c.beginPath()
        c.moveTo(ex, ey + H * 0.2)
        c.lineTo(cx, ey + H * 0.6)
        c.lineTo(ex + W, ey + H * 0.2)
        c.lineTo(ex + W, ey + H)
        c.lineTo(ex, ey + H)
        c.closePath()
        c.fillStyle = lin(c, 0, ey + H * 0.2, 0, ey + H, ['#F0CBC4', '#E2AEA6'])
        c.fill()
        c.strokeStyle = 'rgba(120,60,55,0.22)'
        c.lineWidth = Math.max(1, u * 0.15)
        c.beginPath()
        c.moveTo(ex, ey + H)
        c.lineTo(cx, ey + H * 0.6)
        c.lineTo(ex + W, ey + H)
        c.stroke()
        c.restore()
      }
      const card = (): void => {
        if (kPull <= 0) return
        c.save()
        c.translate(cx, cardCy)
        c.scale(cardS, cardS)
        const x0 = -cw / 2
        const y0 = -ch / 2
        paper(c, x0, y0, cw, ch, u * 0.6, { tone: [IVORY, '#F1E8DA'], seed: 7 })
        strokeRR(c, x0 + cw * 0.035, y0 + cw * 0.035, cw * 0.93, ch - cw * 0.07, u * 0.3, goldG(c, y0, y0 + ch), Math.max(1, u * 0.28))
        strokeRR(c, x0 + cw * 0.05, y0 + cw * 0.05, cw * 0.9, ch - cw * 0.1, u * 0.2, rgba(GOLD, 0.6), Math.max(0.8, u * 0.1))
        const kg = m.k(1.9, 1.2, E.out3)
        // 角花贴着边框走（一枝沿上 / 下边，一枝沿左 / 右边），不伸进文字区
        sprig(c, x0 + cw * 0.08, y0 + cw * 0.075, cw * 0.17, 0.08, kg, EUCA, 0.12, true)
        sprig(c, x0 + cw * 0.075, y0 + cw * 0.08, cw * 0.13, Math.PI / 2 - 0.1, kg, SAGE, -0.12)
        sprig(c, -x0 - cw * 0.08, -y0 - cw * 0.075, cw * 0.17, Math.PI + 0.08, kg, EUCA, 0.12, true)
        sprig(c, -x0 - cw * 0.075, -y0 - cw * 0.08, cw * 0.13, -Math.PI / 2 - 0.1, kg, SAGE, -0.12)
        rose(c, x0 + cw * 0.1, y0 + cw * 0.1, cw * 0.045 * E.outBack(clamp((kg - 0.3) / 0.4)), BLUSH, 0.4)
        rose(c, -x0 - cw * 0.1, -y0 - cw * 0.1, cw * 0.045 * E.outBack(clamp((kg - 0.3) / 0.4)), BLUSH, 1.2)
        const line1 = (t0: number): number => m.k(t0, 0.6, E.out3)
        const k1 = line1(2.0)
        text(c, m.s('top'), 0, -ch * 0.27 + (1 - k1) * u, { size: cw * 0.032, weight: 600, fam: 'en', color: shade(GOLD, -0.35), ls: cw * 0.012, a: k1, maxW: cw * 0.62 })
        divider(c, 0, -ch * 0.18, cw * 0.36, line1(2.1), u * 0.7)
        const k2 = line1(2.3)
        if (k2 > 0) {
          const parts = m.s('names').split(/[&＆]/).map((s) => s.trim())
          const ns = cw * 0.095
          const a = parts[0] ?? ''
          const b = parts[1] ?? ''
          const nf: TO = { size: ns, weight: 700, fam: 'serif', ls: ns * 0.08 }
          const wa = measure(c, a, nf)
          const wb = measure(c, b, nf)
          const amp = ns * 1.3
          const wamp = b ? amp * 1.2 : 0
          let total = wa + wb + wamp
          const f = Math.min(1, (cw * 0.84) / Math.max(1, total))
          total *= f
          c.save()
          c.translate(0, -ch * 0.04 + (1 - k2) * u * 1.5)
          c.scale(f, f)
          const x1 = -total / f / 2
          text(c, a, x1, 0, { ...nf, color: COCOA, align: 'left', a: k2 })
          if (b) {
            text(c, '&', x1 + wa + wamp / 2, ns * 0.05, { size: amp, weight: 400, fam: 'script', color: goldG(c, -amp * 0.5, amp * 0.5), a: k2 })
            text(c, b, x1 + wa + wamp, 0, { ...nf, color: COCOA, align: 'left', a: k2 })
          }
          c.restore()
        }
        const k3 = line1(2.6)
        text(c, m.s('date'), 0, ch * 0.14 + (1 - k3) * u, { size: cw * 0.046, weight: 600, fam: 'en', color: COCOA, ls: cw * 0.01, a: k3 })
        const k4 = line1(2.8)
        text(c, m.s('place'), 0, ch * 0.25 + (1 - k4) * u, { size: cw * 0.036, weight: 500, fam: 'serif', color: rgba(COCOA, 0.7), ls: cw * 0.008, a: k4, maxW: cw * 0.8 })
        c.restore()
      }
      back()
      if (flapY <= 0) flap()
      card()
      pocket()
      if (flapY > 0) flap()
      if (kOut > 0.6) twinkles(c, 21, 8, cx - cw * 0.65, cy - ch * 0.7, cw * 1.3, ch * 1.4, m.t, '#FFF1C9', u * 1.4)
    }
  }),

  motion({
    id: 'wd-name-wreath',
    name: '花环姓名',
    cat: 'wedding',
    sec: 6,
    build: 2.8,
    note: '花环名牌：一圈细金线先画成圆，两侧尤加利叶和尖叶顺着圆弧一片片长出来，底部和右上簇拥着几朵粉白玫瑰，圆心是一块柔和的象牙白底，上下两个名字用衬线字、中间夹一个花体金色 &，底部一行日期，四周有金色微光闪。新人介绍、婚礼主题标题用',
    params: [P.text('a', '名字一', '陈 默'), P.text('b', '名字二', '林 夏'), P.text('date', '日期', '10 · 01 · 2026'), P.accent(BLUSH)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', BLUSH)
      const cx = w / 2
      const cy = m.P ? h * 0.42 : h * 0.5
      const R = m.P ? z.W * 0.36 : u * 30
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      c.save()
      c.globalAlpha = m.A * kIn
      shadow(c, 'rgba(0,0,0,0.3)', R * 0.2, R * 0.04)
      dot(c, cx, cy, R * 0.9, radial(c, cx, cy - R * 0.3, 0, R, [rgba(IVORY, 0.95), rgba('#F4ECDF', 0.92)]))
      noShadow(c)
      c.restore()
      const kr = m.k(0.1, 1, E.io2)
      c.strokeStyle = goldG(c, cy - R, cy + R)
      c.lineWidth = Math.max(1, u * 0.3)
      c.beginPath()
      c.arc(cx, cy, R, Math.PI / 2, Math.PI / 2 + TAU * kr)
      c.stroke()
      c.strokeStyle = rgba(GOLD, 0.5)
      c.lineWidth = Math.max(0.8, u * 0.12)
      c.beginPath()
      c.arc(cx, cy, R * 0.84, -Math.PI / 2, -Math.PI / 2 + TAU * kr)
      c.stroke()
      // 叶子沿圆弧长：左边一长串从底往上，右边短一串
      const kl = m.k(0.4, 1.6, E.lin)
      const arcs: Array<[number, number, number]> = [
        [Math.PI * 0.62, Math.PI * 1.42, 13],
        [Math.PI * 0.38, -Math.PI * 0.12, 8]
      ]
      arcs.forEach(([a0, a1, n], ai) => {
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1)
          const g = clamp((kl - f * 0.85) / 0.18)
          if (g <= 0) continue
          const a = lerp(a0, a1, f)
          const px = cx + Math.cos(a) * R
          const py = cy + Math.sin(a) * R
          const dir = a1 > a0 ? 1 : -1
          const tang = a + (dir * Math.PI) / 2
          const len = R * (0.2 - f * 0.06) * E.outBack(g)
          const round = (i + ai) % 3 === 0
          leaf(c, px, py, len, tang - 0.55, i % 2 ? EUCA : SAGE, round)
          leaf(c, px, py, len * 0.85, tang + 0.6, i % 2 ? SAGE : EUCA, round)
          if (i % 3 === 1) dot(c, px + Math.cos(a) * len * 0.3, py + Math.sin(a) * len * 0.3, R * 0.018, GOLD)
        }
      })
      const kRo = (t0: number): number => E.outBack(m.k(t0, 0.5, E.lin))
      const roses: Array<[number, number, number, string, number]> = [
        [Math.PI * 0.5, 1, 0.13, acc, 1.2],
        [Math.PI * 0.62, 1.02, 0.1, IVORY, 1.35],
        [Math.PI * 0.38, 1.02, 0.095, shade(acc, -0.15), 1.45],
        [-Math.PI * 0.18, 1, 0.08, acc, 1.6],
        [-Math.PI * 0.06, 1.02, 0.06, IVORY, 1.7]
      ]
      for (const [a, rf, rs, col, t0] of roses) {
        rose(c, cx + Math.cos(a) * R * rf, cy + Math.sin(a) * R * rf, R * rs * kRo(t0), col, a * 2)
      }
      const ns = R * 0.25
      const ka = m.k(1, 0.6, E.out3)
      const kb = m.k(1.25, 0.6, E.out3)
      const kamp = m.k(1.45, 0.6, E.outBack)
      text(c, m.s('a'), cx, cy - R * 0.32 + (1 - ka) * u * 2, { size: ns, weight: 700, fam: 'serif', color: COCOA, a: ka, maxW: R * 1.4, ls: ns * 0.06 })
      c.save()
      c.translate(cx, cy + R * 0.02)
      c.scale(kamp, kamp)
      text(c, '&', 0, 0, { size: ns * 1.25, weight: 400, fam: 'script', color: goldG(c, -ns * 0.6, ns * 0.6) })
      c.restore()
      text(c, m.s('b'), cx, cy + R * 0.34 + (1 - kb) * u * 2, { size: ns, weight: 700, fam: 'serif', color: COCOA, a: kb, maxW: R * 1.4, ls: ns * 0.06 })
      const kd = m.k(1.7, 0.6, E.out3)
      text(c, m.s('date'), cx, cy + R * 0.62, { size: R * 0.075, weight: 600, fam: 'en', color: shade(GOLD, -0.35), a: kd, ls: R * 0.02 })
      twinkles(c, 9, 10, cx - R * 1.2, cy - R * 1.2, R * 2.4, R * 2.4, m.t, '#FFF1C9', u * 1.3)
    }
  }),

  motion({
    id: 'wd-save-date',
    name: '定格日期',
    cat: 'wedding',
    sec: 6,
    build: 3,
    note: 'Save the Date 日历：一张象牙白日历卡翻下来，顶上花体金色「Save the Date」+ 英文月份年份，按真实日期排好的当月日历格子像波浪一样逐个浮现，婚礼那天被一笔手绘爱心圈出来，然后爱心填满玫瑰色、日期数字变白，周围冒几颗金星；底部写新人和地点。官宣婚期、婚礼倒计时开头用',
    params: [P.text('date', '婚期（年-月-日）', '2026-10-01'), P.text('title', '花体标题', 'Save the Date'), P.text('foot', '底部小字', '陈默 & 林夏 · 杭州'), P.accent(ROSE)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', ROSE)
      const mt = m.s('date').match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/)
      const Y = mt ? Number(mt[1]) : 2026
      const Mo = mt ? clamp(Number(mt[2]), 1, 12) : 10
      const days = new Date(Y, Mo, 0).getDate()
      const D = mt ? clamp(Number(mt[3]), 1, days) : 1
      const first = new Date(Y, Mo - 1, 1).getDay()
      const rows = Math.ceil((first + days) / 7)
      const W = m.P ? z.W * 0.86 : u * 52
      const cell = (W * 0.84) / 7
      const headH = W * 0.36
      const H = headH + cell * (rows + 0.9) + W * 0.12
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.5
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const x0 = cx - W / 2
      const y0 = cy - H / 2
      c.save()
      // 从上沿往下翻下来
      c.translate(0, y0)
      c.scale(1, lerp(0.2, 1, E.outBack(kIn)))
      c.translate(0, -y0)
      c.globalAlpha = m.A * clamp(kIn * 1.5)
      paper(c, x0, y0, W, H, u * 1, { tone: [IVORY, '#F2EADD'], seed: 3 })
      // 顶部两个装订孔
      for (const sd of [-1, 1]) {
        dot(c, cx + sd * W * 0.28, y0 + W * 0.035, W * 0.014, 'rgba(60,40,30,0.35)')
      }
      c.restore()
      if (kIn < 0.6) return
      const kt = m.k(0.5, 0.7, E.out3)
      const ts = W * 0.095
      text(c, m.s('title'), cx, y0 + headH * 0.38 + (1 - kt) * u * 2, { size: ts, weight: 400, fam: 'script', color: goldG(c, y0 + headH * 0.38 - ts * 0.5, y0 + headH * 0.38 + ts * 0.5), a: kt, maxW: W * 0.88 })
      const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']
      const km = m.k(0.7, 0.6, E.out3)
      text(c, `${MONTHS[Mo - 1]}  ${Y}`, cx, y0 + headH * 0.74, { size: W * 0.042, weight: 700, fam: 'en', color: COCOA, ls: W * 0.014, a: km })
      divider(c, cx, y0 + headH * 0.9, W * 0.5, m.k(0.8, 0.6, E.out3), u * 0.8)
      const gx = cx - cell * 3.5
      const gy = y0 + headH + cell * 0.45
      const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
      WD.forEach((d, i) => text(c, d, gx + cell * (i + 0.5), gy, { size: cell * 0.3, weight: 700, fam: 'en', color: i === 0 || i === 6 ? acc : rgba(COCOA, 0.6), a: km }))
      const kHeart = m.k(1.9, 0.75, E.io2)
      const kFill = m.k(2.55, 0.4, E.out3)
      for (let d = 1; d <= days; d++) {
        const idx = first + d - 1
        const col = idx % 7
        const row = Math.floor(idx / 7)
        const px = gx + cell * (col + 0.5)
        const py = gy + cell * (row + 0.95)
        const kd = m.k(0.9 + (col + row) * 0.06, 0.4, E.out3)
        if (kd <= 0) continue
        const isD = d === D
        if (isD && kHeart > 0) {
          const hr = cell * 0.62
          // 手绘心：起笔在心尖，画一圈多一点点
          const pts: Pt[] = []
          const n = 48
          for (let i = 0; i <= n * kHeart * 1.06; i++) {
            const t = Math.PI + (i / n) * TAU
            const [hx, hy] = heartPt(t, hr * 0.5)
            pts.push([px + hx * (1 + (hash(i, 2) - 0.5) * 0.02), py - cell * 0.04 + hy + hr * 0.08])
          }
          if (kFill > 0) {
            c.save()
            c.translate(px, py - cell * 0.04)
            c.scale(lerp(0.6, 1, E.outBack(kFill)), lerp(0.6, 1, E.outBack(kFill)))
            heart(c, 0, hr * 0.02, hr * 0.98)
            c.fillStyle = rgba(acc, 0.95 * kFill)
            c.fill()
            c.restore()
          }
          c.strokeStyle = shade(acc, -0.15)
          c.lineWidth = Math.max(1.5, cell * 0.06)
          c.lineJoin = 'round'
          c.lineCap = 'round'
          c.beginPath()
          pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)))
          c.stroke()
        }
        const color = isD && kFill > 0.4 ? '#FFFFFF' : col === 0 || col === 6 ? rgba(acc, 0.85) : rgba(COCOA, 0.82)
        text(c, String(d), px, py + (1 - kd) * u, { size: cell * (isD ? 0.4 : 0.34), weight: isD ? 800 : 600, fam: 'en', color, a: kd })
        if (isD && kFill > 0) {
          for (let i = 0; i < 4; i++) {
            const f = clamp((m.T - 2.6 - i * 0.12) / 0.9)
            if (f <= 0 || f >= 1) continue
            const a = -Math.PI * 0.85 + i * 0.55
            sparkle(c, px + Math.cos(a) * cell * (0.6 + f * 0.5), py + Math.sin(a) * cell * (0.6 + f * 0.5), cell * 0.16 * bell(f), GOLD, bell(f))
          }
        }
      }
      const kf = m.k(2.4, 0.6, E.out3)
      text(c, m.s('foot'), cx, y0 + H - W * 0.075, { size: W * 0.036, weight: 600, fam: 'serif', color: rgba(COCOA, 0.75), a: kf, maxW: W * 0.86, ls: W * 0.006 })
    }
  }),

  motion({
    id: 'wd-vow-type',
    name: '誓言逐字',
    cat: 'wedding',
    sec: 9,
    build: 6,
    note: '婚礼誓词字幕：一块暖棕色半透明玻璃底板 + 描金细框，左上角一个花体金色大引号，誓言按标点自然折行、一个字一个字打出来（新字微微浮起，金色光标跟着跳），打完后右下角花体签名浮现，板子里飘着细金尘。誓词、情书、婚礼致辞的重点句子用',
    params: [
      P.text('text', '誓言', '从今天起，无论顺境或是逆境，富有或是贫穷，健康或是疾病，我都会爱你、珍惜你，直到永远。'),
      P.text('sign', '签名', '— 林夏'),
      P.num('cps', '打字速度', 9, 3, 20, 1, '字/秒', 'anim'),
      P.accent(GOLD)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const W = m.P ? z.W : u * 76
      const fs = m.P ? u * 4.6 : u * 3.7
      const lh = fs * 1.75
      const pad = fs * 1.9
      const fo: TO = { size: fs, weight: 600, fam: 'serif', ls: fs * 0.06 }
      const lines = wrapChars(c, m.s('text'), W - pad * 2, fo)
      const H = pad * 1.5 + lines.length * lh + fs * 2.2
      const cx = w / 2
      const cy = m.P ? h * 0.46 : h * 0.52
      const x0 = cx - W / 2
      const y0 = cy - H / 2
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      c.save()
      c.globalAlpha = m.A * kIn
      c.translate(0, (1 - kIn) * u * 3)
      glass(c, x0, y0, W, H, u * 1.2, { tint: '#2B1F1A', a: 0.74, edge: rgba(acc, 0.35) })
      strokeRR(c, x0 + u * 1.1, y0 + u * 1.1, W - u * 2.2, H - u * 2.2, u * 0.6, rgba(acc, 0.55), Math.max(0.8, u * 0.12))
      c.restore()
      const kq = m.k(0.3, 0.6, E.outBack)
      text(c, '“', x0 + pad * 0.75, y0 + pad * 0.62, { size: fs * 3.6, weight: 400, fam: 'en', color: goldG(c, y0, y0 + pad * 1.4), a: kq })
      // 金尘
      c.fillStyle = rgba('#FFE7B0', 0.55 * kIn)
      c.beginPath()
      for (let i = 0; i < 26; i++) {
        const px = x0 + hash(i, 4) * W
        const py = y0 + fract(hash(i, 5) - m.t * 0.03 * (0.5 + hash(i, 6))) * H
        const r = u * (0.08 + hash(i, 7) * 0.16)
        c.moveTo(px + r, py)
        c.arc(px, py, r, 0, TAU)
      }
      c.fill()
      const cps = Math.max(1, m.n('cps', 9))
      const tStart = 0.7
      const shown = Math.max(0, (m.T - tStart) * cps)
      let idx = 0
      let kx = -1
      let ky = 0
      const ty0 = y0 + pad * 1.15 + lh * 0.5
      for (let li = 0; li < lines.length; li++) {
        let px = x0 + pad
        const py = ty0 + li * lh
        for (const ch of Array.from(lines[li])) {
          const f = clamp(shown - idx)
          idx++
          const cw = measure(c, ch, fo)
          if (f > 0) text(c, ch, px, py + (1 - E.out3(f)) * fs * 0.25, { ...fo, color: '#FBF3E4', align: 'left', a: f })
          // 光标停在正在浮现的字后面；还没开始的字前面
          if (kx < 0 && f < 1) {
            kx = f > 0 ? px + cw : px
            ky = py
          }
          px += cw
        }
        if (kx < 0 && li === lines.length - 1) {
          kx = px
          ky = py
        }
      }
      const done = shown >= idx
      if (kx >= 0 && (!done || fract(m.t * 1.6) < 0.6)) {
        c.fillStyle = acc
        c.fillRect(kx + fs * 0.08, ky - fs * 0.55, Math.max(1.5, fs * 0.08), fs * 1.1)
      }
      const tDone = tStart + idx / cps
      const ks = m.k(tDone + 0.2, 0.8, E.out3)
      if (ks > 0) {
        const ss = fs * 1.5
        c.save()
        c.beginPath()
        c.rect(x0, y0, x0 + W * lerp(0.4, 1.05, ks) - x0, H)
        c.clip()
        text(c, m.s('sign'), x0 + W - pad, y0 + H - pad * 0.85, { size: ss, weight: 400, fam: 'script', color: goldG(c, y0 + H - pad - ss * 0.5, y0 + H - pad + ss * 0.5), align: 'right', a: ks })
        c.restore()
      }
    }
  }),

  motion({
    id: 'wd-rings-lock',
    name: '对戒相扣',
    cat: 'wedding',
    sec: 6,
    build: 2.4,
    note: '一对立体金属戒指从左右两边转着滑进来，在中间相扣（真的一上一下穿过去，不是简单叠在一起），扣上那一下闪一道光、荡开一圈光环；玫瑰金那只顶上镶钻，钻石定时闪光，背后暖色散景，下方衬线中文誓语 + 一行英文小字。求婚、交换戒指、官宣结婚用',
    params: [P.text('text', '主文案', '执子之手 与子偕老'), P.text('sub', '英文小字', 'FOREVER  &  ALWAYS'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const r = m.P ? u * 15 : u * 12.5
      const cx = w / 2
      const cy = m.P ? h * 0.4 : h * 0.42
      const kIn = m.k(0, 1.2, E.out4)
      if (kIn <= 0) return
      bokeh(c, 5, 14, cx - r * 4, cy - r * 2.2, r * 8, r * 4.4, m.t, '#FFC98A', r * 0.5, 0.5 * kIn)
      glow(c, cx, cy, r * 2.6, acc, 0.35 * kIn)
      const d = r * 0.58
      const slide = (1 - kIn) * w * 0.45
      const ax = cx - d - slide
      const bx = cx + d + slide
      const ra = -0.32 + (1 - kIn) * -1.4
      const rb = 0.32 + (1 - kIn) * 1.4
      const bob = Math.sin(m.t * 1.4) * r * 0.03
      const ROSEG: [string, string, string] = ['#FFE3D3', '#E7A98C', '#9C5A41']
      const GOLDP: [string, string, string] = ['#FFF4D2', '#E3B866', '#8F6626']
      // 投影
      c.save()
      c.globalAlpha = m.A * 0.4 * kIn
      c.fillStyle = radial(c, cx, cy + r * 1.35, 0, r * 2, ['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)'])
      c.beginPath()
      c.ellipse(cx, cy + r * 1.35, r * 2, r * 0.25, 0, 0, TAU)
      c.fill()
      c.restore()
      ringBand(c, ax, cy + bob, r, ra, ROSEG, true, m.t)
      ringBand(c, bx, cy - bob, r, rb, GOLDP, false, m.t)
      // 相扣：上半交叉处让左戒压回右戒上面
      c.save()
      c.beginPath()
      c.rect(cx - r * 0.6, cy - r * 1.6, r * 1.2, r * 1.6)
      c.clip()
      ringBand(c, ax, cy + bob, r, ra, ROSEG, false, m.t)
      c.restore()
      const kL = m.k(1.15, 0.7, E.out2)
      if (kL > 0 && kL < 1) {
        shock(c, cx, cy, kL, r * 0.4, r * 2.4, '#FFF4D6', u * 0.5)
        sparkle(c, cx, cy - r * 0.78, r * 0.5 * bell(kL), '#FFFFFF', bell(kL))
        sparkle(c, cx, cy + r * 0.78, r * 0.35 * bell(kL), '#FFFFFF', bell(kL))
      }
      twinkles(c, 13, 7, cx - r * 2.4, cy - r * 1.6, r * 4.8, r * 3.2, m.t, '#FFF1C9', u * 1.3)
      const kt = m.k(1.4, 0.8, E.out3)
      const ts = m.P ? u * 6 : u * 4.8
      const ty = cy + r * 1.95
      text(c, m.s('text'), cx, ty + (1 - kt) * u * 2, { size: ts, weight: 700, fam: 'serif', color: '#FFF8EC', ls: ts * 0.18, a: kt, maxW: z.W, shadow: 'rgba(40,20,10,0.6)', blur: u * 1.5 })
      divider(c, cx, ty + ts * 0.95, ts * 6, m.k(1.6, 0.7, E.out3), u * 0.8, acc)
      text(c, m.s('sub'), cx, ty + ts * 1.65, { size: ts * 0.42, weight: 600, fam: 'en', color: rgba('#FFF1D6', 0.9), ls: ts * 0.14, a: m.k(1.8, 0.6), shadow: 'rgba(40,20,10,0.6)', blur: u })
    }
  }),

  motion({
    id: 'wd-heart-rise',
    name: '爱心升起',
    cat: 'wedding',
    sec: 6,
    build: 3,
    note: '几十颗小爱心从画面底部晃晃悠悠飘上来，飘到半空后被「吸」到一起，沿心形轮廓排成一颗大爱心；拼好后大心里面亮起玫瑰色柔光和花体字，整颗心像心跳一样「咚咚」两下一组地跳，下面浮出一行衬线文案。表白、心动瞬间、婚礼甜蜜时刻用',
    params: [P.text('inner', '心里的花体字', 'Love'), P.text('text', '下方文案', '遇见你，是所有美好的开始'), P.num('n', '小爱心数', 40, 20, 64, 1), P.accent(ROSE)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', ROSE)
      const n = Math.round(clamp(m.n('n', 40), 8, 80))
      const cx = w / 2
      const cy = m.P ? h * 0.4 : h * 0.44
      const R = m.P ? z.W * 0.34 : u * 26
      const kForm = (i: number): number => m.k(1.1 + hash(i, 4) * 0.5, 1.1, E.io3)
      const kAll = m.k(2.5, 0.5, E.out3)
      // 心跳：每 1.2 秒「咚咚」两下
      const ph = fract(Math.max(0, m.T - 2.6) / 1.2)
      const beat = m.T > 2.6 ? 0.06 * (Math.exp(-Math.pow((ph - 0.05) / 0.05, 2)) + 0.7 * Math.exp(-Math.pow((ph - 0.22) / 0.05, 2))) : 0
      const sc = 1 + beat
      if (kAll > 0) {
        c.save()
        c.translate(cx, cy)
        c.scale(sc, sc)
        glow(c, 0, 0, R * 1.4, acc, 0.45 * kAll)
        heart(c, 0, R * 0.08, R * 1.9)
        c.fillStyle = radial(c, -R * 0.25, -R * 0.3, 0, R * 1.3, [rgba(shade(acc, 0.55), 0.9 * kAll), rgba(shade(acc, 0.15), 0.78 * kAll), rgba(shade(acc, -0.1), 0.6 * kAll)])
        c.fill()
        c.restore()
      }
      const cols = [acc, BLUSH, '#FFFFFF', shade(acc, -0.2)]
      for (let i = 0; i < n; i++) {
        const t0 = hash(i, 1) * 0.8
        const kr = m.k(t0, 1.6, E.out2)
        if (kr <= 0) continue
        const sx = cx + (hash(i, 2) - 0.5) * w * 0.9
        const sy0 = h + u * 6
        const sy1 = cy + (hash(i, 3) - 0.5) * h * 0.5
        const sway = Math.sin(m.t * (1.2 + hash(i, 5)) + i) * u * 2.2 * (1 - kForm(i))
        const fx = sx + sway
        const fy = lerp(sy0, sy1, kr)
        const [hx, hy] = heartPt((i / n) * TAU, R)
        const kf = kForm(i)
        const x = lerp(fx, cx + hx * sc, kf)
        const y = lerp(fy, cy + hy * sc + R * 0.1 * sc, kf)
        const s = u * (1.8 + hash(i, 6) * 1.6) * lerp(1, 0.85, kf)
        c.save()
        c.translate(x, y)
        c.rotate((1 - kf) * Math.sin(m.t * 2 + i) * 0.4)
        heart(c, 0, 0, s * 2)
        c.fillStyle = cols[i % cols.length]
        c.fill()
        c.strokeStyle = rgba(shade(acc, -0.4), 0.35)
        c.lineWidth = Math.max(0.8, s * 0.08)
        c.stroke()
        c.restore()
      }
      if (kAll > 0) {
        const is = R * 0.5
        c.save()
        c.translate(cx, cy + R * 0.02)
        c.scale(sc * lerp(0.7, 1, E.outBack(kAll)), sc * lerp(0.7, 1, E.outBack(kAll)))
        text(c, m.s('inner'), 0, 0, { size: is, weight: 400, fam: 'script', color: '#FFFFFF', a: kAll, shadow: rgba(shade(acc, -0.4), 0.7), blur: u * 1.5, maxW: R * 1.3 })
        c.restore()
        const ts = m.P ? u * 5 : u * 4
        text(c, m.s('text'), cx, cy + R * 1.35, { size: ts, weight: 700, fam: 'serif', color: '#FFF6F2', a: m.k(2.8, 0.7), ls: ts * 0.1, maxW: z.W, shadow: 'rgba(60,10,20,0.6)', blur: u * 1.4 })
      }
    }
  }),

  motion({
    id: 'wd-petal-fall',
    name: '玫瑰花雨',
    cat: 'wedding',
    sec: 6,
    build: 0.8,
    note: '全屏玫瑰花瓣雨：远、中、近三层花瓣（远的小而淡、近的大而快，偶尔一片从镜头前掠过），每片都在下落中翻面、打转、左右飘，右上角一层呼吸的暖色漏光。可选一行花体字压在中间。仪式入场、亲吻瞬间、甜蜜氛围铺底用，循环无缝',
    params: [P.text('text', '花体字（可留空）', ''), P.num('n', '花瓣数', 64, 12, 120, 1), P.pick('tone', '花色', 'rose', [['rose', '玫瑰粉'], ['red', '正红'], ['white', '白玫瑰']]), P.accent('#FFB38A', '漏光色')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFB38A')
      const kIn = m.k(0, 0.8, E.out2)
      const tone = m.s('tone', 'rose')
      const pal = tone === 'red' ? ['#C8102E', '#E0334F', '#9E0B22'] : tone === 'white' ? ['#FFF8F2', '#F6E7DC', '#FBEFF0'] : [BLUSH, ROSE, '#F7D6D2']
      c.save()
      c.globalCompositeOperation = 'lighter'
      const br = 0.75 + 0.25 * Math.sin(m.t * 0.8)
      c.fillStyle = radial(c, w * 0.95, -h * 0.05, 0, Math.max(w, h) * 0.75, [rgba(acc, 0.28 * br * kIn), rgba(acc, 0.08 * kIn), rgba(acc, 0)])
      c.fillRect(0, 0, w, h)
      c.restore()
      const n = Math.round(clamp(m.n('n', 64), 4, 140))
      for (let i = 0; i < n; i++) {
        const layer = hash(i, 1)
        const depth = layer < 0.5 ? 0 : layer < 0.88 ? 1 : 2
        const s = u * [3, 5, 9.5][depth] * (0.8 + hash(i, 2) * 0.4)
        const spd = [0.07, 0.11, 0.2][depth] * (0.8 + hash(i, 3) * 0.4)
        const f = fract(hash(i, 4) + m.t * spd)
        const y = -s * 2 + f * (h + s * 4)
        const x = hash(i, 5) * w + Math.sin(m.t * (0.6 + hash(i, 6)) + i) * u * (3 + depth * 3)
        const rot = m.t * (0.6 + hash(i, 7) * 1.4) * (hash(i, 8) > 0.5 ? 1 : -1) + i
        const flip = Math.cos(m.t * (1.4 + hash(i, 9) * 2) + i)
        const a = [0.5, 0.85, 0.95][depth] * kIn * clamp(f * 8) * clamp((1 - f) * 8)
        petal(c, x, y, s, rot, flip, pal[i % pal.length], a)
      }
      const s = m.s('text')
      if (s) {
        const ts = m.P ? u * 11 : u * 10
        text(c, s, w / 2, m.P ? h * 0.45 : h * 0.5, { size: ts, weight: 400, fam: 'script', color: '#FFFFFF', a: m.k(0.5, 1), shadow: 'rgba(120,30,50,0.55)', blur: u * 2, maxW: z.W })
      }
    }
  }),

  motion({
    id: 'wd-champagne',
    name: '香槟塔',
    cat: 'wedding',
    sec: 7,
    build: 4,
    note: '香槟塔：四层碟形香槟杯叠成金字塔，右上一只香槟瓶倾斜着往塔尖倒酒，金色酒液先装满最上面一杯，满了顺着杯沿流到下一层，一层层往下灌满，每只杯里都有细气泡往上冒、杯沿有高光闪；顶上一行花体金色「Cheers!」+ 中文小字。敬酒、开香槟、婚宴开场用',
    params: [P.text('text', '花体标题', 'Cheers!'), P.text('sub', '中文小字', '敬爱情 · 敬我们'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const gw = m.P ? z.W * 0.2 : u * 11
      const bh = gw * 0.34
      const stem = gw * 0.42
      const rowH = bh + stem + gw * 0.04
      const rows = 4
      const baseY = m.P ? h * 0.66 : h * 0.84
      const cx = w / 2
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      type G = { x: number; y: number; row: number; f: number }
      const glasses: G[] = []
      for (let r = 0; r < rows; r++) {
        const cnt = r + 1
        const y = baseY - (rows - 1 - r) * rowH - rowH
        const t0 = 0.6 + r * 0.75
        const f = m.k(t0, 0.85, E.io2)
        for (let i = 0; i < cnt; i++) glasses.push({ x: cx + (i - (cnt - 1) / 2) * gw * 1.02, y, row: r, f })
      }
      const liq = lin(c, 0, 0, 0, bh, ['#FFF0B8', '#F2C65A', '#D79A2B'])
      const bowl = (g: G): void => {
        c.beginPath()
        c.moveTo(g.x - gw / 2, g.y)
        c.bezierCurveTo(g.x - gw * 0.48, g.y + bh * 0.9, g.x - gw * 0.12, g.y + bh, g.x, g.y + bh)
        c.bezierCurveTo(g.x + gw * 0.12, g.y + bh, g.x + gw * 0.48, g.y + bh * 0.9, g.x + gw / 2, g.y)
        c.closePath()
      }
      c.save()
      c.globalAlpha = m.A * kIn
      // 底座阴影
      c.fillStyle = radial(c, cx, baseY + gw * 0.05, 0, gw * 2.6, ['rgba(0,0,0,0.4)', 'rgba(0,0,0,0)'])
      c.beginPath()
      c.ellipse(cx, baseY + gw * 0.05, gw * 2.6, gw * 0.2, 0, 0, TAU)
      c.fill()
      // 从下往上画（上层杯脚压在下层杯口上）
      for (let gi = glasses.length - 1; gi >= 0; gi--) {
        const g = glasses[gi]
        // 杯脚 + 底座
        c.fillStyle = 'rgba(255,255,255,0.22)'
        c.fillRect(g.x - gw * 0.025, g.y + bh * 0.98, gw * 0.05, stem)
        c.beginPath()
        c.ellipse(g.x, g.y + bh + stem, gw * 0.24, gw * 0.05, 0, 0, TAU)
        c.fillStyle = 'rgba(255,255,255,0.28)'
        c.fill()
        c.strokeStyle = 'rgba(255,255,255,0.6)'
        c.lineWidth = Math.max(1, u * 0.12)
        c.stroke()
        // 杯身
        bowl(g)
        c.fillStyle = 'rgba(255,255,255,0.08)'
        c.fill()
        if (g.f > 0) {
          c.save()
          bowl(g)
          c.clip()
          const top = g.y + bh - bh * 0.98 * g.f
          c.translate(0, g.y)
          c.fillStyle = liq
          c.fillRect(g.x - gw / 2, top - g.y + Math.sin(m.t * 5 + g.x) * u * 0.15, gw, bh * 1.2)
          c.translate(0, -g.y)
          c.fillStyle = 'rgba(255,250,225,0.9)'
          c.beginPath()
          for (let b = 0; b < 7; b++) {
            const bf = fract(m.t * (0.6 + hash(b, gi) * 0.6) + hash(b, gi + 9))
            const by = lerp(g.y + bh * 0.95, top, bf)
            const bx = g.x + (hash(b, gi + 3) - 0.5) * gw * 0.5 * (1 - bf * 0.3)
            const r = u * (0.12 + hash(b, gi + 5) * 0.15)
            c.moveTo(bx + r, by)
            c.arc(bx, by, r, 0, TAU)
          }
          c.fill()
          c.restore()
        }
        bowl(g)
        c.strokeStyle = 'rgba(255,255,255,0.7)'
        c.lineWidth = Math.max(1, u * 0.18)
        c.stroke()
        c.beginPath()
        c.ellipse(g.x, g.y, gw / 2, gw * 0.055, 0, 0, TAU)
        c.strokeStyle = 'rgba(255,255,255,0.85)'
        c.stroke()
        line(c, g.x - gw * 0.32, g.y + bh * 0.2, g.x - gw * 0.2, g.y + bh * 0.7, 'rgba(255,255,255,0.5)', Math.max(1, u * 0.22))
        const tw = bell(fract(m.t * 0.35 + hash(gi, 2)))
        if (g.f > 0.9) sparkle(c, g.x + gw * 0.36, g.y, u * 1.6 * tw, '#FFFFFF', tw)
      }
      // 满杯溢流：从每只杯口两侧往下一层流
      for (const g of glasses) {
        if (g.row >= rows - 1 || g.f < 1) continue
        const kfl = m.k(0.6 + g.row * 0.75 + 0.8, 0.3, E.out2)
        if (kfl <= 0) continue
        c.strokeStyle = rgba('#F5CF6A', 0.85)
        c.lineWidth = Math.max(1, u * 0.3)
        c.lineCap = 'round'
        for (const sd of [-1, 1]) {
          const x0 = g.x + (sd * gw) / 2
          const y1 = g.y + rowH * kfl
          c.beginPath()
          c.moveTo(x0, g.y)
          c.quadraticCurveTo(x0 + sd * gw * 0.06, (g.y + y1) / 2, x0 + sd * gw * 0.02, y1)
          c.stroke()
        }
      }
      // 香槟瓶 + 倒酒的酒柱
      const top = glasses[0]
      const kb = m.k(0.1, 0.6, E.out3)
      const mx = top.x + gw * 0.12
      const my = top.y - gw * 0.9
      if (kb > 0) {
        c.save()
        c.translate(mx + (1 - kb) * gw, my - (1 - kb) * gw)
        c.rotate(-2.3)
        const L = gw * 1.7
        c.fillStyle = lin(c, -gw * 0.2, 0, gw * 0.2, 0, ['#0E2A1E', '#24533C', '#0B2117'])
        c.beginPath()
        c.moveTo(-gw * 0.06, 0)
        c.lineTo(gw * 0.06, 0)
        c.lineTo(gw * 0.07, -L * 0.3)
        c.quadraticCurveTo(gw * 0.22, -L * 0.42, gw * 0.22, -L * 0.55)
        c.lineTo(gw * 0.22, -L)
        c.lineTo(-gw * 0.22, -L)
        c.lineTo(-gw * 0.22, -L * 0.55)
        c.quadraticCurveTo(-gw * 0.22, -L * 0.42, -gw * 0.07, -L * 0.3)
        c.closePath()
        c.fill()
        c.fillStyle = goldG(c, -L * 0.42, 0)
        c.fillRect(-gw * 0.075, -L * 0.36, gw * 0.15, L * 0.36)
        fillRR(c, -gw * 0.2, -L * 0.82, gw * 0.4, L * 0.2, gw * 0.02, IVORY)
        line(c, -gw * 0.14, -L * 0.72, gw * 0.14, -L * 0.72, rgba(GOLD, 0.9), Math.max(1, u * 0.2))
        c.fillStyle = 'rgba(255,255,255,0.22)'
        c.fillRect(gw * 0.1, -L * 0.95, gw * 0.05, L * 0.38)
        c.restore()
      }
      const pour = m.k(0.45, 0.2) * (1 - m.k(4.2, 0.4))
      if (pour > 0) {
        c.strokeStyle = rgba('#F7D77A', 0.9 * pour)
        c.lineWidth = Math.max(1.5, u * 0.45)
        c.beginPath()
        c.moveTo(mx, my)
        c.quadraticCurveTo(mx - gw * 0.02, (my + top.y) / 2, top.x + gw * 0.02, top.y + bh * 0.3)
        c.stroke()
      }
      c.restore()
      const kt = m.k(0.8, 0.8, E.out3)
      const ts = m.P ? u * 11 : u * 9
      const ty = m.P ? h * 0.2 : h * 0.16
      text(c, m.s('text'), cx, ty + (1 - kt) * u * 2, { size: ts, weight: 400, fam: 'script', color: goldG(c, ty - ts * 0.5, ty + ts * 0.5), a: kt, maxW: z.W, shadow: 'rgba(40,20,0,0.55)', blur: u * 1.5 })
      text(c, m.s('sub'), cx, ty + ts * 0.85, { size: ts * 0.34, weight: 700, fam: 'serif', color: '#FFF4DE', ls: ts * 0.06, a: m.k(1.1, 0.6), shadow: 'rgba(40,20,0,0.6)', blur: u })
      if (m.T > 3.5) twinkles(c, 17, 8, cx - gw * 2.5, top.y - gw, gw * 5, rowH * 4.5, m.t, shade(acc, 0.6), u * 1.2)
    }
  })
]

// ── B 段用的小工具 ──────────────────────────────────────────────────

/** 中式红：上亮下暗的大红渐变 */
function redG(c: C, y0: number, y1: number): CanvasGradient {
  return lin(c, 0, y0, 0, y1, [shade(CRED, 0.12), CRED, CRED_D])
}

/** 回纹角：在 (x,y) 画一个往 (sx,sy) 方向展开的方折回纹 */
function fretCorner(c: C, x: number, y: number, s: number, sx: number, sy: number, col: string, lw: number): void {
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineCap = 'square'
  c.lineJoin = 'miter'
  c.beginPath()
  c.moveTo(x + sx * s, y)
  c.lineTo(x, y)
  c.lineTo(x, y + sy * s)
  c.moveTo(x + sx * s * 0.62, y + sy * s * 0.22)
  c.lineTo(x + sx * s * 0.22, y + sy * s * 0.22)
  c.lineTo(x + sx * s * 0.22, y + sy * s * 0.62)
  c.lineTo(x + sx * s * 0.42, y + sy * s * 0.62)
  c.lineTo(x + sx * s * 0.42, y + sy * s * 0.42)
  c.stroke()
}

/** 两个日期（年-月-日）之间相差的天数 */
function daysBetween(a: string, b: string): number {
  const pa = a.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/)
  const pb = b.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/)
  if (!pa || !pb) return 0
  const ta = Date.UTC(Number(pa[1]), Number(pa[2]) - 1, Number(pa[3]))
  const tb = Date.UTC(Number(pb[1]), Number(pb[2]) - 1, Number(pb[3]))
  return Math.max(0, Math.round((tb - ta) / 86400000))
}

const WEDDING_B: MotionAssetDef[] = [
  motion({
    id: 'wd-xi-stamp',
    name: '囍字盖章',
    cat: 'wedding',
    sec: 6,
    build: 2,
    note: '中式喜章：背后一枚镂空的红色剪纸团花慢慢转，正中一方大红印章从高处砸下来（先放大后压实、震起一圈金粉和光环），印面是描金双线框 + 四角回纹 + 金箔「囍」；下面一条红底金字「百年好合」横幅和一行英文小字。中式婚礼、订婚、回门、喜事官宣用',
    params: [P.text('xi', '印面大字', '囍'), P.text('text', '横幅', '百年好合'), P.text('sub', '英文小字', 'HAPPILY  EVER  AFTER'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const cx = w / 2
      const cy = m.P ? h * 0.4 : h * 0.44
      const S = m.P ? z.W * 0.46 : u * 34
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      // 剪纸团花（evenodd 挖洞）
      const kr = m.k(0, 0.9, E.outBack)
      const R = S * 0.95 * kr
      if (R > 0) {
        c.save()
        c.translate(cx, cy)
        c.rotate(m.t * 0.12)
        c.beginPath()
        const n = 16
        for (let i = 0; i <= n * 8; i++) {
          const a = (i / (n * 8)) * TAU
          const rr2 = R * (0.9 + 0.1 * Math.pow(Math.abs(Math.cos((a * n) / 2)), 0.6))
          if (i) c.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2)
          else c.moveTo(rr2, 0)
        }
        c.closePath()
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU
          const px = Math.cos(a) * R * 0.78
          const py = Math.sin(a) * R * 0.78
          c.moveTo(px + R * 0.05, py)
          c.ellipse(px, py, R * 0.05, R * 0.05, 0, 0, TAU)
          const qx = Math.cos(a + Math.PI / n) * R * 0.66
          const qy = Math.sin(a + Math.PI / n) * R * 0.66
          c.moveTo(qx + R * 0.085, qy)
          c.ellipse(qx, qy, R * 0.085, R * 0.04, a + Math.PI / n, 0, TAU)
        }
        c.moveTo(R * 0.58, 0)
        c.arc(0, 0, R * 0.58, 0, TAU, true)
        c.fillStyle = rgba(CRED, 0.85 * kIn)
        c.fill('evenodd')
        c.restore()
      }
      // 印章：从 2.4 倍砸到 1
      const ks = m.k(0.35, 0.32, E.in3)
      const tHit = 0.67
      if (ks > 0) {
        const sc = lerp(2.4, 1, ks) * (1 + 0.04 * Math.exp(-Math.max(0, m.T - tHit) * 10) * (m.T > tHit ? 1 : 0))
        const s = S * 0.62
        c.save()
        c.translate(cx, cy)
        c.scale(sc, sc)
        c.rotate((1 - ks) * 0.2)
        c.globalAlpha = m.A * clamp(ks * 2)
        shadow(c, 'rgba(60,0,0,0.5)', s * 0.12 * (2 - ks), s * 0.04)
        fillRR(c, -s / 2, -s / 2, s, s, s * 0.08, redG(c, -s / 2, s / 2))
        noShadow(c)
        const gg = goldG(c, -s / 2, s / 2)
        strokeRR(c, -s * 0.44, -s * 0.44, s * 0.88, s * 0.88, s * 0.05, gg, Math.max(1.5, s * 0.022))
        strokeRR(c, -s * 0.4, -s * 0.4, s * 0.8, s * 0.8, s * 0.03, gg, Math.max(1, s * 0.008))
        const fc = s * 0.12
        fretCorner(c, -s * 0.36, -s * 0.36, fc, 1, 1, acc, Math.max(1, s * 0.012))
        fretCorner(c, s * 0.36, -s * 0.36, fc, -1, 1, acc, Math.max(1, s * 0.012))
        fretCorner(c, -s * 0.36, s * 0.36, fc, 1, -1, acc, Math.max(1, s * 0.012))
        fretCorner(c, s * 0.36, s * 0.36, fc, -1, -1, acc, Math.max(1, s * 0.012))
        text(c, m.s('xi'), 0, s * 0.03, { size: s * 0.6, weight: 900, fam: 'serif', color: gg, stroke: rgba(shade(acc, -0.55), 0.8), sw: s * 0.012, shadow: 'rgba(70,0,0,0.6)', blur: s * 0.03, oy: s * 0.012, maxW: s * 0.7 })
        c.restore()
      }
      const kh = m.k(tHit, 0.7, E.out2)
      if (kh > 0 && kh < 1) {
        shock(c, cx, cy, kh, S * 0.3, S * 1.1, '#FFE7A8', u * 0.6)
        c.fillStyle = rgba('#FFE19A', 1 - kh)
        c.beginPath()
        for (let i = 0; i < 40; i++) {
          const a = hash(i, 3) * TAU
          const d = S * (0.35 + kh * (0.5 + hash(i, 4) * 0.5))
          const r = u * (0.2 + hash(i, 5) * 0.4) * (1 - kh * 0.5)
          const px = cx + Math.cos(a) * d
          const py = cy + Math.sin(a) * d + kh * kh * u * 6
          c.moveTo(px + r, py)
          c.arc(px, py, r, 0, TAU)
        }
        c.fill()
      }
      // 横幅
      const kb = m.k(1.0, 0.6, E.outBack)
      if (kb > 0) {
        const ts = m.P ? u * 6.2 : u * 4.8
        const s = m.s('text')
        const tw = measure(c, s, { size: ts, weight: 800, fam: 'serif', ls: ts * 0.4 })
        const bw = tw + ts * 2.4
        const bh = ts * 1.75
        const by = cy + S * 0.62
        c.save()
        c.translate(cx, by)
        c.scale(kb, 1)
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.moveTo((sd * bw) / 2, -bh * 0.38)
          c.lineTo(sd * (bw / 2 + bh * 0.7), -bh * 0.38)
          c.lineTo(sd * (bw / 2 + bh * 0.42), bh * 0.05)
          c.lineTo(sd * (bw / 2 + bh * 0.7), bh * 0.48)
          c.lineTo((sd * bw) / 2, bh * 0.48)
          c.closePath()
          c.fillStyle = CRED_D
          c.fill()
        }
        shadow(c, 'rgba(60,0,0,0.4)', u * 1.5, u * 0.5)
        fillRR(c, -bw / 2, -bh / 2, bw, bh, bh * 0.08, redG(c, -bh / 2, bh / 2))
        noShadow(c)
        c.fillStyle = goldH(c, -bw / 2, bw / 2, 0.9)
        c.fillRect(-bw / 2, -bh / 2 + bh * 0.1, bw, Math.max(1, bh * 0.04))
        c.fillRect(-bw / 2, bh / 2 - bh * 0.14, bw, Math.max(1, bh * 0.04))
        text(c, s, 0, ts * 0.04, { size: ts, weight: 800, fam: 'serif', color: goldG(c, -ts / 2, ts / 2), ls: ts * 0.4 })
        c.restore()
        text(c, m.s('sub'), cx, by + bh * 1.05, { size: ts * 0.38, weight: 600, fam: 'en', color: '#FFE9C2', ls: ts * 0.14, a: m.k(1.3, 0.6), shadow: 'rgba(60,0,0,0.6)', blur: u })
      }
      twinkles(c, 41, 9, cx - S, cy - S, S * 2, S * 2, m.t, '#FFE7A8', u * 1.3)
    }
  }),

  motion({
    id: 'wd-love-timeline',
    name: '相恋时间线',
    cat: 'wedding',
    sec: 8,
    build: 5,
    note: '恋爱里程碑：一条金线从头画到尾（横屏横着走、竖屏竖着走），线头带着一颗小爱心往前跑，经过每个节点时节点圈弹出、旁边的暗色小卡浮出日期（金色衬线数字）和事件（相遇 / 在一起 / 求婚 / 结婚），节点上下交错排；最后一个节点是一颗放大的玫瑰色爱心，冒金星。婚礼快剪讲恋爱故事、纪念日回顾用',
    params: [P.text('items', '节点（日期 事件 | 分隔）', '2019.06 初次相遇|2020.05 在一起|2025.02 求婚成功|2026.10 我们结婚啦'), P.accent(ROSE)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', ROSE)
      const items = m
        .s('items')
        .split(/[|｜\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => {
          const mm = s.match(/^(\S+)\s+(.+)$/)
          return mm ? { d: mm[1], t: mm[2] } : { d: '', t: s }
        })
        .slice(0, 6)
      const n = items.length
      if (!n) return
      const V = m.P
      const a0: Pt = V ? [w * 0.24, h * 0.2] : [z.L + u * 6, h * 0.55]
      const a1: Pt = V ? [w * 0.24, h * 0.66] : [z.R - u * 6, h * 0.55]
      const kL = m.k(0.3, 3.4, E.io2)
      const pos = (f: number): Pt => [lerp(a0[0], a1[0], f), lerp(a0[1], a1[1], f)]
      const head = pos(kL)
      c.strokeStyle = 'rgba(255,255,255,0.18)'
      c.lineWidth = Math.max(1, u * 0.25)
      c.setLineDash([u * 0.8, u * 0.8])
      c.beginPath()
      c.moveTo(a0[0], a0[1])
      c.lineTo(a1[0], a1[1])
      c.stroke()
      c.setLineDash([])
      if (kL > 0) {
        c.strokeStyle = V ? goldG(c, a0[1], a1[1]) : goldH(c, a0[0] - u * 20, head[0] + u * 20)
        c.lineWidth = Math.max(1.5, u * 0.45)
        c.beginPath()
        c.moveTo(a0[0], a0[1])
        c.lineTo(head[0], head[1])
        c.stroke()
      }
      const fs = m.P ? u * 4.2 : u * 3
      for (let i = 0; i < n; i++) {
        const f = n === 1 ? 0.5 : i / (n - 1)
        const [px, py] = pos(f)
        const kn = clamp((kL - f) / 0.06 + 0.001) > 0 ? m.k(0.3 + f * 3.4 * 0.92, 0.5, E.outBack) : 0
        if (kn <= 0) {
          dot(c, px, py, u * 0.6, 'rgba(255,255,255,0.35)')
          continue
        }
        const last = i === n - 1
        if (last) {
          const s = u * (V ? 8 : 6.5) * kn
          glow(c, px, py, s * 1.6, acc, 0.5)
          c.save()
          c.translate(px, py)
          c.scale(1 + 0.05 * Math.sin(m.t * 5), 1 + 0.05 * Math.sin(m.t * 5))
          heart(c, 0, s * 0.05, s * 1.5)
          c.fillStyle = radial(c, -s * 0.2, -s * 0.2, 0, s, [shade(acc, 0.4), acc, shade(acc, -0.25)])
          c.fill()
          c.strokeStyle = '#FFFFFF'
          c.lineWidth = Math.max(1.5, s * 0.08)
          c.stroke()
          c.restore()
          for (let j = 0; j < 3; j++) {
            const tw = bell(fract(m.t * 0.6 + j / 3))
            sparkle(c, px + Math.cos(j * 2.1) * s * 1.2, py + Math.sin(j * 2.1) * s * 1.1, u * 1.6 * tw, GOLD, tw)
          }
        } else {
          const r = u * (V ? 2.2 : 1.8) * kn
          dot(c, px, py, r * 1.5, rgba(GOLD, 0.25))
          dot(c, px, py, r, '#FFF6E4')
          c.strokeStyle = GOLD
          c.lineWidth = Math.max(1, r * 0.25)
          circle(c, px, py, r)
          c.stroke()
          dot(c, px, py, r * 0.4, acc)
        }
        // 卡片：横屏上下交错，竖屏都在右边
        const kc = m.k(0.3 + f * 3.4 * 0.92 + 0.12, 0.5, E.out3)
        if (kc <= 0) continue
        const dw = measure(c, items[i].d, { size: fs * 1.1, weight: 700, fam: 'en' })
        const tw = measure(c, items[i].t, { size: fs, weight: 700, fam: 'serif' })
        const cw = Math.max(dw, tw) + fs * 1.8
        const chh = fs * 3.4
        const up = !V && i % 2 === 0
        const off = (last ? u * 9 : u * 4.5) + chh / 2
        const bx = V ? px + (last ? u * 13 : u * 6) : px - cw / 2
        const by = V ? py - chh / 2 : up ? py - off - chh / 2 : py + off - chh / 2
        const maxX = z.R - cw
        const bxx = Math.min(Math.max(bx, z.L), maxX)
        c.save()
        c.globalAlpha = m.A * kc
        c.translate(0, (1 - kc) * (up ? u * 2 : -u * 2))
        glass(c, bxx, by, cw, chh, u * 0.8, { tint: '#2A1D1C', a: 0.8, edge: rgba(GOLD, 0.35) })
        if (!V) line(c, px, up ? by + chh : by, px, up ? py - u * 2.4 : py + u * 2.4, rgba(GOLD, 0.6), Math.max(1, u * 0.15))
        text(c, items[i].d, bxx + fs * 0.9, by + chh * 0.33, { size: fs * 1.1, weight: 700, fam: 'en', color: goldG(c, by, by + chh * 0.6), align: 'left' })
        text(c, items[i].t, bxx + fs * 0.9, by + chh * 0.7, { size: fs, weight: 700, fam: 'serif', color: last ? '#FFD9DE' : '#FFF6EA', align: 'left' })
        c.restore()
      }
      if (kL > 0 && kL < 1) {
        c.save()
        c.translate(head[0], head[1])
        heart(c, 0, 0, u * 3.2)
        c.fillStyle = acc
        c.fill()
        c.strokeStyle = '#FFFFFF'
        c.lineWidth = Math.max(1, u * 0.3)
        c.stroke()
        c.restore()
        glow(c, head[0], head[1], u * 4, acc, 0.6)
      }
    }
  }),

  motion({
    id: 'wd-day-count',
    name: '恋爱天数',
    cat: 'wedding',
    sec: 6,
    build: 3,
    note: '「我们相爱的第 N 天」：天数按两个日期自动算（也能直接填），金色衬线大数字像里程表一样每一位各自滚动、越滚越慢停在结果上，数字后面一个小「天」，上方一行衬线小字、下方 SINCE 日期 + 一颗跳动的小爱心，两侧细金线。纪念日、恋爱 vlog、婚礼快剪开场用',
    params: [P.text('since', '开始日期', '2020-05-20'), P.text('to', '截止日期', '2026-10-01'), P.text('days', '直接填天数（留空自动算）', ''), P.text('text', '上方小字', '这是我们相爱的第'), P.accent(ROSE)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', ROSE)
      const manual = m.s('days').replace(/[^\d]/g, '')
      const total = manual ? Number(manual) : daysBetween(m.s('since'), m.s('to'))
      const digits = String(total).length
      const cx = w / 2
      const cy = m.P ? h * 0.42 : h * 0.47
      const ds = m.P ? Math.min(u * 24, (z.W * 0.8) / (digits * 0.62 + 0.6)) : u * 22
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const kc = m.k(0.4, 2.4, E.out4)
      const vf = total * kc
      setFont(c, ds, 700, 'serif')
      const dw = c.measureText('0').width * 1.04
      const tianS = ds * 0.3
      const totalW = dw * digits + tianS * 1.4
      const x0 = cx - totalW / 2
      const gg = goldG(c, cy - ds * 0.45, cy + ds * 0.45)
      // 每一位：取这一位的连续值（低位转得快），画当前数字和下一个数字，按小数部分往上推
      for (let p = 0; p < digits; p++) {
        const pow = Math.pow(10, digits - 1 - p)
        const cont = vf / pow
        const base = Math.floor(cont)
        const frac = p === digits - 1 ? cont - base : Math.max(0, (cont - base - 0.9) * 10)
        const d0 = base % 10
        const d1 = (base + 1) % 10
        const x = x0 + dw * (p + 0.5)
        c.save()
        c.beginPath()
        c.rect(x - dw / 2, cy - ds * 0.62, dw, ds * 1.24)
        c.clip()
        const off = E.io2(clamp(frac)) * ds * 1.1
        const show = (dgt: number, y: number): void => {
          const a = clamp(1 - Math.abs(y - cy) / (ds * 0.9))
          text(c, String(dgt), x, y, { size: ds, weight: 700, fam: 'serif', color: gg, a: a * kIn, shadow: 'rgba(30,10,5,0.6)', blur: u * 1.5, oy: u * 0.4 })
        }
        const leading = p === 0 && base === 0 && cont < 1
        if (!leading) show(d0, cy - off)
        if (off > 0.5) show(d1, cy - off + ds * 1.1)
        c.restore()
      }
      text(c, '天', x0 + dw * digits + tianS * 0.75, cy + ds * 0.28, { size: tianS, weight: 700, fam: 'serif', color: '#FFF4E6', a: kIn, shadow: 'rgba(30,10,5,0.6)', blur: u })
      const kt = m.k(0.2, 0.6, E.out3)
      const ts = m.P ? u * 4.6 : u * 3.6
      text(c, m.s('text'), cx, cy - ds * 0.82, { size: ts, weight: 700, fam: 'serif', color: '#FFF4E6', ls: ts * 0.25, a: kt, shadow: 'rgba(30,10,5,0.6)', blur: u, maxW: z.W })
      const kb = m.k(1.2, 0.7, E.out3)
      const by = cy + ds * 0.8
      const since = m.s('since').replace(/-/g, ' . ')
      const label = `SINCE  ${since}`
      const lw = measure(c, label, { size: ts * 0.62, weight: 600, fam: 'en', ls: ts * 0.12 })
      text(c, label, cx + ts * 0.7, by, { size: ts * 0.62, weight: 600, fam: 'en', color: '#FFE9C9', ls: ts * 0.12, a: kb, shadow: 'rgba(30,10,5,0.6)', blur: u })
      const beat = 1 + 0.18 * Math.max(0, Math.sin(m.t * 6)) * Math.max(0, Math.sin(m.t * 3))
      c.save()
      c.translate(cx - lw / 2 - ts * 0.2, by)
      c.scale(beat * kb, beat * kb)
      heart(c, 0, 0, ts * 0.85)
      c.fillStyle = acc
      c.fill()
      c.restore()
      for (const sd of [-1, 1]) {
        const xA = cx + sd * (totalW / 2 + u * 3)
        const len = (m.P ? u * 6 : u * 12) * kb
        c.fillStyle = sd < 0 ? lin(c, xA - len, 0, xA, 0, [rgba(GOLD, 0), GOLD]) : lin(c, xA, 0, xA + len, 0, [GOLD, rgba(GOLD, 0)])
        c.fillRect(sd < 0 ? xA - len : xA, cy - Math.max(0.5, u * 0.1), len, Math.max(1, u * 0.2))
      }
    }
  }),

  motion({
    id: 'wd-countdown',
    name: '婚礼倒计时',
    cat: 'wedding',
    sec: 6,
    build: 1.6,
    note: '翻页钟倒计时：四张象牙白翻页牌（天 / 时 / 分 / 秒），金色衬线数字、中间一道合页缝，秒数每秒真的往下翻一页（上半页折下来、下半页翻出新数字，进位时分钟一起翻），牌子下面英文单位，上面衬线标题和「THE BIG DAY」小字。婚礼倒计时、筹备 vlog、日期官宣用',
    params: [P.text('text', '标题', '距离我们的婚礼还有'), P.num('d', '天', 12, 0, 999, 1, '', 'text'), P.num('hh', '时', 8, 0, 23, 1, '', 'text'), P.num('mm', '分', 30, 0, 59, 1, '', 'text'), P.num('ss', '秒', 5, 0, 59, 1, '', 'text'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const t0 = Math.round(m.n('d', 12)) * 86400 + Math.round(m.n('hh', 8)) * 3600 + Math.round(m.n('mm', 30)) * 60 + Math.round(m.n('ss', 5))
      const el = Math.max(0, m.t - 0.8)
      const tick = Math.floor(el)
      const fp = el - tick
      const cur = Math.max(0, t0 - tick)
      const prev = Math.max(0, t0 - tick + 1)
      const split = (v: number): number[] => [Math.floor(v / 86400), Math.floor((v % 86400) / 3600), Math.floor((v % 3600) / 60), v % 60]
      const A = split(cur)
      const B = split(prev)
      const labels = ['DAYS', 'HOURS', 'MINUTES', 'SECONDS']
      const gap = m.P ? u * 2.2 : u * 2.4
      const cw = m.P ? (z.W - gap * 3) / 4 : u * 16
      const ch = cw * 1.25
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.5
      const x0 = cx - (cw * 4 + gap * 3) / 2
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      const kt = m.k(0.1, 0.6, E.out3)
      const ts = m.P ? u * 5 : u * 4
      text(c, m.s('text'), cx, cy - ch * 0.5 - ts * 2.1, { size: ts, weight: 700, fam: 'serif', color: '#FFF6EA', ls: ts * 0.2, a: kt, maxW: z.W, shadow: 'rgba(30,15,5,0.6)', blur: u * 1.2 })
      text(c, '— THE BIG DAY —', cx, cy - ch * 0.5 - ts * 0.85, { size: ts * 0.5, weight: 600, fam: 'en', color: goldH(c, cx - ts * 6, cx + ts * 6), ls: ts * 0.2, a: kt })
      const fo = (s: string, y: number, a = 1): void => {
        const fs = Math.min(ch * 0.52, cw * 0.6)
        text(c, s, 0, y, { size: fs, weight: 700, fam: 'serif', color: goldG(c, -fs * 0.5, fs * 0.5), a, maxW: cw * 0.86 })
      }
      const half = (s: string, top: boolean, sy = 1, shade2 = 0): void => {
        c.save()
        c.beginPath()
        if (top) c.rect(-cw / 2, -ch / 2, cw, ch / 2)
        else c.rect(-cw / 2, 0, cw, ch / 2)
        c.clip()
        c.scale(1, sy)
        fillRR(c, -cw / 2, -ch / 2, cw, ch, cw * 0.08, lin(c, 0, -ch / 2, 0, ch / 2, [IVORY, '#EFE5D4']))
        fo(s, ch * 0.03)
        if (shade2 > 0) {
          c.fillStyle = rgba('#000000', shade2)
          c.fillRect(-cw / 2, -ch / 2, cw, ch)
        }
        c.restore()
      }
      for (let i = 0; i < 4; i++) {
        const ki = m.k(0.15 + i * 0.1, 0.5, E.outBack)
        if (ki <= 0) continue
        const x = x0 + i * (cw + gap) + cw / 2
        const now = String(A[i]).padStart(2, '0')
        const was = String(B[i]).padStart(2, '0')
        const flipping = now !== was && fp < 0.5 && m.t > 0.8
        const f = flipping ? fp / 0.5 : 1
        c.save()
        c.translate(x, cy)
        c.scale(ki, ki)
        shadow(c, 'rgba(0,0,0,0.45)', u * 2.5, u * 1)
        fillRR(c, -cw / 2, -ch / 2, cw, ch, cw * 0.08, IVORY)
        noShadow(c)
        if (!flipping) {
          half(now, true)
          half(now, false)
        } else {
          // 静止的：上半已经是新数字，下半还是旧数字
          half(now, true)
          half(was, false)
          if (f < 0.5) half(was, true, Math.cos(f * Math.PI), f * 0.5)
          else half(now, false, -Math.cos(f * Math.PI), (1 - f) * 0.4)
        }
        c.fillStyle = 'rgba(60,40,20,0.35)'
        c.fillRect(-cw / 2, -Math.max(0.5, u * 0.15), cw, Math.max(1, u * 0.3))
        for (const sd of [-1, 1]) fillRR(c, sd * cw * 0.5 - u * 0.5, -u * 1.4, u, u * 2.8, u * 0.3, shade(acc, -0.2))
        strokeRR(c, -cw / 2, -ch / 2, cw, ch, cw * 0.08, rgba(acc, 0.6), Math.max(1, u * 0.15))
        c.restore()
        text(c, labels[i], x, cy + ch * 0.5 + ts * 0.9, { size: ts * 0.48, weight: 700, fam: 'en', color: '#FFE9C9', ls: ts * 0.1, a: ki, shadow: 'rgba(30,15,5,0.6)', blur: u })
      }
    }
  }),

  motion({
    id: 'wd-schedule',
    name: '婚礼流程',
    cat: 'wedding',
    sec: 7,
    build: 3,
    note: '婚礼当天流程单：一张象牙白长卡，顶上衬线「婚礼流程」+ 英文小字 + 饰线，下面每一项是「金色时间 · 竖金线上的节点 · 事项」三栏，逐行浮现；当前进行到的那一项有一块玫瑰色底条滑过去停住、节点换成小爱心并轻轻跳。婚礼跟拍讲流程、宾客须知、婚礼 vlog 时间节点用',
    params: [P.text('text', '标题', '婚礼流程'), P.text('items', '流程（时间 事项 | 分隔）', '10:28 迎亲出发|11:58 宾客入席|12:18 证婚仪式|12:38 交换戒指|13:00 婚宴开席|14:30 敬酒合影'), P.num('cur', '当前第几项', 4, 0, 10, 1, '', 'text'), P.accent(ROSE)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', ROSE)
      const items = m
        .s('items')
        .split(/[|｜\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => {
          const mm = s.match(/^(\S+)\s+(.+)$/)
          return mm ? { t: mm[1], d: mm[2] } : { t: '', d: s }
        })
        .slice(0, 8)
      const n = items.length
      if (!n) return
      const W = m.P ? z.W * 0.8 : u * 50
      const rh = m.P ? u * 7.6 : u * 6.4
      const headH = rh * 2.3
      const H = headH + n * rh + rh * 0.6
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.5
      const x0 = cx - W / 2
      const y0 = cy - H / 2
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      c.save()
      c.globalAlpha = m.A * kIn
      c.translate(0, (1 - kIn) * u * 4)
      paper(c, x0, y0, W, H, u * 1, { tone: [IVORY, '#F1E8DA'], seed: 11 })
      strokeRR(c, x0 + u * 1.2, y0 + u * 1.2, W - u * 2.4, H - u * 2.4, u * 0.6, rgba(GOLD, 0.7), Math.max(1, u * 0.15))
      c.restore()
      const ts = rh * 0.52
      const kh = m.k(0.3, 0.6, E.out3)
      text(c, m.s('text'), cx, y0 + headH * 0.38, { size: ts, weight: 800, fam: 'serif', color: COCOA, ls: ts * 0.3, a: kh })
      text(c, 'WEDDING  PROGRAM', cx, y0 + headH * 0.66, { size: ts * 0.36, weight: 600, fam: 'en', color: shade(GOLD, -0.3), ls: ts * 0.1, a: kh })
      divider(c, cx, y0 + headH * 0.84, W * 0.4, m.k(0.4, 0.6, E.out3), u * 0.7)
      const lx = x0 + W * 0.34
      const ry = (i: number): number => y0 + headH + rh * (i + 0.5)
      const kLine = m.k(0.6, 0.3 + n * 0.18, E.io2)
      c.strokeStyle = goldG(c, ry(0), ry(n - 1))
      c.lineWidth = Math.max(1, u * 0.2)
      c.beginPath()
      c.moveTo(lx, ry(0))
      c.lineTo(lx, lerp(ry(0), ry(n - 1), kLine))
      c.stroke()
      const cur = clamp(Math.round(m.n('cur', 4)) - 1, -1, n - 1)
      const kCur = m.k(0.9 + n * 0.18, 0.7, E.io3)
      if (cur >= 0 && kCur > 0) {
        const y = lerp(ry(0), ry(cur), kCur)
        fillRR(c, x0 + W * 0.06, y - rh * 0.4, W * 0.88, rh * 0.8, rh * 0.4, rgba(acc, 0.2))
        fillRR(c, x0 + W * 0.06, y - rh * 0.4, rh * 0.18, rh * 0.8, rh * 0.09, acc)
      }
      items.forEach((it, i) => {
        const ki = m.k(0.6 + i * 0.18, 0.45, E.out3)
        if (ki <= 0) return
        const y = ry(i)
        const on = i === cur && kCur >= 1
        const dx = (1 - ki) * u * 3
        text(c, it.t, lx - rh * 0.55 - dx, y, { size: rh * 0.36, weight: 700, fam: 'en', color: on ? shade(acc, -0.25) : shade(GOLD, -0.35), align: 'right', a: ki })
        if (on) {
          const b = 1 + 0.15 * bell(fract(m.t * 1.2))
          c.save()
          c.translate(lx, y)
          c.scale(b, b)
          heart(c, 0, 0, rh * 0.36)
          c.fillStyle = acc
          c.fill()
          c.restore()
        } else {
          dot(c, lx, y, rh * 0.1 * E.outBack(ki), i < cur ? GOLD : '#FFFFFF')
          c.strokeStyle = GOLD
          c.lineWidth = Math.max(1, u * 0.15)
          circle(c, lx, y, rh * 0.1 * E.outBack(ki))
          c.stroke()
        }
        text(c, it.d, lx + rh * 0.55 + dx, y, { size: rh * 0.36, weight: on ? 800 : 600, fam: 'serif', color: on ? COCOA : rgba(COCOA, i < cur ? 0.55 : 0.85), align: 'left', a: ki, maxW: W * 0.52 })
      })
    }
  }),

  motion({
    id: 'wd-sign-wall',
    name: '宾客签到墙',
    cat: 'wedding',
    sec: 8,
    build: 5,
    note: '婚礼签到墙：一块米白签名板，上方花体「Welcome」+ 新人名，四角压着小花枝；宾客的名字一个接一个被「写」出来（金色笔尖从左往右划过、字迹跟着显出来），每个名字随手歪一点、大小不一，散落在板子上；右下角签到人数跟着往上跳。婚礼签到环节、宾客祝福、感谢来宾用',
    params: [
      P.text('title', '花体标题', 'Welcome'),
      P.text('couple', '新人', '陈默 & 林夏 的婚礼'),
      P.text('guests', '宾客名（| 分隔）', '王小明|李思雨|张伟|周婷婷|赵磊|孙悦|吴昊然|郑佳怡|刘洋|陈雪'),
      P.num('count', '签到人数', 128, 0, 9999, 1, '', 'text'),
      P.accent(GOLD)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const guests = m
        .s('guests')
        .split(/[|｜\n,，、]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12)
      const W = m.P ? z.W * 0.92 : u * 74
      const H = m.P ? W * 1.08 : u * 62
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.5
      const x0 = cx - W / 2
      const y0 = cy - H / 2
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      c.save()
      c.globalAlpha = m.A * kIn
      c.translate(0, (1 - kIn) * u * 4)
      paper(c, x0, y0, W, H, u * 1.2, { tone: ['#FBF7F0', '#EFE6D8'], seed: 19 })
      strokeRR(c, x0 + u * 1.4, y0 + u * 1.4, W - u * 2.8, H - u * 2.8, u * 0.8, rgba(acc, 0.65), Math.max(1, u * 0.18))
      c.restore()
      const kg = m.k(0.3, 1.2, E.out3)
      sprig(c, x0 + u * 2.2, y0 + u * 2.2, W * 0.16, 0.25, kg, EUCA, 0.12, true)
      sprig(c, x0 + W - u * 2.2, y0 + H - u * 2.2, W * 0.16, Math.PI + 0.25, kg, SAGE, 0.12)
      rose(c, x0 + u * 3, y0 + u * 3, W * 0.03 * E.outBack(kg), BLUSH, 0.3)
      rose(c, x0 + W - u * 3, y0 + H - u * 3, W * 0.03 * E.outBack(kg), BLUSH, 1.1)
      const kt = m.k(0.4, 0.7, E.out3)
      const ts = W * 0.11
      text(c, m.s('title'), cx, y0 + H * 0.13, { size: ts, weight: 400, fam: 'script', color: goldG(c, y0 + H * 0.13 - ts / 2, y0 + H * 0.13 + ts / 2), a: kt, maxW: W * 0.7 })
      text(c, m.s('couple'), cx, y0 + H * 0.225, { size: W * 0.032, weight: 700, fam: 'serif', color: rgba(COCOA, 0.8), ls: W * 0.008, a: kt, maxW: W * 0.8 })
      divider(c, cx, y0 + H * 0.27, W * 0.36, m.k(0.6, 0.6, E.out3), u * 0.6, acc)
      // 名字的散落位置：两列交错 + 随机偏移
      const cols = m.P ? 2 : 3
      const rows = Math.ceil(guests.length / cols)
      const ga = y0 + H * 0.32
      const gh = H * 0.56
      const per = 0.42
      const t0 = 1.0
      let signed = 0
      guests.forEach((g, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const px = x0 + W * (0.12 + ((col + 0.5) / cols) * 0.76) + (hash(i, 2) - 0.5) * W * 0.08
        const py = ga + gh * ((row + 0.5) / Math.max(1, rows)) + (hash(i, 3) - 0.5) * gh * 0.08
        const ks = clamp((m.T - t0 - i * per) / (per * 0.9))
        if (ks <= 0) return
        if (ks >= 1) signed++
        const fs = W * (0.05 + hash(i, 4) * 0.018)
        const gw = measure(c, g, { size: fs, weight: 500, fam: 'kai' })
        c.save()
        c.translate(px, py)
        c.rotate((hash(i, 5) - 0.5) * 0.18)
        c.beginPath()
        c.rect(-gw / 2 - fs * 0.2, -fs, (gw + fs * 0.4) * ks, fs * 2)
        c.clip()
        text(c, g, 0, 0, { size: fs, weight: 500, fam: 'kai', color: hash(i, 6) > 0.5 ? COCOA : '#4A3B5C' })
        c.restore()
        if (ks < 1) {
          const rot = (hash(i, 5) - 0.5) * 0.18
          const nx = px + Math.cos(rot) * (-gw / 2 + gw * ks)
          const ny = py + Math.sin(rot) * (-gw / 2 + gw * ks) + Math.sin(ks * 30) * fs * 0.12
          c.save()
          c.translate(nx, ny)
          c.rotate(-0.7)
          c.fillStyle = goldG(c, -fs * 1.6, 0)
          c.beginPath()
          c.moveTo(0, 0)
          c.lineTo(-fs * 0.12, -fs * 0.4)
          c.lineTo(-fs * 0.12, -fs * 1.8)
          c.lineTo(fs * 0.12, -fs * 1.8)
          c.lineTo(fs * 0.12, -fs * 0.4)
          c.closePath()
          c.fill()
          c.restore()
          sparkle(c, nx, ny, fs * 0.22, '#FFF1C9', 0.9)
        }
      })
      const total = Math.round(m.n('count', 128))
      const shownN = Math.round(lerp(Math.max(0, total - guests.length), total, signed / Math.max(1, guests.length)))
      const kc = m.k(0.8, 0.5, E.out3)
      const fs = W * 0.034
      const label = `已签到 ${shownN} 位`
      const pw = measure(c, label, { size: fs, weight: 700 }) + fs * 1.6
      fillRR(c, x0 + W - pw - W * 0.08, y0 + H * 0.92 - fs * 0.9, pw, fs * 1.8, fs * 0.9, rgba(COCOA, 0.85 * kc))
      text(c, label, x0 + W - W * 0.08 - pw / 2, y0 + H * 0.92, { size: fs, weight: 700, color: '#FFF4E2', a: kc })
    }
  }),

  motion({
    id: 'wd-seat-card',
    name: '桌号座卡',
    cat: 'wedding',
    sec: 6,
    build: 2,
    note: '婚宴桌卡：一张对折的立式三角座卡从平躺慢慢立起来（背面那一片跟着露出来、桌面上有投影），正面象牙白卡上是「TABLE」小字、金色衬线大号桌号、桌名和几位宾客名，左上一小枝尤加利，立好后一道光从卡面扫过。宴会座位指引、婚礼布置特写、桌号介绍用',
    params: [P.text('no', '桌号', '08'), P.text('name', '桌名', '挚友席'), P.text('guests', '宾客（| 分隔）', '王小明 · 李思雨 · 张伟 · 周婷婷'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const W = m.P ? z.W * 0.62 : u * 38
      const H = W * 0.78
      const cx = w / 2
      const baseY = m.P ? h * 0.56 : h * 0.68
      const kIn = m.k(0, 0.4, E.out3)
      if (kIn <= 0) return
      const kUp = m.k(0.2, 1.1, E.outBack)
      const fy = clamp(kUp, 0.02, 1.08)
      const backH = H * 0.16 * clamp(kUp)
      // 桌面投影
      c.save()
      c.globalAlpha = m.A * kIn * 0.55
      c.fillStyle = radial(c, cx, baseY, 0, W * 0.7, ['rgba(0,0,0,0.6)', 'rgba(0,0,0,0)'])
      c.beginPath()
      c.ellipse(cx, baseY + u * 0.5, W * 0.62, H * 0.08 + (1 - clamp(kUp)) * H * 0.3, 0, 0, TAU)
      c.fill()
      c.restore()
      const topY = baseY - H * fy
      // 背面那片（略暗、在顶部折线后面露出一窄条）
      c.save()
      c.globalAlpha = m.A * kIn
      c.beginPath()
      c.moveTo(cx - W / 2 + W * 0.02, topY)
      c.lineTo(cx + W / 2 - W * 0.02, topY)
      c.lineTo(cx + W / 2 - W * 0.06, topY - backH * 0.25)
      c.lineTo(cx - W / 2 + W * 0.06, topY - backH * 0.25)
      c.closePath()
      c.fillStyle = '#D9CDBB'
      c.fill()
      // 正面
      c.translate(cx, baseY)
      c.scale(1, fy)
      shadow(c, 'rgba(0,0,0,0.35)', u * 2, u * 0.6)
      fillRR(c, -W / 2, -H, W, H, u * 0.4, lin(c, 0, -H, 0, 0, [IVORY, '#EEE4D3']))
      noShadow(c)
      strokeRR(c, -W / 2 + W * 0.04, -H + W * 0.04, W * 0.92, H - W * 0.08, u * 0.3, goldG(c, -H, 0), Math.max(1, u * 0.22))
      const kg = m.k(0.9, 0.9, E.out3)
      sprig(c, -W / 2 + W * 0.07, -H + W * 0.07, W * 0.2, 0.5, kg, EUCA, 0.15, true)
      const kt = m.k(0.9, 0.6, E.out3)
      text(c, 'TABLE', 0, -H * 0.8, { size: H * 0.07, weight: 700, fam: 'en', color: shade(GOLD, -0.35), ls: H * 0.04, a: kt })
      text(c, m.s('no'), 0, -H * 0.54, { size: H * 0.34, weight: 700, fam: 'serif', color: goldG(c, -H * 0.7, -H * 0.38), a: kt, shadow: 'rgba(120,80,30,0.25)', blur: u * 0.6, oy: u * 0.2 })
      divider(c, 0, -H * 0.33, W * 0.36, m.k(1.1, 0.5, E.out3), u * 0.6, acc)
      text(c, m.s('name'), 0, -H * 0.22, { size: H * 0.085, weight: 800, fam: 'serif', color: COCOA, ls: H * 0.02, a: m.k(1.2, 0.5), maxW: W * 0.8 })
      text(c, m.s('guests').replace(/[|｜]/g, ' · '), 0, -H * 0.1, { size: H * 0.05, weight: 500, fam: 'serif', color: rgba(COCOA, 0.7), a: m.k(1.35, 0.5), maxW: W * 0.84 })
      c.restore()
      const ksh = m.k(1.5, 0.9, E.io2)
      if (ksh > 0 && ksh < 1) {
        c.save()
        c.translate(cx, baseY)
        c.beginPath()
        c.rect(-W / 2, -H, W, H)
        c.clip()
        const bx = lerp(-W, W, ksh)
        c.fillStyle = lin(c, bx - W * 0.2, 0, bx + W * 0.2, 0, ['rgba(255,255,255,0)', 'rgba(255,250,235,0.55)', 'rgba(255,255,255,0)'])
        c.beginPath()
        c.moveTo(bx - W * 0.25, 0)
        c.lineTo(bx, -H)
        c.lineTo(bx + W * 0.15, -H)
        c.lineTo(bx - W * 0.1, 0)
        c.closePath()
        c.fill()
        c.restore()
      }
    }
  }),

  motion({
    id: 'wd-host-lower',
    name: '婚礼名条',
    cat: 'wedding',
    sec: 6,
    build: 1.6,
    note: '婚礼人物名条（主持 / 伴郎伴娘 / 证婚人）：左下角一朵玫瑰带两枝叶先长出来，一道香槟金细线从花旁往右拉开，线上衬线大名字（字间距从松到紧收拢）、线下英文身份 + 中文身份，背后一条往右渐隐的暖棕色底，金线上偶尔滑过一道光。婚礼跟拍里人物出场介绍用',
    params: [P.text('name', '名字', '张 明 远'), P.text('role', '身份', '婚礼主持人'), P.text('en', '英文身份', 'MASTER OF CEREMONIES'), P.accent(BLUSH)],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const acc = m.col('accent', BLUSH)
      const ns = m.P ? u * 7.6 : u * 6
      const by = m.P ? z.low : h * 0.8
      const x0 = z.L + ns * 0.9
      const kIn = m.k(0, 0.5, E.out3)
      if (kIn <= 0) return
      const name = m.s('name')
      const kn = m.k(0.45, 0.9, E.out4)
      const ls = ns * lerp(0.5, 0.12, kn)
      const nw = measure(c, name, { size: ns, weight: 700, fam: 'serif', ls })
      const role = m.s('role')
      const en = m.s('en')
      const rs = ns * 0.36
      const rw = measure(c, `${en}  ·  ${role}`, { size: rs, weight: 600, fam: 'en', ls: rs * 0.1 })
      const lw = Math.max(nw, rw) + ns * 1.2
      c.save()
      c.globalAlpha = m.A * kIn
      c.fillStyle = lin(c, x0 - ns, 0, x0 + lw + ns * 2, 0, ['rgba(35,22,18,0.72)', 'rgba(35,22,18,0.45)', 'rgba(35,22,18,0)'])
      c.fillRect(x0 - ns * 1.2, by - ns * 1.1, lw + ns * 3.2, ns * 2.2)
      c.restore()
      const kf = m.k(0, 0.9, E.out3)
      sprig(c, x0 - ns * 0.3, by, ns * 1.4, -Math.PI * 0.62, kf, EUCA, 0.2, true)
      sprig(c, x0 - ns * 0.3, by, ns * 1.1, Math.PI * 0.62, kf, SAGE, -0.2)
      rose(c, x0 - ns * 0.3, by, ns * 0.42 * E.outBack(m.k(0.2, 0.6, E.lin)), acc, m.t * 0.1)
      const kl = m.k(0.35, 0.8, E.io3)
      const lx = x0 + ns * 0.8
      c.fillStyle = goldH(c, lx - ns * 0.5, lx + lw * kl)
      c.fillRect(lx, by - Math.max(0.5, u * 0.12), lw * kl, Math.max(1, u * 0.24))
      const g = fract(m.t / 3.2)
      if (kl >= 1 && g < 0.3) {
        const gx = lx + lw * (g / 0.3)
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = radial(c, gx, by, 0, ns * 0.8, ['rgba(255,240,200,0.9)', 'rgba(255,240,200,0)'])
        c.fillRect(gx - ns * 0.8, by - ns * 0.8, ns * 1.6, ns * 1.6)
        c.restore()
      }
      text(c, name, lx, by - ns * 0.56, { size: ns, weight: 700, fam: 'serif', color: '#FFF8EE', align: 'left', ls, a: clamp(kn * 1.5), shadow: 'rgba(20,10,5,0.6)', blur: u * 1.2 })
      const kr = m.k(0.8, 0.6, E.out3)
      c.save()
      c.globalAlpha = m.A * kr
      const ew = measure(c, en, { size: rs, weight: 600, fam: 'en', ls: rs * 0.1 })
      text(c, en, lx, by + rs * 1.25, { size: rs, weight: 600, fam: 'en', color: goldG(c, by, by + rs * 2.4), align: 'left', ls: rs * 0.1 })
      text(c, `·  ${role}`, lx + ew + rs * 0.6, by + rs * 1.25, { size: rs * 1.08, weight: 700, fam: 'serif', color: '#FFEFD8', align: 'left' })
      c.restore()
    }
  })
]

// ── C 段用的小工具 ──────────────────────────────────────────────────

/** 一个祥云卷：从 (x,y) 起往 dir 方向卷 1.6 圈的螺线（r 是外圈半径） */
function curl(c: C, x: number, y: number, r: number, dir: number, rot = 0): void {
  const n = 28
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = rot + dir * t * Math.PI * 1.7
    const rr2 = r * (1 - t * 0.78)
    const px = x + Math.cos(a) * rr2
    const py = y + Math.sin(a) * rr2
    if (i) c.lineTo(px, py)
    else c.moveTo(px, py)
  }
}

/** 祥云：一大一小两个卷 + 底下拖出去的云尾，描金线（k 是生长进度） */
function xiangyun(c: C, x: number, y: number, s: number, col: string | CanvasGradient, lw: number, flip = 1, k = 1): void {
  if (k <= 0) return
  c.save()
  c.translate(x, y)
  c.scale(flip * k, k)
  c.strokeStyle = col
  c.lineWidth = lw / Math.max(0.2, k)
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.beginPath()
  curl(c, 0, 0, s * 0.5, -1, Math.PI / 2)
  c.stroke()
  c.beginPath()
  curl(c, s * 0.62, s * 0.12, s * 0.34, 1, Math.PI / 2)
  c.stroke()
  c.beginPath()
  curl(c, -s * 0.52, s * 0.2, s * 0.26, -1, Math.PI / 2)
  c.stroke()
  c.beginPath()
  c.moveTo(-s * 0.9, s * 0.5)
  c.quadraticCurveTo(-s * 0.2, s * 0.62, s * 0.3, s * 0.48)
  c.quadraticCurveTo(s * 0.9, s * 0.36, s * 1.4, s * 0.52)
  c.stroke()
  c.restore()
}

/** 尖拱（哥特窗）路径：底边中点 (x,y)，宽 w、总高 h */
function archPath(c: C, x: number, y: number, w: number, h: number): void {
  const r = w * 0.86
  const sh = h - w * 0.75
  c.beginPath()
  c.moveTo(x - w / 2, y)
  c.lineTo(x - w / 2, y - sh)
  c.arcTo(x - w / 2, y - h + w * 0.12, x, y - h, r)
  c.lineTo(x, y - h)
  c.arcTo(x + w / 2, y - h + w * 0.12, x + w / 2, y - sh, r)
  c.lineTo(x + w / 2, y)
  c.closePath()
}

const WEDDING_C: MotionAssetDef[] = [
  motion({
    id: 'wd-parent-lower',
    name: '致辞名条',
    cat: 'wedding',
    sec: 6,
    build: 1.6,
    note: '中式致辞名条：一条大红描金横条从左边推出来，左端一方竖排「致辞」金字小印，条上金色衬线大名 + 身份小签（新郎父亲 / 证婚人），右端一朵描金祥云一笔笔卷出来、慢慢浮动，横条上下两道金线、一道金光从左扫到右。中式婚礼父母致辞、证婚人讲话、长辈出镜介绍用',
    params: [P.text('name', '名字', '陈建国'), P.text('role', '身份', '新郎父亲'), P.text('seal', '小印（两字竖排）', '致辞'), P.accent(GOLD)],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const bh = m.P ? u * 12 : u * 10
      const by = m.P ? z.low : h * 0.8
      const x0 = z.L
      const name = m.s('name')
      const role = m.s('role')
      const ns = bh * 0.46
      const nw = measure(c, name, { size: ns, weight: 800, fam: 'serif', ls: ns * 0.2 })
      const rs = bh * 0.2
      const rw = measure(c, role, { size: rs, weight: 700, fam: 'serif' }) + rs * 1.6
      const sealW = bh * 0.78
      const bw = Math.min(z.W, sealW + bh * 0.5 + nw + rs + rw + bh * 2.2)
      const kIn = m.k(0, 0.6, E.out4)
      if (kIn <= 0) return
      c.save()
      c.beginPath()
      c.rect(x0 - u, by - bh, bw * kIn + u * 2, bh * 2)
      c.clip()
      shadow(c, 'rgba(50,0,0,0.45)', u * 2, u * 0.6)
      c.fillStyle = lin(c, x0, 0, x0 + bw, 0, [shade(CRED, 0.05), CRED, rgba(CRED_D, 0.92)])
      c.beginPath()
      c.moveTo(x0, by - bh / 2)
      c.lineTo(x0 + bw - bh * 0.35, by - bh / 2)
      c.lineTo(x0 + bw, by)
      c.lineTo(x0 + bw - bh * 0.35, by + bh / 2)
      c.lineTo(x0, by + bh / 2)
      c.closePath()
      c.fill()
      noShadow(c)
      c.fillStyle = goldH(c, x0 - bw * 0.2, x0 + bw * 1.1, 0.95)
      c.fillRect(x0, by - bh / 2 + bh * 0.08, bw - bh * 0.3, Math.max(1, bh * 0.025))
      c.fillRect(x0, by + bh / 2 - bh * 0.1, bw - bh * 0.3, Math.max(1, bh * 0.025))
      const ks = m.k(0.7, 0.9, E.io2)
      if (ks > 0 && ks < 1) {
        const sx = lerp(x0 - bh, x0 + bw + bh, ks)
        c.save()
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, sx - bh, 0, sx + bh, 0, ['rgba(255,220,150,0)', 'rgba(255,220,150,0.35)', 'rgba(255,220,150,0)'])
        c.fillRect(sx - bh, by - bh / 2, bh * 2, bh)
        c.restore()
      }
      c.restore()
      // 小印
      const kSeal = m.k(0.35, 0.4, E.outBack)
      if (kSeal > 0) {
        const sx = x0 + bh * 0.2 + sealW / 2
        c.save()
        c.translate(sx, by)
        c.scale(kSeal, kSeal)
        fillRR(c, -sealW / 2, -bh * 0.38, sealW, bh * 0.76, bh * 0.06, goldG(c, -bh * 0.4, bh * 0.4))
        strokeRR(c, -sealW / 2 + bh * 0.05, -bh * 0.33, sealW - bh * 0.1, bh * 0.66, bh * 0.04, CRED_D, Math.max(1, bh * 0.025))
        const sc = Array.from(m.s('seal')).slice(0, 2)
        sc.forEach((ch, i) => text(c, ch, 0, (i - (sc.length - 1) / 2) * bh * 0.3, { size: bh * 0.27, weight: 900, fam: 'serif', color: CRED_D }))
        c.restore()
      }
      const kn = m.k(0.45, 0.6, E.out3)
      const nx = x0 + bh * 0.2 + sealW + bh * 0.45
      text(c, name, nx + (1 - kn) * u * 3, by + ns * 0.04, { size: ns, weight: 800, fam: 'serif', color: goldG(c, by - ns / 2, by + ns / 2), align: 'left', ls: ns * 0.2, a: kn, shadow: 'rgba(60,0,0,0.5)', blur: u * 0.6, oy: u * 0.2 })
      const kr = m.k(0.7, 0.5, E.out3)
      const rx = nx + nw + rs * 0.6
      if (kr > 0) {
        fillRR(c, rx, by - rs * 0.85, rw, rs * 1.7, rs * 0.3, rgba(shade(acc, 0.5), 0.92 * kr))
        text(c, role, rx + rw / 2, by + rs * 0.04, { size: rs, weight: 700, fam: 'serif', color: CRED_D, a: kr })
      }
      const kc = m.k(0.8, 1, E.out3)
      xiangyun(c, x0 + bw - bh * 1.1, by - bh * 0.08 + Math.sin(m.t * 1.2) * bh * 0.04, bh * 0.36, goldG(c, by - bh * 0.4, by + bh * 0.4), Math.max(1, bh * 0.035), 1, kc)
    }
  }),

  motion({
    id: 'wd-polaroid-wall',
    name: '拍立得照片绳',
    cat: 'wedding',
    sec: 7,
    build: 2.6,
    note: '照片绳回忆墙：一根带暖光小灯泡的麻绳垂成弧线横过画面，三张拍立得（可换照片）一张接一张从上面掉下来、被木夹子夹住，落下后像钟摆一样晃几下慢慢停住，白边下方是手写小字，灯泡一闪一闪。恋爱回忆、婚礼快剪照片串场、纪念日相册用',
    params: [P.image('img1', '照片 1'), P.image('img2', '照片 2'), P.image('img3', '照片 3'), P.text('caps', '手写字（| 分隔）', '第一次约会|一起去看海|她说我愿意'), P.accent('#FFD48A', '灯光色')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FFD48A')
      const caps = m.s('caps').split(/[|｜]/).map((s) => s.trim())
      const n = 3
      const yA = m.P ? h * 0.2 : h * 0.18
      const sag = m.P ? h * 0.05 : h * 0.09
      const xL = -w * 0.02
      const xR = w * 1.02
      const ropeY = (x: number): number => {
        const f = (x - xL) / (xR - xL)
        return yA + sag * 4 * f * (1 - f)
      }
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      // 麻绳
      c.save()
      c.globalAlpha = m.A * kIn
      c.strokeStyle = '#C8A47A'
      c.lineWidth = Math.max(1.5, u * 0.35)
      c.beginPath()
      for (let i = 0; i <= 40; i++) {
        const x = lerp(xL, xR, i / 40)
        if (i) c.lineTo(x, ropeY(x))
        else c.moveTo(x, ropeY(x))
      }
      c.stroke()
      // 灯泡
      const nb = m.P ? 9 : 14
      for (let i = 0; i < nb; i++) {
        const x = lerp(xL, xR, (i + 0.5) / nb)
        const y = ropeY(x) + u * 1.6
        const tw = 0.55 + 0.45 * Math.sin(m.t * (1.5 + hash(i, 1)) + i * 2)
        line(c, x, ropeY(x), x, y - u * 0.6, '#6B5A48', Math.max(1, u * 0.15))
        glow(c, x, y, u * 4.5, acc, 0.5 * tw)
        dot(c, x, y, u * 0.75, shade(acc, 0.5))
      }
      c.restore()
      const pw = m.P ? w * 0.27 : u * 22
      const ph = pw * 1.2
      for (let i = 0; i < n; i++) {
        const fx = m.P ? 0.2 + i * 0.3 : 0.25 + i * 0.25
        const px = w * fx
        const py = ropeY(px)
        const t0 = 0.4 + i * 0.5
        const kd = m.k(t0, 0.45, E.outBounce)
        if (kd <= 0) continue
        const ts = Math.max(0, m.T - t0 - 0.35)
        const swing = (0.16 + hash(i, 3) * 0.08) * Math.exp(-ts * 1.3) * Math.sin(ts * 5.2 + i) + Math.sin(m.t * 0.9 + i * 2) * 0.012
        const base = (hash(i, 4) - 0.5) * 0.12
        c.save()
        c.translate(px, py - (1 - kd) * h * 0.5)
        c.rotate(base + swing)
        const x0 = -pw / 2
        const y0 = u * 1.2
        shadow(c, 'rgba(0,0,0,0.45)', u * 2.5, u * 1)
        fillRR(c, x0, y0, pw, ph, u * 0.3, '#FBFAF6')
        noShadow(c)
        const pad = pw * 0.07
        photo(c, m.s(`img${i + 1}`), x0 + pad, y0 + pad, pw - pad * 2, pw - pad * 2, 0, 200 + i * 40)
        c.fillStyle = lin(c, 0, y0 + pad, 0, y0 + pw, ['rgba(255,240,210,0.14)', 'rgba(0,0,0,0)'])
        c.fillRect(x0 + pad, y0 + pad, pw - pad * 2, pw - pad * 2)
        text(c, caps[i] ?? '', 0, y0 + pw - pad + (ph - pw + pad) / 2, { size: pw * 0.085, weight: 500, fam: 'hand', color: '#3A3A48', maxW: pw * 0.86 })
        // 木夹
        fillRR(c, -pw * 0.05, -u * 1.4, pw * 0.1, u * 4.6, u * 0.3, lin(c, -pw * 0.05, 0, pw * 0.05, 0, ['#D9B98C', '#B48A58']))
        line(c, -pw * 0.05, u * 0.6, pw * 0.05, u * 0.6, 'rgba(80,50,20,0.5)', Math.max(1, u * 0.12))
        c.restore()
      }
    }
  }),

  motion({
    id: 'wd-script-title',
    name: '花体标题',
    cat: 'wedding',
    sec: 6,
    build: 2.6,
    note: '「Just Married」花体金字被一支看不见的金笔从左往右「写」出来（笔尖处一颗亮星 + 洒落的金粉），写完下面一道花式下划线从中间往两边甩开，再浮出一行字距很开的中文小标题，金字上偶尔滑过一道反光。婚礼片头、官宣、婚纱照标题用',
    params: [P.text('text', '花体字', 'Just Married'), P.text('sub', '中文小标题', '我 们 结 婚 啦'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const s = m.s('text')
      const cx = w / 2
      const cy = m.P ? h * 0.4 : h * 0.44
      let ts = m.P ? u * 17 : u * 15
      const tw0 = measure(c, s, { size: ts, weight: 400, fam: 'script' })
      if (tw0 > z.W * 0.95) ts *= (z.W * 0.95) / tw0
      const tw = measure(c, s, { size: ts, weight: 400, fam: 'script' })
      const kw = m.k(0.2, 1.8, E.io2)
      if (kw <= 0) return
      const x0 = cx - tw / 2 - ts * 0.2
      const edge = x0 + (tw + ts * 0.5) * kw
      const shine = m.T > 2.6 ? fract((m.T - 2.6) / 3) : -1
      c.save()
      c.beginPath()
      c.rect(x0 - ts, cy - ts * 1.2, edge - x0 + ts, ts * 2.4)
      c.clip()
      text(c, s, cx, cy, { size: ts, weight: 400, fam: 'script', color: goldG(c, cy - ts * 0.5, cy + ts * 0.5), shadow: 'rgba(40,20,0,0.55)', blur: u * 1.6, oy: u * 0.4 })
      if (shine >= 0 && shine < 0.35) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const k = shine / 0.35
        text(c, s, cx, cy, { size: ts, weight: 400, fam: 'script', color: lin(c, x0 + tw * (k * 1.4 - 0.3), 0, x0 + tw * (k * 1.4 - 0.1), 0, ['rgba(255,255,255,0)', 'rgba(255,250,230,0.7)', 'rgba(255,255,255,0)']) })
        c.restore()
      }
      c.restore()
      if (kw < 1) {
        const ny = cy + Math.sin(kw * 22) * ts * 0.18
        glow(c, edge, ny, ts * 0.5, shade(acc, 0.4), 0.7)
        sparkle(c, edge, ny, ts * 0.16, '#FFFFFF', 1, kw * 6)
      }
      // 洒下来的金粉（跟着笔尖的历史位置往下落）
      c.fillStyle = '#FFE7A8'
      c.beginPath()
      for (let i = 0; i < 36; i++) {
        const at = 0.2 + hash(i, 1) * 1.8
        const age = m.T - at
        if (age < 0 || age > 1.6) continue
        const kx = E.io2(clamp((at - 0.2) / 1.8))
        const px = x0 + (tw + ts * 0.5) * kx + (hash(i, 2) - 0.5) * ts * 0.4
        const py = cy + (hash(i, 3) - 0.3) * ts * 0.4 + age * age * ts * 0.6
        const r = u * (0.15 + hash(i, 4) * 0.25) * (1 - age / 1.6)
        c.moveTo(px + r, py)
        c.arc(px, py, r, 0, TAU)
      }
      c.fill()
      // 花式下划线：中间一个小环，两边甩出去的弧
      const ku = m.k(1.8, 0.8, E.out3)
      if (ku > 0) {
        const uy = cy + ts * 0.62
        const L = tw * 0.42 * ku
        c.strokeStyle = goldH(c, cx - L * 1.1, cx + L * 1.1)
        c.lineWidth = Math.max(1, u * 0.3)
        c.lineCap = 'round'
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.moveTo(cx + sd * ts * 0.12, uy)
          c.bezierCurveTo(cx + sd * L * 0.35, uy + ts * 0.1, cx + sd * L * 0.7, uy - ts * 0.08, cx + sd * L, uy + ts * 0.02)
          c.stroke()
        }
        c.beginPath()
        c.ellipse(cx, uy - ts * 0.02, ts * 0.12 * ku, ts * 0.07 * ku, 0, 0, TAU)
        c.stroke()
      }
      const kS = m.k(2.1, 0.7, E.out3)
      const ss = m.P ? u * 4.6 : u * 3.6
      text(c, m.s('sub'), cx, cy + ts * 0.62 + ss * 1.6 + (1 - kS) * u * 2, { size: ss, weight: 700, fam: 'serif', color: '#FFF6EA', ls: ss * 0.3, a: kS, shadow: 'rgba(40,20,0,0.6)', blur: u, maxW: z.W })
    }
  }),

  motion({
    id: 'wd-lace-frame',
    name: '蕾丝边框',
    cat: 'wedding',
    sec: 6,
    build: 2,
    note: '全屏蕾丝画框：四边一圈白色扇贝蕾丝（每个扇贝里有镂空小孔、里侧一道细线）从左上角顺时针一路织出来，四角各一簇玫瑰 + 叶子，边缘压一层柔和的象牙白暗角；底部可选一行花体字。婚纱照、婚礼 MV、甜蜜片段整段套用',
    params: [P.text('text', '底部花体字（可留空）', 'Forever & Always'), P.accent(BLUSH)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', BLUSH)
      const kIn = m.k(0, 0.6, E.out2)
      if (kIn <= 0) return
      c.save()
      c.globalAlpha = m.A * kIn
      c.fillStyle = radial(c, w / 2, h / 2, Math.min(w, h) * 0.4, Math.hypot(w, h) * 0.55, ['rgba(255,248,238,0)', 'rgba(255,248,238,0.28)'])
      c.fillRect(0, 0, w, h)
      c.restore()
      const ins = u * 1.8
      const s = u * 3
      const kw = m.k(0.1, 1.6, E.io2)
      // 按周长排扇贝：贴着外圈白边往里鼓，k 按周长顺序点亮
      const edges: Array<[number, number, number, number, number]> = [
        [ins, ins, w - ins, ins, Math.PI / 2],
        [w - ins, ins, w - ins, h - ins, Math.PI],
        [w - ins, h - ins, ins, h - ins, -Math.PI / 2],
        [ins, h - ins, ins, ins, 0]
      ]
      const per = 2 * (w + h - ins * 4)
      let acc0 = 0
      const scal = new Path2D()
      const holes = new Path2D()
      for (const [x0, y0, x1, y1, out] of edges) {
        const len = Math.hypot(x1 - x0, y1 - y0)
        const n = Math.max(1, Math.round(len / (s * 2)))
        for (let i = 0; i < n; i++) {
          const g = (acc0 + ((i + 0.5) / n) * len) / per
          if (g > kw) break
          const f = (i + 0.5) / n
          const px = lerp(x0, x1, f)
          const py = lerp(y0, y1, f)
          const r = (len / n) * 0.5
          scal.moveTo(px + Math.cos(out - Math.PI / 2) * r, py + Math.sin(out - Math.PI / 2) * r)
          scal.arc(px, py, r, out - Math.PI / 2, out + Math.PI / 2)
          const hr = r * 0.2
          holes.moveTo(px + Math.cos(out) * r * 0.5 + hr, py + Math.sin(out) * r * 0.5)
          holes.arc(px + Math.cos(out) * r * 0.5, py + Math.sin(out) * r * 0.5, hr, 0, TAU)
          for (const da of [-0.75, 0.75]) {
            const qx = px + Math.cos(out + da) * r * 0.62
            const qy = py + Math.sin(out + da) * r * 0.62
            holes.moveTo(qx + hr * 0.6, qy)
            holes.arc(qx, qy, hr * 0.6, 0, TAU)
          }
        }
        acc0 += len
      }
      c.save()
      shadow(c, 'rgba(0,0,0,0.25)', u * 0.8, u * 0.2)
      c.fillStyle = 'rgba(255,253,248,0.92)'
      c.fill(scal)
      noShadow(c)
      c.fillStyle = 'rgba(120,100,90,0.35)'
      c.fill(holes)
      c.restore()
      // 内侧细线
      const kl = m.k(0.4, 1.4, E.io2)
      if (kl > 0) {
        c.fillStyle = rgba('#FFFDF8', 0.92 * kl)
        c.fillRect(0, 0, w, ins)
        c.fillRect(0, h - ins, w, ins)
        c.fillRect(0, ins, ins, h - ins * 2)
        c.fillRect(w - ins, ins, ins, h - ins * 2)
        c.strokeStyle = 'rgba(255,253,248,0.8)'
        c.lineWidth = Math.max(1, u * 0.16)
        const ii = ins + s * 1.6
        c.setLineDash([u * 0.5, u * 0.7])
        c.save()
        c.beginPath()
        c.rect(0, 0, w * kl * 1.2, h)
        c.clip()
        c.strokeRect(ii, ii, w - ii * 2, h - ii * 2)
        c.restore()
        c.setLineDash([])
      }
      // 四角花
      const corners: Array<[number, number, number]> = [
        [ins, ins, Math.PI * 0.25],
        [w - ins, ins, Math.PI * 0.75],
        [w - ins, h - ins, Math.PI * 1.25],
        [ins, h - ins, Math.PI * 1.75]
      ]
      corners.forEach(([x, y, a], i) => {
        const kc = m.k(0.6 + i * 0.25, 0.8, E.out3)
        if (kc <= 0) return
        sprig(c, x, y, u * 15, a - 0.62, kc, EUCA, 0.15, true)
        sprig(c, x, y, u * 13, a + 0.62, kc, SAGE, -0.15)
        const kr = E.outBack(clamp((kc - 0.3) / 0.5))
        rose(c, x + Math.cos(a) * u * 3.5, y + Math.sin(a) * u * 3.5, u * 5 * kr, acc, a)
        rose(c, x + Math.cos(a + 0.75) * u * 7.5, y + Math.sin(a + 0.75) * u * 7.5, u * 3.4 * kr, IVORY, a + 1)
        rose(c, x + Math.cos(a - 0.75) * u * 7.5, y + Math.sin(a - 0.75) * u * 7.5, u * 3.1 * kr, shade(acc, -0.12), a + 2)
      })
      const t = m.s('text')
      if (t) {
        const ts = m.P ? u * 7.5 : u * 6.5
        text(c, t, w / 2, h - ins - ts * 1.3, { size: ts, weight: 400, fam: 'script', color: '#FFFFFF', a: m.k(1.6, 0.8), shadow: 'rgba(80,40,40,0.6)', blur: u * 1.5, maxW: w * 0.7 })
      }
    }
  }),

  motion({
    id: 'wd-dress-line',
    name: '婚纱线描',
    cat: 'wedding',
    sec: 6,
    build: 3,
    note: '一支发光的白色细笔把一件抹胸 A 字婚纱一笔画出来（心形领口、收腰、蓬开的裙摆和拖尾），接着画裙褶线和腰间缎带，画完后裙身淡淡地铺一层白纱、裙摆上星星点点的碎钻闪光，旁边浮出花体「Say Yes to the Dress」+ 中文小字。婚纱试穿、婚纱店、备婚 vlog 用',
    params: [P.text('text', '花体字', 'Say Yes to the Dress'), P.text('sub', '中文小字', '遇见对的那一件'), P.accent('#FFFFFF', '线条色')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFFFFF')
      const H = m.P ? h * 0.42 : h * 0.64
      const cx = m.P ? w / 2 : w * 0.3
      const top = m.P ? h * 0.14 : h * 0.16
      const P0: Array<[number, number]> = [
        [0, 0.1], [0.05, 0.035], [0.11, 0.04], [0.135, 0.12], [0.12, 0.24], [0.13, 0.3], [0.2, 0.5], [0.3, 0.74], [0.4, 0.92], [0.47, 0.99],
        [0.3, 1.0], [0.1, 1.01], [-0.12, 1.0], [-0.3, 0.98], [-0.37, 0.92], [-0.29, 0.74], [-0.2, 0.5], [-0.13, 0.3], [-0.12, 0.24], [-0.135, 0.12], [-0.11, 0.04], [-0.05, 0.035], [0, 0.1]
      ]
      const toPt = ([x, y]: [number, number]): Pt => [cx + x * H, top + y * H]
      const outline = P0.map(toPt)
      const folds: Pt[][] = [
        [[0.02, 0.31], [0.04, 0.6], [0.08, 1.0]],
        [[-0.04, 0.31], [-0.08, 0.62], [-0.16, 0.99]],
        [[0.07, 0.31], [0.14, 0.6], [0.28, 0.98]],
        [[-0.09, 0.31], [-0.16, 0.62], [-0.27, 0.95]]
      ].map((f) => f.map((p) => toPt(p as [number, number])))
      const kO = m.k(0.2, 1.8, E.io2)
      if (kO <= 0) return
      const kF = m.k(1.7, 0.9, E.out2)
      const kS = m.k(2.2, 0.8, E.out3)
      // 白纱
      if (kS > 0) {
        c.save()
        c.beginPath()
        outline.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
        c.closePath()
        c.fillStyle = lin(c, 0, top, 0, top + H, [rgba('#FFFFFF', 0.42 * kS), rgba('#FFF4F2', 0.22 * kS)])
        c.fill()
        c.restore()
      }
      c.save()
      c.shadowColor = rgba(acc, 0.8)
      c.shadowBlur = u * 1.2
      c.lineJoin = 'round'
      c.lineCap = 'round'
      const lw = Math.max(1.5, u * 0.35)
      const pen = polyline(c, outline, kO, acc, lw, true)
      for (const f of folds) polyline(c, f, kF, rgba(acc, 0.7), lw * 0.6, true)
      if (kF > 0) {
        const [ax, ay] = toPt([-0.13, 0.27])
        const [bx, by] = toPt([0.13, 0.27])
        c.strokeStyle = rgba(acc, 0.9)
        c.lineWidth = lw * 1.4
        c.beginPath()
        c.moveTo(ax, ay)
        c.quadraticCurveTo(cx, ay + H * 0.03, ax + (bx - ax) * kF, by)
        c.stroke()
      }
      c.restore()
      if (kO < 1) {
        glow(c, pen[0], pen[1], u * 3, acc, 0.8)
        sparkle(c, pen[0], pen[1], u * 1.4, '#FFFFFF', 1, m.t * 4)
      }
      if (kS > 0) {
        for (let i = 0; i < 14; i++) {
          const fx = (hash(i, 1) - 0.5) * 0.6
          const fy = 0.45 + hash(i, 2) * 0.5
          if (Math.abs(fx) > 0.1 + (fy - 0.3) * 0.48) continue
          const [x, y] = toPt([fx, fy])
          const tw = bell(fract(m.t * 0.7 + hash(i, 3)))
          sparkle(c, x, y, u * 1.1 * tw * kS, '#FFFFFF', tw * kS)
        }
      }
      const kt = m.k(2.0, 0.8, E.out3)
      const ts = m.P ? u * 7.5 : u * 6.5
      const tx = m.P ? w / 2 : w * 0.7
      const ty = m.P ? top + H + ts * 1.1 : h * 0.46
      text(c, m.s('text'), tx, ty + (1 - kt) * u * 2, { size: ts, weight: 400, fam: 'script', color: '#FFFFFF', a: kt, maxW: m.P ? z.W : w * 0.48, shadow: 'rgba(60,30,40,0.6)', blur: u * 1.4 })
      text(c, m.s('sub'), tx, ty + ts * 1.05, { size: ts * 0.42, weight: 700, fam: 'serif', color: '#FFF0F0', ls: ts * 0.12, a: m.k(2.3, 0.6), shadow: 'rgba(60,30,40,0.6)', blur: u })
    }
  }),

  motion({
    id: 'wd-church-light',
    name: '教堂光芒',
    cat: 'wedding',
    sec: 7,
    build: 2.4,
    note: '教堂彩窗圣光：顶部一扇尖拱彩色玻璃窗慢慢亮起来（铅条分格、玫瑰窗圆心、各格颜色轻轻呼吸），窗下一束束体积光斜着打下来、光里飘着灰尘，画面其他地方压暗一点；光束落点浮出衬线标题 + 花体英文。教堂仪式、宣誓、神圣时刻、婚礼开场用',
    params: [P.text('text', '标题', '在上帝与亲友的见证下'), P.text('en', '花体英文', 'I Do'), P.accent('#FFE2A8', '光色')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFE2A8')
      const kIn = m.k(0, 1.2, E.out2)
      if (kIn <= 0) return
      const ww = m.P ? w * 0.36 : w * 0.16
      const wh = ww * 1.7
      const wx = m.P ? w * 0.5 : w * 0.5
      const wy = m.P ? h * 0.08 + wh : h * 0.06 + wh
      c.fillStyle = rgba('#0A0710', 0.4 * kIn)
      c.fillRect(0, 0, w, h)
      // 体积光：从窗底往右下斜着散开的几条光带
      const ground = m.P ? h * 0.72 : h * 0.95
      const sk = (m.P ? w * 0.12 : w * 0.18) * 1
      c.save()
      c.globalCompositeOperation = 'lighter'
      for (let i = 0; i < 5; i++) {
        const f0 = i / 5
        const f1 = (i + 0.7) / 5
        const sh = 0.6 + 0.4 * Math.sin(m.t * (0.5 + i * 0.13) + i * 1.7)
        const xa = wx - ww / 2 + ww * f0
        const xb = wx - ww / 2 + ww * f1
        const spread = 2.8
        c.fillStyle = lin(c, 0, wy, 0, ground, [rgba(acc, 0.42 * sh * kIn), rgba(acc, 0.14 * sh * kIn), rgba(acc, 0)])
        c.beginPath()
        c.moveTo(xa, wy)
        c.lineTo(xb, wy)
        c.lineTo(wx + sk + (xb - wx) * spread, ground)
        c.lineTo(wx + sk + (xa - wx) * spread, ground)
        c.closePath()
        c.fill()
      }
      c.fillStyle = rgba('#FFF4DA', 0.75 * kIn)
      c.beginPath()
      for (let i = 0; i < 50; i++) {
        const f = fract(hash(i, 1) + m.t * 0.015 * (0.5 + hash(i, 2)))
        const y = lerp(wy, ground, f)
        const span = lerp(ww * 0.5, ww * 1.2 + sk * 0.3, f)
        const x = lerp(wx, wx + sk, f) + (hash(i, 3) - 0.5) * 2 * span + Math.sin(m.t * 0.7 + i) * u
        const r = u * (0.12 + hash(i, 4) * 0.22) * (0.4 + 0.6 * bell(fract(m.t * 0.4 + hash(i, 5))))
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fill()
      c.restore()
      // 彩窗
      const kw = m.k(0.2, 1.4, E.out2)
      c.save()
      archPath(c, wx, wy, ww, wh)
      c.save()
      c.clip()
      const pal = ['#5B8DEF', '#E9546B', '#F5C451', '#58C08F', '#9B6BDF', '#F08A3C']
      const cols = 4
      const rows = 6
      for (let r = 0; r < rows; r++) {
        for (let q = 0; q < cols; q++) {
          const br = 0.55 + 0.45 * Math.sin(m.t * 0.8 + r * 1.3 + q * 2.1)
          c.fillStyle = rgba(pal[(r * 3 + q) % pal.length], (0.45 + 0.4 * br) * kw)
          c.fillRect(wx - ww / 2 + (q * ww) / cols, wy - wh + (r * wh) / rows, ww / cols + 1, wh / rows + 1)
        }
      }
      // 玫瑰窗
      const rc = wy - wh * 0.7
      const rR = ww * 0.32
      dot(c, wx, rc, rR, rgba('#FFF2C8', 0.85 * kw))
      for (let i = 0; i < 8; i++) {
        c.beginPath()
        c.moveTo(wx, rc)
        c.arc(wx, rc, rR, (i * TAU) / 8, ((i + 1) * TAU) / 8)
        c.closePath()
        c.fillStyle = rgba(pal[i % pal.length], 0.7 * kw)
        c.fill()
      }
      dot(c, wx, rc, rR * 0.3, rgba('#FFF8E0', kw))
      c.fillStyle = radial(c, wx, wy - wh * 0.5, 0, wh * 0.7, [rgba('#FFFFFF', 0.45 * kw), rgba('#FFFFFF', 0)])
      c.fillRect(wx - ww, wy - wh, ww * 2, wh)
      c.restore()
      // 铅条
      c.strokeStyle = rgba('#1A1410', 0.85)
      c.lineWidth = Math.max(1.5, u * 0.35)
      c.beginPath()
      for (let q = 1; q < cols; q++) {
        c.moveTo(wx - ww / 2 + (q * ww) / cols, wy)
        c.lineTo(wx - ww / 2 + (q * ww) / cols, wy - wh * 0.42)
      }
      for (let r = 1; r < 3; r++) {
        c.moveTo(wx - ww / 2, wy - (r * wh * 0.42) / 3)
        c.lineTo(wx + ww / 2, wy - (r * wh * 0.42) / 3)
      }
      c.moveTo(wx + rR, rc)
      c.arc(wx, rc, rR, 0, TAU)
      for (let i = 0; i < 8; i++) {
        c.moveTo(wx, rc)
        c.lineTo(wx + Math.cos((i * TAU) / 8) * rR, rc + Math.sin((i * TAU) / 8) * rR)
      }
      c.stroke()
      archPath(c, wx, wy, ww, wh)
      c.lineWidth = Math.max(2, u * 0.9)
      c.strokeStyle = '#2A221C'
      c.stroke()
      c.lineWidth = Math.max(1, u * 0.2)
      c.strokeStyle = rgba(GOLD, 0.8)
      c.stroke()
      c.restore()
      glow(c, wx, wy - wh * 0.45, ww * 1.2, acc, 0.35 * kw)
      const kt = m.k(1.6, 0.9, E.out3)
      const ts = m.P ? u * 5.2 : u * 4.2
      const ty = m.P ? h * 0.6 : h * 0.74
      const tx = m.P ? w / 2 : w * 0.5 + sk * 0.7
      text(c, m.s('en'), tx, ty - ts * 1.6, { size: ts * 2.4, weight: 400, fam: 'script', color: goldG(c, ty - ts * 2.8, ty - ts * 0.4), a: kt, shadow: 'rgba(30,20,0,0.6)', blur: u * 1.6, maxW: z.W })
      text(c, m.s('text'), tx, ty + (1 - kt) * u * 2, { size: ts, weight: 700, fam: 'serif', color: '#FFF8EA', ls: ts * 0.2, a: kt, maxW: z.W, shadow: 'rgba(30,20,0,0.6)', blur: u * 1.2 })
    }
  }),

  motion({
    id: 'wd-phoenix-frame',
    name: '中式喜框',
    cat: 'wedding',
    sec: 6,
    build: 2,
    note: '中式红金全屏喜框：四边一圈大红描金框从四角往中间合拢，内外两道金线、四角回纹，四角各浮一朵慢慢起伏的描金祥云；顶部正中一枚金边红底的圆形「囍」字章，底部正中一块金框红匾写「新婚快乐」，金粉在框里飘。中式婚礼整段套用、喜宴、拜堂、回门用',
    params: [P.text('xi', '圆章字', '囍'), P.text('text', '底部匾额', '新婚快乐'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', GOLD)
      const kIn = m.k(0, 0.9, E.io3)
      if (kIn <= 0) return
      const bt = u * 3.2
      const gg = goldG(c, 0, h)
      // 框：四条边从角往中间长
      c.save()
      c.fillStyle = redG(c, 0, h)
      const hw = (w / 2) * kIn
      const hh = (h / 2) * kIn
      c.beginPath()
      c.rect(0, 0, hw, bt)
      c.rect(w - hw, 0, hw, bt)
      c.rect(0, h - bt, hw, bt)
      c.rect(w - hw, h - bt, hw, bt)
      c.rect(0, 0, bt, hh)
      c.rect(0, h - hh, bt, hh)
      c.rect(w - bt, 0, bt, hh)
      c.rect(w - bt, h - hh, bt, hh)
      shadow(c, 'rgba(60,0,0,0.5)', u * 1.5)
      c.fill()
      noShadow(c)
      c.restore()
      const kl = m.k(0.5, 1, E.io2)
      if (kl > 0) {
        c.save()
        c.strokeStyle = gg
        c.lineWidth = Math.max(1, u * 0.3)
        const per1 = 2 * (w + h)
        c.setLineDash([per1 * kl, 1e5])
        c.strokeRect(bt + u * 0.5, bt + u * 0.5, w - (bt + u * 0.5) * 2, h - (bt + u * 0.5) * 2)
        c.lineWidth = Math.max(0.8, u * 0.12)
        c.strokeRect(u * 0.8, u * 0.8, w - u * 1.6, h - u * 1.6)
        c.setLineDash([])
        c.restore()
        const fs = u * 7
        const lw2 = Math.max(1.2, u * 0.35)
        fretCorner(c, bt + u * 1.6, bt + u * 1.6, fs * kl, 1, 1, acc, lw2)
        fretCorner(c, w - bt - u * 1.6, bt + u * 1.6, fs * kl, -1, 1, acc, lw2)
        fretCorner(c, bt + u * 1.6, h - bt - u * 1.6, fs * kl, 1, -1, acc, lw2)
        fretCorner(c, w - bt - u * 1.6, h - bt - u * 1.6, fs * kl, -1, -1, acc, lw2)
      }
      const kc = m.k(0.9, 0.9, E.out3)
      const cs = u * 6
      const fl = Math.sin(m.t * 1.1) * u * 0.6
      xiangyun(c, bt + u * 13, bt + u * 6 + fl, cs, gg, Math.max(1, u * 0.35), 1, kc)
      xiangyun(c, w - bt - u * 13, bt + u * 6 - fl, cs, gg, Math.max(1, u * 0.35), -1, kc)
      xiangyun(c, bt + u * 13, h - bt - u * 9 - fl, cs, gg, Math.max(1, u * 0.35), 1, kc)
      xiangyun(c, w - bt - u * 13, h - bt - u * 9 + fl, cs, gg, Math.max(1, u * 0.35), -1, kc)
      // 顶部圆章
      const kx = m.k(1.1, 0.5, E.outBack)
      if (kx > 0) {
        const R = m.P ? u * 9 : u * 8
        const yy = bt + R * 0.55
        c.save()
        c.translate(w / 2, yy)
        c.scale(kx, kx)
        shadow(c, 'rgba(60,0,0,0.5)', u * 1.5, u * 0.5)
        dot(c, 0, 0, R, gg)
        noShadow(c)
        dot(c, 0, 0, R * 0.88, redG(c, -R, R))
        c.strokeStyle = gg
        c.lineWidth = Math.max(1, R * 0.03)
        circle(c, 0, 0, R * 0.78)
        c.stroke()
        text(c, m.s('xi'), 0, R * 0.04, { size: R * 1.0, weight: 900, fam: 'serif', color: gg, maxW: R * 1.3 })
        c.restore()
      }
      // 底部匾额
      const kb = m.k(1.3, 0.5, E.outBack)
      if (kb > 0) {
        const ts = m.P ? u * 5.6 : u * 4.4
        const s = m.s('text')
        const tw = measure(c, s, { size: ts, weight: 800, fam: 'serif', ls: ts * 0.4 })
        const pw = tw + ts * 2
        const ph = ts * 1.9
        const py = h - bt - ph * 0.3
        c.save()
        c.translate(w / 2, py)
        c.scale(kb, kb)
        shadow(c, 'rgba(60,0,0,0.5)', u * 1.5, u * 0.5)
        fillRR(c, -pw / 2, -ph / 2, pw, ph, ph * 0.12, gg)
        noShadow(c)
        fillRR(c, -pw / 2 + ph * 0.08, -ph / 2 + ph * 0.08, pw - ph * 0.16, ph * 0.84, ph * 0.08, redG(c, -ph / 2, ph / 2))
        text(c, s, 0, ts * 0.04, { size: ts, weight: 800, fam: 'serif', color: gg, ls: ts * 0.4 })
        c.restore()
      }
      // 金粉
      c.fillStyle = rgba('#FFE19A', 0.6 * kIn)
      c.beginPath()
      for (let i = 0; i < 30; i++) {
        const x = bt + hash(i, 1) * (w - bt * 2)
        const y = bt + fract(hash(i, 2) + m.t * 0.02 * (0.5 + hash(i, 3))) * (h - bt * 2)
        const r = u * (0.1 + hash(i, 4) * 0.22) * (0.4 + 0.6 * bell(fract(m.t * 0.5 + hash(i, 5))))
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, TAU)
      }
      c.fill()
    }
  })
]

// ── D 段用的小工具 ──────────────────────────────────────────────────

/** 二次贝塞尔折线（平滑路线）的采样点 */
function routePts(pts: Pt[], steps = 14): Pt[] {
  if (pts.length < 3) return pts.slice()
  const out: Pt[] = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const a: Pt = i === 1 ? pts[0] : [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2]
    const b: Pt = i === pts.length - 2 ? pts[i + 1] : [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]
    for (let s = 1; s <= steps; s++) {
      const t = s / steps
      out.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * pts[i][0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * pts[i][1] + t * t * b[1]])
    }
  }
  return out
}

/** 折线上按长度比例 f 取点和切线角 */
function along(pts: Pt[], f: number): { p: Pt; a: number } {
  let total = 0
  const seg: number[] = []
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    seg.push(d)
    total += d
  }
  let want = clamp(f) * total
  for (let i = 0; i < seg.length; i++) {
    if (want <= seg[i] || i === seg.length - 1) {
      const t = seg[i] ? clamp(want / seg[i]) : 0
      const [ax, ay] = pts[i]
      const [bx, by] = pts[i + 1]
      return { p: [lerp(ax, bx, t), lerp(ay, by, t)], a: Math.atan2(by - ay, bx - ax) }
    }
    want -= seg[i]
  }
  return { p: pts[0], a: 0 }
}

const WEDDING_D: MotionAssetDef[] = [
  motion({
    id: 'wd-cloud-transition',
    name: '祥云转场',
    cat: 'wedding',
    sec: 2.6,
    build: 2.4,
    exit: 0.2,
    note: '中式转场：左右两边各三层大红祥云（后层深、前层亮，描金轮廓 + 金色云卷纹）错开节奏涌进来，在画面中间合拢把画面整个盖住，正中金色「囍」一闪，然后云层再往两边退开露出下一个镜头。中式婚礼段落切换、拜堂前后、敬茶前后用，放在两个镜头的接缝上',
    params: [P.text('text', '合拢时的字', '囍'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', GOLD)
      const cover = m.T < 1.15 ? E.io3(clamp(m.T / 1.0)) : 1 - E.io3(clamp((m.T - 1.3) / 1.0))
      if (cover <= 0.001) return
      const r = Math.min(w, h) * 0.14
      // [亮色, 暗色, 起步延迟, 云头大小, 比前层多往前探的距离]：后层深色先探出来、前层亮色后到，错开出层次
      const layers: Array<[string, string, number, number, number]> = [
        [CRED_D, shade(CRED_D, -0.2), 0, 0.85, 0.9],
        [CRED, CRED_D, 0.06, 1, 0.45],
        [shade(CRED, 0.12), CRED, 0.12, 1.12, 0]
      ]
      // 按层交替画左右：右侧前层最后画，接缝落在正中略偏左，左侧云头垫在底下保证盖满
      layers.forEach(([c1, c2, lag, rs, adv], li) => {
        for (const sd of [-1, 1]) {
          const k = clamp((cover - lag) / (1 - lag))
          if (k <= 0) continue
          const tgt = sd < 0 ? w / 2 + r * 0.6 : w / 2 + r * 0.35
          const edge = lerp(sd < 0 ? -r * 3 : w + r * 3, tgt, E.out2(k)) - sd * adv * r * (1 - k * 0.5)
          const circles: Array<[number, number, number]> = []
          const rowGap = r * 1.05
          for (let j = -1; j * rowGap < h + r; j++) {
            const y = j * rowGap + (li % 2) * rowGap * 0.5
            const rr2 = r * rs * (0.8 + hash(j + li * 7, sd + 3) * 0.45)
            // 圆心在前沿往后半个半径，鼓出来的那一半就是云头
            const x = edge + sd * rr2 * 0.5 + sd * Math.sin(j * 1.7 + li) * r * 0.35
            circles.push([x, y, rr2])
          }
          const far = sd < 0 ? -r * 4 : w + r * 4
          const inner = edge + sd * r * 0.5
          const bandX = sd < 0 ? far : inner
          const bandW = Math.abs(inner - far)
          c.save()
          // 金边：先整体描一圈粗金线，再整体填红，接缝被盖掉
          c.strokeStyle = goldG(c, 0, h)
          c.lineWidth = Math.max(2, u * 0.6)
          for (const [x, y, rr2] of circles) {
            circle(c, x, y, rr2)
            c.stroke()
          }
          c.fillStyle = lin(c, 0, 0, 0, h, [c1, c2])
          c.fillRect(bandX, -u, bandW, h + u * 2)
          for (const [x, y, rr2] of circles) {
            circle(c, x, y, rr2)
            c.fill()
          }
          if (li === 2) {
            circles.forEach(([x, y, rr2], i) => {
              if (i % 2) return
              xiangyun(c, x - sd * rr2 * 0.55, y - rr2 * 0.15, rr2 * 0.5, rgba(acc, 0.75), Math.max(1, u * 0.3), sd < 0 ? 1 : -1)
            })
          }
          c.restore()
        }
      })
      const kx = m.T > 0.85 && m.T < 1.6 ? bell(clamp((m.T - 0.85) / 0.75)) : 0
      if (kx > 0) {
        const s = Math.min(w, h) * 0.26
        c.save()
        c.translate(w / 2, h / 2)
        c.scale(0.8 + 0.2 * kx, 0.8 + 0.2 * kx)
        glow(c, 0, 0, s * 1.2, acc, 0.5 * kx)
        text(c, m.s('text'), 0, s * 0.04, { size: s, weight: 900, fam: 'serif', color: goldG(c, -s / 2, s / 2), a: kx, shadow: 'rgba(60,0,0,0.6)', blur: u * 2, maxW: w * 0.8 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'wd-tea-title',
    name: '敬茶标题',
    cat: 'wedding',
    sec: 7,
    build: 2.4,
    note: '中式改口敬茶：画面一侧一轮淡金色的大圆（像月亮也像团扇），圆里一只描金红盖碗（茶托、茶碗、碗盖都有高光，碗上一个金「囍」），三缕热气从碗口袅袅往上飘；旁边竖排衬线大字「改口敬茶」逐字落下，配一枚红色小印「礼成」和一行竖排小字「爸 · 妈 · 请喝茶」。中式婚礼敬茶、改口、拜见长辈用',
    params: [P.text('text', '竖排大字', '改口敬茶'), P.text('sub', '竖排小字', '爸 · 妈 · 请喝茶'), P.text('seal', '小印', '礼成'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', GOLD)
      const R = m.P ? w * 0.3 : h * 0.3
      const cx = m.P ? w * 0.4 : w * 0.42
      const cy = m.P ? h * 0.38 : h * 0.5
      const kIn = m.k(0, 0.8, E.out3)
      if (kIn <= 0) return
      c.save()
      c.globalAlpha = m.A * kIn
      dot(c, cx, cy, R, radial(c, cx - R * 0.3, cy - R * 0.3, 0, R * 1.1, [rgba('#FFF1D2', 0.55), rgba('#F2D29A', 0.4), rgba('#C8964A', 0.28)]))
      c.strokeStyle = rgba(acc, 0.6)
      c.lineWidth = Math.max(1, u * 0.2)
      circle(c, cx, cy, R * 1.03)
      c.stroke()
      c.restore()
      // 盖碗
      const s = R * 0.62
      const by = cy + R * 0.28
      const kc = m.k(0.3, 0.7, E.outBack)
      if (kc > 0) {
        c.save()
        c.translate(cx, by)
        c.scale(kc, kc)
        // 茶托
        c.beginPath()
        c.ellipse(0, s * 0.08, s * 0.72, s * 0.14, 0, 0, TAU)
        c.fillStyle = redG(c, -s * 0.05, s * 0.22)
        c.fill()
        c.strokeStyle = goldG(c, -s * 0.1, s * 0.2)
        c.lineWidth = Math.max(1, s * 0.025)
        c.stroke()
        // 茶碗
        c.beginPath()
        c.moveTo(-s * 0.5, -s * 0.42)
        c.bezierCurveTo(-s * 0.48, -s * 0.05, -s * 0.25, s * 0.06, 0, s * 0.06)
        c.bezierCurveTo(s * 0.25, s * 0.06, s * 0.48, -s * 0.05, s * 0.5, -s * 0.42)
        c.closePath()
        c.fillStyle = lin(c, -s * 0.5, 0, s * 0.5, 0, [CRED_D, shade(CRED, 0.15), CRED, CRED_D])
        c.fill()
        c.strokeStyle = goldG(c, -s * 0.45, 0)
        c.stroke()
        text(c, '囍', 0, -s * 0.17, { size: s * 0.26, weight: 900, fam: 'serif', color: goldG(c, -s * 0.3, -s * 0.05) })
        c.fillStyle = 'rgba(255,255,255,0.22)'
        c.beginPath()
        c.ellipse(-s * 0.32, -s * 0.22, s * 0.05, s * 0.14, 0.3, 0, TAU)
        c.fill()
        // 碗盖（微微斜着搭在碗口）
        c.save()
        c.translate(s * 0.04, -s * 0.44)
        c.rotate(-0.08)
        c.beginPath()
        c.ellipse(0, 0, s * 0.54, s * 0.08, 0, 0, TAU)
        c.fillStyle = shade(CRED, -0.1)
        c.fill()
        c.beginPath()
        c.moveTo(-s * 0.5, 0)
        c.quadraticCurveTo(0, -s * 0.36, s * 0.5, 0)
        c.closePath()
        c.fillStyle = lin(c, -s * 0.5, 0, s * 0.5, 0, [CRED_D, shade(CRED, 0.2), CRED_D])
        c.fill()
        c.strokeStyle = goldG(c, -s * 0.2, 0)
        c.lineWidth = Math.max(1, s * 0.025)
        c.stroke()
        fillRR(c, -s * 0.07, -s * 0.27, s * 0.14, s * 0.1, s * 0.03, goldG(c, -s * 0.27, -s * 0.17))
        c.restore()
        c.restore()
      }
      // 热气
      const ks = m.k(0.9, 0.8)
      if (ks > 0) {
        c.save()
        c.lineCap = 'round'
        for (let j = 0; j < 3; j++) {
          const x0 = cx + (j - 1) * s * 0.22
          const y0 = by - s * 0.7
          c.beginPath()
          for (let i = 0; i <= 24; i++) {
            const f = i / 24
            const x = x0 + Math.sin(f * 7 - m.t * 2.2 + j * 2) * s * 0.08 * (0.4 + f)
            const y = y0 - f * s * 1.1
            if (i) c.lineTo(x, y)
            else c.moveTo(x, y)
          }
          c.strokeStyle = lin(c, 0, y0, 0, y0 - s * 1.1, [rgba('#FFFFFF', 0.7 * ks), rgba('#FFFFFF', 0)])
          c.lineWidth = Math.max(1.5, s * 0.035)
          c.stroke()
        }
        c.restore()
      }
      // 竖排大字
      const list = Array.from(m.s('text'))
      const fs = m.P ? u * 11 : u * 9.5
      const tx = m.P ? w * 0.8 : cx + R * 1.55
      const ty0 = cy - ((list.length - 1) * fs * 1.12) / 2
      list.forEach((ch, i) => {
        const k = m.k(0.7 + i * 0.16, 0.5, E.out3)
        if (k <= 0) return
        text(c, ch, tx, ty0 + i * fs * 1.12 - (1 - k) * fs * 0.6, { size: fs, weight: 800, fam: 'serif', color: '#FFF4E0', a: k, shadow: 'rgba(60,10,0,0.6)', blur: u * 1.2, oy: u * 0.3 })
      })
      const sub = Array.from(m.s('sub').replace(/\s+/g, ''))
      const ss = fs * 0.34
      const sx = tx - fs * 0.95
      const sy0 = ty0 + fs * 0.4
      const kb = m.k(1.5, 0.7, E.out3)
      sub.forEach((ch, i) => text(c, ch, sx, sy0 + i * ss * 1.35, { size: ss, weight: 700, fam: 'serif', color: '#FFE7C2', a: kb, shadow: 'rgba(60,10,0,0.6)', blur: u }))
      const kSeal = m.k(1.8, 0.4, E.outBack2)
      if (kSeal > 0) {
        const sz = fs * 0.62
        const sly = ty0 + (list.length - 1) * fs * 1.12 + fs * 1.05
        c.save()
        c.translate(tx, sly)
        c.rotate(-0.08)
        c.scale(kSeal, kSeal)
        fillRR(c, -sz / 2, -sz / 2, sz, sz, sz * 0.1, CRED)
        strokeRR(c, -sz * 0.42, -sz * 0.42, sz * 0.84, sz * 0.84, sz * 0.06, rgba('#FFE7C2', 0.9), Math.max(1, sz * 0.04))
        const sc = Array.from(m.s('seal')).slice(0, 2)
        sc.forEach((ch, i) => text(c, ch, 0, (i - (sc.length - 1) / 2) * sz * 0.38, { size: sz * 0.34, weight: 900, fam: 'serif', color: '#FFF0D8' }))
        c.restore()
      }
    }
  }),

  motion({
    id: 'wd-dessert-label',
    name: '甜品台标签',
    cat: 'wedding',
    sec: 6,
    build: 2.6,
    note: '婚礼甜品台：一个三层奶油婚礼蛋糕一层层从上落下叠起来（每层落下轻轻一弹），层顶的奶油淌下一圈滴落、层边一圈珍珠点，侧面一串玫瑰瀑布开出来，最上面插上花体「Mr & Mrs」蛋糕牌；右边一张牛皮纸吊牌挂着细绳轻轻晃，写「Dessert Table」花体 + 中文说明。甜品台、蛋糕特写、婚宴细节用',
    params: [P.text('topper', '蛋糕牌', 'Mr & Mrs'), P.text('title', '吊牌花体', 'Dessert Table'), P.text('sub', '吊牌中文', '甜品台 · 随意享用'), P.accent(BLUSH)],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', BLUSH)
      const S = m.P ? w * 0.5 : h * 0.5
      const cx = m.P ? w * 0.38 : w * 0.42
      const base = m.P ? h * 0.6 : h * 0.84
      const kIn = m.k(0, 0.4)
      if (kIn <= 0) return
      const tiers: Array<[number, number]> = [
        [S * 0.72, S * 0.26],
        [S * 0.54, S * 0.23],
        [S * 0.38, S * 0.2]
      ]
      // 蛋糕托
      c.save()
      c.globalAlpha = m.A * kIn
      c.fillStyle = radial(c, cx, base + S * 0.03, 0, S * 0.6, ['rgba(0,0,0,0.5)', 'rgba(0,0,0,0)'])
      c.beginPath()
      c.ellipse(cx, base + S * 0.04, S * 0.6, S * 0.07, 0, 0, TAU)
      c.fill()
      fillRR(c, cx - S * 0.46, base - S * 0.02, S * 0.92, S * 0.04, S * 0.02, goldG(c, base - S * 0.02, base + S * 0.02))
      c.restore()
      let y = base - S * 0.02
      let topY = y
      tiers.forEach(([tw, th], i) => {
        const t0 = 0.2 + i * 0.4
        const k = m.k(t0, 0.5, E.outBounce)
        const yb = y
        y -= th
        if (k <= 0) return
        const dy = (1 - k) * -h * 0.4
        const x0 = cx - tw / 2
        const yt = yb - th + dy
        topY = yt
        shadow(c, 'rgba(60,30,20,0.25)', u * 1.2, u * 0.4)
        fillRR(c, x0, yt, tw, th, th * 0.08, lin(c, x0, 0, x0 + tw, 0, ['#EFE4D6', '#FFFCF6', '#FBF4EA', '#E6D8C6']))
        noShadow(c)
        // 顶上淌下来的奶油
        const kd = m.k(t0 + 0.35, 0.6, E.out2)
        c.beginPath()
        c.moveTo(x0, yt + th * 0.12)
        const nd = 9
        for (let j = 0; j <= nd; j++) {
          const fx = x0 + (tw * j) / nd
          const len = th * (0.18 + hash(j, i + 2) * 0.32) * kd
          if (j > 0) c.quadraticCurveTo(fx - tw / nd / 2, yt + th * 0.12 + len * 1.3, fx, yt + th * 0.12)
        }
        c.lineTo(x0 + tw, yt)
        c.lineTo(x0, yt)
        c.closePath()
        c.fillStyle = '#FFFFFF'
        c.fill()
        c.fillStyle = 'rgba(255,255,255,0.95)'
        c.beginPath()
        c.ellipse(cx, yt + th * 0.02, tw / 2, th * 0.08, 0, 0, TAU)
        c.fill()
        // 珍珠边
        c.fillStyle = '#F4EBDD'
        c.beginPath()
        const np = Math.round(tw / (S * 0.035))
        for (let j = 0; j <= np; j++) {
          const px = x0 + (tw * j) / np
          const r = S * 0.012
          c.moveTo(px + r, yb + dy - r)
          c.arc(px, yb + dy - r, r, 0, TAU)
        }
        c.fill()
        c.fillStyle = 'rgba(255,255,255,0.9)'
        c.beginPath()
        for (let j = 0; j <= np; j++) {
          const px = x0 + (tw * j) / np - S * 0.004
          const r = S * 0.004
          c.moveTo(px + r, yb + dy - S * 0.016)
          c.arc(px, yb + dy - S * 0.016, r, 0, TAU)
        }
        c.fill()
      })
      // 玫瑰瀑布：从顶层右侧斜着往下到底层左侧
      const kr = m.k(1.4, 0.9, E.lin)
      const flow: Array<[number, number, number, string]> = [
        [0.17, 0.62, 0.05, acc],
        [0.21, 0.56, 0.035, IVORY],
        [0.24, 0.47, 0.045, shade(acc, -0.12)],
        [0.2, 0.38, 0.032, acc],
        [0.14, 0.3, 0.04, IVORY],
        [0.06, 0.24, 0.034, acc],
        [-0.04, 0.16, 0.045, shade(acc, -0.12)],
        [-0.14, 0.1, 0.035, IVORY],
        [-0.24, 0.06, 0.042, acc]
      ]
      flow.forEach(([fx, fy, fr, col], i) => {
        const g = clamp((kr - i / flow.length) / 0.25)
        if (g <= 0) return
        const px = cx + fx * S
        const py = base - fy * S
        leaf(c, px, py, S * 0.06 * g, -0.5 + i, EUCA)
        rose(c, px, py, S * fr * E.outBack(g), col, i)
      })
      // 蛋糕牌
      const kt = m.k(1.6, 0.5, E.outBack)
      if (kt > 0) {
        const ts = S * 0.1
        const tyy = topY - S * 0.16 - (1 - kt) * S * 0.3
        c.save()
        c.globalAlpha = m.A * clamp(kt)
        line(c, cx - S * 0.08, tyy + ts * 0.2, cx - S * 0.08, topY + S * 0.02, GOLD, Math.max(1, u * 0.18))
        line(c, cx + S * 0.08, tyy + ts * 0.2, cx + S * 0.08, topY + S * 0.02, GOLD, Math.max(1, u * 0.18))
        text(c, m.s('topper'), cx, tyy, { size: ts, weight: 400, fam: 'script', color: goldG(c, tyy - ts / 2, tyy + ts / 2), shadow: 'rgba(40,20,0,0.5)', blur: u, maxW: S * 0.7 })
        c.restore()
      }
      // 吊牌
      const kg = m.k(1.2, 0.6, E.out3)
      if (kg > 0) {
        const gw = m.P ? w * 0.36 : S * 0.62
        const gh = gw * 0.62
        const px = m.P ? w * 0.72 : cx + S * 0.62 + gw * 0.5
        const py = m.P ? h * 0.24 : base - S * 0.95
        const sw = Math.sin(m.t * 1.6) * 0.05 * (1 - m.k(1.2, 4)) + Math.sin(m.t * 1.1) * 0.02
        line(c, px, py - gh * 0.9, px, py - gh * 0.42, '#D8C3A0', Math.max(1, u * 0.18))
        c.save()
        c.translate(px, py - gh * 0.9)
        c.rotate(sw)
        c.translate(0, gh * 0.48)
        c.globalAlpha = m.A * kg
        shadow(c, 'rgba(0,0,0,0.35)', u * 1.5, u * 0.5)
        c.beginPath()
        c.moveTo(-gw / 2 + gh * 0.22, 0)
        c.lineTo(gw / 2, 0)
        c.lineTo(gw / 2, gh)
        c.lineTo(-gw / 2 + gh * 0.22, gh)
        c.lineTo(-gw / 2, gh / 2)
        c.closePath()
        c.fillStyle = lin(c, 0, 0, 0, gh, ['#E2C79E', '#CFAE7E'])
        c.fill()
        noShadow(c)
        dot(c, -gw / 2 + gh * 0.28, gh / 2, gh * 0.06, '#6B5236')
        dot(c, -gw / 2 + gh * 0.28, gh / 2, gh * 0.035, '#F5E9D6')
        text(c, m.s('title'), gh * 0.12, gh * 0.4, { size: gh * 0.26, weight: 400, fam: 'script', color: '#4A3420', maxW: gw * 0.74 })
        text(c, m.s('sub'), gh * 0.12, gh * 0.74, { size: gh * 0.12, weight: 700, fam: 'serif', color: rgba('#4A3420', 0.85), maxW: gw * 0.74 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'wd-car-location',
    name: '婚车定位',
    cat: 'wedding',
    sec: 7,
    build: 4,
    note: '婚车实时路线：一块深色玻璃地图卡（街区网格、一条蜿蜒的河、绿地块），起点和终点两个定位针，一条平滑路线先虚线铺好，系着粉色蝴蝶结的俯视婚车顺着路线开过去、车头跟着转弯方向，开过的路变成金色；顶上信息条「婚车已出发 · 剩余 x.x km」数字跟着减少，终点针是一颗爱心、到了以后弹一下冒金星。接亲路线、婚车出发、婚礼当天流程用',
    params: [P.text('from', '起点', '新娘家'), P.text('to', '终点', '君悦酒店 · 宴会厅'), P.text('km', '全程公里', '6.8'), P.text('eta', '预计到达', '10:28'), P.accent(ROSE)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', ROSE)
      const W = m.P ? z.W : u * 92
      const H = m.P ? W * 1.05 : u * 62
      const x0 = w / 2 - W / 2
      const y0 = (m.P ? h * 0.44 : h * 0.52) - H / 2
      const kIn = m.k(0, 0.6, E.out3)
      if (kIn <= 0) return
      c.save()
      c.globalAlpha = m.A * kIn
      c.translate(0, (1 - kIn) * u * 3)
      glass(c, x0, y0, W, H, u * 1.6, { tint: '#1A1C26', a: 0.88 })
      c.save()
      rr(c, x0, y0, W, H, u * 1.6)
      c.clip()
      // 绿地 + 河 + 街区网格
      fillRR(c, x0 + W * 0.58, y0 + H * 0.12, W * 0.2, H * 0.18, u, 'rgba(110,160,120,0.18)')
      fillRR(c, x0 + W * 0.1, y0 + H * 0.66, W * 0.24, H * 0.16, u, 'rgba(110,160,120,0.18)')
      c.strokeStyle = 'rgba(90,140,200,0.32)'
      c.lineWidth = W * 0.04
      c.beginPath()
      c.moveTo(x0 - W * 0.05, y0 + H * 0.45)
      c.bezierCurveTo(x0 + W * 0.3, y0 + H * 0.3, x0 + W * 0.55, y0 + H * 0.75, x0 + W * 1.05, y0 + H * 0.55)
      c.stroke()
      c.strokeStyle = 'rgba(255,255,255,0.07)'
      c.lineWidth = Math.max(1, u * 0.5)
      c.beginPath()
      for (let i = 1; i < 7; i++) {
        const gx = x0 + (W * i) / 7 + (hash(i, 1) - 0.5) * W * 0.03
        c.moveTo(gx, y0)
        c.lineTo(gx + W * 0.04, y0 + H)
      }
      for (let i = 1; i < 6; i++) {
        const gy = y0 + (H * i) / 6 + (hash(i, 2) - 0.5) * H * 0.03
        c.moveTo(x0, gy)
        c.lineTo(x0 + W, gy - H * 0.03)
      }
      c.stroke()
      c.restore()
      c.restore()
      const route = routePts([
        [x0 + W * 0.14, y0 + H * 0.78],
        [x0 + W * 0.34, y0 + H * 0.66],
        [x0 + W * 0.38, y0 + H * 0.4],
        [x0 + W * 0.62, y0 + H * 0.52],
        [x0 + W * 0.7, y0 + H * 0.3],
        [x0 + W * 0.86, y0 + H * 0.24]
      ])
      const kr = m.k(0.4, 0.8, E.out2)
      if (kr > 0) {
        c.save()
        c.globalAlpha = m.A * kr
        c.strokeStyle = 'rgba(255,255,255,0.35)'
        c.lineWidth = Math.max(1.5, u * 0.55)
        c.setLineDash([u * 1, u * 0.9])
        c.lineCap = 'round'
        c.beginPath()
        route.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)))
        c.stroke()
        c.setLineDash([])
        c.restore()
      }
      const kc = m.k(0.9, 3, E.io2)
      if (kc > 0) {
        c.save()
        c.shadowColor = rgba(GOLD, 0.8)
        c.shadowBlur = u * 1.2
        polyline(c, route, kc, GOLD, Math.max(2, u * 0.75))
        c.restore()
      }
      const pin = (x: number, y: number, col: string, hrt: boolean, sc: number): void => {
        if (sc <= 0) return
        const r = u * 2.6 * sc
        c.save()
        c.translate(x, y)
        shadow(c, 'rgba(0,0,0,0.4)', u, u * 0.3)
        c.beginPath()
        c.moveTo(0, 0)
        c.bezierCurveTo(-r * 0.6, -r * 0.9, -r, -r * 1.3, -r, -r * 1.9)
        c.arc(0, -r * 1.9, r, Math.PI, 0)
        c.bezierCurveTo(r, -r * 1.3, r * 0.6, -r * 0.9, 0, 0)
        c.fillStyle = col
        c.fill()
        noShadow(c)
        if (hrt) {
          heart(c, 0, -r * 1.9, r * 1.1)
          c.fillStyle = '#FFFFFF'
          c.fill()
        } else dot(c, 0, -r * 1.9, r * 0.42, '#FFFFFF')
        c.restore()
      }
      const done = kc >= 1
      const pop = done ? 1 + 0.25 * Math.exp(-(m.T - 3.9) * 5) * Math.sin((m.T - 3.9) * 14) : 1
      pin(route[0][0], route[0][1], '#7DD3FC', false, m.k(0.5, 0.4, E.outBack))
      const end = route[route.length - 1]
      pin(end[0], end[1], acc, true, m.k(0.6, 0.4, E.outBack) * pop)
      const ls = m.P ? u * 3 : u * 2.4
      text(c, m.s('from'), route[0][0], route[0][1] + ls * 1.2, { size: ls, weight: 700, color: '#E6F4FF', a: m.k(0.6, 0.4) })
      text(c, m.s('to'), end[0] - ls * 0.5, end[1] + ls * 1.2, { size: ls, weight: 700, color: '#FFE4E8', a: m.k(0.7, 0.4), maxW: W * 0.4, align: 'right' })
      if (done) {
        for (let i = 0; i < 4; i++) {
          const f = clamp((m.T - 3.9 - i * 0.1) / 0.8)
          if (f <= 0 || f >= 1) continue
          const a = -Math.PI / 2 + (i - 1.5) * 0.7
          sparkle(c, end[0] + Math.cos(a) * u * (5 + f * 4), end[1] - u * 5 + Math.sin(a) * u * (5 + f * 4), u * 1.4 * bell(f), GOLD, bell(f))
        }
      }
      // 婚车（俯视，车头朝 +x）
      if (kc > 0) {
        const { p, a } = along(route, kc)
        const L = m.P ? u * 7 : u * 5.4
        const Wc = L * 0.48
        c.save()
        c.translate(p[0], p[1])
        c.rotate(a)
        shadow(c, 'rgba(0,0,0,0.5)', u * 1.2, u * 0.4)
        fillRR(c, -L / 2, -Wc / 2, L, Wc, Wc * 0.38, lin(c, 0, -Wc / 2, 0, Wc / 2, ['#3A3D46', '#16171C', '#2B2D35']))
        noShadow(c)
        fillRR(c, L * 0.08, -Wc * 0.36, L * 0.16, Wc * 0.72, Wc * 0.12, 'rgba(160,200,240,0.7)')
        fillRR(c, -L * 0.34, -Wc * 0.34, L * 0.12, Wc * 0.68, Wc * 0.1, 'rgba(160,200,240,0.5)')
        fillRR(c, -L * 0.22, -Wc * 0.36, L * 0.3, Wc * 0.72, Wc * 0.1, '#23252C')
        // 车头的粉色蝴蝶结
        const bx = L * 0.36
        c.fillStyle = acc
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.moveTo(bx, 0)
          c.quadraticCurveTo(bx + L * 0.12, sd * Wc * 0.45, bx - L * 0.02, sd * Wc * 0.38)
          c.closePath()
          c.fill()
        }
        dot(c, bx, 0, Wc * 0.09, shade(acc, 0.3))
        c.fillStyle = '#FFF7C2'
        c.fillRect(L * 0.47, -Wc * 0.36, L * 0.03, Wc * 0.16)
        c.fillRect(L * 0.47, Wc * 0.2, L * 0.03, Wc * 0.16)
        c.restore()
      }
      // 信息条
      const ki = m.k(0.3, 0.5, E.out3)
      if (ki > 0) {
        const km = Math.max(0, toNumW(m.s('km'), 6.8))
        const left = km * (1 - kc)
        const fs = m.P ? u * 3.4 : u * 2.7
        const label = done ? `已到达 · ${m.s('to')}` : `婚车已出发 · 剩余 ${left.toFixed(1)} km · 预计 ${m.s('eta')} 到达`
        const pw = Math.min(W - u * 4, measure(c, label, { size: fs, weight: 700 }) + fs * 3.2)
        const px = x0 + u * 2
        const py = y0 + u * 2 + fs * 0.95
        fillRR(c, px, py - fs * 0.95, pw, fs * 1.9, fs * 0.95, rgba(done ? acc : '#000000', done ? 0.92 : 0.5))
        dot(c, px + fs * 1, py, fs * 0.3, done ? '#FFFFFF' : fract(m.t) < 0.5 ? '#4ADE80' : 'rgba(74,222,128,0.4)')
        text(c, label, px + fs * 1.7, py + fs * 0.04, { size: fs, weight: 700, color: '#FFFFFF', align: 'left', a: ki, maxW: pw - fs * 2.2 })
      }
    }
  }),

  motion({
    id: 'wd-first-look',
    name: '初见字幕',
    cat: 'wedding',
    sec: 7,
    build: 3,
    note: '电影感 first look 字幕：上下细黑边推进来、左边一道暖色漏光慢慢扫过，中下方一行衬线中文逐字「对焦」出来（每个字先是几重虚影、再收成清晰的一个），下面一行斜体英文跟着淡入，字下一道细金线从中间向两边拉开。新郎第一次看到新娘、父亲牵手、感动瞬间的旁白字幕用',
    params: [P.text('text', '中文', '那一刻，我知道就是她了'), P.text('en', '英文', 'The moment I knew she was the one'), P.accent('#FFC48A', '漏光色')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFC48A')
      const kb = m.k(0, 0.8, E.out3)
      const bar = (m.P ? h * 0.05 : h * 0.08) * kb
      c.fillStyle = '#000000'
      c.fillRect(0, 0, w, bar)
      c.fillRect(0, h - bar, w, bar)
      const kl = m.k(0.2, 4.5, E.io2)
      if (kl > 0 && kl < 1) {
        c.save()
        c.globalCompositeOperation = 'lighter'
        const lx = lerp(-w * 0.3, w * 0.6, kl)
        c.fillStyle = radial(c, lx, h * 0.3, 0, Math.max(w, h) * 0.55, [rgba(acc, 0.3 * bell(kl)), rgba(acc, 0.1 * bell(kl)), rgba(acc, 0)])
        c.fillRect(0, 0, w, h)
        c.restore()
      }
      const s = m.s('text')
      const list = Array.from(s)
      const fs = m.P ? u * 5.4 : u * 4.4
      const fo: TO = { size: fs, weight: 600, fam: 'serif', ls: fs * 0.12 }
      let tw = measure(c, s, fo)
      const sc = tw > z.W * 0.94 ? (z.W * 0.94) / tw : 1
      tw *= sc
      const ty = m.P ? h * 0.6 : h * 0.76
      let px = w / 2 - tw / 2
      c.save()
      c.translate(0, 0)
      for (let i = 0; i < list.length; i++) {
        const cw = measure(c, list[i], fo) * sc
        const f = m.k(0.6 + i * 0.09, 0.7, E.out3)
        const cx = px + cw / 2
        px += cw
        if (f <= 0) continue
        const blur = (1 - f) * fs * 0.22
        const o: TO = { ...fo, size: fs * sc, ls: 0, color: '#FFF8EE' }
        if (blur > 0.3) {
          for (const [dx, dy] of [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1]
          ]) text(c, list[i], cx + dx * blur, ty + dy * blur, { ...o, a: 0.22 * f })
        }
        text(c, list[i], cx, ty, { ...o, a: f * f, shadow: 'rgba(0,0,0,0.6)', blur: u * 1.2 })
      }
      c.restore()
      const kline = m.k(1.2 + list.length * 0.09, 0.9, E.io3)
      if (kline > 0) {
        c.fillStyle = goldH(c, w / 2 - tw * 0.4 * kline, w / 2 + tw * 0.4 * kline, 0.9)
        c.fillRect(w / 2 - tw * 0.4 * kline, ty + fs * 0.95, tw * 0.8 * kline, Math.max(1, u * 0.12))
      }
      const ke = m.k(1.4 + list.length * 0.09, 0.9, E.out3)
      text(c, m.s('en'), w / 2, ty + fs * 1.75, { size: fs * 0.62, weight: 400, fam: 'en', italic: true, color: 'rgba(255,240,225,0.88)', ls: fs * 0.04, a: ke, maxW: z.W, shadow: 'rgba(0,0,0,0.6)', blur: u })
    }
  }),

  motion({
    id: 'wd-thanks-card',
    name: '感谢片尾',
    cat: 'wedding',
    sec: 7,
    build: 3,
    note: '婚礼片尾感谢卡：画面压成暖暗色，一圈细金线框从上沿中间往两边画下来合拢，中间花体金色「Thank You」浮现（字上一道反光慢慢扫过），下面衬线中文感谢语、新人名和日期依次出现，金色彩纸像雪一样缓缓飘落。婚礼快剪结尾、感谢来宾、婚礼 MV 片尾用',
    params: [P.text('title', '花体字', 'Thank You'), P.text('text', '感谢语', '感谢每一位见证我们幸福的你'), P.text('names', '新人与日期', '陈默 & 林夏 · 2026.10.01'), P.accent(GOLD)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', GOLD)
      const kd = m.k(0, 0.9, E.out2)
      if (kd <= 0) return
      c.fillStyle = rgba('#140C08', 0.55 * kd)
      c.fillRect(0, 0, w, h)
      const W = m.P ? z.W * 0.9 : u * 96
      const H = m.P ? h * 0.42 : h * 0.62
      const cx = w / 2
      const cy = m.P ? h * 0.44 : h * 0.5
      const x0 = cx - W / 2
      const y0 = cy - H / 2
      const kf = m.k(0.2, 1.4, E.io2)
      if (kf > 0) {
        // 从上沿中点往两边、再往下画，最后在下沿中点合拢
        const half = W / 2 + H + W / 2
        const L = half * kf
        c.strokeStyle = goldG(c, y0, y0 + H)
        c.lineWidth = Math.max(1, u * 0.22)
        for (const sd of [-1, 1]) {
          c.beginPath()
          c.moveTo(cx, y0)
          let left = L
          const seg1 = Math.min(left, W / 2)
          c.lineTo(cx + sd * seg1, y0)
          left -= seg1
          if (left > 0) {
            const seg2 = Math.min(left, H)
            c.lineTo(cx + (sd * W) / 2, y0 + seg2)
            left -= seg2
          }
          if (left > 0) c.lineTo(cx + sd * (W / 2 - Math.min(left, W / 2)), y0 + H)
          c.stroke()
        }
        const inset = u * 1.2
        c.strokeStyle = rgba(acc, 0.45 * kf)
        c.lineWidth = Math.max(0.8, u * 0.1)
        c.strokeRect(x0 + inset, y0 + inset, W - inset * 2, H - inset * 2)
        for (const [px, py] of [
          [x0, y0],
          [x0 + W, y0],
          [x0, y0 + H],
          [x0 + W, y0 + H]
        ]) {
          c.save()
          c.translate(px, py)
          c.rotate(Math.PI / 4)
          c.fillStyle = rgba(acc, kf)
          c.fillRect(-u * 0.7, -u * 0.7, u * 1.4, u * 1.4)
          c.restore()
        }
      }
      const kt = m.k(0.8, 1, E.out3)
      const title = m.s('title')
      const ts0 = m.P ? u * 15 : u * 14
      // 花体字很宽：按框宽直接算字号，不靠 maxW 截断
      const ts = Math.min(ts0, (ts0 * W * 0.84) / Math.max(1, measure(c, title, { size: ts0, weight: 400, fam: 'script' })))
      const ty = cy - H * 0.12
      text(c, title, cx, ty + (1 - kt) * u * 2, { size: ts, weight: 400, fam: 'script', color: goldG(c, ty - ts / 2, ty + ts / 2), a: kt, maxW: W * 0.86, shadow: 'rgba(0,0,0,0.5)', blur: u * 1.4 })
      const sh = m.T > 1.8 ? fract((m.T - 1.8) / 3.5) : -1
      if (sh >= 0 && sh < 0.4) {
        const tw = Math.min(W * 0.86, measure(c, title, { size: ts, weight: 400, fam: 'script' }))
        const k = sh / 0.4
        c.save()
        c.globalCompositeOperation = 'lighter'
        const gx = cx - tw / 2 + tw * (k * 1.3 - 0.15)
        text(c, title, cx, ty, { size: ts, weight: 400, fam: 'script', maxW: W * 0.86, color: lin(c, gx - ts, 0, gx + ts, 0, ['rgba(255,255,255,0)', 'rgba(255,248,225,0.65)', 'rgba(255,255,255,0)']) })
        c.restore()
      }
      const ks = m.k(1.3, 0.7, E.out3)
      const ss = m.P ? u * 4.4 : u * 3.6
      text(c, m.s('text'), cx, cy + H * 0.16, { size: ss, weight: 700, fam: 'serif', color: '#FFF5E6', ls: ss * 0.15, a: ks, maxW: W * 0.86 })
      divider(c, cx, cy + H * 0.25, W * 0.3, m.k(1.5, 0.6, E.out3), u * 0.7, acc)
      const kn = m.k(1.7, 0.7, E.out3)
      text(c, m.s('names'), cx, cy + H * 0.34, { size: ss * 0.72, weight: 600, fam: 'serif', color: rgba('#FFE9C9', 0.9), ls: ss * 0.1, a: kn, maxW: W * 0.86 })
      if (m.T > 0.6) confetti(c, { seed: 31, n: 46, t: m.T - 0.6, x: 0, y: -u * 4, w, mode: 'rain', speed: u * 9, g: 0, colors: ['#F6D58A', '#E9C27A', '#FFF2CC', '#D6A54A'], size: u * 1.1, life: 99 })
    }
  }),

  motion({
    id: 'wd-married-big',
    name: '结婚啦大字',
    cat: 'wedding',
    sec: 6,
    build: 2,
    note: '「我们结婚啦」铝膜气球大字：每个字是一只鼓鼓的玫瑰金铝膜气球（多道金属反光带 + 深色厚描边 + 左上高光），一个接一个从底下飘上来、轻微转着停到一排，下面垂着弯弯的细绳，两边各一串爱心气球，字到齐时彩纸「砰」地喷出来，之后整排字慢悠悠上下浮动。官宣结婚、婚礼开场、领证 vlog 用',
    params: [P.text('text', '大字', '我们结婚啦'), P.pick('foil', '铝膜色', 'rose', [['rose', '玫瑰金'], ['gold', '香槟金'], ['silver', '银色']]), P.accent(ROSE)],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', ROSE)
      const list = Array.from(m.s('text'))
      const n = list.length
      if (!n) return
      const foil = m.s('foil', 'rose')
      const stops =
        foil === 'gold'
          ? ['#FFF6D8', '#E8B85C', '#FFF0C0', '#C98E2F', '#FFE6A0', '#B07A24']
          : foil === 'silver'
            ? ['#FFFFFF', '#C9CED8', '#F4F6FA', '#8E96A6', '#E6E9F0', '#7A8292']
            : ['#FFE6DE', '#E9A58F', '#FFD9CC', '#C67762', '#F8C6B5', '#A85E4B']
      const edge = foil === 'silver' ? '#5D6472' : foil === 'gold' ? '#8A5E1C' : '#8B4536'
      const fs0 = m.P ? u * 17 : u * 15
      setFont(c, fs0, 900, 'round')
      const cw = list.map((ch) => c.measureText(ch).width)
      let total = cw.reduce((a, b) => a + b, 0) + fs0 * 0.06 * (n - 1)
      const maxT = z.W * 0.88
      const sc = total > maxT ? maxT / total : 1
      const fs = fs0 * sc
      total *= sc
      const cy = m.P ? h * 0.38 : h * 0.42
      // 两边的爱心气球串
      const kh = m.k(0.2, 1.2, E.out3)
      for (const sd of [-1, 1]) {
        for (let j = 0; j < 3; j++) {
          // 两边放不下（竖屏）就把爱心串挪到大字上方两侧
          const side = total / 2 + fs * 1.6 < w / 2
          const bx = side ? w / 2 + sd * (total / 2 + fs * (0.55 + j * 0.42)) : w / 2 + sd * (total * 0.5 - fs * (0.3 + j * 0.62))
          const by = (side ? cy - fs * (0.6 - j * 0.35) : cy - fs * (1.25 + (j % 2) * 0.3)) + (1 - kh) * h * 0.6 + Math.sin(m.t * 1.3 + j + sd) * fs * 0.05
          if (bx < -fs || bx > w + fs) continue
          const s = fs * (0.55 - j * 0.08)
          c.strokeStyle = 'rgba(255,255,255,0.7)'
          c.lineWidth = Math.max(1, u * 0.15)
          c.beginPath()
          c.moveTo(bx, by + s * 0.5)
          c.quadraticCurveTo(bx + sd * s * 0.3, by + s * 1.2, bx - sd * s * 0.1, by + s * 2)
          c.stroke()
          c.save()
          c.translate(bx, by)
          c.rotate(sd * (0.15 + Math.sin(m.t + j) * 0.05))
          heart(c, 0, 0, s)
          c.fillStyle = lin(c, -s / 2, -s / 2, s / 2, s / 2, j % 2 ? [shade(acc, 0.4), acc, shade(acc, -0.3)] : stops.slice(0, 4))
          c.fill()
          c.fillStyle = 'rgba(255,255,255,0.55)'
          c.beginPath()
          c.ellipse(-s * 0.2, -s * 0.18, s * 0.08, s * 0.05, -0.6, 0, TAU)
          c.fill()
          c.restore()
        }
      }
      let px = w / 2 - total / 2
      const tAll = 0.3 + (n - 1) * 0.14 + 0.8
      for (let i = 0; i < n; i++) {
        const wch = cw[i] * sc
        const x = px + wch / 2
        px += wch + fs * 0.06
        const k = m.k(0.3 + i * 0.14, 0.9, E.outBack)
        if (k <= 0) continue
        const bob = Math.sin(m.t * 1.6 + i * 0.9) * fs * 0.04
        const y = cy + (1 - k) * h * 0.7 + bob
        const rot = (1 - k) * (i % 2 ? 0.4 : -0.4) + Math.sin(m.t * 1.2 + i) * 0.03
        // 气球绳
        c.strokeStyle = 'rgba(255,255,255,0.65)'
        c.lineWidth = Math.max(1, u * 0.14)
        c.beginPath()
        c.moveTo(x, y + fs * 0.5)
        c.bezierCurveTo(x + fs * 0.15, y + fs * 0.9, x - fs * 0.12, y + fs * 1.2, x + Math.sin(m.t + i) * fs * 0.08, y + fs * 1.6)
        c.stroke()
        c.save()
        c.translate(x, y)
        c.rotate(rot)
        setFont(c, fs, 900, 'round')
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.lineJoin = 'round'
        shadow(c, 'rgba(0,0,0,0.35)', fs * 0.12, fs * 0.05)
        c.strokeStyle = edge
        c.lineWidth = fs * 0.16
        c.strokeText(list[i], 0, 0)
        noShadow(c)
        c.strokeStyle = shade(stops[1], -0.1)
        c.lineWidth = fs * 0.08
        c.strokeText(list[i], 0, 0)
        const g = c.createLinearGradient(-fs * 0.5, -fs * 0.5, fs * 0.5, fs * 0.5)
        stops.forEach((s, j) => g.addColorStop(j / (stops.length - 1), s))
        c.fillStyle = g
        c.fillText(list[i], 0, 0)
        // 左上高光
        c.globalCompositeOperation = 'lighter'
        c.fillStyle = lin(c, -fs * 0.5, -fs * 0.5, -fs * 0.1, -fs * 0.1, ['rgba(255,255,255,0.45)', 'rgba(255,255,255,0)'])
        c.fillText(list[i], 0, 0)
        c.restore()
        const tw = bell(fract(m.t * 0.4 + i * 0.23))
        if (k >= 1 && tw > 0.6) sparkle(c, x - wch * 0.25, y - fs * 0.3, fs * 0.12 * tw, '#FFFFFF', tw)
      }
      if (m.T > tAll) confetti(c, { seed: 52, n: 90, t: m.T - tAll, x: w / 2, y: cy, ang: -Math.PI / 2, spread: 2.6, speed: u * 140, g: u * 150, colors: [acc, GOLD, '#FFFFFF', BLUSH, '#FFE6A0'], size: u * 1.3, life: 3 })
    }
  })
]

/** 「6.8」「6.8km」这种取数字 */
function toNumW(s: string, fb: number): number {
  const mm = s.match(/-?\d+(?:\.\d+)?/)
  return mm ? Number(mm[0]) : fb
}

export const WEDDING: MotionAssetDef[] = [...WEDDING_A, ...WEDDING_B, ...WEDDING_C, ...WEDDING_D]
