/**
 * 三维动效 风格6「SaaS 网页动效」· 卡片版块类（16 款）：
 * 便当格、三列卖点、单卡聚焦、价格方案、用户评价、评价墙、客户墙、方案对比表、常见问答、卡片扇开、翻卡对比、聚光卡片、功能清单、新旧对比、行动号召、品牌落版。
 */
import { I, R, T } from './fxWgKit'
import {
  EZ,
  H,
  TAU,
  accentFill,
  al,
  appIcon,
  avaColor,
  avatar,
  beam,
  button,
  c01,
  checkDot,
  chip,
  circ,
  coverImg,
  cursor,
  cursorAt,
  fillR,
  glass,
  glow,
  gradX,
  gradY,
  ico,
  items,
  lerp,
  line,
  measureT,
  mix,
  numTx,
  para,
  reveal,
  rrect,
  skel,
  sparkline,
  strokeR,
  tx,
  type Box,
  type SaasDesign,
  type Sx
} from './fxEb7SaasKit'

const split2 = (s: string): [string, string] => {
  const i = s.search(/[:：]/)
  return i < 0 ? [s, ''] : [s.slice(0, i), s.slice(i + 1)]
}
/** 卡片入场：从下面浮上来 + 淡入 + 轻微放大 */
function rise(sx: Sx, at: number, b: Box, dur = 0.7): number {
  const k = EZ.out(c01((sx.T - at) / dur))
  if (k <= 0.002) return 0
  const c = sx.c
  c.globalAlpha *= k
  c.translate(b.x + b.w / 2, b.y + b.h / 2 + (1 - k) * sx.u * 5)
  c.scale(lerp(0.96, 1, k), lerp(0.96, 1, k))
  c.translate(-(b.x + b.w / 2), -(b.y + b.h / 2))
  return k
}

/** 便当格里每一格的小动画 */
function bentoArt(sx: Sx, kind: number, b: Box, col: string): void {
  const { c, u, pal, t } = sx
  switch (kind % 6) {
    case 0: {
      const vals = [3, 4, 3.6, 5, 4.6, 6.2, 7, 8.4]
      sparkline(sx, vals, b.x, b.y, b.w, b.h, EZ.out(c01((sx.T - 0.6) / 1.4)), col, { lw: u * 0.35 })
      return
    }
    case 1: {
      for (let i = 0; i < 3; i++) {
        const y = b.y + (b.h * (i + 0.5)) / 3
        const kk = EZ.out(c01((sx.T - 0.6 - i * 0.15) / 0.5))
        fillR(c, b.x, y - u * 1.6, b.w * kk, u * 3.2, u * 1, pal.dark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)')
        circ(c, b.x + u * 1.8, y, u * 0.9, al(avaColor(i + 2), kk))
        skel(sx, b.x + u * 3.6, y - u * 0.4, b.w * 0.5 * kk, u * 0.8, u * 0.4, t + i)
      }
      return
    }
    case 2: {
      const r = Math.min(b.w, b.h) * 0.36
      const cx = b.x + b.w / 2
      const cy = b.y + b.h / 2
      c.beginPath()
      c.arc(cx, cy, r, 0, TAU)
      c.strokeStyle = al(col, 0.16)
      c.lineWidth = r * 0.22
      c.stroke()
      c.beginPath()
      c.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * 0.78 * EZ.out(c01((sx.T - 0.6) / 1.2)))
      c.strokeStyle = col
      c.lineCap = 'round'
      c.stroke()
      numTx(c, `${Math.round(78 * EZ.out(c01((sx.T - 0.6) / 1.2)))}%`, cx, cy, { size: r * 0.5, weight: 800, color: pal.fg, align: 'center' })
      return
    }
    case 3: {
      const n = 5
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + t * 0.4
        const x = b.x + b.w / 2 + Math.cos(a) * b.w * 0.3
        const y = b.y + b.h / 2 + Math.sin(a) * b.h * 0.3
        line(c, b.x + b.w / 2, b.y + b.h / 2, x, y, al(col, 0.3), 1)
        appIcon(sx, ['video', 'music', 'photo', 'message-circle', 'cloud'][i], x, y, u * 3.4, avaColor(i))
      }
      appIcon(sx, 'sparkles', b.x + b.w / 2, b.y + b.h / 2, u * 4.4, col)
      return
    }
    case 4: {
      const n = 14
      for (let i = 0; i < n; i++) {
        const h = b.h * (0.25 + 0.7 * Math.abs(Math.sin(i * 0.9 + t * 3)))
        fillR(c, b.x + (b.w * i) / n, b.y + b.h / 2 - h / 2, b.w / n * 0.5, h, u * 0.3, al(col, 0.85))
      }
      return
    }
    default: {
      const s = Math.min(b.w, b.h) * 0.5
      c.save()
      c.translate(b.x + b.w / 2, b.y + b.h / 2)
      c.rotate(Math.sin(t * 0.8) * 0.1)
      glass(sx, -s / 2, -s / 2, s, s, s * 0.2, { strong: true })
      ico(c, 'lock', 0, 0, s * 0.45, col, { lw: 2 })
      c.restore()
    }
  }
}

export const CARD_DESIGNS: SaasDesign[] = [
  {
    id: 'bento',
    cn: '便当格',
    note: '官网最常见的 Bento 网格：五六块大小不一的玻璃格依次亮起，每格一个标题 + 小动画（折线、列表、环形、集成、声波、安全锁），鼠标扫过的那格边框流光',
    cat: 'card',
    sec: 6,
    still: 2.8,
    params: [T('title', '上方标题（空 = 不要）', '一个平台，全部搞定'), T('items', '格子（/ 分开，每格「标题：说明」，5–6 格）', '增长分析：每条视频的表现/任务清单：AI 自动排期/完成率：本周 78%/全平台集成：一处管理/智能配音：40 种声音/企业安全：数据加密')],
    sounds: [{ at: 0.2, sfx: 'whoosh-soft', gain: -18 }, { at: 0.5, sfx: 'pop', gain: -22 }, { at: 0.8, sfx: 'pop', gain: -22 }, { at: 1.1, sfx: 'pop', gain: -22 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const list = items(sx.s('items')).slice(0, 6).map(split2)
      const title = sx.s('title')
      const P = sx.P
      const top = title ? sx.h * (P ? 0.16 : 0.2) : sx.h * 0.06
      if (title) reveal(sx, title, sx.w / 2, top - u * (P ? 1.6 : 2.6), { size: u * (P ? 4.2 : 4.6), weight: 760, maxW: sx.w * 0.86, at: 0, lines: 2 })
      const area: Box = { x: sx.w * 0.06, y: top + u * 3, w: sx.w * 0.88, h: sx.h - top - u * 3 - sx.h * 0.05 }
      const g = u * 1.8
      const cells: Box[] = []
      if (P) {
        const rh = (area.h - g * 3) / 4
        const cw = (area.w - g) / 2
        cells.push({ x: area.x, y: area.y, w: area.w, h: rh })
        cells.push({ x: area.x, y: area.y + rh + g, w: cw, h: rh })
        cells.push({ x: area.x + cw + g, y: area.y + rh + g, w: cw, h: rh })
        cells.push({ x: area.x, y: area.y + (rh + g) * 2, w: cw, h: rh })
        cells.push({ x: area.x + cw + g, y: area.y + (rh + g) * 2, w: cw, h: rh })
        cells.push({ x: area.x, y: area.y + (rh + g) * 3, w: area.w, h: rh })
      } else {
        const cw = (area.w - g * 3) / 4
        const rh = (area.h - g) / 2
        cells.push({ x: area.x, y: area.y, w: cw * 2 + g, h: rh })
        cells.push({ x: area.x + (cw + g) * 2, y: area.y, w: cw, h: rh })
        cells.push({ x: area.x + (cw + g) * 3, y: area.y, w: cw, h: rh * 2 + g })
        cells.push({ x: area.x, y: area.y + rh + g, w: cw, h: rh })
        cells.push({ x: area.x + cw + g, y: area.y + rh + g, w: cw, h: rh })
        cells.push({ x: area.x + (cw + g) * 2, y: area.y + rh + g, w: cw, h: rh })
      }
      const cols = [pal.a1, pal.a2, pal.a3, pal.ok, pal.a1, pal.warn]
      const hover = Math.floor((t * 0.6) % list.length)
      list.forEach(([name, desc], i) => {
        const b = cells[i]
        if (!b) return
        c.save()
        if (rise(sx, 0.3 + i * 0.12, b) <= 0) {
          c.restore()
          return
        }
        glass(sx, b.x, b.y, b.w, b.h, u * 1.8, { strong: true })
        if (sx.T > 1.8 && i === hover) beam(sx, b.x, b.y, b.w, b.h, u * 1.8, (t * 0.6) % 1, { c1: cols[i], c2: pal.a2 })
        const pad = u * 2.2
        tx(c, name, b.x + pad, b.y + pad + u * 0.8, { size: Math.min(u * 2.1, b.w * 0.09), weight: 700, color: pal.fg, maxW: b.w - pad * 2 })
        tx(c, desc, b.x + pad, b.y + pad + u * 3.8, { size: Math.min(u * 1.55, b.w * 0.07), weight: 450, color: pal.fg2, maxW: b.w - pad * 2 })
        const art: Box = { x: b.x + pad, y: b.y + pad + u * 6.4, w: b.w - pad * 2, h: b.h - pad * 2 - u * 6.6 }
        if (art.h > u * 3) bentoArt(sx, i, art, cols[i % cols.length])
        c.restore()
      })
    }
  },
  {
    id: 'features3',
    cn: '三列卖点',
    note: '三张卖点卡并排（竖屏上下排）：渐变图标方块、标题、两行说明，依次浮上来，图标轻轻上下浮动',
    cat: 'card',
    sec: 5,
    still: 2.2,
    params: [T('items', '卖点（/ 分开，每条「图标:标题：说明」，图标可省）', 'bolt:秒级预览：再长的工程也不卡/sparkles:AI 助手：一句话改完整条片子/users:团队协作：评论、审片、版本都在线')],
    sounds: [{ at: 0.2, sfx: 'pop', gain: -20 }, { at: 0.4, sfx: 'pop', gain: -20 }, { at: 0.6, sfx: 'pop', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const list = items(sx.s('items')).slice(0, 4).map((s) => {
        const m = /^([a-z0-9-]+):(.*)$/.exec(s)
        const [title, desc] = split2(m ? m[2] : s)
        return { icon: m ? m[1] : 'sparkles', title, desc }
      })
      const n = list.length
      const P = sx.P
      const gap = u * 2.6
      const W0 = sx.w * 0.86
      const cw = P ? W0 : (W0 - gap * (n - 1)) / n
      const ch = P ? Math.min(u * 16, (sx.h * 0.84 - gap * (n - 1)) / n) : Math.min(cw * 0.95, sx.h * 0.6)
      const total = P ? ch * n + gap * (n - 1) : W0
      const cols = [pal.a1, pal.a2, pal.a3, pal.ok]
      list.forEach((d, i) => {
        const b: Box = P ? { x: sx.w / 2 - cw / 2, y: sx.h / 2 - total / 2 + i * (ch + gap), w: cw, h: ch } : { x: sx.w / 2 - W0 / 2 + i * (cw + gap), y: sx.h / 2 - ch / 2, w: cw, h: ch }
        c.save()
        if (rise(sx, 0.15 + i * 0.18, b) > 0) {
          glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true, tint: cols[i % 4] })
          const pad = u * 2.8
          const is = u * 6.4
          const fl = Math.sin(t * 1.5 + i) * u * 0.4
          const ix = P ? b.x + pad + is / 2 : b.x + pad + is / 2
          const iy = P ? b.y + b.h / 2 + fl : b.y + pad + is / 2 + fl
          glow(c, ix, iy, is, cols[i % 4], 0.3)
          appIcon(sx, d.icon, ix, iy, is, cols[i % 4])
          const tx0 = P ? b.x + pad + is + u * 2.4 : b.x + pad
          const ty0 = P ? b.y + b.h / 2 - u * 1.8 : b.y + pad + is + u * 3.4
          tx(c, d.title, tx0, ty0, { size: u * 2.5, weight: 750, color: pal.fg, maxW: b.x + b.w - pad - tx0 })
          para(sx, d.desc, tx0, ty0 + u * 3.6, { size: u * 1.75, weight: 450, color: pal.fg2, maxW: b.x + b.w - pad - tx0, lh: 1.45, lines: 3 })
        }
        c.restore()
      })
    }
  },
  {
    id: 'spotcard',
    cn: '单卡聚焦',
    note: '一张大玻璃卡居中，边框一圈流光一直在转，卡里左边大标题 + 说明 + 文字按钮，右边一块渐变插画（截图位，可放图）',
    cat: 'card',
    sec: 5,
    still: 2,
    params: [T('kicker', '眉题', 'NEW'), T('title', '标题（/ 换行，**词** 渐变色）', '会自己剪辑的/**时间线**'), T('desc', '说明', '拖进素材，AI 自动识别精彩片段、对齐节拍、配好字幕。'), T('link', '文字按钮', '立即体验'), I('img1', '右边配图（不放 = 渐变插画）')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -16 }, { at: 0.5, sfx: 'reveal', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const P = sx.P
      const ar = P ? 0.78 : 1.9
      let w = sx.w * (P ? 0.88 : 0.82)
      let h = w / ar
      if (h > sx.h * 0.82) {
        h = sx.h * 0.82
        w = h * ar
      }
      const b: Box = { x: sx.w / 2 - w / 2, y: sx.h / 2 - h / 2, w, h }
      c.save()
      if (rise(sx, 0, b, 0.9) > 0) {
        glow(c, b.x + b.w * 0.7, b.y + b.h * 0.5, b.w * 0.5, pal.a1, 0.2)
        glass(sx, b.x, b.y, b.w, b.h, u * 2.6, { strong: true })
        beam(sx, b.x, b.y, b.w, b.h, u * 2.6, (t * 0.25) % 1, { len: 0.2 })
        const art: Box = P ? { x: b.x + u * 2.4, y: b.y + u * 2.4, w: b.w - u * 4.8, h: b.h * 0.44 } : { x: b.x + b.w * 0.52, y: b.y + u * 2.4, w: b.w * 0.48 - u * 2.4, h: b.h - u * 4.8 }
        c.save()
        c.beginPath()
        rrect(c, art.x, art.y, art.w, art.h, u * 1.8)
        c.clip()
        const pic = sx.pic('img1')
        if (pic) coverImg(c, pic, art.x, art.y, art.w, art.h, 0.5)
        else {
          c.fillStyle = gradY(c, art.y, art.y + art.h, [al(pal.a1, 0.55), al(pal.a2, 0.15)])
          c.fillRect(art.x, art.y, art.w, art.h)
          for (let i = 0; i < 5; i++) {
            const r = Math.min(art.w, art.h) * (0.15 + i * 0.12)
            c.beginPath()
            c.arc(art.x + art.w * 0.55 + Math.sin(t * 0.5 + i) * u, art.y + art.h * 0.5, r, 0, TAU)
            c.strokeStyle = al('#ffffff', 0.18 - i * 0.025)
            c.lineWidth = Math.max(1, u * 0.15)
            c.stroke()
          }
          appIcon(sx, 'sparkles', art.x + art.w * 0.55, art.y + art.h * 0.5, Math.min(art.w, art.h) * 0.28, pal.a1, { glowA: 0.5 })
        }
        c.restore()
        const tx0 = b.x + u * 4
        const tw = P ? b.w - u * 8 : b.w * 0.44
        const ty = P ? art.y + art.h + (b.h - art.h) * 0.42 : b.y + b.h * 0.46
        const box = reveal(sx, sx.s('title'), tx0, ty, { size: u * (P ? 4.4 : 5), weight: 770, maxW: tw, align: 'left', at: 0.3, lines: 3 })
        chip(sx, sx.s('kicker'), tx0, box.y - u * 3, { size: u * 1.3, dot: pal.a2, a: sx.k(0.2, 0.5) })
        const ph = para(sx, sx.s('desc'), tx0, box.y + box.h + u * 2.6, { size: u * 1.8, weight: 450, color: pal.fg2, maxW: tw, at: 0.7, lines: 3 })
        const lk = sx.k(1, 0.6)
        const ly = box.y + box.h + u * 4.6 + ph
        const lw = tx(c, sx.s('link'), tx0, ly, { size: u * 1.9, weight: 650, color: pal.a1, a: lk })
        ico(c, 'arrow-right', tx0 + lw + u * 1.6 + Math.sin(t * 3) * u * 0.3, ly, u * 2, pal.a1, { a: lk, lw: 2.2 })
      }
      c.restore()
    }
  },
  {
    id: 'pricing',
    cn: '价格方案',
    note: '三张价格卡依次浮上来，中间推荐款更高、带「最受欢迎」胶囊和边框流光，价格数字滚到位，每条权益前面打勾',
    cat: 'card',
    sec: 6,
    still: 2.8,
    params: [T('plans', '方案（/ 分开，每个「名字：价格：一句话」）', '入门：¥0：个人尝鲜/专业：¥99：创作者首选/团队：¥299：多人协作'), T('features', '权益（每个方案用 ; 分开，方案之间用 /）', '每月 10 条;720p 导出;基础模板/不限条数;4K 导出;AI 配音;去水印/全部专业功能;团队空间;审片批注;专属客服'), R('hot', '推荐第几个', 'text', 1, 3, 1, 2), T('per', '价格后缀', '/月')],
    sounds: [{ at: 0.2, sfx: 'whoosh-up', gain: -18 }, { at: 0.6, sfx: 'number-roll', gain: -18 }, { at: 1.4, sfx: 'bling', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const plans = items(sx.s('plans')).slice(0, 3).map((s) => s.split(/[:：]/))
      const feats = sx.s('features').split('/').map((s) => s.split(/[;；]/).map((x) => x.trim()).filter(Boolean))
      const hot = Math.round(sx.n('hot', 2)) - 1
      const n = plans.length
      const P = sx.P
      const gap = u * 2.4
      const W0 = sx.w * (P ? 0.9 : 0.84)
      const cw = P ? W0 : (W0 - gap * (n - 1)) / n
      const ch = P ? (sx.h * 0.9 - gap * (n - 1)) / n : Math.min(sx.h * 0.74, cw * 1.35)
      plans.forEach(([name, price, desc], i) => {
        const isHot = i === hot
        const lift = isHot && !P ? u * 2.4 : 0
        const b: Box = P ? { x: sx.w / 2 - cw / 2, y: sx.h * 0.05 + i * (ch + gap), w: cw, h: ch } : { x: sx.w / 2 - W0 / 2 + i * (cw + gap), y: sx.h / 2 - ch / 2 - lift, w: cw, h: ch + lift * 2 }
        c.save()
        if (rise(sx, 0.15 + i * 0.15, b) > 0) {
          if (isHot) glow(c, b.x + b.w / 2, b.y + b.h * 0.3, b.w, pal.a1, 0.25)
          glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true, tint: isHot ? pal.a1 : undefined })
          if (isHot) beam(sx, b.x, b.y, b.w, b.h, u * 2, (t * 0.3) % 1)
          const pad = u * 2.6
          tx(c, name ?? '', b.x + pad, b.y + pad + u * 0.8, { size: u * 2, weight: 700, color: isHot ? pal.a1 : pal.fg })
          if (isHot) chip(sx, '最受欢迎', b.x + b.w - pad, b.y + pad + u * 0.8, { size: u * 1.2, align: 'right', icon: 'flame', color: pal.fg, a: sx.k(1.2, 0.5) })
          const pk = EZ.out(c01((sx.T - 0.5 - i * 0.15) / 1))
          const py = b.y + pad + (P ? u * 5.4 : u * 7)
          const pw = numTx(c, `${price ?? ''}`.replace(/\d[\d,]*/, (m) => String(Math.round(Number(m.replace(/,/g, '')) * pk))), b.x + pad, py, { size: u * (P ? 4.2 : 5), weight: 800, color: pal.fg })
          tx(c, sx.s('per'), b.x + pad + pw + u * 0.6, py + u * 0.8, { size: u * 1.5, weight: 500, color: pal.mute })
          tx(c, desc ?? '', b.x + pad, py + u * (P ? 3.6 : 4.4), { size: u * 1.55, weight: 450, color: pal.fg2, maxW: b.w - pad * 2 })
          const list = feats[i] ?? []
          const fy0 = py + u * (P ? 6.6 : 8.4)
          const fh = P ? u * 3.2 : u * 3.8
          if (!P) line(c, b.x + pad, fy0 - u * 1.6, b.x + b.w - pad, fy0 - u * 1.6, pal.line2, 1)
          list.slice(0, P ? 3 : 5).forEach((f, j) => {
            const fx = P ? b.x + pad + (j % 3) * ((b.w - pad * 2) / 3) : b.x + pad
            const fy = P ? fy0 + u * 0.4 : fy0 + j * fh
            if (fy > b.y + b.h - u * 7.5) return
            checkDot(sx, fx + u * 1, fy, u * 0.95, c01((sx.T - 0.9 - i * 0.12 - j * 0.1) / 0.5), isHot ? pal.a1 : pal.ok)
            tx(c, f, fx + u * 2.6, fy, { size: u * 1.5, weight: 500, color: pal.fg, maxW: P ? (b.w - pad * 2) / 3 - u * 3 : b.w - pad * 2 - u * 3 })
          })
          if (!P) button(sx, isHot ? '立即开通' : '选择方案', b.x + b.w / 2, b.y + b.h - pad - u * 2.2, { size: u * 1.6, primary: isHot, w: b.w - pad * 2, a: sx.k(1 + i * 0.1, 0.5), shine: isHot ? ((t * 0.4) % 1.6) / 1.2 : undefined })
        }
        c.restore()
      })
    }
  },
  {
    id: 'testimonial',
    cn: '用户评价',
    note: '一张评价卡：五颗星一颗颗点亮、大引号、一段好评逐词浮出，下面头像 + 名字 + 身份，卡片背后一团柔光',
    cat: 'card',
    sec: 5.5,
    still: 3,
    params: [T('quote', '评价（**词** 渐变色）', '以前剪一条口播要一下午，现在**二十分钟**就能发出去，字幕连错别字都帮我改好了。'), T('name', '名字', '林小雨'), T('role', '身份', '美妆博主 · 120 万粉丝'), R('stars', '几颗星', 'text', 0, 5, 1, 5), I('img1', '头像（不放 = 首字头像）')],
    sounds: [{ at: 0.3, sfx: 'sparkle', gain: -20 }, { at: 0.8, sfx: 'reveal', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const P = sx.P
      const w = Math.min(sx.w * (P ? 0.88 : 0.64), u * 100)
      const h = Math.min(sx.h * 0.74, w * (P ? 1 : 0.56))
      const b: Box = { x: sx.w / 2 - w / 2, y: sx.h / 2 - h / 2, w, h }
      c.save()
      if (rise(sx, 0, b, 0.8) > 0) {
        glow(c, b.x + b.w * 0.2, b.y, b.w * 0.6, pal.a1, 0.18)
        glass(sx, b.x, b.y, b.w, b.h, u * 2.4, { strong: true })
        const pad = u * 3.6
        tx(c, '“', b.x + b.w - pad - u * 2, b.y + pad + u * 3, { size: u * 14, weight: 800, color: al(pal.a1, 0.25), align: 'center' })
        const stars = Math.round(sx.n('stars', 5))
        for (let i = 0; i < stars; i++) {
          const kk = EZ.back(c01((sx.T - 0.3 - i * 0.1) / 0.35))
          c.save()
          c.translate(b.x + pad + u * 1.2 + i * u * 3, b.y + pad + u * 1.2)
          c.scale(c01(kk), c01(kk))
          ico(c, 'star', 0, 0, u * 2.4, pal.warn, { fill: true })
          c.restore()
        }
        const box = reveal(sx, sx.s('quote'), b.x + pad, b.y + b.h * 0.47, { size: u * (P ? 2.6 : 2.7), weight: 650, maxW: b.w - pad * 2, align: 'left', at: 0.6, stagger: 0.025, lines: P ? 6 : 4, lh: 1.42, fill: pal.fg })
        const ay = Math.max(box.y + box.h + u * 4, b.y + b.h - pad - u * 1.6)
        const ak = sx.k(1.2, 0.6)
        avatar(sx, b.x + pad + u * 2.4, ay, u * 2.4, 3, sx.s('name'), { a: ak, img: sx.pic('img1') })
        tx(c, sx.s('name'), b.x + pad + u * 6, ay - u * 1.1, { size: u * 1.9, weight: 700, color: pal.fg, a: ak })
        tx(c, sx.s('role'), b.x + pad + u * 6, ay + u * 1.4, { size: u * 1.5, weight: 500, color: pal.fg2, a: ak })
      }
      c.restore()
    }
  },
  {
    id: 'reviewwall',
    cn: '评价墙',
    note: '三四列评价小卡像瀑布流一样一直往上（相邻列往下）缓缓滚动，上下边渐隐，中间压一行大标题',
    cat: 'card',
    sec: 7,
    still: 1.6,
    params: [T('title', '中间的标题（空 = 不要）', '10 万创作者的选择'), T('reviews', '评价（/ 分开，每条「名字：一句话」）', '小林：字幕准得离谱/阿周：粗剪省了 80% 时间/Mia：模板质感很高级/老王：导出速度飞快/Coco：配音跟真人一样/大鹏：团队审片太方便了/Yuki：终于不用熬夜剪片/阿杰：客服响应很快')],
    sounds: [{ at: 0.2, sfx: 'whoosh-soft', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const revs = items(sx.s('reviews')).map(split2)
      if (!revs.length) return
      const P = sx.P
      const cols = P ? 2 : 4
      const gap = u * 2
      const cw = (sx.w * 0.92 - gap * (cols - 1)) / cols
      const ch = u * 12
      const k0 = EZ.out(c01(sx.T / 0.8))
      for (let col = 0; col < cols; col++) {
        const x = sx.w * 0.04 + col * (cw + gap)
        const dir = col % 2 ? 1 : -1
        const total = (ch + gap) * revs.length
        const off = (((t * u * 2.2 * dir) % total) + total) % total
        for (let j = -1; j < revs.length + 2; j++) {
          const idx = (((j + col * 3) % revs.length) + revs.length) % revs.length
          const y = j * (ch + gap) - off + ((col * ch) / 3)
          const yy = ((y % total) + total) % total - ch
          if (yy > sx.h || yy + ch < 0) continue
          const edge = Math.min(c01((yy + ch / 2) / (sx.h * 0.22)), c01((sx.h - yy - ch / 2) / (sx.h * 0.22)))
          const a = edge * k0 * (sx.s('title') ? 0.75 : 1)
          if (a <= 0.01) continue
          const [name, text] = revs[idx]
          c.save()
          c.globalAlpha *= a
          glass(sx, x, yy, cw, ch, u * 1.6, { strong: true, shadow: false })
          avatar(sx, x + u * 2.4, yy + u * 2.6, u * 1.5, idx + 1, name)
          tx(c, name, x + u * 4.6, yy + u * 2.6, { size: u * 1.5, weight: 700, color: pal.fg, maxW: cw - u * 12 })
          for (let s = 0; s < 5; s++) ico(c, 'star', x + cw - u * (2 + s * 1.6), yy + u * 2.6, u * 1.2, pal.warn, { fill: true })
          tx(c, text, x + u * 1.6, yy + u * 7.4, { size: u * 1.6, weight: 500, color: pal.fg2, maxW: cw - u * 3.2 })
          c.restore()
        }
      }
      const title = sx.s('title')
      if (title) {
        const tw = Math.min(sx.w * 0.86, measureT(c, title, { size: u * 5, weight: 780 }) + u * 8)
        c.save()
        c.globalAlpha *= sx.k(0.3, 0.6)
        glass(sx, sx.w / 2 - tw / 2, sx.h / 2 - u * 5, tw, u * 10, u * 5, { strong: true, fill: pal.dark ? 'rgba(10,12,20,0.88)' : 'rgba(255,255,255,0.92)' })
        c.restore()
        reveal(sx, title, sx.w / 2, sx.h / 2, { size: u * 4.6, weight: 780, maxW: tw - u * 4, at: 0.3, lines: 1 })
      }
    }
  },
  {
    id: 'logowall',
    cn: '客户墙',
    note: '一行「受到 xx 团队信赖」，下面两排客户名（灰色字标 + 小图标）左右反向无限滚动，两头渐隐',
    cat: 'card',
    sec: 6,
    still: 1.5,
    params: [T('title', '上面的字', '已被 12,000+ 团队信赖'), T('logos', '客户名（/ 分开）', 'Northwind/Lumen/Acme/Globex/Vertex/Hooli/Initech/Umbrella/Stark/Wayne/Soylent/Cyberdyne')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const logos = items(sx.s('logos'))
      if (!logos.length) return
      const icons = ['hexagon', 'triangle', 'circle-dot', 'square', 'bolt', 'diamond', 'flame', 'leaf', 'planet', 'infinity', 'crown', 'atom']
      reveal(sx, sx.s('title'), sx.w / 2, sx.h * 0.36, { size: u * (sx.P ? 3 : 2.6), weight: 650, maxW: sx.w * 0.86, fill: pal.fg2, at: 0, lines: 2 })
      const k0 = EZ.out(c01((sx.T - 0.3) / 0.8))
        ;[0, 1].forEach((row) => {
          const y = sx.h * (0.52 + row * 0.14)
          const fs = u * 2.6
          const ws = logos.map((s) => measureT(c, s, { size: fs, weight: 750 }) + fs * 2.4)
          const total = ws.reduce((a, b) => a + b + fs * 2, 0)
          const dir = row ? 1 : -1
          const off = (((t * u * 4 * dir) % total) + total) % total
          let x = -off - (row ? total * 0.3 : 0)
          let i = 0
          while (x < sx.w + total && i < logos.length * 4) {
            const j = (i + row * 5) % logos.length
            const cx = x + ws[j] / 2
            const edge = Math.min(c01(cx / (sx.w * 0.2)), c01((sx.w - cx) / (sx.w * 0.2)))
            if (cx > -ws[j] && cx < sx.w + ws[j] && edge > 0.01) {
              ico(c, icons[j % icons.length], x + fs * 0.8, y, fs * 1.1, pal.fg2, { lw: 2, a: edge * k0 * 0.75 })
              tx(c, logos[j], x + fs * 1.9, y, { size: fs, weight: 750, color: pal.fg2, a: edge * k0 * 0.75, ls: -0.01 })
            }
            x += ws[j] + fs * 2
            i += 1
          }
        })
    }
  },
  {
    id: 'comparetable',
    cn: '方案对比表',
    note: '一张对比表：表头几个方案（我们这列高亮发光），一行行功能滑进来，每格依次弹出绿色对勾或灰色叉',
    cat: 'card',
    sec: 6,
    still: 3,
    params: [T('cols', '列（/ 分开，第一列是「我们」）', 'Acme/传统剪辑软件/外包团队'), T('rows', '功能行（/ 分开，每行「功能：每列是否有，1 有 0 没有，用 , 分开」）', 'AI 自动粗剪：1,0,0/一键字幕：1,0,1/多平台发布：1,0,0/实时协作：1,0,1/按月付费：1,0,0')],
    sounds: [{ at: 0.2, sfx: 'swipe', gain: -20 }, { at: 0.8, sfx: 'correct', gain: -22 }, { at: 1.2, sfx: 'correct', gain: -22 }, { at: 1.6, sfx: 'correct', gain: -22 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const cols = items(sx.s('cols')).slice(0, 4)
      const rows = items(sx.s('rows')).slice(0, 7).map((r) => {
        const [name, v] = split2(r)
        return { name, v: v.split(/[,，]/).map((x) => x.trim() === '1') }
      })
      const W0 = Math.min(sx.w * 0.9, u * 120)
      const rh = Math.min(u * 6, (sx.h * 0.72) / (rows.length + 1))
      const H0 = rh * (rows.length + 1)
      const b: Box = { x: sx.w / 2 - W0 / 2, y: sx.h / 2 - H0 / 2, w: W0, h: H0 }
      const nameW = W0 * (sx.P ? 0.4 : 0.36)
      const cw = (W0 - nameW) / Math.max(1, cols.length)
      c.save()
      rise(sx, 0, b)
      glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
      const hx = b.x + nameW
      glow(c, hx + cw / 2, b.y + H0 / 2, cw, pal.a1, 0.18)
      fillR(c, hx + u * 0.4, b.y + u * 0.4, cw - u * 0.8, H0 - u * 0.8, u * 1.6, al(pal.a1, 0.1))
      strokeR(c, hx + u * 0.4, b.y + u * 0.4, cw - u * 0.8, H0 - u * 0.8, u * 1.6, al(pal.a1, 0.5), Math.max(1, u * 0.14))
      cols.forEach((s, i) => tx(c, s, hx + cw * (i + 0.5), b.y + rh / 2, { size: u * (i === 0 ? 1.9 : 1.6), weight: i === 0 ? 750 : 600, color: i === 0 ? pal.a1 : pal.fg2, align: 'center', maxW: cw - u }))
      rows.forEach((r, i) => {
        const y = b.y + rh * (i + 1)
        const kk = EZ.out(c01((sx.T - 0.3 - i * 0.18) / 0.5))
        c.save()
        c.globalAlpha *= kk
        line(c, b.x + u * 2, y, b.x + b.w - u * 2, y, pal.line2, 1)
        tx(c, r.name, b.x + u * 2.4, y + rh / 2, { size: u * 1.7, weight: 600, color: pal.fg, maxW: nameW - u * 3 })
        cols.forEach((_, j) => {
          const cx = hx + cw * (j + 0.5)
          const ck = EZ.back(c01((sx.T - 0.6 - i * 0.18 - j * 0.08) / 0.35))
          c.save()
          c.translate(cx, y + rh / 2)
          c.scale(c01(ck), c01(ck))
          if (r.v[j]) {
            circ(c, 0, 0, u * 1.3, al(j === 0 ? pal.a1 : pal.ok, 0.18))
            ico(c, 'check', 0, 0, u * 1.7, j === 0 ? pal.a1 : pal.ok, { lw: 3 })
          } else ico(c, 'minus', 0, 0, u * 1.6, pal.mute, { lw: 2.4 })
          c.restore()
        })
        c.restore()
      })
      c.restore()
    }
  },
  {
    id: 'faq',
    cn: '常见问答',
    note: '一列问答折叠条，光标点开其中一条：加号转成减号，下面的回答展开出来，其他条往下让开',
    cat: 'card',
    sec: 6,
    still: 3,
    params: [T('items', '问答（/ 分开，每条「问题：回答」）', '可以免费试用吗？：可以，注册就送 14 天专业版，不用绑卡。/导出的视频有水印吗？：专业版及以上没有任何水印。/支持哪些平台？：抖音、B 站、小红书、视频号、YouTube 等都能一键发布。/数据安全吗？：素材全程加密存储，可随时一键删除。'), R('open', '展开第几条', 'text', 1, 6, 1, 2)],
    sounds: [{ at: 1.2, sfx: 'mouse-click', gain: -14 }, { at: 1.3, sfx: 'swipe', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 6).map(split2)
      const openI = Math.round(sx.n('open', 2)) - 1
      const W0 = Math.min(sx.w * (sx.P ? 0.88 : 0.62), u * 90)
      const qh = u * 6.4
      const ah = u * 7.6
      const ok = EZ.io(c01((sx.T - 1.3) / 0.5))
      const total = list.length * (qh + u * 1.2) + ah * ok
      let y = sx.h / 2 - total / 2
      const x = sx.w / 2 - W0 / 2
      let target = { x: 0, y: 0 }
      list.forEach(([q, a], i) => {
        const kk = EZ.out(c01((sx.T - 0.1 - i * 0.1) / 0.5))
        const isOpen = i === openI
        const hh = qh + (isOpen ? ah * ok : 0)
        c.save()
        c.globalAlpha *= kk
        c.translate(0, (1 - kk) * u * 3)
        glass(sx, x, y, W0, hh, u * 1.6, { strong: true, tint: isOpen && ok > 0 ? pal.a1 : undefined })
        tx(c, q, x + u * 2.6, y + qh / 2, { size: u * 1.9, weight: 650, color: pal.fg, maxW: W0 - u * 9 })
        c.save()
        c.translate(x + W0 - u * 3.2, y + qh / 2)
        c.rotate(isOpen ? ok * Math.PI / 2 : 0)
        line(c, -u, 0, u, 0, isOpen ? pal.a1 : pal.fg2, Math.max(1.5, u * 0.25))
        if (!isOpen || ok < 1) line(c, 0, -u * (1 - (isOpen ? ok : 0)), 0, u * (1 - (isOpen ? ok : 0)), pal.fg2, Math.max(1.5, u * 0.25))
        c.restore()
        if (isOpen && ok > 0.05) {
          c.save()
          c.beginPath()
          c.rect(x, y + qh, W0, ah * ok)
          c.clip()
          para(sx, a, x + u * 2.6, y + qh + u * 1.6, { size: u * 1.7, weight: 450, color: pal.fg2, maxW: W0 - u * 5.2, lines: 3 })
          c.restore()
          target = { x: x + W0 - u * 3.2, y: y + qh / 2 }
        } else if (isOpen) target = { x: x + W0 - u * 3.2, y: y + qh / 2 }
        c.restore()
        y += hh + u * 1.2
      })
      const keys = [
        { t: 0.4, x: target.x - u * 18, y: target.y + u * 14 },
        { t: 1.2, x: target.x + u * 0.4, y: target.y + u * 0.4, click: true },
        { t: 3, x: target.x - u * 6, y: target.y + u * 10 }
      ]
      if (sx.T > 0.4) {
        const cur = cursorAt(keys, sx.T)
        cursor(sx, cur.x, cur.y, { press: cur.press, a: c01((sx.T - 0.4) / 0.3) })
      }
    }
  },
  {
    id: 'fan',
    cn: '卡片扇开',
    note: '一叠卡片先整齐叠在中间，然后像扇子一样展开成一排（每张略微旋转、带不同渐变封面和标题），展开后最中间那张浮起来',
    cat: 'card',
    sec: 5.5,
    still: 2.4,
    params: [T('items', '卡片标题（/ 分开，3–7 张）', '口播/Vlog/带货/教程/开箱/访谈/旅拍'), T('caption', '下面的字', '30+ 套模板，选一个就能开剪'), I('img1', '封面 1'), I('img2', '封面 2'), I('img3', '封面 3'), I('img4', '封面 4'), I('img5', '封面 5')],
    sounds: [{ at: 0.2, sfx: 'whoosh-soft', gain: -18 }, { at: 0.8, sfx: 'swipe', gain: -16 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 7)
      const n = list.length
      if (!n) return
      const k0 = EZ.out(c01(sx.T / 0.6))
      const f = EZ.io(c01((sx.T - 0.7) / 0.9))
      const cw = Math.min(sx.w * (sx.P ? 0.42 : 0.17), u * 26)
      const ch = cw * 1.4
      const cx = sx.w / 2
      const cy = sx.h * 0.45
      const mid = (n - 1) / 2
      const spread = Math.min(cw * 0.95, (sx.w * (sx.P ? 0.8 : 0.86) - cw) / Math.max(1, n - 1))
      const order = list.map((_, i) => i).sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid))
      order.forEach((i) => {
        const d = i - mid
        const x = cx + d * spread * f
        const y = cy + Math.abs(d) * u * 1.6 * f - (i === Math.round(mid) ? u * 3 * EZ.out(c01((sx.T - 1.6) / 0.5)) : 0)
        const r = d * 0.07 * f
        c.save()
        c.globalAlpha *= k0
        c.translate(x, y)
        c.rotate(r + (1 - f) * (H(i, 1) - 0.5) * 0.1)
        glass(sx, -cw / 2, -ch / 2, cw, ch, u * 1.6, { strong: true })
        const ib: Box = { x: -cw / 2 + u * 0.8, y: -ch / 2 + u * 0.8, w: cw - u * 1.6, h: ch * 0.72 }
        const pic = sx.pic(`img${(i % 5) + 1}`)
        c.save()
        c.beginPath()
        rrect(c, ib.x, ib.y, ib.w, ib.h, u * 1.1)
        c.clip()
        if (pic) coverImg(c, pic, ib.x, ib.y, ib.w, ib.h, 0.5)
        else {
          c.fillStyle = gradY(c, ib.y, ib.y + ib.h, [mix(avaColor(i), '#fff', 0.15), mix(avaColor(i + 3), '#000', 0.45)])
          c.fillRect(ib.x, ib.y, ib.w, ib.h)
          glow(c, ib.x + ib.w * 0.7, ib.y + ib.h * 0.25, ib.w * 0.7, '#ffffff', 0.25)
        }
        c.restore()
        tx(c, list[i], -cw / 2 + u * 1.4, ch / 2 - ch * 0.12, { size: u * 1.9, weight: 700, color: pal.fg, maxW: cw - u * 3 })
        c.restore()
      })
      tx(c, sx.s('caption'), cx, cy + ch / 2 + u * 7, { size: u * 2.2, weight: 600, color: pal.fg, align: 'center', a: sx.k(1.4, 0.6), maxW: sx.w * 0.86 })
    }
  },
  {
    id: 'flipcard',
    cn: '翻卡对比',
    note: '一张卡片正面是「以前」（灰、乱、红叉），绕竖轴翻过去，背面是「现在」（亮、整齐、绿勾），翻转时有立体缩放',
    cat: 'card',
    sec: 5,
    still: 3,
    params: [T('frontTitle', '正面标题', '以前'), T('front', '正面要点（/ 分开）', '五个软件来回切/字幕手动打/导出等半小时'), T('backTitle', '背面标题', '现在'), T('back', '背面要点（/ 分开）', '一个工作台搞定/AI 自动生成/云端秒级导出'), R('at', '第几秒翻', 'anim', 0.5, 4, 0.05, 1.6)],
    sounds: [{ at: 1.55, sfx: 'whip', gain: -16 }, { at: 1.95, sfx: 'reveal', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const at = sx.n('at', 1.6)
      const w = Math.min(sx.w * (sx.P ? 0.82 : 0.4), u * 60)
      const h = Math.min(sx.h * 0.7, w * 1.1)
      const cx = sx.w / 2
      const cy = sx.h / 2
      const k0 = EZ.out(c01(sx.T / 0.6))
      const f = EZ.io(c01((sx.T - at) / 0.7))
      const ang = f * Math.PI
      const sxScale = Math.abs(Math.cos(ang))
      const back = ang > Math.PI / 2
      const lift = Math.sin(ang) * 0.08
      c.save()
      c.globalAlpha *= k0
      c.translate(cx, cy)
      c.scale(Math.max(0.02, sxScale) * (1 + lift), 1 + lift)
      const title = back ? sx.s('backTitle') : sx.s('frontTitle')
      const list = items(back ? sx.s('back') : sx.s('front')).slice(0, 4)
      if (back) glow(c, 0, 0, w, pal.a1, 0.3)
      glass(sx, -w / 2, -h / 2, w, h, u * 2.4, { strong: true, tint: back ? pal.a1 : undefined, fill: back ? undefined : pal.dark ? 'rgba(26,26,32,0.92)' : 'rgba(235,236,240,0.95)' })
      const pad = u * 3.4
      tx(c, title, -w / 2 + pad, -h / 2 + pad + u * 1.6, { size: u * 4, weight: 800, color: back ? accentFill(sx, -w / 2, w / 2) : pal.mute })
      list.forEach((s, i) => {
        const y = -h / 2 + pad + u * 9 + i * u * 6.2
        if (back) checkDot(sx, -w / 2 + pad + u * 1.4, y, u * 1.4, c01((sx.T - at - 0.6 - i * 0.12) / 0.5))
        else {
          circ(c, -w / 2 + pad + u * 1.4, y, u * 1.4, al(pal.bad, 0.15))
          ico(c, 'x', -w / 2 + pad + u * 1.4, y, u * 1.6, pal.bad, { lw: 2.6 })
        }
        tx(c, s, -w / 2 + pad + u * 4, y, { size: u * 2, weight: back ? 650 : 500, color: back ? pal.fg : pal.fg2, maxW: w - pad * 2 - u * 4 })
        if (!back) line(c, -w / 2 + pad + u * 4, y, -w / 2 + pad + u * 4 + Math.min(w - pad * 2 - u * 4, u * 2 * Array.from(s).length), y, al(pal.fg2, 0.4), 1)
      })
      c.restore()
    }
  },
  {
    id: 'glowcards',
    cn: '聚光卡片',
    note: '一排卡片，光标在上面滑过，每张卡跟着光标出现一团径向聚光、边框被照亮的那一段更亮（Linear / Vercel 官网卡片那种鼠标光效）',
    cat: 'card',
    sec: 6,
    still: 2,
    params: [T('items', '卡片（/ 分开，每张「图标:标题：说明」）', 'bolt:快：秒开大工程/shield-check:稳：自动保存不丢稿/sparkles:智能：AI 全流程辅助/users:协作：团队实时在线')],
    sounds: [{ at: 0.2, sfx: 'pop', gain: -22 }, { at: 0.4, sfx: 'pop', gain: -22 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const list = items(sx.s('items')).slice(0, 4).map((s) => {
        const m = /^([a-z0-9-]+):(.*)$/.exec(s)
        const [title, desc] = split2(m ? m[2] : s)
        return { icon: m ? m[1] : 'sparkles', title, desc }
      })
      const n = list.length
      const P = sx.P
      const cols = P ? 2 : n
      const rows = Math.ceil(n / cols)
      const gap = u * 2
      const W0 = sx.w * 0.88
      const cw = (W0 - gap * (cols - 1)) / cols
      const ch = Math.min(P ? sx.h * 0.36 : sx.h * 0.56, cw * (P ? 1.15 : 1.05))
      const H0 = rows * ch + (rows - 1) * gap
      const x0 = sx.w / 2 - W0 / 2
      const y0 = sx.h / 2 - H0 / 2
      const mx = x0 + W0 * (0.5 + 0.45 * Math.sin(t * 0.7))
      const my = y0 + H0 * (0.5 + 0.35 * Math.sin(t * 1.1 + 1))
      list.forEach((d, i) => {
        const b: Box = { x: x0 + (i % cols) * (cw + gap), y: y0 + Math.floor(i / cols) * (ch + gap), w: cw, h: ch }
        c.save()
        if (rise(sx, 0.1 + i * 0.12, b) > 0) {
          glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true })
          c.save()
          c.beginPath()
          rrect(c, b.x, b.y, b.w, b.h, u * 2)
          c.clip()
          glow(c, mx, my, Math.max(cw, ch) * 0.8, pal.a1, 0.28)
          c.restore()
          const g = c.createRadialGradient(mx, my, 0, mx, my, Math.max(cw, ch) * 0.9)
          g.addColorStop(0, al(pal.a1, 0.95))
          g.addColorStop(0.4, al(pal.a2, 0.35))
          g.addColorStop(1, al(pal.a2, 0))
          strokeR(c, b.x, b.y, b.w, b.h, u * 2, g, Math.max(1.2, u * 0.2))
          const pad = u * 2.6
          appIcon(sx, d.icon, b.x + pad + u * 2.6, b.y + pad + u * 2.6, u * 5.2, [pal.a1, pal.a2, pal.a3, pal.ok][i % 4])
          tx(c, d.title, b.x + pad, b.y + b.h - pad - u * 4.2, { size: u * 2.3, weight: 750, color: pal.fg, maxW: b.w - pad * 2 })
          tx(c, d.desc, b.x + pad, b.y + b.h - pad - u * 1, { size: u * 1.6, weight: 450, color: pal.fg2, maxW: b.w - pad * 2 })
        }
        c.restore()
      })
      if (sx.T > 0.6) cursor(sx, mx, my, { a: c01((sx.T - 0.6) / 0.3) })
    }
  },
  {
    id: 'checklist',
    cn: '功能清单',
    note: '左边一个大标题，右边（竖屏在下）一条条功能依次滑进来、前面的圆圈画完打勾，打勾那一下行背景闪一下',
    cat: 'card',
    sec: 5.5,
    still: 3,
    params: [T('title', '标题（/ 换行，**词** 渐变色）', '专业版/**全部包含**'), T('items', '功能（/ 分开）', '不限导出次数/4K 60 帧/AI 配音 40 种声音/去除水印/团队空间 5 人/优先客服')],
    sounds: [{ at: 0.6, sfx: 'correct', gain: -22 }, { at: 0.9, sfx: 'correct', gain: -22 }, { at: 1.2, sfx: 'correct', gain: -22 }, { at: 1.5, sfx: 'correct', gain: -22 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const list = items(sx.s('items')).slice(0, 8)
      const P = sx.P
      const tb = reveal(sx, sx.s('title'), P ? sx.w / 2 : sx.w * 0.08, P ? sx.h * 0.16 : sx.h / 2, { size: u * (P ? 5 : 6), weight: 780, maxW: P ? sx.w * 0.86 : sx.w * 0.36, align: P ? 'center' : 'left', at: 0, lines: 3 })
      const x0 = P ? sx.w * 0.08 : sx.w * 0.5
      const W0 = P ? sx.w * 0.84 : sx.w * 0.42
      const rh = Math.min(u * 6.4, ((P ? sx.h * 0.62 : sx.h * 0.78) - u) / Math.max(1, list.length))
      const y0 = P ? tb.y + tb.h + u * 5 : sx.h / 2 - (rh * list.length) / 2
      list.forEach((s, i) => {
        const y = y0 + i * rh
        const at = 0.4 + i * 0.3
        const kk = EZ.out(c01((sx.T - at) / 0.5))
        if (kk <= 0.01) return
        const flash = c01((sx.T - at - 0.35) / 0.1) * (1 - c01((sx.T - at - 0.45) / 0.5))
        c.save()
        c.globalAlpha *= kk
        c.translate((1 - kk) * u * 4, 0)
        glass(sx, x0, y + rh * 0.1, W0, rh * 0.8, u * 1.4, { strong: true, tint: flash > 0.05 ? pal.ok : undefined, shadow: false })
        checkDot(sx, x0 + u * 2.6, y + rh / 2, u * 1.4, c01((sx.T - at - 0.1) / 0.5))
        tx(c, s, x0 + u * 5.2, y + rh / 2, { size: u * 1.95, weight: 600, color: pal.fg, maxW: W0 - u * 7 })
        c.restore()
      })
    }
  },
  {
    id: 'versus',
    cn: '新旧对比',
    note: '左右两栏（竖屏上下）：左边灰色「传统方式」一条条带红叉、右边发光「用我们」一条条带绿勾，中间一个圆形 VS，右边那栏最后整体浮起',
    cat: 'card',
    sec: 6,
    still: 3,
    params: [T('left', '左栏标题', '传统方式'), T('leftItems', '左栏（/ 分开）', '剪一条要 4 小时/字幕逐句手打/每个平台单独导出/改稿全靠微信传'), T('right', '右栏标题', '用 Acme'), T('rightItems', '右栏（/ 分开）', '20 分钟出成片/AI 自动生成字幕/一键多平台发布/在线批注实时同步')],
    sounds: [{ at: 0.2, sfx: 'swipe', gain: -18 }, { at: 0.9, sfx: 'impact', gain: -18 }, { at: 2.4, sfx: 'reveal', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal } = sx
      const P = sx.P
      const L = items(sx.s('leftItems')).slice(0, 5)
      const Rr = items(sx.s('rightItems')).slice(0, 5)
      const gap = u * 6
      const W0 = sx.w * (P ? 0.86 : 0.86)
      const cw = P ? W0 : (W0 - gap) / 2
      const n = Math.max(L.length, Rr.length)
      const ch = P ? (sx.h * 0.86 - gap) / 2 : Math.min(sx.h * 0.74, u * 9 + n * u * 6)
      const bL: Box = P ? { x: sx.w / 2 - cw / 2, y: sx.h * 0.07, w: cw, h: ch } : { x: sx.w / 2 - W0 / 2, y: sx.h / 2 - ch / 2, w: cw, h: ch }
      const bR: Box = P ? { x: sx.w / 2 - cw / 2, y: sx.h * 0.07 + ch + gap, w: cw, h: ch } : { x: sx.w / 2 + gap / 2, y: sx.h / 2 - ch / 2, w: cw, h: ch }
      const lift = EZ.out(c01((sx.T - 2.4) / 0.6))
      const col = (b: Box, title: string, list: string[], good: boolean, at: number): void => {
        c.save()
        if (rise(sx, at, b) > 0) {
          if (good) {
            c.translate(0, -lift * u * 1.5)
            glow(c, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.8, pal.a1, 0.2 + 0.15 * lift)
          }
          glass(sx, b.x, b.y, b.w, b.h, u * 2, { strong: true, tint: good ? pal.a1 : undefined, fill: good ? undefined : pal.dark ? 'rgba(24,24,30,0.85)' : 'rgba(238,239,243,0.95)' })
          if (good && lift > 0) beam(sx, b.x, b.y, b.w, b.h, u * 2, (sx.t * 0.3) % 1, { a: lift })
          const pad = u * 3
          tx(c, title, b.x + pad, b.y + pad + u * 1.2, { size: u * 2.8, weight: 780, color: good ? accentFill(sx, b.x, b.x + b.w * 0.6) : pal.mute, maxW: b.w - pad * 2 })
          const rh = Math.min(u * 6, (b.h - pad * 2 - u * 6) / Math.max(1, list.length))
          list.forEach((s, i) => {
            const y = b.y + pad + u * 6.4 + i * rh + rh / 2
            const kk = EZ.out(c01((sx.T - at - 0.3 - i * 0.18) / 0.45))
            c.save()
            c.globalAlpha *= kk
            if (good) checkDot(sx, b.x + pad + u * 1.3, y, u * 1.3, c01((sx.T - at - 0.35 - i * 0.18) / 0.5))
            else {
              circ(c, b.x + pad + u * 1.3, y, u * 1.3, al(pal.bad, 0.14))
              ico(c, 'x', b.x + pad + u * 1.3, y, u * 1.5, pal.bad, { lw: 2.6 })
            }
            tx(c, s, b.x + pad + u * 3.8, y, { size: u * 1.85, weight: good ? 620 : 500, color: good ? pal.fg : pal.fg2, maxW: b.w - pad * 2 - u * 4 })
            c.restore()
          })
        }
        c.restore()
      }
      col(bL, sx.s('left'), L, false, 0.1)
      col(bR, sx.s('right'), Rr, true, 1.1)
      const vk = EZ.back(c01((sx.T - 0.85) / 0.4))
      if (vk > 0.01) {
        const vx = P ? sx.w / 2 : sx.w / 2
        const vy = P ? bL.y + ch + gap / 2 : sx.h / 2
        c.save()
        c.translate(vx, vy)
        c.scale(c01(vk), c01(vk))
        glow(c, 0, 0, u * 6, pal.a1, 0.5)
        circ(c, 0, 0, u * 3.6, pal.dark ? '#0d0f18' : '#fff')
        strokeR(c, -u * 3.6, -u * 3.6, u * 7.2, u * 7.2, u * 3.6, gradX(c, -u * 3.6, u * 3.6, [pal.a1, pal.a2]), Math.max(1.5, u * 0.3))
        tx(c, 'VS', 0, u * 0.1, { size: u * 2.4, weight: 850, color: pal.fg, align: 'center' })
        c.restore()
      }
    }
  },
  {
    id: 'cta',
    cn: '行动号召',
    note: '一块大的渐变玻璃横幅：大标题逐词浮出、一句小字、带扫光的大按钮，背后网格和光斑慢慢动（片尾 / 段落结尾的「立即开始」）',
    cat: 'card',
    sec: 5,
    still: 2.2,
    params: [T('title', '标题（/ 换行，**词** 渐变色）', '今天就开始/**你的第一条 AI 成片**'), T('sub', '小字', '免费试用 14 天，不用绑卡'), T('btn', '按钮', '免费开始'), T('url', '按钮下的网址（空 = 不要）', 'acme.com')],
    sounds: [{ at: 0.1, sfx: 'whoosh-soft', gain: -16 }, { at: 0.4, sfx: 'reveal', gain: -18 }, { at: 1.2, sfx: 'bling', gain: -18 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const P = sx.P
      const w = sx.w * (P ? 0.9 : 0.84)
      const h = Math.min(sx.h * (P ? 0.66 : 0.7), w * (P ? 1.2 : 0.5))
      const b: Box = { x: sx.w / 2 - w / 2, y: sx.h / 2 - h / 2, w, h }
      c.save()
      if (rise(sx, 0, b, 0.9) > 0) {
        glass(sx, b.x, b.y, b.w, b.h, u * 3, { strong: true, tint: pal.a1 })
        c.save()
        c.beginPath()
        rrect(c, b.x, b.y, b.w, b.h, u * 3)
        c.clip()
        glow(c, b.x + b.w * (0.3 + 0.1 * Math.sin(t * 0.4)), b.y + b.h, b.w * 0.5, pal.a1, 0.45)
        glow(c, b.x + b.w * (0.75 + 0.08 * Math.cos(t * 0.5)), b.y, b.w * 0.4, pal.a2, 0.3)
        for (let gx = b.x; gx < b.x + b.w; gx += u * 5) line(c, gx, b.y, gx, b.y + b.h, al(pal.fg, 0.04), 1)
        for (let gy = b.y; gy < b.y + b.h; gy += u * 5) line(c, b.x, gy, b.x + b.w, gy, al(pal.fg, 0.04), 1)
        c.restore()
        beam(sx, b.x, b.y, b.w, b.h, u * 3, (t * 0.2) % 1, { a: 0.7 })
        const box = reveal(sx, sx.s('title'), sx.w / 2, b.y + b.h * 0.38, { size: u * (P ? 5 : 6), weight: 780, maxW: b.w * 0.86, at: 0.3, lines: 3 })
        tx(c, sx.s('sub'), sx.w / 2, box.y + box.h + u * 3, { size: u * 2, weight: 500, color: pal.fg2, align: 'center', a: sx.k(0.8, 0.6), maxW: b.w * 0.84 })
        const by = box.y + box.h + u * 8.6
        const bk = sx.k(1.1, 0.6)
        button(sx, sx.s('btn'), sx.w / 2, by + (1 - bk) * u * 2, { size: u * 2.1, primary: true, a: bk, icon: 'arrow-right', shine: ((t - 1.4) % 2.4) / 1 })
        tx(c, sx.s('url'), sx.w / 2, by + u * 5.4, { size: u * 1.6, weight: 550, color: pal.mute, align: 'center', a: sx.k(1.4, 0.6) })
      }
      c.restore()
    }
  },
  {
    id: 'endcard',
    cn: '品牌落版',
    note: '片尾 logo：渐变圆角图标从光里缩放出来（可放自己的 logo 图）、品牌名逐字浮出、口号淡入、下面网址 + 一排平台小图标，背后一圈光环扩散',
    cat: 'card',
    sec: 5,
    still: 2.4,
    params: [T('brand', '品牌名', 'Acme Studio'), T('logo', 'logo 上的字（没放 logo 图时）', 'A'), T('slogan', '口号', '让每个人都能剪出好片子'), T('url', '网址', 'acme.com'), I('img1', 'logo 图（不放 = 渐变字母图标）')],
    sounds: [{ at: 0.1, sfx: 'riser', gain: -18 }, { at: 0.55, sfx: 'cinematic-hit', gain: -16 }, { at: 1.2, sfx: 'sparkle', gain: -20 }],
    draw: (sx) => {
      const { c, u, pal, t } = sx
      const cx = sx.w / 2
      const cy = sx.h * 0.38
      const lk = EZ.back(c01((sx.T - 0.3) / 0.6))
      const ring = EZ.out(c01((sx.T - 0.55) / 1.4))
      glow(c, cx, cy, Math.max(sx.w, sx.h) * 0.4, pal.a1, 0.3 * c01(sx.T / 0.6))
      if (ring > 0 && ring < 1) {
        c.beginPath()
        c.arc(cx, cy, u * 8 + ring * Math.max(sx.w, sx.h) * 0.5, 0, TAU)
        c.strokeStyle = al(pal.a1, 0.4 * (1 - ring))
        c.lineWidth = Math.max(1.5, u * 0.4 * (1 - ring))
        c.stroke()
      }
      const ls = u * 13
      c.save()
      c.translate(cx, cy)
      c.scale(c01(lk), c01(lk))
      c.rotate((1 - c01(lk)) * -0.4)
      const pic = sx.pic('img1')
      if (pic) {
        const s = Math.min(ls * 1.4 / pic.width, ls * 1.4 / pic.height)
        c.drawImage(pic.image, -pic.width * s / 2, -pic.height * s / 2, pic.width * s, pic.height * s)
      } else {
        glow(c, 0, 0, ls * 1.3, pal.a1, 0.6)
        fillR(c, -ls / 2, -ls / 2, ls, ls, ls * 0.28, gradX(c, -ls / 2, ls / 2, [pal.a1, pal.a2]))
        strokeR(c, -ls / 2, -ls / 2, ls, ls, ls * 0.28, 'rgba(255,255,255,0.45)', Math.max(1, u * 0.15))
        tx(c, sx.s('logo'), 0, ls * 0.03, { size: ls * 0.5, weight: 850, color: '#fff', align: 'center' })
        c.save()
        c.beginPath()
        rrect(c, -ls / 2, -ls / 2, ls, ls, ls * 0.28)
        c.clip()
        const sp = ((t - 0.8) % 3) / 0.9
        if (sp > 0 && sp < 1) {
          const gx = -ls + sp * ls * 2
          c.fillStyle = gradX(c, gx - ls * 0.3, gx + ls * 0.3, ['rgba(255,255,255,0)', 'rgba(255,255,255,0.5)', 'rgba(255,255,255,0)'])
          c.fillRect(-ls / 2, -ls / 2, ls, ls)
        }
        c.restore()
      }
      c.restore()
      const box = reveal(sx, sx.s('brand'), cx, cy + ls * 0.95, { size: u * (sx.P ? 5.4 : 5.8), weight: 800, maxW: sx.w * 0.86, at: 0.7, stagger: 0.04, lines: 1, ls: -0.02 })
      tx(c, sx.s('slogan'), cx, box.y + box.h + u * 2.6, { size: u * 2.2, weight: 500, color: pal.fg2, align: 'center', a: sx.k(1.1, 0.6), maxW: sx.w * 0.86 })
      const uk = sx.k(1.4, 0.6)
      const uy = box.y + box.h + u * 8
      chip(sx, sx.s('url'), cx, uy, { size: u * 1.7, align: 'center', icon: 'world', a: uk, color: pal.fg })
      const plats = ['brand-tabler', 'video', 'music', 'photo', 'message-circle']
      plats.forEach((p, i) => ico(c, p, cx + (i - 2) * u * 4.6, uy + u * 5.4, u * 2.2, pal.mute, { lw: 1.8, a: sx.k(1.6 + i * 0.06, 0.4) }))
    }
  }
]

