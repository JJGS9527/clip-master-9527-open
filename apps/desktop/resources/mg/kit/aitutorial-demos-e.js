/**
 * aitutorial 讲解动画（五）：原理图解（画布画的）—— camera 运镜示意（orbit 俯视环绕 / fov 视野角度 / keys 镜头关键帧）、
 * sphere 斐波那契球面分布（lift = 球心抬高不穿模）、curve 时间曲线（slowmo 慢动作 / speed 时间流速 / reverse 原路收回 / bounce 落地弹跳）。
 */
import { clamp01, easeInOut, easeOut, esc, fx, lerp, mk, rise, seg } from './aitutorial-util.js'

export const CSS_E = `
.at-cv{position:absolute;inset:0;display:flex;flex-direction:column}
.at-cv-head{display:flex;align-items:baseline;justify-content:space-between;margin-bottom:2rem}
.at-cv-note{font:600 3.2rem/1.3 'ATSans';color:var(--muted)}
.at-cv-box{position:relative;flex:1;border-radius:2.2rem;border:1px solid var(--line);background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015));overflow:hidden}
.at-light .at-cv-box{background:#fff;box-shadow:var(--card-shadow)}
.at-cv-box canvas{position:absolute;left:0;top:0;width:100%;height:100%}
`

const TAU = Math.PI * 2

function canvasBox(el, p, ctx) {
  const box = mk('div', 'at-cv', el)
  const head = mk('div', 'at-cv-head', box)
  mk('div', 'at-h', head, esc(p.title || '')).style.fontSize = '4.2rem'
  mk('div', 'at-cv-note', head, esc(p.note || ''))
  const cb = mk('div', 'at-cv-box', box)
  const cv = mk('canvas', '', cb)
  const W = Math.round(ctx.W * (ctx.land ? 0.88 : 0.9))
  const H = Math.round(ctx.H * (ctx.land ? 0.56 : 0.5))
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')
  return { box, g, W, H, u: ctx.u, P: ctx.pal || {} }
}

function fontPx(px, w = 700) {
  return `${w} ${px}px 'ATInter','ATSans','Noto Sans SC',sans-serif`
}
function label(g, text, x, y, px, color, align = 'center', w = 700) {
  g.font = fontPx(px, w)
  g.fillStyle = color
  g.textAlign = align
  g.textBaseline = 'middle'
  g.fillText(text, x, y)
}
function dashedArc(g, cx, cy, rx, ry, a0, a1, color, lw, dash) {
  g.save()
  g.strokeStyle = color
  g.lineWidth = lw
  g.setLineDash(dash)
  g.beginPath()
  g.ellipse(cx, cy, rx, ry, 0, a0, a1)
  g.stroke()
  g.restore()
}
function arrowHead(g, x, y, ang, s, color) {
  g.fillStyle = color
  g.beginPath()
  g.moveTo(x + Math.cos(ang) * s, y + Math.sin(ang) * s)
  g.lineTo(x + Math.cos(ang + 2.5) * s, y + Math.sin(ang + 2.5) * s)
  g.lineTo(x + Math.cos(ang - 2.5) * s, y + Math.sin(ang - 2.5) * s)
  g.closePath()
  g.fill()
}
/** 俯视的相机图标：机身 + 镜头，朝 ang 方向 */
function cameraIcon(g, x, y, ang, s, color) {
  g.save()
  g.translate(x, y)
  g.rotate(ang)
  g.fillStyle = color
  g.beginPath()
  g.roundRect(-s * 0.9, -s * 0.55, s * 1.2, s * 1.1, s * 0.18)
  g.fill()
  g.beginPath()
  g.moveTo(s * 0.3, -s * 0.28)
  g.lineTo(s * 0.85, -s * 0.5)
  g.lineTo(s * 0.85, s * 0.5)
  g.lineTo(s * 0.3, s * 0.28)
  g.closePath()
  g.fill()
  g.restore()
}

// ── 运镜示意 ─────────────────────────────────────────────────────────
function cameraDemo(el, p, ctx) {
  const c = canvasBox(el, p, ctx)
  const { g, W, H, u, P } = c
  const mode = p.mode || 'orbit'
  const A = ctx.accent
  const A2 = ctx.accent2
  return {
    group: 'camera',
    update(lt, d) {
      rise(c.box, seg(lt, 0, 0.45), 2)
      g.clearRect(0, 0, W, H)
      if (mode === 'orbit') {
        const cx = W * 0.5
        const cy = H * 0.54
        const R = Math.min(W * 0.32, H * 0.38)
        // 地面网格（俯视）
        g.strokeStyle = P.faint
        g.lineWidth = 1
        for (let x = (cx % (u * 6)); x < W; x += u * 6) {
          g.beginPath()
          g.moveTo(x, 0)
          g.lineTo(x, H)
          g.stroke()
        }
        for (let y = (cy % (u * 6)); y < H; y += u * 6) {
          g.beginPath()
          g.moveTo(0, y)
          g.lineTo(W, y)
          g.stroke()
        }
        // 光圈
        const pool = g.createRadialGradient(cx, cy, 0, cx, cy, R * 0.75)
        pool.addColorStop(0, P.pool)
        pool.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = pool
        g.beginPath()
        g.arc(cx, cy, R * 0.75, 0, TAU)
        g.fill()
        // 方块
        g.fillStyle = A
        g.save()
        g.translate(cx, cy)
        g.rotate(0.25)
        g.beginPath()
        g.roundRect(-u * 3.2, -u * 3.2, u * 6.4, u * 6.4, u * 1)
        g.fill()
        g.restore()
        label(g, '方块', cx, cy + u * 6.2, u * 2.2, P.muted)
        // 环绕轨道
        dashedArc(g, cx, cy, R, R, 0, TAU, P.line, u * 0.25, [u * 1, u * 1])
        // 相机：从 a0 转到 a1（向右环绕）
        const a0 = Math.PI * 0.62
        const a1 = Math.PI * 0.18
        const k = easeInOut(seg(lt, 0.6, Math.max(1.6, d - 0.4)))
        const a = lerp(a0, a1, k)
        // 走过的弧
        g.save()
        g.strokeStyle = A
        g.lineWidth = u * 0.5
        g.beginPath()
        g.arc(cx, cy, R, a, a0)
        g.stroke()
        g.restore()
        const camX = cx + Math.cos(a) * R
        const camY = cy + Math.sin(a) * R
        // 视锥
        const look = Math.atan2(cy - camY, cx - camX)
        g.fillStyle = 'rgba(124,92,255,0.18)'
        g.beginPath()
        g.moveTo(camX, camY)
        g.lineTo(camX + Math.cos(look - 0.32) * R * 1.25, camY + Math.sin(look - 0.32) * R * 1.25)
        g.lineTo(camX + Math.cos(look + 0.32) * R * 1.25, camY + Math.sin(look + 0.32) * R * 1.25)
        g.closePath()
        g.fill()
        cameraIcon(g, camX, camY, look, u * 2.8, P.strong)
        arrowHead(g, cx + Math.cos(a - 0.12) * R, cy + Math.sin(a - 0.12) * R, a - Math.PI / 2, u * 1.6, A)
        label(g, '相机', camX + Math.cos(a) * u * 5, camY + Math.sin(a) * u * 5, u * 2.4, P.text)
        label(g, '俯视图', u * 4, u * 4, u * 2.2, P.dim, 'left', 600)
        label(g, '向右慢慢环绕 →', W - u * 4, u * 4, u * 2.4, A, 'right')
      } else if (mode === 'fov') {
        const camX = W * 0.14
        const camY = H * 0.55
        const fov = lerp(26, 60, easeInOut(seg(lt, 0.8, Math.max(2, d - 0.6))))
        const half = (fov / 2) * (Math.PI / 180)
        // 视锥画多长：张角大的时候缩短（不然上下两条边画出框外）；方块和右边画面按固定距离算
        const L0 = W * 0.5
        const L = Math.min(L0, (H * 0.44) / Math.tan(half))
        g.fillStyle = 'rgba(124,92,255,0.16)'
        g.strokeStyle = A2
        g.lineWidth = u * 0.3
        g.beginPath()
        g.moveTo(camX, camY)
        g.lineTo(camX + L, camY - Math.tan(half) * L)
        g.lineTo(camX + L, camY + Math.tan(half) * L)
        g.closePath()
        g.fill()
        g.stroke()
        // 被拍的方块
        const bx = camX + L0 * 0.72
        g.fillStyle = A
        g.beginPath()
        g.roundRect(bx - u * 3, camY - u * 3, u * 6, u * 6, u * 0.8)
        g.fill()
        cameraIcon(g, camX, camY, 0, u * 3.2, P.strong)
        label(g, `fov ${fov.toFixed(0)}°`, camX + u * 9, camY - u * 9, u * 2.8, A2, 'left', 800)
        // 右边：相机看到的画面
        const sx = W * 0.72
        const sw = W * 0.24
        const sh = sw * 0.5625
        g.fillStyle = P.screen
        g.strokeStyle = P.screenLine
        g.lineWidth = 2
        g.beginPath()
        g.roundRect(sx, camY - sh / 2, sw, sh, u * 1)
        g.fill()
        g.stroke()
        const size = (u * 6) / (2 * Math.tan(half) * L0 * 0.72) * sh
        g.fillStyle = A
        g.beginPath()
        g.roundRect(sx + sw / 2 - size / 2, camY - size / 2, size, size, size * 0.14)
        g.fill()
        label(g, '相机看到的画面', sx + sw / 2, camY - sh / 2 - u * 3, u * 2.2, P.muted, 'center', 600)
        label(g, '视野越小，东西显得越大', sx + sw / 2, camY + sh / 2 + u * 3.4, u * 2.2, P.muted, 'center', 600)
      } else {
        // keys：三条镜头曲线（角度 / 高度 / 距离）+ 关键帧菱形 + 播放头
        const keys = [[0, 28, 27, 6.9], [2.6, 30, 26.5, 6.5], [5.6, 45, 25.5, 6], [6.12, 48, 23, 3.9], [6.8, 58, 14, 10.4], [9.4, 146, 12.5, 10.8], [12.2, 236, 14, 10.5], [13.35, 249, 22, 7.8], [15.1, 257, 29.5, 6.7], [17.2, 260, 30.5, 6.35]]
        const x0 = W * 0.1
        const x1 = W * 0.95
        const rows = [['角度', 1, 0, 280, A], ['高度', 2, 0, 35, A2], ['距离', 3, 0, 12, '#22d3ee']]
        const rh = H / 3.4
        const T = 17.2
        const playT = T * easeInOut(seg(lt, 0.6, Math.max(1.6, d - 0.4)))
        rows.forEach(([name, col, lo, hi, color], r) => {
          const top = H * 0.08 + r * rh * 1.08
          label(g, name, x0 - u * 2, top + rh / 2, u * 2.4, color, 'right')
          g.strokeStyle = P.faint
          g.lineWidth = 1
          g.beginPath()
          g.moveTo(x0, top + rh)
          g.lineTo(x1, top + rh)
          g.stroke()
          const px = (t) => x0 + (t / T) * (x1 - x0)
          const py = (v) => top + rh - ((v - lo) / (hi - lo)) * rh * 0.9
          // 平滑曲线（Catmull-Rom 采样）
          g.strokeStyle = color
          g.lineWidth = u * 0.4
          g.beginPath()
          const N = 160
          for (let s = 0; s <= N; s += 1) {
            const t = (s / N) * T
            let i = 0
            while (i < keys.length - 2 && t > keys[i + 1][0]) i += 1
            const k0 = keys[Math.max(0, i - 1)]
            const k1 = keys[i]
            const k2 = keys[i + 1]
            const k3 = keys[Math.min(keys.length - 1, i + 2)]
            const h = k2[0] - k1[0]
            const uu = (t - k1[0]) / h
            const m1 = k1 === k0 ? 0 : ((k2[col] - k0[col]) / (k2[0] - k0[0])) * h
            const m2 = k3 === k2 ? 0 : ((k3[col] - k1[col]) / (k3[0] - k1[0])) * h
            const u2 = uu * uu
            const u3 = u2 * uu
            const v = (2 * u3 - 3 * u2 + 1) * k1[col] + (u3 - 2 * u2 + uu) * m1 + (-2 * u3 + 3 * u2) * k2[col] + (u3 - u2) * m2
            if (s === 0) g.moveTo(px(t), py(v))
            else g.lineTo(px(t), py(v))
          }
          g.stroke()
          keys.forEach((k) => {
            const x = px(k[0])
            const y = py(k[col])
            const on = playT >= k[0] - 0.05
            g.fillStyle = on ? P.strong : P.dim
            g.save()
            g.translate(x, y)
            g.rotate(Math.PI / 4)
            g.fillRect(-u * 0.8, -u * 0.8, u * 1.6, u * 1.6)
            g.restore()
          })
        })
        const hx = x0 + (playT / T) * (x1 - x0)
        g.fillStyle = P.strong
        g.fillRect(hx - 1.5, H * 0.04, 3, H * 0.9)
        label(g, `${playT.toFixed(1)}s`, hx, H * 0.97, u * 2, P.text)
      }
    }
  }
}

// ── 斐波那契球面 ─────────────────────────────────────────────────────
function sphereDemo(el, p, ctx) {
  const c = canvasBox(el, p, ctx)
  const { g, W, H, u, P } = c
  const n = Math.max(12, Math.min(200, Number(p.n) || 72))
  const ga = Math.PI * (3 - Math.sqrt(5))
  const pts = []
  for (let i = 0; i < n; i += 1) {
    const y = 1 - ((i + 0.5) / n) * 2
    const r = Math.sqrt(1 - y * y)
    pts.push([Math.cos(ga * i) * r, y, Math.sin(ga * i) * r])
  }
  const lift = !!p.lift
  return {
    group: lift ? 'sphere-lift' : 'sphere',
    update(lt, d) {
      rise(c.box, seg(lt, 0, 0.45), 2)
      g.clearRect(0, 0, W, H)
      const R = Math.min(W, H) * (lift ? 0.3 : 0.36)
      const cx = W * (lift ? 0.42 : 0.5)
      const floorY = H * 0.9
      const cyLow = floorY - R * 0.55
      const cyHigh = floorY - R - u * 3.2
      const lk = lift ? easeInOut(seg(lt, 0.8, 2)) : 0
      const cy = lift ? lerp(cyLow, cyHigh, lk) : H * 0.5
      const rot = lt * 0.35
      const tilt = 0.32
      const shown = lift ? n : Math.round(n * easeOut(seg(lt, 0.4, Math.max(1.2, d * 0.65))))
      // 地面
      if (lift) {
        g.fillStyle = P.floor
        g.fillRect(0, floorY, W, H - floorY)
        g.strokeStyle = P.floorLine
        g.lineWidth = u * 0.3
        g.beginPath()
        g.moveTo(0, floorY)
        g.lineTo(W, floorY)
        g.stroke()
        label(g, '地面', u * 4, floorY + u * 3, u * 2.2, P.muted, 'left')
      }
      // 点（按深度排序，远的暗、小）
      const proj = []
      for (let i = 0; i < shown; i += 1) {
        const [x, y, z] = pts[i]
        const x1 = x * Math.cos(rot) - z * Math.sin(rot)
        const z1 = x * Math.sin(rot) + z * Math.cos(rot)
        const y2 = y * Math.cos(tilt) - z1 * Math.sin(tilt)
        const z2 = y * Math.sin(tilt) + z1 * Math.cos(tilt)
        proj.push({ i, sx: cx + x1 * R, sy: cy - y2 * R, z: z2, wy: y })
      }
      proj.sort((a, b) => a.z - b.z)
      for (const q of proj) {
        const near = (q.z + 1) / 2
        const s = u * (0.55 + near * 0.9)
        const below = lift && q.sy + s > floorY
        g.fillStyle = below ? '#f87171' : `rgba(${Math.round(lerp(124, 255, near))},${Math.round(lerp(92, 59, near))},${Math.round(lerp(255, 107, near))},${fx(0.35 + near * 0.65, 2)})`
        g.beginPath()
        g.roundRect(q.sx - s, q.sy - s, s * 2, s * 2, s * 0.35)
        g.fill()
      }
      // 刚出现的那个点：一条从球心射出去的线
      if (!lift && shown > 0 && shown < n) {
        const q = proj.find((x) => x.i === shown - 1)
        if (q) {
          g.strokeStyle = P.line
          g.lineWidth = 2
          g.beginPath()
          g.moveTo(cx, cy)
          g.lineTo(q.sx, q.sy)
          g.stroke()
        }
      }
      label(g, `${shown} / ${n}`, W - u * 4, u * 4, u * 2.6, P.text, 'right', 800)
      if (lift) {
        // 半径和抬高
        g.strokeStyle = ctx.accent2
        g.lineWidth = u * 0.3
        g.setLineDash([u * 0.8, u * 0.8])
        g.beginPath()
        g.moveTo(cx, cy)
        g.lineTo(cx, floorY)
        g.stroke()
        g.setLineDash([])
        g.fillStyle = P.strong
        g.beginPath()
        g.arc(cx, cy, u * 0.9, 0, TAU)
        g.fill()
        const bx = W * 0.72
        label(g, '球心高度 = 半径 + 0.5', bx, H * 0.32, u * 3, P.text, 'left', 800)
        label(g, lk < 0.98 ? '最低的几片穿进地面了（红色）' : '最低的一片也在地面上方 ✓', bx, H * 0.45, u * 2.4, lk < 0.98 ? '#ef4444' : '#10b981', 'left', 700)
        label(g, '球心', cx + u * 2.4, cy - u * 2.2, u * 2.2, P.muted, 'left')
      }
    }
  }
}

// ── 时间曲线 ─────────────────────────────────────────────────────────
function curveDemo(el, p, ctx) {
  const c = canvasBox(el, p, ctx)
  const { g, W, H, u, P } = c
  const kind = p.kind || 'slowmo'
  const A = ctx.accent
  const x0 = W * 0.1
  const x1 = W * 0.94
  const y0 = H * 0.86
  const y1 = H * 0.1
  // 曲线：t ∈ [0, 1] → v ∈ [0, 1]
  const speedAt = (x) => (x < 0.12 ? 1 : lerp(1, 0.07, easeInOut(clamp01((x - 0.12) / 0.1))))
  const tauTable = []
  {
    let tau = 0
    const N = 400
    for (let s = 0; s <= N; s += 1) {
      tauTable.push(tau)
      tau += speedAt(s / N) / N
    }
    const max = tauTable[N]
    for (let s = 0; s <= N; s += 1) tauTable[s] /= max
  }
  const tauOf = (x) => tauTable[Math.round(clamp01(x) * 400)]
  const curves = {
    slowmo: { xl: '画面时间（秒）', yl: '动画时间', f: (x) => tauOf(x) },
    speed: { xl: '画面时间（秒）', yl: '时间流速', f: (x) => speedAt(x) },
    reverse: { xl: '画面时间（秒）', yl: '玻璃片走到哪（0 = 中心，1 = 球面）', f: (x) => (x < 0.7 ? 1 - Math.exp(-6 * tauOf(x / 0.7) * 1.2) : (1 - Math.exp(-7.2)) * (1 - easeInOut((x - 0.7) / 0.3))) },
    bounce: {
      xl: '时间',
      yl: '方块离地高度',
      f: (x) => {
        const hops = [[0, 0.42, 1], [0.42, 0.72, 0.26], [0.72, 0.88, 0.07]]
        if (x < 0.2) return 1 - (x / 0.2) * (x / 0.2)
        const xx = x - 0.2
        for (const [a, b, h] of [[0, 0.32, 0.26], [0.32, 0.5, 0.07]]) if (xx >= a && xx < b) {
          const t = (xx - a) / (b - a)
          return h * 4 * t * (1 - t)
        }
        return 0
      }
    }
  }
  const C = curves[kind] || curves.slowmo
  return {
    group: `curve-${kind}`,
    update(lt, d) {
      rise(c.box, seg(lt, 0, 0.45), 2)
      g.clearRect(0, 0, W, H)
      // 坐标轴
      g.strokeStyle = P.line
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(x0, y1 - u)
      g.lineTo(x0, y0)
      g.lineTo(x1 + u, y0)
      g.stroke()
      label(g, C.xl, x1, y0 + u * 3.4, u * 2.2, P.muted, 'right', 600)
      label(g, C.yl, x0 + u * 1.5, y1 - u * 1.5, u * 2.2, P.muted, 'left', 600)
      // 画曲线（随时间画出来）
      const k = easeInOut(seg(lt, 0.4, Math.max(1.4, d * 0.7)))
      const X = (x) => x0 + x * (x1 - x0)
      const Y = (v) => y0 - v * (y0 - y1)
      if (kind === 'slowmo' || kind === 'speed') {
        // 正常 / 慢动作两块底色
        g.fillStyle = 'rgba(255,59,107,0.08)'
        g.fillRect(X(0), y1, X(0.12) - X(0), y0 - y1)
        g.fillStyle = 'rgba(124,92,255,0.08)'
        g.fillRect(X(0.22), y1, X(1) - X(0.22), y0 - y1)
        label(g, '正常速度', X(0.06), y1 + u * 2.4, u * 2, ctx.accent, 'center', 700)
        label(g, kind === 'speed' ? '慢动作：7%' : '慢动作：时间几乎不走', X(0.6), y1 + u * 2.4, u * 2.2, ctx.accent2, 'center', 700)
      }
      if (kind === 'reverse') {
        g.fillStyle = 'rgba(52,211,153,0.08)'
        g.fillRect(X(0.7), y1, X(1) - X(0.7), y0 - y1)
        label(g, '时间倒着走 → 原路收回', X(0.85), y1 + u * 2.4, u * 2.2, '#10b981', 'center', 700)
      }
      if (kind === 'bounce') {
        g.strokeStyle = P.floorLine
        g.lineWidth = u * 0.3
        g.beginPath()
        g.moveTo(x0, y0)
        g.lineTo(x1, y0)
        g.stroke()
      }
      g.strokeStyle = A
      g.lineWidth = u * 0.55
      g.lineJoin = 'round'
      g.beginPath()
      const N = 240
      for (let s = 0; s <= N * k; s += 1) {
        const x = s / N
        const v = C.f(x)
        if (s === 0) g.moveTo(X(x), Y(v))
        else g.lineTo(X(x), Y(v))
      }
      g.stroke()
      // 小球沿曲线跑
      const bx = k
      const bv = C.f(bx)
      let sq = 0
      if (kind === 'bounce') {
        for (const cx of [0.2, 0.52, 0.7]) sq = Math.max(sq, Math.exp(-Math.abs(bx - cx) * 60))
      }
      g.fillStyle = P.strong
      g.save()
      g.translate(X(bx), Y(bv) - (kind === 'bounce' ? u * 2.2 * (1 - sq * 0.3) : 0))
      if (kind === 'bounce') {
        g.scale(1 + sq * 0.35, 1 - sq * 0.3)
        g.fillStyle = A
        g.beginPath()
        g.roundRect(-u * 2.2, -u * 2.2, u * 4.4, u * 4.4, u * 0.6)
        g.fill()
      } else {
        g.beginPath()
        g.arc(0, 0, u * 1.1, 0, TAU)
        g.fill()
      }
      g.restore()
    }
  }
}

export const DEMOS_E = {
  camera: { build: cameraDemo },
  sphere: { build: sphereDemo },
  curve: { build: curveDemo }
}
