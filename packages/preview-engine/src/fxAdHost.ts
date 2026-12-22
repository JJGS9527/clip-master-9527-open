/**
 * 人像展台的画法：快照口播画面 → 画背景（冰蓝地台 / 原画柔焦 / 原画压暗）→ 把画面贴进倾斜立体卡。
 */
import type { AdPreset } from '@kb/project-schema'
import { clamp, E, lerp, mixColor, rgba } from './motionLib/kit'
import { numParam, strParam, type MotionValues } from './motionParams'
import { moved, panel, skinOf, write, type Ctx, type Pose } from './fxAdKit'
import { card, pose as cardPose, sceneOf, shown, stackText, type Box, type Scene } from './fxAdScene'
import { HOST_LAYS, hostText } from './fxAdHostKit'
import { paintStage } from './fxAdStage'

/** 按焦点 (fx, fy) 铺满 (x, y, w, h) */
export function coverAt(g: Ctx, img: CanvasImageSource, iw: number, ih: number, x: number, y: number, w: number, h: number, fx: number, fy: number, zoom = 1, contain = false): void {
  if (w <= 1 || h <= 1 || iw <= 0 || ih <= 0) return
  const s = (contain ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih)) * zoom
  const sw = Math.min(iw, w / s)
  const sh = Math.min(ih, h / s)
  const sx = clamp(iw * fx - sw / 2, 0, iw - sw)
  const sy = clamp(ih * fy - sh / 2, 0, ih - sh)
  const dw = sw * s
  const dh = sh * s
  g.drawImage(img, sx, sy, sw, sh, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
}

function backdrop(c: Ctx, w: number, h: number, v: MotionValues, snap: HTMLCanvasElement | null, t: number, alpha: number): void {
  const mode = strParam(v, 'backdrop', 'floor')
  if (alpha <= 0.002) return
  c.save()
  c.globalAlpha *= alpha
  if (mode === 'floor' || !snap) paintStage(c, w, h, 0, { ...v, inSec: 0, outSec: 0, count: 24, horizon: 0.66, glow: 1, pattern: 0.9, drift: 0.6 }, t, 1)
  else {
    if (mode === 'blur') c.filter = `blur(${Math.round(Math.min(w, h) * 0.02)}px)`
    c.drawImage(snap, 0, 0, w, h)
    c.filter = 'none'
    c.fillStyle = rgba('#0B1A2E', clamp(numParam(v, 'dimAmt', 0.35)))
    c.fillRect(0, 0, w, h)
  }
  c.restore()
}

type HostIn = { c: Ctx; w: number; h: number; t: number; D: number; v: MotionValues; snap: HTMLCanvasElement | null; face: Box }

export function paintHost(p: AdPreset, o: HostIn): void {
  const { c, w, h, t, D, v, snap, face } = o
  const i = p.index
  const L = HOST_LAYS[i]!
  const portrait = h > w * 1.08
  const s: Scene = sceneOf({ c, w, h, t, T: t, D, v: { ...v, stage: 'host' } }, 22, 6)
  const enter = strParam(v, 'enter', 'lift')
  const exit = strParam(v, 'exit', 'land')
  const inSec = Math.min(D * 0.45, Math.max(0.05, numParam(v, 'inSec', 0.8)))
  const outSec = Math.min(D * 0.45, Math.max(0.05, numParam(v, 'outSec', 0.6)))
  const kin = E.io3(clamp(t / inSec))
  const kout = E.io3(clamp((D - t) / outSec))
  const lift = Math.min(enter === 'lift' ? kin : 1, exit === 'land' ? kout : 1)
  const bgA = Math.min(enter === 'lift' ? kin : E.out2(clamp(t / 0.25)), exit === 'land' ? kout : E.out2(clamp((D - t) / 0.25)))
  // 原画垫底（背景淡入前 / 淡出后看到的就是原画面）
  c.save()
  c.clearRect(0, 0, w, h)
  if (snap) c.drawImage(snap, 0, 0)
  backdrop(c, w, h, v, snap, t, bgA)
  c.restore()
  const scale = numParam(v, 'cardScale', L.scale) + (portrait ? (L.pscale ?? 0.86) - L.scale : 0)
  const cx = w * (numParam(v, 'posX', L.x) + (portrait ? (L.px ?? 0.5) - L.x : 0))
  const cy = h * (numParam(v, 'posY', L.y) + (portrait ? (L.py ?? 0.42) - L.y : 0))
  const aspect = L.aspect ?? w / h
  let cw = Math.min(w * 0.96, w * scale * (portrait ? 1.25 : 1))
  let ch = cw / aspect
  if (L.aspect && L.aspect < 1) { ch = h * (portrait ? 0.6 : 0.82) * (scale / L.scale); cw = ch * aspect }
  if (ch > h * 0.92) { ch = h * 0.92; cw = ch * aspect }
  let yawMul = L.yaw
  let zoom = numParam(v, 'zoom', 1)
  if (i === 10) {
    const push = E.io2(clamp((t - inSec * 0.5) / Math.max(0.2, numParam(v, 'pushSec', 3))))
    yawMul = lerp(L.yaw, 0, push)
    cw *= 1 + 0.42 * push
    ch *= 1 + 0.42 * push
    zoom *= 1 + 0.15 * push
  }
  const sway = Math.max(0, numParam(v, 'sway', 0.6))
  const swaySec = Math.max(0.5, numParam(v, 'swaySec', 6))
  const ph = (t / swaySec) * Math.PI * 2
  const target: Pose = {
    x: cx, y: cy + Math.sin(ph) * sway * h * 0.006, w: cw, h: ch, z: 0,
    yaw: s.yaw * yawMul + Math.cos(ph) * sway * 0.02, pitch: s.pitch * (L.pitch ?? 1), roll: 0,
    depth: Math.min(cw, ch) * 0.06 * s.thick * (L.depth ?? 1)
  }
  const full: Pose = { x: w / 2, y: h / 2, w, h, z: 0, yaw: 0, pitch: 0, roll: 0, depth: 0 }
  const mix = (a: Pose, b: Pose, k: number): Pose => ({
    x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), w: lerp(a.w, b.w, k), h: lerp(a.h, b.h, k), z: 0,
    yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k), roll: 0, depth: lerp(a.depth, b.depth, k)
  })
  let hp = mix(full, target, lift)
  let alpha = 1
  const dir = cx >= w / 2 ? 1 : -1
  if (enter !== 'lift' && t < inSec) { const m = moved(hp, enter, clamp(t / inSec), dir, w, h); hp = m.pose; alpha *= m.alpha }
  if (exit !== 'land' && D - t < outSec) { const m = moved(hp, exit, clamp(1 - (D - t) / outSec), dir, w, h, true); hp = m.pose; alpha *= m.alpha }
  const sk0 = skinOf(v)
  const sk = { ...sk0, chamfer: sk0.chamfer * lift, shadow: sk0.shadow * lift }
  const frame = numParam(v, 'frame', 0.022) * lift
  const fx = snap ? clamp((face.x + face.w / 2) / w, 0.1, 0.9) : 0.5
  const fy = snap ? clamp((face.y + face.h * 0.7) / h, 0.15, 0.85) : 0.5
  const hostFace = (z: number) => (g: Ctx, fw: number, fh: number): void => {
    g.fillStyle = sk.face
    g.fillRect(0, 0, fw, fh)
    const m = frame * Math.min(fw, fh)
    if (snap) coverAt(g, snap, snap.width, snap.height, m, m, fw - m * 2, fh - m * 2, lerp(0.5, fx, lift), lerp(0.5, fy, lift), lerp(1, z, lift))
  }
  // 卡后面的装饰
  if (i === 19) {
    const r = Math.max(cw, ch) * 0.62 * numParam(v, 'ring', 1)
    c.save()
    c.globalAlpha *= lift * alpha
    const g = c.createRadialGradient(hp.x, hp.y, r * 0.6, hp.x, hp.y, r * 1.1)
    g.addColorStop(0, rgba(sk.accent2, 0.5))
    g.addColorStop(1, rgba(sk.accent2, 0))
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    c.strokeStyle = rgba(sk.accent, 0.7)
    c.lineWidth = Math.max(2, s.S * 0.005)
    c.setLineDash([s.S * 0.03, s.S * 0.015])
    c.lineDashOffset = -t * s.S * 0.05
    c.beginPath(); c.ellipse(hp.x, hp.y, r, r * 0.72, 0, 0, Math.PI * 2); c.stroke()
    c.restore()
  }
  if (i === 15) {
    const n = Math.round(clamp(numParam(v, 'echoes', 3), 1, 5))
    for (let k = n; k >= 1; k -= 1) {
      panel(c, { ...hp, x: hp.x + k * cw * 0.07 * -dir, y: hp.y - k * ch * 0.04, w: hp.w * (1 - k * 0.06), h: hp.h * (1 - k * 0.06) }, sk, hostFace(zoom), { alpha: alpha * lift * (0.5 - k * 0.08), flat: true })
    }
  }
  if (i === 5 || i === 6) {
    const pw = cw * (i === 5 ? 1.1 : 0.8)
    const py = hp.y + ch * (i === 5 ? 0.42 : 0.56)
    c.save()
    c.globalAlpha *= lift * alpha
    if (i === 5) {
      c.fillStyle = rgba(sk.accent, 0.14)
      c.beginPath(); c.ellipse(hp.x, py, pw * 0.6, pw * 0.1, 0, 0, Math.PI * 2); c.fill()
    }
    c.restore()
    if (i === 6) panel(c, { ...target, y: py + ch * 0.05, w: pw, h: ch * 0.12, pitch: -0.5, depth: ch * 0.14, yaw: target.yaw * 0.5 }, sk, undefined, { alpha: lift * alpha, face: mixColor(sk.face, sk.accent2, 0.3) })
  }
  panel(c, hp, sk, hostFace(zoom), { alpha })
  // 卡旁边的字 / 层塔 / 特写卡（跟着入场出场）
  const aux = { ...s, enter: enter === 'lift' ? 'fade' : enter, exit: exit === 'land' ? 'fade' : exit, inSec, T: t - inSec * 0.4 }
  const tx = hostText(i)
  if (i === 7) {
    const pw = cw * 0.8
    card(aux, 1, cardPose(aux, hp.x + cw * 0.1 * -dir, cy + ch * 0.58, pw, Math.min(h * 0.14, pw * 0.2), { yaw: yawMul, depth: 1 }), (g, fw, fh) =>
      stackText(g, fw, fh, sk, { title: strParam(v, 'title', tx.title ?? ''), note: strParam(v, 'note', tx.note ?? '') }, { bar: true, size: 0.4, lines: 1 }))
  }
  if (i === 11) {
    const right = portrait ? false : cx < w / 2
    const tw = portrait ? w * 0.86 : w * 0.38
    const th = portrait ? h * 0.18 : h * 0.4
    const x = portrait ? w / 2 : right ? w * 0.76 : w * 0.24
    const y = portrait ? cy + ch / 2 + th * 0.65 : cy
    card(aux, 1, cardPose(aux, x, y, tw, th, { yaw: right ? -1 : 1 }), (g, fw, fh) =>
      stackText(g, fw, fh, sk, { kicker: strParam(v, 'kicker', tx.kicker ?? ''), title: strParam(v, 'title', tx.title ?? ''), note: strParam(v, 'note', tx.note ?? '') }, { bar: true, size: 0.26 }))
  }
  if (i === 8) {
    const names = strParam(v, 'items', tx.items ?? '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, 6)
    const tw = portrait ? w * 0.7 : w * 0.3
    const x = portrait ? w / 2 : cx < w / 2 ? w * 0.78 : w * 0.22
    const top = portrait ? cy + ch / 2 + h * 0.04 : h * 0.18
    const bottom = portrait ? h * 0.76 : h * 0.74
    const head = strParam(v, 'title', tx.title ?? '')
    const sh = (bottom - top) / (names.length + (head ? 1.2 : 0) + names.length * 0.15)
    const ha = shown(aux, 0)
    if (head && ha > 0.01) {
      c.save()
      c.globalAlpha *= ha
      write(c, head, x, top + sh * 0.5, sh * 0.5 * sk.titleScale, tw, sk.ink, 800, 'center', sk.font)
      c.restore()
    }
    names.forEach((nm, k) => {
      const y = bottom - sh * (0.5 + k * 1.15)
      card(aux, k + 1, cardPose(aux, x, y, tw * (1 - k * 0.05), sh, { depth: 8, pitch: -1 }), (g, fw, fh) =>
        write(g, nm, fw / 2, fh / 2, fh * 0.5 * sk.titleScale, fw * 0.86, sk.ink, 800, 'center', sk.font), { delay: k * 0.12 })
    })
  }
  if (i === 14) {
    const z2 = numParam(v, 'zoom2', 2.2)
    const x = portrait ? w / 2 : w * 0.74
    const y = portrait ? h * 0.66 : cy
    const sw = portrait ? cw * 0.7 : w * 0.36
    card(aux, 1, cardPose(aux, x, y, sw, sw * (portrait ? 0.62 : 1.05), { yaw: -1 }), hostFace(z2), { face: sk.face })
  }
}
