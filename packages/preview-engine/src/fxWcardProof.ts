/**
 * 白卡讲解的证据类部件：聊天记录、评论截图、搜索框、消息通知、截图标注、引用原文；结尾用的头像行、评论输入框。
 */
import { clamp, clamp01, coverPict, drawLine, easeOut, fillRR, fitText, lineWidth, mix, prog, soft } from './fxCleanKit'
import { easeOutBack } from './fxWgKit'
import { splitKV } from './fxWcardRows'
import { revealOf, titleLines, type K, type Part } from './fxWcardStack'

const AVATARS = ['#f2a65a', '#6aa9e9', '#9b8cf0', '#5cc19a', '#ef7f9a']

/** 聊天记录：「我:」开头的在右边（强调色气泡），其余在左边（浅色气泡） */
export function pChat(k: K): Part {
  const { c, o, S, th, iw } = k
  const fs = S * 0.034 * k.ts,
    pad = fs * 0.75,
    gap = S * 0.018
  const msgs = o.items.map((it) => {
    const m = /^([^:：]{1,8})[:：]\s*(.+)$/.exec(it.text)
    const who = m?.[1]?.trim() ?? ''
    const text = m?.[2]?.trim() ?? it.text
    const me = /^(我|me|作者|博主)$/i.test(who)
    const lines = titleLines(c, text, { size: fs, weight: 650, color: '#000' }, iw * 0.68 - pad * 2, 3)
    const w = Math.max(...lines.map((l) => lineWidth(c, l, { size: fs, weight: 650, color: '#000' }))) + pad * 2
    return { me, lines, w, h: lines.length * fs * 1.35 + pad * 1.3 }
  })
  return {
    h: msgs.reduce((s, m) => s + m.h, 0) + gap * Math.max(0, msgs.length - 1),
    self: true,
    draw: (x, y, w, t) => {
      let cy = y
      msgs.forEach((m, i) => {
        const top = cy
        cy += m.h + gap
        const kk = prog(t, revealOf(o.items[i], i, 0.3, 0.6), 0.3)
        if (kk <= 0.001) return
        const bx = m.me ? x + w - m.w : x
        const s = 0.85 + 0.15 * easeOutBack(kk)
        c.save()
        c.globalAlpha *= clamp01(kk * 2)
        c.translate(m.me ? bx + m.w : bx, top + m.h)
        c.scale(s, s)
        c.translate(-(m.me ? bx + m.w : bx), -(top + m.h))
        fillRR(c, { x: bx, y: top, w: m.w, h: m.h }, fs * 0.8, m.me ? th.accent : k.fill === th.card ? '#eeece7' : k.fill)
        m.lines.forEach((l, j) => drawLine(c, l, bx + pad, top + pad * 0.65 + fs * 1.35 * (j + 0.5), 'left', { size: fs, weight: 650, color: m.me ? '#fff' : k.fillInk }))
        c.restore()
      })
    }
  }
}

/** 评论截图：头像 + 昵称 + 评论 + 点赞数 */
export function pComment(k: K): Part {
  const { c, o, S, th, iw } = k
  const rows = o.items.map((it) => splitKV(it.text)).map(([name, text]) => (text ? [name, text] : ['网友', name]) as [string, string])
  const av = S * 0.07 * k.ts,
    fs = S * 0.033 * k.ts
  const items = rows.map(([name, text]) => {
    const lines = titleLines(c, text, { size: fs, weight: 650, color: '#000' }, iw - av - S * 0.1, 2)
    return { name, lines, h: Math.max(av, fs * 1.4 + lines.length * fs * 1.35) + S * 0.03 }
  })
  return {
    h: items.reduce((s, r) => s + r.h, 0),
    self: true,
    draw: (x, y, w, t) => {
      let cy = y
      items.forEach((r, i) => {
        const top = cy
        cy += r.h
        const kk = prog(t, revealOf(o.items[i], i, 0.3, 0.5), 0.3)
        if (kk <= 0.001) return
        c.save()
        c.globalAlpha *= kk
        c.translate(0, (1 - easeOut(kk)) * S * 0.02)
        fillRR(c, { x, y: top, w: av, h: av }, av / 2, i === 0 ? th.accent : AVATARS[i % AVATARS.length]!)
        drawLine(c, Array.from(r.name)[0] ?? '·', x + av / 2, top + av / 2, 'center', { size: av * 0.45, weight: 800, color: '#fff' })
        const tx = x + av + S * 0.025
        drawLine(c, r.name, tx, top + fs * 0.6, 'left', { size: fs * 0.85, weight: 700, color: k.mute })
        r.lines.forEach((l, j) => drawLine(c, l, tx, top + fs * 1.4 + fs * 1.35 * (j + 0.5), 'left', { size: fs, weight: 650, color: k.ink }))
        const likes = String(120 + ((i * 397 + r.name.length * 61) % 880))
        drawLine(c, '♥ ' + likes, x + w, top + fs * 0.6, 'right', { size: fs * 0.8, weight: 700, color: i === 0 ? th.no : k.mute })
        if (i < items.length - 1) fillRR(c, { x: tx, y: top + r.h - S * 0.012, w: w - (tx - x), h: Math.max(1, S * 0.0015) }, 0, mix(k.mute, '#ffffff', 0.6))
        c.restore()
      })
    }
  }
}

/** 搜索框：标题逐字打进搜索框，下面一行行联想词 */
export function pSearch(k: K): Part {
  const { c, o, S, th, iw } = k
  const barH = S * 0.095,
    rowH = S * 0.065
  const sugg = o.items.slice(0, 5)
  return {
    h: barH + (sugg.length ? S * 0.02 + sugg.length * rowH : 0),
    self: true,
    draw: (x, y, w, t) => {
      c.save()
      c.globalAlpha *= prog(t, 0, 0.25)
      soft(c, S * 0.025, 0.12 * k.sh, S * 0.006, () => fillRR(c, { x, y, w, h: barH }, barH / 2, k.fill === th.card ? '#f1efea' : th.card))
      c.strokeStyle = k.mute
      c.lineWidth = S * 0.006
      c.beginPath()
      c.arc(x + barH * 0.5, y + barH * 0.47, barH * 0.16, 0, Math.PI * 2)
      c.moveTo(x + barH * 0.62, y + barH * 0.6)
      c.lineTo(x + barH * 0.72, y + barH * 0.7)
      c.stroke()
      const chars = Array.from(o.title)
      const n = Math.round(chars.length * clamp01((t - 0.3) / Math.max(0.4, chars.length * 0.09)))
      const typed = chars.slice(0, n).join('')
      const fs = fitText(c, [o.title], { size: S * 0.04 * k.tt, weight: 700, color: '#000', fam: k.fam }, w - barH * 2.4)
      const tw = drawLine(c, typed, x + barH * 0.95, y + barH / 2, 'left', { size: fs, weight: 700, color: th.ink, fam: k.fam })
      if (Math.floor(t * 2.5) % 2 === 0) fillRR(c, { x: x + barH * 0.95 + tw + S * 0.005, y: y + barH * 0.3, w: S * 0.004, h: barH * 0.4 }, 0, th.accent)
      fillRR(c, { x: x + w - barH * 1.35, y: y + barH * 0.15, w: barH * 1.2, h: barH * 0.7 }, barH * 0.35, th.accent)
      drawLine(c, '搜索', x + w - barH * 0.75, y + barH / 2, 'center', { size: S * 0.03, weight: 800, color: '#fff' })
      c.restore()
      sugg.forEach((it, i) => {
        const kk = prog(t, revealOf(it, i, 0.3 + chars.length * 0.09 + 0.2, 0.18), 0.25)
        if (kk <= 0.001) return
        const ry = y + barH + S * 0.02 + rowH * (i + 0.5)
        c.save()
        c.globalAlpha *= kk
        drawLine(c, '⌕', x + barH * 0.5, ry, 'center', { size: S * 0.032, weight: 600, color: k.mute })
        drawLine(c, it.text, x + barH * 0.95, ry, 'left', { size: fitText(c, [it.text], { size: S * 0.034 * k.ts, weight: 650, color: '#000' }, w - barH), weight: 650, color: k.ink })
        c.restore()
      })
      void iw
    }
  }
}

/** 消息通知：手机横幅（App 图标 + App 名 + 现在 + 标题 + 正文），从上面滑下来 */
export function pNotify(k: K): Part {
  const { c, o, S, th, iw } = k
  const icon = S * 0.075,
    fs = S * 0.036 * k.tt,
    bs = S * 0.0324 * k.ts
  const body = o.note ? titleLines(c, o.note, { size: bs, weight: 550, color: '#000' }, iw - icon - S * 0.04, 2) : []
  return {
    h: Math.max(icon, fs * 1.2 + fs * 1.35 + body.length * bs * 1.4),
    self: true,
    draw: (x, y, w, t) => {
      const kk = prog(t, 0.05, 0.4)
      c.save()
      c.globalAlpha *= clamp01(kk * 1.5)
      c.translate(0, -(1 - easeOut(kk)) * S * 0.06)
      fillRR(c, { x, y, w: icon, h: icon }, icon * 0.26, th.accent)
      drawLine(c, Array.from(o.kicker || 'A')[0] ?? 'A', x + icon / 2, y + icon / 2, 'center', { size: icon * 0.5, weight: 900, color: '#fff' })
      const tx = x + icon + S * 0.03
      drawLine(c, (o.kicker || '通知').toUpperCase(), tx, y + fs * 0.55, 'left', { size: fs * 0.75, weight: 700, color: k.mute })
      drawLine(c, '现在', x + w, y + fs * 0.55, 'right', { size: fs * 0.75, weight: 600, color: k.mute })
      drawLine(c, o.title, tx, y + fs * 1.2 + fs * 0.7, 'left', { size: fitText(c, [o.title], { size: fs, weight: 800, color: '#000', fam: k.fam }, w - (tx - x)), weight: 800, color: k.ink, accent: th.accent, fam: k.fam })
      body.forEach((l, j) => drawLine(c, l, tx, y + fs * 1.2 + fs * 1.35 + bs * 1.4 * (j + 0.6), 'left', { size: bs, weight: 550, color: k.mute }))
      c.restore()
    }
  }
}

/** 截图标注：图片圆角放进卡里，高亮框（target = x,y,w,h，0–1）画出来；没图时画一块占位 */
export function pImage(k: K): Part {
  const { c, o, S, th, iw } = k
  const img = o.image ?? null
  const ar = img ? clamp(img.iw / img.ih, 0.6, 2.2) : 16 / 9
  const h = Math.min(iw / ar, o.box.h * 0.62)
  const w = h * ar
  const tg = (o.target || '0.2,0.25,0.6,0.5').split(',').map(Number)
  return {
    h,
    self: true,
    draw: (x, y, ww, t) => {
      const bx = x + (ww - w) / 2
      c.save()
      c.globalAlpha *= prog(t, 0.05, 0.3)
      if (img) coverPict(c, img, { x: bx, y, w, h }, { r: S * 0.025 * k.rad, zoom: 1 + 0.03 * clamp01(t / 4) })
      else fillRR(c, { x: bx, y, w, h }, S * 0.025 * k.rad, mix(th.accent, '#ffffff', 0.8))
      const kk = easeOut(prog(t, 0.6, 0.45))
      if (kk > 0 && tg.length === 4 && tg.every(Number.isFinite)) {
        const [tx, ty, tw, th2] = tg as [number, number, number, number]
        c.strokeStyle = th.no
        c.lineWidth = S * 0.007
        c.beginPath()
        c.roundRect(bx + tx * w, y + ty * h, tw * w * kk, th2 * h, S * 0.012)
        c.stroke()
      }
      c.restore()
    }
  }
}

/** 引用原文：左边一道强调色竖线 + 宋体正文 */
export function pCite(k: K): Part {
  const { c, o, S, th, iw } = k
  const tOpt = { size: S * 0.046 * k.tt, weight: 600, color: k.ink, accent: th.accent, fam: 'serif' as const }
  const lines = titleLines(c, o.title, tOpt, iw - S * 0.05, 4)
  const size = fitText(c, lines, tOpt, iw - S * 0.05)
  const lh = size * 1.45
  return {
    h: lines.length * lh,
    draw: (x, y, _w, t) => {
      fillRR(c, { x, y, w: S * 0.009, h: lines.length * lh * easeOut(prog(t, 0.1, 0.5)) }, S * 0.0045, th.accent)
      lines.forEach((l, i) => drawLine(c, l, x + S * 0.04, y + lh * (i + 0.5), 'left', { ...tOpt, size }))
    }
  }
}

/** 头像行（关注卡）：强调色圆头像 + 名字 + 已认证 */
export function pAvatar(k: K, name: string): Part {
  const { c, S, th } = k
  const d = S * 0.1
  return {
    h: d,
    draw: (x, y) => {
      fillRR(c, { x, y, w: d, h: d }, d / 2, th.accent)
      drawLine(c, Array.from(name || '我')[0] ?? '我', x + d / 2, y + d / 2, 'center', { size: d * 0.45, weight: 800, color: '#fff' })
      drawLine(c, name || '我的主页', x + d + S * 0.025, y + d * 0.36, 'left', { size: S * 0.036 * k.tt, weight: 800, color: k.ink })
      drawLine(c, '每周更新', x + d + S * 0.025, y + d * 0.74, 'left', { size: S * 0.026 * k.ts, weight: 600, color: k.mute })
    }
  }
}

/** 评论输入框（评论卡）：标题里「」中的词逐字打进去，右边发送键 */
export function pInput(k: K): Part {
  const { c, o, S, th } = k
  const h = S * 0.085 * k.ts
  const word = /「([^」]+)」/.exec(o.title)?.[1]?.replace(/\*\*/g, '') ?? '1'
  return {
    h,
    at: 0.35,
    draw: (x, y, w, t) => {
      fillRR(c, { x, y, w, h }, h / 2, k.fill === th.card ? '#f1efea' : th.card)
      const n = Math.round(Array.from(word).length * clamp01((t - 0.7) / 0.5))
      const typed = Array.from(word).slice(0, n).join('')
      drawLine(c, typed || '说点什么…', x + h * 0.45, y + h / 2, 'left', { size: S * 0.034 * k.ts, weight: typed ? 800 : 500, color: typed ? th.ink : '#a6a29a' })
      const ks = easeOutBack(prog(t, 1.3, 0.3))
      fillRR(c, { x: x + w - h * 1.6, y: y + h * 0.14, w: h * 1.45 * Math.max(0.6, ks), h: h * 0.72 }, h * 0.36, th.accent)
      drawLine(c, '发送', x + w - h * 0.9, y + h / 2, 'center', { size: S * 0.03, weight: 800, color: '#fff' })
    }
  }
}
