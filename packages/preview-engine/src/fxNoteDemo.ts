/**
 * 「便利签」的 MG 演示 a01–a24：讲「怎么做」的时候，纸上放一段干净的界面演示动画（白卡片 + 柔阴影 + 黑体），
 * 像产品演示片里的 UI 动画 —— 时间线剪一刀、声波去口误、逐字稿对齐、AI 对话、大纲生成、素材匹配、导出……
 * 是 B-roll 的主力：有真人时口播缩成小窗、纸上放演示；没有真人时它就是主画面。
 *
 * title 写在演示上方（a05 / a06 / a08 / a09 / a14 / a15 / a21 / a24 拿它当界面里的主文字），note 是补充的一行小字，
 * items 是演示里的条目（每个演示的 name 里写了怎么用）。框偏高（竖屏）时上下排，偏宽时左右排。
 */
import { clamp, clamp01, countUp, easeBack, easeInOut, easeOut, fillRR, hashN, lerp, numOf, prog, rrPath, setFont, type Box, type NE, type Pict } from './fxNoteKit'
import {
  accent,
  along,
  bar,
  checkDot,
  chip,
  cursor,
  demoHead,
  ds,
  enter,
  fade,
  fitBox,
  hueOf,
  icon,
  iconTile,
  plain,
  pop,
  ripple,
  scene,
  soft,
  tall,
  txt,
  typed,
  uiCard,
  wave,
  windowChrome,
  type IconKind
} from './fxNoteDemoKit'

export type DemoSpec = { title: string; note: string; items: string[]; age: number; life: number; box: Box; idx: number; picts: Pict[] }
export type DemoDesign = { id: string; name: string; draw: (e: NE, s: DemoSpec) => void }

const its = (s: DemoSpec, def: string[], max = 6): string[] => (s.items.length ? s.items : def).slice(0, max).map(plain)
const kv = (item: string): [string, string] => {
  const m = /^(.*?)\s*[=：:]\s*(.+)$/.exec(item)
  return m ? [(m[1] as string).trim(), (m[2] as string).trim()] : [item.trim(), '']
}
/** 「3小时」「40分钟」「一下午」→ 分钟（比长短用） */
function minutesOf(v: string): number {
  if (/下午|上午|晚上/.test(v)) return 240
  const n = numOf(v)
  if (/小时|h/i.test(v)) return n * 60
  if (/秒|s\b/i.test(v)) return n / 60
  return n
}
const strokeRR = (c: CanvasRenderingContext2D, b: Box, r: number, col: string, lw: number): void => {
  rrPath(c, b, r)
  c.strokeStyle = col
  c.lineWidth = lw
  c.stroke()
}
const ICONS: IconKind[] = ['doc', 'scissors', 'layers', 'spark', 'export', 'check' as IconKind]
const iconOf = (i: number): IconKind => (ICONS[i % 5] as IconKind) ?? 'doc'

export const NOTE_DEMO_DESIGNS: DemoDesign[] = [
  {
    id: 'a01',
    name: '时间线剪一刀（剪辑窗口：播放头走到要删的那段，剪两刀、删掉、后面自动合拢；items 是片段名，前面加 - 的是被剪掉的那段）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, s.note, s.age)
      const win = fitBox(body, tall(body) ? 0.95 : 1.62, 0.98)
      c.save()
      enter(c, win, s.age)
      const inner = windowChrome(e, win, '剪辑工程 · 时间线')
      const labels = its(s, ['开场', '-口误', '正文', '结尾'], 5)
      let cut = labels.findIndex((l) => /^[-~]/.test(l))
      if (cut < 0) cut = Math.min(1, labels.length - 1)
      const names = labels.map((l) => l.replace(/^[-~]\s*/, ''))
      const pad = inner.w * 0.04
      const pv: Box = { x: inner.x + inner.w * 0.22, y: inner.y + pad * 0.7, w: inner.w * 0.56, h: inner.h * 0.44 }
      const tl: Box = { x: inner.x + pad, y: pv.y + pv.h + pad * 0.8, w: inner.w - pad * 2, h: inner.y + inner.h - (pv.y + pv.h + pad * 0.8) - pad * 0.6 }
      const wts = names.map((_, i) => 0.85 + hashN(i, 4) * 0.6)
      const total = wts.reduce((a, b) => a + b, 0)
      const scale = (tl.w * 0.9) / total
      const g = easeInOut(prog(s.age, 2.9, 0.6))
      const lift = prog(s.age, 2.35, 0.45)
      const vY = tl.y + tl.h * 0.16
      const vH = tl.h * 0.36
      const aY = tl.y + tl.h * 0.6
      const aH = tl.h * 0.3
      c.fillStyle = D.faint
      for (let i = 0; i <= 24; i += 1) c.fillRect(tl.x + (tl.w * i) / 24, tl.y, 1, i % 4 ? tl.h * 0.04 : tl.h * 0.08)
      const xs: number[] = []
      let x = tl.x
      const cw = wts[cut] as number
      names.forEach((n, i) => {
        const w = (wts[i] as number) * scale
        xs.push(x)
        const shift = i > cut ? -cw * scale * g : 0
        const slide = easeOut(prog(s.age, 0.35 + i * 0.08, 0.4))
        const col = i === cut && s.age > 1.65 ? D.red : accent(D, i)
        c.save()
        if (i === cut) {
          c.globalAlpha *= 1 - lift
          c.translate(0, -vH * 0.9 * easeOut(lift))
        }
        c.globalAlpha *= slide
        const cb: Box = { x: x + shift + (1 - slide) * tl.w * 0.04 + 1.5, y: vY, w: w - 3, h: vH }
        fillRR(c, cb, vH * 0.16, soft(col, D.dark ? 0.35 : 0.2))
        strokeRR(c, cb, vH * 0.16, col, Math.max(1.5, e.S * 0.002))
        txt(c, n, cb.x + vH * 0.26, cb.y + vH / 2, vH * 0.36, D.ink, { maxW: cb.w - vH * 0.4, font: 'sansb' })
        wave(c, { x: cb.x, y: aY, w: cb.w, h: aH }, Math.max(6, Math.round(cb.w / (e.S * 0.009))), i * 7 + 1, soft(col, 0.8))
        c.restore()
        x += w
      })
      const xa = xs[cut] as number
      const xb = xa + cw * scale
      const ph =
        s.age < 1.0
          ? tl.x + (xa - tl.x) * 0.3 * easeInOut(prog(s.age, 0.4, 0.6))
          : s.age < 1.7
            ? lerp(tl.x + (xa - tl.x) * 0.3, xa, easeInOut(prog(s.age, 1.0, 0.6)))
            : s.age < 2.9
              ? lerp(xa, xb, easeInOut(prog(s.age, 1.75, 0.45)))
              : s.age < 3.6
                ? lerp(xb, xa, easeInOut(prog(s.age, 2.9, 0.6)))
                : tl.x + ((s.age - 3.6) * tl.w * 0.12) % (tl.w * (0.9 - cw / total * 0.9))
      for (const [cx, at] of [[xa, 1.65], [xb, 2.25]] as const) {
        const k = prog(s.age, at, 0.25) * (1 - prog(s.age, 2.75, 0.3))
        if (k <= 0) continue
        c.save()
        c.globalAlpha *= k
        c.strokeStyle = D.red
        c.lineWidth = Math.max(2, e.S * 0.003)
        c.setLineDash([e.S * 0.008, e.S * 0.006])
        c.beginPath()
        c.moveTo(cx, tl.y - pad * 0.2)
        c.lineTo(cx, tl.y + tl.h)
        c.stroke()
        c.restore()
        iconTile(e, 'scissors', cx, tl.y - pad * 0.55, e.S * 0.04, D.red, '#fff', pop(s.age, at, 0.35) * (1 - prog(s.age, 2.75, 0.3)))
      }
      c.fillStyle = D.blue
      c.fillRect(ph - 1, tl.y, Math.max(2, e.S * 0.0025), tl.h)
      c.beginPath()
      c.moveTo(ph - e.S * 0.009, tl.y)
      c.lineTo(ph + e.S * 0.009, tl.y)
      c.lineTo(ph, tl.y + e.S * 0.012)
      c.fill()
      let under = 0
      xs.forEach((x0, i) => {
        const sx = i > cut ? x0 - cw * scale * g : x0
        if (ph >= sx) under = i === cut && g > 0.5 ? under : i
      })
      scene(c, pv, hueOf(under), s.age, s.picts[0] ?? null)
      const secs = Math.max(0, ((ph - tl.x) / tl.w) * 600)
      chip(e, pv.x + pv.w * 0.04, pv.y + pv.h * 0.88, `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(Math.floor(secs % 60)).padStart(2, '0')}`, pv.h * 0.07, 'rgba(0,0,0,0.55)', '#fff')
      if (s.age > 3.3) chip(e, inner.x + inner.w - pad, pv.y + pv.h * 0.12, `删掉「${names[cut]}」· 自动合拢`, Math.max(e.S * 0.016, pv.h * 0.07), soft(D.green, 0.18), D.green, 'right', fade(s.age, 3.3))
      c.restore()
    }
  },
  {
    id: 'a02',
    name: '声波去口误（一条声波：扫描线走过，标出停顿 / 口误，标完一起收掉，声波变短；items 是标签，note 写结果）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, '', s.age)
      const card = fitBox(body, tall(body) ? 1.0 : 1.9, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.05
      const tags = its(s, ['停顿', '口误', '停顿', '口误'], 5)
      const N = 96
      const regs = tags.map((tg, i) => {
        const a = Math.round(N * (0.1 + (0.82 * (i + 0.15)) / tags.length))
        return { a, b: a + 5 + Math.round(hashN(i, 3) * 3), tg, pause: /停|空/.test(tg) }
      })
      const lane: Box = { x: card.x + pad, y: card.y + card.h * 0.3, w: card.w - pad * 2, h: card.h * 0.4 }
      const scan = prog(s.age, 0.8, 1.4)
      const col = clamp01(easeInOut(prog(s.age, 2.5, 0.7)))
      const removed = regs.reduce((m, r) => m + (r.b - r.a), 0)
      const step = lane.w / N
      txt(c, '人声', card.x + pad, card.y + card.h * 0.15, card.h * 0.06, D.sub, { font: 'sansb' })
      let x = lane.x
      const marks: Array<{ x: number; w: number; r: (typeof regs)[number] }> = []
      for (let i = 0; i < N; i += 1) {
        const r = regs.find((q) => i >= q.a && i < q.b)
        const w = r ? step * (1 - col) : step
        const i01 = i / N
        if (i01 <= easeOut(prog(s.age, 0.1, 0.8))) {
          const h = r && r.pause ? lane.h * 0.06 : lane.h * Math.max(0.08, 0.2 + 0.8 * Math.abs(Math.sin(i * 0.9)) * (0.5 + 0.5 * hashN(i, 9)))
          const bw = Math.max(1, w * 0.56)
          const on = r && scan > (r.a + 2) / N
          fillRR(c, { x: x + (w - bw) / 2, y: lane.y + (lane.h - h) / 2, w: bw, h }, bw / 2, on ? (r?.pause ? D.faint : D.red) : D.blue)
        }
        if (r && i === r.a) marks.push({ x, w: (r.b - r.a) * step * (1 - col), r })
        x += w
      }
      for (const m of marks) {
        const k = prog(scan, (m.r.a + 2) / N, 0.08) * (1 - col)
        if (k <= 0) continue
        c.save()
        c.globalAlpha *= k
        fillRR(c, { x: m.x, y: lane.y - lane.h * 0.06, w: Math.max(2, m.w), h: lane.h * 1.12 }, e.S * 0.006, soft(m.r.pause ? D.sub : D.red, 0.12))
        chip(e, m.x + m.w / 2, lane.y - lane.h * 0.2, m.r.tg, card.h * 0.045, m.r.pause ? D.sub : D.red, '#fff', 'center')
        c.restore()
      }
      if (scan > 0 && scan < 1) {
        const sx = lane.x + lane.w * scan
        c.fillStyle = soft(D.blue, 0.9)
        c.fillRect(sx - 1, lane.y - lane.h * 0.25, Math.max(2, e.S * 0.003), lane.h * 1.5)
      }
      const endX = lane.x + lane.w - removed * step * col
      if (col > 0.05) {
        c.save()
        c.globalAlpha *= col
        c.strokeStyle = D.green
        c.lineWidth = Math.max(1.5, e.S * 0.0025)
        c.setLineDash([e.S * 0.006, e.S * 0.005])
        c.beginPath()
        c.moveTo(endX, lane.y + lane.h * 1.15)
        c.lineTo(lane.x + lane.w, lane.y + lane.h * 1.15)
        c.stroke()
        c.restore()
        txt(c, `短了 ${Math.round((removed / N) * 100)}%`, (endX + lane.x + lane.w) / 2, lane.y + lane.h * 1.32, card.h * 0.045, D.green, { font: 'sansb', align: 'center', alpha: col })
      }
      const res = s.note || `标出 ${regs.length} 处 · 一键删除`
      chip(e, card.x + pad, card.y + card.h * 0.86, res, card.h * 0.05, soft(D.blue, 0.14), D.blue, 'left', fade(s.age, 2.3))
      c.restore()
    }
  },
  {
    id: 'a03',
    name: '逐字稿对齐（声波和逐字稿并排：播放头走到哪，那一句就打出来、当前的字高亮，左边时间戳；items 是逐字稿的几句）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, s.note, s.age)
      const T = tall(body)
      const lines = its(s, ['先说一个数字', '一条十分钟的口播视频', '以前从导入到导出', '平均要三个小时'], 5)
      const card = fitBox(body, T ? 0.85 : 1.65, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.045
      const wv: Box = T ? { x: card.x + pad, y: card.y + pad, w: card.w - pad * 2, h: card.h * 0.16 } : { x: card.x + pad, y: card.y + pad * 1.4, w: card.w * 0.3, h: card.h - pad * 2.8 }
      fillRR(c, wv, e.S * 0.012, D.panel)
      const per = 1.1
      const total = lines.length * per
      const pk = clamp01((s.age - 0.4) / total)
      if (T) {
        wave(c, { x: wv.x + wv.w * 0.04, y: wv.y + wv.h * 0.15, w: wv.w * 0.92, h: wv.h * 0.7 }, 60, 3, D.blue, 1, (_i, x01) => (x01 <= pk ? D.blue : D.faint))
        const px = wv.x + wv.w * (0.04 + 0.92 * pk)
        c.fillStyle = D.red
        c.fillRect(px - 1, wv.y, Math.max(2, e.S * 0.0025), wv.h)
      } else {
        const n = 26
        for (let i = 0; i < n; i += 1) {
          const y = wv.y + wv.h * (0.05 + (0.9 * i) / n)
          const w = wv.w * 0.8 * (0.25 + 0.75 * hashN(i, 5))
          fillRR(c, { x: wv.x + (wv.w - w) / 2, y, w, h: (wv.h / n) * 0.55 }, 3, i / n <= pk ? D.blue : D.faint)
        }
        const py = wv.y + wv.h * (0.05 + 0.9 * pk)
        c.fillStyle = D.red
        c.fillRect(wv.x, py - 1, wv.w, Math.max(2, e.S * 0.0025))
      }
      const tx: Box = T ? { x: card.x + pad, y: wv.y + wv.h + pad, w: card.w - pad * 2, h: card.y + card.h - (wv.y + wv.h + pad) - pad } : { x: wv.x + wv.w + pad, y: card.y + pad * 1.4, w: card.x + card.w - (wv.x + wv.w + pad) - pad, h: card.h - pad * 2.8 }
      const rowH = Math.min(tx.h / lines.length, card.h * 0.17)
      const size = rowH * 0.36
      lines.forEach((ln, i) => {
        const a = 0.4 + i * per
        const k = prog(s.age, a, per * 0.85)
        if (s.age < a) return
        const y = tx.y + rowH * (i + 0.5)
        const cur = s.age < a + per
        if (cur) fillRR(c, { x: tx.x - pad * 0.3, y: y - rowH * 0.42, w: tx.w + pad * 0.3, h: rowH * 0.84 }, e.S * 0.01, soft(D.blue, 0.08))
        const ts = `00:${String(Math.round(i * 2.4)).padStart(2, '0')}`
        txt(c, ts, tx.x, y, size * 0.75, D.sub, { font: 'mono' })
        const shown = typed(ln, k)
        const x0 = tx.x + size * 3.4
        setFont(c, size, 'sans')
        const full = c.measureText(ln).width
        const fit = Math.min(1, (tx.w - size * 3.6) / Math.max(1, full))
        const sz = size * fit
        if (cur && shown.length) {
          setFont(c, sz, 'sansb')
          const head = Array.from(shown).slice(0, -2).join('')
          const hx = x0 + c.measureText(head).width
          const hw = c.measureText(Array.from(shown).slice(-2).join('')).width
          fillRR(c, { x: hx - sz * 0.1, y: y - sz * 0.62, w: hw + sz * 0.2, h: sz * 1.24 }, sz * 0.2, soft(D.yellow, 0.85))
        }
        txt(c, shown, x0, y, sz, cur ? D.ink : D.sub, { font: cur ? 'sansb' : 'sans' })
      })
      const done = s.age > 0.4 + total
      chip(e, card.x + card.w - pad, card.y + pad * 0.75, done ? '转写完成 · 准确率 95%' : `转写中 ${Math.round(pk * 100)}%`, card.h * 0.042, done ? soft(D.green, 0.18) : soft(D.blue, 0.14), done ? D.green : D.blue, 'right')
      c.restore()
    }
  },
  {
    id: 'a04',
    name: '删字就是剪视频（一页逐字稿：选中几句划掉，字一收，下面的视频片段跟着被剪掉；items 是几行字，前面加 - 的是要删的）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, s.note, s.age)
      const T = tall(body)
      const raw = its(s, ['大家好，我是阿明', '-嗯……那个，就是说', '今天聊聊 AI 剪辑', '-然后然后，我们先', '先说一个数字'], 6)
      let del = raw.map((l) => /^[-~]/.test(l))
      if (!del.some(Boolean)) del = raw.map((_, i) => i % 2 === 1)
      const lines = raw.map((l) => l.replace(/^[-~]\s*/, ''))
      const card = fitBox(body, T ? 0.82 : 1.55, 0.98)
      c.save()
      enter(c, card, s.age)
      const inner = windowChrome(e, card, '逐字稿')
      const pad = inner.w * 0.05
      const docH = inner.h * (T ? 0.62 : 0.66)
      const rowH0 = Math.min((docH - pad) / lines.length, inner.h * 0.13)
      const sel = prog(s.age, 1.1, 0.5)
      const strike = prog(s.age, 1.7, 0.5)
      const col = easeInOut(prog(s.age, 2.4, 0.55))
      let y = inner.y + pad * 0.8
      const size = rowH0 * 0.42
      lines.forEach((ln, i) => {
        const isDel = del[i] ?? false
        const rh = isDel ? rowH0 * (1 - col) : rowH0
        const k = fade(s.age, 0.25 + i * 0.12)
        if (rh > 1) {
          c.save()
          c.globalAlpha *= k * (isDel ? 1 - col : 1)
          setFont(c, size, 'sans')
          const w = Math.min(inner.w - pad * 2, c.measureText(ln).width)
          if (isDel && sel > 0) fillRR(c, { x: inner.x + pad - size * 0.15, y: y + rh / 2 - size * 0.7, w: (w + size * 0.3) * sel, h: size * 1.4 }, size * 0.2, soft(D.red, 0.14))
          txt(c, ln, inner.x + pad, y + rh / 2, size, isDel && strike > 0 ? D.sub : D.ink, { maxW: inner.w - pad * 2 })
          if (isDel && strike > 0) {
            c.fillStyle = D.red
            c.fillRect(inner.x + pad, y + rh / 2 - 1, w * strike, Math.max(2, e.S * 0.003))
          }
          c.restore()
        }
        y += rh
      })
      const tr: Box = { x: inner.x + pad, y: inner.y + docH + pad * 0.3, w: inner.w - pad * 2, h: inner.h - docH - pad * 0.9 }
      fillRR(c, tr, e.S * 0.01, D.panel)
      const n = lines.length
      const keep = del.filter((d) => !d).length
      let x = tr.x + tr.w * 0.02
      const unit = (tr.w * 0.96) / n
      lines.forEach((_, i) => {
        const isDel = del[i] ?? false
        const w = isDel ? unit * (1 - col) : unit * (1 + (col * (n - keep)) / Math.max(1, keep) * 0)
        if (w > 1.5) fillRR(c, { x: x + 1.5, y: tr.y + tr.h * 0.2, w: w - 3, h: tr.h * 0.6 }, tr.h * 0.12, isDel ? (strike > 0 ? D.red : soft(D.red, 0.55)) : accent(D, i))
        x += w
      })
      txt(c, '视频片段', tr.x + tr.w * 0.02, tr.y - pad * 0.35, size * 0.62, D.sub, { font: 'sansb' })
      if (col > 0.6) chip(e, inner.x + inner.w - pad, inner.y + pad * 0.6, `删了 ${n - keep} 句 · 片段同步剪掉`, size * 0.62, soft(D.green, 0.18), D.green, 'right', fade(s.age, 2.8))
      c.restore()
    }
  },
  {
    id: 'a05',
    name: 'AI 对话（聊天窗口：你的指令一个字一个字打出来，AI「正在输入」，然后一条条回答；title 是你说的话，items 是 AI 的回答）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const ask = plain(s.title || '帮我梳理这条视频的大纲')
      const ans = its(s, ['开头钩子：先抛一个数字', '分三段：定位、流程、踩坑', '结尾：给一个行动号召'], 5)
      const body = demoHead(e, s.box, '', s.note, s.age)
      const T = tall(body)
      const card = fitBox(body, T ? 0.78 : 1.4, 0.98)
      c.save()
      enter(c, card, s.age)
      const inner = windowChrome(e, card, 'AI 助手')
      const pad = inner.w * 0.05
      const fs = Math.min(inner.h * 0.052, inner.w * 0.042)
      const tk = prog(s.age, 0.35, Math.max(0.6, Array.from(ask).length * 0.05))
      const send = 0.45 + Math.max(0.6, Array.from(ask).length * 0.05)
      // 输入框
      const ib: Box = { x: inner.x + pad, y: inner.y + inner.h - pad - fs * 2.3, w: inner.w - pad * 2, h: fs * 2.3 }
      fillRR(c, ib, ib.h / 2, D.panel)
      const inText = s.age < send ? typed(ask, tk) : ''
      txt(c, inText || (s.age < send ? '' : '继续问点什么…'), ib.x + fs, ib.y + ib.h / 2, fs, inText ? D.ink : D.sub, { maxW: ib.w - fs * 3.5 })
      iconTile(e, 'export', ib.x + ib.w - ib.h * 0.55, ib.y + ib.h / 2, ib.h * 0.72, D.blue, '#fff', 1)
      // 用户气泡
      let y = inner.y + pad
      if (s.age >= send) {
        const k = easeBack(prog(s.age, send, 0.35), 1.3)
        setFont(c, fs, 'sans')
        const w = Math.min(inner.w * 0.7, c.measureText(ask).width + fs * 1.6)
        const bb: Box = { x: inner.x + inner.w - pad - w, y, w, h: fs * 2.1 }
        c.save()
        c.globalAlpha *= clamp01(k)
        fillRR(c, bb, fs * 0.8, D.blue)
        txt(c, ask, bb.x + fs * 0.8, bb.y + bb.h / 2, fs, '#fff', { maxW: w - fs * 1.6 })
        c.restore()
        y += bb.h + fs * 0.9
      }
      // AI 回答
      const think = send + 0.4
      const ansAt = think + 0.7
      if (s.age >= think) {
        iconTile(e, 'spark', inner.x + pad + fs * 0.9, y + fs * 0.95, fs * 1.8, D.purple, '#fff', pop(s.age, think, 0.3))
        const ax = inner.x + pad + fs * 2.3
        if (s.age < ansAt) {
          fillRR(c, { x: ax, y, w: fs * 4, h: fs * 1.9 }, fs * 0.8, D.panel)
          for (let i = 0; i < 3; i += 1) {
            c.fillStyle = D.sub
            c.beginPath()
            c.arc(ax + fs * (1.1 + i * 0.9), y + fs * 0.95 - Math.max(0, Math.sin(s.age * 9 - i)) * fs * 0.25, fs * 0.2, 0, Math.PI * 2)
            c.fill()
          }
        } else {
          const lh = fs * 1.75
          const shown = ans.filter((_, i) => s.age >= ansAt + i * 0.45)
          const bh = Math.min(ib.y - y - fs, lh * shown.length + fs * 1.1)
          const bw = inner.w - pad * 2 - fs * 2.3
          fillRR(c, { x: ax, y, w: bw, h: Math.max(fs * 1.9, bh) }, fs * 0.8, D.panel)
          shown.forEach((a, i) => {
            const k = fade(s.age, ansAt + i * 0.45, 0.3)
            const ly = y + fs * 0.55 + lh * (i + 0.5)
            if (ly > ib.y - fs) return
            c.fillStyle = accent(D, i)
            c.beginPath()
            c.arc(ax + fs * 0.9, ly, fs * 0.22, 0, Math.PI * 2)
            c.fill()
            txt(c, typed(a, prog(s.age, ansAt + i * 0.45, 0.4)), ax + fs * 1.5, ly, fs, D.ink, { maxW: bw - fs * 2.2, alpha: k })
          })
        }
      }
      c.restore()
    }
  },
  {
    id: 'a06',
    name: '大纲生成（AI 从一个主题长出结构树：中间的主题卡亮一下，分支一条条画出去，每个分支一张卡；title 是主题，items 是分支）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, '', s.note, s.age)
      const T = tall(body)
      const root = plain(s.title || '视频大纲')
      const kids = its(s, ['开头钩子', '分几个段落', '每段的观点', '结尾号召'], 6)
      const n = kids.length
      const u = Math.min(body.w, body.h)
      const rw = T ? body.w * 0.5 : body.w * 0.28
      const rh = u * 0.16
      const rb: Box = T ? { x: body.x + (body.w - rw) / 2, y: body.y + body.h * 0.04, w: rw, h: rh } : { x: body.x + body.w * 0.02, y: body.y + (body.h - rh) / 2, w: rw, h: rh }
      c.save()
      enter(c, body, s.age, 0.35)
      const glow = 0.5 + 0.5 * Math.sin(s.age * 6)
      const gen = s.age > 0.4 && s.age < 1.2
      uiCard(e, rb, { r: rh * 0.25, fill: D.blue, depth: 1.4 })
      txt(c, root, rb.x + rb.w / 2, rb.y + rb.h / 2, rh * 0.32, '#fff', { font: 'sansb', align: 'center', maxW: rb.w * 0.84 })
      chip(e, rb.x + rb.w / 2, rb.y - rh * 0.32, gen ? 'AI 生成中…' : 'AI 生成', rh * 0.16, gen ? soft(D.purple, 0.2 + glow * 0.2) : soft(D.purple, 0.16), D.purple, 'center', fade(s.age, 0.3))
      kids.forEach((kd, i) => {
        const at = 1.0 + i * 0.32
        const k = prog(s.age, at, 0.5)
        if (k <= 0) return
        let kb: Box
        if (T) {
          const cols = n > 3 ? 2 : 1
          const rows = Math.ceil(n / cols)
          const cw = cols === 2 ? body.w * 0.44 : body.w * 0.62
          const ch = Math.min(u * 0.13, (body.h * 0.7) / rows - u * 0.03)
          const col = i % cols
          const row = Math.floor(i / cols)
          kb = { x: cols === 2 ? body.x + body.w * (0.04 + col * 0.52) : body.x + (body.w - cw) / 2, y: body.y + body.h * 0.3 + row * (ch + u * 0.04), w: cw, h: ch }
        } else {
          const ch = Math.min(u * 0.14, (body.h * 0.92) / n - u * 0.025)
          const gap = (body.h - ch * n) / (n + 1)
          kb = { x: body.x + body.w * 0.5, y: body.y + gap + i * (ch + gap), w: body.w * 0.48, h: ch }
        }
        const sx = T ? rb.x + rb.w / 2 : rb.x + rb.w
        const sy = T ? rb.y + rb.h : rb.y + rb.h / 2
        const ex = T ? kb.x + kb.w / 2 : kb.x
        const ey = T ? kb.y : kb.y + kb.h / 2
        const lk = easeOut(clamp01(k * 1.6))
        c.save()
        c.strokeStyle = soft(accent(D, i), 0.8)
        c.lineWidth = Math.max(2, e.S * 0.003)
        c.beginPath()
        const steps = 24
        for (let j = 0; j <= steps * lk; j += 1) {
          const u2 = j / steps
          const px = T ? lerp(sx, ex, u2) : lerp(sx, ex, u2)
          const py = T ? lerp(sy, ey, easeInOut(u2)) : lerp(sy, ey, easeInOut(u2))
          if (j === 0) c.moveTo(px, py)
          else c.lineTo(px, py)
        }
        c.stroke()
        c.restore()
        const ck = easeBack(prog(s.age, at + 0.2, 0.4), 1.4)
        if (ck <= 0) return
        c.save()
        c.translate(kb.x + kb.w / 2, kb.y + kb.h / 2)
        c.scale(ck, ck)
        c.translate(-(kb.x + kb.w / 2), -(kb.y + kb.h / 2))
        uiCard(e, kb, { r: kb.h * 0.22 })
        const badge = kb.h * 0.56
        fillRR(c, { x: kb.x + kb.h * 0.22, y: kb.y + (kb.h - badge) / 2, w: badge, h: badge }, badge * 0.3, soft(accent(D, i), 0.18))
        txt(c, String(i + 1), kb.x + kb.h * 0.22 + badge / 2, kb.y + kb.h / 2, badge * 0.52, accent(D, i), { font: 'sansb', align: 'center' })
        txt(c, kd, kb.x + kb.h * 0.22 + badge * 1.35, kb.y + kb.h / 2, kb.h * 0.32, D.ink, { font: 'sansb', maxW: kb.w - badge * 1.9 - kb.h * 0.3 })
        c.restore()
      })
      c.restore()
    }
  },
  {
    id: 'a07',
    name: '字幕生成（一块视频画面，字幕一句句跟着出来；下面的字幕轨一格格铺满；items 是几句字幕，note 写规则）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, '', s.age)
      const T = tall(body)
      const subs = its(s, ['先说一个数字', '一条十分钟的口播', '以前要三个小时', '现在稳定在四十分钟'], 5)
      const card = fitBox(body, T ? 0.8 : 1.5, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.04
      const fr: Box = fitBox({ x: card.x + pad, y: card.y + pad, w: card.w - pad * 2, h: card.h * 0.66 }, T ? 9 / 12 : 16 / 9, 1)
      scene(c, fr, 210, s.age, s.picts[0] ?? null)
      const per = Math.max(0.9, (s.life - 0.8) / subs.length)
      const cur = clamp(Math.floor((s.age - 0.6) / per), -1, subs.length - 1)
      if (cur >= 0) {
        const line = subs[cur] as string
        const k = fade(s.age, 0.6 + cur * per, 0.2)
        const fs = Math.min(fr.h * 0.075, fr.w * 0.055)
        setFont(c, fs, 'sansb')
        const w = c.measureText(line).width + fs
        c.save()
        c.globalAlpha *= k
        fillRR(c, { x: fr.x + (fr.w - w) / 2, y: fr.y + fr.h * 0.84 - fs * 0.75, w, h: fs * 1.5 }, fs * 0.3, 'rgba(0,0,0,0.55)')
        txt(c, line, fr.x + fr.w / 2, fr.y + fr.h * 0.84, fs, '#fff', { font: 'sansb', align: 'center', maxW: fr.w * 0.9 })
        c.restore()
      }
      const tr: Box = { x: card.x + pad, y: fr.y + fr.h + pad * 0.9, w: card.w - pad * 2, h: card.y + card.h - (fr.y + fr.h + pad * 0.9) - pad * 2.2 }
      fillRR(c, tr, e.S * 0.008, D.panel)
      icon(c, 'text', tr.x + tr.h * 0.5, tr.y + tr.h / 2, tr.h * 0.5, D.sub)
      const segW = (tr.w - tr.h * 1.2) / subs.length
      subs.forEach((_, i) => {
        const k = easeOut(prog(s.age, 0.3 + i * 0.2, 0.3))
        if (k <= 0) return
        fillRR(c, { x: tr.x + tr.h * 1.1 + i * segW + 2, y: tr.y + tr.h * 0.2, w: (segW - 4) * k, h: tr.h * 0.6 }, tr.h * 0.14, i === cur ? D.blue : soft(D.blue, 0.35))
      })
      chip(e, card.x + pad, card.y + card.h - pad * 1.05, s.note || '自动断句 · 一行不超过 12 个字', Math.max(e.S * 0.014, card.h * 0.035), soft(D.green, 0.16), D.green, 'left', fade(s.age, 1))
      c.restore()
    }
  },
  {
    id: 'a08',
    name: '素材匹配（左边是一句原话、关键词高亮，右边素材库一格格扫过去，挑中的那张飞进 B-roll 轨；title 是原话，note 是关键词，items 是素材名）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const T = tall(s.box)
      const sent = plain(s.title || '剪辑从听觉的活变成了阅读的活')
      const key = plain(s.note || Array.from(sent).slice(-4).join(''))
      const names = its(s, ['访谈', '键盘', '时间线', '字幕', '咖啡', '屏幕'], 6)
      const b = s.box
      c.save()
      enter(c, b, s.age, 0.4)
      const sb: Box = T ? { x: b.x, y: b.y, w: b.w, h: b.h * 0.22 } : { x: b.x, y: b.y + b.h * 0.12, w: b.w * 0.34, h: b.h * 0.5 }
      uiCard(e, sb)
      const fs = Math.min(sb.h * (T ? 0.22 : 0.14), sb.w * 0.095)
      txt(c, '原话', sb.x + fs, sb.y + fs * 1.2, fs * 0.65, D.sub, { font: 'sansb' })
      // 原话折两行，关键词高亮
      const chars = Array.from(sent)
      const per = Math.max(4, Math.floor((sb.w - fs * 2) / fs))
      const rows = [chars.slice(0, per).join(''), chars.slice(per, per * 2).join('')].filter(Boolean)
      rows.forEach((r, i) => {
        const y = sb.y + fs * (2.6 + i * 1.5)
        const ki = r.indexOf(key)
        if (ki >= 0 && s.age > 0.6) {
          setFont(c, fs, 'sansb')
          const x0 = sb.x + fs + c.measureText(r.slice(0, ki)).width
          const kw = c.measureText(key).width
          fillRR(c, { x: x0 - fs * 0.1, y: y - fs * 0.65, w: (kw + fs * 0.2) * easeOut(prog(s.age, 0.6, 0.4)), h: fs * 1.3 }, fs * 0.2, soft(D.yellow, 0.9))
        }
        txt(c, r, sb.x + fs, y, fs, D.ink, { font: 'sansb', maxW: sb.w - fs * 2 })
      })
      const gb: Box = T ? { x: b.x, y: b.y + b.h * 0.27, w: b.w, h: b.h * 0.5 } : { x: b.x + b.w * 0.39, y: b.y, w: b.w * 0.61, h: b.h * 0.72 }
      uiCard(e, gb)
      const gp = gb.w * 0.04
      txt(c, '素材库', gb.x + gp, gb.y + gp * 0.9, Math.min(gb.h * 0.05, e.S * 0.024), D.sub, { font: 'sansb' })
      const cols = 3
      const tw = (gb.w - gp * (cols + 1)) / cols
      const th = Math.min(tw * 0.62, (gb.h - gp * 4) / 2)
      const pick = 4 % names.length
      const scan = prog(s.age, 1.0, 1.2)
      const tiles: Box[] = []
      names.slice(0, 6).forEach((nm, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const tb: Box = { x: gb.x + gp + col * (tw + gp), y: gb.y + gp * 2 + row * (th + gp * 1.6), w: tw, h: th }
        tiles.push(tb)
        const k = pop(s.age, 0.2 + i * 0.07, 0.4)
        c.save()
        c.globalAlpha *= clamp01(k)
        scene(c, tb, hueOf(i + 1), s.age, s.picts[i] ?? null)
        txt(c, nm, tb.x, tb.y + tb.h + gp * 0.55, th * 0.13, D.sub, { maxW: tw })
        const lit = scan > (i + 0.5) / 6 && scan < (i + 1.5) / 6
        if (lit || (i === pick && scan >= 1)) strokeRR(c, inset2(tb, -3), tb.h * 0.06, D.blue, Math.max(2, e.S * 0.004))
        c.restore()
      })
      const pt = tiles[pick]
      const tr: Box = T ? { x: b.x, y: b.y + b.h * 0.82, w: b.w, h: b.h * 0.14 } : { x: b.x, y: b.y + b.h * 0.8, w: b.w, h: b.h * 0.17 }
      fillRR(c, tr, e.S * 0.01, D.panel)
      txt(c, 'B-roll 轨', tr.x + tr.h * 0.3, tr.y + tr.h / 2, tr.h * 0.24, D.sub, { font: 'sansb' })
      const slot: Box = { x: tr.x + tr.w * 0.42, y: tr.y + tr.h * 0.14, w: tr.w * 0.24, h: tr.h * 0.72 }
      strokeRR(c, slot, slot.h * 0.15, D.faint, Math.max(1.5, e.S * 0.002))
      if (pt && scan >= 1) {
        checkDot(c, pt.x + pt.w - pt.h * 0.14, pt.y + pt.h * 0.16, pt.h * 0.12, D.blue, prog(s.age, 2.2, 0.4))
        const fk = easeInOut(prog(s.age, 2.6, 0.7))
        if (fk > 0) {
          const fb: Box = { x: lerp(pt.x, slot.x, fk), y: lerp(pt.y, slot.y, fk) - Math.sin(fk * Math.PI) * b.h * 0.06, w: lerp(pt.w, slot.w, fk), h: lerp(pt.h, slot.h, fk) }
          uiCard(e, fb, { r: fb.h * 0.1, depth: 1.2 })
          scene(c, fb, hueOf(pick + 1), s.age, s.picts[pick] ?? null)
        }
      }
      c.restore()
    }
  },
  {
    id: 'a09',
    name: '导出进度（导出窗口：进度条走到 100%，几个步骤依次打勾，最后一个大对勾「导出完成」；title 是文件名，items 是步骤，note 是参数）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, '', '', s.age)
      const steps = its(s, ['渲染画面', '混合声音', '封装成片'], 5)
      const card = fitBox(body, tall(body) ? 0.85 : 1.3, 0.92)
      c.save()
      enter(c, card, s.age)
      const inner = windowChrome(e, card, '导出')
      const pad = inner.w * 0.07
      const fs = Math.min(inner.h * 0.075, inner.w * 0.06)
      iconTile(e, 'film', inner.x + pad + fs * 1.1, inner.y + pad + fs * 1.1, fs * 2.2, D.blue, '#fff', 1)
      txt(c, plain(s.title || '成片-便利签.mp4'), inner.x + pad + fs * 2.7, inner.y + pad + fs * 0.65, fs, D.ink, { font: 'sansb', maxW: inner.w - pad * 2 - fs * 3 })
      txt(c, plain(s.note || '1920×1080 · 30fps · H.264'), inner.x + pad + fs * 2.7, inner.y + pad + fs * 1.75, fs * 0.7, D.sub, { maxW: inner.w - pad * 2 - fs * 3 })
      const pk = easeInOut(prog(s.age, 0.5, Math.max(2, Math.min(4, s.life * 0.55))))
      const pb: Box = { x: inner.x + pad, y: inner.y + pad + fs * 3.6, w: inner.w - pad * 2, h: fs * 0.55 }
      bar(c, pb, pk, D.blue, D.panel)
      txt(c, `${Math.round(pk * 100)}%`, pb.x + pb.w, pb.y - fs * 0.6, fs * 0.8, D.blue, { font: 'sansb', align: 'right' })
      const rowH = Math.min(fs * 1.9, (inner.y + inner.h - pb.y - pad * 1.2) / steps.length)
      steps.forEach((st, i) => {
        const at = (i + 1) / steps.length - 0.02
        const y = pb.y + fs * 1.8 + rowH * (i + 0.5)
        const done = pk >= at
        if (done) checkDot(c, inner.x + pad + fs * 0.5, y, fs * 0.5, D.green, prog(pk, at, 0.08))
        else {
          c.strokeStyle = D.faint
          c.lineWidth = Math.max(1.5, e.S * 0.002)
          c.beginPath()
          c.arc(inner.x + pad + fs * 0.5, y, fs * 0.45, 0, Math.PI * 2)
          c.stroke()
        }
        txt(c, st, inner.x + pad + fs * 1.4, y, fs * 0.85, done ? D.ink : D.sub, { maxW: inner.w - pad * 2 - fs * 2 })
      })
      if (pk >= 1) {
        const k = prog(s.age, 0.5 + Math.max(2, Math.min(4, s.life * 0.55)), 0.5)
        c.save()
        c.globalAlpha *= clamp01(k * 2)
        fillRR(c, inner, 0, soft(D.dark ? '#263042' : '#ffffff', 0.9))
        const r = Math.min(inner.w, inner.h) * 0.14
        checkDot(c, inner.x + inner.w / 2, inner.y + inner.h * 0.42, r, D.green, k)
        txt(c, '导出完成', inner.x + inner.w / 2, inner.y + inner.h * 0.42 + r * 1.7, fs * 1.2, D.ink, { font: 'sansb', align: 'center' })
        c.restore()
      }
      c.restore()
    }
  },
  {
    id: 'a10',
    name: '用时对比（两三条横条按真实长短长出来，后面的数字跟着跳，最后一个「省下多少」；items 写「以前=3小时」「现在=40分钟」）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, '', s.age)
      const rows = its(s, ['以前=3小时', '现在=40分钟'], 4).map(kv)
      const mins = rows.map(([, v]) => Math.max(0.1, minutesOf(v)))
      const mx = Math.max(...mins)
      const card = fitBox(body, tall(body) ? 1.0 : 2.0, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.05
      const n = rows.length
      const rowH = (card.h - pad * 2.6) / n
      const labW = card.w * 0.2
      // 条后面的数字要整个落在卡片里：先量最宽的那个，条的最大长度让出它的位置（以前只留 22%，两行时字大，「30分钟」伸出卡片）
      setFont(c, rowH * 0.26, 'sansb')
      const valW = Math.max(...rows.map(([, v]) => c.measureText(String(v)).width))
      rows.forEach(([lab, val], i) => {
        const y = card.y + pad + rowH * (i + 0.5)
        const at = 0.3 + i * 0.5
        const k = easeOut(prog(s.age, at, 1.0))
        const last = i === n - 1
        const col = last ? D.green : i === 0 ? D.red : D.orange
        iconTile(e, 'clock', card.x + pad + rowH * 0.22, y, rowH * 0.42, soft(col, 0.18), col, pop(s.age, at - 0.1))
        txt(c, lab, card.x + pad + rowH * 0.5, y, rowH * 0.2, D.ink, { font: 'sansb', maxW: labW })
        const bx = card.x + pad + rowH * 0.5 + labW
        const room = card.x + card.w - pad - bx
        const bw = Math.max(room * 0.3, Math.min(room * 0.78, room - valW - rowH * 0.2))
        const w = Math.max(rowH * 0.36, bw * ((mins[i] as number) / mx) * k)
        fillRR(c, { x: bx, y: y - rowH * 0.18, w, h: rowH * 0.36 }, rowH * 0.12, col)
        txt(c, countUp(val, k), bx + w + rowH * 0.15, y, rowH * 0.26, col, { font: 'sansb' })
      })
      if (n >= 2) {
        const a = mins[0] as number
        const z = mins[n - 1] as number
        const saved = a > z ? Math.round((1 - z / a) * 100) : 0
        const k = fade(s.age, 0.3 + n * 0.5 + 0.6)
        if (saved > 0) chip(e, card.x + card.w - pad, card.y + card.h - pad * 1.2, s.note || `省下 ${saved}% 的时间`, Math.max(e.S * 0.016, card.h * 0.045), soft(D.green, 0.18), D.green, 'right', k)
      }
      c.restore()
    }
  },
  {
    id: 'a11',
    name: '数据卡片（两到四张指标卡：大数字往上跳，下面一条小折线画出来；items 写「名字=数值」）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, s.note, s.age)
      const rows = its(s, ['转写准确率=95%', '粗剪省时=70%', '单条用时=40分钟'], 4).map(kv)
      const n = rows.length
      const T = tall(body)
      // 接近方形的框（3:4 / 竖屏的舞台）里四张排一行会又小又扁、下面空一大块：排成两行两列
      const cols = T ? (n > 2 ? 2 : 1) : n > 3 && body.w < body.h * 1.8 ? 2 : n
      const rowsN = Math.ceil(n / cols)
      const gap = Math.min(body.w, body.h) * 0.04
      const cw = (body.w - gap * (cols - 1)) / cols
      const ch = Math.min(cw * 0.82, (body.h - gap * (rowsN - 1)) / rowsN)
      const top = body.y + (body.h - (ch * rowsN + gap * (rowsN - 1))) / 2
      c.save()
      rows.forEach(([lab, val], i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const cb: Box = { x: body.x + col * (cw + gap), y: top + row * (ch + gap), w: cw, h: ch }
        const at = 0.15 + i * 0.18
        const k = easeOut(prog(s.age, at, 0.5))
        if (k <= 0) return
        c.save()
        c.globalAlpha *= k
        c.translate(0, (1 - k) * ch * 0.08)
        uiCard(e, cb)
        const p = cb.w * 0.09
        const ac = accent(D, i)
        c.fillStyle = ac
        c.beginPath()
        c.arc(cb.x + p + ch * 0.03, cb.y + p + ch * 0.05, ch * 0.03, 0, Math.PI * 2)
        c.fill()
        txt(c, lab, cb.x + p + ch * 0.09, cb.y + p + ch * 0.05, ch * 0.075, D.sub, { font: 'sansb', maxW: cb.w - p * 2 - ch * 0.1 })
        const nk = easeOut(prog(s.age, at + 0.2, 1.1))
        txt(c, countUp(val || lab, nk), cb.x + p, cb.y + ch * 0.47, ch * 0.24, D.ink, { font: 'sansb', maxW: cb.w - p * 2 })
        const sp: Box = { x: cb.x + p, y: cb.y + ch * 0.66, w: cb.w - p * 2, h: ch * 0.22 }
        const lk = easeInOut(prog(s.age, at + 0.4, 1.0))
        c.strokeStyle = ac
        c.lineWidth = Math.max(2, e.S * 0.003)
        c.lineJoin = 'round'
        c.beginPath()
        const m = 12
        for (let j = 0; j <= m * lk; j += 1) {
          const u = j / m
          const yv = sp.y + sp.h * (1 - (0.15 + 0.7 * u * (0.7 + 0.3 * Math.sin(j * 1.3 + i))))
          if (j === 0) c.moveTo(sp.x + sp.w * u, yv)
          else c.lineTo(sp.x + sp.w * u, yv)
        }
        c.stroke()
        c.restore()
      })
      c.restore()
    }
  },
  {
    id: 'a12',
    name: '流水线（几道工序排成一条线，一个文件卡片沿线走过，走到哪一站那站就亮起来打勾；横屏横着排、竖屏竖着排；items 是工序）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, s.note, s.age)
      const st = its(s, ['转写', '粗剪', '结构', '包装', '精修'], 6)
      const n = st.length
      const T = tall(body)
      const u = Math.min(body.w, body.h)
      const node = Math.min(u * 0.2, (T ? body.h : body.w) / (n * 1.45))
      const pts: Array<[number, number]> = st.map((_, i) => (T ? [body.x + body.w * 0.3, body.y + node * 0.7 + (i * (body.h - node * 1.4)) / Math.max(1, n - 1)] : [body.x + node * 0.6 + (i * (body.w - node * 1.2)) / Math.max(1, n - 1), body.y + body.h * 0.45]))
      const travel = clamp01((s.age - 0.6) / Math.max(1.6, Math.min(s.life - 1.2, n * 0.7)))
      c.save()
      enter(c, body, s.age, 0.35)
      const first = pts[0] as [number, number]
      const lastP = pts[n - 1] as [number, number]
      c.strokeStyle = D.faint
      c.lineWidth = node * 0.08
      c.lineCap = 'round'
      c.beginPath()
      c.moveTo(first[0], first[1])
      c.lineTo(lastP[0], lastP[1])
      c.stroke()
      const [hx, hy] = along(pts, travel)
      c.strokeStyle = D.blue
      c.beginPath()
      c.moveTo(first[0], first[1])
      c.lineTo(hx, hy)
      c.stroke()
      pts.forEach(([x, y], i) => {
        const reached = travel >= i / Math.max(1, n - 1) - 1e-3
        const k = pop(s.age, 0.15 + i * 0.1)
        const ac = accent(D, i)
        c.save()
        c.translate(x, y)
        c.scale(clamp01(k), clamp01(k))
        c.translate(-x, -y)
        uiCard(e, { x: x - node / 2, y: y - node / 2, w: node, h: node }, { r: node * 0.26, fill: reached ? ac : D.card })
        icon(c, iconOf(i), x, y, node * 0.46, reached ? '#fff' : D.sub)
        c.restore()
        const lx = T ? x + node * 0.8 : x
        const ly = T ? y : y + node * 0.95
        txt(c, st[i] as string, lx, ly, node * 0.28, reached ? e.pal.ink : e.pal.soft, { font: 'sansb', align: T ? 'left' : 'center', maxW: T ? body.w * 0.6 : node * 1.6 })
        if (reached && i > 0) checkDot(c, x + node * 0.42, y - node * 0.42, node * 0.15, D.green, prog(travel, i / Math.max(1, n - 1), 0.12))
      })
      const cardW = node * 0.62
      const cardH = node * 0.78
      const bob = Math.sin(s.age * 6) * node * 0.03
      const ox = T ? -node * 0.95 : 0
      const oy = T ? 0 : -node * 1.05
      uiCard(e, { x: hx + ox - cardW / 2, y: hy + oy - cardH / 2 + bob, w: cardW, h: cardH }, { r: cardW * 0.14, depth: 1.5 })
      icon(c, travel >= 1 ? 'film' : 'doc', hx + ox, hy + oy + bob, cardW * 0.55, travel >= 1 ? D.green : D.blue)
      c.restore()
    }
  },
  {
    id: 'a13',
    name: '自动打勾（一张清单，鼠标挨个点过去，每点一下打一个勾；items 是清单条目）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, s.note, s.age)
      const list = its(s, ['重复的句子', '明显的口误', '过长的停顿', '口头禅'], 6)
      const n = list.length
      const card = fitBox(body, tall(body) ? 0.9 : 1.5, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.06
      const rowH = (card.h - pad * 2) / n
      const fs = Math.min(rowH * 0.36, card.w * 0.05)
      const per = 0.55
      const box = (i: number): [number, number] => [card.x + pad + fs * 0.7, card.y + pad + rowH * (i + 0.5)]
      list.forEach((it, i) => {
        const [bx, by] = box(i)
        const at = 0.9 + i * per
        const done = s.age >= at
        if (i) {
          c.fillStyle = D.line
          c.fillRect(card.x + pad, card.y + pad + rowH * i, card.w - pad * 2, 1)
        }
        if (done) checkDot(c, bx, by, fs * 0.62, D.green, prog(s.age, at, 0.3))
        else {
          c.strokeStyle = D.faint
          c.lineWidth = Math.max(1.5, e.S * 0.0025)
          rrPath(c, { x: bx - fs * 0.55, y: by - fs * 0.55, w: fs * 1.1, h: fs * 1.1 }, fs * 0.25)
          c.stroke()
        }
        txt(c, it, bx + fs * 1.3, by, fs, done ? D.ink : D.sub, { font: done ? 'sansb' : 'sans', maxW: card.w - pad * 2 - fs * 2.2 })
      })
      const idx = clamp(Math.floor((s.age - 0.5) / per), 0, n - 1)
      const pts: Array<[number, number]> = [[card.x + card.w * 0.85, card.y + card.h * 0.9], ...list.map((_, i) => box(i))]
      const k = clamp01((s.age - 0.4) / (per * n + 0.5))
      const [cx, cy] = s.age < 0.4 ? (pts[0] as [number, number]) : along(pts, k)
      const ck = ((s.age - 0.9) % per) / per
      cursor(e, cx + fs * 0.1, cy + fs * 0.1, s.age > 0.9 && ck < 0.2 ? 1 : 0)
      if (s.age > 0.9 && idx < n) ripple(e, cx, cy, clamp01(ck * 2.2))
      c.restore()
    }
  },
  {
    id: 'a14',
    name: '一键操作（左边几个开关依次打开，鼠标点大按钮，转一圈，右边弹出结果卡；title 是按钮上的字，items 是开关 / 选项，note 是结果）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, '', '', s.age)
      const T = tall(body)
      const opts = its(s, ['自动删口误', '自动加字幕', '按风格包装'], 4)
      const card = fitBox(body, T ? 0.8 : 1.6, 0.98)
      c.save()
      enter(c, card, s.age)
      const inner = windowChrome(e, card, '剪辑高手 9527')
      const pad = inner.w * 0.05
      const left: Box = T ? { x: inner.x + pad, y: inner.y + pad, w: inner.w - pad * 2, h: inner.h * 0.5 } : { x: inner.x + pad, y: inner.y + pad, w: inner.w * 0.48, h: inner.h - pad * 2 }
      const fs = Math.min((left.h / (opts.length + 2.4)) * 0.55, left.w * 0.085)
      opts.forEach((o, i) => {
        const y = left.y + fs * 1.6 * (i + 0.6)
        const on = easeInOut(prog(s.age, 0.4 + i * 0.3, 0.25))
        txt(c, o, left.x, y, fs, D.ink, { maxW: left.w - fs * 3.2 })
        const sw: Box = { x: left.x + left.w - fs * 2.4, y: y - fs * 0.6, w: fs * 2.2, h: fs * 1.2 }
        fillRR(c, sw, sw.h / 2, on > 0.5 ? D.green : D.faint)
        c.fillStyle = '#fff'
        c.beginPath()
        c.arc(sw.x + sw.h / 2 + (sw.w - sw.h) * on, sw.y + sw.h / 2, sw.h * 0.4, 0, Math.PI * 2)
        c.fill()
      })
      const btn: Box = { x: left.x, y: left.y + left.h - fs * 2.6, w: left.w, h: fs * 2.4 }
      const clickAt = 0.5 + opts.length * 0.3 + 0.5
      const press = s.age > clickAt && s.age < clickAt + 0.18 ? 1 : 0
      const busy = s.age > clickAt && s.age < clickAt + 1.0
      uiCard(e, { x: btn.x, y: btn.y + press * 2, w: btn.w, h: btn.h }, { r: btn.h * 0.3, fill: D.blue, depth: press ? 0.4 : 1 })
      if (busy) {
        c.strokeStyle = '#fff'
        c.lineWidth = btn.h * 0.08
        c.beginPath()
        c.arc(btn.x + btn.w / 2, btn.y + btn.h / 2, btn.h * 0.25, s.age * 8, s.age * 8 + Math.PI * 1.4)
        c.stroke()
      } else txt(c, plain(s.title || '一键成片'), btn.x + btn.w / 2, btn.y + btn.h / 2 + press * 2, fs * 1.05, '#fff', { font: 'sansb', align: 'center', maxW: btn.w * 0.85 })
      const start: [number, number] = [inner.x + inner.w * 0.9, inner.y + inner.h * 0.15]
      const target: [number, number] = [btn.x + btn.w * 0.6, btn.y + btn.h * 0.55]
      const mk = easeInOut(prog(s.age, clickAt - 0.7, 0.65))
      cursor(e, lerp(start[0], target[0], mk), lerp(start[1], target[1], mk), press)
      ripple(e, target[0], target[1], prog(s.age, clickAt, 0.5), 'rgba(255,255,255,0.95)')
      const right: Box = T ? { x: inner.x + pad, y: inner.y + inner.h * 0.58, w: inner.w - pad * 2, h: inner.h * 0.38 } : { x: inner.x + inner.w * 0.58, y: inner.y + pad, w: inner.w * 0.37, h: inner.h - pad * 2 }
      const rk = easeBack(prog(s.age, clickAt + 1.0, 0.45), 1.3)
      if (rk > 0) {
        c.save()
        c.globalAlpha *= clamp01(rk)
        const rb = fitBox(right, 1.0, 0.95)
        uiCard(e, rb, { depth: 1.4 })
        const sc: Box = { x: rb.x + rb.w * 0.08, y: rb.y + rb.w * 0.08, w: rb.w * 0.84, h: rb.h * 0.56 }
        scene(c, sc, 30, s.age, s.picts[0] ?? null)
        checkDot(c, rb.x + rb.w * 0.2, rb.y + rb.h * 0.8, rb.w * 0.08, D.green, prog(s.age, clickAt + 1.2, 0.4))
        txt(c, plain(s.note || '成片已生成'), rb.x + rb.w * 0.33, rb.y + rb.h * 0.8, rb.w * 0.075, D.ink, { font: 'sansb', maxW: rb.w * 0.62 })
        c.restore()
      }
      c.restore()
    }
  },
  {
    id: 'a15',
    name: '搜索（搜索框里打字，下面一条条结果滑出来，鼠标停在第一条上；title 是搜索词，items 是结果）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, '', s.note, s.age)
      const q = plain(s.title || '口播 剪辑 风格')
      const res = its(s, ['便利签 · 纸面手账风', '规整律动 · 动感口播', '干货笔记 · 知识口播'], 5)
      const card = fitBox(body, tall(body) ? 0.85 : 1.45, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.06
      const fs = Math.min(card.h * 0.055, card.w * 0.045)
      const sb: Box = { x: card.x + pad, y: card.y + pad, w: card.w - pad * 2, h: fs * 2.4 }
      fillRR(c, sb, sb.h / 2, D.panel)
      icon(c, 'search', sb.x + sb.h * 0.55, sb.y + sb.h / 2, sb.h * 0.42, D.sub)
      const tq = typed(q, prog(s.age, 0.3, 0.9))
      txt(c, tq, sb.x + sb.h, sb.y + sb.h / 2, fs, D.ink, { maxW: sb.w - sb.h * 1.4 })
      const rowH = Math.min(fs * 3, (card.y + card.h - sb.y - sb.h - pad * 1.3) / res.length)
      res.forEach((r, i) => {
        const k = easeOut(prog(s.age, 1.3 + i * 0.15, 0.4))
        if (k <= 0) return
        const y = sb.y + sb.h + pad * 0.6 + rowH * i
        const rb: Box = { x: card.x + pad, y: y + (1 - k) * -rowH * 0.3, w: card.w - pad * 2, h: rowH * 0.86 }
        c.save()
        c.globalAlpha *= k
        if (i === 0 && s.age > 2.1) fillRR(c, rb, rb.h * 0.2, soft(D.blue, 0.1))
        const th: Box = { x: rb.x + rb.h * 0.15, y: rb.y + rb.h * 0.15, w: rb.h * 1.2, h: rb.h * 0.7 }
        scene(c, th, hueOf(i + 2), s.age, s.picts[i] ?? null)
        const [a, b2] = kv(r.replace('·', '='))
        txt(c, a, th.x + th.w + rb.h * 0.3, rb.y + rb.h * (b2 ? 0.36 : 0.5), fs, D.ink, { font: 'sansb', maxW: rb.w - th.w - rb.h })
        if (b2) txt(c, b2, th.x + th.w + rb.h * 0.3, rb.y + rb.h * 0.68, fs * 0.75, D.sub, { maxW: rb.w - th.w - rb.h })
        c.restore()
      })
      const cy = sb.y + sb.h + pad * 0.6 + rowH * 0.45
      const mk = easeInOut(prog(s.age, 1.8, 0.6))
      cursor(e, lerp(card.x + card.w * 0.9, card.x + card.w * 0.55, mk), lerp(card.y + card.h * 0.9, cy, mk))
      c.restore()
    }
  },
  {
    id: 'a16',
    name: '前后对比滑块（同一个画面，左边是剪辑前（灰、没字幕），右边是剪辑后（调色、字幕、关键词），中间滑块来回拉；note 写「剪辑前/剪辑后」）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, '', s.age)
      const [la, lb] = (s.note || '剪辑前/剪辑后').split('/').map((x) => x.trim())
      const card = fitBox(body, tall(body) ? 0.78 : 16 / 9, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card, { depth: 1.3 })
      const fr: Box = { x: card.x + card.w * 0.02, y: card.y + card.w * 0.02, w: card.w * 0.96, h: card.h - card.w * 0.04 }
      const sl = 0.5 + 0.28 * Math.sin(Math.max(0, s.age - 0.6) * 1.4) * Math.min(1, Math.max(0, s.age - 0.6))
      const sx = fr.x + fr.w * sl
      const p = s.picts[0] ?? null
      c.save()
      rrPath(c, fr, card.w * 0.02)
      c.clip()
      c.save()
      c.filter = 'grayscale(1) brightness(0.92)'
      scene(c, fr, 200, s.age, p)
      c.restore()
      c.beginPath()
      c.rect(sx, fr.y, fr.x + fr.w - sx, fr.h)
      c.clip()
      c.save()
      c.filter = 'saturate(1.35) contrast(1.08)'
      scene(c, fr, 200, s.age, p)
      c.restore()
      const fs = fr.h * 0.065
      fillRR(c, { x: fr.x + fr.w * 0.25, y: fr.y + fr.h * 0.82 - fs * 0.8, w: fr.w * 0.5, h: fs * 1.6 }, fs * 0.3, 'rgba(0,0,0,0.5)')
      txt(c, '字幕 · 一行不超过 12 个字', fr.x + fr.w / 2, fr.y + fr.h * 0.82, fs, '#fff', { font: 'sansb', align: 'center', maxW: fr.w * 0.46 })
      chip(e, fr.x + fr.w * 0.72, fr.y + fr.h * 0.2, '关键词', fs * 0.9, D.yellow, '#1d2735', 'center')
      c.restore()
      c.fillStyle = '#fff'
      c.fillRect(sx - 1.5, fr.y, 3, fr.h)
      const hr = Math.min(fr.w, fr.h) * 0.05
      uiCard(e, { x: sx - hr, y: fr.y + fr.h / 2 - hr, w: hr * 2, h: hr * 2 }, { r: hr, fill: '#fff', depth: 1.5 })
      icon(c, 'layers', sx, fr.y + fr.h / 2, hr * 0.9, '#6e798b')
      chip(e, fr.x + fr.w * 0.03, fr.y + fr.h * 0.08, la || '剪辑前', fr.h * 0.045, 'rgba(0,0,0,0.55)', '#fff')
      chip(e, fr.x + fr.w * 0.97, fr.y + fr.h * 0.08, lb || '剪辑后', fr.h * 0.045, D.blue, '#fff', 'right')
      c.restore()
    }
  },
  {
    id: 'a17',
    name: '配乐压低（人声和配乐两条轨：有人说话的地方，配乐的音量线自动压下去；title / note 写压多少，比如「配乐比人声低 15–20 分贝」）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, '', s.age)
      const card = fitBox(body, tall(body) ? 1.0 : 2.0, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.05
      const labW = card.w * 0.12
      const lane = (i: number): Box => ({ x: card.x + pad + labW, y: card.y + pad + i * (card.h - pad * 2.6) * 0.5, w: card.w - pad * 2 - labW, h: (card.h - pad * 2.6) * 0.42 })
      const v = lane(0)
      const m = lane(1)
      const N = 80
      const speak = (x01: number): boolean => (x01 > 0.08 && x01 < 0.38) || (x01 > 0.5 && x01 < 0.86)
      const k = easeOut(prog(s.age, 0.2, 0.8))
      const duck = easeInOut(prog(s.age, 1.2, 0.8))
      txt(c, '人声', card.x + pad, v.y + v.h / 2, v.h * 0.22, D.blue, { font: 'sansb' })
      txt(c, '配乐', card.x + pad, m.y + m.h / 2, m.h * 0.22, D.green, { font: 'sansb' })
      fillRR(c, v, e.S * 0.008, D.panel)
      fillRR(c, m, e.S * 0.008, D.panel)
      wave(c, v, N, 2, D.blue, k, (_i, x01) => (speak(x01) ? D.blue : null))
      wave(c, m, N, 8, D.green, k, undefined, (i) => {
        const x01 = i / N
        const base = 0.35 + 0.5 * Math.abs(Math.sin(i * 0.5))
        return base * (speak(x01) ? 1 - 0.65 * duck : 1)
      })
      // 音量线
      c.save()
      c.strokeStyle = D.orange
      c.lineWidth = Math.max(2, e.S * 0.003)
      c.beginPath()
      for (let i = 0; i <= 100; i += 1) {
        const x01 = i / 100
        const y = m.y + m.h * (speak(x01) ? 0.12 + 0.5 * duck : 0.12)
        if (i === 0) c.moveTo(m.x + m.w * x01, y)
        else c.lineTo(m.x + m.w * x01, y)
      }
      c.globalAlpha *= fade(s.age, 1.0)
      c.stroke()
      c.restore()
      chip(e, card.x + card.w - pad, card.y + card.h - pad * 1.0, s.note || '−15 ~ −20 dB', Math.max(e.S * 0.016, card.h * 0.045), soft(D.orange, 0.18), D.orange, 'right', fade(s.age, 1.6))
      const ph = m.x + ((s.age * 0.18) % 1) * m.w
      c.fillStyle = D.red
      c.fillRect(ph - 1, v.y, Math.max(2, e.S * 0.0025), m.y + m.h - v.y)
      c.restore()
    }
  },
  {
    id: 'a18',
    name: '手机预览（一台手机在放竖屏成片：画面换镜头、字幕跟着出、关键词弹一下；旁边一条条写要点；items 是要点）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, s.note, s.age)
      const T = tall(body)
      const pts = its(s, ['字幕一行不超过 12 字', '关键词 4–8 秒一个', '画面一收一放'], 4)
      const ph: Box = T ? fitBox({ x: body.x, y: body.y, w: body.w, h: body.h * 0.62 }, 9 / 18.5, 1) : fitBox({ x: body.x, y: body.y, w: body.w * 0.42, h: body.h }, 9 / 18.5, 1)
      c.save()
      enter(c, body, s.age, 0.4)
      uiCard(e, ph, { r: ph.w * 0.16, fill: '#15181e', depth: 1.6 })
      const scr: Box = { x: ph.x + ph.w * 0.05, y: ph.y + ph.w * 0.05, w: ph.w * 0.9, h: ph.h - ph.w * 0.1 }
      const shot = Math.floor(s.age / 1.6)
      c.save()
      rrPath(c, scr, ph.w * 0.12)
      c.clip()
      scene(c, scr, hueOf(shot), s.age, s.picts.length ? (s.picts[shot % s.picts.length] ?? null) : null)
      const fs = scr.w * 0.065
      const line = pts[shot % pts.length] as string
      fillRR(c, { x: scr.x + scr.w * 0.08, y: scr.y + scr.h * 0.74 - fs * 0.8, w: scr.w * 0.84, h: fs * 1.6 }, fs * 0.3, 'rgba(0,0,0,0.5)')
      txt(c, line, scr.x + scr.w / 2, scr.y + scr.h * 0.74, fs, '#fff', { font: 'sansb', align: 'center', maxW: scr.w * 0.78 })
      const kk = easeBack(prog(s.age % 1.6, 0.3, 0.35), 1.6) * (1 - prog(s.age % 1.6, 1.3, 0.25))
      if (kk > 0) chip(e, scr.x + scr.w / 2, scr.y + scr.h * 0.3, ['重点', '干货', '记住'][shot % 3] as string, fs * 1.2 * kk, D.yellow, '#1d2735', 'center')
      for (let i = 0; i < 3; i += 1) {
        const y = scr.y + scr.h * (0.42 + i * 0.1)
        c.fillStyle = 'rgba(255,255,255,0.9)'
        c.beginPath()
        c.arc(scr.x + scr.w * 0.9, y, scr.w * 0.035, 0, Math.PI * 2)
        c.fill()
      }
      c.restore()
      fillRR(c, { x: ph.x + ph.w * 0.38, y: ph.y + ph.w * 0.07, w: ph.w * 0.24, h: ph.w * 0.05 }, ph.w * 0.025, '#15181e')
      const side: Box = T ? { x: body.x, y: ph.y + ph.h + body.h * 0.04, w: body.w, h: body.y + body.h - ph.y - ph.h - body.h * 0.04 } : { x: ph.x + ph.w + body.w * 0.06, y: body.y + body.h * 0.15, w: body.x + body.w - ph.x - ph.w - body.w * 0.06, h: body.h * 0.7 }
      const rh = Math.min(side.h / pts.length, e.S * 0.09)
      pts.forEach((p, i) => {
        const k = fade(s.age, 0.5 + i * 0.3)
        const y = side.y + rh * (i + 0.5)
        c.save()
        c.globalAlpha *= k
        c.translate((1 - k) * rh, 0)
        checkDot(c, side.x + rh * 0.25, y, rh * 0.2, accent(D, i), k)
        txt(c, p, side.x + rh * 0.6, y, rh * 0.3, e.pal.ink, { font: 'sansb', maxW: side.w - rh * 0.7 })
        c.restore()
      })
      c.restore()
    }
  },
  {
    id: 'a19',
    name: '模块拼装（几块零件从四处飞进来，卡进模板的格子里，拼好后边框一亮「统一风格」；items 是零件名，note 是拼好后的那句）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, '', s.age)
      const parts = its(s, ['标题', '字幕', '关键词', '素材', '音效'], 6)
      const n = parts.length
      const fr = fitBox(body, tall(body) ? 0.85 : 1.6, 0.96)
      c.save()
      enter(c, fr, s.age, 0.3)
      const all = prog(s.age, 0.5 + n * 0.25 + 0.4, 0.4)
      uiCard(e, fr, { stroke: all > 0 ? D.blue : undefined })
      const pad = fr.w * 0.05
      const cols = n > 4 ? 3 : 2
      const rows = Math.ceil(n / cols)
      const cw = (fr.w - pad * (cols + 1)) / cols
      const ch = (fr.h - pad * (rows + 1) - fr.h * 0.1) / rows
      parts.forEach((p, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const slot: Box = { x: fr.x + pad + col * (cw + pad), y: fr.y + pad + row * (ch + pad), w: cw, h: ch }
        c.save()
        c.setLineDash([e.S * 0.008, e.S * 0.006])
        strokeRR(c, slot, ch * 0.16, D.faint, Math.max(1.5, e.S * 0.002))
        c.restore()
        const at = 0.5 + i * 0.25
        const k = prog(s.age, at, 0.55)
        if (k <= 0) return
        const fromX = fr.x + fr.w * (hashN(i, 2) > 0.5 ? 1.25 : -0.25)
        const fromY = fr.y + fr.h * (hashN(i, 5) - 0.2)
        const ek = easeBack(k, 1.2)
        const bx = lerp(fromX, slot.x, ek)
        const by = lerp(fromY, slot.y, ek)
        const rot = (1 - clamp01(k)) * (hashN(i, 7) - 0.5) * 0.8
        c.save()
        c.translate(bx + cw / 2, by + ch / 2)
        c.rotate(rot)
        c.translate(-(bx + cw / 2), -(by + ch / 2))
        const ac = accent(D, i)
        uiCard(e, { x: bx, y: by, w: cw, h: ch }, { r: ch * 0.16, fill: soft(ac, D.dark ? 0.4 : 0.16), depth: 1 - clamp01(k) * 0.5 })
        icon(c, (['text', 'text', 'spark', 'image', 'music', 'layers'] as IconKind[])[i % 6] as IconKind, bx + ch * 0.4, by + ch / 2, ch * 0.34, ac)
        txt(c, p, bx + ch * 0.72, by + ch / 2, ch * 0.24, D.ink, { font: 'sansb', maxW: cw - ch * 0.85 })
        c.restore()
      })
      if (all > 0) {
        checkDot(c, fr.x + pad + fr.h * 0.04, fr.y + fr.h - pad * 0.9, fr.h * 0.035, D.green, all)
        txt(c, plain(s.note || '拼好就是统一的风格'), fr.x + pad + fr.h * 0.1, fr.y + fr.h - pad * 0.9, fr.h * 0.045, D.ink, { font: 'sansb', alpha: all, maxW: fr.w * 0.8 })
      }
      c.restore()
    }
  },
  {
    id: 'a20',
    name: '节奏刻度（一条时间尺，每隔几秒落下一个元素标签，播放头扫过去一个个亮；中间一个括号标「4–8 秒」；items 是元素，note 是括号上的字）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, '', s.age)
      const el = its(s, ['关键词', '素材', '音效', '推近', '笔记', '素材'], 6)
      const card = fitBox(body, tall(body) ? 1.1 : 2.1, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.05
      const ry = card.y + card.h * 0.62
      const x0 = card.x + pad
      const x1 = card.x + card.w - pad
      c.fillStyle = D.faint
      c.fillRect(x0, ry, x1 - x0, Math.max(2, e.S * 0.003))
      for (let i = 0; i <= 30; i += 1) {
        const x = lerp(x0, x1, i / 30)
        c.fillRect(x, ry, 1.5, i % 5 ? card.h * 0.03 : card.h * 0.06)
        if (i % 5 === 0) txt(c, `${i}s`, x, ry + card.h * 0.11, card.h * 0.04, D.sub, { align: 'center', font: 'mono' })
      }
      const n = el.length
      const xs = el.map((_, i) => lerp(x0, x1, (2.5 + i * 5 + (hashN(i, 3) - 0.5) * 1.6) / 30))
      const phx = lerp(x0, x1, clamp01((s.age - 0.6) / Math.max(2.4, s.life - 1.2)))
      el.forEach((t, i) => {
        const x = xs[i] as number
        const k = easeBack(prog(s.age, 0.2 + i * 0.12, 0.45), 1.5)
        if (k <= 0) return
        const lit = phx >= x
        const ac = accent(D, i)
        const fs = card.h * 0.045
        c.save()
        c.globalAlpha *= clamp01(k)
        c.fillStyle = lit ? ac : D.faint
        c.beginPath()
        c.arc(x, ry, card.h * 0.022 * (lit ? 1.3 : 1), 0, Math.PI * 2)
        c.fill()
        c.fillRect(x - 1, ry - card.h * 0.16 * k, 2, card.h * 0.16 * k)
        chip(e, x, ry - card.h * 0.22 - (1 - k) * card.h * 0.1, t, fs, lit ? ac : soft(ac, 0.16), lit ? '#fff' : ac, 'center')
        c.restore()
      })
      if (n >= 3) {
        const a = xs[1] as number
        const b2 = xs[2] as number
        const by = card.y + card.h * 0.17
        const k = fade(s.age, 1.2)
        c.save()
        c.globalAlpha *= k
        c.strokeStyle = D.ink
        c.lineWidth = Math.max(1.5, e.S * 0.0025)
        c.beginPath()
        c.moveTo(a, by + card.h * 0.04)
        c.lineTo(a, by)
        c.lineTo(b2, by)
        c.lineTo(b2, by + card.h * 0.04)
        c.stroke()
        c.restore()
        txt(c, plain(s.note || '4–8 秒一个'), (a + b2) / 2, by - card.h * 0.05, card.h * 0.05, D.ink, { font: 'sansb', align: 'center', alpha: k })
      }
      c.fillStyle = D.red
      c.fillRect(phx - 1, card.y + card.h * 0.28, Math.max(2, e.S * 0.003), card.h * 0.5)
      c.restore()
    }
  },
  {
    id: 'a21',
    name: '警告弹窗（弹窗抖一下跳出来：警告图标 + 标题 + 几条说明，鼠标点「撤销」，弹窗收起，提示「已撤销」；title 是警告标题，items 是说明，note 是撤销后的提示）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, '', '', s.age)
      const lines = its(s, ['这一步把原片覆盖了', '没有留下撤销记录'], 3)
      const card = fitBox(body, tall(body) ? 0.85 : 1.4, 0.9)
      const clickAt = 2.4
      const close = easeInOut(prog(s.age, clickAt + 0.25, 0.35))
      c.save()
      const k = easeBack(prog(s.age, 0.2, 0.45), 1.6)
      const shake = s.age > 0.6 && s.age < 1.0 ? Math.sin(s.age * 60) * card.w * 0.012 * (1 - prog(s.age, 0.6, 0.4)) : 0
      c.translate(card.x + card.w / 2 + shake, card.y + card.h / 2)
      const sc = clamp01(k) * (1 - close * 0.3)
      c.scale(sc, sc)
      c.translate(-(card.x + card.w / 2), -(card.y + card.h / 2))
      c.globalAlpha *= 1 - close
      uiCard(e, card, { depth: 1.8 })
      const pad = card.w * 0.07
      const fs = Math.min(card.h * 0.07, card.w * 0.055)
      iconTile(e, 'warn', card.x + pad + fs * 1.2, card.y + pad + fs * 1.2, fs * 2.4, soft(D.orange, 0.2), D.orange, 1)
      txt(c, plain(s.title || '不能回退的自动化'), card.x + pad + fs * 3, card.y + pad + fs * 1.2, fs * 1.1, D.ink, { font: 'sansb', maxW: card.w - pad * 2 - fs * 3 })
      lines.forEach((l, i) => txt(c, `· ${l}`, card.x + pad + fs * 3, card.y + pad + fs * (3.1 + i * 1.5), fs * 0.82, D.sub, { maxW: card.w - pad * 2 - fs * 3 }))
      const bh = fs * 2.1
      const b1: Box = { x: card.x + card.w - pad - fs * 5.2, y: card.y + card.h - pad - bh, w: fs * 5.2, h: bh }
      const b0: Box = { x: b1.x - fs * 5.6, y: b1.y, w: fs * 5.0, h: bh }
      fillRR(c, b0, bh * 0.3, D.panel)
      txt(c, '继续', b0.x + b0.w / 2, b0.y + bh / 2, fs * 0.85, D.sub, { font: 'sansb', align: 'center' })
      const press = s.age > clickAt && s.age < clickAt + 0.15 ? 1 : 0
      fillRR(c, { x: b1.x, y: b1.y + press * 2, w: b1.w, h: b1.h }, bh * 0.3, D.blue)
      txt(c, '撤销', b1.x + b1.w / 2, b1.y + bh / 2 + press * 2, fs * 0.85, '#fff', { font: 'sansb', align: 'center' })
      const mk = easeInOut(prog(s.age, 1.4, 0.9))
      const tx = b1.x + b1.w * 0.55
      const ty = b1.y + bh * 0.6
      cursor(e, lerp(card.x + card.w * 0.3, tx, mk), lerp(card.y + card.h * 1.05, ty, mk), press)
      ripple(e, tx, ty, prog(s.age, clickAt, 0.45), 'rgba(255,255,255,0.95)')
      c.restore()
      const tk = easeBack(prog(s.age, clickAt + 0.5, 0.4), 1.4)
      if (tk > 0) {
        const fs2 = Math.min(card.h * 0.065, card.w * 0.05)
        setFont(c, fs2, 'sansb')
        const msg = plain(s.note || '已撤销 · 每一步都能回退')
        const w = c.measureText(msg).width + fs2 * 3.6
        const tb: Box = { x: card.x + (card.w - w) / 2, y: card.y + card.h / 2 - fs2 * 1.3 + (1 - tk) * fs2 * 2, w, h: fs2 * 2.6 }
        c.save()
        c.globalAlpha *= clamp01(tk)
        uiCard(e, tb, { r: tb.h / 2, depth: 1.4 })
        checkDot(c, tb.x + fs2 * 1.4, tb.y + tb.h / 2, fs2 * 0.6, D.green, tk)
        txt(c, msg, tb.x + fs2 * 2.4, tb.y + tb.h / 2, fs2, D.ink, { font: 'sansb' })
        c.restore()
      }
    }
  },
  {
    id: 'a22',
    name: '撤销历史（历史记录面板：Ctrl+Z 按一下，高亮往上退一步，退过的步骤变灰；items 是一步步操作）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, s.note, s.age)
      const steps = its(s, ['导入素材', '自动转写', '删掉口误', '套用风格', '加配乐'], 6)
      const n = steps.length
      const T = tall(body)
      const card = fitBox(T ? { x: body.x, y: body.y, w: body.w, h: body.h * 0.74 } : { x: body.x, y: body.y, w: body.w * 0.62, h: body.h }, T ? 1.1 : 0.95, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.07
      const fs = Math.min(card.h * 0.055, card.w * 0.06)
      txt(c, '历史记录', card.x + pad, card.y + pad * 0.9, fs * 0.85, D.sub, { font: 'sansb' })
      const rowH = (card.h - pad * 2.4) / n
      const presses = clamp(Math.floor((s.age - 0.9) / 0.75) + 1, 0, n - 2)
      const cur = n - 1 - presses
      steps.forEach((st, i) => {
        const y = card.y + pad * 1.7 + rowH * (i + 0.5)
        const undone = i > cur
        if (i === cur) fillRR(c, { x: card.x + pad * 0.5, y: y - rowH * 0.42, w: card.w - pad, h: rowH * 0.84 }, rowH * 0.2, soft(D.blue, 0.14))
        iconTile(e, (['folder', 'mic', 'scissors', 'spark', 'music', 'export'] as IconKind[])[i % 6] as IconKind, card.x + pad + rowH * 0.3, y, rowH * 0.5, undone ? D.faint : soft(accent(D, i), 0.2), undone ? D.sub : accent(D, i), 1)
        txt(c, st, card.x + pad + rowH * 0.75, y, fs, undone ? D.sub : D.ink, { font: i === cur ? 'sansb' : 'sans', maxW: card.w - pad * 2 - rowH })
        if (undone) {
          c.fillStyle = soft(D.sub, 0.5)
          setFont(c, fs, 'sans')
          c.fillRect(card.x + pad + rowH * 0.75, y, Math.min(card.w - pad * 2 - rowH, c.measureText(st).width), 1.5)
        }
      })
      const kb: Box = T ? { x: body.x + body.w * 0.2, y: card.y + card.h + body.h * 0.05, w: body.w * 0.6, h: body.h * 0.16 } : { x: card.x + card.w + body.w * 0.06, y: body.y + body.h * 0.38, w: body.w * 0.3, h: body.h * 0.22 }
      const ph = (s.age - 0.9) % 0.75
      const down = s.age > 0.9 && ph < 0.14 && presses < n - 1 ? 1 : 0
      const kw = kb.w * 0.44
      for (const [j, lab] of [[0, 'Ctrl'], [1, 'Z']] as const) {
        const b2: Box = { x: kb.x + j * (kw + kb.w * 0.12), y: kb.y + down * kb.h * 0.06, w: kw, h: kb.h * 0.82 }
        uiCard(e, b2, { r: b2.h * 0.2, depth: down ? 0.3 : 1.1, fill: down ? D.panel : D.card })
        txt(c, lab, b2.x + b2.w / 2, b2.y + b2.h * 0.48, b2.h * 0.34, D.ink, { font: 'sansb', align: 'center' })
      }
      txt(c, '+', kb.x + kw + kb.w * 0.06, kb.y + kb.h * 0.42, kb.h * 0.3, D.sub, { align: 'center', font: 'sansb' })
      c.restore()
    }
  },
  {
    id: 'a23',
    name: '导入素材（一个个文件从左边飞进右边的素材库，落下一格计数加一；items 是文件名）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, s.title, '', s.age)
      const files = its(s, ['口播-第1段.mp4', '口播-第2段.mp4', '配音.wav', '截图.png', '配乐.mp3', 'B-roll.mp4'], 6)
      const T = tall(body)
      const area: Box = T ? { x: body.x, y: body.y + body.h * 0.36, w: body.w, h: body.h * 0.64 } : { x: body.x + body.w * 0.42, y: body.y, w: body.w * 0.58, h: body.h }
      // 素材库窗口按文件数收高、竖着居中（文件少时窗口下面不留一大块空白，像没填内容的占位框）
      const cols = 3
      const rowsN = Math.max(1, Math.ceil(files.length / cols))
      const pad0 = area.w * 0.05
      const tw0 = (area.w - pad0 * (cols + 1)) / cols
      const bar0 = clamp(area.h * 0.085, e.S * 0.026, e.S * 0.05)
      const need = bar0 + pad0 * 2.6 + rowsN * (tw0 * 0.7 + pad0 * 1.4)
      const lh = Math.min(area.h, need)
      const lib: Box = { ...area, y: area.y + (area.h - lh) / 2, h: lh }
      c.save()
      enter(c, body, s.age, 0.35)
      const libI = windowChrome(e, lib, '素材库')
      const pad = libI.w * 0.05
      const tw = (libI.w - pad * (cols + 1)) / cols
      const th = Math.min(tw * 0.7, (libI.h - pad * 3.2) / rowsN)
      const done = files.filter((_, i) => s.age > 0.7 + i * 0.35 + 0.55).length
      // 计数放在标题栏右边（以前压在标题栏下沿，一半盖在栏上）
      const barH = libI.y - lib.y
      chip(e, libI.x + libI.w - pad * 0.5, lib.y + barH / 2, `已导入 ${done} 个`, barH * 0.4, soft(D.blue, 0.14), D.blue, 'right')
      files.forEach((f, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const slot: Box = { x: libI.x + pad + col * (tw + pad), y: libI.y + pad * 1.8 + row * (th + pad * 1.4), w: tw, h: th }
        const at = 0.7 + i * 0.35
        const k = easeInOut(prog(s.age, at, 0.55))
        const ext = (/\.(\w+)$/.exec(f)?.[1] ?? 'mp4').toLowerCase()
        const kind: IconKind = /wav|mp3|m4a/.test(ext) ? 'music' : /png|jpg|jpeg|webp/.test(ext) ? 'image' : 'film'
        const ac = kind === 'music' ? D.green : kind === 'image' ? D.orange : D.blue
        const from: Box = T ? { x: body.x + body.w * (0.1 + (i % 3) * 0.3), y: body.y + body.h * 0.05, w: tw * 0.8, h: th * 0.8 } : { x: body.x + body.w * 0.02, y: body.y + body.h * (0.1 + (i % 4) * 0.2), w: tw * 0.8, h: th * 0.8 }
        if (s.age < at - 0.3) return
        const fb: Box = { x: lerp(from.x, slot.x, k), y: lerp(from.y, slot.y, k) - Math.sin(k * Math.PI) * body.h * 0.08, w: lerp(from.w, slot.w, k), h: lerp(from.h, slot.h, k) }
        c.save()
        c.globalAlpha *= fade(s.age, at - 0.3, 0.25)
        uiCard(e, fb, { r: fb.h * 0.12, fill: soft(ac, D.dark ? 0.35 : 0.12), depth: 1 + (1 - k) * 0.6 })
        icon(c, kind, fb.x + fb.w / 2, fb.y + fb.h * 0.42, fb.h * 0.34, ac)
        txt(c, f, fb.x + fb.w / 2, fb.y + fb.h * 0.8, fb.h * 0.11, D.ink, { align: 'center', maxW: fb.w * 0.9 })
        c.restore()
      })
      c.restore()
    }
  },
  {
    id: 'a24',
    name: '指令模板（一张填空的指令卡：受众 / 时长 / 节奏 / 风格 / 禁区一格格打进去，最后鼠标点「发送」；title 是卡片标题，items 写「项=内容」）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const body = demoHead(e, s.box, '', '', s.age)
      const rows = its(s, ['受众=刚入门的剪辑新手', '时长=8 分钟以内', '节奏=快，4–8 秒一个元素', '风格=便利签', '禁区=不要挡住人脸'], 6).map(kv)
      const n = rows.length
      const card = fitBox(body, tall(body) ? 0.8 : 1.35, 0.98)
      c.save()
      enter(c, card, s.age)
      uiCard(e, card)
      const pad = card.w * 0.06
      const fs = Math.min(card.h * 0.058, card.w * 0.048)
      iconTile(e, 'spark', card.x + pad + fs, card.y + pad + fs * 0.6, fs * 2, D.purple, '#fff', 1)
      txt(c, plain(s.title || '给 AI 的指令'), card.x + pad + fs * 2.6, card.y + pad + fs * 0.6, fs * 1.15, D.ink, { font: 'sansb', maxW: card.w - pad * 2 - fs * 3 })
      const top = card.y + pad + fs * 2.3
      const btnH = fs * 2.2
      const rowH = (card.y + card.h - pad - btnH - fs - top) / n
      const per = 0.55
      rows.forEach(([lab, val], i) => {
        const y = top + rowH * (i + 0.5)
        txt(c, lab, card.x + pad, y, fs * 0.85, D.sub, { font: 'sansb' })
        const fb: Box = { x: card.x + pad + fs * 3.4, y: y - rowH * 0.36, w: card.w - pad * 2 - fs * 3.4, h: rowH * 0.72 }
        const at = 0.4 + i * per
        const active = s.age >= at && s.age < at + per
        fillRR(c, fb, fb.h * 0.25, D.panel)
        if (active) strokeRR(c, fb, fb.h * 0.25, D.blue, Math.max(1.5, e.S * 0.0025))
        const shown = typed(val, prog(s.age, at, per * 0.85))
        txt(c, shown, fb.x + fs * 0.6, y, fs * 0.9, D.ink, { maxW: fb.w - fs * 1.2 })
      })
      const clickAt = 0.4 + n * per + 0.5
      const press = s.age > clickAt && s.age < clickAt + 0.15 ? 1 : 0
      const sent = s.age > clickAt + 0.15
      const bb: Box = { x: card.x + card.w - pad - fs * 6, y: card.y + card.h - pad - btnH + press * 2, w: fs * 6, h: btnH }
      fillRR(c, bb, btnH * 0.3, sent ? D.green : D.blue)
      txt(c, sent ? '已发送' : '发送', bb.x + bb.w / 2, bb.y + btnH / 2, fs, '#fff', { font: 'sansb', align: 'center' })
      const mk = easeInOut(prog(s.age, clickAt - 0.7, 0.6))
      cursor(e, lerp(card.x + card.w * 0.5, bb.x + bb.w * 0.55, mk), lerp(card.y + card.h * 0.5, bb.y + btnH * 0.6, mk), press)
      ripple(e, bb.x + bb.w * 0.55, bb.y + btnH * 0.6, prog(s.age, clickAt, 0.45), 'rgba(255,255,255,0.95)')
      c.restore()
    }
  }
]

function inset2(b: Box, d: number): Box {
  return { x: b.x + d, y: b.y + d, w: b.w - d * 2, h: b.h - d * 2 }
}
export const noteDemo = (id: string): DemoDesign | undefined => NOTE_DEMO_DESIGNS.find((d) => d.id === id)
void easeBack
void setFont

/** 不读「条目」的演示（a16 前后对比滑块、a17 配乐压低）：面板上不开这个参数（2026-11-28 参数体检） */
export const NOTE_DEMO_NO_ITEMS: ReadonlySet<string> = new Set(['a16', 'a17'])
/** 不读「补充小字」的演示 */
export const NOTE_DEMO_NO_NOTE: ReadonlySet<string> = new Set(['a23', 'a24'])
