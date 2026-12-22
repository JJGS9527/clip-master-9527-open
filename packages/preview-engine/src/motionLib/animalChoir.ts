import { choirScore, type ChoirNote, type ChoirPart } from '@kb/project-schema'
import { P, E, TAU, clamp, motion, hash, lerp, type M, type C } from './kit'

// 歌词影像 · 第一集。坐标以鸡的腹部为原点。嘴、肉垂、眼睑、羽翼、脚及鸡冠分别作画。
const shapes = new Map<string, Path2D>()
function brush(c: C, ink: string, weight: number) {
  const paint = (p: Path2D, fill: string, line: number) => {
    if (fill) {
      c.fillStyle = fill
      c.fill(p)
    }
    if (line) {
      c.strokeStyle = ink
      c.lineWidth = weight * line
      c.stroke(p)
    }
  }
  const path = (d: string, fill = '', line = 1) => {
    let p = shapes.get(d)
    if (!p) {
      p = new Path2D(d)
      shapes.set(d, p)
    }
    paint(p, fill, line)
  }
  const oval = (x: number, y: number, rx: number, ry: number, fill: string, line = 0, a = 0) => {
    const p = new Path2D()
    p.ellipse(x, y, rx, ry, a, 0, TAU)
    paint(p, fill, line)
  }
  return { oval, path, paint }
}
const toRad = (d: number) => (d * Math.PI) / 180

function singing(notes: ChoirNote[], t: number, part: ChoirPart) {
  let hit = 0,
    jaw = 0,
    reach = 0
  for (const note of notes) {
    if (note.part !== part) continue
    const x = t - note.at
    if (x < -0.085 || x > note.len + 0.09) continue
    const f = note.sample === 'call'
    const dur = f ? 0.54 : note.len
    const thrust = clamp((x + 0.085) / 0.13) * clamp((dur + 0.085 - x) / 0.16)
    hit = Math.max(hit, clamp((x + 0.056) / 0.092) * clamp((0.25 - x) / 0.23))
    reach = Math.max(reach, thrust)
    const opening = f
      ? 0.27 + 0.73 * Math.pow(Math.sin((x + 0.018) * Math.PI * 5.85), 2)
      : 0.91 + 0.09 * Math.cos(x * 31)
    jaw = Math.max(jaw, opening * clamp((x + 0.031) / 0.046) * clamp((dur + 0.02 - x) / 0.057))
  }
  return { hit, jaw, reach }
}
type Pose = ReturnType<typeof singing>
const paints = {
  lead: ['plumage', '#E8C295'],
  echo: ['soprano', '#EA8830'],
  bass: ['low', '#AE4C39'],
  harmony: ['middle', '#9175BD']
} as const

function chicken(m: M, part: ChoirPart, index: number, time: number, beat: number, pose: Pose) {
  const { c } = m,
    { hit, reach } = pose
  const main = part === 'lead'
  const { oval, path } = brush(c, m.col('ink'), m.n('outline') * (main ? 1 : 1.28))
  const primary = m.col(paints[part][0]),
    shadow = paints[part][1]
  const ink = m.col('ink'),
    red = m.col('comb'),
    amber = m.col('bill'),
    blue = m.col('kerchief')
  const pulse = Math.cos(TAU * beat + index * 0.28)
  const phase = index * 4.238 + time * 4.21
  const dip = Math.sin(phase) * 2.5 + 5 * pulse
  const gape = pose.jaw * m.n('gape')
  const jump = m.n('bounce') * (13 * hit + 5 * reach + dip * 0.75)
  const turn = Math.sin(0.5 * beat * Math.PI + index * 1.2)
  const listening = main ? (1 - reach) * Math.sin((beat * Math.PI) / 4) : 0
  const flap = (hit * 33 + reach * 19 + 9 * Math.cos(phase) + pulse * 7) * m.n('wing')
  const lean = m.n('bounce') * (0.035 * turn + 0.033 * Math.sin(phase) + 0.055 * hit)
  const blink = (time + hash(index + 5) * 2.35) % 2.84
  const wink = blink < 0.135 ? Math.sin((Math.PI * blink) / 0.135) : 0
  c.save()
  if (main) {
    // 脚尖先点地，腿跟随身子上提。
    for (const side of [-1, 1]) {
      c.save()
      c.translate(34 * side, 86)
      const step = Math.max(0, side * Math.sin(beat * Math.PI)) ** 3
      c.scale(side, 1)
      c.translate(0, -(step * 12 + Math.max(0, jump - 12) * 0.78))
      c.rotate(toRad(-step * 16))
      path('M-7 -16 L-8 42 Q-19 46 -16 54 Q-13 60 -2 55 Q15 64 20 54 Q34 52 29 44 Q27 40 8 41 L7 -16 Z', amber, 0.91)
      path('M7 49 Q15 48 20 54', '', 0.53)
      c.restore()
    }
  }
  c.translate(0, -jump)
  c.rotate(lean)
  if (main) {
    c.save()
    c.translate(-66, 32)
    c.rotate(0.13 * pulse - 0.14 * reach)
    path('M-2 46 Q-63 46 -71 13 Q-74 2 -56 0 C-94 -25 -67 -51 -47 -32 C-57 -75 -21 -67 -12 -44 Q3 -23 23 9Z', blue)
    path('M-56 0 Q-42 6 -32 11 M-47 -32 Q-42 -18 -30 -11', '', 0.62)
    c.restore()
  }
  const wing = (side: number) => {
    c.save()
    c.translate(side * 70, 18)
    c.scale(side, 1)
    c.rotate(-toRad(flap + (main && side > 0 ? 10 : 0) + side * listening * 21 * m.n('wing')))
    path(
      'M-18 -12 C10 -46 42 -4 56 27 C63 47 45 45 39 37 C46 61 28 61 20 48 C21 71 -4 60 -16 40 Q-32 19 -18 -12Z',
      primary
    )
    path('M-11 31 Q10 47 19 33 Q28 44 33 29 Q45 36 52 30 Q55 42 37 34 Q42 57 17 44 Q17 61 -3 48Z', shadow, 0)
    path('M2 6 Q13 4 14 15 M20 14 L25 21', '', 0.53)
    c.restore()
  }
  wing(-1)
  // 胸腹和头之间的外轮廓随伸颈变形，保持连成一体。
  c.save()
  c.scale(1 - 0.026 * hit, 1 + 0.035 * hit)
  path('M-65 -62 Q-75 -25 -90 1 C-129 76 -64 113 1 112 C86 113 119 62 85 -8 Q66 -44 65 -71Z', primary)
  path('M-88 1 C-103 60 -49 107 39 97 C6 121 -126 107 -88 1Z', shadow, 0)
  path('M-56 50 Q-50 58 -44 50 M-35 64 Q-28 72 -21 64 M41 46 Q47 52 54 43', '', 0.46)
  c.restore()
  wing(1)
  const stretch = m.n('neck') * reach
  c.translate(2 + turn * 4 + listening * 7, -71 - stretch * 19 + 1.7 * Math.sin(phase))
  c.rotate(-0.058 * turn - 0.06 * hit + 0.14 * listening)
  if (main) {
    // 领巾跟着脑袋上下，尾端有少许滞后。
    c.save()
    c.translate(-49, 57)
    c.rotate(0.21 * Math.cos(phase - 0.6))
    path('M7 6 Q-22 -23 -53 6 L-41 12 L-50 27 Q-18 31 7 6Z', blue, 0.84)
    c.restore()
    path('M-63 39 Q2 75 68 37 L69 62 Q46 78 7 103 Q-31 76 -67 66 Z', blue, 0.88)
    path('M-43 67 L7 93 L51 65', '', 0.52)
    oval(7, 81, 7, 7, '#FFDE67', 0.55)
  }
  // 肉冠弧形分瓣，起跳时向后甩。
  c.save()
  c.translate(-4, -56)
  c.rotate(-0.16 * hit + 0.072 * Math.sin(phase - 0.9))
  path('M-38 10 C-77 -9 -51 -46 -31 -29 C-37 -69 8 -68 7 -32 C32 -61 55 -21 32 3 L22 20Z', red)
  oval(-12, -40, 5, 9, '#FFB79D', 0, -0.35)
  c.restore()
  path(
    'M-73 -8 C-68 -48 -40 -68 2 -68 C55 -68 74 -39 76 -6 Q78 6 90 16 Q93 22 82 25 Q98 49 65 53 C35 75 -45 73 -70 49 Q-98 44 -83 29 Q-101 27 -87 15 Q-75 5 -73 -8Z',
    primary
  )
  path('M-68 23 Q-48 64 43 55 C-12 76 -94 48 -68 23Z', shadow, 0)
  // 两侧的腮红、小点和眼睛。
  for (const side of [-1, 1]) {
    const x = side * 36 + 6 + listening * 4
    oval(side * 52 + 5, 19, 15, 9, '#FF917D', 0, side * 0.18)
    for (let k = 0; k < 3; k++) oval(side * 52 + 5 + 6 * (k - 1), 18 + side * (k - 1), 1.33, 3, '#E95955', 0, 0.37)
    c.save()
    c.translate(x, -6)
    if (wink > 0.58 || (reach > 0.62 && part === 'harmony') || (gape > 0.8 && hit > 0.55 && main)) {
      path('M-11 -2 Q0 -15 11 -2', '', 1.13)
    } else {
      c.scale(1, 1 - 0.84 * wink)
      oval(0, 0, main ? 13 : 11, main ? 17 : 15, ink)
      oval(-3, -6, 4.3, 4.9, '#FFFCE3')
      oval(4, 4, 1.85, 2.2, '#FFFCE3')
    }
    if (part === 'bass') path('M-12 -26 L11 -23', '', 1.16)
    c.restore()
  }
  c.save()
  c.translate(7 + listening * 4, 10)
  c.save()
  c.translate(0, 7 + 11 * gape)
  c.rotate(0.18 * Math.sin(phase) * gape)
  path('M-11 7 C-34 34 2 40 1 23 C16 41 35 17 11 5 Z', red, 0.82)
  c.restore()
  // 上下喙各有独立铰接角，开口时露出舌头。
  c.save()
  c.scale(1, 0.46 + 0.84 * gape)
  path('M-23 1 Q0 -14 23 1 Q21 26 0 30 Q-21 25 -23 1Z', '#6B2333', 0.88)
  oval(0, 19, 12, 6, '#FF8283')
  path('M-23 2 Q0 37 23 2 Q16 32 0 33 Q-14 32 -23 2Z', amber, 0.72)
  c.restore()
  c.save()
  c.translate(0, -5 * gape)
  path('M-25 2 Q-21 -13 0 -16 Q22 -13 25 2 Q24 7 0 9 Q-28 7 -25 2Z', amber, 0.86)
  oval(-7, -7, 5, 2.3, '#FFF2AF', 0, -0.26)
  c.restore()
  c.restore()
  c.restore()
}

// 在圆角矩形上按弧长取等间距点，长边多排几只，四个角保持朝内。
function border(w: number, h: number, index: number, count: number) {
  const r = Math.min(w, h) * 0.435
  const a = w - 2 * r,
    b = h - 2 * r,
    corner = (Math.PI * r) / 2
  let d = ((index + 0.5) * (2 * (a + b) + corner * 4)) / count
  for (let k = 0; k < 4; k++) {
    const x = [r, w, w - r, 0][k],
      y = [0, r, h, h - r][k],
      angle = (k * Math.PI) / 2
    const len = k % 2 ? b : a
    if (d < len) return { x: x + Math.cos(angle) * d, y: y + Math.sin(angle) * d, angle }
    d -= len
    if (d < corner || k === 3) {
      const turn = angle + d / r
      return {
        x: [w - r, w - r, r, r][k] + r * Math.sin(turn),
        y: [r, h - r, h - r, r][k] - r * Math.cos(turn),
        angle: turn
      }
    }
    d -= corner
  }
  throw Error('鸡群站位超出边界')
}

const noteShape =
  'M-8 4 L-8 -26 Q-8 -31 -3 -32 L18 -36 Q23 -37 23 -32 L23 0 C23 15 1 17 1 6 Q1 -3 15 -4 L15 -23 L0 -20 L0 8 C0 21 -23 23 -23 13 Q-23 4 -8 4Z'
const gleam = 'M0 -18 Q2 -2 14 0 Q2 3 0 18 Q-2 3 -14 0 Q-2 -2 0 -18Z'
const feather = 'M-24 10 Q-21 -22 14 -19 Q14 -15 9 -10 L19 -15 Q29 -9 24 -2 Q16 10 -4 8 L-1 3 Q-8 8 -24 10Z'
function stage(m: M, t: number, compact: number, power: number) {
  const { c, w, h, S } = m
  const ink = m.col('ink')
  c.fillStyle = m.col('stage')
  c.fillRect(0, 0, w, h)
  c.save()
  c.translate(w * 0.5, h * 0.5)
  c.scale(S / 1000, S / 1000)
  const { path, oval, paint } = brush(c, ink, 4)
  const radius = lerp(393, 263, compact) * m.n('sunSize') * (1 + 0.032 * power + 0.012 * Math.sin(t * 4))
  c.save()
  c.rotate(0.045 * t)
  c.fillStyle = '#FFFCDA'
  c.globalAlpha *= 0.108 * m.n('rays')
  for (let i = 0; i < 24; i++) {
    c.rotate(TAU / 24)
    c.beginPath()
    c.moveTo(0, 0)
    c.lineTo(-148, -2400)
    c.lineTo(148, -2400)
    c.fill()
  }
  c.restore()
  // 点阵、描边太阳和反光。
  c.save()
  c.globalAlpha *= 0.14 * m.n('dots')
  for (let j = -7; j <= 7; j++)
    for (let i = -5; i <= 5; i++) {
      const size = 5.8 - Math.abs(i) * 0.61 - Math.abs(j) * 0.41
      if (size < 0.45) continue
      for (const side of [-1, 1])
        oval(side * (radius * 1.26 + i * 27 + (j % 2) * 13), j * 27 - side * 100, size, size, ink)
    }
  c.restore()
  c.save()
  c.rotate(-t * 0.086)
  const p = new Path2D()
  for (let k = 0; k < 360; k++) {
    const a = (k * TAU) / 360,
      d = radius * (1 + 0.019 * Math.cos(a * 24))
    p.lineTo(d * Math.cos(a), d * Math.sin(a))
  }
  p.closePath()
  c.save()
  c.translate(0, 10)
  paint(p, '#19465144', 0)
  c.restore()
  paint(p, '#FFF9D2', 0)
  oval(0, 0, radius * 0.945, radius * 0.945, m.col('sun'))
  c.restore()
  const specks = Math.round(m.n('sparkles'))
  for (let i = 0; i < specks; i++) {
    c.save()
    const a = ((i + 0.5) * TAU) / specks + 0.08 * Math.sin(i + t * 0.9)
    const r = radius + (i % 3 === 1 ? 160 : 77) + 22 * Math.sin(i * 4.3 + t * 2)
    let x = Math.cos(a) * r,
      y = Math.sin(a) * r
    x *= 1 + 0.4 * (w / S - 1)
    y *= 1 + 0.43 * (h / S - 1)
    c.translate(x, y)
    c.rotate(0.36 * Math.cos(t * 2 + i * 3))
    const s = (0.72 + 0.37 * hash(i) + 0.18 * Math.sin(t * 6 + i) + 0.22 * power) * m.n('markSize')
    c.scale(s, s)
    if (i % 6 === 3) {
      path(feather, '#FFFBDF', 0.7)
      path('M-33 15 L7 -6', '', 0.57)
    } else if (i % 4 === 0 && t > 1.2) {
      c.scale(0.88, 0.88)
      path(noteShape, i % 8 ? ink : '#FFF7D1', 0)
    } else path(gleam, i % 2 ? '#FFFCDB' : '#FFE66A', i % 3 === 1 ? 0.65 : 0)
    c.restore()
  }
  c.restore()
}
function draw(m: M) {
  const { c, w, h, S } = m,
    t = m.t,
    bpm = clamp(m.n('__choirBpm', 120), 90, 156)
  const beat = ((t - 4) * bpm) / 60
  const notes = choirScore(bpm, m.s('__choirTune'), m.n('__choirShift'))
  const count = Math.round(m.n('flock'))
  const enter = m.n('entrance'),
    stagger = m.n('stagger')
  const compact = E.io3(clamp((t - enter + 0.31) / 0.84))
  const solo = singing(notes, t, 'lead')
  const power = Math.max(solo.hit, singing(notes, t, 'echo').hit, singing(notes, t, 'harmony').hit)
  c.save()
  c.lineCap = 'round'
  c.lineJoin = 'round'
  stage(m, t, compact, power)
  const ringScale =
    ((Math.min(1.115, Math.max(0.54, ((((w + h) * 2) / S - 0.74) / count) * 3.58)) * S) / 1000) * m.n('choirSize')
  const { path, oval } = brush(c, m.col('ink'), 3)
  for (let i = 0; i < count; i++) {
    const order = i % 2 === 0 ? i / 2 : count - 1 - Math.floor(i / 2)
    const u = clamp((t - enter - (stagger * order) / (count - 1)) / m.n('arrival'))
    if (!u) continue
    const k = E.outBack(u)
    const edge = border(w, h, i, count)
    const part = (['echo', 'bass', 'harmony'] as const)[i % 3]
    const pose = singing(notes, t - (i % 2) * 0.017, part)
    const size = ringScale * (0.964 + 0.073 * hash(i)) * (1 - 0.13 * Math.abs(Math.sin(2 * edge.angle)))
    c.save()
    c.translate(edge.x, edge.y)
    c.rotate(edge.angle + Math.PI)
    const corner = Math.abs(Math.sin(2 * edge.angle))
    const depth = (m.n('inset') - 0.052 * corner) * S + size * (16 * pose.hit + 3 * Math.sin(4 * t + i))
    c.translate(0, -lerp(-size * 285, depth, k))
    c.rotate(0.066 * Math.sin(t * 4 + i) + 0.23 * (1 - k))
    c.scale(size, size)
    if (pose.hit > 0.07) {
      c.save()
      c.globalAlpha *= pose.hit
      const scale = m.n('markSize')
      c.translate(0, -216)
      c.scale(scale, scale)
      path('M-22 2 L-34 -13 M1 -4 L2 -22 M22 2 L36 -12', '', 2.7)
      c.restore()
    }
    chicken(m, part, i + 1, t, beat, pose)
    c.restore()
  }
  // 主角镜头从一只鸡拉至完整合唱。间奏转头听邻座，尾音齐唱落地。
  c.save()
  const zoom = lerp(2.03, 1.34, compact) * (1 + 0.035 * Math.cos((beat * Math.PI) / 2) + 0.027 * solo.hit)
  c.translate(w * m.n('soloX'), h * m.n('soloY'))
  c.scale((S / 1000) * zoom * m.n('soloSize'), (S / 1000) * zoom * m.n('soloSize'))
  oval(0, 143, 92 - 6 * solo.hit, 11, '#A4533544')
  chicken(m, 'lead', 0, t, beat, solo)
  c.restore()
  // 领唱的音符在起音之后顺着左右两道弧线飞出，休止时不发射。
  for (let i = 0; i < notes.length; i++) {
    const note = notes[i],
      u = (t - note.at) / 0.52
    if (note.part !== 'lead' || u < 0 || u >= 1) continue
    const side = i % 2 ? -1 : 1
    c.save()
    c.translate(w * m.n('soloX'), h * m.n('soloY'))
    c.scale(S / 1000, S / 1000)
    c.translate(side * (lerp(195, 139, compact) + u * 163), -77 - 211 * u + 35 * u * u)
    c.rotate(side * (0.34 + 0.31 * u))
    const s = m.n('markSize') * 1.7 * Math.sin(Math.PI * u) ** 0.6
    c.scale(s, s)
    path(noteShape, m.col('comb'), 1.85)
    c.restore()
  }
  c.restore()
}
export const CHICKEN_CHOIR = motion({
  id: 'choir-chickens',
  name: '动物合唱团 · 一群鸡',
  cat: 'title',
  sec: 20.5,
  exitMode: 'self',
  note: '二维鸡群从画外探头围唱。搭配歌词影像 风格20生成鸡叫分轨。改变曲速或谱子时请重新编排。',
  params: [
    P.color('stage', '舞台底色', '#48C9B6'),
    P.color('sun', '聚光圆盘颜色', '#FFD85D'),
    P.num('sunSize', '圆盘尺寸倍率', 1, 0.53, 1.55, 0.01),
    P.num('rays', '放射光强度', 1, 0, 3, 0.01),
    P.num('dots', '印刷网点强度', 1, 0, 3, 0.01),
    P.color('ink', '轮廓线与眼睛', '#34212C'),
    P.num('outline', '轮廓线宽', 5.1, 2.4, 9, 0.1),
    P.color('plumage', '领唱羽色', '#FFFAE9'),
    P.color('kerchief', '领巾与尾羽', '#128C94'),
    P.color('soprano', '接唱羽色', '#FFCC4E'),
    P.color('middle', '和声羽色', '#DAC4FA'),
    P.color('low', '低音羽色', '#ED9160'),
    P.color('comb', '鸡冠与肉垂', '#F24647'),
    P.color('bill', '鸡喙与脚', '#FFA62C'),
    P.num('soloSize', '领唱尺寸倍率', 1, 0.57, 1.42, 0.01),
    P.num('soloX', '领唱横向位置比例', 0.5, 0.2, 0.8, 0.01),
    P.num('soloY', '领唱纵向位置比例', 0.519, 0.24, 0.76, 0.001),
    P.num('flock', '外围鸡的数量', 18, 6, 24, 1),
    P.num('choirSize', '外围鸡尺寸倍率', 1, 0.65, 1.25, 0.01),
    P.num('inset', '探头深度占短边比例', 0.006, -0.04, 0.052, 0.001),
    P.num('entrance', '第一只鸡入场时间', 2.42, 0, 3.5, 0.01, '秒'),
    P.num('arrival', '探头用时', 0.5, 0.21, 1.24, 0.01, '秒'),
    P.num('stagger', '首尾入场时间差', 0.49, 0, 1.5, 0.01, '秒'),
    P.num('gape', '张嘴幅度', 1, 0.1, 1.65, 0.01),
    P.num('neck', '伸颈幅度', 1, 0, 1.64, 0.01),
    P.num('bounce', '点头与起跳幅度', 1, 0, 2, 0.01),
    P.num('wing', '拍翅幅度', 1, 0.25, 1.6, 0.01),
    P.num('sparkles', '背景星芒与羽毛数量', 18, 0, 38, 1),
    P.num('markSize', '音符与装饰尺寸倍率', 1, 0.45, 2, 0.01)
  ],
  draw
})
