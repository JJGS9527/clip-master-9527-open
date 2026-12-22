/**
 * 「便利签」的信息零件：笔记 n01–n12、流程 p01–p12、数据 d01–d10。都在纸上一笔一笔画出来（框、线、字依次出现）。
 * items 是一条条的内容（笔记的要点 / 流程的步骤 / 数据的「名字=数值」）；title 写在上面，note 是补充的一行小字。
 */
import {
  around,
  card,
  clamp,
  clamp01,
  countUp,
  easeBack,
  easeInOut,
  easeOut,
  fillRR,
  fitFont,
  hand,
  hatch,
  hlBand,
  lerp,
  numOf,
  pin,
  prog,
  rArrow,
  rEllipse,
  rLine,
  rRect,
  rUnder,
  rgba,
  setFont,
  sticky,
  strokePts,
  tape,
  type Box,
  type NE
} from './fxNoteKit'

export type InfoSpec = { title: string; note: string; items: string[]; age: number; life: number; box: Box; idx: number }
type Design = { id: string; name: string; draw: (e: NE, s: InfoSpec) => void }

const plain = (s: string): string => s.replace(/\*\*/g, '')
const lwOf = (e: NE): number => Math.max(2, e.S * 0.0045)
/** 「名字=数值」「名字：数值」拆开 */
export const kv = (item: string): [string, string] => {
  const m = /^(.*?)\s*[=：:]\s*(.+)$/.exec(item)
  return m ? [(m[1] as string).trim(), (m[2] as string).trim()] : [item.trim(), '']
}
/** 标题写在上面（手写 + 一道下划线），返回下面剩下的地方 */
function header(e: NE, s: InfoSpec, frac = 0.2): Box {
  if (!s.title) return s.box
  const c = e.ctx
  const h = s.box.h * frac
  const f = fitFont(c, plain(s.title), s.box.w * 0.92, h * 0.8, h * 0.62, 'marker', 1)
  setFont(c, f.size)
  const w = c.measureText(f.lines[0] ?? '').width
  const y = s.box.y + h * 0.45
  hand(c, s.title, s.box.x + s.box.w / 2, y, { size: f.size, color: e.pal.ink, align: 'center', k: easeOut(prog(s.age, 0, 0.45)), maxLines: 1 })
  rUnder(c, s.box.x + s.box.w / 2 - w * 0.55, s.box.x + s.box.w / 2 + w * 0.55, y + f.size * 0.62, e.pal.red, lwOf(e), s.idx + 1, prog(s.age, 0.35, 0.3))
  return { x: s.box.x, y: s.box.y + h * 1.05, w: s.box.w, h: s.box.h - h * 1.05 }
}
/** 第 i 条从什么时候开始出（标题之后排开，整组大约 1.6 秒出完；条目多就快一点） */
const itemAt = (s: InfoSpec, i: number): number => 0.35 + Math.min(0.45, 1.6 / Math.max(1, s.items.length)) * i
const itemK = (s: InfoSpec, i: number, d = 0.45): number => easeOut(prog(s.age, itemAt(s, i), d))
/** 一行字放进宽 w、高 h 的格子里 */
function cellText(e: NE, text: string, x: number, y: number, w: number, h: number, k: number, o: { color?: string; align?: CanvasTextAlign; font?: 'marker' | 'bold' | 'kuaile'; cap?: number; lines?: number } = {}): number {
  const f = fitFont(e.ctx, plain(text), w, h, o.cap ?? h * 0.62, o.font ?? 'marker', o.lines ?? 2)
  hand(e.ctx, text, x, y, { size: f.size, color: o.color ?? e.pal.ink, align: o.align ?? 'left', font: o.font ?? 'marker', k, maxW: w, maxLines: o.lines ?? 2 })
  return f.size
}
const colors = (e: NE): string[] => [e.pal.note, e.pal.note2, e.pal.note3, e.pal.hl2, e.pal.note]
const inkCols = (e: NE): string[] => [e.pal.blue, e.pal.red, e.pal.green, '#c58b1d', '#8a5cc2', e.pal.ink]

// ── 笔记 ─────────────────────────────────────────────────────────────

export const NOTE_NOTE_DESIGNS: Design[] = [
  {
    id: 'n01',
    name: '清单打勾（方框一个个画出来，写上一条、打一个绿勾）',
    draw: (e, s) => {
      const body = header(e, s)
      const n = Math.max(1, s.items.length)
      const rh = Math.min(body.h / n, e.S * 0.13)
      const top = body.y + (body.h - rh * n) / 2
      s.items.forEach((it, i) => {
        const y = top + rh * (i + 0.5)
        const bs = rh * 0.42
        const x = body.x + body.w * 0.08
        rRect(e.ctx, { x, y: y - bs / 2, w: bs, h: bs }, e.pal.ink, lwOf(e), i + 3, itemK(s, i, 0.3))
        cellText(e, it, x + bs * 1.8, y, body.w * 0.8 - bs * 1.8, rh * 0.8, itemK(s, i, 0.5), { lines: 1 })
        const tk = prog(s.age, itemAt(s, i) + 0.45, 0.3)
        if (tk > 0) {
          rLine(e.ctx, x + bs * 0.15, y, x + bs * 0.45, y + bs * 0.38, e.pal.green, lwOf(e) * 1.4, i, clamp01(tk * 2))
          rLine(e.ctx, x + bs * 0.45, y + bs * 0.38, x + bs * 1.15, y - bs * 0.7, e.pal.green, lwOf(e) * 1.4, i + 9, clamp01(tk * 2 - 1))
        }
      })
    }
  },
  {
    id: 'n02',
    name: '编号要点（红笔圈的 1 2 3，后面跟着一句话）',
    draw: (e, s) => {
      const body = header(e, s)
      const n = Math.max(1, s.items.length)
      const rh = Math.min(body.h / n, e.S * 0.14)
      const top = body.y + (body.h - rh * n) / 2
      s.items.forEach((it, i) => {
        const y = top + rh * (i + 0.5)
        const r = rh * 0.28
        const x = body.x + body.w * 0.06 + r
        rEllipse(e.ctx, x, y, r, r, e.pal.red, lwOf(e), i + 5, itemK(s, i, 0.35))
        hand(e.ctx, String(i + 1), x, y, { size: r * 1.15, color: e.pal.red, align: 'center', font: 'bold', k: itemK(s, i, 0.2) })
        cellText(e, it, x + r * 2, y, body.w * 0.86 - r * 2, rh * 0.8, itemK(s, i, 0.55))
      })
    }
  },
  {
    id: 'n03',
    name: '康奈尔笔记（左栏标题、右栏要点、底下一行总结）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const lw = lwOf(e)
      const split = b.x + b.w * 0.3
      const bottom = b.y + b.h * 0.8
      rLine(c, split, b.y, split, bottom, e.pal.red, lw, 1, prog(s.age, 0, 0.4))
      rLine(c, b.x, bottom, b.x + b.w, bottom, e.pal.red, lw, 2, prog(s.age, 0.2, 0.4))
      cellText(e, s.title || '要点', b.x + b.w * 0.02, b.y + b.h * 0.2, b.w * 0.26, b.h * 0.3, easeOut(prog(s.age, 0.2, 0.5)), { color: e.pal.blue, lines: 3, cap: b.h * 0.09 })
      const items = s.note ? s.items : s.items.slice(0, -1)
      const sum = s.note || (s.items.length > 1 ? (s.items[s.items.length - 1] as string) : '')
      const rh = Math.min((bottom - b.y) / Math.max(1, items.length), e.S * 0.12)
      items.forEach((it, i) => {
        const y = b.y + rh * (i + 0.6)
        hand(c, '•', split + b.w * 0.04, y, { size: rh * 0.5, color: e.pal.ink, k: itemK(s, i, 0.2) })
        cellText(e, it, split + b.w * 0.08, y, b.w * 0.6, rh * 0.8, itemK(s, i, 0.5))
      })
      if (sum) cellText(e, sum, b.x + b.w / 2, bottom + (b.y + b.h - bottom) / 2, b.w * 0.9, (b.y + b.h - bottom) * 0.8, easeOut(prog(s.age, itemAt(s, items.length) + 0.2, 0.5)), { align: 'center', color: e.pal.red, lines: 1 })
    }
  },
  {
    id: 'n04',
    name: '边注箭头（左边一张卡写主题，右边几条边注，弯箭头指过去）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const cb = { x: b.x, y: b.y + b.h * 0.22, w: b.w * 0.42, h: b.h * 0.56 }
      c.save()
      c.globalAlpha *= easeOut(prog(s.age, 0, 0.35))
      card(c, cb, e.pal.card, { lines: rgba(e.pal.blue, 0.2) })
      c.restore()
      cellText(e, s.title || (s.items[0] ?? ''), cb.x + cb.w / 2, cb.y + cb.h / 2, cb.w * 0.84, cb.h * 0.7, easeOut(prog(s.age, 0.2, 0.5)), { align: 'center', lines: 3, cap: cb.h * 0.2 })
      const items = s.title ? s.items : s.items.slice(1)
      const n = Math.max(1, items.length)
      items.forEach((it, i) => {
        const y = b.y + (b.h * (i + 0.5)) / n
        const x = b.x + b.w * 0.62
        cellText(e, it, x, y, b.w * 0.37, (b.h / n) * 0.7, itemK(s, i, 0.5), { color: e.pal.blue })
        rArrow(c, x - b.w * 0.02, y, cb.x + cb.w + b.w * 0.02, lerp(y, cb.y + cb.h / 2, 0.6), e.pal.blue, lwOf(e) * 0.9, i + 4, prog(s.age, itemAt(s, i) + 0.2, 0.45), i % 2 ? 0.2 : -0.2)
      })
    }
  },
  {
    id: 'n05',
    name: '引言卡（大大的引号，一句话手写出来，下面署名）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const text = s.items.length ? s.items.join('，') : s.title
      const qs = Math.min(b.w, b.h) * 0.32
      hand(c, '“', b.x + b.w * 0.06, b.y + qs * 0.45, { size: qs, color: rgba(e.pal.red, 0.85), font: 'bold', k: prog(s.age, 0, 0.2) })
      cellText(e, text, b.x + b.w / 2, b.y + b.h * 0.5, b.w * 0.72, b.h * 0.5, easeOut(prog(s.age, 0.2, 0.9)), { align: 'center', lines: 3, cap: b.h * 0.13 })
      hand(c, '”', b.x + b.w * 0.95, b.y + b.h * 0.8, { size: qs, color: rgba(e.pal.red, 0.85), font: 'bold', align: 'right', k: prog(s.age, 0.9, 0.2) })
      const by = s.note || (s.items.length ? s.title : '')
      if (by) hand(c, `—— ${by}`, b.x + b.w * 0.9, b.y + b.h * 0.88, { size: b.h * 0.06, color: e.pal.soft, align: 'right', k: prog(s.age, 1.1, 0.4) })
    }
  },
  {
    id: 'n06',
    name: '优缺点两栏（左边绿勾一栏、右边红叉一栏，中间一道竖线）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.18)
      const neg = s.items.filter((x) => /^[-−—✗×]/.test(x))
      const pros = neg.length ? s.items.filter((x) => !/^[-−—✗×]/.test(x)).map((x) => x.replace(/^[+＋✓]\s*/, '')) : s.items.slice(0, Math.ceil(s.items.length / 2))
      const cons = neg.length ? neg.map((x) => x.replace(/^[-−—✗×]\s*/, '')) : s.items.slice(Math.ceil(s.items.length / 2))
      rLine(c, body.x + body.w / 2, body.y, body.x + body.w / 2, body.y + body.h, e.pal.soft, lwOf(e) * 0.8, 3, prog(s.age, 0.2, 0.4))
      const col = (list: string[], x0: number, good: boolean, base: number): void => {
        const rh = Math.min(body.h / Math.max(1, list.length + 0.5), e.S * 0.12)
        hand(c, good ? '✓ 好处' : '✗ 代价', x0 + body.w * 0.25, body.y + rh * 0.4, { size: rh * 0.42, color: good ? e.pal.green : e.pal.red, align: 'center', font: 'bold', k: prog(s.age, 0.25, 0.3) })
        list.forEach((it, i) => cellText(e, it, x0 + body.w * 0.04, body.y + rh * (i + 1.3), body.w * 0.42, rh * 0.8, itemK(s, base + i, 0.45)))
      }
      col(pros, body.x, true, 0)
      col(cons, body.x + body.w / 2, false, pros.length)
    }
  },
  {
    id: 'n07',
    name: '便利贴墙（每条一张便利贴，一张张拍上去，颜色轮换）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.16)
      const n = Math.max(1, s.items.length)
      const cols = n <= 3 ? n : Math.ceil(n / 2)
      const rows = Math.ceil(n / cols)
      const side = Math.min((body.w / cols) * 0.84, (body.h / rows) * 0.84)
      s.items.forEach((it, i) => {
        const cx = body.x + (body.w / cols) * ((i % cols) + 0.5)
        const cy = body.y + (body.h / rows) * (Math.floor(i / cols) + 0.5)
        const k = easeBack(prog(s.age, itemAt(s, i), 0.42))
        if (k <= 0) return
        around(c, cx, cy, ((i * 37) % 7 - 3) * 0.015, lerp(1.35, 1, k), () => {
          c.save()
          c.globalAlpha *= clamp01(k * 3)
          sticky(c, { x: cx - side / 2, y: cy - side / 2, w: side, h: side }, colors(e)[i % 5] as string, 0.6)
          cellText(e, it, cx, cy, side * 0.82, side * 0.76, 1, { align: 'center', color: '#26303f', lines: 3, cap: side * 0.2 })
          c.restore()
        })
      })
    }
  },
  {
    id: 'n08',
    name: '思维导图（中间一个圈写主题，分支一条条长出去）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const cx = b.x + b.w / 2
      const cy = b.y + b.h / 2
      const rx = Math.min(b.w * 0.17, b.h * 0.24)
      const ry = rx * 0.62
      rEllipse(c, cx, cy, rx, ry, e.pal.red, lwOf(e) * 1.2, s.idx + 2, easeInOut(prog(s.age, 0, 0.4)))
      cellText(e, s.title || '主题', cx, cy, rx * 1.6, ry * 1.3, prog(s.age, 0.2, 0.4), { align: 'center', font: 'bold', lines: 2 })
      const n = Math.max(1, s.items.length)
      s.items.forEach((it, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + 0.3
        const ex = cx + Math.cos(a) * b.w * 0.34
        const ey = cy + Math.sin(a) * b.h * 0.36
        const sx = cx + Math.cos(a) * rx
        const sy = cy + Math.sin(a) * ry
        rLine(c, sx, sy, lerp(sx, ex, 0.78), lerp(sy, ey, 0.78), inkCols(e)[i % 6] as string, lwOf(e), i + 7, prog(s.age, itemAt(s, i), 0.35))
        const left = Math.cos(a) < -0.2
        cellText(e, it, ex + (left ? b.w * 0.06 : -b.w * 0.06), ey, b.w * 0.26, b.h * 0.18, itemK(s, i, 0.4) * clamp01(prog(s.age, itemAt(s, i) + 0.2, 0.2) * 3), { align: left ? 'right' : 'left', color: inkCols(e)[i % 6], lines: 2 })
      })
    }
  },
  {
    id: 'n09',
    name: '对比表（手画的表格，左栏项目，两栏数值一格格写进去）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.16)
      const [h1, h2] = (s.note || '以前/现在').split('/')
      const rows = s.items.map((it) => {
        const [k2, v] = kv(it)
        const [a, bb] = v.split(/[/→>]/)
        return [k2, (a ?? '').trim(), (bb ?? '').trim()]
      })
      const n = rows.length + 1
      const rh = Math.min(body.h / n, e.S * 0.12)
      const tw = body.w * 0.92
      const tx = body.x + (body.w - tw) / 2
      const ty = body.y + (body.h - rh * n) / 2
      const cw = [tw * 0.4, tw * 0.3, tw * 0.3]
      const lw = lwOf(e) * 0.8
      for (let r = 0; r <= n; r += 1) rLine(c, tx, ty + r * rh, tx + tw, ty + r * rh, e.pal.ink, lw, r + 1, prog(s.age, 0.1 + r * 0.06, 0.3))
      let xx = tx
      for (let k = 0; k <= 3; k += 1) {
        rLine(c, xx, ty, xx, ty + n * rh, e.pal.ink, lw, k + 20, prog(s.age, 0.2 + k * 0.06, 0.3))
        xx += cw[k] ?? 0
      }
      const cellX = (k: number): number => tx + cw.slice(0, k).reduce((a, b2) => a + b2, 0)
      hlBand(c, tx + lw, ty + lw, tw - lw * 2, rh - lw * 2, rgba(e.pal.hl, 0.6), prog(s.age, 0.4, 0.3))
        ;['', h1 ?? '', h2 ?? ''].forEach((h, k) => cellText(e, h, cellX(k) + (cw[k] ?? 0) / 2, ty + rh / 2, (cw[k] ?? 0) * 0.86, rh * 0.7, prog(s.age, 0.45, 0.3), { align: 'center', font: 'bold', lines: 1 }))
      rows.forEach((row, r) => row.forEach((v, k) => cellText(e, v, cellX(k) + (cw[k] ?? 0) / 2, ty + rh * (r + 1.5), (cw[k] ?? 0) * 0.86, rh * 0.7, itemK(s, r * 3 + k, 0.35), { align: 'center', lines: 1, color: k === 2 ? e.pal.green : k === 1 ? e.pal.soft : e.pal.ink })))
    }
  },
  {
    id: 'n10',
    name: '问答卡（Q 写问题，下面一条条回答：一条写 A，几条写 A1、A2…）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const qh = b.h * 0.26
      const r = qh * 0.36
      fillRR(c, { x: b.x + b.w * 0.04, y: b.y + qh / 2 - r, w: r * 2, h: r * 2 }, r * 0.4, e.pal.red)
      hand(c, 'Q', b.x + b.w * 0.04 + r, b.y + qh / 2, { size: r * 1.3, color: '#ffffff', align: 'center', font: 'bold', k: prog(s.age, 0, 0.2) })
      cellText(e, s.title || '问题', b.x + b.w * 0.04 + r * 2.6, b.y + qh / 2, b.w * 0.8, qh * 0.8, easeOut(prog(s.age, 0.1, 0.5)), { font: 'bold', lines: 2 })
      const body = { x: b.x, y: b.y + qh, w: b.w, h: b.h - qh }
      const rh = Math.min(body.h / Math.max(1, s.items.length), e.S * 0.12)
      s.items.forEach((it, i) => {
        const y = body.y + rh * (i + 0.5)
        const tag = s.items.length > 1 ? `A${i + 1}` : 'A'
        hand(c, tag, b.x + b.w * 0.06, y, { size: rh * (tag.length > 1 ? 0.44 : 0.5), color: e.pal.blue, align: 'center', font: 'bold', k: itemK(s, i, 0.2) })
        cellText(e, it, b.x + b.w * 0.12, y, b.w * 0.84, rh * 0.8, itemK(s, i, 0.5))
      })
    }
  },
  {
    id: 'n11',
    name: '胶带条列表（每条贴一条胶带，从左边一条条滑进来）',
    draw: (e, s) => {
      const body = header(e, s, 0.18)
      const n = Math.max(1, s.items.length)
      const rh = Math.min(body.h / n, e.S * 0.13)
      s.items.forEach((it, i) => {
        const k = easeOut(prog(s.age, itemAt(s, i), 0.4))
        if (k <= 0) return
        const y = body.y + (body.h - rh * n) / 2 + rh * (i + 0.5)
        const w = body.w * (0.6 + ((i * 13) % 5) * 0.06)
        const x = lerp(body.x - w, body.x + body.w * 0.06 + w / 2, k)
        tape(e.ctx, x, y, w, rh * 0.74, (i % 2 ? 1 : -1) * 0.015, i % 2 ? rgba(e.pal.note3, 0.9) : rgba('#f3e2b5', 0.92))
        cellText(e, it, x - w / 2 + rh * 0.4, y, w - rh * 0.8, rh * 0.6, 1, { lines: 1, color: '#2b2b2b' })
      })
    }
  },
  {
    id: 'n12',
    name: '划掉改写（错的那句红笔划掉，旁边绿笔写对的）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.18)
      const n = Math.max(1, s.items.length)
      const rh = Math.min(body.h / n, e.S * 0.14)
      s.items.forEach((it, i) => {
        const parts = it.split(/\s*(?:→|->|=>|=)\s*/)
        const wrong = parts[0] ?? it
        const right = parts[1] ?? ''
        const y = body.y + (body.h - rh * n) / 2 + rh * (i + 0.5)
        const x0 = body.x + body.w * 0.04
        setFont(c, rh * 0.42)
        const ww = Math.min(body.w * 0.44, c.measureText(plain(wrong)).width)
        cellText(e, wrong, x0, y, body.w * 0.44, rh * 0.7, itemK(s, i, 0.35), { color: e.pal.soft, lines: 1, cap: rh * 0.42 })
        rLine(c, x0 - rh * 0.05, y + rh * 0.04, x0 + ww + rh * 0.1, y - rh * 0.04, e.pal.red, lwOf(e) * 1.2, i + 3, prog(s.age, itemAt(s, i) + 0.35, 0.25))
        if (right) {
          rArrow(c, x0 + body.w * 0.47, y, x0 + body.w * 0.55, y, e.pal.green, lwOf(e), i + 5, prog(s.age, itemAt(s, i) + 0.55, 0.2), 0)
          cellText(e, right, x0 + body.w * 0.58, y, body.w * 0.38, rh * 0.7, easeOut(prog(s.age, itemAt(s, i) + 0.7, 0.4)), { color: e.pal.green, lines: 1, cap: rh * 0.46 })
        }
      })
    }
  }
]

// ── 流程 ─────────────────────────────────────────────────────────────

/** 一个手画的步骤框（白卡 + 墨色框 + 字） */
function stepBox(e: NE, b: Box, text: string, k: number, seed: number, fill = e.pal.card, color = e.pal.ink): void {
  if (k <= 0) return
  const c = e.ctx
  c.save()
  c.globalAlpha *= clamp01(k * 2.5)
  fillRR(c, b, Math.min(b.w, b.h) * 0.08, fill)
  c.restore()
  rRect(c, b, color, lwOf(e), seed, k)
  cellText(e, text, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.84, b.h * 0.76, clamp01((k - 0.4) / 0.6), { align: 'center', lines: 2, cap: b.h * 0.34 })
}

export const NOTE_FLOW_DESIGNS: Design[] = [
  {
    id: 'p01',
    name: '横向箭头步骤（一个个框从左到右画出来，中间手画箭头连着）',
    draw: (e, s) => {
      const body = header(e, s)
      const n = Math.max(1, s.items.length)
      const rows = n > 3 ? 2 : 1
      const per = Math.ceil(n / rows)
      const gw = body.w / per
      const rh = body.h / rows
      const bw = gw * 0.74
      const bh = Math.min(rh * (rows > 1 ? 0.62 : 0.56), bw * 0.66)
      /** 第 i 步的中心（第二行倒着排，读起来是一条 S 形的路） */
      const at = (i: number): [number, number, number] => {
        const r = Math.floor(i / per)
        const j = r % 2 ? per - 1 - (i % per) : i % per
        return [body.x + gw * (j + 0.5), body.y + rh * (r + 0.5), r]
      }
      s.items.forEach((it, i) => {
        const [cx, cy, r] = at(i)
        stepBox(e, { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }, it, itemK(s, i, 0.5), i + 2, colors(e)[i % 5] as string)
        if (i >= n - 1) return
        const [nx, ny, nr] = at(i + 1)
        const ak = prog(s.age, itemAt(s, i) + 0.4, 0.3)
        if (nr !== r) rArrow(e.ctx, cx, cy + bh / 2 + rh * 0.04, nx, ny - bh / 2 - rh * 0.04, e.pal.red, lwOf(e), i + 11, ak, 0.08)
        else {
          const dir = nx > cx ? 1 : -1
          rArrow(e.ctx, cx + dir * (bw / 2 + gw * 0.03), cy, nx - dir * (bw / 2 + gw * 0.03), ny, e.pal.red, lwOf(e), i + 11, ak, 0.06)
        }
      })
    }
  },
  {
    id: 'p02',
    name: '竖向时间线（一条竖线往下长，圆点编号，右边写每一步）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.16)
      const n = Math.max(1, s.items.length)
      const x = body.x + body.w * 0.14
      const rh = body.h / n
      const lineK = clamp01(s.age / (itemAt(s, n - 1) + 0.4))
      rLine(c, x, body.y + rh * 0.3, x, body.y + body.h - rh * 0.3, e.pal.soft, lwOf(e), 4, lineK)
      s.items.forEach((it, i) => {
        const y = body.y + rh * (i + 0.5)
        const r = Math.min(rh * 0.28, e.S * 0.035)
        const k = easeBack(prog(s.age, itemAt(s, i), 0.35))
        if (k > 0) {
          around(c, x, y, 0, k, () => {
            c.fillStyle = inkCols(e)[i % 6] as string
            c.beginPath()
            c.arc(x, y, r, 0, Math.PI * 2)
            c.fill()
          })
          hand(c, String(i + 1), x, y, { size: r * 1.2, color: '#ffffff', align: 'center', font: 'bold' })
        }
        cellText(e, it, x + r * 2.2, y, body.w * 0.78, rh * 0.8, itemK(s, i, 0.5))
      })
    }
  },
  {
    id: 'p03',
    name: '蛇形流程图（第一排从左到右，拐下来第二排从右到左）',
    draw: (e, s) => {
      const body = header(e, s)
      const n = Math.max(1, s.items.length)
      const per = Math.max(2, Math.ceil(n / 2))
      const gw = body.w / per
      const bw = gw * 0.7
      const bh = Math.min(body.h * 0.3, bw * 0.62)
      const pos = (i: number): [number, number] => {
        const r = Math.floor(i / per)
        const j = r % 2 ? per - 1 - (i % per) : i % per
        return [body.x + gw * (j + 0.5), body.y + body.h * (r ? 0.74 : 0.26)]
      }
      s.items.forEach((it, i) => {
        const [cx, cy] = pos(i)
        stepBox(e, { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh }, it, itemK(s, i, 0.5), i + 3)
        if (i < n - 1) {
          const [nx, ny] = pos(i + 1)
          const k = prog(s.age, itemAt(s, i) + 0.4, 0.3)
          if (ny !== cy) rArrow(e.ctx, cx, cy + bh / 2 + e.S * 0.01, nx, ny - bh / 2 - e.S * 0.01, e.pal.red, lwOf(e), i + 9, k, 0.25)
          else rArrow(e.ctx, cx + Math.sign(nx - cx) * (bw / 2 + gw * 0.03), cy, nx - Math.sign(nx - cx) * (bw / 2 + gw * 0.03), cy, e.pal.red, lwOf(e), i + 9, k, 0.05)
        }
      })
    }
  },
  {
    id: 'p04',
    name: '循环圈（几步绕成一圈，箭头首尾相接，一直转回来）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.14)
      const n = Math.max(2, s.items.length)
      const cx = body.x + body.w / 2
      const cy = body.y + body.h / 2
      const R = Math.min(body.w * 0.34, body.h * 0.38)
      for (let i = 0; i < n; i += 1) {
        const a0 = -Math.PI / 2 + (i / n) * Math.PI * 2 + 0.32
        const a1 = -Math.PI / 2 + ((i + 1) / n) * Math.PI * 2 - 0.32
        const k = prog(s.age, itemAt(s, i) + 0.3, 0.35)
        rArrow(c, cx + Math.cos(a0) * R, cy + Math.sin(a0) * R, cx + Math.cos(a1) * R, cy + Math.sin(a1) * R, e.pal.red, lwOf(e), i + 2, k, -0.28)
      }
      s.items.forEach((it, i) => {
        const a = -Math.PI / 2 + (i / n) * Math.PI * 2
        const x = cx + Math.cos(a) * R
        const y = cy + Math.sin(a) * R
        const bw = Math.min(body.w * 0.26, R * 1.1)
        stepBox(e, { x: x - bw / 2, y: y - bw * 0.26, w: bw, h: bw * 0.52 }, it, itemK(s, i, 0.45), i + 5, colors(e)[i % 5] as string)
      })
      // 中间一个慢慢转的小箭头圈：循环一直在走
      around(c, cx, cy, s.age * 0.8, 1, () => rEllipse(c, cx, cy, R * 0.22, R * 0.22, rgba(e.pal.soft, 0.6), lwOf(e) * 0.8, 3, clamp01(s.age), 0.8))
    }
  },
  {
    id: 'p05',
    name: '阶梯（台阶一级级往右上搭起来，每级写一步）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.14)
      const n = Math.max(1, s.items.length)
      const sw = body.w / n
      const sh = (body.h * 0.8) / n
      s.items.forEach((it, i) => {
        const k = easeOut(prog(s.age, itemAt(s, i), 0.4))
        if (k <= 0) return
        const h = sh * (i + 1) * k
        const b = { x: body.x + sw * i, y: body.y + body.h - h, w: sw * 0.96, h }
        c.save()
        c.fillStyle = rgba(inkCols(e)[i % 6] as string, 0.18)
        c.fillRect(b.x, b.y, b.w, b.h)
        c.restore()
        rRect(c, b, e.pal.ink, lwOf(e) * 0.9, i + 2, 1)
        cellText(e, it, b.x + b.w / 2, b.y - sh * 0.42, sw * 0.94, sh * 0.8, clamp01((k - 0.5) * 2), { align: 'center', lines: 2, cap: sh * 0.36 })
        hand(c, String(i + 1), b.x + b.w / 2, b.y + Math.min(b.h / 2, sh * 0.5), { size: Math.min(sh, sw) * 0.36, color: inkCols(e)[i % 6] as string, align: 'center', font: 'bold' })
      })
    }
  },
  {
    id: 'p06',
    name: '便利贴连线（便利贴高低错开，图钉之间拉一根红线）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.14)
      const n = Math.max(1, s.items.length)
      const gw = body.w / n
      const side = Math.min(gw * 0.78, body.h * 0.5)
      const pos = (i: number): [number, number] => [body.x + gw * (i + 0.5), body.y + body.h * (i % 2 ? 0.66 : 0.34)]
      for (let i = 0; i < n - 1; i += 1) {
        const [x0, y0] = pos(i)
        const [x1, y1] = pos(i + 1)
        rLine(c, x0, y0 - side * 0.42, x1, y1 - side * 0.42, e.pal.red, lwOf(e) * 0.7, i + 4, prog(s.age, itemAt(s, i + 1) + 0.25, 0.3))
      }
      s.items.forEach((it, i) => {
        const [cx, cy] = pos(i)
        const k = easeBack(prog(s.age, itemAt(s, i), 0.4))
        if (k <= 0) return
        around(c, cx, cy, (i % 2 ? 0.05 : -0.04), lerp(1.3, 1, k), () => {
          sticky(c, { x: cx - side / 2, y: cy - side / 2, w: side, h: side }, colors(e)[i % 5] as string, 0.6)
          cellText(e, it, cx, cy + side * 0.05, side * 0.8, side * 0.7, 1, { align: 'center', color: '#26303f', lines: 3, cap: side * 0.2 })
        })
        pin(c, cx, cy - side * 0.42, e.S * 0.011, e.pal.red)
      })
    }
  },
  {
    id: 'p07',
    name: '漏斗（一层层往下收窄，最后剩下最要紧的那条）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.14)
      const n = Math.max(1, s.items.length)
      const lh = body.h / n
      const cx = body.x + body.w / 2
      s.items.forEach((it, i) => {
        const k = easeOut(prog(s.age, itemAt(s, i), 0.4))
        if (k <= 0) return
        const wt = body.w * (0.92 - (0.6 * i) / n)
        const wb = body.w * (0.92 - (0.6 * (i + 1)) / n)
        const y = body.y + lh * i
        c.save()
        c.globalAlpha *= k
        c.fillStyle = rgba(inkCols(e)[i % 6] as string, 0.22)
        c.beginPath()
        c.moveTo(cx - wt / 2, y)
        c.lineTo(cx + wt / 2, y)
        c.lineTo(cx + wb / 2, y + lh * 0.92)
        c.lineTo(cx - wb / 2, y + lh * 0.92)
        c.closePath()
        c.fill()
        c.restore()
        rLine(c, cx - wt / 2, y, cx - wb / 2, y + lh * 0.92, e.pal.ink, lwOf(e) * 0.8, i + 1, k)
        rLine(c, cx + wt / 2, y, cx + wb / 2, y + lh * 0.92, e.pal.ink, lwOf(e) * 0.8, i + 7, k)
        cellText(e, it, cx, y + lh * 0.46, wb * 0.86, lh * 0.7, clamp01((k - 0.3) / 0.7), { align: 'center', lines: 1, cap: lh * 0.42 })
      })
    }
  },
  {
    id: 'p08',
    name: '看板三列（待办 / 进行中 / 完成，卡片一张张挪到「完成」）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.14)
      const heads = (s.note || '待办/进行中/完成').split('/')
      const cw = body.w / 3
      heads.slice(0, 3).forEach((h, k) => {
        rRect(c, { x: body.x + cw * k + cw * 0.04, y: body.y, w: cw * 0.92, h: body.h }, rgba(e.pal.ink, 0.5), lwOf(e) * 0.7, k + 1, prog(s.age, 0, 0.4))
        hand(c, h, body.x + cw * (k + 0.5), body.y + body.h * 0.08, { size: body.h * 0.07, color: [e.pal.soft, e.pal.blue, e.pal.green][k] as string, align: 'center', font: 'bold', k: prog(s.age, 0.2, 0.3) })
      })
      const n = Math.max(1, s.items.length)
      const chH = Math.min((body.h * 0.8) / n, e.S * 0.1)
      s.items.forEach((it, i) => {
        const t0 = itemAt(s, i) + 0.3
        const col = clamp((s.age - t0) / 0.5, 0, 2)
        const x = body.x + cw * (easeInOut(col / 2) * 2 + 0.5)
        const y = body.y + body.h * 0.18 + chH * (i + 0.5)
        const b = { x: x - cw * 0.4, y: y - chH * 0.42, w: cw * 0.8, h: chH * 0.84 }
        c.save()
        c.globalAlpha *= easeOut(prog(s.age, itemAt(s, i), 0.3))
        sticky(c, b, colors(e)[i % 5] as string, 0.3)
        cellText(e, it, b.x + b.w / 2, b.y + b.h / 2, b.w * 0.86, b.h * 0.7, 1, { align: 'center', lines: 1, color: '#26303f' })
        c.restore()
      })
    }
  },
  {
    id: 'p09',
    name: '路线图（一条弯弯的虚线路，图钉一个个插在每一站）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.14)
      const n = Math.max(1, s.items.length)
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 40; i += 1) {
        const f = i / 40
        pts.push([body.x + body.w * (0.05 + 0.9 * f), body.y + body.h * (0.8 - 0.55 * f + Math.sin(f * Math.PI * 2.2) * 0.12)])
      }
      c.save()
      c.setLineDash([e.S * 0.012, e.S * 0.01])
      strokePts(c, pts, clamp01(s.age / (itemAt(s, n - 1) + 0.3)), e.pal.soft, lwOf(e))
      c.restore()
      s.items.forEach((it, i) => {
        const p = pts[Math.round((i / Math.max(1, n - 1)) * 40)] ?? pts[0] ?? [0, 0]
        const k = easeBack(prog(s.age, itemAt(s, i) + 0.1, 0.35))
        if (k <= 0) return
        const r = e.S * 0.018
        around(c, p[0], p[1] - r * 2, 0, k, () => {
          c.fillStyle = inkCols(e)[i % 6] as string
          c.beginPath()
          c.arc(p[0], p[1] - r * 2, r, Math.PI, 0)
          c.lineTo(p[0], p[1])
          c.closePath()
          c.fill()
        })
        cellText(e, it, p[0], p[1] + (i % 2 ? -r * 5 : r * 2.2), body.w / n * 1.2, body.h * 0.16, clamp01(k), { align: 'center', lines: 2 })
      })
    }
  },
  {
    id: 'p10',
    name: '前后对比（左边「以前」一张卡、右边「现在」一张卡，大箭头连着）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.16)
      const [h1, h2] = (s.note || '以前/现在').split('/')
      const a = s.items[0] ?? ''
      const b2 = s.items.slice(1).join('；')
      const bw = body.w * 0.42
      const bh = body.h * 0.74
      const y = body.y + (body.h - bh) / 2
      const lb = { x: body.x, y, w: bw, h: bh }
      const rb = { x: body.x + body.w * 0.58, y, w: bw, h: bh }
      const k1 = easeOut(prog(s.age, 0.2, 0.4))
      const k2 = easeOut(prog(s.age, 0.9, 0.4))
      c.save()
      c.globalAlpha *= k1
      card(c, lb, '#eeeae2', { r: bh * 0.04 })
      c.restore()
      hand(c, h1 ?? '以前', lb.x + bw / 2, lb.y + bh * 0.14, { size: bh * 0.1, color: e.pal.soft, align: 'center', font: 'bold', k: k1 })
      cellText(e, a, lb.x + bw / 2, lb.y + bh * 0.57, bw * 0.86, bh * 0.66, k1, { align: 'center', lines: 4, color: e.pal.soft, cap: bh * 0.13 })
      rArrow(c, lb.x + bw + body.w * 0.03, y + bh / 2, rb.x - body.w * 0.03, y + bh / 2, e.pal.red, lwOf(e) * 1.6, 3, prog(s.age, 0.55, 0.35), 0.1)
      c.save()
      c.globalAlpha *= k2
      card(c, rb, e.pal.note, { r: bh * 0.04 })
      c.restore()
      hand(c, h2 ?? '现在', rb.x + bw / 2, rb.y + bh * 0.14, { size: bh * 0.1, color: e.pal.green, align: 'center', font: 'bold', k: k2 })
      cellText(e, b2, rb.x + bw / 2, rb.y + bh * 0.57, bw * 0.86, bh * 0.66, k2, { align: 'center', lines: 4, color: '#26303f', cap: bh * 0.13 })
    }
  },
  {
    id: 'p11',
    name: '分支树（左边一个根，往右分出几条枝，每条一个结果）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const rx = b.x + b.w * 0.2
      const ry = b.y + b.h / 2
      stepBox(e, { x: b.x, y: ry - b.h * 0.12, w: b.w * 0.34, h: b.h * 0.24 }, s.title || '开始', easeOut(prog(s.age, 0, 0.4)), 1, e.pal.note)
      const n = Math.max(1, s.items.length)
      s.items.forEach((it, i) => {
        const y = b.y + (b.h * (i + 0.5)) / n
        const x1 = b.x + b.w * 0.56
        const k = prog(s.age, itemAt(s, i), 0.35)
        rLine(c, rx + b.w * 0.15, ry, b.x + b.w * 0.44, y, e.pal.ink, lwOf(e) * 0.9, i + 3, k)
        rLine(c, b.x + b.w * 0.44, y, x1, y, e.pal.ink, lwOf(e) * 0.9, i + 13, clamp01(k * 2 - 1))
        cellText(e, it, x1 + b.w * 0.02, y, b.w * 0.4, (b.h / n) * 0.7, itemK(s, i, 0.45), { color: inkCols(e)[i % 6] })
      })
    }
  },
  {
    id: 'p12',
    name: '进度步骤（一排步骤牌，下面进度条走过去，走到哪一步哪一步亮）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.18)
      const n = Math.max(1, s.items.length)
      const gw = body.w / n
      const y = body.y + body.h * 0.38
      const bh = Math.min(body.h * 0.4, gw * 0.62)
      const life = Math.max(1.5, s.life - 0.6)
      const prg = clamp01((s.age - 0.4) / (life - 0.4))
      s.items.forEach((it, i) => {
        const on = prg >= i / n
        const b = { x: body.x + gw * i + gw * 0.06, y: y - bh / 2, w: gw * 0.88, h: bh }
        stepBox(e, b, it, itemK(s, i, 0.4), i + 4, on ? (colors(e)[i % 5] as string) : e.pal.card, on ? e.pal.ink : rgba(e.pal.ink, 0.4))
      })
      const by = body.y + body.h * 0.8
      const bw = body.w * 0.94
      const bx = body.x + body.w * 0.03
      rRect(c, { x: bx, y: by - e.S * 0.015, w: bw, h: e.S * 0.03 }, e.pal.ink, lwOf(e) * 0.8, 9, prog(s.age, 0.2, 0.4))
      hatch(c, { x: bx + 2, y: by - e.S * 0.013, w: (bw - 4) * prg, h: e.S * 0.026 }, e.pal.green, lwOf(e) * 0.8, 3, 1, e.S * 0.008)
      hand(c, `${Math.round(prg * 100)}%`, bx + bw * prg, by - e.S * 0.04, { size: e.S * 0.03, color: e.pal.green, align: 'center', font: 'bold' })
    }
  }
]

// ── 数据 ─────────────────────────────────────────────────────────────

const vals = (s: InfoSpec): Array<{ label: string; raw: string; v: number }> => s.items.map((it) => { const [l, r] = kv(it); return { label: l, raw: r || l, v: numOf(r || l) } })

export const NOTE_DATA_DESIGNS: Design[] = [
  {
    id: 'd01',
    name: '大数字圈出（数字从 0 数上去，红笔圈住，下面一行说明）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const first = vals(s)[0]
      const raw = first?.raw || s.title || '0'
      const label = s.note || (first && first.label !== first.raw ? first.label : s.title !== raw ? s.title : '')
      const cx = b.x + b.w / 2
      const cy = b.y + b.h * (label ? 0.44 : 0.5)
      const f = fitFont(c, raw, b.w * 0.7, b.h * 0.42, b.h * 0.36, 'bold', 1)
      setFont(c, f.size, 'bold')
      const w = c.measureText(raw).width
      hand(c, countUp(raw, prog(s.age, 0.1, 0.9)), cx, cy, { size: f.size, color: e.pal.red, align: 'center', font: 'bold' })
      rEllipse(c, cx, cy, w * 0.62 + f.size * 0.25, f.size * 0.8, e.pal.ink, lwOf(e) * 1.3, s.idx + 3, easeInOut(prog(s.age, 0.7, 0.5)))
      if (label) cellText(e, label, cx, cy + f.size * 1.2, b.w * 0.8, b.h * 0.16, prog(s.age, 0.9, 0.4), { align: 'center', lines: 1 })
    }
  },
  {
    id: 'd02',
    name: '手绘柱状图（柱子一根根长上去，排线填色，顶上写数）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.16)
      const vs = vals(s)
      const max = Math.max(1, ...vs.map((x) => x.v))
      const n = Math.max(1, vs.length)
      const base = body.y + body.h * 0.84
      const gw = (body.w * 0.9) / n
      rLine(c, body.x + body.w * 0.04, base, body.x + body.w * 0.98, base, e.pal.ink, lwOf(e), 2, prog(s.age, 0.1, 0.3))
      vs.forEach((x, i) => {
        const k = easeOut(prog(s.age, itemAt(s, i), 0.6))
        const h = body.h * 0.62 * (x.v / max) * k
        const b = { x: body.x + body.w * 0.06 + gw * i + gw * 0.18, y: base - h, w: gw * 0.64, h }
        if (h > 1) {
          hatch(c, b, inkCols(e)[i % 6] as string, lwOf(e) * 0.8, i + 2, 1, e.S * 0.012)
          rRect(c, b, e.pal.ink, lwOf(e) * 0.8, i + 5, 1)
        }
        hand(c, countUp(x.raw, k), b.x + b.w / 2, base - h - e.S * 0.03, { size: Math.min(gw * 0.3, e.S * 0.04), color: e.pal.ink, align: 'center', font: 'bold' })
        cellText(e, x.label, b.x + b.w / 2, base + e.S * 0.04, gw * 0.96, body.h * 0.12, prog(s.age, itemAt(s, i), 0.3), { align: 'center', lines: 1 })
      })
    }
  },
  {
    id: 'd03',
    name: '手绘饼图（一块块切出来，排线填色，旁边写名字和占比）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.14)
      const vs = vals(s)
      const total = Math.max(1e-6, vs.reduce((a, x) => a + x.v, 0))
      const R = Math.min(body.w * 0.24, body.h * 0.42)
      const cx = body.x + body.w * 0.3
      const cy = body.y + body.h / 2
      let a = -Math.PI / 2
      vs.forEach((x, i) => {
        const span = (x.v / total) * Math.PI * 2
        const k = easeOut(prog(s.age, itemAt(s, i), 0.5))
        if (k > 0) {
          c.save()
          c.beginPath()
          c.moveTo(cx, cy)
          c.arc(cx, cy, R, a, a + span * k)
          c.closePath()
          c.fillStyle = rgba(inkCols(e)[i % 6] as string, 0.32)
          c.fill()
          c.strokeStyle = e.pal.ink
          c.lineWidth = lwOf(e) * 0.8
          c.stroke()
          c.restore()
        }
        const ly = body.y + body.h * ((i + 0.6) / Math.max(1, vs.length))
        c.fillStyle = inkCols(e)[i % 6] as string
        c.fillRect(body.x + body.w * 0.6, ly - e.S * 0.012, e.S * 0.024, e.S * 0.024)
        cellText(e, `${x.label} ${Math.round((x.v / total) * 100)}%`, body.x + body.w * 0.64, ly, body.w * 0.34, body.h * 0.12, prog(s.age, itemAt(s, i) + 0.2, 0.3), { lines: 1 })
        a += span
      })
      rEllipse(c, cx, cy, R, R, e.pal.ink, lwOf(e), 9, prog(s.age, 0, 0.4), 1.02)
    }
  },
  {
    id: 'd04',
    name: '进度条组（每条一道手画的框，排线填到对应的百分比）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.16)
      const vs = vals(s)
      const max = Math.max(100, ...vs.map((x) => x.v))
      const n = Math.max(1, vs.length)
      const rh = Math.min(body.h / n, e.S * 0.12)
      vs.forEach((x, i) => {
        const y = body.y + (body.h - rh * n) / 2 + rh * (i + 0.5)
        const lx = body.x + body.w * 0.02
        cellText(e, x.label, lx, y, body.w * 0.26, rh * 0.7, prog(s.age, itemAt(s, i), 0.3), { lines: 1 })
        const bx = body.x + body.w * 0.3
        const bw = body.w * 0.56
        const bh = rh * 0.42
        rRect(c, { x: bx, y: y - bh / 2, w: bw, h: bh }, e.pal.ink, lwOf(e) * 0.8, i + 3, prog(s.age, itemAt(s, i), 0.3))
        const k = easeOut(prog(s.age, itemAt(s, i) + 0.2, 0.7))
        hatch(c, { x: bx + 2, y: y - bh / 2 + 2, w: (bw - 4) * (x.v / max) * k, h: bh - 4 }, inkCols(e)[i % 6] as string, lwOf(e) * 0.8, i, 1, e.S * 0.01)
        hand(c, countUp(x.raw, k), bx + bw + body.w * 0.02, y, { size: rh * 0.38, color: e.pal.ink, font: 'bold' })
      })
    }
  },
  {
    id: 'd05',
    name: '手绘折线（点一个个落下，线从左往右连过去）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.16)
      const vs = vals(s)
      const max = Math.max(1, ...vs.map((x) => x.v))
      const n = Math.max(2, vs.length)
      const x0 = body.x + body.w * 0.08
      const y0 = body.y + body.h * 0.82
      rLine(c, x0, y0, body.x + body.w * 0.96, y0, e.pal.ink, lwOf(e), 1, prog(s.age, 0, 0.3))
      rLine(c, x0, y0, x0, body.y + body.h * 0.04, e.pal.ink, lwOf(e), 2, prog(s.age, 0, 0.3))
      const pts: Array<[number, number]> = vs.map((x, i) => [x0 + body.w * 0.06 + ((body.w * 0.8) * i) / (n - 1), y0 - body.h * 0.68 * (x.v / max)])
      strokePts(c, pts, clamp01((s.age - 0.3) / Math.max(0.5, itemAt(s, vs.length - 1))), e.pal.red, lwOf(e) * 1.3)
      vs.forEach((x, i) => {
        const p = pts[i] as [number, number]
        const k = easeBack(prog(s.age, itemAt(s, i) + 0.2, 0.3))
        if (k <= 0) return
        around(c, p[0], p[1], 0, k, () => {
          c.fillStyle = e.pal.red
          c.beginPath()
          c.arc(p[0], p[1], e.S * 0.01, 0, Math.PI * 2)
          c.fill()
        })
        hand(c, x.raw, p[0], p[1] - e.S * 0.035, { size: e.S * 0.03, color: e.pal.ink, align: 'center', font: 'bold' })
        cellText(e, x.label, p[0], y0 + e.S * 0.035, body.w * 0.8 / n, body.h * 0.1, 1, { align: 'center', lines: 1 })
      })
    }
  },
  {
    id: 'd06',
    name: '仪表盘（半圆刻度，指针扫到那个数）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const x = vals(s)[0]
      const raw = x?.raw || s.title || '0'
      const pct = clamp(numOf(raw) / (/%/.test(raw) || numOf(raw) <= 100 ? 100 : numOf(raw)), 0, 1)
      const cx = b.x + b.w / 2
      const cy = b.y + b.h * 0.7
      const R = Math.min(b.w * 0.36, b.h * 0.56)
      const k = easeOut(prog(s.age, 0.2, 0.9))
        ;[e.pal.green, e.pal.hl, e.pal.red].forEach((col, i) => {
          c.save()
          c.strokeStyle = rgba(col, 0.75)
          c.lineWidth = R * 0.16
          c.beginPath()
          c.arc(cx, cy, R, Math.PI + (i * Math.PI) / 3 + 0.02, Math.PI + ((i + 1) * Math.PI) / 3 - 0.02)
          c.stroke()
          c.restore()
        })
      rEllipse(c, cx, cy, R * 1.1, R * 1.1, rgba(e.pal.ink, 0.5), lwOf(e) * 0.7, 4, 0.5, 0.5)
      const a = Math.PI + Math.PI * pct * k
      rLine(c, cx, cy, cx + Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.86, e.pal.ink, lwOf(e) * 1.6, 5, 1)
      c.fillStyle = e.pal.ink
      c.beginPath()
      c.arc(cx, cy, R * 0.07, 0, Math.PI * 2)
      c.fill()
      hand(c, countUp(raw, k), cx, cy + R * 0.28, { size: R * 0.3, color: e.pal.ink, align: 'center', font: 'bold' })
      const label = s.note || (x && x.label !== x.raw ? x.label : s.title)
      if (label) cellText(e, label, cx, b.y + b.h * 0.12, b.w * 0.8, b.h * 0.14, prog(s.age, 0.1, 0.4), { align: 'center', lines: 1 })
    }
  },
  {
    id: 'd07',
    name: '正字计数（四竖一斜一组组画出来，数到那个数）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const x = vals(s)[0]
      const target = Math.min(30, Math.max(1, Math.round(numOf(x?.raw || s.title || '5'))))
      const shown = Math.floor(target * clamp01((s.age - 0.2) / Math.max(0.6, Math.min(2.4, s.life - 1))))
      const groups = Math.ceil(target / 5)
      const gw = Math.min(b.w / Math.max(groups, 3), b.h * 0.6)
      const h = gw * 0.8
      const y = b.y + b.h * 0.42
      const x0 = b.x + (b.w - gw * groups) / 2
      for (let i = 0; i < shown; i += 1) {
        const g = Math.floor(i / 5)
        const j = i % 5
        const gx = x0 + g * gw + gw * 0.12
        if (j < 4) rLine(c, gx + j * gw * 0.16, y - h / 2, gx + j * gw * 0.16 + gw * 0.02, y + h / 2, e.pal.ink, lwOf(e) * 1.2, i, 1)
        else rLine(c, gx - gw * 0.05, y + h * 0.3, gx + gw * 0.62, y - h * 0.3, e.pal.red, lwOf(e) * 1.2, i, 1)
      }
      hand(c, String(shown), b.x + b.w / 2, y + h * 0.9, { size: h * 0.5, color: e.pal.red, align: 'center', font: 'bold' })
      const label = s.note || (x && x.label !== x.raw ? x.label : s.title)
      if (label) cellText(e, label, b.x + b.w / 2, b.y + b.h * 0.1, b.w * 0.86, b.h * 0.14, prog(s.age, 0, 0.4), { align: 'center', lines: 1 })
    }
  },
  {
    id: 'd08',
    name: '前后两个数（以前的数被红笔划掉，箭头指向现在的数，绿笔圈住）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.18)
      const vs = vals(s)
      const a = vs[0]?.raw ?? ''
      const b2 = vs[1]?.raw ?? ''
      const cy = body.y + body.h * 0.46
      let fs = Math.min(body.h * 0.32, body.w * 0.13)
      setFont(c, fs, 'bold')
      fs *= Math.min(1, (body.w * 0.32) / Math.max(1, c.measureText(a).width), (body.w * 0.3) / Math.max(1, c.measureText(b2).width * 1.12))
      const ax = body.x + body.w * 0.21
      const bx = body.x + body.w * 0.77
      setFont(c, fs, 'bold')
      const aw = c.measureText(a).width
      const bw = c.measureText(b2).width * 1.12
      hand(c, a, ax, cy, { size: fs, color: e.pal.soft, align: 'center', font: 'bold', k: prog(s.age, 0.2, 0.3) })
      rLine(c, ax - aw * 0.6, cy + fs * 0.1, ax + aw * 0.6, cy - fs * 0.1, e.pal.red, lwOf(e) * 1.5, 3, prog(s.age, 0.6, 0.25))
      const gap = body.w * 0.03
      rArrow(c, Math.min(ax + aw / 2 + gap, body.x + body.w * 0.42), cy, Math.max(bx - bw / 2 - gap, body.x + body.w * 0.56), cy, e.pal.ink, lwOf(e) * 1.3, 5, prog(s.age, 0.8, 0.3), 0.12)
      hand(c, countUp(b2, prog(s.age, 1.0, 0.6)), bx, cy, { size: fs * 1.12, color: e.pal.green, align: 'center', font: 'bold' })
      rEllipse(c, bx, cy, bw * 0.6 + fs * 0.2, fs * 0.82, e.pal.green, lwOf(e) * 1.3, 6, easeInOut(prog(s.age, 1.4, 0.45)))
        ;[vs[0]?.label, vs[1]?.label].forEach((l, i) => {
          if (l && l !== (i ? b2 : a)) cellText(e, l, i ? bx : ax, cy + fs * 1.15, body.w * 0.4, body.h * 0.16, prog(s.age, i ? 1.2 : 0.3, 0.3), { align: 'center', lines: 1, color: i ? e.pal.green : e.pal.soft })
        })
    }
  },
  {
    id: 'd09',
    name: '百分比印章（圆形印章盖下来，中间一个大百分比）',
    draw: (e, s) => {
      const c = e.ctx
      const b = s.box
      const x = vals(s)[0]
      const raw = x?.raw || s.title || '100%'
      const label = s.note || (x && x.label !== x.raw ? x.label : s.title !== raw ? s.title : '')
      const cx = b.x + b.w / 2
      const cy = b.y + b.h / 2
      const R = Math.min(b.w, b.h) * 0.38
      const k = prog(s.age, 0, 0.2)
      around(c, cx, cy, -0.18, lerp(1.8, 1, easeOut(k)), () => {
        c.save()
        c.globalAlpha *= clamp01(k * 2) * 0.88
        c.strokeStyle = e.pal.red
        c.lineWidth = R * 0.07
        c.beginPath()
        c.arc(cx, cy, R, 0, Math.PI * 2)
        c.stroke()
        c.lineWidth = R * 0.025
        c.beginPath()
        c.arc(cx, cy, R * 0.82, 0, Math.PI * 2)
        c.stroke()
        hand(c, countUp(raw, prog(s.age, 0.2, 0.7)), cx, cy, { size: R * 0.5, color: e.pal.red, align: 'center', font: 'bold' })
        if (label) hand(c, label, cx, cy + R * 0.52, { size: R * 0.14, color: e.pal.red, align: 'center', font: 'bold', maxW: R * 1.4, maxLines: 1 })
        c.restore()
      })
    }
  },
  {
    id: 'd10',
    name: '排行榜（金银铜三个圈打头，一行行写下名次和数）',
    draw: (e, s) => {
      const c = e.ctx
      const body = header(e, s, 0.16)
      const vs = [...vals(s)].sort((a, b) => b.v - a.v)
      const n = Math.max(1, vs.length)
      const rh = Math.min(body.h / n, e.S * 0.12)
      const medal = ['#e7b43a', '#b9bec7', '#c98a4b']
      vs.forEach((x, i) => {
        const y = body.y + (body.h - rh * n) / 2 + rh * (i + 0.5)
        const k = easeOut(prog(s.age, itemAt(s, i), 0.4))
        if (k <= 0) return
        const r = rh * 0.3
        const mx = body.x + body.w * 0.08
        c.save()
        c.globalAlpha *= k
        c.fillStyle = medal[i] ?? rgba(e.pal.soft, 0.5)
        c.beginPath()
        c.arc(mx, y, r, 0, Math.PI * 2)
        c.fill()
        c.restore()
        hand(c, String(i + 1), mx, y, { size: r * 1.2, color: '#ffffff', align: 'center', font: 'bold' })
        cellText(e, x.label, mx + r * 2, y, body.w * 0.5, rh * 0.7, k, { lines: 1 })
        hand(c, x.raw, body.x + body.w * 0.94, y, { size: rh * 0.38, color: i === 0 ? e.pal.red : e.pal.ink, align: 'right', font: 'bold', k })
        rLine(c, mx + r * 2, y + rh * 0.42, body.x + body.w * 0.94, y + rh * 0.42, rgba(e.pal.ink, 0.25), 1, i + 2, k)
      })
    }
  }
]

export const noteNote = (id: string): Design | undefined => NOTE_NOTE_DESIGNS.find((d) => d.id === id)
export const noteFlow = (id: string): Design | undefined => NOTE_FLOW_DESIGNS.find((d) => d.id === id)
export const noteData = (id: string): Design | undefined => NOTE_DATA_DESIGNS.find((d) => d.id === id)
