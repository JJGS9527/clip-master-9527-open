/**
 * 风格7「手绘卡片」的关键词 / 重点词摆放（W01–W25）：管的是字摆在哪、怎么排，不是颜色。
 * 每一种同时定下主画面小窗在舞台卡里的位置（文字绕着它排、互不重叠），和每个词的格子。
 * 舞台卡 = 横屏整块内容区；竖屏 = 字幕带上方那块（下方放要点卡）。
 */
import { clamp01, drawCard, easeBack, easeOut, fitSize, HAND, handArrow, lerp, marker, MONO, noise, pencil, plain, prog, rgba, richLine, rrPath, SANS, scribbleCircle, setFont, underline, check, type Box, type Ctx, type SkTheme } from './sketchCardKit'

export type SkWordGeom = { host: Box | null; shape: string; slots: Box[] }
type N4 = [number, number, number, number]
type Def = {
  id: string
  name: string
  shape: string
  /** 横屏 / 竖屏：主画面窗（舞台卡里的比例），null = 这一种不放主画面窗 */
  host: [N4 | null, N4 | null]
  /** n 个词时每个词的格子（舞台卡里的比例） */
  slots: (n: number, land: boolean) => N4[]
  draw: (c: WordCtx) => void
}
export type WordCtx = { g: Ctx; th: SkTheme; words: string[]; slots: Box[]; host: Box | null; t: number; u: number; stage: Box; land: boolean; family: string; seed: number }

const col = (n: number, x0: number, x1: number, y0: number, y1: number, gap = 0.03): N4[] => {
  const h = (y1 - y0 - gap * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => [x0, y0 + i * (h + gap), x1, y0 + i * (h + gap) + h])
}
const row = (n: number, x0: number, x1: number, y0: number, y1: number, gap = 0.025): N4[] => {
  const w = (x1 - x0 - gap * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => [x0 + i * (w + gap), y0, x0 + i * (w + gap) + w, y1])
}
/** 第 i 个词的入场：每个错开 0.16 秒弹出 */
const enter = (t: number, i: number, d = 0.16): number => easeBack(prog(t, 0.18 + i * d, 0.42), 1.4)
const fade = (t: number, i: number, d = 0.16): number => clamp01(prog(t, 0.18 + i * d, 0.25))
const cx = (b: Box): number => b.x + b.w / 2
const cy = (b: Box): number => b.y + b.h / 2

/** 在格子里画一个词：fit 到格子宽，按 k 弹出（以格子中心缩放） */
function word(c: WordCtx, i: number, o: { size?: number; weight?: number; family?: string; color?: string; align?: CanvasTextAlign; deco?: 'none' | 'underline' | 'marker' | 'circle' | 'pill' | 'card' | 'tag'; box?: Box; k?: number } = {}): Box {
  const b = o.box ?? c.slots[i]!
  const text = c.words[i] ?? ''
  if (!b || !text) return b
  const k = o.k ?? enter(c.t, i)
  const a = o.k !== undefined ? clamp01(o.k * 3) : fade(c.t, i)
  if (a <= 0.001) return b
  const g = c.g
  const fam = o.family ?? c.family
  const deco = o.deco ?? 'none'
  const padX = deco === 'pill' || deco === 'card' || deco === 'tag' ? b.h * 0.32 : 0
  const size = fitSize(g, text, b.w - padX * 2, Math.min(b.h * (o.size ?? 0.62), b.w), o.weight ?? 900, fam, 0.3)
  setFont(g, size, o.weight ?? 900, fam)
  const tw = g.measureText(plain(text)).width
  const align = o.align ?? 'center'
  const tx = align === 'center' ? cx(b) : align === 'left' ? b.x + padX : b.x + b.w - padX
  const ty = cy(b) + Math.sin(c.t * 1.7 + i * 1.3) * c.u * 1.6
  const x0 = align === 'center' ? tx - tw / 2 : align === 'left' ? tx : tx - tw
  g.save()
  g.globalAlpha *= a
  // 入场不缩放：从下方升上来（k 带回弹，位置轻微过头再回位）
  g.translate(0, (1 - k) * size * 0.7)
  const lw = c.u * 2.6
  if (deco === 'pill') {
    g.fillStyle = c.th.soft
    rrPath(g, { x: x0 - padX, y: ty - size * 0.82, w: tw + padX * 2, h: size * 1.64 }, size * 0.82)
    g.fill()
  } else if (deco === 'card' || deco === 'tag') {
    drawCard(g, { x: x0 - padX, y: ty - size * 0.95, w: tw + padX * 2, h: size * 1.9 }, c.th, { r: size * 0.3, shadow: 0.8, sketch: 1, lineW: c.u * 2, seed: c.seed + i, fill: deco === 'tag' ? c.th.soft : undefined })
  } else if (deco === 'marker') {
    marker(g, x0 - size * 0.12, ty - size * 0.05, tw + size * 0.24, size * 0.62, c.th.accent, prog(c.t, 0.35 + i * 0.16, 0.45), c.seed + i, 0.35)
  }
  g.textBaseline = 'middle'
  g.textAlign = 'left'
  richLine(g, text, x0, ty + size * 0.04, o.color ?? (deco === 'pill' ? c.th.accent : c.th.ink), c.th.accent)
  if (deco === 'underline') underline(g, x0, x0 + tw, ty + size * 0.62, c.th.accent, lw, prog(c.t, 0.4 + i * 0.16, 0.4), c.seed + i)
  if (deco === 'circle') scribbleCircle(g, x0 + tw / 2, ty, tw * 0.62 + size * 0.3, size * 0.95, c.th.accent, lw, prog(c.t, 0.45 + i * 0.16, 0.5), c.seed + i)
  g.restore()
  return { x: x0 - padX, y: ty - size * 0.9, w: tw + padX * 2, h: size * 1.8 }
}
/** 词和主画面窗之间的手绘连线 */
function link(c: WordCtx, from: Box, to: Box | null, i: number, bend = 0.15): void {
  if (!to) return
  const ax = cx(from),
    ay = cy(from)
  const bx = Math.min(Math.max(ax, to.x), to.x + to.w),
    by = Math.min(Math.max(ay, to.y), to.y + to.h)
  const dx = bx - ax,
    dy = by - ay,
    L = Math.hypot(dx, dy) || 1
  const s0 = Math.min(from.w, from.h) * 0.62
  handArrow(c.g, ax + (dx / L) * s0, ay + (dy / L) * s0, bx - (dx / L) * c.u * 14, by - (dy / L) * c.u * 14, c.th.ink2, c.u * 2.2, prog(c.t, 0.5 + i * 0.16, 0.45), bend, c.seed + i)
}

const D: Def[] = [
  {
    id: 'w01', name: '四角环绕小窗（连线指向主画面）', shape: 'round',
    host: [[0.34, 0.16, 0.66, 0.84], [0.27, 0.27, 0.73, 0.73]],
    slots: (n, land) => (land ? [[0.03, 0.08, 0.3, 0.32], [0.7, 0.08, 0.97, 0.32], [0.03, 0.68, 0.3, 0.92], [0.7, 0.68, 0.97, 0.92]] : [[0.03, 0.04, 0.47, 0.22], [0.53, 0.04, 0.97, 0.22], [0.03, 0.78, 0.47, 0.96], [0.53, 0.78, 0.97, 0.96]]).slice(0, Math.max(2, n)) as N4[],
    draw: (c) => c.slots.forEach((_, i) => link(c, word(c, i, { deco: 'card', size: 0.42 }), c.host, i))
  },
  {
    id: 'w02', name: '左右两列夹住小窗', shape: 'round',
    host: [[0.36, 0.1, 0.64, 0.9], [0.32, 0.08, 0.68, 0.92]],
    slots: (n, land) => {
      const h = Math.ceil(n / 2)
      const l = col(h, land ? 0.03 : 0.02, land ? 0.33 : 0.3, 0.12, 0.88, 0.05)
      const r = col(n - h, land ? 0.67 : 0.7, land ? 0.97 : 0.98, 0.12, 0.88, 0.05)
      return [...l, ...r]
    },
    draw: (c) => {
      const h = Math.ceil(c.words.length / 2)
      c.slots.forEach((_, i) => word(c, i, { align: i < h ? 'right' : 'left', deco: 'underline', size: 0.5 }))
    }
  },
  {
    id: 'w03', name: '上下夹心（上一排 · 下一排）', shape: 'round',
    host: [[0.3, 0.3, 0.7, 0.7], [0.22, 0.29, 0.78, 0.71]],
    slots: (n) => {
      const h = Math.ceil(n / 2)
      return [...row(h, 0.05, 0.95, 0.04, 0.24), ...row(n - h, 0.05, 0.95, 0.76, 0.96)]
    },
    draw: (c) => c.slots.forEach((_, i) => word(c, i, { deco: 'pill', size: 0.5 }))
  },
  {
    id: 'w04', name: '弧形顶冠（词沿圆窗上方排成一道弧）', shape: 'circle',
    host: [[0.36, 0.38, 0.64, 0.96], [0.25, 0.42, 0.75, 0.97]],
    slots: (n, land) =>
      Array.from({ length: n }, (_, i) => {
        const a = Math.PI * (1.08 + (0.84 * (i + 0.5)) / n)
        const rx = land ? 0.36 : 0.4,
          ry = land ? 0.5 : 0.36
        const x = 0.5 + Math.cos(a) * rx,
          y = (land ? 0.67 : 0.69) + Math.sin(a) * ry
        const w = land ? 0.2 : 0.26,
          h = land ? 0.15 : 0.1
        return [x - w / 2, y - h / 2, x + w / 2, y + h / 2] as N4
      }),
    draw: (c) => c.slots.forEach((_, i) => word(c, i, { deco: 'none', size: 0.66, family: HAND }))
  },
  {
    id: 'w05', name: '放射线（词围一圈，手绘线连向圆窗）', shape: 'circle',
    host: [[0.39, 0.3, 0.61, 0.7], [0.33, 0.34, 0.67, 0.66]],
    slots: (n, land) =>
      Array.from({ length: n }, (_, i) => {
        const a = -Math.PI / 2 + (Math.PI * 2 * i) / n + 0.3
        const x = 0.5 + Math.cos(a) * (land ? 0.34 : 0.36),
          y = 0.5 + Math.sin(a) * (land ? 0.38 : 0.4)
        const w = land ? 0.24 : 0.34,
          h = land ? 0.18 : 0.12
        return [Math.max(0.01, x - w / 2), y - h / 2, Math.min(0.99, x + w / 2), y + h / 2] as N4
      }),
    draw: (c) => c.slots.forEach((_, i) => link(c, word(c, i, { deco: 'marker', size: 0.56 }), c.host, i, 0.05))
  },
  {
    id: 'w06', name: '一排胶囊并列（带编号）', shape: 'round',
    host: [[0.03, 0.14, 0.33, 0.86], [0.25, 0.04, 0.75, 0.5]],
    slots: (n, land) => (land ? col(n, 0.4, 0.97, 0.12, 0.88, 0.04) : col(n, 0.06, 0.94, 0.56, 0.97, 0.03)),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        const k = enter(c.t, i)
        const g = c.g
        g.save()
        g.globalAlpha *= fade(c.t, i)
        setFont(g, b.h * 0.42, 600, MONO)
        g.fillStyle = c.th.accent
        g.textBaseline = 'middle'
        g.fillText(String(i + 1).padStart(2, '0'), b.x, cy(b))
        g.restore()
        word(c, i, { box: { x: b.x + b.h * 1.1, y: b.y, w: b.w - b.h * 1.1, h: b.h }, align: 'left', deco: 'pill', size: 0.56, k })
      })
  },
  {
    id: 'w07', name: '竖排清单（打勾逐条）', shape: 'round',
    host: [[0.67, 0.12, 0.97, 0.88], [0.55, 0.05, 0.96, 0.52]],
    slots: (n, land) => (land ? col(n, 0.05, 0.6, 0.12, 0.88, 0.04) : col(n, 0.06, 0.94, 0.57, 0.97, 0.025)),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        check(c.g, b.x, b.y + b.h * 0.25, b.h * 0.5, c.th.ok, c.u * 3, prog(c.t, 0.3 + i * 0.22, 0.3))
        word(c, i, { box: { x: b.x + b.h * 0.8, y: b.y, w: b.w - b.h * 0.8, h: b.h }, align: 'left', size: 0.55, k: enter(c.t, i, 0.22) })
      })
  },
  {
    id: 'w08', name: '阶梯上升（一级一个词）', shape: 'round',
    host: [[0.03, 0.5, 0.3, 0.96], [0.03, 0.04, 0.42, 0.42]],
    slots: (n, land) =>
      Array.from({ length: n }, (_, i) => {
        const w = land ? 0.62 / n : 0.9 / n
        const x0 = (land ? 0.34 : 0.05) + i * w
        const top = land ? 0.78 - (0.66 * (i + 1)) / n : 0.94 - (0.44 * (i + 1)) / n
        return [x0 + 0.005, top, x0 + w - 0.005, top + (land ? 0.14 : 0.1)] as N4
      }),
    draw: (c) => {
      c.slots.forEach((b, i) => {
        const k = easeOut(prog(c.t, 0.2 + i * 0.18, 0.4))
        const g = c.g
        const floor = c.stage.y + c.stage.h * (c.land ? 0.94 : 0.97)
        g.save()
        g.fillStyle = rgba(c.th.accent, 0.16 + i * 0.1)
        const hh = (floor - (b.y + b.h)) * k
        rrPath(g, { x: b.x, y: floor - hh, w: b.w, h: hh }, c.u * 6)
        g.fill()
        g.restore()
        word(c, i, { size: 0.6, k: enter(c.t, i, 0.18) })
      })
    }
  },
  {
    id: 'w09', name: '散落便签（错落贴在小窗四周）', shape: 'round',
    host: [[0.36, 0.22, 0.64, 0.78], [0.3, 0.3, 0.7, 0.7]],
    slots: (n, land) =>
      (land
        ? [[0.04, 0.1, 0.3, 0.3], [0.7, 0.06, 0.96, 0.26], [0.06, 0.42, 0.3, 0.6], [0.7, 0.4, 0.95, 0.6], [0.04, 0.74, 0.3, 0.94], [0.7, 0.74, 0.96, 0.94]]
        : [[0.04, 0.03, 0.46, 0.17], [0.54, 0.05, 0.96, 0.19], [0.02, 0.4, 0.27, 0.6], [0.73, 0.4, 0.98, 0.6], [0.04, 0.82, 0.46, 0.96], [0.54, 0.8, 0.96, 0.94]]
      ).slice(0, n) as N4[],
    draw: (c) =>
      c.slots.forEach((b, i) => {
        const g = c.g
        g.save()
        g.translate(cx(b), cy(b))
        g.rotate((noise(i * 1.7, c.seed) * 5 * Math.PI) / 180)
        g.translate(-cx(b), -cy(b))
        word(c, i, { deco: 'tag', size: 0.44 })
        g.restore()
      })
  },
  {
    id: 'w10', name: '天平对比（左右两词 + VS）', shape: 'round',
    host: [[0.4, 0.06, 0.6, 0.42], [0.3, 0.04, 0.7, 0.4]],
    slots: (_n, land) => (land ? [[0.04, 0.52, 0.42, 0.86], [0.58, 0.52, 0.96, 0.86]] : [[0.03, 0.5, 0.45, 0.78], [0.55, 0.5, 0.97, 0.78]]),
    draw: (c) => {
      const [a, b] = c.slots
      if (!a || !b) return
      const g = c.g
      const lw = c.u * 3
      const k = easeOut(prog(c.t, 0.1, 0.5))
      const y = a.y - c.u * 26
      const tilt = Math.sin(c.t * 1.2) * c.u * 6 * k
      pencil(g, [[cx(a), y + tilt], [cx(b), y - tilt]], c.th.ink, lw, k)
      if (c.host) pencil(g, [[(cx(a) + cx(b)) / 2, c.host.y + c.host.h + c.u * 6], [(cx(a) + cx(b)) / 2, y]], c.th.ink, lw, k)
      word(c, 0, { deco: 'card', size: 0.36 })
      word(c, 1, { deco: 'card', size: 0.36, color: c.th.accent })
      g.save()
      g.globalAlpha *= fade(c.t, 2)
      setFont(g, Math.min(a.h * 0.42, c.u * 90, (b.x - a.x - a.w) * 0.7), 900, SANS)
      g.fillStyle = c.th.accent
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText('VS', (cx(a) + cx(b)) / 2, cy(a))
      g.restore()
    }
  },
  {
    id: 'w11', name: '等式（A ＋ B ＝ C）', shape: 'round',
    host: [[0.78, 0.06, 0.97, 0.42], [0.64, 0.04, 0.96, 0.36]],
    slots: (n, land) => (land ? row(Math.min(4, Math.max(2, n)), 0.04, 0.96, 0.5, 0.82, 0.07) : col(Math.min(4, Math.max(2, n)), 0.08, 0.92, 0.42, 0.97, 0.06)),
    draw: (c) => {
      const n = c.slots.length
      c.slots.forEach((b, i) => {
        word(c, i, { deco: i === n - 1 ? 'pill' : 'card', size: 0.4 })
        if (i < n - 1) {
          const nb = c.slots[i + 1]!
          const g = c.g
          g.save()
          g.globalAlpha *= fade(c.t, i + 0.5)
          setFont(g, Math.min(b.h, b.w) * 0.42, 900, SANS)
          g.fillStyle = c.th.ink2
          g.textAlign = 'center'
          g.textBaseline = 'middle'
          const sym = i === n - 2 ? '＝' : '＋'
          if (c.land) g.fillText(sym, (b.x + b.w + nb.x) / 2, cy(b))
          else g.fillText(sym, cx(b), (b.y + b.h + nb.y) / 2)
          g.restore()
        }
      })
    }
  },
  {
    id: 'w12', name: '箭头链（一个推出下一个）', shape: 'round',
    host: [[0.03, 0.06, 0.25, 0.5], [0.04, 0.04, 0.4, 0.38]],
    slots: (n, land) => (land ? row(n, 0.04, 0.96, 0.6, 0.86, 0.06) : col(n, 0.46, 0.96, 0.05, 0.96, 0.05)),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        word(c, i, { deco: 'card', size: 0.42 })
        const nb = c.slots[i + 1]
        if (nb) {
          const k = prog(c.t, 0.4 + i * 0.16, 0.3)
          if (c.land) handArrow(c.g, b.x + b.w + c.u * 4, cy(b), nb.x - c.u * 4, cy(nb), c.th.accent, c.u * 3, k, 0.2, c.seed + i)
          else handArrow(c.g, cx(b), b.y + b.h + c.u * 2, cx(nb), nb.y - c.u * 2, c.th.accent, c.u * 3, k, 0.25, c.seed + i)
        }
      })
  },
  {
    id: 'w13', name: '大括号归纳（几条收成一个结论）', shape: 'round',
    host: [[0.72, 0.1, 0.97, 0.9], [0.6, 0.62, 0.97, 0.97]],
    slots: (n, land) => {
      const items = land ? col(Math.max(1, n - 1), 0.03, 0.3, 0.1, 0.9, 0.05) : col(Math.max(1, n - 1), 0.04, 0.5, 0.03, 0.56, 0.04)
      return [...items, (land ? [0.38, 0.36, 0.67, 0.64] : [0.08, 0.68, 0.48, 0.92]) as N4]
    },
    draw: (c) => {
      const n = c.slots.length
      c.slots.slice(0, -1).forEach((_, i) => word(c, i, { align: 'left', size: 0.5, weight: 700 }))
      const top = c.slots[0]!,
        bot = c.slots[n - 2]!
      const k = prog(c.t, 0.2 + n * 0.16, 0.4)
      const g = c.g
      if (c.land) {
        const x = top.x + top.w + c.u * 20,
          mid = (top.y + bot.y + bot.h) / 2
        pencil(g, [[x, top.y], [x + c.u * 22, top.y + c.u * 18], [x + c.u * 22, mid - c.u * 18], [x + c.u * 44, mid], [x + c.u * 22, mid + c.u * 18], [x + c.u * 22, bot.y + bot.h - c.u * 18], [x, bot.y + bot.h]], c.th.ink, c.u * 3, k)
      } else {
        const y = bot.y + bot.h + c.u * 10
        handArrow(g, cx(top), y, cx(top), c.slots[n - 1]!.y - c.u * 6, c.th.ink, c.u * 3, k, 0, c.seed)
      }
      word(c, n - 1, { deco: 'circle', size: c.land ? 0.5 : 0.4, k: enter(c.t, n) })
    }
  },
  {
    id: 'w14', name: '金字塔（越往上越关键）', shape: 'round',
    host: [[0.03, 0.12, 0.3, 0.88], [0.62, 0.04, 0.97, 0.36]],
    slots: (n, land) =>
      Array.from({ length: n }, (_, i) => {
        const r = n - 1 - i
        const w = (land ? 0.6 : 0.9) * ((r + 1) / n)
        const c0 = land ? 0.66 : 0.5
        const h = (land ? 0.78 : 0.56) / n
        const y = (land ? 0.1 : 0.42) + i * h
        return [c0 - w / 2, y + 0.006, c0 + w / 2, y + h - 0.006] as N4
      }),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        const g = c.g
        const k = easeOut(prog(c.t, 0.2 + (c.slots.length - 1 - i) * 0.15, 0.35))
        g.save()
        g.globalAlpha *= k
        g.fillStyle = rgba(c.th.accent, 0.12 + (0.5 * (c.slots.length - i)) / c.slots.length)
        rrPath(g, b, c.u * 6)
        g.fill()
        g.restore()
        word(c, i, { size: 0.52, color: i === 0 ? c.th.card : c.th.ink, k })
      })
  },
  {
    id: 'w15', name: '贴边页签（词贴在小窗四条边外）', shape: 'round',
    host: [[0.25, 0.2, 0.75, 0.8], [0.26, 0.2, 0.74, 0.8]],
    slots: (n, land) =>
      (land ? [[0.3, 0.03, 0.7, 0.17], [0.77, 0.38, 0.98, 0.62], [0.3, 0.83, 0.7, 0.97], [0.02, 0.38, 0.23, 0.62]] : [[0.24, 0.03, 0.76, 0.16], [0.77, 0.4, 0.99, 0.6], [0.24, 0.84, 0.76, 0.97], [0.01, 0.4, 0.23, 0.6]]).slice(0, n) as N4[],
    draw: (c) => c.slots.forEach((_, i) => word(c, i, { deco: 'tag', size: 0.48, family: HAND, weight: 400 }))
  },
  {
    id: 'w16', name: '圈注大字（一个词圈起来 + 旁注）', shape: 'round',
    host: [[0.03, 0.5, 0.25, 0.94], [0.04, 0.62, 0.38, 0.97]],
    slots: (_n, land) => (land ? [[0.3, 0.16, 0.86, 0.6], [0.56, 0.68, 0.96, 0.9]] : [[0.06, 0.08, 0.94, 0.4], [0.44, 0.66, 0.96, 0.9]]),
    draw: (c) => {
      const big = word(c, 0, { deco: 'circle', size: 0.72 })
      if (c.words[1]) {
        const nb = word(c, 1, { family: HAND, weight: 400, size: 0.5, color: c.th.ink2, k: enter(c.t, 2) })
        handArrow(c.g, nb.x + nb.w * 0.2, nb.y, big.x + big.w * 0.7, big.y + big.h + c.u * 8, c.th.ink2, c.u * 2.4, prog(c.t, 0.9, 0.4), -0.25, c.seed)
      }
    }
  },
  {
    id: 'w17', name: '划掉改写（旧词划掉，新词写在上面）', shape: 'round',
    host: [[0.74, 0.08, 0.97, 0.46], [0.62, 0.62, 0.97, 0.97]],
    slots: (_n, land) => (land ? [[0.08, 0.56, 0.66, 0.84], [0.12, 0.16, 0.66, 0.46]] : [[0.06, 0.36, 0.94, 0.56], [0.06, 0.06, 0.94, 0.3]]),
    draw: (c) => {
      const old = word(c, 0, { size: 0.56, color: c.th.mute, weight: 700, k: enter(c.t, 0) })
      const k = prog(c.t, 0.55, 0.3)
      pencil(c.g, [[old.x, old.y + old.h * 0.5], [old.x + old.w * k, old.y + old.h * 0.46]], c.th.no, c.u * 4.5, 1)
      if (k > 0.5) pencil(c.g, [[old.x, old.y + old.h * 0.62], [old.x + old.w * (k - 0.5) * 2, old.y + old.h * 0.56]], c.th.no, c.u * 3, 1)
      const nb = word(c, 1, { size: 0.7, family: HAND, weight: 400, color: c.th.accent, k: enter(c.t, 5) })
      handArrow(c.g, old.x + old.w * 0.5, old.y - c.u * 6, nb.x + nb.w * 0.4, nb.y + nb.h + c.u * 4, c.th.accent, c.u * 2.6, prog(c.t, 0.85, 0.3), 0.2, c.seed)
    }
  },
  {
    id: 'w18', name: '填空句（关键词落进空格）', shape: 'round',
    host: [[0.76, 0.56, 0.97, 0.94], [0.32, 0.64, 0.68, 0.97]],
    slots: (_n, land) => (land ? [[0.04, 0.16, 0.96, 0.4], [0.2, 0.46, 0.66, 0.74]] : [[0.04, 0.06, 0.96, 0.28], [0.1, 0.32, 0.9, 0.56]]),
    draw: (c) => {
      const s = c.slots[0]!,
        b = c.slots[1]!
      const g = c.g
      const sentence = c.words[0] ?? ''
      const size = fitSize(g, sentence, s.w, s.h * 0.46, 700, c.family, 0.4)
      setFont(g, size, 700, c.family)
      g.fillStyle = c.th.ink
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.save()
      g.globalAlpha *= fade(c.t, 0)
      g.fillText(plain(sentence), cx(s), cy(s))
      g.restore()
      pencil(g, [[b.x, b.y + b.h * 0.86], [b.x + b.w, b.y + b.h * 0.86]], c.th.ink2, c.u * 3, prog(c.t, 0.3, 0.3))
      const k = easeBack(prog(c.t, 0.8, 0.4), 1.6)
      word(c, 1, { size: 0.66, color: c.th.accent, deco: 'marker', k, box: { x: b.x, y: b.y - (1 - k) * b.h * 0.6, w: b.w, h: b.h * 0.8 } })
    }
  },
  {
    id: 'w19', name: '刻度尺（词按顺序落在尺子上）', shape: 'round',
    host: [[0.38, 0.04, 0.62, 0.44], [0.3, 0.03, 0.7, 0.4]],
    slots: (n, land) => (land ? row(n, 0.03, 0.97, 0.62, 0.84, 0.02) : col(n, 0.2, 0.96, 0.46, 0.97, 0.025)),
    draw: (c) => {
      const g = c.g
      const k = prog(c.t, 0.1, 0.5)
      if (c.land) {
        const y = c.slots[0]!.y - c.u * 26
        const x0 = c.slots[0]!.x,
          x1 = c.slots[c.slots.length - 1]!.x + c.slots[c.slots.length - 1]!.w
        pencil(g, [[x0, y], [lerp(x0, x1, k), y]], c.th.ink, c.u * 3, 1)
        for (let i = 0; i <= 30; i += 1) {
          const x = lerp(x0, x1, i / 30)
          if (x > lerp(x0, x1, k)) break
          pencil(g, [[x, y], [x, y - c.u * (i % 5 === 0 ? 16 : 8)]], c.th.ink2, c.u * 1.8, 1)
        }
        c.slots.forEach((b, i) => {
          g.save()
          g.globalAlpha *= fade(c.t, i)
          g.fillStyle = c.th.accent
          g.beginPath()
          g.arc(cx(b), y, c.u * 7, 0, Math.PI * 2)
          g.fill()
          g.restore()
          word(c, i, { size: 0.58, weight: 800 })
        })
      } else {
        const x = c.slots[0]!.x - c.u * 30
        const y0 = c.slots[0]!.y,
          y1 = c.slots[c.slots.length - 1]!.y + c.slots[c.slots.length - 1]!.h
        pencil(g, [[x, y0], [x, lerp(y0, y1, k)]], c.th.ink, c.u * 3, 1)
        c.slots.forEach((b, i) => {
          g.save()
          g.globalAlpha *= fade(c.t, i)
          g.fillStyle = c.th.accent
          g.beginPath()
          g.arc(x, cy(b), c.u * 8, 0, Math.PI * 2)
          g.fill()
          g.restore()
          word(c, i, { size: 0.6, weight: 800, align: 'left' })
        })
      }
    }
  },
  {
    id: 'w20', name: '扇形叠卡（一张卡一个词）', shape: 'round',
    host: [[0.03, 0.14, 0.3, 0.86], [0.3, 0.6, 0.7, 0.97]],
    slots: (n, land) => (land ? row(n, 0.36, 0.96, 0.24, 0.76, 0.015) : row(n, 0.04, 0.96, 0.08, 0.5, 0.015)),
    draw: (c) => {
      const n = c.slots.length
      c.slots.forEach((b, i) => {
        const g = c.g
        const k = easeBack(prog(c.t, 0.15 + i * 0.14, 0.45), 1.3)
        const ang = ((i - (n - 1) / 2) * 7 * Math.PI) / 180
        g.save()
        g.globalAlpha *= clamp01(k * 2)
        g.translate(cx(b), b.y + b.h)
        g.rotate(ang * k)
        g.translate(-cx(b), -(b.y + b.h))
        const card = { x: b.x + b.w * 0.04, y: b.y + (1 - k) * b.h * 0.3, w: b.w * 0.92, h: b.h }
        drawCard(g, card, c.th, { r: c.u * 18, shadow: 1, sketch: 1, lineW: c.u * 2, seed: c.seed + i })
        setFont(g, Math.min(card.w * 0.16, c.u * 40), 600, MONO)
        g.fillStyle = c.th.accent
        g.textBaseline = 'top'
        g.fillText(String(i + 1).padStart(2, '0'), card.x + c.u * 16, card.y + c.u * 14)
        word(c, i, { size: 0.24, box: { x: card.x + card.w * 0.08, y: card.y + card.h * 0.3, w: card.w * 0.84, h: card.h * 0.6 }, k: 1 })
        g.restore()
      })
    }
  },
  {
    id: 'w21', name: '问答双栏（小窗在中间）', shape: 'round',
    host: [[0.38, 0.12, 0.62, 0.88], [0.3, 0.33, 0.7, 0.67]],
    slots: (_n, land) => (land ? [[0.03, 0.2, 0.34, 0.8], [0.66, 0.2, 0.97, 0.8]] : [[0.05, 0.03, 0.95, 0.29], [0.05, 0.71, 0.95, 0.97]]),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        const g = c.g
        g.save()
        g.globalAlpha *= fade(c.t, i * 2)
        const fs = Math.min(b.h * 0.3, c.u * 64)
        setFont(g, fs, 900, SANS)
        g.fillStyle = i ? c.th.accent : c.th.ink2
        g.textBaseline = 'top'
        g.textAlign = c.land ? (i ? 'left' : 'right') : 'left'
        g.fillText(i ? 'A' : 'Q', c.land ? (i ? b.x : b.x + b.w) : b.x, b.y)
        g.restore()
        word(c, i, { box: { x: b.x, y: b.y + b.h * 0.3, w: b.w, h: b.h * 0.6 }, size: 0.5, weight: i ? 900 : 700, deco: i ? 'marker' : 'none', align: c.land ? (i ? 'left' : 'right') : 'left', k: enter(c.t, i * 2) })
      })
  },
  {
    id: 'w22', name: '大数字 + 注脚', shape: 'round',
    host: [[0.74, 0.06, 0.97, 0.5], [0.6, 0.64, 0.97, 0.97]],
    slots: (_n, land) => (land ? [[0.04, 0.1, 0.7, 0.68], [0.06, 0.72, 0.7, 0.9]] : [[0.04, 0.04, 0.96, 0.46], [0.06, 0.5, 0.96, 0.6]]),
    draw: (c) => {
      const big = word(c, 0, { size: 0.86, color: c.th.accent, family: SANS })
      const nb = word(c, 1, { size: 0.62, weight: 700, color: c.th.ink2, k: enter(c.t, 3) })
      underline(c.g, big.x + big.w * 0.1, big.x + big.w * 0.9, nb.y - c.u * 6, c.th.ink, c.u * 3, prog(c.t, 0.6, 0.4), c.seed)
    }
  },
  {
    id: 'w23', name: '编号三栏（01 · 02 · 03）', shape: 'round',
    host: [[0.7, 0.08, 0.97, 0.92], [0.3, 0.64, 0.7, 0.97]],
    slots: (n, land) => (land ? row(Math.min(3, n), 0.03, 0.66, 0.16, 0.84, 0.03) : row(Math.min(3, n), 0.03, 0.97, 0.06, 0.58, 0.03)),
    draw: (c) =>
      c.slots.forEach((b, i) => {
        const g = c.g
        g.save()
        g.globalAlpha *= fade(c.t, i)
        setFont(g, Math.min(b.w * 0.34, c.u * 120), 600, MONO)
        g.fillStyle = c.th.accent
        g.textBaseline = 'top'
        g.textAlign = 'left'
        g.fillText(String(i + 1).padStart(2, '0'), b.x + b.w * 0.06, b.y)
        g.restore()
        pencil(g, [[b.x + b.w * 0.06, b.y + b.h * 0.42], [b.x + b.w * 0.06 + b.w * 0.5 * prog(c.t, 0.3 + i * 0.16, 0.3), b.y + b.h * 0.42]], c.th.ink, c.u * 3, 1)
        word(c, i, { box: { x: b.x + b.w * 0.06, y: b.y + b.h * 0.5, w: b.w * 0.9, h: b.h * 0.36 }, align: 'left', size: 0.56 })
      })
  },
  {
    id: 'w24', name: '环绕轨道（词在小窗外一圈慢慢转）', shape: 'circle',
    host: [[0.36, 0.2, 0.64, 0.8], [0.3, 0.3, 0.7, 0.7]],
    slots: (n, land) =>
      Array.from({ length: n }, () => [0, 0, land ? 0.24 : 0.34, land ? 0.16 : 0.1] as N4),
    draw: (c) => {
      const g = c.g
      const h = c.host
      if (!h) return
      const ox = cx(h),
        oy = cy(h)
      const rx = c.stage.w * (c.land ? 0.4 : 0.38),
        ry = c.stage.h * (c.land ? 0.4 : 0.4)
      g.save()
      g.setLineDash([c.u * 8, c.u * 10])
      g.strokeStyle = rgba(c.th.ink2, 0.5 * clamp01(c.t * 2))
      g.lineWidth = c.u * 2
      g.beginPath()
      g.ellipse(ox, oy, rx, ry, 0, 0, Math.PI * 2)
      g.stroke()
      g.restore()
      const n = c.words.length
      c.slots.forEach((s, i) => {
        const a = -Math.PI / 2 + (Math.PI * 2 * i) / n + c.t * 0.12
        const w = s.w,
          hh = s.h
        const box = { x: ox + Math.cos(a) * rx - w / 2, y: oy + Math.sin(a) * ry - hh / 2, w, h: hh }
        word(c, i, { box, deco: 'pill', size: 0.62 })
      })
    }
  },
  {
    id: 'w25', name: '马克笔整句（重点词刷底色）', shape: 'round',
    host: [[0.03, 0.14, 0.3, 0.86], [0.3, 0.62, 0.7, 0.97]],
    slots: (_n, land) => (land ? [[0.36, 0.12, 0.96, 0.88]] : [[0.05, 0.05, 0.95, 0.58]]),
    draw: (c) => {
      const b = c.slots[0]!
      const g = c.g
      const text = c.words.join('')
      const lines: string[] = []
      const fs = Math.min(b.h / 3.6, c.u * (c.land ? 92 : 96))
      setFont(g, fs, 900, c.family)
      // 按字折行，保留 ** 标记
      let line = ''
      for (const ch of Array.from(text)) {
        const next = line + ch
        if (g.measureText(plain(next)).width > b.w && plain(line)) {
          lines.push(line)
          line = ch
        } else line = next
      }
      if (line) lines.push(line)
      let open = false
      lines.slice(0, 4).forEach((ln, li) => {
        const y = b.y + fs * 0.8 + li * fs * 1.45
        let x = b.x
        const parts = ln.split('**')
        parts.forEach((p, pi) => {
          if (pi > 0) open = !open
          if (!p) return
          const w = g.measureText(p).width
          if (open) marker(g, x - fs * 0.06, y - fs * 0.1, w + fs * 0.12, fs * 0.68, c.th.accent, prog(c.t, 0.4 + li * 0.25, 0.45), c.seed + li, 0.38)
          g.save()
          g.globalAlpha *= fade(c.t, li * 1.5)
          g.fillStyle = c.th.ink
          g.textBaseline = 'middle'
          g.fillText(p, x, y)
          g.restore()
          x += w
        })
      })
    }
  }
]

export const SK_WORDS: Array<[string, string]> = D.map((d) => [d.id, d.name])
export const SK_WORD_BY_ID = new Map(D.map((d) => [d.id, d]))
/** 默认示例词（效果面板、效果图） */
export const SK_WORD_SAMPLES: Record<string, string[]> = {
  w10: ['短期涨粉', '长期辨识度'],
  w11: ['爆款结构', '你的观点', '原创爆款'],
  w16: ['离群值', '播放量远超平均'],
  w17: ['优兔', '抖音'],
  w18: ['大家都从同一个 ____ 里取材', '离群值池'],
  w21: ['为什么越来越像？', '都在抄同一批爆款'],
  w22: ['10×', '一条视频抵十条'],
  w25: ['试图把风险降到最低，**本身就有风险**。']
}
export const SK_WORD_DEFAULT = ['选题', '标题', '封面', '切入角度']

function rel(st: Box, n: N4): Box {
  return { x: st.x + n[0] * st.w, y: st.y + n[1] * st.h, w: (n[2] - n[0]) * st.w, h: (n[3] - n[1]) * st.h }
}
export function skWordGeom(id: string, stage: Box, land: boolean, n: number): SkWordGeom {
  const d = SK_WORD_BY_ID.get(id) ?? D[0]!
  const h = d.host[land ? 0 : 1]
  return { host: h ? rel(stage, h) : null, shape: d.shape, slots: d.slots(Math.max(1, Math.min(6, n)), land).map((s) => rel(stage, s)) }
}
export function drawSkWords(c: Omit<WordCtx, 'slots' | 'host'> & { id: string }): void {
  const d = SK_WORD_BY_ID.get(c.id) ?? D[0]!
  const geo = skWordGeom(d.id, c.stage, c.land, c.words.length)
  const words = c.words.slice(0, Math.max(geo.slots.length, d.id === 'w25' ? 99 : 0))
  d.draw({ ...c, words, slots: geo.slots, host: geo.host })
}
