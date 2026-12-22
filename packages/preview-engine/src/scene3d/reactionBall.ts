/** 四只表情球的五官随球面弯曲。眼睛、嘴单独更新，头侧的符号有厚度。 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { ReactionBall } from './characterShape'

export type ReactionInk =
  | { kind: 'reactionEye'; actor: ReactionBall; side: number; open: number; lookX: number; lookY: number; pupil: number; brows: boolean; wink: number; natural: number; slant: number; curve: number; shine: number }
  | { kind: 'reactionMouth'; actor: ReactionBall; open: number; width: number; smile: number; natural: number; round: number }

const M = 0.001
const ink = '#090508'
const mouthInk = '#17090c'
// 坐标以五官局部中心为原点，单位毫米。贴片的 UV 与画布共用这个窗口。
function region(side: number) {
  return side ? { x: side * 106, y: 79, w: 206, h: 226 } : { x: 0, y: -81, w: 280, h: 210 }
}

export function reactionPatch(side: number): THREE.BufferGeometry {
  const { x, y, w, h } = region(side)
  const mesh = new THREE.PlaneGeometry(w, h, 52, 44)
  const p = mesh.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i) + x, py = p.getY(i) + y
    const z = Math.sqrt(301.25 ** 2 - px * px - py * py)
    p.setXYZ(i, px * M, (300 + py) * M, z * M)
  }
  mesh.computeVertexNormals()
  return mesh
}

function stroke(c: CanvasRenderingContext2D, path: Path2D, w: number, color = ink): void {
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke(path)
}

function drawEye(c: CanvasRenderingContext2D, eye: Extract<ReactionInk, {kind:'reactionEye'}>): void {
  const { natural, side: sign } = eye
  const anger = eye.actor === 'angryBall' ? natural : 0
  const laughing = eye.actor === 'laughingBall'
  const wink = eye.actor === 'winkingBall' && sign > 0 ? eye.wink : 0
  const openness = eye.open * (1 - wink)
  const centerY = 23 - (laughing ? 6 * natural : 0)
  const rx = 67 + 6 * anger
  const ry = 77 + 3 * anger
  const curve = eye.curve || (laughing ? natural : wink)
  if (openness < 0.17) {
    const closed = new Path2D()
    closed.moveTo(-rx + 7, centerY + 8 * curve)
    closed.bezierCurveTo(-rx * 0.52, centerY - 53 * curve, rx * 0.44, centerY - 54 * curve, rx - 7, centerY + 8 * curve)
    stroke(c, closed, laughing ? 18 : 15)
  } else {
    // 上眼皮是同一个椭圆上的弦。转动或眯起时，瞳孔和眼白始终裁在同一条轮廓内。
    c.save()
    c.translate(0, centerY - 47 * (1 - openness) * anger)
    c.scale(1, openness)
    const lean = -0.4 * sign * anger + 0.38 * eye.slant
    const cut = Math.min(1, anger + Math.abs(eye.slant))
    const angle = Math.asin(1 - 0.78 * cut)
    const white = new Path2D()
    if (anger > 0.75) {
      // 保留紫球原本的眉峰和眼角，向普通眼形过渡时抬起内眼角。
      const lift = 4 * (1 - anger)
      const edge = (rx - 2) * sign
      white.moveTo(-edge, 5 - 20 * lift)
      white.quadraticCurveTo(-40 * sign, -12 * lift, (rx - 11) * sign, -48 + lift * 7)
      white.bezierCurveTo((rx + 26) * sign, 13, (rx - 3) * sign, ry, 5 * sign, ry)
      white.bezierCurveTo(-45 * sign, ry, -rx * sign, ry - 33, -edge, 5 - 20 * lift)
    } else {
      white.ellipse(0, 0, rx, ry, lean, -angle, Math.PI + angle)
    }
    white.closePath()
    c.fillStyle = '#fff6eb'
    c.fill(white)
    c.save()
    c.clip(white)
    const px = Math.max(-rx + 13, Math.min(rx - 13, -25 * sign * anger + (48 - 8 * anger) * eye.lookX))
    const lid = (px * Math.sin(lean) - ry * Math.sin(angle)) / Math.cos(lean)
    const room = ry * Math.sqrt(1 - (px / rx) ** 2) - 7
    const py = Math.max(lid + 6, -room, Math.min(room, -1 + 6 * anger - eye.lookY * 45))
    c.fillStyle = '#080607'
    c.beginPath()
    c.ellipse(px, py, (22 - anger) * eye.pupil, 27 * eye.pupil, 0, 0, Math.PI * 2)
    c.fill()
    if (anger < 1) {
      c.fillStyle = '#fffaf1'
      c.beginPath()
      c.arc(px + 5 * eye.pupil, py - 10 * eye.pupil, (6 + 3 * eye.shine) * eye.pupil * (1 - anger), 0, Math.PI * 2)
      c.fill()
      if (eye.shine > 0.01) {
        c.beginPath()
        c.arc(px - 8 * eye.pupil, py + 9 * eye.pupil, 5 * eye.pupil * eye.shine, 0, Math.PI * 2)
        c.fill()
      }
    }
    c.restore()
    stroke(c, white, (11 - anger) / Math.max(0.65, Math.sqrt(openness)))
    c.restore()
  }
  if (!eye.brows || (laughing && openness < 0.17)) return
  const brow = new Path2D()
  if (anger > 0) {
    c.save()
    c.scale(sign, 1)
    brow.moveTo(-78, -14)
    brow.quadraticCurveTo(-86, 22, -66, 23)
    brow.quadraticCurveTo(-3, -4, 68, -35)
    stroke(c, brow, 16 * natural)
    c.restore()
  } else {
    brow.moveTo(-39, -77)
    brow.bezierCurveTo(-20, -99, 8, -100, 34, -85)
    stroke(c, brow, 13 * natural)
  }
}

function drawMouth(c: CanvasRenderingContext2D, mouth: Extract<ReactionInk, {kind:'reactionMouth'}>): void {
  const { open, smile, natural } = mouth
  const angry = mouth.actor === 'angryBall' ? natural : 0
  const playful = mouth.actor === 'winkingBall' ? natural : 0
  const round = Math.max(mouth.actor === 'surprisedBall' ? natural : 0, mouth.round)
  const width = mouth.width > 1 ? 1 + 0.4 * (mouth.width - 1) : mouth.width
  const radius = (66 + 21 * natural - 30 * angry) * (1 - round) + 28 * round
  const rx = Math.min(127 - 12 * playful, radius * width)
  const h = open * (108 + 27 * natural - 32 * round)
  const arc = (33 - 23 * round) * smile
  c.translate(12 * playful, 17 * playful)
  const tilt = 7 * playful
  const top = -h / 2
  const path = new Path2D()
  if (round > 0.5 && open > 0.035) {
    path.ellipse(0, 0, rx, Math.max(3, h * 0.57), -0.04 + 0.18 * smile, 0, 2 * Math.PI)
  } else {
    path.moveTo(-rx, top - arc * 0.4 + tilt)
    path.quadraticCurveTo(0, top + arc * 1.45, rx, top - arc * 0.4 - tilt)
    if (open > 0.035) {
      // 下唇跟随嘴角，轻微张嘴时也不与上唇交叉。
      const low = top + arc * 0.83 * Math.max(0, 1 - 2 * open) + h * 1.01
      path.bezierCurveTo(rx * 0.90, low + h * 0.38, -rx * 0.76, low + h * 0.48, -rx, top - arc * 0.4 + tilt)
      path.closePath()
    }
  }
  if (open > 0.035) {
    c.fillStyle = mouthInk
    c.fill(path)
    c.save()
    c.clip(path)
    const tongue = new Path2D()
    tongue.ellipse(6, h * 0.47, rx * 0.98, h * 0.56, -0.09, 0, Math.PI * 2)
    const color = c.createLinearGradient(0, h * 0.1, 0, h * 0.6)
    color.addColorStop(0, '#e95a64')
    color.addColorStop(1, '#ff8184')
    c.fillStyle = color
    c.fill(tongue)
    c.restore()
  }
  stroke(c, path, 10 + 6 * angry - 2 * round)
}

export function drawReactionInk(canvas: HTMLCanvasElement, face: ReactionInk): void {
  const { w, h } = region(face.kind === 'reactionEye' ? face.side : 0)
  if (canvas.width !== w * 3 || canvas.height !== h * 3) {
    canvas.width = w * 3
    canvas.height = h * 3
  }
  const c = canvas.getContext('2d')!
  c.resetTransform()
  c.clearRect(0, 0, canvas.width, canvas.height)
  c.setTransform(3, 0, 0, 3, canvas.width / 2, canvas.height / 2)
  c.lineJoin = c.lineCap = 'round'
  if (face.kind === 'reactionEye') drawEye(c, face)
  else drawMouth(c, face)
}

function solid(shape: THREE.Shape, depth: number): THREE.BufferGeometry {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 1.6, bevelThickness: 1.6, bevelSegments: 3, curveSegments: 24 }).scale(M, M, M)
}

export function surpriseRays(): THREE.BufferGeometry {
  const pieces = [[-22, -34, 72], [4, 10, 48], [50, 34, 23]].map(([x, y, tilt]) => {
    const ray = new THREE.Shape()
    ray.moveTo(-6, -32)
    ray.quadraticCurveTo(-10, -32, -10, -27)
    ray.lineTo(-17, 25)
    ray.quadraticCurveTo(-18, 32, -11, 32)
    ray.lineTo(11, 32)
    ray.quadraticCurveTo(18, 32, 17, 25)
    ray.lineTo(10, -27)
    ray.quadraticCurveTo(9, -32, 6, -32)
    ray.closePath()
    return solid(ray, 5).rotateZ(tilt * Math.PI / 180).translate(x * M, y * M, 0)
  })
  return mergeGeometries(pieces)!
}

function puffPath(): THREE.Shape {
  const p = new THREE.Shape()
  p.moveTo(-61, -51)
  p.lineTo(-43, -20)
  p.bezierCurveTo(-77, -7, -65, 43, -31, 39)
  p.quadraticCurveTo(-23, 38, -21, 31)
  p.bezierCurveTo(-26, 76, 45, 75, 36, 31)
  p.bezierCurveTo(83, 42, 90, -21, 43, -20)
  p.bezierCurveTo(40, -54, 7, -57, -12, -39)
  p.lineTo(-44, -58)
  return p
}
export function puffGeometry(outline: boolean): THREE.BufferGeometry {
  const shape = puffPath()
  if (!outline) return solid(shape, 4)
  const curve = new THREE.CurvePath<THREE.Vector3>()
  const pts = shape.getSpacedPoints(128).map(p => new THREE.Vector3(p.x * M, p.y * M, 6 * M))
  for (let i = 1; i < pts.length; i++) curve.add(new THREE.LineCurve3(pts[i - 1], pts[i]))
  const tube = new THREE.TubeGeometry(curve, 192, 5.4 * M, 12, false)
  const caps = [pts[0], pts[pts.length - 1]].map(p => new THREE.SphereGeometry(5.4 * M, 12, 10).translate(p.x, p.y, p.z))
  return mergeGeometries([tube, ...caps])!
}
