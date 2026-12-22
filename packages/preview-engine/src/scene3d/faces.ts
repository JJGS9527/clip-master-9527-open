/**
 * 骨骼角色的脸：画在一张透明的贴图上（不是建模的五官），贴在头前面那块「脸」上。
 * 简笔画风格（和参考的手绘动画一样）：小黑点眼睛、一笔眉毛、一条线的嘴，表情靠换画法，
 * 说话时嘴一张一合（mouth）、自动眨眼（blink）。
 *
 * 贴图坐标：画布中间 = 脸正中（鼻子的位置），眼睛在 0.44 高、嘴在 0.66 高。
 */

export type FaceExpression =
  | 'neutral'
  | 'happy'
  | 'laugh'
  | 'sad'
  | 'cry'
  | 'surprised'
  | 'scared'
  | 'shocked'
  | 'angry'
  | 'disgusted'
  | 'dizzy'
  | 'sleepy'
  | 'smug'
  | 'pain'
  | 'thinking'
  | 'blank'
  | 'worried'
  | 'sick'

export const FACE_EXPRESSIONS: ReadonlyArray<{ id: FaceExpression; label: string }> = [
  { id: 'neutral', label: '平静' },
  { id: 'happy', label: '开心' },
  { id: 'laugh', label: '大笑' },
  { id: 'sad', label: '难过' },
  { id: 'cry', label: '大哭' },
  { id: 'surprised', label: '惊讶' },
  { id: 'scared', label: '害怕' },
  { id: 'shocked', label: '震惊（瞳孔缩小）' },
  { id: 'angry', label: '生气' },
  { id: 'disgusted', label: '恶心（嫌弃）' },
  { id: 'dizzy', label: '晕（转圈眼）' },
  { id: 'sleepy', label: '困' },
  { id: 'smug', label: '得意' },
  { id: 'pain', label: '疼（> <）' },
  { id: 'thinking', label: '思考' },
  { id: 'blank', label: '无语（-_-）' },
  { id: 'worried', label: '担心' },
  { id: 'sick', label: '难受（脸发绿）' }
]

const ALIAS: Record<string, FaceExpression> = {
  平静: 'neutral',
  开心: 'happy',
  笑: 'happy',
  大笑: 'laugh',
  难过: 'sad',
  哭: 'cry',
  大哭: 'cry',
  惊讶: 'surprised',
  害怕: 'scared',
  震惊: 'shocked',
  生气: 'angry',
  恶心: 'disgusted',
  嫌弃: 'disgusted',
  晕: 'dizzy',
  困: 'sleepy',
  得意: 'smug',
  疼: 'pain',
  痛: 'pain',
  思考: 'thinking',
  无语: 'blank',
  担心: 'worried',
  难受: 'sick',
  自然: 'neutral',
  想吐: 'sick',
  surprise: 'surprised',
  shock: 'shocked',
  disgust: 'disgusted'
}

export function faceExpressionOf(raw: string): FaceExpression {
  const key = raw.trim().replace(/（[^）]*）$/, '')
  if (FACE_EXPRESSIONS.some((e) => e.id === key)) return key as FaceExpression
  const lower = key.toLowerCase()
  const hit = FACE_EXPRESSIONS.find((e) => e.id === lower)
  return hit ? hit.id : (ALIAS[lower] ?? 'neutral')
}

export type FaceOpts = { mouth: number; mouthDriven?: boolean; blink: number; mustache: boolean; ink: string; time: number }

type G = CanvasRenderingContext2D

/** 这张脸的签名：一样就不用重画 */
export function faceKey(expr: FaceExpression, o: FaceOpts): string {
  const animated = ['cry', 'scared', 'dizzy', 'sick', 'worried', 'shocked'].includes(expr)
  const anim = animated ? o.time : 0
  return `${expr}|${o.mouthDriven ? 1 : 0}|${o.mouth}|${o.blink > 0.5 ? 1 : 0}|${o.mustache ? 1 : 0}|${o.ink}|${anim}`
}

/** 画一张脸（画布先清空；W = H） */
export function drawFace(g: G, size: number, expr: FaceExpression, o: FaceOpts): void {
  const S = size
  g.clearRect(0, 0, S, S)
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  const ink = o.ink
  const lw = S * 0.025
  const ex = S * 0.16
  const ey = S * 0.44
  const my = S * (o.mustache ? 0.7 : 0.665)
  const cx = S / 2
  const line = (pts: Array<[number, number]>, w = lw, col = ink): void => {
    g.beginPath()
    g.moveTo(pts[0]![0], pts[0]![1])
    for (let i = 1; i < pts.length; i += 1) g.lineTo(pts[i]![0], pts[i]![1])
    g.lineWidth = w
    g.strokeStyle = col
    g.stroke()
  }
  const dot = (x: number, y: number, r: number, col = ink): void => {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fillStyle = col
    g.fill()
  }
  const arc = (x: number, y: number, r: number, a0: number, a1: number, w = lw): void => {
    g.beginPath()
    g.arc(x, y, r, a0, a1)
    g.lineWidth = w
    g.strokeStyle = ink
    g.stroke()
  }
  const ell = (x: number, y: number, rx: number, ry: number, fill: string | null, w = 0): void => {
    g.beginPath()
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    if (fill) {
      g.fillStyle = fill
      g.fill()
    }
    if (w > 0) {
      g.lineWidth = w
      g.strokeStyle = ink
      g.stroke()
    }
  }
  const blinkClosed = o.blink > 0.5
  const L = cx - ex
  const R = cx + ex
  const er = S * 0.032

  // ── 脸色（难受：一层绿；生气 / 害羞：腮红）──
  if (expr === 'sick') {
    const tint = g.createRadialGradient(cx, ey, 0, cx, ey, S * 0.36)
    tint.addColorStop(0, 'rgba(109,165,61,0.52)')
    tint.addColorStop(1, 'rgba(109,165,61,0)')
    g.fillStyle = tint
    g.fillRect(0, 0, S, S)
    for (let i = 0; i < 3; i += 1) line([[S * (0.3 + i * 0.06), S * 0.25], [S * (0.31 + i * 0.06), S * 0.33]], lw * 0.6, '#4f7a2a')
  }
  if (expr === 'happy' || expr === 'laugh' || expr === 'smug') {
    ell(L - S * 0.03, ey + S * 0.1, S * 0.05, S * 0.026, 'rgba(240,120,120,0.45)')
    ell(R + S * 0.03, ey + S * 0.1, S * 0.05, S * 0.026, 'rgba(240,120,120,0.45)')
  }

  // ── 眼睛 ──
  const eyes = (): void => {
    if (blinkClosed && !['laugh', 'pain', 'dizzy', 'blank', 'sleepy', 'happy'].includes(expr)) {
      line([[L - er * 1.4, ey], [L + er * 1.4, ey]])
      line([[R - er * 1.4, ey], [R + er * 1.4, ey]])
      return
    }
    switch (expr) {
      case 'happy':
      case 'laugh':
        arc(L, ey + er * 0.8, er * 1.6, Math.PI * 1.15, Math.PI * 1.85)
        arc(R, ey + er * 0.8, er * 1.6, Math.PI * 1.15, Math.PI * 1.85)
        return
      case 'pain':
        line([[L - er * 1.5, ey - er * 1.3], [L + er * 1.3, ey], [L - er * 1.5, ey + er * 1.3]])
        line([[R + er * 1.5, ey - er * 1.3], [R - er * 1.3, ey], [R + er * 1.5, ey + er * 1.3]])
        return
      case 'blank':
        line([[L - er * 1.6, ey], [L + er * 1.6, ey]], lw * 1.1)
        line([[R - er * 1.6, ey], [R + er * 1.6, ey]], lw * 1.1)
        return
      case 'sleepy':
        arc(L, ey - er * 0.6, er * 1.5, Math.PI * 0.15, Math.PI * 0.85)
        arc(R, ey - er * 0.6, er * 1.5, Math.PI * 0.15, Math.PI * 0.85)
        return
      case 'dizzy': {
        for (const x of [L, R]) {
          g.beginPath()
          const turns = 2.2
          for (let i = 0; i <= 40; i += 1) {
            const a = (i / 40) * turns * Math.PI * 2 + o.time * 8 * (x === L ? 1 : -1)
            const r = (i / 40) * er * 2.2
            const px = x + Math.cos(a) * r
            const py = ey + Math.sin(a) * r
            if (i) g.lineTo(px, py)
            else g.moveTo(px, py)
          }
          g.lineWidth = lw * 0.7
          g.strokeStyle = ink
          g.stroke()
        }
        return
      }
      case 'surprised':
      case 'scared':
        ell(L, ey, er * 1.9, er * 2.2, '#ffffff', lw * 0.8)
        ell(R, ey, er * 1.9, er * 2.2, '#ffffff', lw * 0.8)
        dot(L, ey + er * 0.2, er * 0.8)
        dot(R, ey + er * 0.2, er * 0.8)
        return
      case 'shocked':
        ell(L, ey, er * 2.1, er * 2.4, '#ffffff', lw * 0.8)
        ell(R, ey, er * 2.1, er * 2.4, '#ffffff', lw * 0.8)
        dot(L, ey, er * 0.38)
        dot(R, ey, er * 0.38)
        return
      case 'disgusted':
        // 一只眯着、一只半睁（嫌弃）
        line([[L - er * 1.6, ey + er * 0.2], [L + er * 1.5, ey - er * 0.2]], lw * 1.1)
        dot(R, ey + er * 0.35, er * 0.95)
        line([[R - er * 1.6, ey - er * 0.6], [R + er * 1.6, ey - er * 0.6]], lw * 0.9)
        return
      case 'smug':
        dot(L, ey + er * 0.35, er)
        dot(R, ey + er * 0.35, er)
        line([[L - er * 1.6, ey - er * 0.5], [L + er * 1.6, ey - er * 0.5]], lw * 0.9)
        line([[R - er * 1.6, ey - er * 0.5], [R + er * 1.6, ey - er * 0.5]], lw * 0.9)
        return
      default:
        dot(L, ey, er)
        dot(R, ey, er)
    }
  }
  eyes()

  // ── 眉毛 ──
  const by = ey - S * (expr === 'scared' ? 0.124 : 0.085)
  const bw = S * 0.06
  switch (expr) {
    case 'sad':
    case 'cry':
    case 'worried':
    case 'scared':
    case 'sick':
      line([[L - bw, by + S * 0.02], [L + bw * 0.8, by - S * 0.012]])
      line([[R + bw, by + S * 0.02], [R - bw * 0.8, by - S * 0.012]])
      break
    case 'angry':
      line([[L - bw, by - S * 0.02], [L + bw * 0.9, by + S * 0.022]], lw * 1.2)
      line([[R + bw, by - S * 0.02], [R - bw * 0.9, by + S * 0.022]], lw * 1.2)
      break
    case 'surprised':
    case 'shocked':
      arc(L, by + S * 0.01, bw, Math.PI * 1.15, Math.PI * 1.85)
      arc(R, by + S * 0.01, bw, Math.PI * 1.15, Math.PI * 1.85)
      break
    case 'disgusted':
      line([[L - bw, by + S * 0.018], [L + bw * 0.8, by + S * 0.005]])
      line([[R + bw, by - S * 0.02], [R - bw * 0.8, by - S * 0.005]])
      break
    case 'thinking':
      line([[L - bw, by], [L + bw * 0.8, by]])
      line([[R + bw, by - S * 0.025], [R - bw * 0.8, by - S * 0.01]])
      break
    case 'smug':
    case 'happy':
    case 'laugh':
      arc(L, by + S * 0.03, bw, Math.PI * 1.2, Math.PI * 1.8, lw * 0.9)
      arc(R, by + S * 0.03, bw, Math.PI * 1.2, Math.PI * 1.8, lw * 0.9)
      break
    default:
      break
  }

  // ── 胡子 ──
  if (o.mustache) {
    g.save()
    g.translate(0, -S * 0.055)
    g.beginPath()
    g.moveTo(cx, my - S * 0.045)
    g.bezierCurveTo(cx - S * 0.05, my - S * 0.085, cx - S * 0.13, my - S * 0.06, cx - S * 0.13, my - S * 0.025)
    g.bezierCurveTo(cx - S * 0.09, my - S * 0.04, cx - S * 0.04, my - S * 0.03, cx, my - S * 0.02)
    g.bezierCurveTo(cx + S * 0.04, my - S * 0.03, cx + S * 0.09, my - S * 0.04, cx + S * 0.13, my - S * 0.025)
    g.bezierCurveTo(cx + S * 0.13, my - S * 0.06, cx + S * 0.05, my - S * 0.085, cx, my - S * 0.045)
    g.fillStyle = '#5a3a24'
    g.fill()
    g.restore()
  }

  // ── 嘴（说话时按 mouth 张开）──
  const open = o.mouth
  const mw = S * 0.05
  const talking = o.mouthDriven || open > 0
  const mouthFill = '#7a2b22'
  if (talking && open > 0.06) {
    // 说话保留表情的嘴角方向。上下唇端点重合，靠中段张开。
    const smile = ['happy', 'laugh', 'smug'].includes(expr)
    const frown = ['cry', 'sad', 'angry', 'scared', 'worried', 'sick', 'pain'].includes(expr)
    if (smile || frown) {
      const w = mw * (expr === 'laugh' ? 1.35 : 1.04)
      const bend = (smile ? 1 : -1) * S * 0.029
      const h = S * open * (expr === 'laugh' || expr === 'cry' ? 0.088 : 0.065)
      const edge = my - bend * 0.4
      g.beginPath()
      g.moveTo(cx - w, edge)
      g.quadraticCurveTo(cx, edge + bend - h, cx + w, edge)
      g.quadraticCurveTo(cx, edge + bend + h, cx - w, edge)
      g.closePath()
      g.fillStyle = mouthFill
      g.fill()
      g.lineWidth = lw * 0.8
      g.strokeStyle = ink
      g.stroke()
    } else {
      const round = expr === 'surprised' || expr === 'shocked'
      ell(cx, my, mw * (round ? 0.66 : 0.7 + open * 0.3), S * (0.005 + open * 0.049), mouthFill, lw * 0.8)
    }
  } else if (talking && ['laugh', 'cry', 'surprised', 'shocked', 'sleepy'].includes(expr)) {
    const bend = expr === 'laugh' ? 0.038 : expr === 'cry' ? -0.032 : 0
    g.beginPath()
    g.moveTo(cx - mw, my)
    g.quadraticCurveTo(cx, my + S * bend, cx + mw, my)
    g.lineWidth = lw
    g.strokeStyle = ink
    g.stroke()
  } else {
    switch (expr) {
      case 'happy':
        arc(cx, my - S * 0.03, mw * 1.1, Math.PI * 0.2, Math.PI * 0.8)
        break
      case 'laugh': {
        g.beginPath()
        g.moveTo(cx - mw * 1.3, my - S * 0.012)
        g.quadraticCurveTo(cx, my + S * 0.11, cx + mw * 1.3, my - S * 0.012)
        g.closePath()
        g.fillStyle = mouthFill
        g.fill()
        g.lineWidth = lw * 0.8
        g.strokeStyle = ink
        g.stroke()
        break
      }
      case 'sad':
      case 'worried':
        arc(cx, my + S * 0.045, mw, Math.PI * 1.22, Math.PI * 1.78)
        break
      case 'cry':
        ell(cx, my + S * 0.01, mw * 0.95, S * (0.03 + open * 0.02), mouthFill, lw * 0.8)
        break
      case 'surprised':
      case 'shocked':
        ell(cx, my + S * 0.012, mw * 0.5, S * 0.04 + open * S * 0.02, mouthFill, lw * 0.8)
        break
      case 'scared': {
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= 8; i += 1) pts.push([cx - mw * 1.1 + (i / 8) * mw * 2.2, my + (i % 2 ? -1 : 1) * S * 0.012 + Math.sin(o.time * 30) * S * 0.003])
        line(pts, lw * 0.9)
        break
      }
      case 'angry':
        arc(cx, my + S * 0.05, mw * 0.9, Math.PI * 1.25, Math.PI * 1.75, lw * 0.9)
        break
      case 'disgusted':
      case 'sick': {
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= 6; i += 1) pts.push([cx - mw * 1.1 + (i / 6) * mw * 2.2, my + (i % 2 ? -1 : 1) * S * 0.014])
        line(pts, lw * 0.9)
        if (expr === 'disgusted') ell(cx + mw * 0.35, my + S * 0.03, mw * 0.32, S * 0.026, '#e86a6a', lw * 0.6)
        break
      }
      case 'smug':
        line([[cx - mw * 0.9, my + S * 0.006], [cx + mw * 0.3, my + S * 0.01]])
        arc(cx + mw * 0.6, my - S * 0.02, mw * 0.4, Math.PI * 0.1, Math.PI * 0.7)
        break
      case 'pain':
        line([[cx - mw, my], [cx - mw * 0.4, my - S * 0.015], [cx + mw * 0.4, my + S * 0.015], [cx + mw, my]], lw)
        break
      case 'thinking':
        line([[cx - mw * 0.6, my + S * 0.006], [cx + mw * 0.7, my - S * 0.006]])
        break
      case 'blank':
        line([[cx - mw * 0.7, my], [cx + mw * 0.7, my]])
        break
      case 'sleepy':
        ell(cx, my + S * 0.008, mw * 0.35, S * 0.018, mouthFill, lw * 0.7)
        break
      case 'dizzy': {
        const pts: Array<[number, number]> = []
        for (let i = 0; i <= 6; i += 1) pts.push([cx - mw + (i / 6) * mw * 2, my + Math.sin(i * 1.6) * S * 0.012])
        line(pts, lw * 0.9)
        break
      }
      default:
        arc(cx, my - S * 0.04, mw * 0.9, Math.PI * 0.28, Math.PI * 0.72)
    }
  }

  // ── 附加：眼泪、汗、生气的青筋 ──
  if (expr === 'cry') {
    const flow = (o.time * 1.6) % 1
    for (const x of [L, R]) {
      g.fillStyle = '#7cc3e8'
      g.fillRect(x - er * 0.6, ey + er * 1.2, er * 1.2, S * 0.08 + flow * S * 0.04)
      dot(x, ey + er * 1.2 + S * 0.08 + flow * S * 0.04, er * 0.7, '#7cc3e8')
    }
  }
  if (expr === 'scared' || expr === 'worried' || expr === 'sick' || expr === 'shocked') {
    const dy = ((o.time * 0.7) % 1) * S * 0.05
    g.beginPath()
    const x = R + S * 0.14
    const y = ey - S * 0.08 + dy
    g.moveTo(x, y - S * 0.04)
    g.quadraticCurveTo(x + S * 0.03, y + S * 0.01, x, y + S * 0.02)
    g.quadraticCurveTo(x - S * 0.03, y + S * 0.01, x, y - S * 0.04)
    g.fillStyle = '#7cc3e8'
    g.fill()
    g.lineWidth = lw * 0.6
    g.strokeStyle = ink
    g.stroke()
  }
  if (expr === 'angry') {
    const x = R + S * 0.12
    const y = by - S * 0.04
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as Array<[number, number]>) arc(x + a * S * 0.022, y + b * S * 0.022, S * 0.016, 0, Math.PI * 2, lw * 0.6)
  }
  g.restore()
}
