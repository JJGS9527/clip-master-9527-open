/**
 * 风格8「橙色章节卡」的关键词 / 重点词摆放（K01–K22）：和风格7 是另一套，干净的矢量排法（不手写、不放大入场）。
 * 每一种定下主画面小窗在舞台卡里的位置和每个词的格子，字绕着小窗排、互不重叠。
 */
import { clamp01, easeBack, easeOut, fitSize, lerp, ocCheck, ocCross, ocPanel, ocPill, ocText, OC_MONO, plain, prog, rgba, rrPath, setFont, wrapText, type Box, type Ctx, type OcTheme } from './orangeCardKit'

type N4 = [number, number, number, number]
export type OcWordCtx = { g: Ctx; th: OcTheme; words: string[]; slots: Box[]; host: Box | null; t: number; u: number; stage: Box; land: boolean; family: string }
type Def = { id: string; name: string; shape: string; host: [N4 | null, N4 | null]; slots: (n: number, land: boolean) => N4[]; draw: (c: OcWordCtx) => void }
const cx = (b: Box): number => b.x + b.w / 2
const cy = (b: Box): number => b.y + b.h / 2
const col = (n: number, x0: number, x1: number, y0: number, y1: number, gap = 0.03): N4[] => {
  const h = (y1 - y0 - gap * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => [x0, y0 + i * (h + gap), x1, y0 + i * (h + gap) + h])
}
const row = (n: number, x0: number, x1: number, y0: number, y1: number, gap = 0.025): N4[] => {
  const w = (x1 - x0 - gap * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => [x0 + i * (w + gap), y0, x0 + i * (w + gap) + w, y1])
}
/** 第 i 个词：0.14 秒错开，从下方 / 一侧滑进来（不缩放） */
const k = (t: number, i: number, d = 0.14): number => easeOut(prog(t, 0.15 + i * d, 0.45))
const kb = (t: number, i: number, d = 0.14): number => easeBack(prog(t, 0.15 + i * d, 0.5), 1.3)

/** 在格子里放一个词，可选底：none / chip（浅橙胶囊）/ solid（橙底白字）/ panel（浅灰卡）/ card（白卡带投影） */
function word(c: OcWordCtx, i: number, o: { box?: Box; size?: number; weight?: number; color?: string; align?: CanvasTextAlign; deco?: 'none' | 'chip' | 'solid' | 'panel' | 'card'; from?: 'up' | 'left' | 'right' | 'down'; kk?: number } = {}): Box {
  const b = o.box ?? c.slots[i]
  const text = c.words[i] ?? ''
  if (!b || !text) return b ?? { x: 0, y: 0, w: 0, h: 0 }
  const g = c.g
  const kk = o.kk ?? kb(c.t, i)
  const a = clamp01((o.kk ?? k(c.t, i)) * 2.5)
  if (a <= 0.001) return b
  const deco = o.deco ?? 'none'
  const padX = deco === 'none' ? 0 : b.h * 0.34
  const size = fitSize(g, text, b.w - padX * 2, Math.min(b.h * (o.size ?? 0.58), b.w), o.weight ?? 900, c.family, 0.32)
  setFont(g, size, o.weight ?? 900, c.family)
  const tw = g.measureText(plain(text)).width
  const align = o.align ?? 'center'
  const x0 = align === 'center' ? cx(b) - tw / 2 : align === 'left' ? b.x + padX : b.x + b.w - padX - tw
  const from = o.from ?? 'up'
  const off = (1 - kk) * size * 0.9
  const dx = from === 'left' ? -off : from === 'right' ? off : 0
  const dy = from === 'up' ? off : from === 'down' ? -off : 0
  const box = { x: x0 - padX, y: cy(b) - size * 0.95, w: tw + padX * 2, h: size * 1.9 }
  g.save()
  g.globalAlpha *= a
  g.translate(dx, dy)
  if (deco === 'chip') {
    g.fillStyle = c.th.soft
    rrPath(g, box, box.h / 2)
    g.fill()
  } else if (deco === 'solid') {
    g.fillStyle = c.th.accent
    rrPath(g, box, box.h * 0.28)
    g.fill()
  } else if (deco === 'panel') ocPanel(g, box, c.th, box.h * 0.28)
  else if (deco === 'card') {
    g.shadowColor = 'rgba(20,20,40,0.08)'
    g.shadowBlur = size * 0.6
    g.shadowOffsetY = size * 0.1
    g.fillStyle = c.th.card
    rrPath(g, box, box.h * 0.28)
    g.fill()
    g.shadowColor = 'transparent'
  }
  ocText(g, text, x0, cy(b) + size * 0.04, size, c.th, { weight: o.weight ?? 900, family: c.family, color: o.color ?? (deco === 'chip' ? c.th.accent : deco === 'solid' ? '#FFFFFF' : c.th.ink) })
  g.restore()
  return box
}
/** 细线（直线，干净） */
function line(c: OcWordCtx, x0: number, y0: number, x1: number, y1: number, kk: number, color = c.th.mute, w = 2): void {
  if (kk <= 0) return
  const g = c.g
  g.save()
  g.strokeStyle = color
  g.lineWidth = c.u * w
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(x0, y0)
  g.lineTo(lerp(x0, x1, kk), lerp(y0, y1, kk))
  g.stroke()
  g.restore()
}
function arrowHead(c: OcWordCtx, x: number, y: number, ang: number, color: string): void {
  const g = c.g
  const L = c.u * 12
  g.save()
  g.fillStyle = color
  g.beginPath()
  g.moveTo(x, y)
  g.lineTo(x - Math.cos(ang - 0.45) * L, y - Math.sin(ang - 0.45) * L)
  g.lineTo(x - Math.cos(ang + 0.45) * L, y - Math.sin(ang + 0.45) * L)
  g.closePath()
  g.fill()
  g.restore()
}

const D: Def[] = [
  {
    id: 'k01', name: '页签插在小窗顶边（词像文件夹标签）', shape: 'round',
    host: [[0.22, 0.3, 0.78, 0.92], [0.12, 0.3, 0.88, 0.94]],
    slots: (n) => row(Math.min(4, n), 0.24, 0.76, 0.14, 0.3, 0.012),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        const g = c.g
        const kk = k(c.t, i)
        const tab = { x: b.x, y: b.y + (1 - kk) * b.h, w: b.w, h: b.h * kk + c.u * 4 }
        g.save()
        g.fillStyle = i === 0 ? c.th.accent : c.th.soft
        rrPath(g, { ...tab, h: tab.h + b.h * 0.3 }, c.u * 12)
        g.fill()
        g.restore()
        word(c, i, { box: { ...b, y: b.y + b.h * 0.06 }, size: 0.5, color: i === 0 ? '#FFFFFF' : c.th.accent, kk: 1 })
      })
  },
  {
    id: 'k02', name: '小窗下方一排字条（括号收拢）', shape: 'round',
    host: [[0.3, 0.06, 0.7, 0.62], [0.2, 0.04, 0.8, 0.56]],
    slots: (n, land) => row(Math.min(4, n), land ? 0.06 : 0.03, land ? 0.94 : 0.97, land ? 0.76 : 0.72, land ? 0.94 : 0.9, 0.02),
    draw: (c) => {
      const h = c.host
      const first = c.slots[0],
        last = c.slots[c.slots.length - 1]
      if (h && first && last) {
        const y = first.y - c.u * 18
        const kk = k(c.t, 0)
        line(c, cx(h), h.y + h.h + c.u * 4, cx(h), y, kk, c.th.mute)
        line(c, cx(first), y, cx(last), y, kk, c.th.mute)
        c.slots.forEach((b) => line(c, cx(b), y, cx(b), b.y, kk, c.th.mute))
      }
      c.slots.forEach((_, i) => word(c, i, { deco: i === c.slots.length - 1 ? 'solid' : 'chip', size: 0.46 }))
    }
  },
  {
    id: 'k03', name: '左侧三行大字堆叠（最后一行橙色）', shape: 'round',
    host: [[0.66, 0.1, 0.97, 0.9], [0.56, 0.6, 0.97, 0.98]],
    slots: (n, land) => col(Math.min(3, n), 0.04, land ? 0.62 : 0.96, land ? 0.12 : 0.04, land ? 0.88 : 0.56, 0.02),
    draw: (c) => c.slots.forEach((_, i) => word(c, i, { align: 'left', size: 0.78, from: 'left', color: i === c.slots.length - 1 ? c.th.accent : c.th.ink }))
  },
  {
    id: 'k04', name: '小灰字 + 巨大橙字两层标题', shape: 'round',
    host: [[0.74, 0.06, 0.97, 0.46], [0.6, 0.66, 0.97, 0.98]],
    slots: (_n, land) => (land ? [[0.04, 0.2, 0.7, 0.34], [0.04, 0.38, 0.96, 0.84]] : [[0.04, 0.06, 0.96, 0.16], [0.04, 0.18, 0.96, 0.6]]),
    draw: (c) => {
      word(c, 0, { align: 'left', size: 0.62, weight: 700, color: c.th.ink2, from: 'left' })
      word(c, 1, { align: 'left', size: 0.8, color: c.th.accent, from: 'left', kk: kb(c.t, 2) })
    }
  },
  {
    id: 'k05', name: '编号竖列 + 进度点（读到哪亮到哪）', shape: 'round',
    host: [[0.62, 0.1, 0.97, 0.9], [0.24, 0.04, 0.76, 0.46]],
    slots: (n, land) => (land ? col(n, 0.1, 0.56, 0.1, 0.9, 0.03) : col(n, 0.14, 0.96, 0.54, 0.98, 0.02)),
    draw: (c) => {
      const g = c.g
      const x = c.slots[0]!.x - c.u * 34
      const y0 = cy(c.slots[0]!),
        y1 = cy(c.slots[c.slots.length - 1]!)
      line(c, x, y0, x, y1, k(c.t, 0), c.th.mute, 2)
      const act = Math.min(c.slots.length - 1, Math.floor(Math.max(0, c.t - 0.6) / 1.2))
      c.slots.forEach((b, i) => {
        const on = i <= act && c.t > 0.6
        g.save()
        g.globalAlpha *= k(c.t, i)
        g.fillStyle = on ? c.th.accent : c.th.card
        g.strokeStyle = on ? c.th.accent : c.th.mute
        g.lineWidth = c.u * 2.4
        g.beginPath()
        g.arc(x, cy(b), c.u * 10, 0, Math.PI * 2)
        g.fill()
        g.stroke()
        g.restore()
        ocText(g, String(i + 1).padStart(2, '0'), b.x, cy(b), Math.min(b.h * 0.42, c.u * 40), c.th, { family: OC_MONO, weight: 600, color: on ? c.th.accent : c.th.mute, alpha: k(c.t, i) })
        word(c, i, { box: { x: b.x + b.h * 0.9, y: b.y, w: b.w - b.h * 0.9, h: b.h }, align: 'left', size: 0.52, from: 'left', color: i === act ? c.th.ink : c.th.ink2 })
      })
    }
  },
  {
    id: 'k06', name: '一句话里框选关键词', shape: 'round',
    host: [[0.04, 0.12, 0.34, 0.88], [0.26, 0.6, 0.74, 0.98]],
    slots: (_n, land) => (land ? [[0.4, 0.14, 0.96, 0.86]] : [[0.05, 0.04, 0.95, 0.54]]),
    draw: (c) => {
      const b = c.slots[0]!
      const g = c.g
      const text = c.words.join('')
      const fs = Math.min(b.h / 3.4, c.u * 88)
      setFont(g, fs, 900, c.family)
      const lines: string[] = []
      let ln = ''
      for (const ch of Array.from(text)) {
        if (g.measureText(plain(ln + ch)).width > b.w && plain(ln)) (lines.push(ln), (ln = ch))
        else ln += ch
      }
      if (ln) lines.push(ln)
      let open = false
      lines.slice(0, 4).forEach((l, li) => {
        const y = b.y + fs * 0.9 + li * fs * 1.5
        let x = b.x
        l.split('**').forEach((p, pi) => {
          if (pi > 0) open = !open
          if (!p) return
          const w = g.measureText(p).width
          const kk = k(c.t, li)
          if (open) {
            const fk = easeOut(prog(c.t, 0.5 + li * 0.2, 0.4))
            g.save()
            g.strokeStyle = c.th.accent
            g.lineWidth = c.u * 4
            rrPath(g, { x: x - fs * 0.12, y: y - fs * 0.72, w: (w + fs * 0.24) * fk, h: fs * 1.4 }, fs * 0.2)
            g.stroke()
            g.restore()
          }
          ocText(g, p, x, y + (1 - kk) * fs * 0.5, fs, c.th, { family: c.family, weight: 900, color: open ? c.th.accent : c.th.ink, alpha: kk })
          x += w
        })
      })
    }
  },
  {
    id: 'k07', name: '橙色数值徽章 + 说明（小窗在侧）', shape: 'round',
    host: [[0.66, 0.1, 0.97, 0.9], [0.26, 0.58, 0.74, 0.98]],
    slots: (_n, land) => (land ? [[0.06, 0.12, 0.56, 0.68], [0.06, 0.72, 0.6, 0.88]] : [[0.1, 0.04, 0.9, 0.42], [0.06, 0.44, 0.94, 0.54]]),
    draw: (c) => {
      const b = c.slots[0]!
      const g = c.g
      const r = Math.min(b.w, b.h) * 0.48
      const kk = k(c.t, 0)
      g.save()
      g.globalAlpha *= kk
      g.fillStyle = c.th.accent
      g.beginPath()
      g.arc(cx(b), cy(b), r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * kk)
      g.lineTo(cx(b), cy(b))
      g.fill()
      g.restore()
      word(c, 0, { box: { x: cx(b) - r * 0.8, y: cy(b) - r * 0.5, w: r * 1.6, h: r }, size: 0.8, color: '#FFFFFF', kk: kb(c.t, 1) })
      word(c, 1, { size: 0.6, weight: 700, color: c.th.ink2, kk: kb(c.t, 3) })
    }
  },
  {
    id: 'k08', name: '时间码标记（词落在时间线上）', shape: 'round',
    host: [[0.3, 0.04, 0.7, 0.5], [0.2, 0.03, 0.8, 0.42]],
    slots: (n, land) => (land ? row(n, 0.04, 0.96, 0.66, 0.9, 0.02) : col(n, 0.24, 0.96, 0.5, 0.98, 0.025)),
    draw: (c) => {
      const g = c.g
      if (c.land) {
        const y = c.slots[0]!.y - c.u * 26
        line(c, c.slots[0]!.x, y, c.slots[c.slots.length - 1]!.x + c.slots[c.slots.length - 1]!.w, y, k(c.t, 0), c.th.ink, 3)
        c.slots.forEach((b, i) => {
          g.save()
          g.globalAlpha *= k(c.t, i)
          g.fillStyle = c.th.accent
          rrPath(g, { x: cx(b) - c.u * 4, y: y - c.u * 12, w: c.u * 8, h: c.u * 24 }, c.u * 3)
          g.fill()
          g.restore()
          ocText(g, '00:' + String(8 + i * 7).padStart(2, '0'), cx(b), y - c.u * 30, Math.min(b.h * 0.24, c.u * 26), c.th, { family: OC_MONO, weight: 600, color: c.th.mute, align: 'center', alpha: k(c.t, i) })
          word(c, i, { size: 0.44, weight: 800 })
        })
      } else {
        const x = c.slots[0]!.x - c.u * 30
        line(c, x, c.slots[0]!.y, x, c.slots[c.slots.length - 1]!.y + c.slots[c.slots.length - 1]!.h, k(c.t, 0), c.th.ink, 3)
        c.slots.forEach((b, i) => {
          g.save()
          g.globalAlpha *= k(c.t, i)
          g.fillStyle = c.th.accent
          rrPath(g, { x: x - c.u * 12, y: cy(b) - c.u * 4, w: c.u * 24, h: c.u * 8 }, c.u * 3)
          g.fill()
          g.restore()
          ocText(g, '00:' + String(8 + i * 7).padStart(2, '0'), x - c.u * 18, cy(b), c.u * 24, c.th, { family: OC_MONO, weight: 600, color: c.th.mute, align: 'right', alpha: k(c.t, i) })
          word(c, i, { size: 0.5, weight: 800, align: 'left', from: 'left' })
        })
      }
    }
  },
  {
    id: 'k09', name: '十字四分（小窗居中，四个词在四格）', shape: 'circle',
    host: [[0.38, 0.28, 0.62, 0.72], [0.3, 0.33, 0.7, 0.67]],
    slots: (n, land) => (land ? [[0.04, 0.06, 0.46, 0.4], [0.54, 0.06, 0.96, 0.4], [0.04, 0.6, 0.46, 0.94], [0.54, 0.6, 0.96, 0.94]] : [[0.03, 0.04, 0.47, 0.28], [0.53, 0.04, 0.97, 0.28], [0.03, 0.72, 0.47, 0.96], [0.53, 0.72, 0.97, 0.96]]).slice(0, Math.max(2, Math.min(4, n))) as N4[],
    draw: (c) => {
      const s = c.stage
      line(c, s.x + s.w * 0.5, s.y + s.h * 0.02, s.x + s.w * 0.5, s.y + s.h * 0.98, k(c.t, 0), rgba(c.th.mute, 0.6), 2)
      line(c, s.x + s.w * 0.02, s.y + s.h * 0.5, s.x + s.w * 0.98, s.y + s.h * 0.5, k(c.t, 0), rgba(c.th.mute, 0.6), 2)
      c.slots.forEach((_, i) => word(c, i, { size: 0.36, deco: i === 3 ? 'solid' : 'none', from: i % 2 ? 'right' : 'left' }))
    }
  },
  {
    id: 'k10', name: '对角线：左上词 · 小窗 · 右下词', shape: 'round',
    host: [[0.36, 0.24, 0.64, 0.76], [0.28, 0.3, 0.72, 0.7]],
    slots: (_n, land) => (land ? [[0.03, 0.06, 0.4, 0.24], [0.6, 0.76, 0.97, 0.94]] : [[0.03, 0.04, 0.7, 0.22], [0.3, 0.78, 0.97, 0.96]]),
    draw: (c) => {
      const s = c.stage
      // 两段线：左上词 → 小窗左上角，小窗右下角 → 右下词（不从小窗底下穿过去）
      if (c.host) {
        line(c, s.x + s.w * 0.05, s.y + s.h * 0.28, c.host.x - c.u * 8, c.host.y + c.host.h * 0.2, k(c.t, 0), c.th.accent, 3)
        line(c, c.host.x + c.host.w + c.u * 8, c.host.y + c.host.h * 0.8, s.x + s.w * 0.95, s.y + s.h * 0.72, k(c.t, 1), c.th.accent, 3)
      }
      word(c, 0, { align: 'left', size: 0.62, from: 'left' })
      word(c, 1, { align: 'right', size: 0.62, from: 'right', color: c.th.accent })
    }
  },
  {
    id: 'k11', name: '左划掉右打勾（两栏对比卡）', shape: 'round',
    host: [[0.4, 0.06, 0.6, 0.44], [0.3, 0.04, 0.7, 0.38]],
    slots: (_n, land) => (land ? [[0.04, 0.52, 0.48, 0.94], [0.52, 0.52, 0.96, 0.94]] : [[0.04, 0.44, 0.96, 0.68], [0.04, 0.72, 0.96, 0.96]]),
    draw: (c) => {
      c.slots.forEach((b, i) => {
        const g = c.g
        const kk = k(c.t, i * 2)
        g.save()
        g.globalAlpha *= kk
        g.fillStyle = i ? c.th.soft : c.th.panel
        rrPath(g, b, c.u * 18)
        g.fill()
        g.restore()
        const s = Math.min(b.h * 0.3, c.u * 44)
        if (i) ocCheck(g, b.x + s * 0.7, cy(b) - s / 2, s, c.th.ok, prog(c.t, 0.6, 0.3))
        else ocCross(g, b.x + s * 0.7, cy(b) - s / 2, s, c.th.no, prog(c.t, 0.4, 0.3))
        const wb = word(c, i, { box: { x: b.x + s * 2, y: b.y, w: b.w - s * 2.6, h: b.h }, align: 'left', size: 0.42, color: i ? c.th.accent : c.th.mute, kk: kb(c.t, i * 2) })
        if (!i && c.t > 0.9) line(c, wb.x, cy(wb), wb.x + wb.w, cy(wb), prog(c.t, 0.9, 0.3), c.th.no, 3)
      })
    }
  },
  {
    id: 'k12', name: '词条 + 释义（是什么）', shape: 'round',
    host: [[0.7, 0.08, 0.97, 0.6], [0.6, 0.66, 0.97, 0.98]],
    slots: (_n, land) => (land ? [[0.05, 0.16, 0.64, 0.46], [0.05, 0.54, 0.64, 0.9]] : [[0.05, 0.06, 0.95, 0.28], [0.05, 0.32, 0.95, 0.62]]),
    draw: (c) => {
      const g = c.g
      const b0 = c.slots[0]!,
        b1 = c.slots[1]!
      ocPill(g, '是什么', b0.x, b0.y - c.u * 4, Math.min(c.u * 26, b0.h * 0.18), c.th, { alpha: k(c.t, 0) })
      word(c, 0, { box: { ...b0, y: b0.y + b0.h * 0.12 }, align: 'left', size: 0.62, from: 'left' })
      line(c, b1.x, b1.y - c.u * 6, b1.x + b1.w, b1.y - c.u * 6, k(c.t, 1), rgba(c.th.mute, 0.5), 2)
      const fs = Math.min(b1.h / 3.2, c.u * 46)
      setFont(g, fs, 500, c.family)
      const rows = wrapText(g, c.words[1] ?? '', b1.w, 3)
      rows.forEach((r, i) => ocText(g, r, b1.x, b1.y + fs * (0.9 + i * 1.45), fs, c.th, { family: c.family, weight: 500, color: c.th.ink2, alpha: k(c.t, 2 + i) }))
    }
  },
  {
    id: 'k13', name: '底部滚动字带（词一直往左走）', shape: 'round',
    host: [[0.24, 0.04, 0.76, 0.68], [0.12, 0.04, 0.88, 0.6]],
    slots: (_n, land) => (land ? [[0, 0.76, 1, 0.94]] : [[0, 0.68, 1, 0.9]]),
    draw: (c) => {
      const b = c.slots[0]!
      const g = c.g
      const kk = k(c.t, 0)
      g.save()
      g.globalAlpha *= kk
      g.fillStyle = c.th.accent
      g.fillRect(b.x, b.y, b.w, b.h)
      rrPath(g, b, 0)
      g.clip()
      const fs = b.h * 0.46
      setFont(g, fs, 900, c.family)
      const items = c.words.map((w) => plain(w) + '   ●   ')
      const unit = items.reduce((a, s) => a + g.measureText(s).width, 0) || 1
      let x = b.x - ((c.t * c.u * 120) % unit)
      while (x < b.x + b.w) {
        for (const s of items) {
          g.fillStyle = '#FFFFFF'
          g.textBaseline = 'middle'
          g.fillText(s, x, cy(b))
          x += g.measureText(s).width
        }
      }
      g.restore()
    }
  },
  {
    id: 'k14', name: '三段式：A → B → C（干净箭头）', shape: 'round',
    host: [[0.74, 0.06, 0.97, 0.42], [0.62, 0.03, 0.97, 0.3]],
    slots: (n, land) => (land ? row(Math.min(4, Math.max(2, n)), 0.04, 0.96, 0.52, 0.86, 0.08) : col(Math.min(4, Math.max(2, n)), 0.1, 0.9, 0.36, 0.98, 0.07)),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        word(c, i, { deco: i === c.slots.length - 1 ? 'solid' : 'card', size: 0.4 })
        const nb = c.slots[i + 1]
        if (!nb) return
        const kk = prog(c.t, 0.35 + i * 0.14, 0.3)
        if (c.land) {
          const x0 = b.x + b.w + c.u * 8,
            x1 = nb.x - c.u * 8
          line(c, x0, cy(b), x1, cy(b), kk, c.th.accent, 3)
          if (kk >= 1) arrowHead(c, x1, cy(b), 0, c.th.accent)
        } else {
          const y0 = b.y + b.h + c.u * 4,
            y1 = nb.y - c.u * 4
          line(c, cx(b), y0, cx(b), y1, kk, c.th.accent, 3)
          if (kk >= 1) arrowHead(c, cx(b), y1, Math.PI / 2, c.th.accent)
        }
      })
  },
  {
    id: 'k15', name: '从小窗冒出的对话气泡', shape: 'round',
    host: [[0.04, 0.2, 0.34, 0.92], [0.04, 0.5, 0.46, 0.98]],
    slots: (n, land) => (land ? col(Math.min(3, n), 0.42, 0.96, 0.1, 0.9, 0.06) : col(Math.min(3, n), 0.5, 0.97, 0.04, 0.94, 0.04)),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        const g = c.g
        const kk = k(c.t, i * 1.6)
        g.save()
        g.globalAlpha *= kk
        g.translate(-(1 - kk) * c.u * 40, 0)
        g.fillStyle = i === c.slots.length - 1 ? c.th.accent : c.th.panel
        rrPath(g, b, Math.min(b.h * 0.4, c.u * 30))
        g.fill()
        g.beginPath()
        g.moveTo(b.x, cy(b) - c.u * 10)
        g.lineTo(b.x - c.u * 18, cy(b) + c.u * 8)
        g.lineTo(b.x + c.u * 6, cy(b) + c.u * 10)
        g.fill()
        g.restore()
        word(c, i, { box: { x: b.x + b.h * 0.3, y: b.y, w: b.w - b.h * 0.6, h: b.h }, align: 'left', size: 0.42, color: i === c.slots.length - 1 ? '#FFFFFF' : c.th.ink, kk: kb(c.t, i * 1.6), from: 'left' })
      })
  },
  {
    id: 'k16', name: '标签云（按重要程度大小不一）', shape: 'round',
    host: [[0.36, 0.3, 0.64, 0.7], [0.3, 0.36, 0.7, 0.64]],
    slots: (n, land) =>
      (land
        ? [[0.05, 0.06, 0.4, 0.26], [0.6, 0.06, 0.95, 0.26], [0.04, 0.4, 0.32, 0.6], [0.68, 0.4, 0.96, 0.6], [0.08, 0.74, 0.44, 0.94], [0.56, 0.74, 0.92, 0.94]]
        : [[0.04, 0.04, 0.6, 0.16], [0.5, 0.18, 0.96, 0.3], [0.04, 0.68, 0.5, 0.8], [0.4, 0.84, 0.96, 0.96], [0.04, 0.18, 0.46, 0.3], [0.54, 0.68, 0.96, 0.8]]
      ).slice(0, n) as N4[],
    draw: (c) => c.slots.forEach((_, i) => word(c, i, { deco: i === 0 ? 'solid' : i < 3 ? 'chip' : 'panel', size: [0.5, 0.42, 0.4, 0.36, 0.34, 0.34][i] ?? 0.34, weight: i < 2 ? 900 : 700 }))
  },
  {
    id: 'k17', name: '整句 + 橙色荧光条滑到关键词后面', shape: 'round',
    host: [[0.04, 0.14, 0.32, 0.86], [0.28, 0.62, 0.72, 0.98]],
    slots: (_n, land) => (land ? [[0.38, 0.14, 0.96, 0.86]] : [[0.05, 0.04, 0.95, 0.56]]),
    draw: (c) => {
      const b = c.slots[0]!
      const g = c.g
      const text = c.words.join('')
      const fs = Math.min(b.h / 3.4, c.u * 86)
      setFont(g, fs, 900, c.family)
      const lines: string[] = []
      let ln = ''
      for (const ch of Array.from(text)) {
        if (g.measureText(plain(ln + ch)).width > b.w && plain(ln)) (lines.push(ln), (ln = ch))
        else ln += ch
      }
      if (ln) lines.push(ln)
      let open = false
      lines.slice(0, 4).forEach((l, li) => {
        const y = b.y + fs * 0.9 + li * fs * 1.5
        let x = b.x
        l.split('**').forEach((p, pi) => {
          if (pi > 0) open = !open
          if (!p) return
          const w = g.measureText(p).width
          if (open) {
            const hk = easeOut(prog(c.t, 0.5 + li * 0.2, 0.45))
            g.save()
            g.fillStyle = c.th.accent
            rrPath(g, { x: x - fs * 0.08, y: y - fs * 0.62, w: (w + fs * 0.16) * hk, h: fs * 1.24 }, fs * 0.14)
            g.fill()
            g.restore()
          }
          ocText(g, p, x, y, fs, c.th, { family: c.family, weight: 900, color: open && c.t > 0.7 + li * 0.2 ? '#FFFFFF' : c.th.ink, alpha: k(c.t, li) })
          x += w
        })
      })
    }
  },
  {
    id: 'k18', name: '大数「3 步」+ 三个小步骤条', shape: 'round',
    host: [[0.72, 0.08, 0.97, 0.92], [0.56, 0.04, 0.97, 0.42]],
    slots: (n, land) => (land ? [[0.04, 0.1, 0.32, 0.9], ...col(Math.max(1, n - 1), 0.36, 0.68, 0.16, 0.84, 0.05)] : [[0.04, 0.04, 0.5, 0.42], ...col(Math.max(1, n - 1), 0.04, 0.96, 0.48, 0.98, 0.03)]),
    draw: (c) => {
      word(c, 0, { size: 0.5, color: c.th.accent })
      c.slots.slice(1).forEach((b, i) => {
        const g = c.g
        const kk = k(c.t, i + 1)
        g.save()
        g.globalAlpha *= kk
        g.fillStyle = c.th.panel
        rrPath(g, b, c.u * 14)
        g.fill()
        g.fillStyle = c.th.accent
        rrPath(g, { x: b.x, y: b.y, w: c.u * 8, h: b.h }, c.u * 4)
        g.fill()
        g.restore()
        word(c, i + 1, { box: { x: b.x + c.u * 26, y: b.y, w: b.w - c.u * 40, h: b.h }, align: 'left', size: 0.42, from: 'left' })
      })
    }
  },
  {
    id: 'k19', name: '大引号金句（小窗在角落）', shape: 'round',
    host: [[0.76, 0.56, 0.97, 0.94], [0.62, 0.68, 0.97, 0.98]],
    slots: (_n, land) => (land ? [[0.1, 0.14, 0.72, 0.8]] : [[0.1, 0.1, 0.92, 0.62]]),
    draw: (c) => {
      const b = c.slots[0]!
      const g = c.g
      ocText(g, '“', c.stage.x + c.stage.w * 0.02, b.y + c.u * 30, Math.min(b.h * 0.5, c.u * 220), c.th, { weight: 900, color: c.th.accent, alpha: k(c.t, 0) })
      const fs = Math.min(b.h / 3.2, c.u * 76)
      setFont(g, fs, 900, c.family)
      const rows = wrapText(g, c.words.join(''), b.w, 3)
      rows.forEach((r, i) => ocText(g, r, b.x, b.y + fs * (0.9 + i * 1.4) + (1 - k(c.t, i + 1)) * fs * 0.5, fs, c.th, { family: c.family, weight: 900, alpha: k(c.t, i + 1) }))
    }
  },
  {
    id: 'k20', name: '进度刻度条（词落在百分比位置）', shape: 'round',
    host: [[0.36, 0.04, 0.64, 0.46], [0.28, 0.03, 0.72, 0.38]],
    slots: (n, land) => (land ? row(n, 0.04, 0.96, 0.74, 0.92, 0.02) : row(Math.min(3, n), 0.03, 0.97, 0.66, 0.84, 0.02)),
    draw: (c) => {
      const g = c.g
      const n = c.slots.length
      const bar = { x: c.slots[0]!.x, y: c.slots[0]!.y - c.u * 54, w: c.slots[n - 1]!.x + c.slots[n - 1]!.w - c.slots[0]!.x, h: c.u * 18 }
      ocPanel(g, bar, c.th, bar.h / 2)
      const kk = easeOut(prog(c.t, 0.2, 1.6))
      g.fillStyle = c.th.accent
      rrPath(g, { ...bar, w: Math.max(bar.h, bar.w * kk) }, bar.h / 2)
      g.fill()
      c.slots.forEach((b, i) => {
        const at = (i + 1) / n
        ocText(g, Math.round(at * 100) + '%', cx(b), bar.y - c.u * 22, c.u * 24, c.th, { family: OC_MONO, weight: 600, color: kk >= at - 0.02 ? c.th.accent : c.th.mute, align: 'center' })
        word(c, i, { size: 0.5, weight: 800, color: kk >= at - 0.02 ? c.th.ink : c.th.mute, kk: kb(c.t, i * 3) })
      })
    }
  },
  {
    id: 'k21', name: '列表卡逐行（右侧带箭头）', shape: 'round',
    host: [[0.04, 0.1, 0.36, 0.9], [0.3, 0.6, 0.7, 0.98]],
    slots: (n, land) => (land ? col(n, 0.42, 0.96, 0.1, 0.9, 0.03) : col(n, 0.04, 0.96, 0.04, 0.56, 0.025)),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        const g = c.g
        const kk = k(c.t, i)
        g.save()
        g.globalAlpha *= kk
        g.translate((1 - kk) * c.u * 40, 0)
        g.fillStyle = c.th.panel
        rrPath(g, b, c.u * 14)
        g.fill()
        const ax = b.x + b.w - b.h * 0.55,
          ay = cy(b)
        g.strokeStyle = c.th.accent
        g.lineWidth = c.u * 3
        g.lineCap = 'round'
        g.beginPath()
        g.moveTo(ax - b.h * 0.12, ay - b.h * 0.14)
        g.lineTo(ax + b.h * 0.04, ay)
        g.lineTo(ax - b.h * 0.12, ay + b.h * 0.14)
        g.stroke()
        g.restore()
        word(c, i, { box: { x: b.x + c.u * 24, y: b.y, w: b.w - b.h - c.u * 24, h: b.h }, align: 'left', size: 0.44, weight: 800, kk: kb(c.t, i), from: 'right' })
      })
  },
  {
    id: 'k22', name: '层级树（一个词分出几个分支）', shape: 'round',
    host: [[0.76, 0.04, 0.97, 0.36], [0.62, 0.03, 0.97, 0.3]],
    slots: (n, land) => (land ? [[0.3, 0.08, 0.7, 0.28], ...row(Math.max(1, n - 1), 0.04, 0.96, 0.62, 0.86, 0.04)] : [[0.04, 0.34, 0.6, 0.5], ...col(Math.max(1, n - 1), 0.3, 0.96, 0.58, 0.98, 0.03)]),
    draw: (c) => {
      const root = c.slots[0]!
      const kids = c.slots.slice(1)
      word(c, 0, { deco: 'solid', size: 0.5 })
      kids.forEach((b, i) => {
        const kk = prog(c.t, 0.35 + i * 0.12, 0.35)
        if (c.land) {
          const my = (root.y + root.h + b.y) / 2
          line(c, cx(root), root.y + root.h, cx(root), my, kk, c.th.mute, 2.4)
          line(c, cx(root), my, cx(b), my, kk, c.th.mute, 2.4)
          line(c, cx(b), my, cx(b), b.y, kk, c.th.mute, 2.4)
        } else {
          const x = root.x + c.u * 24
          line(c, x, root.y + root.h, x, cy(b), kk, c.th.mute, 2.4)
          line(c, x, cy(b), b.x, cy(b), kk, c.th.mute, 2.4)
        }
        word(c, i + 1, { deco: 'card', size: 0.42, kk: kb(c.t, i + 2) })
      })
    }
  }
]
export const OC_WORDS: Array<[string, string]> = D.map((d) => [d.id, d.name])
export const OC_WORD_BY_ID = new Map(D.map((d) => [d.id, d]))
export const OC_WORD_SAMPLES: Record<string, string[]> = {
  k04: ['一个人也能拍出', '电影感'],
  k06: ['电影感的秘密不在器材，而在**反差和方向**。'],
  k07: ['24mm', '主机位用广角，拍下整个房间'],
  k10: ['构图是底板', '灯光给它立体感'],
  k11: ['正对窗户：脸很平', '侧对窗户：自然阴影'],
  k12: ['试播视频', '只推给非粉丝、不进主页作品列表的视频，用来在新观众身上测试内容。'],
  k17: ['别盯着点赞，算法真正看的是**分享和收藏**。'],
  k18: ['3 步', '定方向', '建点子库', '发试播视频'],
  k19: ['好的灯光能让便宜手机拍出电影感。'],
  k22: ['机位', '主机位', '侧面', '特写', '俯拍']
}
export const OC_WORD_DEFAULT = ['构图', '灯光', '运动', '配乐']
function rel(st: Box, n: N4): Box {
  return { x: st.x + n[0] * st.w, y: st.y + n[1] * st.h, w: (n[2] - n[0]) * st.w, h: (n[3] - n[1]) * st.h }
}
export function ocWordGeom(id: string, stage: Box, land: boolean, n: number): { host: Box | null; shape: string; slots: Box[] } {
  const d = OC_WORD_BY_ID.get(id) ?? D[0]!
  const h = d.host[land ? 0 : 1]
  return { host: h ? rel(stage, h) : null, shape: d.shape, slots: d.slots(Math.max(1, Math.min(6, n)), land).map((s) => rel(stage, s)) }
}
export function drawOcWords(c: Omit<OcWordCtx, 'slots' | 'host'> & { id: string }): void {
  const d = OC_WORD_BY_ID.get(c.id) ?? D[0]!
  const geo = ocWordGeom(d.id, c.stage, c.land, c.words.length)
  const whole = d.id === 'k06' || d.id === 'k17' || d.id === 'k19' || d.id === 'k13'
  d.draw({ ...c, words: whole ? c.words : c.words.slice(0, geo.slots.length), slots: geo.slots, host: geo.host })
}
