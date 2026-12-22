import { DEPTH_ENTRIES, depthEntryOf, type DepthEntry } from '@kb/project-schema'
import { type DeckAt, type DeckState, type Rect } from './deckKit'
import { readLiveCue } from './fxLiveEdit'
import { drawLiveDiagram } from './liveDiagram'
import { drawTopicGraphic } from './topicGraphic'
import { B, C, R, Sel, T, sec, type Box } from './fxWgKit'
import { type MotionValues, numParam as num, strParam as str } from './motionParams'
import { rgba } from './motionLib/kit'
import { depthCaptionRange, editorCaptionRange, isShortVideoPortrait } from './subtitleLayout'

export const DEPTH_PUSH_ID = 'fx-eb1-s33-depth'
export const DEPTH_PUSH_ART = { paper: '#10111A', ink: '#FFF6EB', accent: '#C9FC65', morphSec: .68 }
const A = DEPTH_PUSH_ART
const clamp = (n: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, n))
const smooth = (n: number): number => { const x = clamp(n); return x * x * (3 - 2 * x) }
const lerp = (a: number, b: number, x: number): number => a + (b - a) * x

export const depthPushParams = [
  T('beats', '镜头编排', ''), T('leftWord', '默认左侧关键词', ''), T('rightWord', '默认右侧关键词', ''),
  C('paper', '素材平面底色', A.paper), C('ink', '图解正文与右词', A.ink), C('accent', '左词与重点色', A.accent),
  R('wordSize', '两侧关键词字号', 'look', .05, .19, .005, .105),
  R('wordGap', '关键词离人物的距离', 'look', .08, .18, .005, .127),
  R('wordY', '关键词相对头部高度', 'look', -.16, .12, .005, -.055),
  R('wordAngle', '关键词飞入倾斜', 'anim', 0, 22, 1, 9, '°'),
  sec(R('flySec', '关键词飞出时间', 'anim', .24, 1.35, .02, .65)),
  sec(R('flyDelay', '右词错峰时间', 'anim', 0, .36, .01, .11)),
  Sel('defaultEntry', '未指定时的素材入场', 'anim', 'push-top', Object.entries(DEPTH_ENTRIES)),
  sec(R('morphSec', '素材入退场时间', 'anim', .28, 1.45, .02, A.morphSec)),
  B('nativeReading','原声竖屏推场构图','look',false),
  R('pushShare', '上方推场高度', 'anim', .24, .49, .005, .38),
  R('bottomShare', '下方推场高度', 'anim', .16, .34, .005, .25),
  R('sideShare', '左右推场宽度', 'anim', .22, .46, .005, .37),
  R('floatScale', '飞入叠放大小', 'look', .75, 1.18, .02, 1),
  R('blend', '推场接合渐变宽度', 'look', .06, .23, .005, .105),
  R('cameraPush', '真人呼吸运镜', 'anim', 0, .10, .005, .025),
  R('headRoom', '主画面脸部构图', 'look', .34, .57, .005, .46),
  R('portraitTrim', '竖屏推场头顶留白裁减', 'look', 0, .23, .005, .15),
  R('graphicScale', '素材标题与图解字号', 'look', .72, 1.24, .02, 1),
  R('shade', '关键词区暗角强度', 'look', 0, .72, .02, .42),
  Sel('matFit', '素材取景', 'look', 'cover', [['cover', '铺满'], ['contain', '完整显示']])
]

export function depthPushGeometry(state: DeckState, aspect: number, nativeReading=false) {
  const [top, bottom] = isShortVideoPortrait(aspect) ? depthCaptionRange(nativeReading) : editorCaptionRange(aspect)
  const full: Rect = [0, 0, 1, 1]
  const subBand: Rect = [0, top, 1, bottom]
  const pushes = state === 'mat' || state === 'pair' || state === 'title'
  const edge=nativeReading&&isShortVideoPortrait(aspect)?.295:.38
  const mat: Rect | undefined = pushes ? [0, .025, 1, edge] : undefined
  const host: Rect = pushes ? [0, edge, 1, 1] : full
  const column: Rect = [.04, .10, .96, .47]
  return { host, full, mat, column, subBand, chrome: [] }
}

export function depthPushPose(progress: number, height: number, share: number, blend: number) {
  const p = clamp(progress)
  const seam = height * share * p
  const fade = height * blend * smooth(p * 2)
  const planeHeight = height * share
  return { seam, fade, planeHeight, planeY: seam - planeHeight, clearAt: seam + fade }
}

/** The insert is opaque above the camera. Its feather ends before the lower face's eye line. */
export function depthPushFeather(pose: ReturnType<typeof depthPushPose>, height: number, faceY: number, faceHeight: number): number {
  const clearance = faceY - faceHeight * .23 - height * .021 - pose.seam
  return Math.min(pose.fade, Math.max(1, clearance))
}

type Point = { x: number; y: number }
type Ctx = CanvasRenderingContext2D
type Camera = { source: Box; destination: Box; face: Point; faceHeight: number; cheek: number }
type Cue = ReturnType<typeof readLiveCue>
type DrawMaterial = (g: Ctx, b: Box, entry: DepthEntry) => void

/** Crop the original and alpha with the exact same normalized source rectangle. */
export function depthCamera(src: Box, width: number, height: number, focus: Box | undefined, push: number, dy: number, zoom: number, headRoom: number, protectCrown = false): Camera {
  const ratio = width / height
  const fx = focus ? focus.x + focus.w / 2 : .5
  const fy = focus ? focus.y + focus.h / 2 : src.w / src.h < .9 ? .35 : .40
  const faceRatio = focus?.h ?? (src.w / src.h < .9 ? .18 : .25)
  const w = Math.min(src.w, src.h * ratio) / zoom
  const h = w / ratio
  const x = clamp(fx * src.w - w * .5, 0, src.w - w)
  const maxY = protectCrown ? Math.min(src.h - h, Math.max(0, (fy - faceRatio * .73) * src.h)) : src.h - h
  const y = clamp(fy * src.h - h * (headRoom - push * .205), 0, maxY)
  return {
    source: { x: x / src.w, y: y / src.h, w: w / src.w, h: h / src.h },
    destination: { x: 0, y: dy, w: width, h: height },
    face: { x: (fx * src.w - x) * width / w, y: (fy * src.h - y) * height / h + dy },
    faceHeight: faceRatio * src.h * height / h,
    cheek: (focus?.w ?? (src.w / src.h < .9 ? .31 : .24)) * src.w * width / w / 2
  }
}

export function depthPushCameraLayout(src: Box, W: number, H: number, face: Box | undefined, p: number, zoom: number, v: MotionValues) {
  const portrait = isShortVideoPortrait(W / H)
  const headRoom = num(v, 'headRoom', .46)
  const share = num(v, 'pushShare', .38)
  const trim = portrait ? num(v, 'portraitTrim', .15) : 0
  const zoomAt = (progress: number) => zoom / (1 - trim * progress)
  // Reserve space for the chin before the subtitle band, including larger faces in close-ups.
  const room = portrait && p > 0
    ? depthCamera(src, W, H, face, 1, 0, zoomAt(1), headRoom, true)
    : null
  const maxShare = room ? Math.max(.10, depthCaptionRange(v.nativeReading===true)[0] - .028 - (room.face.y + room.faceHeight * .53) / H) : share
  const pose = depthPushPose(p, H, Math.min(share, maxShare), num(v, 'blend', .105))
  const camera = depthCamera(src, W, H, face, p, pose.seam, zoomAt(p), headRoom, portrait && p > 0)
  return { pose, camera }
}

type Insert = { camera: Camera; content: Box; clip: Box; edge?: [number, number, number, number] }

export function depthEntryLayout(src: Box, W: number, H: number, face: Box | undefined, entry: Exclude<DepthEntry, 'push-top'>, progress: number, zoom: number, v: MotionValues): Insert {
  const p = clamp(progress)
  const portrait = isShortVideoPortrait(W / H)
  const wide = W / H >= 1.2
  const safeY = ((portrait ? depthCaptionRange(v.nativeReading===true) : editorCaptionRange(W / H))[0] - .023) * H
  const camera = depthCamera(src, W, H, face, 0, 0, zoom, num(v, 'headRoom', .46))
  const blend = num(v, 'blend', .105) * smooth(p * 2)
  const clip = { x: 0, y: 0, w: W, h: H }
  if (entry === 'fly-up') {
    const scale = num(v, 'floatScale', 1)
    const faceBottom = camera.face.y + camera.faceHeight * .56
    const left = camera.face.x >= W / 2
    const sideRoom = (left ? camera.face.x : W - camera.face.x) - camera.cheek - W * .073
    const w = wide ? Math.min(W * .33 * scale, Math.max(W * .18, sideRoom)) : W * .76 * scale
    const h = H * (wide ? .28 : .205) * scale
    const x = wide ? (left ? W * .055 : W * .945 - w) : (W - w) / 2
    const y = wide ? safeY - h - H * .022
      : clamp(faceBottom + H * .024, H * .42, safeY - h - H * .012)
    const content = { x, y: lerp(safeY + H * .035, y, p), w, h }
    return { camera, content, clip: { ...clip, h: safeY } }
  }
  if (entry === 'push-bottom') {
    const requested = H * num(v, 'bottomShare', .25)
    const crown = camera.face.y - camera.faceHeight * .58
    const shift = Math.min(requested * .84, Math.max(0, crown - H * .022))
    // Wide close-ups have a deeper face in frame. Reduce the insert instead of covering the mouth.
    const chinAtRest = camera.face.y - shift + camera.faceHeight * .56
    const target = clamp(chinAtRest + H * .029, safeY - requested, safeY - H * .095)
    const span = safeY - target
    camera.destination.y -= shift * p
    camera.face.y -= shift * p
    const y = lerp(H + H * .015, target, p)
    const faceEnd = camera.face.y + camera.faceHeight * .56
    const feather = Math.max(1, Math.min(blend * H * .75, y - faceEnd - H * .012))
    return { camera, content: { x: 0, y, w: W, h: span }, clip, edge: [0, y, 0, y - feather] }
  }
  const left = entry === 'push-left'
  const dir = left ? 1 : -1
  const available = left ? W - camera.face.x : camera.face.x
  const span = Math.min(W * num(v, 'sideShare', .37) * (portrait ? .88 : 1), Math.max(W * .19, available - camera.cheek - W * .035))
  const shift = span * p
  camera.destination.x += dir * shift
  camera.face.x += dir * shift
  const x = left ? shift - span : W - shift
  const seam = left ? shift : W - shift
  const faceGap = Math.abs(camera.face.x - seam) - camera.cheek - W * .018
  const feather = Math.max(1, Math.min(blend * Math.min(W, H), faceGap))
  return { camera, content: { x, y: 0, w: span, h: safeY }, clip, edge: [seam, 0, seam + dir * feather, 0] }
}

function paintCamera(g: Ctx, image: CanvasImageSource, box: Box, camera: Camera): void {
  const s = camera.source, d = camera.destination
  g.drawImage(image, box.x + s.x * box.w, box.y + s.y * box.h, s.w * box.w, s.h * box.h, d.x, d.y, d.w, d.h)
}

function label(g: Ctx, text: string, font: number, max: number, color: string, weight: number, x: number, y: number, align: CanvasTextAlign = 'left'): void {
  if (!text || max <= 1) return
  const face = ' "Noto Sans SC", "Segoe UI", sans-serif'
  g.font = weight + ' ' + font + 'px' + face
  const fit = Math.min(1, max / Math.max(1, g.measureText(text).width))
  g.font = weight + ' ' + font * fit + 'px' + face
  g.fillStyle = color; g.textBaseline = 'middle'; g.textAlign = align
  g.fillText(text, x, y)
}

function wordPair(cue: Cue, v: MotionValues): string[] {
  if (cue.points.length) return [cue.label, cue.points[0]]
  const explicit = cue.label.split(/\s*(?:\/|｜|·)\s*/).filter(Boolean)
  return explicit.length > 1 ? explicit.slice(0, 2) : [cue.label || str(v, 'leftWord', ''), str(v, 'rightWord', '')]
}

export function depthWordClearance(halfFace: number, width: number, portraitMatte: boolean, nativeReading: boolean): number {
  if (!portraitMatte) return Math.min(halfFace, width * .21)
  // 本机分离的前景包含头发，脸框只到脸颊。额外留出发丝及字形描边的范围。
  return nativeReading
    ? clamp(halfFace * 1.57 + width * .044, width * .244, width * .281)
    : clamp(halfFace * 1.28 + width * .021, width * .17, width * .262)
}

/** A short occlusion clip ends after the flight. The landing zone is a
 * property of the portrait crop, never of the current matte frame. */
export function depthPortraitSlot(W:number, cx:number, half:number, dir:-1|1, gap:number) {
  const margin=W*.034
  const room=dir<0?cx:W-cx
  const hair=depthWordClearance(half,W,true,true)
  const guard=clamp(hair+gap*.12,W*.24,W*.31)
  const allowed=room-margin-guard
  const width=Math.max(W*.105,Math.min(W*.255,allowed))
  const stop=dir<0?margin+width*.5:W-margin-width*.5
  return {stop, max:width*.98, above:allowed<W*.105}
}

function paintWords(g: Ctx, W: number, H: number, camera: Camera, cue: Cue, st: DeckAt, remaining: number, v: MotionValues, occluded: boolean): void {
  const words = wordPair(cue, v)
  const fly = num(v, 'flySec', .65)
  const fade = smooth(remaining / Math.min(.4, fly * .60))
  const M = Math.min(W, H)
  const cx = camera.face.x
  const cy = clamp(camera.face.y + num(v, 'wordY', -.055) * H, H * .15, H * .55)
  const gap = num(v, 'wordGap', .127) * W
  const margin = W * .044
  // The measured box stops at the eyebrows and cheeks. At rest, allow
  // for the top framing, hair and the foreground matte on either side.
  const manualSafe = v.nativeReading===true && isShortVideoPortrait(W/H)
  const protect=(occluded || manualSafe) && isShortVideoPortrait(W/H)
  const cheek = depthWordClearance(camera.cheek, W, protect, v.nativeReading === true)
  const base = num(v, 'wordSize', .105) * M
  for (const [i, text] of words.entries()) {
    if (!text) continue
    const dir = i === 0 ? -1 : 1
    const age = st.age - (i === 0 ? 0 : num(v, 'flyDelay', .11))
    const x = clamp(age / fly)
    const glide = 1 - (1 - x) ** 3
    const outer=i===0?margin:W-margin
    const rest=protect?(outer+cx+dir*cheek)*.5:cx+dir*(cheek+gap)
    const slot=manualSafe?depthPortraitSlot(W,cx,camera.cheek,dir,gap):undefined
    const stop = slot?.stop ?? clamp(rest, margin + W * .085, W - margin - W * .085)
    const side = i === 0 ? stop - margin : W - margin - stop
    const clear = Math.abs(stop - cx) - cheek * (protect?1:.92)
    const max = slot?.max ?? Math.max(W * .095, Math.min(W * .28, side * 2, clear * 1.90))
    const from = occluded ? cx + dir * base * .18 : stop - dir * Math.min(gap * .4, W * .038)
    const py = (slot?.above ? Math.max(H*.08, camera.face.y-camera.faceHeight*.81) : cy + (i === 0 ? -.027 : .038) * H) + (1 - glide) * M * .16 - Math.sin(Math.PI * x) * M * .027
    const px = lerp(from, stop, glide) + dir * Math.sin(Math.PI * x) * M * .024
    const reveal = smooth(x * 2.5) * fade
    g.save()
    if (!occluded && !slot?.above) {
      // With no foreground asset, avoid the face without suggesting a silhouette cutout.
      const split = clamp(cx + dir * cheek * .92, margin, W - margin)
      g.beginPath(); g.rect(i === 0 ? 0 : split, 0, i === 0 ? split : W - split, H); g.clip()
    }
    g.globalAlpha = reveal
    g.shadowColor = 'rgba(4,5,13,.55)'; g.shadowBlur = M * .033
    g.translate(px, py)
    g.rotate(-dir * (1 - glide) * num(v, 'wordAngle', 9) * Math.PI / 180)
    label(g, text, base * (.80 + .20 * glide), max, i === 0 ? str(v, 'accent', A.accent) : str(v, 'ink', A.ink), 900, 0, 0, 'center')
    g.restore()
  }
}

let upper: HTMLCanvasElement | null = null

function insertLayer(W: number, H: number): CanvasRenderingContext2D | null {
  upper ??= document.createElement('canvas')
  if (upper.width !== W || upper.height !== H) { upper.width = W; upper.height = H }
  const u = upper.getContext('2d')
  u?.clearRect(0, 0, W, H)
  return u
}

function featherInsert(u: Ctx, W: number, H: number, points: [number, number, number, number]): void {
  const edge = u.createLinearGradient(...points)
  edge.addColorStop(0, '#fff')
  edge.addColorStop(.25, 'rgba(255,255,255,.844)')
  edge.addColorStop(.75, 'rgba(255,255,255,.156)')
  edge.addColorStop(1, 'rgba(255,255,255,0)')
  u.globalCompositeOperation = 'destination-in'
  u.fillStyle = edge; u.fillRect(0, 0, W, H)
  u.globalCompositeOperation = 'source-over'
}

function paintUpper(g: Ctx, W: number, H: number, pose: ReturnType<typeof depthPushPose>, feather: number, cue: Cue, st: DeckAt, material: DrawMaterial | undefined, v: MotionValues): void {
  const u = insertLayer(W, H)
  if (!u) return
  const ink = str(v, 'ink', A.ink), accent = str(v, 'accent', A.accent), paper = str(v, 'paper', A.paper)
  const planeH = pose.planeHeight
  const plane = { x: 0, y: pose.planeY, w: W, h: planeH + H * num(v, 'blend', .105) }
  const light = u.createLinearGradient(0, plane.y, W * .83, plane.y + planeH)
  light.addColorStop(0, paper)
  light.addColorStop(.70, paper)
  light.addColorStop(1, rgba(accent, .065))
  u.fillStyle = paper; u.fillRect(0, 0, W, Math.min(H, pose.seam + feather))
  u.fillStyle = light; u.fillRect(plane.x, plane.y, plane.w, plane.h)
  if (material) {
    u.save()
    u.beginPath(); u.rect(plane.x, plane.y, plane.w, plane.h); u.clip()
    material(u, cue.retainFrame?{...plane,h:planeH}:plane, 'push-top')
    if(!cue.retainFrame){
      const overlay = u.createLinearGradient(0, 0, W * .70, 0)
      overlay.addColorStop(0, rgba(paper, .79)); overlay.addColorStop(1, rgba(paper, 0))
      u.fillStyle = overlay; u.fillRect(0, plane.y, W, plane.h)
    }
    u.restore()
  }
  const pad = W * .058, y = plane.y + planeH * .16
  const sz = Math.min(W * .086, planeH * .21) * num(v, 'graphicScale', 1)
  const width = W - pad * 2
  const phase = smooth((st.age - .1) / .84)
  u.save()
  u.globalAlpha = lerp(.28, 1, phase)
  if (cue.graphic && ['bars', 'trend', 'share', 'waterfall'].includes(cue.graphic.kind)) {
    drawTopicGraphic(u, { x: pad * .55, y: plane.y + planeH * .045, w: W - pad * 1.1, h: planeH * .87 }, cue.label, cue.graphic, phase, { ink, accent, scale: num(v, 'graphicScale', 1) })
  } else if (cue.graphic) {
    label(u, cue.label, sz, width, accent, 850, pad, y)
    const items = cue.graphic.items.slice(0, 3)
    const slot = width / Math.max(1, items.length)
    for (const [i, entry] of items.entries()) {
      u.save()
      const settle = smooth(phase * 1.52 - i * .16)
      u.globalAlpha *= settle
      const ex = pad + slot * i + (1 - settle) * W * .022
      const isMetric = typeof entry.value === 'number'
      const primary = isMetric ? String(entry.value) : entry.label
      const secondary = isMetric ? [entry.label, cue.graphic.unit].filter(Boolean).join(' · ') : entry.detail ?? ''
      label(u, primary, sz * (isMetric ? 2.0 : 1.02), slot * .91, ink, 860, ex, plane.y + planeH * .48)
      label(u, secondary, sz * .53, slot * .91, ink, 570, ex, plane.y + planeH * .75)
      u.restore()
    }
  } else if (cue.demo && !material) {
    drawLiveDiagram(u, { x: pad * .6, y: plane.y + planeH * .035, w: W - pad * 1.2, h: planeH * .89 }, cue.demo, cue.label, cue.points, phase, { ink, accent, scale: num(v, 'graphicScale', 1), weight: 1, node: 1, trail: .7, treatment: 'focus' })
  } else if(!cue.retainFrame) {
    label(u, cue.label, sz * 1.22, width * .75, ink, 860, pad, plane.y + planeH * .71)
  }
  u.restore()
  // A spatial feather only: the insert stays solid above the join during the entire push.
  featherInsert(u, W, H, [0, pose.seam, 0, pose.seam + Math.max(1, feather)])
  g.drawImage(u.canvas, 0, 0)
}

function paintDirectionalContent(g: Ctx, b: Box, cue: Cue, phase: number, entry: DepthEntry, material: DrawMaterial | undefined, v: MotionValues): void {
  const ink = str(v, 'ink', A.ink), accent = str(v, 'accent', A.accent), paper = str(v, 'paper', A.paper)
  const vertical = b.h > b.w * 1.15
  const scale = num(v, 'graphicScale', 1)
  const pad = Math.min(b.w * .09, b.h * .15)
  const inner = { x: b.x + pad, y: b.y + pad, w: b.w - pad * 2, h: b.h - pad * 2 }
  const font = Math.min(b.w * (vertical ? .104 : .085), b.h * (vertical ? .095 : .16)) * scale
  const light = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h)
  light.addColorStop(0, paper)
  light.addColorStop(.64, paper)
  light.addColorStop(1, rgba(accent, .14))
  g.fillStyle = light; g.fillRect(b.x, b.y, b.w, b.h)
  if (material) {
    material(g, b, entry)
    if (cue.label) {
      const shade = g.createLinearGradient(0, b.y + b.h * .56, 0, b.y + b.h)
      shade.addColorStop(0, rgba(paper, 0))
      shade.addColorStop(1, rgba(paper, .94))
      g.fillStyle = shade; g.fillRect(b.x, b.y + b.h * .56, b.w, b.h * .44)
      label(g, cue.label, vertical && v.nativeReading===true ? font*1.4 : font, inner.w, ink, 840, inner.x, b.y + b.h * .87)
    }
    return
  }
  if (cue.graphic && ['bars', 'trend', 'share', 'waterfall'].includes(cue.graphic.kind)) {
    // Chart coordinates stay within the width available to their axes and labels.
    const h = Math.min(inner.h, inner.w * 1.21)
    drawTopicGraphic(g, { ...inner, y: inner.y + (inner.h - h) / 2, h }, cue.label, cue.graphic, phase, { ink, accent, scale })
    return
  }
  if (!cue.graphic && cue.demo) {
    const h = Math.min(inner.h, inner.w * 1.27)
    drawLiveDiagram(g, { ...inner, y: inner.y + (inner.h - h) / 2, h }, cue.demo, cue.label, cue.points, phase,
      { ink, accent, scale, weight: 1, node: 1, trail: .7, treatment: 'focus' })
    return
  }
  if (!cue.graphic) {
    label(g, cue.label, font * 1.5, inner.w, ink, 880, inner.x, b.y + b.h * .52)
    return
  }
  const items = cue.graphic.items.slice(0, 3)
  const single = items.length === 1
  const one = items[0]
  if (entry === 'push-bottom' && b.h < b.w * .11 && single && typeof one?.value === 'number') {
    const center = b.y + b.h * .5
    label(g, String(one.value), b.h * .66 * scale, b.w * .18, ink, 900, inner.x, center)
    const left = inner.x + b.w * .13
    const width = inner.w - b.w * .13
    label(g, cue.label, b.h * .22 * scale, width, accent, 850, left, center - b.h * .16)
    label(g, [one.label, cue.graphic.unit].filter(Boolean).join(' · '), b.h * .19 * scale, width, ink, 650, left, center + b.h * .17)
    return
  }
  const headY = b.y + b.h * (vertical ? single ? .33 : .20 : .20)
  label(g, cue.label, font, inner.w, accent, 850, inner.x, headY)
  const slot = (vertical ? b.h * .57 : inner.w) / Math.max(1, items.length)
  for (const [i, item] of items.entries()) {
    const settle = smooth(phase * 1.5 - i * .16)
    const x = inner.x + (vertical ? 0 : slot * i) + (1 - settle) * pad * .38
    const y = b.y + (vertical && !single ? b.h * .32 + slot * (i + .20) : b.h * .53)
    const metric = typeof item.value === 'number'
    const width = vertical ? inner.w : slot * .9
    g.save()
    g.globalAlpha *= settle
    label(g, metric ? String(item.value) : item.label, font * (metric ? 1.95 : 1.15), width, ink, 870, x, y)
    label(g, metric ? [item.label, cue.graphic.unit].filter(Boolean).join(' · ') : item.detail ?? '', font * .66,
      width, ink, 590, x, y + Math.min(font * 1.15, vertical ? slot * .41 : b.h * .25))
    g.restore()
  }
}

function paintDirectionalInsert(g: Ctx, W: number, H: number, layout: Insert, cue: Cue, age: number, entry: DepthEntry, material: DrawMaterial | undefined, v: MotionValues): void {
  const { clip, content, edge } = layout
  const u = edge ? insertLayer(W, H) : g
  if (!u) return
  const phase = smooth((age - .08) / .76)
  u.save()
  u.beginPath(); u.rect(clip.x, clip.y, clip.w, clip.h); u.clip()
  const paper = str(v, 'paper', A.paper)
  if (edge) {
    u.fillStyle = paper
    // Behind the content, fill the opened side or lower strip before feathering toward the host.
    u.fillRect(0, 0, W, H)
  } else {
    const r = Math.min(content.h, content.w) * .088
    u.beginPath(); u.roundRect(content.x, content.y, content.w, content.h, r)
    u.shadowColor = rgba('#04050D', .46); u.shadowBlur = content.h * .12
    u.fillStyle = paper; u.fill()
    u.shadowBlur = 0; u.clip()
  }
  u.save()
  u.beginPath()
  const contentBottom = edge ? Math.min(content.y + content.h, H * ((isShortVideoPortrait(W / H) ? depthCaptionRange(v.nativeReading===true) : editorCaptionRange(W / H))[0] - .023)) : content.y + content.h
  u.rect(content.x, content.y, content.w, Math.max(0, contentBottom - content.y)); u.clip()
  paintDirectionalContent(u, content, cue, phase, entry, material, v)
  u.restore()
  u.restore()
  if (edge) {
    featherInsert(u, W, H, edge)
    g.drawImage(u.canvas, 0, 0)
  }
}

export function paintDepthPush(g: Ctx, W: number, H: number, t: number, duration: number, st: DeckAt, v: MotionValues,
  snapshot: HTMLCanvasElement, box: Box, face: Box | undefined, foreground: { image: CanvasImageSource; box: Box } | null, material?: DrawMaterial): void {
  const cue = readLiveCue(st.beat?.arg)
  const remaining = Math.max(0, (Number.isFinite(st.next) ? st.next : duration) - t)
  const moving = st.to === 'title' || st.to === 'mat' || st.to === 'pair'
  const show = Boolean(moving && (cue.graphic || cue.demo || material || st.to === 'title' && cue.label))
  const transition = num(v, 'morphSec', A.morphSec)
  const entry = cue.entry ?? depthEntryOf(str(v, 'defaultEntry', 'push-top')) ?? 'push-top'
  const rise = entry === 'fly-up' ? 1 - (1 - clamp(st.age / (transition * .85))) ** 3 : smooth(st.age / transition)
  const progress = show ? Math.min(rise, smooth(remaining / transition)) : 0
  const zoom = 1 + num(v, 'cameraPush', .025) * (.45 + Math.sin(t * .70) * .35)
  const safeBox = box.w > 1 && box.h > 1 ? box : { x: 0, y: 0, w: W, h: H }
  const top = entry === 'push-top' ? depthPushCameraLayout(safeBox, W, H, face, progress, zoom, v) : null
  const directional = entry === 'push-top' ? null : depthEntryLayout(safeBox, W, H, face, entry, progress, zoom, v)
  const camera = (top ?? directional)!.camera
  g.save()
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1
  g.fillStyle = str(v, 'paper', A.paper); g.fillRect(0, 0, W, H)
  paintCamera(g, snapshot, safeBox, camera)
  if (progress > 0 && top) {
    const feather = depthPushFeather(top.pose, H, camera.face.y, camera.faceHeight)
    paintUpper(g, W, H, top.pose, feather, cue, st, material, v)
  } else if (progress > 0 && directional) {
    paintDirectionalInsert(g, W, H, directional, cue, st.age, entry, material, v)
  }
  if (!moving && wordPair(cue, v).some(Boolean)) {
    const shade = num(v, 'shade', .42) * Math.min(smooth(st.age / .30), smooth(remaining / .30))
    const vignette = g.createLinearGradient(0, 0, W, 0)
    vignette.addColorStop(0, rgba('#080914', shade)); vignette.addColorStop(.42, rgba('#080914', 0))
    vignette.addColorStop(.58, rgba('#080914', 0)); vignette.addColorStop(1, rgba('#080914', shade))
    g.fillStyle = vignette; g.fillRect(0, 0, W, H)
    // Use the actual decoded mask only as an occluder. Painting a second
    // lossy RGB portrait over the source softens the face and causes a pop
    // at the first frame after the short flight plate runs out.
    const cutout = foreground && typeof document!=='undefined' ? insertLayer(W,H) : null
    if (cutout && foreground) {
      cutout.save()
      cutout.globalCompositeOperation='source-over'
      cutout.globalAlpha=1
      paintWords(cutout,W,H,camera,cue,st,remaining,v,true)
      cutout.globalCompositeOperation='destination-out'
      paintCamera(cutout,foreground.image,foreground.box,camera)
      cutout.restore()
      g.drawImage(cutout.canvas,0,0)
    } else paintWords(g,W,H,camera,cue,st,remaining,v,false)
  }
  const bottom = g.createLinearGradient(0, H * .73, 0, H)
  bottom.addColorStop(0, rgba('#07080D', 0)); bottom.addColorStop(1, rgba('#07080D', .56))
  g.fillStyle = bottom; g.fillRect(0, H * .73, W, H * .27)
  g.restore()
}
