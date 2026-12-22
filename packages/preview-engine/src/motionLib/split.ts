/**
 * 分屏叠加层（msp-）：从「排版参考1/分屏」合集里拆出来的全屏动效，叠在任意分屏 / 单画面之上用。
 * 分屏缝线、宫格分隔线、霓虹渐变边框、REC / TikTok / 直播 / 播放器界面、Before/After 扫线、
 * VS 撞屏、胶片遮幅、时间轴、地图路线、拍立得框、聊天气泡流、小红书封面装饰、斜带开场。
 *
 * 画面中间大多留空（只画线、框、边角 UI），下面的视频照常可见。所有尺寸按 m.u（短边 1%）。
 */
import type { MotionAssetDef } from '../motion'
import { E, P, TAU, clamp, motion, rgba, text, type C, type M } from './kit'

const WHITE = '#FFFFFF'
const INK = '#14161C'

// ── 小工具 ──────────────────────────────────────────────────────────

function rrect(c: C, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  c.beginPath()
  c.moveTo(x + rr, y)
  c.arcTo(x + w, y, x + w, y + h, rr)
  c.arcTo(x + w, y + h, x, y + h, rr)
  c.arcTo(x, y + h, x, y, rr)
  c.arcTo(x, y, x + w, y, rr)
  c.closePath()
}

function glowLine(c: C, pts: Array<[number, number]>, k: number, col: string, lw: number, blur: number): void {
  if (k <= 0 || pts.length < 2) return
  let total = 0
  for (let i = 1; i < pts.length; i += 1) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  c.setLineDash([total * k, total * 2])
  c.beginPath()
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)))
  c.strokeStyle = col
  c.lineWidth = lw
  c.shadowColor = col
  c.shadowBlur = blur
  c.stroke()
  c.shadowBlur = 0
  c.strokeStyle = 'rgba(255,255,255,0.9)'
  c.lineWidth = lw * 0.35
  c.stroke()
  c.restore()
}

/** 沿线走的一颗高光点 */
function runner(c: C, x0: number, y0: number, x1: number, y1: number, u: number, r: number, col: string): void {
  const x = x0 + (x1 - x0) * u
  const y = y0 + (y1 - y0) * u
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.35, rgba(col, 0.7))
  g.addColorStop(1, rgba(col, 0))
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
}

function heartPath(c: C, x: number, y: number, s: number): void {
  c.beginPath()
  c.moveTo(x, y + s * 0.35)
  c.bezierCurveTo(x - s, y - s * 0.3, x - s * 0.5, y - s, x, y - s * 0.45)
  c.bezierCurveTo(x + s * 0.5, y - s, x + s, y - s * 0.3, x, y + s * 0.35)
  c.closePath()
}

function iconStroke(c: C, kind: 'home' | 'user' | 'chat' | 'share' | 'plus' | 'search' | 'gift', x: number, y: number, r: number, col: string, lw: number): void {
  c.save()
  c.translate(x, y)
  c.beginPath()
  if (kind === 'home') {
    c.moveTo(-r, 0)
    c.lineTo(0, -r * 0.9)
    c.lineTo(r, 0)
    c.moveTo(-r * 0.7, -r * 0.25)
    c.lineTo(-r * 0.7, r * 0.85)
    c.lineTo(r * 0.7, r * 0.85)
    c.lineTo(r * 0.7, -r * 0.25)
  } else if (kind === 'user') {
    c.arc(0, -r * 0.4, r * 0.45, 0, TAU)
    c.moveTo(-r * 0.85, r * 0.9)
    c.quadraticCurveTo(0, -r * 0.2, r * 0.85, r * 0.9)
  } else if (kind === 'chat') {
    rrect(c, -r, -r * 0.8, r * 2, r * 1.4, r * 0.5)
    c.moveTo(-r * 0.4, r * 0.6)
    c.lineTo(-r * 0.6, r)
    c.lineTo(0, r * 0.6)
  } else if (kind === 'share') {
    c.moveTo(r * 0.9, -r * 0.1)
    c.lineTo(r * 0.1, -r * 0.8)
    c.lineTo(r * 0.1, -r * 0.4)
    c.quadraticCurveTo(-r * 0.9, -r * 0.3, -r * 0.9, r * 0.8)
    c.quadraticCurveTo(-r * 0.4, r * 0.1, r * 0.1, r * 0.2)
    c.lineTo(r * 0.1, r * 0.6)
    c.closePath()
  } else if (kind === 'plus') {
    c.moveTo(-r * 0.7, 0)
    c.lineTo(r * 0.7, 0)
    c.moveTo(0, -r * 0.7)
    c.lineTo(0, r * 0.7)
  } else if (kind === 'search') {
    c.arc(-r * 0.15, -r * 0.15, r * 0.65, 0, TAU)
    c.moveTo(r * 0.32, r * 0.32)
    c.lineTo(r * 0.9, r * 0.9)
  } else {
    rrect(c, -r * 0.85, -r * 0.3, r * 1.7, r * 1.1, r * 0.15)
    c.moveTo(-r, -r * 0.3)
    c.lineTo(r, -r * 0.3)
    c.moveTo(0, -r * 0.3)
    c.lineTo(0, r * 0.8)
    c.moveTo(0, -r * 0.3)
    c.quadraticCurveTo(-r * 0.7, -r * 1.1, -r * 0.2, -r * 0.3)
    c.moveTo(0, -r * 0.3)
    c.quadraticCurveTo(r * 0.7, -r * 1.1, r * 0.2, -r * 0.3)
  }
  c.restore()
  c.strokeStyle = col
  c.lineWidth = lw
  c.lineJoin = 'round'
  c.lineCap = 'round'
  c.stroke()
}

/** 手写字（从左往右揭开） */
function script(m: M, str: string, x: number, y: number, size: number, col: string, k: number, rot = -8): void {
  if (k <= 0 || !str) return
  const c = m.c
  c.save()
  c.translate(x, y)
  c.rotate((rot * Math.PI) / 180)
  c.font = `700 ${size}px "Segoe Script","Brush Script MT","Lucida Handwriting",cursive`
  const w = c.measureText(str).width
  c.beginPath()
  c.rect(-w / 2 - size, -size * 1.5, (w + size * 2) * k, size * 3)
  c.clip()
  text(c, str, 0, 0, { size, fam: 'script', color: WHITE, align: 'center', shadow: col, blur: size * 0.6 })
  c.restore()
}

const MSP: MotionAssetDef[] = []
const add = (def: MotionAssetDef): void => {
  MSP.push(def)
}

// ═══════════════════════════════════════════════════════════════════
// 分隔线 / 边框
// ═══════════════════════════════════════════════════════════════════

add(
  motion({
    id: 'msp-seam',
    name: '分屏霓虹缝线',
    cat: 'split',
    sec: 5,
    build: 1,
    note: '一条霓虹缝线从一端画到另一端，把画面分成上下 / 左右 / 斜切两块，画完一颗高光点沿缝线来回游走，两端各闪一下。搭配二分屏用，遮住两格接缝、让分屏更精致',
    params: [
      P.pick('dir', '方向', 'h', [
        ['h', '横向（上下分屏）'],
        ['v', '竖向（左右分屏）'],
        ['d', '斜切']
      ]),
      P.num('pos', '位置', 50, 10, 90, 1, '%'),
      P.num('tilt', '斜度', 12, -40, 40, 1, '°'),
      P.color('lineA', '主色', '#FF5FC8'),
      P.num('lw', '线宽', 0.6, 0.2, 2, 0.05)
    ],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('lineA', '#FF5FC8')
      const dir = m.s('dir', 'h')
      const pos = clamp(m.n('pos', 50) / 100, 0.05, 0.95)
      const tilt = (m.n('tilt', 12) * Math.PI) / 180
      let a: [number, number]
      let b: [number, number]
      if (dir === 'v') {
        a = [w * pos, -u]
        b = [w * pos, h + u]
      } else if (dir === 'd') {
        const dy = Math.tan(tilt) * w * 0.5
        a = [-u, h * pos + dy]
        b = [w + u, h * pos - dy]
      } else {
        a = [-u, h * pos]
        b = [w + u, h * pos]
      }
      const k = m.k(0, 0.9, E.io3)
      glowLine(c, [a, b], k, col, u * m.n('lw', 0.6), u * 2.5)
      if (k >= 1) runner(c, a[0], a[1], b[0], b[1], 0.5 + 0.45 * Math.sin(m.t * 1.4), u * 4, col)
    }
  })
)

add(
  motion({
    id: 'msp-grid-lines',
    name: '宫格分隔线（2×2 / 3×3）',
    cat: 'split',
    sec: 5,
    build: 1.2,
    note: '白色细分隔线从中心向两端依次长出，切出四宫格 / 九宫格，交叉点亮起一颗小圆点。直接叠在一段视频上就有「宫格分屏」的观感，也能给真宫格分屏加精致缝线',
    params: [P.num('cols', '列数', 2, 2, 4, 1), P.num('rows', '行数', 2, 2, 4, 1), P.color('lineA', '线色', WHITE), P.num('lw', '线宽', 0.45, 0.1, 2, 0.05)],
    draw(m) {
      const { c, w, h, u } = m
      const cols = Math.round(clamp(m.n('cols', 2), 2, 6))
      const rows = Math.round(clamp(m.n('rows', 2), 2, 6))
      const col = m.col('lineA', WHITE)
      const lw = u * m.n('lw', 0.45)
      c.save()
      c.strokeStyle = col
      c.lineWidth = lw
      // 深色投影托底：白线压在天空 / 白墙上也看得见
      c.shadowColor = 'rgba(0,0,0,0.7)'
      c.shadowBlur = u * 1.6
      for (let i = 1; i < cols; i += 1) {
        const k = m.k(0.1 * i, 0.7, E.io3)
        const x = (w * i) / cols
        c.beginPath()
        c.moveTo(x, h / 2 - (h / 2) * k)
        c.lineTo(x, h / 2 + (h / 2) * k)
        c.stroke()
      }
      for (let j = 1; j < rows; j += 1) {
        const k = m.k(0.25 + 0.1 * j, 0.7, E.io3)
        const y = (h * j) / rows
        c.beginPath()
        c.moveTo(w / 2 - (w / 2) * k, y)
        c.lineTo(w / 2 + (w / 2) * k, y)
        c.stroke()
      }
      c.restore()
      const kd = m.k(0.9, 0.3, E.outBack)
      if (kd > 0) {
        for (let i = 1; i < cols; i += 1) {
          for (let j = 1; j < rows; j += 1) {
            c.beginPath()
            c.arc((w * i) / cols, (h * j) / rows, u * 0.9 * kd, 0, TAU)
            c.fillStyle = col
            c.fill()
          }
        }
      }
    }
  })
)

add(
  motion({
    id: 'msp-neon-border',
    name: '流光霓虹渐变边框',
    cat: 'split',
    sec: 6,
    build: 1,
    note: '画面四周一圈圆角霓虹边框从左上角顺时针描出，粉蓝渐变沿边框持续流动，四角带白色直角括号，适合 vlog / 穿搭分屏的整体外框',
    params: [P.color('lineA', '主色', '#FF5FC8'), P.color('lineB', '副色', '#5B8CFF'), P.num('inset', '边距', 3, 1, 10, 0.5, '%'), P.flag('corner', '四角括号', true)],
    draw(m) {
      const { c, w, h, u } = m
      const a = m.col('lineA', '#FF5FC8')
      const b = m.col('lineB', '#5B8CFF')
      const ins = u * m.n('inset', 3)
      const k = m.k(0, 1, E.io3)
      const ang = m.t * 0.8
      const cx = w / 2
      const cy = h / 2
      const R = Math.hypot(w, h) / 2
      const g = c.createLinearGradient(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R, cx - Math.cos(ang) * R, cy - Math.sin(ang) * R)
      g.addColorStop(0, a)
      g.addColorStop(0.5, b)
      g.addColorStop(1, a)
      const per = 2 * (w + h - ins * 4)
      c.save()
      c.setLineDash([per * k, per * 2])
      rrect(c, ins, ins, w - ins * 2, h - ins * 2, u * 3)
      c.strokeStyle = g
      c.lineWidth = u * 0.8
      c.shadowColor = a
      c.shadowBlur = u * 3
      c.stroke()
      c.shadowBlur = 0
      c.strokeStyle = 'rgba(255,255,255,0.85)'
      c.lineWidth = u * 0.25
      c.stroke()
      c.restore()
      if (m.b('corner', true)) {
        const kc = m.k(0.7, 0.4, E.out3)
        const L = u * 6 * kc
        const p = ins + u * 2.5
        c.save()
        c.strokeStyle = WHITE
        c.lineWidth = u * 0.5
        c.beginPath()
        for (const [x, y, sx, sy] of [[p, p, 1, 1], [w - p, p, -1, 1], [w - p, h - p, -1, -1], [p, h - p, 1, -1]] as const) {
          c.moveTo(x, y + sy * L)
          c.lineTo(x, y)
          c.lineTo(x + sx * L, y)
        }
        c.stroke()
        c.restore()
      }
    }
  })
)

add(
  motion({
    id: 'msp-ba-wipe',
    name: 'Before/After 扫线对比',
    cat: 'split',
    sec: 6,
    build: 1,
    note: '一条白色分隔线带圆形拖柄在画面里左右来回扫动，线左侧压一层灰度暗化当作 Before、右侧保持原色当作 After，顶部两枚胶囊标签。单段素材也能做出前后对比的感觉',
    params: [P.text('left', '左标签', 'Before'), P.text('right', '右标签', 'After'), P.num('amp', '扫动幅度', 25, 0, 45, 1, '%'), P.flag('dim', '左侧压暗', true)],
    draw(m) {
      const { c, w, h, u } = m
      const k = m.k(0, 0.8, E.io3)
      const x = w / 2 + Math.sin(m.t * 1.1) * w * (m.n('amp', 25) / 100) * k
      if (m.b('dim', true)) {
        c.save()
        c.fillStyle = 'rgba(20,22,28,0.35)'
        c.fillRect(0, 0, x, h)
        c.restore()
      }
      c.save()
      c.strokeStyle = WHITE
      c.lineWidth = u * 0.6
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 1.5
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x, h * k)
      c.stroke()
      c.beginPath()
      c.arc(x, h / 2, u * 5 * k, 0, TAU)
      c.fillStyle = WHITE
      c.fill()
      c.shadowBlur = 0
      c.strokeStyle = INK
      c.lineWidth = u * 0.6
      c.beginPath()
      c.moveTo(x - u * 1, h / 2 - u * 1.8)
      c.lineTo(x - u * 2.8, h / 2)
      c.lineTo(x - u * 1, h / 2 + u * 1.8)
      c.moveTo(x + u * 1, h / 2 - u * 1.8)
      c.lineTo(x + u * 2.8, h / 2)
      c.lineTo(x + u * 1, h / 2 + u * 1.8)
      c.stroke()
      c.restore()
      const kt = m.k(0.5, 0.4, E.out3)
      const tag = (str: string, cx: number, dark: boolean): void => {
        if (!str || kt <= 0) return
        c.save()
        c.globalAlpha *= kt
        c.font = `700 ${u * 3.4}px "Segoe UI",Arial,sans-serif`
        const tw = c.measureText(str).width + u * 5
        rrect(c, cx - tw / 2, u * 4, tw, u * 6, u * 3)
        c.fillStyle = dark ? 'rgba(0,0,0,0.6)' : 'rgba(255,255,255,0.92)'
        c.fill()
        text(c, str, cx, u * 7, { size: u * 3.4, fam: 'en', weight: 700, color: dark ? WHITE : INK, align: 'center' })
        c.restore()
      }
      tag(m.s('left', 'Before'), w * 0.22, true)
      tag(m.s('right', 'After'), w * 0.78, false)
    }
  })
)

add(
  motion({
    id: 'msp-vs-clash',
    name: 'VS 撞屏开场',
    cat: 'split',
    sec: 4,
    build: 1.4,
    note: '左右两块半透明色板从画面两侧猛撞到中间、斜缝处迸出闪光，VS 大字砸下回弹、画面轻震，随后色板退到两边只留细边。对比 / PK / 二选一分屏的开场',
    params: [P.color('lineA', '左色', '#2F6FD6'), P.color('lineB', '右色', '#FF3D5A'), P.text('left', '左文字', '方案 A'), P.text('right', '右文字', '方案 B')],
    draw(m) {
      const { c, w, h, u } = m
      const a = m.col('lineA', '#2F6FD6')
      const b = m.col('lineB', '#FF3D5A')
      const hit = m.k(0, 0.45, E.in3)
      const back = m.k(0.9, 0.5, E.io3)
      const slant = w * 0.08
      const reach = hit * (1 - back * 0.86)
      c.save()
      c.globalAlpha *= 0.82
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(w * 0.5 * reach + slant, 0)
      c.lineTo(w * 0.5 * reach - slant, h)
      c.lineTo(0, h)
      c.closePath()
      c.fillStyle = a
      c.fill()
      c.beginPath()
      c.moveTo(w, 0)
      c.lineTo(w - w * 0.5 * reach + slant, 0)
      c.lineTo(w - w * 0.5 * reach - slant, h)
      c.lineTo(w, h)
      c.closePath()
      c.fillStyle = b
      c.fill()
      c.restore()
      const flash = hit >= 1 ? Math.max(0, 1 - (m.T - 0.45) / 0.3) : 0
      if (flash > 0) {
        c.save()
        c.globalAlpha *= flash
        c.strokeStyle = WHITE
        c.lineWidth = u * 2
        c.shadowColor = WHITE
        c.shadowBlur = u * 6
        c.beginPath()
        c.moveTo(w / 2 + slant, 0)
        c.lineTo(w / 2 - slant, h)
        c.stroke()
        c.restore()
      }
      const kv = m.k(0.4, 0.45, E.outBack)
      if (kv > 0) {
        const shake = m.T < 0.9 ? Math.sin(m.T * 80) * u * 0.6 * (0.9 - m.T) : 0
        c.save()
        c.translate(w / 2 + shake, h / 2)
        c.scale(2 - kv, 2 - kv)
        c.rotate(-0.12)
        c.globalAlpha *= Math.min(1, kv * 1.5)
        text(c, 'VS', 0, 0, { size: u * 18, fam: 'impact', weight: 900, italic: true, color: WHITE, align: 'center', stroke: INK, sw: u * 2.2, shadow: 'rgba(0,0,0,0.5)', blur: u * 2 })
        c.restore()
      }
      const kt = m.k(0.7, 0.4, E.out3)
      if (kt > 0) {
        c.save()
        c.globalAlpha *= kt
        text(c, m.s('left', '方案 A'), w * 0.25, h * 0.82, { size: u * 6, weight: 900, color: WHITE, align: 'center', shadow: 'rgba(0,0,0,0.5)', blur: u * 1.5 })
        text(c, m.s('right', '方案 B'), w * 0.75, h * 0.82, { size: u * 6, weight: 900, color: WHITE, align: 'center', shadow: 'rgba(0,0,0,0.5)', blur: u * 1.5 })
        c.restore()
      }
    }
  })
)

add(
  motion({
    id: 'msp-slash-reveal',
    name: '三斜带开场揭幕',
    cat: 'split',
    sec: 3,
    build: 1.2,
    exit: 0.2,
    note: '画面先被三条深色斜带盖住，三条带依次朝不同方向滑出画面、缝隙里带一道白光，露出下面的分屏画面。用在分屏片段开头当转场',
    params: [P.color('lineA', '遮罩色', '#0E0F12'), P.num('tilt', '斜度', 14, -30, 30, 1, '°')],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('lineA', '#0E0F12')
      const tilt = Math.tan((m.n('tilt', 14) * Math.PI) / 180) * w
      for (let i = 0; i < 3; i += 1) {
        const k = m.k(0.15 + i * 0.18, 0.6, E.in3)
        if (k >= 1) continue
        const y0 = (h * i) / 3
        const y1 = (h * (i + 1)) / 3
        const dx = (i % 2 ? -1 : 1) * w * 1.2 * k
        c.save()
        c.translate(dx, 0)
        c.beginPath()
        c.moveTo(-w * 0.2, y0 + tilt * 0.5 - u)
        c.lineTo(w * 1.2, y0 - tilt * 0.5 - u)
        c.lineTo(w * 1.2, y1 - tilt * 0.5 + u)
        c.lineTo(-w * 0.2, y1 + tilt * 0.5 + u)
        c.closePath()
        c.fillStyle = col
        c.fill()
        c.strokeStyle = 'rgba(255,255,255,0.85)'
        c.lineWidth = u * 0.4
        c.stroke()
        c.restore()
      }
    }
  })
)

// ═══════════════════════════════════════════════════════════════════
// 平台 / 拍摄界面
// ═══════════════════════════════════════════════════════════════════

add(
  motion({
    id: 'msp-rec-ui',
    name: '全屏 REC 录像界面',
    cat: 'split',
    sec: 6,
    build: 0.8,
    note: '四角取景直角从中心弹到画面边缘，左上 REC 红点闪烁 + 真实走秒时间码，右上电池和 4K·60 标识，中心十字准星，底部一条细细的音量电平跳动。vlog / 画中画 / 第一视角分屏通用',
    params: [P.text('tag', '规格', '4K · 60fps'), P.color('lineA', '红点', '#FF2D3D')],
    draw(m) {
      const { c, w, h, u } = m
      const red = m.col('lineA', '#FF2D3D')
      const k = m.k(0, 0.6, E.outBack)
      const pad = u * 4 + (1 - k) * Math.min(w, h) * 0.25
      const L = u * 8
      c.save()
      c.strokeStyle = WHITE
      c.lineWidth = u * 0.55
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u
      c.beginPath()
      for (const [x, y, sx, sy] of [[pad, pad, 1, 1], [w - pad, pad, -1, 1], [w - pad, h - pad, -1, -1], [pad, h - pad, 1, -1]] as const) {
        c.moveTo(x, y + sy * L)
        c.lineTo(x, y)
        c.lineTo(x + sx * L, y)
      }
      c.moveTo(w / 2 - u * 2.5, h / 2)
      c.lineTo(w / 2 + u * 2.5, h / 2)
      c.moveTo(w / 2, h / 2 - u * 2.5)
      c.lineTo(w / 2, h / 2 + u * 2.5)
      c.stroke()
      c.restore()
      const ka = m.k(0.4, 0.3)
      if (ka <= 0) return
      c.save()
      c.globalAlpha *= ka
      const blink = m.loop(1) < 0.6 ? 1 : 0.15
      c.beginPath()
      c.arc(u * 9, u * 9, u * 1.3, 0, TAU)
      c.fillStyle = rgba(red, blink)
      c.shadowColor = red
      c.shadowBlur = u * 2 * blink
      c.fill()
      c.shadowBlur = 0
      text(c, 'REC', u * 11.5, u * 9, { size: u * 3, fam: 'cond', weight: 700, color: WHITE, align: 'left' })
      const sec = Math.floor(m.t)
      text(c, `00:${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`, w / 2, u * 9, { size: u * 3, fam: 'mono', weight: 600, color: WHITE, align: 'center', shadow: 'rgba(0,0,0,0.5)', blur: u })
      text(c, m.s('tag', '4K · 60fps'), w - u * 17, u * 9, { size: u * 2.6, fam: 'cond', weight: 700, color: WHITE, align: 'right' })
      rrect(c, w - u * 14, u * 7.4, u * 6, u * 3.2, u * 0.5)
      c.strokeStyle = WHITE
      c.lineWidth = u * 0.35
      c.stroke()
      c.fillStyle = WHITE
      for (let i = 0; i < 3; i += 1) c.fillRect(w - u * 13.4 + i * u * 1.8, u * 8, u * 1.4, u * 2)
      for (let i = 0; i < 20; i += 1) {
        const lv = Math.abs(Math.sin(i * 0.7 + m.t * 7)) * Math.abs(Math.sin(i * 0.31 + m.t * 3))
        c.fillStyle = i > 15 ? '#FF5B5B' : i > 11 ? '#FFD45C' : '#5DDC9A'
        c.globalAlpha = ka * (lv > i / 20 ? 1 : 0.25)
        c.fillRect(u * 9 + i * u * 1.6, h - u * 9, u * 1.1, u * 1.4)
      }
      c.restore()
    }
  })
)

add(
  motion({
    id: 'msp-tiktok-ui',
    name: 'TikTok / 抖音界面覆盖层',
    cat: 'split',
    sec: 6,
    build: 1,
    note: '整套竖屏短视频界面：顶部状态栏 9:41 和「关注 | 推荐」，右侧头像 + 红加号、会被点亮跳动的红心、评论、分享和转动的唱片，底部账号名、文案、Original Sound 跑马灯和导航栏。把任何分屏包装成刷到的视频',
    params: [P.text('user', '账号', '@vlog_daily'), P.text('caption', '文案', '今天的分屏 vlog 来啦 #旅行 #日常'), P.text('likes', '点赞', '124.6K'), P.color('lineA', '主色', '#FE2C55')],
    draw(m) {
      const { c, w, h, u } = m
      const red = m.col('lineA', '#FE2C55')
      const k = m.k(0, 0.6, E.out3)
      c.save()
      c.globalAlpha *= k
      const g = c.createLinearGradient(0, h * 0.7, 0, h)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.55)')
      c.fillStyle = g
      c.fillRect(0, h * 0.7, w, h * 0.3)
      text(c, '9:41', u * 7, u * 4, { size: u * 2.8, fam: 'en', weight: 700, color: WHITE, align: 'left' })
      text(c, '关注', w / 2 - u * 7, u * 10, { size: u * 3.6, weight: 600, color: 'rgba(255,255,255,0.7)', align: 'center' })
      text(c, '推荐', w / 2 + u * 7, u * 10, { size: u * 3.8, weight: 800, color: WHITE, align: 'center' })
      c.fillStyle = WHITE
      c.fillRect(w / 2 + u * 4.5, u * 12.6, u * 5, u * 0.5)
      iconStroke(c, 'search', w - u * 7, u * 10, u * 2.2, WHITE, u * 0.45)
      const x = w - u * 8
      const top = h * 0.5
      c.beginPath()
      c.arc(x, top, u * 5, 0, TAU)
      c.fillStyle = '#D9CFC6'
      c.fill()
      c.strokeStyle = WHITE
      c.lineWidth = u * 0.4
      c.stroke()
      c.beginPath()
      c.arc(x, top + u * 5, u * 1.8, 0, TAU)
      c.fillStyle = red
      c.fill()
      iconStroke(c, 'plus', x, top + u * 5, u * 1.3, WHITE, u * 0.45)
      const liked = m.loop(3) < 0.5
      const beat = liked ? 1 + 0.25 * Math.max(0, Math.sin(m.loop(3) * TAU * 2)) : 1
      c.save()
      c.translate(x, top + u * 14)
      c.scale(beat, beat)
      heartPath(c, 0, 0, u * 4)
      c.fillStyle = liked ? red : WHITE
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u
      c.fill()
      c.restore()
      text(c, m.s('likes', '124.6K'), x, top + u * 19, { size: u * 2.2, fam: 'en', weight: 700, color: WHITE, align: 'center' })
      iconStroke(c, 'chat', x, top + u * 25, u * 2.8, WHITE, u * 0.55)
      text(c, '2,341', x, top + u * 30, { size: u * 2.2, fam: 'en', weight: 700, color: WHITE, align: 'center' })
      iconStroke(c, 'share', x, top + u * 36, u * 2.8, WHITE, u * 0.55)
      text(c, '6,078', x, top + u * 41, { size: u * 2.2, fam: 'en', weight: 700, color: WHITE, align: 'center' })
      c.save()
      c.translate(x, h - u * 22)
      c.rotate(m.t * 1.6)
      c.beginPath()
      c.arc(0, 0, u * 4, 0, TAU)
      c.fillStyle = '#111'
      c.fill()
      c.beginPath()
      c.arc(0, 0, u * 1.6, 0, TAU)
      c.fillStyle = red
      c.fill()
      c.restore()
      text(c, m.s('user', '@vlog_daily'), u * 5, h - u * 28, { size: u * 3.4, fam: 'en', weight: 700, color: WHITE, align: 'left' })
      text(c, m.s('caption', '今天的分屏 vlog 来啦 #旅行 #日常'), u * 5, h - u * 23.5, { size: u * 3, weight: 500, color: WHITE, align: 'left', maxW: w - u * 22 })
      c.save()
      c.beginPath()
      c.rect(u * 9, h - u * 21, w * 0.5, u * 4)
      c.clip()
      const song = 'Original Sound - ' + m.s('user', '@vlog_daily').replace('@', '')
      c.font = `600 ${u * 2.6}px "Segoe UI",Arial,sans-serif`
      const sw = c.measureText(song).width + u * 8
      const off = (m.t * u * 6) % sw
      for (let i = 0; i < 3; i += 1) text(c, song, u * 9 - off + i * sw, h - u * 19, { size: u * 2.6, fam: 'en', weight: 600, color: WHITE, align: 'left' })
      c.restore()
      text(c, '♫', u * 6, h - u * 19, { size: u * 2.8, color: WHITE, align: 'left' })
      c.fillStyle = 'rgba(0,0,0,0.88)'
      c.fillRect(0, h - u * 12, w, u * 12)
      const nav: Array<['home' | 'user' | 'plus' | 'chat', string]> = [['home', '首页'], ['user', '朋友'], ['plus', ''], ['chat', '消息'], ['user', '我']]
      nav.forEach(([ic, label], i) => {
        const nx = (w * (i + 0.5)) / 5
        if (ic === 'plus') {
          rrect(c, nx - u * 4.5, h - u * 8.5, u * 9, u * 5.4, u * 1.4)
          c.fillStyle = WHITE
          c.fill()
          iconStroke(c, 'plus', nx, h - u * 5.8, u * 2, INK, u * 0.6)
          return
        }
        iconStroke(c, ic, nx, h - u * 7.4, u * 1.8, i === 0 ? WHITE : 'rgba(255,255,255,0.7)', u * 0.4)
        text(c, label, nx, h - u * 3.2, { size: u * 2, weight: 600, color: i === 0 ? WHITE : 'rgba(255,255,255,0.7)', align: 'center' })
      })
      c.restore()
    }
  })
)

add(
  motion({
    id: 'msp-live-ui',
    name: '直播间界面覆盖层',
    cat: 'split',
    sec: 8,
    build: 1,
    note: '左上主播信息胶囊 + 红色 LIVE + 在线人数跳动，右上礼物图标，左下弹幕评论一条条从下往上顶出（旧的淡出），右下爱心一串串往上飘。直播切片 / 连麦分屏 / 带货分屏',
    params: [P.text('host', '主播名', '小鹿的日常'), P.text('online', '在线', '1.2w'), P.text('msgs', '弹幕（/分隔）', '主播好美！/这个分屏好高级/求同款滤镜/已关注～/今天去哪玩呀'), P.color('lineA', '主色', '#FF2D55')],
    draw(m) {
      const { c, w, h, u } = m
      const red = m.col('lineA', '#FF2D55')
      const k = m.k(0, 0.5, E.out3)
      c.save()
      c.globalAlpha *= k
      rrect(c, u * 4, u * 5, u * 34, u * 8, u * 4)
      c.fillStyle = 'rgba(0,0,0,0.4)'
      c.fill()
      c.beginPath()
      c.arc(u * 8, u * 9, u * 3, 0, TAU)
      c.fillStyle = '#E6D5C8'
      c.fill()
      text(c, m.s('host', '小鹿的日常'), u * 12.5, u * 7.8, { size: u * 2.6, weight: 700, color: WHITE, align: 'left', maxW: u * 16 })
      text(c, `${m.s('online', '1.2w')} 人在看`, u * 12.5, u * 10.8, { size: u * 2, weight: 500, color: 'rgba(255,255,255,0.8)', align: 'left' })
      rrect(c, u * 29.5, u * 6.8, u * 7.5, u * 4.4, u * 2.2)
      c.fillStyle = red
      c.fill()
      text(c, '关注', u * 33.2, u * 9, { size: u * 2.2, weight: 800, color: WHITE, align: 'center' })
      rrect(c, w - u * 16, u * 6, u * 11, u * 5, u * 1)
      c.fillStyle = red
      c.fill()
      c.beginPath()
      c.arc(w - u * 13.5, u * 8.5, u * 0.9 * (0.8 + 0.3 * Math.sin(m.t * 6)), 0, TAU)
      c.fillStyle = WHITE
      c.fill()
      text(c, 'LIVE', w - u * 9, u * 8.6, { size: u * 2.6, fam: 'cond', weight: 700, color: WHITE, align: 'center' })
      iconStroke(c, 'gift', w - u * 9, h - u * 9, u * 2.6, WHITE, u * 0.5)
      const msgs = m.s('msgs', '').split('/').filter(Boolean)
      const per = 1.1
      const n = msgs.length
      if (n) {
        const shown = Math.floor(m.t / per)
        const frac = (m.t % per) / per
        for (let j = 0; j < 4; j += 1) {
          const idx = shown - j
          if (idx < 0) continue
          const str = msgs[idx % n]
          const y = h - u * 16 - j * u * 6.4 - (1 - E.out3(clamp(frac * 3))) * u * 6.4 * (j === 0 ? -1 : 0)
          c.save()
          c.globalAlpha *= (j === 0 ? clamp(frac * 3) : 1) * (j === 3 ? 1 - frac : 1)
          c.font = `600 ${u * 2.6}px "Microsoft YaHei",sans-serif`
          const tw = c.measureText(str).width + u * 12
          rrect(c, u * 4, y - u * 2.6, tw, u * 5.2, u * 2.6)
          c.fillStyle = 'rgba(0,0,0,0.35)'
          c.fill()
          text(c, `用户${(idx * 37) % 900 + 100}`, u * 5.5, y, { size: u * 2.4, weight: 700, color: '#FFD45C', align: 'left' })
          text(c, str, u * 15, y, { size: u * 2.6, weight: 600, color: WHITE, align: 'left' })
          c.restore()
        }
      }
      for (let i = 0; i < 8; i += 1) {
        const life = (m.t * 0.5 + i / 8) % 1
        const hx = w - u * 9 + Math.sin(life * 6 + i) * u * 3
        const hy = h - u * 14 - life * h * 0.35
        c.save()
        c.globalAlpha *= Math.sin(life * Math.PI)
        heartPath(c, hx, hy, u * (1.6 + (i % 3) * 0.5))
        c.fillStyle = ['#FF4D6D', '#FFB13D', '#FF7BC8', '#7CC4FF'][i % 4]
        c.fill()
        c.restore()
      }
      c.restore()
    }
  })
)

add(
  motion({
    id: 'msp-player-ui',
    name: '视频播放器界面覆盖层',
    cat: 'split',
    sec: 8,
    build: 0.8,
    note: '顶部渐暗条带标题和返回箭头，底部渐暗区里红色进度条随片段时长真实推进、缓冲条领先一截，左侧播放键和时间码，右侧倍速 / 全屏图标。把分屏包装成「正在播放的视频」',
    params: [P.text('title', '标题', 'Travel Vlog · 第 3 集'), P.text('total', '总时长', '03:00'), P.color('lineA', '进度色', '#FF3D5A')],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('lineA', '#FF3D5A')
      const k = m.k(0, 0.5, E.out3)
      c.save()
      c.globalAlpha *= k
      let g = c.createLinearGradient(0, 0, 0, u * 16)
      g.addColorStop(0, 'rgba(0,0,0,0.55)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      c.fillStyle = g
      c.fillRect(0, 0, w, u * 16)
      g = c.createLinearGradient(0, h - u * 20, 0, h)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, 'rgba(0,0,0,0.65)')
      c.fillStyle = g
      c.fillRect(0, h - u * 20, w, u * 20)
      c.strokeStyle = WHITE
      c.lineWidth = u * 0.5
      c.beginPath()
      c.moveTo(u * 7, u * 5)
      c.lineTo(u * 5, u * 7)
      c.lineTo(u * 7, u * 9)
      c.stroke()
      text(c, m.s('title', 'Travel Vlog · 第 3 集'), u * 10, u * 7, { size: u * 3.2, weight: 700, color: WHITE, align: 'left', maxW: w - u * 20 })
      const p = clamp(m.p)
      const bx = u * 5
      const bw = w - u * 10
      const by = h - u * 11
      c.fillStyle = 'rgba(255,255,255,0.3)'
      c.fillRect(bx, by, bw, u * 0.7)
      c.fillStyle = 'rgba(255,255,255,0.55)'
      c.fillRect(bx, by, bw * Math.min(1, p + 0.18), u * 0.7)
      c.fillStyle = col
      c.fillRect(bx, by, bw * p, u * 0.7)
      c.beginPath()
      c.arc(bx + bw * p, by + u * 0.35, u * 1.4, 0, TAU)
      c.fillStyle = WHITE
      c.fill()
      c.beginPath()
      c.moveTo(u * 5, h - u * 7)
      c.lineTo(u * 8.5, h - u * 5)
      c.lineTo(u * 5, h - u * 3)
      c.closePath()
      c.fill()
      const total = m.s('total', '03:00')
      const [mm, ss] = total.split(':').map((x) => Number(x) || 0)
      const cur = Math.floor(p * ((mm ?? 0) * 60 + (ss ?? 0)))
      text(c, `${String(Math.floor(cur / 60)).padStart(2, '0')}:${String(cur % 60).padStart(2, '0')} / ${total}`, u * 11, h - u * 5, { size: u * 2.6, fam: 'mono', weight: 600, color: WHITE, align: 'left' })
      text(c, '1.0x', w - u * 14, h - u * 5, { size: u * 2.6, fam: 'en', weight: 700, color: WHITE, align: 'center' })
      c.strokeStyle = WHITE
      c.lineWidth = u * 0.45
      c.beginPath()
      const fx = w - u * 6.5
      const fy = h - u * 5
      const L = u * 1.4
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        c.moveTo(fx + sx * L * 1.4, fy + sy * L * 0.4)
        c.lineTo(fx + sx * L * 1.4, fy + sy * L * 1.4)
        c.lineTo(fx + sx * L * 0.4, fy + sy * L * 1.4)
      }
      c.stroke()
      c.restore()
    }
  })
)

// ═══════════════════════════════════════════════════════════════════
// 胶片 / 时间轴 / 路线 / 相框 / 聊天 / 封面
// ═══════════════════════════════════════════════════════════════════

add(
  motion({
    id: 'msp-film-mask',
    name: '胶片遮幅（齿孔滚动）',
    cat: 'split',
    sec: 6,
    build: 0.8,
    note: '画面两侧（竖屏）或上下（横屏）滑入黑色胶片边，白色齿孔持续滚动，片边印着橙色 KODAK 400 和帧号，中间画面完整保留。竖向胶片分屏 / 复古回忆',
    params: [P.pick('side', '方向', 'auto', [['auto', '自动'], ['v', '左右两侧'], ['h', '上下两边']]), P.color('lineA', '片边字色', '#FFB13D'), P.num('band', '片边宽', 9, 5, 16, 0.5, '%')],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('lineA', '#FFB13D')
      const side = m.s('side', 'auto')
      const vert = side === 'v' || (side === 'auto' && m.P)
      const k = m.k(0, 0.6, E.out3)
      const band = u * m.n('band', 9) * k
      const step = u * 4
      const off = (m.t * u * 8) % step
      c.save()
      c.fillStyle = '#0B0B0D'
      if (vert) {
        c.fillRect(0, 0, band, h)
        c.fillRect(w - band, 0, band, h)
      } else {
        c.fillRect(0, 0, w, band)
        c.fillRect(0, h - band, w, band)
      }
      c.fillStyle = 'rgba(245,245,245,0.92)'
      const hole = u * 2
      for (let s = -step + off; s < (vert ? h : w) + step; s += step) {
        if (vert) {
          rrect(c, band * 0.3, s, band * 0.38, hole * 1.2, u * 0.4)
          c.fill()
          rrect(c, w - band * 0.68, s, band * 0.38, hole * 1.2, u * 0.4)
          c.fill()
        } else {
          rrect(c, s, band * 0.3, hole * 1.2, band * 0.38, u * 0.4)
          c.fill()
          rrect(c, s, h - band * 0.68, hole * 1.2, band * 0.38, u * 0.4)
          c.fill()
        }
      }
      if (k >= 1) {
        if (vert) {
          c.save()
          c.translate(band * 0.86, h * 0.3)
          c.rotate(Math.PI / 2)
          text(c, 'KODAK 400  ▸ 12A', 0, 0, { size: u * 1.8, fam: 'cond', weight: 700, color: col, align: 'center' })
          c.restore()
        } else text(c, 'KODAK 400  ▸ 12A', w * 0.2, band * 0.86, { size: u * 1.8, fam: 'cond', weight: 700, color: col, align: 'center' })
      }
      c.restore()
    }
  })
)

add(
  motion({
    id: 'msp-timeline-rail',
    name: '竖向时间轴（逐站点亮）',
    cat: 'split',
    sec: 6,
    build: 2.4,
    note: '画面左侧一条竖向时间轴从上往下画出，每到一站节点弹出并放一圈波纹，旁边「时间 + 地点」两行字滑入，当前站一直呼吸高亮。行程 vlog、时间轴分屏、一天流程',
    params: [P.text('list', '站点（/分隔，时间 地点）', '08:00 出发/10:30 抵达/14:00 游玩/18:30 返程'), P.color('lineA', '节点色', '#7CC4FF'), P.num('xpos', '横向位置', 8, 3, 40, 1, '%')],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('lineA', '#7CC4FF')
      const items = m.s('list', '').split('/').filter(Boolean).slice(0, 8)
      const n = Math.max(1, items.length)
      const x = w * (m.n('xpos', 8) / 100)
      const y0 = h * 0.14
      const y1 = h * 0.86
      const kl = m.k(0, 0.5 * n, E.io2)
      c.save()
      c.strokeStyle = 'rgba(255,255,255,0.8)'
      c.lineWidth = u * 0.45
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u
      c.beginPath()
      c.moveTo(x, y0)
      c.lineTo(x, y0 + (y1 - y0) * kl)
      c.stroke()
      c.restore()
      items.forEach((it, i) => {
        const y = n > 1 ? y0 + ((y1 - y0) * i) / (n - 1) : y0
        const at = (0.5 * n * i) / Math.max(1, n - 1) * (n > 1 ? 1 : 0)
        const kk = m.k(at, 0.35, E.outBack)
        if (kk <= 0) return
        const cur = Math.min(n - 1, Math.floor(kl * (n - 1) + 0.001)) === i
        c.save()
        c.beginPath()
        c.arc(x, y, u * 1.5 * kk, 0, TAU)
        c.fillStyle = WHITE
        c.shadowColor = col
        c.shadowBlur = cur ? u * (2 + Math.sin(m.t * 4)) : 0
        c.fill()
        c.shadowBlur = 0
        c.beginPath()
        c.arc(x, y, u * 2.8, 0, TAU)
        c.strokeStyle = rgba(col, 0.9)
        c.lineWidth = u * 0.3
        c.stroke()
        const rip = clamp((m.T - at) / 0.6)
        if (rip > 0 && rip < 1) {
          c.beginPath()
          c.arc(x, y, u * (2.8 + rip * 5), 0, TAU)
          c.strokeStyle = rgba(col, 1 - rip)
          c.stroke()
        }
        const [t0, ...rest] = it.split(' ')
        c.globalAlpha *= clamp(kk)
        c.translate((1 - clamp(kk)) * u * 4, 0)
        text(c, t0 ?? '', x + u * 5, y - u * 2, { size: u * 3, fam: 'cond', weight: 700, color: WHITE, align: 'left', shadow: 'rgba(0,0,0,0.5)', blur: u })
        text(c, rest.join(' '), x + u * 5, y + u * 2.2, { size: u * 2.8, weight: 700, color: 'rgba(255,255,255,0.9)', align: 'left', shadow: 'rgba(0,0,0,0.5)', blur: u })
        c.restore()
      })
    }
  })
)

add(
  motion({
    id: 'msp-map-route',
    name: '旅行地图虚线路线',
    cat: 'split',
    sec: 6,
    build: 3,
    note: '一架小飞机沿弯曲虚线从起点飞到终点，沿途三个定位针依次落下弹跳并亮出地名，右下角指南针指针摆动后回正。旅行分屏、行程回顾',
    params: [P.text('list', '地名（/分隔）', '上海/杭州/黄山/厦门'), P.color('lineA', '路线色', '#FFFFFF'), P.color('lineB', '定位针', '#FF5B5B')],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('lineA', WHITE)
      const pin = m.col('lineB', '#FF5B5B')
      const names = m.s('list', '').split('/').filter(Boolean).slice(0, 6)
      const n = Math.max(2, names.length)
      const pts: Array<[number, number]> = []
      for (let i = 0; i < n; i += 1) {
        const f = i / (n - 1)
        pts.push([w * (0.15 + 0.7 * f), h * (0.22 + 0.56 * f) + Math.sin(i * 2.1) * h * 0.08])
      }
      const curve: Array<[number, number]> = []
      for (let i = 0; i < n - 1; i += 1) {
        const [ax, ay] = pts[i]
        const [bx, by] = pts[i + 1]
        const mx = (ax + bx) / 2 + (i % 2 ? 1 : -1) * w * 0.12
        const my = (ay + by) / 2
        for (let j = 0; j < 20; j += 1) {
          const t = j / 20
          curve.push([(1 - t) * (1 - t) * ax + 2 * (1 - t) * t * mx + t * t * bx, (1 - t) * (1 - t) * ay + 2 * (1 - t) * t * my + t * t * by])
        }
      }
      curve.push(pts[n - 1])
      const k = m.k(0.2, 2.4, E.io2)
      let total = 0
      const lens = [0]
      for (let i = 1; i < curve.length; i += 1) {
        total += Math.hypot(curve[i][0] - curve[i - 1][0], curve[i][1] - curve[i - 1][1])
        lens.push(total)
      }
      const want = total * k
      let idx = lens.findIndex((l) => l >= want)
      if (idx < 1) idx = k >= 1 ? curve.length - 1 : 1
      c.save()
      c.setLineDash([u * 1.4, u * 1.4])
      c.strokeStyle = col
      c.lineWidth = u * 0.45
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u
      c.beginPath()
      for (let i = 0; i <= idx; i += 1) (i ? c.lineTo(curve[i][0], curve[i][1]) : c.moveTo(curve[i][0], curve[i][1]))
      c.stroke()
      c.restore()
      const [hx, hy] = curve[idx]
      const [px, py] = curve[Math.max(0, idx - 1)]
      c.save()
      c.translate(hx, hy)
      c.rotate(Math.atan2(hy - py, hx - px))
      c.beginPath()
      c.moveTo(u * 3, 0)
      c.lineTo(-u * 2.4, -u * 2)
      c.lineTo(-u * 1.2, 0)
      c.lineTo(-u * 2.4, u * 2)
      c.closePath()
      c.fillStyle = WHITE
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u
      c.fill()
      c.restore()
      pts.forEach(([x, y], i) => {
        const at = 0.2 + (2.4 * i) / (n - 1)
        const kk = m.k(at, 0.5, E.outBack)
        if (kk <= 0) return
        const drop = (1 - clamp(kk)) * -u * 8
        c.save()
        c.translate(x, y + drop)
        c.beginPath()
        c.moveTo(0, 0)
        c.bezierCurveTo(-u * 3.2, -u * 3.4, -u * 2.2, -u * 6.4, 0, -u * 6.4)
        c.bezierCurveTo(u * 2.2, -u * 6.4, u * 3.2, -u * 3.4, 0, 0)
        c.fillStyle = pin
        c.shadowColor = 'rgba(0,0,0,0.35)'
        c.shadowBlur = u
        c.fill()
        c.shadowBlur = 0
        c.beginPath()
        c.arc(0, -u * 4.2, u * 1, 0, TAU)
        c.fillStyle = WHITE
        c.fill()
        c.restore()
        const name = names[i]
        if (name) {
          c.save()
          c.globalAlpha *= clamp(kk)
          c.font = `700 ${u * 2.8}px "Microsoft YaHei",sans-serif`
          const tw = c.measureText(name).width + u * 3
          rrect(c, x - tw / 2, y + u * 1.2, tw, u * 4.4, u * 2.2)
          c.fillStyle = 'rgba(255,255,255,0.92)'
          c.fill()
          text(c, name, x, y + u * 3.4, { size: u * 2.8, weight: 700, color: INK, align: 'center' })
          c.restore()
        }
      })
      const cx = w - u * 10
      const cy = h - u * 10
      c.save()
      c.globalAlpha *= m.k(0.4, 0.4)
      c.beginPath()
      c.arc(cx, cy, u * 6, 0, TAU)
      c.fillStyle = 'rgba(245,234,211,0.9)'
      c.fill()
      c.strokeStyle = '#7A5A3A'
      c.lineWidth = u * 0.5
      c.stroke()
      c.translate(cx, cy)
      c.rotate(Math.exp(-m.t * 1.4) * Math.sin(m.t * 8) * 1.1)
      c.beginPath()
      c.moveTo(0, -u * 4.6)
      c.lineTo(u * 1.1, 0)
      c.lineTo(-u * 1.1, 0)
      c.closePath()
      c.fillStyle = '#E25B45'
      c.fill()
      c.beginPath()
      c.moveTo(0, u * 4.6)
      c.lineTo(u * 1.1, 0)
      c.lineTo(-u * 1.1, 0)
      c.closePath()
      c.fillStyle = '#3E5A78'
      c.fill()
      c.restore()
    }
  })
)

add(
  motion({
    id: 'msp-polaroid-frame',
    name: '拍立得相框落下',
    cat: 'split',
    sec: 5,
    build: 1,
    note: '一张白色拍立得边框从上方掉下、晃两下停稳，中间镂空透出下面的视频，底边厚白条上手写一行字，顶上一截和纸胶带。单画面秒变手账照片',
    params: [P.text('caption', '底边手写', 'My Vlog ♡'), P.color('lineA', '相框色', '#FFFDF8'), P.color('lineB', '字色', '#3B3B3B'), P.num('tiltDeg', '倾斜', -3, -12, 12, 0.5, '°')],
    draw(m) {
      const { c, w, h, u } = m
      const frame = m.col('lineA', '#FFFDF8')
      const ink = m.col('lineB', '#3B3B3B')
      const k = m.k(0, 0.8)
      const fall = E.out3(k)
      const sway = (1 - k) * Math.sin(k * 14) * 0.08
      const fw = w * 0.86
      const fh = Math.min(h * 0.86, fw * 1.25)
      const x = (w - fw) / 2
      const y = (h - fh) / 2 - (1 - fall) * h * 0.6
      const side = fw * 0.06
      const bottom = fh * 0.17
      c.save()
      c.translate(w / 2, y + fh / 2)
      c.rotate((m.n('tiltDeg', -3) * Math.PI) / 180 + sway)
      c.translate(-w / 2, -(y + fh / 2))
      c.beginPath()
      c.rect(x, y, fw, fh)
      c.rect(x + side, y + side, fw - side * 2, fh - side - bottom)
      c.fillStyle = frame
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 3
      c.shadowOffsetY = u
      c.fill('evenodd')
      c.shadowColor = 'transparent'
      const kt = m.k(0.7, 0.6)
      if (kt > 0) {
        c.save()
        c.beginPath()
        c.rect(x, y + fh - bottom, fw * kt, bottom)
        c.clip()
        c.font = `700 ${u * 6}px "Segoe Script","Brush Script MT",cursive`
        text(c, m.s('caption', 'My Vlog ♡'), w / 2, y + fh - bottom / 2, { size: u * 6, fam: 'script', color: ink, align: 'center' })
        c.restore()
      }
      c.translate(w / 2, y)
      c.rotate(0.05)
      c.fillStyle = 'rgba(246,234,204,0.85)'
      c.fillRect(-u * 9, -u * 2.2, u * 18, u * 4.4)
      c.restore()
    }
  })
)

add(
  motion({
    id: 'msp-chat-stream',
    name: '聊天气泡流',
    cat: 'split',
    sec: 8,
    build: 1,
    note: '画面下半部分像聊天窗口：左右两人的气泡轮流冒出，新消息出现前先有「…」正在输入，旧消息整体往上推、顶部淡出。对话式双人分屏、剧情口播',
    params: [P.text('msgs', '对话（/分隔，左右交替）', '今天去哪里玩呀？/去海边！/好呀，几点出发/九点楼下见～/记得带相机📷'), P.color('lineA', '右侧气泡', '#C8F0B8'), P.color('lineB', '左侧气泡', '#FFFFFF')],
    draw(m) {
      const { c, w, h, u } = m
      const right = m.col('lineA', '#C8F0B8')
      const left = m.col('lineB', WHITE)
      const msgs = m.s('msgs', '').split('/').filter(Boolean)
      if (!msgs.length) return
      const per = 1.3
      const shown = Math.min(msgs.length, Math.floor(m.t / per) + 1)
      const frac = (m.t % per) / per
      const typing = frac < 0.35 && shown < msgs.length
      const rowH = u * 9
      const baseY = h * 0.9
      // 正在输入时，最底下一行留给「…」气泡，已发出的消息整体上移一行
      const lift = typing ? 1 : 0
      for (let j = 0; j < shown; j += 1) {
        const idx = shown - 1 - j
        const str = msgs[idx]
        const isRight = idx % 2 === 1
        const y = baseY - (j + lift) * rowH
        if (y < h * 0.45) continue
        const fade = clamp((y - h * 0.45) / (u * 8))
        const pop = j === 0 && idx === shown - 1 && !typing ? E.outBack(clamp((frac - 0.35) / 0.25)) : 1
        c.save()
        c.globalAlpha *= fade * clamp(pop * 1.5)
        c.font = `600 ${u * 3.2}px "Microsoft YaHei",sans-serif`
        const tw = Math.min(w * 0.7, c.measureText(str).width + u * 6)
        const x0 = isRight ? w - u * 5 - tw : u * 5
        c.translate(isRight ? x0 + tw : x0, y)
        c.scale(pop, pop)
        c.translate(-(isRight ? x0 + tw : x0), -y)
        rrect(c, x0, y - u * 3.2, tw, u * 6.4, u * 3)
        c.fillStyle = isRight ? right : left
        c.shadowColor = 'rgba(0,0,0,0.2)'
        c.shadowBlur = u * 1.2
        c.fill()
        c.shadowBlur = 0
        text(c, str, x0 + tw / 2, y, { size: u * 3.2, weight: 600, color: INK, align: 'center', maxW: tw - u * 3 })
        c.restore()
      }
      if (typing) {
        const isRight = shown % 2 === 1
        const x0 = isRight ? w - u * 19 : u * 5
        c.save()
        rrect(c, x0, baseY - u * 3.2, u * 14, u * 6.4, u * 3)
        c.fillStyle = isRight ? right : left
        c.shadowColor = 'rgba(0,0,0,0.2)'
        c.shadowBlur = u * 1.2
        c.fill()
        c.shadowBlur = 0
        for (let d = 0; d < 3; d += 1) {
          c.beginPath()
          c.arc(x0 + u * 4 + d * u * 3, baseY - Math.max(0, Math.sin((m.t * 3 - d * 0.25) * TAU)) * u * 1, u * 0.9, 0, TAU)
          c.fillStyle = '#9AA0B4'
          c.fill()
        }
        c.restore()
      }
    }
  })
)

add(
  motion({
    id: 'msp-xhs-cover',
    name: '小红书封面装饰层',
    cat: 'split',
    sec: 5,
    build: 1.4,
    note: '左上两行大号手写标题依次写出（第二行换主色），右下一块粉色马克笔刷标签刷出两行字，左下 ▶ 播放数从 0 滚到目标值，角落几颗闪光。美妆 / 穿搭分屏直接变封面',
    params: [P.text('l1', '标题第一行', 'Daily'), P.text('l2', '标题第二行', 'Makeup'), P.text('tag', '笔刷标签', 'Makeup Tutorial ♡'), P.text('plays', '播放数', '236.4K'), P.color('lineA', '主色', '#FF8BC8')],
    draw(m) {
      const { c, w, h, u } = m
      const col = m.col('lineA', '#FF8BC8')
      script(m, m.s('l1', 'Daily'), w * 0.3, h * 0.08, u * 12, 'rgba(0,0,0,0.45)', m.k(0, 0.6), -10)
      c.save()
      script(m, m.s('l2', 'Makeup'), w * 0.42, h * 0.08 + u * 13, u * 12, col, m.k(0.4, 0.6), -10)
      c.restore()
      const kb = m.k(0.8, 0.45, E.out3)
      if (kb > 0) {
        c.save()
        c.translate(w * 0.68, h * 0.88)
        c.rotate(-0.14)
        const bw = w * 0.52
        const bh = u * 10
        c.beginPath()
        c.moveTo(-bw / 2, -bh / 2 + u)
        c.lineTo(-bw / 2 + bw * kb, -bh / 2)
        c.lineTo(-bw / 2 + bw * kb - u * 1.2, bh / 2)
        c.lineTo(-bw / 2 + u, bh / 2 - u * 0.5)
        c.closePath()
        c.fillStyle = col
        c.fill()
        c.beginPath()
        c.rect(-bw / 2, -bh, bw * kb, bh * 2)
        c.clip()
        text(c, m.s('tag', 'Makeup Tutorial ♡'), 0, u * 0.3, { size: u * 4.6, fam: 'script', weight: 700, color: INK, align: 'center', maxW: bw - u * 4 })
        c.restore()
      }
      const kp = m.k(0.6, 0.3)
      if (kp > 0) {
        c.save()
        c.globalAlpha *= kp
        c.strokeStyle = WHITE
        c.lineWidth = u * 0.55
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(u * 5, h - u * 7.6)
        c.lineTo(u * 8.4, h - u * 5.6)
        c.lineTo(u * 5, h - u * 3.6)
        c.closePath()
        c.stroke()
        const target = m.s('plays', '236.4K')
        const num = parseFloat(target) || 0
        const suf = target.replace(/^[\d.,]+/, '')
        const dec = (target.split('.')[1] ?? '').replace(/\D.*$/, '').length
        const cur = num * E.out3(m.k(0.6, 1.2))
        text(c, `${cur.toFixed(dec)}${suf}`, u * 10.5, h - u * 5.6, { size: u * 3.6, fam: 'en', weight: 700, color: WHITE, align: 'left', shadow: 'rgba(0,0,0,0.5)', blur: u })
        c.restore()
      }
      for (let i = 0; i < 3; i += 1) {
        const tw = 0.5 + 0.5 * Math.abs(Math.sin(m.t * 2 + i))
        const sx = [w * 0.08, w * 0.9, w * 0.86][i]
        const sy = [h * 0.2, h * 0.06, h * 0.7][i]
        const r = u * 2 * tw
        c.save()
        c.globalAlpha *= m.k(1, 0.4)
        c.beginPath()
        c.moveTo(sx, sy - r)
        c.quadraticCurveTo(sx, sy, sx + r, sy)
        c.quadraticCurveTo(sx, sy, sx, sy + r)
        c.quadraticCurveTo(sx, sy, sx - r, sy)
        c.quadraticCurveTo(sx, sy, sx, sy - r)
        c.fillStyle = WHITE
        c.shadowColor = WHITE
        c.shadowBlur = u * 2
        c.fill()
        c.restore()
      }
    }
  })
)

export const SPLIT_FX: MotionAssetDef[] = MSP
