/**
 * 题材动效 · Vlog（vl-）：生活记录类的 30 个包装——摄像机取景框、胶片日期戳、手写标题、穿搭标注、咖啡、心情条、
 * 胶片条、撕纸标签、定位贴纸、音乐播放器、脚印、「几小时后」、霓虹灯牌、双击爱心、内心 OS、开箱、晚安、日记……
 * 整体偏暖色、手写感、贴纸感，和口播类的「信息卡」区分开。
 */
import type { MotionAssetDef } from '../motion'
import {
  E,
  HALO,
  P,
  TAU,
  bell,
  brackets,
  circle,
  clamp,
  countUp,
  dot,
  fillRR,
  fract,
  glass,
  glow,
  hash,
  heart,
  icon,
  lerp,
  lin,
  line,
  measure,
  motion,
  onColor,
  para,
  photo,
  photoCircle,
  polyline,
  quadPts,
  radial,
  rays,
  rgba,
  rng,
  scribbleRing,
  shade,
  sparkle,
  star,
  strokeRR,
  text,
  typed,
  zone,
  type Pt
} from './kit'

const PINK = '#FF7AA2'

/** 画一张简笔表情脸：mood -1（难过）… 1（开心），返回前已平移到 (x, y) */
function face(c: CanvasRenderingContext2D, x: number, y: number, r: number, mood: number, col: string): void {
  dot(c, x, y, r, col)
  const ink = '#3B2A1A'
  const ey = y - r * 0.18
  const blinkS = 1
  c.fillStyle = ink
  c.beginPath()
  c.ellipse(x - r * 0.32, ey, r * 0.09, r * 0.13 * blinkS, 0, 0, TAU)
  c.ellipse(x + r * 0.32, ey, r * 0.09, r * 0.13 * blinkS, 0, 0, TAU)
  c.fill()
  const my = y + r * 0.3
  c.strokeStyle = ink
  c.lineWidth = r * 0.1
  c.lineCap = 'round'
  c.beginPath()
  c.moveTo(x - r * 0.36, my - mood * r * 0.05)
  c.quadraticCurveTo(x, my + mood * r * 0.32, x + r * 0.36, my - mood * r * 0.05)
  c.stroke()
  c.lineCap = 'butt'
  if (mood > 0.5) {
    dot(c, x - r * 0.55, y + r * 0.12, r * 0.12, 'rgba(255,120,120,0.45)')
    dot(c, x + r * 0.55, y + r * 0.12, r * 0.12, 'rgba(255,120,120,0.45)')
  }
}

const VLOG_A: MotionAssetDef[] = [
  motion({
    id: 'vl-rec-hud',
    name: '摄像机取景框',
    cat: 'vlog',
    sec: 8,
    build: 0.8,
    note: '整屏摄像机取景界面：四角取景括号、红点 REC 闪烁、时码一直在走、电量和规格、中心十字、底部两条音量电平跳动。Vlog 开头 / 「开拍了」/ 复古 DV 风格全程挂着用',
    params: [P.text('text', '左上', 'REC'), P.text('fmt', '右上规格', '4K · 60P'), P.text('expo', '右下参数', 'ISO 400  1/125  F2.8'), P.text('tc', '起始时码（时:分:秒）', '00:12:08'), P.flag('cross', '中心十字', true), P.accent('#FF3B30')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FF3B30')
      const k = m.k(0, 0.5, E.out3)
      const top = m.P ? h * 0.125 : h * 0.07
      const bot = m.P ? h * 0.8 : h * 0.93
      const L = w * 0.06
      const R = w * 0.94
      const pad = (1 - k) * u * 6
      c.shadowColor = 'rgba(0,0,0,0.5)'
      c.shadowBlur = u * 0.8
      brackets(c, L - pad, top - pad, R - L + pad * 2, bot - top + pad * 2, Math.min(w, h) * 0.08, '#FFFFFF', u * 0.5, k)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const fs = m.P ? u * 3 : u * 2.6
      const on = fract(m.t / 1.2) < 0.6
      dot(c, L + u * 3.2, top + u * 3.6, u * 1.3, on ? acc : rgba(acc, 0.25))
      text(c, m.s('text'), L + u * 5.4, top + u * 3.7, { size: fs, weight: 800, fam: 'num', color: '#FFFFFF', align: 'left', a: k, shadow: HALO, blur: u })
      text(c, m.s('fmt'), R - u * 9.6, top + u * 3.7, { size: fs * 0.86, weight: 700, fam: 'num', color: '#FFFFFF', align: 'right', a: k, shadow: HALO, blur: u })
      const bx = R - u * 8.2
      const by = top + u * 2.6
      strokeRR(c, bx, by, u * 4.6, u * 2.2, u * 0.4, '#FFFFFF', u * 0.25)
      fillRR(c, bx + u * 4.6, by + u * 0.6, u * 0.5, u * 1, u * 0.2, '#FFFFFF')
      for (let i = 0; i < 3; i++) fillRR(c, bx + u * (0.5 + i * 1.35), by + u * 0.45, u * 1.05, u * 1.3, u * 0.15, '#FFFFFF')
      const [hh, mm, ss] = m.s('tc', '00:12:08').split(':').map((s) => Number(s) || 0)
      const fr = Math.floor(m.t * 30)
      const sec = hh * 3600 + mm * 60 + ss + Math.floor(fr / 30)
      const pad2 = (v: number): string => String(Math.floor(v)).padStart(2, '0')
      const tc = `${pad2(sec / 3600)}:${pad2((sec % 3600) / 60)}:${pad2(sec % 60)}:${pad2(fr % 30)}`
      text(c, tc, L + u * 3, bot - u * 3.6, { size: fs, weight: 700, fam: 'mono', color: '#FFFFFF', align: 'left', a: k, shadow: HALO, blur: u })
      text(c, m.s('expo'), R - u * 3, bot - u * 3.6, { size: fs * 0.82, weight: 600, fam: 'mono', color: '#FFFFFF', align: 'right', a: k, shadow: HALO, blur: u })
      for (let ch = 0; ch < 2; ch++) {
        const my = bot - u * (8.4 - ch * 1.6)
        const tick = Math.floor(m.t * 14)
        const lvl = 0.35 + 0.5 * hash(tick + ch * 31, 7) * (0.6 + 0.4 * Math.sin(m.t * 3 + ch))
        for (let i = 0; i < 16; i++) {
          const lit = i / 16 < lvl
          const col = i > 13 ? '#FF453A' : i > 10 ? '#FFD60A' : '#30D158'
          fillRR(c, L + u * 3 + i * u * 1.15, my, u * 0.9, u * 0.9, u * 0.15, lit ? col : 'rgba(255,255,255,0.18)')
        }
      }
      if (m.b('cross', true)) {
        const cx = w / 2
        const cy = (top + bot) / 2
        c.globalAlpha = m.A * k * 0.85
        line(c, cx - u * 3, cy, cx - u * 1, cy, '#FFFFFF', u * 0.25)
        line(c, cx + u * 1, cy, cx + u * 3, cy, '#FFFFFF', u * 0.25)
        line(c, cx, cy - u * 3, cx, cy - u * 1, '#FFFFFF', u * 0.25)
        line(c, cx, cy + u * 1, cx, cy + u * 3, '#FFFFFF', u * 0.25)
        c.globalAlpha = m.A
      }
    }
  }),

  motion({
    id: 'vl-date-stamp',
    name: '胶片日期戳',
    cat: 'vlog',
    sec: 8,
    build: 0.8,
    note: '傻瓜相机冲出来的橙色日期戳：发光的等宽数字压在角落，像曝光一样微微闪烁、带一点漏光。复古胶片感 Vlog 全程挂着用；位置可选（竖屏默认右上，避开平台按钮）',
    params: [P.text('text', '日期', "'24  10  01"), P.pick('corner', '位置', 'auto', [['auto', '自动'], ['br', '右下'], ['tr', '右上'], ['bl', '左下']]), P.accent('#FF8A2A')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FF8A2A')
      let corner = m.s('corner', 'auto')
      if (corner === 'auto') corner = m.P ? 'tr' : 'br'
      const fs = m.P ? u * 4.4 : u * 4
      const right = corner !== 'bl'
      const x = right ? w * 0.92 : w * 0.08
      const y = corner === 'tr' ? (m.P ? h * 0.15 : h * 0.12) : m.P ? h * 0.64 : h * 0.9
      const k = m.k(0, 0.6, E.out2)
      const flick = 0.86 + 0.14 * hash(Math.floor(m.t * 9), 3)
      c.save()
      c.globalAlpha = m.A * k * flick
      glow(c, x + (right ? -fs * 2.4 : fs * 2.4), y, fs * 3.2, acc, 0.18)
      text(c, m.s('text'), x, y, { size: fs, weight: 700, fam: 'mono', color: '#FFB066', align: right ? 'right' : 'left', shadow: rgba(acc, 0.95), blur: u * 1.6, ls: u * 0.2 })
      text(c, m.s('text'), x, y, { size: fs, weight: 700, fam: 'mono', color: rgba('#FFE2C2', 0.55), align: right ? 'right' : 'left', ls: u * 0.2 })
      c.restore()
    }
  }),

  motion({
    id: 'vl-day-title',
    name: '手写 My Day',
    cat: 'vlog',
    sec: 5,
    build: 2.2,
    note: '手写体大标题像用笔写出来一样从左到右出现（笔尖跟着走），写完一笔弧形下划线甩出去，两边小星星闪，下面一行中文副标题和日期。日常 Vlog 开场用',
    params: [P.text('text', '手写标题', 'My Day'), P.text('text2', '副标题', '周末宅家的一天 · 10.01'), P.accent('#FFD166')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FFD166')
      const y = m.P ? z.title : z.mid - u * 6
      const size = m.P ? u * 14 : u * 12
      const s = m.s('text')
      const tw = Math.min(z.W, measure(c, s, { size, weight: 700, fam: 'script' }))
      const x0 = z.cx - tw / 2
      const kw = m.k(0.1, 1.3, E.io2)
      c.save()
      c.beginPath()
      c.rect(x0 - u * 4, y - size, (tw + u * 8) * kw, size * 2)
      c.clip()
      text(c, s, z.cx, y, { size, weight: 700, fam: 'script', color: '#FFFFFF', maxW: z.W, shadow: 'rgba(0,0,0,0.4)', blur: u * 1.5 })
      c.restore()
      if (kw > 0 && kw < 1) dot(c, x0 + (tw + u * 4) * kw - u * 2, y + size * 0.1 * Math.sin(kw * 30), u * 0.9, acc)
      const ku = m.k(1.4, 0.45, E.out3)
      const pts = quadPts(x0 - u * 2, y + size * 0.55, z.cx, y + size * 0.85, x0 + tw + u * 4, y + size * 0.38, 40)
      polyline(c, pts, ku, acc, u * 0.8)
      for (let i = 0; i < 4; i++) {
        const f = fract(m.t * 0.7 + i * 0.27)
        const sx = i < 2 ? x0 - u * (3 + i * 3) : x0 + tw + u * (2 + (i - 2) * 3.5)
        const sy = y - size * (0.45 - (i % 2) * 0.5)
        sparkle(c, sx, sy, u * (1.4 + (i % 2)) * bell(f) * m.k(1.2, 0.4), acc, bell(f))
      }
      text(c, m.s('text2'), z.cx, y + size * 1.05, { size: m.P ? u * 3.6 : u * 3.1, weight: 700, color: '#FFFFFF', a: m.k(1.6, 0.5), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-good-morning',
    name: '早安拉窗帘',
    cat: 'vlog',
    sec: 5,
    build: 2.4,
    note: '一扇小窗户：两边窗帘向外拉开，窗外渐变天空里太阳慢慢升起、放出光晕，窗户下面「早安」+ 英文小字 + 时间。起床 / 早晨 routine 开头用',
    params: [P.text('text', '大字', '早安'), P.text('text2', '小字', 'Good Morning · 07:12'), P.accent('#FDBA74')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDBA74')
      const W = m.P ? z.W * 0.6 : u * 42
      const H = W * 0.86
      const x = z.cx - W / 2
      const y = m.P ? z.title - u * 10 : m.h * 0.16
      const k = m.k(0, 0.5, E.outBack)
      if (k <= 0) return
      c.save()
      c.translate(z.cx, y + H / 2)
      c.scale(clamp(k, 0, 1.06), clamp(k, 0, 1.06))
      c.translate(-z.cx, -(y + H / 2))
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 3
      fillRR(c, x - u * 1.4, y - u * 1.4, W + u * 2.8, H + u * 2.8, u * 2.2, '#FFF7ED')
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.save()
      c.beginPath()
      c.roundRect(x, y, W, H, u * 1.2)
      c.clip()
      c.fillStyle = lin(c, 0, y, 0, y + H, ['#7DD3FC', '#FDE68A', acc])
      c.fillRect(x, y, W, H)
      const rise = m.k(0.6, 1.8, E.out3)
      const sy = y + H * lerp(1.1, 0.58, rise)
      glow(c, z.cx, sy, W * 0.6, '#FFF7CC', 0.8)
      dot(c, z.cx, sy, W * 0.14, '#FFFBEB')
      c.fillStyle = '#86B47F'
      c.beginPath()
      c.moveTo(x, y + H)
      c.quadraticCurveTo(x + W * 0.3, y + H * 0.72, x + W * 0.55, y + H * 0.86)
      c.quadraticCurveTo(x + W * 0.8, y + H * 0.7, x + W, y + H * 0.82)
      c.lineTo(x + W, y + H)
      c.closePath()
      c.fill()
      const open = m.k(0.3, 1.0, E.io3)
      for (const side of [-1, 1]) {
        const cw = (W / 2) * lerp(1.02, 0.22, open)
        const cx0 = side < 0 ? x : x + W - cw
        c.fillStyle = lin(c, cx0, 0, cx0 + cw, 0, ['#F9A8D4', '#FBCFE8', '#F9A8D4'])
        c.fillRect(cx0, y, cw, H)
        for (let i = 1; i < 5; i++) line(c, cx0 + (cw * i) / 5, y, cx0 + (cw * i) / 5, y + H, 'rgba(190,80,130,0.25)', Math.max(1, u * 0.25))
      }
      c.restore()
      line(c, z.cx, y, z.cx, y + H, 'rgba(255,247,237,0.95)', u * 0.8)
      line(c, x, y + H / 2, x + W, y + H / 2, 'rgba(255,247,237,0.95)', u * 0.8)
      fillRR(c, x - u * 2.4, y - u * 2.2, W + u * 4.8, u * 1.2, u * 0.6, '#B45309')
      c.restore()
      text(c, m.s('text'), z.cx, y + H + u * 9.5, { size: m.P ? u * 9 : u * 8, weight: 900, fam: 'round', color: '#FFFFFF', a: m.k(1.2, 0.5), maxW: z.W, shadow: HALO, blur: u * 1.2, stroke: rgba('#9A3412', 0.6), sw: u * 0.6 })
      text(c, m.s('text2'), z.cx, y + H + u * 17.5, { size: m.P ? u * 3.2 : u * 2.8, weight: 700, fam: 'en', italic: true, color: acc, a: m.k(1.5, 0.5), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-ootd',
    name: '穿搭标注 OOTD',
    cat: 'vlog',
    sec: 6,
    build: 2.8,
    note: '人物身上三个呼吸的标注点，折线引线拉到两侧，每条标签写部位 / 单品 / 价格，左右交替出现，顶上「OOTD」手写字。穿搭分享 / 今日穿搭用（标注点高度按人物调：「点 1–3 高度」）',
    params: [
      P.text('title', '标题', 'OOTD'),
      P.text('t1', '标注 1（部位|单品|价格）', '上衣|白色牛津纺衬衫|¥299'),
      P.text('t2', '标注 2', '下装|直筒牛仔裤|¥359'),
      P.text('t3', '标注 3', '鞋子|复古德训鞋|¥468'),
      P.num('px', '标注点横向位置', 0.5, 0, 1, 0.005),
      P.num('y1', '点 1 高度', 0.44, 0, 1, 0.005),
      P.num('y2', '点 2 高度', 0.62, 0, 1, 0.005),
      P.num('y3', '点 3 高度', 0.76, 0, 1, 0.005),
      P.accent(PINK)
    ],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', PINK)
      const kt = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(z.cx, m.P ? h * 0.17 : h * 0.13)
      c.rotate(-0.05)
      c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
      text(c, m.s('title'), 0, 0, { size: m.P ? u * 9 : u * 7.6, weight: 700, fam: 'script', color: '#FFFFFF', shadow: rgba(acc, 0.9), blur: u * 2 })
      c.restore()
      const px = m.n('px', 0.5) * w
      for (let i = 0; i < 3; i++) {
        const parts = m.s(`t${i + 1}`).split(/[|｜]/).map((s) => s.trim())
        const py = m.n(`y${i + 1}`, [0.44, 0.62, 0.76][i]) * h
        const kd = m.k(0.4 + i * 0.5, 0.35, E.outBack)
        if (kd <= 0) continue
        const pulse = fract(m.t * 0.9 + i * 0.3)
        c.strokeStyle = rgba('#FFFFFF', 1 - pulse)
        c.lineWidth = u * 0.3
        circle(c, px, py, u * (1.2 + pulse * 2.6))
        c.stroke()
        dot(c, px, py, u * 1.1 * clamp(kd, 0, 1.2), '#FFFFFF')
        dot(c, px, py, u * 0.55 * clamp(kd, 0, 1.2), acc)
        const left = i % 2 === 1
        const ex = left ? z.L + u * 1 : z.R - u * 1
        const kx = px + (left ? -1 : 1) * u * 6
        const ky = py - u * 5
        const kl = m.k(0.55 + i * 0.5, 0.4, E.io2)
        polyline(c, [[px, py], [kx, ky], [lerp(kx, ex, 0.15), ky]], kl, '#FFFFFF', u * 0.3)
        const kb = m.k(0.8 + i * 0.5, 0.4, E.out3)
        if (kb <= 0) continue
        const fsz = m.P ? u * 3.2 : u * 2.7
        const bw = Math.max(measure(c, parts[1] ?? '', { size: fsz, weight: 800 }), measure(c, `${parts[0] ?? ''}  ${parts[2] ?? ''}`, { size: fsz * 0.72, weight: 700 })) + u * 4
        const bx = left ? lerp(kx, ex, 0.15) - bw : lerp(kx, ex, 0.15)
        const by = ky - fsz * 1.6
        c.save()
        c.globalAlpha = m.A * kb
        c.translate((1 - kb) * (left ? u * 3 : -u * 3), 0)
        fillRR(c, bx, by, bw, fsz * 3.2, u * 1.2, 'rgba(255,255,255,0.94)')
        fillRR(c, left ? bx + bw - u * 0.8 : bx, by, u * 0.8, fsz * 3.2, left ? [0, u * 1.2, u * 1.2, 0] : [u * 1.2, 0, 0, u * 1.2], acc)
        text(c, parts[0] ?? '', bx + u * 2, by + fsz * 0.9, { size: fsz * 0.72, weight: 700, color: shade(acc, -0.25), align: 'left' })
        text(c, parts[2] ?? '', bx + bw - u * 2, by + fsz * 0.9, { size: fsz * 0.72, weight: 800, fam: 'num', color: '#6B7280', align: 'right' })
        text(c, parts[1] ?? '', bx + u * 2, by + fsz * 2.2, { size: fsz, weight: 800, color: '#111827', align: 'left', maxW: bw - u * 3 })
        c.restore()
      }
    }
  }),

  motion({
    id: 'vl-coffee',
    name: '咖啡时间',
    cat: 'vlog',
    sec: 5.5,
    build: 1.8,
    note: '一杯拿铁放在小碟子上，三缕热气一直袅袅往上飘，旁边一张手写贴纸「Coffee Time」+ 今日第几杯。咖啡店 / 下午茶 / 工作间隙用',
    params: [P.text('text', '贴纸大字', 'Coffee Time'), P.text('text2', '小字', '今日第 2 杯 · 燕麦拿铁'), P.color('cup', '杯子颜色', '#F5EFE6'), P.accent('#B7794B')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#B7794B')
      const cup = m.col('cup', '#F5EFE6')
      const s = m.P ? u * 1.25 : u * 1.05
      const cx = m.P ? z.cx - z.W * 0.2 : z.R - u * 46
      const cy = m.P ? z.title + u * 6 : m.h * 0.42
      const k = m.k(0, 0.5, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = s * 3
      c.beginPath()
      c.ellipse(0, s * 10, s * 16, s * 3.2, 0, 0, TAU)
      c.fillStyle = shade(cup, -0.08)
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.strokeStyle = cup
      c.lineWidth = s * 2
      c.beginPath()
      c.arc(s * 10.5, s * 0.5, s * 4.2, -Math.PI / 2, Math.PI / 2)
      c.stroke()
      c.beginPath()
      c.moveTo(-s * 11, -s * 6)
      c.lineTo(s * 11, -s * 6)
      c.quadraticCurveTo(s * 10.5, s * 9, 0, s * 9.4)
      c.quadraticCurveTo(-s * 10.5, s * 9, -s * 11, -s * 6)
      c.closePath()
      c.fillStyle = lin(c, -s * 11, 0, s * 11, 0, [shade(cup, -0.1), cup, shade(cup, -0.06)])
      c.fill()
      c.beginPath()
      c.ellipse(0, -s * 6, s * 11, s * 2.4, 0, 0, TAU)
      c.fillStyle = shade(cup, -0.12)
      c.fill()
      c.beginPath()
      c.ellipse(0, -s * 5.8, s * 9.8, s * 1.9, 0, 0, TAU)
      c.fillStyle = acc
      c.fill()
      heart(c, 0, -s * 5.9, s * 3.4)
      c.fillStyle = 'rgba(255,248,235,0.85)'
      c.fill()
      for (let i = 0; i < 3; i++) {
        const f = fract(m.t * 0.45 + i / 3)
        const pts: Pt[] = []
        for (let j = 0; j <= 16; j++) {
          const t = j / 16
          pts.push([(i - 1) * s * 4 + Math.sin(t * 5 + m.t * 2 + i) * s * 1.6, -s * 8 - t * s * 14 - f * s * 4])
        }
        c.globalAlpha = m.A * k * bell(f) * 0.75
        polyline(c, pts, 1, '#FFFFFF', s * 0.9, true)
      }
      c.restore()
      const kt = m.k(0.5, 0.5, E.outBack)
      const tx = m.P ? z.cx + z.W * 0.08 : cx + s * 24
      const ty = cy - s * 2
      if (kt > 0) {
        c.save()
        c.translate(tx, ty)
        c.rotate(0.06)
        c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
        // 贴纸宽度不超过右侧安全边：字太长就缩字号
        let ts = m.P ? u * 6 : u * 5.2
        const room = z.R - tx - u * 2
        const raw = measure(c, m.s('text'), { size: ts, weight: 700, fam: 'script' })
        if (raw + u * 5 > room) ts *= Math.max(0.5, (room - u * 5) / raw)
        const tw = measure(c, m.s('text'), { size: ts, weight: 700, fam: 'script' }) + u * 5
        fillRR(c, -u * 2, -ts * 1.1, tw, ts * 2.2, ts * 0.5, '#FFFFFF')
        text(c, m.s('text'), tw / 2 - u * 2, 0, { size: ts, weight: 700, fam: 'script', color: acc, maxW: tw - u * 2 })
        c.restore()
      }
      text(c, m.s('text2'), m.P ? z.cx : tx, ty + (m.P ? u * 22 : u * 9), { size: m.P ? u * 3.4 : u * 2.9, weight: 700, color: '#FFFFFF', align: m.P ? 'center' : 'left', a: m.k(0.9, 0.5), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-mood-meter',
    name: '今日心情条',
    cat: 'vlog',
    sec: 5,
    build: 2.4,
    note: '一条从「丧」到「超开心」的渐变心情轨道，五个小表情摆在上面，一张大表情脸滑过去停在今天的位置，表情跟着位置从难过变成开心（嘴角一点点翘起来）。日常记录 / 碎碎念用',
    params: [P.text('text', '标题', '今日心情'), P.num('mood', '心情（0 丧 – 100 超开心）', 82, 0, 100, 1), P.text('text2', '一句话', '咖啡好喝，阳光刚好'), P.accent('#FBBF24')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FBBF24')
      const W = m.P ? z.W : m.w * 0.5
      const x = z.cx - W / 2
      const y = m.P ? z.title + u * 6 : m.h * 0.42
      const k = m.k(0, 0.5, E.out3)
      text(c, m.s('text'), z.cx, y - u * 15, { size: m.P ? u * 5 : u * 4.2, weight: 900, fam: 'round', color: '#FFFFFF', a: k, shadow: HALO, blur: u })
      const bh = u * 2.6
      c.save()
      c.beginPath()
      c.rect(x - u, y - u * 4, (W + u * 2) * k, u * 8)
      c.clip()
      fillRR(c, x, y - bh / 2, W, bh, bh / 2, lin(c, x, 0, x + W, 0, ['#93C5FD', '#C4B5FD', '#FDE68A', acc, '#FB7185']))
      c.restore()
      for (let i = 0; i < 5; i++) {
        const kk = m.k(0.3 + i * 0.08, 0.3, E.outBack)
        if (kk > 0) face(c, x + (W * i) / 4, y + u * 5.6, u * 1.8 * clamp(kk, 0, 1.1), (i - 2) / 2, rgba('#FFFFFF', 0.9))
      }
      const target = clamp(m.n('mood', 82) / 100)
      const kf = m.k(0.8, 1.2, E.outBack)
      const pos = target * kf
      const R = m.P ? u * 5.4 : u * 4.6
      const fx = x + W * pos
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 1.6
      face(c, fx, y - R * 1.4, R, pos * 2 - 1, acc)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.beginPath()
      c.moveTo(fx - u * 1.2, y - R * 0.45)
      c.lineTo(fx + u * 1.2, y - R * 0.45)
      c.lineTo(fx, y - bh * 0.3)
      c.closePath()
      c.fillStyle = acc
      c.fill()
      text(c, `${Math.round(pos * 100)}%`, fx, y - R * 2.75, { size: u * 3, weight: 900, fam: 'num', color: '#FFFFFF', a: m.k(0.9, 0.3), shadow: HALO, blur: u })
      text(c, m.s('text2'), z.cx, y + u * 13, { size: m.P ? u * 3.6 : u * 3.1, weight: 700, fam: 'hand', color: '#FFFFFF', a: m.k(1.8, 0.5), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-film-strip',
    name: '胶片条滚动',
    cat: 'vlog',
    sec: 8,
    build: 1,
    note: '一条斜放的 35mm 胶片横穿画面一直往左滚：上下两排齿孔、边缘橙色片基字（FILM 400 ▶ 12A），每格里是一张照片（最多 4 张，循环）。回忆合集 / 照片串烧 / 片头用',
    params: [P.image('img', '照片 1'), P.image('img2', '照片 2'), P.image('img3', '照片 3'), P.image('img4', '照片 4'), P.text('text', '片基字', 'KB FILM 400'), P.num('tilt', '倾斜（度）', -6, -20, 20, 1, '°'), P.accent('#F59E0B')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#F59E0B')
      const fh = m.P ? w * 0.36 : h * 0.34
      const cy = m.P ? h * 0.33 : h * 0.5
      const k = m.k(0, 0.6, E.out3)
      const frameW = fh * 1.18
      const hole = fh * 0.09
      const span = Math.hypot(w, h) * 1.2
      const imgs = [m.s('img'), m.s('img2'), m.s('img3'), m.s('img4')]
      const used = imgs.filter((s) => s.trim()).length || 4
      const off = (m.t * fh * 0.42) % (frameW * used)
      c.save()
      c.translate(w / 2, cy)
      c.rotate((m.n('tilt', -6) * Math.PI) / 180)
      c.globalAlpha = m.A * k
      c.translate((1 - k) * w * 0.5, 0)
      c.shadowColor = 'rgba(0,0,0,0.45)'
      c.shadowBlur = u * 3
      c.fillStyle = '#16120E'
      c.fillRect(-span / 2, -fh / 2, span, fh)
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      const step = hole * 2
      for (let px = -span / 2 - (off % step); px < span / 2; px += step) {
        fillRR(c, px, -fh / 2 + hole * 0.45, hole * 1.1, hole * 0.8, hole * 0.2, 'rgba(240,230,215,0.9)')
        fillRR(c, px, fh / 2 - hole * 1.25, hole * 1.1, hole * 0.8, hole * 0.2, 'rgba(240,230,215,0.9)')
      }
      const n = Math.ceil(span / frameW) + 2
      const start = -span / 2 - (off % frameW) - frameW
      for (let i = 0; i < n; i++) {
        const fx = start + i * frameW
        // 这一格是第几张：跟着胶片一起走（round 防浮点误差把 3 算成 2.9999）
        const idx = ((Math.round((fx + off + span / 2 + frameW) / frameW) % used) + used) % used
        photo(c, imgs[idx] ?? '', fx + fh * 0.05, -fh / 2 + hole * 1.6, frameW - fh * 0.1, fh - hole * 3.2, u * 0.4, 20 + idx * 60)
        c.fillStyle = 'rgba(255,170,90,0.08)'
        c.fillRect(fx + fh * 0.05, -fh / 2 + hole * 1.6, frameW - fh * 0.1, fh - hole * 3.2)
        text(c, `${12 + idx}A`, fx + frameW * 0.5, fh / 2 - hole * 0.25, { size: hole * 0.55, weight: 700, fam: 'mono', color: rgba(acc, 0.9) })
      }
      text(c, `${m.s('text')}  ▶`, -span / 2 + ((m.t * fh * 0.42) % span), -fh / 2 + hole * 0.2, { size: hole * 0.5, weight: 700, fam: 'mono', color: rgba(acc, 0.85), align: 'left' })
      c.restore()
    }
  }),

  motion({
    id: 'vl-torn-label',
    name: '撕纸手账标签',
    cat: 'vlog',
    sec: 5,
    build: 1.6,
    note: '一条毛边撕纸（锯齿边是随机撕出来的）带一点倾斜掉下来，两头各贴一段半透明和纸胶带，纸上手写一句话。手账风 Vlog / 日常碎碎念 / 小标题用',
    params: [P.text('text', '文字', '今天也要好好吃饭呀'), P.color('paperColor', '纸色', '#FFF8E7'), P.accent('#F9A8D4')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F9A8D4')
      const paperC = m.col('paperColor', '#FFF8E7')
      const fs = m.P ? u * 5 : u * 4.4
      const s = m.s('text')
      const W = Math.min(z.W * 0.94, measure(c, s, { size: fs, weight: 700, fam: 'hand' }) + u * 12)
      const H = fs * 2.6
      const cx = z.cx
      const cy = m.P ? z.title : m.h * 0.3
      const k = m.k(0, 0.55, E.outBack)
      if (k <= 0) return
      c.save()
      c.translate(cx, cy - (1 - clamp(k)) * u * 14)
      c.rotate(-0.035 + (1 - clamp(k)) * 0.12)
      const R = rng(211)
      const pts: Pt[] = []
      const n = 40
      for (let i = 0; i <= n; i++) pts.push([-W / 2 + (W * i) / n, -H / 2 + (R() - 0.5) * u * 1.1])
      for (let i = 0; i <= 8; i++) pts.push([W / 2 + (R() - 0.5) * u * 1.2, -H / 2 + (H * i) / 8])
      for (let i = n; i >= 0; i--) pts.push([-W / 2 + (W * i) / n, H / 2 + (R() - 0.5) * u * 1.1])
      for (let i = 8; i >= 0; i--) pts.push([-W / 2 + (R() - 0.5) * u * 1.2, -H / 2 + (H * i) / 8])
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = u * 1.6
      c.shadowOffsetY = u * 0.5
      c.beginPath()
      pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
      c.closePath()
      c.fillStyle = paperC
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      text(c, s, 0, u * 0.2, { size: fs, weight: 700, fam: 'hand', color: '#3F2D20', maxW: W - u * 6 })
      for (const side of [-1, 1]) {
        c.save()
        c.translate(side * (W / 2 - u * 1.5), -H / 2 + u * 0.5)
        c.rotate(side * 0.6)
        const tw = u * 9
        const th = u * 3.2
        c.fillStyle = rgba(acc, 0.72)
        c.fillRect(-tw / 2, -th / 2, tw, th)
        c.fillStyle = 'rgba(255,255,255,0.35)'
        for (let i = 0; i < 4; i++) c.fillRect(-tw / 2 + i * tw * 0.27, -th / 2, tw * 0.1, th)
        c.restore()
      }
      c.restore()
    }
  }),

  motion({
    id: 'vl-location-sticker',
    name: '定位贴纸',
    cat: 'vlog',
    sec: 5,
    build: 1.2,
    note: '社交平台风格的定位贴纸：白色圆角胶囊，左边渐变圆标里一颗定位针，地名用紫→橙渐变字，弹出时转一下再轻轻晃。探店 / 打卡 / 交代在哪里拍的',
    params: [P.text('text', '地点', '某某咖啡 · 武康路'), P.num('tx', '横向位置', 0.5, 0, 1, 0.005), P.num('ty', '纵向位置', 0.3, 0, 1, 0.005), P.accent('#F97316'), P.color('color2', '渐变起点', '#8B5CF6')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#F97316')
      const c2 = m.col('color2', '#8B5CF6')
      const fs = m.P ? u * 4.8 : u * 4
      const s = m.s('text')
      const tw = Math.min(w * 0.8, measure(c, s, { size: fs, weight: 900 }))
      const H = fs * 2.4
      const W = tw + H + u * 3
      const cx = m.n('tx', 0.5) * w
      const cy = m.n('ty', 0.3) * h
      const k = m.k(0, 0.45, E.outBack2)
      if (k <= 0) return
      const wig = Math.sin(m.t * 3) * 0.03 * clamp(m.T - 0.5)
      c.save()
      c.translate(cx, cy)
      c.rotate((1 - clamp(k)) * -0.5 + wig - 0.03)
      c.scale(clamp(k, 0, 1.12), clamp(k, 0, 1.12))
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = u * 2
      c.shadowOffsetY = u * 0.6
      fillRR(c, -W / 2, -H / 2, W, H, H * 0.3, '#FFFFFF')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      c.shadowOffsetY = 0
      const ix = -W / 2 + H / 2 + u * 0.4
      c.fillStyle = lin(c, ix - H * 0.36, -H * 0.36, ix + H * 0.36, H * 0.36, [c2, acc])
      circle(c, ix, 0, H * 0.36)
      c.fill()
      icon(c, 'map-pin', ix, 0, H * 0.46, '#FFFFFF', { fill: true })
      const gx = ix + H * 0.5
      text(c, s, gx, u * 0.15, { size: fs, weight: 900, color: lin(c, gx, 0, gx + tw, 0, [c2, acc]), align: 'left', maxW: tw })
      c.restore()
    }
  }),

  motion({
    id: 'vl-music-player',
    name: '迷你音乐播放器',
    cat: 'vlog',
    sec: 8,
    build: 1.2,
    note: '一张小播放器卡：左边唱片封面（可换图）慢慢转，歌名 / 歌手，进度条和时间跟着走，右边一排音浪柱在跳，下面上一首 / 暂停 / 下一首。给 Vlog 配乐标注「正在听」用',
    params: [P.text('text', '歌名', '晴天'), P.text('text2', '歌手', '周杰伦'), P.text('dur', '总时长', '4:29'), P.text('start', '起始进度', '1:12'), P.image('img', '封面'), P.accent('#1DB954')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#1DB954')
      const W = m.P ? z.W * 0.9 : m.w * 0.36
      const H = W * 0.36
      const x = m.P ? z.cx - W / 2 : z.L
      const y = m.P ? z.low - H / 2 : m.h * 0.78 - H
      const k = m.k(0, 0.5, E.out4)
      m.alpha(k)
      c.save()
      c.translate(0, (1 - k) * u * 8)
      glass(c, x, y, W, H, u * 2, { a: 0.85 })
      const R = H * 0.36
      const ax = x + u * 2 + R
      const ay = y + H / 2
      c.save()
      c.translate(ax, ay)
      c.rotate(m.t * 0.8)
      dot(c, 0, 0, R, '#111111')
      for (let i = 1; i < 4; i++) {
        c.strokeStyle = 'rgba(255,255,255,0.08)'
        c.lineWidth = Math.max(1, u * 0.12)
        circle(c, 0, 0, R * (0.55 + i * 0.13))
        c.stroke()
      }
      if (m.s('img').trim()) photoCircle(c, m.s('img'), 0, 0, R * 0.52, 140)
      else {
        c.fillStyle = lin(c, -R, -R, R, R, [acc, shade(acc, -0.5)])
        circle(c, 0, 0, R * 0.52)
        c.fill()
        icon(c, 'music', 0, 0, R * 0.5, '#FFFFFF', { lw: 2 })
      }
      dot(c, 0, 0, R * 0.08, '#E5E7EB')
      c.restore()
      const tx = ax + R + u * 2.4
      const right = x + W - u * 2.4
      text(c, m.s('text'), tx, y + H * 0.26, { size: H * 0.17, weight: 900, color: '#FFFFFF', align: 'left', maxW: right - tx - u * 12 })
      text(c, m.s('text2'), tx, y + H * 0.45, { size: H * 0.11, weight: 600, color: 'rgba(225,232,242,0.72)', align: 'left', maxW: right - tx - u * 12 })
      const toSec = (s: string): number => {
        const [a, b] = s.split(/[:：]/).map((v) => Number(v) || 0)
        return a * 60 + b
      }
      const total = Math.max(1, toSec(m.s('dur', '4:29')))
      const cur = Math.min(total, toSec(m.s('start', '1:12')) + m.t)
      const py = y + H * 0.66
      fillRR(c, tx, py - u * 0.3, right - tx, u * 0.6, u * 0.3, 'rgba(255,255,255,0.2)')
      fillRR(c, tx, py - u * 0.3, (right - tx) * (cur / total), u * 0.6, u * 0.3, acc)
      dot(c, tx + (right - tx) * (cur / total), py, u * 0.9, '#FFFFFF')
      const fmt = (v: number): string => `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`
      text(c, fmt(cur), tx, py + u * 2, { size: H * 0.08, weight: 600, fam: 'num', color: 'rgba(225,232,242,0.7)', align: 'left' })
      text(c, fmt(total), right, py + u * 2, { size: H * 0.08, weight: 600, fam: 'num', color: 'rgba(225,232,242,0.7)', align: 'right' })
      const cyc = y + H * 0.86
      const midX = (tx + right) / 2
      icon(c, 'player-skip-forward', midX - H * 0.32, cyc, H * 0.14, '#FFFFFF', { fill: true, rot: Math.PI })
      dot(c, midX, cyc, H * 0.1, '#FFFFFF')
      icon(c, 'player-pause', midX, cyc, H * 0.11, '#111111', { fill: true })
      icon(c, 'player-skip-forward', midX + H * 0.32, cyc, H * 0.14, '#FFFFFF', { fill: true })
      for (let i = 0; i < 6; i++) {
        const tick = Math.floor(m.t * 10)
        const hv = 0.25 + 0.75 * Math.abs(Math.sin(m.t * (3 + i * 0.7) + i)) * (0.6 + 0.4 * hash(tick + i, 5))
        const bh = H * 0.3 * hv
        fillRR(c, right - u * 11 + i * u * 1.8, y + H * 0.36 - bh, u * 1.1, bh, u * 0.4, acc)
      }
      c.restore()
      m.alpha(1)
    }
  }),

  motion({
    id: 'vl-footsteps',
    name: '脚印步数',
    cat: 'vlog',
    sec: 6,
    build: 3,
    note: '一串左右交替的鞋印沿着 S 形小路从下往上一步步出现（走过的慢慢变淡），走完后弹出步数胶囊并滚动计数。City Walk / 徒步 / 今日运动量用',
    params: [P.num('steps', '步数', 12486, 0, 999999, 1), P.text('text2', '补充', '8.6 km · 消耗 420 kcal'), P.accent('#34D399')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#34D399')
      const n = 10
      const y0 = m.P ? h * 0.66 : h * 0.86
      const y1 = m.P ? h * 0.2 : h * 0.18
      const cx = m.P ? w * 0.5 : w * 0.72
      const amp = m.P ? w * 0.14 : w * 0.07
      const s = m.P ? u * 1.55 : u * 1.3
      for (let i = 0; i < n; i++) {
        const t0 = 0.2 + i * 0.2
        const kk = m.k(t0, 0.2, E.out2)
        if (kk <= 0) continue
        const t = i / (n - 1)
        const py = lerp(y0, y1, t)
        const px = cx + Math.sin(t * Math.PI * 1.6) * amp
        // 行进方向（往上走）：鞋尖朝前，左右脚分在路线两侧
        const th = Math.atan2(y1 - y0, Math.cos(t * Math.PI * 1.6) * amp * Math.PI * 1.6)
        const side = i % 2 ? 1 : -1
        const fade = 1 - clamp((m.T - t0 - 1.6) / 1.2) * 0.55
        c.save()
        c.translate(px + Math.cos(th + Math.PI / 2) * side * s * 2.3, py + Math.sin(th + Math.PI / 2) * side * s * 2.3)
        c.rotate(th + Math.PI / 2 + side * 0.08)
        c.scale(side, 1)
        c.globalAlpha = m.A * kk * fade * 0.88
        c.fillStyle = '#FFFFFF'
        // 鞋底：宽脚掌 → 窄足弓 → 圆脚跟（外侧略鼓），再画三道防滑纹
        c.beginPath()
        c.moveTo(-s * 0.2, -s * 3.2)
        c.bezierCurveTo(s * 1.25, -s * 3.2, s * 1.45, -s * 1.2, s * 0.9, s * 0.4)
        c.bezierCurveTo(s * 0.7, s * 1.1, s * 1.0, s * 1.6, s * 0.95, s * 2.4)
        c.bezierCurveTo(s * 0.9, s * 3.4, -s * 0.9, s * 3.4, -s * 0.85, s * 2.4)
        c.bezierCurveTo(-s * 0.8, s * 1.4, -s * 0.55, s * 0.6, -s * 0.85, -s * 0.6)
        c.bezierCurveTo(-s * 1.2, -s * 2.2, -s * 1.0, -s * 3.2, -s * 0.2, -s * 3.2)
        c.closePath()
        c.fill()
        c.strokeStyle = 'rgba(0,0,0,0.18)'
        c.lineWidth = Math.max(1, s * 0.22)
        for (let j = 0; j < 3; j++) line(c, -s * 0.7, -s * (2.4 - j * 0.8), s * 0.8, -s * (2.6 - j * 0.8), 'rgba(0,0,0,0.16)', Math.max(1, s * 0.22))
        line(c, -s * 0.6, s * 2.2, s * 0.6, s * 2.1, 'rgba(0,0,0,0.16)', Math.max(1, s * 0.22))
        c.restore()
      }
      const kp = m.k(0.2 + n * 0.2 + 0.1, 0.5, E.outBack)
      if (kp <= 0) return
      const steps = Math.round(m.n('steps', 12486) * m.k(0.2 + n * 0.2 + 0.1, 1.0, E.out3))
      const s1 = `${steps.toLocaleString('en-US')} 步`
      const fs = m.P ? u * 5 : u * 4.2
      const pw = measure(c, s1, { size: fs, weight: 900, fam: 'num' }) + fs * 3.4
      const py = m.P ? z.low + u * 2 : h * 0.5
      const px = m.P ? z.cx : z.L + pw / 2
      c.save()
      c.translate(px, py)
      c.scale(clamp(kp, 0, 1.1), clamp(kp, 0, 1.1))
      fillRR(c, -pw / 2, -fs * 1.1, pw, fs * 2.2, fs * 1.1, acc)
      icon(c, 'walk', -pw / 2 + fs * 1.3, 0, fs * 1.2, onColor(acc), { lw: 2.4 })
      text(c, s1, fs * 0.6, u * 0.1, { size: fs, weight: 900, fam: 'num', color: onColor(acc) })
      c.restore()
      text(c, m.s('text2'), px, py + fs * 2, { size: m.P ? u * 3.2 : u * 2.8, weight: 700, color: '#FFFFFF', a: clamp(kp), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-hours-later',
    name: '几小时后',
    cat: 'vlog',
    sec: 3,
    build: 1.6,
    note: '整屏插卡：画面压暗，一只挂钟的指针飞快地转好几圈，旁边快进箭头闪，中间卡通描边大字「三小时后……」。跳过一段时间 / 制作过程省略 / 搞笑转场用',
    params: [P.text('text', '大字', '三小时后……'), P.num('dim', '压暗程度', 0.6, 0, 0.95, 0.01), P.accent('#FFD60A')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FFD60A')
      const kd = m.k(0, 0.3, E.out2)
      c.fillStyle = `rgba(8,10,20,${(m.n('dim', 0.6) * kd).toFixed(3)})`
      c.fillRect(0, 0, w, h)
      const R = m.P ? u * 12 : u * 11
      const cx = w / 2
      const cy = m.P ? h * 0.36 : h * 0.36
      const k = m.k(0.05, 0.45, E.outBack)
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
      dot(c, 0, 0, R * 1.08, acc)
      dot(c, 0, 0, R, '#FFFFFF')
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU
        line(c, Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86, Math.cos(a) * R * 0.72, Math.sin(a) * R * 0.72, '#111827', u * (i % 3 ? 0.25 : 0.55))
      }
      const spin = m.k(0.2, 2.2, E.io3) * TAU * 3
      c.lineCap = 'round'
      line(c, 0, 0, Math.cos(spin * 12 - Math.PI / 2) * R * 0.7, Math.sin(spin * 12 - Math.PI / 2) * R * 0.7, '#111827', R * 0.05)
      line(c, 0, 0, Math.cos(spin - Math.PI / 2) * R * 0.45, Math.sin(spin - Math.PI / 2) * R * 0.45, '#111827', R * 0.08)
      c.lineCap = 'butt'
      dot(c, 0, 0, R * 0.08, '#EF4444')
      c.restore()
      const on = fract(m.t * 2.2) < 0.6
      for (let i = 0; i < 2; i++) {
        const fx = cx + R * 1.6 + i * u * 3.6
        c.beginPath()
        c.moveTo(fx, cy - u * 3)
        c.lineTo(fx + u * 3.2, cy)
        c.lineTo(fx, cy + u * 3)
        c.closePath()
        c.fillStyle = on ? acc : rgba(acc, 0.35)
        c.fill()
      }
      const kt = m.k(0.35, 0.5, E.outBack2)
      c.save()
      c.translate(cx, cy + R * 1.08 + (m.P ? u * 12 : u * 10))
      c.rotate(-0.04)
      c.scale(clamp(kt, 0, 1.12), clamp(kt, 0, 1.12))
      text(c, m.s('text'), 0, 0, { size: m.P ? u * 9.5 : u * 8.4, weight: 900, fam: 'round', color: acc, stroke: '#1E3A8A', sw: u * 1.6, maxW: w * 0.9, shadow: 'rgba(0,0,0,0.5)', blur: u * 2 })
      c.restore()
    }
  }),

  motion({
    id: 'vl-neon-sign',
    name: '霓虹灯牌',
    cat: 'vlog',
    sec: 6,
    build: 1.6,
    note: '一块挂在墙上的霓虹灯牌：灯管先「滋啦」闪几下才点亮（有一个字会一直轻微接触不良），手写体字带粉色外发光，四周一圈蓝色灯管边框。咖啡店 / 夜晚 / 氛围感 Vlog 用',
    params: [P.text('text', '灯牌字', 'Good Vibes'), P.text('text2', '小字（可空）', 'only'), P.accent('#FF4FD8'), P.color('frameColor', '边框灯管', '#38BDF8')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF4FD8')
      const fc = m.col('frameColor', '#38BDF8')
      const s = m.s('text')
      const fs = m.P ? u * 11 : u * 9.5
      const tw = Math.min(z.W * 0.86, measure(c, s, { size: fs, weight: 700, fam: 'script' }))
      const W = tw + u * 12
      const H = fs * (m.s('text2') ? 2.3 : 1.8)
      const cx = z.cx
      const cy = m.P ? z.title + u * 4 : m.h * 0.34
      const on = (t: number, seed: number): number => {
        if (t < 0.25) return 0
        if (t < 0.9) return hash(Math.floor(t * 20), seed) > 0.55 ? 1 : 0.15
        return 1
      }
      const kf = on(m.T, 3)
      m.alpha(0.9)
      fillRR(c, cx - W / 2 - u * 2, cy - H / 2 - u * 2, W + u * 4, H + u * 4, u * 2, 'rgba(15,10,25,0.55)')
      c.save()
      c.globalAlpha = m.A * (0.15 + 0.85 * kf)
      c.shadowColor = fc
      c.shadowBlur = u * 3 * kf
      c.strokeStyle = shade(fc, 0.5)
      c.lineWidth = u * 0.7
      c.beginPath()
      c.roundRect(cx - W / 2, cy - H / 2, W, H, u * 4)
      c.stroke()
      c.restore()
      const list = Array.from(s)
      const n = list.length
      const bad = Math.min(n - 1, 2)
      const kt = on(m.T - 0.2, 7)
      const flick = (i: number): number => (i === bad && m.T > 1.2 ? (hash(Math.floor(m.t * 14), 11) > 0.88 ? 0.25 : 1) : 1)
      c.save()
      c.shadowColor = acc
      c.shadowBlur = u * 4 * kt
      const y = cy - (m.s('text2') ? fs * 0.22 : 0)
      // 太长时整体缩字号（逐字画，才能让其中一个字单独接触不良）
      const fsz = fs * Math.min(1, tw / Math.max(1, measure(c, s, { size: fs, weight: 700, fam: 'script' })))
      let px = cx - tw / 2
      for (let i = 0; i < n; i++) {
        const cw = measure(c, list[i], { size: fsz, weight: 700, fam: 'script' })
        const a = (0.12 + 0.88 * kt) * flick(i)
        text(c, list[i], px + cw / 2, y, { size: fsz, weight: 700, fam: 'script', color: a > 0.5 ? '#FFE4F7' : shade(acc, -0.3), a })
        px += cw
      }
      const sub = m.s('text2')
      if (sub) text(c, sub, cx + tw * 0.28, cy + fs * 0.62, { size: fs * 0.42, weight: 700, fam: 'script', color: '#E0F2FE', a: 0.15 + 0.85 * on(m.T - 0.45, 13), shadow: fc, blur: u * 3 })
      c.restore()
    }
  }),

  motion({
    id: 'vl-double-tap',
    name: '双击爱心',
    cat: 'vlog',
    sec: 3,
    build: 1.4,
    note: '画面中间「啵」地弹出一颗大红心（先放大过头再回弹），同时一圈冲击环和六颗小心飞散出去，最后大心往上飘着消失。可爱瞬间 / 「这里好喜欢」/ 求点赞用',
    params: [P.text('text', '小字（可空）', '双击喜欢'), P.num('tx', '横向位置', 0.5, 0, 1, 0.005), P.num('ty', '纵向位置', 0.42, 0, 1, 0.005), P.accent('#FF2D55')],
    exitMode: 'self',
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FF2D55')
      const cx = m.n('tx', 0.5) * w
      const cy = m.n('ty', 0.42) * h
      const S = m.P ? u * 22 : u * 18
      const pop = m.k(0, 0.42, E.outBack2)
      // 大心一直停着（轻轻呼吸），片段最后 0.8 秒才往上飘走：片段拉多长就停多久
      const up = E.in2(clamp((m.t - (m.D - 0.85)) / 0.8))
      const a = 1 - up
      if (a <= 0) return
      const ring = clamp(m.T / 0.6)
      if (ring < 1) {
        c.strokeStyle = rgba(acc, (1 - ring) * 0.8)
        c.lineWidth = u * 1.2 * (1 - ring)
        circle(c, cx, cy, S * (0.4 + ring * 0.9))
        c.stroke()
      }
      for (let i = 0; i < 6; i++) {
        const t = clamp((m.T - 0.08) / 0.8)
        if (t <= 0 || t >= 1) continue
        const ang = -Math.PI / 2 + (i - 2.5) * 0.55
        const d = S * (0.5 + E.out3(t) * 0.9)
        c.save()
        c.globalAlpha = m.A * (1 - t)
        c.translate(cx + Math.cos(ang) * d, cy + Math.sin(ang) * d)
        c.rotate(ang + Math.PI / 2)
        heart(c, 0, 0, S * 0.18 * (1 - t * 0.4))
        c.fillStyle = i % 2 ? '#FFFFFF' : acc
        c.fill()
        c.restore()
      }
      const breath = 1 + 0.035 * Math.sin(Math.max(0, m.t - 0.5) * 5)
      c.save()
      c.globalAlpha = m.A * a
      c.translate(cx, cy - up * S * 0.9)
      c.scale(pop * breath * (1 + up * 0.15), pop * breath * (1 + up * 0.15))
      c.rotate(-0.12 + Math.sin(clamp(m.T / 0.5) * Math.PI) * 0.1)
      c.shadowColor = rgba(acc, 0.6)
      c.shadowBlur = u * 3
      heart(c, 0, 0, S)
      c.fillStyle = lin(c, 0, -S * 0.5, 0, S * 0.5, [shade(acc, 0.25), acc])
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.beginPath()
      c.ellipse(-S * 0.22, -S * 0.2, S * 0.1, S * 0.06, -0.6, 0, TAU)
      c.fillStyle = 'rgba(255,255,255,0.6)'
      c.fill()
      c.restore()
      const lab = m.s('text')
      if (lab) text(c, lab, cx, cy + S * 0.75, { size: m.P ? u * 3.6 : u * 3.1, weight: 900, color: '#FFFFFF', a: m.k(0.3, 0.3) * a, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-thought-bubble',
    name: '内心 OS 气泡',
    cat: 'vlog',
    sec: 5,
    build: 1.6,
    note: '一朵棉花云形状的思考气泡（三个小圆点从人物头顶冒上来连到气泡），气泡轻轻呼吸，里面手写字「内心 OS」。吐槽 / 内心独白 / 「其实我心里在想」用。「起点」对准人物头顶',
    params: [P.text('tag', '标签', '内心 OS'), P.text('text', '内容', '说好的早睡，怎么又两点了……'), P.num('tx', '起点（横）', 0.38, 0, 1, 0.005), P.num('ty', '起点（竖）', 0.3, 0, 1, 0.005), P.accent('#A78BFA')],
    draw(m) {
      const { c, u, w, h } = m
      const z = zone(m)
      const acc = m.col('accent', '#A78BFA')
      const sx = m.n('tx', 0.38) * w
      const sy = m.n('ty', 0.3) * h
      const fs = m.P ? u * 3.8 : u * 3.2
      const W = m.P ? z.W * 0.78 : m.w * 0.36
      const lines = Math.min(3, Math.ceil(measure(c, m.s('text'), { size: fs, weight: 700, fam: 'hand' }) / (W * 0.72)) || 1)
      const H = fs * (2.6 + lines * 1.4)
      const bx = clamp(sx + (sx < w / 2 ? W * 0.32 : -W * 0.32), z.L + W / 2, z.R - W / 2)
      const by = Math.max(m.P ? h * 0.13 : h * 0.06, sy - u * 14) + H / 2 - H
      const cyb = Math.max((m.P ? h * 0.13 : h * 0.06) + H / 2, by)
      for (let i = 0; i < 3; i++) {
        const kd = m.k(i * 0.12, 0.25, E.outBack)
        if (kd <= 0) continue
        const t = (i + 1) / 4
        dot(c, lerp(sx, bx, t * 0.7), lerp(sy, cyb + H * 0.4, t), u * (0.9 + i * 0.6) * clamp(kd, 0, 1.15), '#FFFFFF')
      }
      const k = m.k(0.35, 0.5, E.outBack)
      if (k <= 0) return
      const br = 1 + Math.sin(m.t * 2.4) * 0.015
      c.save()
      c.translate(bx, cyb)
      c.scale(clamp(k, 0, 1.08) * br, clamp(k, 0, 1.08) * br)
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = u * 2
      c.fillStyle = '#FFFFFF'
      c.beginPath()
      const puffs = 9
      for (let i = 0; i < puffs; i++) {
        const a = (i / puffs) * TAU
        const px = Math.cos(a) * W * 0.42
        const py = Math.sin(a) * H * 0.38
        const r = Math.min(W, H) * (0.24 + 0.05 * Math.sin(i * 2.3))
        c.moveTo(px + r, py)
        c.arc(px, py, r, 0, TAU)
      }
      c.moveTo(W * 0.4, 0)
      c.ellipse(0, 0, W * 0.42, H * 0.4, 0, 0, TAU)
      c.fill()
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      const tag = m.s('tag')
      text(c, tag, 0, -H * 0.24, { size: fs * 0.78, weight: 900, color: acc })
      para(c, m.s('text'), 0, -H * 0.24 + fs * 1.5, { size: fs, weight: 700, fam: 'hand', color: '#2E2A3A', align: 'center', maxW: W * 0.74, lines: 3, lh: 1.4 })
      c.restore()
    }
  }),

  motion({
    id: 'vl-unboxing',
    name: '开箱',
    cat: 'vlog',
    sec: 5,
    build: 2.2,
    note: '一只牛皮纸快递箱先抖两下，四片箱盖向外翻开，箱子里冒出一束光和亮晶晶的星星，上方大字「开箱！」+ 这次开的是什么。网购开箱 / 好物分享 / 拆快递用',
    params: [P.text('text', '大字', '开箱！'), P.text('text2', '开的是', '期待了一个月的新相机'), P.accent('#FDE68A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE68A')
      const W = m.P ? u * 40 : u * 34
      const H = W * 0.62
      const cx = z.cx
      const base = m.P ? z.mid + u * 6 : z.low
      const k = m.k(0, 0.45, E.outBack)
      const shake = m.T < 0.9 ? Math.sin(m.T * 40) * u * 0.6 * clamp((m.T - 0.4) / 0.2) : 0
      const open = m.k(0.9, 0.6, E.outBack)
      if (open > 0) {
        c.save()
        c.globalAlpha = m.A * clamp(open) * 0.65
        rays(c, cx, base - H, W * 0.1, W * 1.3, 14, m.t * 0.3, lin(c, cx - W, 0, cx + W, 0, [rgba(acc, 0), rgba(acc, 0.7), rgba(acc, 0)]), 0.45)
        c.restore()
        glow(c, cx, base - H, W * 0.8, acc, 0.6 * clamp(open))
        for (let i = 0; i < 8; i++) {
          const f = fract(m.t * 0.6 + i / 8)
          sparkle(c, cx + Math.sin(i * 2.7) * W * 0.5, base - H - f * W * 0.9, u * 1.6 * bell(f), '#FFFFFF', bell(f) * clamp(open))
        }
      }
      c.save()
      c.translate(cx + shake, base)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      const kraft = '#C8955E'
      const op = clamp(open)
      // 略带俯视：箱口是一个前宽后窄的梯形（前沿 = 箱体上沿，后沿往里收、往上抬）
      const FL: Pt = [-W / 2, -H]
      const FR: Pt = [W / 2, -H]
      const BL: Pt = [-W / 2 + W * 0.07, -H - H * 0.16]
      const BR: Pt = [W / 2 - W * 0.07, -H - H * 0.16]
      const quad = (p: Pt[], fill: string | CanvasGradient): void => {
        c.beginPath()
        p.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])))
        c.closePath()
        c.fillStyle = fill
        c.fill()
      }
      // 后片：往后上方翻起（在箱体后面）
      quad([BL, BR, [BR[0], BR[1] - H * 0.5 * op], [BL[0], BL[1] - H * 0.5 * op]], shade(kraft, -0.25))
      // 两侧的片：以侧沿为轴往外翻，打开后斜挂在箱子两边
      for (const side of [-1, 1]) {
        const F = side < 0 ? FL : FR
        const Bk = side < 0 ? BL : BR
        // 合着时平盖在箱口上（左片朝右、右片朝左），往上翻过竖直，最后斜着垂向外下方
        const ang = side < 0 ? lerp(0, -Math.PI - 0.45, E.out3(op)) : lerp(Math.PI, Math.PI * 2 + 0.45, E.out3(op))
        const L = W * 0.46
        const vx = Math.cos(ang) * L
        const vy = Math.sin(ang) * L * 0.62
        quad([F, Bk, [Bk[0] + vx, Bk[1] + vy], [F[0] + vx, F[1] + vy]], op > 0.5 ? shade(kraft, -0.05) : shade(kraft, 0.08))
      }
      // 箱口里面是暗的
      if (op > 0.05) quad([FL, FR, BR, BL], rgba('#3B2410', 0.9 * op))
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 3
      fillRR(c, -W / 2, -H, W, H, u * 0.6, lin(c, 0, -H, 0, 0, [kraft, shade(kraft, -0.18)]))
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      fillRR(c, -W * 0.08, -H, W * 0.16, H, 0, 'rgba(255,240,200,0.35)')
      // 前片：往前翻下来，搭在箱体正面上
      quad([FL, FR, [FR[0] - W * 0.03, FR[1] + H * 0.34 * op], [FL[0] + W * 0.03, FL[1] + H * 0.34 * op]], shade(kraft, 0.12))
      for (let i = 0; i < 3; i++) line(c, -W * 0.36 + i * u * 2, -H * 0.28, -W * 0.36 + i * u * 2 + u * 1.2, -H * 0.18, '#5B3A1A', u * 0.35)
      text(c, 'FRAGILE', W * 0.26, -H * 0.24, { size: H * 0.1, weight: 900, fam: 'impact', color: '#9A2A1E', a: 0.85 })
      c.restore()
      const kt = m.k(1.1, 0.45, E.outBack2)
      c.save()
      c.translate(cx, base - H - W * 0.62)
      c.rotate(-0.05)
      c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
      text(c, m.s('text'), 0, 0, { size: m.P ? u * 9 : u * 7.6, weight: 900, fam: 'round', color: '#FFFFFF', stroke: '#7C2D12', sw: u * 1.2, shadow: HALO, blur: u * 1.5, maxW: z.W })
      c.restore()
      text(c, m.s('text2'), cx, base + u * 5, { size: m.P ? u * 3.6 : u * 3.1, weight: 800, color: '#FFFFFF', a: m.k(1.4, 0.4), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-kitchen-timer',
    name: '厨房计时器',
    cat: 'vlog',
    sec: 5,
    build: 3.2,
    note: '番茄造型的厨房计时器：刻度盘随时间往回转到 0，叶子轻轻晃，归零那一下整个计时器抖起来、冒出「叮！」气泡，旁边写正在做什么。做饭 / 烘焙 / 等待时间用',
    params: [P.num('min', '计时（分钟）', 10, 1, 60, 1), P.text('text', '在做什么', '焖 10 分钟'), P.text('ding', '响铃字', '叮！'), P.accent('#EF4444')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#EF4444')
      const R = m.P ? u * 12 : u * 10.5
      const cx = m.P ? z.cx : z.L + R + u * 6
      const cy = m.P ? z.title + u * 4 : z.mid
      const k = m.k(0, 0.5, E.outBack)
      const run = m.k(0.4, 2.4, E.lin)
      const ring = m.T > 2.8 ? Math.sin(m.T * 46) * 0.08 * Math.exp(-(m.T - 2.8) * 2) : 0
      c.save()
      c.translate(cx, cy)
      c.rotate(ring)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      c.shadowColor = 'rgba(0,0,0,0.4)'
      c.shadowBlur = u * 3
      c.fillStyle = radial(c, -R * 0.35, -R * 0.35, 0, R * 1.2, [shade(acc, 0.35), acc, shade(acc, -0.35)])
      c.beginPath()
      c.ellipse(0, 0, R * 1.08, R, 0, 0, TAU)
      c.fill()
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
      c.save()
      c.translate(0, -R * 0.95)
      c.rotate(Math.sin(m.t * 3) * 0.08)
      for (let i = 0; i < 5; i++) {
        c.save()
        c.rotate((i - 2) * 0.55)
        c.beginPath()
        c.ellipse(0, -R * 0.12, R * 0.08, R * 0.22, 0, 0, TAU)
        c.fillStyle = '#16A34A'
        c.fill()
        c.restore()
      }
      fillRR(c, -R * 0.05, -R * 0.4, R * 0.1, R * 0.3, R * 0.05, '#15803D')
      c.restore()
      const mins = Math.max(1, Math.round(m.n('min', 10)))
      const left = mins * (1 - run)
      c.save()
      c.rotate(-(left / 60) * TAU)
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * TAU - Math.PI / 2
        const major = i % 5 === 0
        line(c, Math.cos(a) * R * 0.84, Math.sin(a) * R * 0.84, Math.cos(a) * R * (major ? 0.7 : 0.77), Math.sin(a) * R * (major ? 0.7 : 0.77), '#FFF1F2', Math.max(1, u * (major ? 0.35 : 0.15)))
        if (major) text(c, String(i), Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, { size: R * 0.12, weight: 800, fam: 'num', color: '#FFF1F2' })
      }
      c.restore()
      c.beginPath()
      c.moveTo(0, -R * 0.98)
      c.lineTo(-R * 0.07, -R * 0.84)
      c.lineTo(R * 0.07, -R * 0.84)
      c.closePath()
      c.fillStyle = '#FFFFFF'
      c.fill()
      const mm = Math.floor(left)
      const ss = Math.floor((left - mm) * 60)
      text(c, `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, 0, R * 0.06, { size: R * 0.3, weight: 900, fam: 'num', color: '#FFFFFF', shadow: 'rgba(0,0,0,0.3)', blur: u })
      c.restore()
      const kd = m.k(2.85, 0.35, E.outBack2)
      if (kd > 0) {
        const ds = m.P ? u * 5 : u * 4.4
        const dw = measure(c, m.s('ding'), { size: ds, weight: 900 }) + u * 4
        c.save()
        c.translate(cx + R * 0.9, cy - R * 1.05)
        c.rotate(0.12)
        c.scale(clamp(kd, 0, 1.12), clamp(kd, 0, 1.12))
        fillRR(c, -dw / 2, -ds, dw, ds * 2, ds * 0.6, '#FFFFFF')
        c.beginPath()
        c.moveTo(-dw * 0.25, ds * 0.9)
        c.lineTo(-dw * 0.4, ds * 1.6)
        c.lineTo(-dw * 0.05, ds * 0.9)
        c.closePath()
        c.fill()
        text(c, m.s('ding'), 0, u * 0.1, { size: ds, weight: 900, color: acc })
        c.restore()
      }
      const tx = m.P ? z.cx : cx + R * 1.1 + u * 6
      const ty = m.P ? cy + R + u * 8 : cy
      text(c, m.s('text'), tx, ty, { size: m.P ? u * 5.4 : u * 4.6, weight: 900, fam: 'round', color: '#FFFFFF', align: m.P ? 'center' : 'left', a: m.k(0.5, 0.4), maxW: m.P ? z.W : z.R - tx, shadow: HALO, blur: u * 1.2 })
    }
  }),

  motion({
    id: 'vl-good-night',
    name: '晚安月亮',
    cat: 'vlog',
    sec: 6,
    build: 2,
    note: '一弯月牙带柔光升起来，周围小星星一闪一闪，三个「Z」从月亮边慢慢飘上去，下面「晚安」+ 入睡时间和一句话。睡前 / 夜晚 Vlog 结尾用',
    params: [P.text('text', '大字', '晚安'), P.text('text2', '小字', '23:40 · 今天也辛苦啦'), P.accent('#FDE68A')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FDE68A')
      const R = m.P ? u * 11 : u * 10
      const cx = z.cx - R * 0.3
      const k = m.k(0, 0.9, E.out3)
      const cy = (m.P ? z.title + u * 2 : m.h * 0.3) + (1 - k) * u * 12
      glow(c, cx, cy, R * 2.6, acc, 0.35 * k)
      c.save()
      c.globalAlpha = m.A * k
      c.beginPath()
      c.arc(cx, cy, R, 0, TAU)
      c.arc(cx + R * 0.45, cy - R * 0.28, R * 0.86, 0, TAU, true)
      c.fillStyle = radial(c, cx - R * 0.4, cy, 0, R * 1.2, ['#FFFBEB', acc])
      c.fill('evenodd')
      c.restore()
      for (let i = 0; i < 9; i++) {
        const f = fract(m.t * (0.35 + hash(i, 4) * 0.4) + hash(i, 5))
        const sx = z.cx + (hash(i, 6) - 0.5) * z.W * 0.9
        const sy = cy + (hash(i, 7) - 0.6) * R * 3.2
        const a = 0.25 + 0.75 * bell(f)
        c.save()
        c.globalAlpha = m.A * k * a
        star(c, sx, sy, u * (0.8 + hash(i, 8) * 0.9), u * 0.35, 4)
        c.fillStyle = '#FFFFFF'
        c.fill()
        c.restore()
      }
      for (let i = 0; i < 3; i++) {
        const f = fract(m.t * 0.35 + i / 3)
        const zx = cx + R * 1.1 + f * R * 0.9 + Math.sin(f * 5 + i) * u
        const zy = cy - R * 0.4 - f * R * 1.6
        text(c, 'Z', zx, zy, { size: u * (2.4 + f * 2.2), weight: 900, fam: 'round', color: '#FFFFFF', a: bell(f) * k, italic: true, shadow: HALO, blur: u })
      }
      text(c, m.s('text'), z.cx, cy + R * 1.6, { size: m.P ? u * 9 : u * 7.6, weight: 900, fam: 'round', color: '#FFFFFF', a: m.k(0.9, 0.6), maxW: z.W, shadow: 'rgba(30,30,80,0.7)', blur: u * 2 })
      text(c, m.s('text2'), z.cx, cy + R * 1.6 + (m.P ? u * 7.5 : u * 6.4), { size: m.P ? u * 3.4 : u * 2.9, weight: 700, color: acc, a: m.k(1.2, 0.6), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-workout',
    name: '运动心率卡',
    cat: 'vlog',
    sec: 7,
    build: 1.6,
    note: '运动记录卡：爱心图标按心率节奏跳，心电图曲线一直往左滚动，右边实时心率数字，下面时长 / 消耗 / 距离三格数据滚上去。健身 / 跑步 / 运动打卡 Vlog 用',
    params: [P.text('text', '运动项目', '晨跑 · 滨江步道'), P.num('bpm', '心率', 148, 40, 220, 1), P.text('d1', '数据 1（名称|数值）', '时长|42:18'), P.text('d2', '数据 2', '消耗|386 kcal'), P.text('d3', '数据 3', '距离|6.2 km'), P.accent('#FF375F')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF375F')
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 6 : m.h * 0.16
      const H = m.P ? u * 34 : u * 30
      const k = m.k(0, 0.5, E.out3)
      m.alpha(k)
      glass(c, x, y, W, H, u * 2.2, { a: 0.88 })
      const bpm = clamp(m.n('bpm', 148), 40, 220)
      const beat = fract((m.t * bpm) / 60)
      const pulse = 1 + 0.18 * Math.exp(-beat * 8)
      c.save()
      c.translate(x + u * 6, y + u * 6.4)
      c.scale(pulse, pulse)
      heart(c, 0, 0, u * 5)
      c.fillStyle = acc
      c.fill()
      c.restore()
      text(c, m.s('text'), x + u * 11, y + u * 6.4, { size: m.P ? u * 3.6 : u * 3.1, weight: 900, color: '#FFFFFF', align: 'left', maxW: W - u * 30 })
      text(c, `${Math.round(bpm + Math.sin(m.t * 0.7) * 2)}`, x + W - u * 9, y + u * 6.4, { size: u * 6, weight: 900, fam: 'num', color: acc, align: 'right' })
      text(c, 'BPM', x + W - u * 3, y + u * 7.2, { size: u * 2, weight: 800, fam: 'num', color: 'rgba(255,255,255,0.7)', align: 'right' })
      const ex = x + u * 3
      const ew = W - u * 6
      const ey = y + u * 17
      const eh = u * 7
      const period = 60 / bpm
      const pts: Pt[] = []
      const n = 120
      for (let i = 0; i <= n; i++) {
        const px = ex + (ew * i) / n
        const tt = m.t - ((n - i) / n) * period * 3.2
        const ph = fract(tt / period)
        let v = 0
        if (ph < 0.1) v = Math.sin((ph / 0.1) * Math.PI) * 0.12
        else if (ph < 0.16) v = -(ph - 0.1) / 0.06 * 0.2
        else if (ph < 0.2) v = -0.2 + ((ph - 0.16) / 0.04) * 1.2
        else if (ph < 0.25) v = 1 - ((ph - 0.2) / 0.05) * 1.35
        else if (ph < 0.3) v = -0.35 + ((ph - 0.25) / 0.05) * 0.35
        else if (ph > 0.45 && ph < 0.62) v = Math.sin(((ph - 0.45) / 0.17) * Math.PI) * 0.22
        pts.push([px, ey - v * eh])
      }
      c.save()
      c.beginPath()
      c.rect(ex, ey - eh * 1.4, ew, eh * 2.6)
      c.clip()
      for (let i = 0; i < 6; i++) line(c, ex + (ew * i) / 6, ey - eh * 1.3, ex + (ew * i) / 6, ey + eh * 1.1, 'rgba(255,255,255,0.06)', Math.max(1, u * 0.1))
      c.shadowColor = rgba(acc, 0.8)
      c.shadowBlur = u * 1.2
      polyline(c, pts, m.k(0.3, 0.8, E.out2), acc, u * 0.45)
      c.restore()
      dot(c, pts[n][0], pts[n][1], u * 0.8, '#FFFFFF')
      const cw = (W - u * 6) / 3
      for (let i = 0; i < 3; i++) {
        const [label, val] = m.s(`d${i + 1}`).split(/[|｜]/).map((s) => s.trim())
        const kd = m.k(0.6 + i * 0.15, 0.6, E.out3)
        const dx = x + u * 3 + cw * i
        if (i) line(c, dx, y + H - u * 10, dx, y + H - u * 3, 'rgba(255,255,255,0.12)', Math.max(1, u * 0.12))
        text(c, label ?? '', dx + (i ? u * 2 : 0), y + H - u * 8.4, { size: u * 2.3, weight: 600, color: 'rgba(225,232,242,0.7)', align: 'left', a: kd })
        text(c, countUp(val ?? '', kd), dx + (i ? u * 2 : 0), y + H - u * 4.4, { size: m.P ? u * 4 : u * 3.4, weight: 900, fam: 'num', color: '#FFFFFF', align: 'left', maxW: cw - u * 2.4 })
      }
      m.alpha(1)
    }
  }),

  motion({
    id: 'vl-diary',
    name: '手账日记页',
    cat: 'vlog',
    sec: 7,
    build: 3.4,
    note: '一页手账日记：日期 + 星期，「天气」一排图标（被选中的那个用红笔圈起来），「心情」一排小脸，然后正文像手写一样逐行出现。日常记录 / 碎碎念 / 「今天发生了什么」用',
    params: [P.text('date', '日期', '2024 年 10 月 1 日  星期二'), P.pick('weather', '天气', 'sun', [['sun', '晴'], ['cloud', '多云'], ['rain', '雨'], ['snow', '雪']]), P.num('mood', '心情（1–4）', 4, 1, 4, 1), P.text('text', '正文', '国庆第一天，睡到自然醒。\n下午去河边骑车，风很舒服。\n晚饭吃了好久没吃的火锅！'), P.accent('#E11D48')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#E11D48')
      const W = m.P ? z.W : m.w * 0.42
      const x = m.P ? z.L : z.R - W
      const y = m.P ? z.title - u * 9 : m.h * 0.12
      const lh = m.P ? u * 6.4 : u * 5.6
      const body = m.s('text').split('\n').filter((s) => s.trim()).slice(0, 5)
      const H = u * 26 + lh * Math.max(3, body.length) + u * 3
      const k = m.k(0, 0.5, E.out4)
      if (k <= 0) return
      c.save()
      c.translate(0, (1 - k) * u * 5)
      m.alpha(k)
      c.shadowColor = 'rgba(0,0,0,0.3)'
      c.shadowBlur = u * 2.4
      fillRR(c, x, y, W, H, u * 1, '#FFFCF5')
      c.shadowColor = 'rgba(0,0,0,0)'
      c.shadowBlur = 0
      for (let i = 0; i < 8; i++) dot(c, x + u * 2.2, y + u * 4 + (i * (H - u * 8)) / 7, u * 0.7, '#E5DCCB')
      const ink = '#2F2A24'
      text(c, m.s('date'), x + u * 5.4, y + u * 4.6, { size: m.P ? u * 3.2 : u * 2.8, weight: 700, fam: 'hand', color: ink, align: 'left', maxW: W - u * 8 })
      const rowY1 = y + u * 11
      const rowY2 = y + u * 18
      text(c, '天气', x + u * 5.4, rowY1, { size: u * 2.6, weight: 700, fam: 'hand', color: ink, align: 'left' })
      const wx = ['sun', 'cloud', 'cloud-rain', 'snowflake']
      const wsel = ['sun', 'cloud', 'rain', 'snow'].indexOf(m.s('weather', 'sun'))
      wx.forEach((ic, i) => {
        const ix = x + u * 15 + i * u * 6.4
        icon(c, ic, ix, rowY1, u * 3.6, '#6B5E4E', { lw: 1.8 })
        if (i === wsel) scribbleRing(c, ix, rowY1, u * 3, u * 2.7, m.k(0.7, 0.4, E.io2), acc, u * 0.4, i + 1)
      })
      text(c, '心情', x + u * 5.4, rowY2, { size: u * 2.6, weight: 700, fam: 'hand', color: ink, align: 'left' })
      const msel = Math.round(clamp(m.n('mood', 4), 1, 4)) - 1
      for (let i = 0; i < 4; i++) {
        const ix = x + u * 15 + i * u * 6.4
        face(c, ix, rowY2, u * 1.6, (i / 3) * 2 - 1, i === msel ? '#FDE68A' : '#EFE8DA')
        if (i === msel) scribbleRing(c, ix, rowY2, u * 3, u * 2.7, m.k(1.0, 0.4, E.io2), acc, u * 0.4, i + 7)
      }
      const by = y + u * 25
      for (let i = 0; i < Math.max(3, body.length); i++) line(c, x + u * 5, by + lh * (i + 0.72), x + W - u * 3, by + lh * (i + 0.72), 'rgba(180,160,130,0.35)', Math.max(1, u * 0.12))
      body.forEach((ln, i) => {
        const kw = m.k(1.3 + i * 0.75, 0.7, E.lin)
        text(c, typed(ln, kw), x + u * 5.4, by + lh * (i + 0.4), { size: m.P ? u * 3.4 : u * 2.9, weight: 700, fam: 'hand', color: '#1E3A8A', align: 'left', maxW: W - u * 9 })
      })
      m.alpha(1)
      c.restore()
    }
  }),

  motion({
    id: 'vl-shutter',
    name: '快门光圈转场',
    cat: 'vlog',
    sec: 1.6,
    build: 1.2,
    exit: 0.1,
    note: '相机光圈叶片从四周往中间收拢、完全合上（画面全黑那一下可以接下一个镜头），再张开；叶片有金属渐变和交叠的边线，中间闪一下「咔嚓」。拍照瞬间 / 镜头切换 / 「定格」用',
    params: [P.text('text', '拟声字（可空）', '咔嚓'), P.num('blades', '叶片数', 7, 5, 10, 1), P.color('metal', '叶片颜色', '#1F2937')],
    draw(m) {
      const { c, u, w, h } = m
      const metal = m.col('metal', '#1F2937')
      const n = Math.round(clamp(m.n('blades', 7), 5, 10))
      const cx = w / 2
      const cy = h / 2
      const Rmax = Math.hypot(w, h) * 0.56
      const tt = clamp(m.t / Math.max(0.4, m.D))
      const close = tt < 0.45 ? E.io3(tt / 0.45) : tt < 0.55 ? 1 : 1 - E.io3((tt - 0.55) / 0.45)
      const r = Rmax * (1 - close)
      const rot = close * 1.2
      if (r >= Rmax * 0.995) return
      const poly: Pt[] = []
      for (let i = 0; i < n; i++) {
        const a = rot + (i / n) * TAU
        poly.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
      }
      c.save()
      c.beginPath()
      c.rect(-2, -2, w + 4, h + 4)
      poly.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])))
      c.closePath()
      c.fillStyle = radial(c, cx, cy, r, Rmax, [shade(metal, 0.25), metal, shade(metal, -0.4)])
      c.fill('evenodd')
      c.strokeStyle = 'rgba(255,255,255,0.18)'
      c.lineWidth = Math.max(1, u * 0.25)
      for (let i = 0; i < n; i++) {
        const [px, py] = poly[i]
        const [qx, qy] = poly[(i + 1) % n]
        const dx = qx - px
        const dy = qy - py
        const len = Math.hypot(dx, dy) || 1
        c.beginPath()
        c.moveTo(px, py)
        c.lineTo(px - (dx / len) * Rmax * 1.5, py - (dy / len) * Rmax * 1.5)
        c.stroke()
      }
      c.restore()
      const flash = clamp(1 - Math.abs(tt - 0.5) / 0.1)
      const lab = m.s('text')
      if (lab && flash > 0) text(c, lab, cx, cy, { size: m.P ? u * 7 : u * 6, weight: 900, fam: 'round', color: '#FFFFFF', a: flash })
    }
  }),

  motion({
    id: 'vl-day-progress',
    name: '今日进度太阳',
    cat: 'vlog',
    sec: 5.5,
    build: 2.4,
    note: '一道虚线弧从日出画到日落，太阳沿弧线走到「现在」的位置（走过的那段变成实线暖色），两端写日出 / 日落时间，中间「今天已经过去 62%」。时间流逝 / 一天的进度 / 赶 deadline 用',
    params: [P.text('rise', '日出', '06:12'), P.text('set', '日落', '18:04'), P.text('now', '现在', '13:30'), P.text('text', '说明（{p} 换成百分比）', '今天已经过去 {p}'), P.accent('#FB923C')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#FB923C')
      const toMin = (s: string): number => {
        const [a, b] = s.split(/[:：]/).map((v) => Number(v) || 0)
        return a * 60 + b
      }
      const r0 = toMin(m.s('rise', '06:12'))
      const r1 = Math.max(r0 + 1, toMin(m.s('set', '18:04')))
      const now = toMin(m.s('now', '13:30'))
      const target = clamp((now - r0) / (r1 - r0))
      const R = m.P ? z.W * 0.42 : u * 34
      const cx = z.cx
      const cy = m.P ? z.title + u * 16 : m.h * 0.62
      const ka = m.k(0, 0.6, E.io2)
      c.save()
      c.setLineDash([u * 1, u * 1])
      c.strokeStyle = 'rgba(255,255,255,0.55)'
      c.lineWidth = u * 0.35
      c.beginPath()
      c.arc(cx, cy, R, Math.PI, Math.PI + Math.PI * ka)
      c.stroke()
      c.restore()
      const kp = m.k(0.5, 1.5, E.io3)
      const p = target * kp
      c.strokeStyle = lin(c, cx - R, 0, cx + R, 0, ['#FDE68A', acc])
      c.lineWidth = u * 0.7
      c.lineCap = 'round'
      c.beginPath()
      c.arc(cx, cy, R, Math.PI, Math.PI + Math.PI * p)
      c.stroke()
      c.lineCap = 'butt'
      line(c, cx - R - u * 4, cy, cx + R + u * 4, cy, 'rgba(255,255,255,0.7)', Math.max(1, u * 0.2))
      const a = Math.PI + Math.PI * p
      const sx = cx + Math.cos(a) * R
      const sy = cy + Math.sin(a) * R
      glow(c, sx, sy, u * 8, '#FDE68A', 0.6)
      dot(c, sx, sy, u * 2.6, '#FFFBEB')
      c.save()
      c.globalAlpha = m.A * 0.8
      rays(c, sx, sy, u * 3.2, u * 4.8, 10, m.t * 0.6, '#FDE68A', 0.45)
      c.restore()
      const ls = m.P ? u * 3 : u * 2.6
      text(c, `日出 ${m.s('rise')}`, cx - R, cy + u * 3.4, { size: ls, weight: 700, fam: 'num', color: '#FFFFFF', a: m.k(0.4, 0.4), shadow: HALO, blur: u })
      text(c, `日落 ${m.s('set')}`, cx + R, cy + u * 3.4, { size: ls, weight: 700, fam: 'num', color: '#FFFFFF', a: m.k(0.4, 0.4), shadow: HALO, blur: u })
      const label = m.s('text', '今天已经过去 {p}').replace('{p}', `${Math.round(p * 100)}%`)
      text(c, label, cx, cy - R * 0.38, { size: m.P ? u * 5 : u * 4.2, weight: 900, fam: 'round', color: '#FFFFFF', maxW: R * 1.7, shadow: HALO, blur: u * 1.2 })
      text(c, `现在 ${m.s('now')}`, cx, cy - R * 0.38 + (m.P ? u * 6 : u * 5), { size: ls, weight: 700, fam: 'num', color: acc, a: m.k(1.6, 0.4), shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-bubble-tea',
    name: '今日奶茶',
    cat: 'vlog',
    sec: 5,
    build: 1.8,
    note: '一杯带圆顶盖和粗吸管的珍珠奶茶弹出来，杯里奶茶分层渐变、底下的珍珠轻轻晃，旁边「今日奶茶 +1」和甜度 / 冰量小标签。奶茶探店 / 小确幸 / 自律失败用',
    params: [P.text('text', '大字', '今日奶茶 +1'), P.text('text2', '小标签（/ 分隔）', '三分糖/少冰/加芋泥'), P.color('tea', '奶茶颜色', '#C69C6D'), P.accent('#F472B6')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const acc = m.col('accent', '#F472B6')
      const tea = m.col('tea', '#C69C6D')
      const s = m.P ? u * 1.2 : u * 1.05
      const cx = m.P ? z.cx - z.W * 0.22 : z.R - u * 48
      const cy = m.P ? z.title + u * 8 : m.h * 0.42
      const k = m.k(0, 0.5, E.outBack2)
      c.save()
      c.translate(cx, cy)
      c.rotate((1 - clamp(k)) * 0.3 + Math.sin(m.t * 2) * 0.02)
      c.scale(clamp(k, 0, 1.1), clamp(k, 0, 1.1))
      const top = -s * 12
      const bot = s * 14
      const tw = s * 10
      const bw = s * 7.5
      const cupPath = (): void => {
        c.beginPath()
        c.moveTo(-tw, top)
        c.lineTo(tw, top)
        c.lineTo(bw, bot)
        c.quadraticCurveTo(0, bot + s * 1.4, -bw, bot)
        c.closePath()
      }
      c.save()
      cupPath()
      c.clip()
      c.fillStyle = lin(c, 0, top, 0, bot, ['#F5E6D3', tea, shade(tea, -0.25)])
      c.fillRect(-tw, top, tw * 2, bot - top + s * 2)
      for (let i = 0; i < 14; i++) {
        const px = -bw * 0.8 + (i % 7) * (bw * 0.27) + Math.sin(m.t * 2 + i) * s * 0.3
        const py = bot - s * 1.6 - Math.floor(i / 7) * s * 2.1 + Math.cos(m.t * 2.4 + i) * s * 0.25
        dot(c, px, py, s * 1.05, '#3B2414')
        dot(c, px - s * 0.3, py - s * 0.3, s * 0.3, 'rgba(255,255,255,0.35)')
      }
      c.fillStyle = 'rgba(255,255,255,0.18)'
      c.fillRect(-tw * 0.7, top, tw * 0.22, bot - top)
      c.restore()
      cupPath()
      c.strokeStyle = 'rgba(255,255,255,0.6)'
      c.lineWidth = s * 0.4
      c.stroke()
      c.beginPath()
      c.ellipse(0, top, tw * 1.08, s * 1.4, 0, 0, TAU)
      c.fillStyle = 'rgba(255,255,255,0.85)'
      c.fill()
      c.beginPath()
      c.arc(0, top, tw * 0.92, Math.PI, 0)
      c.fillStyle = 'rgba(255,255,255,0.45)'
      c.fill()
      c.strokeStyle = 'rgba(255,255,255,0.8)'
      c.stroke()
      c.save()
      c.translate(s * 2.4, top - s * 4)
      c.rotate(0.22)
      fillRR(c, -s * 1.1, -s * 10, s * 2.2, s * 22, s * 1.1, acc)
      c.restore()
      fillRR(c, -tw * 0.62, s * 0.4, tw * 1.24, s * 6, s * 1, 'rgba(255,255,255,0.9)')
      text(c, 'BOBA', 0, s * 3.4, { size: s * 3, weight: 900, fam: 'round', color: shade(tea, -0.35) })
      c.restore()
      const tx = m.P ? z.cx + z.W * 0.06 : cx + s * 16
      const kt = m.k(0.4, 0.5, E.outBack)
      c.save()
      c.translate(tx, cy - s * 6)
      c.rotate(-0.04)
      c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
      text(c, m.s('text'), 0, 0, { size: m.P ? u * 6 : u * 5.2, weight: 900, fam: 'round', color: '#FFFFFF', align: 'left', stroke: shade(acc, -0.45), sw: u * 0.9, maxW: m.P ? z.R - tx : z.R - tx, shadow: HALO, blur: u })
      c.restore()
      const tags = m.s('text2').split(/[/／,，、|]+/).map((t) => t.trim()).filter(Boolean).slice(0, 3)
      let ty = cy + s * 2
      tags.forEach((t, i) => {
        const kk = m.k(0.7 + i * 0.15, 0.35, E.outBack)
        if (kk <= 0) return
        const fs = m.P ? u * 3 : u * 2.6
        const pw = measure(c, t, { size: fs, weight: 800 }) + u * 3
        c.save()
        c.translate(tx + pw / 2, ty)
        c.rotate((i % 2 ? 1 : -1) * 0.04)
        c.scale(clamp(kk, 0, 1.1), clamp(kk, 0, 1.1))
        fillRR(c, -pw / 2, -fs * 0.85, pw, fs * 1.7, fs * 0.85, ['#FDE68A', '#BAE6FD', '#FBCFE8'][i % 3])
        text(c, t, 0, u * 0.05, { size: fs, weight: 800, color: '#3F2D20' })
        c.restore()
        ty += fs * 2.3
      })
    }
  }),

  motion({
    id: 'vl-doodle-frame',
    name: '手绘涂鸦边框',
    cat: 'vlog',
    sec: 6,
    build: 1.8,
    note: '画面四周一圈手绘小涂鸦（星星、爱心、螺旋、闪光线、小箭头、波浪线）一笔笔画出来，画好后线条带一点「抖动」（每 0.15 秒换一次笔触，像定格动画）。可爱 / 少女感 / 日常 Vlog 装饰用',
    params: [P.accent('#FFFFFF'), P.color('color2', '第二颜色', '#FDE047'), P.num('lw', '线宽', 1, 0.5, 2, 0.05)],
    draw(m) {
      const { c, u, w, h } = m
      const c1 = m.col('accent', '#FFFFFF')
      const c2 = m.col('color2', '#FDE047')
      const lw = u * 0.75 * m.n('lw', 1)
      const tick = Math.floor(m.t / 0.15)
      const jit = (i: number, j: number): number => (hash(i * 31 + j * 7 + tick * 13, 9) - 0.5) * u * 0.5 * clamp(m.T - 1.2)
      const top = m.P ? h * 0.13 : h * 0.06
      const bot = m.P ? h * 0.8 : h * 0.94
      type Doodle = { kind: number; x: number; y: number; s: number; col: string }
      const ds: Doodle[] = [
        { kind: 0, x: w * 0.1, y: top + u * 4, s: u * 4, col: c2 },
        { kind: 1, x: w * 0.88, y: top + u * 6, s: u * 4.4, col: c1 },
        { kind: 2, x: w * 0.12, y: bot - u * 6, s: u * 3.6, col: c1 },
        { kind: 3, x: w * 0.85, y: bot - u * 5, s: u * 5, col: c2 },
        { kind: 4, x: w * 0.5, y: top + u * 2.5, s: u * 10, col: c1 },
        { kind: 5, x: w * 0.06, y: (top + bot) / 2, s: u * 4, col: c2 },
        { kind: 0, x: w * 0.93, y: (top + bot) / 2 - u * 8, s: u * 2.6, col: c1 },
        { kind: 1, x: w * 0.3, y: bot - u * 2, s: u * 3, col: c2 }
      ]
      c.shadowColor = 'rgba(0,0,0,0.35)'
      c.shadowBlur = u * 0.6
      ds.forEach((d, i) => {
        const k = m.k(0.1 + i * 0.16, 0.5, E.io2)
        if (k <= 0) return
        const J = (p: Pt, j: number): Pt => [p[0] + jit(i, j), p[1] + jit(i, j + 50)]
        let pts: Pt[] = []
        if (d.kind === 0) {
          for (let j = 0; j <= 10; j++) {
            const a = -Math.PI / 2 + (j / 10) * TAU
            const r = j % 2 ? d.s * 0.42 : d.s
            pts.push([d.x + Math.cos(a) * r, d.y + Math.sin(a) * r])
          }
        } else if (d.kind === 1) {
          for (let j = 0; j <= 24; j++) {
            const t = (j / 24) * TAU
            const hx = 16 * Math.pow(Math.sin(t), 3)
            const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
            pts.push([d.x + (hx / 17) * d.s, d.y + (hy / 17) * d.s])
          }
        } else if (d.kind === 2) {
          for (let j = 0; j <= 40; j++) {
            const a = (j / 40) * TAU * 2.2
            const r = (j / 40) * d.s
            pts.push([d.x + Math.cos(a) * r, d.y + Math.sin(a) * r])
          }
        } else if (d.kind === 3) {
          for (let j = 0; j < 3; j++) {
            const a = -Math.PI * 0.75 + j * 0.45
            polyline(c, [J([d.x + Math.cos(a) * d.s * 0.4, d.y + Math.sin(a) * d.s * 0.4], j), J([d.x + Math.cos(a) * d.s, d.y + Math.sin(a) * d.s], j + 9)], k, d.col, lw)
          }
          return
        } else if (d.kind === 4) {
          for (let j = 0; j <= 30; j++) pts.push([d.x - d.s / 2 + (d.s * j) / 30, d.y + Math.sin(j * 0.8) * u * 0.9])
        } else {
          pts = [[d.x - d.s * 0.3, d.y - d.s], [d.x, d.y], [d.x - d.s * 0.3, d.y + d.s]]
        }
        polyline(c, pts.map((p, j) => J(p, j)), k, d.col, lw, d.kind === 1 || d.kind === 2)
      })
      c.shadowBlur = 0
      c.shadowColor = 'rgba(0,0,0,0)'
    }
  }),

  motion({
    id: 'vl-photo-border',
    name: '相纸白边框',
    cat: 'vlog',
    sec: 8,
    build: 0.8,
    note: '整个画面像一张冲印出来的相纸：四周一圈米白色厚边（内角圆润、带细微纸纹），两个角斜贴着和纸胶带，底边手写一行小字。把实拍画面变成「照片」的感觉，回忆 / 照片墙段落全程挂着用',
    params: [P.text('text', '底边手写字', 'summer, 2024 ♡'), P.num('border', '边框宽度', 0.045, 0.02, 0.1, 0.005), P.color('paperColor', '相纸颜色', '#FBF7EF'), P.accent('#93C5FD')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#93C5FD')
      const pc = m.col('paperColor', '#FBF7EF')
      const k = m.k(0, 0.5, E.out3)
      const b = m.n('border', 0.045) * Math.min(w, h)
      const bb = b * (m.P ? 3.6 : 2.4)
      const inset = (1 - k) * b
      c.save()
      c.globalAlpha = m.A * k
      c.beginPath()
      c.rect(0, 0, w, h)
      c.roundRect(b - inset, b - inset, w - b * 2 + inset * 2, h - b - bb + inset * 2, u * 0.8)
      c.fillStyle = pc
      c.fill('evenodd')
      c.restore()
      const R = rng(307)
      c.fillStyle = 'rgba(120,100,70,0.06)'
      for (let i = 0; i < 60; i++) {
        const side = i % 4
        const px = side < 2 ? R() * w : side === 2 ? R() * b : w - R() * b
        const py = side === 0 ? R() * b : side === 1 ? h - R() * bb : R() * h
        c.fillRect(px, py, u * (0.6 + R() * 2), Math.max(1, u * 0.12))
      }
      for (const [tx, ty, rot] of [[b * 1.4, b * 1.1, -0.7], [w - b * 1.4, b * 1.1, 0.7]] as Array<[number, number, number]>) {
        const kt = m.k(0.4, 0.4, E.outBack)
        if (kt <= 0) continue
        c.save()
        c.translate(tx, ty)
        c.rotate(rot)
        c.scale(clamp(kt, 0, 1.1), clamp(kt, 0, 1.1))
        c.fillStyle = rgba(acc, 0.7)
        c.fillRect(-u * 6, -u * 1.8, u * 12, u * 3.6)
        c.fillStyle = 'rgba(255,255,255,0.35)'
        for (let i = 0; i < 5; i++) c.fillRect(-u * 6 + i * u * 2.6, -u * 1.8, u * 1, u * 3.6)
        c.restore()
      }
      text(c, m.s('text'), w - b * 1.6, h - bb / 2, { size: Math.min(bb * 0.36, u * 4.6), weight: 700, fam: 'hand', color: '#5B4A3A', align: 'right', a: m.k(0.6, 0.6), maxW: w * 0.7 })
    }
  }),

  motion({
    id: 'vl-social-battery',
    name: '社交电量',
    cat: 'vlog',
    sec: 5,
    build: 2.4,
    note: '一块大电池从满格开始往下掉电（格子一格格熄灭，颜色从绿变黄变红），旁边的小表情跟着从精神变成蔫了，上面「社交电量」，最后停在设定的百分比。社恐 / 下班 / 聚会后的吐槽用',
    params: [P.text('text', '标题', '社交电量'), P.num('level', '剩余（%）', 12, 0, 100, 1), P.text('text2', '一句话', '今天说的话够一周了'), P.accent('#22C55E')],
    draw(m) {
      const { c, u } = m
      const z = zone(m)
      const W = m.P ? z.W * 0.62 : u * 40
      const H = W * 0.42
      const cx = z.cx - (m.P ? z.W * 0.08 : 0)
      const cy = m.P ? z.title + u * 6 : m.h * 0.42
      const k = m.k(0, 0.5, E.outBack)
      text(c, m.s('text'), z.cx, cy - H / 2 - u * 7, { size: m.P ? u * 5.4 : u * 4.6, weight: 900, fam: 'round', color: '#FFFFFF', a: clamp(k), shadow: HALO, blur: u })
      const lvl = clamp(m.n('level', 12) / 100)
      const kd = m.k(0.5, 1.6, E.io2)
      const cur = lerp(1, lvl, kd)
      const col = cur > 0.5 ? m.col('accent', '#22C55E') : cur > 0.2 ? '#FACC15' : '#EF4444'
      c.save()
      c.translate(cx, cy)
      c.scale(clamp(k, 0, 1.08), clamp(k, 0, 1.08))
      strokeRR(c, -W / 2, -H / 2, W, H, H * 0.18, '#FFFFFF', u * 0.9)
      fillRR(c, W / 2 + u * 0.6, -H * 0.2, u * 2, H * 0.4, [0, u * 0.6, u * 0.6, 0], '#FFFFFF')
      const segs = 5
      const gap = u * 0.9
      const sw = (W - u * 3 - gap * (segs - 1)) / segs
      for (let i = 0; i < segs; i++) {
        const fillK = clamp(cur * segs - i)
        if (fillK <= 0) continue
        fillRR(c, -W / 2 + u * 1.5 + i * (sw + gap), -H / 2 + u * 1.5, sw * (i === Math.floor(cur * segs) ? fillK : 1), H - u * 3, u * 0.5, col)
      }
      c.restore()
      text(c, `${Math.round(cur * 100)}%`, cx, cy + H / 2 + u * 5, { size: m.P ? u * 5 : u * 4.4, weight: 900, fam: 'num', color: col, shadow: HALO, blur: u })
      const fx = cx + W / 2 + u * 10
      face(c, fx, cy, u * 4.4 * clamp(k, 0, 1.08), cur * 2 - 1, '#FDE68A')
      if (cur < 0.3) {
        const f = fract(m.t * 0.8)
        c.save()
        c.globalAlpha = m.A * bell(f)
        c.beginPath()
        c.ellipse(fx + u * 3.6, cy - u * 3 + f * u * 3, u * 0.6, u * 0.9, 0, 0, TAU)
        c.fillStyle = '#93C5FD'
        c.fill()
        c.restore()
      }
      text(c, m.s('text2'), z.cx, cy + H / 2 + u * 11, { size: m.P ? u * 3.4 : u * 2.9, weight: 700, fam: 'hand', color: '#FFFFFF', a: m.k(2.0, 0.4), maxW: z.W, shadow: HALO, blur: u })
    }
  }),

  motion({
    id: 'vl-notification',
    name: '手机通知横幅',
    cat: 'vlog',
    sec: 5,
    build: 2,
    note: '手机顶部滑下来一条通知横幅（毛玻璃底、App 圆角图标、App 名 + 「现在」、粗体标题 + 内容），过一会儿第二条通知叠在下面。剧情感 Vlog / 「突然收到一条消息」/ 提醒事项用',
    params: [P.text('app', 'App 名', '备忘录'), P.text('icon', 'App 图标（Tabler 名）', 'notes'), P.text('text', '标题', '今日待办'), P.text('text2', '内容', '18:00 前交周报，别忘了取快递'), P.text('app2', '第二条 App（可空）', '日历'), P.text('msg2', '第二条内容', '20:00 和小林吃火锅'), P.accent('#FFB800')],
    draw(m) {
      const { c, u, w, h } = m
      const acc = m.col('accent', '#FFB800')
      const W = m.P ? w * 0.92 : Math.min(w * 0.44, u * 70)
      const x = m.P ? (w - W) / 2 : w - W - w * 0.04
      const y0 = m.P ? h * 0.125 : h * 0.06
      const bh = m.P ? u * 19 : u * 14
      const card = (y: number, app: string, ic: string, title: string, msg: string, col: string, k: number): void => {
        if (k <= 0) return
        c.save()
        c.translate(0, -(1 - k) * (bh + y))
        c.globalAlpha = m.A * clamp(k * 1.5)
        c.shadowColor = 'rgba(0,0,0,0.3)'
        c.shadowBlur = u * 3
        fillRR(c, x, y, W, bh, u * 3, 'rgba(245,245,247,0.94)')
        c.shadowBlur = 0
        c.shadowColor = 'rgba(0,0,0,0)'
        const is = bh * 0.34
        fillRR(c, x + u * 2.6, y + bh / 2 - is / 2, is, is, is * 0.24, lin(c, 0, y, 0, y + bh, [shade(col, 0.2), col]))
        icon(c, ic, x + u * 2.6 + is / 2, y + bh / 2, is * 0.62, '#FFFFFF', { lw: 2.2 })
        const tx = x + u * 5 + is
        text(c, app, tx, y + bh * 0.24, { size: bh * 0.13, weight: 600, color: '#6B7280', align: 'left' })
        text(c, '现在', x + W - u * 2.6, y + bh * 0.24, { size: bh * 0.12, weight: 500, color: '#9CA3AF', align: 'right' })
        if (title) text(c, title, tx, y + bh * 0.48, { size: bh * 0.15, weight: 800, color: '#111827', align: 'left', maxW: W - is - u * 8 })
        text(c, msg, tx, y + (title ? bh * 0.72 : bh * 0.58), { size: bh * 0.14, weight: 500, color: '#1F2937', align: 'left', maxW: W - is - u * 8 })
        c.restore()
      }
      card(y0, m.s('app'), m.s('icon', 'notes') || 'notes', m.s('text'), m.s('text2'), acc, m.k(0, 0.55, E.outBack))
      if (m.s('app2').trim()) card(y0 + bh + u * 1.6, m.s('app2'), 'calendar-event', '', m.s('msg2'), '#FF3B30', m.k(1.4, 0.55, E.outBack))
    }
  }),

  motion({
    id: 'vl-hashtags',
    name: '话题标签串',
    cat: 'vlog',
    sec: 5,
    build: 1.8,
    note: '一串马卡龙色的话题胶囊（#周末日常 #探店 …）一个接一个弹出来排成一行（放不下自动换行），每个都歪一点点、轻轻上下浮动。Vlog 开头点题 / 结尾总结关键词用',
    params: [P.text('text', '话题（空格或 / 分隔）', '#周末日常 #城市漫步 #咖啡探店 #胶片感'), P.num('ty', '纵向位置', 0.6, 0, 1, 0.005)],
    draw(m) {
      const { c, u, h } = m
      const z = zone(m)
      const tags = m.s('text').split(/[\s/／,，、|]+/).map((s) => s.trim()).filter(Boolean).slice(0, 8)
      const fs = m.P ? u * 3.6 : u * 3.1
      const ph = fs * 2
      const gap = u * 1.6
      const cols = ['#FDE68A', '#BAE6FD', '#FBCFE8', '#BBF7D0', '#DDD6FE', '#FED7AA']
      const widths = tags.map((t) => measure(c, t.startsWith('#') ? t : `#${t}`, { size: fs, weight: 800 }) + fs * 1.6)
      const rowsL: number[][] = [[]]
      let rw = 0
      widths.forEach((wd, i) => {
        if (rw + wd > z.W && rowsL[rowsL.length - 1].length) {
          rowsL.push([])
          rw = 0
        }
        rowsL[rowsL.length - 1].push(i)
        rw += wd + gap
      })
      const y0 = m.n('ty', 0.6) * h - ((rowsL.length - 1) * (ph + gap)) / 2
      rowsL.forEach((row, ri) => {
        const total = row.reduce((a, i) => a + widths[i], 0) + gap * (row.length - 1)
        let x = z.cx - total / 2
        row.forEach((i) => {
          const k = m.k(0.1 + i * 0.16, 0.4, E.outBack2)
          const cx = x + widths[i] / 2
          const cy = y0 + ri * (ph + gap) + Math.sin(m.t * 2 + i) * u * 0.4
          x += widths[i] + gap
          if (k <= 0) return
          const t = tags[i].startsWith('#') ? tags[i] : `#${tags[i]}`
          c.save()
          c.translate(cx, cy)
          c.rotate((hash(i, 21) - 0.5) * 0.12)
          c.scale(clamp(k, 0, 1.12), clamp(k, 0, 1.12))
          c.shadowColor = 'rgba(0,0,0,0.25)'
          c.shadowBlur = u * 1.2
          c.shadowOffsetY = u * 0.4
          fillRR(c, -widths[i] / 2, -ph / 2, widths[i], ph, ph / 2, cols[i % cols.length])
          c.shadowColor = 'rgba(0,0,0,0)'
          c.shadowBlur = 0
          c.shadowOffsetY = 0
          text(c, t, 0, u * 0.1, { size: fs, weight: 800, color: '#2B2B35' })
          c.restore()
        })
      })
    }
  }),

  motion({
    id: 'vl-thanks',
    name: '谢谢观看',
    cat: 'vlog',
    sec: 5,
    build: 2.2,
    note: 'Vlog 结尾卡：手写体「Thanks for watching」一笔写出来，旁边一只挥手的小手左右摇，下面「下期见」和一句关注提醒，周围飘几颗小爱心。每期 Vlog 收尾用',
    params: [P.text('text', '手写大字', 'Thanks for watching'), P.text('text2', '中文', '我们下期见'), P.text('text3', '小字', '记得点个关注呀 ♡'), P.accent('#FF8FAB')],
    draw(m) {
      const { c, u, w } = m
      const z = zone(m)
      const acc = m.col('accent', '#FF8FAB')
      const y = m.P ? z.title + u * 4 : z.mid - u * 6
      const s = m.s('text')
      const size = m.P ? u * 8.4 : u * 8
      const tw = Math.min(z.W, measure(c, s, { size, weight: 700, fam: 'script' }))
      const kw = m.k(0.1, 1.2, E.io2)
      c.save()
      c.beginPath()
      c.rect(z.cx - tw / 2 - u * 3, y - size, (tw + u * 6) * kw, size * 2)
      c.clip()
      text(c, s, z.cx, y, { size, weight: 700, fam: 'script', color: '#FFFFFF', maxW: z.W, shadow: rgba(acc, 0.9), blur: u * 2 })
      c.restore()
      const kh = m.k(1.1, 0.4, E.outBack)
      if (kh > 0) {
        c.save()
        c.translate(Math.min(w * 0.9, z.cx + tw / 2 + u * 3), y - size * 0.9)
        c.rotate(Math.sin(m.t * 7) * 0.35)
        c.scale(clamp(kh, 0, 1.1), clamp(kh, 0, 1.1))
        icon(c, 'hand-stop', 0, 0, u * 7, '#FDE68A', { lw: 2 })
        c.restore()
      }
      text(c, m.s('text2'), z.cx, y + size * 1.1, { size: m.P ? u * 6 : u * 5.2, weight: 900, fam: 'round', color: '#FFFFFF', a: m.k(1.3, 0.5), maxW: z.W, shadow: HALO, blur: u * 1.2 })
      text(c, m.s('text3'), z.cx, y + size * 1.1 + (m.P ? u * 6.4 : u * 5.6), { size: m.P ? u * 3.2 : u * 2.8, weight: 700, color: acc, a: m.k(1.6, 0.5), maxW: z.W, shadow: HALO, blur: u })
      for (let i = 0; i < 6; i++) {
        const f = fract(m.t * 0.35 + i / 6)
        const hx = z.cx + (hash(i, 31) - 0.5) * z.W
        const hy = y + size * 2.4 - f * size * 3.4
        c.save()
        c.globalAlpha = m.A * bell(f) * m.k(1.4, 0.6)
        c.translate(hx, hy)
        c.rotate(Math.sin(m.t + i) * 0.3)
        heart(c, 0, 0, u * (2 + hash(i, 32) * 1.6))
        c.fillStyle = i % 2 ? acc : '#FFFFFF'
        c.fill()
        c.restore()
      }
    }
  })
]

export const VLOG: MotionAssetDef[] = VLOG_A
