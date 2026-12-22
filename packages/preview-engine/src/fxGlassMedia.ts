import type { GlassPreset } from '@kb/project-schema'
import { coverPict, type Box, type Pict } from './fxCleanKit'
import { clamp, E, rgba } from './motionLib/kit'
import { glassLine, glassPlate, glassRows, glassType, projectBox, reveal, wireFrame, type GlassStage } from './fxGlassDrawing'
import type { GlassCopy } from './fxGlassCards'

type Rect = readonly [number, number, number, number]

const MEDIA_LAYOUTS: Rect[] = [
  [.07,.07,.56,.88], [.12,.08,.62,.83], [.06,.12,.48,.76], [.19,.15,.64,.71], [.04,.22,.92,.57],
  [.24,.08,.58,.79], [.06,.08,.62,.78], [.12,.08,.75,.76], [.10,.18,.80,.61], [.17,.1,.66,.8],
  [.04,.17,.44,.62], [.17,.12,.59,.73], [.23,.04,.53,.91], [.07,.09,.50,.80], [.22,.04,.56,.92],
  [.17,.15,.56,.7], [.13,.05,.58,.62], [.10,.10,.80,.80], [.08,.18,.55,.64], [.08,.06,.54,.70]
]

const MEDIA_SIDES: Partial<Record<number, Rect>> = {
  2: [.53,.28,.39,.63], 5: [.11,.16,.60,.75], 6: [.52,.29,.43,.59], 10: [.52,.17,.44,.62],
  11: [.31,.18,.59,.72], 15: [.31,.24,.53,.68], 16: [.48,.31,.44,.63], 18: [.48,.10,.44,.68], 19: [.53,.37,.39,.54]
}

const COMPARE_LAYOUTS: Array<readonly [Rect, Rect]> = [
  [[.04,.14,.44,.72],[.52,.14,.44,.72]], [[.05,.09,.44,.83],[.51,.09,.44,.83]],
  [[.09,.05,.82,.42],[.09,.53,.82,.42]], [[.08,.08,.84,.78],[.08,.08,.84,.78]],
  [[.05,.08,.41,.81],[.54,.08,.41,.81]], [[.04,.09,.58,.81],[.65,.30,.31,.56]],
  [[.04,.3,.31,.56],[.38,.09,.58,.81]], [[.08,.16,.40,.61],[.52,.16,.40,.61]],
  [[.08,.18,.61,.70],[.31,.05,.61,.70]], [[.08,.12,.39,.73],[.53,.12,.39,.73]],
  [[.06,.12,.43,.75],[.51,.12,.43,.75]], [[.07,.09,.66,.82],[.76,.21,.19,.58]],
  [[.06,.09,.43,.73],[.51,.2,.43,.73]], [[.10,.05,.76,.57],[.25,.39,.66,.57]],
  [[.06,.05,.69,.87],[.63,.50,.30,.41]], [[.08,.09,.84,.75],[.08,.09,.84,.75]],
  [[.01,.22,.48,.58],[.51,.22,.48,.58]], [[.10,.11,.80,.72],[.16,.17,.70,.64]],
  [[.09,.11,.57,.78],[.67,.11,.24,.78]], [[.04,.10,.45,.81],[.51,.10,.45,.81]]
]

function drawMediaCard(s: GlassStage, b: Box, pic: Pict | null, label: string, mode: number, alpha = 1): void {
  const { c } = s
  const r = s.corner
  c.save()
  c.globalAlpha *= alpha
  glassPlate(s, b)
  const pad = Math.min(b.w, b.h) * ([2,4,7].includes(mode) ? 0.065 : 0.025)
  const header = label && mode === 4 ? b.h * 0.16 : 0
  const footer = label && !header ? Math.min(b.h * 0.21, b.w * 0.25) : 0
  const image = { x: b.x + pad, y: b.y + pad + header, w: b.w - pad * 2, h: b.h - pad * 2 - footer - header }
  if (pic) {
    coverPict(c, { ...pic, whole: s.fit === 'contain' }, image, { r: r * 0.62, zoom: 1 + (mode === 3 ? Math.min(0.1, s.time * 0.021) : 0) })
  } else {
    wireFrame({ ...s, entry: 1 }, projectBox(image, [0.15,0.18,0.7,0.64]), mode === 7 ? 8 : 4)
  }
  glassType(c, label, b.x + b.w * 0.5, header ? b.y + header * 0.55 : b.y + b.h - footer * 0.57,
    Math.min(b.w * 0.10, Math.max(footer, header) * 0.52), b.w * 0.86, { color: '#edf5ff' })
  c.restore()
}

function compareStage(s: GlassStage, p: GlassPreset, copy: GlassCopy, pictures: Array<Pict | null>): void {
  const { c } = s
  const i = p.index
  const [aRect, bRect] = COMPARE_LAYOUTS[i]!
  const a = projectBox(s.box, aRect)
  const b = projectBox(s.box, bRect)
  const lines = glassRows(copy.items)
  const k = reveal(s, 0.07)
  const second = reveal(s, [1,8,17].includes(i) ? 0.43 : 0.17)
  const phase = clamp((s.time - 0.85) / 1.4)
  const labels = [lines[0] || (pictures[0] ? 'A' : ''), lines[1] || (pictures[1] ? 'B' : '')]
  if (i === 3 || i === 15) {
    drawMediaCard(s, a, pictures[0] ?? null, labels[0]!, i % 8, k)
    const f = E.io2(i === 3 ? 0.18 + 0.64 * phase : phase)
    const x = b.x + b.w * f
    c.save()
    c.beginPath()
    c.rect(b.x, b.y, b.w * f, b.h)
    c.clip()
    drawMediaCard(s, b, pictures[1] ?? null, labels[1]!, i % 8, second)
    c.restore()
    c.strokeStyle = s.accent
    c.lineWidth = Math.max(1, b.w * 0.004)
    glassLine(c, [[x, b.y], [x, b.y + b.h]])
    return
  }
  const phaseA = i === 17 && phase > 0.5 ? 0.23 : i === 8 ? 1 - phase * 0.65 : 1
  const phaseB = i === 17 && phase <= 0.5 ? 0.35 : i === 1 ? 0.43 + 0.57 * phase : 1
  const shift = i === 10 ? (1 - k) * a.w * 0.14 : 0
  drawMediaCard(s, { ...a, x: a.x - shift }, pictures[0] ?? null, labels[0]!, i % 8, k * phaseA)
  drawMediaCard(s, { ...b, x: b.x + shift }, pictures[1] ?? null, labels[1]!, i % 8, second * phaseB)
  if ([4,9,16,19].includes(i)) wireFrame(s, projectBox(s.box, [.02,.05,.96,.89]), i === 9 ? 7 : i === 16 ? 8 : 4)
}

export function drawGlassMedia(s: GlassStage, p: GlassPreset, copy: GlassCopy, pictures: Array<Pict | null>): void {
  const { c } = s
  const i = p.index
  const k = reveal(s)
  if (k <= 0) return
  c.save()
  if (p.group === 'compare') compareStage(s, p, copy, pictures)
  else {
    const b = projectBox(s.box, MEDIA_LAYOUTS[i]!)
    const side = MEDIA_SIDES[i]
    const labels = glassRows(copy.items)
    if (side) drawMediaCard(s, projectBox(s.box, side), pictures[1] ?? null, labels[1] ?? '', (i + 2) % 8, 0.73 * reveal(s, 0.20))
    if ([0,5,9,11,15,18].includes(i)) glassPlate(s, projectBox(b, [0.055,0.055,1,1]), 0.61 * k)
    if ([1,4,8,12,17,19].includes(i)) wireFrame(s, projectBox(b, [-.04,-.035,1.08,1.07]), [9,4,6,8,7,4][[1,4,8,12,17,19].indexOf(i)]!)
    const revealPhoto = reveal(s, [1,8,12].includes(i) ? 0.35 : 0.1)
    if ([1,8,12].includes(i)) {
      c.beginPath()
      if (i === 8) c.rect(b.x,b.y,b.w,b.h * revealPhoto)
      else c.rect(b.x,b.y,b.w * revealPhoto,b.h)
      c.clip()
    }
    if ([0,5,16,18].includes(i)) c.translate(0, (1 - k) * s.box.h * 0.22)
    if (i === 9 || i === 15) {
      c.translate(b.x + b.w / 2, b.y + b.h / 2)
      c.rotate((i === 9 ? -0.06 : 0.09) * k)
      c.translate(-b.x - b.w / 2, -b.y - b.h / 2)
    }
    // A rotated image card samples the clean background via the stationary underlay.
    drawMediaCard(i === 9 || i === 15 ? { ...s, backdrop: null } : s, b, pictures[0] ?? null, labels[0] ?? '', i % 8, revealPhoto)
  }
  c.restore()
  c.save()
  c.globalAlpha *= reveal(s, 0.24)
  const b = s.box
  const title = copy.title || copy.kicker
  if (copy.title && copy.kicker) {
    glassType(c, copy.kicker, b.x + b.w * 0.5, b.y - b.h * 0.047, Math.min(b.w * 0.035, b.h * 0.045), b.w * 0.84, { color: s.accent })
  }
  glassType(c, title, b.x + b.w * 0.5, b.y + b.h * 0.008, Math.min(b.w * 0.072, b.h * 0.092) * s.titleScale, b.w * 0.90, { font: s.font })
  if (copy.note) {
    const dy = b.y + b.h * 0.976
    c.fillStyle = rgba('#101c2f', 0.58)
    c.fillRect(b.x + b.w * 0.12, dy - b.h * 0.033, b.w * 0.76, b.h * 0.067)
    glassType(c, copy.note, b.x + b.w * 0.5, dy, Math.min(b.w * 0.042, b.h * 0.050), b.w * 0.72)
  }
  c.restore()
}
