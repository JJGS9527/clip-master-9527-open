/**
 * 白卡讲解的数据类部件：柱状对比、进度条、百分比环、价格、时间轴、增长对比、占比条、日期、评分。数字一律从 0 长上去。
 */
import { clamp, clamp01, drawLine, easeOut, fillRR, fitText, lineWidth, mix, prog } from './fxCleanKit'
import { splitKV } from './fxWcardRows'
import { countUp, gapK, revealOf, titleLines, type K, type Part } from './fxWcardStack'

/** 数字滚动开着才从 0 数上去 */
const num = (k: K, raw: string, g: number): string => (k.count ? countUp(raw, g) : raw)

export const numOf = (raw: string): number => {
  const m = /-?\d+(?:\.\d+)?/.exec(raw.replace(/,/g, ''))
  const n = m ? Number(m[0]) : NaN
  return /万/.test(raw) ? n * 1e4 : /亿/.test(raw) ? n * 1e8 : n
}
const shades = (accent: string): string[] => [accent, mix(accent, '#17191d', 0.35), mix(accent, '#ffffff', 0.45), '#9aa0a8', '#c9ccd1']

/** 柱状对比（横条）/ 进度条（percent = 按 100% 算） */
export function pBars(k: K, percent = false): Part {
  const { c, o, S, th, iw } = k
  const rows = o.items.map((it) => splitKV(it.text))
  const vals = rows.map(([, v]) => numOf(v))
  const max = percent ? 100 : Math.max(1e-6, ...vals.filter(Number.isFinite))
  const rowH = clamp((o.box.h * 0.7) / Math.max(1, rows.length + 0.5), S * 0.07, S * 0.11)
  const ls = S * 0.032 * k.ts
  const labelW = percent ? 0 : Math.min(iw * 0.32, Math.max(...rows.map(([l]) => lineWidth(c, l, { size: ls, weight: 700, color: '#000' }))) + S * 0.02)
  return {
    h: rows.length * rowH,
    self: true,
    draw: (x, y, w, t) =>
      rows.forEach(([label, value], i) => {
        const kk = prog(t, revealOf(o.items[i], i, 0.3, 0.25), 1.3)
        if (kk <= 0.001) return
        const g = easeOut(kk)
        const v = Number.isFinite(vals[i]) ? (vals[i] as number) : 0
        const cy = y + rowH * (i + 0.5)
        c.save()
        c.globalAlpha *= clamp01(kk * 3)
        if (percent) {
          drawLine(c, label, x, cy - rowH * 0.18, 'left', { size: S * 0.03 * k.ts, weight: 700, color: k.ink })
          drawLine(c, num(k, value, g), x + w, cy - rowH * 0.18, 'right', { size: S * 0.03 * k.ts, weight: 800, color: th.accent })
          const by = cy + rowH * 0.12,
            bh = rowH * 0.2
          fillRR(c, { x, y: by, w, h: bh }, bh / 2, k.fill === th.card ? '#e4e0d8' : k.fill)
          fillRR(c, { x, y: by, w: w * clamp01(v / max) * g, h: bh }, bh / 2, th.accent)
        } else {
          drawLine(c, label, x, cy, 'left', { size: ls, weight: 700, color: k.ink })
          const bx = x + labelW,
            bw = (w - labelW - S * 0.1) * clamp01(v / max) * g,
            bh = rowH * 0.5
          fillRR(c, { x: bx, y: cy - bh / 2, w: Math.max(bh * 0.4, bw), h: bh }, bh * 0.25 * k.rad, i === 0 ? th.accent : mix(th.accent, '#ffffff', 0.35 + i * 0.12))
          drawLine(c, num(k, value, g), bx + bw + S * 0.015, cy, 'left', { size: ls, weight: 800, color: k.ink })
        }
        c.restore()
      })
  }
}

/** 百分比环：环中间是数字 */
export function pRing(k: K, raw: string): Part {
  const { c, S, th, iw } = k
  const d = Math.min(iw * 0.55, S * 0.3)
  const v = clamp01(numOf(raw) / 100)
  return {
    h: d,
    self: true,
    draw: (x, y, w, t) => {
      const g = easeOut(prog(t, 0.15, 1))
      const cx = x + w / 2,
        cy = y + d / 2,
        lw = d * 0.12
      c.save()
      c.globalAlpha *= prog(t, 0.05, 0.25)
      c.lineCap = 'round'
      c.lineWidth = lw
      c.strokeStyle = k.fill === th.card ? '#e4e0d8' : mix(th.accent, '#ffffff', 0.8)
      c.beginPath()
      c.arc(cx, cy, d / 2 - lw / 2, 0, Math.PI * 2)
      c.stroke()
      c.strokeStyle = th.accent
      c.beginPath()
      c.arc(cx, cy, d / 2 - lw / 2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * v * g)
      c.stroke()
      const fs = fitText(c, [raw], { size: d * 0.3, weight: 900, color: th.accent }, d * 0.66)
      drawLine(c, num(k, raw, g), cx, cy, 'center', { size: fs * k.tt, weight: 900, color: k.ink, fam: k.fam })
      c.restore()
    }
  }
}

/** 价格：原价划掉 + 现价大字 + 省多少 */
export function pPrice(k: K): Part {
  const { c, o, S, th, iw } = k
  const [old, now] = [o.items[0]?.text ?? '', o.items[1]?.text ?? o.items[0]?.text ?? '']
  const two = o.items.length > 1
  const ns = fitText(c, [now], { size: S * 0.16 * k.tt, weight: 900, color: th.no }, iw * 0.62)
  const saved = two && Number.isFinite(numOf(old) - numOf(now)) && numOf(old) > numOf(now) ? '省 ' + (now.match(/^\D*/)?.[0] ?? '') + Math.round(numOf(old) - numOf(now)) : ''
  return {
    h: ns * 1.15,
    self: true,
    draw: (x, y, _w, t) => {
      const ka = prog(t, 0.15, 0.3),
        kb = prog(t, 0.55, 0.35)
      const cy = y + ns * 0.58
      const os = ns * 0.38
      const ow = two ? lineWidth(c, old, { size: os, weight: 700, color: k.mute }) : 0
      if (two && ka > 0) {
        c.save()
        c.globalAlpha *= ka
        drawLine(c, old, x, cy + ns * 0.12, 'left', { size: os, weight: 700, color: k.mute })
        fillRR(c, { x: x - os * 0.05, y: cy + ns * 0.1, w: (ow + os * 0.1) * easeOut(prog(t, 0.35, 0.3)), h: os * 0.1 }, os * 0.05, th.no)
        c.restore()
      }
      if (two) x += ow + S * 0.04
      c.save()
      if (kb > 0) {
        c.globalAlpha *= kb
        const s = 1.2 - 0.2 * easeOut(kb)
        c.translate(x, cy)
        c.scale(s, s)
        const nw = drawLine(c, now, 0, 0, 'left', { size: ns, weight: 900, color: th.no })
        if (saved) {
          const bs = S * 0.028,
            bw = lineWidth(c, saved, { size: bs, weight: 800, color: '#fff' }) + bs * 1.2
          fillRR(c, { x: nw + S * 0.02, y: -ns * 0.42, w: bw, h: bs * 1.8 }, bs * 0.9, th.no)
          drawLine(c, saved, nw + S * 0.02 + bw / 2, -ns * 0.42 + bs * 0.9, 'center', { size: bs, weight: 800, color: '#fff' })
        }
      }
      c.restore()
    }
  }
}

/** 时间轴（竖排）：时间 + 事件，竖线一路画下去 */
export function pTimeline(k: K): Part {
  const { c, o, S, th, iw } = k
  const rows = o.items.map((it) => splitKV(it.text))
  const rowH = clamp((o.box.h * 0.72) / Math.max(1, rows.length), S * 0.08, S * 0.13)
  const tw = Math.max(...rows.map(([a]) => lineWidth(c, a, { size: S * 0.034, weight: 900, color: '#000' }))) + S * 0.03
  return {
    h: rows.length * rowH,
    self: true,
    draw: (x, y, w, t) => {
      const lx = x + tw + S * 0.02
      const g = easeOut(prog(t, 0.2, 0.4 + rows.length * 0.35 * gapK()))
      fillRR(c, { x: lx - S * 0.003, y: y + rowH * 0.5, w: S * 0.006, h: (rows.length - 1) * rowH * g }, S * 0.003, th.accentSoft)
      rows.forEach(([when, what], i) => {
        const kk = prog(t, revealOf(o.items[i], i, 0.3, 0.4), 0.3)
        if (kk <= 0.001) return
        const cy = y + rowH * (i + 0.5)
        c.save()
        c.globalAlpha *= kk
        drawLine(c, when, x, cy, 'left', { size: S * 0.034 * k.ts, weight: 900, color: th.accent })
        c.fillStyle = th.accent
        c.beginPath()
        c.arc(lx, cy, S * 0.014, 0, Math.PI * 2)
        c.fill()
        const tOpt = { size: S * 0.036 * k.ts, weight: 750, color: k.ink }
        const ls = titleLines(c, what || when, tOpt, w - (lx - x) - S * 0.04, 2)
        const sz = fitText(c, ls, tOpt, w - (lx - x) - S * 0.04)
        ls.forEach((l, j) => drawLine(c, l, lx + S * 0.035, cy + (j - (ls.length - 1) / 2) * sz * 1.25, 'left', { ...tOpt, size: sz }))
        c.restore()
      })
      void iw
    }
  }
}

/** 增长对比：从 A 到 B，中间箭头 + 倍数 */
export function pGrowth(k: K): Part {
  const { c, o, S, th, iw } = k
  const a = o.items[0]?.text ?? '',
    b = o.items[1]?.text ?? ''
  const fs = fitText(c, [a + b], { size: S * 0.11 * k.tt, weight: 900, color: '#000' }, iw * 0.68)
  const ratio = numOf(a) > 0 && numOf(b) > 0 ? numOf(b) / numOf(a) : NaN
  const tag = Number.isFinite(ratio) ? (ratio >= 1 ? '×' + (ratio >= 10 ? Math.round(ratio) : Math.round(ratio * 10) / 10) : '−' + Math.round((1 - ratio) * 100) + '%') : ''
  return {
    h: fs * 1.5,
    self: true,
    draw: (x, y, w, t) => {
      const cy = y + fs * 0.75
      const ka = prog(t, 0.15, 0.3),
        kb = prog(t, 0.7, 0.35)
      c.save()
      c.globalAlpha *= ka
      drawLine(c, a, x, cy, 'left', { size: fs * 0.8, weight: 800, color: k.mute })
      c.restore()
      const ax = x + w * 0.42,
        aw = w * 0.16 * easeOut(prog(t, 0.4, 0.35))
      fillRR(c, { x: ax, y: cy - S * 0.006, w: aw, h: S * 0.012 }, S * 0.006, th.accent)
      if (tag && kb > 0) {
        c.save()
        c.globalAlpha *= kb
        drawLine(c, tag, ax + w * 0.08, cy - S * 0.045, 'center', { size: S * 0.032, weight: 900, color: th.accent })
        c.restore()
      }
      if (kb > 0) {
        c.save()
        c.globalAlpha *= kb
        drawLine(c, num(k, b, prog(t, 0.7, 1.2)), x + w, cy, 'right', { size: fs, weight: 900, color: th.accent, fam: k.fam })
        c.restore()
      }
    }
  }
}

/** 占比条：一根分段条 + 下面图例 */
export function pShare(k: K): Part {
  const { c, o, S, th } = k
  const rows = o.items.map((it) => splitKV(it.text)).slice(0, 5)
  const vals = rows.map(([, v]) => Math.max(0, numOf(v) || 0))
  const sum = Math.max(1e-6, vals.reduce((s, v) => s + v, 0))
  const cols = shades(th.accent)
  const barH = S * 0.07,
    legH = S * 0.05
  return {
    h: barH + S * 0.03 + Math.ceil(rows.length / 2) * legH,
    self: true,
    draw: (x, y, w, t) => {
      const g = easeOut(prog(t, 0.2, 0.9))
      c.save()
      c.globalAlpha *= prog(t, 0.1, 0.25)
      c.beginPath()
      c.roundRect(x, y, w, barH, barH * 0.3 * k.rad)
      c.clip()
      fillRR(c, { x, y, w, h: barH }, 0, k.fill === th.card ? '#e4e0d8' : k.fill)
      let cx = x
      vals.forEach((v, i) => {
        const sw = (w * v * g) / sum
        c.fillStyle = cols[i] ?? '#ccc'
        c.fillRect(cx, y, sw, barH)
        cx += sw
      })
      c.restore()
      rows.forEach(([label, value], i) => {
        const kk = prog(t, 0.6 + i * 0.15 * gapK(), 0.3)
        if (kk <= 0.001) return
        const lx = x + (i % 2) * (w / 2),
          ly = y + barH + S * 0.03 + Math.floor(i / 2) * legH + legH / 2
        c.save()
        c.globalAlpha *= kk
        fillRR(c, { x: lx, y: ly - S * 0.012, w: S * 0.024, h: S * 0.024 }, S * 0.006, cols[i] ?? '#ccc')
        drawLine(c, label + '  ' + value, lx + S * 0.036, ly, 'left', { size: S * 0.03 * k.ts, weight: 700, color: k.ink })
        c.restore()
      })
    }
  }
}

/** 日期卡：日历方块（上面月份条）+ 右边标题和说明 */
export function pDate(k: K): Part {
  const { c, o, S, th, iw } = k
  const raw = o.items[0]?.text ?? ''
  const [mm, dd] = raw.includes('.') ? raw.split('.') : ['', raw]
  const tile = S * 0.24
  return {
    h: tile,
    self: true,
    draw: (x, y, _w, t) => {
      const kk = prog(t, 0.1, 0.35)
      c.save()
      c.globalAlpha *= kk
      c.translate(0, (1 - easeOut(kk)) * S * 0.03)
      fillRR(c, { x, y, w: tile, h: tile }, S * 0.03 * k.rad, k.fill === th.card ? '#f3f1ec' : th.card)
      c.save()
      c.beginPath()
      c.roundRect(x, y, tile, tile, S * 0.03 * k.rad)
      c.clip()
      c.fillStyle = th.no
      c.fillRect(x, y, tile, tile * 0.28)
      c.restore()
      drawLine(c, mm ? Number(mm) + ' 月' : 'DATE', x + tile / 2, y + tile * 0.14, 'center', { size: tile * 0.13, weight: 800, color: '#fff' })
      drawLine(c, dd ?? '', x + tile / 2, y + tile * 0.62, 'center', { size: fitText(c, [dd ?? ''], { size: tile * 0.46, weight: 900, color: '#000' }, tile * 0.86), weight: 900, color: th.accent })
      c.restore()
      const tx = x + tile + S * 0.035,
        tw = iw - tile - S * 0.035
      c.save()
      c.globalAlpha *= prog(t, 0.1 + 0.25 * gapK(), 0.3)
      const tOpt = { size: S * 0.05 * k.tt, weight: 800, color: k.ink, accent: th.accent, fam: k.fam }
      const ls = titleLines(c, o.title, tOpt, tw, 2)
      const sz = fitText(c, ls, tOpt, tw)
      ls.forEach((l, j) => drawLine(c, l, tx, y + tile * 0.3 + j * sz * 1.25, 'left', { ...tOpt, size: sz }))
      if (o.note) drawLine(c, o.note, tx, y + tile * 0.3 + ls.length * sz * 1.25 + S * 0.02, 'left', { size: fitText(c, [o.note], { size: S * 0.03 * k.ts, weight: 600, color: k.mute }, tw), weight: 600, color: k.mute })
      c.restore()
    }
  }
}

/** 评分：大分数 + 五颗星（按分数填满） */
export function pStars(k: K): Part {
  const { c, o, S, th } = k
  const raw = o.items[0]?.text ?? '5'
  const v = clamp(numOf(raw) || 0, 0, 5)
  const fs = S * 0.15 * k.tt
  return {
    h: fs * 1.1,
    self: true,
    draw: (x, y, _w, t) => {
      const g = easeOut(prog(t, 0.2, 0.9))
      const cy = y + fs * 0.55
      c.save()
      c.globalAlpha *= prog(t, 0.1, 0.25)
      const nw = drawLine(c, num(k, raw, g), x, cy, 'left', { size: fs, weight: 900, color: th.accent, fam: k.fam })
      const r = S * 0.03
      for (let i = 0; i < 5; i++) {
        const sx = x + nw + S * 0.05 + i * r * 2.4
        const fillK = clamp01(v * g - i)
        for (const [col, part] of [[k.fill === th.card ? '#dcd8d0' : '#d4d0c8', 1], [th.gold, fillK]] as const) {
          if (part <= 0) continue
          c.save()
          c.beginPath()
          c.rect(sx - r, cy - r, r * 2 * part, r * 2)
          c.clip()
          c.fillStyle = col
          c.beginPath()
          for (let j = 0; j < 10; j++) {
            const a = -Math.PI / 2 + (j * Math.PI) / 5,
              rr = j % 2 ? r * 0.45 : r
            c.lineTo(sx + Math.cos(a) * rr, cy + Math.sin(a) * rr)
          }
          c.closePath()
          c.fill()
          c.restore()
        }
      }
      c.restore()
    }
  }
}
