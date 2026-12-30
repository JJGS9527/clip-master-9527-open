/**
 * 「便利签」的字：关键词 k01–k12、标题页 t01–t10、字幕 s01–s10。
 * 关键词 / 标题画在纸上（box = 给它的那块地方，零件自己只用中间八成，四周留给手绘装饰）；字幕画在底部字幕区，压在纸上用墨色，压在画面上用白字带投影。
 */
import {
  around,
  card,
  clamp01,
  easeBack,
  easeInOut,
  easeOut,
  fillRR,
  fitFont,
  hand,
  hashN,
  hlBand,
  inOut,
  lerp,
  pin,
  prog,
  rEllipse,
  rLine,
  rUnder,
  rgba,
  rrPath,
  setFont,
  shadowOff,
  shadowOn,
  sticky,
  tape,
  tornPath,
  type Box,
  type NE
} from './fxNoteKit'

export type WordSpec = { text: string; note: string; age: number; life: number; box: Box; idx: number }
type Design<T> = { id: string; name: string; draw: (e: NE, s: T) => void }
const plain = (s: string): string => s.replace(/\*\*/g, '')

// ── 关键词 ───────────────────────────────────────────────────────────

const mid = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]
const noteLine = (e: NE, s: WordSpec, x: number, y: number, size: number, k: number, color = e.pal.soft): void => {
  if (s.note) hand(e.ctx, s.note, x, y, { size, color, align: 'center', k, maxW: s.box.w * 0.9, maxLines: 1 })
}

export const NOTE_KW_DESIGNS: Array<Design<WordSpec>> = [
  {
    id: 'k01',
    name: '便利贴拍上（一张便利贴从上面拍下来，带一点回弹）',
    draw: (e, s) => {
      const c = e.ctx
      const [ki] = inOut(s.age, s.life, 0.5)
      const side = Math.min(s.box.w * 0.7, s.box.h * 0.86)
      const [cx, cy] = mid(s.box)
      const nb = { x: cx - side / 2, y: cy - side / 2, w: side, h: side }
      c.save()
      c.globalAlpha *= clamp01(ki * 3)
      around(c, cx, cy, (s.idx % 2 ? 0.045 : -0.05) * (1 - ki * 0.3), lerp(1.4, 1, easeBack(ki)), () => {
        sticky(c, nb, [e.pal.note, e.pal.note2, e.pal.note3][s.idx % 3] as string)
        const f = fitFont(c, plain(s.text), side * 0.8, side * (s.note ? 0.52 : 0.66), side * 0.32)
        hand(c, s.text, cx, cy - (s.note ? side * 0.08 : 0), { size: f.size, color: '#26303f', align: 'center', maxW: side * 0.8, maxLines: 2 })
        if (s.note) {
          // 小字长了就缩字，不截断
          const fn = fitFont(c, plain(s.note), side * 0.84, side * 0.12, side * 0.09, 'marker', 1)
          hand(c, s.note, cx, cy + side * 0.3, { size: fn.size, color: e.pal.red, align: 'center', maxW: side * 0.84, maxLines: 1 })
        }
      })
      c.restore()
    }
  },
  {
    id: 'k02',
    name: '荧光笔划过（字先写出来，荧光笔从左往右刷在字下半截）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const f = fitFont(c, plain(s.text), s.box.w * 0.86, s.box.h * 0.44, Math.min(e.S * 0.16, s.box.h * 0.4))
      setFont(c, f.size)
      const w = Math.max(...f.lines.map((l) => c.measureText(l).width))
      const lh = f.size * 1.24
      f.lines.forEach((_, i) => {
        const y = cy - ((f.lines.length - 1) * lh) / 2 + i * lh
        hlBand(c, cx - w / 2 - f.size * 0.1, y - f.size * 0.05, w + f.size * 0.2, f.size * 0.55, e.pal.hl, easeOut(prog(s.age, 0.45 + i * 0.15, 0.4)), s.idx + i)
      })
      hand(c, s.text, cx, cy, { size: f.size, color: e.pal.ink, align: 'center', k: easeOut(prog(s.age, 0, 0.55)), maxW: s.box.w * 0.86, maxLines: 2 })
      noteLine(e, s, cx, cy + (f.lines.length * lh) / 2 + f.size * 0.45, f.size * 0.34, prog(s.age, 0.8, 0.4))
    }
  },
  {
    id: 'k03',
    name: '红笔圈出（字弹出来，红笔一挥把它圈住）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const f = fitFont(c, plain(s.text), s.box.w * 0.72, s.box.h * 0.4, Math.min(e.S * 0.15, s.box.h * 0.38))
      setFont(c, f.size)
      const w = Math.max(...f.lines.map((l) => c.measureText(l).width))
      const h = f.lines.length * f.size * 1.24
      const pk = easeBack(prog(s.age, 0, 0.4))
      around(c, cx, cy, 0, lerp(0.6, 1, pk), () => {
        c.save()
        c.globalAlpha *= clamp01(pk * 2)
        hand(c, s.text, cx, cy, { size: f.size, color: e.pal.ink, align: 'center', maxW: s.box.w * 0.72, maxLines: 2 })
        c.restore()
      })
      rEllipse(c, cx, cy, w * 0.62 + f.size * 0.3, h * 0.62 + f.size * 0.2, e.pal.red, Math.max(2, e.S * 0.006), s.idx + 2, easeInOut(prog(s.age, 0.35, 0.55)))
      noteLine(e, s, cx, cy + h * 0.62 + f.size * 0.75, f.size * 0.32, prog(s.age, 0.85, 0.4), e.pal.red)
    }
  },
  {
    id: 'k04',
    name: '胶带标签（一条美纹胶带从左边滑进来，字写在胶带上）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const f = fitFont(c, plain(s.text), s.box.w * 0.74, s.box.h * 0.3, Math.min(e.S * 0.12, s.box.h * 0.3), 'marker', 1)
      setFont(c, f.size)
      const w = c.measureText(f.lines[0] ?? '').width + f.size * 1.2
      const k = easeOut(prog(s.age, 0, 0.45))
      const x = lerp(s.box.x - w, cx, k)
      tape(c, x, cy, w, f.size * 1.6, -0.025, rgba('#f3e2b5', 0.92))
      hand(c, s.text, x, cy, { size: f.size, color: e.pal.ink, align: 'center', k: prog(s.age, 0.35, 0.45), maxLines: 1 })
      noteLine(e, s, cx, cy + f.size * 1.45, f.size * 0.38, prog(s.age, 0.7, 0.4))
    }
  },
  {
    id: 'k05',
    name: '撕纸条（一条撕边白纸条转着落下，粗字）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const f = fitFont(c, plain(s.text), s.box.w * 0.78, s.box.h * 0.34, Math.min(e.S * 0.13, s.box.h * 0.32), 'bold', 1)
      setFont(c, f.size, 'bold')
      const w = c.measureText(f.lines[0] ?? '').width + f.size * 1.4
      const h = f.size * 1.7
      const k = easeBack(prog(s.age, 0, 0.5), 1.2)
      around(c, cx, cy, lerp(-0.3, -0.03, k), lerp(0.7, 1, k), () => {
        c.save()
        c.globalAlpha *= clamp01(k * 2.5)
        shadowOn(c, h * 0.2, h * 0.08, 0.22)
        c.fillStyle = '#fffdf8'
        tornPath(c, { x: cx - w / 2, y: cy - h / 2, w, h }, s.idx + 4, h * 0.07, 'lr')
        c.fill()
        shadowOff(c)
        hand(c, s.text, cx, cy, { size: f.size, color: e.pal.ink, align: 'center', font: 'bold', maxLines: 1 })
        c.restore()
      })
      noteLine(e, s, cx, cy + h * 0.95, f.size * 0.34, prog(s.age, 0.6, 0.4))
    }
  },
  {
    id: 'k06',
    name: '盖章（红色印章砸下来，墨色有点不匀）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const f = fitFont(c, plain(s.text), s.box.w * 0.62, s.box.h * 0.32, Math.min(e.S * 0.12, s.box.h * 0.3), 'bold', 1)
      setFont(c, f.size, 'bold')
      const w = c.measureText(f.lines[0] ?? '').width + f.size * 1.2
      const h = f.size * 1.8
      const k = prog(s.age, 0, 0.18)
      const shake = s.age > 0.18 && s.age < 0.45 ? Math.sin(s.age * 90) * e.S * 0.003 * (1 - prog(s.age, 0.18, 0.27)) : 0
      around(c, cx + shake, cy, -0.08, lerp(1.9, 1, easeOut(k)), () => {
        c.save()
        c.globalAlpha *= clamp01(k * 2) * 0.9
        const b = { x: cx - w / 2, y: cy - h / 2, w, h }
        c.strokeStyle = e.pal.red
        c.lineWidth = Math.max(2, f.size * 0.09)
        rrPath(c, b, f.size * 0.2)
        c.stroke()
        c.lineWidth = Math.max(1, f.size * 0.035)
        rrPath(c, { x: b.x + f.size * 0.15, y: b.y + f.size * 0.15, w: b.w - f.size * 0.3, h: b.h - f.size * 0.3 }, f.size * 0.12)
        c.stroke()
        hand(c, s.text, cx, cy, { size: f.size, color: e.pal.red, align: 'center', font: 'bold', maxLines: 1 })
        c.globalCompositeOperation = 'destination-out'
        c.fillStyle = 'rgba(0,0,0,0.5)'
        for (let i = 0; i < 70; i += 1) {
          c.beginPath()
          c.arc(b.x + hashN(i, 7) * b.w, b.y + hashN(i, 8) * b.h, f.size * 0.03 * (0.5 + hashN(i, 9)), 0, Math.PI * 2)
          c.fill()
        }
        c.restore()
      })
      noteLine(e, s, cx, cy + h * 0.95, f.size * 0.34, prog(s.age, 0.5, 0.4))
    }
  },
  {
    id: 'k07',
    name: '索引卡翻进来（白卡上一道红线、几道蓝线，字写在中间）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const w = Math.min(s.box.w * 0.82, s.box.h * 1.4)
      const h = w * 0.6
      const k = easeOut(prog(s.age, 0, 0.45))
      c.save()
      c.translate(cx, cy)
      c.scale(1, Math.max(0.02, k))
      c.translate(-cx, -cy)
      const b = { x: cx - w / 2, y: cy - h / 2, w, h }
      card(c, b, '#fffefa', { lines: 'rgba(70,120,200,0.25)' })
      c.fillStyle = rgba(e.pal.red, 0.65)
      c.fillRect(b.x, b.y + h * 0.2, w, Math.max(1, e.S * 0.003))
      c.restore()
      if (k > 0.9) {
        const f = fitFont(c, plain(s.text), w * 0.84, h * 0.42, h * 0.3)
        hand(c, s.text, cx, cy + h * 0.08, { size: f.size, color: e.pal.ink, align: 'center', k: prog(s.age, 0.45, 0.5), maxW: w * 0.84, maxLines: 2 })
        if (s.note) hand(c, s.note, b.x + w * 0.06, b.y + h * 0.11, { size: h * 0.08, color: e.pal.soft, k: prog(s.age, 0.5, 0.3) })
      }
    }
  },
  {
    id: 'k08',
    name: '一叠便利贴（三张错开散开，最上面那张写着词）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const side = Math.min(s.box.w * 0.6, s.box.h * 0.78)
      const k = easeBack(prog(s.age, 0, 0.55), 1.3)
      const cols = [e.pal.note3, e.pal.note2, e.pal.note]
      cols.forEach((col, i) => {
        const rot = (i - 1) * 0.12 * k
        const dx = (i - 1) * side * 0.12 * k
        around(c, cx + dx, cy, rot, 1, () => sticky(c, { x: cx + dx - side / 2, y: cy - side / 2, w: side, h: side }, col as string, i === 2 ? 1 : 0.5))
      })
      const f = fitFont(c, plain(s.text), side * 0.8, side * 0.5, side * 0.3)
      hand(c, s.text, cx + side * 0.12 * k, cy, { size: f.size, color: '#26303f', align: 'center', k: prog(s.age, 0.35, 0.5), maxW: side * 0.8, maxLines: 2 })
      noteLine(e, s, cx, cy + side * 0.66, side * 0.09, prog(s.age, 0.7, 0.4))
    }
  },
  {
    id: 'k09',
    name: '手写 + 两道下划线（一笔一笔写出来，下面划两道）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const f = fitFont(c, plain(s.text), s.box.w * 0.84, s.box.h * 0.42, Math.min(e.S * 0.16, s.box.h * 0.4), 'brush')
      setFont(c, f.size, 'brush')
      const w = Math.max(...f.lines.map((l) => c.measureText(l).width))
      const h = f.lines.length * f.size * 1.24
      hand(c, s.text, cx, cy, { size: f.size, color: e.pal.ink, align: 'center', font: 'brush', k: easeOut(prog(s.age, 0, 0.7)), maxW: s.box.w * 0.84, maxLines: 2 })
      const y = cy + h / 2 + f.size * 0.05
      const lw = Math.max(2, e.S * 0.005)
      rUnder(c, cx - w * 0.52, cx + w * 0.52, y, e.pal.red, lw, s.idx, prog(s.age, 0.6, 0.3))
      rUnder(c, cx - w * 0.4, cx + w * 0.46, y + lw * 3.2, e.pal.red, lw, s.idx + 5, prog(s.age, 0.85, 0.3))
      noteLine(e, s, cx, y + f.size * 0.6, f.size * 0.3, prog(s.age, 1, 0.4))
    }
  },
  {
    id: 'k10',
    name: '对话气泡（手绘气泡啵地弹出来，词在气泡里）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const w = s.box.w * 0.82
      const h = Math.min(s.box.h * 0.7, w * 0.5)
      const k = easeBack(prog(s.age, 0, 0.42), 2)
      around(c, cx, cy, 0, Math.max(0.01, k), () => {
        c.fillStyle = e.pal.card
        c.beginPath()
        c.ellipse(cx, cy, w / 2, h / 2, 0, 0, Math.PI * 2)
        c.fill()
        c.beginPath()
        c.moveTo(cx - w * 0.18, cy + h * 0.38)
        c.lineTo(cx - w * 0.3, cy + h * 0.72)
        c.lineTo(cx - w * 0.04, cy + h * 0.45)
        c.fill()
        rEllipse(c, cx, cy, w / 2, h / 2, e.pal.ink, Math.max(2, e.S * 0.004), s.idx, 1, 1.03)
        rLine(c, cx - w * 0.18, cy + h * 0.42, cx - w * 0.3, cy + h * 0.72, e.pal.ink, Math.max(2, e.S * 0.004), 3)
        rLine(c, cx - w * 0.3, cy + h * 0.72, cx - w * 0.05, cy + h * 0.46, e.pal.ink, Math.max(2, e.S * 0.004), 4)
        const f = fitFont(c, plain(s.text), w * 0.7, h * 0.56, h * 0.36)
        hand(c, s.text, cx, cy - (s.note ? h * 0.08 : 0), { size: f.size, color: e.pal.ink, align: 'center', maxW: w * 0.7, maxLines: 2 })
        if (s.note) hand(c, s.note, cx, cy + h * 0.26, { size: h * 0.12, color: e.pal.soft, align: 'center', maxLines: 1 })
      })
    }
  },
  {
    id: 'k11',
    name: '吊牌（一张牛皮纸吊牌挂在图钉上晃两下）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx] = mid(s.box)
      const top = s.box.y + s.box.h * 0.06
      const w = Math.min(s.box.w * 0.62, s.box.h * 0.9)
      const h = w * 0.62
      const swing = Math.sin(s.age * 5.2) * 0.22 * Math.exp(-s.age * 1.6)
      const drop = easeBack(prog(s.age, 0, 0.45))
      const ty = top + h * 0.35 + lerp(-h, 0, drop)
      around(c, cx, top, swing, 1, () => {
        rLine(c, cx, top, cx - w * 0.2, ty, '#7a6a55', Math.max(1.5, e.S * 0.003), 1)
        rLine(c, cx, top, cx + w * 0.2, ty, '#7a6a55', Math.max(1.5, e.S * 0.003), 2)
        c.save()
        shadowOn(c, h * 0.12, h * 0.05, 0.25)
        c.fillStyle = '#d9b27c'
        c.beginPath()
        c.moveTo(cx - w * 0.3, ty)
        c.lineTo(cx + w * 0.3, ty)
        c.lineTo(cx + w / 2, ty + h * 0.25)
        c.lineTo(cx + w / 2, ty + h)
        c.lineTo(cx - w / 2, ty + h)
        c.lineTo(cx - w / 2, ty + h * 0.25)
        c.closePath()
        c.fill()
        shadowOff(c)
        c.fillStyle = e.pal.card
        c.beginPath()
        c.arc(cx, ty + h * 0.16, h * 0.06, 0, Math.PI * 2)
        c.fill()
        c.restore()
        const f = fitFont(c, plain(s.text), w * 0.8, h * 0.5, h * 0.34)
        hand(c, s.text, cx, ty + h * 0.58, { size: f.size, color: e.pal.id === 'classic' ? '#3a2a1d' : e.pal.dark ? e.pal.card : e.pal.ink, align: 'center', maxW: w * 0.8, maxLines: 2 })
        if (s.note) hand(c, s.note, cx, ty + h * 0.88, { size: h * 0.09, color: '#6b4f33', align: 'center', maxLines: 1 })
      })
      pin(c, cx, top, e.S * 0.012, e.pal.red)
    }
  },
  {
    id: 'k12',
    name: '小黑板（木框小黑板，粉笔字一笔一笔写出来）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const w = Math.min(s.box.w * 0.84, s.box.h * 1.5)
      const h = w * 0.56
      const b = { x: cx - w / 2, y: cy - h / 2, w, h }
      const k = easeOut(prog(s.age, 0, 0.35))
      c.save()
      c.globalAlpha *= k
      shadowOn(c, h * 0.08, h * 0.04, 0.28)
      fillRR(c, { x: b.x - h * 0.05, y: b.y - h * 0.05, w: w + h * 0.1, h: h * 1.1 }, h * 0.04, '#9b6a3e')
      shadowOff(c)
      fillRR(c, b, h * 0.02, '#2f4a3c')
      c.fillStyle = 'rgba(255,255,255,0.05)'
      c.beginPath()
      c.ellipse(cx - w * 0.2, cy, w * 0.3, h * 0.2, 0.2, 0, Math.PI * 2)
      c.fill()
      c.restore()
      const f = fitFont(c, plain(s.text), w * 0.8, h * 0.5, h * 0.34)
      hand(c, s.text, cx, cy - (s.note ? h * 0.08 : 0), { size: f.size, color: e.pal.id === 'classic' ? 'rgba(250,250,245,0.94)' : e.pal.hl, align: 'center', k: prog(s.age, 0.3, 0.6), maxW: w * 0.8, maxLines: 2 })
      if (s.note) hand(c, s.note, cx, cy + h * 0.3, { size: h * 0.09, color: e.pal.note, align: 'center', k: prog(s.age, 0.8, 0.3), maxLines: 1 })
    }
  }
]

// ── 标题页 ───────────────────────────────────────────────────────────

const titleSize = (e: NE, s: WordSpec, wFrac: number, font: 'marker' | 'bold' | 'brush' = 'marker'): { size: number; lines: string[] } =>
  fitFont(e.ctx, plain(s.text), s.box.w * wFrac, s.box.h * 0.36, Math.min(e.S * 0.17, s.box.h * 0.3), font, 2)

export const NOTE_TITLE_DESIGNS: Array<Design<WordSpec>> = [
  {
    id: 't01',
    name: '笔记本封面（牛皮封面滑上来，中间一张白标签写标题，右边一道松紧带）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const w = Math.min(s.box.w * 0.62, s.box.h * 1.05)
      const h = w * 1.05 > s.box.h * 0.92 ? s.box.h * 0.92 : w * 1.05
      const k = easeOut(prog(s.age, 0, 0.55))
      const y = lerp(s.box.y + s.box.h, cy - h / 2, k)
      const b = { x: cx - w / 2, y, w, h }
      c.save()
      shadowOn(c, h * 0.05, h * 0.02, 0.3)
      fillRR(c, b, w * 0.03, '#b07d4b')
      shadowOff(c)
      c.fillStyle = '#7a5230'
      c.fillRect(b.x + w * 0.84, b.y, w * 0.04, h)
      const lb = { x: b.x + w * 0.14, y: b.y + h * 0.3, w: w * 0.62, h: h * 0.34 }
      card(c, lb, '#fffdf6', { r: w * 0.02 })
      c.restore()
      const f = fitFont(c, plain(s.text), lb.w * 0.86, lb.h * 0.6, lb.h * 0.36)
      hand(c, s.text, lb.x + lb.w / 2, lb.y + lb.h * 0.56, { size: f.size, color: e.pal.ink, align: 'center', k: prog(s.age, 0.5, 0.6), maxW: lb.w * 0.86, maxLines: 2 })
      if (s.note) hand(c, s.note, lb.x + lb.w / 2, lb.y + lb.h * 0.16, { size: lb.h * 0.11, color: e.pal.red, align: 'center', k: prog(s.age, 0.6, 0.3) })
    }
  },
  {
    id: 't02',
    name: '一张大便利贴（大便利贴拍在纸中间，标题粗马克笔，下面一行红字）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const side = Math.min(s.box.w * 0.6, s.box.h * 0.84)
      const k = easeBack(prog(s.age, 0, 0.5))
      around(c, cx, cy, -0.03, lerp(1.3, 1, k), () => {
        c.save()
        c.globalAlpha *= clamp01(k * 3)
        sticky(c, { x: cx - side / 2, y: cy - side / 2, w: side, h: side }, e.pal.note)
        const f = fitFont(c, plain(s.text), side * 0.8, side * 0.52, side * 0.24, 'bold')
        hand(c, s.text, cx, cy - side * 0.05, { size: f.size, color: '#26303f', align: 'center', font: 'bold', maxW: side * 0.8, maxLines: 2 })
        if (s.note) hand(c, s.note, cx, cy + side * 0.32, { size: side * 0.08, color: e.pal.red, align: 'center', maxLines: 1 })
        c.restore()
      })
    }
  },
  {
    id: 't03',
    name: '印章标题（标题外面一圈红印章，砸下来）',
    draw: (e, s) => {
      const kw = NOTE_KW_DESIGNS.find((d) => d.id === 'k06')
      const c = e.ctx
      const [cx] = mid(s.box)
      if (s.note) hand(c, s.note, cx, s.box.y + s.box.h * 0.26, { size: e.S * 0.04, color: e.pal.ink, align: 'center', k: prog(s.age, 0.4, 0.4) })
      kw?.draw(e, { ...s, note: '', box: { x: s.box.x, y: s.box.y + s.box.h * 0.2, w: s.box.w, h: s.box.h * 0.7 } })
    }
  },
  {
    id: 't04',
    name: '章节标签页（左上角一张索引标签写章节，标题大字手写 + 下划线）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const tw = e.S * 0.26
      const th = e.S * 0.07
      const k = easeOut(prog(s.age, 0, 0.4))
      const tb = { x: lerp(s.box.x - tw, s.box.x + s.box.w * 0.08, k), y: cy - s.box.h * 0.28, w: tw, h: th }
      fillRR(c, tb, th * 0.2, e.pal.blue)
      hand(c, s.note || `CHAPTER ${s.idx + 1}`, tb.x + tw / 2, tb.y + th / 2, { size: th * 0.48, color: '#ffffff', align: 'center', font: 'bold' })
      const f = titleSize(e, s, 0.84)
      hand(c, s.text, cx, cy + s.box.h * 0.04, { size: f.size, color: e.pal.ink, align: 'center', k: prog(s.age, 0.3, 0.7), maxW: s.box.w * 0.84, maxLines: 2 })
      setFont(c, f.size)
      const w = Math.max(...f.lines.map((l) => c.measureText(l).width))
      rUnder(c, cx - w / 2, cx + w / 2, cy + s.box.h * 0.04 + (f.lines.length * f.size * 1.24) / 2 + f.size * 0.1, e.pal.red, Math.max(2, e.S * 0.006), 2, prog(s.age, 0.95, 0.35), e.S * 0.012)
    }
  },
  {
    id: 't05',
    name: '黑色撕纸大字（一条黑纸撕开压在纸上，白色粗字）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const f = titleSize(e, s, 0.78, 'bold')
      setFont(c, f.size, 'bold')
      const w = Math.max(...f.lines.map((l) => c.measureText(l).width)) + f.size * 1.4
      const h = f.lines.length * f.size * 1.3 + f.size * 0.8
      const k = easeOut(prog(s.age, 0, 0.45))
      c.save()
      c.beginPath()
      c.rect(cx - w / 2 - 4, cy - h, (w + 8) * k, h * 2)
      c.clip()
      around(c, cx, cy, -0.02, 1, () => {
        shadowOn(c, h * 0.1, h * 0.04, 0.3)
        c.fillStyle = '#1e1f24'
        tornPath(c, { x: cx - w / 2, y: cy - h / 2, w, h }, s.idx + 11, h * 0.05)
        c.fill()
        shadowOff(c)
      })
      c.restore()
      hand(c, s.text, cx, cy, { size: f.size, color: '#ffffff', align: 'center', font: 'bold', k: prog(s.age, 0.3, 0.4), maxW: w, maxLines: 2 })
      if (s.note) hand(c, s.note, cx, cy + h / 2 + f.size * 0.5, { size: f.size * 0.32, color: e.pal.ink, align: 'center', k: prog(s.age, 0.6, 0.3) })
    }
  },
  {
    id: 't06',
    name: '文件夹（马尼拉文件夹从下面推上来，标签上写标题）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const w = s.box.w * 0.74
      const h = Math.min(s.box.h * 0.66, w * 0.6)
      const k = easeOut(prog(s.age, 0, 0.5))
      const y = lerp(s.box.y + s.box.h, cy - h / 2, k)
      c.save()
      shadowOn(c, h * 0.06, h * 0.03, 0.25)
      c.fillStyle = '#e3c37e'
      c.beginPath()
      c.moveTo(cx - w / 2, y + h * 0.12)
      c.lineTo(cx - w / 2 + w * 0.04, y)
      c.lineTo(cx - w * 0.12, y)
      c.lineTo(cx - w * 0.08, y + h * 0.12)
      c.lineTo(cx + w / 2, y + h * 0.12)
      c.lineTo(cx + w / 2, y + h)
      c.lineTo(cx - w / 2, y + h)
      c.closePath()
      c.fill()
      shadowOff(c)
      c.restore()
      const f = fitFont(c, plain(s.text), w * 0.8, h * 0.4, h * 0.26)
      hand(c, s.text, cx, y + h * 0.56, { size: f.size, color: '#3a2a1d', align: 'center', k: prog(s.age, 0.45, 0.5), maxW: w * 0.8, maxLines: 2 })
      if (s.note) hand(c, s.note, cx - w * 0.32, y + h * 0.07, { size: h * 0.06, color: e.pal.id === 'classic' ? '#6b4f33' : e.pal.dark ? e.pal.card : e.pal.soft, align: 'center', k: prog(s.age, 0.5, 0.3) })
    }
  },
  {
    id: 't07',
    name: '丝带书签（左边垂下一条红丝带，标题写在旁边）',
    draw: (e, s) => {
      const c = e.ctx
      const [, cy] = mid(s.box)
      const rx = s.box.x + s.box.w * 0.14
      const rw = e.S * 0.05
      const k = easeOut(prog(s.age, 0, 0.5))
      const rh = s.box.h * 0.78 * k
      c.fillStyle = e.pal.red
      c.beginPath()
      c.moveTo(rx, s.box.y)
      c.lineTo(rx + rw, s.box.y)
      c.lineTo(rx + rw, s.box.y + rh)
      c.lineTo(rx + rw / 2, s.box.y + rh - rw * 0.5)
      c.lineTo(rx, s.box.y + rh)
      c.closePath()
      c.fill()
      const left = rx + rw + e.S * 0.05
      const f = fitFont(c, plain(s.text), s.box.x + s.box.w - left - e.S * 0.02, s.box.h * 0.4, Math.min(e.S * 0.15, s.box.h * 0.3))
      hand(c, s.text, left, cy, { size: f.size, color: e.pal.ink, k: prog(s.age, 0.35, 0.7), maxW: s.box.x + s.box.w - left, maxLines: 2 })
      if (s.note) hand(c, s.note, left, cy - f.size * 1.1 - (f.lines.length - 1) * f.size * 0.62, { size: f.size * 0.32, color: e.pal.red, k: prog(s.age, 0.3, 0.3) })
    }
  },
  {
    id: 't08',
    name: '荧光大标题（大字 + 荧光笔刷过 + 两颗小星星）',
    draw: (e, s) => {
      const c = e.ctx
      const [cx, cy] = mid(s.box)
      const f = titleSize(e, s, 0.86)
      setFont(c, f.size)
      const w = Math.max(...f.lines.map((l) => c.measureText(l).width))
      const lh = f.size * 1.24
      f.lines.forEach((_, i) => {
        const y = cy - ((f.lines.length - 1) * lh) / 2 + i * lh
        hlBand(c, cx - w / 2 - f.size * 0.15, y - f.size * 0.1, w + f.size * 0.3, f.size * 0.62, e.pal.hl, easeOut(prog(s.age, 0.5 + i * 0.2, 0.45)), i + 3)
      })
      hand(c, s.text, cx, cy, { size: f.size, color: e.pal.ink, align: 'center', k: prog(s.age, 0, 0.7), maxW: s.box.w * 0.86, maxLines: 2 })
      if (s.note) hand(c, s.note, cx, cy - (f.lines.length * lh) / 2 - f.size * 0.4, { size: f.size * 0.3, color: e.pal.soft, align: 'center', k: prog(s.age, 0.8, 0.3) })
    }
  },
  {
    id: 't09',
    name: '圆圈序号（一个手画的大圆圈里写序号，标题跟在后面）',
    draw: (e, s) => {
      const c = e.ctx
      const [, cy] = mid(s.box)
      const r = Math.min(s.box.h * 0.22, e.S * 0.12)
      const ox = s.box.x + s.box.w * 0.08 + r
      rEllipse(c, ox, cy, r, r, e.pal.red, Math.max(2, e.S * 0.006), s.idx + 6, easeInOut(prog(s.age, 0, 0.45)))
      hand(c, String(s.idx + 1).padStart(2, '0'), ox, cy, { size: r * 0.9, color: e.pal.red, align: 'center', font: 'bold', k: prog(s.age, 0.3, 0.3) })
      const left = ox + r + e.S * 0.05
      const f = fitFont(c, plain(s.text), s.box.x + s.box.w - left, s.box.h * 0.4, Math.min(e.S * 0.14, s.box.h * 0.3))
      hand(c, s.text, left, cy, { size: f.size, color: e.pal.ink, k: prog(s.age, 0.45, 0.6), maxW: s.box.x + s.box.w - left, maxLines: 2 })
      if (s.note) hand(c, s.note, left, cy + f.size * 0.6 + (f.lines.length * f.size * 0.62), { size: f.size * 0.3, color: e.pal.soft, k: prog(s.age, 0.8, 0.3) })
    }
  },
  {
    id: 't10',
    name: '索引卡标题（一张索引卡居中，标题写在红线下面）',
    draw: (e, s) => {
      const kw = NOTE_KW_DESIGNS.find((d) => d.id === 'k07')
      kw?.draw(e, { ...s, box: inset2(s.box, 0.04) })
    }
  }
]
const inset2 = (b: Box, f: number): Box => ({ x: b.x + b.w * f, y: b.y + b.h * f, w: b.w * (1 - 2 * f), h: b.h * (1 - 2 * f) })

// ── 字幕 ─────────────────────────────────────────────────────────────

export type SubSpec = { raw: string; t: number; d: number; zone: Box; over: 'paper' | 'video'; idx: number; size: number }

/** 字幕的字和底：先按字号折行（最多两行），返回行、行高、最宽 */
function subLayout(e: NE, s: SubSpec, font: 'marker' | 'bold' | 'mono' = 'marker'): { lines: string[]; lh: number; w: number; size: number } {
  const c = e.ctx
  const text = plain(s.raw)
  let size = s.size
  let lines: string[] = []
  for (let i = 0; i < 6; i += 1) {
    setFont(c, size, font)
    lines = wrapSub(c, text, s.zone.w * 0.92)
    if (lines.length <= 2) break
    size *= 0.88
  }
  setFont(c, size, font)
  const w = Math.max(...lines.map((l) => c.measureText(l).width), 1)
  return { lines: lines.slice(0, 2), lh: size * 1.28, w, size }
}
function wrapSub(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = []
  let line = ''
  for (const ch of text) {
    if (c.measureText(line + ch).width > maxW && line) {
      out.push(line)
      line = ch
    } else line += ch
  }
  if (line) out.push(line)
  return out
}

const subIn = (s: SubSpec): number => easeOut(prog(s.t, 0, 0.25))
/** 字一个个写出来（读到哪写到哪，最长 0.9 秒写完） */
const subWrite = (s: SubSpec): number => clamp01(s.t / Math.min(0.9, Math.max(0.3, s.d * 0.45)))
const inkOf = (e: NE, s: SubSpec): string => (s.over === 'video' ? '#ffffff' : e.pal.ink)

function subText(e: NE, s: SubSpec, L: { lines: string[]; lh: number; size: number }, color: string, k: number, font: 'marker' | 'bold' | 'mono' = 'marker', shadow = false): void {
  const cx = s.zone.x + s.zone.w / 2
  const cy = s.zone.y + s.zone.h / 2
  hand(e.ctx, L.lines.join('\n'), cx, cy, { size: L.size, color, align: 'center', font, k, lh: 1.28, shadow })
}
/** 字幕底块的框（以字幕区中心为准） */
const subBox = (s: SubSpec, L: { lines: string[]; lh: number; w: number; size: number }, padX = 0.7, padY = 0.35): Box => {
  const w = L.w + L.size * padX * 2
  const h = L.lines.length * L.lh + L.size * padY * 2
  return { x: s.zone.x + (s.zone.w - w) / 2, y: s.zone.y + (s.zone.h - h) / 2, w, h }
}

export const NOTE_SUB_DESIGNS: Array<Design<SubSpec>> = [
  { id: 's01', name: '手写逐字（墨色手写字读到哪写到哪；压在画面上是白字带投影）', draw: (e, s) => { const L = subLayout(e, s); subText(e, s, L, inkOf(e, s), subWrite(s), 'marker', s.over === 'video') } },
  {
    id: 's02',
    name: '荧光笔底（整句先写出来，荧光笔从左往右刷在字下面）',
    draw: (e, s) => {
      const L = subLayout(e, s)
      const b = subBox(s, L, 0.3, 0.1)
      L.lines.forEach((_, i) => hlBand(e.ctx, b.x, b.y + L.size * 0.1 + i * L.lh + L.size * 0.45, b.w, L.size * 0.6, e.pal.hl, easeOut(prog(s.t, 0.05, 0.35)), s.idx + i))
      subText(e, s, L, s.over === 'video' ? '#ffffff' : e.pal.ink, subIn(s), 'marker', s.over === 'video')
    }
  },
  { id: 's03', name: '胶带条（一条美纹胶带垫在字下面）', draw: (e, s) => { const L = subLayout(e, s); const b = subBox(s, L); tape(e.ctx, b.x + b.w / 2, b.y + b.h / 2, b.w * lerp(0.6, 1, subIn(s)), b.h, (s.idx % 2 ? 0.012 : -0.012), rgba('#f3e2b5', 0.94)); subText(e, s, L, '#2b2b2b', subWrite(s)) } },
  {
    id: 's04',
    name: '便利贴条（一长条便利贴，每句轻轻歪向另一边）',
    draw: (e, s) => {
      const L = subLayout(e, s)
      const b = subBox(s, L)
      around(e.ctx, b.x + b.w / 2, b.y + b.h / 2, s.idx % 2 ? 0.015 : -0.015, lerp(0.9, 1, easeBack(prog(s.t, 0, 0.3))), () => sticky(e.ctx, b, [e.pal.note, e.pal.note3, e.pal.note2][s.idx % 3] as string, 0.5))
      subText(e, s, L, '#26303f', subWrite(s))
    }
  },
  {
    id: 's05',
    name: '打字机标签（黑色标签带，白字一个个打出来）',
    draw: (e, s) => {
      const L = subLayout(e, s, 'mono')
      const b = subBox(s, L, 0.6, 0.3)
      fillRR(e.ctx, b, L.size * 0.15, '#1e1f24')
      const n = Math.ceil(plain(s.raw).length * clamp01(s.t / Math.min(1.2, s.d * 0.6)))
      const shown = plain(s.raw).slice(0, n)
      const lines = wrapSub(e.ctx, shown, s.zone.w * 0.92)
      hand(e.ctx, lines.join('\n'), b.x + b.w / 2, b.y + b.h / 2, { size: L.size, color: '#ffffff', align: 'center', font: 'mono', lh: 1.28 })
    }
  },
  {
    id: 's06',
    name: '下划线跟读（字下面一道红线跟着这句话走完）',
    draw: (e, s) => {
      const L = subLayout(e, s)
      subText(e, s, L, inkOf(e, s), subIn(s), 'marker', s.over === 'video')
      const b = subBox(s, L, 0, 0)
      rUnder(e.ctx, b.x, b.x + b.w, b.y + b.h + L.size * 0.1, e.pal.red, Math.max(2, L.size * 0.08), s.idx, clamp01(s.t / Math.max(0.4, s.d)))
    }
  },
  { id: 's07', name: '白纸片（一张带投影的白纸片托着字）', draw: (e, s) => { const L = subLayout(e, s); const b = subBox(s, L); e.ctx.save(); e.ctx.globalAlpha *= subIn(s); card(e.ctx, b, '#fffdf8', { r: L.size * 0.12 }); e.ctx.restore(); subText(e, s, L, '#26303f', subWrite(s)) } },
  {
    id: 's08',
    name: '撕纸条（左右撕边的白纸条）',
    draw: (e, s) => {
      const c = e.ctx
      const L = subLayout(e, s, 'bold')
      const b = subBox(s, L)
      c.save()
      c.globalAlpha *= subIn(s)
      shadowOn(c, b.h * 0.2, b.h * 0.06, 0.2)
      c.fillStyle = '#fffdf8'
      tornPath(c, b, s.idx + 21, b.h * 0.08, 'lr')
      c.fill()
      c.restore()
      subText(e, s, L, '#1f2430', 1, 'bold')
    }
  },
  {
    id: 's09',
    name: '红笔批注（红色手写字，下面一道波浪线）',
    draw: (e, s) => {
      const L = subLayout(e, s)
      subText(e, s, L, s.over === 'video' ? '#ffd0c8' : e.pal.red, subWrite(s), 'marker', s.over === 'video')
      const b = subBox(s, L, 0, 0)
      rUnder(e.ctx, b.x, b.x + b.w, b.y + b.h + L.size * 0.12, s.over === 'video' ? '#ffd0c8' : e.pal.red, Math.max(1.5, L.size * 0.05), s.idx, prog(s.t, 0.2, 0.5), L.size * 0.2)
    }
  },
  { id: 's10', name: '黑条白字（半透明黑色圆角条，清楚稳重）', draw: (e, s) => { const L = subLayout(e, s, 'bold'); const b = subBox(s, L, 0.6, 0.28); fillRR(e.ctx, b, L.size * 0.4, `rgba(20,22,28,${(0.82 * subIn(s)).toFixed(3)})`); subText(e, s, L, '#ffffff', 1, 'bold') } }
]

export const noteKw = (id: string): Design<WordSpec> | undefined => NOTE_KW_DESIGNS.find((d) => d.id === id)
export const noteTitle = (id: string): Design<WordSpec> | undefined => NOTE_TITLE_DESIGNS.find((d) => d.id === id)
export const noteSub = (id: string): Design<SubSpec> | undefined => NOTE_SUB_DESIGNS.find((d) => d.id === id)
