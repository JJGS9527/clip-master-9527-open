/**
 * 「便利签」的画面零件：
 * - 单张素材 m01–m12、多张素材 g01–g10（照片 / 视频以拍立得、回形针、胶带、胶片、手绘手机框……的样子贴在纸上）；
 * - 主画面小窗 w01–w10（出 B-roll 时口播缩成的圆形 / 方形小窗：干净的白边 + 柔和投影，不画手绘圈）；
 * - 重点句推近 z01–z10（没有插内容时口播整屏推近：暗角 / 取景框 / 电影黑边 / 角标……，不在脸上画东西）；
 * - 手绘装饰 h01–h12（画在内容外沿：星星、箭头、螺旋、闪光线……不压住内容）；
 * - 无真人时两段 B-roll 之间的句子版式 v01–v10（当前这句话的动态排版：荧光笔扫过 / 逐字弹出 / 引号卡片 / 打字机……，不用卡通角色）。
 */
import {
  arOf,
  fitFont,
  rrPath,
  setFont,
  around,
  card,
  clamp01,
  easeBack,
  easeInOut,
  easeOut,
  fillRR,
  fitIn,
  hand,
  hashN,
  hlBand,
  inset,
  lerp,
  paperclip,
  pictInto,
  pin,
  prog,
  rArrow,
  rEllipse,
  rLine,
  rRect,
  rgba,
  shadowOff,
  shadowOn,
  sticky,
  strokePts,
  tape,
  tornPath,
  type Box,
  type Ctx,
  type NE,
  type Pict
} from './fxNoteKit'

export type MatSpec = { picts: Pict[]; label: string; age: number; life: number; box: Box; idx: number }
type MatDesign = { id: string; name: string; draw: (e: NE, s: MatSpec) => void }

/** 素材停着也慢慢推近（1 → 1.08），视频本身在动，图片靠这个不死 */
const drift = (s: MatSpec): number => 1 + 0.08 * easeInOut(clamp01(s.age / Math.max(2, s.life)))
const first = (s: MatSpec): Pict | null => s.picts[0] ?? null
const lw = (e: NE): number => Math.max(2, e.S * 0.004)

function polaroid(e: NE, b: Box, p: Pict | null, z: number, label: string): void {
  const c = e.ctx
  const pad = b.w * 0.06
  card(c, b, '#fffefb', { r: b.w * 0.01, shadow: 0.25 })
  const pb = { x: b.x + pad, y: b.y + pad, w: b.w - pad * 2, h: b.h - pad * 2 - b.h * 0.14 }
  pictInto(c, p, pb, z)
  if (label) hand(c, label, b.x + b.w / 2, b.y + b.h - b.h * 0.09, { size: b.h * 0.065, color: e.pal.ink, align: 'center', maxW: b.w * 0.86, maxLines: 1 })
}
/** 拍立得的外框：照片比例再加下边宽的一截（太宽的素材按 1.4 算，拍立得不会扁成一条） */
const polaroidBox = (area: Box, ar: number): Box => fitIn(area, Math.min(1.4, Math.max(0.6, ar)) * 0.86, 0.9)

export const NOTE_MAT_DESIGNS: MatDesign[] = [
  {
    id: 'm01',
    name: '拍立得 + 胶带（白边拍立得落下来，上沿一条胶带，下边写说明）',
    draw: (e, s) => {
      const b = polaroidBox(s.box, arOf(first(s)))
      const k = easeBack(prog(s.age, 0, 0.5), 1.3)
      const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2]
      around(e.ctx, cx, cy, lerp(0.2, -0.03, k), lerp(1.25, 1, k), () => {
        e.ctx.save()
        e.ctx.globalAlpha *= clamp01(k * 3)
        polaroid(e, b, first(s), drift(s), s.label)
        tape(e.ctx, cx, b.y + b.h * 0.01, b.w * 0.32, b.h * 0.07, -0.04, e.pal.tape)
        e.ctx.restore()
      })
    }
  },
  {
    id: 'm02',
    name: '回形针夹着（白边照片从右边滑进来，左上角一枚回形针）',
    draw: (e, s) => {
      const p = first(s)
      const b = fitIn(s.box, arOf(p), 0.86)
      const k = easeOut(prog(s.age, 0, 0.5))
      const dx = lerp(s.box.w * 0.6, 0, k)
      const bb = { ...b, x: b.x + dx }
      around(e.ctx, bb.x + bb.w / 2, bb.y + bb.h / 2, 0.02, 1, () => {
        card(e.ctx, inset(bb, -bb.w * 0.025), '#ffffff', { r: 2 })
        pictInto(e.ctx, p, bb, drift(s))
        paperclip(e.ctx, bb.x + bb.w * 0.1, bb.y + bb.h * 0.02, Math.min(bb.w, bb.h) * 0.26, -0.15)
      })
      if (s.label) hand(e.ctx, s.label, b.x + b.w / 2 + dx, b.y + b.h + e.S * 0.04, { size: e.S * 0.032, color: e.pal.ink, align: 'center', k: prog(s.age, 0.5, 0.4) })
    }
  },
  {
    id: 'm03',
    name: '相角贴（照片四角插进黑色相角，像贴在相册里）',
    draw: (e, s) => {
      const c = e.ctx
      const p = first(s)
      const b = fitIn(s.box, arOf(p), 0.84)
      const k = easeOut(prog(s.age, 0, 0.45))
      around(c, b.x + b.w / 2, b.y + b.h / 2, 0, lerp(0.92, 1, k), () => {
        c.save()
        c.globalAlpha *= k
        shadowOn(c, b.w * 0.03, b.w * 0.01, 0.2)
        pictInto(c, p, b, drift(s))
        shadowOff(c)
        const cs = Math.min(b.w, b.h) * 0.14
        c.fillStyle = '#2a2a2e'
        for (const [x, y, sx, sy] of [[b.x, b.y, 1, 1], [b.x + b.w, b.y, -1, 1], [b.x + b.w, b.y + b.h, -1, -1], [b.x, b.y + b.h, 1, -1]] as const) {
          c.beginPath()
          c.moveTo(x - sx * cs * 0.15, y - sy * cs * 0.15)
          c.lineTo(x + sx * cs, y - sy * cs * 0.15)
          c.lineTo(x - sx * cs * 0.15, y + sy * cs)
          c.closePath()
          c.fill()
        }
        c.restore()
      })
      if (s.label) hand(c, s.label, b.x + b.w / 2, b.y + b.h + e.S * 0.04, { size: e.S * 0.032, color: e.pal.ink, align: 'center', k: prog(s.age, 0.4, 0.4) })
    }
  },
  {
    id: 'm04',
    name: '四角胶带（画面转着贴上来，四个角各压一截胶带）',
    draw: (e, s) => {
      const p = first(s)
      const b = fitIn(s.box, arOf(p), 0.84)
      const k = easeBack(prog(s.age, 0, 0.5))
      const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2]
      around(e.ctx, cx, cy, lerp(-0.25, 0.015, k), lerp(0.7, 1, k), () => {
        e.ctx.save()
        e.ctx.globalAlpha *= clamp01(k * 3)
        card(e.ctx, b, '#ffffff', { r: 1, shadow: 0.22 })
        pictInto(e.ctx, p, inset(b, b.w * 0.015), drift(s))
        const tw = Math.min(b.w, b.h) * 0.26
        for (const [x, y, r] of [[b.x, b.y, -0.7], [b.x + b.w, b.y, 0.7], [b.x + b.w, b.y + b.h, -0.7], [b.x, b.y + b.h, 0.7]] as const) tape(e.ctx, x, y, tw, tw * 0.3, r, e.pal.tape)
        e.ctx.restore()
      })
    }
  },
  {
    id: 'm05',
    name: '撕边照片（照片从左往右撕开露出来，边缘毛毛的）',
    draw: (e, s) => {
      const c = e.ctx
      const p = first(s)
      const b = fitIn(s.box, arOf(p), 0.86)
      const k = easeOut(prog(s.age, 0, 0.6))
      c.save()
      c.beginPath()
      c.rect(b.x - 10, b.y - 10, (b.w + 20) * k, b.h + 20)
      c.clip()
      shadowOn(c, b.w * 0.03, b.w * 0.012, 0.22)
      c.fillStyle = '#fffdf8'
      tornPath(c, inset(b, -b.w * 0.02), s.idx + 3, b.w * 0.012)
      c.fill()
      shadowOff(c)
      tornPath(c, b, s.idx + 5, b.w * 0.01)
      c.clip()
      pictInto(c, p, b, drift(s))
      c.restore()
      if (s.label) hand(c, s.label, b.x + b.w / 2, b.y + b.h + e.S * 0.04, { size: e.S * 0.032, color: e.pal.ink, align: 'center', k: prog(s.age, 0.6, 0.4) })
    }
  },
  {
    id: 'm06',
    name: '图钉钉着（照片挂在一颗图钉上，轻轻晃）',
    draw: (e, s) => {
      const p = first(s)
      const b = fitIn({ ...s.box, y: s.box.y + s.box.h * 0.06, h: s.box.h * 0.94 }, arOf(p), 0.84)
      const px = b.x + b.w / 2
      const py = b.y + b.h * 0.04
      const swing = Math.sin(s.age * 4) * 0.08 * Math.exp(-s.age * 1.2) + Math.sin(s.age * 1.3) * 0.006
      const drop = easeBack(prog(s.age, 0, 0.45))
      around(e.ctx, px, py, swing, 1, () => {
        e.ctx.save()
        e.ctx.globalAlpha *= clamp01(drop * 3)
        e.ctx.translate(0, lerp(-s.box.h * 0.3, 0, drop))
        card(e.ctx, inset(b, -b.w * 0.03), '#ffffff', { r: 2, shadow: 0.25 })
        pictInto(e.ctx, p, b, drift(s))
        e.ctx.restore()
      })
      pin(e.ctx, px, py, e.S * 0.014, e.pal.red)
      if (s.label) hand(e.ctx, s.label, px, b.y + b.h + e.S * 0.05, { size: e.S * 0.032, color: e.pal.ink, align: 'center', k: prog(s.age, 0.5, 0.4) })
    }
  },
  {
    id: 'm07',
    name: '胶片条（一段胶片横着滑进来，画面在胶片格子里）',
    draw: (e, s) => {
      const c = e.ctx
      const p = first(s)
      const fw = s.box.w * 0.94
      const fh = Math.min(s.box.h * 0.8, fw / Math.max(1.2, arOf(p)) + fw * 0.12)
      const k = easeOut(prog(s.age, 0, 0.55))
      const x = lerp(s.box.x + s.box.w, s.box.x + (s.box.w - fw) / 2, k)
      const y = s.box.y + (s.box.h - fh) / 2
      fillRR(c, { x, y, w: fw, h: fh }, 4, '#1c1c20')
      const hole = fh * 0.06
      c.fillStyle = '#f2eee4'
      for (let hx = x + hole; hx < x + fw - hole; hx += hole * 2.2) {
        c.fillRect(hx, y + hole * 0.6, hole, hole)
        c.fillRect(hx, y + fh - hole * 1.6, hole, hole)
      }
      pictInto(c, p, { x: x + fw * 0.04, y: y + hole * 2.3, w: fw * 0.92, h: fh - hole * 4.6 }, drift(s))
      if (s.label) hand(c, s.label, s.box.x + s.box.w / 2, y + fh + e.S * 0.04, { size: e.S * 0.032, color: e.pal.ink, align: 'center', k: prog(s.age, 0.6, 0.4) })
    }
  },
  {
    id: 'm08',
    name: '手绘手机框（画面装进一台手画的手机里，屏幕上的内容在动）',
    draw: (e, s) => {
      const c = e.ctx
      const h = s.box.h * 0.94
      const w = Math.min(s.box.w * 0.6, h * 0.52)
      const b = { x: s.box.x + (s.box.w - w) / 2, y: s.box.y + (s.box.h - h) / 2, w, h }
      const k = easeOut(prog(s.age, 0, 0.5))
      around(c, b.x + w / 2, b.y + h / 2, 0.03 * (1 - k), lerp(0.85, 1, k), () => {
        c.save()
        c.globalAlpha *= k
        fillRR(c, b, w * 0.12, '#fffdf8')
        pictInto(c, first(s), { x: b.x + w * 0.07, y: b.y + h * 0.08, w: w * 0.86, h: h * 0.84 }, drift(s), w * 0.04)
        rRect(c, b, e.pal.ink, lw(e) * 1.2, s.idx + 2, clamp01(prog(s.age, 0, 0.6)))
        rLine(c, b.x + w * 0.38, b.y + h * 0.04, b.x + w * 0.62, b.y + h * 0.04, e.pal.ink, lw(e), 4)
        c.restore()
      })
      if (s.label) hand(c, s.label, b.x + w + e.S * 0.03, b.y + h * 0.2, { size: e.S * 0.032, color: e.pal.red, k: prog(s.age, 0.6, 0.4), maxW: s.box.x + s.box.w - b.x - w - e.S * 0.04 })
    }
  },
  {
    id: 'm09',
    name: '手绘浏览器窗（手画的网页窗口：三个小圆点、地址栏，画面在窗里）',
    draw: (e, s) => {
      const c = e.ctx
      const p = first(s)
      const b = fitIn(s.box, Math.max(1.2, arOf(p)), 0.9)
      const bar = b.h * 0.12
      const k = easeOut(prog(s.age, 0, 0.45))
      c.save()
      c.globalAlpha *= k
      fillRR(c, b, b.h * 0.03, '#fffdf8')
      pictInto(c, p, { x: b.x + 2, y: b.y + bar, w: b.w - 4, h: b.h - bar - 2 }, drift(s))
      c.restore()
      rRect(c, b, e.pal.ink, lw(e), s.idx + 6, prog(s.age, 0, 0.5))
      rLine(c, b.x, b.y + bar, b.x + b.w, b.y + bar, e.pal.ink, lw(e), 3, prog(s.age, 0.2, 0.3))
        ;[e.pal.red, '#e7b43a', e.pal.green].forEach((col, i) => {
          c.fillStyle = col
          c.beginPath()
          c.arc(b.x + bar * (0.6 + i * 0.6), b.y + bar / 2, bar * 0.16, 0, Math.PI * 2)
          c.fill()
        })
      rRect(c, { x: b.x + b.w * 0.28, y: b.y + bar * 0.25, w: b.w * 0.5, h: bar * 0.5 }, rgba(e.pal.ink, 0.5), lw(e) * 0.6, 8, prog(s.age, 0.3, 0.3))
      if (s.label) hand(c, s.label, b.x + b.w * 0.3, b.y + bar / 2, { size: bar * 0.32, color: e.pal.soft, k: prog(s.age, 0.5, 0.4), maxW: b.w * 0.46, maxLines: 1 })
    }
  },
  {
    id: 'm10',
    name: '便利贴底（画面贴在一张大便利贴上，便利贴拍下来）',
    draw: (e, s) => {
      const p = first(s)
      const b = fitIn(s.box, arOf(p) * 1.05, 0.9)
      const k = easeBack(prog(s.age, 0, 0.45))
      const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2]
      around(e.ctx, cx, cy, -0.025, lerp(1.25, 1, k), () => {
        e.ctx.save()
        e.ctx.globalAlpha *= clamp01(k * 3)
        sticky(e.ctx, b, [e.pal.note, e.pal.note3, e.pal.note2][s.idx % 3] as string)
        const pb = { x: b.x + b.w * 0.07, y: b.y + b.h * 0.08, w: b.w * 0.86, h: b.h * (s.label ? 0.72 : 0.84) }
        pictInto(e.ctx, p, pb, drift(s))
        if (s.label) hand(e.ctx, s.label, cx, b.y + b.h * 0.9, { size: b.h * 0.07, color: '#26303f', align: 'center', maxW: b.w * 0.86, maxLines: 1 })
        e.ctx.restore()
      })
    }
  },
  {
    id: 'm11',
    name: '剪报（一块撕下来的报纸：标题一行、几道字行，画面嵌在里面）',
    draw: (e, s) => {
      const c = e.ctx
      const p = first(s)
      const b = fitIn(s.box, 0.95, 0.94)
      const k = easeOut(prog(s.age, 0, 0.5))
      around(c, b.x + b.w / 2, b.y + b.h / 2, lerp(-0.15, -0.02, k), lerp(0.8, 1, k), () => {
        c.save()
        c.globalAlpha *= k
        shadowOn(c, b.w * 0.03, b.w * 0.012, 0.22)
        c.fillStyle = '#ece8dc'
        tornPath(c, b, s.idx + 7, b.w * 0.012)
        c.fill()
        shadowOff(c)
        hand(c, s.label || 'NEWS', b.x + b.w * 0.07, b.y + b.h * 0.1, { size: b.h * 0.07, color: e.pal.id === 'classic' ? '#1e1e1e' : e.pal.dark ? e.pal.card : e.pal.ink, font: 'bold', maxW: b.w * 0.86, maxLines: 1 })
        pictInto(c, p, { x: b.x + b.w * 0.07, y: b.y + b.h * 0.18, w: b.w * 0.86, h: b.h * 0.52 }, drift(s))
        c.fillStyle = 'rgba(40,40,40,0.25)'
        for (let i = 0; i < 6; i += 1) c.fillRect(b.x + b.w * 0.07, b.y + b.h * (0.76 + i * 0.035), b.w * (0.86 - (i === 5 ? 0.3 : 0)), Math.max(1, b.h * 0.008))
        c.restore()
      })
    }
  },
  {
    id: 'm12',
    name: '翻页露出（一页纸从左边翻过来，翻开就是画面）',
    draw: (e, s) => {
      const c = e.ctx
      const p = first(s)
      const b = fitIn(s.box, arOf(p), 0.86)
      const k = easeInOut(prog(s.age, 0, 0.6))
      card(c, inset(b, -b.w * 0.02), '#fffdf8', { r: 2, shadow: 0.2 })
      pictInto(c, p, b, drift(s))
      if (k < 1) {
        const fx = b.x + b.w * k
        c.save()
        c.fillStyle = '#f4efe2'
        c.fillRect(fx, b.y - b.w * 0.02, b.x + b.w + b.w * 0.02 - fx, b.h + b.w * 0.04)
        const gr = c.createLinearGradient(fx, 0, fx + b.w * 0.08, 0)
        gr.addColorStop(0, 'rgba(0,0,0,0.25)')
        gr.addColorStop(1, 'rgba(0,0,0,0)')
        c.fillStyle = gr
        c.fillRect(fx, b.y, b.w * 0.08, b.h)
        c.restore()
      }
      if (s.label) hand(c, s.label, b.x + b.w / 2, b.y + b.h + e.S * 0.045, { size: e.S * 0.032, color: e.pal.ink, align: 'center', k: prog(s.age, 0.6, 0.4) })
    }
  }
]

// ── 多张素材 ─────────────────────────────────────────────────────────

/** 网格里第 i 个格子 */
function cellOf(area: Box, n: number, i: number, gap = 0.06): Box {
  const cols = n <= 2 ? n : n <= 4 ? 2 : 3
  const rows = Math.ceil(n / cols)
  const cw = area.w / cols
  const ch = area.h / rows
  const r = Math.floor(i / cols)
  const cIdx = i % cols
  const lastRow = r === rows - 1 ? n - r * cols : cols
  const off = ((cols - lastRow) * cw) / 2
  return { x: area.x + off + cw * cIdx + cw * gap, y: area.y + ch * r + ch * gap, w: cw * (1 - gap * 2), h: ch * (1 - gap * 2) }
}
const fallbackPicts = (s: MatSpec): Array<Pict | null> => (s.picts.length ? s.picts : [null, null, null])

export const NOTE_MULTI_DESIGNS: MatDesign[] = [
  {
    id: 'g01',
    name: '拍立得散落（几张拍立得一张张落在纸上，歪着叠在一起）',
    draw: (e, s) => {
      const ps = fallbackPicts(s)
      const n = ps.length
      ps.forEach((p, i) => {
        const k = easeBack(prog(s.age, i * 0.28, 0.45), 1.2)
        if (k <= 0) return
        const cell = cellOf(s.box, n, i, 0.02)
        const b = fitIn(cell, 0.86, 0.96)
        const rot = (hashN(i, 5) - 0.5) * 0.3
        around(e.ctx, b.x + b.w / 2, b.y + b.h / 2, rot * k, lerp(1.3, 1, k), () => {
          e.ctx.save()
          e.ctx.globalAlpha *= clamp01(k * 3)
          polaroid(e, b, p, drift(s), '')
          e.ctx.restore()
        })
      })
    }
  },
  {
    id: 'g02',
    name: '软木板钉照片（照片一张张钉上去，每张一颗彩色图钉）',
    draw: (e, s) => {
      const ps = fallbackPicts(s)
      const cols = [e.pal.red, e.pal.blue, e.pal.green, '#e7b43a', '#8a5cc2', e.pal.red]
      ps.forEach((p, i) => {
        const k = easeOut(prog(s.age, i * 0.25, 0.4))
        if (k <= 0) return
        const b = fitIn(cellOf(s.box, ps.length, i), arOf(p), 0.9)
        around(e.ctx, b.x + b.w / 2, b.y, (hashN(i, 3) - 0.5) * 0.12, 1, () => {
          e.ctx.save()
          e.ctx.globalAlpha *= k
          card(e.ctx, inset(b, -b.w * 0.03), '#ffffff', { r: 1, shadow: 0.25 })
          pictInto(e.ctx, p, b, drift(s))
          e.ctx.restore()
        })
        pin(e.ctx, b.x + b.w / 2, b.y + b.h * 0.02, e.S * 0.012, cols[i % cols.length] as string)
      })
    }
  },
  {
    id: 'g03',
    name: '胶带拼贴网格（整齐的网格，每张上沿一截胶带）',
    draw: (e, s) => {
      const ps = fallbackPicts(s)
      ps.forEach((p, i) => {
        const k = easeOut(prog(s.age, i * 0.18, 0.4))
        if (k <= 0) return
        const b = cellOf(s.box, ps.length, i, 0.07)
        e.ctx.save()
        e.ctx.globalAlpha *= k
        e.ctx.translate(0, (1 - k) * e.S * 0.04)
        card(e.ctx, inset(b, -b.w * 0.02), '#ffffff', { r: 1 })
        pictInto(e.ctx, p, b, drift(s))
        tape(e.ctx, b.x + b.w / 2, b.y, b.w * 0.36, b.h * 0.1, (i % 2 ? 0.05 : -0.05), e.pal.tape)
        e.ctx.restore()
      })
    }
  },
  {
    id: 'g04',
    name: '叠放轮换（一叠照片，最上面那张隔一会儿滑走露出下一张）',
    draw: (e, s) => {
      const ps = fallbackPicts(s)
      const n = ps.length
      const step = Math.max(0.9, (s.life - 0.6) / n)
      const cur = Math.min(n - 1, Math.floor(s.age / step))
      const out = prog(s.age - cur * step, step - 0.35, 0.35)
      for (let j = n - 1; j >= cur; j -= 1) {
        const p = ps[j] ?? null
        const b = fitIn(s.box, arOf(p), 0.84 - (j - cur) * 0.03)
        const rot = (j - cur) * 0.05 * (j % 2 ? 1 : -1)
        const dx = j === cur && cur < n - 1 ? easeInOut(out) * s.box.w * 0.8 : 0
        around(e.ctx, b.x + b.w / 2 + dx, b.y + b.h / 2, rot + (j === cur ? out * 0.2 : 0), 1, () => {
          card(e.ctx, inset({ ...b, x: b.x + dx }, -b.w * 0.025), '#ffffff', { r: 1, shadow: 0.25 })
          pictInto(e.ctx, p, { ...b, x: b.x + dx }, drift(s))
        })
      }
    }
  },
  {
    id: 'g05',
    name: '胶片横滚（一长条胶片从右往左慢慢走过）',
    draw: (e, s) => {
      const c = e.ctx
      const ps = fallbackPicts(s)
      const fh = Math.min(s.box.h * 0.62, s.box.w * 0.36)
      const fw = fh * 1.3
      const y = s.box.y + (s.box.h - fh) / 2
      const total = fw * ps.length
      const off = lerp(s.box.w, -(total - s.box.w * 0.9), clamp01(s.age / Math.max(2, s.life)))
      c.save()
      c.beginPath()
      c.rect(s.box.x, y - 4, s.box.w, fh + 8)
      c.clip()
      fillRR(c, { x: s.box.x + off - fw * 0.1, y, w: total + fw * 0.2, h: fh }, 4, '#1c1c20')
      const hole = fh * 0.06
      c.fillStyle = '#f2eee4'
      for (let hx = s.box.x + off; hx < s.box.x + off + total; hx += hole * 2.2) {
        c.fillRect(hx, y + hole * 0.6, hole, hole)
        c.fillRect(hx, y + fh - hole * 1.6, hole, hole)
      }
      ps.forEach((p, i) => pictInto(c, p, { x: s.box.x + off + fw * i + fw * 0.05, y: y + hole * 2.3, w: fw * 0.9, h: fh - hole * 4.6 }, 1))
      c.restore()
    }
  },
  {
    id: 'g06',
    name: '手绘分屏对比（两张并排，各自手画框，中间一个大大的 VS）',
    draw: (e, s) => {
      const c = e.ctx
      const ps = fallbackPicts(s).slice(0, 2)
      const half = { ...s.box, w: s.box.w * 0.44 }
      ps.forEach((p, i) => {
        const area = { ...half, x: s.box.x + (i ? s.box.w * 0.56 : 0) }
        const b = fitIn(area, arOf(p), 0.94)
        const k = easeOut(prog(s.age, i * 0.3, 0.45))
        c.save()
        c.globalAlpha *= k
        pictInto(c, p, b, drift(s))
        c.restore()
        rRect(c, b, i ? e.pal.green : e.pal.red, lw(e) * 1.2, i + 3, prog(s.age, i * 0.3, 0.6))
      })
      const vk = easeBack(prog(s.age, 0.6, 0.35))
      around(c, s.box.x + s.box.w / 2, s.box.y + s.box.h / 2, -0.1, Math.max(0.01, vk), () => hand(c, 'VS', s.box.x + s.box.w / 2, s.box.y + s.box.h / 2, { size: s.box.w * 0.08, color: e.pal.ink, align: 'center', font: 'bold' }))
    }
  },
  {
    id: 'g07',
    name: '一大两小剪贴（左边一张大的，右边两张小的叠着，都是撕边）',
    draw: (e, s) => {
      const c = e.ctx
      const ps = fallbackPicts(s)
      const slots: Box[] = [
        { x: s.box.x, y: s.box.y + s.box.h * 0.05, w: s.box.w * 0.6, h: s.box.h * 0.9 },
        { x: s.box.x + s.box.w * 0.62, y: s.box.y, w: s.box.w * 0.38, h: s.box.h * 0.48 },
        { x: s.box.x + s.box.w * 0.62, y: s.box.y + s.box.h * 0.52, w: s.box.w * 0.38, h: s.box.h * 0.48 }
      ]
      slots.forEach((slot, i) => {
        const p = ps[i] ?? ps[0] ?? null
        const b = fitIn(slot, arOf(p), 0.94)
        const k = easeOut(prog(s.age, i * 0.25, 0.45))
        if (k <= 0) return
        around(c, b.x + b.w / 2, b.y + b.h / 2, (i - 1) * 0.03, lerp(0.85, 1, k), () => {
          c.save()
          c.globalAlpha *= k
          shadowOn(c, b.w * 0.03, b.w * 0.01, 0.22)
          c.fillStyle = '#fffdf8'
          tornPath(c, inset(b, -b.w * 0.025), i + 3, b.w * 0.01)
          c.fill()
          shadowOff(c)
          pictInto(c, p, b, drift(s))
          c.restore()
        })
      })
    }
  },
  {
    id: 'g08',
    name: '照片墙连线（照片钉成一面墙，红线一根根把它们连起来）',
    draw: (e, s) => {
      const c = e.ctx
      const ps = fallbackPicts(s)
      const pts: Array<[number, number]> = []
      ps.forEach((p, i) => {
        const cell = cellOf(s.box, ps.length, i, 0.1)
        const b = fitIn(cell, arOf(p), 0.86)
        const k = easeOut(prog(s.age, i * 0.22, 0.4))
        pts.push([b.x + b.w / 2, b.y + b.h * 0.04])
        if (k <= 0) return
        c.save()
        c.globalAlpha *= k
        card(c, inset(b, -b.w * 0.03), '#ffffff', { r: 1, shadow: 0.25 })
        pictInto(c, p, b, drift(s))
        c.restore()
      })
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i] as [number, number]
        const b = pts[i + 1] as [number, number]
        rLine(c, a[0], a[1], b[0], b[1], e.pal.red, lw(e) * 0.7, i + 4, prog(s.age, 0.4 + i * 0.25, 0.3))
      }
      pts.forEach(([x, y]) => pin(c, x, y, e.S * 0.011, e.pal.red))
    }
  },
  {
    id: 'g09',
    name: '翻页相册（相册一页页翻，每页一张）',
    draw: (e, s) => {
      const c = e.ctx
      const ps = fallbackPicts(s)
      const n = ps.length
      const step = Math.max(0.9, (s.life - 0.4) / n)
      const cur = Math.min(n - 1, Math.floor(s.age / step))
      const flip = easeInOut(prog(s.age - cur * step, 0, 0.5))
      const b = { x: s.box.x + s.box.w * 0.04, y: s.box.y + s.box.h * 0.06, w: s.box.w * 0.92, h: s.box.h * 0.88 }
      card(c, b, '#f4efe2', { r: 4, shadow: 0.25 })
      rLine(c, b.x + b.w / 2, b.y, b.x + b.w / 2, b.y + b.h, 'rgba(0,0,0,0.25)', 2, 1)
      const left = ps[Math.max(0, cur - 1)] ?? null
      const right = ps[cur] ?? null
      pictInto(c, cur > 0 ? left : null, fitIn({ ...b, w: b.w / 2 }, arOf(left), 0.84), 1)
      if (cur === 0) {
        c.fillStyle = '#f4efe2'
        c.fillRect(b.x + 2, b.y + 2, b.w / 2 - 4, b.h - 4)
      }
      const rb = fitIn({ ...b, x: b.x + b.w / 2, w: b.w / 2 }, arOf(right), 0.84)
      c.save()
      c.translate(b.x + b.w / 2, 0)
      c.scale(Math.max(0.02, flip), 1)
      c.translate(-(b.x + b.w / 2), 0)
      pictInto(c, right, rb, drift(s))
      c.restore()
    }
  },
  {
    id: 'g10',
    name: '便利贴贴满（每张素材贴在一张小便利贴上，啪啪啪贴满）',
    draw: (e, s) => {
      const ps = fallbackPicts(s)
      ps.forEach((p, i) => {
        const k = easeBack(prog(s.age, i * 0.2, 0.4))
        if (k <= 0) return
        const cell = cellOf(s.box, ps.length, i, 0.05)
        const side = Math.min(cell.w, cell.h)
        const b = { x: cell.x + (cell.w - side) / 2, y: cell.y + (cell.h - side) / 2, w: side, h: side }
        around(e.ctx, b.x + side / 2, b.y + side / 2, (hashN(i, 9) - 0.5) * 0.16, lerp(1.3, 1, k), () => {
          e.ctx.save()
          e.ctx.globalAlpha *= clamp01(k * 3)
          sticky(e.ctx, b, [e.pal.note, e.pal.note2, e.pal.note3][i % 3] as string, 0.6)
          pictInto(e.ctx, p, inset(b, side * 0.09), drift(s))
          e.ctx.restore()
        })
      })
    }
  }
]

// ── 主画面小窗 ───────────────────────────────────────────────────────

/**
 * 小窗：shape 决定口播剪成圆形还是方形（r = 圆角占边长的比例），
 * under 画在口播底下（框、底纸、投影），over 画在口播上面（胶带、墨圈、星星），k = 变成小窗的进度。
 */
export type WinDesign = { id: string; name: string; shape: 'circle' | 'square'; r: number; under: (e: NE, b: Box, k: number) => void; over: (e: NE, b: Box, k: number, age: number) => void }
const none = (): void => undefined
const ring = (e: NE, b: Box, color: string, w: number, a = 1): void => {
  const c = e.ctx
  c.save()
  c.globalAlpha *= a
  c.strokeStyle = color
  c.lineWidth = w
  c.beginPath()
  c.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 + w / 2, 0, Math.PI * 2)
  c.stroke()
  c.restore()
}
const sparkle = (c: Ctx, x: number, y: number, r: number, color: string): void => {
  c.save()
  c.fillStyle = color
  c.beginPath()
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4
    const rr = i % 2 ? r * 0.28 : r
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
  }
  c.closePath()
  c.fill()
  c.restore()
}

/** 小窗底下的白边圆 / 圆角卡（pad = 白边占边长的比例，k = 变成小窗的进度） */
function winDisc(e: NE, b: Box, k: number, fill: string, pad: number, shadow = 0.26): void {
  const c = e.ctx
  c.save()
  shadowOn(c, b.w * 0.09, b.w * 0.03, shadow * k)
  c.fillStyle = fill
  c.beginPath()
  c.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 + b.w * pad * k, 0, Math.PI * 2)
  c.fill()
  c.restore()
}
function winCard(e: NE, b: Box, k: number, fill: string, pad: number, rFrac: number, shadow = 1): void {
  const c = e.ctx
  c.save()
  shadowOn(c, b.w * 0.08, b.w * 0.028, 0.24 * k * shadow)
  fillRR(c, inset(b, -b.w * pad * k), b.w * rFrac, fill)
  c.restore()
}
function winStroke(e: NE, b: Box, r: number, color: string, k: number): void {
  const c = e.ctx
  c.save()
  c.globalAlpha *= k
  rrPath(c, b, r)
  c.strokeStyle = color
  c.lineWidth = Math.max(2, b.w * 0.012)
  c.stroke()
  c.restore()
}
function winRing(e: NE, b: Box, gap: number, color: string, k: number): void {
  const c = e.ctx
  c.save()
  c.globalAlpha *= k
  c.strokeStyle = color
  c.lineWidth = Math.max(2, b.w * 0.012)
  c.beginPath()
  c.arc(b.x + b.w / 2, b.y + b.h / 2, b.w / 2 + gap, 0, Math.PI * 2)
  c.stroke()
  c.restore()
}
/** 小窗下沿压一个小名牌 */
function nameTag(e: NE, b: Box, k: number, label: string): void {
  if (k < 0.7) return
  const c = e.ctx
  const fs = b.w * 0.075
  setFont(c, fs, 'sansb')
  const w = c.measureText(label).width + fs * 1.6
  const x = b.x + (b.w - w) / 2
  const y = b.y + b.h - fs * 0.6
  c.save()
  c.globalAlpha *= prog(k, 0.7, 0.3)
  shadowOn(c, fs * 0.5, fs * 0.12, 0.22)
  fillRR(c, { x, y, w, h: fs * 1.7 }, fs * 0.85, e.pal.ink)
  shadowOff(c)
  c.fillStyle = e.pal.dark ? '#1d2735' : '#ffffff'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(label, x + w / 2, y + fs * 0.87)
  c.restore()
}
function liveTag(e: NE, b: Box, k: number, age: number): void {
  if (k < 0.7) return
  const c = e.ctx
  const fs = b.w * 0.07
  setFont(c, fs, 'sansb')
  const label = '正在讲'
  const w = c.measureText(label).width + fs * 2.4
  const x = b.x + b.w * 0.06
  const y = b.y + b.h - fs * 2.3
  c.save()
  c.globalAlpha *= prog(k, 0.7, 0.3)
  fillRR(c, { x, y, w, h: fs * 1.7 }, fs * 0.4, 'rgba(15,18,25,0.72)')
  c.fillStyle = '#ff4d4f'
  c.globalAlpha *= 0.6 + 0.4 * Math.abs(Math.sin(age * 3))
  c.beginPath()
  c.arc(x + fs * 0.8, y + fs * 0.85, fs * 0.25, 0, Math.PI * 2)
  c.fill()
  c.globalAlpha = prog(k, 0.7, 0.3)
  c.fillStyle = '#ffffff'
  c.textBaseline = 'middle'
  c.fillText(label, x + fs * 1.4, y + fs * 0.87)
  c.restore()
}
void ring
void sparkle

export const NOTE_WIN_DESIGNS: WinDesign[] = [
  { id: 'w01', name: '圆形·白边投影（干净的白色圆边，柔和投影）', shape: 'circle', r: 0.5, under: (e, b, k) => winDisc(e, b, k, '#ffffff', 0.035), over: none },
  { id: 'w02', name: '圆角方·白边投影（圆角方窗，白边 + 柔和投影）', shape: 'square', r: 0.14, under: (e, b, k) => winCard(e, b, k, '#ffffff', 0.03, 0.17), over: none },
  { id: 'w03', name: '方形·细白边（直角方窗，一圈细白边，投影很轻）', shape: 'square', r: 0.02, under: (e, b, k) => winCard(e, b, k, '#ffffff', 0.022, 0.03, 0.6), over: none },
  { id: 'w04', name: '圆角方·强调色细边（白边外再一圈笔色细线）', shape: 'square', r: 0.12, under: (e, b, k) => { winCard(e, b, k, '#ffffff', 0.03, 0.15); winStroke(e, inset(b, -b.w * 0.05 * k), b.w * 0.17, e.pal.blue, k) }, over: none },
  { id: 'w05', name: '圆形·双层边（白边外一圈半透明的浅色光圈）', shape: 'circle', r: 0.5, under: (e, b, k) => { winDisc(e, inset(b, -b.w * 0.06 * k), k, rgba('#ffffff', 0.45), 0); winDisc(e, b, k, '#ffffff', 0.03) }, over: none },
  { id: 'w06', name: '圆形·名牌（白边圆窗，下面压一个小名牌「主讲」）', shape: 'circle', r: 0.5, under: (e, b, k) => winDisc(e, b, k, '#ffffff', 0.035), over: (e, b, k) => nameTag(e, b, k, '主讲') },
  { id: 'w07', name: '圆角方·名牌（圆角方窗，左下角压一个带小红点的名牌「正在讲」）', shape: 'square', r: 0.12, under: (e, b, k) => winCard(e, b, k, '#ffffff', 0.03, 0.15), over: (e, b, k, age) => liveTag(e, b, k, age) },
  { id: 'w08', name: '圆形·无边柔影（不要边，只有一层柔和的投影，最安静）', shape: 'circle', r: 0.5, under: (e, b, k) => winDisc(e, b, k, rgba('#000000', 0.001), 0, 0.32), over: none },
  { id: 'w09', name: '圆角方·卡片底（窗口垫在一张大一圈的纸色卡片上）', shape: 'square', r: 0.1, under: (e, b, k) => { winCard(e, inset(b, -b.w * 0.09 * k), k, e.pal.card, 0, 0.2, 0.8); winCard(e, b, k, '#ffffff', 0.02, 0.12, 0.3) }, over: none },
  { id: 'w10', name: '圆形·笔色描边（白边外一圈笔色细线）', shape: 'circle', r: 0.5, under: (e, b, k) => { winDisc(e, b, k, '#ffffff', 0.03); winRing(e, b, b.w * 0.075 * k, e.pal.blue, k) }, over: none }
]

// ── 重点句推近 ───────────────────────────────────────────────────────

/** 推近：zoom(k, age) = 推多少（1 = 不推），rot = 歪多少；deco 画在推近后的画面上（face = 推近后脸在哪） */
export type ZoomDesign = { id: string; name: string; zoom: (age: number, life: number) => number; rot?: (age: number, life: number) => number; shake?: boolean; deco?: (e: NE, face: Box, age: number, life: number, text: string) => void }
const zIn = (age: number, d = 0.5): number => easeInOut(prog(age, 0, d))
const zOut = (age: number, life: number): number => easeInOut(prog(age, life - 0.45, 0.45))
const zz = (amt: number, d = 0.5) => (age: number, life: number): number => 1 + amt * zIn(age, d) * (1 - zOut(age, life))
const decoK = (age: number, life: number, d = 0.35): number => prog(age, d, 0.4) * (1 - zOut(age, life))

export const NOTE_ZOOM_DESIGNS: ZoomDesign[] = [
  { id: 'z01', name: '缓推（整句慢慢推近 12%，没有别的装饰）', zoom: (age, life) => 1 + 0.12 * easeInOut(clamp01(age / Math.max(1, life))) * (1 - zOut(age, life)) },
  { id: 'z02', name: '冲击推近（一下推近 20%，带一点抖）', zoom: zz(0.2, 0.22), shake: true },
  {
    id: 'z03',
    name: '推近 + 暗角（推近 14%，画面四周慢慢压暗，视线落到人身上）',
    zoom: zz(0.14),
    deco: (e, _f, age, life) => {
      const k = decoK(age, life, 0.2)
      if (k <= 0) return
      const c = e.ctx
      const g = c.createRadialGradient(e.W / 2, e.H * 0.45, Math.min(e.W, e.H) * 0.3, e.W / 2, e.H * 0.45, Math.max(e.W, e.H) * 0.72)
      g.addColorStop(0, 'rgba(0,0,0,0)')
      g.addColorStop(1, `rgba(0,0,0,${0.5 * k})`)
      c.fillStyle = g
      c.fillRect(0, 0, e.W, e.H)
    }
  },
  {
    id: 'z04',
    name: '推近 + 四角取景框（四个细白直角框住画面，像相机对焦）',
    zoom: zz(0.1),
    deco: (e, _f, age, life) => {
      const k = easeOut(decoK(age, life))
      if (k <= 0) return
      const c = e.ctx
      const m = e.S * lerp(0.1, 0.055, k)
      const L = e.S * 0.09
      c.save()
      c.globalAlpha *= k
      c.strokeStyle = '#ffffff'
      c.lineWidth = Math.max(2, e.S * 0.004)
      c.lineCap = 'round'
      for (const [x, y, sx, sy] of [[m, m, 1, 1], [e.W - m, m, -1, 1], [e.W - m, e.H - m, -1, -1], [m, e.H - m, 1, -1]] as const) {
        c.beginPath()
        c.moveTo(x + sx * L, y)
        c.lineTo(x, y)
        c.lineTo(x, y + sy * L)
        c.stroke()
      }
      c.restore()
    }
  },
  { id: 'z05', name: '推近 + 微倾（推近同时轻轻歪 1.5°）', zoom: zz(0.13), rot: (age, life) => 0.026 * zIn(age) * (1 - zOut(age, life)) },
  {
    id: 'z06',
    name: '推近 + 重点角标（推近，左上角滑进一个「重点」小标签）',
    zoom: zz(0.12),
    deco: (e, _f, age, life, text) => {
      const k = easeOut(decoK(age, life, 0.25))
      if (k <= 0) return
      const c = e.ctx
      const fs = e.S * 0.032
      const label = text || '重点'
      setFont(c, fs, 'sansb')
      const w = c.measureText(label).width + fs * 2.2
      const x = lerp(-w, e.S * 0.06, k)
      const y = e.S * 0.07
      c.save()
      shadowOn(c, fs * 0.6, fs * 0.15, 0.25)
      fillRR(c, { x, y, w, h: fs * 1.9 }, fs * 0.35, e.pal.red)
      shadowOff(c)
      c.fillStyle = '#ffffff'
      c.textBaseline = 'middle'
      c.fillText(label, x + fs * 1.1, y + fs * 0.97)
      c.restore()
    }
  },
  {
    id: 'z07',
    name: '推近 + 细白内框（推近后画面内侧一圈细白框慢慢收进来）',
    zoom: zz(0.1),
    deco: (e, _f, age, life) => {
      const k = easeOut(decoK(age, life, 0.2))
      if (k <= 0) return
      const c = e.ctx
      const m = e.S * lerp(0.0, 0.035, k)
      c.save()
      c.globalAlpha *= 0.85 * k
      c.strokeStyle = '#ffffff'
      c.lineWidth = Math.max(2, e.S * 0.003)
      rrPath(c, { x: m, y: m, w: e.W - m * 2, h: e.H - m * 2 }, e.S * 0.02)
      c.stroke()
      c.restore()
    }
  },
  { id: 'z08', name: '两段推（先推一点，说到一半再推一下）', zoom: (age, life) => 1 + (0.08 * zIn(age, 0.3) + 0.1 * easeInOut(prog(age, life * 0.45, 0.3))) * (1 - zOut(age, life)) },
  {
    id: 'z09',
    name: '推近 + 电影黑边（上下两条黑边滑进来，画面变成宽银幕）',
    zoom: zz(0.12),
    deco: (e, _f, age, life) => {
      const k = easeInOut(decoK(age, life, 0.15))
      if (k <= 0) return
      const c = e.ctx
      const h = (e.land ? e.H * 0.1 : e.H * 0.08) * k
      c.fillStyle = '#0b0c0f'
      c.fillRect(0, 0, e.W, h)
      c.fillRect(0, e.H - h, e.W, h)
    }
  },
  {
    id: 'z10',
    name: '推近 + 关键句贴条（上方贴一条胶带，写着这句的重点）',
    zoom: zz(0.1),
    deco: (e, _f, age, life, text) => {
      if (!text) return
      const k = easeOut(decoK(age, life, 0.2))
      const w = Math.min(e.W * 0.8, e.S * 0.06 * text.length + e.S * 0.12)
      const y = e.H * (e.land ? 0.12 : 0.1)
      tape(e.ctx, lerp(-w / 2, e.W / 2, k), y, w, e.S * 0.1, -0.02, 'rgba(255,240,170,0.95)')
      hand(e.ctx, text, lerp(-w / 2, e.W / 2, k), y, { size: e.S * 0.05, color: '#26303f', align: 'center', font: 'bold', maxW: w * 0.9, maxLines: 1 })
    }
  }
]

// ── 手绘装饰（画在内容外沿） ─────────────────────────────────────────

export type DoodleDesign = { id: string; name: string; draw: (e: NE, x: number, y: number, s: number, k: number, age: number, seed: number) => void }
const wig = (age: number, seed: number): number => Math.sin(age * 3 + seed) * 0.08

export const NOTE_DOODLE_DESIGNS: DoodleDesign[] = [
  {
    id: 'h01',
    name: '星星（一颗手画的五角星，转着轻轻晃）',
    draw: (e, x, y, s, k, age, seed) => around(e.ctx, x, y, wig(age, seed), 1, () => {
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 10; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5
        const r = i % 2 ? s * 0.22 : s * 0.5
        pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r])
      }
      strokePts(e.ctx, pts, k, e.pal.hl === '#ffe14d' ? '#e8b81e' : e.pal.red, lw(e) * 1.1)
    })
  },
  { id: 'h02', name: '箭头（一支弯箭头指向内容）', draw: (e, x, y, s, k, _a, seed) => rArrow(e.ctx, x - s * 0.5, y - s * 0.4, x + s * 0.45, y + s * 0.35, e.pal.red, lw(e) * 1.2, seed, k, 0.3) },
  {
    id: 'h03',
    name: '螺旋（一圈圈绕出来的小螺旋）',
    draw: (e, x, y, s, k) => {
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 40; i += 1) {
        const a = i * 0.45
        const r = (s * 0.5 * i) / 40
        pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r])
      }
      strokePts(e.ctx, pts, k, e.pal.blue, lw(e))
    }
  },
  {
    id: 'h04',
    name: '闪光线（三道短线，像在发光）',
    draw: (e, x, y, s, k, age) => {
      for (let i = 0; i < 3; i += 1) {
        const a = -Math.PI * 0.75 + i * 0.5
        const r0 = s * (0.15 + Math.sin(age * 6) * 0.03)
        rLine(e.ctx, x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.55, e.pal.ink, lw(e) * 1.1, i + 3, clamp01(k * 3 - i))
      }
    }
  },
  { id: 'h05', name: '波浪线（一道小波浪，像随手画的）', draw: (e, x, y, s, k) => strokePts(e.ctx, Array.from({ length: 21 }, (_, i) => [x - s * 0.5 + (s * i) / 20, y + Math.sin(i * 0.9) * s * 0.12] as [number, number]), k, e.pal.green, lw(e) * 1.1) },
  {
    id: 'h06',
    name: '括号（一对弯括号把内容夹住的感觉）',
    draw: (e, x, y, s, k) => {
      const pts = (dir: number): Array<[number, number]> => Array.from({ length: 13 }, (_, i) => { const a = -Math.PI / 2.4 + (i / 12) * (Math.PI / 1.2); return [x + dir * (s * 0.2 - Math.cos(a) * s * 0.25), y + Math.sin(a) * s * 0.5] as [number, number] })
      strokePts(e.ctx, pts(-1), k, e.pal.ink, lw(e) * 1.1)
      strokePts(e.ctx, pts(1).map(([px, py]) => [px + s * 0.3, py] as [number, number]), k, e.pal.ink, lw(e) * 1.1)
    }
  },
  {
    id: 'h07',
    name: '灯泡（一个小灯泡，周围几道光一闪一闪）',
    draw: (e, x, y, s, k, age) => {
      rEllipse(e.ctx, x, y - s * 0.1, s * 0.24, s * 0.26, e.pal.ink, lw(e), 3, k, 1)
      rLine(e.ctx, x - s * 0.1, y + s * 0.2, x + s * 0.1, y + s * 0.2, e.pal.ink, lw(e), 4, clamp01(k * 2 - 1))
      if (k > 0.8) for (let i = 0; i < 5; i += 1) {
        const a = -Math.PI + (i * Math.PI) / 4
        const r0 = s * 0.34
        const r1 = s * (0.46 + Math.sin(age * 6 + i) * 0.04)
        rLine(e.ctx, x + Math.cos(a) * r0, y - s * 0.1 + Math.sin(a) * r0, x + Math.cos(a) * r1, y - s * 0.1 + Math.sin(a) * r1, '#e8b81e', lw(e), i)
      }
    }
  },
  {
    id: 'h08',
    name: '爱心（一颗手画的小爱心，一跳一跳）',
    draw: (e, x, y, s, k, age) => around(e.ctx, x, y, 0, 1 + Math.max(0, Math.sin(age * 5)) * 0.08, () => {
      const pts: Array<[number, number]> = []
      for (let i = 0; i <= 40; i += 1) {
        const t = (i / 40) * Math.PI * 2
        pts.push([x + (s * 0.03) * 16 * Math.sin(t) ** 3, y - (s * 0.03) * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))])
      }
      strokePts(e.ctx, pts, k, e.pal.red, lw(e) * 1.1)
    })
  },
  {
    id: 'h09',
    name: '感叹号（一个歪歪的感叹号）',
    draw: (e, x, y, s, k, age, seed) => around(e.ctx, x, y, -0.2 + wig(age, seed), 1, () => {
      rLine(e.ctx, x, y - s * 0.45, x, y + s * 0.15, e.pal.red, lw(e) * 1.6, seed, k)
      if (k > 0.8) {
        e.ctx.fillStyle = e.pal.red
        e.ctx.beginPath()
        e.ctx.arc(x, y + s * 0.38, lw(e) * 1.3, 0, Math.PI * 2)
        e.ctx.fill()
      }
    })
  },
  {
    id: 'h10',
    name: '小云朵（一朵三瓣的云，慢慢飘）',
    draw: (e, x, y, s, k, age) => {
      const dx = Math.sin(age * 0.8) * s * 0.06
        ;[[-0.22, 0.05, 0.2], [0, -0.08, 0.26], [0.24, 0.05, 0.2]].forEach(([ox, oy, r], i) => rEllipse(e.ctx, x + dx + s * (ox as number), y + s * (oy as number), s * (r as number), s * (r as number) * 0.85, e.pal.blue, lw(e), i + 2, clamp01(k * 3 - i), 0.75))
    }
  },
  {
    id: 'h11',
    name: '对勾（一个大大的绿色对勾）',
    draw: (e, x, y, s, k) => {
      rLine(e.ctx, x - s * 0.35, y, x - s * 0.08, y + s * 0.3, e.pal.green, lw(e) * 1.6, 2, clamp01(k * 2))
      rLine(e.ctx, x - s * 0.08, y + s * 0.3, x + s * 0.45, y - s * 0.35, e.pal.green, lw(e) * 1.6, 3, clamp01(k * 2 - 1))
    }
  },
  {
    id: 'h12',
    name: '小花（五瓣小花，慢慢转）',
    draw: (e, x, y, s, k, age) => around(e.ctx, x, y, age * 0.4, 1, () => {
      for (let i = 0; i < 5; i += 1) {
        const a = (i * Math.PI * 2) / 5
        rEllipse(e.ctx, x + Math.cos(a) * s * 0.2, y + Math.sin(a) * s * 0.2, s * 0.13, s * 0.13, e.pal.red, lw(e) * 0.9, i, clamp01(k * 5 - i), 1)
      }
      e.ctx.fillStyle = '#e8b81e'
      e.ctx.beginPath()
      e.ctx.arc(x, y, s * 0.08 * k, 0, Math.PI * 2)
      e.ctx.fill()
    })
  }
]

// ── 无真人：MG 演示 ──────────────────────────────────────────────────

/**
 * 没有真人时，两段 B-roll 之间的「句子版式」：当前这句话用动态排版写在纸中间（不用卡通角色）。
 * b = 舞台；text = 这一句；k = 这一句念到哪了（0..1）；age = 时间；n = 第几句（换花样用）。
 */
export type NarrDesign = { id: string; name: string; draw: (e: NE, b: Box, age: number, text: string, k: number, n: number) => void }
const nfit = (e: NE, text: string, b: Box, cap: number, font: 'sansb' | 'marker' | 'sans', lines = 3) => fitFont(e.ctx, text, b.w, b.h, Math.min(cap * 1.25, e.S * 0.115), font, lines, 1.3)
function lineAt(e: NE, ln: string, x: number, y: number, size: number, color: string, font: 'sansb' | 'marker' | 'sans', align: CanvasTextAlign, k = 1): number {
  const c = e.ctx
  setFont(c, size, font)
  c.save()
  c.globalAlpha *= clamp01(k)
  c.fillStyle = color
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillText(ln, x, y)
  c.restore()
  return c.measureText(ln).width
}
const inkOf = (e: NE): string => e.pal.ink
const softOf = (e: NE): string => e.pal.soft

export const NOTE_NARR_DESIGNS: NarrDesign[] = [
  {
    id: 'v01',
    name: '居中大字 + 荧光笔扫过（这一句居中写大，念到哪荧光笔扫到哪）',
    draw: (e, b, _age, text, k) => {
      const f = nfit(e, text, b, b.h * 0.24, 'sansb')
      const lh = f.size * 1.3
      const y0 = b.y + b.h / 2 - ((f.lines.length - 1) * lh) / 2
      const total = f.lines.reduce((m, l) => m + Array.from(l).length, 0) || 1
      let used = 0
      f.lines.forEach((ln, i) => {
        setFont(e.ctx, f.size, 'sansb')
        const w = e.ctx.measureText(ln).width
        const n = Array.from(ln).length
        const lk = clamp01((k * total - used) / Math.max(1, n))
        used += n
        if (lk > 0) hlBand(e.ctx, b.x + b.w / 2 - w / 2 - f.size * 0.1, y0 + i * lh - f.size * 0.05, (w + f.size * 0.2) * lk, f.size * 0.6, rgba(e.pal.hl, 0.85), 1, i + 1)
        lineAt(e, ln, b.x + b.w / 2, y0 + i * lh, f.size, inkOf(e), 'sansb', 'center', easeOut(prog(k, 0, 0.12)))
      })
    }
  },
  {
    id: 'v02',
    name: '左对齐大字 + 序号（左边一道笔色竖条和这是第几句，字左对齐排开）',
    draw: (e, b, _age, text, k, n) => {
      const area = { x: b.x + b.w * 0.1, y: b.y, w: b.w * 0.86, h: b.h }
      const f = nfit(e, text, area, b.h * 0.22, 'sansb')
      const lh = f.size * 1.3
      const hgt = f.lines.length * lh
      const y0 = b.y + b.h / 2 - hgt / 2 + lh / 2
      const a = easeOut(prog(k, 0, 0.15))
      fillRR(e.ctx, { x: b.x + b.w * 0.04, y: y0 - lh / 2, w: e.S * 0.008, h: hgt * a }, e.S * 0.004, e.pal.blue)
      lineAt(e, String(n + 1).padStart(2, '0'), b.x + b.w * 0.1, y0 - lh * 0.95, f.size * 0.42, e.pal.blue, 'sansb', 'left', a)
      f.lines.forEach((ln, i) => lineAt(e, ln, area.x, y0 + i * lh, f.size, inkOf(e), 'sansb', 'left', easeOut(prog(k, i * 0.08, 0.15))))
    }
  },
  {
    id: 'v03',
    name: '逐字弹出（字两个两个往上弹出来，跟着念的速度）',
    draw: (e, b, _age, text, k) => {
      const f = nfit(e, text, b, b.h * 0.22, 'sansb')
      const lh = f.size * 1.3
      const y0 = b.y + b.h / 2 - ((f.lines.length - 1) * lh) / 2
      const total = f.lines.reduce((m, l) => m + Array.from(l).length, 0) || 1
      let idx = 0
      f.lines.forEach((ln, i) => {
        const ch = Array.from(ln)
        setFont(e.ctx, f.size, 'sansb')
        let x = b.x + b.w / 2 - e.ctx.measureText(ln).width / 2
        ch.forEach((cc) => {
          const at = (Math.floor(idx / 2) * 2) / total
          const pk = easeBack(clamp01((k * 1.15 - at) * 6), 1.6)
          const w = e.ctx.measureText(cc).width
          if (pk > 0) {
            e.ctx.save()
            e.ctx.globalAlpha *= clamp01(pk)
            e.ctx.translate(0, (1 - clamp01(pk)) * f.size * 0.4)
            lineAt(e, cc, x, y0 + i * lh, f.size, inkOf(e), 'sansb', 'left')
            e.ctx.restore()
          }
          x += w
          idx += 1
        })
      })
    }
  },
  {
    id: 'v04',
    name: '引号卡片（一张白卡片，左上一个大引号，这句话写在卡片中间）',
    draw: (e, b, _age, text, k) => {
      const card = { x: b.x + b.w * 0.06, y: b.y + b.h * 0.1, w: b.w * 0.88, h: b.h * 0.8 }
      const a = easeOut(prog(k, 0, 0.15))
      e.ctx.save()
      e.ctx.globalAlpha *= a
      shadowOn(e.ctx, e.S * 0.03, e.S * 0.01, 0.12)
      fillRR(e.ctx, card, e.S * 0.02, e.pal.dark ? '#263042' : '#ffffff')
      shadowOff(e.ctx)
      lineAt(e, '“', card.x + card.w * 0.06, card.y + card.h * 0.2, card.h * 0.3, e.pal.red, 'sansb', 'left')
      const inner = { x: card.x + card.w * 0.12, y: card.y + card.h * 0.18, w: card.w * 0.76, h: card.h * 0.64 }
      const f = nfit(e, text, inner, card.h * 0.18, 'sansb')
      const lh = f.size * 1.3
      const y0 = inner.y + inner.h / 2 - ((f.lines.length - 1) * lh) / 2
      f.lines.forEach((ln, i) => lineAt(e, ln, inner.x, y0 + i * lh, f.size, inkOf(e), 'sansb', 'left'))
      e.ctx.restore()
    }
  },
  {
    id: 'v05',
    name: '大便利贴（这句话写在一张微微歪着的大便利贴上，手写字）',
    draw: (e, b, _age, text, k, n) => {
      const s = Math.min(b.w * 0.8, b.h * 1.25)
      const nb = { x: b.x + (b.w - s) / 2, y: b.y + (b.h - s * 0.62) / 2, w: s, h: s * 0.62 }
      const a = easeBack(prog(k, 0, 0.12), 1.3)
      around(e.ctx, nb.x + nb.w / 2, nb.y + nb.h / 2, (n % 2 ? 0.02 : -0.025), clamp01(a), () => {
        sticky(e.ctx, nb, [e.pal.note, e.pal.note3, e.pal.note2][n % 3] as string, 0.7)
        const inner = inset(nb, nb.h * 0.14)
        const f = fitFont(e.ctx, text, inner.w, inner.h, Math.min(nb.h * 0.2, e.S * 0.085), 'marker', 3, 1.3)
        hand(e.ctx, f.lines.join('\n'), nb.x + nb.w / 2, nb.y + nb.h / 2, { size: f.size, color: '#26303f', align: 'center', lh: 1.3, k: clamp01(k * 1.6) })
      })
    }
  },
  {
    id: 'v06',
    name: '打字机（这句话一个字一个字打出来，后面一个闪烁的光标）',
    draw: (e, b, age, text, k) => {
      const f = nfit(e, text, b, b.h * 0.2, 'sans')
      const lh = f.size * 1.35
      const y0 = b.y + b.h / 2 - ((f.lines.length - 1) * lh) / 2
      const total = f.lines.reduce((m, l) => m + Array.from(l).length, 0) || 1
      let left = Math.round(clamp01(k * 1.25) * total)
      let cx = b.x + b.w * 0.08
      let cy = y0
      f.lines.forEach((ln, i) => {
        const ch = Array.from(ln)
        const shown = ch.slice(0, Math.max(0, left)).join('')
        left -= ch.length
        if (!shown) return
        const w = lineAt(e, shown, b.x + b.w * 0.08, y0 + i * lh, f.size, inkOf(e), 'sans', 'left')
        cx = b.x + b.w * 0.08 + w
        cy = y0 + i * lh
      })
      if (Math.floor(age * 2.2) % 2 === 0) fillRR(e.ctx, { x: cx + f.size * 0.08, y: cy - f.size * 0.55, w: Math.max(2, f.size * 0.08), h: f.size * 1.1 }, 1, e.pal.blue)
    }
  },
  {
    id: 'v07',
    name: '小标题 + 大字（上面一行笔色小字「重点」，下面这句话写大）',
    draw: (e, b, _age, text, k) => {
      const area = { x: b.x + b.w * 0.06, y: b.y + b.h * 0.22, w: b.w * 0.88, h: b.h * 0.7 }
      const f = nfit(e, text, area, b.h * 0.2, 'sansb')
      const lh = f.size * 1.3
      const y0 = area.y + area.h / 2 - ((f.lines.length - 1) * lh) / 2
      const a = easeOut(prog(k, 0, 0.12))
      const ky = y0 - lh * 0.5 - f.size * 0.9
      fillRR(e.ctx, { x: b.x + b.w / 2 - f.size * 1.6, y: ky - f.size * 0.35, w: f.size * 3.2 * a, h: f.size * 0.7 }, f.size * 0.35, rgba(e.pal.blue, 0.14))
      lineAt(e, '这一句', b.x + b.w / 2, ky, f.size * 0.36, e.pal.blue, 'sansb', 'center', a)
      f.lines.forEach((ln, i) => lineAt(e, ln, b.x + b.w / 2, y0 + i * lh, f.size, inkOf(e), 'sansb', 'center', easeOut(prog(k, 0.03 + i * 0.06, 0.12))))
    }
  },
  {
    id: 'v08',
    name: '声波 + 字幕（上面一条声波随着念在跳，下面这句话一个字一个字点亮）',
    draw: (e, b, age, text, k) => {
      const c = e.ctx
      const wb = { x: b.x + b.w * 0.2, y: b.y + b.h * 0.12, w: b.w * 0.6, h: b.h * 0.2 }
      const N = 36
      for (let i = 0; i < N; i += 1) {
        const v = 0.25 + 0.75 * Math.abs(Math.sin(age * 7 + i * 0.6) * Math.cos(age * 3.1 + i * 0.27))
        const h = wb.h * v
        const bw = (wb.w / N) * 0.55
        fillRR(c, { x: wb.x + (wb.w / N) * i, y: wb.y + (wb.h - h) / 2, w: bw, h }, bw / 2, rgba(e.pal.blue, 0.75))
      }
      const area = { x: b.x + b.w * 0.06, y: b.y + b.h * 0.38, w: b.w * 0.88, h: b.h * 0.56 }
      const f = nfit(e, text, area, b.h * 0.18, 'sansb')
      const lh = f.size * 1.3
      const y0 = area.y + area.h / 2 - ((f.lines.length - 1) * lh) / 2
      const total = f.lines.reduce((m, l) => m + Array.from(l).length, 0) || 1
      let idx = 0
      f.lines.forEach((ln, i) => {
        setFont(c, f.size, 'sansb')
        let x = b.x + b.w / 2 - c.measureText(ln).width / 2
        for (const cc of Array.from(ln)) {
          const lit = idx / total <= k
          lineAt(e, cc, x, y0 + i * lh, f.size, lit ? inkOf(e) : rgba(softOf(e).startsWith('#') ? softOf(e) : '#888888', 0.45), 'sansb', 'left')
          x += c.measureText(cc).width
          idx += 1
        }
      })
    }
  },
  {
    id: 'v09',
    name: '字卡叠放（这句话写在一张卡片上从下面翻进来，上一句的卡片缩小退到后面）',
    draw: (e, b, _age, text, k, n) => {
      const card = { x: b.x + b.w * 0.08, y: b.y + b.h * 0.16, w: b.w * 0.84, h: b.h * 0.7 }
      e.ctx.save()
      e.ctx.globalAlpha *= 0.5
      fillRR(e.ctx, { x: card.x + card.w * 0.05, y: card.y - card.h * 0.07, w: card.w * 0.9, h: card.h }, e.S * 0.02, e.pal.dark ? '#2b3447' : [e.pal.note, e.pal.note3, e.pal.note2][(n + 2) % 3] as string)
      e.ctx.restore()
      const a = easeOut(prog(k, 0, 0.14))
      e.ctx.save()
      e.ctx.globalAlpha *= a
      e.ctx.translate(0, (1 - a) * card.h * 0.3)
      shadowOn(e.ctx, e.S * 0.03, e.S * 0.012, 0.14)
      fillRR(e.ctx, card, e.S * 0.02, e.pal.dark ? '#263042' : '#ffffff')
      shadowOff(e.ctx)
      const inner = inset(card, card.h * 0.14)
      const f = nfit(e, text, inner, card.h * 0.2, 'sansb')
      const lh = f.size * 1.3
      const y0 = inner.y + inner.h / 2 - ((f.lines.length - 1) * lh) / 2
      f.lines.forEach((ln, i) => lineAt(e, ln, card.x + card.w / 2, y0 + i * lh, f.size, inkOf(e), 'sansb', 'center'))
      e.ctx.restore()
    }
  },
  {
    id: 'v10',
    name: '大字 + 漂浮几何（这句话写大，背后几个淡淡的圆和方块慢慢漂）',
    draw: (e, b, age, text, k) => {
      const c = e.ctx
      const cols = [e.pal.note3, e.pal.note2, e.pal.note, e.pal.hl2]
      for (let i = 0; i < 6; i += 1) {
        const x = b.x + b.w * (0.1 + 0.8 * hashN(i, 3)) + Math.sin(age * 0.5 + i) * b.w * 0.02
        const y = b.y + b.h * (0.1 + 0.8 * hashN(i, 8)) + Math.cos(age * 0.4 + i * 2) * b.h * 0.03
        const r = Math.min(b.w, b.h) * (0.05 + 0.08 * hashN(i, 5))
        c.save()
        c.globalAlpha *= 0.45
        c.fillStyle = cols[i % cols.length] as string
        if (i % 2) {
          c.beginPath()
          c.arc(x, y, r, 0, Math.PI * 2)
          c.fill()
        } else around(c, x, y, age * 0.2 + i, 1, () => fillRR(c, { x: x - r, y: y - r, w: r * 2, h: r * 2 }, r * 0.3, cols[i % cols.length] as string))
        c.restore()
      }
      const f = nfit(e, text, inset(b, b.w * 0.06), b.h * 0.22, 'sansb')
      const lh = f.size * 1.3
      const y0 = b.y + b.h / 2 - ((f.lines.length - 1) * lh) / 2
      f.lines.forEach((ln, i) => lineAt(e, ln, b.x + b.w / 2, y0 + i * lh, f.size, inkOf(e), 'sansb', 'center', easeOut(prog(k, i * 0.06, 0.12))))
    }
  }
]

export const noteMat = (id: string): MatDesign | undefined => NOTE_MAT_DESIGNS.find((d) => d.id === id) ?? NOTE_MULTI_DESIGNS.find((d) => d.id === id)
export const noteWin = (id: string): WinDesign => NOTE_WIN_DESIGNS.find((d) => d.id === id) ?? (NOTE_WIN_DESIGNS[0] as WinDesign)
export const noteZoom = (id: string): ZoomDesign => NOTE_ZOOM_DESIGNS.find((d) => d.id === id) ?? (NOTE_ZOOM_DESIGNS[0] as ZoomDesign)
export const noteDoodle = (id: string): DoodleDesign | undefined => NOTE_DOODLE_DESIGNS.find((d) => d.id === id)
export const noteNarr = (id: string): NarrDesign => NOTE_NARR_DESIGNS.find((d) => d.id === id) ?? (NOTE_NARR_DESIGNS[0] as NarrDesign)
