/**
 * 三维动效 风格6：没有产品截图时画的「通用产品界面」（方案 B）。有截图（图片参数）时用截图（方案 A）。
 *
 * 八种：dashboard 数据后台 / editor 视频剪辑器 / docs 文档编辑 / chat 团队聊天 / kanban 看板 / analytics 分析报表 /
 * landing 产品官网 / mobile 手机 App。都画在给定的框里（按框宽的 1% 排），自带轻微的动态（数字跳、曲线画出来、播放头走）。
 */
import {
  EZ,
  al,
  avatar,
  avaColor,
  bar,
  c01,
  circ,
  coverImg,
  fillR,
  glow,
  gradX,
  gradY,
  ico,
  line,
  mix,
  numTx,
  skel,
  sparkline,
  strokeR,
  tx,
  type Box,
  type Pt,
  type Sx
} from './fxEb7SaasKit'

export const SCREEN_KINDS: Array<[string, string]> = [
  ['dashboard', '数据后台'],
  ['editor', '视频剪辑器'],
  ['docs', '文档编辑'],
  ['chat', '团队聊天'],
  ['kanban', '看板'],
  ['analytics', '分析报表'],
  ['landing', '产品官网'],
  ['mobile', '手机 App']
]

/** 截图优先（imgKey 参数有图就铺图），没有就画 kind 那种通用界面 */
export function screen(sx: Sx, imgKey: string, b: Box, kind: string, T: number, focusY = 0): void {
  const pic = imgKey ? sx.pic(imgKey) : null
  const { c } = sx
  c.save()
  c.beginPath()
  c.rect(b.x, b.y, b.w, b.h)
  c.clip()
  if (pic) coverImg(c, pic, b.x, b.y, b.w, b.h, focusY)
  else mockScreen(sx, kind, b, T)
  c.restore()
}

export function mockScreen(sx: Sx, kind: string, b: Box, T: number): void {
  const { c, pal } = sx
  c.fillStyle = pal.dark ? '#0c0e16' : '#fbfcfe'
  c.fillRect(b.x, b.y, b.w, b.h)
  switch (kind) {
    case 'editor':
      return editor(sx, b, T)
    case 'docs':
      return docs(sx, b, T)
    case 'chat':
      return chat(sx, b, T)
    case 'kanban':
      return kanban(sx, b, T)
    case 'analytics':
      return analytics(sx, b, T)
    case 'landing':
      return landing(sx, b, T)
    case 'mobile':
      return mobile(sx, b, T)
    default:
      return dashboard(sx, b, T)
  }
}

const k = (T: number, a: number, d: number): number => EZ.out(c01((T - a) / d))

function sidebar(sx: Sx, b: Box, q: number, active: number, labels: string[], icons: string[]): number {
  const { c, pal } = sx
  const sw = Math.min(b.w * 0.2, q * 19)
  c.fillStyle = pal.dark ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.025)'
  c.fillRect(b.x, b.y, sw, b.h)
  line(c, b.x + sw, b.y, b.x + sw, b.y + b.h, pal.line2, 1)
  fillR(c, b.x + q * 2, b.y + q * 2.2, q * 3.2, q * 3.2, q * 0.9, gradX(c, b.x, b.x + q * 4, [pal.a1, pal.a2]))
  tx(c, 'Acme', b.x + q * 6.4, b.y + q * 3.8, { size: q * 1.7, weight: 700, color: pal.fg })
  labels.forEach((lab, i) => {
    const y = b.y + q * (9.5 + i * 4.4)
    if (i === active) fillR(c, b.x + q * 1.2, y - q * 1.6, sw - q * 2.4, q * 3.2, q * 0.8, pal.dark ? 'rgba(255,255,255,0.07)' : 'rgba(15,23,42,0.06)')
    ico(c, icons[i % icons.length], b.x + q * 3.2, y, q * 1.9, i === active ? pal.fg : pal.mute, { lw: 2 })
    tx(c, lab, b.x + q * 5.4, y + q * 0.1, { size: q * 1.45, weight: i === active ? 600 : 500, color: i === active ? pal.fg : pal.fg2, maxW: sw - q * 6 })
  })
  return sw
}

function topbar(sx: Sx, x: number, y: number, w: number, q: number, title: string): void {
  const { c, pal } = sx
  tx(c, title, x, y, { size: q * 2.3, weight: 700, color: pal.fg })
  const sw = Math.min(w * 0.32, q * 26)
  fillR(c, x + w - sw - q * 5.5, y - q * 1.6, sw, q * 3.2, q * 1.6, pal.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)')
  ico(c, 'search', x + w - sw - q * 3.8, y, q * 1.6, pal.mute, { lw: 2 })
  tx(c, '搜索…', x + w - sw - q * 2.4, y + q * 0.1, { size: q * 1.3, weight: 500, color: pal.mute })
  avatar(sx, x + w - q * 2, y, q * 1.6, 2, 'A')
}

function dashboard(sx: Sx, b: Box, T: number): void {
  const { c, pal } = sx
  const q = b.w / 100
  const sw = sidebar(sx, b, q, 0, ['概览', '项目', '客户', '报表', '设置'], ['layout-dashboard', 'folder', 'users', 'chart-bar', 'settings'])
  const x0 = b.x + sw + q * 3
  const w = b.w - sw - q * 6
  topbar(sx, x0, b.y + q * 4, w, q, '概览')
  const cards = [
    { l: '本月收入', v: '¥128,400', d: '+12.4%', s: [3, 4, 3.6, 5, 4.8, 6, 7.2] },
    { l: '活跃用户', v: '24,031', d: '+8.1%', s: [5, 5.4, 5.1, 6, 6.6, 6.4, 7.4] },
    { l: '转化率', v: '4.72%', d: '+0.9%', s: [2, 2.4, 2.2, 2.9, 3.1, 3.6, 3.9] }
  ]
  const cw = (w - q * 2 * 2) / 3
  const cy = b.y + q * 8
  const ch = q * 11
  cards.forEach((cd, i) => {
    const cx = x0 + i * (cw + q * 2)
    const kk = k(T, 0.15 + i * 0.08, 0.8)
    fillR(c, cx, cy, cw, ch, q * 1.2, pal.dark ? 'rgba(255,255,255,0.035)' : '#ffffff')
    strokeR(c, cx, cy, cw, ch, q * 1.2, pal.line2, 1)
    tx(c, cd.l, cx + q * 1.6, cy + q * 2.4, { size: q * 1.25, weight: 500, color: pal.fg2 })
    numTx(c, kk >= 1 ? cd.v : cd.v.replace(/\d/g, (d, j) => String((Number(d) + Math.floor(T * 17 + j)) % 10)), cx + q * 1.6, cy + q * 5.6, { size: q * 2.6, weight: 700, color: pal.fg })
    tx(c, cd.d, cx + q * 1.6, cy + q * 8.8, { size: q * 1.2, weight: 600, color: pal.ok })
    sparkline(sx, cd.s, cx + cw * 0.5, cy + q * 4.5, cw * 0.42, q * 4.6, k(T, 0.3 + i * 0.1, 1.2), i === 0 ? pal.a1 : i === 1 ? pal.a2 : pal.a3, { dot: false, lw: q * 0.28 })
  })
  // 主图
  const my = cy + ch + q * 2
  const mh = b.y + b.h - my - q * 3
  const mw = w * 0.64
  fillR(c, x0, my, mw, mh, q * 1.2, pal.dark ? 'rgba(255,255,255,0.03)' : '#ffffff')
  strokeR(c, x0, my, mw, mh, q * 1.2, pal.line2, 1)
  tx(c, '收入趋势', x0 + q * 1.8, my + q * 2.6, { size: q * 1.4, weight: 600, color: pal.fg })
  for (let i = 0; i < 4; i++) line(c, x0 + q * 2, my + q * 6 + ((mh - q * 9) * i) / 3, x0 + mw - q * 2, my + q * 6 + ((mh - q * 9) * i) / 3, pal.line2, 1, [q * 0.5, q * 0.6])
  sparkline(sx, [3, 4.2, 3.8, 5.5, 5.1, 6.8, 6.2, 7.9, 8.4, 9.6], x0 + q * 2, my + q * 6, mw - q * 4, mh - q * 9, k(T, 0.4, 1.6), pal.a1, { lw: q * 0.35 })
  // 右列表
  const lx = x0 + mw + q * 2
  const lw = w - mw - q * 2
  fillR(c, lx, my, lw, mh, q * 1.2, pal.dark ? 'rgba(255,255,255,0.03)' : '#ffffff')
  strokeR(c, lx, my, lw, mh, q * 1.2, pal.line2, 1)
  tx(c, '最新订单', lx + q * 1.6, my + q * 2.6, { size: q * 1.4, weight: 600, color: pal.fg })
  for (let i = 0; i < 5; i++) {
    const yy = my + q * (6.5 + i * 4.2)
    if (yy > my + mh - q * 2) break
    const a = k(T, 0.5 + i * 0.08, 0.6)
    avatar(sx, lx + q * 2.6, yy, q * 1.2, i + 3, '张李王赵陈'[i], { a })
    skel(sx, lx + q * 4.6, yy - q * 0.5, lw * 0.4, q * 1, q * 0.5, T + i)
    tx(c, ['¥299', '¥1,280', '¥89', '¥560', '¥2,400'][i], lx + lw - q * 1.6, yy, { size: q * 1.25, weight: 600, color: pal.fg, align: 'right', a })
  }
}

function editor(sx: Sx, b: Box, T: number): void {
  const { c, pal } = sx
  const q = b.w / 100
  // 顶栏
  c.fillStyle = pal.dark ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.025)'
  c.fillRect(b.x, b.y, b.w, q * 4.5)
  fillR(c, b.x + q * 1.6, b.y + q * 1.1, q * 2.4, q * 2.4, q * 0.6, gradX(c, b.x, b.x + q * 4, [pal.a1, pal.a2]))
    ;['文件', '编辑', '素材', 'AI 剪辑', '导出'].forEach((s, i) => tx(c, s, b.x + q * (5.5 + i * 6.2), b.y + q * 2.3, { size: q * 1.3, weight: i === 3 ? 700 : 500, color: i === 3 ? pal.a1 : pal.fg2 }))
  // 素材库
  const top = b.y + q * 5.5
  const binW = b.w * 0.24
  const tlH = b.h * 0.36
  const midH = b.h - (top - b.y) - tlH - q * 1.5
  for (let i = 0; i < 6; i++) {
    const tw = (binW - q * 4) / 2
    const th = tw * 0.6
    const xx = b.x + q * 1.5 + (i % 2) * (tw + q)
    const yy = top + q * 1 + Math.floor(i / 2) * (th + q * 2.4)
    if (yy + th > top + midH) break
    const a = k(T, 0.1 + i * 0.06, 0.6)
    c.globalAlpha *= 1
    fillR(c, xx, yy, tw, th, q * 0.6, gradY(c, yy, yy + th, [mix(avaColor(i + 1), '#000', 0.25), mix(avaColor(i + 3), '#000', 0.6)]))
    if (a < 1) fillR(c, xx, yy, tw, th, q * 0.6, al(pal.dark ? '#0c0e16' : '#fbfcfe', 1 - a))
    skel(sx, xx, yy + th + q * 0.6, tw * 0.7, q * 0.7, q * 0.35, T + i)
  }
  // 预览
  const px = b.x + binW + q
  const pw = b.w - binW - q * 2.5
  const ph = Math.min(midH - q, pw * 0.56)
  const pvw = ph / 0.5625
  const pvx = px + (pw - pvw) / 2
  fillR(c, pvx, top + q * 0.5, pvw, ph, q * 0.6, gradY(c, top, top + ph, ['#1f2a5a', '#0d1229']))
  glow(c, pvx + pvw * 0.62, top + ph * 0.4, ph * 0.6, pal.a1, 0.55)
  circ(c, pvx + pvw * 0.5, top + ph * 0.5, q * 2.4, 'rgba(255,255,255,0.18)')
  c.beginPath()
  c.moveTo(pvx + pvw * 0.5 - q * 0.7, top + ph * 0.5 - q * 1.1)
  c.lineTo(pvx + pvw * 0.5 + q * 1.2, top + ph * 0.5)
  c.lineTo(pvx + pvw * 0.5 - q * 0.7, top + ph * 0.5 + q * 1.1)
  c.closePath()
  c.fillStyle = '#fff'
  c.fill()
  // 时间线
  const ty = b.y + b.h - tlH
  c.fillStyle = pal.dark ? 'rgba(255,255,255,0.02)' : 'rgba(15,23,42,0.02)'
  c.fillRect(b.x, ty, b.w, tlH)
  line(c, b.x, ty, b.x + b.w, ty, pal.line2, 1)
  const tracks = 4
  const rowH = (tlH - q * 4) / tracks
  const cols = [pal.a1, pal.a2, pal.a3, '#f59e0b']
  for (let r = 0; r < tracks; r++) {
    const yy = ty + q * 3 + r * rowH
    tx(c, ['V2', 'V1', 'A1', 'A2'][r], b.x + q * 1.5, yy + rowH / 2, { size: q * 1.1, weight: 600, color: pal.mute })
    let xx = b.x + q * 5
    for (let i = 0; i < 6; i++) {
      const cw = q * (6 + Math.floor(((r * 7 + i * 3) % 5) * 2.5))
      const kk = k(T, 0.2 + r * 0.12 + i * 0.07, 0.5)
      if (kk > 0.01 && xx < b.x + b.w - q) {
        const col = cols[r]
        fillR(c, xx, yy + rowH * 0.12, Math.min(cw, b.x + b.w - q - xx) * kk, rowH * 0.76, q * 0.5, r >= 2 ? al(col, 0.32) : al(col, 0.7))
        if (r >= 2) {
          c.save()
          c.beginPath()
          c.rect(xx, yy, Math.min(cw, b.x + b.w - q - xx) * kk, rowH)
          c.clip()
          for (let j = 0; j < cw / (q * 0.5); j++) {
            const hh = rowH * 0.6 * (0.2 + 0.8 * Math.abs(Math.sin(j * 1.7 + i + r)))
            c.fillStyle = al(col, 0.9)
            c.fillRect(xx + j * q * 0.5, yy + rowH / 2 - hh / 2, q * 0.25, hh)
          }
          c.restore()
        }
      }
      xx += cw + q * 0.5
    }
  }
  const ph0 = b.x + q * 5 + ((T * 0.12) % 1) * (b.w - q * 7)
  line(c, ph0, ty + q * 1.2, ph0, b.y + b.h - q, '#ff4d6d', Math.max(1.2, q * 0.25))
  circ(c, ph0, ty + q * 1.2, q * 0.6, '#ff4d6d')
}

function docs(sx: Sx, b: Box, T: number): void {
  const { c, pal } = sx
  const q = b.w / 100
  const sw = sidebar(sx, b, q, 1, ['首页', '产品文档', '会议纪要', '路线图', '模板'], ['home', 'file-text', 'notebook', 'route', 'layout-grid'])
  const x0 = b.x + sw + q * 8
  const w = b.w - sw - q * 16
  tx(c, '产品需求 · v2.0', x0, b.y + q * 7, { size: q * 3.2, weight: 800, color: pal.fg, maxW: w })
  tx(c, '最近编辑：刚刚 · 3 人在看', x0, b.y + q * 10.6, { size: q * 1.2, weight: 500, color: pal.mute })
    ;[0, 1, 2].forEach((i) => avatar(sx, x0 + w - q * (2 + i * 2.2), b.y + q * 7, q * 1.3, i + 4, 'ABC'[i], { ring: pal.dark ? '#0c0e16' : '#fff' }))
  let y = b.y + q * 15
  for (let i = 0; i < 9 && y < b.y + b.h - q * 4; i++) {
    const kk = k(T, 0.15 + i * 0.07, 0.6)
    if (i === 3) {
      // AI 建议块
      const bh = q * 9
      fillR(c, x0 - q, y - q, w + q * 2, bh, q * 1, al(pal.a1, 0.1 * kk))
      strokeR(c, x0 - q, y - q, w + q * 2, bh, q * 1, al(pal.a1, 0.4 * kk), 1)
      ico(c, 'sparkles', x0 + q * 0.8, y + q * 1.2, q * 1.8, pal.a1, { lw: 2, a: kk })
      tx(c, 'AI 帮你写', x0 + q * 2.6, y + q * 1.3, { size: q * 1.3, weight: 700, color: pal.a1, a: kk })
      skel(sx, x0 + q * 0.8, y + q * 3.8, w * 0.85 * kk, q * 1, q * 0.5, T)
      skel(sx, x0 + q * 0.8, y + q * 5.8, w * 0.6 * kk, q * 1, q * 0.5, T + 0.3)
      y += bh + q * 1.5
      continue
    }
    skel(sx, x0, y, w * (i % 3 === 2 ? 0.55 : 0.95) * kk, q * 1.1, q * 0.55, T + i * 0.2)
    y += q * 3
  }
}

function chat(sx: Sx, b: Box, T: number): void {
  const { c, pal } = sx
  const q = b.w / 100
  const sw = sidebar(sx, b, q, 2, ['# 全员', '# 产品', '# 设计', '# 增长', '私信'], ['message-circle', 'message-circle', 'message-circle', 'message-circle', 'mail'])
  const x0 = b.x + sw + q * 3
  const w = b.w - sw - q * 6
  tx(c, '# 设计', x0, b.y + q * 4, { size: q * 2, weight: 700, color: pal.fg })
  line(c, b.x + sw, b.y + q * 7, b.x + b.w, b.y + q * 7, pal.line2, 1)
  const msgs = [
    { who: '林', me: false, w: 0.5 },
    { who: '我', me: true, w: 0.38 },
    { who: '周', me: false, w: 0.62 },
    { who: '我', me: true, w: 0.3 }
  ]
  let y = b.y + q * 11
  msgs.forEach((m, i) => {
    const kk = k(T, 0.2 + i * 0.35, 0.5)
    if (kk <= 0.01) return
    const bw = w * m.w
    const bh = q * 6
    const bx = m.me ? x0 + w - bw : x0 + q * 4
    c.save()
    c.globalAlpha *= kk
    c.translate(0, (1 - kk) * q * 2)
    if (!m.me) avatar(sx, x0 + q * 1.5, y + q * 1.5, q * 1.5, i + 1, m.who)
    fillR(c, bx, y, bw, bh, q * 1.6, m.me ? gradX(c, bx, bx + bw, [pal.a1, mix(pal.a1, pal.a2, 0.5)]) : pal.dark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.05)')
    skel(sx, bx + q * 1.6, y + q * 1.8, bw * 0.75, q * 0.9, q * 0.45, T + i)
    skel(sx, bx + q * 1.6, y + q * 3.6, bw * 0.45, q * 0.9, q * 0.45, T + i + 0.4)
    c.restore()
    y += bh + q * 2.4
  })
  const iy = b.y + b.h - q * 6
  fillR(c, x0, iy, w, q * 4, q * 1.2, pal.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)')
  strokeR(c, x0, iy, w, q * 4, q * 1.2, pal.line, 1)
  tx(c, '发消息到 # 设计', x0 + q * 1.6, iy + q * 2, { size: q * 1.3, weight: 500, color: pal.mute })
  ico(c, 'send', x0 + w - q * 2.4, iy + q * 2, q * 1.8, pal.a1, { lw: 2 })
}

function kanban(sx: Sx, b: Box, T: number): void {
  const { c, pal } = sx
  const q = b.w / 100
  tx(c, '迭代 24', b.x + q * 3, b.y + q * 4, { size: q * 2.2, weight: 700, color: pal.fg })
  const cols = [
    ['待办', pal.mute, 3],
    ['进行中', pal.a2, 2],
    ['评审', pal.a1, 2],
    ['完成', pal.ok, 3]
  ] as const
  const cw = (b.w - q * 6 - q * 2 * 3) / 4
  cols.forEach(([name, col, n], i) => {
    const x = b.x + q * 3 + i * (cw + q * 2)
    const y = b.y + q * 8
    fillR(c, x, y, cw, b.h - q * 11, q * 1.2, pal.dark ? 'rgba(255,255,255,0.025)' : 'rgba(15,23,42,0.025)')
    circ(c, x + q * 1.6, y + q * 2.2, q * 0.5, col)
    tx(c, name, x + q * 2.8, y + q * 2.3, { size: q * 1.3, weight: 600, color: pal.fg2 })
    for (let j = 0; j < n; j++) {
      const kk = k(T, 0.15 + i * 0.1 + j * 0.08, 0.6)
      const yy = y + q * 4.5 + j * q * 9 + (1 - kk) * q * 2
      c.save()
      c.globalAlpha *= kk
      fillR(c, x + q, yy, cw - q * 2, q * 8, q * 0.9, pal.dark ? 'rgba(255,255,255,0.06)' : '#ffffff')
      strokeR(c, x + q, yy, cw - q * 2, q * 8, q * 0.9, pal.line2, 1)
      fillR(c, x + q * 2, yy + q * 1.4, q * 4, q * 1.2, q * 0.6, al(col === pal.mute ? pal.a3 : col, 0.25))
      skel(sx, x + q * 2, yy + q * 3.6, (cw - q * 4) * 0.85, q * 0.9, q * 0.45, T + i + j)
      avatar(sx, x + cw - q * 3, yy + q * 6, q * 1, i * 3 + j, '')
      c.restore()
    }
  })
}

function analytics(sx: Sx, b: Box, T: number): void {
  const { c, pal } = sx
  const q = b.w / 100
  const sw = sidebar(sx, b, q, 3, ['概览', '流量', '留存', '报表', '设置'], ['layout-dashboard', 'world', 'users', 'chart-pie', 'settings'])
  const x0 = b.x + sw + q * 3
  const w = b.w - sw - q * 6
  topbar(sx, x0, b.y + q * 4, w, q, '分析')
  // 柱状
  const y0 = b.y + q * 8
  const h0 = (b.h - q * 11) * 0.55
  const bw = w * 0.6
  fillR(c, x0, y0, bw, h0, q * 1.2, pal.dark ? 'rgba(255,255,255,0.03)' : '#ffffff')
  strokeR(c, x0, y0, bw, h0, q * 1.2, pal.line2, 1)
  const vals = [42, 58, 51, 66, 72, 69, 84, 90, 78, 96]
  const n = vals.length
  const gw = (bw - q * 4) / n
  vals.forEach((v, i) => {
    const kk = k(T, 0.2 + i * 0.05, 0.8)
    const bh = (h0 - q * 7) * (v / 100) * kk
    fillR(c, x0 + q * 2 + i * gw + gw * 0.2, y0 + h0 - q * 2 - bh, gw * 0.6, bh, q * 0.5, gradY(c, y0 + h0 - bh, y0 + h0, [i === n - 1 ? pal.a1 : al(pal.a1, 0.55), al(pal.a1, 0.15)]))
  })
  tx(c, '周活跃', x0 + q * 1.8, y0 + q * 2.4, { size: q * 1.3, weight: 600, color: pal.fg })
  // 环形
  const dx = x0 + bw + q * 2
  const dw = w - bw - q * 2
  fillR(c, dx, y0, dw, h0, q * 1.2, pal.dark ? 'rgba(255,255,255,0.03)' : '#ffffff')
  strokeR(c, dx, y0, dw, h0, q * 1.2, pal.line2, 1)
  const r = Math.min(dw, h0) * 0.3
  const cx = dx + dw / 2
  const cy = y0 + h0 / 2 + q
  const segs = [0.46, 0.3, 0.24]
  let a0 = -Math.PI / 2
  segs.forEach((s, i) => {
    const kk = k(T, 0.3 + i * 0.12, 0.9)
    const a1 = a0 + Math.PI * 2 * s * kk
    c.beginPath()
    c.arc(cx, cy, r, a0, a1)
    c.strokeStyle = [pal.a1, pal.a2, pal.a3][i]
    c.lineWidth = r * 0.32
    c.stroke()
    a0 += Math.PI * 2 * s
  })
  numTx(c, '46%', cx, cy, { size: r * 0.42, weight: 700, color: pal.fg, align: 'center' })
  // 表格
  const ty = y0 + h0 + q * 2
  const th = b.y + b.h - ty - q * 3
  fillR(c, x0, ty, w, th, q * 1.2, pal.dark ? 'rgba(255,255,255,0.03)' : '#ffffff')
  strokeR(c, x0, ty, w, th, q * 1.2, pal.line2, 1)
  for (let i = 0; i < 4; i++) {
    const yy = ty + q * (2.8 + i * 3.6)
    if (yy > ty + th - q) break
    const kk = k(T, 0.5 + i * 0.07, 0.5)
    circ(c, x0 + q * 2.2, yy, q * 0.5, [pal.a1, pal.a2, pal.a3, pal.ok][i])
    skel(sx, x0 + q * 3.6, yy - q * 0.45, w * 0.25 * kk, q * 0.9, q * 0.45, T + i)
    bar(sx, x0 + w * 0.45, yy - q * 0.4, w * 0.4, q * 0.8, kk * [0.8, 0.62, 0.45, 0.3][i], [pal.a1, pal.a2, pal.a3, pal.ok][i])
  }
}

function landing(sx: Sx, b: Box, T: number): void {
  const { c, pal } = sx
  const q = b.w / 100
  glow(c, b.x + b.w * 0.5, b.y + b.h * 0.15, b.w * 0.5, pal.a1, 0.35)
  fillR(c, b.x + q * 3, b.y + q * 2.4, q * 2.4, q * 2.4, q * 0.6, gradX(c, b.x, b.x + q * 5, [pal.a1, pal.a2]))
  tx(c, 'Acme', b.x + q * 6.2, b.y + q * 3.6, { size: q * 1.6, weight: 700, color: pal.fg })
    ;['产品', '价格', '案例', '文档'].forEach((s, i) => tx(c, s, b.x + b.w * 0.36 + i * q * 7, b.y + q * 3.6, { size: q * 1.3, weight: 500, color: pal.fg2 }))
  fillR(c, b.x + b.w - q * 13, b.y + q * 2, q * 10, q * 3.2, q * 1.6, pal.fg)
  tx(c, '免费试用', b.x + b.w - q * 8, b.y + q * 3.65, { size: q * 1.2, weight: 650, color: pal.dark ? '#0b0d14' : '#fff', align: 'center' })
  const kk = k(T, 0.1, 0.9)
  fillR(c, b.x + b.w / 2 - q * 9, b.y + q * 10, q * 18, q * 2.8, q * 1.4, al(pal.a1, 0.14))
  tx(c, '✦ 全新 2.0 发布', b.x + b.w / 2, b.y + q * 11.45, { size: q * 1.2, weight: 600, color: pal.a1, align: 'center' })
    ;[0.62, 0.48].forEach((ww, i) => fillR(c, b.x + b.w * (0.5 - ww / 2), b.y + q * (16 + i * 5.6), b.w * ww * kk, q * 4, q * 1, i === 0 ? pal.fg : gradX(c, b.x + b.w * 0.26, b.x + b.w * 0.74, [pal.a1, pal.a2])))
  skel(sx, b.x + b.w * 0.3, b.y + q * 29, b.w * 0.4, q * 1.1, q * 0.55, T)
  fillR(c, b.x + b.w / 2 - q * 11, b.y + q * 33, q * 10, q * 3.6, q * 1, gradX(c, 0, b.w, [pal.a1, pal.a2]))
  strokeR(c, b.x + b.w / 2 + q, b.y + q * 33, q * 10, q * 3.6, q * 1, pal.line, 1)
  const iy = b.y + q * 40
  const iw = b.w * 0.76
  const ih = b.y + b.h - iy + q * 4
  fillR(c, b.x + (b.w - iw) / 2, iy + (1 - k(T, 0.4, 1)) * q * 6, iw, ih, q * 1.4, pal.dark ? 'rgba(255,255,255,0.04)' : '#ffffff')
  strokeR(c, b.x + (b.w - iw) / 2, iy + (1 - k(T, 0.4, 1)) * q * 6, iw, ih, q * 1.4, pal.line, 1)
  dashboard(sx, { x: b.x + (b.w - iw) / 2 + q, y: iy + q + (1 - k(T, 0.4, 1)) * q * 6, w: iw - q * 2, h: ih }, T - 0.4)
}

function mobile(sx: Sx, b: Box, T: number): void {
  const { c, pal } = sx
  const q = b.w / 100
  tx(c, '9:41', b.x + q * 8, b.y + q * 6, { size: q * 4, weight: 650, color: pal.fg })
  tx(c, '早上好，小林', b.x + q * 7, b.y + q * 17, { size: q * 6, weight: 800, color: pal.fg })
  tx(c, '今天有 3 个任务', b.x + q * 7, b.y + q * 23, { size: q * 3.6, weight: 500, color: pal.fg2 })
  const cy = b.y + q * 29
  const ch = q * 34
  fillR(c, b.x + q * 6, cy, b.w - q * 12, ch, q * 5, gradX(c, b.x, b.x + b.w, [pal.a1, mix(pal.a1, pal.a2, 0.7)]))
  glow(c, b.x + b.w * 0.8, cy + ch * 0.2, ch * 0.7, '#ffffff', 0.25)
  tx(c, '本周进度', b.x + q * 11, cy + q * 7, { size: q * 3.6, weight: 600, color: 'rgba(255,255,255,0.8)' })
  numTx(c, `${Math.round(78 * k(T, 0.2, 1.2))}%`, b.x + q * 11, cy + q * 16, { size: q * 10, weight: 800, color: '#fff' })
  bar(sx, b.x + q * 11, cy + q * 25, b.w - q * 22, q * 2.6, 0.78 * k(T, 0.3, 1.2), '#ffffff')
  for (let i = 0; i < 3; i++) {
    const yy = cy + ch + q * (6 + i * 14)
    const kk = k(T, 0.4 + i * 0.1, 0.6)
    if (yy + q * 11 > b.y + b.h - q * 16) break
    c.save()
    c.globalAlpha *= kk
    fillR(c, b.x + q * 6, yy, b.w - q * 12, q * 11, q * 3.5, pal.dark ? 'rgba(255,255,255,0.06)' : '#ffffff')
    fillR(c, b.x + q * 9, yy + q * 2.5, q * 6, q * 6, q * 1.8, al(avaColor(i + 2), 0.25))
    ico(c, ['video', 'message-circle', 'chart-line'][i], b.x + q * 12, yy + q * 5.5, q * 3.6, avaColor(i + 2), { lw: 2 })
    skel(sx, b.x + q * 18, yy + q * 3.4, b.w * 0.42, q * 1.6, q * 0.8, T + i)
    skel(sx, b.x + q * 18, yy + q * 6.6, b.w * 0.26, q * 1.4, q * 0.7, T + i + 0.3)
    c.restore()
  }
  const by = b.y + b.h - q * 13
  line(c, b.x, by, b.x + b.w, by, pal.line2, 1)
    ;['home', 'search', 'chart-bar', 'user'].forEach((n, i) => ico(c, n, b.x + b.w * (0.14 + i * 0.24), by + q * 6, q * 5, i === 0 ? pal.a1 : pal.mute, { lw: 2 }))
}

/** 截图上的一块「高亮区」（聚光：其余压暗，这一块描边发光） */
export function spotlight(sx: Sx, b: Box, r: number, k: number, color = sx.pal.a1): void {
  if (k <= 0.002) return
  const { c } = sx
  c.save()
  c.fillStyle = `rgba(0,0,0,${0.5 * k})`
  c.beginPath()
  c.rect(-sx.w, -sx.h, sx.w * 3, sx.h * 3)
  c.moveTo(b.x + r, b.y)
  c.arcTo(b.x, b.y, b.x, b.y + b.h, r)
  c.arcTo(b.x, b.y + b.h, b.x + b.w, b.y + b.h, r)
  c.arcTo(b.x + b.w, b.y + b.h, b.x + b.w, b.y, r)
  c.arcTo(b.x + b.w, b.y, b.x, b.y, r)
  c.closePath()
  c.fill('evenodd')
  c.restore()
  c.save()
  c.shadowColor = al(color, 0.9)
  c.shadowBlur = sx.u * 2 * k
  strokeR(c, b.x, b.y, b.w, b.h, r, al(color, k), Math.max(1.5, sx.u * 0.25))
  c.restore()
}

/** 一组点连成的平滑曲线下的渐变面积（给大图用） */
export function areaChart(sx: Sx, vals: number[], b: Box, kk: number, color: string, o: { grid?: boolean; lw?: number } = {}): Pt | null {
  const { c, pal, u } = sx
  if (o.grid !== false) for (let i = 0; i <= 4; i++) line(c, b.x, b.y + (b.h * i) / 4, b.x + b.w, b.y + (b.h * i) / 4, pal.line2, 1, [u * 0.5, u * 0.7])
  const end = sparkline(sx, vals, b.x, b.y, b.w, b.h, kk, color, { lw: o.lw ?? u * 0.4 })
  return end
}

