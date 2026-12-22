/**
 * 「便利签」的录屏 r01–r10：软件录屏（record_screen 录的）装进一个设备 / 窗口里放，镜头慢慢推到重点区域，
 * 不是干放一张截图：软件窗口、浏览器、笔记本、显示器、局部放大、平板、悬浮窗、手机、双窗、聚光框。
 * picts[0] 是录屏（视频按帧给）；label 是说明（写在设备下面 / 标题栏里），title 是点名的重点区域的小标签。
 */
import { clamp, clamp01, easeInOut, easeOut, fillRR, lerp, prog, rrPath, shadowOff, shadowOn, type Box, type Ctx, type NE, type Pict } from './fxNoteKit'
import { chip, cursor, ds, fitBox, plain, scene, tall, txt, uiCard, windowChrome } from './fxNoteDemoKit'

export type RecSpec = { picts: Pict[]; label: string; title: string; age: number; life: number; box: Box; idx: number }
export type RecDesign = { id: string; name: string; draw: (e: NE, s: RecSpec) => void }

/** 推近的重点：几个常见的软件区域（预览 / 时间线 / 右边面板），按 idx 换 */
const FOCI: Array<[number, number]> = [
  [0.5, 0.32],
  [0.42, 0.78],
  [0.82, 0.4],
  [0.3, 0.45]
]
const focusOf = (s: RecSpec): [number, number] => FOCI[s.idx % FOCI.length] as [number, number]
/** 镜头：先整屏看一眼，0.8 秒后慢慢推到重点（最多 1 + amt 倍） */
const camOf = (s: RecSpec, amt = 0.45): number => 1 + amt * easeInOut(prog(s.age, 0.8, Math.max(1.6, s.life * 0.55)))

/** 画框使用设计单位，换算实际像素后再算可用倍率，兼顾竖屏、双窗及独立动效的缩放。 */
function targetPixels(c: Ctx, b: Box) {
  const m = c.getTransform()
  return { w: Math.max(1, b.w * Math.hypot(m.a,m.b)), h: Math.max(1, b.h * Math.hypot(m.c,m.d)) }
}

/** 录屏画进 b：铺满裁切，再按 zoom 往 (fx, fy) 推近 */
export function recInto(c: Ctx, p: Pict | null, b: Box, zoom: number, fx: number, fy: number, t: number, r = 0): void {
  c.save()
  rrPath(c, b, r)
  c.clip()
  if (!p) {
    scene(c, b, 215, t, null)
    c.restore()
    return
  }
  const ar = b.w / b.h
  let sw = p.iw
  let sh = sw / ar
  if (sh > p.ih) {
    sh = p.ih
    sw = sh * ar
  }
  const target = targetPixels(c, b)
  const safeZoom = Math.max(1, Math.min(zoom, sw / target.w, sh / target.h))
  sw /= safeZoom
  sh /= safeZoom
  const sx = clamp(p.iw * fx - sw / 2, 0, p.iw - sw)
  const sy = clamp(p.ih * fy - sh / 2, 0, p.ih - sh)
  c.imageSmoothingQuality = 'high'
  c.drawImage(p.img, sx, sy, sw, sh, b.x, b.y, b.w, b.h)
  c.restore()
}
const arOfP = (p: Pict | null, def = 16 / 10): number => (p ? p.iw / Math.max(1, p.ih) : def)
/** recInto(zoom 1, 居中) 时录屏里被画出来的那一块（源图坐标） */
function coverCrop(p: Pict, b: Box): { sx: number; sy: number; sw: number; sh: number } {
  const ar = b.w / b.h
  let sw = p.iw
  let sh = sw / ar
  if (sh > p.ih) {
    sh = p.ih
    sw = sh * ar
  }
  return { sx: (p.iw - sw) / 2, sy: (p.ih - sh) / 2, sw, sh }
}
/** 整体出场：淡入 + 轻轻上浮 */
function rise(c: Ctx, b: Box, age: number): void {
  const k = easeOut(prog(age, 0, 0.5))
  c.globalAlpha *= k
  c.translate(0, (1 - k) * b.h * 0.06)
}
/** 设备下面一行说明 */
function caption(e: NE, s: RecSpec, x: number, y: number, maxW: number): void {
  if (!s.label) return
  txt(e.ctx, plain(s.label), x, y, Math.min(e.S * 0.032, maxW * 0.06), e.pal.ink, { font: 'sansb', align: 'center', maxW, alpha: easeOut(prog(s.age, 0.5, 0.4)) })
}
/** 在推近后的画面上，给重点区域一个小标签 */
function spotTag(e: NE, s: RecSpec, b: Box): void {
  if (!s.title) return
  const k = easeOut(prog(s.age, 1.4, 0.4))
  if (k <= 0) return
  chip(e, b.x + b.w * 0.05, b.y + b.h * 0.1, plain(s.title), Math.max(e.S * 0.016, b.h * 0.045), ds(e).blue, '#fff', 'left', k)
}
/** 光标在录屏上画个小圈走（假装在操作），t 秒 */
function wander(e: NE, b: Box, t: number, seed: number): void {
  const x = b.x + b.w * (0.5 + 0.28 * Math.sin(t * 0.7 + seed))
  const y = b.y + b.h * (0.55 + 0.22 * Math.sin(t * 0.9 + seed * 2))
  cursor(e, x, y, 0, 0.85)
}

export const NOTE_REC_DESIGNS: RecDesign[] = [
  {
    id: 'r01',
    name: '软件窗口（录屏装进一个带标题栏的软件窗口，镜头从整屏慢慢推到重点区域，光标在上面操作）',
    draw: (e, s) => {
      const c = e.ctx
      const p = s.picts[0] ?? null
      const win = fitBox(s.box, clamp(arOfP(p), 1.2, 1.9), 0.98)
      c.save()
      rise(c, win, s.age)
      const inner = windowChrome(e, win, plain(s.label) || '剪辑高手 9527')
      const [fx, fy] = focusOf(s)
      recInto(c, p, inner, camOf(s), fx, fy, s.age, e.S * 0.012)
      spotTag(e, s, inner)
      wander(e, inner, s.age, s.idx)
      c.restore()
    }
  },
  {
    id: 'r02',
    name: '浏览器窗口（录屏放在浏览器里：标签页、地址栏，画面从上往下慢慢滚）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const p = s.picts[0] ?? null
      const win = fitBox(s.box, tall(s.box) ? 0.9 : 1.6, 0.98)
      c.save()
      rise(c, win, s.age)
      const inner = windowChrome(e, win, '')
      const bar = Math.min(inner.h * 0.1, e.S * 0.05)
      fillRR(c, { x: inner.x + inner.w * 0.18, y: inner.y + bar * 0.2, w: inner.w * 0.64, h: bar * 0.62 }, bar * 0.31, D.panel)
      txt(c, plain(s.label) || 'clipmaster9527.app/editor', inner.x + inner.w * 0.2, inner.y + bar * 0.51, bar * 0.3, D.sub, { maxW: inner.w * 0.6 })
      const view: Box = { x: inner.x, y: inner.y + bar, w: inner.w, h: inner.h - bar }
      const scroll = easeInOut(prog(s.age, 0.8, Math.max(2, s.life * 0.7)))
      recInto(c, p, view, 1.25, 0.5, lerp(0.3, 0.72, scroll), s.age, e.S * 0.012)
      spotTag(e, s, view)
      c.restore()
    }
  },
  {
    id: 'r03',
    name: '笔记本电脑（录屏在一台笔记本屏幕上放，键盘那半截斜着露出来，镜头慢推）',
    draw: (e, s) => {
      const c = e.ctx
      const p = s.picts[0] ?? null
      const area = fitBox(s.box, 1.45, 0.98)
      c.save()
      rise(c, area, s.age)
      const lid: Box = { x: area.x + area.w * 0.08, y: area.y, w: area.w * 0.84, h: area.h * 0.84 }
      uiCard(e, lid, { r: lid.w * 0.025, fill: '#20242c', depth: 1.4 })
      const scr: Box = { x: lid.x + lid.w * 0.03, y: lid.y + lid.w * 0.03, w: lid.w * 0.94, h: lid.h - lid.w * 0.06 }
      const [fx, fy] = focusOf(s)
      recInto(c, p, scr, camOf(s, 0.35), fx, fy, s.age, e.S * 0.004)
      const base = { y: lid.y + lid.h, h: area.h * 0.08 }
      c.save()
      shadowOn(c, e.S * 0.03, e.S * 0.012, 0.22)
      c.fillStyle = '#c9ced6'
      c.beginPath()
      c.moveTo(lid.x - area.w * 0.06, base.y + base.h * 0.4)
      c.lineTo(lid.x + lid.w + area.w * 0.06, base.y + base.h * 0.4)
      c.lineTo(lid.x + lid.w + area.w * 0.02, base.y + base.h)
      c.lineTo(lid.x - area.w * 0.02, base.y + base.h)
      c.closePath()
      c.fill()
      shadowOff(c)
      fillRR(c, { x: lid.x - area.w * 0.06, y: base.y, w: lid.w + area.w * 0.12, h: base.h * 0.42 }, base.h * 0.2, '#dde1e7')
      fillRR(c, { x: lid.x + lid.w * 0.42, y: base.y, w: lid.w * 0.16, h: base.h * 0.22 }, base.h * 0.1, '#b9bfc8')
      c.restore()
      spotTag(e, s, scr)
      c.restore()
    }
  },
  {
    id: 'r04',
    name: '显示器（一台桌面显示器带支架，录屏在屏幕上放，说明写在底座下面）',
    draw: (e, s) => {
      const c = e.ctx
      const p = s.picts[0] ?? null
      const area = fitBox(s.box, 1.5, 0.98)
      c.save()
      rise(c, area, s.age)
      const mon: Box = { x: area.x, y: area.y, w: area.w, h: area.h * (s.label ? 0.76 : 0.82) }
      uiCard(e, mon, { r: mon.w * 0.018, fill: '#1a1d23', depth: 1.4 })
      const scr: Box = { x: mon.x + mon.w * 0.022, y: mon.y + mon.w * 0.022, w: mon.w * 0.956, h: mon.h - mon.w * 0.06 }
      const [fx, fy] = focusOf(s)
      recInto(c, p, scr, camOf(s, 0.35), fx, fy, s.age, e.S * 0.004)
      const nx = mon.x + mon.w / 2
      c.fillStyle = '#aeb4bd'
      c.fillRect(nx - mon.w * 0.04, mon.y + mon.h, mon.w * 0.08, area.h * 0.08)
      fillRR(c, { x: nx - mon.w * 0.16, y: mon.y + mon.h + area.h * 0.075, w: mon.w * 0.32, h: area.h * 0.03 }, area.h * 0.015, '#c3c8d0')
      caption(e, s, nx, area.y + area.h * 0.96, area.w * 0.9)
      wander(e, scr, s.age, s.idx + 1)
      c.restore()
    }
  },
  {
    id: 'r05',
    name: '局部放大（整屏录屏放在左边 / 上面，重点区域框出来，旁边一张放大卡用两根引线连着）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const p = s.picts[0] ?? null
      const T = tall(s.box)
      const ar = clamp(arOfP(p), 1.3, 1.9)
      const main = T ? fitBox({ x: s.box.x, y: s.box.y, w: s.box.w, h: s.box.h * 0.46 }, ar, 0.98) : fitBox({ x: s.box.x, y: s.box.y, w: s.box.w * 0.56, h: s.box.h }, ar, 0.98)
      const zoomB = T ? fitBox({ x: s.box.x, y: s.box.y + s.box.h * 0.52, w: s.box.w, h: s.box.h * 0.48 }, ar, 0.96) : fitBox({ x: s.box.x + s.box.w * 0.6, y: s.box.y, w: s.box.w * 0.4, h: s.box.h }, 1.1, 0.98)
      const [fx, fy] = focusOf(s)
      const Z = 2.6
      c.save()
      rise(c, s.box, s.age)
      uiCard(e, { x: main.x - 4, y: main.y - 4, w: main.w + 8, h: main.h + 8 }, { r: e.S * 0.012 })
      recInto(c, p, main, 1, 0.5, 0.5, s.age, e.S * 0.008)
      // 原画面里被放大的那一块
      // 放大卡与蓝框共享同一裁切。小素材降低放大倍率，极宽录屏也不能框到源画面外。
      const arZoom = zoomB.w / zoomB.h
      const crop = p ? coverCrop(p, main) : null
      const target = targetPixels(c, zoomB)
      const budget = crop ? Math.max(target.w, target.h * arZoom) * main.w / crop.sw : 0
      const rw = Math.min(main.w, main.h * arZoom, Math.max(main.w / Z, budget))
      const rh = rw / arZoom
      const rb: Box = { x: clamp(main.x + main.w * fx - rw / 2, main.x, main.x + main.w - rw), y: clamp(main.y + main.h * fy - rh / 2, main.y, main.y + main.h - rh), w: rw, h: rh }
      const k = easeOut(prog(s.age, 0.7, 0.5))
      c.save()
      c.globalAlpha *= k
      c.strokeStyle = D.blue
      c.lineWidth = Math.max(2, e.S * 0.004)
      rrPath(c, rb, e.S * 0.006)
      c.stroke()
      c.globalAlpha *= 0.5
      c.beginPath()
      c.moveTo(rb.x + (T ? 0 : rb.w), rb.y + (T ? rb.h : 0))
      c.lineTo(zoomB.x, zoomB.y)
      c.moveTo(rb.x + rb.w, rb.y + rb.h)
      c.lineTo(zoomB.x + (T ? zoomB.w : 0), zoomB.y + zoomB.h * (T ? 0 : 1))
      c.stroke()
      c.restore()
      const zk = easeOut(prog(s.age, 1.0, 0.5))
      if (zk > 0) {
        c.save()
        c.globalAlpha *= zk
        uiCard(e, { x: zoomB.x - 5, y: zoomB.y - 5, w: zoomB.w + 10, h: zoomB.h + 10 }, { r: e.S * 0.014, fill: D.blue, depth: 1.5 })
        if (p) {
          // 放大卡里画的正好是左边框出来的那一块（框的比例和放大卡一样）
          const cc = crop!
          const k2 = cc.sw / main.w
          c.save()
          rrPath(c, zoomB, e.S * 0.01)
          c.clip()
          c.imageSmoothingQuality = 'high'
          c.drawImage(p.img, cc.sx + (rb.x - main.x) * k2, cc.sy + (rb.y - main.y) * k2, rb.w * k2, rb.h * k2, zoomB.x, zoomB.y, zoomB.w, zoomB.h)
          c.restore()
        } else recInto(c, p, zoomB, Z, fx, fy, s.age, e.S * 0.01)
        if (s.title) chip(e, zoomB.x + zoomB.w * 0.05, zoomB.y + zoomB.h * 0.1, plain(s.title), Math.max(e.S * 0.016, zoomB.h * 0.05), D.blue, '#fff', 'left', zk)
        c.restore()
      }
      c.restore()
    }
  },
  {
    id: 'r06',
    name: '平板（一台横放的平板，圆角黑边，录屏在里面慢慢推近；竖屏时竖着放）',
    draw: (e, s) => {
      const c = e.ctx
      const p = s.picts[0] ?? null
      const T = tall(s.box)
      const dev = fitBox(s.box, T ? 0.76 : 1.38, 0.96)
      c.save()
      rise(c, dev, s.age)
      uiCard(e, dev, { r: Math.min(dev.w, dev.h) * 0.07, fill: '#17191e', depth: 1.5 })
      const bz = Math.min(dev.w, dev.h) * 0.045
      const scr: Box = { x: dev.x + bz, y: dev.y + bz, w: dev.w - bz * 2, h: dev.h - bz * 2 }
      const [fx, fy] = focusOf(s)
      recInto(c, p, scr, camOf(s, T ? 0.2 : 0.35), fx, fy, s.age, Math.min(dev.w, dev.h) * 0.035)
      spotTag(e, s, scr)
      c.restore()
    }
  },
  {
    id: 'r07',
    name: '悬浮窗（录屏窗口斜着浮在纸上，后面叠两层淡淡的窗口影子，慢慢摆正）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const p = s.picts[0] ?? null
      const win = fitBox(s.box, clamp(arOfP(p), 1.3, 1.8), 0.86)
      const rot = lerp(-0.07, -0.015, easeInOut(prog(s.age, 0, Math.max(1.5, s.life * 0.6))))
      c.save()
      rise(c, win, s.age)
      const cx = win.x + win.w / 2
      const cy = win.y + win.h / 2
      for (const [dx, dy, a] of [[0.05, 0.07, 0.35], [0.025, 0.035, 0.6]] as const) {
        c.save()
        c.translate(cx + win.w * dx, cy + win.h * dy)
        c.rotate(rot * 1.4)
        c.translate(-cx, -cy)
        c.globalAlpha *= a
        uiCard(e, win, { fill: D.card, depth: 0.6 })
        c.restore()
      }
      c.translate(cx, cy)
      c.rotate(rot)
      c.translate(-cx, -cy)
      const inner = windowChrome(e, win, plain(s.label) || '剪辑高手 9527', { depth: 2 })
      const [fx, fy] = focusOf(s)
      recInto(c, p, inner, camOf(s, 0.25), fx, fy, s.age, e.S * 0.012)
      c.restore()
    }
  },
  {
    id: 'r08',
    name: '手机竖屏（录屏裁成竖条放进手机里，画面左右慢慢摇；适合竖屏成片）',
    draw: (e, s) => {
      const c = e.ctx
      const p = s.picts[0] ?? null
      const T = tall(s.box)
      const ph = fitBox(T ? s.box : { x: s.box.x, y: s.box.y, w: s.box.w * 0.5, h: s.box.h }, 9 / 19, 0.98)
      c.save()
      rise(c, ph, s.age)
      uiCard(e, ph, { r: ph.w * 0.15, fill: '#14161b', depth: 1.6 })
      const scr: Box = { x: ph.x + ph.w * 0.045, y: ph.y + ph.w * 0.045, w: ph.w * 0.91, h: ph.h - ph.w * 0.09 }
      const pan = 0.5 + 0.12 * Math.sin(s.age * 0.5)
      recInto(c, p, scr, 1.05, pan, 0.5, s.age, ph.w * 0.11)
      fillRR(c, { x: ph.x + ph.w * 0.36, y: ph.y + ph.w * 0.07, w: ph.w * 0.28, h: ph.w * 0.06 }, ph.w * 0.03, '#14161b')
      if (!T && (s.label || s.title)) {
        const x = ph.x + ph.w + s.box.w * 0.08
        const w = s.box.x + s.box.w - x
        if (s.title) txt(c, plain(s.title), x, s.box.y + s.box.h * 0.42, Math.min(e.S * 0.05, w * 0.12), e.pal.ink, { font: 'sansb', maxW: w, alpha: easeOut(prog(s.age, 0.4, 0.4)) })
        if (s.label) txt(c, plain(s.label), x, s.box.y + s.box.h * 0.54, Math.min(e.S * 0.03, w * 0.08), e.pal.soft, { maxW: w, alpha: easeOut(prog(s.age, 0.6, 0.4)) })
      }
      c.restore()
    }
  },
  {
    id: 'r09',
    name: '双窗叠放（后面一个窗口放整屏录屏，前面一个小窗口放推近的局部，前面那个从右下滑进来）',
    draw: (e, s) => {
      const c = e.ctx
      const p = s.picts[0] ?? null
      const q = s.picts[1] ?? p
      const back = fitBox({ x: s.box.x, y: s.box.y, w: s.box.w * 0.86, h: s.box.h * 0.86 }, clamp(arOfP(p), 1.3, 1.8), 1)
      c.save()
      rise(c, back, s.age)
      const bi = windowChrome(e, back, plain(s.label) || '剪辑高手 9527', { depth: 0.9 })
      recInto(c, p, bi, 1, 0.5, 0.5, s.age, e.S * 0.01)
      const k = easeOut(prog(s.age, 0.7, 0.55))
      if (k > 0) {
        const fw = s.box.w * 0.5
        const front: Box = { x: s.box.x + s.box.w - fw + (1 - k) * fw * 0.3, y: s.box.y + s.box.h - fw * 0.62, w: fw, h: fw * 0.62 }
        c.globalAlpha *= k
        const fi = windowChrome(e, front, plain(s.title) || '局部', { depth: 2 })
        const [fx, fy] = focusOf(s)
        recInto(c, q, fi, 2.2, fx, fy, s.age, e.S * 0.01)
      }
      c.restore()
    }
  },
  {
    id: 'r10',
    name: '聚光框（整屏录屏压暗，只有重点那一块亮着，亮框从一处移到另一处，旁边一个标签）',
    draw: (e, s) => {
      const c = e.ctx
      const D = ds(e)
      const p = s.picts[0] ?? null
      const fr = fitBox(s.box, clamp(arOfP(p), 1.3, 1.9), 0.98)
      c.save()
      rise(c, fr, s.age)
      uiCard(e, { x: fr.x - 5, y: fr.y - 5, w: fr.w + 10, h: fr.h + 10 }, { r: e.S * 0.014 })
      recInto(c, p, fr, 1.04, 0.5, 0.5, s.age, e.S * 0.01)
      const a = FOCI[s.idx % FOCI.length] as [number, number]
      const b2 = FOCI[(s.idx + 1) % FOCI.length] as [number, number]
      const mv = easeInOut(prog(s.age, s.life * 0.5, 0.7))
      const fx = lerp(a[0], b2[0], mv)
      const fy = lerp(a[1], b2[1], mv)
      const sw = fr.w * 0.36
      const sh = fr.h * 0.3
      const spot: Box = { x: clamp(fr.x + fr.w * fx - sw / 2, fr.x, fr.x + fr.w - sw), y: clamp(fr.y + fr.h * fy - sh / 2, fr.y, fr.y + fr.h - sh), w: sw, h: sh }
      const k = easeOut(prog(s.age, 0.6, 0.5))
      c.save()
      rrPath(c, fr, e.S * 0.01)
      c.clip()
      c.beginPath()
      c.rect(fr.x, fr.y, fr.w, fr.h)
      c.rect(spot.x, spot.y, spot.w, spot.h)
      c.fillStyle = `rgba(10,14,22,${0.55 * k})`
      c.fill('evenodd')
      c.restore()
      c.save()
      c.globalAlpha *= k
      c.strokeStyle = D.yellow
      c.lineWidth = Math.max(2, e.S * 0.004)
      rrPath(c, spot, e.S * 0.01)
      c.stroke()
      c.restore()
      const tag = plain(s.title || s.label)
      if (tag) chip(e, spot.x, spot.y - Math.max(e.S * 0.022, fr.h * 0.05), tag, Math.max(e.S * 0.016, fr.h * 0.04), D.yellow, '#1d2735', 'left', k)
      c.restore()
    }
  }
]
export const noteRec = (id: string): RecDesign | undefined => NOTE_REC_DESIGNS.find((d) => d.id === id)
void clamp01
