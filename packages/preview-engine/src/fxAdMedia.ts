/**
 * 立体素材卡的画法：口播画面照常显示，素材装进倾斜立体卡摆在人脸另一侧。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, E, mixColor, rgba } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'
import { glyph } from './fxAdGlyphs'
import { write, type Ctx } from './fxAdKit'
import { card, pose, sceneOf, shown, stackText, type Box, type Scene } from './fxAdScene'
import { clampScale, mediaArea, picFace, type Pic } from './fxAdMediaKit'

type MediaIn = { c: Ctx; w: number; h: number; t: number; D: number; v: MotionValues; pics: Pic[]; face: Box }

export function paintMedia(p: AdPreset, o: MediaIn): void {
  const { c, w, h, t, D, v, pics, face } = o
  const i = p.index
  const base = sceneOf({ c, w, h, t, T: t, D, v: { ...v, stage: 'host' } }, 22, 6)
  const A0 = mediaArea(w, h, face, strParam(v, 'placement', 'auto'))
  const k = clampScale(numParam(v, 'cardScale', 1))
  const A = { x: A0.x + (A0.w * (1 - k)) / 2, y: A0.y + (A0.h * (1 - k)) / 2, w: A0.w * k, h: A0.h * k }
  const mid = A.x + A.w / 2
  const s: Scene = { ...base, box: A, F: mid > w * 0.53 ? -1 : mid < w * 0.47 ? 1 : -1 }
  const sk = s.sk
  const dim = clamp(numParam(v, 'dim', 0.12), 0, 0.9)
  if (dim > 0) {
    c.save()
    c.globalAlpha *= dim * shown(s, 0)
    c.fillStyle = '#0B1A2E'
    c.fillRect(0, 0, w, h)
    c.restore()
  }
  const fit = strParam(v, 'materialFit', 'cover')
  const frame = numParam(v, 'frame', 0.025)
  const labels = strParam(v, 'labels', i === 17 ? 'A|B' : '').split('|').map((x) => x.trim())
  const dark = i === 6 || i === 7
  const face0 = (slot: number, zoom = 1) => picFace(sk, pics[slot] ?? null, { fit, frame, label: labels[slot] || undefined, slot, zoom, dark })
  const title = strParam(v, 'title', i === 13 ? '现场画面' : '')
  const titleH = title && i !== 13 ? Math.min(A.h * 0.12, A.w * 0.08) * sk.titleScale : 0
  const box: Box = { x: A.x, y: A.y + titleH * 1.3, w: A.w, h: A.h - titleH * 1.3 }
  const cx = box.x + box.w / 2
  const cy = box.y + box.h / 2
  const ar = (slot: number, fallback = 16 / 9): number => clamp(pics[slot] ? pics[slot]!.iw / pics[slot]!.ih : fallback, 0.5, 2.4)
  const fitBox = (aspect: number, bw: number, bh: number): [number, number] => (bw / bh > aspect ? [bh * aspect, bh] : [bw, bw / aspect])
  if (titleH) {
    c.save()
    c.font = `800 ${titleH}px sans-serif`
    const tw = Math.min(A.w * 0.9, c.measureText(title).width + titleH * 1.6)
    c.restore()
    card(s, 9, pose(s, A.x + A.w / 2, A.y + titleH * 0.65, tw, titleH * 1.3, { depth: 0.6, yaw: s.F * 0.3 }), (g, fw, fh) =>
      write(g, title, fw / 2, fh / 2, fh * 0.62, fw * 0.9, sk.ink, 800, 'center', sk.font), { face: '#FFFFFF', delay: 0.15 })
  }
  switch (i) {
    case 0: case 1: case 2: case 19: {
      const [cw, ch] = fitBox(i === 19 ? 2.35 : ar(0), box.w * (i === 2 ? 0.98 : 0.9), box.h * 0.94)
      card(s, 0, pose(s, cx, cy, cw, ch, { yaw: i === 1 ? -s.F : i === 2 ? s.F * 0.2 : s.F }), face0(0))
      return
    }
    case 3: case 17: {
      const [cw, ch] = fitBox(ar(0), box.w * 0.47, box.h * 0.9)
      for (let q = 0; q < 2; q += 1) {
        const yawK = i === 3 ? (q ? -1 : 1) : (q ? -0.4 : 0.4)
        card(s, q, pose(s, cx + (q ? 1 : -1) * (cw / 2 + box.w * (i === 3 ? 0.005 : 0.02)), cy, cw, ch, { yaw: yawK }), face0(q))
      }
      return
    }
    case 4: case 8: case 15: {
      const n = 3
      if (i === 15) {
        const period = Math.max(1, numParam(v, 'spinSec', 16))
        const R = box.w * 0.32
        const [cw, ch] = fitBox(ar(0), box.w * 0.46, box.h * 0.66)
        const list = [0, 1, 2].map((q) => ({ q, a: (q / n) * Math.PI * 2 + (t / period) * Math.PI * 2 })).sort((x, y) => Math.cos(x.a) - Math.cos(y.a))
        for (const { q, a } of list) {
          const z = Math.cos(a)
          card(s, q, pose(s, cx + Math.sin(a) * R, cy + box.h * 0.04 * (1 - z), cw * (0.75 + 0.25 * z), ch * (0.75 + 0.25 * z), { yaw: Math.sin(a) }), face0(q), { alpha: 0.55 + 0.45 * (z + 1) / 2 })
        }
        return
      }
      const [cw, ch] = fitBox(ar(0), box.w * (i === 4 ? 0.5 : 0.32), box.h * (i === 4 ? 0.82 : 0.7))
      for (let q = 0; q < n; q += 1) {
        const off = q - 1
        if (i === 4) card(s, q, pose(s, cx + off * cw * 0.55, cy + Math.abs(off) * ch * 0.08, cw, ch, { roll: off * 0.16, yaw: -off * 0.5, z: -Math.abs(off) * cw * 0.1 }), face0(q))
        else card(s, q, pose(s, cx + off * (cw + box.w * 0.02), cy, cw, ch, { yaw: s.F * 0.5 }), (g, fw, fh) => {
          face0(q)(g, fw, fh)
          g.fillStyle = '#152234'
          g.fillRect(0, 0, fw, fh * 0.1); g.fillRect(0, fh * 0.9, fw, fh * 0.1)
          g.fillStyle = rgba('#FFFFFF', 0.85)
          for (let x = fw * 0.04; x < fw; x += fw / 9) { g.fillRect(x, fh * 0.03, fw * 0.04, fh * 0.04); g.fillRect(x, fh * 0.93, fw * 0.04, fh * 0.04) }
        })
      }
      return
    }
    case 5: case 12: {
      const [cw, ch] = fitBox(ar(0), box.w * 0.78, box.h * 0.8)
      card(s, 0, pose(s, cx - s.F * cw * 0.12, cy - ch * 0.1, cw * 0.92, ch * 0.92, { roll: i === 5 ? s.F * 0.07 : 0, z: -cw * 0.08 }), face0(1))
      card(s, 1, pose(s, cx + s.F * cw * 0.08, cy + ch * 0.1, cw, ch, { roll: i === 5 ? -s.F * 0.04 : 0 }), face0(0))
      return
    }
    case 6: {
      const [cw, ch] = fitBox(16 / 9, box.w * 0.92, box.h * 0.8)
      card(s, 0, pose(s, cx, cy - box.h * 0.05 + ch * 0.5 + box.h * 0.035, cw * 0.3, box.h * 0.05, { pitch: -1.5, depth: 3 }), undefined, { face: sk.face, still: true })
      card(s, 0, pose(s, cx, cy - box.h * 0.05, cw, ch), face0(0))
      return
    }
    case 7: {
      const [cw, ch] = fitBox(9 / 19.5, box.w * 0.6, box.h * 0.98)
      card(s, 0, pose(s, cx, cy, cw, ch, { depth: 1.6 }), (g, fw, fh) => {
        face0(0)(g, fw, fh)
        g.fillStyle = sk.face
        g.fillRect(fw * 0.35, fw * 0.03, fw * 0.3, fw * 0.05)
      })
      return
    }
    case 9: {
      const at = numParam(v, 'flipAt', 0.9)
      const f = E.io3(clamp((t - at) / 0.6))
      const ang = Math.PI * f
      const front = ang > Math.PI / 2
      const [cw, ch] = fitBox(ar(0), box.w * 0.9, box.h * 0.92)
      const q = pose(s, cx, cy, cw, ch)
      card(s, 0, { ...q, yaw: q.yaw + (front ? ang - Math.PI : ang) }, front ? face0(0) : (g, fw, fh) => {
        g.fillStyle = mixColor(sk.accent, '#FFFFFF', 0.15)
        g.fillRect(0, 0, fw, fh)
        const side = Math.min(fw, fh) * 0.4
        glyph(g, 'multimodal', (fw - side) / 2, (fh - side) / 2, side, side, t, { ...sk, accent: '#FFFFFF', accent2: sk.accent2 })
      })
      return
    }
    case 10: {
      const z = 1 + (numParam(v, 'kenZoom', 1.25) - 1) * E.io2(clamp(t / Math.max(0.5, D)))
      const [cw, ch] = fitBox(ar(0), box.w * 0.92, box.h * 0.92)
      card(s, 0, pose(s, cx, cy, cw, ch, { yaw: s.F * 0.4 }), face0(0, z))
      return
    }
    case 11: {
      const [cw, ch] = fitBox(ar(0), box.w * 0.86, box.h * 0.9)
      card(s, 0, pose(s, cx, cy, cw, ch, { yaw: s.F * 0.3, roll: s.F * 0.05 }), face0(0))
      return
    }
    case 13: {
      const [cw, ch] = fitBox(ar(0), box.w * 0.9, box.h * 0.74)
      card(s, 0, pose(s, cx, box.y + ch / 2, cw, ch), face0(0))
      const ph = box.h * 0.2
      card(s, 1, pose(s, cx + s.F * cw * 0.08, box.y + ch + ph * 0.55, cw * 0.72, ph, { depth: 1.2, z: cw * 0.04 }), (g, fw, fh) =>
        stackText(g, fw, fh, sk, { title, note: strParam(v, 'note', '图片 / 视频素材') }, { bar: true, size: 0.4, lines: 1, color: sk.ink }), { face: '#FFFFFF' })
      return
    }
    case 14: {
      const [cw, ch] = fitBox(ar(0), box.w * 0.5, box.h * 0.5)
      card(s, 0, pose(s, box.x + box.w - cw / 2 - box.w * 0.04, box.y + ch / 2 + box.h * 0.04, cw, ch, { yaw: s.F }), face0(0))
      return
    }
    case 16: {
      const [cw, ch] = fitBox(ar(0), box.w * 0.84, box.h * 0.86)
      card(s, 0, pose(s, cx, cy, cw, ch, { depth: 3.2, yaw: s.F * 0.8 }), face0(0))
      return
    }
    default: {
      const [cw, ch] = fitBox(ar(0), box.w * 0.86, box.h * 0.46)
      for (let q = 0; q < 2; q += 1) card(s, q, pose(s, cx + (q ? 1 : -1) * box.w * 0.04, box.y + box.h * (q ? 0.74 : 0.26), cw, ch, { pitch: q ? 1 : -1, yaw: s.F * 0.4 }), face0(q))
    }
  }
}
