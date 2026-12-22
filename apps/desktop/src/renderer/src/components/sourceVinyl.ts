/**
 * 源预览里音频素材的画面：一张黑胶唱片。
 * 播放时唱片按 33⅓ 转转动、唱臂落在唱片上；暂停时唱片停在当前角度、唱臂抬回支架。
 * 角度由播放时间算出来（不是自己累加），所以拖动、跳转后唱片的位置和时间对得上。
 */

/** 33⅓ 转每分钟 → 每秒的弧度 */
const RAD_PER_SEC = ((100 / 3) / 60) * Math.PI * 2

/** 唱臂角度（弧度，绕臂座转）：抬起停在支架上 / 落在唱片外圈 */
export const ARM_UP = -0.42
export const ARM_DOWN = 0.06

export function vinylAngle(seconds: number): number {
  return (seconds * RAD_PER_SEC) % (Math.PI * 2)
}

/** 唱臂朝目标角度缓动一帧，返回新角度 */
export function easeArm(current: number, target: number, dtSec: number): number {
  const k = 1 - Math.exp(-dtSec * 9)
  const next = current + (target - current) * k
  return Math.abs(target - next) < 0.002 ? target : next
}

function hueOf(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return ((h >>> 0) % 360 + 360) % 360
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let s = text
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) s = s.slice(0, -1)
  return `${s}…`
}

/**
 * 画一帧。
 * @param angle 唱片转过的角度（弧度）
 * @param arm 唱臂角度（ARM_UP ~ ARM_DOWN 之间）
 */
export function paintVinyl(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  name: string,
  angle: number,
  arm: number
): void {
  const w = canvas.width
  const h = canvas.height
  const u = Math.min(w, h) / 100

  // 背景：深色，中间略亮
  const bg = ctx.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.7)
  bg.addColorStop(0, '#1c1c20')
  bg.addColorStop(1, '#0b0b0d')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  const r = u * 34
  const cx = w / 2 - u * 6
  const cy = h * 0.46
  const hue = hueOf(name)

  // 唱片底下的阴影
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = u * 4
  ctx.shadowOffsetY = u * 1.2
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.fillStyle = '#0e0e10'
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(angle)

  // 盘面
  const disc = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r)
  disc.addColorStop(0, '#1a1a1d')
  disc.addColorStop(1, '#101012')
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fillStyle = disc
  ctx.fill()

  // 纹路：一圈圈细槽，隔几圈一条稍亮的分轨线
  ctx.lineWidth = Math.max(1, u * 0.12)
  for (let i = 0; i < 34; i++) {
    const rr = r * (0.38 + (i / 34) * 0.6)
    const track = i % 9 === 8
    ctx.strokeStyle = track ? 'rgba(255,255,255,0.10)' : `rgba(255,255,255,${0.025 + (i % 3) * 0.008})`
    ctx.beginPath()
    ctx.arc(0, 0, rr, 0, Math.PI * 2)
    ctx.stroke()
  }

  // 反光：两道扇形高光，跟着唱片转，看得出在动
  for (const base of [0.35, 0.35 + Math.PI]) {
    const g = ctx.createLinearGradient(Math.cos(base) * r, Math.sin(base) * r, Math.cos(base + Math.PI / 2) * r * 0.2, Math.sin(base + Math.PI / 2) * r * 0.2)
    g.addColorStop(0, 'rgba(255,255,255,0.055)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, r * 0.98, base - 0.28, base + 0.28)
    ctx.closePath()
    ctx.fillStyle = g
    ctx.fill()
  }

  // 中间的标签：按素材名取一个颜色
  const lr = r * 0.33
  const label = ctx.createRadialGradient(0, 0, 0, 0, 0, lr)
  label.addColorStop(0, `hsl(${hue} 62% 58%)`)
  label.addColorStop(1, `hsl(${hue} 58% 40%)`)
  ctx.beginPath()
  ctx.arc(0, 0, lr, 0, Math.PI * 2)
  ctx.fillStyle = label
  ctx.fill()
  ctx.lineWidth = Math.max(1, u * 0.25)
  ctx.strokeStyle = 'rgba(0,0,0,0.25)'
  ctx.stroke()
  // 标签上一圈细线和一个音符，转起来能看出方向
  ctx.beginPath()
  ctx.arc(0, 0, lr * 0.78, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'
  ctx.lineWidth = Math.max(1, u * 0.15)
  ctx.stroke()
  ctx.fillStyle = 'rgba(255,255,255,0.88)'
  ctx.font = `${Math.round(lr * 0.5)}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('♪', 0, -lr * 0.42)

  // 中心孔
  ctx.beginPath()
  ctx.arc(0, 0, Math.max(2, u * 0.9), 0, Math.PI * 2)
  ctx.fillStyle = '#0b0b0d'
  ctx.fill()
  ctx.restore()

  // 唱臂：臂座在唱片右上方，绕臂座转
  const px = cx + r * 1.12
  const py = cy - r * 0.92
  const armLen = r * 1.28
  ctx.save()
  ctx.translate(px, py)
  // 臂座
  ctx.beginPath()
  ctx.arc(0, 0, u * 3.6, 0, Math.PI * 2)
  ctx.fillStyle = '#3a3a40'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(0, 0, u * 2.2, 0, Math.PI * 2)
  ctx.fillStyle = '#6a6a72'
  ctx.fill()
  ctx.restore()

  ctx.save()
  ctx.translate(px, py)
  ctx.rotate(Math.PI / 2 + 0.38 + arm)
  ctx.lineCap = 'round'
  ctx.shadowColor = 'rgba(0,0,0,0.5)'
  ctx.shadowBlur = u * 1.2
  ctx.shadowOffsetY = u * 0.6
  ctx.strokeStyle = '#c9c9cf'
  ctx.lineWidth = Math.max(2, u * 0.9)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(armLen * 0.86, 0)
  ctx.stroke()
  // 唱头
  ctx.translate(armLen * 0.86, 0)
  ctx.rotate(0.35)
  ctx.fillStyle = '#e2e2e6'
  ctx.fillRect(-u * 0.4, -u * 1.3, u * 4.2, u * 2.6)
  ctx.fillStyle = '#7a7a82'
  ctx.fillRect(u * 3.2, -u * 0.6, u * 1.2, u * 1.2)
  ctx.restore()

  // 素材名
  ctx.fillStyle = '#b5b5ba'
  ctx.font = `${Math.max(12, Math.round(u * 4.2))}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(fitText(ctx, name, w * 0.86), w / 2, Math.min(h - u * 3, cy + r + u * 9))
  ctx.textAlign = 'start'
}
