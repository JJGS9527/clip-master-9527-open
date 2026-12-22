import * as T from 'three'
import { buildModel } from './assembly-model.js'
const rad = Math.PI / 180
const mix = (a, b, t) => a + (b - a) * t
const sat = (t) => Math.max(0, Math.min(1, t))
const ease = (x) => {
  const t = sat(x)
  return t * t * (3 - 2 * t)
}
const smooth = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
function canvas(w, h) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  return el
}
async function typefaces(base) {
  await Promise.all(
    [
      ['ZaoSong', 'noto-serif-sc-900'],
      ['ZaoHei', 'noto-sans-sc-500'],
      ['ZaoNumeral', 'inter-500']
    ].map(async ([name, file]) => {
      const font = new FontFace(name, 'url("' + base + file + '.woff2")')
      await font.load()
      document.fonts.add(font)
    })
  )
}
function sign(text) {
  const cv = canvas(1024, 320),
    g = cv.getContext('2d')
  g.fillStyle = '#261c16'
  g.fillRect(0, 0, 1024, 320)
  g.fillStyle = '#ffd387'
  g.strokeStyle = '#c58a41'
  g.lineWidth = 5
  g.strokeRect(15, 15, 994, 290)
  g.font = Math.min(225, 850 / text.length) + 'px ZaoSong'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  Array.from(text).forEach((c, i) => g.fillText(c, 512 + (i - (text.length - 1) * 0.5) * Math.min(285, 880 / text.length), 150))
  const map = new T.CanvasTexture(cv)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
function setPaper(W, H, c) {
  const el = canvas(W, H),
    g = el.getContext('2d')
  g.fillStyle = c.paper
  g.fillRect(0, 0, W, H)
  let seed = 3167
  const rnd = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const grad = g.createRadialGradient(W * 0.47, H * 0.36, 0, W * 0.47, H * 0.36, Math.hypot(W, H) * 0.58)
  grad.addColorStop(0, 'rgba(255,255,245,.63)')
  grad.addColorStop(0.75, 'rgba(188,156,100,.065)')
  grad.addColorStop(1, 'rgba(147,102,55,.22)')
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  const data = g.getImageData(0, 0, W, H),
    pix = data.data
  for (let j = 0; j < pix.length; j += 4) {
    const d = (rnd() + rnd() - 1) * 20 * c.grain
    pix[j] += d
    pix[j + 1] += d
    pix[j + 2] += d
  }
  g.putImageData(data, 0, 0)
  // Fibres and tide marks along the outer edge of the exhibit, kept out of the model.
  g.lineWidth = 1
  g.strokeStyle = 'rgba(137,99,51,' + 0.12 * c.grain + ')'
  for (let i = 0; i < (W * H) / 210; i++) {
    let x = W * rnd(),
      y = H * rnd()
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + rnd() * 16 - 8, y + rnd() * 6 - 3)
    g.stroke()
  }
  return el
}
function caption(P, el, vertical) {
  const g = el.getContext('2d'),
    W = el.width,
    H = el.height,
    c = P.cfg,
    L = vertical ? W : H
  const line = (x, y, w, stroke, co) => {
    g.fillStyle = co
    g.fillRect(x, y, w, stroke)
  }
  function txt(text, x, y, size, col, font = 'ZaoSong', max = 1) {
    g.fillStyle = col
    g.font = size * L * c.typeScale + 'px ' + font
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    g.fillText(text, x * W, y * H, W * max)
  }
  return (i, t, at, end) => {
    g.clearRect(0, 0, W, H)
    if (!P.labels) return
    const s = P.steps[i],
      red = c.accent
    const x = vertical ? 0.082 : 0.061,
      y = vertical ? 0.069 : 0.116
    const r = L * 0.048 * c.typeScale
    line(x * W, y * H - r * 0.5, r, r, red)
    g.fillStyle = c.paper
    g.font = r * 0.78 + 'px ZaoSong'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(P.seal, x * W + r / 2, y * H - r * 0.03)
    txt(
      P.series.split('').join('  '),
      x + (r * 1.29) / W,
      y,
      L === W ? 0.032 : 0.024,
      c.muted,
      'ZaoHei',
      vertical ? 0.44 : 0.18
    )
    if (vertical) txt(P.title, 0.64, 0.073, 0.062, c.ink, 'ZaoSong', 0.292)
    else txt(P.title, x, 0.245, 0.11, c.ink, 'ZaoSong', 0.235)
    const yy = vertical ? 0.775 : 0.516
    const yRule = vertical ? 0.724 : 0.402,
      width = vertical ? 0.835 : 0.197
    g.globalAlpha = 0.35
    line(x * W, H * yRule, width * W, L * 0.0016, c.muted)
    g.globalAlpha = 1
    const pct = (i + sat((t - at) / (end - at))) / P.steps.length
    line(x * W, H * yRule, width * W * pct, L * 0.0031, red)
    g.save()
    const f = i === 0 ? 1 : ease((t - at) / 0.33)
    const e = i === P.steps.length - 1 ? 1 : ease((end - t) / 0.22)
    g.globalAlpha = f * e
    g.translate(0, L * 0.024 * (1 - f))
    txt(String(i + 1).padStart(2, '0'), x, yy, vertical ? 0.086 : 0.072, red, 'ZaoNumeral')
    txt(
      ' /  ' + String(P.steps.length).padStart(2, '0'),
      x + (vertical ? 0.14 : 0.069),
      yy + 0.007,
      0.04,
      c.muted,
      'ZaoNumeral'
    )
    txt(s.name, vertical ? 0.34 : x, vertical ? yy : 0.626, vertical ? 0.068 : 0.065, c.ink, 'ZaoSong', vertical ? 0.57 : 0.24)
    txt(
      s.detail.split('').join(' '),
      vertical ? 0.34 : x,
      vertical ? 0.827 : 0.711,
      vertical ? 0.034 : 0.028,
      c.muted,
      'ZaoHei',
      vertical ? 0.58 : 0.22
    )
    g.restore()
  }
}
const cameraBeats = [
  // azimuth, pitch, subject centre, vertical span
  [23, 39, 1, 23],
  [42, 23, 9, 32],
  [67, 32, 7.4, 31],
  [24, 18, 6.7, 27],
  [-13, 11, 6.6, 25],
  [-33, 23, 6.5, 27],
  [-46, 21, 7, 28],
  [-21, 13, 7.6, 27],
  [14, 18, 10.2, 31.5],
  [0, 6.4, 9.4, 28.4],
  [-24, 11, 9.2, 30.4]
]
export function motion(P, unit, t) {
  const { at, end } = P.steps[unit.step],
    c = P.cfg
  const local = sat((t - at) / (end - at))
  const phase = (local - c.stagger * unit.order) / (1 - c.stagger)
  const k = unit.step === P.steps.length - 1 && P.model === 'yueyang' ? phase * 1.55 : phase
  const p = ease(k / 0.88)
  const a = unit.step === 0 && unit.order === 0 ? 1 : ease(k / 0.21)
  return { a, travel: c.lift * (1 - p) }
}
export async function createStage(P, W, H, fontBase) {
  await typefaces(fontBase)
  const vertical = W / H < 0.67,
    c = P.cfg
  const paper = setPaper(W, H, c),
    title = canvas(W, H)
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance'
  })
  renderer.setSize(W, H, false)
  renderer.setClearColor(0, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(25, W / H, 1, 340)
  const { model, units, pieces } = buildModel(P, sign(P.plaque))
  scene.add(model)
  const hemi = new T.HemisphereLight(0xfff7e7, 0xffd9bf, 1.57 * c.light)
  scene.add(hemi)
  const sun = new T.DirectionalLight(0xffefd3, 2.36 * c.light)
  sun.position.set(33 * Math.sin(c.sun * rad), 41, 33 * Math.cos(c.sun * rad))
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 23, bottom: -19, near: 1, far: 107 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.023
  sun.shadow.bias = -0.00016
  sun.shadow.radius = 3
  if ('intensity' in sun.shadow) sun.shadow.intensity = 0.83
  scene.add(sun)
  const rim = new T.DirectionalLight(0xffdfac, 1.45 * c.light)
  rim.position.set(6, 11, -18)
  scene.add(rim)
  const ground = new T.Mesh(
    new T.PlaneGeometry(120, 120),
    new T.ShadowMaterial({ opacity: c.shadow * 0.63, color: 0x442513, depthWrite: false })
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.018
  ground.receiveShadow = true
  scene.add(ground)
  const contact = canvas(256, 256),
    g = contact.getContext('2d')
  const gradient = g.createRadialGradient(128, 128, 0, 128, 128, 127)
  gradient.addColorStop(0, '#4b2f1d')
  gradient.addColorStop(0.57, 'rgba(57,32,10,.59)')
  gradient.addColorStop(1, 'rgba(65,35,16,0)')
  g.fillStyle = gradient
  g.fillRect(0, 0, 256, 256)
  const ao = new T.Mesh(
    new T.PlaneGeometry(33, 28),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(contact), transparent: true, depthWrite: false })
  )
  ao.rotation.x = -Math.PI / 2
  ao.position.y = -0.012
  scene.add(ao)
  const layers = [paper, renderer.domElement, title]
  const drawLabel = caption(P, title, vertical)
  const track = P.steps.map((s, i) => {
    const [a, b, y, h] = P.model === 'yueyang' ? cameraBeats[i] : [35 * Math.cos(i * 0.72), 25, 7.8, 26]
    return [s.azimuth ?? a, s.elevation ?? b, y, s.span ?? h]
  })
  track.push(P.model === 'yueyang' ? cameraBeats[10] : [-12, 15, 7.8, 26])
  const sceneRadius = P.model === 'yueyang' ? 28.3 : 25.6
  function render(t) {
    const j = Math.max(
        0,
        P.steps.findLastIndex((s) => t >= s.at)
      ),
      { at, end } = P.steps[j]
    const phase = sat((t - at) / (end - at))
    const q = P.model === 'yueyang' && j === 0 ? ease((phase - 0.54) / 0.46) : phase
    const [deg, pitch, y, fov] = track[j].map((v, i) =>
      smooth((track[j - 1] || track[j])[i], v, track[j + 1][i], (track[j + 2] || track[j + 1])[i], q)
    )
    const angle = (c.bearing + c.orbit * deg) * rad,
      tilt = pitch * rad
    const span = (vertical ? Math.max(fov * 2.06, (sceneRadius / (W / H)) * 1.13) : fov) / c.zoom
    const distance = (0.5 * span) / Math.tan(cam.fov * 0.5 * rad)
    cam.position.set(
      Math.sin(angle) * distance * Math.cos(tilt),
      y + Math.sin(tilt) * distance,
      Math.cos(angle) * distance * Math.cos(tilt)
    )
    cam.lookAt(0, y, 0)
    cam.setViewOffset(W, H, vertical ? 0 : -0.111 * W, (vertical ? 0.155 : 0.067) * H, W, H)
    ao.material.opacity = c.shadow * 0.82 * ease((t + 0.01) / 0.57)
    for (const unit of units) {
      const { a, travel } = motion(P, unit, t)
      const n = unit.node
      n.visible = a > 0.001
      if (!n.visible) continue
      n.position.fromArray(unit.offset).multiplyScalar(travel)
      for (const mesh of n.children) {
        const m = mesh.material,
          blend = a < 0.999
        if (m.transparent !== blend) {
          m.transparent = blend
          m.depthWrite = !blend
          m.needsUpdate = true
        }
        m.opacity = a
        mesh.castShadow = a > 0.52
      }
    }
    renderer.render(scene, cam)
    drawLabel(j, t, at, end)
  }
  return { layers, render, units, pieces, model, renderer }
}
export async function mountAssembly(P) {
  const { width: w, height: h } = MG.config
  const stage = await createStage(P, w, h, 'kb-mg://lib/mg/styles/_shared/fonts/')
  for (const el of stage.layers) {
    el.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
    document.body.appendChild(el)
  }
  if (P.sfx) {
    let last = -1
    for (const [i, s] of P.steps.entries()) {
      const hits = stage.units.filter((u) => u.step === i).sort((a, b) => a.order - b.order)
      for (const k of [0, Math.floor(hits.length * 0.49), hits.length - 1]) {
        const u = hits[k],
          d = P.cfg.stagger
        const at = s.at + (s.end - s.at) * (d * u.order + ((1 - d) * 0.8) / (P.model === 'yueyang' && i === 9 ? 1.55 : 1))
        if (at - last < 0.51) continue
        MG.sfx(i < 2 ? 'thud' : 'click', { at, gain: P.cfg.sfxGain - (k === 0 ? 0 : 3), pan: Math.sin(i + k) * 0.25 })
        last = at
      }
    }
  }
  stage.render(0)
  MG.onRender(stage.render)
}
