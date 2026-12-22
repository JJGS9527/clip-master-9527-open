/**
 * 白卡讲解的对比类部件：误区与真相 / 以前 vs 现在（两格 + 箭头）、优缺点（两栏）、二选一（选中的那格亮起来）、A vs B（三列对照表）。
 */
import { clamp, clamp01, drawLine, easeOut, fillRR, fitText, prog, soft, type Box } from './fxCleanKit'
import { easeOutBack } from './fxWgKit'
import { wcardIcon, type WcardItem } from './fxWcardKit'
import { splitKV } from './fxWcardRows'
import { gapK, revealOf, titleLines, type K, type Part } from './fxWcardStack'

export type VsMode = 'compare' | 'before' | 'proscons' | 'choice' | 'versus'

/** versus 的两边名字：kicker 写「哑光 VS 水光」 */
export const vsNames = (raw: string): [string, string] => {
  const p = raw.split(/\s*(?:VS|vs|Vs|对比|PK|pk|还是)\s*/)
  return [p[0]?.trim() || 'A', p[1]?.trim() || 'B']
}

function cell(k: K, b: Box, kk: number, chosen = 0): void {
  const { c, S, th } = k
  soft(c, S * 0.03, (k.fill === th.card ? 0.12 : 0) * k.sh, S * 0.008, () => fillRR(c, b, S * 0.035 * k.rad, k.fill))
  if (chosen > 0) {
    c.save()
    c.globalAlpha *= chosen
    c.strokeStyle = th.accent
    c.lineWidth = S * 0.007
    c.beginPath()
    c.roundRect(b.x, b.y, b.w, b.h, S * 0.035 * k.rad)
    c.stroke()
    c.restore()
  }
  void kk
}

export function pCells(k: K, mode: VsMode): Part {
  const { c, o, S, th, iw } = k
  const gap = S * 0.03,
    pad = S * 0.035,
    ir = S * 0.034
  const cw = (iw - gap) / 2,
    tw = cw - pad * 2
  if (mode === 'versus') {
    const rows = o.items.map((it) => splitKV(it.text)).map(([dim, v]) => [dim, ...(v.split(/[/／|]/).map((s) => s.trim()) as string[])] as string[])
    const [na, nb] = vsNames(o.kicker)
    const headH = S * 0.075,
      rowH = clamp((o.box.h * 0.7) / Math.max(1, rows.length + 1), S * 0.075, S * 0.11)
    return {
      h: headH + rows.length * (rowH + S * 0.012),
      self: true,
      draw: (x, y, w, t) => {
        const col = [x + w * 0.2, x + w * 0.5, x + w * 0.8]
        const hk = prog(t, 0.1, 0.3)
        c.save()
        c.globalAlpha *= hk
        fillRR(c, { x, y, w: w * 0.4, h: headH }, headH / 2, th.accent)
        fillRR(c, { x: x + w * 0.6, y, w: w * 0.4, h: headH }, headH / 2, k.fill === th.card ? '#2a2d33' : k.mute)
        drawLine(c, na, col[0]!, y + headH / 2, 'center', { size: S * 0.036 * k.tt, weight: 800, color: '#fff', fam: k.fam })
        drawLine(c, nb, col[2]!, y + headH / 2, 'center', { size: S * 0.036 * k.tt, weight: 800, color: '#fff', fam: k.fam })
        drawLine(c, 'VS', col[1]!, y + headH / 2, 'center', { size: S * 0.03, weight: 900, color: k.mute })
        c.restore()
        rows.forEach((r, i) => {
          const kk = prog(t, revealOf(o.items[i], i, 0.45, 0.4), 0.3)
          if (kk <= 0.001) return
          const ry = y + headH + S * 0.012 + i * (rowH + S * 0.012)
          c.save()
          c.globalAlpha *= clamp01(kk * 1.6)
          fillRR(c, { x, y: ry, w, h: rowH }, rowH * 0.25 * k.rad, k.fill)
          const vo = { size: rowH * 0.36 * k.ts, weight: 800, color: k.fillInk, accent: th.accent }
          drawLine(c, r[1] ?? '', col[0]!, ry + rowH / 2, 'center', { ...vo, size: fitText(c, [r[1] ?? ''], vo, w * 0.36) })
          drawLine(c, r[2] ?? '', col[2]!, ry + rowH / 2, 'center', { ...vo, size: fitText(c, [r[2] ?? ''], vo, w * 0.36) })
          drawLine(c, r[0] ?? '', col[1]!, ry + rowH / 2, 'center', { size: fitText(c, [r[0] ?? ''], { size: rowH * 0.27 * k.ts, weight: 700, color: k.fillMute }, w * 0.18), weight: 700, color: k.fillMute })
          c.restore()
        })
      }
    }
  }
  if (mode === 'proscons') {
    const cols: WcardItem[][] = [o.items.filter((it) => it.mark !== 'no'), o.items.filter((it) => it.mark === 'no')]
    const lineH = S * 0.062 * k.ts,
      headH = S * 0.062
    const n = Math.max(1, ...cols.map((x) => x.length))
    const h = pad * 2 + headH + S * 0.02 + n * lineH
    return {
      h,
      self: true,
      draw: (x, y, _w, t) =>
        cols.forEach((list, ci) => {
          const kk = prog(t, 0.25 + ci * 0.35 * gapK(), 0.35)
          if (kk <= 0.001) return
          const b = { x: x + ci * (cw + gap), y: y + (1 - easeOut(kk)) * S * 0.03, w: cw, h }
          c.save()
          c.globalAlpha *= clamp01(kk * 1.6)
          cell(k, b, kk)
          const label = ci ? '缺点' : '优点'
          fillRR(c, { x: b.x + pad, y: b.y + pad, w: S * 0.12, h: headH }, headH / 2, ci ? th.no : th.accent)
          drawLine(c, label, b.x + pad + S * 0.06, b.y + pad + headH / 2, 'center', { size: S * 0.03, weight: 800, color: '#fff' })
          list.forEach((it, i) => {
            const at = 0.5 + (ci * 0.35 + i * 0.3) * gapK()
            const ly = b.y + pad + headH + S * 0.02 + lineH * (i + 0.5)
            wcardIcon(c, ci ? 'no' : 'ok', b.x + pad + S * 0.02, ly, S * 0.019, prog(t, at, 0.3), th)
            c.globalAlpha *= 1
            const tOpt = { size: S * 0.034 * k.ts, weight: 750, color: k.fillInk }
            if (t >= at) drawLine(c, it.text, b.x + pad + S * 0.055, ly, 'left', { ...tOpt, size: fitText(c, [it.text], tOpt, tw - S * 0.055) })
          })
          c.restore()
        })
    }
  }
  const two = [0, 1].map((i) => o.items[i] ?? { text: '', mark: i ? 'ok' : 'no' })
  const cells = two.map((it, i) => {
    const mark = mode === 'choice' ? it.mark : it.mark || (i ? 'ok' : 'no')
    const big = mode === 'choice'
    const tOpt = { size: S * (big ? 0.054 : 0.044) * k.ts, weight: 800, color: mode !== 'choice' && mark === 'no' ? k.fillMute : k.fillInk, accent: mark === 'no' ? th.no : th.accent }
    const ls = it.text ? titleLines(c, it.text, tOpt, tw, 4) : []
    const sz = ls.length ? fitText(c, ls, tOpt, tw) : tOpt.size
    return { it, mark, tOpt, ls, sz, need: pad * (big ? 3 : 2.8) + (big ? 0 : ir * 2) + ls.length * sz * 1.3 }
  })
  const ch = clamp(Math.max(...cells.map((x) => x.need)), S * (mode === 'choice' ? 0.24 : 0.2), Math.max(S * 0.24, o.box.h * 0.7))
  return {
    h: ch,
    self: true,
    draw: (x, y, _w, t) => {
      cells.forEach((cc, i) => {
        const r0 = revealOf(o.items[i], i, 0.35, 0.65)
        const kk = prog(t, r0, 0.35)
        if (kk <= 0.001) return
        const chosenAt = Math.max(revealOf(o.items[1], 1, 0.35, 0.65) + 0.6, 1.2)
        const pick = mode === 'choice' && cc.mark === 'ok' ? prog(t, chosenAt, 0.3) : 0
        const dim = mode === 'choice' && cc.mark !== 'ok' && cells.some((x) => x.mark === 'ok') ? 1 - 0.5 * prog(t, chosenAt, 0.3) : 1
        const b = { x: x + i * (cw + gap), y: y + (1 - easeOut(kk)) * S * 0.04, w: cw, h: ch }
        c.save()
        c.globalAlpha *= clamp01(kk * 1.6) * dim
        cell(k, b, kk, pick)
        if (mode === 'choice') {
          cc.ls.forEach((l, j) => drawLine(c, l, b.x + cw / 2, b.y + ch / 2 + (j - (cc.ls.length - 1) / 2) * cc.sz * 1.3, 'center', { ...cc.tOpt, size: cc.sz }))
          drawLine(c, i ? 'B' : 'A', b.x + pad, b.y + pad + S * 0.012, 'left', { size: S * 0.028, weight: 900, color: k.fillMute })
          if (pick > 0) wcardIcon(c, 'ok', b.x + cw - pad - ir * 0.4, b.y + pad + ir * 0.4, ir, pick, th)
        } else {
          if (mode === 'before') {
            const lab = i ? '现在' : '以前'
            fillRR(c, { x: b.x + pad, y: b.y + pad, w: S * 0.12, h: ir * 1.8 }, ir * 0.9, i ? th.accent : k.fillMute)
            drawLine(c, lab, b.x + pad + S * 0.06, b.y + pad + ir * 0.9, 'center', { size: S * 0.028, weight: 800, color: '#fff' })
          } else wcardIcon(c, cc.mark, b.x + pad + ir, b.y + pad + ir, ir, prog(t, r0 + 0.1, 0.4), th)
          cc.ls.forEach((l, j) => drawLine(c, l, b.x + pad, b.y + pad * 1.6 + ir * 2 + cc.sz * 1.3 * (j + 0.5), 'left', { ...cc.tOpt, size: cc.sz }))
        }
        c.restore()
      })
      if (mode === 'choice') return
      const ka = prog(t, revealOf(o.items[1], 1, 0.35, 0.65), 0.35)
      if (ka <= 0.001) return
      const ax = x + cw + gap / 2,
        ay = y + ch / 2,
        r = S * 0.03 * easeOutBack(ka)
      c.save()
      soft(c, S * 0.015, 0.15, S * 0.004, () => {
        c.fillStyle = th.accent
        c.beginPath()
        c.arc(ax, ay, r, 0, Math.PI * 2)
        c.fill()
      })
      drawLine(c, '→', ax, ay, 'center', { size: r * 1.15, weight: 800, color: '#fff' })
      c.restore()
    }
  }
}
